// core/board.js —— 棋盘操作纯逻辑（floodFill / mirror / 空板初始化）

function emptyFilled(size) {
  const g = new Array(size)
  for (let i = 0; i < size; i++) g[i] = new Array(size).fill(null)
  return g
}

// 镜像模式：一次操作要同时触发的对称格
// mode: 'none' | 'horizontal' | 'vertical' | 'both'
function mirrorTargets(row, col, size, mode) {
  const out = [[row, col]]
  if (mode === 'none') return out
  const mr = size - 1 - row
  const mc = size - 1 - col
  const seen = new Set([row + ',' + col])
  const push = (r, c) => {
    const k = r + ',' + c
    if (seen.has(k)) return
    seen.add(k)
    out.push([r, c])
  }
  if (mode === 'horizontal' || mode === 'both') push(row, mc)
  if (mode === 'vertical' || mode === 'both') push(mr, col)
  if (mode === 'both') push(mr, mc)
  return out
}

// 油漆桶：从 (startRow, startCol) 起，按 4 邻域扩散所有等于 colorKey
// 且尚未填充的格子。返回全部候选格。
function floodFillCells(level, filled, startRow, startCol, colorKey) {
  const size = level.size
  if (startRow < 0 || startCol < 0 || startRow >= size || startCol >= size) return []
  if (level.grid[startRow][startCol] !== colorKey) return []
  if (filled[startRow][startCol]) return []

  const visited = new Uint8Array(size * size)
  const result = []
  const queue = [startRow * size + startCol]
  visited[startRow * size + startCol] = 1

  while (queue.length) {
    const idx = queue.shift()
    const r = (idx / size) | 0
    const c = idx % size
    if (level.grid[r][c] !== colorKey) continue
    if (filled[r][c]) continue
    result.push([r, c])
    const neighbors = [
      [r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1],
    ]
    for (const [nr, nc] of neighbors) {
      if (nr < 0 || nc < 0 || nr >= size || nc >= size) continue
      const nidx = nr * size + nc
      if (visited[nidx]) continue
      visited[nidx] = 1
      queue.push(nidx)
    }
  }
  return result
}

module.exports = {
  emptyFilled,
  mirrorTargets,
  floodFillCells,
}
