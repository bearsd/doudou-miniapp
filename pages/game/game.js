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
const { drawBead, drawEmptySlot } = require('../../utils/bead.js')

const MIRROR_LABELS = {
  none: 'MIRROR OFF',
  horizontal: 'MIRROR ⇔',
  vertical: 'MIRROR ⇕',
  both: 'MIRROR ✚',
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
    boardCssPx: 300,      // CSS 像素边长
    ironing: false,
    showCompletion: false,
  },

  // ------- 非响应式实例状态（避免 setData 抖动） -------
  level: null,
  filled: null,          // (string|null)[][]（size × size）
  placedCounts: null,    // { [key]: number }
  targetCounts: null,    // { [key]: number }
  paletteByKey: null,    // { [key]: hex }
  // canvas 尺寸
  boardCssPx: 300,
  cellCssPx: 0,          // 一格 CSS 像素
  dpr: 2,
  // canvas 节点/上下文
  ctxStatic: null,
  ctxBeads: null,
  ctxAnim: null,
  animCanvas: null,
  // 手势
  lastTouchCell: null,   // "r-c" 去重
  touchActive: false,
  // 动画
  animList: [],          // [{fromX, fromY, toX, toY, hex, delay, start, done}]
  animRafId: null,
  // 标记页面已卸载，动画回调不再 setData
  destroyed: false,

  onLoad(query) {
    const levelId = query.id || 'heart-16'
    const level = getLevelById(levelId)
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
    for (const c of level.colors) this.paletteByKey[c.key] = c.hex

    const screen = app.globalData.screen || { width: 375, pixelRatio: 2 }
    this.dpr = screen.pixelRatio || 2

    // 棋盘 CSS 像素：屏幕宽度 - 左右各 20rpx 边距，向下取整为 level.size 的倍数
    // rpx 到 px 的换算：screenWidth px = 750 rpx
    const marginRpx = 40
    const marginPx = (marginRpx / 750) * screen.width
    const maxPx = screen.width - marginPx * 2
    // 每格至少 8px，才好点
    const minCell = 8
    const cellCssPx = Math.max(minCell, Math.floor(maxPx / level.size))
    const boardCssPx = cellCssPx * level.size
    this.cellCssPx = cellCssPx
    this.boardCssPx = boardCssPx

    const totalTarget = Object.values(this.targetCounts).reduce((a, b) => a + b, 0)

    this.setData({
      levelId,
      levelName: level.name,
      total: totalTarget,
      placed: 0,
      colors: this.buildColorsData(),
      activeKey: level.colors[0] ? level.colors[0].key : '',
      boardCssPx,
      tip: '先点一颗豆子选择颜色',
    }, () => {
      wx.setNavigationBarTitle({ title: level.name })
      this.initCanvases()
    })
  },

  onUnload() {
    this.destroyed = true
    if (this.animRafId && this.animCanvas) {
      this.animCanvas.cancelAnimationFrame(this.animRafId)
      this.animRafId = null
    }
  },

  buildColorsData() {
    // 供 wxml 渲染的托盘颜色数据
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
      // 已填层一开始是空的，无需画
    })
  },

  // ------- 静态层：所有目标格的淡底 + 中心小圆点 -------
  drawStaticLayer() {
    const ctx = this.ctxStatic
    if (!ctx) return
    const cell = this.cellCssPx
    const grid = this.level.grid
    const size = this.level.size
    ctx.clearRect(0, 0, this.boardCssPx, this.boardCssPx)
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const key = grid[r][c]
        if (!key) continue
        const hex = this.paletteByKey[key]
        drawEmptySlot(ctx, c * cell, r * cell, cell, hex)
      }
    }
  },

  // ------- 已填豆子层：局部更新单格 -------
  paintBeadCell(r, c, hex) {
    const ctx = this.ctxBeads
    if (!ctx) return
    const cell = this.cellCssPx
    const x = c * cell
    const y = r * cell
    // 先擦掉这一格（可能之前是空的，也可能是要覆盖）
    ctx.clearRect(x, y, cell, cell)
    // 豆子略缩，露出一点边框
    const beadSize = cell * 0.9
    const off = (cell - beadSize) / 2
    drawBead(ctx, x + off, y + off, beadSize, hex, false)
  },

  clearBeadCell(r, c) {
    const ctx = this.ctxBeads
    if (!ctx) return
    const cell = this.cellCssPx
    ctx.clearRect(c * cell, r * cell, cell, cell)
  },

  // 完全重画已填层（restart 用）
  redrawBeadsLayer() {
    const ctx = this.ctxBeads
    if (!ctx) return
    ctx.clearRect(0, 0, this.boardCssPx, this.boardCssPx)
    const cell = this.cellCssPx
    const size = this.level.size
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const k = this.filled[r][c]
        if (!k) continue
        const beadSize = cell * 0.9
        const off = (cell - beadSize) / 2
        drawBead(ctx, c * cell + off, r * cell + off, beadSize, this.paletteByKey[k], false)
      }
    }
  },

  // ------- 手势 -------
  onTouchStart(e) {
    if (this.data.ironing || this.data.showCompletion) return
    this.touchActive = true
    this.lastTouchCell = null
    const t = e.touches[0]
    this.handleTouchPoint(t.x, t.y)
  },

  onTouchMove(e) {
    if (!this.touchActive) return
    if (this.data.ironing || this.data.showCompletion) return
    const t = e.touches[0]
    this.handleTouchPoint(t.x, t.y)
  },

  onTouchEnd() {
    this.touchActive = false
    this.lastTouchCell = null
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
    if (!target) return              // 空格
    if (target !== active) return    // 颜色不对
    if (this.filled[r][c]) return    // 已填过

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
    const hex = this.paletteByKey[colorKey]
    // 1) 更新数据
    for (const [r, c] of cells) {
      this.filled[r][c] = colorKey
    }
    this.placedCounts[colorKey] = (this.placedCounts[colorKey] || 0) + cells.length

    // 2) 立刻在 beads 层画上（用户手感优先）
    for (const [r, c] of cells) {
      this.paintBeadCell(r, c, hex)
    }

    wx.vibrateShort({ type: 'light' })

    // 3) 更新托盘余量 + 进度
    const newPlaced = Object.values(this.placedCounts).reduce((a, b) => a + b, 0)
    this.setData({
      placed: newPlaced,
      colors: this.buildColorsData(),
    })

    // 4) 触发飞行动画（不阻塞填色）
    this.spawnBeadDrops(cells, hex)

    // 5) 完成检测
    if (newPlaced >= this.data.total) {
      this.onCompleted()
    }
  },

  // ------- 飞行动画（cv-anim 层） -------
  //
  // 起点：屏幕正下方（模拟"从托盘弹出"），CSS 内相对棋盘左上角
  // 终点：目标格中心
  // 每颗 delay = index × 22ms，视觉像连珠
  spawnBeadDrops(cells, hex) {
    if (!this.animCanvas || !this.ctxAnim) return
    const cell = this.cellCssPx
    // 起点大致在棋盘底部下方一段（视觉从"托盘方向"飞来）
    const startX = this.boardCssPx / 2
    const startY = this.boardCssPx + 40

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
        beadPx: cell * 0.9,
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

    const now = Date.now()
    let alive = 0
    for (const a of this.animList) {
      if (a.done) continue
      const t = now - a.start - a.delay
      if (t < 0) { alive++; continue }
      const dur = a.duration
      if (t >= dur) { a.done = true; continue }
      // 抛物线：X 线性；Y 分两段(先上升到 arc 顶再下落)
      const p = t / dur
      const arcH = Math.max(30, Math.abs(a.toY - a.fromY) * 0.35 + 20)
      const x = a.fromX + (a.toX - a.fromX) * p
      let y
      if (p < 0.45) {
        const p1 = p / 0.45
        // 抛物线上升段（quad ease-out）
        y = a.fromY + (a.toY - arcH - a.fromY) * (1 - (1 - p1) * (1 - p1))
      } else {
        const p2 = (p - 0.45) / 0.55
        // 下落段（quad ease-in）
        y = (a.toY - arcH) + (arcH) * (p2 * p2)
      }
      // 尺寸缩放：起点 0.7 → 峰值 1.1 → 终点 1.0
      const scale = p < 0.15
        ? 0.7 + (p / 0.15) * 0.4
        : p < 0.5 ? 1.1 - ((p - 0.15) / 0.35) * 0.1 : 1.0
      const size = a.beadPx * scale
      drawBead(ctx, x - size / 2, y - size / 2, size, a.hex, false)
      alive++
    }

    // 清理已 done 的
    if (alive === 0) {
      this.animList.length = 0
      // 停 rAF —— 下次动画再开
      if (this.animRafId) {
        this.animCanvas.cancelAnimationFrame(this.animRafId)
        this.animRafId = null
      }
    } else if (this.animList.length > 200) {
      // 保险：过多历史条目也清一下
      this.animList = this.animList.filter((a) => !a.done)
    }
  },

  // ------- UI 操作 -------
  onSelectColor(e) {
    const key = e.currentTarget.dataset.key
    if (!key) return
    wx.vibrateShort({ type: 'light' })
    const cur = this.data.activeKey
    const next = cur === key ? '' : key
    this.setData({
      activeKey: next,
      tip: this.buildTip(next, this.data.mirror, this.data.bucket),
    })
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
    this.setData({ ironing: true })
    wx.vibrateShort({ type: 'medium' })
    // 保存进度
    const progress = app.globalData.progress || {}
    progress[this.data.levelId] = Date.now()
    app.globalData.progress = progress
    try { wx.setStorageSync('progress', progress) } catch (e) {}

    setTimeout(() => {
      if (this.destroyed) return
      this.setData({ ironing: false, showCompletion: true })
    }, 1500)
  },

  onRestart() {
    wx.vibrateShort({ type: 'light' })
    this.filled = emptyFilled(this.level.size)
    for (const c of this.level.colors) this.placedCounts[c.key] = 0
    // 清 anim
    this.animList.length = 0
    if (this.ctxAnim) this.ctxAnim.clearRect(0, 0, this.boardCssPx, this.boardCssPx)
    this.redrawBeadsLayer()
    this.setData({
      placed: 0,
      showCompletion: false,
      colors: this.buildColorsData(),
      tip: this.buildTip(this.data.activeKey, this.data.mirror, this.data.bucket),
    })
  },

  onExit() {
    wx.navigateBack()
  },

  noop() {},
})
