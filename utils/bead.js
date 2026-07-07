// utils/bead.js —— 豆子绘制（canvas 版）
// 从 doudou-app/src/game/HamaBead.tsx 的风格移植：
//   - 外圈暗边（-70 shade）
//   - 主色圆角矩形（内缩 8%）
//   - 45° 白色高光菱形
// 一颗豆子 = 3 条 draw 指令，比 RN 版少 2 层，性能友好。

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
// melted=true 时用融固定后的暗色调（豆子熨烫过的效果）
function drawBead(ctx, x, y, size, hex, melted) {
  if (!hex) return
  const radius = size * 0.25
  const darkEdge = shade(hex, melted ? -30 : -70)
  const diamond = size * (melted ? 0.36 : 0.44)

  // 外圈暗边
  ctx.fillStyle = darkEdge
  roundRectPath(ctx, x, y, size, size, radius)
  ctx.fill()

  // 主色内圈（内缩 8%）
  const inX = x + size * 0.08
  const inY = y + size * 0.08
  const inSize = size * 0.84
  ctx.fillStyle = hex
  roundRectPath(ctx, inX, inY, inSize, inSize, radius * 0.85)
  ctx.fill()

  // 45° 高光菱形
  const cx = x + size / 2
  const cy = y + size / 2
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(Math.PI / 4)
  ctx.fillStyle = melted ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.55)'
  ctx.fillRect(-diamond / 2, -diamond / 2, diamond, diamond)
  ctx.restore()
}

// 画一格空槽（目标色淡底 + 中央深色小方块提示 "这里放豆子"）
// 大尺寸走圆角矩形好看；小尺寸走 fillRect（圆角会被 antialias 糊成一团）
function drawEmptySlot(ctx, x, y, cellSize, hex) {
  // 淡底 —— 用主色 35% 透明
  ctx.fillStyle = hexWithAlpha(hex, 0.35)
  ctx.fillRect(x, y, cellSize, cellSize)

  // 中央深色凹槽
  const inner = cellSize * 0.7
  const off = (cellSize - inner) / 2
  ctx.fillStyle = 'rgba(0,0,0,0.32)'
  if (cellSize >= 12) {
    roundRectPath(ctx, x + off, y + off, inner, inner, inner * 0.18)
    ctx.fill()
  } else {
    // 小尺寸：直角矩形更清晰
    ctx.fillRect(x + off, y + off, inner, inner)
  }
}

module.exports = {
  drawBead,
  drawEmptySlot,
  shade,
  hexWithAlpha,
  roundRectPath,
}
