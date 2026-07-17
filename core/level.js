// core/level.js —— 关卡数据（精简版：只留能拿得出手的图案 + 几何生成器）
//
// 策略：ASCII 手打 16×16 只适合画有明确几何轮廓的图（爱心、星星、笑脸、彩虹、
// 云、太阳、月亮、花、甜甜圈、西瓜）。想要精美的写实图案（猫、恐龙、独角兽等）
// 请用 photo 页的"素材库"从 PNG 直接导入。

function parseGrid(raw, charMap) {
  return raw.map((row) => [...row].map((ch) => charMap[ch] || null))
}

const {
  MARD_COLORS,
  MARD_221,
  MARD_291,
  SERIES_LABEL,
  getMardPalette,
  groupBySeries,
} = require('./mardPalette.js')

// 默认匹配/换色用 MARD 221 标准色卡
const PALETTE = MARD_221

// 旧关卡语义色 → 最近 MARD 色号（保留 key，图纸显示 code）
function alias(key, mardCode, name) {
  const base = MARD_COLORS[mardCode]
  return {
    key,
    hex: base.hex,
    name: name || mardCode,
    code: mardCode,
    series: base.series,
  }
}

const COLORS = {
  pink: alias('pink', 'E19', '浅粉'),
  cheekPink: alias('cheekPink', 'E12', '腮红'),
  hotPink: alias('hotPink', 'E5', '热粉'),
  salmon: alias('salmon', 'A12', '珊瑚'),
  red: alias('red', 'F9', '莓红'),
  darkRed: alias('darkRed', 'F19', '暗红'),
  orange: alias('orange', 'A9', '蜜桃橙'),
  yellow: alias('yellow', 'A20', '奶油黄'),
  cream: alias('cream', 'G1', '奶油'),
  beige: alias('beige', 'G16', '米色'),
  tan: alias('tan', 'G9', '驼色'),
  green: alias('green', 'B28', '薄荷绿'),
  darkGreen: alias('darkGreen', 'B7', '深绿'),
  mint: alias('mint', 'B20', '淡薄荷'),
  blue: alias('blue', 'C24', '天蓝'),
  sky: alias('sky', 'C13', '晴空'),
  darkBlue: alias('darkBlue', 'C7', '深蓝'),
  teal: alias('teal', 'C11', '青绿'),
  purple: alias('purple', 'D6', '薰衣草'),
  lavender: alias('lavender', 'D9', '淡紫'),
  darkPurple: alias('darkPurple', 'D7', '紫罗兰'),
  white: alias('white', 'H18', '奶白'),
  black: alias('black', 'H6', '墨黑'),
  brown: alias('brown', 'G7', '木棕'),
  darkBrown: alias('darkBrown', 'G8', '深棕'),
  lightGray: alias('lightGray', 'H10', '浅灰'),
  midGray: alias('midGray', 'H3', '中灰'),
  darkGray: alias('darkGray', 'H5', '深灰'),
}

// ==================================================================
// 16×16 手绘关卡 —— 只保留几何/抽象类
// ==================================================================

// 爱心（多层次：暗红外框 + 红 + 粉 + 白高光）
const HEART_RAW = [
  '................',
  '................',
  '...DD......DD...',
  '..DRRD....DRRD..',
  '.DRRPPD..DRRPPD.',
  '.DRPPPPDDPPPPRD.',
  '.DRPPPPWWPPPPRD.',
  '.DRPPPPPPPPPPRD.',
  '..DRPPPPPPPPRD..',
  '...DRPPPPPPRD...',
  '....DRPPPPRD....',
  '.....DRPPRD.....',
  '......DRRD......',
  '.......DD.......',
  '................',
  '................',
]
const LEVEL_HEART = {
  id: 'heart-16',
  name: '爱心',
  category: 'abstract',
  size: 16,
  colors: [COLORS.darkRed, COLORS.red, COLORS.pink, COLORS.white],
  grid: parseGrid(HEART_RAW, {
    '.': null, D: 'darkRed', R: 'red', P: 'pink', W: 'white',
  }),
}

// 笑脸（黄底 + 深褐边 + 粉腮 + 眼嘴）
const SMILEY_RAW = [
  '................',
  '.....DYYYY D....',
  '...DYYYYYYYYD...',
  '..DYYYYYYYYYYD..',
  '.DYYYYYYYYYYYYD.',
  '.DYKKYYYYYYKKYD.',
  '.DYKKYYYYYYKKYD.',
  '.DYYYYYYYYYYYYD.',
  '.DYPPYYYYYYPPYD.',
  '.DYYYKKKKKKYYYD.',
  '.DYYYYKKKKYYYYD.',
  '.DYYYYYYYYYYYYD.',
  '..DYYYYYYYYYYD..',
  '...DYYYYYYYYD...',
  '.....DYYYYD.....',
  '................',
]
const LEVEL_SMILEY = {
  id: 'smiley-16',
  name: '笑脸',
  category: 'abstract',
  size: 16,
  colors: [COLORS.darkBrown, COLORS.yellow, COLORS.black, COLORS.pink],
  grid: parseGrid(SMILEY_RAW, {
    '.': null, D: 'darkBrown', Y: 'yellow', K: 'black', P: 'pink', ' ': 'yellow',
  }),
}

// 星星（黄底 + 橘边 + 白高光）
const STAR_RAW = [
  '................',
  '................',
  '.......OO.......',
  '......OYYO......',
  '......OYYO......',
  'OOOOOOYYYOOOOOOO',
  'OYYYYYYYYYYYYYYO',
  '.OYYYWWYYYYYYYO.',
  '..OYYWWYYYYYYO..',
  '..OYYYYYYYYYYO..',
  '...OYYYYYYYYO...',
  '...OYYOOOOYYO...',
  '..OYYOO..OOYYO..',
  '.OYYO......OYYO.',
  '.OOO........OOO.',
  '................',
]
const LEVEL_STAR = {
  id: 'star-16',
  name: '闪耀之星',
  category: 'sky',
  size: 16,
  colors: [COLORS.orange, COLORS.yellow, COLORS.white],
  grid: parseGrid(STAR_RAW, {
    '.': null, O: 'orange', Y: 'yellow', W: 'white',
  }),
}

// 花朵（4 层：粉花瓣 + 深粉高光 + 黄芯 + 白高光 + 绿叶）
const FLOWER_RAW = [
  '................',
  '................',
  '......CCCC......',
  '.....PPPPPP.....',
  '....PPCCCCPP....',
  '...PPCCYYCCPP...',
  '..PPCCYWWYCCPP..',
  '..PPCCYWWYCCPP..',
  '...PPCCYYCCPP...',
  '....PPCCCCPP....',
  '.....PPPPPP.....',
  '......PPPP......',
  '......GGGG......',
  '.....GGGGGG.....',
  '....GG....GG....',
  '................',
]
const LEVEL_FLOWER = {
  id: 'flower-16',
  name: '小花朵',
  category: 'abstract',
  size: 16,
  colors: [COLORS.cheekPink, COLORS.pink, COLORS.yellow, COLORS.white, COLORS.darkGreen],
  grid: parseGrid(FLOWER_RAW, {
    '.': null, P: 'pink', C: 'cheekPink', Y: 'yellow', W: 'white', G: 'darkGreen',
  }),
}

// 彩虹
const RAINBOW_RAW = [
  '................',
  '................',
  '.....RRRRRR.....',
  '...RRRRRRRRRR...',
  '..RROOOOOOOORR..',
  '..OOYYYYYYYYOO..',
  '..OYYGGGGGGYYO..',
  '..YGGBBBBBBGGY..',
  '..GBBLLLLLLBBG..',
  '..BLLPPPPPPLLB..',
  '..LPPPPPPPPPPL..',
  '................',
  '.WWW.......WWW..',
  'WWWWW.....WWWWW.',
  '................',
  '................',
]
const LEVEL_RAINBOW = {
  id: 'rainbow-16',
  name: '小彩虹',
  category: 'abstract',
  size: 16,
  colors: [COLORS.red, COLORS.orange, COLORS.yellow, COLORS.green, COLORS.blue, COLORS.purple, COLORS.white],
  grid: parseGrid(RAINBOW_RAW, {
    '.': null, R: 'red', O: 'orange', Y: 'yellow', G: 'green', B: 'blue', L: 'purple', P: 'purple', W: 'white',
  }),
}

// 太阳（笑脸太阳）
const SUN_RAW = [
  '................',
  '.......Y........',
  '..Y....Y....Y...',
  '...Y.......Y....',
  '.....YYYYYY.....',
  '....YOOOOOOY....',
  '..YYOOKKKKOOYY..',
  'Y..YOOKKKKOOY..Y',
  '...OOOPPPPOO....',
  '..YYOOOOOOOOYY..',
  '....YOOKKKOOY...',
  '.....YOOOOOY....',
  '.....YYYYYY.....',
  '...Y.......Y....',
  '..Y....Y....Y...',
  '.......Y........',
]
const LEVEL_SUN = {
  id: 'sun-16',
  name: '笑脸太阳',
  category: 'sky',
  size: 16,
  colors: [COLORS.yellow, COLORS.orange, COLORS.black, COLORS.pink],
  grid: parseGrid(SUN_RAW, {
    '.': null, Y: 'yellow', O: 'orange', K: 'black', P: 'pink',
  }),
}

// 月亮
const MOON_RAW = [
  '................',
  '.......WWWW.....',
  '.....WWWWWWWW...',
  '....WWWWWWWWW...',
  '...WWWWWWWKK....',
  '...WWWWWWWKK....',
  '..WWWWWWWWWWW...',
  '..WWWWWWWWWKKK..',
  '..WWWWWWWWWWW...',
  '...WWWWWWWWWW...',
  '...WWWWWWWWW....',
  '....WWWWWWWW....',
  '.....WWWWWW.....',
  '................',
  '................',
  '................',
]
const LEVEL_MOON = {
  id: 'moon-16',
  name: '月亮',
  category: 'sky',
  size: 16,
  colors: [COLORS.white, COLORS.black],
  grid: parseGrid(MOON_RAW, { '.': null, W: 'white', K: 'black' }),
}

// 云朵
const CLOUD_RAW = [
  '................',
  '................',
  '.......WWWW.....',
  '.....WWWWWWWW...',
  '...WWWWWWWWWWW..',
  '..WWWWWKKWWKKW..',
  '.WWWWWWKKWWKKWW.',
  '.WWWWWWWWWWWWWW.',
  '..WWWPPWWWWPPWW.',
  '...WWWWWWWWWW...',
  '................',
  '..S.S..S..S.S...',
  '.S.S.S.S.S.S.S..',
  '................',
  '................',
  '................',
]
const LEVEL_CLOUD = {
  id: 'cloud-16',
  name: '云与雨',
  category: 'sky',
  size: 16,
  colors: [COLORS.white, COLORS.blue, COLORS.black, COLORS.pink],
  grid: parseGrid(CLOUD_RAW, {
    '.': null, W: 'white', S: 'blue', K: 'black', P: 'pink',
  }),
}

// 西瓜（切片，绿皮/白瓤边/红瓤/黑籽）
const WATERMELON_RAW = [
  '................',
  '................',
  '.....GGGGGGG....',
  '...GGGGGGGGGGG..',
  '..GWWWWWWWWWWWG.',
  '.GWWRRRRRRRRWWG.',
  '.GWRRRRKRRRRRWG.',
  '.GWRRKRRRRRKRWG.',
  '.GWRRRRRRRKRRWG.',
  '.GWRRRRKRRRRRWG.',
  '..GWRRRRRRRRWG..',
  '...GWWWWWWWWG...',
  '....GGGGGGGG....',
  '................',
  '................',
  '................',
]
const LEVEL_WATERMELON = {
  id: 'watermelon-16',
  name: '西瓜',
  category: 'food',
  size: 16,
  colors: [COLORS.darkGreen, COLORS.white, COLORS.red, COLORS.black],
  grid: parseGrid(WATERMELON_RAW, {
    '.': null, G: 'darkGreen', W: 'white', R: 'red', K: 'black',
  }),
}

// 甜甜圈（粉糖霜 + 奶油底 + 彩色糖粒）
const DONUT_RAW = [
  '................',
  '................',
  '....PPPPPPPP....',
  '...PPRPYPPBPP...',
  '..PPPPPPPPPPPP..',
  '..PPCCCCCCCCPP..',
  '.GPPCCCCCCCCPPY.',
  '.PYPCCCCCCCCPPP.',
  '.PPPCCCCCCCCPPR.',
  '.BPPCCCCCCCCPPP.',
  '..PPCCCCCCCCPP..',
  '..PPPPPPPPPPPP..',
  '...PPGPBPRPPP...',
  '....PPPPPPPP....',
  '................',
  '................',
]
const LEVEL_DONUT = {
  id: 'donut-16',
  name: '甜甜圈',
  category: 'food',
  size: 16,
  colors: [COLORS.pink, COLORS.cream, COLORS.red, COLORS.yellow, COLORS.green, COLORS.blue],
  grid: parseGrid(DONUT_RAW, {
    '.': null, P: 'pink', C: 'cream', R: 'red', Y: 'yellow', G: 'green', B: 'blue',
  }),
}

// 草莓（简洁版：绿蒂 + 红体 + 白籽）
const STRAWBERRY_RAW = [
  '................',
  '......GGGG......',
  '.....GGGGGG.....',
  '....GG....GG....',
  '.....RRRRRR.....',
  '....RRWRRWRR....',
  '...RRRRRRRRRR...',
  '..RRWRRRRWRRRR..',
  '..RRRRRRRRRRRR..',
  '..RRRRWRRWRRRR..',
  '...RRRRRRRRRR...',
  '....RRWRRWRR....',
  '.....RRRRRR.....',
  '......RRRR......',
  '................',
  '................',
]
const LEVEL_STRAWBERRY = {
  id: 'strawberry-16',
  name: '草莓',
  category: 'food',
  size: 16,
  colors: [COLORS.red, COLORS.darkGreen, COLORS.white],
  grid: parseGrid(STRAWBERRY_RAW, {
    '.': null, R: 'red', G: 'darkGreen', W: 'white',
  }),
}

// ==================================================================
// 中/大型关卡（32×32 / 64×64）—— 手工调过的几何构造
// ==================================================================

function emptyGrid(size) {
  const g = new Array(size)
  for (let i = 0; i < size; i++) g[i] = new Array(size).fill(null)
  return g
}

function fillDisk(grid, cx, cy, r, colorKey) {
  const H = grid.length, W = grid[0].length
  const r2 = r * r
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x - cx, dy = y - cy
      if (dx * dx + dy * dy <= r2) grid[y][x] = colorKey
    }
  }
}

function fillRing(grid, cx, cy, rOuter, rInner, colorKey) {
  const H = grid.length, W = grid[0].length
  const ro2 = rOuter * rOuter, ri2 = rInner * rInner
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x - cx, dy = y - cy
      const d2 = dx * dx + dy * dy
      if (d2 <= ro2 && d2 > ri2) grid[y][x] = colorKey
    }
  }
}

function fillHeart(grid, cx, cy, size, colorKey) {
  const H = grid.length, W = grid[0].length
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const nx = (x - cx) / size
      const ny = -(y - cy) / size
      const v = Math.pow(nx * nx + ny * ny - 1, 3) - nx * nx * ny * ny * ny
      if (v <= 0) grid[y][x] = colorKey
    }
  }
}

// ---- 32×32 大爱心 ----
function makeBigHeartLevel() {
  const size = 32
  const g = emptyGrid(size)
  fillHeart(g, 16, 13, 14, 'darkRed')
  fillHeart(g, 16, 13, 12, 'red')
  fillHeart(g, 16, 13, 9, 'cheekPink')
  fillHeart(g, 16, 13, 6, 'pink')
  fillHeart(g, 16, 13, 3, 'white')
  return {
    id: 'big-heart-32',
    name: '心心相印',
    category: 'abstract',
    size,
    colors: [COLORS.darkRed, COLORS.red, COLORS.cheekPink, COLORS.pink, COLORS.white],
    grid: g,
  }
}

// ---- 32×32 大花朵 ----
function makeBigFlowerLevel() {
  const size = 32
  const g = emptyGrid(size)
  const cx = 16, cy = 16
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const px = Math.round(cx + Math.cos(a) * 9)
    const py = Math.round(cy + Math.sin(a) * 9)
    fillDisk(g, px, py, 5, 'pink')
    fillDisk(g, px, py, 3, 'cheekPink')
  }
  fillDisk(g, cx, cy, 4, 'yellow')
  fillDisk(g, cx, cy, 2, 'orange')
  return {
    id: 'big-flower-32',
    name: '八瓣花',
    category: 'abstract',
    size,
    colors: [COLORS.pink, COLORS.cheekPink, COLORS.yellow, COLORS.orange],
    grid: g,
  }
}

// ---- 32×32 甜甜圈 ----
function makeBigDonutLevel() {
  const size = 32
  const g = emptyGrid(size)
  // 甜甜圈本体
  fillDisk(g, 16, 16, 14, 'darkBrown')
  fillDisk(g, 16, 16, 13, 'cream')
  // 粉糖霜
  fillRing(g, 16, 16, 13, 7, 'pink')
  // 中心洞
  fillDisk(g, 16, 16, 7, null)
  // 洞的边
  fillRing(g, 16, 16, 7, 6, 'darkBrown')
  // 糖粒
  const sprinkles = [
    [10, 9, 'red'], [22, 10, 'yellow'], [8, 15, 'blue'],
    [24, 15, 'green'], [12, 22, 'purple'], [20, 22, 'orange'],
    [16, 7, 'white'], [9, 21, 'red'], [23, 20, 'blue'],
    [14, 24, 'yellow'], [19, 8, 'green'], [11, 12, 'purple'],
    [21, 12, 'white'], [18, 23, 'red'], [13, 8, 'orange'],
  ]
  for (const [y, x, c] of sprinkles) {
    if (g[y] && g[y][x] === 'pink') g[y][x] = c
    if (g[y] && g[y][x + 1] === 'pink') g[y][x + 1] = c
  }
  return {
    id: 'big-donut-32',
    name: '大甜甜圈',
    category: 'food',
    size,
    colors: [
      COLORS.darkBrown, COLORS.cream, COLORS.pink,
      COLORS.red, COLORS.yellow, COLORS.blue,
      COLORS.green, COLORS.purple, COLORS.orange, COLORS.white,
    ],
    grid: g,
  }
}

// ---- 64×64 星空 ----
function makeStarrySkyLevel() {
  const size = 64
  const g = emptyGrid(size)
  const peaks = [[12, 40, 8], [32, 34, 12], [50, 42, 7]]
  for (const [cx, top, w] of peaks) {
    for (let d = 0; d <= w; d++) {
      const y = top + d
      for (let x = cx - w + d; x <= cx + w - d; x++) {
        if (y >= 0 && y < size && x >= 0 && x < size) g[y][x] = 'darkPurple'
      }
    }
  }
  for (let x = 0; x < size; x++) {
    for (let y = 55; y < size; y++) g[y][x] = 'darkBlue'
  }
  fillDisk(g, 48, 12, 6, 'cream')
  fillDisk(g, 46, 11, 2, 'white')
  const stars = [
    [4, 6], [8, 4], [12, 8], [16, 3], [20, 7], [24, 5], [28, 9],
    [34, 4], [38, 8], [42, 6], [52, 5], [56, 8], [60, 4],
    [6, 18], [10, 16], [14, 20], [18, 15], [22, 22], [26, 18],
    [30, 24], [40, 20], [44, 16], [58, 18], [3, 30], [8, 28], [14, 32],
  ]
  for (const [x, y] of stars) {
    if (!g[y] || g[y][x]) continue
    g[y][x] = 'yellow'
    if (g[y - 1] && !g[y - 1][x]) g[y - 1][x] = 'yellow'
    if (g[y + 1] && !g[y + 1][x]) g[y + 1][x] = 'yellow'
    if (g[y] && !g[y][x - 1]) g[y][x - 1] = 'yellow'
    if (g[y] && !g[y][x + 1]) g[y][x + 1] = 'yellow'
  }
  return {
    id: 'starry-sky-64',
    name: '星空之夜',
    category: 'sky',
    size,
    colors: [COLORS.darkPurple, COLORS.darkBlue, COLORS.cream, COLORS.white, COLORS.yellow],
    grid: g,
  }
}

// 24×24 小猫：用内置矩阵做成参考图那类像素拼豆关卡
const CAT_RAW = [
  '........................',
  '.....KK..........KK.....',
  '....KWWK........KWWK....',
  '...KWWWWK......KWWWWK...',
  '..KWWPWWWK....KWWPWWWK..',
  '..KWWPPWWWKKKKWWWPPWWK..',
  '.KWWWWWWWWWWWWWWWWWWWWK.',
  '.KWWWWWWWWWWWWWWWWWWWWK.',
  '.KWWWWKKWWWWWWWWKKWWWWK.',
  '.KWWWWKKWWWWWWWWKKWWWWK.',
  '.KWWWWWWWWKKKKWWWWWWWWK.',
  '.KWWPPWWWWKKKKWWWWPPWWK.',
  '..KWWWWWWWWWWWWWWWWWWK..',
  '...KWWWWWWKKKKWWWWWWK...',
  '....KKWWWWWWWWWWWWKK....',
  '......KKKKKKKKKKKK......',
  '..KKBBBOOOBBBBOOOBBBKK..',
  '...KBBBBLLBBBBLLBBBBK...',
  '..KWWWWWWWWWWWWWWWWWWK..',
  '.KWWWWWWWKKKWWWWWWWWWWK.',
  '.KWWWWWWK...KWWWWWWWWK..',
  '.KWWWWK.....KWWWWWWWK...',
  '..KKKK.......KKKKKKK....',
  '........................',
]
const LEVEL_CAT = {
  id: 'cat-24',
  name: '围巾小猫',
  category: 'animal',
  size: 24,
  colors: [COLORS.white, COLORS.black, COLORS.pink, COLORS.brown, COLORS.orange, COLORS.lavender],
  grid: parseGrid(CAT_RAW, {
    '.': null,
    W: 'white',
    K: 'black',
    P: 'pink',
    B: 'brown',
    O: 'orange',
    L: 'lavender',
  }),
}

// ==================================================================
// 汇总
// ==================================================================

const LEVELS = [
  // 24×24
  LEVEL_CAT,
  // 16×16
  LEVEL_HEART,
  LEVEL_SMILEY,
  LEVEL_STAR,
  LEVEL_FLOWER,
  LEVEL_SUN,
  LEVEL_MOON,
  LEVEL_CLOUD,
  LEVEL_RAINBOW,
  LEVEL_WATERMELON,
  LEVEL_STRAWBERRY,
  LEVEL_DONUT,
  // 32×32
  makeBigHeartLevel(),
  makeBigFlowerLevel(),
  makeBigDonutLevel(),
  // 64×64
  makeStarrySkyLevel(),
]

function getLevelById(id) {
  return LEVELS.find((l) => l.id === id)
}

function countCellsByColor(level) {
  const counts = {}
  for (const color of level.colors) counts[color.key] = 0
  for (const row of level.grid) {
    for (const cell of row) {
      if (cell) counts[cell] = (counts[cell] || 0) + 1
    }
  }
  return counts
}

// 关卡分类元数据（供 levels 页做主题 tab）
const CATEGORIES = [
  { key: 'animal',   label: '动物', icon: '🐱' },
  { key: 'food',     label: '食物', icon: '🍰' },
  { key: 'sky',      label: '天空', icon: '☀️' },
  { key: 'abstract', label: '抽象', icon: '❤' },
]

module.exports = {
  COLORS,
  PALETTE,
  MARD_COLORS,
  MARD_221,
  MARD_291,
  SERIES_LABEL,
  getMardPalette,
  groupBySeries,
  LEVELS,
  CATEGORIES,
  getLevelById,
  countCellsByColor,
}
