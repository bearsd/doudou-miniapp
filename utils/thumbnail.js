// utils/thumbnail.js —— 关卡缩略图（跟主玩法/修复模式视觉完全一致）

const { drawBead, drawEmptySlot } = require('./bead.js')

const MAX_CELLS = 32   // 缩略图最大分辨率 32×32；再大就 downsample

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
// bgColor: 缩略图卡片底色（默认淡奶油）
//
// 缩略图 = 一张"预览完成图"：跟玩法页一样，先画淡色空槽背景 + 深色凹坑，
// 目标格全部填上豆子（因为缩略图是完成态）
function drawLevelThumbnail(ctx, canvasPx, level, bgColor) {
  const grid = downsampleGrid(level.grid, MAX_CELLS)
  const n = grid.length

  const palette = {}
  for (const c of level.colors) palette[c.key] = c.hex

  // 圆角底
  ctx.fillStyle = bgColor || '#FFF9E8'
  const outerR = Math.max(4, canvasPx * 0.06)
  roundRect(ctx, 0, 0, canvasPx, canvasPx, outerR)
  ctx.fill()

  const pad = Math.max(3, Math.floor(canvasPx * 0.05))
  const inner = canvasPx - pad * 2
  const cell = inner / n

  // 每格 < 4px：直接扁平色块（缩略图太小画细节就是噪点）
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

  // 有目标色的格：先画空槽（淡色背景 + 凹坑），再叠上豆子
  // 视觉跟主玩法完成态完全一致
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const k = grid[y][x]
      if (!k) continue
      const hex = palette[k]
      // 空槽（跟 game/repair 页一致）
      drawEmptySlot(ctx, pad + x * cell, pad + y * cell, cell, hex)
      // 豆子（0.78 尺寸，跟玩法页一致）
      const beadSize = cell * 0.78
      const off = (cell - beadSize) / 2
      drawBead(ctx, pad + x * cell + off, pad + y * cell + off, beadSize, hex, false)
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
