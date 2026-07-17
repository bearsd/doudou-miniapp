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

// 从四角 + 四边中点采样，返回边缘颜色的中值。
// 用于抠图的"信号"参考，不做严格方差检验（那会让渐变背景直接失败）。
function detectBackground(rgba, w, h) {
  const pts = [
    [0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1],
    [Math.floor(w / 2), 0], [Math.floor(w / 2), h - 1],
    [0, Math.floor(h / 2)], [w - 1, Math.floor(h / 2)],
    // 加两组"边缘 1/4 和 3/4"位置的点，采样更代表边缘平均色
    [Math.floor(w / 4), 0], [Math.floor(w * 3 / 4), 0],
    [Math.floor(w / 4), h - 1], [Math.floor(w * 3 / 4), h - 1],
    [0, Math.floor(h / 4)], [0, Math.floor(h * 3 / 4)],
    [w - 1, Math.floor(h / 4)], [w - 1, Math.floor(h * 3 / 4)],
  ]
  const samples = []
  for (const [x, y] of pts) {
    const off = (y * w + x) * 4
    if (rgba[off + 3] < 32) continue
    samples.push([rgba[off], rgba[off + 1], rgba[off + 2]])
  }
  if (samples.length < 4) return null
  // 取每个通道的中值 —— 比均值抗噪，能容忍渐变
  const sortedR = samples.map(s => s[0]).sort((a, b) => a - b)
  const sortedG = samples.map(s => s[1]).sort((a, b) => a - b)
  const sortedB = samples.map(s => s[2]).sort((a, b) => a - b)
  const mid = Math.floor(samples.length / 2)
  return [sortedR[mid], sortedG[mid], sortedB[mid]]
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
  size: 48,
  maxColors: 24,
  alphaThreshold: 96,
  removeBackground: true,
  bgThreshold: 48,
  enhance: true,
  centerSubject: true,
  subjectRatio: 0.86,
  mergeSimilar: true,
  mergeThreshold: 28,
  method: 'cell', // 'cell' 格内中值 | 'kmeans' 旧算法
}

// 找前景像素的 bounding box。isFg = Uint8Array 长度 w*h。
// 返回 { minX, minY, maxX, maxY } 闭区间，或 null（无前景）
function boundingBox(isFg, w, h) {
  let minX = w, minY = h, maxX = -1, maxY = -1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!isFg[y * w + x]) continue
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x > maxX) maxX = x
      if (y > maxY) maxY = y
    }
  }
  if (maxX < 0) return null
  return { minX, minY, maxX, maxY }
}

// 把 rgba 里 isFg=1 的像素裁出来，等比缩放到 targetSize × targetSize 内部
// 的 subjectRatio 区域，居中放到全新的 out 画布上（其余为透明）。
// 返回新的 { rgba, isFg }（都在 targetSize × targetSize 上）
function centerSubject(rgba, isFg, w, h, targetSize, subjectRatio) {
  const bbox = boundingBox(isFg, w, h)
  if (!bbox) return null
  const bbw = bbox.maxX - bbox.minX + 1
  const bbh = bbox.maxY - bbox.minY + 1
  const subjectMax = targetSize * subjectRatio
  const scale = Math.min(subjectMax / bbw, subjectMax / bbh)
  const dstW = Math.round(bbw * scale)
  const dstH = Math.round(bbh * scale)
  const offX = Math.floor((targetSize - dstW) / 2)
  const offY = Math.floor((targetSize - dstH) / 2)

  const outRgba = new Uint8Array(targetSize * targetSize * 4)
  const outFg = new Uint8Array(targetSize * targetSize)

  // 最近邻缩放（K-means 之后还要过 blockAggregate,不需要昂贵的 bilinear）
  for (let dy = 0; dy < dstH; dy++) {
    for (let dx = 0; dx < dstW; dx++) {
      const sx = Math.min(bbw - 1, Math.floor(dx / scale))
      const sy = Math.min(bbh - 1, Math.floor(dy / scale))
      const srcOff = ((bbox.minY + sy) * w + (bbox.minX + sx)) * 4
      if (!isFg[(bbox.minY + sy) * w + (bbox.minX + sx)]) continue
      const outOff = ((offY + dy) * targetSize + (offX + dx)) * 4
      outRgba[outOff] = rgba[srcOff]
      outRgba[outOff + 1] = rgba[srcOff + 1]
      outRgba[outOff + 2] = rgba[srcOff + 2]
      outRgba[outOff + 3] = 255
      outFg[(offY + dy) * targetSize + (offX + dx)] = 1
    }
  }
  return { rgba: outRgba, isFg: outFg }
}

// 主入口。入参：已缩放到 workSize×workSize 的 RGBA。
// 默认 cell 中值取色；opts.method='kmeans' 可回退旧算法。
// 高质量路径：每格取前景中值色 → 最近 MARD → 超出 maxColors 再合并近色
function pixelizeRGBA(rgba, workW, workH, opts) {
  const cfg = Object.assign({}, DEFAULTS, opts || {})
  if (cfg.method === 'kmeans') {
    return pixelizeKmeans(rgba, workW, workH, cfg)
  }
  return pixelizeCellMedian(rgba, workW, workH, cfg)
}

function prepareForeground(rgba, workW, workH, cfg) {
  let curRgba = rgba
  if (cfg.enhance) enhanceInPlace(curRgba, workW, workH)

  let isFg
  if (cfg.removeBackground) {
    isFg = computeForegroundMask(curRgba, workW, workH, cfg)
  } else {
    isFg = new Uint8Array(workW * workH)
    for (let i = 0; i < isFg.length; i++) {
      if (curRgba[i * 4 + 3] >= cfg.alphaThreshold) isFg[i] = 1
    }
  }

  if (cfg.centerSubject) {
    const centered = centerSubject(curRgba, isFg, workW, workH, workW, cfg.subjectRatio)
    if (centered) {
      curRgba = centered.rgba
      isFg = centered.isFg
    }
  }
  return { curRgba, isFg }
}

// 加权投票：像素是不是背景？综合信号 1/2/3 打分，score >= threshold 判背景
// 信号 1: 从图四条边缘 BFS flood-fill 扩展相似色 → 边缘连通分（0 或 1.2 权重）
// 信号 2: 颜色距离"边缘主色簇"越近权重越高（0~1 连续）
// 信号 3: 位置权重（距中心越远权重越高，0~1 连续）
//
// 阈值默认 1.5：任何一个信号强 + 另一个信号弱 = 大概率背景
// 但主体在中央（信号 3=0）+ 主体色跟背景不像（信号 2=0）时，即使碰巧连通
// （信号 1=1.2）也 <1.5，保留为前景
function computeForegroundMask(rgba, w, h, cfg) {
  const n = w * h
  const isFg = new Uint8Array(n)
  const alphaThreshold = cfg.alphaThreshold || 96
  const bgThreshold = cfg.bgThreshold || 48
  const voteThreshold = cfg.voteThreshold || 1.5

  // 找边缘主色（16 采样点中值）
  const edgeColor = detectBackground(rgba, w, h)

  // 信号 1: 边缘连通 mask
  const edgeConn = new Uint8Array(n)
  if (edgeColor) {
    const queue = []
    const seedIfNear = (x, y) => {
      const idx = y * w + x
      if (edgeConn[idx]) return
      const off = idx * 4
      if (rgba[off + 3] < alphaThreshold) {
        edgeConn[idx] = 1
        queue.push(idx)
        return
      }
      // 边缘像素只要不是主体色显著（跟中心色差大），就当种子
      const d = perceptualDist(rgba[off], rgba[off + 1], rgba[off + 2], edgeColor[0], edgeColor[1], edgeColor[2])
      if (d < bgThreshold * 1.8) {
        edgeConn[idx] = 1
        queue.push(idx)
      }
    }
    for (let x = 0; x < w; x++) { seedIfNear(x, 0); seedIfNear(x, h - 1) }
    for (let y = 0; y < h; y++) { seedIfNear(0, y); seedIfNear(w - 1, y) }

    let head = 0
    const expandThreshold = bgThreshold * 1.4
    while (head < queue.length) {
      const idx = queue[head++]
      const y = (idx / w) | 0
      const x = idx - y * w
      const off = idx * 4
      const r0 = rgba[off], g0 = rgba[off + 1], b0 = rgba[off + 2]
      const nbrs = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]
      for (const [nx, ny] of nbrs) {
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        const nIdx = ny * w + nx
        if (edgeConn[nIdx]) continue
        const nOff = nIdx * 4
        if (rgba[nOff + 3] < alphaThreshold) {
          edgeConn[nIdx] = 1
          queue.push(nIdx)
          continue
        }
        const dSelf = perceptualDist(rgba[nOff], rgba[nOff + 1], rgba[nOff + 2], r0, g0, b0)
        if (dSelf > expandThreshold) continue
        // 全局约束：跟 edgeColor 差距不能太大，避免跨主体扩
        const dGlobal = perceptualDist(rgba[nOff], rgba[nOff + 1], rgba[nOff + 2], edgeColor[0], edgeColor[1], edgeColor[2])
        if (dGlobal > bgThreshold * 2.5) continue
        edgeConn[nIdx] = 1
        queue.push(nIdx)
      }
    }
  }

  // 主循环：三信号加权投票
  const cx = w / 2, cy = h / 2
  const maxDist = Math.sqrt(cx * cx + cy * cy)
  // 每个信号权重：连通 1.2、颜色 up to 1、位置 up to 1
  // 总分 >=voteThreshold(1.5) 判背景

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x
      const off = idx * 4
      const a = rgba[off + 3]
      if (a < alphaThreshold) continue

      let score = 0

      // 信号 1: 边缘连通（离散）
      if (edgeConn[idx]) score += 1.2

      // 信号 2: 颜色相似（连续，0..1 反比距离）
      if (edgeColor) {
        const d = perceptualDist(rgba[off], rgba[off + 1], rgba[off + 2], edgeColor[0], edgeColor[1], edgeColor[2])
        const colorScore = Math.max(0, 1 - d / (bgThreshold * 2))
        score += colorScore
      }

      // 信号 3: 位置权重（连续，0..1，越远离中心越大）
      const dx = x - cx, dy = y - cy
      const distNorm = Math.sqrt(dx * dx + dy * dy) / maxDist
      // 距离归一化到 0..1，但只有 > 0.55 才开始加分（0.55 是"半径接近的距离"）
      const positionScore = distNorm > 0.55 ? (distNorm - 0.55) / 0.45 : 0
      score += positionScore

      // 分数 < 阈值判前景
      if (score < voteThreshold) isFg[idx] = 1
    }
  }
  return isFg
}

function channelMedian(values) {
  if (!values.length) return 0
  values.sort((a, b) => a - b)
  return values[values.length >> 1]
}

function limitPaletteColors(gridIdx, size, maxColors) {
  const counts = {}
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = gridIdx[y][x]
      if (idx < 0) continue
      counts[idx] = (counts[idx] || 0) + 1
    }
  }
  let used = Object.keys(counts).map((k) => parseInt(k, 10))
  if (used.length <= maxColors) return { gridIdx, used }

  const remap = {}
  used.forEach((i) => { remap[i] = i })

  while (used.length > maxColors) {
    let bestI = -1
    let bestJ = -1
    let bestD = Infinity
    for (let a = 0; a < used.length; a++) {
      for (let b = a + 1; b < used.length; b++) {
        const ia = used[a]
        const ib = used[b]
        const [ar, ag, ab] = PALETTE_RGB[ia].rgb
        const [br, bg, bb] = PALETTE_RGB[ib].rgb
        const d = perceptualDist(ar, ag, ab, br, bg, bb)
        if (d < bestD) {
          bestD = d
          bestI = ia
          bestJ = ib
        }
      }
    }
    if (bestI < 0) break
    // 用量少的并入用量多的
    const keep = counts[bestI] >= counts[bestJ] ? bestI : bestJ
    const drop = keep === bestI ? bestJ : bestI
    counts[keep] += counts[drop]
    delete counts[drop]
    for (const k of Object.keys(remap)) {
      if (remap[k] === drop) remap[k] = keep
    }
    used = Object.keys(counts).map((k) => parseInt(k, 10))
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = gridIdx[y][x]
      if (idx < 0) continue
      gridIdx[y][x] = remap[idx]
    }
  }
  return { gridIdx, used }
}

function pixelizeCellMedian(rgbaIn, workW, workH, cfg) {
  const size = cfg.size
  const { curRgba, isFg } = prepareForeground(rgbaIn, workW, workH, cfg)
  const cellW = workW / size
  const cellH = workH / size

  const gridIdx = []
  for (let by = 0; by < size; by++) {
    const row = []
    for (let bx = 0; bx < size; bx++) {
      const rs = []
      const gs = []
      const bs = []
      const x0 = Math.floor(bx * cellW)
      const y0 = Math.floor(by * cellH)
      const x1 = Math.floor((bx + 1) * cellW)
      const y1 = Math.floor((by + 1) * cellH)
      // 略收缩采样，减少格间抗锯齿混色
      const insetX = Math.max(0, Math.floor((x1 - x0) * 0.12))
      const insetY = Math.max(0, Math.floor((y1 - y0) * 0.12))
      for (let y = y0 + insetY; y < y1 - insetY; y++) {
        for (let x = x0 + insetX; x < x1 - insetX; x++) {
          if (x < 0 || y < 0 || x >= workW || y >= workH) continue
          if (!isFg[y * workW + x]) continue
          const off = (y * workW + x) * 4
          rs.push(curRgba[off])
          gs.push(curRgba[off + 1])
          bs.push(curRgba[off + 2])
        }
      }
      if (!rs.length) {
        row.push(-1)
        continue
      }
      // 格内像素太少视为边缘噪声
      const area = Math.max(1, (x1 - x0 - insetX * 2) * (y1 - y0 - insetY * 2))
      if (rs.length < area * 0.22) {
        row.push(-1)
        continue
      }
      const mr = channelMedian(rs)
      const mg = channelMedian(gs)
      const mb = channelMedian(bs)
      row.push(nearestPaletteIndex(mr, mg, mb))
    }
    gridIdx.push(row)
  }

  const limited = limitPaletteColors(gridIdx, size, Math.max(1, cfg.maxColors))
  const usedSet = {}
  const usedOrdered = []
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = limited.gridIdx[y][x]
      if (idx < 0) continue
      if (!usedSet[idx]) {
        usedSet[idx] = true
        usedOrdered.push(idx)
      }
    }
  }

  const grid = limited.gridIdx.map((row) => row.map((idx) => (idx < 0 ? null : PALETTE_RGB[idx].color.key)))
  const usedColors = usedOrdered.map((i) => PALETTE_RGB[i].color)

  return {
    level: {
      id: 'photo-' + (cfg.stableId || ''),
      name: '我的照片',
      size,
      colors: usedColors.length ? usedColors : [PALETTE_RGB[0].color],
      grid,
    },
    usedColors: usedColors.length ? usedColors : [PALETTE_RGB[0].color],
  }
}

function pixelizeKmeans(rgba, workW, workH, cfg) {
  const size = cfg.size
  const { curRgba, isFg } = prepareForeground(rgba, workW, workH, cfg)

  const samples = []
  for (let y = 0; y < workH; y++) {
    for (let x = 0; x < workW; x++) {
      if (!isFg[y * workW + x]) continue
      const off = (y * workW + x) * 4
      samples.push([curRgba[off], curRgba[off + 1], curRgba[off + 2]])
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

  if (cfg.mergeSimilar) {
    const remap = {}
    for (let i = 0; i < centroidToPaletteIdx.length; i++) {
      const pi = centroidToPaletteIdx[i]
      if (remap[pi] !== undefined) continue
      const [pr, pg, pb] = PALETTE_RGB[pi].rgb
      for (let j = 0; j < i; j++) {
        const pj = centroidToPaletteIdx[j]
        const targetPj = remap[pj] !== undefined ? remap[pj] : pj
        if (targetPj === pi) continue
        const [qr, qg, qb] = PALETTE_RGB[targetPj].rgb
        const d = perceptualDist(pr, pg, pb, qr, qg, qb)
        if (d < cfg.mergeThreshold) {
          remap[pi] = targetPj
          break
        }
      }
    }
    for (let i = 0; i < centroidToPaletteIdx.length; i++) {
      const pi = centroidToPaletteIdx[i]
      if (remap[pi] !== undefined) centroidToPaletteIdx[i] = remap[pi]
    }
  }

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
      const r = curRgba[off], g = curRgba[off + 1], b = curRgba[off + 2]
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
      id: 'photo-' + (cfg.stableId || ''),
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
