const storage = require('../../utils/storage.js')
const app = getApp()

function formatDuration(ms) {
  if (!ms || ms <= 0) return ''
  const s = Math.floor(ms / 1000)
  const m = Math.floor(s / 60)
  const ss = s % 60
  if (m > 0) return m + ' 分 ' + ss + ' 秒'
  return ss + ' 秒'
}

Page({
  data: {
    artworks: [],
    preview: null,   // { uri, levelName, beadTotal, createdAt, steps, elapsedMs, ... } | null
  },

  onShow() {
    this.refresh()
  },

  refresh() {
    const list = storage.listArtworks().map((a) => ({
      ...a,
      dateText: this.formatDate(a.createdAt),
      elapsedText: formatDuration(a.elapsedMs),
    }))
    this.setData({ artworks: list })
  },

  formatDate(ts) {
    if (!ts) return ''
    const d = new Date(ts)
    const pad = (n) => (n < 10 ? '0' + n : '' + n)
    return d.getFullYear() + '/' + pad(d.getMonth() + 1) + '/' + pad(d.getDate())
  },

  onPreview(e) {
    const idx = e.currentTarget.dataset.i
    const item = this.data.artworks[idx]
    if (!item) return
    wx.vibrateShort({ type: 'light' })
    this.setData({ preview: item })
  },

  onClosePreview() {
    this.setData({ preview: null })
  },

  onShareImage() {
    if (!this.data.preview) return
    wx.showShareImageMenu({ path: this.data.preview.uri })
  },

  onSaveToAlbum() {
    if (!this.data.preview) return
    wx.saveImageToPhotosAlbum({
      filePath: this.data.preview.uri,
      success: () => wx.showToast({ title: '已存到相册', icon: 'success' }),
      fail: (e) => {
        // 用户拒绝授权
        if (e.errMsg && e.errMsg.indexOf('auth') >= 0) {
          wx.openSetting({
            success: (res) => {
              if (res.authSetting['scope.writePhotosAlbum']) {
                this.onSaveToAlbum()
              }
            },
          })
        } else {
          wx.showToast({ title: '保存失败', icon: 'none' })
        }
      },
    })
  },

  onOpen3D() {
    const p = this.data.preview
    if (!p || !p.filled || !p.level) {
      wx.showToast({ title: '早期作品无 3D 数据', icon: 'none' })
      return
    }
    wx.vibrateShort({ type: 'light' })
    // 重建 paletteByKey
    const paletteByKey = {}
    for (const c of p.level.colors) paletteByKey[c.key] = c.hex
    app.globalData.viewer3dPayload = {
      levelId: p.levelId,
      levelName: p.levelName,
      level: p.level,
      filled: p.filled,
      paletteByKey,
      ironed: true,
    }
    wx.navigateTo({ url: '/package3d/pages/viewer3d/viewer3d' })
  },

  onDelete() {
    if (!this.data.preview) return
    const id = this.data.preview.id
    wx.showModal({
      title: '删除这幅作品？',
      content: '此操作无法撤销',
      confirmText: '删除',
      confirmColor: '#FF5C7A',
      success: (res) => {
        if (!res.confirm) return
        storage.deleteArtwork(id)
        this.setData({ preview: null })
        this.refresh()
      },
    })
  },

  noop() {},

  onShareAppMessage() {
    const p = this.data.preview
    if (p) {
      return {
        title: '我拼了幅"' + p.levelName + '"，共 ' + p.beadTotal + ' 颗豆',
        path: '/pages/gallery/gallery',
        imageUrl: p.uri,
      }
    }
    return {
      title: '拼豆大师 · 我的作品',
      path: '/pages/gallery/gallery',
    }
  },
  onShareTimeline() {
    return {
      title: '拼豆大师 · 我的作品',
      query: '',
    }
  },
})
