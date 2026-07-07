// utils/thumbnail.js —— 关卡缩略图（萌系版）
// 用 utils/bead.js 的 drawBead 保持视觉一致

const { drawBead } = require('./bead.js')

const MAX_CELLS = 32   // 提高到 32，缩略图更清晰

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
// bgColor: 底色（默认淡奶油）
function drawLevelThumbnail(ctx, canvasPx, level, bgColor) {
  const grid = downsampleGrid(level.grid, MAX_CELLS)
  const n = grid.length

  const palette = {}
  for (const c of level.colors) palette[c.key] = c.hex

  // 圆角底 + 淡阴影
  ctx.fillStyle = bgColor || '#FFF9E8'
  const outerR = Math.max(4, canvasPx * 0.06)
  roundRect(ctx, 0, 0, canvasPx, canvasPx, outerR)
  ctx.fill()

  const pad = Math.max(3, Math.floor(canvasPx * 0.05))
  const inner = canvasPx - pad * 2
  const cell = inner / n

  // 小尺寸时豆子画得逼真；很小的时候（cell < 4）改成扁平色块（省性能又不糊）
  if (cell < 4) {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const k = grid[y][x]
        if (!k) continue
        ctx.fillStyle = palette[k]
        ctx.fillRect(pad + x * cell, pad + y * cell, cell + 0.5, cell + 0.5)
      }
    }
    return
  }

  // 用真豆子画（跟 game 页视觉完全一致）
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const k = grid[y][x]
      if (!k) continue
      const beadSize = cell * 0.92
      const off = (cell - beadSize) / 2
      drawBead(ctx, pad + x * cell + off, pad + y * cell + off, beadSize, palette[k], false)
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
