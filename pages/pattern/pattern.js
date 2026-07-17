// pages/pattern/pattern.js —— 图纸详情 + 编辑工具
const app = getApp()
const { PALETTE, SERIES_LABEL, groupBySeries } = require('../../core/index.js')
const storage = require('../../utils/storage.js')
const { buildInventory, drawBeadPreview, drawBlueprint } = require('../../utils/patternDraw.js')
const {
  cloneLevel,
  pushHistory,
  replaceColor,
  ensureColor,
  setCell,
  setCells,
  mirrorHorizontal,
  removeLightBackground,
} = require('../../utils/patternEdit.js')

const MAX_HISTORY = 30

Page({
  data: {
    levelId: '',
    levelName: '',
    viewMode: 'bead',
    majorEvery: 10,
    majorOptions: [5, 8, 10],
    sourceUri: '',
    size: 0,
    total: 0,
    colorCount: 0,
    inventory: [],
    highlightKey: '',
    canvasCssPx: 320,
    editMode: false,
    multiSelect: false,
    selectedCount: 0,
    paintKey: '',
    paintCode: '',
    paintColor: '',
    canUndo: false,
    canRedo: false,
  },

  level: null,
  dpr: 2,
  ctx: null,
  canvas: null,
  layout: null,
  history: [],
  future: [],
  selectedCells: [],
  selectedSet: {},

  onLoad(query) {
    const levelId = query.id || ''
    const screen = app.globalData.screen || { width: 375, pixelRatio: 2 }
    this.dpr = screen.pixelRatio || 2
    const canvasCssPx = Math.floor(Math.min(screen.width || 375, 420) - 48)
    const level = storage.getCustomLevelById(levelId)
    if (!level) {
      wx.showToast({ title: '素材不存在', icon: 'none' })
      setTimeout(() => wx.navigateBack(), 400)
      return
    }
    this.level = cloneLevel(level)
    this.history = []
    this.future = []
    this.selectedCells = []
    this.selectedSet = {}
    this.refreshMeta({
      levelId,
      levelName: level.name || '我的图纸',
      sourceUri: level.sourceUri || '',
      canvasCssPx,
    })
    wx.setNavigationBarTitle({ title: level.name || '图纸详情' })
  },

  onReady() {
    this.initCanvas().then(() => this.redraw())
  },

  refreshMeta(extra) {
    const inv = buildInventory(this.level)
    const payload = Object.assign({
      size: this.level.size,
      total: inv.total,
      colorCount: inv.colorCount,
      inventory: inv.items,
      canUndo: this.history.length > 0,
      canRedo: this.future.length > 0,
      selectedCount: this.selectedCells.length,
    }, extra || {})
    this.setData(payload)
  },

  persist() {
    storage.saveCustomLevel(this.level)
  },

  commit(nextLevel) {
    pushHistory(this.history, this.level, MAX_HISTORY)
    this.future = []
    this.level = nextLevel
    this.persist()
    this.refreshMeta()
    this.redraw()
  },

  initCanvas() {
    return new Promise((resolve) => {
      const q = wx.createSelectorQuery().in(this)
      q.select('#cv-pattern').fields({ node: true, size: true }).exec((res) => {
        if (!res[0] || !res[0].node) return resolve()
        this.canvas = res[0].node
        this.ctx = this.canvas.getContext('2d')
        resolve()
      })
    })
  },

  onPickView(e) {
    const mode = e.currentTarget.dataset.mode
    if (!mode || mode === this.data.viewMode) return
    wx.vibrateShort({ type: 'light' })
    const patch = { viewMode: mode }
    if (mode === 'source' && this.data.editMode) {
      patch.editMode = false
      patch.multiSelect = false
    }
    this.setData(patch, () => {
      if (mode !== 'source') {
        wx.nextTick(() => this.initCanvas().then(() => this.redraw()))
      }
    })
  },

  onPickMajor(e) {
    const n = +e.currentTarget.dataset.n
    if (n === this.data.majorEvery) return
    wx.vibrateShort({ type: 'light' })
    this.setData({ majorEvery: n }, () => this.redraw())
  },

  onToggleEdit() {
    wx.vibrateShort({ type: 'light' })
    const editMode = !this.data.editMode
    const patch = {
      editMode,
      viewMode: editMode ? 'bead' : this.data.viewMode,
    }
    if (!editMode) {
      patch.multiSelect = false
      this.selectedCells = []
      this.selectedSet = {}
      patch.selectedCount = 0
    }
    this.setData(patch, () => {
      wx.nextTick(() => this.initCanvas().then(() => this.redraw()))
    })
  },

  onToggleMulti() {
    if (!this.data.editMode) {
      wx.showToast({ title: '先开启修豆块', icon: 'none' })
      return
    }
    wx.vibrateShort({ type: 'light' })
    const multiSelect = !this.data.multiSelect
    if (!multiSelect) {
      this.selectedCells = []
      this.selectedSet = {}
    }
    this.setData({ multiSelect, selectedCount: this.selectedCells.length }, () => this.redraw())
  },

  onMirror() {
    wx.vibrateShort({ type: 'light' })
    this.commit(mirrorHorizontal(this.level))
  },

  onRemoveBg() {
    wx.vibrateShort({ type: 'light' })
    wx.showModal({
      title: '去除白底？',
      content: '会把接近白色的格子清空',
      confirmText: '去除',
      success: (res) => {
        if (!res.confirm) return
        this.commit(removeLightBackground(this.level))
      },
    })
  },

  onUndo() {
    if (!this.history.length) return
    wx.vibrateShort({ type: 'light' })
    this.future.push(cloneLevel(this.level))
    this.level = this.history.pop()
    this.persist()
    this.refreshMeta()
    this.redraw()
  },

  onRedo() {
    if (!this.future.length) return
    wx.vibrateShort({ type: 'light' })
    pushHistory(this.history, this.level, MAX_HISTORY)
    this.level = this.future.pop()
    this.persist()
    this.refreshMeta()
    this.redraw()
  },

  onTapInventory(e) {
    const key = e.currentTarget.dataset.key
    if (!key) return
    wx.vibrateShort({ type: 'light' })
    const item = this.data.inventory.find((x) => x.key === key)

    if (this.data.editMode) {
      this.setData({
        paintKey: key,
        paintCode: item ? item.code : key,
        paintColor: item ? item.hex : '',
        highlightKey: key,
      }, () => this.redraw())
      return
    }

    const next = key === this.data.highlightKey ? '' : key
    this.setData({
      highlightKey: next,
      viewMode: 'blueprint',
    }, () => {
      wx.nextTick(() => this.initCanvas().then(() => this.redraw()))
    })
  },

  onReplaceColor(e) {
    const fromKey = e.currentTarget.dataset.key
    if (!fromKey) return
    this.replaceFromKey = fromKey
    const bySeries = groupBySeries(PALETTE)
    const seriesList = Object.keys(bySeries)
    this.pickColorSeries(seriesList, bySeries)
  },

  pickColorSeries(seriesList, bySeries) {
    if (!seriesList.length) {
      wx.showToast({ title: '没有可替换颜色', icon: 'none' })
      return
    }
    const page = seriesList.slice(0, 5)
    const rest = seriesList.slice(5)
    const itemList = page.map((s) => s + ' ' + (SERIES_LABEL[s] || '') + '系')
    if (rest.length) itemList.push('更多色系…')
    wx.showActionSheet({
      itemList,
      success: (res) => {
        if (res.tapIndex < page.length) {
          const series = page[res.tapIndex]
          const colors = (bySeries[series] || []).filter((c) => c.key !== this.replaceFromKey)
          this.showColorPicker(this.replaceFromKey, colors)
          return
        }
        this.pickColorSeries(rest, bySeries)
      },
    })
  },

  showColorPicker(fromKey, candidates) {
    if (!candidates.length) {
      wx.showToast({ title: '该色系无可选色', icon: 'none' })
      return
    }
    const page = candidates.slice(0, 5)
    const rest = candidates.slice(5)
    const itemList = page.map((c) => c.code + ' ' + c.hex)
    if (rest.length) itemList.push('更多颜色…')
    wx.showActionSheet({
      itemList,
      success: (res) => {
        if (res.tapIndex < page.length) {
          this.applyReplace(fromKey, page[res.tapIndex])
          return
        }
        this.showColorPicker(fromKey, rest)
      },
    })
  },

  applyReplace(fromKey, toColor) {
    if (!toColor) return
    wx.vibrateShort({ type: 'medium' })
    let next = ensureColor(this.level, toColor)
    next = replaceColor(next, fromKey, toColor.key)
    this.commit(next)
    this.setData({ highlightKey: toColor.key, paintKey: toColor.key, paintCode: toColor.code, paintColor: toColor.hex })
    wx.showToast({ title: '已替换为 ' + toColor.code, icon: 'none' })
  },

  onCanvasTouch(e) {
    if (this.data.viewMode === 'source') return
    if (!this.data.editMode) return
    const touch = e.touches && e.touches[0]
    if (!touch || !this.layout) return
    const x = touch.x
    const y = touch.y
    const { ox, oy, cell, board } = this.layout
    if (x < ox || y < oy || x > ox + board || y > oy + board) return
    const c = Math.floor((x - ox) / cell)
    const r = Math.floor((y - oy) / cell)
    if (r < 0 || c < 0 || r >= this.level.size || c >= this.level.size) return

    if (this.data.multiSelect) {
      const k = r + ',' + c
      if (this.selectedSet[k]) {
        delete this.selectedSet[k]
        this.selectedCells = this.selectedCells.filter((p) => !(p[0] === r && p[1] === c))
      } else {
        this.selectedSet[k] = true
        this.selectedCells.push([r, c])
      }
      this.setData({ selectedCount: this.selectedCells.length })
      this.redraw()
      return
    }

    if (!this.data.paintKey) {
      wx.showToast({ title: '先选画笔颜色', icon: 'none' })
      return
    }
    this.commit(setCell(this.level, r, c, this.data.paintKey))
  },

  onApplySelection() {
    if (!this.selectedCells.length) return
    if (!this.data.paintKey) {
      wx.showToast({ title: '先选画笔颜色', icon: 'none' })
      return
    }
    wx.vibrateShort({ type: 'medium' })
    const cells = this.selectedCells.slice()
    this.selectedCells = []
    this.selectedSet = {}
    this.setData({ selectedCount: 0 })
    this.commit(setCells(this.level, cells, this.data.paintKey))
  },

  onClearSelection() {
    this.selectedCells = []
    this.selectedSet = {}
    this.setData({ selectedCount: 0 })
    this.redraw()
  },

  redraw() {
    if (!this.level || this.data.viewMode === 'source') return
    if (!this.ctx || !this.canvas) return
    const css = this.data.canvasCssPx
    const dpr = this.dpr
    this.canvas.width = css * dpr
    this.canvas.height = css * dpr
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.ctx.clearRect(0, 0, css, css)

    const common = {
      majorEvery: this.data.majorEvery,
      highlightKey: this.data.highlightKey,
      selectedCells: this.selectedCells,
    }

    if (this.data.viewMode === 'bead' || this.data.editMode) {
      this.layout = drawBeadPreview(this.ctx, css, this.level, Object.assign({
        gridColor: 'rgba(0,0,0,0.45)',
      }, common))
    } else {
      this.layout = drawBlueprint(this.ctx, css, css, this.level, Object.assign({
        showLegend: true,
        pad: Math.max(16, Math.floor(css * 0.07)),
      }, common))
    }
  },

  onPlay() {
    if (!this.data.levelId) return
    wx.vibrateShort({ type: 'light' })
    this.persist()
    wx.navigateTo({ url: '/pages/game/game?id=' + this.data.levelId })
  },

  onSaveAlbum() {
    if (!this.level) return
    wx.vibrateShort({ type: 'light' })
    this.exportBlueprint().then((path) => {
      wx.saveImageToPhotosAlbum({
        filePath: path,
        success: () => wx.showToast({ title: '已存到相册', icon: 'success' }),
        fail: (e) => {
          if (e.errMsg && e.errMsg.indexOf('auth') >= 0) wx.openSetting()
          else wx.showToast({ title: '保存失败', icon: 'none' })
        },
      })
    }).catch((err) => {
      console.warn('[pattern] export failed', err)
      wx.showToast({ title: '导出失败', icon: 'none' })
    })
  },

  exportBlueprint() {
    return new Promise((resolve, reject) => {
      const q = wx.createSelectorQuery().in(this)
      q.select('#cv-export').fields({ node: true, size: true }).exec((res) => {
        if (!res[0] || !res[0].node) return reject(new Error('export canvas missing'))
        const cvs = res[0].node
        const inv = buildInventory(this.level)
        const boardPx = Math.min(1800, Math.max(900, this.level.size * 16))
        const legendExtra = Math.max(100, 36 + Math.ceil(inv.items.length / 3) * 28)
        const width = boardPx
        const height = boardPx + legendExtra
        const dpr = 2
        cvs.width = width * dpr
        cvs.height = height * dpr
        const ctx = cvs.getContext('2d')
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        drawBlueprint(ctx, width, height, this.level, {
          majorEvery: this.data.majorEvery,
          highlightKey: '',
          showLegend: true,
          inventory: inv,
          pad: Math.max(28, Math.floor(boardPx * 0.055)),
        })
        wx.canvasToTempFilePath({
          canvas: cvs,
          fileType: 'png',
          quality: 1,
          success: (r) => {
            try {
              const fs = wx.getFileSystemManager()
              const target = wx.env.USER_DATA_PATH + '/blueprint-' + Date.now() + '.png'
              fs.saveFileSync(r.tempFilePath, target)
              resolve(target)
            } catch (e) {
              resolve(r.tempFilePath)
            }
          },
          fail: reject,
        }, this)
      })
    })
  },

  onShareAppMessage() {
    return {
      title: '拼豆图纸：' + (this.data.levelName || ''),
      path: '/pages/pattern/pattern?id=' + this.data.levelId,
    }
  },
})
