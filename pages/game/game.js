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
const storage = require('../../utils/storage.js')
const audio = require('../../utils/audio.js')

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
    statsText: '',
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
  animList: [],          // [{fromX, fromY, toX, toY, hex, delay, start, done}]
  animRafId: null,
  // 标记页面已卸载，动画回调不再 setData
  destroyed: false,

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
    for (const c of level.colors) this.paletteByKey[c.key] = c.hex

    const screen = app.globalData.screen || { width: 375, pixelRatio: 2 }
    this.dpr = screen.pixelRatio || 2

    // 棋盘尺寸：整块必须能塞进屏幕（宽度 - 两边 20rpx 边距）。
    // 每格取"能塞下的最大整数像素"，最小 4px 保底（64×64 屏幕小时会到这个值）。
    // 之前把 minCell 设成 8 结果 64 关卡 8×64=512px 超屏被切掉，教训。
    const marginRpx = 40
    const marginPx = (marginRpx / 750) * screen.width
    const maxPx = screen.width - marginPx * 2
    const cellCssPx = Math.max(4, Math.floor(maxPx / level.size))
    const boardCssPx = cellCssPx * level.size
    this.cellCssPx = cellCssPx
    this.boardCssPx = boardCssPx

    const totalTarget = Object.values(this.targetCounts).reduce((a, b) => a + b, 0)

    // 步数 / 计时
    this.stepCount = 0
    this.startTime = Date.now()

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

  // ------- 静态层：所有目标格的空槽
  // 有 activeKey 时：目标色 = active 的格子放大 + 亮，其他格子淡化 30%
  drawStaticLayer() {
    const ctx = this.ctxStatic
    if (!ctx) return
    const cell = this.cellCssPx
    const grid = this.level.grid
    const size = this.level.size
    const active = this.data.activeKey
    ctx.clearRect(0, 0, this.boardCssPx, this.boardCssPx)
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const key = grid[r][c]
        if (!key) continue
        const hex = this.paletteByKey[key]
        const isMatch = active && key === active
        if (!active) {
          drawEmptySlot(ctx, c * cell, r * cell, cell, hex)
        } else if (isMatch) {
          // 匹配当前选中色 —— 全饱和 + 加圆环高亮
          this.drawHighlightedSlot(ctx, c * cell, r * cell, cell, hex)
        } else {
          // 不匹配 —— 淡化到 25%
          ctx.save()
          ctx.globalAlpha = 0.25
          drawEmptySlot(ctx, c * cell, r * cell, cell, hex)
          ctx.restore()
        }
      }
    }
  },

  // 匹配当前选中色的空槽 —— 主色底 100% + 外圈高亮环
  drawHighlightedSlot(ctx, x, y, cellSize, hex) {
    const pad = Math.max(0.5, cellSize * 0.05)
    const innerX = x + pad
    const innerY = y + pad
    const innerSize = cellSize - pad * 2
    // 主色 60% 底（比普通空槽饱和更多）
    const rgb = hex
    ctx.fillStyle = rgb
    ctx.globalAlpha = 0.6
    // 用普通矩形 —— 保持视觉简洁；如果需要圆角可换 roundRectPath
    ctx.fillRect(innerX, innerY, innerSize, innerSize)
    ctx.globalAlpha = 1
    // 深色边框（原色 shade -50）
    ctx.strokeStyle = this.shadeHex(hex, -50)
    ctx.lineWidth = Math.max(1, cellSize * 0.08)
    ctx.strokeRect(innerX, innerY, innerSize, innerSize)
    // 中心黄色小圆表示"这里应该点"
    const dot = cellSize * 0.35
    ctx.fillStyle = '#FFD86E'
    ctx.beginPath()
    ctx.arc(x + cellSize / 2, y + cellSize / 2, dot / 2, 0, Math.PI * 2)
    ctx.fill()
  },

  // hex 加暗小工具（跟 utils/bead.js shade 一致）
  shadeHex(hex, amt) {
    const r = Math.max(0, Math.min(255, parseInt(hex.slice(1, 3), 16) + amt))
    const g = Math.max(0, Math.min(255, parseInt(hex.slice(3, 5), 16) + amt))
    const b = Math.max(0, Math.min(255, parseInt(hex.slice(5, 7), 16) + amt))
    return 'rgb(' + r + ',' + g + ',' + b + ')'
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
    const touches = e.touches
    if (touches.length >= 2) {
      // 双指 —— 进入 zoom 模式
      this.gestureMode = 'zoom'
      this.touchActive = false
      this.lastTouchCell = null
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
    // 单指 —— 填色模式
    this.gestureMode = 'draw'
    this.touchActive = true
    this.lastTouchCell = null
    const t = touches[0]
    const p = this.viewportToCanvas(t.x, t.y)
    this.handleTouchPoint(p.x, p.y)
  },

  onTouchMove(e) {
    if (this.data.ironing || this.data.showCompletion) return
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
      // 双指中点也在移动（同时可以平移）
      const mx = ((t1.clientX || t1.pageX) + (t2.clientX || t2.pageX)) / 2
      const my = ((t1.clientY || t1.pageY) + (t2.clientY || t2.pageY)) / 2
      const dx = mx - this.pinchStartMid.x
      const dy = my - this.pinchStartMid.y
      // 缩放锚点：起始中点（在 canvas 上的位置固定）+ 平移
      // 这里做个简化：直接把 dx/dy 加到起始 tx/ty
      let tx = this.pinchStartTx + dx
      let ty = this.pinchStartTy + dy
      // 边界约束：不让棋盘拖出视口
      const board = this.boardCssPx
      const maxOff = board * (scale - 1)
      tx = Math.max(-maxOff, Math.min(0, tx))
      ty = Math.max(-maxOff, Math.min(0, ty))
      this.setData({
        scale,
        tx,
        ty,
        zoomed: scale > 1.01 || tx !== 0 || ty !== 0,
      })
      return
    }
    if (this.gestureMode === 'draw' && this.touchActive) {
      const t = touches[0]
      const p = this.viewportToCanvas(t.x, t.y)
      this.handleTouchPoint(p.x, p.y)
    }
  },

  onTouchEnd(e) {
    // 双指结束后如果还有一个手指在，不切换为 draw（避免误触）
    const remaining = (e.touches || []).length
    if (remaining === 0) {
      this.gestureMode = 'none'
      this.touchActive = false
      this.lastTouchCell = null
    }
  },

  onResetZoom() {
    wx.vibrateShort({ type: 'light' })
    this.setData({ scale: 1, tx: 0, ty: 0, zoomed: false })
  },

  // 视口坐标（handler 收到的 x/y）→ canvas 原始坐标
  // 变换是 translate(tx,ty) scale(s)，逆变换 = (v - t) / s
  viewportToCanvas(vx, vy) {
    const s = this.data.scale || 1
    return {
      x: (vx - (this.data.tx || 0)) / s,
      y: (vy - (this.data.ty || 0)) / s,
    }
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
    audio.play('pop')
    this.stepCount++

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
    }, () => {
      // 选中变化 → 重画静态层（匹配色高亮 + 其他淡化）
      this.drawStaticLayer()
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
      const finish = () => {
        if (this.destroyed) return
        this.setData({ ironing: false, showCompletion: true })
      }
      this.captureArtwork().then(finish, (e) => {
        console.warn('[game] capture artwork failed', e)
        finish()
      })
    })
  },

  // 熨烫扫光：在 anim 层画一条自上而下扫过的暖黄色光带
  runIronScan(durationMs, onDone) {
    const ctx = this.ctxAnim
    if (!ctx) { onDone && onDone(); return }
    const cvs = this.animCanvas
    const boardPx = this.boardCssPx
    const bandHeight = boardPx * 0.18
    const start = Date.now()
    const cssPx = boardPx

    const loop = () => {
      if (this.destroyed) return
      const t = Date.now() - start
      const p = Math.min(1, t / durationMs)
      ctx.clearRect(0, 0, cssPx, cssPx)
      // 光带位置：从棋盘上方 (- bandHeight) 到底部 (cssPx)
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
      // 底部一条暖橘色发光线，加强"高温"感
      ctx.fillStyle = 'rgba(255,180,80,0.85)'
      ctx.fillRect(0, centerY - 1, cssPx, 2)

      if (p < 1) {
        cvs.requestAnimationFrame(loop)
      } else {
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

        // 米黄底 —— 匹配新主题的 board 视觉
        ctx.fillStyle = '#FFF9E8'
        ctx.fillRect(0, 0, cssPx, cssPx)

        // 画静态层的空槽（完成时空槽已经全被覆盖，但保底画一次）
        const cell = this.cellCssPx
        const grid = this.level.grid
        const size = this.level.size
        for (let r = 0; r < size; r++) {
          for (let c = 0; c < size; c++) {
            const k = grid[r][c]
            if (!k) continue
            const hex = this.paletteByKey[k]
            drawEmptySlot(ctx, c * cell, r * cell, cell, hex)
          }
        }
        // 画所有已填豆子
        for (let r = 0; r < size; r++) {
          for (let c = 0; c < size; c++) {
            const k = this.filled[r][c]
            if (!k) continue
            const beadSize = cell * 0.9
            const off = (cell - beadSize) / 2
            drawBead(ctx, c * cell + off, r * cell + off, beadSize, this.paletteByKey[k], true)
          }
        }

        // 存文件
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
            storage.saveArtwork({
              id: 'aw-' + Date.now(),
              uri: savedPath,
              levelId: this.data.levelId,
              levelName: this.data.levelName,
              levelSize: this.level.size,
              beadTotal: this.data.total,
              steps: this.completedSteps || 0,
              elapsedMs: this.completedElapsedMs || 0,
              createdAt: Date.now(),
            })
            resolve()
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
    // 清 anim
    this.animList.length = 0
    if (this.ctxAnim) this.ctxAnim.clearRect(0, 0, this.boardCssPx, this.boardCssPx)
    this.redrawBeadsLayer()
    // 重置步数/时间
    this.stepCount = 0
    this.startTime = Date.now()
    this.setData({
      placed: 0,
      showCompletion: false,
      colors: this.buildColorsData(),
      tip: this.buildTip(this.data.activeKey, this.data.mirror, this.data.bucket),
      statsText: '',
    })
  },

  onExit() {
    wx.navigateBack()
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
