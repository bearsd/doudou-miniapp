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
const { drawBead, hexWithAlpha } = require('../../utils/bead.js')
const { drawBoardStatic } = require('../../utils/boardDraw.js')
const storage = require('../../utils/storage.js')
const audio = require('../../utils/audio.js')
const boardCoords = require('../../utils/boardCoords.js')
const sparkle = require('../../utils/sparkle.js')
const { runBeadFly } = require('../../utils/beadFly.js')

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
    unlockedSlots: 12,      // 前 N 个槽可用；其他显示 🔒，点击弹问答
    selection: null,        // { kind:'board', colorKey, cells:[[r,c]...] } | { kind:'slot', colorKey, slotIdxs:[i...] } | null
    selectionCount: 0,
    boardCssPx: 300,
    viewportCssPx: 300,
    tip: '点错位豆选中一片同色 · 锁定豆不响应',
    showCompletion: false,
    canUndo: false,
    scale: 1, tx: 0, ty: 0, zoomed: false,
    statsText: '',
    guideHand: { show: false, x: 0, y: 0 },
    // 问答弹窗：{ show, question, answer(true/false 期望的正确答案) }
    quiz: null,
  },

  level: null,
  board: null,
  paletteByKey: null,
  boardCssPx: 300,
  viewportCssPx: 300,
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
  boardViewportRect: null,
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
    this.codeByKey = {}
    for (const c of level.colors) {
      this.paletteByKey[c.key] = c.hex
      this.codeByKey[c.key] = c.code
    }

    const st = buildScrambledState(level, 0, 0.4)
    this.board = st.board
    const slots = new Array(TRAY_SLOT_COUNT).fill(null)

    const screen = app.globalData.screen || { width: 375, pixelRatio: 2 }
    this.dpr = screen.pixelRatio || 2
    const layout = boardCoords.computeBoardLayout(level.size, screen.width, 40)
    this.cellCssPx = layout.cellCssPx
    this.boardCssPx = layout.boardCssPx
    this.viewportCssPx = layout.viewportCssPx
    if (layout.boardOverflow) {
      this.MIN_SCALE = layout.viewportCssPx / layout.boardCssPx
    } else {
      this.MIN_SCALE = 1
    }
    this.syncLiveTransform(this.MIN_SCALE, 0, 0)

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
      boardCssPx: layout.boardCssPx,
      viewportCssPx: layout.viewportCssPx,
      scale: this.MIN_SCALE,
      zoomed: this.MIN_SCALE < 0.999,
    }, () => {
      wx.setNavigationBarTitle({ title: '修复 · ' + level.name })
      this.refreshBoardViewportRect(() => {
        this.initCanvases()
      })
    })
  },

  refreshBoardViewportRect(cb) {
    boardCoords.queryViewportRect(this, '#board-viewport', (rect) => {
      this.boardViewportRect = rect
      cb && cb()
    })
  },

  getLiveTransform() {
    return {
      scale: (this._liveScale != null ? this._liveScale : this.data.scale) || 1,
      tx: this._liveTx != null ? this._liveTx : (this.data.tx || 0),
      ty: this._liveTy != null ? this._liveTy : (this.data.ty || 0),
    }
  },

  syncLiveTransform(scale, tx, ty) {
    this._liveScale = scale
    this._liveTx = tx
    this._liveTy = ty
  },

  touchToBoardLocal(touch) {
    const live = this.getLiveTransform()
    return boardCoords.touchToBoardLocal(
      touch,
      this.boardViewportRect,
      live.scale,
      live.tx,
      live.ty
    )
  },

  onUnload() {
    this.destroyed = true
    // 停完成闪光（虽然一般已经跑完了，保险）
    wx.createSelectorQuery().in(this).select('#cv-anim').fields({ node: true }).exec((res) => {
      if (res && res[0] && res[0].node) sparkle.stopSparkle(this, res[0].node)
    })
  },

  // 每次页面显示都重查一次 viewport rect —— 避免因导航栏/键盘/系统栏
  // 变化导致缓存 rect 过期，触摸坐标偏移
  onShow() {
    this.refreshBoardViewportRect && this.refreshBoardViewportRect()
  },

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
      this.maybeShowGuide()
    })
  },

  // 首次进入修复模式时，在棋盘上一颗错位豆的位置显示手指引导
  maybeShowGuide() {
    let seen = false
    try { seen = !!wx.getStorageSync('repair_guide_seen') } catch (e) {}
    if (seen) return
    // 找一颗未锁定的错位豆（current && !locked && current !== target）
    let found = null
    outer: for (let r = 0; r < this.board.length; r++) {
      for (let c = 0; c < this.board[r].length; c++) {
        const cell = this.board[r][c]
        if (cell.current && !cell.locked && cell.current !== cell.target) {
          found = [r, c]
          break outer
        }
      }
    }
    if (!found) return
    const cell = this.cellCssPx
    // 位置：格中心（board-viewport 内的坐标），wxml 里再 -50% -50% 居中
    const x = found[1] * cell + cell / 2
    const y = found[0] * cell + cell / 2
    this.setData({ guideHand: { show: true, x, y } })
  },

  // 玩家做了第一次成功操作后，隐藏引导 + 标记已读
  hideGuideOnce() {
    if (!this.data.guideHand || !this.data.guideHand.show) return
    this.setData({ guideHand: { show: false, x: 0, y: 0 } })
    try { wx.setStorageSync('repair_guide_seen', 1) } catch (e) {}
  },

  drawStatic() {
    const ctx = this.ctxStatic
    if (!ctx) return
    const cell = this.cellCssPx
    const grid = this.board.map((row) => row.map((cd) => cd.target))
    drawBoardStatic(
      ctx,
      this.boardCssPx,
      cell,
      grid,
      this.paletteByKey,
      this.codeByKey
    )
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
          const beadSize = cell * 0.78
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
    const beadSize = cell * 0.78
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
    const st = buildScrambledState(this.level, 0, 0.4)
    this.board = st.board
    const slots = new Array(TRAY_SLOT_COUNT).fill(null)
    this.setData({
      slots,
      slotsFilled: 0,
      unlockedSlots: 12,
      locked: countLocked(this.board),
      selection: null,
      selectionCount: 0,
      canUndo: false,
      showCompletion: false,
      scale: 1, tx: 0, ty: 0, zoomed: false,
      tip: '点错位豆选中一片同色 · 锁定豆不响应',
      statsText: '',
      quiz: null,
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
      this.refreshBoardViewportRect()
      const t1 = touches[0], t2 = touches[1]
      const c1 = boardCoords.getTouchClientXY(t1)
      const c2 = boardCoords.getTouchClientXY(t2)
      if (!c1 || !c2) return
      this.pinchStartDist = Math.hypot(
        c2.clientX - c1.clientX,
        c2.clientY - c1.clientY
      )
      const live = this.getLiveTransform()
      this.pinchStartScale = live.scale
      this.pinchStartTx = live.tx
      this.pinchStartTy = live.ty
      this.pinchStartMid = boardCoords.pinchMidToViewport(t1, t2, this.boardViewportRect) || { vx: 0, vy: 0 }
      return
    }
    this.gestureMode = 'tap'
    if (!this.boardViewportRect) this.refreshBoardViewportRect()
    this._tapStart = touches[0]
  },

  onTouchMove(e) {
    if (this.data.showCompletion) return
    const touches = e.touches
    if (this.gestureMode === 'zoom' && touches.length >= 2) {
      const t1 = touches[0], t2 = touches[1]
      const c1 = boardCoords.getTouchClientXY(t1)
      const c2 = boardCoords.getTouchClientXY(t2)
      if (!c1 || !c2) return
      const dist = Math.hypot(c2.clientX - c1.clientX, c2.clientY - c1.clientY)
      if (this.pinchStartDist < 1) return
      const rawScale = this.pinchStartScale * (dist / this.pinchStartDist)
      const scale = Math.max(this.MIN_SCALE, Math.min(this.MAX_SCALE, rawScale))
      const curMid = boardCoords.pinchMidToViewport(t1, t2, this.boardViewportRect)
      if (!curMid) return
      const moved = boardCoords.computePinchTransform(
        this.pinchStartMid,
        this.pinchStartScale,
        this.pinchStartTx,
        this.pinchStartTy,
        curMid,
        scale
      )
      const clamped = boardCoords.clampBoardTranslate(
        moved.tx,
        moved.ty,
        this.boardCssPx,
        scale,
        this.viewportCssPx
      )
      this.syncLiveTransform(scale, clamped.tx, clamped.ty)
      this.setData({
        scale,
        tx: clamped.tx,
        ty: clamped.ty,
        zoomed: scale > 1.01 || clamped.tx !== 0 || clamped.ty !== 0,
      })
      return
    }
    if (this.gestureMode === 'tap' && this._tapStart) {
      const t = touches[0]
      const start = boardCoords.getTouchClientXY(this._tapStart)
      const cur = boardCoords.getTouchClientXY(t)
      if (!start || !cur) return
      const dx = cur.clientX - start.clientX
      const dy = cur.clientY - start.clientY
      if (dx * dx + dy * dy > 64) this.gestureMode = 'drag'
    }
  },

  onTouchEnd(e) {
    const rem = (e.touches || []).length
    if (this.gestureMode === 'tap' && rem === 0 && this._tapStart) {
      const p = this.touchToBoardLocal(this._tapStart)
      if (p) this.handleBoardTap(p.x, p.y)
    }
    if (rem === 0) {
      this.gestureMode = 'none'
      this._tapStart = null
    }
  },

  onResetZoom() {
    this.syncLiveTransform(1, 0, 0)
    this.setData({ scale: 1, tx: 0, ty: 0, zoomed: false })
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
    this.hideGuideOnce()
  },

  // ---------------- 托盘点击 ----------------

  onSlotTap(e) {
    if (this.data.showCompletion) return
    if (this.data.quiz) return  // 弹窗打开时忽略
    const idx = +e.currentTarget.dataset.i

    // 锁定槽 → 弹问答
    if (idx >= this.data.unlockedSlots) {
      this.openQuiz()
      return
    }

    const slot = this.data.slots[idx]
    const sel = this.data.selection

    // 空槽
    if (!slot) {
      if (!sel || sel.kind !== 'board') {
        this.flashTip('先点棋盘上一颗错位豆')
        return
      }
      // 把选中的棋盘豆一批扔进托盘（只能扔到已解锁的空槽）
      const availableEmpty = this.data.slots
        .slice(0, this.data.unlockedSlots)
        .filter((s) => s === null).length
      if (availableEmpty === 0) { this.flashTip('托盘满了'); return }
      this.pushHistory()
      const nextSlots = this.data.slots.slice()
      let placed = 0
      const changed = []
      const cap = this.data.unlockedSlots
      for (const [br, bc] of sel.cells) {
        // 只在已解锁范围内找空槽
        let freeIdx = -1
        for (let i = 0; i < cap; i++) {
          if (nextSlots[i] === null) { freeIdx = i; break }
        }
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
      // 抛物线飞行动画：从每个源格中心飞向棋盘底部（"掉出画面"，视觉上后续
      // 玩家看到托盘豆子增加，脑补出连续感）
      this.flyBeadsToTray(changed, sel.colorKey)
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

      // 完成闪光星芒 3s
      const filledLike = this.board.map((row) => row.map((c) => c.current))
      // 找 canvas 节点 —— repair 没直接暴露 animCanvas，改用 selector 现查
      wx.createSelectorQuery().in(this)
        .select('#cv-anim').fields({ node: true }).exec((res) => {
          if (res && res[0] && res[0].node) {
            sparkle.runSparkle(
              this, res[0].node, this.ctxAnim,
              this.boardCssPx, filledLike, this.cellCssPx,
              3000, () => {}
            )
          }
        })

      setTimeout(() => {
        if (this.destroyed) return
        this.setData({ showCompletion: true, statsText })
      }, 1200)  // 让闪光有时间展示再弹弹窗
    }
  },

  // 从 changed（棋盘 [r,c] 数组）到托盘的抛物线飞行动画。
  // 目标 Y 取棋盘底 + 40，视觉上"豆子飞出画面掉进托盘"
  flyBeadsToTray(changed, colorKey) {
    if (!this.ctxAnim || !changed || !changed.length) return
    const cell = this.cellCssPx
    const hex = this.paletteByKey[colorKey]
    const tasks = changed.map(([r, c], i) => ({
      fromX: c * cell + cell / 2,
      fromY: r * cell + cell / 2,
      toX: c * cell + cell / 2,
      toY: this.boardCssPx + 60,   // 飞出棋盘底
      hex,
      delay: Math.min(i * 30, 400),
      duration: 480,
      beadPx: cell * 0.78,
    }))
    // 需要 anim canvas node
    wx.createSelectorQuery().in(this)
      .select('#cv-anim').fields({ node: true }).exec((res) => {
        if (!res || !res[0] || !res[0].node) return
        runBeadFly(this, res[0].node, this.ctxAnim, this.boardCssPx, this.boardCssPx, tasks)
      })
  },

  // ---------------- Quiz 弹窗（解锁更多槽） ----------------

  // 题库：{ q: 题目, ans: 正确答案 true/false }
  _quizPool: [
    { q: 'bear6 是不是最厉害的？', ans: true },
    { q: 'bear6 是不是宇宙第一帅？', ans: true },
    { q: 'bear6 会拼豆吗？', ans: true },
    { q: 'bear6 是拼豆大师吗？', ans: true },
    { q: 'bear6 讨厌拼豆吗？', ans: false },
    { q: 'bear6 是不是全世界最聪明的人？', ans: true },
    { q: 'bear6 拼豆技术天下第一吗？', ans: true },
    { q: 'bear6 是不是最会写代码的人？', ans: true },
    { q: 'bear6 会输给别人吗？', ans: false },
    { q: 'bear6 是不是永远都对的？', ans: true },
    { q: 'bear6 需要别人教他拼豆吗?', ans: false },
    { q: 'bear6 是这个拼豆游戏的作者吗？', ans: true },
  ],

  openQuiz() {
    wx.vibrateShort({ type: 'light' })
    const pool = this._quizPool
    const q = pool[Math.floor(Math.random() * pool.length)]
    this.setData({ quiz: { question: q.q, ans: q.ans } })
  },

  onQuizClose() {
    this.setData({ quiz: null })
  },

  onQuizAnswer(e) {
    if (!this.data.quiz) return
    const userAns = e.currentTarget.dataset.ans === 'true'
    const correct = userAns === this.data.quiz.ans
    if (correct) {
      audio.play('complete')
      wx.vibrateShort({ type: 'medium' })
      const next = Math.min(24, this.data.unlockedSlots + 1)
      wx.showToast({ title: '回答正确 +1 槽', icon: 'success' })
      this.setData({ quiz: null, unlockedSlots: next })
    } else {
      audio.play('error')
      wx.vibrateShort({ type: 'medium' })
      const next = Math.max(1, this.data.unlockedSlots - 1)
      wx.showToast({ title: '回答错误 -1 槽', icon: 'none' })
      // 如果收缩后有豆子在被锁定的槽里，收回到棋盘
      this.handleSlotShrink(next)
      this.setData({ quiz: null, unlockedSlots: next })
    }
  },

  // 槽收缩后，被锁定范围内的豆子送回原位（放回棋盘 current）
  handleSlotShrink(newCap) {
    const nextSlots = this.data.slots.slice()
    for (let i = newCap; i < nextSlots.length; i++) {
      const s = nextSlots[i]
      if (!s) continue
      // 找棋盘上原目标位置放回（如果原位现在空）
      const board = this.board
      const r = s.fromRow, c = s.fromCol
      if (board[r] && board[r][c] && !board[r][c].current) {
        board[r][c].current = s.colorKey
        board[r][c].locked = (s.colorKey === board[r][c].target)
        this.paintCellBead(r, c)
      }
      nextSlots[i] = null
    }
    const normalized = normalizeSlots(nextSlots)
    this.setData({
      slots: normalized,
      slotsFilled: normalized.filter(Boolean).length,
      locked: countLocked(this.board),
    })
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
