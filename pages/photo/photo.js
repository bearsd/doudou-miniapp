// pages/photo/photo.js —— 创建拼豆图纸（本地 / 通义万相 AI）
const app = getApp()
const { pixelizeRGBA, pixelDirect, isPixelArt } = require('../../core/index.js')
const { drawBeadPreview } = require('../../utils/patternDraw.js')
const storage = require('../../utils/storage.js')
const config = require('../../utils/config.js')
const wanxiang = require('../../utils/wanxiang.js')
const {
  STYLE_PRESETS,
  getStyleByKey,
  applyStyleToPageData,
  buildPixelizeOpts,
} = require('../../utils/stylePresets.js')

const SIZE_OPTIONS = [32, 48, 64, 80, 96]
const COLOR_OPTIONS = [12, 16, 24, 32, 48]

Page({
  data: {
    step: 'pick',
    sourceUri: '',
    styleKey: 'crisp',
    styleName: '精致像素',
    styleUseAi: true,
    styles: STYLE_PRESETS,
    imageMode: 'photo',
    detectedMode: '',
    size: 64,
    maxColors: 24,
    removeBg: true,
    enhance: true,
    sizeOptions: SIZE_OPTIONS,
    colorOptions: COLOR_OPTIONS,
    useAi: true,
    cloudReady: false,
    busy: false,
    busyText: '',
    previewName: '我的图纸',
    beadTotal: 0,
    colorCount: 0,
    aiHint: '',
  },

  offscreenCanvas: null,
  offscreenCtx: null,
  dpr: 2,
  currentLevel: null,
  aiImageUri: '',

  onLoad() {
    const s = app.globalData.screen || { pixelRatio: 2 }
    this.dpr = s.pixelRatio || 2
    wx.setNavigationBarTitle({ title: '创建图纸' })
    const cloudReady = !!(app.globalData.cloudReady && config.cloudEnvId)
    this.setData(Object.assign(applyStyleToPageData('crisp', 32), {
      cloudReady,
      useAi: config.aiDefaultOn !== false,
      aiHint: cloudReady
        ? 'AI 风格将调用通义万相（约 0.2 元/次）'
        : '未配置云开发：AI 风格将自动回退本地算法',
    }))
  },

  onPick() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed'],
      success: (res) => {
        const uri = res.tempFiles[0].tempFilePath
        this.aiImageUri = ''
        this.setData({ sourceUri: uri, step: 'preview' }, () => {
          this.runPixelize()
        })
      },
    })
  },

  onPickStyle(e) {
    const key = e.currentTarget.dataset.key
    if (!key || key === this.data.styleKey) return
    wx.vibrateShort({ type: 'light' })
    const patch = applyStyleToPageData(key, this.data.size)
    this.aiImageUri = ''
    this.setData(patch, () => {
      if (this.data.step === 'preview' && this.data.sourceUri) this.runPixelize()
    })
  },

  onToggleAi() {
    if (!this.data.styleUseAi) {
      wx.showToast({ title: '该风格不使用 AI', icon: 'none' })
      return
    }
    wx.vibrateShort({ type: 'light' })
    this.aiImageUri = ''
    this.setData({ useAi: !this.data.useAi }, () => {
      if (this.data.step === 'preview') this.runPixelize()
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

  onNameChange(e) {
    this.setData({ previewName: e.detail.value })
  },

  onReChoose() {
    this.aiImageUri = ''
    this.setData({
      step: 'pick',
      sourceUri: '',
      beadTotal: 0,
      colorCount: 0,
    })
    this.currentLevel = null
  },

  persistSourceUri(tempUri) {
    if (!tempUri) return ''
    try {
      const fs = wx.getFileSystemManager()
      const ext = (tempUri.match(/\.[a-zA-Z0-9]+$/) || ['.jpg'])[0]
      const target = wx.env.USER_DATA_PATH + '/src-' + Date.now() + ext
      fs.saveFileSync(tempUri, target)
      return target
    } catch (e) {
      return tempUri
    }
  },

  saveCurrentLevel() {
    if (!this.currentLevel) return null
    const sourceUri = this.persistSourceUri(this.data.sourceUri)
    const style = getStyleByKey(this.data.styleKey)
    const lv = Object.assign({}, this.currentLevel, {
      id: 'photo-' + Date.now(),
      name: this.data.previewName || '我的图纸',
      sourceUri,
      styleKey: style.key,
      styleName: style.name,
      usedAi: !!(this.data.styleUseAi && this.data.useAi && this.aiImageUri),
      aiImageUri: this.aiImageUri || '',
      createdAt: Date.now(),
    })
    storage.saveCustomLevel(lv)
    return lv
  },

  onSave() {
    const lv = this.saveCurrentLevel()
    if (!lv) return
    wx.showToast({ title: '已保存', icon: 'success' })
    wx.redirectTo({ url: '/pages/pattern/pattern?id=' + lv.id })
  },

  onPlay() {
    const lv = this.saveCurrentLevel()
    if (!lv) return
    wx.redirectTo({ url: '/pages/game/game?id=' + lv.id })
  },

  shouldUseAi() {
    const style = getStyleByKey(this.data.styleKey)
    return !!(style.useAi && this.data.useAi && this.data.cloudReady)
  },

  async runPixelize() {
    if (!this.data.sourceUri) return
    const style = getStyleByKey(this.data.styleKey)
    const wantAi = style.useAi && this.data.useAi
    const canAi = this.shouldUseAi()

    if (wantAi && !canAi) {
      wx.showToast({
        title: '云开发未就绪，改用本地',
        icon: 'none',
      })
    }

    this.setData({
      busy: true,
      busyText: canAi ? '万相生成中，约 10–30 秒…' : '按「' + style.name + '」生成中…',
    })

    try {
      let processUri = this.data.sourceUri

      if (canAi) {
        try {
          const ai = await wanxiang.runWanxiangPipeline(this.data.sourceUri, style.key)
          this.aiImageUri = ai.aiImageUrl
          processUri = ai.aiImageUrl
        } catch (aiErr) {
          console.warn('[photo] wanxiang failed, fallback local', aiErr)
          this.aiImageUri = ''
          wx.showToast({
            title: 'AI 失败，已回退本地',
            icon: 'none',
          })
          processUri = this.data.sourceUri
        }
      } else {
        this.aiImageUri = ''
      }

      // 每豆至少采 6×6 像素，上限 512，避免旧逻辑 size*2 把图压糊
      const workSize = Math.min(512, Math.max(this.data.size * 6, 256))
      const localProcessUri = await this.ensureLocalImage(processUri)
      const rgba = await this.loadImageRGBA(localProcessUri, workSize)

      let effectiveMode = style.imageMode
      // AI 出图后优先当像素图直采，色块更干净
      if (this.aiImageUri) {
        effectiveMode = 'pixel'
      } else if (effectiveMode === 'auto') {
        const isPixel = isPixelArt(rgba, workSize, workSize)
        effectiveMode = isPixel ? 'pixel' : 'photo'
      }

      let level
      if (effectiveMode === 'pixel') {
        const res = pixelDirect(rgba, workSize, workSize, {
          gridSize: this.data.size,
          sampleMode: 'modal',
          snapToPalette: true,
          forcePalette: true,
          snapThreshold: this.aiImageUri ? 40 : 32,
        })
        level = res.level
      } else {
        const opts = buildPixelizeOpts(this.data.styleKey, this.data.size, {
          size: this.data.size,
          maxColors: this.data.maxColors,
          removeBg: this.data.removeBg,
          enhance: this.data.enhance,
        })
        const res = pixelizeRGBA(rgba, workSize, workSize, opts)
        level = res.level
      }
      this.currentLevel = level

      let beadTotal = 0
      const used = {}
      for (let r = 0; r < level.size; r++) {
        for (let c = 0; c < level.size; c++) {
          const k = level.grid[r][c]
          if (!k) continue
          beadTotal++
          used[k] = true
        }
      }

      await this.drawPreview(level)
      this.setData({
        busy: false,
        busyText: '',
        beadTotal,
        colorCount: Object.keys(used).length,
      })
    } catch (e) {
      console.warn('[photo] pixelize failed', e)
      this.setData({ busy: false, busyText: '' })
      wx.showToast({ title: '处理失败：' + (e.message || '未知'), icon: 'none' })
    }
  },

  ensureLocalImage(uri) {
    if (!uri) return Promise.reject(new Error('空图片地址'))
    if (uri.indexOf('http://') !== 0 && uri.indexOf('https://') !== 0) {
      return Promise.resolve(uri)
    }
    return new Promise((resolve, reject) => {
      wx.downloadFile({
        url: uri,
        success: (res) => {
          if (res.statusCode === 200 && res.tempFilePath) resolve(res.tempFilePath)
          else reject(new Error('下载 AI 图片失败'))
        },
        fail: reject,
      })
    })
  },

  loadImageRGBA(uri, targetSize) {
    return new Promise((resolve, reject) => {
      this.ensureOffscreen(targetSize).then((canvas) => {
        const ctx = this.offscreenCtx
        const img = canvas.createImage()
        img.onload = () => {
          const iw = img.width
          const ih = img.height
          const scale = Math.max(targetSize / iw, targetSize / ih)
          const dw = iw * scale
          const dh = ih * scale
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
        const side = Math.min(cssW, cssH)
        cvs.width = side * this.dpr
        cvs.height = side * this.dpr
        const ctx = cvs.getContext('2d')
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
        ctx.clearRect(0, 0, side, side)
        drawBeadPreview(ctx, side, level, {
          bgColor: '#FFF9E8',
          majorEvery: level.size >= 48 ? 10 : (level.size >= 24 ? 8 : 0),
          gridColor: 'rgba(0,0,0,0.28)',
        })
        resolve()
      })
    })
  },
})
