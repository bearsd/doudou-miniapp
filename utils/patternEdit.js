// utils/patternEdit.js —— 图纸编辑：换色 / 镜像 / 去白底 / 修格

function cloneLevel(level) {
  return {
    id: level.id,
    name: level.name,
    size: level.size,
    category: level.category,
    sourceUri: level.sourceUri,
    createdAt: level.createdAt,
    colors: level.colors.map((c) => Object.assign({}, c)),
    grid: level.grid.map((row) => row.slice()),
  }
}

function pushHistory(history, level, max) {
  history.push(cloneLevel(level))
  const limit = max || 30
  while (history.length > limit) history.shift()
}

function replaceColor(level, fromKey, toKey) {
  if (!fromKey || !toKey || fromKey === toKey) return level
  const next = cloneLevel(level)
  const size = next.size
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (next.grid[r][c] === fromKey) next.grid[r][c] = toKey
    }
  }
  // 确保 toKey 在 colors 里
  if (!next.colors.some((c) => c.key === toKey)) {
    const from = level.colors.find((c) => c.key === fromKey)
    // toKey 必须来自已有 palette 项，由调用方保证
    if (from) {
      // no-op: toKey should exist in inventory or full palette passed in
    }
  }
  return pruneUnusedColors(next)
}

function ensureColor(level, color) {
  if (!color || !color.key) return level
  if (level.colors.some((c) => c.key === color.key)) return level
  const next = cloneLevel(level)
  next.colors.push(Object.assign({}, color))
  return next
}

function setCell(level, row, col, colorKey) {
  const size = level.size
  if (row < 0 || col < 0 || row >= size || col >= size) return level
  const next = cloneLevel(level)
  next.grid[row][col] = colorKey || null
  return pruneUnusedColors(next)
}

function setCells(level, cells, colorKey) {
  const next = cloneLevel(level)
  const size = next.size
  for (let i = 0; i < cells.length; i++) {
    const [r, c] = cells[i]
    if (r < 0 || c < 0 || r >= size || c >= size) continue
    next.grid[r][c] = colorKey || null
  }
  return pruneUnusedColors(next)
}

function mirrorHorizontal(level) {
  const next = cloneLevel(level)
  const size = next.size
  for (let r = 0; r < size; r++) {
    next.grid[r] = next.grid[r].slice().reverse()
  }
  return next
}

// 去掉接近白色的背景格（常见照片白底）
function removeLightBackground(level, threshold) {
  const thr = threshold == null ? 245 : threshold
  const next = cloneLevel(level)
  const hexByKey = {}
  for (const c of next.colors) hexByKey[c.key] = c.hex
  const size = next.size
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const k = next.grid[r][c]
      if (!k) continue
      const hex = hexByKey[k]
      if (!hex) continue
      if (isLight(hex, thr)) next.grid[r][c] = null
    }
  }
  return pruneUnusedColors(next)
}

function isLight(hex, thr) {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return r >= thr && g >= thr && b >= thr
}

function pruneUnusedColors(level) {
  const used = {}
  const size = level.size
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const k = level.grid[r][c]
      if (k) used[k] = true
    }
  }
  const next = cloneLevel(level)
  next.colors = next.colors.filter((c) => used[c.key])
  return next
}

module.exports = {
  cloneLevel,
  pushHistory,
  replaceColor,
  ensureColor,
  setCell,
  setCells,
  mirrorHorizontal,
  removeLightBackground,
  pruneUnusedColors,
}
