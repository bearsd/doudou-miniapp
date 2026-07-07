// images/levels/manifest.js —— 内置素材清单
//
// 每个条目告诉 photo 页：
//   src        小程序内的 PNG 路径（先自己往 images/levels/ 目录扔 PNG）
//   name       关卡名
//   category   'animal' | 'food' | 'sky' | 'abstract'
//   gridSize   建议网格大小（一般跟 PNG 原始像素一致，或 2:1 缩比）
//   snapToPalette  true 时把颜色吸附到内置 25 色板，false 时保留原色
//
// 目录内的 PNG 建议：透明底 / 每格一色 / 边长是网格数的整数倍。
// 例如 24×24 的关卡放一张 240×240 或 480×480 的 PNG 都行（10× 或 20× 的整数缩放）。

module.exports = [
  // 空清单：请把 PNG 放到 images/levels/ 后按下面注释格式追加
  // {
  //   src: '/images/levels/peach-20.png',
  //   name: '桃子',
  //   category: 'food',
  //   gridSize: 20,
  //   snapToPalette: true,
  // },
]
