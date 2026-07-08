// utils/beadFly.js —— 棋盘豆子飞到托盘的抛物线动画
//
// 用法：调用方拿到 anim canvas（覆盖整个页面，或至少覆盖棋盘 + 托盘）+ ctx，
// 提供一组 {fromX,fromY, toX,toY, hex, delay} 的飞行任务，会用 rAF 逐帧画
// 每颗豆子从起点 → 落点抛物线运动，落到位就淡出。
//
// 之前 game.js 里的 spawnBeadDrops 是"托盘→棋盘"方向；这个是"棋盘→托盘"方向。
// 两者共用 drawBead。

const { drawBead } = require('./bead.js')

// tasks: [{ fromX, fromY, toX, toY, hex, delay, beadPx }]
// options: { onDone(): 全部动画结束时调用 }
function runBeadFly(pageCtx, animCanvas, ctx, canvasCssW, canvasCssH, tasks, options) {
  if (!ctx || !animCanvas || !tasks || !tasks.length) {
    options && options.onDone && options.onDone()
    return
  }
  const opts = options || {}
  const start = Date.now()
  const items = tasks.map((t) => ({
    fromX: t.fromX, fromY: t.fromY,
    toX: t.toX, toY: t.toY,
    hex: t.hex,
    delay: t.delay || 0,
    duration: t.duration || 500,
    beadPx: t.beadPx || 24,
    done: false,
  }))

  const loop = () => {
    if (pageCtx.destroyed) return
    ctx.clearRect(0, 0, canvasCssW, canvasCssH)
    const now = Date.now() - start
    let alive = 0
    for (const a of items) {
      if (a.done) continue
      const t = now - a.delay
      if (t < 0) { alive++; continue }
      if (t >= a.duration + 100) { a.done = true; continue }

      const p = Math.min(1, t / a.duration)
      const dx = a.toX - a.fromX
      const dy = a.toY - a.fromY

      // 水平匀速
      const x = a.fromX + dx * p
      // 垂直：先向上小抛，再落 —— 参考图那种"从图上跳出后掉入托盘"
      let y
      const arcH = Math.max(30, Math.abs(dy) * 0.25 + 20)
      if (dy > 0) {
        // 掉向下方：先小抛升 arcH，再落 → dy
        if (p < 0.3) {
          const p1 = p / 0.3
          y = a.fromY - arcH * (1 - (1 - p1) * (1 - p1))
        } else {
          const p2 = (p - 0.3) / 0.7
          // 加速下落 (ease-in)
          y = (a.fromY - arcH) + (dy + arcH) * (p2 * p2)
        }
      } else {
        y = a.fromY + dy * p
      }

      // 尺寸：0.5 → 峰值 1.0 → 落点 0.85（"缩小掉进坑"感）
      let scale
      if (p < 0.2) scale = 0.5 + (p / 0.2) * 0.5
      else if (p > 0.8) scale = 1 - (p - 0.8) / 0.2 * 0.15
      else scale = 1
      const size = a.beadPx * scale

      // 淡出：p > 0.9 时开始
      let alpha = 1
      if (p > 0.9) alpha = 1 - (p - 0.9) / 0.1
      ctx.save()
      ctx.globalAlpha = alpha
      drawBead(ctx, x - size / 2, y - size / 2, size, a.hex, false)
      ctx.restore()
      alive++
    }

    if (alive > 0) {
      pageCtx._flyRaf = animCanvas.requestAnimationFrame(loop)
    } else {
      ctx.clearRect(0, 0, canvasCssW, canvasCssH)
      pageCtx._flyRaf = null
      opts.onDone && opts.onDone()
    }
  }
  pageCtx._flyRaf = animCanvas.requestAnimationFrame(loop)
}

function stopBeadFly(pageCtx, animCanvas) {
  if (pageCtx._flyRaf && animCanvas) {
    animCanvas.cancelAnimationFrame(pageCtx._flyRaf)
    pageCtx._flyRaf = null
  }
}

module.exports = {
  runBeadFly,
  stopBeadFly,
}
