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

// 画一格空槽 —— 跟托盘 tray-hole 一致的圆形凹坑视觉，
// 只是"坑的底色"不是固定米黄，而是"该格应该放的豆子颜色"的柔和版本。
//
// 用 canvas 复刻托盘 slot 的 CSS 效果：
//   background          → 主色浅化底
//   inset 深棕内阴影    → 用 radial-gradient 从左上偏移的暗环
//   inset 白色内高光    → 用 radial-gradient 从右下偏移的亮环
function drawEmptySlot(ctx, x, y, cellSize, hex) {
  const cx = x + cellSize / 2
  const cy = y + cellSize / 2
  const pad = Math.max(0.5, cellSize * 0.08)
  const r = cellSize / 2 - pad

  // 1) 主色浅化底（跟托盘 #E5D8B0 一样的中等饱和度）
  //    通过混入米色让色彩偏 pastel，视觉更接近木托盘
  const lightHex = mixHex(hex, '#F4E8CE', 0.4)  // 60% 主色 + 40% 米黄
  ctx.fillStyle = lightHex
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()

  if (cellSize < 6) return

  // 2) 左上深色内阴影（模拟 CSS inset shadow）
  //    做法：一个稍大的深色圆，clip 在坑内，向左上偏移
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.clip()

  const shadowOff = cellSize * 0.1
  // 左上内阴影：深棕偏移到左上，clip 后只有右下露出，形成"左上凹"
  const grad1 = ctx.createRadialGradient(
    cx - shadowOff, cy - shadowOff, r * 0.3,
    cx - shadowOff, cy - shadowOff, r * 1.4
  )
  grad1.addColorStop(0, 'rgba(90, 65, 30, 0)')
  grad1.addColorStop(0.6, 'rgba(90, 65, 30, 0)')
  grad1.addColorStop(1, 'rgba(90, 65, 30, 0.42)')
  ctx.fillStyle = grad1
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()

  // 3) 右下白色高光
  const grad2 = ctx.createRadialGradient(
    cx + shadowOff, cy + shadowOff, r * 0.4,
    cx + shadowOff, cy + shadowOff, r * 1.3
  )
  grad2.addColorStop(0, 'rgba(255, 255, 255, 0)')
  grad2.addColorStop(0.5, 'rgba(255, 255, 255, 0)')
  grad2.addColorStop(1, 'rgba(255, 255, 255, 0.55)')
  ctx.fillStyle = grad2
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()

  ctx.restore()

  if (cellSize < 12) return

  // 4) 中心深色小圆点，强化"凹陷底部"感（用主色更深版本，跟坑色协调）
  const dotR = cellSize * 0.09
  ctx.fillStyle = hexWithAlpha(shade(hex, -30), 0.55)
  ctx.beginPath()
  ctx.arc(cx, cy, dotR, 0, Math.PI * 2)
  ctx.fill()
}

// 两个 hex 按比例混合。t=0 完全用 a，t=1 完全用 b。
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
  shade,
  hexWithAlpha,
  roundRectPath,
}
