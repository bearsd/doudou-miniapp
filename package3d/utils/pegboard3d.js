// utils/pegboard3d.js —— 真 3D 钉板场景（threejs-miniprogram / Three r108）
//
// 职责：根据关卡 grid + filled 搭钉板与拼豆；支持熨烫态切换与触摸轨道旋转。

const PEG_H = 0.55
const BOARD_T = 0.28
const BEAD_H = 0.42
const BEAD_R = 0.38
const BEAD_HOLE = 0.16
const MELTED_R = 0.48
const MELTED_H = 0.22

function hexToInt(hex) {
  if (!hex) return 0xffffff
  return parseInt(String(hex).replace('#', ''), 16)
}

function createBeadGeometry(THREE, melted, segments) {
  const seg = segments || 12
  if (melted) {
    const geo = new THREE.CylinderGeometry(MELTED_R, MELTED_R, MELTED_H, seg)
    geo.translate(0, MELTED_H / 2, 0)
    return geo
  }
  // 环形挤出 = 圆柱中空珠
  const shape = new THREE.Shape()
  shape.absarc(0, 0, BEAD_R, 0, Math.PI * 2, false)
  const hole = new THREE.Path()
  hole.absarc(0, 0, BEAD_HOLE, 0, Math.PI * 2, true)
  shape.holes.push(hole)
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: BEAD_H,
    bevelEnabled: false,
    curveSegments: seg,
  })
  geo.rotateX(-Math.PI / 2)
  geo.translate(0, BEAD_H / 2, 0)
  return geo
}

function createPegGeometry(THREE, segments) {
  const geo = new THREE.CylinderGeometry(0.12, 0.12, PEG_H, segments || 6)
  geo.translate(0, PEG_H / 2 + BOARD_T / 2, 0)
  return geo
}

function mergeMeshes(THREE, meshes) {
  if (!meshes.length) return null
  if (meshes.length === 1) return meshes[0]
  const merged = new THREE.Geometry()
  for (let i = 0; i < meshes.length; i++) {
    const m = meshes[i]
    m.updateMatrix()
    const g = m.geometry
    if (g.type === 'BufferGeometry' || g.isBufferGeometry) {
      const tmp = new THREE.Geometry().fromBufferGeometry(g)
      merged.merge(tmp, m.matrix)
    } else {
      merged.merge(g, m.matrix)
    }
  }
  const mat = meshes[0].material
  return new THREE.Mesh(merged, mat)
}

function cellToWorld(size, r, c) {
  const origin = (size - 1) / 2
  return {
    x: c - origin,
    z: r - origin,
  }
}

function makeBoardMaterial(THREE) {
  return new THREE.MeshPhongMaterial({
    color: 0xf2e2b8,
    shininess: 18,
  })
}

function makePlasticMaterial(THREE, color, ironed) {
  return new THREE.MeshPhongMaterial({
    color: color,
    shininess: ironed ? 72 : 36,
    specular: ironed ? 0x666666 : 0x333333,
  })
}

/**
 * 创建钉板 3D 场景
 * @returns {{ scene, camera, root, setIroned, dispose, setOrbit }}
 */
function createPegboardScene(THREE, options) {
  const {
    size,
    grid,
    filled,
    paletteByKey,
    ironed: initialIroned,
  } = options

  const detailSeg = size > 32 ? 6 : size > 24 ? 8 : 12
  const useRealPegs = size <= 32

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0xfff3f0)

  const boardSpan = size + 1.2
  // far 至少覆盖 maxR + 一些余量。maxR = size*2.8，加 board 自身跨度和 buffer
  const farPlane = Math.max(200, size * 4 + 40)
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, farPlane)
  const orbit = {
    target: new THREE.Vector3(0, 0.2, 0),
    radius: Math.max(size * 1.35, 12),
    theta: Math.PI * 0.22,
    phi: Math.PI * 0.32,
  }

  function applyOrbit() {
    const { target, radius, theta, phi } = orbit
    const sinP = Math.sin(phi)
    camera.position.set(
      target.x + radius * sinP * Math.sin(theta),
      target.y + radius * Math.cos(phi),
      target.z + radius * sinP * Math.cos(theta)
    )
    camera.lookAt(target)
  }
  applyOrbit()

  scene.add(new THREE.AmbientLight(0xffffff, 0.55))
  const key = new THREE.DirectionalLight(0xfff5e8, 0.9)
  key.position.set(size * 0.6, size, size * 0.4)
  scene.add(key)
  const fill = new THREE.DirectionalLight(0xddeeff, 0.4)
  fill.position.set(-size * 0.5, size * 0.4, -size * 0.3)
  scene.add(fill)

  const root = new THREE.Group()
  scene.add(root)

  const board = new THREE.Mesh(
    new THREE.BoxGeometry(boardSpan, BOARD_T, boardSpan),
    makeBoardMaterial(THREE)
  )
  board.position.y = 0
  root.add(board)

  const rimMat = new THREE.MeshPhongMaterial({ color: 0xc4a574, shininess: 20 })
  const rimH = BOARD_T * 1.35
  const rimT = 0.22
  const rimN = new THREE.Mesh(new THREE.BoxGeometry(boardSpan + rimT * 2, rimH, rimT), rimMat)
  rimN.position.set(0, 0, -(boardSpan / 2 + rimT / 2))
  const rimS = rimN.clone()
  rimS.position.z = boardSpan / 2 + rimT / 2
  const rimW = new THREE.Mesh(new THREE.BoxGeometry(rimT, rimH, boardSpan), rimMat)
  rimW.position.set(-(boardSpan / 2 + rimT / 2), 0, 0)
  const rimE = rimW.clone()
  rimE.position.x = boardSpan / 2 + rimT / 2
  root.add(rimN, rimS, rimW, rimE)

  const pegGeo = useRealPegs
    ? createPegGeometry(THREE, 6)
    : (function () {
      const g = new THREE.CylinderGeometry(0.1, 0.1, 0.18, 5)
      g.translate(0, BOARD_T / 2 + 0.09, 0)
      return g
    })()
  const pegMat = new THREE.MeshPhongMaterial({ color: 0xe8d9a8, shininess: 24 })
  const pegMeshes = []
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!grid[r] || !grid[r][c]) continue
      const { x, z } = cellToWorld(size, r, c)
      const peg = new THREE.Mesh(pegGeo, pegMat)
      peg.position.set(x, 0, z)
      pegMeshes.push(peg)
    }
  }
  const pegsMerged = mergeMeshes(THREE, pegMeshes)
  if (pegsMerged) root.add(pegsMerged)

  const beadRoot = new THREE.Group()
  root.add(beadRoot)
  let ironed = !!initialIroned

  function clearBeadRoot() {
    while (beadRoot.children.length) {
      const ch = beadRoot.children[0]
      beadRoot.remove(ch)
      if (ch.geometry) ch.geometry.dispose()
      if (ch.material) ch.material.dispose()
    }
  }

  function rebuildBeads(nextIroned) {
    ironed = !!nextIroned
    clearBeadRoot()

    const byColor = {}
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const k = filled[r] && filled[r][c]
        if (!k) continue
        const hex = paletteByKey[k]
        if (!hex) continue
        if (!byColor[k]) byColor[k] = { hex, cells: [] }
        byColor[k].cells.push([r, c])
      }
    }

    const keys = Object.keys(byColor)
    for (let i = 0; i < keys.length; i++) {
      const { hex, cells } = byColor[keys[i]]
      const mat = makePlasticMaterial(THREE, hexToInt(hex), ironed)
      const geo = createBeadGeometry(THREE, ironed, detailSeg)
      const meshes = []
      for (let j = 0; j < cells.length; j++) {
        const [r, c] = cells[j]
        const { x, z } = cellToWorld(size, r, c)
        const mesh = new THREE.Mesh(geo, mat)
        const y = ironed ? BOARD_T / 2 + 0.02 : BOARD_T / 2 + 0.06
        mesh.position.set(x, y, z)
        meshes.push(mesh)
      }
      const merged = mergeMeshes(THREE, meshes)
      if (merged) beadRoot.add(merged)
      if (meshes.length > 1 && geo.dispose) geo.dispose()
    }
  }

  rebuildBeads(ironed)

  function setOrbit(partial) {
    if (partial.theta != null) orbit.theta = partial.theta
    if (partial.phi != null) {
      orbit.phi = Math.max(0.12, Math.min(Math.PI * 0.48, partial.phi))
    }
    if (partial.radius != null) {
      // minR 必须大于钉板半跨（size / 2）才不会让相机穿入板内部，
      // 否则用户放大过度就会"看不到图"。加 40% 余量确保有留白视野。
      const minR = Math.max(size * 0.75, size * 0.5 + 5)
      const maxR = Math.max(size * 2.8, 28)
      orbit.radius = Math.max(minR, Math.min(maxR, partial.radius))
    }
    applyOrbit()
  }

  function dispose() {
    clearBeadRoot()
    scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose()
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose())
        else obj.material.dispose()
      }
    })
  }

  return {
    scene,
    camera,
    root,
    orbit,
    setIroned: rebuildBeads,
    isIroned: () => ironed,
    setOrbit,
    applyOrbit,
    dispose,
  }
}

module.exports = {
  createPegboardScene,
}
