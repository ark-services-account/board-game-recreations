import * as T from '/life/three/build/three.module.js'
import { RoundedBoxGeometry } from '/life/three/examples/jsm/geometries/RoundedBoxGeometry.js'

export const colours = ['#fc3e48', '#2976ef', '#f8ac18', '#8340cd', '#0cbe94', '#fa669d']
export const sectors = [
  '#ffbd22',
  '#ff722b',
  '#ed3247',
  '#f95299',
  '#bd247a',
  '#773ccd',
  '#3053bd',
  '#15a6e6',
  '#00a787',
  '#8ecf32',
]
const tau = Math.PI * 2,
  clamp = T.MathUtils.clamp,
  V = T.Vector3
export function face(size = 1024) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d'),
    r = size / 2
  c.translate(r, r)
  for (let i = 0; i < 10; i++) {
    c.fillStyle = sectors[i]
    c.beginPath()
    c.moveTo(0, 0)
    c.arc(0, 0, r, -Math.PI * 0.6, -Math.PI * 0.4)
    c.fill()
    c.strokeStyle = '#fff6cf'
    c.lineWidth = r * 0.016
    c.stroke()
    c.font = '1000 ' + r * 0.264 + 'px Arial'
    c.textAlign = 'center'
    c.fillStyle = '#16235088'
    c.fillText(i + 1, 0, -r * 0.616)
    c.fillStyle = '#fff'
    c.fillText(i + 1, 0, -r * 0.64)
    c.rotate(tau / 10)
  }
  return canvas
}
const special = ['start', 'degree', 'retire', 'bridge', 'wedding', 'mansion', 'cottage', 'fork']
function atlas(nodes) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 2048
  const c = canvas.getContext('2d')
  for (const n of nodes) {
    c.save()
    c.translate((n.id % 16) * 128 + 64, Math.floor(n.id / 16) * 128 + 64)
    const stop = special.includes(n.kind),
      win = n.kind === 'cash' && n.v > 0
    const fill = stop
      ? '#ee3948'
      : win
        ? '#75e5c9'
        : {
            tax: '#d5adff',
            sue: '#ff905c',
            offer: '#ffa14f',
            baby: '#ff9dc7',
            casino: '#ff884d',
            job: '#7fdcff',
          }[n.kind] || '#ffda60'
    c.fillStyle = '#fff6ce'
    c.fillRect(-64, -64, 128, 128)
    c.fillStyle = fill
    c.beginPath()
    c.roundRect(-61, -60, 122, 120, 11)
    c.fill()
    c.strokeStyle = '#71361942'
    c.lineWidth = 2
    c.stroke()
    c.textAlign = 'center'
    c.fillStyle = stop ? '#fff' : '#362e42'
    const words = n.title.split(' '),
      big = words.length > 1 && n.title.length > 10
    c.font = '900 19px Arial'
    c.fillText((big ? words.slice(0, -1).join(' ') : n.title).toUpperCase(), 0, big ? -24 : -13, 111)
    if (big) c.fillText(words.at(-1).toUpperCase(), 0, -3, 110)
    c.font = '1000 28px Arial'
    const mark = stop
      ? n.kind === 'start'
        ? 'GO'
        : n.kind === 'fork'
          ? '↰  ↱'
          : 'STOP'
      : n.v
        ? (win ? '+' : '') + n.v + 'K'
        : { tax: '%', skip: 'Ⅱ', job: '↻', swap: '⇄' }[n.kind] || '★'
    c.fillText(mark, 0, 33, 108)
    c.restore()
  }
  return texture(canvas)
}
function texture(canvas) {
  const t = new T.CanvasTexture(canvas)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
export function createScene(canvas, b, onTap) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8))
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(36, 1, 0.1, 310)
  scene.background = new T.Color('#71d9f1')

  const sun = new T.DirectionalLight(0xfff5da, 2.12)
  sun.position.set(-8, 17, 7)
  scene.add(new T.HemisphereLight(0xfffaff, 0xffdbeb, 1.52), sun)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 0.1, far: 50 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.018
  sun.shadow.bias = -0.00018
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  const batches = new Map(),
    solid = new T.MeshStandardMaterial({ roughness: 0.74 })
  let seed = 4560
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const cube = new T.BoxGeometry(),
    ball = new T.SphereGeometry(1, 12, 8),
    gem = new T.DodecahedronGeometry(1, 0)
  const cyl = new T.CylinderGeometry(1, 1, 1, 24),
    cone = new T.ConeGeometry(1, 1, 9)
  const bevel = new RoundedBoxGeometry(1, 1, 1, 1, 0.14)
  const base = (geo, col, x, y, z, w, h, d, ry = 0, rz = 0, rx = 0, group = null) => {
    const obj = group
      ? new T.Mesh(geo, new T.MeshStandardMaterial({ color: col, roughness: 0.42 }))
      : new T.Object3D()
    obj.position.set(x, y, z)
    obj.scale.set(w, h, d)
    obj.rotation.set(rx, ry, rz, 'YXZ')
    if (group) {
      group.add(obj)
      obj.receiveShadow = true
      return obj
    }
    obj.updateMatrix()
    if (!batches.has(geo)) batches.set(geo, [])
    batches.get(geo).push([obj.matrix, new T.Color(col)])
    return obj
  }
  const block = (...a) => base(cube, ...a),
    oval = (...a) => base(ball, ...a),
    post = (...a) => base(cyl, ...a),
    rock = (...a) => base(gem, ...a)
  function flat(geometry, material, x, y, z, group = scene) {
    const mesh = new T.Mesh(geometry, material)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(x, y, z)
    mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }
  const water = '#28bcd8'
  block(water, 0, -1.3, 0, 150, 0.1, 150)
  for (let i = 0; i < 920; i++) {
    const x = rand() * 58 - 29,
      z = rand() * 58 - 29
    if (Math.abs(x) > 10 || Math.abs(z) > 11)
      oval(i % 4 ? '#5bdded' : '#b6ffff', x, -1.24, z, 0.1 + rand() * 0.53, 0.014, 0.018 + rand() * 0.042)
  }
  function island(w, d, r, y, h, col) {
    const s = new T.Shape(),
      a = w / 2 - r,
      t = d / 2 - r
    s.absarc(a, t, r, 0, tau / 4)
    s.absarc(-a, t, r, tau / 4, tau / 2)
    s.absarc(-a, -t, r, tau / 2, tau * 0.75)
    s.absarc(a, -t, r, tau * 0.75, tau)
    const geo = new T.ExtrudeGeometry(s, {
      depth: h,
      bevelSize: 0.13,
      bevelThickness: 0.08,
      bevelSegments: 3,
    })
    const m = flat(geo, new T.MeshStandardMaterial({ color: col }), 0, y, -0.8)
    m.castShadow = true
  }
  island(22, 26.8, 3, -1.2, 0.22, '#ffdf90')
  island(21.3, 26, 2.8, -1, 0.68, '#bd7647')
  island(21.5, 26.2, 2.9, -0.38, 0.27, '#84cc52')
  const [wx, wz, r] = b.wheel
  const lakes = [
    [-6.13, 0.28, 2.38, 1.35],
    [-7.25, 1.95, 1.33, 1.64],
    [3.4, -10.75, 1.06, 1.57],
    [7.74, 1.94, 1.9, 0.59],
    [1, 11.35, 2.55, 0.68],
    [-1.04, -9.99, 1.8, 0.7],
  ]
  for (const [x, z, w, d] of lakes) {
    oval('#ffdf87', x, -0.049, z, w + 0.12, 0.054, d + 0.12)
    oval('#22bde0', x, -0.03, z, w, 0.06, d)
    for (let i = 0; i < 11; i++)
      oval('#96edff', x + (rand() - 0.5) * w * 1.4, 0.03, z + (rand() - 0.5) * d * 1.2, 0.13, 0.006, 0.021)
  }
  function house(x, z, s, roof, style = 0) {
    const main = style === 2 ? '#fff1db' : '#fff1b0',
      h = style === 1 ? 1.1 : 0.7
    block(main, x, s * h * 0.5, z, s * 1.18, s * h, s * 0.89)
    block('#d4986f', x, s * 0.06, z, s * 1.27, s * 0.14, s * 0.98)
    for (const side of [-1, 1]) {
      block(roof, x, s * (h + 0.18), z + side * 0.275 * s, s * 1.36, 0.12 * s, 0.73 * s, 0, 0, side * 0.61)
      block('#79d9eb', x + side * 0.37 * s, 0.42 * s, z + 0.453 * s, s * 0.23, s * 0.25, 0.025)
      block('#407291', x + side * 0.37 * s, 0.39 * s, z + 0.46 * s, s * 0.15, s * 0.17, 0.025)
      block('#5e899b', x + side * 0.597 * s, 0.36 * s, z, s * 0.025, s * 0.29, s * 0.32)
      if (style === 2) {
        block('#fff3d6', x + side * 0.72 * s, s * 0.62, z, s * 0.43, 1.22 * s, s * 0.8)
        base(cone, roof, x + side * 0.72 * s, s * 1.57, z, 0.45 * s, 0.81 * s, 0.45 * s)
        oval('#fbba30', x + side * 0.72 * s, 2 * s, z, 0.07 * s, 0.07 * s, 0.07 * s)
      }
    }
    block('#895442', x, 0.27 * s, z + 0.47 * s, 0.24 * s, 0.42 * s, 0.05)
    block('#b65741', x + 0.38 * s, s * (h + 0.3), z - 0.13 * s, s * 0.18, s * 0.52, s * 0.17)
    if (style === 1) {
      block('#fff5d3', x, s * 1.21, z + 0.32 * s, 0.41 * s, 1.48 * s, 0.4 * s)
      base(cone, roof, x, s * 2.2, z + 0.32 * s, 0.42 * s, 0.78 * s, 0.42 * s)
      oval('#e4a445', x, 1.59 * s, z + 0.52 * s, 0.14 * s, 0.14 * s, 0.04 * s)
    }
  }
  const buildings = [
    [-2.36, 6.22, 0.91, '#ef553a', 1],
    [6.13, 2.49, 0.7, '#ff5858', 1],
    [-6.39, 4.15, 0.74, '#f27834'],
    [-4.73, 3.2, 1.08, '#5583ca', 2],
    [-7, -6.9, 0.77, '#fb735a'],
    [5.58, -8.83, 0.81, '#da4b33'],
    [6.45, -11.54, 1.08, '#2482b4', 2],
    [2.95, 0.19, 0.79, '#e44948'],
    [0.12, 8.6, 0.54, '#ed4d38'],
    [-1.05, 8.58, 0.5, '#2493ad'],
    [2.27, 8.56, 0.55, '#e39532'],
  ]
  buildings.forEach((a) => house(...a))
  const hills = [
    [7.17, 8.37, 2, 1.79],
    [-8.4, -7.9, 1.46, 2.59],
    [5.69, -10.33, 2.56, 1.57],
  ]
  for (const [x, z, w, d] of hills) {
    oval('#409d51', x, -0.32, z, w, 1.05, d)
    for (let i = 0; i < 12; i++) {
      const a = (i * tau) / 12
      const px = x + Math.sin(a) * w * 0.83,
        pz = z + Math.cos(a) * d * 0.86
      if (!b.nodes.some((n) => Math.hypot(n.x - px, n.z - pz) < 1.04))
        rock(i % 2 ? '#389a59' : '#5eb74b', px, -0.1, pz, 0.59, 0.5 + rand() * 0.34, 0.58)
    }
  }
  for (const [x, z] of [
    [8.67, 9.3],
    [8.99, 8.2],
    [-9.35, -9.37],
    [-9.45, -8.27],
    [5.46, -11.66],
    [4.68, -11.83],
  ]) {
    base(cone, '#638d86', x, 0.86, z, 0.97, 2.04, 0.97)
    base(cone, '#fffdef', x, 1.59, z, 0.37, 0.73, 0.37)
  }
  function tree(x, z, s, pine) {
    post('#97593b', x, s * 0.31, z, s * 0.085, s * 0.67, s * 0.085)
    if (pine) {
      for (let i = 0; i < 3; i++)
        base(
          cone,
          ['#14745b', '#168959', '#32a560'][i],
          x,
          s * (0.6 + i * 0.23),
          z,
          s * (0.38 - i * 0.06),
          s * 0.69,
          s * (0.38 - i * 0.06),
        )
    } else {
      rock(
        ['#399f45', '#5dad36', '#97c62a', '#2c9955'][Math.floor(rand() * 4)],
        x,
        s * 0.75,
        z,
        s * 0.39,
        s * 0.52,
        s * 0.39,
      )
      rock('#8bc933', x - 0.16 * s, 0.97 * s, z + 0.08 * s, 0.23 * s, 0.23 * s, 0.23 * s)
    }
  }
  const dist = (x, z, n) => Math.hypot(n.x - x, n.z - z)
  const route = b.nodes.flatMap((n) => [
    n,
    ...n.next.map((id) => ({ x: (n.x + b.nodes[id].x) / 2, z: (n.z + b.nodes[id].z) / 2 })),
  ])
  function clear(x, z, gap) {
    return (
      Math.hypot(x - wx, z - wz) > r + 0.4 + gap &&
      !route.some((n) => dist(x, z, n) < 0.59 + gap) &&
      !buildings.some(([a, d, w]) => Math.hypot(a - x, d - z) < 0.77 * w + gap) &&
      !lakes.some(([a, c, w, d]) => Math.hypot((x - a) / w, (z - c) / d) < 1.18)
    )
  }
  for (let i = 0; i < 2050; i++) {
    const x = rand() * 20.2 - 10.1,
      z = rand() * 24.9 - 13.26
    const s = 0.38 + rand() * 0.76
    if (!clear(x, z, 0.08) || (Math.abs(x) > 9.2 && Math.abs(z + 0.8) > 11.6)) continue
    if (i < 700 && clear(x, z, s * 0.42)) tree(x, z, s, i % 2)
    else if (i % 5 === 0) {
      for (let j = 0; j < 3; j++)
        oval(
          ['#fffadd', '#ffe150', '#ff6949'][i % 3],
          x + rand() * 0.21,
          0.06,
          z + rand() * 0.18,
          0.045,
          0.052,
          0.045,
        )
    } else oval(i % 2 ? '#6db841' : '#a1d656', x, -0.01, z, 0.07 + rand() * 0.18, 0.012, 0.08 + rand() * 0.13)
  }
  for (let i = 0; i < 105; i++) {
    const sign = i % 2 ? 1 : -1,
      side = i % 3 === 0
    const x = side ? sign * (10.39 + rand() * 0.41) : rand() * 18.4 - 9.2,
      z = side ? rand() * 22 - 11.8 : sign * (12.92 + rand() * 0.23) - 0.8
    rock('#77bb39', x, -0.16, z, 0.39, 0.36, 0.45)
    if (i % 4 === 0) tree(x, z, 1.06, true)
  }
  // Bridge piers and rails follow the slope of the road.
  for (let i = 0; i < 12; i++) {
    const x = -7.79 + 0.295 * i,
      y = 0.15 + 0.76 * Math.sin((Math.PI * i) / 11)
    for (let side of [-1, 1]) block('#fff3ce', x, (y + 0.52) / 2, 0.25 + 0.53 * side, 0.092, y + 0.52, 0.1)
  }
  const mat = new T.MeshStandardMaterial({ map: atlas(b.nodes), roughness: 0.55 })
  const targets = [],
    tilePoints = [],
    uv = []
  for (const n of b.nodes) {
    const prev = b.nodes.find((q) => q.next.includes(n.id)) || n,
      next = b.nodes[n.next[0]] || n
    const dir = Math.atan2(next.z - prev.z, next.x - prev.x)

    const h = n.y + 0.2,
      stop = special.includes(n.kind)
    for (const id of n.next) {
      const q = b.nodes[id],
        dx = q.x - n.x,
        dz = q.z - n.z
      const len = Math.hypot(dx, dz),
        slope = Math.atan2(q.y - n.y, len)
      block(
        '#fff1b9',
        n.x + dx / 2,
        (n.y + q.y) / 2 + 0.047 - Math.abs(q.y - n.y) * 0.38,
        n.z + dz / 2,
        Math.hypot(len, q.y - n.y) + 0.1,
        0.16,
        0.93,
        -Math.atan2(dz, dx),
        slope,
      )
    }
    const angle = dir > Math.PI / 2 ? dir - Math.PI : dir < -Math.PI / 2 ? dir + Math.PI : dir
    const width = stop ? 1.03 : 1.01
    base(bevel, stop ? '#ba2934' : '#eba22e', n.x, h - 0.078, n.z, width, 0.172, 0.92, -angle)
    const u = (n.id % 16) / 16,
      v = 1 - Math.floor(n.id / 16) / 16
    for (const [i, j] of [
      [0, 0],
      [0, 1],
      [1, 0],
      [0, 1],
      [1, 1],
      [1, 0],
    ]) {
      const x = (i - 0.5) * width,
        z = (j - 0.5) * 0.9
      tilePoints.push(
        n.x + x * Math.cos(angle) - z * Math.sin(angle),
        h + 0.013,
        n.z + x * Math.sin(angle) + z * Math.cos(angle),
      )
      uv.push(u + i / 16, v - j / 16)
    }
    targets.push(new V(n.x, h, n.z))
  }
  const road = new T.BufferGeometry()
  road.setAttribute('position', new T.Float32BufferAttribute(tilePoints, 3))
  road.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  road.computeVertexNormals()
  const surface = new T.Mesh(road, mat)
  surface.receiveShadow = true
  scene.add(surface)
  const wheel = new T.Group()
  scene.add(wheel)
  wheel.position.set(wx, 0.57, wz)
  for (const [size, y, col] of [
    [1.085, 0.09, '#126459'],
    [1.06, 0.24, '#169573'],
    [1, 0.39, '#fff6d6'],
    [0.975, 0.46, '#ffb330'],
  ])
    base(new T.CylinderGeometry(1, 1, 1, 80), col, wx, y, wz, r * size, 0.17, r * size)
  flat(
    new T.CircleGeometry(r * 0.937, 100),
    new T.MeshStandardMaterial({ map: texture(face()) }),
    0,
    0,
    0,
    wheel,
  )
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) * tau) / 10
    base(
      cyl,
      '#ffe7ab',
      Math.sin(a) * r * 0.9,
      0.075,
      -Math.cos(a) * r * 0.9,
      0.06,
      0.15,
      0.06,
      0,
      0,
      0,
      wheel,
    )
  }
  for (const [s, y, h, col] of [
    [0.485, 0.6, 0.17, '#ffda7e'],
    [0.44, 0.71, 0.16, '#fff8de'],
    [0.305, 0.83, 0.18, '#ec7925'],
    [0.275, 0.95, 0.2, '#ffaf22'],
  ])
    post(col, wx, y, wz, r * s, h, r * s)
  const star = new T.Shape()
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10,
      l = i % 2 ? 0.245 : 0.48
    star[i ? 'lineTo' : 'moveTo'](Math.sin(a) * l, Math.cos(a) * l)
  }
  flat(new T.ShapeGeometry(star), new T.MeshBasicMaterial({ color: '#fff8cf' }), wx, 1.06, wz)
  base(cone, '#df2038', wx, 0.84, wz - r * 0.95, 0.31, 0.77, 0.24, 0, 0, Math.PI / 2)
  post('#fff1cd', wx, 0.88, wz - r * 1.075, 0.15, 0.18, 0.15)
  for (const [geo, list] of batches) {
    const group = new T.InstancedMesh(geo, solid, list.length)
    list.forEach(([matrix, c], i) => {
      group.setMatrixAt(i, matrix)
      group.setColorAt(i, c)
    })
    group.castShadow = group.receiveShadow = true
    scene.add(group)
  }

  function car(i) {
    const group = new T.Group(),
      pegs = []
    scene.add(group)
    const part = (geo, col, x, y, z, w, h, d, rz = 0) => base(geo, col, x, y, z, w, h, d, 0, rz, 0, group)
    const paint = colours[i]
    part(bevel, paint, 0, 0.2, 0, 0.95, 0.22, 0.51)
    part(bevel, paint, 0.32, 0.31, 0, 0.31, 0.13, 0.51)
    part(bevel, '#492442', -0.085, 0.316, 0, 0.55, 0.03, 0.41)
    part(bevel, '#bdefff', 0.18, 0.413, 0, 0.034, 0.17, 0.45, 0.2)
    part(bevel, '#ffffed', 0.48, 0.165, 0, 0.072, 0.066, 0.48)
    part(bevel, '#fdab3f', -0.431, 0.328, 0, 0.085, 0.1, 0.5)
    for (const side of [-1, 1]) {
      part(bevel, paint, -0.12, 0.34, side * 0.237, 0.62, 0.084, 0.052)
      part(ball, '#fffbb3', 0.47, 0.28, 0.156 * side, 0.04, 0.06, 0.058)
      for (const end of [-1, 1]) {
        part(ball, '#17263b', 0.287 * end, 0.144, side * 0.252, 0.14, 0.14, 0.068)
        part(ball, '#fff1ce', 0.287 * end, 0.144, side * 0.306, 0.079, 0.079, 0.024)
      }
    }
    for (let j = 0; j < 6; j++) {
      const x = 0.08 - 0.19 * Math.floor(j / 2),
        z = j % 2 ? 0.105 : -0.105,
        col = j % 2 ? '#ff94ac' : '#6ed9ff'
      pegs.push([
        part(cyl, col, x, 0.43, z, 0.059, 0.23, 0.059),
        part(ball, col, x, 0.584, z, 0.094, 0.098, 0.094),
      ])
    }
    return { group, pegs }
  }
  const cars = colours.map((_, i) => car(i))
  const routeMarker = new T.Group()
  scene.add(routeMarker)
  for (let i = 0; i < 2; i++) {
    const tip = new T.Mesh(
      new T.ConeGeometry(0.13, 0.29, 4),
      new T.MeshBasicMaterial({ color: i ? '#2776e6' : '#fffbcc' }),
    )
    tip.rotation.x = Math.PI / 2
    const holder = new T.Group()
    holder.add(tip)
    routeMarker.add(holder)
  }
  const ring = flat(
    new T.RingGeometry(0.57, 0.63, 48),
    new T.MeshBasicMaterial({ color: '#fffef0', side: T.DoubleSide }),
    0,
    0,
    0,
  )
  let g,
    home = true,
    overview = false,
    follow = true,
    dragged = false,
    angle = -0.17,
    tilt = 0.88,
    zoom = 1,
    move = null,
    turnWheel = null
  const focus = new V(),
    goal = new V(),
    eye = new V(),
    ray = new T.Raycaster()
  const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches
  let dirty = 5
  function place() {
    const people = home ? [{ pos: 0, married: true, kids: 1 }] : g.players
    cars.forEach(({ group, pegs }, i) => {
      const p = people[i]
      group.visible = !!p
      if (!p) return
      pegs.forEach((parts, j) => parts.forEach((m) => (m.visible = j < 1 + Number(!!p.married) + p.kids)))
      const same = people.filter((q) => q.pos === p.pos)
      const count = same.length,
        idx = same.indexOf(p),
        a = (idx * tau) / count
      group.position.copy(targets[p.pos])
      const n = b.nodes[p.pos],
        dest = b.nodes[n.next[g?.turn === i ? g.route || 0 : 0]] || n
      group.rotation.y = -Math.atan2(dest.z - n.z, dest.x - n.x)
      if (count > 1) {
        const spread = count > 3 ? 0.67 : 0.41
        group.position.x += Math.cos(a) * spread
        group.position.z += Math.sin(a) * spread
        group.rotation.y = 0
      }
      group.scale.setScalar(count > 1 ? 0.78 : 1.03)
      if (home) {
        group.position.set(0.05, 0.19, 6.01)
        group.scale.setScalar(2.45)
        group.rotation.y = -0.48
      }
    })
    ring.visible = !home
    routeMarker.visible = !home && ['move', 'start', 'route'].includes(g.phase)
    if (routeMarker.visible) {
      const node = b.nodes[g.players[g.turn].pos]
      routeMarker.children.forEach((obj, i) => {
        obj.visible = !!node.next[i] && (g.route == null || g.route === i)
        if (!obj.visible) return
        const dst = b.nodes[node.next[i]]
        obj.position.lerpVectors(targets[node.id], targets[dst.id], 0.6)
        obj.position.y += 0.23
        obj.rotation.y = Math.atan2(dst.x - node.x, dst.z - node.z)
      })
    }
    dirty = 5
  }
  function centre(all = false) {
    follow = true
    overview = all
    zoom = 1
    tilt = all ? 1.43 : 0.92
    angle = all ? 0 : -0.16
    dirty = 30
  }
  function update(state, animate = false) {
    g = state
    home = !g || g.phase === 'lobby'
    place()
    if (home) {
      angle = -0.22
      tilt = 0.79
      zoom = 1
      follow = true
      overview = false
    } else if (animate || !g.spin) {
      centre()
    }
    if (animate && g.spin) {
      const now = performance.now(),
        end = ((g.spin.value - 1) * tau) / 10
      turnWheel = { now, from: wheel.rotation.y, to: end + tau * 4 }
      if (g.spin.path && !reduced) move = { start: now + 1140, path: g.spin.path, i: g.spin.player }
    } else if (g?.spin && !turnWheel) wheel.rotation.y = ((g.spin.value - 1) * tau) / 10
    dirty = 30
  }
  function resize() {
    renderer.setSize(innerWidth, innerHeight, false)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    dirty = 20
  }
  window.addEventListener('resize', resize)
  const pointers = new Map()
  function pinch() {
    const [a, b] = [...pointers.values()]
    return b ? Math.hypot(b.x - a.x, b.y - a.y) : 0
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    dragged = pointers.size > 1
  }
  canvas.onpointermove = (e) => {
    const p = pointers.get(e.pointerId)
    if (!p) return
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y
    if (!dragged && Math.hypot(dx, dy) < 5) return
    const old = pinch()
    p.x = e.clientX
    p.y = e.clientY
    dragged = true
    if (old) {
      zoom = clamp((zoom * old) / Math.max(1, pinch()), 0.36, 3.6)
      angle -= dx * 0.005
      tilt = clamp(tilt + dy * 0.004, 0.37, 1.48)
    } else if (e.shiftKey || home) {
      angle -= dx * 0.009
      tilt = clamp(tilt + dy * 0.006, 0.37, 1.48)
    } else {
      const speed = (eye.distanceTo(focus) * 0.66) / innerHeight
      goal.x = clamp(goal.x - (dx * Math.cos(angle) + dy * Math.sin(angle)) * speed, -11, 11)
      goal.z = clamp(goal.z - (dy * Math.cos(angle) - dx * Math.sin(angle)) * speed, -13, 11)
      follow = false
    }
    dirty = 20
  }
  canvas.onpointercancel = (e) => pointers.delete(e.pointerId)
  canvas.onpointerup = (e) => {
    pointers.delete(e.pointerId)
    if (dragged) return
    ray.setFromCamera({ x: (2 * e.clientX) / innerWidth - 1, y: 1 - (2 * e.clientY) / innerHeight }, camera)
    const hit = ray.intersectObjects(
      [wheel.children[0], surface, ...cars.filter((c) => c.group.visible).map((c) => c.group)],
      true,
    )[0]
    if (!hit) return
    if (hit.object === surface) onTap('tile', Math.floor(hit.faceIndex / 2))
    else if (hit.object === wheel.children[0]) {
      if (home) turnWheel = { now: performance.now(), from: wheel.rotation.y, to: tau * (4 + rand()) }
      else onTap('wheel')
    } else
      onTap(
        'car',
        cars.findIndex((c) => c.group === hit.object.parent),
      )
  }
  function magnify(by) {
    zoom = clamp(zoom * by, 0.36, 3.6)
    dirty = 20
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    magnify(Math.exp(e.deltaY * 0.001))
  }
  let first = true,
    lastFrame = 0
  function frame(t) {
    requestAnimationFrame(frame)
    if (document.hidden) return
    if (!move && !turnWheel && dirty <= 0) {
      if (!home || reduced || t - lastFrame < 40) return
    }
    lastFrame = t
    dirty--
    const wide = innerWidth > 780 && innerWidth / innerHeight > 1.03
    if (turnWheel) {
      const v = reduced ? 1 : clamp((t - turnWheel.now) / 1200, 0, 1)
      wheel.rotation.y = T.MathUtils.lerp(turnWheel.from, turnWheel.to, 1 - (1 - v) ** 3)
      if (v >= 1) {
        wheel.rotation.y %= tau
        turnWheel = null
      }
    }
    if (move) {
      const { path, start, i } = move,
        q = clamp((t - start) / 155, 0, path.length - 1)
      const a = targets[path[Math.floor(q)]],
        d = targets[path[Math.floor(q) + 1]]
      if (d) {
        const c = cars[i].group
        c.position.lerpVectors(a, d, q % 1)
        c.position.y += 0.15 * Math.sin((q % 1) * Math.PI)
        c.rotation.y = -Math.atan2(d.z - a.z, d.x - a.x)
      } else {
        move = null
        place()
        dirty = 40
      }
    }
    if (follow) {
      if (home) goal.set(wide ? -2.1 : 0, 0.48, wide ? 2.83 : 2.97)
      else if (overview) goal.set(0, 0.1, -0.2)
      else goal.copy(cars[move?.i ?? g.turn].group.position)
    }
    routeMarker.visible = routeMarker.visible && !move
    if (!home) {
      ring.position.copy(cars[move?.i ?? g.turn].group.position)
      ring.position.y += 0.036
    }
    const aspect = camera.aspect
    const radius = Math.min(
      140,
      zoom *
        (home
          ? wide
            ? 14.9
            : Math.max(13, 10.4 / aspect)
          : overview
            ? Math.max(48, 37 / aspect)
            : Math.max(10.1, 7.85 / aspect)),
    )
    const yaw = angle + (home && !reduced ? 0.043 * Math.sin(t / 3400) : 0)
    const k = first || reduced ? 1 : 0.19
    focus.lerp(goal, k)
    eye
      .set(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt))
      .multiplyScalar(radius)
      .add(focus)
    camera.position.lerp(eye, k)
    camera.lookAt(focus)
    camera.setViewOffset(
      innerWidth,
      innerHeight,
      home && wide ? -innerWidth * 0.105 : 0,
      innerHeight * (home ? (wide ? 0 : 0.018) : wide ? 0.04 : 0.087),
      innerWidth,
      innerHeight,
    )
    renderer.render(scene, camera)
    first = false
  }
  resize()
  update(null)
  requestAnimationFrame(frame)
  return {
    update,
    centre,
    magnify,
    rotate() {
      angle += Math.PI / 4
      dirty = 25
    },
    peek(i) {
      goal.copy(targets[i])
      follow = false
      overview = false
      zoom = 0.72
      tilt = 1.13
      dirty = 35
    },
  }
}
