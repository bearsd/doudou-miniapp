// core/pixelize.js —— 照片转拼豆的纯算法层
// 从 doudou-app/src/lib/pixelize.ts 移植。IO 层（图片解码）由调用方负责，本模块
// 只处理已经拿到的 RGBA 像素数组。这样小程序端可以用 wx.getImageInfo + canvas 喂
// 数据进来，RN 端用 expo-image-manipulator + upng-js。

const { PALETTE } = require('./level.js')

function hexToRgb(hex) {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ]
}

const PALETTE_RGB = PALETTE.map((c) => ({ color: c, rgb: hexToRgb(c.hex) }))

// redmean —— 廉价的感知 RGB 距离，对绿色权重最高，红/蓝权重按平均红色浮动
function perceptualDist(r1, g1, b1, r2, g2, b2) {
  const rmean = (r1 + r2) / 2
  const dr = r1 - r2
  const dg = g1 - g2
  const db = b1 - b2
  const wr = 2 + rmean / 256
  const wb = 2 + (255 - rmean) / 256
  return Math.sqrt(wr * dr * dr + 4 * dg * dg + wb * db * db)
}

function nearestPaletteIndex(r, g, b) {
  let bestIdx = 0
  let bestDist = Infinity
  for (let i = 0; i < PALETTE_RGB.length; i++) {
    const [pr, pg, pb] = PALETTE_RGB[i].rgb
    const d = perceptualDist(r, g, b, pr, pg, pb)
    if (d < bestDist) {
      bestDist = d
      bestIdx = i
    }
  }
  return bestIdx
}

// 从四角 + 四边中点采样，如果都很接近就当背景色
function detectBackground(rgba, w, h) {
  const pts = [
    [0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1],
    [Math.floor(w / 2), 0], [Math.floor(w / 2), h - 1],
    [0, Math.floor(h / 2)], [w - 1, Math.floor(h / 2)],
  ]
  const samples = []
  for (const [x, y] of pts) {
    const off = (y * w + x) * 4
    if (rgba[off + 3] < 32) continue
    samples.push([rgba[off], rgba[off + 1], rgba[off + 2]])
  }
  if (samples.length < 4) return null
  const [r0, g0, b0] = samples[0]
  let maxD = 0
  let sr = 0, sg = 0, sb = 0
  for (const [r, g, b] of samples) {
    sr += r; sg += g; sb += b
    const dr = r - r0, dg = g - g0, db = b - b0
    const d = Math.sqrt(dr * dr + dg * dg + db * db)
    if (d > maxD) maxD = d
  }
  if (maxD > 55) return null
  return [
    Math.round(sr / samples.length),
    Math.round(sg / samples.length),
    Math.round(sb / samples.length),
  ]
}

// 每通道 1%~99% 分位数拉伸到 0..255，再轻微推一点饱和度。
// 只在明显偏灰/偏暗时才拉伸，避免把已经鲜艳的照片过饱和。
function enhanceInPlace(rgba, w, h) {
  const n = w * h
  if (n === 0) return
  const hist = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)]
  for (let i = 0; i < n; i++) {
    const off = i * 4
    if (rgba[off + 3] < 32) continue
    hist[0][rgba[off]]++
    hist[1][rgba[off + 1]]++
    hist[2][rgba[off + 2]]++
  }
  const lows = []
  const highs = []
  for (let c = 0; c < 3; c++) {
    let total = 0
    for (let v = 0; v < 256; v++) total += hist[c][v]
    const lo = total * 0.01
    const hi = total * 0.99
    let acc = 0
    let low = 0, high = 255
    for (let v = 0; v < 256; v++) {
      acc += hist[c][v]
      if (acc >= lo) { low = v; break }
    }
    acc = 0
    for (let v = 0; v < 256; v++) {
      acc += hist[c][v]
      if (acc >= hi) { high = v; break }
    }
    if (high - low < 32 || high - low > 220) { low = 0; high = 255 }
    lows.push(low); highs.push(high)
  }

  const SAT = 1.08
  for (let i = 0; i < n; i++) {
    const off = i * 4
    if (rgba[off + 3] < 32) continue
    let r = ((rgba[off] - lows[0]) * 255) / (highs[0] - lows[0])
    let g = ((rgba[off + 1] - lows[1]) * 255) / (highs[1] - lows[1])
    let b = ((rgba[off + 2] - lows[2]) * 255) / (highs[2] - lows[2])
    r = Math.max(0, Math.min(255, r))
    g = Math.max(0, Math.min(255, g))
    b = Math.max(0, Math.min(255, b))
    const maxc = Math.max(r, g, b)
    const minc = Math.min(r, g, b)
    if (maxc - minc > 12) {
      const y = 0.299 * r + 0.587 * g + 0.114 * b
      r = Math.max(0, Math.min(255, y + (r - y) * SAT))
      g = Math.max(0, Math.min(255, y + (g - y) * SAT))
      b = Math.max(0, Math.min(255, y + (b - y) * SAT))
    }
    rgba[off] = r
    rgba[off + 1] = g
    rgba[off + 2] = b
  }
}

// K-means，用 perceptualDist 分配簇
function kmeans(points, k, iters) {
  if (iters === undefined) iters = 8
  if (points.length === 0) return []
  const kk = Math.min(k, points.length)
  const sorted = [...points].sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]))
  const centroids = []
  for (let i = 0; i < kk; i++) {
    const idx = Math.floor(((i + 0.5) / kk) * sorted.length)
    centroids.push([...sorted[idx]])
  }
  for (let it = 0; it < iters; it++) {
    const sums = Array.from({ length: kk }, () => [0, 0, 0, 0])
    for (const [r, g, b] of points) {
      let best = 0
      let bestD = Infinity
      for (let c = 0; c < kk; c++) {
        const [cr, cg, cb] = centroids[c]
        const d = perceptualDist(r, g, b, cr, cg, cb)
        if (d < bestD) { bestD = d; best = c }
      }
      sums[best][0] += r
      sums[best][1] += g
      sums[best][2] += b
      sums[best][3]++
    }
    for (let c = 0; c < kk; c++) {
      if (sums[c][3] > 0) {
        centroids[c] = [
          Math.round(sums[c][0] / sums[c][3]),
          Math.round(sums[c][1] / sums[c][3]),
          Math.round(sums[c][2] / sums[c][3]),
        ]
      }
    }
  }
  return centroids
}

// 把 factor×factor 的块聚合成一格：取块内最多的调色板索引（modal），保留边缘锐利
function blockAggregate(cellIdx, w, h, factor, outW, outH, paletteCount) {
  const out = new Int32Array(outW * outH)
  const bucket = new Int32Array(paletteCount)
  for (let by = 0; by < outH; by++) {
    for (let bx = 0; bx < outW; bx++) {
      bucket.fill(0)
      let skipCount = 0
      let total = 0
      for (let dy = 0; dy < factor; dy++) {
        for (let dx = 0; dx < factor; dx++) {
          const sx = bx * factor + dx
          const sy = by * factor + dy
          if (sx >= w || sy >= h) continue
          const v = cellIdx[sy * w + sx]
          total++
          if (v < 0) { skipCount++; continue }
          bucket[v]++
        }
      }
      if (skipCount * 2 > total) { out[by * outW + bx] = -1; continue }
      let bestIdx = -1
      let bestCount = 0
      for (let i = 0; i < paletteCount; i++) {
        if (bucket[i] > bestCount) { bestCount = bucket[i]; bestIdx = i }
      }
      out[by * outW + bx] = bestIdx
    }
  }
  return out
}

const DEFAULTS = {
  size: 16,
  maxColors: 8,
  alphaThreshold: 96,
  removeBackground: true,
  bgThreshold: 55,
  enhance: true,
}

// 主入口。入参：已经缩放到 workSize × workSize（一般是 size*2）的 RGBA 数组。
// 返回：{ level, usedColors }
function pixelizeRGBA(rgba, workW, workH, opts) {
  const cfg = Object.assign({}, DEFAULTS, opts || {})
  const size = cfg.size

  if (cfg.enhance) enhanceInPlace(rgba, workW, workH)

  const bg = cfg.removeBackground ? detectBackground(rgba, workW, workH) : null

  const samples = []
  const isFg = new Uint8Array(workW * workH)
  for (let y = 0; y < workH; y++) {
    for (let x = 0; x < workW; x++) {
      const off = (y * workW + x) * 4
      const a = rgba[off + 3]
      if (a < cfg.alphaThreshold) continue
      const r = rgba[off], g = rgba[off + 1], b = rgba[off + 2]
      if (bg) {
        const d = perceptualDist(r, g, b, bg[0], bg[1], bg[2])
        if (d < cfg.bgThreshold) continue
      }
      samples.push([r, g, b])
      isFg[y * workW + x] = 1
    }
  }

  if (samples.length === 0) {
    const emptyGrid = new Array(size)
    for (let i = 0; i < size; i++) emptyGrid[i] = new Array(size).fill(null)
    return {
      level: {
        id: 'photo-empty',
        name: '我的照片',
        size,
        colors: [PALETTE_RGB[0].color],
        grid: emptyGrid,
      },
      usedColors: [PALETTE_RGB[0].color],
    }
  }

  const centroids = kmeans(samples, Math.max(1, cfg.maxColors), 7)
  const centroidToPaletteIdx = centroids.map((c) => nearestPaletteIndex(c[0], c[1], c[2]))
  const usedIdxSet = new Set()
  const usedIdxOrdered = []
  for (const idx of centroidToPaletteIdx) {
    if (!usedIdxSet.has(idx)) { usedIdxSet.add(idx); usedIdxOrdered.push(idx) }
  }

  const fullCellIdx = new Int32Array(workW * workH)
  for (let i = 0; i < fullCellIdx.length; i++) fullCellIdx[i] = -1
  for (let y = 0; y < workH; y++) {
    for (let x = 0; x < workW; x++) {
      if (!isFg[y * workW + x]) continue
      const off = (y * workW + x) * 4
      const r = rgba[off], g = rgba[off + 1], b = rgba[off + 2]
      let best = 0
      let bestD = Infinity
      for (let c = 0; c < centroids.length; c++) {
        const [cr, cg, cb] = centroids[c]
        const d = perceptualDist(r, g, b, cr, cg, cb)
        if (d < bestD) { bestD = d; best = c }
      }
      fullCellIdx[y * workW + x] = centroidToPaletteIdx[best]
    }
  }

  const outIdx = blockAggregate(fullCellIdx, workW, workH, workW / size, size, size, PALETTE_RGB.length)

  const grid = []
  for (let y = 0; y < size; y++) {
    const row = []
    for (let x = 0; x < size; x++) {
      const v = outIdx[y * size + x]
      row.push(v < 0 ? null : PALETTE_RGB[v].color.key)
    }
    grid.push(row)
  }

  const usedColors = usedIdxOrdered.map((i) => PALETTE_RGB[i].color)
  return {
    level: {
      id: 'photo-' + (opts && opts.stableId ? opts.stableId : ''),
      name: '我的照片',
      size,
      colors: usedColors,
      grid,
    },
    usedColors,
  }
}

module.exports = {
  pixelizeRGBA,
  perceptualDist,
  nearestPaletteIndex,
}
