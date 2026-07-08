// utils/bead.js —— X 压痕金字塔风格拼豆
//
// 参考真实拼豆珠子的立体感：豆子是四个梯形面从边缘往中心倾斜的"金字塔顶被削平"
// 形状。四条边在中心汇聚形成 X 型压痕，配合光照产生上亮下暗左中右暗的立体感。
//
// 画法（每颗豆子 6 层）：
//   1. 底部软阴影（可选）
//   2. 外壳方形圆角（暗色，梯形之间缝隙由它渗出形成 X 压痕）
//   3. 4 个梯形面：上（最亮）/ 左（中亮）/ 右（中暗）/ 下（最暗）
//   4. 中心平台（主色实心）
//   5. 左上斜三角高光斑（明亮反光）
//   6. 中心 X 压痕暗线（强化梯形汇聚感）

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
  const radius = size * 0.15
  const insetRatio = 0.32
  const inset = size * insetRatio
  const centerLeft = x + (size - inset) / 2
  const centerRight = x + (size + inset) / 2
  const centerTop = y + (size - inset) / 2
  const centerBottom = y + (size + inset) / 2

  const darkEdge = melted ? shade(hex, -20) : shade(hex, -35)
  const topFace = melted ? shade(hex, 15) : shade(hex, 32)
  const bottomFace = melted ? shade(hex, -20) : shade(hex, -28)
  const leftFace = melted ? shade(hex, 5) : shade(hex, 12)
  const rightFace = melted ? shade(hex, -10) : shade(hex, -15)

  // 1) 底部软阴影
  if (!melted && size >= 6) {
    const shadowOff = size * 0.05
    ctx.fillStyle = 'rgba(74, 58, 94, 0.16)'
    roundRectPath(ctx, x + shadowOff, y + shadowOff * 1.5, size, size, radius)
    ctx.fill()
  }

  // 2) 外壳（暗色底，作为梯形接缝的显示层）
  ctx.fillStyle = darkEdge
  roundRectPath(ctx, x, y, size, size, radius)
  ctx.fill()

  // 3) 4 个梯形面 —— 用 clip 到圆角外壳内
  ctx.save()
  roundRectPath(ctx, x, y, size, size, radius)
  ctx.clip()

  // 稍稍内缩一点，让边缘暗色透出，形成 X 缝隙感
  const gap = Math.max(0.5, size * 0.02)

  // 上梯形（最亮）
  ctx.fillStyle = topFace
  ctx.beginPath()
  ctx.moveTo(x + gap, y + gap)
  ctx.lineTo(x + size - gap, y + gap)
  ctx.lineTo(centerRight - gap * 0.7, centerTop - gap * 0.7)
  ctx.lineTo(centerLeft + gap * 0.7, centerTop - gap * 0.7)
  ctx.closePath()
  ctx.fill()

  // 下梯形（最暗）
  ctx.fillStyle = bottomFace
  ctx.beginPath()
  ctx.moveTo(x + gap, y + size - gap)
  ctx.lineTo(x + size - gap, y + size - gap)
  ctx.lineTo(centerRight - gap * 0.7, centerBottom + gap * 0.7)
  ctx.lineTo(centerLeft + gap * 0.7, centerBottom + gap * 0.7)
  ctx.closePath()
  ctx.fill()

  // 左梯形（中亮）
  ctx.fillStyle = leftFace
  ctx.beginPath()
  ctx.moveTo(x + gap, y + gap)
  ctx.lineTo(x + gap, y + size - gap)
  ctx.lineTo(centerLeft - gap * 0.7, centerBottom + gap * 0.7)
  ctx.lineTo(centerLeft - gap * 0.7, centerTop - gap * 0.7)
  ctx.closePath()
  ctx.fill()

  // 右梯形（中暗）
  ctx.fillStyle = rightFace
  ctx.beginPath()
  ctx.moveTo(x + size - gap, y + gap)
  ctx.lineTo(x + size - gap, y + size - gap)
  ctx.lineTo(centerRight + gap * 0.7, centerBottom + gap * 0.7)
  ctx.lineTo(centerRight + gap * 0.7, centerTop - gap * 0.7)
  ctx.closePath()
  ctx.fill()

  // 4) 中心平台（主色实心）
  ctx.fillStyle = hex
  ctx.fillRect(centerLeft, centerTop, inset, inset)

  ctx.restore()

  // 5) 左上斜三角高光斑
  if (!melted && size >= 8) {
    const hlSize = size * 0.28
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)'
    ctx.beginPath()
    ctx.moveTo(x + size * 0.15, y + size * 0.15)
    ctx.lineTo(x + size * 0.15 + hlSize, y + size * 0.15)
    ctx.lineTo(x + size * 0.15, y + size * 0.15 + hlSize)
    ctx.closePath()
    ctx.fill()
  }

  // 6) 中心 X 压痕暗线
  if (size >= 10) {
    ctx.strokeStyle = 'rgba(0, 0, 0, ' + (melted ? 0.16 : 0.24) + ')'
    ctx.lineWidth = Math.max(0.5, size * 0.03)
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(centerLeft, centerTop)
    ctx.lineTo(centerRight, centerBottom)
    ctx.moveTo(centerRight, centerTop)
    ctx.lineTo(centerLeft, centerBottom)
    ctx.stroke()
  }
}

// 画一格空槽
function drawEmptySlot(ctx, x, y, cellSize, hex) {
  ctx.fillStyle = hexWithAlpha(hex, 0.22)
  const pad = Math.max(0.5, cellSize * 0.06)
  roundRectPath(ctx, x + pad, y + pad, cellSize - pad * 2, cellSize - pad * 2, cellSize * 0.28)
  ctx.fill()

  if (cellSize < 8) return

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
