// utils/bead.js —— 伪 3D 拼豆（顶视圆柱中空珠 + 熨烫熔合态）
//
// 未熨烫：圆形圆柱珠 + 中心空孔，顶光 + 侧面厚度
// 熨烫后：孔闭合、珠体胀大贴合、表面变平、带柔和高光

const RAW_FILL = 0.82
const MELTED_FILL = 0.98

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

// 单格内豆子尺寸与偏移（melted 胀大贴合）
function beadLayout(cellSize, melted) {
  const ratio = melted ? MELTED_FILL : RAW_FILL
  const beadSize = cellSize * ratio
  return {
    beadSize,
    off: (cellSize - beadSize) / 2,
    ratio,
  }
}

// 画一颗豆子。x/y 是左上角；size 是边长；hex 是主色。
// melted=true → 熨烫熔合态（孔闭合、胀大、平整光泽）
function drawBead(ctx, x, y, size, hex, melted) {
  if (!hex) return

  if (size < 5) {
    ctx.fillStyle = melted ? shade(hex, 10) : hex
    if (melted) {
      ctx.fillRect(x, y, size, size)
    } else {
      ctx.beginPath()
      ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2)
      ctx.fill()
    }
    return
  }

  if (melted) {
    drawMeltedBead(ctx, x, y, size, hex)
  } else {
    drawRawBead(ctx, x, y, size, hex)
  }
}

// 未熨烫：圆柱中空珠
function drawRawBead(ctx, x, y, size, hex) {
  const cx = x + size / 2
  const cy = y + size / 2
  const r = size / 2
  const holeR = r * 0.34
  const rimOuter = r * 0.92

  // 1) 底部软阴影（厚度感）
  ctx.save()
  ctx.fillStyle = 'rgba(74, 58, 94, 0.18)'
  ctx.translate(cx + r * 0.06, cy + r * 0.12)
  ctx.scale(1, 0.85)
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  // 2) 外圆柱体（径向：边缘暗、偏上亮）
  const bodyGrad = ctx.createRadialGradient(
    cx - r * 0.22,
    cy - r * 0.28,
    r * 0.08,
    cx,
    cy,
    r
  )
  bodyGrad.addColorStop(0, shade(hex, 38))
  bodyGrad.addColorStop(0.45, hex)
  bodyGrad.addColorStop(0.78, shade(hex, -18))
  bodyGrad.addColorStop(1, shade(hex, -42))
  ctx.fillStyle = bodyGrad
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()

  // 3) 顶面环带（略抬起的塑料平面）
  if (size >= 8) {
    ctx.fillStyle = shade(hex, 18)
    ctx.beginPath()
    ctx.arc(cx, cy, rimOuter, 0, Math.PI * 2)
    ctx.arc(cx, cy, holeR * 1.15, 0, Math.PI * 2, true)
    ctx.fill()
  }

  // 4) 中心空孔（pegboard 顶视）
  const holeGrad = ctx.createRadialGradient(
    cx - holeR * 0.25,
    cy - holeR * 0.25,
    0,
    cx,
    cy,
    holeR
  )
  holeGrad.addColorStop(0, 'rgba(40, 28, 55, 0.55)')
  holeGrad.addColorStop(0.65, 'rgba(40, 28, 55, 0.72)')
  holeGrad.addColorStop(1, 'rgba(20, 12, 30, 0.88)')
  ctx.fillStyle = holeGrad
  ctx.beginPath()
  ctx.arc(cx, cy, holeR, 0, Math.PI * 2)
  ctx.fill()

  // 孔口内壁亮边（厚度）
  if (size >= 10) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)'
    ctx.lineWidth = Math.max(0.6, size * 0.035)
    ctx.beginPath()
    ctx.arc(cx - holeR * 0.08, cy - holeR * 0.1, holeR * 0.78, -Math.PI * 0.85, -Math.PI * 0.15)
    ctx.stroke()

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)'
    ctx.beginPath()
    ctx.arc(cx + holeR * 0.05, cy + holeR * 0.08, holeR * 0.82, Math.PI * 0.1, Math.PI * 0.9)
    ctx.stroke()
  }

  // 5) 外沿暗边 + 左上高光弧
  if (size >= 8) {
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.16)'
    ctx.lineWidth = Math.max(0.5, size * 0.03)
    ctx.beginPath()
    ctx.arc(cx, cy, r - 0.5, 0, Math.PI * 2)
    ctx.stroke()

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)'
    ctx.lineWidth = Math.max(0.8, size * 0.055)
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.arc(cx, cy, r * 0.72, -Math.PI * 0.95, -Math.PI * 0.35)
    ctx.stroke()
  }
}

// 熨烫后：熔合扁平珠（孔闭合、胀大、光泽）
function drawMeltedBead(ctx, x, y, size, hex) {
  const cx = x + size / 2
  const cy = y + size / 2
  const r = size / 2

  // 极轻阴影（已贴板）
  if (size >= 6) {
    ctx.fillStyle = 'rgba(74, 58, 94, 0.1)'
    ctx.beginPath()
    ctx.arc(cx + r * 0.02, cy + r * 0.04, r * 0.98, 0, Math.PI * 2)
    ctx.fill()
  }

  // 主体：更平的径向光泽
  const bodyGrad = ctx.createRadialGradient(
    cx - r * 0.18,
    cy - r * 0.22,
    r * 0.05,
    cx,
    cy,
    r
  )
  bodyGrad.addColorStop(0, shade(hex, 42))
  bodyGrad.addColorStop(0.35, shade(hex, 12))
  bodyGrad.addColorStop(0.75, hex)
  bodyGrad.addColorStop(1, shade(hex, -20))
  ctx.fillStyle = bodyGrad
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()

  // 中心微凹（原孔位被烫平后的痕迹）
  if (size >= 9) {
    const dimple = r * 0.22
    ctx.fillStyle = hexWithAlpha(shade(hex, -12), 0.35)
    ctx.beginPath()
    ctx.arc(cx, cy, dimple, 0, Math.PI * 2)
    ctx.fill()
  }

  // 柔和高光斑（熔塑料反光）
  if (size >= 8) {
    const hx = cx - r * 0.22
    const hy = cy - r * 0.26
    const hl = ctx.createRadialGradient(hx, hy, 0, hx, hy, r * 0.45)
    hl.addColorStop(0, 'rgba(255, 255, 255, 0.55)')
    hl.addColorStop(0.45, 'rgba(255, 255, 255, 0.18)')
    hl.addColorStop(1, 'rgba(255, 255, 255, 0)')
    ctx.fillStyle = hl
    ctx.beginPath()
    ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2)
    ctx.fill()
  }

  // 外缘极细暗边，熔合后边界更软
  if (size >= 7) {
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)'
    ctx.lineWidth = Math.max(0.4, size * 0.02)
    ctx.beginPath()
    ctx.arc(cx, cy, r - 0.4, 0, Math.PI * 2)
    ctx.stroke()
  }
}

// 画一格空槽 —— pegboard 圆孔
// code 参数保留兼容（boardDraw 会传入色号，此处不绘制文字）
function drawEmptySlot(ctx, x, y, cellSize, hex) {
  const bgHex = mixHex(hex, '#FFFFFF', 0.62)
  ctx.fillStyle = bgHex
  ctx.fillRect(x, y, cellSize, cellSize)

  if (cellSize < 6) return

  const holeSize = cellSize * RAW_FILL
  const hx = x + (cellSize - holeSize) / 2
  const hy = y + (cellSize - holeSize) / 2
  const cx = hx + holeSize / 2
  const cy = hy + holeSize / 2
  const r = holeSize / 2

  // 圆孔本体
  ctx.fillStyle = shade(hex, -48)
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()

  if (cellSize < 9) return

  // 内壁：左上暗、右下亮
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.clip()

  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)'
  ctx.beginPath()
  ctx.arc(cx - r * 0.12, cy - r * 0.14, r * 0.95, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)'
  ctx.beginPath()
  ctx.arc(cx + r * 0.14, cy + r * 0.16, r * 0.9, 0, Math.PI * 2)
  ctx.fill()

  // 孔心底（更深）
  ctx.fillStyle = 'rgba(30, 20, 40, 0.35)'
  ctx.beginPath()
  ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2)
  ctx.fill()

  ctx.restore()
}

function mixHex(a, b, t) {
  const parse = (h) => [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ]
  const [ar, ag, ab] = parse(a)
  const [br, bg, bb] = parse(b)
  const r = Math.round(ar + (br - ar) * t)
  const g = Math.round(ag + (bg - ag) * t)
  const bl = Math.round(ab + (bb - ab) * t)
  return 'rgb(' + r + ',' + g + ',' + bl + ')'
}

module.exports = {
  drawBead,
  drawEmptySlot,
  beadLayout,
  shade,
  hexWithAlpha,
  roundRectPath,
  RAW_FILL,
  MELTED_FILL,
}
