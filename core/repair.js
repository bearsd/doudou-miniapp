// core/repair.js —— 修复模式：把一关的豆子打乱，玩家把它们移回原位

function shuffle(arr) {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = a[i]
    a[i] = a[j]
    a[j] = tmp
  }
  return a
}

// 构造一个"部分错位"的棋盘：从若干随机种子做 BFS 扩展，凑够 scrambleRatio
// 比例的连通区块，那些区块内的豆子被打乱；其他豆子留在原位并 locked=true。
// 这样错乱是"大块的连通区"而不是散点，视觉更清爽、玩家能一片片修。
function buildScrambledBoard(level, scrambleRatio) {
  const ratio = scrambleRatio == null ? 1.0 : Math.max(0.05, Math.min(1, scrambleRatio))
  const H = level.size
  const W = level.size
  const targets = level.grid.map((row) => row.slice())

  const positions = []
  const posIndex = {}   // 'r,c' → 索引
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      const t = targets[r][c]
      if (t) {
        posIndex[r + ',' + c] = positions.length
        positions.push({ r, c, target: t })
      }
    }
  }

  const totalCount = positions.length
  const scrambleCount = Math.max(2, Math.floor(totalCount * ratio))

  // 从随机种子 BFS 扩散 —— 4 邻域内所有目标格都可扩，形成连通区块
  const scrambleIdxSet = new Set()
  // 想要形成 2-3 个大区块，让整体不集中在一坨
  const clusters = ratio >= 0.6 ? 1 : (totalCount > 200 ? 3 : 2)
  const perCluster = Math.ceil(scrambleCount / clusters)

  // 全 100% 打乱走特快路径
  if (ratio >= 0.99) {
    for (let i = 0; i < positions.length; i++) scrambleIdxSet.add(i)
  } else {
    for (let k = 0; k < clusters && scrambleIdxSet.size < scrambleCount; k++) {
      // 找一个未被扩散过的随机种子
      const remaining = []
      for (let i = 0; i < positions.length; i++) {
        if (!scrambleIdxSet.has(i)) remaining.push(i)
      }
      if (remaining.length === 0) break
      const seedIdx = remaining[Math.floor(Math.random() * remaining.length)]
      const queue = [seedIdx]
      const visited = new Set([seedIdx])
      const targetSize = Math.min(perCluster, scrambleCount - scrambleIdxSet.size)
      let added = 0

      while (queue.length > 0 && added < targetSize) {
        // 从队列头部取（BFS），并随机穿插以避免正方形扩散
        const takeFront = Math.random() < 0.75
        const idx = takeFront ? queue.shift() : queue.pop()
        if (scrambleIdxSet.has(idx)) continue
        scrambleIdxSet.add(idx)
        added++

        const { r, c } = positions[idx]
        const nbrs = [
          [r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1],
          // 也加对角，形成的区块更圆润
          [r - 1, c - 1], [r - 1, c + 1], [r + 1, c - 1], [r + 1, c + 1],
        ]
        for (const [nr, nc] of nbrs) {
          const key = nr + ',' + nc
          const nIdx = posIndex[key]
          if (nIdx == null) continue
          if (visited.has(nIdx)) continue
          if (scrambleIdxSet.has(nIdx)) continue
          visited.add(nIdx)
          queue.push(nIdx)
        }
      }
    }
    // 边角料兜底：如果 BFS 没扩够（可能整块图形太小），再随机补几个
    while (scrambleIdxSet.size < scrambleCount) {
      const rand = Math.floor(Math.random() * positions.length)
      if (!scrambleIdxSet.has(rand)) scrambleIdxSet.add(rand)
    }
  }

  const scramblePositions = positions.filter((_, i) => scrambleIdxSet.has(i))
  const colorList = scramblePositions.map((p) => p.target)
  const uniqueColors = new Set(colorList)

  let scrambled = shuffle(colorList)
  if (uniqueColors.size > 1) {
    for (let attempt = 0; attempt < 40; attempt++) {
      let ok = true
      for (let i = 0; i < scrambled.length; i++) {
        if (scrambled[i] === colorList[i]) { ok = false; break }
      }
      if (ok) break
      scrambled = shuffle(colorList)
    }
    for (let i = 0; i < scrambled.length; i++) {
      if (scrambled[i] === colorList[i]) {
        for (let j = 0; j < scrambled.length; j++) {
          if (
            j !== i &&
            scrambled[j] !== colorList[j] &&
            scrambled[j] !== colorList[i] &&
            scrambled[i] !== colorList[j]
          ) {
            const tmp = scrambled[i]
            scrambled[i] = scrambled[j]
            scrambled[j] = tmp
            break
          }
        }
      }
    }
  }

  const board = []
  for (let r = 0; r < H; r++) {
    const row = []
    for (let c = 0; c < W; c++) {
      row.push({ target: targets[r][c], current: null, locked: false })
    }
    board.push(row)
  }
  // 未被选中打乱的格子：直接放正确色 + locked
  for (let i = 0; i < positions.length; i++) {
    if (!scrambleIdxSet.has(i)) {
      const { r, c, target } = positions[i]
      board[r][c].current = target
      board[r][c].locked = true
    }
  }
  // 被打乱的格子：放错位色
  for (let i = 0; i < scramblePositions.length; i++) {
    const { r, c } = scramblePositions[i]
    board[r][c].current = scrambled[i]
    if (scrambled[i] === board[r][c].target) board[r][c].locked = true
  }
  return board
}

// 构造初始状态：错位棋盘 + 挑几颗豆子进托盘（保证玩家一开始就有空格可放）
function buildScrambledState(level, traySize, scrambleRatio) {
  if (traySize === undefined) traySize = 3
  const board = buildScrambledBoard(level, scrambleRatio)
  const H = board.length
  const W = board[0] ? board[0].length : 0

  const movable = []
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      const cell = board[r][c]
      if (cell.target && cell.current && !cell.locked) {
        movable.push({ r, c })
      }
    }
  }
  const seeds = []
  for (let i = 0; i < traySize && movable.length > 0; i++) {
    const idx = Math.floor(Math.random() * movable.length)
    const picked = movable.splice(idx, 1)[0]
    const r = picked.r, c = picked.c
    const color = board[r][c].current
    board[r][c].current = null
    seeds.push({ colorKey: color, fromRow: r, fromCol: c })
  }
  return { board, traySeeds: seeds }
}

function countLocked(board) {
  let n = 0
  for (const row of board) for (const cell of row) if (cell.locked) n++
  return n
}

function totalTargets(board) {
  let n = 0
  for (const row of board) for (const cell of row) if (cell.target) n++
  return n
}

module.exports = {
  buildScrambledBoard,
  buildScrambledState,
  countLocked,
  totalTargets,
}
