// utils/bead.js —— 豆子 / 空槽绘制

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

// 画一颗豆子；小尺寸自动 LOD 扁平化
function drawBead(ctx, x, y, size, hex, melted) {
  if (!hex) return

  if (size < 6) {
    ctx.fillStyle = melted ? shade(hex, -25) : hex
    roundRectPath(ctx, x, y, size, size, size * 0.25)
    ctx.fill()
    return
  }

  const radius = size / 2
  const shadowSize = size * 0.05
  const darkEdge = shade(hex, melted ? -25 : -40)
  const highlight = shade(hex, 60)

  if (!melted && size >= 8) {
    ctx.fillStyle = 'rgba(74, 58, 94, 0.18)'
    ctx.beginPath()
    ctx.arc(x + size / 2 + shadowSize, y + size / 2 + shadowSize * 1.5, radius, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.fillStyle = darkEdge
  ctx.beginPath()
  ctx.arc(x + size / 2, y + size / 2, radius, 0, Math.PI * 2)
  ctx.fill()

  const inX = x + size * 0.06
  const inY = y + size * 0.06
  const inSize = size * 0.88
  ctx.fillStyle = hex
  ctx.beginPath()
  ctx.arc(inX + inSize / 2, inY + inSize / 2, inSize / 2, 0, Math.PI * 2)
  ctx.fill()

  if (size >= 8) {
    const hlSize = size * 0.42
    const hlX = x + size * 0.15
    const hlY = y + size * 0.15
    const grad = ctx.createLinearGradient(hlX, hlY, hlX + hlSize, hlY + hlSize)
    grad.addColorStop(0, hexWithAlpha('#FFFFFF', melted ? 0.35 : 0.7))
    grad.addColorStop(1, hexWithAlpha(highlight, 0))
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(hlX + hlSize / 2, hlY + hlSize / 2, hlSize / 2, 0, Math.PI * 2)
    ctx.fill()
  }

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

// 画一格空槽：圆形凹坑，接近真实拼豆板
function drawEmptySlot(ctx, x, y, cellSize, hex, code) {
  const pad = Math.max(0.5, cellSize * 0.05)
  const innerX = x + pad
  const innerY = y + pad
  const innerSize = cellSize - pad * 2
  const radius = innerSize / 2

  if (cellSize < 6) {
    ctx.fillStyle = hexWithAlpha(hex, 0.5)
    ctx.beginPath()
    ctx.arc(innerX + radius, innerY + radius, radius, 0, Math.PI * 2)
    ctx.fill()
    return
  }

  ctx.fillStyle = hexWithAlpha(hex, 0.18)
  ctx.beginPath()
  ctx.arc(innerX + radius, innerY + radius, radius, 0, Math.PI * 2)
  ctx.fill()

  const grad = ctx.createRadialGradient(
    innerX + radius * 0.65,
    innerY + radius * 0.65,
    radius * 0.2,
    innerX + radius,
    innerY + radius,
    radius
  )
  grad.addColorStop(0, 'rgba(255,255,255,0.55)')
  grad.addColorStop(0.62, hexWithAlpha(hex, 0.25))
  grad.addColorStop(1, 'rgba(74,58,94,0.2)')
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.arc(innerX + radius, innerY + radius, radius, 0, Math.PI * 2)
  ctx.fill()

  ctx.strokeStyle = hexWithAlpha(shade(hex, -45), 0.75)
  ctx.lineWidth = Math.max(0.8, cellSize * 0.06)
  ctx.beginPath()
  ctx.arc(innerX + radius, innerY + radius, radius - ctx.lineWidth / 2, 0, Math.PI * 2)
  ctx.stroke()

  if (cellSize >= 18 && code) {
    ctx.fillStyle = hexWithAlpha(shade(hex, -60), 0.55)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold ' + Math.max(6, Math.floor(cellSize * 0.22)) + 'px sans-serif'
    ctx.fillText(code, x + cellSize / 2, y + cellSize / 2)
  }
}

module.exports = {
  drawBead,
  drawEmptySlot,
  shade,
  hexWithAlpha,
  roundRectPath,
}
