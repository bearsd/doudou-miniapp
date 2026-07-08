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
// melted=true 表示 "已锁定/放对了" —— 用高饱和 + 明亮高光，跟错位豆形成对比
function drawBead(ctx, x, y, size, hex, melted) {
  if (!hex) return

  // 小尺寸豆子（<7px）降级为纯色方块，避免梯形亚像素锯齿导致的"错乱"
  if (size < 7) {
    ctx.fillStyle = melted ? shade(hex, 15) : hex
    ctx.fillRect(x, y, size, size)
    return
  }

  const radius = size * 0.15
  const insetRatio = 0.32
  const inset = size * insetRatio
  const centerLeft = x + (size - inset) / 2
  const centerRight = x + (size + inset) / 2
  const centerTop = y + (size - inset) / 2
  const centerBottom = y + (size + inset) / 2

  // melted (locked) → 更亮更立体；正常（错位）→ 稍暗一点
  const darkEdge = melted ? shade(hex, -30) : shade(hex, -45)
  const topFace = melted ? shade(hex, 50) : shade(hex, 22)
  const bottomFace = melted ? shade(hex, -22) : shade(hex, -35)
  const leftFace = melted ? shade(hex, 20) : shade(hex, 5)
  const rightFace = melted ? shade(hex, -12) : shade(hex, -22)

  // 1) 底部软阴影（锁定豆更深，加强"浮起"感）
  if (size >= 6) {
    const shadowOff = size * (melted ? 0.08 : 0.04)
    ctx.fillStyle = melted ? 'rgba(74, 58, 94, 0.3)' : 'rgba(74, 58, 94, 0.12)'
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

  // 5) 左上斜三角高光斑（锁定豆 → 更亮更大；错位豆 → 弱化）
  if (size >= 8) {
    const hlSize = size * (melted ? 0.36 : 0.24)
    ctx.fillStyle = melted ? 'rgba(255, 255, 255, 0.7)' : 'rgba(255, 255, 255, 0.28)'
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

// 画一格空槽 —— 三层结构：
//   1. 整格背景：淡色方形铺满（无边框、无 pad）
//   2. 中央深色方形圆角坑（跟豆子形状+大小一致）
//   3. 坑内加渐变阴影：左上暗右下亮，做出"凹进去"感
function drawEmptySlot(ctx, x, y, cellSize, hex) {
  // 1) 整格淡色背景
  const bgHex = mixHex(hex, '#FFFFFF', 0.65)
  ctx.fillStyle = bgHex
  ctx.fillRect(x, y, cellSize, cellSize)

  // 小尺寸格降级：只画淡色背景，不加中央凹坑（避免小尺寸锯齿"错乱"感）
  if (cellSize < 7) return

  // 2) 中央方形圆角凹坑
  const dotSize = cellSize * 0.78
  const dotX = x + (cellSize - dotSize) / 2
  const dotY = y + (cellSize - dotSize) / 2
  const dotRadius = dotSize * 0.15
  const darkHex = shade(hex, -45)
  ctx.fillStyle = darkHex
  roundRectPath(ctx, dotX, dotY, dotSize, dotSize, dotRadius)
  ctx.fill()

  if (cellSize < 10) return

  // 3) 凹陷感 —— 坑内左上加暗线，右下加亮线
  ctx.save()
  roundRectPath(ctx, dotX, dotY, dotSize, dotSize, dotRadius)
  ctx.clip()

  // 左上一圈更暗的阴影（模拟坑口内壁）
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)'
  roundRectPath(
    ctx,
    dotX - dotSize * 0.08,
    dotY - dotSize * 0.08,
    dotSize,
    dotSize,
    dotRadius
  )
  ctx.fill()

  // 右下一圈亮色高光（模拟对侧内壁被光照到）
  ctx.fillStyle = 'rgba(255, 255, 255, 0.15)'
  roundRectPath(
    ctx,
    dotX + dotSize * 0.08,
    dotY + dotSize * 0.08,
    dotSize,
    dotSize,
    dotRadius
  )
  ctx.fill()

  ctx.restore()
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
