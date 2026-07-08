// utils/boardCoords.js —— 棋盘视口坐标换算（缩放/平移后的触摸 → 棋盘格坐标）

// 读取触摸点的屏幕坐标（用于计算两指距离/中点，跟 rect 无关）
function getTouchClientXY(touch) {
  const clientX = touch.clientX != null ? touch.clientX : touch.pageX
  const clientY = touch.clientY != null ? touch.clientY : touch.pageY
  if (clientX == null || clientY == null) return null
  return { clientX, clientY }
}

// 拿触摸点相对绑定元素的坐标。
// 微信小程序：view 的 bindtouchstart/move 里 touch.x/y 就是相对该 view，不用查 rect。
// 优先用 touch.x/y；缺失时才 fall back 到 clientX - rect.left。
function touchViewportXY(touch, rect) {
  if (touch.x != null && touch.y != null) {
    return { vx: touch.x, vy: touch.y }
  }
  if (!rect) return null
  const client = getTouchClientXY(touch)
  if (!client) return null
  return {
    vx: client.clientX - rect.left,
    vy: client.clientY - rect.top,
  }
}

// 视口坐标 → 棋盘逻辑坐标（translate + scale 的逆变换）
function viewportToBoard(vx, vy, scale, tx, ty) {
  const s = scale || 1
  return {
    x: (vx - (tx || 0)) / s,
    y: (vy - (ty || 0)) / s,
  }
}

// 触摸点 → 棋盘逻辑坐标
function touchToBoardLocal(touch, rect, scale, tx, ty) {
  const vp = touchViewportXY(touch, rect)
  if (!vp) return null
  return viewportToBoard(vp.vx, vp.vy, scale, tx, ty)
}

// 双指中心 → 视口坐标
function pinchMidToViewport(t1, t2, rect) {
  const v1 = touchViewportXY(t1, rect)
  const v2 = touchViewportXY(t2, rect)
  if (!v1 || !v2) return null
  return {
    vx: (v1.vx + v2.vx) / 2,
    vy: (v1.vy + v2.vy) / 2,
  }
}

// 双指缩放 + 平移：保持指下棋盘点不动
function computePinchTransform(startMid, startScale, startTx, startTy, curMid, newScale) {
  const s0 = startScale || 1
  const s1 = newScale || 1
  return {
    tx: curMid.vx - s1 * (startMid.vx - startTx) / s0,
    ty: curMid.vy - s1 * (startMid.vy - startTy) / s0,
  }
}

// 缩放后 tx/ty 边界约束（viewport 可小于棋盘，如 64×64 大关）
function clampBoardTranslate(tx, ty, boardCssPx, scale, viewportCssPx) {
  const vp = viewportCssPx != null ? viewportCssPx : boardCssPx
  const scaled = boardCssPx * (scale || 1)
  const minTx = Math.min(0, vp - scaled)
  const minTy = Math.min(0, vp - scaled)
  return {
    tx: Math.max(minTx, Math.min(0, tx)),
    ty: Math.max(minTy, Math.min(0, ty)),
  }
}

// 计算棋盘布局：大关卡默认更大 cell，棋盘可超出视口
function computeBoardLayout(levelSize, screenWidth, marginRpx) {
  const marginPx = (marginRpx / 750) * screenWidth
  const maxPx = screenWidth - marginPx * 2
  const isLarge = levelSize >= 32
  let cellCssPx
  if (isLarge) {
    cellCssPx = Math.max(8, Math.min(10, Math.floor(maxPx / levelSize)))
    if (levelSize >= 48) cellCssPx = Math.max(8, cellCssPx)
  } else {
    cellCssPx = Math.max(4, Math.floor(maxPx / levelSize))
  }
  const boardCssPx = cellCssPx * levelSize
  const viewportCssPx = Math.min(boardCssPx, maxPx)
  return {
    cellCssPx,
    boardCssPx,
    viewportCssPx,
    boardOverflow: boardCssPx > viewportCssPx,
  }
}

// 查询并缓存视口位置（作为 fall back；touch.x/y 存在时不需要它）
function queryViewportRect(pageCtx, selector, cb) {
  pageCtx.createSelectorQuery()
    .select(selector)
    .boundingClientRect((rect) => {
      cb(rect && rect.width ? rect : null)
    })
    .exec()
}

module.exports = {
  getTouchClientXY,
  touchViewportXY,
  viewportToBoard,
  touchToBoardLocal,
  pinchMidToViewport,
  computePinchTransform,
  clampBoardTranslate,
  computeBoardLayout,
  queryViewportRect,
}
