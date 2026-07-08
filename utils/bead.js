// utils/bead.js —— 豆子绘制（萌系版）
//
// 新画法要点：
//   - 豆子外圈更柔和的暗边（-40 而非 -70）
//   - 主色+高光更明亮，圆角更圆
//   - 中央十字型高光（真实拼豆珠子中心有小圆孔）
//   - 空槽用主色淡底 + 中央虚线圆环，看起来像"空的凹槽"

function shade(hex, amt) {
  const r = Math.max(0, Math.min(255, parseInt(hex.slice(1, 3), 16) + amt))
  const g = Math.max(0, Math.min(255, parseInt(hex.slice(3, 5), 16) + amt))
  const b = Math.max(0, Math.min(255, parseInt(hex.slice(5, 7), 16) + amt))
  return 'rgb(' + r + ',' + g + ',' + b + ')'
}

function hexWithAlpha(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')'
}

function roundRectPath(ctx, x, y, w, h, r) {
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

// 画一颗豆子。x/y 是左上角；size 是边长；hex 是主色。
// melted=true 时是熨烫过的暗色调
function drawBead(ctx, x, y, size, hex, melted) {
  if (!hex) return
  const radius = size * 0.35   // 更圆的圆角
  const shadowSize = size * 0.05
  const darkEdge = shade(hex, melted ? -25 : -40)
  const highlight = shade(hex, 60)

  // 底部软阴影（营造浮起感）
  if (!melted && size >= 6) {
    ctx.fillStyle = 'rgba(74, 58, 94, 0.18)'
    roundRectPath(ctx, x + shadowSize, y + shadowSize * 1.5, size, size, radius)
    ctx.fill()
  }

  // 外圈暗边
  ctx.fillStyle = darkEdge
  roundRectPath(ctx, x, y, size, size, radius)
  ctx.fill()

  // 主色内圈（内缩 6%）
  const inX = x + size * 0.06
  const inY = y + size * 0.06
  const inSize = size * 0.88
  ctx.fillStyle = hex
  roundRectPath(ctx, inX, inY, inSize, inSize, radius * 0.9)
  ctx.fill()

  // 高光：左上方一小片明亮渐变
  if (size >= 8) {
    const hlSize = size * 0.42
    const hlX = x + size * 0.15
    const hlY = y + size * 0.15
    const grad = ctx.createLinearGradient(hlX, hlY, hlX + hlSize, hlY + hlSize)
    grad.addColorStop(0, hexWithAlpha('#FFFFFF', melted ? 0.35 : 0.7))
    grad.addColorStop(1, hexWithAlpha(highlight, 0))
    ctx.fillStyle = grad
    roundRectPath(ctx, hlX, hlY, hlSize, hlSize, hlSize * 0.5)
    ctx.fill()
  }

  // 中央小孔（真实拼豆珠子中间有孔）
  if (size >= 12) {
    const holeSize = size * 0.18
    const holeX = x + (size - holeSize) / 2
    const holeY = y + (size - holeSize) / 2
    ctx.fillStyle = melted ? shade(hex, -50) : shade(hex, -30)
    ctx.beginPath()
    ctx.arc(holeX + holeSize / 2, holeY + holeSize / 2, holeSize / 2, 0, Math.PI * 2)
    ctx.fill()
  }
}

// 画一格空槽 —— 主色淡底 + 中央虚线圆点/环
function drawEmptySlot(ctx, x, y, cellSize, hex) {
  // 主色淡底
  ctx.fillStyle = hexWithAlpha(hex, 0.22)
  const pad = Math.max(0.5, cellSize * 0.06)
  roundRectPath(ctx, x + pad, y + pad, cellSize - pad * 2, cellSize - pad * 2, cellSize * 0.28)
  ctx.fill()

  if (cellSize < 8) return

  // 中央深色小圆点（不再是硬方块，圆润）
  const dotSize = cellSize * 0.28
  const cx = x + cellSize / 2
  const cy = y + cellSize / 2
  ctx.fillStyle = hexWithAlpha(hex, 0.55)
  ctx.beginPath()
  ctx.arc(cx, cy, dotSize / 2, 0, Math.PI * 2)
  ctx.fill()
}

module.exports = {
  drawBead,
  drawEmptySlot,
  shade,
  hexWithAlpha,
  roundRectPath,
}
