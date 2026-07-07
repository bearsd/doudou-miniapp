const app = getApp()
const { LEVELS, CATEGORIES, countCellsByColor } = require('../../core/index.js')
const { drawLevelThumbnail } = require('../../utils/thumbnail.js')
const storage = require('../../utils/storage.js')

// 自定义图纸单独一档
const CUSTOM_CATEGORY = { key: 'custom', label: '我的图纸', icon: '✏️' }

Page({
  data: {
    mode: 'fill',
    activeCat: 'animal',
    // 主题 tab（含自定义档，如果有的话动态加）
    categories: CATEGORIES.map((c) => ({ key: c.key, label: c.label, icon: c.icon })),
    // 分组结果：{ [catKey]: [level meta] }
    grouped: {},
    doneMap: {},
    showPhotoCta: true,
  },

  drawnCats: {},
  dpr: 2,
  lastCustomSig: '',
  allLevelsById: {},

  onLoad(query) {
    const mode = query.mode || 'fill'
    const screen = app.globalData.screen || {}
    this.dpr = screen.pixelRatio || 2
    this.rebuild(mode)
    wx.setNavigationBarTitle({
      title: mode === 'repair' ? '修复模式' : '关卡库',
    })
  },

  onShow() {
    const progress = app.globalData.progress || {}
    const customs = storage.listCustomLevels()
    const customSig = customs.map((c) => c.id).join(',')
    const progressChanged = JSON.stringify(progress) !== JSON.stringify(this.data.doneMap)
    const customsChanged = customSig !== this.lastCustomSig

    if (customsChanged) {
      this.rebuild(this.data.mode)
    } else if (progressChanged) {
      const nextGrouped = {}
      for (const k of Object.keys(this.data.grouped)) {
        nextGrouped[k] = this.data.grouped[k].map((l) => ({
          ...l, done: !!progress[l.id],
        }))
      }
      this.setData({ doneMap: progress, grouped: nextGrouped })
    }
  },

  rebuild(mode) {
    const progress = app.globalData.progress || {}
    const customs = storage.listCustomLevels()
    this.lastCustomSig = customs.map((c) => c.id).join(',')

    // 建索引
    this.allLevelsById = {}
    for (const lv of LEVELS) this.allLevelsById[lv.id] = lv
    for (const lv of customs) this.allLevelsById[lv.id] = lv

    // 按 category 分组，同一档内按尺寸升序
    const grouped = {}
    for (const cat of CATEGORIES) grouped[cat.key] = []
    for (const lv of LEVELS) {
      const cat = lv.category || 'abstract'
      if (!grouped[cat]) grouped[cat] = []
      const total = Object.values(countCellsByColor(lv)).reduce((a, b) => a + b, 0)
      grouped[cat].push({
        id: lv.id, name: lv.name, size: lv.size, total,
        done: !!progress[lv.id], isCustom: false,
      })
    }
    for (const catKey of Object.keys(grouped)) {
      grouped[catKey].sort((a, b) => a.size - b.size)
    }

    // 自定义档
    const customList = customs.map((lv) => {
      const total = Object.values(countCellsByColor(lv)).reduce((a, b) => a + b, 0)
      return {
        id: lv.id, name: lv.name, size: lv.size, total,
        done: !!progress[lv.id], isCustom: true,
      }
    })
    if (customList.length > 0) grouped[CUSTOM_CATEGORY.key] = customList

    // 主题 tab 列表：官方分类 + 有内容时加"我的图纸"
    const cats = CATEGORIES.map((c) => ({ key: c.key, label: c.label, icon: c.icon }))
    if (customList.length > 0) cats.push({ ...CUSTOM_CATEGORY })

    // 如果之前选中的档没了，回退到 animal
    let activeCat = this.data.activeCat
    if (!grouped[activeCat] || grouped[activeCat].length === 0) {
      activeCat = cats[0].key
    }

    this.drawnCats = {}

    this.setData({
      mode,
      categories: cats,
      grouped,
      doneMap: progress,
      activeCat,
      showPhotoCta: mode === 'fill',
    }, () => {
      this.drawCategory(activeCat)
    })
  },

  onSelectCategory(e) {
    const key = e.currentTarget.dataset.key
    if (key === this.data.activeCat) return
    wx.vibrateShort({ type: 'light' })
    this.setData({ activeCat: key }, () => {
      if (!this.drawnCats[key]) this.drawCategory(key)
    })
  },

  drawCategory(catKey) {
    if (this.drawnCats[catKey]) return
    const list = this.data.grouped[catKey]
    if (!list || list.length === 0) { this.drawnCats[catKey] = true; return }
    const dpr = this.dpr
    wx.nextTick(() => {
      const query = wx.createSelectorQuery().in(this)
      list.forEach((lv) => {
        query.select('#thumb-' + lv.id).fields({ node: true, size: true })
      })
      query.exec((results) => {
        for (let i = 0; i < results.length; i++) {
          const info = results[i]
          if (!info || !info.node) continue
          const cvs = info.node
          const ctx = cvs.getContext('2d')
          const cssW = info.width
          const cssH = info.height
          cvs.width = cssW * dpr
          cvs.height = cssH * dpr
          ctx.scale(dpr, dpr)
          const level = this.allLevelsById[list[i].id]
          if (level) drawLevelThumbnail(ctx, cssW, level, '#FFF9E8')
        }
      })
      this.drawnCats[catKey] = true
    })
  },

  onOpenLevel(e) {
    const levelId = e.currentTarget.dataset.id
    if (!levelId) return
    wx.vibrateShort({ type: 'light' })
    const target = this.data.mode === 'repair'
      ? '/pages/repair/repair?id=' + levelId
      : '/pages/game/game?id=' + levelId
    wx.navigateTo({ url: target })
  },

  onLongPressLevel(e) {
    const id = e.currentTarget.dataset.id
    const isCustom = e.currentTarget.dataset.custom
    if (!isCustom) return
    wx.vibrateShort({ type: 'medium' })
    wx.showModal({
      title: '删除这张图纸？',
      content: '此操作无法撤销',
      confirmText: '删除',
      confirmColor: '#FF6B9D',
      success: (res) => {
        if (!res.confirm) return
        storage.deleteCustomLevel(id)
        this.rebuild(this.data.mode)
      },
    })
  },

  onOpenPhoto() {
    wx.vibrateShort({ type: 'light' })
    wx.navigateTo({ url: '/pages/photo/photo' })
  },

  onShareAppMessage() {
    return {
      title: this.data.mode === 'repair' ? '拼豆修复模式 · 一起来复原' : '拼豆大师 · 关卡库',
      path: '/pages/levels/levels?mode=' + this.data.mode,
    }
  },
  onShareTimeline() {
    return {
      title: '拼豆大师 · 关卡库',
      query: 'mode=' + this.data.mode,
    }
  },
})
