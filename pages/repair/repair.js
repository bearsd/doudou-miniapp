// pages/repair/repair.js —— 修复模式（按 app 版模型）
//
// 核心：
//   - 初始托盘空。棋盘每格都有豆子但颜色错位。
//   - 点一颗错位豆 → flood-fill 选中相邻同色错位豆（一整片）
//   - 点空槽 → 一片同色豆全部收纳到托盘
//   - 点托盘豆 → 选中该颜色的全部托盘豆
//   - 有选中时点匹配色的空目标格 → 按曼哈顿距离就近落位，一次锁定 min(选中, 目标) 颗
//   - 撤销栈 20 步
//
const app = getApp()
const {
  getLevelById, buildScrambledState, countLocked, totalTargets,
} = require('../../core/index.js')
const { drawBead, drawEmptySlot, hexWithAlpha } = require('../../utils/bead.js')
const storage = require('../../utils/storage.js')
const audio = require('../../utils/audio.js')

const TRAY_SLOT_COUNT = 24
const MAX_HISTORY = 20

function formatDuration(ms) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const m = Math.floor(s / 60)
  const ss = s % 60
  if (m > 0) return m + ' 分 ' + ss + ' 秒'
  return ss + ' 秒'
}

function cloneBoard(board) {
  return board.map((row) => row.map((cell) => ({
    target: cell.target,
    current: cell.current,
    locked: cell.locked,
  })))
}

// Flood-fill 4-邻域，收集所有 current === colorKey 且未锁定的连通格
function collectSameColorBlob(board, r, c, colorKey) {
  const H = board.length
  const W = board[0] ? board[0].length : 0
  const seen = new Set()
  const out = []
  const queue = [[r, c]]
  while (queue.length) {
    const [rr, cc] = queue.shift()
    const key = rr + ',' + cc
    if (seen.has(key)) continue
    seen.add(key)
    if (rr < 0 || cc < 0 || rr >= H || cc >= W) continue
    const cell = board[rr][cc]
    if (!cell.current) continue
    if (cell.locked) continue
    if (cell.current !== colorKey) continue
    out.push([rr, cc])
    queue.push([rr + 1, cc], [rr - 1, cc], [rr, cc + 1], [rr, cc - 1])
  }
  return out
}

// 找棋盘上所有 target === colorKey 且空的目标格，按到 (seedR, seedC) 的曼哈顿距离排序
function findEmptyTargetsSortedByDist(board, colorKey, seedR, seedC) {
  const targets = []
  for (let rr = 0; rr < board.length; rr++) {
    for (let cc = 0; cc < board[rr].length; cc++) {
      const t = board[rr][cc]
      if (t.target === colorKey && !t.current && !t.locked) {
        targets.push([rr, cc])
      }
    }
  }
  targets.sort((a, b) =>
    Math.abs(a[0] - seedR) + Math.abs(a[1] - seedC) -
    (Math.abs(b[0] - seedR) + Math.abs(b[1] - seedC))
  )
  return targets
}

// 托盘归一化：非空槽移到前面，同色聚合，保留每种颜色最早出现的顺序
function normalizeSlots(arr) {
  const beads = arr.filter((s) => s !== null)
  const orderMap = new Map()
  beads.forEach((b, i) => {
    if (!orderMap.has(b.colorKey)) orderMap.set(b.colorKey, i)
  })
  beads.sort((a, b) => {
    const oa = orderMap.get(a.colorKey) || 0
    const ob = orderMap.get(b.colorKey) || 0
    return oa - ob
  })
  const out = new Array(TRAY_SLOT_COUNT).fill(null)
  beads.forEach((b, i) => {
    if (i < TRAY_SLOT_COUNT) out[i] = b
  })
  return out
}

Page({
  data: {
    levelId: '',
    levelName: '',
    total: 0,
    locked: 0,
    slots: [],              // (SlotBead|null)[24]
    slotsFilled: 0,
    selection: null,        // { kind:'board', colorKey, cells:[[r,c]...] } | { kind:'slot', colorKey, slotIdxs:[i...] } | null
    selectionCount: 0,
    boardCssPx: 300,
    tip: '点错位豆选中一片同色 · 锁定豆不响应',
    showCompletion: false,
    canUndo: false,
    scale: 1, tx: 0, ty: 0, zoomed: false,
    statsText: '',
  },

  level: null,
  board: null,
  paletteByKey: null,
  boardCssPx: 300,
  cellCssPx: 0,
  dpr: 2,
  ctxStatic: null,
  ctxBeads: null,
  ctxAnim: null,
  destroyed: false,
  // 手势
  gestureMode: 'none',
  _tapStart: null,
  pinchStartDist: 0, pinchStartScale: 1, pinchStartMid: null,
  pinchStartTx: 0, pinchStartTy: 0,
  MIN_SCALE: 1, MAX_SCALE: 4,
  // 历史
  history: [],

  onLoad(query) {
    const levelId = query.id || 'heart-16'
    const level = getLevelById(levelId) || storage.getCustomLevelById(levelId)
    if (!level) {
      wx.showToast({ title: '关卡不存在', icon: 'none' })
      wx.navigateBack()
      return
    }
    this.level = level
    this.paletteByKey = {}
    for (const c of level.colors) this.paletteByKey[c.key] = c.hex

    // 初始托盘为空 —— 玩家自己从棋盘搬进去
    const st = buildScrambledState(level, 0)
    this.board = st.board
    const slots = new Array(TRAY_SLOT_COUNT).fill(null)

    const screen = app.globalData.screen || { width: 375, pixelRatio: 2 }
    this.dpr = screen.pixelRatio || 2
    const marginPx = (40 / 750) * screen.width
    const maxPx = screen.width - marginPx * 2
    const cellCssPx = Math.max(4, Math.floor(maxPx / level.size))
    const boardCssPx = cellCssPx * level.size
    this.cellCssPx = cellCssPx
    this.boardCssPx = boardCssPx

    const total = totalTargets(this.board)
    const locked = countLocked(this.board)

    // 步数 / 计时
    this.stepCount = 0
    this.startTime = Date.now()

    this.setData({
      levelId,
      levelName: level.name,
      total,
      locked,
      slots,
      slotsFilled: 0,
      boardCssPx,
    }, () => {
      wx.setNavigationBarTitle({ title: '修复 · ' + level.name })
      this.initCanvases()
    })
  },

  onUnload() { this.destroyed = true },

  // ---------------- 画布 ----------------

  initCanvases() {
    const dpr = this.dpr
    const cssPx = this.boardCssPx
    const q = wx.createSelectorQuery().in(this)
    q.select('#cv-static').fields({ node: true, size: true })
    q.select('#cv-beads').fields({ node: true, size: true })
    q.select('#cv-anim').fields({ node: true, size: true })
    q.exec((res) => {
      if (!res[0] || !res[0].node) return
      const setup = (info) => {
        const cvs = info.node
        cvs.width = cssPx * dpr
        cvs.height = cssPx * dpr
        const ctx = cvs.getContext('2d')
        ctx.scale(dpr, dpr)
        return ctx
      }
      this.ctxStatic = setup(res[0])
      this.ctxBeads = setup(res[1])
      this.ctxAnim = setup(res[2])
      this.drawStatic()
      this.drawAllBeads()
      this.drawSelectionOverlay()
    })
  },

  drawStatic() {
    const ctx = this.ctxStatic
    if (!ctx) return
    ctx.clearRect(0, 0, this.boardCssPx, this.boardCssPx)
    const cell = this.cellCssPx
    for (let r = 0; r < this.board.length; r++) {
      for (let c = 0; c < this.board[r].length; c++) {
        const t = this.board[r][c].target
        if (!t) continue
        drawEmptySlot(ctx, c * cell, r * cell, cell, this.paletteByKey[t])
      }
    }
  },

  drawAllBeads() {
    const ctx = this.ctxBeads
    if (!ctx) return
    ctx.clearRect(0, 0, this.boardCssPx, this.boardCssPx)
    const cell = this.cellCssPx
    for (let r = 0; r < this.board.length; r++) {
      for (let c = 0; c < this.board[r].length; c++) {
        const cd = this.board[r][c]
        if (cd.current) {
          const beadSize = cell * 0.9
          const off = (cell - beadSize) / 2
          drawBead(ctx, c * cell + off, r * cell + off, beadSize, this.paletteByKey[cd.current], cd.locked)
        }
      }
    }
  },

  // 单格重画（避免整板 redraw）
  paintCellBead(r, c) {
    const ctx = this.ctxBeads
    if (!ctx) return
    const cell = this.cellCssPx
    ctx.clearRect(c * cell, r * cell, cell, cell)
    const cd = this.board[r][c]
    if (!cd.current) return
    const beadSize = cell * 0.9
    const off = (cell - beadSize) / 2
    drawBead(ctx, c * cell + off, r * cell + off, beadSize, this.paletteByKey[cd.current], cd.locked)
  },

  // 选中高亮 —— board 选中的每颗豆子都描亮黄色边框
  drawSelectionOverlay() {
    const ctx = this.ctxAnim
    if (!ctx) return
    ctx.clearRect(0, 0, this.boardCssPx, this.boardCssPx)
    const sel = this.data.selection
    if (!sel || sel.kind !== 'board') return
    const cell = this.cellCssPx
    ctx.strokeStyle = '#FFD93D'
    ctx.lineWidth = Math.max(2, cell * 0.12)
    const halfLw = ctx.lineWidth / 2
    for (const [r, c] of sel.cells) {
      ctx.strokeRect(c * cell + halfLw, r * cell + halfLw, cell - ctx.lineWidth, cell - ctx.lineWidth)
    }
  },

  // ---------------- 撤销 ----------------

  pushHistory() {
    this.history.push({
      board: cloneBoard(this.board),
      slots: this.data.slots.slice(),
    })
    if (this.history.length > MAX_HISTORY) this.history.shift()
    if (!this.data.canUndo) this.setData({ canUndo: true })
  },

  onUndo() {
    const prev = this.history.pop()
    if (!prev) {
      wx.showToast({ title: '没有可撤销的', icon: 'none' })
      return
    }
    wx.vibrateShort({ type: 'light' })
    this.board = prev.board
    this.setData({
      slots: prev.slots,
      slotsFilled: prev.slots.filter(Boolean).length,
      locked: countLocked(this.board),
      selection: null,
      selectionCount: 0,
      canUndo: this.history.length > 0,
      tip: '点错位豆选中一片同色 · 锁定豆不响应',
    })
    this.drawAllBeads()
    this.drawSelectionOverlay()
  },

  onRestart() {
    this.history = []
    this.stepCount = 0
    this.startTime = Date.now()
    const st = buildScrambledState(this.level, 0)
    this.board = st.board
    const slots = new Array(TRAY_SLOT_COUNT).fill(null)
    this.setData({
      slots,
      slotsFilled: 0,
      locked: countLocked(this.board),
      selection: null,
      selectionCount: 0,
      canUndo: false,
      showCompletion: false,
      scale: 1, tx: 0, ty: 0, zoomed: false,
      tip: '点错位豆选中一片同色 · 锁定豆不响应',
      statsText: '',
    })
    this.drawStatic()
    this.drawAllBeads()
    this.drawSelectionOverlay()
  },

  // ---------------- 手势 ----------------

  onTouchStart(e) {
    if (this.data.showCompletion) return
    const touches = e.touches
    if (touches.length >= 2) {
      this.gestureMode = 'zoom'
      const t1 = touches[0], t2 = touches[1]
      this.pinchStartDist = Math.hypot(
        (t2.clientX || t2.pageX) - (t1.clientX || t1.pageX),
        (t2.clientY || t2.pageY) - (t1.clientY || t1.pageY)
      )
      this.pinchStartScale = this.data.scale
      this.pinchStartTx = this.data.tx
      this.pinchStartTy = this.data.ty
      this.pinchStartMid = {
        x: ((t1.clientX || t1.pageX) + (t2.clientX || t2.pageX)) / 2,
        y: ((t1.clientY || t1.pageY) + (t2.clientY || t2.pageY)) / 2,
      }
      return
    }
    this.gestureMode = 'tap'
    this._tapStart = { x: touches[0].x, y: touches[0].y }
  },

  onTouchMove(e) {
    if (this.data.showCompletion) return
    const touches = e.touches
    if (this.gestureMode === 'zoom' && touches.length >= 2) {
      const t1 = touches[0], t2 = touches[1]
      const dist = Math.hypot(
        (t2.clientX || t2.pageX) - (t1.clientX || t1.pageX),
        (t2.clientY || t2.pageY) - (t1.clientY || t1.pageY)
      )
      if (this.pinchStartDist < 1) return
      const rawScale = this.pinchStartScale * (dist / this.pinchStartDist)
      const scale = Math.max(this.MIN_SCALE, Math.min(this.MAX_SCALE, rawScale))
      const mx = ((t1.clientX || t1.pageX) + (t2.clientX || t2.pageX)) / 2
      const my = ((t1.clientY || t1.pageY) + (t2.clientY || t2.pageY)) / 2
      const dx = mx - this.pinchStartMid.x
      const dy = my - this.pinchStartMid.y
      let tx = this.pinchStartTx + dx
      let ty = this.pinchStartTy + dy
      const board = this.boardCssPx
      const maxOff = board * (scale - 1)
      tx = Math.max(-maxOff, Math.min(0, tx))
      ty = Math.max(-maxOff, Math.min(0, ty))
      this.setData({ scale, tx, ty, zoomed: scale > 1.01 || tx !== 0 || ty !== 0 })
      return
    }
    if (this.gestureMode === 'tap' && this._tapStart) {
      const t = touches[0]
      const dx = t.x - this._tapStart.x
      const dy = t.y - this._tapStart.y
      if (dx * dx + dy * dy > 64) this.gestureMode = 'drag'
    }
  },

  onTouchEnd(e) {
    const rem = (e.touches || []).length
    if (this.gestureMode === 'tap' && rem === 0 && this._tapStart) {
      const p = this.viewportToCanvas(this._tapStart.x, this._tapStart.y)
      this.handleBoardTap(p.x, p.y)
    }
    if (rem === 0) {
      this.gestureMode = 'none'
      this._tapStart = null
    }
  },

  onResetZoom() {
    this.setData({ scale: 1, tx: 0, ty: 0, zoomed: false })
  },

  viewportToCanvas(vx, vy) {
    const s = this.data.scale || 1
    return { x: (vx - (this.data.tx || 0)) / s, y: (vy - (this.data.ty || 0)) / s }
  },

  // ---------------- 核心：棋盘点击 ----------------

  handleBoardTap(cssX, cssY) {
    const cell = this.cellCssPx
    const size = this.level.size
    if (cssX < 0 || cssY < 0) return
    const c = Math.floor(cssX / cell)
    const r = Math.floor(cssY / cell)
    if (r < 0 || c < 0 || r >= size || c >= size) return
    const cd = this.board[r][c]
    if (!cd.target) return  // 非目标格（棋盘外区域），忽略

    const sel = this.data.selection

    // --- Case A: 已选中托盘豆 → 试放到 (r,c) ---
    if (sel && sel.kind === 'slot') {
      if (cd.locked) { this.flashTip('已锁定'); return }
      // 目标格上还有别的错位豆 —— 改为选中它们（覆盖选中）
      if (cd.current) {
        const blob = collectSameColorBlob(this.board, r, c, cd.current)
        this.setSelectionBoard(cd.current, blob)
        return
      }
      // 空目标格，颜色对得上才能放
      if (cd.target !== sel.colorKey) {
        this.flashTip('颜色不匹配')
        return
      }
      // 从选中的这批托盘豆 → 就近吸附落位
      const targets = findEmptyTargetsSortedByDist(this.board, sel.colorKey, r, c)
      if (!targets.length) return
      this.pushHistory()
      const count = Math.min(targets.length, sel.slotIdxs.length)
      const nextSlots = this.data.slots.slice()
      const changed = []
      for (let i = 0; i < count; i++) {
        const [tr, tc] = targets[i]
        nextSlots[sel.slotIdxs[i]] = null
        this.board[tr][tc].current = sel.colorKey
        if (this.board[tr][tc].target === sel.colorKey) this.board[tr][tc].locked = true
        changed.push([tr, tc])
      }
      const normalized = normalizeSlots(nextSlots)
      wx.vibrateShort({ type: 'light' })
      audio.play('pop')
      this.stepCount++
      for (const [tr, tc] of changed) this.paintCellBead(tr, tc)
      this.setData({
        slots: normalized,
        slotsFilled: normalized.filter(Boolean).length,
        locked: countLocked(this.board),
        selection: null,
        selectionCount: 0,
      })
      this.drawSelectionOverlay()
      this.checkCompletion()
      return
    }

    // --- Case B: 已选中棋盘一片 ---
    if (sel && sel.kind === 'board') {
      // 点了选中区域里的任一颗 → 取消选中
      const already = sel.cells.some(([rr, cc]) => rr === r && cc === c)
      if (already) {
        this.setData({ selection: null, selectionCount: 0 })
        this.drawSelectionOverlay()
        return
      }
      if (cd.locked) return
      // 点了另一颗错位豆 → 改为选中新豆的 blob
      if (cd.current) {
        const blob = collectSameColorBlob(this.board, r, c, cd.current)
        this.setSelectionBoard(cd.current, blob)
        return
      }
      // 空目标格 → 尝试就近吸附落位
      if (cd.target !== sel.colorKey) {
        this.flashTip('颜色不匹配')
        return
      }
      const targets = findEmptyTargetsSortedByDist(this.board, sel.colorKey, r, c)
      if (!targets.length) return
      this.pushHistory()
      const count = Math.min(targets.length, sel.cells.length)
      const changed = []
      for (let i = 0; i < count; i++) {
        const [br, bc] = sel.cells[i]
        const [tr, tc] = targets[i]
        this.board[br][bc].current = null
        this.board[br][bc].locked = false
        this.board[tr][tc].current = sel.colorKey
        if (this.board[tr][tc].target === sel.colorKey) this.board[tr][tc].locked = true
        changed.push([br, bc], [tr, tc])
      }
      wx.vibrateShort({ type: 'light' })
      audio.play('pop')
      this.stepCount++
      for (const [rr, cc] of changed) this.paintCellBead(rr, cc)
      this.setData({
        locked: countLocked(this.board),
        selection: null,
        selectionCount: 0,
      })
      this.drawSelectionOverlay()
      this.checkCompletion()
      return
    }

    // --- Case C: 无选中 → 选中一片同色错位豆 ---
    if (cd.locked || !cd.current) return
    const blob = collectSameColorBlob(this.board, r, c, cd.current)
    this.setSelectionBoard(cd.current, blob)
  },

  setSelectionBoard(colorKey, cells) {
    if (!cells.length) return
    wx.vibrateShort({ type: 'light' })
    this.setData({
      selection: { kind: 'board', colorKey, cells },
      selectionCount: cells.length,
      tip: '选中 ' + cells.length + ' 颗错位豆 · 点空槽收纳，或点匹配色空格',
    })
    this.drawSelectionOverlay()
  },

  // ---------------- 托盘点击 ----------------

  onSlotTap(e) {
    if (this.data.showCompletion) return
    const idx = +e.currentTarget.dataset.i
    const slot = this.data.slots[idx]
    const sel = this.data.selection

    // 空槽
    if (!slot) {
      if (!sel || sel.kind !== 'board') {
        this.flashTip('先点棋盘上一颗错位豆')
        return
      }
      // 把选中的棋盘豆一批扔进托盘
      const emptyCount = this.data.slots.filter((s) => s === null).length
      if (emptyCount === 0) { this.flashTip('托盘满了'); return }
      this.pushHistory()
      const nextSlots = this.data.slots.slice()
      let placed = 0
      const changed = []
      for (const [br, bc] of sel.cells) {
        const freeIdx = nextSlots.findIndex((s) => s === null)
        if (freeIdx < 0) break
        nextSlots[freeIdx] = {
          colorKey: sel.colorKey,
          hex: this.paletteByKey[sel.colorKey],
          fromRow: br,
          fromCol: bc,
        }
        this.board[br][bc].current = null
        this.board[br][bc].locked = false
        changed.push([br, bc])
        placed++
      }
      if (placed === 0) {
        this.history.pop()
        return
      }
      const normalized = normalizeSlots(nextSlots)
      wx.vibrateShort({ type: 'light' })
      audio.play('pop')
      this.stepCount++
      for (const [rr, cc] of changed) this.paintCellBead(rr, cc)
      this.setData({
        slots: normalized,
        slotsFilled: normalized.filter(Boolean).length,
        selection: null,
        selectionCount: 0,
        tip: '点错位豆选中一片同色 · 或点托盘同色批量归位',
      })
      this.drawSelectionOverlay()
      return
    }

    // 点非空槽 → 选中该颜色的所有托盘豆
    const sameIdxs = []
    for (let i = 0; i < this.data.slots.length; i++) {
      const s = this.data.slots[i]
      if (s && s.colorKey === slot.colorKey) sameIdxs.push(i)
    }
    // 已经是同一个选择 → 取消
    if (
      sel && sel.kind === 'slot' &&
      sel.slotIdxs.length === sameIdxs.length &&
      sel.slotIdxs.every((v, i) => v === sameIdxs[i])
    ) {
      this.setData({ selection: null, selectionCount: 0 })
      this.drawSelectionOverlay()
      return
    }
    wx.vibrateShort({ type: 'light' })
    this.setData({
      selection: { kind: 'slot', colorKey: slot.colorKey, slotIdxs: sameIdxs },
      selectionCount: sameIdxs.length,
      tip: '选中 ' + sameIdxs.length + ' 颗托盘豆 · 点匹配色空格批量归位',
    })
    this.drawSelectionOverlay()
  },

  // ---------------- 收尾 ----------------

  checkCompletion() {
    if (this.data.locked >= this.data.total && this.data.total > 0) {
      wx.vibrateShort({ type: 'medium' })
      audio.play('complete')
      const elapsedMs = Date.now() - this.startTime
      const statsText = this.stepCount + ' 步 · ' + formatDuration(elapsedMs)
      storage.markCompleted(this.data.levelId || (this.level && this.level.id))
      setTimeout(() => {
        if (this.destroyed) return
        this.setData({ showCompletion: true, statsText })
      }, 400)
    }
  },

  flashTip(text) {
    audio.play('error')
    this.setData({ tip: text })
    setTimeout(() => {
      if (this.destroyed) return
      this.setData({ tip: '点错位豆选中一片同色 · 锁定豆不响应' })
    }, 1200)
  },

  onExit() { wx.navigateBack() },

  onShareAppMessage() {
    return {
      title: '来修复这关：' + this.data.levelName + ' · ' + this.data.total + ' 颗豆归位',
      path: '/pages/repair/repair?id=' + this.data.levelId,
    }
  },
  onShareTimeline() {
    return {
      title: '拼豆修复模式 · ' + this.data.levelName,
      query: 'id=' + this.data.levelId,
    }
  },

  noop() {},
})
