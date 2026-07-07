# 拼豆大师 Pro · 微信小程序版

## 结构

```
doudou-miniapp/
├── app.js / app.json / app.wxss    // 全局
├── project.config.json / sitemap.json
├── core/                            // 纯 JS 算法层（无 IO 依赖，可与 RN 版共享）
│   ├── level.js                    // 22 色调色板 + 14 个内置关卡
│   ├── board.js                    // floodFill / mirrorTargets / emptyFilled
│   ├── pixelize.js                 // K-means + 感知距离 + 调色板映射
│   ├── repair.js                   // 修复模式打乱棋盘
│   └── index.js                    // 汇总导出
├── utils/
│   └── thumbnail.js                // canvas 关卡缩略图绘制
└── pages/
    ├── home/                        // 首页 4 入口
    ├── levels/                      // 关卡库（三档难度 + canvas 缩略图）
    ├── game/                        // 主玩法（TODO）
    ├── photo/                       // 照片转拼豆（TODO）
    ├── gallery/                     // 我的作品（TODO）
    └── repair/                      // 修复模式（TODO）
```

## 运行

用微信开发者工具打开本目录即可。

`project.config.json` 里 `appid` 是 `touristappid`（游客模式），如果要真机预览请改成你自己的 AppID。

## 性能设计要点

1. **关卡缩略图走 canvas type=2d**，不用 view 堆格子；一张卡片 1 个节点，64×64 关卡也就画 576 个色块，一次绘制永不重画。
2. **关卡列表按难度懒加载画**：切到没画过的档才画那批。
3. **主玩法（下一批做）**：分层 canvas（静态目标层 + 已填豆子层 + 动画层），点填一格只重画对应格。

## 从 RN 版共享的算法

`core/` 目录完全独立、无原生依赖，来源：
- `level.js` ← `doudou-app/src/game/level.ts`
- `board.js` ← 从 `GameScreen.tsx` 里的 `floodFillCells` / `mirrorTargets` 抽出
- `pixelize.js` ← `doudou-app/src/lib/pixelize.ts`（只保留算法层，IO 层由调用方喂 RGBA）
- `repair.js` ← `doudou-app/src/lib/repair.ts`

将来 RN 版也可以 `import from './core'` 来去重。
