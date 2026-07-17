// core/pixelDirect.js —— 像素画 PNG 直采
//
// 跟 pixelize.js 的区别：不做 K-means，不做感知调色板映射。
// 假设输入本身就是像素画（每格一色），只做"按格采样"：
//   1. 图片按 grid×grid 分成 N 个方块
//   2. 每个方块取中心像素颜色（也可以取"最多颜色"）
//   3. alpha < 阈值的当空格
//   4. 同色的加入 usedColors；如果和现有调色板某色距离很近就复用那个 key，否则生成新 key
//
// 调用方需要把 PNG 解码后的 RGBA 数组喂进来（跟 pixelize 一致）。

const { PALETTE } = require('./level.js')

function hexToRgb(hex) {
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ]
}

function rgbToHex(r, g, b) {
  const to2 = (v) => v.toString(16).padStart(2, '0').toUpperCase()
  return '#' + to2(r) + to2(g) + to2(b)
}

// 简单欧几里得距离（够用；PNG 都是精确的像素画，不需要感知距离）
function rgbDist(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2, dg = g1 - g2, db = b1 - b2
  return Math.sqrt(dr * dr + dg * dg + db * db)
}

// 已有调色板每一色对应的 RGB
const PALETTE_RGB = PALETTE.map((c) => ({ color: c, rgb: hexToRgb(c.hex) }))

function findNearestPaletteColor(r, g, b) {
  let best = null
  let bestDist = Infinity
  for (const { color, rgb } of PALETTE_RGB) {
    const d = rgbDist(r, g, b, rgb[0], rgb[1], rgb[2])
    if (d < bestDist) { bestDist = d; best = color }
  }
  return best
}

// 找官方调色板里跟 (r,g,b) 最接近的一色，如果距离 < snapThreshold 就复用它的 key
function findSnappedPaletteColor(r, g, b, snapThreshold) {
  const best = findNearestPaletteColor(r, g, b)
  if (!best) return null
  const rgb = hexToRgb(best.hex)
  const d = rgbDist(r, g, b, rgb[0], rgb[1], rgb[2])
  if (d <= snapThreshold) return best
  return null
}

// 图片主入口
// - rgba: Uint8Array（图片 RGBA，长度 = w × h × 4）
// - w, h: 图片像素宽高（PNG 原始尺寸）
// - opts:
//     gridSize     目标网格大小（例如 20/24/32）
//     alphaThreshold  低于此 alpha 视为空格（默认 96）
//     sampleMode   'center' | 'modal'  取中心像素 or 块内最多颜色
//     snapToPalette 是否吸附到现有调色板（默认 true）
//     snapThreshold 吸附距离阈值（越大越容易吸附，默认 24）
//
// 返回：{ level: { size, colors, grid }, usedColors }
function pixelDirect(rgba, w, h, opts) {
  const cfg = Object.assign({
    gridSize: 24,
    alphaThreshold: 96,
    sampleMode: 'modal',
    snapToPalette: true,
    snapThreshold: 24,
    forcePalette: false, // true：始终吸附最近 MARD 色，不生成临时色号
  }, opts || {})

  const N = cfg.gridSize
  const bw = w / N   // block width in image pixels
  const bh = h / N

  // usedByHex: hex → { color, count }
  const usedByHex = {}
  // 生成 key 用于新加的颜色
  let ephemeralIdx = 0
  const makeEphemeralKey = () => 'x' + (ephemeralIdx++)

  const grid = new Array(N)
  for (let by = 0; by < N; by++) {
    grid[by] = new Array(N).fill(null)
    for (let bx = 0; bx < N; bx++) {
      // 取样
      let r = 0, g = 0, b = 0, a = 0
      if (cfg.sampleMode === 'center') {
        const sx = Math.min(w - 1, Math.floor((bx + 0.5) * bw))
        const sy = Math.min(h - 1, Math.floor((by + 0.5) * bh))
        const off = (sy * w + sx) * 4
        r = rgba[off]; g = rgba[off + 1]; b = rgba[off + 2]; a = rgba[off + 3]
      } else {
        // modal —— 找块内最多颜色（每 4 像素取一个样本降开销）
        const counts = {}
        let totalA = 0, totalSamples = 0
        const step = Math.max(1, Math.floor(Math.min(bw, bh) / 3))
        for (let dy = 0; dy < bh; dy += step) {
          for (let dx = 0; dx < bw; dx += step) {
            const sx = Math.min(w - 1, Math.floor(bx * bw + dx))
            const sy = Math.min(h - 1, Math.floor(by * bh + dy))
            const off = (sy * w + sx) * 4
            const sa = rgba[off + 3]
            totalA += sa
            totalSamples++
            if (sa < cfg.alphaThreshold) continue
            // 量化到 8-level 分箱（32 一档），减少 anti-aliased 边缘噪声
            const q = (rgba[off] >> 5 << 5) * 65536 +
                      (rgba[off + 1] >> 5 << 5) * 256 +
                      (rgba[off + 2] >> 5 << 5)
            if (!counts[q]) counts[q] = { count: 0, r: 0, g: 0, b: 0 }
            counts[q].count++
            counts[q].r += rgba[off]
            counts[q].g += rgba[off + 1]
            counts[q].b += rgba[off + 2]
          }
        }
        // 平均 alpha 太低 → 空格
        if (totalSamples > 0 && totalA / totalSamples < cfg.alphaThreshold) {
          continue
        }
        let bestQ = null, bestCount = 0
        for (const [q, v] of Object.entries(counts)) {
          if (v.count > bestCount) { bestCount = v.count; bestQ = q }
        }
        if (!bestQ) continue
        const bucket = counts[bestQ]
        r = Math.round(bucket.r / bucket.count)
        g = Math.round(bucket.g / bucket.count)
        b = Math.round(bucket.b / bucket.count)
        a = 255
      }

      if (a < cfg.alphaThreshold) continue

      // 是否吸附到现有调色板
      let colorEntry = null
      if (cfg.forcePalette) {
        colorEntry = findNearestPaletteColor(r, g, b)
      } else if (cfg.snapToPalette) {
        colorEntry = findSnappedPaletteColor(r, g, b, cfg.snapThreshold)
      }

      if (colorEntry) {
        const key = colorEntry.key
        if (!usedByHex[colorEntry.hex]) {
          usedByHex[colorEntry.hex] = { color: colorEntry, count: 0 }
        }
        usedByHex[colorEntry.hex].count++
        grid[by][bx] = key
      } else {
        // 新颜色：hex → 已存在则复用，否则新造一个
        const hex = rgbToHex(r, g, b)
        if (!usedByHex[hex]) {
          usedByHex[hex] = {
            color: {
              key: makeEphemeralKey(),
              hex,
              name: hex,
              code: hex.slice(1),
              finish: 'matte',
            },
            count: 0,
          }
        }
        usedByHex[hex].count++
        grid[by][bx] = usedByHex[hex].color.key
      }
    }
  }

  // 按使用次数降序生成 colors 数组
  const usedColors = Object.values(usedByHex)
    .sort((a, b) => b.count - a.count)
    .map((e) => e.color)

  return {
    level: {
      id: 'direct-' + (opts && opts.stableId ? opts.stableId : ''),
      name: (opts && opts.name) || '我的关卡',
      category: (opts && opts.category) || 'custom',
      size: N,
      colors: usedColors,
      grid,
    },
    usedColors,
  }
}

// 启发式判断：这张 RGBA 图是不是"像素画"（每格纯色的图）？
// 依据：
//   1. 独立颜色（量化到 32 一档后）少于 32 种
//   2. 大部分相邻像素同色 —— 像素画同色区域连续，照片则不停变化
// 阈值：颜色数 < 40 且同色邻居比率 > 0.85 → 像素画
function isPixelArt(rgba, w, h) {
  const cn = w * h
  if (cn === 0) return false

  // 1) 颜色数量（32 量化）
  const colors = new Set()
  const step = Math.max(1, Math.floor(Math.sqrt(cn) / 32))  // 采样约 1024 个像素
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const off = (y * w + x) * 4
      if (rgba[off + 3] < 96) continue
      const q = (rgba[off] >> 5) * 65536 + (rgba[off + 1] >> 5) * 256 + (rgba[off + 2] >> 5)
      colors.add(q)
      if (colors.size > 80) return false  // 颜色太多，一定是照片
    }
  }
  if (colors.size < 3) return false  // 太单调，可能是空白

  // 2) 相邻像素同色比率（水平方向采样）
  let same = 0, total = 0
  const stepY = Math.max(1, Math.floor(h / 40))
  for (let y = 0; y < h; y += stepY) {
    let prevQ = -1
    for (let x = 0; x < w; x++) {
      const off = (y * w + x) * 4
      if (rgba[off + 3] < 96) { prevQ = -1; continue }
      const q = (rgba[off] >> 5) * 65536 + (rgba[off + 1] >> 5) * 256 + (rgba[off + 2] >> 5)
      if (prevQ >= 0) {
        total++
        if (q === prevQ) same++
      }
      prevQ = q
    }
  }
  if (total === 0) return false
  const sameRatio = same / total

  return colors.size < 40 && sameRatio > 0.82
}

module.exports = {
  pixelDirect,
  rgbToHex,
  findSnappedPaletteColor,
  isPixelArt,
}
