// pages/photo/photo.js —— 照片转拼豆 + 素材库
const { pixelizeRGBA, pixelDirect, isPixelArt } = require('../../core/index.js')
const { drawLevelThumbnail } = require('../../utils/thumbnail.js')
const storage = require('../../utils/storage.js')
const MANIFEST = require('../../images/levels/manifest.js')

const SIZE_OPTIONS = [16, 32, 64]
const COLOR_OPTIONS = [6, 12, 24]
const MODE_LABELS = {
  auto: '自动识别',
  photo: '普通照片',
  pixel: '像素画',
}

Page({
  data: {
    tab: 'library',              // 'library' | 'photo'
    // ---------- 素材库 ----------
    manifest: MANIFEST,
    libraryBusy: false,
    // ---------- 照片转拼豆 ----------
    step: 'pick',                // 'pick' | 'preview'
    sourceUri: '',
    imageMode: 'auto',           // 'auto' | 'photo' | 'pixel'
    detectedMode: '',            // 自动识别的结果（'photo' | 'pixel'）供 UI 展示
    size: 16,
    maxColors: 8,
    removeBg: true,
    enhance: true,
    sizeOptions: SIZE_OPTIONS,
    colorOptions: COLOR_OPTIONS,
    modeLabels: MODE_LABELS,
    busy: false,
    busyText: '',
    previewName: '我的照片',
  },

  offscreenCanvas: null,
  offscreenCtx: null,
  dpr: 2,
  currentLevel: null,

  onLoad() {
    const app = getApp()
    const s = app.globalData.screen || { pixelRatio: 2 }
    this.dpr = s.pixelRatio || 2
  },

  onSelectTab(e) {
    const tab = e.currentTarget.dataset.tab
    if (tab === this.data.tab) return
    wx.vibrateShort({ type: 'light' })
    this.setData({ tab })
  },

  // ================== 素材库 ==================

  async onPickFromLibrary(e) {
    const idx = +e.currentTarget.dataset.i
    const entry = this.data.manifest[idx]
    if (!entry || this.data.libraryBusy) return
    wx.vibrateShort({ type: 'light' })
    this.setData({ libraryBusy: true })
    try {
      const grid = entry.gridSize || 24
      const rgba = await this.loadImageRGBA(entry.src, grid * 10)   // 10× 上采样够精细
      const { level } = pixelDirect(rgba, grid * 10, grid * 10, {
        gridSize: grid,
        sampleMode: 'modal',
        snapToPalette: entry.snapToPalette !== false,
        snapThreshold: entry.snapThreshold || 28,
        stableId: entry.src,
        name: entry.name,
        category: entry.category || 'abstract',
      })
      // 存入自定义图纸库并直接开玩
      const savedLevel = Object.assign({}, level, {
        id: 'lib-' + entry.src.split('/').pop().replace(/\.[^.]+$/, ''),
      })
      storage.saveCustomLevel(savedLevel)
      wx.redirectTo({ url: '/pages/game/game?id=' + savedLevel.id })
    } catch (err) {
      console.warn('[library] pick failed', err)
      wx.showToast({ title: '素材加载失败', icon: 'none' })
    } finally {
      this.setData({ libraryBusy: false })
    }
  },

  // ================== 照片转拼豆（保留原逻辑） ==================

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

  onPickImageMode(e) {
    const mode = e.currentTarget.dataset.mode
    if (mode === this.data.imageMode) return
    wx.vibrateShort({ type: 'light' })
    this.setData({ imageMode: mode }, () => this.runPixelize())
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

  async runPixelize() {
    if (!this.data.sourceUri) return
    this.setData({ busy: true, busyText: '解析中…' })
    try {
      const workSize = this.data.size * 2
      const rgba = await this.loadImageRGBA(this.data.sourceUri, workSize)

      // 决定用哪个算法
      let effectiveMode = this.data.imageMode
      let detectedMode = ''
      if (effectiveMode === 'auto') {
        const isPixel = isPixelArt(rgba, workSize, workSize)
        effectiveMode = isPixel ? 'pixel' : 'photo'
        detectedMode = effectiveMode
      }

      let level
      if (effectiveMode === 'pixel') {
        // 像素画 → 直采（1:1 保色）
        const res = pixelDirect(rgba, workSize, workSize, {
          gridSize: this.data.size,
          sampleMode: 'modal',
          snapToPalette: true,
          snapThreshold: 32,
        })
        level = res.level
      } else {
        // 普通照片 → K-means + 调色板映射 + 主体居中
        const res = pixelizeRGBA(rgba, workSize, workSize, {
          size: this.data.size,
          maxColors: this.data.maxColors,
          removeBackground: this.data.removeBg,
          enhance: this.data.enhance,
        })
        level = res.level
      }
      this.currentLevel = level
      await this.drawPreview(level)
      this.setData({ busy: false, busyText: '', detectedMode })
    } catch (e) {
      console.warn('[photo] pixelize failed', e)
      this.setData({ busy: false, busyText: '' })
      wx.showToast({ title: '处理失败：' + (e.message || '未知'), icon: 'none' })
    }
  },

  // ================== 共用：加载图片 → RGBA ==================

  loadImageRGBA(uri, targetSize) {
    return new Promise((resolve, reject) => {
      this.ensureOffscreen(targetSize).then((canvas) => {
        const ctx = this.offscreenCtx
        const img = canvas.createImage()
        img.onload = () => {
          const iw = img.width, ih = img.height
          const scale = Math.max(targetSize / iw, targetSize / ih)
          const dw = iw * scale, dh = ih * scale
          const dx = (targetSize - dw) / 2
          const dy = (targetSize - dh) / 2
          ctx.clearRect(0, 0, targetSize, targetSize)
          ctx.drawImage(img, dx, dy, dw, dh)
          const imageData = ctx.getImageData(0, 0, targetSize, targetSize)
          const rgba = new Uint8Array(imageData.data.buffer.slice(0))
          resolve(rgba)
        }
        img.onerror = () => reject(new Error('图片加载失败'))
        img.src = uri
      }).catch(reject)
    })
  },

  ensureOffscreen(size) {
    return new Promise((resolve, reject) => {
      const query = wx.createSelectorQuery().in(this)
      query.select('#cv-work').fields({ node: true, size: true }).exec((res) => {
        if (!res[0] || !res[0].node) return reject(new Error('工作 canvas 未挂载'))
        const canvas = res[0].node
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
        drawLevelThumbnail(ctx, cssW, level, '#FFF9E8')
        resolve()
      })
    })
  },
})
