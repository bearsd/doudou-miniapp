// utils/thumbnail.js —— canvas 关卡缩略图绘制
// 一次性把整张关卡缩略图画在给定 ctx 上。永不重画（缩略图不需要交互）。

// 缩略图最大展示 24x24 网格，超出的按块聚合成一格，保证 64x64 关卡也只画 576 个色块
const MAX_CELLS = 24

function downsampleGrid(grid, maxSize) {
  const srcSize = grid.length
  if (srcSize <= maxSize) return grid
  const out = new Array(maxSize)
  for (let i = 0; i < maxSize; i++) out[i] = new Array(maxSize).fill(null)
  const block = srcSize / maxSize
  for (let y = 0; y < maxSize; y++) {
    for (let x = 0; x < maxSize; x++) {
      const sy = Math.min(srcSize - 1, Math.floor(y * block + block / 2))
      const sx = Math.min(srcSize - 1, Math.floor(x * block + block / 2))
      out[y][x] = grid[sy][sx]
    }
  }
  return out
}

// ctx: canvas 2D context
// canvasPx: 画布物理像素边长（已含 dpr 缩放）
// level: { size, colors, grid }
// 背景色可选
function drawLevelThumbnail(ctx, canvasPx, level, bgColor) {
  const grid = downsampleGrid(level.grid, MAX_CELLS)
  const n = grid.length

  // 调色板 map（颜色 key → hex）
  const palette = {}
  for (const c of level.colors) palette[c.key] = c.hex

  // 底 + 描边（暗色木板效果）
  ctx.fillStyle = bgColor || '#3B4A63'
  ctx.fillRect(0, 0, canvasPx, canvasPx)

  const pad = Math.max(2, Math.floor(canvasPx * 0.03))
  const inner = canvasPx - pad * 2
  const cell = inner / n
  // 圆角半径，占 15% 格子边长（小尺寸时接近方块，大尺寸时更圆润）
  const radius = cell * 0.15

  // 逐格填色 —— 一次遍历完成
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const k = grid[y][x]
      if (!k) continue
      const hex = palette[k]
      if (!hex) continue
      ctx.fillStyle = hex
      const rx = pad + x * cell
      const ry = pad + y * cell
      // 微收 1px 让格子有间隙，好看
      const size = cell - 0.5
      if (cell < 6) {
        // 小尺寸直接画矩形（画圆角开销更大且视觉几乎无差异）
        ctx.fillRect(rx, ry, size, size)
      } else {
        roundRect(ctx, rx, ry, size, size, radius)
        ctx.fill()
      }
    }
  }
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.lineTo(x + w - rr, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr)
  ctx.lineTo(x + w, y + h - rr)
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
  ctx.lineTo(x + rr, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr)
  ctx.lineTo(x, y + rr)
  ctx.quadraticCurveTo(x, y, x + rr, y)
  ctx.closePath()
}

module.exports = {
  drawLevelThumbnail,
  roundRect,
}
