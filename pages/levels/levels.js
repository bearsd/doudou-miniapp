const app = getApp()
const { LEVELS, countCellsByColor } = require('../../core/index.js')
const { drawLevelThumbnail } = require('../../utils/thumbnail.js')

const DIFFICULTIES = [
  { key: 'low', label: '低 · 16×16', match: (s) => s <= 16 },
  { key: 'mid', label: '中 · 32×32', match: (s) => s > 16 && s <= 32 },
  { key: 'high', label: '高 · 64×64', match: (s) => s > 32 },
]

Page({
  data: {
    mode: 'fill',            // 'fill' | 'repair'
    difficulty: 'low',
    difficulties: DIFFICULTIES.map(({ key, label }) => ({ key, label })),
    // 三档分组后的关卡列表（含预计算的 total / done 状态）
    grouped: { low: [], mid: [], high: [] },
    doneMap: {},
    showPhotoCta: true,
  },

  // 已经画过缩略图的 difficulty，避免重复画
  drawnDiffs: {},
  // 缓存屏幕 dpr，减少查询
  dpr: 2,

  onLoad(query) {
    const mode = query.mode || 'fill'
    const screen = app.globalData.screen || {}
    this.dpr = screen.pixelRatio || 2

    const progress = app.globalData.progress || {}

    const grouped = { low: [], mid: [], high: [] }
    for (const level of LEVELS) {
      const diff = DIFFICULTIES.find((d) => d.match(level.size))
      if (!diff) continue
      const total = Object.values(countCellsByColor(level)).reduce((a, b) => a + b, 0)
      grouped[diff.key].push({
        id: level.id,
        name: level.name,
        size: level.size,
        total,
        done: !!progress[level.id],
      })
    }

    this.setData({
      mode,
      grouped,
      doneMap: progress,
      showPhotoCta: mode === 'fill',
    }, () => {
      // 首屏就是 low，直接画
      this.drawDifficulty('low')
    })

    wx.setNavigationBarTitle({
      title: mode === 'repair' ? '修复模式' : '关卡库',
    })
  },

  onShow() {
    // 刷新完成状态（可能刚玩完一关）
    const progress = app.globalData.progress || {}
    const changed = JSON.stringify(progress) !== JSON.stringify(this.data.doneMap)
    if (changed) {
      const grouped = { low: [], mid: [], high: [] }
      for (const g of ['low', 'mid', 'high']) {
        grouped[g] = this.data.grouped[g].map((l) => ({
          ...l,
          done: !!progress[l.id],
        }))
      }
      this.setData({ doneMap: progress, grouped })
    }
  },

  // 切换难度 —— 只切 UI；未画过的难度懒加载画
  onSelectDifficulty(e) {
    const key = e.currentTarget.dataset.key
    if (key === this.data.difficulty) return
    wx.vibrateShort({ type: 'light' })
    this.setData({ difficulty: key }, () => {
      if (!this.drawnDiffs[key]) this.drawDifficulty(key)
    })
  },

  // 画给定难度所有关卡的缩略图 —— 只画一次
  drawDifficulty(diffKey) {
    if (this.drawnDiffs[diffKey]) return
    const levels = this.data.grouped[diffKey]
    if (!levels || levels.length === 0) {
      this.drawnDiffs[diffKey] = true
      return
    }
    const dpr = this.dpr
    // 等 DOM 布局完成后再查 canvas 节点
    wx.nextTick(() => {
      const query = wx.createSelectorQuery().in(this)
      levels.forEach((lv) => {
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
          const level = LEVELS.find((l) => l.id === levels[i].id)
          if (level) {
            drawLevelThumbnail(ctx, cssW, level, '#3B4A63')
          }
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

  onOpenPhoto() {
    wx.vibrateShort({ type: 'light' })
    wx.navigateTo({ url: '/pages/photo/photo' })
  },
})
