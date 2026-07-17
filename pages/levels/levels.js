const app = getApp()
const { countCellsByColor } = require('../../core/index.js')
const { drawLevelThumbnail } = require('../../utils/thumbnail.js')
const storage = require('../../utils/storage.js')

Page({
  data: {
    list: [],
    doneMap: {},
    empty: true,
  },

  dpr: 2,
  lastSig: '',
  allLevelsById: {},

  onLoad() {
    const screen = app.globalData.screen || {}
    this.dpr = screen.pixelRatio || 2
    this.rebuild()
    wx.setNavigationBarTitle({ title: '我的素材' })
  },

  onShow() {
    const progress = app.globalData.progress || {}
    const customs = storage.listCustomLevels()
    const sig = customs.map((c) => c.id).join(',')
    const progressChanged = JSON.stringify(progress) !== JSON.stringify(this.data.doneMap)
    if (sig !== this.lastSig) this.rebuild()
    else if (progressChanged) {
      this.setData({
        doneMap: progress,
        list: this.data.list.map((l) => ({ ...l, done: !!progress[l.id] })),
      })
    }
  },

  rebuild() {
    const progress = app.globalData.progress || {}
    const customs = storage.listCustomLevels()
    this.lastSig = customs.map((c) => c.id).join(',')
    this.allLevelsById = {}
    const list = customs.map((lv) => {
      this.allLevelsById[lv.id] = lv
      const total = Object.values(countCellsByColor(lv)).reduce((a, b) => a + b, 0)
      return {
        id: lv.id,
        name: lv.name,
        size: lv.size,
        total,
        done: !!progress[lv.id],
      }
    })
    this.setData({ list, doneMap: progress, empty: list.length === 0 }, () => {
      this.drawAll()
    })
  },

  drawAll() {
    const list = this.data.list
    if (!list.length) return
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
    })
  },

  onOpenLevel(e) {
    const levelId = e.currentTarget.dataset.id
    if (!levelId) return
    wx.vibrateShort({ type: 'light' })
    wx.navigateTo({ url: '/pages/pattern/pattern?id=' + levelId })
  },

  onLongPressLevel(e) {
    const id = e.currentTarget.dataset.id
    if (!id) return
    wx.vibrateShort({ type: 'medium' })
    wx.showModal({
      title: '删除这张图纸？',
      content: '此操作无法撤销',
      confirmText: '删除',
      confirmColor: '#FF6B9D',
      success: (res) => {
        if (!res.confirm) return
        storage.deleteCustomLevel(id)
        this.rebuild()
      },
    })
  },

  onOpenPhoto() {
    wx.vibrateShort({ type: 'light' })
    wx.navigateTo({ url: '/pages/photo/photo' })
  },

  onShareAppMessage() {
    return {
      title: '拼豆大师 · 我的素材',
      path: '/pages/levels/levels',
    }
  },
})
