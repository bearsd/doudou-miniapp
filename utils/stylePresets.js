// utils/stylePresets.js —— 创建图纸风格预设
//
// useAi=true：走通义万相图生图，再本地映射拼豆色号
// useAi=false：纯本地算法

const STYLE_PRESETS = [
  {
    key: 'crisp',
    name: '精致像素',
    desc: 'AI 精致清晰色块',
    tag: 'AI',
    useAi: true,
    imageMode: 'photo',
    maxColors: 24,
    removeBg: true,
    enhance: true,
    centerSubject: true,
    subjectRatio: 0.86,
    mergeSimilar: true,
    mergeThreshold: 28,
  },
  {
    key: 'anime',
    name: '动漫像素',
    desc: 'AI 日系动漫平涂',
    tag: 'AI',
    useAi: true,
    imageMode: 'photo',
    maxColors: 20,
    removeBg: true,
    enhance: true,
    centerSubject: true,
    subjectRatio: 0.88,
    mergeSimilar: true,
    mergeThreshold: 48,
  },
  {
    key: 'chibi',
    name: 'Q版像素',
    desc: 'AI 可爱Q版造型',
    tag: 'AI',
    useAi: true,
    imageMode: 'photo',
    maxColors: 12,
    removeBg: true,
    enhance: true,
    centerSubject: true,
    subjectRatio: 0.7,
    mergeSimilar: true,
    mergeThreshold: 52,
  },
  {
    key: 'stardew',
    name: '星露谷风',
    desc: 'AI 复古游戏像素',
    tag: 'AI',
    useAi: true,
    imageMode: 'photo',
    maxColors: 14,
    removeBg: true,
    enhance: false,
    centerSubject: true,
    subjectRatio: 0.8,
    mergeSimilar: true,
    mergeThreshold: 44,
  },
  {
    key: 'local',
    name: '本地快速',
    desc: '不耗额度，离线可用',
    tag: '免费',
    useAi: false,
    imageMode: 'photo',
    maxColors: 24,
    removeBg: true,
    enhance: true,
    centerSubject: true,
    subjectRatio: 0.88,
    mergeSimilar: true,
    mergeThreshold: 28,
  },
  {
    key: 'pixel',
    name: '像素直采',
    desc: '已有像素画 1:1 取色',
    tag: '免费',
    useAi: false,
    imageMode: 'pixel',
    maxColors: 24,
    removeBg: false,
    enhance: false,
    centerSubject: false,
    subjectRatio: 0.76,
    mergeSimilar: false,
    mergeThreshold: 40,
  },
]

function getStyleByKey(key) {
  return STYLE_PRESETS.find((s) => s.key === key) || STYLE_PRESETS[0]
}

function applyStyleToPageData(styleKey, currentSize) {
  const s = getStyleByKey(styleKey)
  return {
    styleKey: s.key,
    imageMode: s.imageMode,
    maxColors: s.maxColors,
    removeBg: s.removeBg,
    enhance: s.enhance,
    size: currentSize || 64,
    styleName: s.name,
    styleUseAi: !!s.useAi,
  }
}

function buildPixelizeOpts(styleKey, size, overrides) {
  const s = getStyleByKey(styleKey)
  const o = overrides || {}
  return {
    size: o.size != null ? o.size : size,
    maxColors: o.maxColors != null ? o.maxColors : s.maxColors,
    removeBackground: o.removeBg != null ? o.removeBg : s.removeBg,
    enhance: o.enhance != null ? o.enhance : s.enhance,
    centerSubject: s.centerSubject,
    subjectRatio: s.subjectRatio,
    mergeSimilar: s.mergeSimilar,
    mergeThreshold: s.mergeThreshold,
  }
}

module.exports = {
  STYLE_PRESETS,
  getStyleByKey,
  applyStyleToPageData,
  buildPixelizeOpts,
}
