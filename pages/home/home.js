const app = getApp()
const storage = require('../../utils/storage.js')

Page({
  data: {
    materialCount: 0,
    artworkCount: 0,
  },

  onShow() {
    const artworks = app.globalData.artworks || []
    const customs = storage.listCustomLevels()
    this.setData({
      materialCount: customs.length,
      artworkCount: artworks.length,
    })
  },

  goPhoto() {
    wx.vibrateShort({ type: 'light' })
    wx.navigateTo({ url: '/pages/photo/photo' })
  },
  goLevels() {
    wx.vibrateShort({ type: 'light' })
    wx.navigateTo({ url: '/pages/levels/levels' })
  },
  goGallery() {
    wx.vibrateShort({ type: 'light' })
    wx.navigateTo({ url: '/pages/gallery/gallery' })
  },

  onShareAppMessage() {
    return {
      title: '拼豆大师 · 一键生成拼豆图纸',
      path: '/pages/home/home',
    }
  },
  onShareTimeline() {
    return {
      title: '拼豆大师 · 照片转拼豆图纸',
      query: '',
    }
  },
})
