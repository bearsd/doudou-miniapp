// pages/game/game.js —— 主玩法（分层 canvas + 手势 + 局部重画）
//
// 性能三板斧：
// 1. 三层 canvas 分工：
//    - cv-static：空槽底色，一次画完永不重画
//    - cv-beads：已放置的豆子，点一格只清&重画那一格
//    - cv-anim：飞行动画层，rAF 循环，无动画时不画
// 2. floodFill / mirror 都走 core/ 纯 JS 算法
// 3. setData 只传 UI 状态（进度、颜色余量、tip 文案），绝不传大数组
//
const app = getApp()
const {
  LEVELS, getLevelById, countCellsByColor,
  emptyFilled, mirrorTargets, floodFillCells,
} = require('../../core/index.js')
const { drawBead, beadLayout, shade, hexWithAlpha } = require('../../utils/bead.js')
const { drawBoardStatic, BOARD_BG } = require('../../utils/boardDraw.js')
const storage = require('../../utils/storage.js')
const audio = require('../../utils/audio.js')
const boardCoords = require('../../utils/boardCoords.js')
const sparkle = require('../../utils/sparkle.js')

const MAX_HISTORY = 20
const LONG_PRESS_MS = 500
const TAP_MAX_MS = 350

const MIRROR_LABELS = {
  none: 'MIRROR OFF',
  horizontal: 'MIRROR ⇔',
  vertical: 'MIRROR ⇕',
  both: 'MIRROR ✚',
}

function formatDuration(ms) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const m = Math.floor(s / 60)
  const ss = s % 60
  if (m > 0) return m + ' 分 ' + ss + ' 秒'
  return ss + ' 秒'
}

function placedAll(placedCounts, targetCounts) {
  for (const k of Object.keys(targetCounts)) {
    if ((placedCounts[k] || 0) < targetCounts[k]) return false
  }
  return true
}

function cloneFilled(filled) {
  return filled.map((row) => row.slice())
}

Page({
  data: {
    levelId: '',
    levelName: '',
    total: 0,
    placed: 0,
    colors: [],           // [{key, hex, code, remaining}]
    activeKey: '',
    mirror: 'none',
    mirrorLabel: MIRROR_LABELS.none,
    bucket: false,
    tip: '先点一颗豆子选择颜色',
    boardCssPx: 300,
    viewportCssPx: 300,
    canUndo: false,
    activeColorHex: '',
    activeColorCode: '',
    activeColorName: '',
    activeColorRemain: 0,
    ironing: false,
    showCompletion: false,
    statsText: '',
    previewUri: '',
    artworkSaved: false,
    quickFilling: false,
    // 双指缩放/拖动
    scale: 1,
    tx: 0,
    ty: 0,
    zoomed: false,        // scale !== 1 || tx/ty !== 0 时为 true，显示 RESET 按钮
  },

  // ------- 非响应式实例状态（避免 setData 抖动） -------
  level: null,
  filled: null,          // (string|null)[][]（size × size）
  placedCounts: null,    // { [key]: number }
  targetCounts: null,    // { [key]: number }
  paletteByKey: null,    // { [key]: hex }
  // canvas 尺寸
  boardCssPx: 300,
  viewportCssPx: 300,
  cellCssPx: 0,
  dpr: 2,
  // canvas 节点/上下文
  ctxStatic: null,
  ctxBeads: null,
  ctxAnim: null,
  animCanvas: null,
  // 手势
  lastTouchCell: null,   // "r-c" 去重
  touchActive: false,
  // 双指缩放
  gestureMode: 'none',   // 'none' | 'draw' | 'zoom'
  pinchStartDist: 0,
  pinchStartScale: 1,
  pinchStartMid: null,   // {x, y} in viewport coords
  pinchStartTx: 0,
  pinchStartTy: 0,
  // 缩放范围
  MIN_SCALE: 1,
  MAX_SCALE: 4,
  // 动画
  animList: [],
  bounceCells: [],
  flashCells: [],
  animRafId: null,
  history: [],
  codeByKey: null,
  nameByKey: null,
  traySourceByKey: null,
  _longPressTimer: null,
  _pressAt: 0,
  _pressMoved: false,
  _lastTouchBoard: null,
  // 标记页面已卸载，动画回调不再 setData
  destroyed: false,
  // 熨烫后豆子是否已熔合
  beadsMelted: false,
  // 棋盘视口在屏幕上的位置（用于触摸坐标换算）
  boardViewportRect: null,

  onLoad(query) {
    const levelId = query.id || 'heart-16'
    const level = getLevelById(levelId) || storage.getCustomLevelById(levelId)
    if (!level) {
      wx.showToast({ title: '关卡不存在', icon: 'none' })
      wx.navigateBack()
      return
    }
    this.level = level
    this.filled = emptyFilled(level.size)
    this.targetCounts = countCellsByColor(level)
    this.placedCounts = {}
    for (const c of level.colors) this.placedCounts[c.key] = 0
    this.paletteByKey = {}
    this.codeByKey = {}
    this.nameByKey = {}
    this.traySourceByKey = {}
    for (const c of level.colors) {
      this.paletteByKey[c.key] = c.hex
      this.codeByKey[c.key] = c.code
      this.nameByKey[c.key] = c.name
    }

    const screen = app.globalData.screen || { width: 375, pixelRatio: 2 }
    this.dpr = screen.pixelRatio || 2

    const layout = boardCoords.computeBoardLayout(level.size, screen.width, 40)
    this.cellCssPx = layout.cellCssPx
    this.boardCssPx = layout.boardCssPx
    this.viewportCssPx = layout.viewportCssPx

    let initScale = 1
    if (layout.boardOverflow) {
      initScale = layout.viewportCssPx / layout.boardCssPx
      this.MIN_SCALE = initScale
    } else {
      this.MIN_SCALE = 1
    }
    this.syncLiveTransform(initScale, 0, 0)

    const totalTarget = Object.values(this.targetCounts).reduce((a, b) => a + b, 0)
    const firstKey = level.colors[0] ? level.colors[0].key : ''
    const activeMeta = this.buildActiveColorMeta(firstKey)

    this.stepCount = 0
    this.startTime = Date.now()
    this._activeKey = firstKey
    this.history = []
    this.bounceCells = []
    this.flashCells = []

    this.setData({
      levelId,
      levelName: level.name,
      total: totalTarget,
      placed: 0,
      colors: this.buildColorsData(),
      activeKey: firstKey,
      boardCssPx: layout.boardCssPx,
      viewportCssPx: layout.viewportCssPx,
      scale: initScale,
      tx: 0,
      ty: 0,
      zoomed: initScale < 0.999,
      canUndo: false,
      ...activeMeta,
      tip: '先点一颗豆子选择颜色',
    }, () => {
      wx.setNavigationBarTitle({ title: level.name })
      this.refreshBoardViewportRect(() => {
        this.initCanvases()
        wx.nextTick(() => this.refreshTraySourceRect(firstKey))
      })
    })
  },

  refreshBoardViewportRect(cb) {
    boardCoords.queryViewportRect(this, '#board-viewport', (rect) => {
      this.boardViewportRect = rect
      cb && cb()
    })
  },

  refreshTraySourceRect(key, cb) {
    if (!key) {
      cb && cb(null)
      return
    }
    wx.nextTick(() => {
      this.createSelectorQuery()
        .select('#tray-cell-' + key)
        .boundingClientRect((rect) => {
          if (rect && rect.width && rect.height) {
            this.traySourceByKey[key] = rect
          }
          cb && cb(rect || null)
        })
        .exec()
    })
  },

  onUnload() {
    this.destroyed = true
    this.clearLongPressTimer()
    if (this.animRafId && this.animCanvas) {
      this.animCanvas.cancelAnimationFrame(this.animRafId)
      this.animRafId = null
    }
    sparkle.stopSparkle(this, this.animCanvas)
  },

  // 每次页面显示都重查一次 viewport rect —— 避免因导航栏/键盘/系统栏
  // 变化导致缓存 rect 过期，触摸坐标偏移
  onShow() {
    this.refreshBoardViewportRect()
  },

  buildColorsData() {
    const out = []
    for (const c of this.level.colors) {
      const target = this.targetCounts[c.key] || 0
      const placed = this.placedCounts[c.key] || 0
      out.push({
        key: c.key,
        hex: c.hex,
        code: c.code,
        remaining: Math.max(0, target - placed),
      })
    }
    return out
  },

  buildActiveColorMeta(key) {
    if (!key || !this.level) {
      return {
        activeColorHex: '',
        activeColorCode: '',
        activeColorName: '',
        activeColorRemain: 0,
      }
    }
    const c = this.level.colors.find((item) => item.key === key)
    const target = this.targetCounts[key] || 0
    const placed = this.placedCounts[key] || 0
    return {
      activeColorHex: c ? c.hex : '',
      activeColorCode: c ? c.code : '',
      activeColorName: c ? c.name : '',
      activeColorRemain: Math.max(0, target - placed),
    }
  },

  pickNextActiveKey() {
    const colors = this.level.colors
    const startIdx = colors.findIndex((c) => c.key === this._activeKey)
    for (let i = 1; i <= colors.length; i++) {
      const c = colors[(startIdx + i) % colors.length]
      const rem = (this.targetCounts[c.key] || 0) - (this.placedCounts[c.key] || 0)
      if (rem > 0) return c.key
    }
    return this._activeKey
  },

  pushHistory() {
    this.history.push({
      filled: cloneFilled(this.filled),
      placedCounts: Object.assign({}, this.placedCounts),
      activeKey: this._activeKey,
      stepCount: this.stepCount,
    })
    if (this.history.length > MAX_HISTORY) this.history.shift()
    if (!this.data.canUndo) this.setData({ canUndo: true })
  },

  onUndo() {
    if (!this.history.length) return
    wx.vibrateShort({ type: 'light' })
    const prev = this.history.pop()
    this.filled = prev.filled
    this.placedCounts = prev.placedCounts
    this._activeKey = prev.activeKey
    this.stepCount = prev.stepCount
    this.redrawBeadsLayer()
    const placed = Object.values(this.placedCounts).reduce((a, b) => a + b, 0)
    this.setData({
      placed,
      colors: this.buildColorsData(),
      activeKey: prev.activeKey,
      canUndo: this.history.length > 0,
      ...this.buildActiveColorMeta(prev.activeKey),
    }, () => {
      this.refreshTraySourceRect(prev.activeKey)
    })
    this.drawSelectionOverlay(prev.activeKey)
    this.ensureAnimLoop()
  },

  clearLongPressTimer() {
    if (this._longPressTimer) {
      clearTimeout(this._longPressTimer)
      this._longPressTimer = null
    }
  },

  showCellPreview(r, c) {
    const key = this.level.grid[r][c]
    if (!key) return
    const name = this.nameByKey[key] || key
    const code = this.codeByKey[key] || ''
    wx.vibrateShort({ type: 'light' })
    this.setData({ tip: '此格需要：' + code + ' ' + name })
  },

  flashWrongCell(r, c) {
    this.flashCells.push({ r, c, until: Date.now() + 220 })
    wx.vibrateShort({ type: 'medium' })
    this.ensureAnimLoop()
  },

  addBounceCells(cells) {
    const now = Date.now()
    for (const [r, c] of cells) {
      this.bounceCells.push({ r, c, start: now, duration: 80 })
    }
    this.ensureAnimLoop()
  },

  // ------- Canvas 初始化 -------
  initCanvases() {
    const dpr = this.dpr
    const cssPx = this.boardCssPx
    const q = wx.createSelectorQuery().in(this)
    q.select('#cv-static').fields({ node: true, size: true })
    q.select('#cv-beads').fields({ node: true, size: true })
    q.select('#cv-anim').fields({ node: true, size: true })
    q.exec((res) => {
      if (!res || !res[0] || !res[0].node) {
        console.warn('[game] canvas not found', res)
        return
      }
      const setup = (info) => {
        const cvs = info.node
        cvs.width = cssPx * dpr
        cvs.height = cssPx * dpr
        const ctx = cvs.getContext('2d')
        ctx.scale(dpr, dpr)
        return { cvs, ctx }
      }
      const s = setup(res[0])
      const b = setup(res[1])
      const a = setup(res[2])
      this.ctxStatic = s.ctx
      this.ctxBeads = b.ctx
      this.ctxAnim = a.ctx
      this.animCanvas = a.cvs

      this.drawStaticLayer()
      this.drawSelectionOverlay()
      if (this._activeKey) this.ensureAnimLoop()
      // 已填层一开始是空的，无需画
    })
  },

  // ------- 静态层：所有目标格的空槽（初始化一次，选色不重画） -------
  drawStaticLayer() {
    const ctx = this.ctxStatic
    if (!ctx) return
    drawBoardStatic(
      ctx,
      this.boardCssPx,
      this.cellCssPx,
      this.level.grid,
      this.paletteByKey,
      this.codeByKey
    )
  },

  // ------- 动画层：选中色高亮（半透明主色 + 描边 + 呼吸） -------
  paintSelectionOverlay(ctx, activeKey) {
    const active = activeKey !== undefined
      ? activeKey
      : (this._activeKey !== undefined ? this._activeKey : this.data.activeKey)
    if (!active || !ctx || !this.level || !this.filled) return

    const cell = this.cellCssPx
    const grid = this.level.grid
    const size = this.level.size
    const hex = this.paletteByKey[active]
    const pulse = 0.2 + 0.1 * Math.sin(Date.now() / 380)
    const pad = Math.max(0.5, cell * 0.05)
    const radius = (cell - pad * 2) / 2

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (grid[r][c] !== active || this.filled[r][c]) continue
        const x = c * cell + pad
        const y = r * cell + pad
        const s = cell - pad * 2
        ctx.fillStyle = hexWithAlpha(hex, pulse)
        ctx.beginPath()
        ctx.arc(x + s / 2, y + s / 2, radius, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = hex ? shade(hex, -45) : '#FF9EC3'
        ctx.lineWidth = Math.max(1.2, cell * 0.07)
        ctx.beginPath()
        ctx.arc(x + s / 2, y + s / 2, radius, 0, Math.PI * 2)
        ctx.stroke()
      }
    }
  },

  paintFlashAndBounce(ctx) {
    const cell = this.cellCssPx
    const now = Date.now()

    this.flashCells = this.flashCells.filter((f) => f.until > now)
    for (const f of this.flashCells) {
      ctx.strokeStyle = 'rgba(255, 80, 100, 0.9)'
      ctx.lineWidth = Math.max(2, cell * 0.12)
      ctx.strokeRect(
        f.c * cell + 1,
        f.r * cell + 1,
        cell - 2,
        cell - 2
      )
    }

    this.bounceCells = this.bounceCells.filter((b) => now - b.start < b.duration)
    for (const b of this.bounceCells) {
      const p = (now - b.start) / b.duration
      const scale = p < 0.5 ? 1 + p * 0.3 : 1.15 - (p - 0.5) * 0.3
      const layout = beadLayout(cell, false)
      const beadSize = layout.beadSize * scale
      const off = (cell - beadSize) / 2
      const k = this.filled[b.r][b.c]
      if (!k) continue
      drawBead(
        ctx,
        b.c * cell + off,
        b.r * cell + off,
        beadSize,
        this.paletteByKey[k],
        false
      )
    }
  },

  needsAnimLoop() {
    const now = Date.now()
    this.flashCells = (this.flashCells || []).filter((f) => f.until > now)
    this.bounceCells = (this.bounceCells || []).filter((b) => now - b.start < b.duration)
    const hasFly = this.animList.some((a) => !a.done)
    const hasFlash = this.flashCells.length > 0
    const hasBounce = this.bounceCells.length > 0
    const hasSelect = !!this._activeKey && !this.data.ironing && !this.data.showCompletion
    return hasFly || hasFlash || hasBounce || hasSelect
  },

  // 无飞行动画时单独刷新高亮层
  drawSelectionOverlay(activeKey) {
    const ctx = this.ctxAnim
    if (!ctx || this.data.ironing || this.data.showCompletion) return
    if (this.animRafId) return
    ctx.clearRect(0, 0, this.boardCssPx, this.boardCssPx)
    this.paintSelectionOverlay(ctx, activeKey)
    this.paintFlashAndBounce(ctx)
    if (this._activeKey) this.ensureAnimLoop()
  },

  // ------- 已填豆子层：局部更新单格 -------
  paintBeadCell(r, c, hex) {
    const ctx = this.ctxBeads
    if (!ctx) return
    const cell = this.cellCssPx
    const x = c * cell
    const y = r * cell
    ctx.clearRect(x, y, cell, cell)
    const { beadSize, off } = beadLayout(cell, !!this.beadsMelted)
    drawBead(ctx, x + off, y + off, beadSize, hex, !!this.beadsMelted)
  },

  clearBeadCell(r, c) {
    const ctx = this.ctxBeads
    if (!ctx) return
    const cell = this.cellCssPx
    ctx.clearRect(c * cell, r * cell, cell, cell)
  },

  // 完全重画已填层。meltThroughY：熨烫扫光时，该 Y 上方的豆子用熔合态
  redrawBeadsLayer(meltThroughY) {
    const ctx = this.ctxBeads
    if (!ctx) return
    ctx.clearRect(0, 0, this.boardCssPx, this.boardCssPx)
    const cell = this.cellCssPx
    const size = this.level.size
    const allMelted = !!this.beadsMelted
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const k = this.filled[r][c]
        if (!k) continue
        const cy = r * cell + cell / 2
        const melted = allMelted || (meltThroughY != null && cy <= meltThroughY)
        const { beadSize, off } = beadLayout(cell, melted)
        drawBead(ctx, c * cell + off, r * cell + off, beadSize, this.paletteByKey[k], melted)
      }
    }
  },

  // ------- 手势 -------
  onTouchStart(e) {
    if (this.data.ironing || this.data.showCompletion) return
    const touches = e.touches
    if (touches.length >= 2) {
      // 双指 —— 进入 zoom 模式
      this.gestureMode = 'zoom'
      this.touchActive = false
      this.lastTouchCell = null
      // rect 可能是 null（第一次触摸），阻塞查一次；查回来前拒绝这一次 pinch
      // 避免用 (0,0) fallback 导致缩放锚点错在左上角
      if (!this.boardViewportRect) {
        this.refreshBoardViewportRect()
        this.gestureMode = 'none'
        return
      }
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
      const mid = boardCoords.pinchMidToViewport(t1, t2, this.boardViewportRect)
      if (!mid) {
        this.gestureMode = 'none'
        return
      }
      this.pinchStartMid = mid
      return
    }
    // 单指 —— 填色模式（短按/滑动填色，长按预览）
    this.gestureMode = 'draw'
    this.touchActive = true
    this.lastTouchCell = null
    this._pressAt = Date.now()
    this._pressMoved = false
    if (!this.boardViewportRect) this.refreshBoardViewportRect()
    const t = touches[0]
    const p = this.touchToBoardLocal(t)
    this._lastTouchBoard = p
    this.clearLongPressTimer()
    if (p) {
      const cell = this.cellCssPx
      const r = Math.floor(p.y / cell)
      const c = Math.floor(p.x / cell)
      this._longPressTimer = setTimeout(() => {
        if (!this._pressMoved && this.gestureMode === 'draw') {
          this.showCellPreview(r, c)
        }
      }, LONG_PRESS_MS)
    }
  },

  onTouchMove(e) {
    if (this.data.ironing || this.data.showCompletion) return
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
    if (this.gestureMode === 'draw' && this.touchActive) {
      this._pressMoved = true
      this.clearLongPressTimer()
      const t = touches[0]
      const p = this.touchToBoardLocal(t)
      if (p) {
        this._lastTouchBoard = p
        this.handleTouchPoint(p.x, p.y)
      }
    }
  },

  onTouchEnd(e) {
    this.clearLongPressTimer()
    const remaining = (e.touches || []).length
    if (
      remaining === 0 &&
      this.gestureMode === 'draw' &&
      this.touchActive &&
      !this._pressMoved &&
      this._lastTouchBoard &&
      Date.now() - this._pressAt <= TAP_MAX_MS
    ) {
      this.handleTouchPoint(this._lastTouchBoard.x, this._lastTouchBoard.y)
    }
    if (remaining === 0) {
      this.gestureMode = 'none'
      this.touchActive = false
      this.lastTouchCell = null
      this._lastTouchBoard = null
    }
  },

  onResetZoom() {
    wx.vibrateShort({ type: 'light' })
    const initScale = this.MIN_SCALE || 1
    this.syncLiveTransform(initScale, 0, 0)
    this.setData({
      scale: initScale,
      tx: 0,
      ty: 0,
      zoomed: initScale < 0.999,
    })
  },

  // 当前缩放/平移的实时值（setData 异步，pinch 后立即点击需读这里）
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

  // 触摸点 → 棋盘逻辑坐标（clientX + 视口 rect，不能用 touch.x）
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

  // 触点 (cssX, cssY) 相对于 canvas 左上角 → 格 → 尝试填
  handleTouchPoint(cssX, cssY) {
    const cell = this.cellCssPx
    const size = this.level.size
    if (cssX < 0 || cssY < 0) return
    const c = Math.floor(cssX / cell)
    const r = Math.floor(cssY / cell)
    if (r < 0 || c < 0 || r >= size || c >= size) return
    const key = r + '-' + c
    // 拖动时同一格不重触发（bucket 模式除外）
    if (!this.data.bucket && this.lastTouchCell === key) return
    this.lastTouchCell = key

    const active = this.data.activeKey
    if (!active) {
      wx.vibrateShort({ type: 'light' })
      this.setData({ tip: '先点一颗豆子选择颜色' })
      return
    }
    const target = this.level.grid[r][c]
    if (!target) return
    if (this.filled[r][c]) return
    if (target !== active) {
      this.flashWrongCell(r, c)
      return
    }

    // 计算要填的所有 cells（考虑 bucket + mirror）
    let cells
    if (this.data.bucket) {
      cells = floodFillCells(this.level, this.filled, r, c, active)
      if (this.data.mirror !== 'none') {
        const seen = new Set(cells.map(([rr, cc]) => rr + ',' + cc))
        for (const [rr, cc] of cells) {
          const mirrors = mirrorTargets(rr, cc, size, this.data.mirror)
          for (const [mr, mc] of mirrors) {
            const k = mr + ',' + mc
            if (seen.has(k)) continue
            if (this.level.grid[mr][mc] === active && !this.filled[mr][mc]) {
              seen.add(k)
              cells.push([mr, mc])
            }
          }
        }
      }
    } else {
      const mirrors = mirrorTargets(r, c, size, this.data.mirror)
      cells = mirrors.filter(([rr, cc]) =>
        this.level.grid[rr][cc] === active && !this.filled[rr][cc]
      )
    }

    // 不够豆子就截断
    const remaining = (this.targetCounts[active] || 0) - (this.placedCounts[active] || 0)
    if (cells.length > remaining) cells = cells.slice(0, remaining)
    if (!cells.length) return

    this.applyPlacements(cells, active)
  },

  // 应用一批填色：立刻更新数据/画豆子，并触发飞行动画（视觉尾巴）
  applyPlacements(cells, colorKey) {
    this.pushHistory()
    const hex = this.paletteByKey[colorKey]
    for (const [r, c] of cells) {
      this.filled[r][c] = colorKey
    }
    this.placedCounts[colorKey] = (this.placedCounts[colorKey] || 0) + cells.length

    for (const [r, c] of cells) {
      this.paintBeadCell(r, c, hex)
    }

    wx.vibrateShort({ type: 'light' })
    audio.play('pop')
    this.stepCount++
    this.addBounceCells(cells)

    const newPlaced = Object.values(this.placedCounts).reduce((a, b) => a + b, 0)
    const rem = (this.targetCounts[colorKey] || 0) - (this.placedCounts[colorKey] || 0)
    let nextKey = this._activeKey
    if (rem <= 0) {
      nextKey = this.pickNextActiveKey()
      this._activeKey = nextKey
    }

    this.setData({
      placed: newPlaced,
      colors: this.buildColorsData(),
      activeKey: nextKey,
      ...this.buildActiveColorMeta(nextKey),
    }, () => {
      this.refreshTraySourceRect(nextKey)
    })

    this.spawnBeadDrops(cells, hex, colorKey)
    this.ensureAnimLoop()

    if (newPlaced >= this.data.total) {
      this.onCompleted()
    }
  },

  // ------- 飞行动画（cv-anim 层） -------
  //
  // 起点：当前托盘豆子中心换算到棋盘坐标系
  // 终点：目标格中心
  // 每颗 delay = index × 22ms，视觉像连珠
  getTrayBoardStart(colorKey) {
    const rect = this.traySourceByKey && this.traySourceByKey[colorKey]
    const viewport = this.boardViewportRect
    if (!rect || !viewport) {
      return {
        x: this.boardCssPx / 2,
        y: this.boardCssPx + 40,
      }
    }
    const live = this.getLiveTransform()
    const centerX = rect.left + rect.width / 2
    const centerY = rect.top + rect.height / 2
    return boardCoords.viewportToBoard(
      centerX - viewport.left,
      centerY - viewport.top,
      live.scale,
      live.tx,
      live.ty
    )
  },

  spawnBeadDrops(cells, hex, colorKey) {
    if (!this.animCanvas || !this.ctxAnim) return
    const cell = this.cellCssPx
    const start = this.getTrayBoardStart(colorKey)
    const startX = start.x
    const startY = start.y

    const now = Date.now()
    for (let i = 0; i < cells.length; i++) {
      const [r, c] = cells[i]
      const toX = c * cell + cell / 2
      const toY = r * cell + cell / 2
      this.animList.push({
        fromX: startX,
        fromY: startY,
        toX,
        toY,
        hex,
        delay: i * 22,
        start: now,
        duration: 380,
        beadPx: beadLayout(cell, false).beadSize,
        done: false,
      })
    }
    this.ensureAnimLoop()
  },

  ensureAnimLoop() {
    if (this.animRafId) return
    const step = () => {
      if (this.destroyed) return
      this.animRafId = this.animCanvas.requestAnimationFrame(step)
      this.drawAnimFrame()
    }
    this.animRafId = this.animCanvas.requestAnimationFrame(step)
  },

  drawAnimFrame() {
    const ctx = this.ctxAnim
    if (!ctx) return
    ctx.clearRect(0, 0, this.boardCssPx, this.boardCssPx)
    if (!this.data.ironing && !this.data.showCompletion) {
      this.paintSelectionOverlay(ctx)
      this.paintFlashAndBounce(ctx)
    }

    const now = Date.now()
    let alive = 0
    for (const a of this.animList) {
      if (a.done) continue
      const t = now - a.start - a.delay
      if (t < 0) { alive++; continue }
      const dur = a.duration
      if (t >= dur) { a.done = true; continue }
      const p = t / dur
      const arcH = Math.max(30, Math.abs(a.toY - a.fromY) * 0.35 + 20)
      const x = a.fromX + (a.toX - a.fromX) * p
      let y
      if (p < 0.45) {
        const p1 = p / 0.45
        y = a.fromY + (a.toY - arcH - a.fromY) * (1 - (1 - p1) * (1 - p1))
      } else {
        const p2 = (p - 0.45) / 0.55
        y = (a.toY - arcH) + (arcH) * (p2 * p2)
      }
      const scale = p < 0.15
        ? 0.7 + (p / 0.15) * 0.4
        : p < 0.5 ? 1.1 - ((p - 0.15) / 0.35) * 0.1 : 1.0
      const size = a.beadPx * scale
      drawBead(ctx, x - size / 2, y - size / 2, size, a.hex, false)
      alive++
    }

    if (alive === 0) {
      this.animList = this.animList.filter((a) => !a.done)
    } else if (this.animList.length > 200) {
      this.animList = this.animList.filter((a) => !a.done)
    }

    if (!this.needsAnimLoop()) {
      if (this.animRafId) {
        this.animCanvas.cancelAnimationFrame(this.animRafId)
        this.animRafId = null
      }
    }
  },

  // ------- UI 操作 -------
  onSelectColor(e) {
    const key = e.currentTarget.dataset.key
    if (!key) return
    wx.vibrateShort({ type: 'light' })
    const cur = this.data.activeKey
    const next = cur === key ? '' : key
    this._activeKey = next
    this.setData({
      activeKey: next,
      tip: this.buildTip(next, this.data.mirror, this.data.bucket),
      ...this.buildActiveColorMeta(next),
    }, () => {
      this.refreshTraySourceRect(next)
    })
    this.drawSelectionOverlay(next)
    if (next) this.ensureAnimLoop()
  },

  // 一键快拼 —— 逐颗自动放豆子，25ms 一颗（视觉上"哗啦啦"填满），全部结束触发完成
  onQuickFill() {
    if (this.data.quickFilling) return
    if (this.data.ironing || this.data.showCompletion) return
    // 收集所有尚未填的目标格，按颜色分组
    const size = this.level.size
    const byColor = {}
    let total = 0
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const target = this.level.grid[r][c]
        if (target && !this.filled[r][c]) {
          if (!byColor[target]) byColor[target] = []
          byColor[target].push([r, c])
          total++
        }
      }
    }
    if (total === 0) return
    // 按颜色使用量倒序（多的先填，视觉上"背景刷"感）
    const colorGroups = Object.keys(byColor)
      .sort((a, b) => byColor[b].length - byColor[a].length)
      .map((k) => ({ key: k, cells: byColor[k] }))

    this.pushHistory()
    wx.vibrateShort({ type: 'medium' })
    this.setData({ quickFilling: true })
    this._quickAbort = false

    // 每批一种颜色。每批内以"波浪"顺序填：从左上到右下，每 8ms 填一颗
    // 播完当前颜色再开始下一色，每色开始时短促震动
    let gi = 0
    let ci = 0
    // 大关卡节奏加快
    const perCell = total < 100 ? 15 : total < 400 ? 8 : 4

    const flushProgress = () => {
      const placed = Object.values(this.placedCounts).reduce((a, b) => a + b, 0)
      this.setData({
        placed,
        colors: this.buildColorsData(),
      })
    }

    const finishAll = () => {
      // 一次性填完剩下所有
      while (gi < colorGroups.length) {
        const g = colorGroups[gi]
        while (ci < g.cells.length) {
          const [r, c] = g.cells[ci]
          this.filled[r][c] = g.key
          this.placedCounts[g.key] = (this.placedCounts[g.key] || 0) + 1
          this.paintBeadCell(r, c, this.paletteByKey[g.key])
          ci++
        }
        gi++
        ci = 0
      }
      flushProgress()
      this.stepCount++
      audio.play('pop')
      this.setData({ quickFilling: false })
      this._quickAbort = false
      if (placedAll(this.placedCounts, this.targetCounts)) {
        this.onCompleted()
      }
    }

    const step = () => {
      if (this.destroyed) return
      if (this._quickAbort) {
        // 用户点了跳过 → 一次性完成
        finishAll()
        return
      }
      if (gi >= colorGroups.length) {
        // 全部填完
        flushProgress()
        this.stepCount++
        audio.play('pop')
        this.setData({ quickFilling: false })
        if (placedAll(this.placedCounts, this.targetCounts)) {
          this.onCompleted()
        }
        return
      }
      const g = colorGroups[gi]
      // 一次填 batch 颗；batch 大小根据总数动态
      const batch = perCell < 6 ? 4 : perCell < 12 ? 2 : 1
      const doneCells = []
      for (let b = 0; b < batch && ci < g.cells.length; b++, ci++) {
        const [r, c] = g.cells[ci]
        this.filled[r][c] = g.key
        this.placedCounts[g.key] = (this.placedCounts[g.key] || 0) + 1
        this.paintBeadCell(r, c, this.paletteByKey[g.key])
        doneCells.push([r, c])
      }
      // 触发弹起动画 + 音效
      if (doneCells.length > 0) this.addBounceCells(doneCells)
      // 换色时短促震动
      if (ci >= g.cells.length) {
        gi++
        ci = 0
        wx.vibrateShort({ type: 'light' })
      }
      // 每 25 颗刷进度，避免 setData 抖
      if ((ci % 25 === 0) || ci === 0) flushProgress()
      setTimeout(step, perCell)
    }
    setTimeout(step, 50)
  },

  // 快拼中"跳过" —— 立即完成剩余所有格
  onQuickFillSkip() {
    if (!this.data.quickFilling) return
    this._quickAbort = true
    wx.vibrateShort({ type: 'light' })
  },

  onCycleMirror() {
    wx.vibrateShort({ type: 'light' })
    const order = ['none', 'horizontal', 'vertical', 'both']
    const next = order[(order.indexOf(this.data.mirror) + 1) % order.length]
    this.setData({
      mirror: next,
      mirrorLabel: MIRROR_LABELS[next],
      tip: this.buildTip(this.data.activeKey, next, this.data.bucket),
    })
  },

  onToggleBucket() {
    wx.vibrateShort({ type: 'light' })
    const next = !this.data.bucket
    this.setData({
      bucket: next,
      tip: this.buildTip(this.data.activeKey, this.data.mirror, next),
    })
  },

  buildTip(active, mirror, bucket) {
    if (bucket) return '油漆桶：点一个空格填一整片同色'
    if (mirror !== 'none') return '镜像模式：填一格自动同步'
    if (active) return '手指在网格上滑动填色'
    return '先点一颗豆子选择颜色'
  },

  // ------- 完成 -------
  onCompleted() {
    const elapsedMs = Date.now() - this.startTime
    const statsText = this.stepCount + ' 步 · ' + formatDuration(elapsedMs)
    this.completedElapsedMs = elapsedMs
    this.completedSteps = this.stepCount
    this.setData({ ironing: true, statsText })
    wx.vibrateShort({ type: 'medium' })
    audio.play('complete')
    // 保存进度
    storage.markCompleted(this.data.levelId)

    // 熨烫扫光动画（大约 1.8s）→ 完成后再截屏 → 显示完成弹窗
    // 用 finally 保证不论截屏成不成功，弹窗一定会弹出来
    this.runIronScan(1800, () => {
      if (this.destroyed) return
      // 扫光完 → 撒星芒 3s
      sparkle.runSparkle(
        this, this.animCanvas, this.ctxAnim,
        this.boardCssPx, this.filled, this.cellCssPx,
        3000,
        () => {}  // 星芒自己会清 canvas
      )
      // 截屏和撒星并行；截完 800ms 后弹弹窗（让玩家看到闪光高潮）
      const finish = (uri) => {
        if (this.destroyed) return
        this.setData({
          ironing: false,
          showCompletion: true,
          previewUri: uri || '',
          artworkSaved: false,
        })
      }
      this.captureArtwork().then((uri) => setTimeout(() => finish(uri), 800), (e) => {
        console.warn('[game] capture artwork failed', e)
        setTimeout(() => finish(''), 800)
      })
    })
  },

  // 熨烫扫光：暖黄光带 + 光带经过处豆子熔合
  paintCompletionSparkles(ctx, progress) {
    const cell = this.cellCssPx
    const size = this.level.size
    const maxSparkles = 24
    let drawn = 0
    for (let r = 0; r < size && drawn < maxSparkles; r++) {
      for (let c = 0; c < size && drawn < maxSparkles; c++) {
        if (!this.filled[r][c]) continue
        if ((r * 7 + c * 11 + Math.floor(progress * 18)) % 17 !== 0) continue
        const cx = c * cell + cell * (0.35 + ((r + c) % 3) * 0.12)
        const cy = r * cell + cell * (0.32 + ((r * 2 + c) % 3) * 0.12)
        const radius = Math.max(1.4, cell * (0.16 + 0.06 * Math.sin(progress * Math.PI * 8 + r)))
        ctx.save()
        ctx.globalAlpha = 0.5 + 0.45 * Math.sin(progress * Math.PI * 6 + c)
        ctx.strokeStyle = '#FFFFFF'
        ctx.lineWidth = Math.max(1, cell * 0.05)
        ctx.beginPath()
        ctx.moveTo(cx - radius, cy)
        ctx.lineTo(cx + radius, cy)
        ctx.moveTo(cx, cy - radius)
        ctx.lineTo(cx, cy + radius)
        ctx.stroke()
        ctx.restore()
        drawn++
      }
    }
  },

  runIronScan(durationMs, onDone) {
    const ctx = this.ctxAnim
    if (!ctx) { onDone && onDone(); return }
    const cvs = this.animCanvas
    const boardPx = this.boardCssPx
    const bandHeight = boardPx * 0.18
    const start = Date.now()
    const cssPx = boardPx
    let lastMeltRow = -1

    const loop = () => {
      if (this.destroyed) return
      const t = Date.now() - start
      const p = Math.min(1, t / durationMs)
      ctx.clearRect(0, 0, cssPx, cssPx)
      const centerY = -bandHeight / 2 + p * (cssPx + bandHeight)
      const topY = centerY - bandHeight / 2
      const botY = centerY + bandHeight / 2
      const grad = ctx.createLinearGradient(0, topY, 0, botY)
      grad.addColorStop(0.0, 'rgba(255,220,120,0)')
      grad.addColorStop(0.35, 'rgba(255,240,180,0.75)')
      grad.addColorStop(0.5, 'rgba(255,255,220,0.95)')
      grad.addColorStop(0.65, 'rgba(255,240,180,0.75)')
      grad.addColorStop(1.0, 'rgba(255,220,120,0)')
      ctx.fillStyle = grad
      ctx.fillRect(0, topY, cssPx, bandHeight)
      ctx.fillStyle = 'rgba(255,180,80,0.85)'
      ctx.fillRect(0, centerY - 1, cssPx, 2)
      this.paintCompletionSparkles(ctx, p)

      // 光带扫过的行切到熔合态（按行节流，避免每帧全量重画）
      const meltY = centerY
      const meltRow = Math.min(this.level.size - 1, Math.floor(meltY / this.cellCssPx))
      if (meltRow > lastMeltRow) {
        lastMeltRow = meltRow
        this.redrawBeadsLayer(meltY)
      }

      if (p < 1) {
        cvs.requestAnimationFrame(loop)
      } else {
        this.beadsMelted = true
        this.redrawBeadsLayer()
        ctx.clearRect(0, 0, cssPx, cssPx)
        onDone && onDone()
      }
    }
    cvs.requestAnimationFrame(loop)
  },

  // 合成 static + beads 到一张临时 canvas → 存本地文件 → 加进 artworks
  captureArtwork() {
    return new Promise((resolve, reject) => {
      const q = wx.createSelectorQuery().in(this)
      q.select('#cv-capture').fields({ node: true, size: true }).exec((res) => {
        if (!res[0] || !res[0].node) return reject(new Error('capture canvas 未挂载'))
        const cvs = res[0].node
        const cssPx = this.boardCssPx
        const dpr = this.dpr
        cvs.width = cssPx * dpr
        cvs.height = cssPx * dpr
        const ctx = cvs.getContext('2d')
        ctx.scale(dpr, dpr)

        ctx.fillStyle = BOARD_BG
        ctx.fillRect(0, 0, cssPx, cssPx)
        drawBoardStatic(
          ctx,
          cssPx,
          this.cellCssPx,
          this.level.grid,
          this.paletteByKey,
          this.codeByKey
        )
        // 画所有已填豆子（熨烫熔合态）
        const cell = this.cellCssPx
        const size = this.level.size
        for (let r = 0; r < size; r++) {
          for (let c = 0; c < size; c++) {
            const k = this.filled[r][c]
            if (!k) continue
            const { beadSize, off } = beadLayout(cell, true)
            drawBead(ctx, c * cell + off, r * cell + off, beadSize, this.paletteByKey[k], true)
          }
        }

        wx.canvasToTempFilePath({
          canvas: cvs,
          fileType: 'png',
          quality: 1,
          success: (r2) => {
            // 存到用户 files 目录，避免 tempFilePath 过期丢图
            const fs = wx.getFileSystemManager()
            const targetPath = wx.env.USER_DATA_PATH + '/artwork-' + Date.now() + '.png'
            try {
              fs.saveFileSync(r2.tempFilePath, targetPath)
            } catch (e) {
              // 如果 saveFileSync 失败仍存 tempFilePath（可能过期，但至少这次能看）
            }
            const savedPath = targetPath
            const artwork = {
              id: 'aw-' + Date.now(),
              uri: savedPath,
              levelId: this.data.levelId,
              levelName: this.data.levelName,
              levelSize: this.level.size,
              beadTotal: this.data.total,
              steps: this.completedSteps || 0,
              elapsedMs: this.completedElapsedMs || 0,
              createdAt: Date.now(),
              // 存下 filled + level 数据，让"我的作品"页也能开 3D 观摩
              filled: this.filled.map((row) => row.slice()),
              level: {
                id: this.level.id,
                name: this.level.name,
                size: this.level.size,
                colors: this.level.colors,
                grid: this.level.grid,
              },
            }
            // 完成后自动存入"我的作品"（用户可以在完成弹窗里再看到 uri，
            // 也可以进"我的作品"页浏览所有历史）
            storage.saveArtwork(artwork)
            this._pendingArtwork = artwork  // 保留引用便于分享封面
            resolve(savedPath)
          },
          fail: reject,
        }, this)
      })
    })
  },

  onRestart() {
    wx.vibrateShort({ type: 'light' })
    this.filled = emptyFilled(this.level.size)
    for (const c of this.level.colors) this.placedCounts[c.key] = 0
    this.history = []
    this.bounceCells = []
    this.flashCells = []
    this.animList.length = 0
    this.beadsMelted = false
    if (this.ctxAnim) this.ctxAnim.clearRect(0, 0, this.boardCssPx, this.boardCssPx)
    this.redrawBeadsLayer()
    this.stepCount = 0
    this.startTime = Date.now()
    const firstKey = this.level.colors[0] ? this.level.colors[0].key : ''
    this._activeKey = firstKey
    this._pendingArtwork = null
    this.setData({
      placed: 0,
      showCompletion: false,
      colors: this.buildColorsData(),
      activeKey: firstKey,
      canUndo: false,
      ...this.buildActiveColorMeta(firstKey),
      tip: this.buildTip(firstKey, this.data.mirror, this.data.bucket),
      statsText: '',
      previewUri: '',
      artworkSaved: false,
    }, () => {
      this.refreshTraySourceRect(firstKey)
    })
    this.drawSelectionOverlay(firstKey)
    if (firstKey) this.ensureAnimLoop()
  },

  onExit() {
    wx.navigateBack()
  },

  onOpen3D() {
    wx.vibrateShort({ type: 'light' })
    app.globalData.viewer3dPayload = {
      levelId: this.data.levelId,
      levelName: this.data.levelName,
      level: this.level,
      filled: this.filled.map((row) => row.slice()),
      paletteByKey: Object.assign({}, this.paletteByKey),
      ironed: true,
    }
    wx.navigateTo({ url: '/package3d/pages/viewer3d/viewer3d' })
  },

  // 完成弹窗里"保存到我的作品"
  onSaveToGallery() {
    if (this.data.artworkSaved) return
    if (!this._pendingArtwork) {
      wx.showToast({ title: '作品未生成', icon: 'none' })
      return
    }
    storage.saveArtwork(this._pendingArtwork)
    wx.vibrateShort({ type: 'light' })
    audio.play('pop')
    this.setData({ artworkSaved: true })
    wx.showToast({ title: '已保存到我的作品', icon: 'success' })
  },

  // 完成弹窗里"存到手机相册"
  onSaveToAlbum() {
    if (!this.data.previewUri) {
      wx.showToast({ title: '作品未生成', icon: 'none' })
      return
    }
    wx.saveImageToPhotosAlbum({
      filePath: this.data.previewUri,
      success: () => wx.showToast({ title: '已存到相册', icon: 'success' }),
      fail: (e) => {
        if (e.errMsg && e.errMsg.indexOf('auth') >= 0) {
          wx.openSetting({
            success: (res) => {
              if (res.authSetting['scope.writePhotosAlbum']) this.onSaveToAlbum()
            },
          })
        } else {
          wx.showToast({ title: '保存失败', icon: 'none' })
        }
      },
    })
  },

  onShareAppMessage() {
    // 完成后最新一幅作品作为分享封面
    const last = storage.listArtworks()[0]
    const imageUrl = last && last.levelId === this.data.levelId ? last.uri : undefined
    return {
      title: '来拼这关：' + this.data.levelName + ' · ' + this.data.total + ' 颗豆',
      path: '/pages/game/game?id=' + this.data.levelId,
      imageUrl,
    }
  },
  onShareTimeline() {
    return {
      title: '拼豆大师 · ' + this.data.levelName,
      query: 'id=' + this.data.levelId,
    }
  },

  noop() {},
})
