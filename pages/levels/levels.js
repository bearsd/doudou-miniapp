const app = getApp()
const { LEVELS, countCellsByColor } = require('../../core/index.js')
const { drawLevelThumbnail } = require('../../utils/thumbnail.js')
const storage = require('../../utils/storage.js')

const DIFFICULTIES = [
  { key: 'low', label: '低 · 16×16', match: (s) => s <= 16 },
  { key: 'mid', label: '中 · 32×32', match: (s) => s > 16 && s <= 32 },
  { key: 'high', label: '高 · 64×64', match: (s) => s > 32 },
]

Page({
  data: {
    mode: 'fill',
    difficulty: 'low',
    difficulties: DIFFICULTIES.map(({ key, label }) => ({ key, label })),
    // 每档：{ customs: [...], officials: [...] }
    grouped: {
      low: { customs: [], officials: [] },
      mid: { customs: [], officials: [] },
      high: { customs: [], officials: [] },
    },
    doneMap: {},
    showPhotoCta: true,
  },

  drawnDiffs: {},
  dpr: 2,
  // 缓存自定义关卡列表签名，onShow 时判断是否需要重画
  lastCustomSig: '',
  // 全部关卡数据（official + custom）合并索引，画缩略图时取用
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
    // 从其他页返回时，检查两件事：完成进度、自定义关卡列表
    const progress = app.globalData.progress || {}
    const customs = storage.listCustomLevels()
    const customSig = customs.map((c) => c.id).join(',')
    const progressChanged = JSON.stringify(progress) !== JSON.stringify(this.data.doneMap)
    const customsChanged = customSig !== this.lastCustomSig

    if (customsChanged) {
      // 自定义关卡变化 —— 完全重建 + 重画
      this.rebuild(this.data.mode)
    } else if (progressChanged) {
      // 仅 done 状态变，浅更新
      const grouped = this.data.grouped
      const next = {}
      for (const g of ['low', 'mid', 'high']) {
        next[g] = {
          customs: grouped[g].customs.map((l) => ({ ...l, done: !!progress[l.id] })),
          officials: grouped[g].officials.map((l) => ({ ...l, done: !!progress[l.id] })),
        }
      }
      this.setData({ doneMap: progress, grouped: next })
    }
  },

  rebuild(mode) {
    const progress = app.globalData.progress || {}
    const customs = storage.listCustomLevels()
    this.lastCustomSig = customs.map((c) => c.id).join(',')

    // 汇总所有关卡 —— 供画缩略图和 game/repair 页取用
    // 注：官方走 core.LEVELS，自定义走 storage —— game.js 也要走同样的 fallback
    this.allLevelsById = {}
    for (const lv of LEVELS) this.allLevelsById[lv.id] = lv
    for (const lv of customs) this.allLevelsById[lv.id] = lv

    const build = (arr, isCustom) =>
      arr.map((level) => {
        const total = Object.values(countCellsByColor(level)).reduce((a, b) => a + b, 0)
        return {
          id: level.id,
          name: level.name,
          size: level.size,
          total,
          done: !!progress[level.id],
          isCustom,
        }
      })

    const grouped = {
      low: { customs: [], officials: [] },
      mid: { customs: [], officials: [] },
      high: { customs: [], officials: [] },
    }
    for (const level of LEVELS) {
      const diff = DIFFICULTIES.find((d) => d.match(level.size))
      if (!diff) continue
      grouped[diff.key].officials.push(build([level], false)[0])
    }
    for (const level of customs) {
      const diff = DIFFICULTIES.find((d) => d.match(level.size))
      if (!diff) continue
      grouped[diff.key].customs.push(build([level], true)[0])
    }

    // 完全重建后，所有难度都需要重画
    this.drawnDiffs = {}

    this.setData({
      mode,
      grouped,
      doneMap: progress,
      showPhotoCta: mode === 'fill',
    }, () => {
      this.drawDifficulty(this.data.difficulty)
    })
  },

  onSelectDifficulty(e) {
    const key = e.currentTarget.dataset.key
    if (key === this.data.difficulty) return
    wx.vibrateShort({ type: 'light' })
    this.setData({ difficulty: key }, () => {
      if (!this.drawnDiffs[key]) this.drawDifficulty(key)
    })
  },

  drawDifficulty(diffKey) {
    if (this.drawnDiffs[diffKey]) return
    const group = this.data.grouped[diffKey]
    if (!group) { this.drawnDiffs[diffKey] = true; return }
    const list = group.customs.concat(group.officials)
    if (list.length === 0) { this.drawnDiffs[diffKey] = true; return }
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
      this.drawnDiffs[diffKey] = true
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

  // 长按自定义关卡 —— 弹删除确认
  onLongPressLevel(e) {
    const id = e.currentTarget.dataset.id
    const isCustom = e.currentTarget.dataset.custom
    if (!isCustom) return
    wx.vibrateShort({ type: 'medium' })
    wx.showModal({
      title: '删除这张图纸？',
      content: '此操作无法撤销',
      confirmText: '删除',
      confirmColor: '#FF5C7A',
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
