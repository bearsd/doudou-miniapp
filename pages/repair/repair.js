// pages/repair/repair.js —— 修复模式（错位棋盘 + 复原）
//
// 交互：
//   - 点棋盘上一颗未锁定的豆子 → 选中（高亮）
//   - 再点棋盘上另一格 → 交换两颗豆子（或把选中豆子放到空位）
//   - 或点托盘 → 选中托盘豆子 → 再点棋盘空位 → 放进去
//   - 任何时候，若某格 current === target 就自动锁定
//   - 全锁定 → 完成
//
const app = getApp()
const {
  getLevelById, buildScrambledState, countLocked, totalTargets,
} = require('../../core/index.js')
const { drawBead, drawEmptySlot, roundRectPath } = require('../../utils/bead.js')
const storage = require('../../utils/storage.js')

Page({
  data: {
    levelName: '',
    total: 0,
    locked: 0,
    tray: [],           // [{ colorKey, hex }] —— 托盘上的豆子
    selection: null,    // { kind:'board', r, c } | { kind:'tray', idx } | null
    boardCssPx: 300,
    tip: '点一颗错位的豆子，把它拖回正确的位置',
    showCompletion: false,
    scale: 1, tx: 0, ty: 0, zoomed: false,
  },

  level: null,
  board: null,          // RepairBoard: [{target, current, locked}][][]
  paletteByKey: null,
  boardCssPx: 300,
  cellCssPx: 0,
  dpr: 2,
  ctxStatic: null,
  ctxBeads: null,
  ctxAnim: null,
  destroyed: false,
  gestureMode: 'none',
  pinchStartDist: 0, pinchStartScale: 1, pinchStartMid: null,
  pinchStartTx: 0, pinchStartTy: 0,
  MIN_SCALE: 1, MAX_SCALE: 4,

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

    const st = buildScrambledState(level, Math.min(4, Math.ceil(level.size * level.size * 0.02)))
    this.board = st.board
    const tray = st.traySeeds.map((s) => ({
      colorKey: s.colorKey,
      hex: this.paletteByKey[s.colorKey],
    }))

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

    this.setData({
      levelName: level.name,
      total,
      locked,
      tray,
      boardCssPx,
    }, () => {
      wx.setNavigationBarTitle({ title: '修复 · ' + level.name })
      this.initCanvases()
    })
  },

  onUnload() { this.destroyed = true },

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
        const cellData = this.board[r][c]
        if (cellData.current) {
          const beadSize = cell * 0.9
          const off = (cell - beadSize) / 2
          drawBead(ctx, c * cell + off, r * cell + off, beadSize, this.paletteByKey[cellData.current], cellData.locked)
        }
      }
    }
    // 画选中高亮
    this.drawSelectionAnim()
  },

  paintCellBead(r, c) {
    const ctx = this.ctxBeads
    if (!ctx) return
    const cell = this.cellCssPx
    ctx.clearRect(c * cell, r * cell, cell, cell)
    const cellData = this.board[r][c]
    if (!cellData.current) return
    const beadSize = cell * 0.9
    const off = (cell - beadSize) / 2
    drawBead(ctx, c * cell + off, r * cell + off, beadSize, this.paletteByKey[cellData.current], cellData.locked)
  },

  // 选中高亮 —— 画在 anim 层
  drawSelectionAnim() {
    const ctx = this.ctxAnim
    if (!ctx) return
    ctx.clearRect(0, 0, this.boardCssPx, this.boardCssPx)
    const sel = this.data.selection
    if (!sel || sel.kind !== 'board') return
    const cell = this.cellCssPx
    const x = sel.c * cell
    const y = sel.r * cell
    ctx.strokeStyle = '#FFD93D'
    ctx.lineWidth = 3
    ctx.strokeRect(x + 1.5, y + 1.5, cell - 3, cell - 3)
  },

  // ---- 手势 ----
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
    this._tapStart = touches[0]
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
    // 单指移动超过 8px 视为拖动，取消 tap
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

  handleBoardTap(cssX, cssY) {
    const cell = this.cellCssPx
    const size = this.level.size
    if (cssX < 0 || cssY < 0) return
    const c = Math.floor(cssX / cell)
    const r = Math.floor(cssY / cell)
    if (r < 0 || c < 0 || r >= size || c >= size) return
    const cellData = this.board[r][c]
    // 没目标格（本来就空的），忽略
    if (!cellData.target) return

    const sel = this.data.selection

    // 情况 1: 已选中一颗托盘豆子 → 试着放到棋盘 (r,c)
    if (sel && sel.kind === 'tray') {
      const trayItem = this.data.tray[sel.idx]
      if (!trayItem) return
      if (cellData.locked) {
        this.flashTip('这一颗已锁定')
        return
      }
      // 目标格上如果有豆子 → 把它推回托盘再放
      if (cellData.current) {
        const displaced = cellData.current
        this.board[r][c].current = trayItem.colorKey
        this.autoLockCell(r, c)
        this.paintCellBead(r, c)
        const nextTray = this.data.tray.slice()
        nextTray.splice(sel.idx, 1)
        nextTray.push({ colorKey: displaced, hex: this.paletteByKey[displaced] })
        this.setData({ tray: nextTray, selection: null, locked: countLocked(this.board) })
      } else {
        // 空位直接放
        this.board[r][c].current = trayItem.colorKey
        this.autoLockCell(r, c)
        this.paintCellBead(r, c)
        const nextTray = this.data.tray.slice()
        nextTray.splice(sel.idx, 1)
        this.setData({ tray: nextTray, selection: null, locked: countLocked(this.board) })
      }
      wx.vibrateShort({ type: 'light' })
      this.drawSelectionAnim()
      this.checkCompletion()
      return
    }

    // 情况 2: 已选中棋盘一格 → 试着交换
    if (sel && sel.kind === 'board') {
      if (sel.r === r && sel.c === c) {
        // 点自己 = 取消选中
        this.setData({ selection: null })
        this.drawSelectionAnim()
        return
      }
      const from = this.board[sel.r][sel.c]
      const to = this.board[r][c]
      if (to.locked) {
        this.flashTip('这一颗已锁定')
        return
      }
      // 交换 current
      const tmp = to.current
      to.current = from.current
      from.current = tmp
      this.autoLockCell(sel.r, sel.c)
      this.autoLockCell(r, c)
      this.paintCellBead(sel.r, sel.c)
      this.paintCellBead(r, c)
      this.setData({ selection: null, locked: countLocked(this.board) })
      wx.vibrateShort({ type: 'light' })
      this.drawSelectionAnim()
      this.checkCompletion()
      return
    }

    // 情况 3: 没有选中 → 尝试选中当前格
    if (cellData.locked) {
      this.flashTip('这颗已锁定')
      return
    }
    if (!cellData.current) {
      // 空位又没选中什么 → 忽略
      return
    }
    this.setData({ selection: { kind: 'board', r, c } })
    wx.vibrateShort({ type: 'light' })
    this.drawSelectionAnim()
  },

  onSelectTray(e) {
    const idx = +e.currentTarget.dataset.i
    if (this.data.showCompletion) return
    const sel = this.data.selection
    // 已经选中同一颗 → 取消
    if (sel && sel.kind === 'tray' && sel.idx === idx) {
      this.setData({ selection: null })
      return
    }
    wx.vibrateShort({ type: 'light' })
    this.setData({ selection: { kind: 'tray', idx } })
    // 托盘选中不需要在棋盘上画高亮，anim 层清空
    this.drawSelectionAnim()
  },

  autoLockCell(r, c) {
    const cellData = this.board[r][c]
    if (cellData.current && cellData.current === cellData.target) {
      cellData.locked = true
    }
  },

  checkCompletion() {
    const locked = countLocked(this.board)
    const total = this.data.total
    if (locked >= total) {
      // 修复成功 —— 完成
      wx.vibrateShort({ type: 'medium' })
      storage.markCompleted(this.data.levelId || (this.level && this.level.id))
      this.setData({ showCompletion: true })
    }
  },

  flashTip(text) {
    this.setData({ tip: text })
    setTimeout(() => {
      if (this.destroyed) return
      this.setData({ tip: '点一颗错位的豆子，把它拖回正确的位置' })
    }, 1200)
  },

  onExit() { wx.navigateBack() },
  noop() {},
})
