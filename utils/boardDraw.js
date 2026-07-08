// utils/boardDraw.js —— 棋盘静态层绘制（网格 + 空槽）

const { drawEmptySlot } = require('./bead.js')

const BOARD_BG = '#FFF9E8'
const EDGE_LINE = 'rgba(74, 58, 94, 0.14)'

// 画完整静态层：底板 + 空槽 + 网格 + 异色边界
function drawBoardStatic(ctx, boardPx, cell, grid, paletteByKey, codeByKey) {
  const size = grid.length

  ctx.fillStyle = BOARD_BG
  ctx.fillRect(0, 0, boardPx, boardPx)

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const key = grid[r][c]
      if (!key) continue
      const hex = paletteByKey[key]
      const code = codeByKey ? codeByKey[key] : ''
      drawEmptySlot(ctx, c * cell, r * cell, cell, hex, code)
    }
  }

  ctx.strokeStyle = EDGE_LINE
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const k = grid[r][c]
      if (!k) continue
      const x = c * cell
      const y = r * cell
      if (c + 1 < size && grid[r][c + 1] && grid[r][c + 1] !== k) {
        ctx.beginPath()
        ctx.moveTo(x + cell + 0.5, y)
        ctx.lineTo(x + cell + 0.5, y + cell)
        ctx.stroke()
      }
      if (r + 1 < size && grid[r + 1][c] && grid[r + 1][c] !== k) {
        ctx.beginPath()
        ctx.moveTo(x, y + cell + 0.5)
        ctx.lineTo(x + cell, y + cell + 0.5)
        ctx.stroke()
      }
    }
  }
}

module.exports = {
  drawBoardStatic,
  BOARD_BG,
}
