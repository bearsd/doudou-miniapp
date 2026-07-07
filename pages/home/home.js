const app = getApp()
const { LEVELS } = require('../../core/index.js')

Page({
  data: {
    doneCount: 0,
    totalCount: LEVELS.length,
    artworkCount: 0,
  },

  onShow() {
    // 每次回到首页刷新完成数（可能刚玩完一关）
    const progress = app.globalData.progress || {}
    const artworks = app.globalData.artworks || []
    this.setData({
      doneCount: Object.keys(progress).length,
      artworkCount: artworks.length,
    })
  },

  goPhoto() {
    wx.vibrateShort({ type: 'light' })
    wx.navigateTo({ url: '/pages/photo/photo' })
  },
  goLevels() {
    wx.vibrateShort({ type: 'light' })
    wx.navigateTo({ url: '/pages/levels/levels?mode=fill' })
  },
  goRepair() {
    wx.vibrateShort({ type: 'light' })
    wx.navigateTo({ url: '/pages/levels/levels?mode=repair' })
  },
  goGallery() {
    wx.vibrateShort({ type: 'light' })
    wx.navigateTo({ url: '/pages/gallery/gallery' })
  },

  onShareAppMessage() {
    return {
      title: '拼豆大师 · 手指烫豆成画',
      path: '/pages/home/home',
    }
  },
  onShareTimeline() {
    return {
      title: '拼豆大师 · 照片一键像素化',
      query: '',
    }
  },
})
