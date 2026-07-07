// pages/photo/photo.js —— 照片转拼豆
const { pixelizeRGBA } = require('../../core/pixelize.js')
const { drawLevelThumbnail } = require('../../utils/thumbnail.js')
const storage = require('../../utils/storage.js')

const SIZE_OPTIONS = [16, 32, 64]
const COLOR_OPTIONS = [6, 12, 24]

Page({
  data: {
    step: 'pick',            // 'pick' | 'preview'
    sourceUri: '',
    size: 16,
    maxColors: 8,
    removeBg: true,
    enhance: true,
    sizeOptions: SIZE_OPTIONS,
    colorOptions: COLOR_OPTIONS,
    busy: false,
    busyText: '',
    previewName: '我的照片',
  },

  offscreenCanvas: null,
  offscreenCtx: null,
  previewCanvas: null,
  previewCtx: null,
  dpr: 2,
  currentLevel: null,

  onLoad() {
    const app = getApp()
    const s = app.globalData.screen || { pixelRatio: 2 }
    this.dpr = s.pixelRatio || 2
  },

  // 选图
  onPick() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed'],
      success: (res) => {
        const uri = res.tempFiles[0].tempFilePath
        this.setData({ sourceUri: uri, step: 'preview' }, () => {
          this.runPixelize()
        })
      },
    })
  },

  // 三档尺寸切换
  onPickSize(e) {
    const size = +e.currentTarget.dataset.size
    if (size === this.data.size) return
    this.setData({ size }, () => this.runPixelize())
  },

  onPickColors(e) {
    const c = +e.currentTarget.dataset.c
    if (c === this.data.maxColors) return
    this.setData({ maxColors: c }, () => this.runPixelize())
  },

  onToggleBg() {
    this.setData({ removeBg: !this.data.removeBg }, () => this.runPixelize())
  },

  onToggleEnhance() {
    this.setData({ enhance: !this.data.enhance }, () => this.runPixelize())
  },

  onNameChange(e) {
    this.setData({ previewName: e.detail.value })
  },

  onReChoose() {
    this.setData({ step: 'pick', sourceUri: '' })
    this.currentLevel = null
  },

  onSave() {
    if (!this.currentLevel) return
    const lv = Object.assign({}, this.currentLevel, {
      id: 'photo-' + Date.now(),
      name: this.data.previewName || '我的照片',
    })
    storage.saveCustomLevel(lv)
    wx.showToast({ title: '已保存到我的图纸', icon: 'success' })
    wx.navigateBack()
  },

  onPlay() {
    if (!this.currentLevel) return
    const lv = Object.assign({}, this.currentLevel, {
      id: 'photo-' + Date.now(),
      name: this.data.previewName || '我的照片',
    })
    storage.saveCustomLevel(lv)
    wx.redirectTo({ url: '/pages/game/game?id=' + lv.id })
  },

  // 核心：跑 pixelize
  async runPixelize() {
    if (!this.data.sourceUri) return
    this.setData({ busy: true, busyText: '解析中…' })
    try {
      const workSize = this.data.size * 2  // 2× 过采样保边缘
      const rgba = await this.loadAndSampleImage(this.data.sourceUri, workSize)
      const { level } = pixelizeRGBA(rgba, workSize, workSize, {
        size: this.data.size,
        maxColors: this.data.maxColors,
        removeBackground: this.data.removeBg,
        enhance: this.data.enhance,
      })
      this.currentLevel = level
      // 画预览
      await this.drawPreview(level)
      this.setData({ busy: false, busyText: '' })
    } catch (e) {
      console.warn('[photo] pixelize failed', e)
      this.setData({ busy: false, busyText: '' })
      wx.showToast({ title: '处理失败：' + (e.message || '未知'), icon: 'none' })
    }
  },

  // 用离屏 canvas 把图片缩放到 workSize×workSize 并读取 RGBA
  loadAndSampleImage(uri, workSize) {
    return new Promise((resolve, reject) => {
      this.ensureOffscreen(workSize).then((canvas) => {
        const ctx = this.offscreenCtx
        const img = canvas.createImage()
        img.onload = () => {
          // 覆盖填充（cover），保持比例居中裁剪 —— 用户看到的预览也是方形
          const iw = img.width, ih = img.height
          const scale = Math.max(workSize / iw, workSize / ih)
          const dw = iw * scale, dh = ih * scale
          const dx = (workSize - dw) / 2
          const dy = (workSize - dh) / 2
          ctx.clearRect(0, 0, workSize, workSize)
          ctx.drawImage(img, dx, dy, dw, dh)
          const imageData = ctx.getImageData(0, 0, workSize, workSize)
          const rgba = new Uint8Array(imageData.data.buffer.slice(0))
          resolve(rgba)
        }
        img.onerror = (e) => reject(new Error('图片加载失败'))
        img.src = uri
      }).catch(reject)
    })
  },

  // 惰性创建 / 复用离屏 canvas
  ensureOffscreen(size) {
    return new Promise((resolve, reject) => {
      const query = wx.createSelectorQuery().in(this)
      query.select('#cv-work').fields({ node: true, size: true }).exec((res) => {
        if (!res[0] || !res[0].node) return reject(new Error('工作 canvas 未挂载'))
        const canvas = res[0].node
        // 每次按 workSize 重置尺寸（不同 size 复用同一个节点）
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        this.offscreenCanvas = canvas
        this.offscreenCtx = ctx
        resolve(canvas)
      })
    })
  },

  drawPreview(level) {
    return new Promise((resolve) => {
      const query = wx.createSelectorQuery().in(this)
      query.select('#cv-preview').fields({ node: true, size: true }).exec((res) => {
        if (!res[0] || !res[0].node) return resolve()
        const cvs = res[0].node
        const cssW = res[0].width
        const cssH = res[0].height
        cvs.width = cssW * this.dpr
        cvs.height = cssH * this.dpr
        const ctx = cvs.getContext('2d')
        ctx.scale(this.dpr, this.dpr)
        drawLevelThumbnail(ctx, cssW, level, '#F5F7FF')
        resolve()
      })
    })
  },
})
