// core/level.js —— 关卡数据 + 几何构造器（萌系版）
// 完全重画：每张图都是手绘 ASCII 网格，或手工调过的几何组合。

function parseGrid(raw, charMap) {
  return raw.map((row) => [...row].map((ch) => charMap[ch] || null))
}

// 萌系色板（比之前柔和，更奶油化）
const COLORS = {
  // 粉色系
  pink:      { key: 'pink',      hex: '#FFB4CE', name: '樱花粉', code: 'P12', finish: 'matte' },
  cheekPink: { key: 'cheekPink', hex: '#FF89B0', name: '腮红',   code: 'P14', finish: 'matte' },
  hotPink:   { key: 'hotPink',   hex: '#FF5D96', name: '热粉',   code: 'P15', finish: 'glossy' },
  salmon:    { key: 'salmon',    hex: '#FF9E85', name: '珊瑚粉', code: 'P13', finish: 'matte' },

  // 红色系
  red:       { key: 'red',       hex: '#F26B7E', name: '莓果红', code: 'P07', finish: 'glossy' },
  darkRed:   { key: 'darkRed',   hex: '#C63F5A', name: '暗玫红', code: 'P08', finish: 'matte' },

  // 橙黄
  orange:    { key: 'orange',    hex: '#FFA870', name: '蜜桃橙', code: 'P26', finish: 'glossy' },
  yellow:    { key: 'yellow',    hex: '#FFD86E', name: '奶油黄', code: 'P22', finish: 'glossy' },
  cream:     { key: 'cream',     hex: '#FFE9C4', name: '奶油',   code: 'P05', finish: 'matte' },
  beige:     { key: 'beige',     hex: '#F4DDBF', name: '米色',   code: 'P03', finish: 'matte' },
  tan:       { key: 'tan',       hex: '#D4A574', name: '驼色',   code: 'P04', finish: 'matte' },

  // 绿色
  green:     { key: 'green',     hex: '#87D19F', name: '薄荷绿', code: 'P33', finish: 'matte' },
  darkGreen: { key: 'darkGreen', hex: '#4A9E6A', name: '深绿',   code: 'P34', finish: 'matte' },
  mint:      { key: 'mint',      hex: '#B8ECD8', name: '淡薄荷', code: 'P35', finish: 'matte' },

  // 蓝色
  blue:      { key: 'blue',      hex: '#7EC4E8', name: '天蓝',   code: 'P41', finish: 'glossy' },
  sky:       { key: 'sky',       hex: '#C8E6F5', name: '晴空',   code: 'P42', finish: 'glossy' },
  darkBlue:  { key: 'darkBlue',  hex: '#4A82C4', name: '深蓝',   code: 'P44', finish: 'matte' },
  teal:      { key: 'teal',      hex: '#6BCFD4', name: '青绿',   code: 'P43', finish: 'glossy' },

  // 紫色
  purple:    { key: 'purple',    hex: '#B598E0', name: '薰衣草', code: 'P61', finish: 'matte' },
  lavender:  { key: 'lavender',  hex: '#D8C4F0', name: '淡紫',   code: 'P62', finish: 'matte' },
  darkPurple:{ key: 'darkPurple',hex: '#8B6BB8', name: '紫罗兰', code: 'P63', finish: 'matte' },

  // 中性
  white:     { key: 'white',     hex: '#FFFEF8', name: '奶白',   code: 'P01', finish: 'matte' },
  black:     { key: 'black',     hex: '#3D2E4A', name: '墨紫',   code: 'P99', finish: 'matte' },
  brown:     { key: 'brown',     hex: '#8B5E3C', name: '木棕',   code: 'P54', finish: 'matte' },
  darkBrown: { key: 'darkBrown', hex: '#5C3E28', name: '深棕',   code: 'P55', finish: 'matte' },
  lightGray: { key: 'lightGray', hex: '#E5E1EA', name: '浅灰',   code: 'P71', finish: 'matte' },
  midGray:   { key: 'midGray',   hex: '#A0A0B0', name: '中灰',   code: 'P72', finish: 'matte' },
  darkGray:  { key: 'darkGray',  hex: '#5C5570', name: '深灰',   code: 'P73', finish: 'matte' },
}

const PALETTE = Object.values(COLORS)

// ==================================================================
// 分类元数据：每关标注 category，便于关卡列表按主题分组
// ==================================================================

// ---------------- 动物类 16×16 ----------------

// 小猫（橙色 tabby，趴姿）
const KITTY_RAW = [
  '................',
  '................',
  '..YY........YY..',
  '.YYY........YYY.',
  '.YYYYYYYYYYYYYY.',
  '.YYYYYYYYYYYYYY.',
  '.YOOYYYYYYYYOOY.',
  '.YOWOYYPPPPYOWOY',
  '.YYYYYYPWWPYYYYY',
  '..YYYYYPPPYYYYY.',
  '..YYYYYYYYYYY...',
  '..YYYWYYYWYYY...',
  '...YYYYYYYYYY...',
  '....YYYYYYYY....',
  '......YYYY......',
  '................',
]
const LEVEL_KITTY = {
  id: 'kitty-16',
  name: '橘猫',
  category: 'animal',
  size: 16,
  colors: [COLORS.yellow, COLORS.orange, COLORS.pink, COLORS.white],
  grid: parseGrid(KITTY_RAW, {
    '.': null, Y: 'yellow', O: 'orange', P: 'pink', W: 'white',
  }),
}

// 小狗（棕色柴犬）
const PUPPY_RAW = [
  '................',
  '.....BBBBBB.....',
  '....BBBBBBBB....',
  '...BCCBBBBCCB...',
  '...BCWCBBCWCB...',
  '...BBBBBBBBBB...',
  '...BBRRBBRRBB...',  // 眼
  '...BBBBBBBBBB...',
  '....BBBRRBBB....',  // 鼻
  '.....BBWWBB.....',
  '......BBBB......',
  '................',
  '................',
  '................',
  '................',
  '................',
]
const LEVEL_PUPPY = {
  id: 'puppy-16',
  name: '柴犬头',
  category: 'animal',
  size: 16,
  colors: [COLORS.tan, COLORS.cream, COLORS.white, COLORS.black],
  grid: parseGrid(PUPPY_RAW, {
    '.': null, B: 'tan', C: 'cream', W: 'white', R: 'black',
  }),
}

// 企鹅
const PENGUIN_RAW = [
  '................',
  '.....KKKKKK.....',
  '....KKKKKKKK....',
  '....KKWKKWKK....',   // 眼白
  '....KKPKKPKK....',   // 瞳
  '....KKKYYKKK....',   // 嘴
  '...KKWWWWWWKK...',   // 肚
  '...KWWWWWWWWK...',
  '..KWWWWWWWWWWK..',
  '..KWWWWWWWWWWK..',
  '..KWWWWWWWWWWK..',
  '..KWWWWWWWWWWK..',
  '..KKWWWWWWWWKK..',
  '...KKKKKKKKKK...',
  '..YYY......YYY..',
  '................',
]
const LEVEL_PENGUIN = {
  id: 'penguin-16',
  name: '小企鹅',
  category: 'animal',
  size: 16,
  colors: [COLORS.black, COLORS.white, COLORS.yellow, COLORS.pink],
  grid: parseGrid(PENGUIN_RAW, {
    '.': null, K: 'black', W: 'white', Y: 'yellow', P: 'pink',
  }),
}

// 熊猫
const PANDA_RAW = [
  '................',
  '..KK........KK..',
  '.KKKK......KKKK.',
  '.KKKKWWWWWWKKKK.',
  '.KKWWWWWWWWWWKK.',
  '.WWWWKWWWWKWWWW.',   // 眼圈
  '.WWWKWWWWWKWWWW.',
  '.WWWKKWWWKKWWWW.',
  '.WWWWWKKKWWWWWW.',   // 鼻
  '.WWWWWKKWWWWWWW.',
  '.WWWWWWWWWWWWWW.',
  '..WWWWWWWWWWWW..',
  '...WWWWWWWWWW...',
  '.....WWWWWW.....',
  '................',
  '................',
]
const LEVEL_PANDA = {
  id: 'panda-16',
  name: '熊猫头',
  category: 'animal',
  size: 16,
  colors: [COLORS.black, COLORS.white],
  grid: parseGrid(PANDA_RAW, { '.': null, K: 'black', W: 'white' }),
}

// 青蛙
const FROG_RAW = [
  '................',
  '................',
  '...GG......GG...',
  '..GWWG....GWWG..',
  '..GKWG....GKWG..',   // 大眼睛
  '.GGGGGGGGGGGGGG.',
  '.GGGGGGGGGGGGGG.',
  '.GGGGRRGGRRGGGG.',   // 腮红
  '.GGGGGGGGGGGGGG.',
  '..GGGGKKKKGGGG..',   // 嘴
  '...GGGGGGGGGG...',
  '....GGGGGGGG....',
  '................',
  '................',
  '................',
  '................',
]
const LEVEL_FROG = {
  id: 'frog-16',
  name: '青蛙',
  category: 'animal',
  size: 16,
  colors: [COLORS.green, COLORS.white, COLORS.black, COLORS.pink],
  grid: parseGrid(FROG_RAW, {
    '.': null, G: 'green', W: 'white', K: 'black', R: 'pink',
  }),
}

// 小鸡
const CHICK_RAW = [
  '................',
  '................',
  '.....YYYYYY.....',
  '....YYYYYYYY....',
  '...YYKYYYYKYY...',   // 眼
  '...YYYYOOYYYY...',   // 嘴
  '...YYYYOOYYYY...',
  '...YYYYYYYYYY...',
  '..YYYYYYYYYYYY..',
  '..YYYYYYYYYYYY..',
  '..YYYYYYYYYYYY..',
  '...YYYYYYYYYY...',
  '....YYYYYYYY....',
  '.....OO..OO.....',   // 脚
  '................',
  '................',
]
const LEVEL_CHICK = {
  id: 'chick-16',
  name: '小鸡',
  category: 'animal',
  size: 16,
  colors: [COLORS.yellow, COLORS.orange, COLORS.black],
  grid: parseGrid(CHICK_RAW, {
    '.': null, Y: 'yellow', O: 'orange', K: 'black',
  }),
}

// 兔子头
const BUNNY_RAW = [
  '................',
  '...WW......WW...',   // 长耳
  '..WPWW....WWPW..',
  '..WPWW....WWPW..',
  '..WPWW....WWPW..',
  '...WWWWWWWWWW...',
  '..WWWWWWWWWWWW..',
  '..WKWWWWWWWWKW..',   // 眼
  '..WWWWWPPWWWWW..',
  '..WWWWWPPWWWWW..',   // 鼻粉
  '..WWWWWKKWWWWW..',
  '...WWWWWWWWWW...',
  '....WWWWWWWW....',
  '................',
  '................',
  '................',
]
const LEVEL_BUNNY = {
  id: 'bunny-16',
  name: '小兔子',
  category: 'animal',
  size: 16,
  colors: [COLORS.white, COLORS.pink, COLORS.black],
  grid: parseGrid(BUNNY_RAW, {
    '.': null, W: 'white', P: 'pink', K: 'black',
  }),
}

// 恐龙宝宝
const DINO_RAW = [
  '................',
  '.....GGGG.......',
  '....GGGGGG......',
  '....GGWGGG......',   // 眼白
  '....GGKGGGGGG...',   // 瞳
  '..GGGGGGGGGGGGG.',
  '.GGGGGGGGGGGGGGG',
  '.GGGGGGGGGGGGGG.',
  '.GGGGGGGGGGGGG..',
  '..GGGGGGGGGG....',
  '..GG..GG..GG....',   // 脚
  '................',
  '................',
  '................',
  '................',
  '................',
]
const LEVEL_DINO = {
  id: 'dino-16',
  name: '恐龙',
  category: 'animal',
  size: 16,
  colors: [COLORS.green, COLORS.white, COLORS.black],
  grid: parseGrid(DINO_RAW, {
    '.': null, G: 'green', W: 'white', K: 'black',
  }),
}

// ---------------- 食物类 16×16 ----------------

// 草莓
const STRAWBERRY_RAW = [
  '................',
  '......GGGG......',
  '.....GGGGGG.....',
  '....GG....GG....',
  '.....RRRRRR.....',
  '....RRWRRWRR....',   // 籽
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

// 冰淇淋
const ICECREAM_RAW = [
  '................',
  '.....PPPPPP.....',
  '....PPPPPPPP....',   // 粉球
  '....PPCCCCPP....',
  '...WWWWWWWWWW...',   // 白球
  '...WWWWWWWWWW...',
  '...WWWWWWWWWW...',
  '....YYYYYYYY....',   // 蛋筒
  '.....YYYYYY.....',
  '.....YXXXXY.....',   // 网格
  '.....YXXXXY.....',
  '......YXXY......',
  '......YXXY......',
  '.......YY.......',
  '................',
  '................',
]
const LEVEL_ICECREAM = {
  id: 'icecream-16',
  name: '冰淇淋',
  category: 'food',
  size: 16,
  colors: [COLORS.pink, COLORS.cream, COLORS.white, COLORS.yellow, COLORS.brown],
  grid: parseGrid(ICECREAM_RAW, {
    '.': null, P: 'pink', C: 'cream', W: 'white', Y: 'yellow', X: 'brown',
  }),
}

// 蛋糕
const CAKE_RAW = [
  '................',
  '.......R........',   // 蜡烛
  '.......R........',
  '......YYY.......',
  '..WWWWWWWWWWWW..',   // 奶油
  '..PPPPPPPPPPPP..',
  '..PPPPPPPPPPPP..',
  '..RRRRRRRRRRRR..',   // 蛋糕体上
  '..CCCCCCCCCCCC..',
  '..CCCCCCCCCCCC..',
  '..CCCCCCCCCCCC..',
  '..RRRRRRRRRRRR..',
  '..CCCCCCCCCCCC..',
  '..CCCCCCCCCCCC..',
  '..CCCCCCCCCCCC..',
  '................',
]
const LEVEL_CAKE = {
  id: 'cake-16',
  name: '生日蛋糕',
  category: 'food',
  size: 16,
  colors: [COLORS.red, COLORS.yellow, COLORS.white, COLORS.pink, COLORS.cream],
  grid: parseGrid(CAKE_RAW, {
    '.': null, R: 'red', Y: 'yellow', W: 'white', P: 'pink', C: 'cream',
  }),
}

// 汉堡
const BURGER_RAW = [
  '................',
  '.....YYYYYY.....',   // 上层面包
  '....YYWYWYWY....',
  '....YYYYYYYY....',
  '...GGGGGGGGGG...',   // 生菜
  '...RRRRRRRRRR...',   // 牛肉
  '...RRRRRRRRRR...',
  '...CCCCCCCCCC...',   // 奶酪
  '....YYYYYYYY....',   // 下层面包
  '.....YYYYYY.....',
  '................',
  '................',
  '................',
  '................',
  '................',
  '................',
]
const LEVEL_BURGER = {
  id: 'burger-16',
  name: '汉堡',
  category: 'food',
  size: 16,
  colors: [COLORS.yellow, COLORS.white, COLORS.green, COLORS.red, COLORS.cream],
  grid: parseGrid(BURGER_RAW, {
    '.': null, Y: 'yellow', W: 'white', G: 'green', R: 'red', C: 'cream',
  }),
}

// 甜甜圈
const DONUT_RAW = [
  '................',
  '................',
  '....PPPPPPPP....',
  '...PPRPYPPBPP...',   // 糖粒
  '..PPPPPPPPPPPP..',
  '..PPCCCCCCCCPP..',
  '.GPPCCCCCCCCPPY.',
  '.PYPCCCCCCCCPPP.',   // 洞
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

// 西瓜
const WATERMELON_RAW = [
  '................',
  '................',
  '.....GGGGGGG....',
  '...GGGGGGGGGGG..',
  '..GWWWWWWWWWWWG.',
  '.GWWRRRRRRRRWWG.',
  '.GWRRRRKRRRRRWG.',   // 籽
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

// ---------------- 天空类 16×16 ----------------

// 太阳
const SUN_RAW = [
  '................',
  '.......Y........',
  '..Y....Y....Y...',
  '...Y.......Y....',
  '.....YYYYYY.....',
  '....YOOOOOOY....',
  '..YYOOKKKKOOYY..',   // 眼睛
  '..YYOOKKKKOOYY..',
  'Y...OOOPPOOO....Y',   // 腮红
  '..YYOOOOOOOOYY..',
  '....YOOKKKOOY...',   // 微笑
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
  '...WWWWWWWKK....',   // 眼合上笑脸
  '...WWWWWWWKK....',
  '..WWWWWWWWWWW...',
  '..WWWWWWWWWKKK..',   // 弯嘴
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
  '..WWWPPWWWWPPWW.',   // 腮红
  '...WWWWWWWWWW...',
  '................',
  '..S.S..S..S.S...',   // 雨滴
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

// 流星
const STAR_RAW = [
  '................',
  '................',
  '.......YY.......',
  '......YYYY......',
  '.YYYYYYYYYYYYY..',
  '..YYYOOOOOOYYY..',
  '...YYOOOOOOYY...',
  '....YYYOOYYY....',
  '...YYYYYYYYYY...',
  '..YYYYYYYYYYYY..',
  '.YYYYYYYYYYYYY..',
  '..YYYYYYYYYYY...',
  '...YYYYYYYYYY...',
  '.....YY..YY.....',
  '................',
  '................',
]
const LEVEL_STAR = {
  id: 'star-16',
  name: '闪耀之星',
  category: 'sky',
  size: 16,
  colors: [COLORS.yellow, COLORS.orange],
  grid: parseGrid(STAR_RAW, { '.': null, Y: 'yellow', O: 'orange' }),
}

// ---------------- 抽象/几何类 16×16 ----------------

// 爱心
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
  category: 'abstract',
  size: 16,
  colors: [COLORS.red, COLORS.pink, COLORS.white],
  grid: parseGrid(HEART_RAW, {
    '.': null, R: 'red', P: 'pink', W: 'white',
  }),
}

// 花朵
const FLOWER_RAW = [
  '................',
  '................',
  '......PPPP......',
  '.....PPPPPP.....',
  '...PPPPYYPPPP...',   // 花瓣
  '..PPPPYYYYPPPP..',
  '..PPPYYWWYYPPP..',
  '..PPPYYWWYYPPP..',
  '..PPPPYYYYPPPP..',
  '...PPPPYYPPPP...',
  '.....PPPPPP.....',
  '......PPPP......',
  '......GGGG......',   // 茎
  '.....GGGGGG.....',
  '....GG....GG....',
  '................',
]
const LEVEL_FLOWER = {
  id: 'flower-16',
  name: '小花朵',
  category: 'abstract',
  size: 16,
  colors: [COLORS.pink, COLORS.yellow, COLORS.white, COLORS.green],
  grid: parseGrid(FLOWER_RAW, {
    '.': null, P: 'pink', Y: 'yellow', W: 'white', G: 'green',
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
  '.WWW.......WWW..',   // 云朵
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

// 笑脸
const SMILEY_RAW = [
  '................',
  '................',
  '.....YYYYYY.....',
  '...YYYYYYYYYY...',
  '..YYYYYYYYYYYY..',
  '.YYKKYYYYYYKKYY.',   // 眼睛
  '.YYKKYYYYYYKKYY.',
  '.YYYYYYYYYYYYYY.',
  '.YYPPYYYYYYPPYY.',   // 腮红
  '.YYYYKKKKKKYYYY.',   // 笑嘴
  '..YYYYKKKKYYYY..',
  '..YYYYYYYYYYYY..',
  '...YYYYYYYYYY...',
  '.....YYYYYY.....',
  '................',
  '................',
]
const LEVEL_SMILEY = {
  id: 'smiley-16',
  name: '大笑脸',
  category: 'abstract',
  size: 16,
  colors: [COLORS.yellow, COLORS.black, COLORS.pink],
  grid: parseGrid(SMILEY_RAW, {
    '.': null, Y: 'yellow', K: 'black', P: 'pink',
  }),
}

// ==================================================================
// 中/大型关卡（32×32 / 48×48 / 64×64）—— 手工调过的几何构造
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

// ---- 32×32 大爱心（层次色，粉→红→白）----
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

// ---- 32×32 大花朵（8 瓣，中心黄）----
function makeBigFlowerLevel() {
  const size = 32
  const g = emptyGrid(size)
  const cx = 16, cy = 16
  // 8 瓣花
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const px = Math.round(cx + Math.cos(a) * 9)
    const py = Math.round(cy + Math.sin(a) * 9)
    fillDisk(g, px, py, 5, 'pink')
    fillDisk(g, px, py, 3, 'cheekPink')
  }
  // 中心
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

// ---- 32×32 水母 ----
function makeJellyfishLevel() {
  const size = 32
  const g = emptyGrid(size)
  // 顶部半圆帽
  for (let y = 6; y < 18; y++) {
    for (let x = 6; x < 26; x++) {
      const dx = x - 16, dy = y - 16
      if (dx * dx + dy * dy <= 100 && y < 18) g[y][x] = 'lavender'
    }
  }
  // 帽子高光
  for (let y = 8; y < 12; y++) {
    for (let x = 10; x < 20; x++) {
      const dx = x - 16, dy = y - 16
      if (dx * dx + dy * dy <= 30) g[y][x] = 'purple'
    }
  }
  // 眼睛
  g[13][12] = 'white'; g[13][13] = 'white'
  g[13][19] = 'white'; g[13][20] = 'white'
  g[14][13] = 'black'; g[14][20] = 'black'
  // 腮红
  g[15][10] = 'pink'; g[15][22] = 'pink'
  // 触手（5 条波浪）
  const tentX = [8, 12, 16, 20, 24]
  for (const tx of tentX) {
    for (let y = 18; y < 30; y++) {
      const wave = Math.round(Math.sin((y - 18) * 0.9) * 1.2)
      const xx = tx + wave
      if (xx >= 0 && xx < size) g[y][xx] = 'lavender'
      if (xx + 1 < size) g[y][xx + 1] = 'lavender'
    }
  }
  return {
    id: 'jellyfish-32',
    name: '小水母',
    category: 'animal',
    size,
    colors: [COLORS.lavender, COLORS.purple, COLORS.white, COLORS.black, COLORS.pink],
    grid: g,
  }
}

// ---- 32×32 独角兽头 ----
function makeUnicornLevel() {
  const size = 32
  const g = emptyGrid(size)
  // 头（白色椭圆）
  for (let y = 8; y < 26; y++) {
    for (let x = 4; x < 28; x++) {
      const dx = (x - 16) / 12
      const dy = (y - 17) / 9
      if (dx * dx + dy * dy <= 1) g[y][x] = 'white'
    }
  }
  // 头顶飘逸鬃毛（粉紫）
  const maneStripes = [
    [4, 8, 'pink'], [4, 9, 'pink'], [3, 10, 'purple'],
    [2, 11, 'purple'], [2, 12, 'blue'], [1, 13, 'blue'],
    [2, 14, 'teal'], [3, 15, 'teal'],
  ]
  for (const [y, x, c] of maneStripes) {
    if (g[y] && g[y][x] !== undefined) g[y][x] = c
    if (g[y] && g[y][x + 1] !== undefined && g[y][x + 1] === 'white') g[y][x + 1] = c
  }
  // 独角（金色三角）
  for (let d = 0; d < 5; d++) {
    for (let x = 15 - d; x <= 16 + d; x++) {
      const y = 8 - d
      if (y >= 0 && x >= 0 && x < size) g[y][x] = 'yellow'
    }
  }
  // 眼睛
  g[15][11] = 'black'; g[15][12] = 'black'
  g[15][19] = 'black'; g[15][20] = 'black'
  g[14][12] = 'white'; g[14][19] = 'white'
  // 腮红
  g[18][8] = 'pink'; g[18][9] = 'pink'
  g[18][22] = 'pink'; g[18][23] = 'pink'
  // 微笑
  g[20][14] = 'black'; g[20][15] = 'black'
  g[20][16] = 'black'; g[20][17] = 'black'
  g[19][13] = 'black'; g[19][18] = 'black'
  return {
    id: 'unicorn-32',
    name: '独角兽',
    category: 'animal',
    size,
    colors: [COLORS.white, COLORS.pink, COLORS.purple, COLORS.blue, COLORS.teal, COLORS.yellow, COLORS.black],
    grid: g,
  }
}

// ---- 32×32 大草莓 ----
function makeBigStrawberryLevel() {
  const size = 32
  const g = emptyGrid(size)
  // 蒂
  for (let y = 3; y < 8; y++) {
    for (let x = 12; x < 20; x++) {
      const dx = x - 16, dy = y - 5
      if (Math.abs(dx) + Math.abs(dy) <= 5) g[y][x] = 'darkGreen'
    }
  }
  // 主体（水滴形）
  for (let y = 7; y < 30; y++) {
    for (let x = 4; x < 28; x++) {
      const dx = (x - 16) / 11
      const dy = (y - 15) / 13
      const d = dx * dx + dy * dy
      if (d <= 1 && y >= 7) g[y][x] = 'red'
    }
  }
  // 底部尖
  for (let y = 26; y < 30; y++) {
    for (let x = 14; x < 18; x++) {
      const dx = x - 16
      const spread = 4 - (y - 26)
      if (Math.abs(dx) <= spread) g[y][x] = 'red'
    }
  }
  // 籽（白点）
  const seeds = [
    [10, 12], [11, 18], [13, 14], [13, 20], [15, 10], [15, 16], [15, 22],
    [17, 12], [17, 18], [19, 14], [19, 20], [21, 12], [21, 18], [23, 15],
  ]
  for (const [y, x] of seeds) {
    if (g[y] && g[y][x] === 'red') g[y][x] = 'white'
  }
  return {
    id: 'big-strawberry-32',
    name: '大草莓',
    category: 'food',
    size,
    colors: [COLORS.red, COLORS.darkGreen, COLORS.white],
    grid: g,
  }
}

// ---- 64×64 星空（只画月亮 + 山峰 + 星星，不铺满背景，让 board 底色透出来）----
function makeStarrySkyLevel() {
  const size = 64
  const g = emptyGrid(size)
  // 山峰轮廓（只画山，不铺整个下半部）
  const peaks = [[12, 40, 8], [32, 34, 12], [50, 42, 7]]
  for (const [cx, top, w] of peaks) {
    for (let d = 0; d <= w; d++) {
      const y = top + d
      for (let x = cx - w + d; x <= cx + w - d; x++) {
        if (y >= 0 && y < size && x >= 0 && x < size) g[y][x] = 'darkPurple'
      }
    }
  }
  // 底部一条水平线连接三座山
  for (let x = 0; x < size; x++) {
    for (let y = 55; y < size; y++) g[y][x] = 'darkBlue'
  }
  // 大月亮
  fillDisk(g, 48, 12, 6, 'cream')
  fillDisk(g, 46, 11, 2, 'white')
  // 星星（十字光芒）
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

// ---- 64×64 海底世界（不铺满水，只画核心元素）----
function makeOceanLevel() {
  const size = 64
  const g = emptyGrid(size)
  // 顶部浪线（波浪形海面）
  for (let x = 0; x < size; x++) {
    const wave = 6 + Math.round(Math.sin(x * 0.35) * 2)
    for (let y = 0; y < wave; y++) g[y][x] = 'sky'
    g[wave][x] = 'blue'
    if (wave + 1 < size) g[wave + 1][x] = 'blue'
  }
  // 沙底
  for (let y = 56; y < size; y++) {
    for (let x = 0; x < size; x++) g[y][x] = 'beige'
  }
  // 三条鱼
  const fishes = [
    [16, 22, 'orange'], [40, 32, 'yellow'], [24, 44, 'pink'],
  ]
  for (const [cx, cy, c] of fishes) {
    fillDisk(g, cx, cy, 3, c)
    if (g[cy] && g[cy][cx + 4] !== undefined) g[cy][cx + 4] = c
    if (g[cy - 1] && g[cy - 1][cx + 5] !== undefined) g[cy - 1][cx + 5] = c
    if (g[cy + 1] && g[cy + 1][cx + 5] !== undefined) g[cy + 1][cx + 5] = c
    if (g[cy - 1] && g[cy - 1][cx - 1] !== undefined) g[cy - 1][cx - 1] = 'black'
  }
  // 海草
  for (let y = 45; y < 56; y++) {
    const wave = Math.round(Math.sin((y - 45) * 0.6) * 1)
    g[y][8 + wave] = 'green'
    g[y][9 + wave] = 'green'
    g[y][50 + wave] = 'darkGreen'
    g[y][51 + wave] = 'darkGreen'
  }
  // 气泡
  const bubbles = [[10, 8], [12, 12], [11, 16], [52, 10], [54, 14]]
  for (const [x, y] of bubbles) {
    if (g[y] && g[y][x] !== undefined) g[y][x] = 'white'
    if (g[y] && g[y][x + 1] !== undefined) g[y][x + 1] = 'white'
  }
  return {
    id: 'ocean-64',
    name: '海底世界',
    category: 'animal',
    size,
    colors: [COLORS.sky, COLORS.blue, COLORS.beige, COLORS.orange, COLORS.yellow, COLORS.pink, COLORS.black, COLORS.green, COLORS.darkGreen, COLORS.white],
    grid: g,
  }
}

// ==================================================================
// 汇总
// ==================================================================

const LEVELS = [
  // 动物 —— 8 个 16×16
  LEVEL_KITTY, LEVEL_PUPPY, LEVEL_BUNNY, LEVEL_PANDA,
  LEVEL_PENGUIN, LEVEL_FROG, LEVEL_CHICK, LEVEL_DINO,
  // 食物 —— 6 个 16×16
  LEVEL_STRAWBERRY, LEVEL_ICECREAM, LEVEL_CAKE, LEVEL_BURGER,
  LEVEL_DONUT, LEVEL_WATERMELON,
  // 天空 —— 3 个 16×16
  LEVEL_SUN, LEVEL_MOON, LEVEL_CLOUD, LEVEL_STAR,
  // 抽象 —— 4 个 16×16
  LEVEL_HEART, LEVEL_FLOWER, LEVEL_RAINBOW, LEVEL_SMILEY,
  // 中型 32×32
  makeBigHeartLevel(),
  makeBigFlowerLevel(),
  makeJellyfishLevel(),
  makeUnicornLevel(),
  makeBigStrawberryLevel(),
  // 大型 64×64
  makeStarrySkyLevel(),
  makeOceanLevel(),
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
  LEVELS,
  CATEGORIES,
  getLevelById,
  countCellsByColor,
}
