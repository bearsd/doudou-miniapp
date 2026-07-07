// core/level.js —— 关卡数据 + 几何构造器（纯 JS，跨端复用）
// 从 doudou-app/src/game/level.ts 移植，去掉 TS 类型注解，其他逻辑一模一样。

function parseGrid(raw, charMap) {
  return raw.map((row) => [...row].map((ch) => charMap[ch] || null))
}

const COLORS = {
  red:       { key: 'red',       hex: '#E63946', name: '深红',   code: 'P07', finish: 'glossy' },
  pink:      { key: 'pink',      hex: '#FFB4B4', name: '樱花粉', code: 'P12', finish: 'matte' },
  white:     { key: 'white',     hex: '#FFF8F0', name: '奶白',   code: 'P01', finish: 'matte' },
  yellow:    { key: 'yellow',    hex: '#FFD23F', name: '亮黄',   code: 'P22', finish: 'glossy' },
  black:     { key: 'black',     hex: '#1F2430', name: '墨黑',   code: 'P99', finish: 'matte' },
  brown:     { key: 'brown',     hex: '#8B5A2B', name: '木棕',   code: 'P54', finish: 'matte' },
  darkRed:   { key: 'darkRed',   hex: '#8E1E2C', name: '酒红',   code: 'P08', finish: 'matte' },
  green:     { key: 'green',     hex: '#4CAF50', name: '草绿',   code: 'P33', finish: 'matte' },
  darkGreen: { key: 'darkGreen', hex: '#2E7D32', name: '深绿',   code: 'P34', finish: 'matte' },
  blue:      { key: 'blue',      hex: '#4A90E2', name: '天蓝',   code: 'P41', finish: 'glossy' },
  sky:       { key: 'sky',       hex: '#A6D8FF', name: '晴空',   code: 'P42', finish: 'glossy' },
  orange:    { key: 'orange',    hex: '#FF7A45', name: '橘橙',   code: 'P26', finish: 'glossy' },
  cream:     { key: 'cream',     hex: '#FFE4B5', name: '奶油',   code: 'P05', finish: 'matte' },
  purple:    { key: 'purple',    hex: '#8E44AD', name: '紫罗兰', code: 'P61', finish: 'matte' },
  cheekPink: { key: 'cheekPink', hex: '#FF6B9D', name: '腮红',   code: 'P14', finish: 'matte' },
  lightGray: { key: 'lightGray', hex: '#D9DCE0', name: '浅灰',   code: 'P71', finish: 'matte' },
  midGray:   { key: 'midGray',   hex: '#8A929E', name: '中灰',   code: 'P72', finish: 'matte' },
  darkGray:  { key: 'darkGray',  hex: '#3E4A5C', name: '深灰',   code: 'P73', finish: 'matte' },
  beige:     { key: 'beige',     hex: '#EDD9BF', name: '米色',   code: 'P03', finish: 'matte' },
  tan:       { key: 'tan',       hex: '#C9A57B', name: '驼色',   code: 'P04', finish: 'matte' },
  salmon:    { key: 'salmon',    hex: '#FF9E85', name: '珊瑚粉', code: 'P13', finish: 'matte' },
  teal:      { key: 'teal',      hex: '#43BFC7', name: '青绿',   code: 'P43', finish: 'glossy' },
}

const PALETTE = Object.values(COLORS)

// ---------------- 16×16 手绘关卡 ----------------

const HEART_RAW = [
  '................',
  '................',
  '...RR......RR...',
  '..RPPR....RPPR..',
  '.RPPPPR..RPPPPR.',
  '.RPPPPRRRRPPPPR.',
  '.RPPPPWWWWPPPPR.',
  '.RPPPPPPPPPPPPR.',
  '..RPPPPPPPPPPR..',
  '...RPPPPPPPPR...',
  '....RPPPPPPR....',
  '.....RPPPPR.....',
  '......RPPR......',
  '.......RR.......',
  '................',
  '................',
]

const LEVEL_HEART = {
  id: 'heart-16',
  name: '爱心',
  size: 16,
  colors: [COLORS.red, COLORS.pink, COLORS.white],
  grid: parseGrid(HEART_RAW, { '.': null, R: 'red', P: 'pink', W: 'white' }),
}

const STAR_RAW = [
  '................',
  '................',
  '.......YY.......',
  '.......YY.......',
  '......YYYY......',
  '......YOOY......',
  'YYYYYYYOOYYYYYYY',
  'YOOOOOOOOOOOOOOY',
  '.YOOOOOOOOOOOOY.',
  '..YOOOOOOOOOOY..',
  '...YOOOOOOOOY...',
  '..YOOYY..YYOOY..',
  '..YOY......YOY..',
  '..YY........YY..',
  '................',
  '................',
]

const LEVEL_STAR = {
  id: 'star-16',
  name: '闪耀之星',
  size: 16,
  colors: [COLORS.yellow, COLORS.orange],
  grid: parseGrid(STAR_RAW, { '.': null, Y: 'yellow', O: 'orange' }),
}

const MUSHROOM_RAW = [
  '................',
  '................',
  '.....RRRRRR.....',
  '...RRRRRRRRRR...',
  '..RRWWRRRRWWRR..',
  '..RRWWRRRRWWRR..',
  '.RRRRRRRRRRRRRR.',
  '.RRRWWRRRRWWRRR.',
  '..RRRRRRRRRRRR..',
  '...WWWWWWWWWW...',
  '....WCCCCCCW....',
  '....WCBBBBCW....',
  '....WCBBBBCW....',
  '....WCCCCCCW....',
  '.....WWWWWW.....',
  '................',
]

const LEVEL_MUSHROOM = {
  id: 'mushroom-16',
  name: '小蘑菇',
  size: 16,
  colors: [COLORS.red, COLORS.white, COLORS.cream, COLORS.brown],
  grid: parseGrid(MUSHROOM_RAW, {
    '.': null, R: 'red', W: 'white', C: 'cream', B: 'brown',
  }),
}

const CHERRY_RAW = [
  '................',
  '.........G......',
  '........G.......',
  '.......G........',
  '......G.....G...',
  '.....G.....G....',
  '....G.....G.....',
  '...G.....G......',
  '..GGG...GGG.....',
  '.RRRRR.RRRRR....',
  '.RWRRRRRWRRR....',
  '.RRRRR.RRRRR....',
  '..RRR...RRR.....',
  '................',
  '................',
  '................',
]

const LEVEL_CHERRY = {
  id: 'cherry-16',
  name: '双子樱桃',
  size: 16,
  colors: [COLORS.red, COLORS.white, COLORS.darkGreen],
  grid: parseGrid(CHERRY_RAW, {
    '.': null, R: 'red', W: 'white', G: 'darkGreen',
  }),
}

const SMILEY_RAW = [
  '................',
  '................',
  '.....YYYYYY.....',
  '...YYYYYYYYYY...',
  '..YYYYYYYYYYYY..',
  '.YYBBYYYYYYBBYY.',
  '.YYBBYYYYYYBBYY.',
  '.YYYYYYYYYYYYYY.',
  '.YYYYPPYYPPYYYY.',
  '.YYYPYYYYYYPYYY.',
  '..YYPPYYYYPPYY..',
  '..YYYYPPPPYYYY..',
  '...YYYYYYYYYY...',
  '.....YYYYYY.....',
  '................',
  '................',
]

const LEVEL_SMILEY = {
  id: 'smiley-16',
  name: '大笑脸',
  size: 16,
  colors: [COLORS.yellow, COLORS.black, COLORS.cheekPink],
  grid: parseGrid(SMILEY_RAW, {
    '.': null, Y: 'yellow', B: 'black', P: 'cheekPink',
  }),
}

const CLOUD_RAW = [
  '................',
  '................',
  '................',
  '.....WWWW.......',
  '...WWWWWWWW.....',
  '..WWWWWWWWWW....',
  '.WWWWWWWWWWWWW..',
  '.WWWWWWWWWWWWWW.',
  '.WWWWWWWWWWWWWW.',
  '..WWWWWWWWWWWW..',
  '................',
  '................',
  '................',
  '..S.S..S..S.S...',
  '.S.S.S.S.S.S.S..',
  '................',
]

const LEVEL_CLOUD = {
  id: 'cloud-16',
  name: '云与雨',
  size: 16,
  colors: [COLORS.white, COLORS.sky],
  grid: parseGrid(CLOUD_RAW, { '.': null, W: 'white', S: 'sky' }),
}

const HOUSE_RAW = [
  '................',
  '................',
  '.......RR.......',
  '......RRRR......',
  '.....RRRRRR.....',
  '....RRRRRRRR....',
  '...RRRRRRRRRR...',
  '..RRRRRRRRRRRR..',
  '.RRRRRRRRRRRRRR.',
  '..CCCCCCCCCCCC..',
  '..CCBBBCCCYYCC..',
  '..CCBWBCCCYYCC..',
  '..CCBBBCCCYYCC..',
  '..CCCCCCCCYYCC..',
  '..CCCCCCCCCCCC..',
  '................',
]

const LEVEL_HOUSE = {
  id: 'house-16',
  name: '小屋',
  size: 16,
  colors: [COLORS.red, COLORS.cream, COLORS.brown, COLORS.white, COLORS.yellow],
  grid: parseGrid(HOUSE_RAW, {
    '.': null, R: 'red', C: 'cream', B: 'brown', W: 'white', Y: 'yellow',
  }),
}

// ---------------- 几何构造器（32×32 / 64×64 关卡） ----------------

function emptyGrid(size) {
  const g = new Array(size)
  for (let i = 0; i < size; i++) g[i] = new Array(size).fill(null)
  return g
}

function fillDisk(grid, cx, cy, r, colorKey) {
  const H = grid.length
  const W = grid[0].length
  const r2 = r * r
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x - cx
      const dy = y - cy
      if (dx * dx + dy * dy <= r2) grid[y][x] = colorKey
    }
  }
}

function fillRing(grid, cx, cy, rOuter, rInner, colorKey) {
  const H = grid.length
  const W = grid[0].length
  const ro2 = rOuter * rOuter
  const ri2 = rInner * rInner
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x - cx
      const dy = y - cy
      const d2 = dx * dx + dy * dy
      if (d2 <= ro2 && d2 > ri2) grid[y][x] = colorKey
    }
  }
}

function fillHeart(grid, cx, cy, size, colorKey) {
  const H = grid.length
  const W = grid[0].length
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const nx = (x - cx) / size
      const ny = -(y - cy) / size
      const v = Math.pow(nx * nx + ny * ny - 1, 3) - nx * nx * ny * ny * ny
      if (v <= 0) grid[y][x] = colorKey
    }
  }
}

function fillStar(grid, cx, cy, rOuter, rInner, points, colorKey) {
  const H = grid.length
  const W = grid[0].length
  const seg = (Math.PI * 2) / points
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x - cx
      const dy = y - cy
      const dist = Math.sqrt(dx * dx + dy * dy)
      const angle = Math.atan2(dy, dx) + Math.PI / 2
      const segment = ((angle + Math.PI * 2) % seg) / seg
      const t = 1 - Math.abs(segment - 0.5) * 2
      const boundary = rInner + (rOuter - rInner) * t
      if (dist <= boundary) grid[y][x] = colorKey
    }
  }
}

function makeDonutLevel() {
  const size = 32
  const g = emptyGrid(size)
  fillDisk(g, 16, 16, 14, 'cream')
  fillRing(g, 16, 16, 14, 5, 'pink')
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - 16, dy = y - 16
      if (dx * dx + dy * dy <= 25) g[y][x] = null
    }
  }
  const sprinklePositions = [
    [10, 8, 'red'], [22, 9, 'yellow'], [8, 14, 'blue'],
    [24, 15, 'green'], [12, 21, 'purple'], [20, 22, 'orange'],
    [16, 6, 'white'], [7, 20, 'red'], [25, 20, 'blue'],
    [14, 25, 'yellow'], [18, 25, 'green'],
  ]
  for (const [y, x, c] of sprinklePositions) {
    if (g[y] && g[y][x]) g[y][x] = c
    if (g[y] && g[y][x + 1] !== undefined && g[y][x + 1]) g[y][x + 1] = c
  }
  return {
    id: 'donut-32',
    name: '甜甜圈',
    size,
    colors: [
      COLORS.cream, COLORS.pink, COLORS.red, COLORS.yellow,
      COLORS.blue, COLORS.green, COLORS.purple, COLORS.orange, COLORS.white,
    ],
    grid: g,
  }
}

function makeBigStarLevel() {
  const size = 32
  const g = emptyGrid(size)
  fillStar(g, 16, 16, 15, 6, 5, 'yellow')
  fillStar(g, 16, 16, 9, 4, 5, 'orange')
  return {
    id: 'big-star-32',
    name: '闪耀之星',
    size,
    colors: [COLORS.yellow, COLORS.orange],
    grid: g,
  }
}

function makeWatermelonLevel() {
  const size = 32
  const g = emptyGrid(size)
  fillDisk(g, 16, 18, 15, 'darkGreen')
  fillDisk(g, 16, 18, 13, 'green')
  fillDisk(g, 16, 18, 12, 'white')
  fillDisk(g, 16, 18, 11, 'red')
  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < size; x++) g[y][x] = null
  }
  const seeds = [
    [10, 10], [10, 22], [14, 8], [14, 16], [14, 24],
    [18, 12], [18, 20], [22, 16], [24, 10], [24, 22],
  ]
  for (const [y, x] of seeds) {
    if (g[y] && g[y][x]) g[y][x] = 'black'
  }
  return {
    id: 'watermelon-32',
    name: '夏日西瓜',
    size,
    colors: [COLORS.darkGreen, COLORS.green, COLORS.white, COLORS.red, COLORS.black],
    grid: g,
  }
}

function makeBigHeartLevel() {
  const size = 32
  const g = emptyGrid(size)
  fillHeart(g, 16, 12, 15, 'red')
  fillHeart(g, 16, 12, 12, 'cheekPink')
  fillHeart(g, 16, 12, 7, 'pink')
  fillHeart(g, 16, 12, 3, 'white')
  return {
    id: 'big-heart-32',
    name: '心心相印',
    size,
    colors: [COLORS.red, COLORS.cheekPink, COLORS.pink, COLORS.white],
    grid: g,
  }
}

function makeSunLevel() {
  const size = 64
  const g = emptyGrid(size)
  fillStar(g, 32, 32, 30, 22, 12, 'yellow')
  fillDisk(g, 32, 32, 22, 'orange')
  fillDisk(g, 32, 32, 18, 'yellow')
  fillDisk(g, 26, 28, 2, 'black')
  fillDisk(g, 38, 28, 2, 'black')
  for (let deg = 30; deg <= 150; deg += 8) {
    const r = 8
    const rad = (deg * Math.PI) / 180
    const x = Math.round(32 - r * Math.cos(rad))
    const y = Math.round(34 + r * Math.sin(rad))
    fillDisk(g, x, y, 1, 'black')
  }
  return {
    id: 'sun-64',
    name: '笑脸太阳',
    size,
    colors: [COLORS.yellow, COLORS.orange, COLORS.black],
    grid: g,
  }
}

function makeRainbowLevel() {
  const size = 64
  const g = emptyGrid(size)
  const bands = [
    [30, 'red'], [26, 'orange'], [22, 'yellow'],
    [18, 'green'], [14, 'blue'], [10, 'purple'],
  ]
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - 32
      const dy = y - 44
      if (dy > 0) continue
      const d = Math.sqrt(dx * dx + dy * dy)
      for (let i = 0; i < bands.length; i++) {
        const [r, c] = bands[i]
        const prev = i === 0 ? 999 : bands[i - 1][0]
        const nextR = i === bands.length - 1 ? 6 : bands[i + 1][0]
        if (d <= r && d > nextR) {
          g[y][x] = c
          break
        }
        if (d <= r && d > prev) g[y][x] = c
      }
    }
  }
  fillDisk(g, 6, 46, 4, 'white')
  fillDisk(g, 10, 46, 5, 'white')
  fillDisk(g, 12, 42, 4, 'white')
  fillDisk(g, 54, 46, 5, 'white')
  fillDisk(g, 58, 46, 4, 'white')
  fillDisk(g, 52, 42, 4, 'white')
  return {
    id: 'rainbow-64',
    name: '雨后彩虹',
    size,
    colors: [
      COLORS.red, COLORS.orange, COLORS.yellow, COLORS.green,
      COLORS.blue, COLORS.purple, COLORS.white,
    ],
    grid: g,
  }
}

function makeMandalaLevel() {
  const size = 64
  const g = emptyGrid(size)
  const layers = [
    [30, 'purple'], [26, 'blue'], [22, 'sky'], [18, 'green'],
    [14, 'yellow'], [10, 'orange'], [6, 'red'], [3, 'white'],
  ]
  for (const [r, c] of layers) fillDisk(g, 32, 32, r, c)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const px = Math.round(32 + Math.cos(a) * 26)
    const py = Math.round(32 + Math.sin(a) * 26)
    fillDisk(g, px, py, 4, 'pink')
    fillDisk(g, px, py, 2, 'white')
  }
  return {
    id: 'mandala-64',
    name: '曼陀罗',
    size,
    colors: [
      COLORS.purple, COLORS.blue, COLORS.sky, COLORS.green,
      COLORS.yellow, COLORS.orange, COLORS.red, COLORS.white, COLORS.pink,
    ],
    grid: g,
  }
}

const LEVELS = [
  LEVEL_HEART,
  LEVEL_SMILEY,
  LEVEL_STAR,
  LEVEL_CHERRY,
  LEVEL_MUSHROOM,
  LEVEL_CLOUD,
  LEVEL_HOUSE,
  makeDonutLevel(),
  makeBigStarLevel(),
  makeWatermelonLevel(),
  makeBigHeartLevel(),
  makeSunLevel(),
  makeRainbowLevel(),
  makeMandalaLevel(),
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

module.exports = {
  COLORS,
  PALETTE,
  LEVELS,
  getLevelById,
  countCellsByColor,
}
