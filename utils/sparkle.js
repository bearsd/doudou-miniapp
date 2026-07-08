// utils/sparkle.js —— 完成时豆子上的星芒特效
//
// 在指定 canvas 上，随机在已填格里生成小星星并让它们闪烁 3-5 秒后消失。
// 星星本身是"4 芒或 6 芒的十字放射"，用简单的线段画就行。

// 一颗星星：从生成到消失约 700ms（三段：出现 → 峰值 → 消失）
function spawnStar(list, x, y, size, hex, delay) {
  list.push({
    x, y,
    size,
    hex: hex || '#FFFFFF',
    startAt: 0,             // 由 runSparkle 填充
    delay: delay || 0,
    duration: 500 + Math.floor(Math.random() * 400),
    seed: Math.random(),
    done: false,
  })
}

// 画单颗星（十字 + 中心圆）
function drawStar(ctx, cx, cy, size, hex, alpha) {
  ctx.save()
  ctx.globalAlpha = alpha
  // 十字光芒（4 芒）
  ctx.strokeStyle = hex
  ctx.lineWidth = Math.max(1, size * 0.15)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(cx - size / 2, cy)
  ctx.lineTo(cx + size / 2, cy)
  ctx.moveTo(cx, cy - size / 2)
  ctx.lineTo(cx, cy + size / 2)
  ctx.stroke()
  // 45° 短光芒
  if (size >= 8) {
    ctx.lineWidth = Math.max(0.5, size * 0.08)
    const s = size * 0.3
    ctx.beginPath()
    ctx.moveTo(cx - s, cy - s)
    ctx.lineTo(cx + s, cy + s)
    ctx.moveTo(cx - s, cy + s)
    ctx.lineTo(cx + s, cy - s)
    ctx.stroke()
  }
  // 中心亮点
  ctx.fillStyle = hex
  ctx.beginPath()
  ctx.arc(cx, cy, size * 0.12, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

// 主入口：pageCtx 是 Page this（用来存 rAF handle 和 destroyed 标记）
// filled = 二维数组，非空格才能撒星
// cellCssPx = 格边长（决定星大小）
// durationMs = 总时长
// onDone = 结束回调
function runSparkle(pageCtx, animCanvas, ctx, boardCssPx, filled, cellCssPx, durationMs, onDone) {
  if (!ctx || !animCanvas) { onDone && onDone(); return }
  const total = durationMs || 3500
  const start = Date.now()
  const stars = []

  // 收集所有已填格中心
  const cells = []
  for (let r = 0; r < filled.length; r++) {
    for (let c = 0; c < filled[r].length; c++) {
      if (filled[r][c]) {
        cells.push({
          x: c * cellCssPx + cellCssPx / 2,
          y: r * cellCssPx + cellCssPx / 2,
        })
      }
    }
  }
  if (cells.length === 0) { onDone && onDone(); return }

  // 每 60ms 生成一颗新星，随机落在某一格上
  let lastSpawn = 0
  const spawnInterval = Math.max(30, Math.floor(total / (cells.length * 0.6)))

  const loop = () => {
    if (pageCtx.destroyed) return
    const now = Date.now() - start
    ctx.clearRect(0, 0, boardCssPx, boardCssPx)

    // 撒新星
    if (now < total - 600 && now - lastSpawn > spawnInterval) {
      const cell = cells[(Math.random() * cells.length) | 0]
      const jx = (Math.random() - 0.5) * cellCssPx * 0.6
      const jy = (Math.random() - 0.5) * cellCssPx * 0.6
      const size = cellCssPx * (0.5 + Math.random() * 0.5)
      spawnStar(stars, cell.x + jx, cell.y + jy, size, '#FFFFFF', 0)
      stars[stars.length - 1].startAt = now
      lastSpawn = now
    }

    // 画所有还活着的星
    let alive = 0
    for (const s of stars) {
      if (s.done) continue
      const t = now - s.startAt
      if (t < 0) { alive++; continue }
      if (t >= s.duration) { s.done = true; continue }
      const p = t / s.duration
      // 三段：0-0.2 出现（0→1），0.2-0.7 保持，0.7-1 消失
      let alpha
      if (p < 0.2) alpha = p / 0.2
      else if (p < 0.7) alpha = 1
      else alpha = 1 - (p - 0.7) / 0.3
      drawStar(ctx, s.x, s.y, s.size, s.hex, alpha * 0.9)
      alive++
    }

    if (now < total || alive > 0) {
      pageCtx._sparkleRaf = animCanvas.requestAnimationFrame(loop)
    } else {
      ctx.clearRect(0, 0, boardCssPx, boardCssPx)
      pageCtx._sparkleRaf = null
      onDone && onDone()
    }
  }
  pageCtx._sparkleRaf = animCanvas.requestAnimationFrame(loop)
}

function stopSparkle(pageCtx, animCanvas) {
  if (pageCtx._sparkleRaf && animCanvas) {
    animCanvas.cancelAnimationFrame(pageCtx._sparkleRaf)
    pageCtx._sparkleRaf = null
  }
}

module.exports = {
  runSparkle,
  stopSparkle,
  drawStar,
}
