// utils/storage.js —— 存储封装（进度 / 作品 / 自定义关卡）
const app = getApp()

function readAll(key) {
  try { return wx.getStorageSync(key) || [] } catch (e) { return [] }
}

function writeAll(key, value) {
  try { wx.setStorageSync(key, value) } catch (e) {}
}

// ---------------- 进度 ----------------
function getProgress() {
  return app.globalData.progress || {}
}

function markCompleted(levelId) {
  const p = getProgress()
  p[levelId] = Date.now()
  app.globalData.progress = p
  writeAll('progress', p)
}

// ---------------- 自定义图纸 ----------------
function listCustomLevels() {
  return app.globalData.customLevels || []
}

function saveCustomLevel(level) {
  const list = listCustomLevels().slice()
  // 用 id 去重（同一张图重跑覆盖）
  const idx = list.findIndex((l) => l.id === level.id)
  if (idx >= 0) list[idx] = level
  else list.unshift(level)
  app.globalData.customLevels = list
  writeAll('customLevels', list)
  return list
}

function deleteCustomLevel(id) {
  const list = listCustomLevels().filter((l) => l.id !== id)
  app.globalData.customLevels = list
  writeAll('customLevels', list)
  return list
}

function getCustomLevelById(id) {
  return listCustomLevels().find((l) => l.id === id)
}

// ---------------- 作品 ----------------
function listArtworks() {
  return app.globalData.artworks || []
}

function saveArtwork(artwork) {
  const list = listArtworks().slice()
  list.unshift(artwork)
  app.globalData.artworks = list
  writeAll('artworks', list)
  return list
}

function deleteArtwork(id) {
  const list = listArtworks().filter((a) => a.id !== id)
  app.globalData.artworks = list
  writeAll('artworks', list)
  return list
}

module.exports = {
  getProgress,
  markCompleted,
  listCustomLevels,
  saveCustomLevel,
  deleteCustomLevel,
  getCustomLevelById,
  listArtworks,
  saveArtwork,
  deleteArtwork,
}
