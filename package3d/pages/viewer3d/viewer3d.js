// pages/viewer3d/viewer3d.js —— 可旋转 3D 钉板观摩
const app = getApp()
const { createScopedThreejs } = require('../../libs/threejs-miniprogram.js')
const { createPegboardScene } = require('../../utils/pegboard3d.js')
const { getLevelById } = require('../../../core/index.js')
const storage = require('../../../utils/storage.js')

Page({
  data: {
    levelName: '',
    ironed: true,
    loading: true,
  },

  THREE: null,
  canvas: null,
  renderer: null,
  pegboard: null,
  rafId: null,
  destroyed: false,

  // 触摸轨道
  touching: false,
  lastX: 0,
  lastY: 0,
  pinchDist: 0,
  mode: 'none', // none | orbit | pinch

  onLoad() {
    const payload = app.globalData.viewer3dPayload
    if (!payload || !payload.levelId) {
      wx.showToast({ title: '没有可展示的作品', icon: 'none' })
      setTimeout(() => wx.navigateBack(), 400)
      return
    }
    this.payload = payload
    this.setData({
      levelName: payload.levelName || '拼豆作品',
      ironed: payload.ironed !== false,
    })
  },

  onReady() {
    this.initWebGL()
  },

  onUnload() {
    this.destroyed = true
    this.stopLoop()
    if (this.pegboard) {
      this.pegboard.dispose()
      this.pegboard = null
    }
    if (this.renderer) {
      this.renderer.dispose && this.renderer.dispose()
      this.renderer = null
    }
    app.globalData.viewer3dPayload = null
  },

  initWebGL() {
    const query = wx.createSelectorQuery().in(this)
    query
      .select('#webgl')
      .node()
      .exec((res) => {
        if (!res[0] || !res[0].node) {
          wx.showToast({ title: 'WebGL 初始化失败', icon: 'none' })
          this.setData({ loading: false })
          return
        }
        const canvas = res[0].node
        this.canvas = canvas

        const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
        const dpr = info.pixelRatio || 2
        const width = info.windowWidth
        const height = info.windowHeight
        canvas.width = width * dpr
        canvas.height = height * dpr

        const THREE = createScopedThreejs(canvas)
        this.THREE = THREE

        const renderer = new THREE.WebGLRenderer({
          canvas,
          antialias: true,
          alpha: false,
        })
        renderer.setPixelRatio(dpr)
        renderer.setSize(width, height, false)
        this.renderer = renderer

        const payload = this.resolvePayload()
        if (!payload) {
          this.setData({ loading: false })
          wx.showToast({ title: '关卡数据缺失', icon: 'none' })
          return
        }

        try {
          this.pegboard = createPegboardScene(THREE, {
            size: payload.size,
            grid: payload.grid,
            filled: payload.filled,
            paletteByKey: payload.paletteByKey,
            ironed: this.data.ironed,
          })
          this.pegboard.camera.aspect = width / height
          this.pegboard.camera.updateProjectionMatrix()
          this.setData({ loading: false })
          this.startLoop()
        } catch (e) {
          console.error('[viewer3d] scene failed', e)
          this.setData({ loading: false })
          wx.showToast({ title: '3D 场景搭建失败', icon: 'none' })
        }
      })
  },

  resolvePayload() {
    const raw = this.payload || app.globalData.viewer3dPayload
    if (!raw) return null

    let level = raw.level
    if (!level) {
      level = getLevelById(raw.levelId) || storage.getCustomLevelById(raw.levelId)
    }
    if (!level) return null

    const paletteByKey = raw.paletteByKey || {}
    if (!Object.keys(paletteByKey).length) {
      for (const c of level.colors) paletteByKey[c.key] = c.hex
    }

    // filled 缺省时用目标图纸（完整成品预览）
    let filled = raw.filled
    if (!filled) {
      filled = level.grid.map((row) => row.slice())
    }

    return {
      size: level.size,
      grid: level.grid,
      filled,
      paletteByKey,
    }
  },

  startLoop() {
    if (this.rafId || !this.canvas) return
    const tick = () => {
      if (this.destroyed) return
      this.rafId = this.canvas.requestAnimationFrame(tick)
      if (this.renderer && this.pegboard) {
        this.renderer.render(this.pegboard.scene, this.pegboard.camera)
      }
    }
    this.rafId = this.canvas.requestAnimationFrame(tick)
  },

  stopLoop() {
    if (this.rafId && this.canvas) {
      this.canvas.cancelAnimationFrame(this.rafId)
    }
    this.rafId = null
  },

  onTouchStart(e) {
    const touches = e.touches
    if (!touches || !touches.length) return
    if (touches.length >= 2) {
      this.mode = 'pinch'
      this.pinchDist = this.touchDistance(touches[0], touches[1])
      return
    }
    this.mode = 'orbit'
    this.lastX = touches[0].clientX
    this.lastY = touches[0].clientY
  },

  onTouchMove(e) {
    if (!this.pegboard) return
    const touches = e.touches
    if (!touches || !touches.length) return

    if (touches.length >= 2 && this.mode === 'pinch') {
      const dist = this.touchDistance(touches[0], touches[1])
      if (this.pinchDist > 0) {
        const scale = this.pinchDist / dist
        this.pegboard.setOrbit({
          radius: this.pegboard.orbit.radius * scale,
        })
      }
      this.pinchDist = dist
      return
    }

    if (this.mode !== 'orbit') return
    const x = touches[0].clientX
    const y = touches[0].clientY
    const dx = x - this.lastX
    const dy = y - this.lastY
    this.lastX = x
    this.lastY = y
    this.pegboard.setOrbit({
      theta: this.pegboard.orbit.theta - dx * 0.008,
      phi: this.pegboard.orbit.phi - dy * 0.008,
    })
  },

  onTouchEnd(e) {
    if (!e.touches || e.touches.length === 0) {
      this.mode = 'none'
      this.pinchDist = 0
    } else if (e.touches.length === 1) {
      this.mode = 'orbit'
      this.lastX = e.touches[0].clientX
      this.lastY = e.touches[0].clientY
      this.pinchDist = 0
    }
  },

  touchDistance(a, b) {
    const dx = a.clientX - b.clientX
    const dy = a.clientY - b.clientY
    return Math.sqrt(dx * dx + dy * dy)
  },

  onToggleIron() {
    if (!this.pegboard) return
    const next = !this.data.ironed
    wx.vibrateShort({ type: 'light' })
    this.pegboard.setIroned(next)
    this.setData({ ironed: next })
  },

  onResetView() {
    if (!this.pegboard) return
    wx.vibrateShort({ type: 'light' })
    const size = this.resolvePayload().size
    this.pegboard.setOrbit({
      theta: Math.PI * 0.22,
      phi: Math.PI * 0.32,
      radius: Math.max(size * 1.35, 12),
    })
  },

  onBack() {
    wx.navigateBack({ fail: () => wx.reLaunch({ url: '/pages/home/home' }) })
  },
})
