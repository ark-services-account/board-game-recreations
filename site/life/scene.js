import { daylight, landscape } from './landscape.js'
import { grove } from './grove.js'
import { dial, motor, jetty, sailboat } from './pieces.js'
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
    const gradient = c.createRadialGradient(0, 0, r * 0.43, 0, 0, r)
    gradient.addColorStop(0, '#' + new T.Color(sectors[i]).multiplyScalar(0.47).getHexString())
    gradient.addColorStop(0.26, sectors[i])
    gradient.addColorStop(0.88, '#' + new T.Color(sectors[i]).multiplyScalar(0.81).getHexString())
    gradient.addColorStop(1, '#' + new T.Color(sectors[i]).multiplyScalar(0.32).getHexString())
    c.fillStyle = gradient
    c.beginPath()
    c.moveTo(0, 0)
    c.arc(0, 0, r, -Math.PI * 0.6, -Math.PI * 0.4)
    c.fill()
    c.strokeStyle = '#fff6cf'
    c.lineWidth = r * 0.012
    c.stroke()
    c.font = '900 ' + r * 0.244 + 'px Georgia'
    c.textAlign = 'center'
    c.fillStyle = '#16235088'
    c.fillText(i + 1, 0, -r * 0.616)
    c.fillStyle = '#fff7d7'
    c.fillText(i + 1, 0, -r * 0.643)
    c.beginPath()
    c.arc(0, -r * 0.902, r * 0.018, 0, tau)
    c.fill()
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
  const lowPower = (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4
  renderer.setPixelRatio(Math.min(devicePixelRatio, lowPower ? 1.23 : 1.72))
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(36, 1, 0.1, 310)
  daylight(renderer, scene)
  const sun = new T.DirectionalLight(0xffe2b6, 3.16)
  sun.position.set(-9, 14, -9)
  scene.add(new T.HemisphereLight(0xe1edff, 0x957258, 0.56), sun)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 0.1, far: 50 })
  const resolution = lowPower ? 1024 : 2048
  sun.shadow.mapSize.set(resolution, resolution)
  sun.shadow.normalBias = 0.018
  sun.shadow.bias = -0.00023
  sun.shadow.radius = 2.3
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  const batches = new Map(),
    solid = new T.MeshStandardMaterial({ roughness: 0.74 })
  let seed = 4560
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const cube = new T.BoxGeometry(),
    ball = new T.SphereGeometry(1, 7, 5),
    gem = new T.DodecahedronGeometry(1, 0)
  const cyl = new T.CylinderGeometry(1, 1, 1, 10),
    cone = new T.ConeGeometry(1, 1, 9)
  const bevel = new RoundedBoxGeometry(1, 1, 1, 1, 0.14)
  // Partition scenery so the GPU only receives the visible neighbourhood.
  const base = (geo, col, x, y, z, w, h, d, ry = 0, rz = 0, rx = 0) => {
    const obj = new T.Object3D()
    obj.position.set(x, y, z)
    obj.scale.set(w, h, d)
    obj.rotation.set(rx, ry, rz, 'YXZ')
    obj.updateMatrix()
    const key = geo.id + ':' + Math.floor(x / 6 + 0.5) + ':' + Math.floor(z / 6 + 0.5)
    if (!batches.has(key)) batches.set(key, { geo, list: [] })
    batches.get(key).list.push([obj.matrix, new T.Color(col)])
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
  const [wx, wz, r] = b.wheel
  const land = landscape({
    scene,
    renderer,
    board: b,
    random: rand,
    refresh: () => {
      dirty = 5
    },
  })
  function house(x, z, s, roof, style = 0) {
    land.shadow(x, z, s * 1.26, s, 0.94)
    const floor = land.ground(x, z)
    if (floor < 0) block('#936c45', x, floor * 0.5, z, s * 1.32, 0.12 - floor, s * 1.01)
    const main = style === 2 ? '#fff1db' : '#fff1b0',
      h = style === 1 ? 1.1 : 0.7
    block(main, x, s * h * 0.5, z, s * 1.18, s * h, s * 0.89)
    block('#d4986f', x, s * 0.06, z, s * 1.27, s * 0.14, s * 0.98)
    for (const side of [-1, 1]) {
      block(roof, x, s * (h + 0.166), z + side * 0.275 * s, s * 1.34, 0.086 * s, 0.73 * s, 0, 0, side * 0.61)
      block('#79d9eb', x + side * 0.37 * s, 0.42 * s, z + 0.453 * s, s * 0.23, s * 0.25, 0.025)
      block('#407291', x + side * 0.37 * s, 0.39 * s, z + 0.46 * s, s * 0.15, s * 0.17, 0.025)
      block('#5e899b', x + side * 0.597 * s, 0.36 * s, z, s * 0.025, s * 0.29, s * 0.32)
      if (style === 2) {
        const tx = x + side * 0.72 * s
        post('#fff0cd', tx, 0.62 * s, z, 0.316 * s, 1.23 * s, 0.316 * s)
        post('#cdb695', tx, 1.19 * s, z, 0.359 * s, 0.089 * s, 0.359 * s)
        post('#b98f68', tx, 0.53 * s, z, 0.325 * s, 0.04 * s, 0.325 * s)
        for (const y of [0.325, 0.832])
          for (let k = 0; k < 6; k++) {
            const a = (k * Math.PI) / 3
            block(
              '#4f5f68',
              tx + Math.sin(a) * s * 0.312,
              y * s,
              z + Math.cos(a) * s * 0.312,
              0.109 * s,
              0.223 * s,
              0.035 * s,
              a,
            )
          }
        base(cone, roof, x + side * 0.72 * s, s * 1.57, z, 0.45 * s, 0.81 * s, 0.45 * s)
        oval('#fbba30', x + side * 0.72 * s, 2 * s, z, 0.07 * s, 0.07 * s, 0.07 * s)
      }
    }
    for (const side of [-1, 1]) {
      // White sash windows with little stone sills, door surrounds and overlapping roof tiles.
      const px = x + 0.37 * side * s
      block('#fff5de', px, 0.245 * s, z + s * 0.484, 0.285 * s, 0.048 * s, 0.076 * s)
      block('#ffefd0', px, 0.405 * s, z + s * 0.486, 0.022 * s, 0.268 * s, 0.024 * s)
      block('#ffefd0', px, 0.405 * s, z + s * 0.486, 0.219 * s, 0.022 * s, 0.024 * s)
      block('#fff4ce', x + 0.16 * s * side, s * 0.245, z + s * 0.466, 0.047 * s, 0.48 * s, 0.05 * s)
      block('#f9e5bb', x, s * (h + 0.005), z + side * s * 0.504, s * 1.3, 0.058 * s, 0.08 * s)
      for (let j = 0; j < 7; j++) {
        const off = 0.036 + j * 0.077
        block(
          new T.Color(roof).multiplyScalar(j % 2 ? 0.78 : 0.96),
          x,
          (h + 0.425 - off * 0.7) * s,
          z + side * s * off,
          1.38 * s,
          0.052 * s,
          0.113 * s,
          0,
          0,
          0.48 * side,
        )
      }
      for (let j = 0; j < 6; j++)
        block(
          '#fff7d9',
          x + side * 0.77 * s,
          0.16 * s,
          z + (j * 0.17 - 0.51) * s,
          0.036 * s,
          0.28 * s,
          0.075 * s,
        )
      block('#ebd4bb', x + side * 0.77 * s, 0.208 * s, z - 0.09 * s, 0.045 * s, 0.04 * s, 0.98 * s)
    }
    block('#fff5db', x, 0.525 * s, z + s * 0.475, 0.365 * s, 0.07 * s, 0.071 * s)
    block('#a58568', x, 0.048 * s, z + 0.55 * s, 0.42 * s, 0.096 * s, 0.225 * s)
    block('#895442', x, 0.27 * s, z + 0.47 * s, 0.24 * s, 0.42 * s, 0.05)
    block('#714534', x + 0.38 * s, s * (h + 0.58), z - 0.13 * s, s * 0.245, 0.075 * s, 0.234 * s)
    block('#b65741', x + 0.38 * s, s * (h + 0.3), z - 0.13 * s, s * 0.18, s * 0.52, s * 0.17)
    if (style === 1) {
      block('#fff5d3', x, s * 1.21, z + 0.32 * s, 0.41 * s, 1.48 * s, 0.4 * s)
      base(cone, roof, x, s * 2.355, z + 0.32 * s, 0.383 * s, 0.78 * s, 0.383 * s)
      for (const [col, dist, radius] of [
        ['#905932', 0.533, 0.152],
        ['#fff0cf', 0.55, 0.125],
      ])
        base(cyl, col, x, 1.744 * s, z + dist * s, radius * s, 0.031 * s, radius * s, 0, 0, Math.PI / 2)
      block('#483321', x, 1.769 * s, z + 0.569 * s, 0.02 * s, 0.086 * s, 0.013 * s)
      block('#483321', x + 0.029 * s, 1.73 * s, z + 0.569 * s, 0.068 * s, 0.021 * s, 0.013 * s)
      block('#eee3ce', x, 1.943 * s, z + 0.32 * s, 0.49 * s, 0.09 * s, 0.48 * s)
      post('#cfab57', x, 2.59 * s, z + 0.32 * s, 0.016 * s, 0.23 * s, 0.016 * s)
      oval('#e9bb59', x, 2.714 * s, z + 0.32 * s, 0.05 * s, 0.05 * s, 0.05 * s)
    }
  }
  const buildings = [
    [-2.57, 6.1, 0.83, '#ef553a', 1],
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
  grove({ scene, land, b, buildings, random: rand, rock, post, oval, base, cone })
  // Bridge piers and rails follow the slope of the road.
  for (let side of [-1, 1]) {
    const z = 0.24 + 0.53 * side
    const height = (i) => 0.59 + 0.76 * Math.sin((Math.PI * i) / 15)
    for (let i = 0; i <= 15; i++) {
      const x = -7.88 + 0.22 * i,
        y = height(i)
      block('#815335', x, (y - 0.64) / 2, z, 0.06, y + 0.64, 0.06)
      if (i % 3 === 0) {
        block('#ad793c', x, y, z, 0.12, 0.11, 0.12)
        oval('#d8af64', x, y + 0.09, z, 0.05, 0.064, 0.05)
      }
      if (i !== 15) {
        const dy = height(i + 1) - y
        for (const off of [0, -0.15])
          block(
            '#f0c08b',
            x + 0.11,
            y + dy / 2 + off,
            z,
            Math.hypot(0.22, dy) + 0.02,
            0.049,
            0.067,
            0,
            Math.atan2(dy, 0.22),
          )
      }
    }
  }
  const mat = new T.MeshStandardMaterial({ map: atlas(b.nodes), roughness: 0.44, metalness: 0.05 })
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
        '#bc8f54',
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
    if (n.y > 0.25 || land.ground(n.x, n.z) < -0.04) {
      const foot = land.ground(n.x, n.z)
      if (foot < h - 0.22) {
        for (const side of [-1, 1])
          post(
            '#926741',
            n.x - side * 0.32 * Math.sin(angle),
            (foot + h - 0.09) * 0.5,
            n.z + side * 0.32 * Math.cos(angle),
            0.057,
            h - 0.08 - foot,
            0.057,
          )
      }
    }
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
  const { wheel, surface: faceMesh, housing } = dial(scene, texture(face()), wx, wz, r)
  for (const { geo, list } of batches.values()) {
    const group = new T.InstancedMesh(geo, geo.userData.material || solid, list.length)
    list.forEach(([matrix, c], i) => {
      group.setMatrixAt(i, matrix)
      group.setColorAt(i, c)
    })
    group.castShadow = group.receiveShadow = true
    scene.add(group)
  }

  const dock = jetty(scene)
  const boats = [
    sailboat(scene, 3.114, 3.42, 0.72, -0.41),
    sailboat(scene, -3.61, 1.83, 0.67, 0.32),
    sailboat(scene, -7.33, 2.29, 0.89, 0.84),
    sailboat(scene, 6.8, 1.91, 0.57, -0.47),
  ]
  const cars = []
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
    while (cars.length < people.length) cars.push(motor(scene, colours[cars.length]))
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
        group.position.set(-0.18, 0.331, 6.47)
        group.scale.setScalar(2.49)
        group.rotation.y = -0.72
      }
    })
    dock.visible = home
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
    renderer.shadowMap.needsUpdate = true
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
      angle = -0.21
      tilt = 0.635
      zoom = 1
      follow = true
      overview = false
    } else if (animate || !g.spin) {
      centre()
    }
    if (animate && g.spin) {
      const now = performance.now(),
        end = ((g.spin.value - 1) * tau) / 10
      turnWheel = { now, from: wheel.rotation.y, to: end + tau * 4, cut: true }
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
    if (dragged || turnWheel?.cut) return
    ray.setFromCamera({ x: (2 * e.clientX) / innerWidth - 1, y: 1 - (2 * e.clientY) / innerHeight }, camera)
    const hit = ray.intersectObjects(
      [faceMesh, housing, surface, ...cars.filter((c) => c.group.visible).map((c) => c.group)],
      true,
    )[0]
    if (!hit) return
    if (hit.object === surface) onTap('tile', Math.floor(hit.faceIndex / 2))
    else if (hit.object === faceMesh || hit.object.parent === housing) {
      if (home)
        turnWheel = {
          now: performance.now(),
          from: wheel.rotation.y,
          to: wheel.rotation.y + tau * (4 + rand()),
        }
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
  const spinCamera = camera.clone()
  let slowFrames = 0,
    economy = false
  let first = true,
    lastFrame = 0
  function frame(t) {
    requestAnimationFrame(frame)
    if (document.hidden) return
    if (!move && !turnWheel && dirty <= 0) {
      if (reduced || economy || t - lastFrame < (home ? 38 : 60)) return
    }
    if (!economy && lastFrame && dirty > 0) {
      slowFrames = t - lastFrame > 108 ? slowFrames + 1 : 0
      if (slowFrames >= 4) {
        economy = true
        renderer.setPixelRatio(Math.min(devicePixelRatio, 1.15))
        dirty = 2
      }
    }
    const dt = t - lastFrame
    lastFrame = t
    dirty--
    const wide = innerWidth > 780 && innerWidth / innerHeight > 1.03
    const closeup = turnWheel?.cut && t - turnWheel.now < 1190
    if (turnWheel) {
      const v = reduced ? 1 : clamp((t - turnWheel.now) / 990, 0, 1)
      wheel.rotation.y = T.MathUtils.lerp(turnWheel.from, turnWheel.to, 1 - (1 - v) ** 3)
      if (v >= 1 && !closeup) {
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
      if (home) goal.set(wide ? -2.2 : -0.12, 0.52, wide ? 3.03 : 3.27)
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
            ? 14.7
            : Math.max(13, 10.55 / aspect)
          : overview
            ? Math.max(48, 37 / aspect)
            : Math.max(10.1, 7.85 / aspect)),
    )
    const yaw = angle + (home && !reduced && !economy ? 0.043 * Math.sin(t / 3400) : 0)
    const k = first || reduced || economy ? 1 : 1 - Math.exp(-0.012 * Math.max(8, dt))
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
    scene.fog.near = radius + 2.4
    scene.fog.far = radius + (home ? 19 : 27)
    const active = closeup ? spinCamera : camera
    if (closeup) {
      spinCamera.aspect = aspect
      const dist = Math.max(10.3, 10.12 / aspect)
      spinCamera.position.set(wx, 0.6 + dist * 0.866, wz + dist * 0.5)
      spinCamera.lookAt(wx, 0.6, wz)
      spinCamera.updateProjectionMatrix()
      scene.fog.near = dist + 1.2
      scene.fog.far = dist + 7
    }
    active.updateMatrixWorld()
    const seconds = reduced ? 0 : t * 0.001
    boats.forEach((boat, i) => {
      boat.rotation.z = 0.055 * Math.sin(seconds * 1.7 + i)
      boat.position.y = land.level + 0.011 * Math.cos(seconds * 2.2 + i)
    })
    if (!first) land.render(active, seconds, reduced || dirty === 0 || dirty === 4)
    renderer.render(scene, active)
    if (first) {
      land.render(camera, 0, true)
      dirty = 5
    }
    if (reduced) dirty = first ? 1 : 0
    else if (economy && dirty > 1) dirty = 1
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
