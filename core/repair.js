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

// 构造一个"错位"的棋盘：所有本该有豆子的格子上都放一颗豆子，但豆子颜色跟目标颜色
// 不同（尽可能构造 derangement）。如果整关只有一种颜色，就不做 derangement 保证。
function buildScrambledBoard(level) {
  const H = level.size
  const W = level.size
  const targets = level.grid.map((row) => row.slice())

  const positions = []
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      const t = targets[r][c]
      if (t) positions.push({ r, c, target: t })
    }
  }
  const colorList = positions.map((p) => p.target)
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
  for (let i = 0; i < positions.length; i++) {
    const { r, c } = positions[i]
    board[r][c].current = scrambled[i]
    if (scrambled[i] === board[r][c].target) board[r][c].locked = true
  }
  return board
}

// 构造初始状态：错位棋盘 + 挑几颗豆子进托盘（保证玩家一开始就有空格可放）
function buildScrambledState(level, traySize) {
  if (traySize === undefined) traySize = 3
  const board = buildScrambledBoard(level)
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
