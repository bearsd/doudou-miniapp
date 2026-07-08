// utils/boardGrid.js —— 棋盘网格线

function drawBoardGrid(ctx, boardPx, cellPx, size) {
  if (!ctx || cellPx < 3) return
  ctx.save()
  ctx.strokeStyle = '#E8DCC8'
  ctx.lineWidth = 1
  for (let i = 0; i <= size; i++) {
    const p = i * cellPx + 0.5
    ctx.beginPath()
    ctx.moveTo(p, 0)
    ctx.lineTo(p, boardPx)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, p)
    ctx.lineTo(boardPx, p)
    ctx.stroke()
  }
  ctx.restore()
}

module.exports = {
  drawBoardGrid,
}
