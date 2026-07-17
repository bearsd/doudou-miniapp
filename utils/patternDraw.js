// utils/patternDraw.js —— 拼豆图纸绘制（拼豆预览 / 带色号图纸 / 颜色清单）

const { drawBead, beadLayout, shade } = require('./bead.js')

function countByColor(level) {
  const counts = {}
  let total = 0
  const size = level.size
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const k = level.grid[r][c]
      if (!k) continue
      counts[k] = (counts[k] || 0) + 1
      total++
    }
  }
  return { counts, total }
}

function buildInventory(level) {
  const { counts, total } = countByColor(level)
  const items = []
  for (const color of level.colors) {
    const n = counts[color.key] || 0
    if (!n) continue
    items.push({
      key: color.key,
      hex: color.hex,
      name: color.name || '',
      code: color.code || color.key,
      count: n,
    })
  }
  items.sort((a, b) => b.count - a.count)
  return { items, total, colorCount: items.length }
}

// 拼豆效果预览（熔合态色块/珠）
function drawBeadPreview(ctx, canvasPx, level, options) {
  const opts = options || {}
  const bg = opts.bgColor || '#FFFFFF'
  const majorEvery = opts.majorEvery || 0
  const gridColor = opts.gridColor || 'rgba(0,0,0,0.35)'
  const highlightKey = opts.highlightKey || ''
  const selectedCells = opts.selectedCells || null
  const size = level.size
  const palette = {}
  for (const c of level.colors) palette[c.key] = c.hex

  ctx.fillStyle = bg
  ctx.fillRect(0, 0, canvasPx, canvasPx)

  const cell = canvasPx / size
  const selectedSet = selectedCells
    ? new Set(selectedCells.map((p) => p[0] + ',' + p[1]))
    : null

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const k = level.grid[r][c]
      const x = c * cell
      const y = r * cell
      if (k) {
        const hex = palette[k]
        const dim = highlightKey && highlightKey !== k
        ctx.globalAlpha = dim ? 0.25 : 1
        if (cell < 4) {
          ctx.fillStyle = hex
          ctx.fillRect(x, y, cell + 0.5, cell + 0.5)
        } else {
          const { beadSize, off } = beadLayout(cell, true)
          drawBead(ctx, x + off, y + off, beadSize, hex, true)
        }
        ctx.globalAlpha = 1
        if (highlightKey && highlightKey === k && cell >= 5) {
          ctx.strokeStyle = '#E11D48'
          ctx.lineWidth = Math.max(1, cell * 0.08)
          ctx.strokeRect(x + 1, y + 1, cell - 2, cell - 2)
        }
      }
      if (selectedSet && selectedSet.has(r + ',' + c)) {
        ctx.strokeStyle = '#2563EB'
        ctx.lineWidth = Math.max(1.5, cell * 0.1)
        ctx.strokeRect(x + 1, y + 1, cell - 2, cell - 2)
      }
    }
  }
  if (majorEvery > 0) drawMajorGrid(ctx, canvasPx, size, majorEvery, gridColor)
  return { board: canvasPx, ox: 0, oy: 0, cell }
}

// 带色号图纸（坐标尺 + 格内色号 + 可选粗线）
function drawBlueprint(ctx, width, height, level, options) {
  const opts = options || {}
  const majorEvery = opts.majorEvery || 10
  const gridColor = opts.gridColor || '#222222'
  const showCodes = opts.showCodes !== false
  const highlightKey = opts.highlightKey || ''
  const selectedCells = opts.selectedCells || null
  const pad = opts.pad != null ? opts.pad : Math.max(18, Math.floor(Math.min(width, height) * 0.06))
  const inventory = opts.inventory || buildInventory(level)
  const showLegend = opts.showLegend !== false
  const legendRows = Math.max(1, Math.ceil(inventory.items.length / 3))
  const legendH = showLegend
    ? Math.min(Math.floor(height * 0.28), Math.max(72, 28 + legendRows * 22))
    : 0
  const size = level.size

  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, width, height)

  const board = Math.min(width - pad * 2, height - pad - legendH - 8)
  const ox = Math.floor((width - board) / 2)
  const oy = pad
  const cell = board / size

  const codeByKey = {}
  const hexByKey = {}
  for (const c of level.colors) {
    codeByKey[c.key] = c.code || c.key
    hexByKey[c.key] = c.hex
  }

  ctx.fillStyle = '#666666'
  ctx.font = Math.max(8, Math.floor(pad * 0.45)) + 'px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (let i = 0; i < size; i++) {
    if (i === 0 || (i + 1) % 5 === 0 || i === size - 1) {
      const label = String(i + 1)
      ctx.fillText(label, ox + i * cell + cell / 2, oy - pad * 0.4)
      ctx.fillText(label, ox - pad * 0.4, oy + i * cell + cell / 2)
    }
  }

  const selectedSet = selectedCells
    ? new Set(selectedCells.map((p) => p[0] + ',' + p[1]))
    : null

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const k = level.grid[r][c]
      const x = ox + c * cell
      const y = oy + r * cell
      if (!k) {
        ctx.fillStyle = '#F5F5F5'
        ctx.fillRect(x, y, cell + 0.5, cell + 0.5)
      } else {
        const hex = hexByKey[k]
        const dim = highlightKey && highlightKey !== k
        ctx.globalAlpha = dim ? 0.22 : 1
        ctx.fillStyle = hex
        ctx.fillRect(x, y, cell + 0.5, cell + 0.5)
        ctx.globalAlpha = 1

        if (showCodes && cell >= 8) {
          const code = codeByKey[k]
          const lum = luminance(hex)
          ctx.fillStyle = lum > 160 ? '#222222' : '#FFFFFF'
          ctx.font = 'bold ' + Math.max(6, Math.floor(cell * 0.34)) + 'px sans-serif'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(code, x + cell / 2, y + cell / 2)
        }

        if (highlightKey && highlightKey === k && cell >= 6) {
          ctx.strokeStyle = '#E11D48'
          ctx.lineWidth = Math.max(1, cell * 0.08)
          ctx.strokeRect(x + 1, y + 1, cell - 2, cell - 2)
        }
      }

      if (selectedSet && selectedSet.has(r + ',' + c)) {
        ctx.strokeStyle = '#2563EB'
        ctx.lineWidth = Math.max(1.5, cell * 0.1)
        ctx.strokeRect(x + 1.5, y + 1.5, cell - 3, cell - 3)
      }
    }
  }

  ctx.strokeStyle = 'rgba(0,0,0,0.12)'
  ctx.lineWidth = 0.5
  for (let i = 0; i <= size; i++) {
    const p = ox + i * cell
    ctx.beginPath()
    ctx.moveTo(p, oy)
    ctx.lineTo(p, oy + board)
    ctx.stroke()
    const q = oy + i * cell
    ctx.beginPath()
    ctx.moveTo(ox, q)
    ctx.lineTo(ox + board, q)
    ctx.stroke()
  }
  drawMajorGridInRect(ctx, ox, oy, board, size, majorEvery, gridColor)

  if (legendH > 0) {
    drawLegend(ctx, ox, oy + board + 10, board, legendH - 12, inventory.items)
  }

  return { board, ox, oy, cell, inventory }
}

function drawLegend(ctx, x, y, w, h, items) {
  ctx.fillStyle = '#111111'
  ctx.font = 'bold 12px sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText('颜色清单', x, y)

  const top = y + 18
  const cols = Math.max(2, Math.min(4, Math.floor(w / 110)))
  const rows = Math.ceil(items.length / cols)
  const cellW = w / cols
  const cellH = Math.max(16, (h - 18) / Math.max(1, rows))

  for (let i = 0; i < items.length; i++) {
    const it = items[i]
    const col = i % cols
    const row = Math.floor(i / cols)
    const cx = x + col * cellW
    const cy = top + row * cellH
    const sw = Math.min(14, cellH - 4)
    ctx.fillStyle = it.hex
    ctx.fillRect(cx, cy, sw, sw)
    ctx.strokeStyle = 'rgba(0,0,0,0.2)'
    ctx.strokeRect(cx, cy, sw, sw)
    ctx.fillStyle = '#333333'
    ctx.font = Math.max(9, Math.floor(sw * 0.85)) + 'px sans-serif'
    ctx.textBaseline = 'middle'
    ctx.fillText(it.code + ': ' + it.count + ' 颗', cx + sw + 6, cy + sw / 2)
  }
}

function drawMajorGrid(ctx, canvasPx, size, every, color) {
  drawMajorGridInRect(ctx, 0, 0, canvasPx, size, every, color)
}

function drawMajorGridInRect(ctx, ox, oy, board, size, every, color) {
  if (!every || every <= 0) return
  const cell = board / size
  ctx.strokeStyle = color
  ctx.lineWidth = Math.max(1.2, cell * 0.06)
  for (let i = 0; i <= size; i++) {
    if (i !== 0 && i !== size && i % every !== 0) continue
    const p = ox + i * cell
    ctx.beginPath()
    ctx.moveTo(p, oy)
    ctx.lineTo(p, oy + board)
    ctx.stroke()
    const q = oy + i * cell
    ctx.beginPath()
    ctx.moveTo(ox, q)
    ctx.lineTo(ox + board, q)
    ctx.stroke()
  }
}

function luminance(hex) {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return 0.299 * r + 0.587 * g + 0.114 * b
}

module.exports = {
  buildInventory,
  countByColor,
  drawBeadPreview,
  drawBlueprint,
}
