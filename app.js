// app.js —— 小程序全局入口
const audio = require('./utils/audio.js')
const config = require('./utils/config.js')

App({
  globalData: {
    // 关卡完成进度：{ [levelId]: completedAt }
    progress: {},
    // 作品列表（缩略图 URL + 元数据）
    artworks: [],
    // 自定义图纸库（照片转拼豆生成的）
    customLevels: [],
    // 屏幕尺寸缓存
    screen: null,
    cloudReady: false,
  },

  onLaunch() {
    // 缓存屏幕信息（避免每页都算）
    const info = wx.getWindowInfo()
    this.globalData.screen = {
      width: info.windowWidth,
      height: info.windowHeight,
      pixelRatio: info.pixelRatio,
      safeAreaTop: info.safeArea.top,
      safeAreaBottom: info.windowHeight - info.safeArea.bottom,
    }

    // 从本地存储恢复进度和作品
    try {
      this.globalData.progress = wx.getStorageSync('progress') || {}
      this.globalData.artworks = wx.getStorageSync('artworks') || []
      this.globalData.customLevels = wx.getStorageSync('customLevels') || []
    } catch (e) {
      console.warn('[app] restore storage failed', e)
    }

    // 云开发（万相 AI）
    if (config.cloudEnvId && wx.cloud) {
      try {
        wx.cloud.init({
          env: config.cloudEnvId,
          traceUser: true,
        })
        this.globalData.cloudReady = true
      } catch (e) {
        console.warn('[app] cloud init failed', e)
        this.globalData.cloudReady = false
      }
    }

    // 预初始化音效池
    audio.initAudio()
  },
})
