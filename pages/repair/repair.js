Page({
  data: { levelId: '' },
  onLoad(query) { this.setData({ levelId: query.id || '' }) },
})
