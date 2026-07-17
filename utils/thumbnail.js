// utils/thumbnail.js —— 关卡缩略图（与主玩法视觉一致）
//
// 直接按图纸原始 size 画。不做 downsample —— 缩略图就是"这张图纸的
// 完成态预览"，压缩会改变图案本身，玩家看到的就该是他要玩的样子。

const { drawBead, drawEmptySlot, beadLayout } = require('./bead.js')

// ctx: canvas 2D context
// canvasPx: 画布物理像素边长（已含 dpr 缩放）
// level: { size, colors, grid }
// bgColor: 缩略图卡片底色（默认淡奶油）
//
// 缩略图 = 熨烫完成后的成品预览
function drawLevelThumbnail(ctx, canvasPx, level, bgColor) {
  const grid = level.grid
  const n = grid.length

  const palette = {}
  for (const c of level.colors) palette[c.key] = c.hex

  ctx.fillStyle = bgColor || '#FFF9E8'
  const outerR = Math.max(4, canvasPx * 0.06)
  roundRect(ctx, 0, 0, canvasPx, canvasPx, outerR)
  ctx.fill()

  const pad = Math.max(2, Math.floor(canvasPx * 0.03))
  const inner = canvasPx - pad * 2
  const cell = inner / n

  // 每格 < 3px：直接扁平色块（放弃立体感换性能，实在太小画细节就是噪点）
  if (cell < 3) {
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

  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const k = grid[y][x]
      if (!k) continue
      const hex = palette[k]
      drawEmptySlot(ctx, pad + x * cell, pad + y * cell, cell, hex)
      const { beadSize, off } = beadLayout(cell, true)
      drawBead(ctx, pad + x * cell + off, pad + y * cell + off, beadSize, hex, true)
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
