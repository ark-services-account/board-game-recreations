import * as T from 'three'

export const tau = Math.PI * 2
const cream = '#fff1cb',
  pine = '#125044',
  gold = '#eab361',
  black = '#241c24',
  white = '#fffafa'
const cube = new T.BoxGeometry(),
  sphere = new T.IcosahedronGeometry(1, 1)
const tube = new T.CylinderGeometry(1, 1, 1, 10),
  spike = new T.ConeGeometry(1, 1, 8)
const painted = new T.MeshStandardMaterial({ roughness: 0.64, flatShading: true })
const up = new T.Vector3(0, 1, 0)
export function group(parent, x = 0, y = 0, z = 0) {
  const o = new T.Group()
  o.position.set(x, y, z)
  parent.add(o)
  return o
}
export function mesh(parent, geo, mat, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(geo, mat)
  o.position.set(x, y, z)
  parent.add(o)
  return o
}
// Batch the painted parts of each rigid body into one draw per primitive.
function parts(parent) {
  const buckets = new Map()
  function put(geo, c, x, y, z, w, h, d, a = 0, b = 0, q = null) {
    if (!buckets.has(geo)) buckets.set(geo, [])
    const m = new T.Matrix4().compose(
      new T.Vector3(x, y, z),
      q || new T.Quaternion().setFromEuler(new T.Euler(0, b, a)),
      new T.Vector3(w, h, d),
    )
    buckets.get(geo).push([m, new T.Color(c)])
  }
  return {
    box: (...args) => put(cube, ...args),
    ball: (...args) => put(sphere, ...args),
    cyl: (c, x, y, z, r, h) => put(tube, c, x, y, z, r, h, r),
    cone: (c, x, y, z, r, h) => put(spike, c, x, y, z, r, h, r),
    rod(c, r, x, y, z, X, Y, Z) {
      const v = new T.Vector3(X - x, Y - y, Z - z)
      put(
        tube,
        c,
        (x + X) / 2,
        (y + Y) / 2,
        (z + Z) / 2,
        r,
        v.length(),
        r,
        0,
        0,
        new T.Quaternion().setFromUnitVectors(up, v.normalize()),
      )
    },
    finish() {
      for (const [geo, items] of buckets) {
        const inst = new T.InstancedMesh(geo, painted, items.length)
        items.forEach(([m, c], i) => {
          inst.setMatrixAt(i, m)
          inst.setColorAt(i, c)
        })
        inst.castShadow = inst.receiveShadow = true
        parent.add(inst)
      }
    },
  }
}
export function ink(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d'), w, h)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}
export function panel(parent, map, x, y, z, w, h, flat = false) {
  const o = mesh(
    parent,
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map, transparent: true, side: T.DoubleSide }),
    x,
    y,
    z,
  )
  if (flat) o.rotation.x = -Math.PI / 2
  return o
}
const shade = ink(128, 128, (c) => {
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, '#0b1307be')
  g.addColorStop(0.6, '#11150955')
  g.addColorStop(1, '#10090000')
  c.fillStyle = g
  c.fillRect(0, 0, 128, 128)
})
function shadow(parent, x, y, z, w, h) {
  const o = panel(parent, shade, x, y, z, w, h, true)
  o.material.depthWrite = false
  return o
}
const coats = [
  '#ad4d27',
  '#422627',
  '#35252a',
  '#dbc4a3',
  '#80452c',
  '#984124',
  '#582817',
  '#d08548',
  '#807677',
  '#74341a',
  '#443032',
  '#d7d4cb',
]
export function miniature(parent, h, index, number) {
  const root = group(parent),
    body = group(root),
    limbs = [],
    silk = h.color,
    coat = coats[index],
    dark = index === 3 ? '#8f653f' : '#2a1b1c'
  const b = parts(body)
  const skin = ['#ffd1a1', '#c57f55', '#f1b480'][number % 3]
  shadow(root, 0, 0.008, 0, 1.8, 0.6).material.userData.shared = true
  // Barrel, quarters, shoulder, arched neck, poll and tapered muzzle.
  b.ball(coat, 0, 0.66, 0, 0.51, 0.233, 0.186)
  b.ball(coat, -0.32, 0.67, 0, 0.258, 0.244, 0.196)
  b.ball(coat, 0.324, 0.68, 0, 0.22, 0.247, 0.182)
  b.ball(coat, 0.476, 0.892, 0, 0.34, 0.173, 0.142, 1.003)
  b.ball(coat, 0.692, 1.09, 0, 0.245, 0.133, 0.119, -0.45)
  b.ball(coat, 0.824, 1.004, 0, 0.174, 0.105, 0.091, -0.6)
  b.ball(dark, 0.936, 0.945, 0, 0.077, 0.082, 0.09, -0.5)
  b.ball(cream, 0.818, 1.107, 0, 0.15, 0.015, 0.035, -0.57)
  b.ball(dark, 0.372, 1, 0, 0.293, 0.085, 0.091, 1.04)
  b.ball(dark, 0.547, 1.184, 0, 0.131, 0.063, 0.087, 0.06)
  b.ball(dark, -0.664, 0.701, 0, 0.257, 0.088, 0.082, 0.37)
  b.ball(dark, -0.889, 0.635, 0.024, 0.2, 0.06, 0.058, -0.03)
  b.ball(dark, -1.023, 0.65, 0.026, 0.102, 0.035, 0.068, 0.36)
  b.ball(black, -0.079, 0.845, 0, 0.26, 0.095, 0.209)
  b.box(silk, -0.096, 0.725, 0, 0.39, 0.265, 0.399)
  b.box(cream, -0.096, 0.601, 0, 0.393, 0.017, 0.401)
  const label = ink(128, 128, (c) => {
    c.textAlign = 'center'
    c.fillStyle = black
    c.font = '900 112px Arial'
    c.fillText(number, 64, 104)
  })
  for (const side of [-1, 1]) {
    const z = side
    b.ball(coat, 0.592, 1.24, 0.067 * z, 0.037, 0.087, 0.032, -0.11)
    b.ball(black, 0.738, 1.116, 0.113 * z, 0.027, 0.027, 0.011)
    b.ball(white, 0.746, 1.125, 0.123 * z, 0.008, 0.008, 0.005)
    b.ball(black, 0.963, 0.971, 0.079 * z, 0.017, 0.012, 0.006)
    b.rod(black, 0.014, 0.61, 1.196, 0.102 * z, 0.674, 0.966, 0.114 * z)
    b.rod(black, 0.012, 0.673, 0.97, 0.114 * z, 0.905, 0.91, 0.084 * z)
    b.rod(black, 0.017, 0.853, 1.073, 0.099 * z, 0.803, 0.92, 0.099 * z)
    b.ball(gold, 0.855, 0.933, 0.107 * z, 0.025, 0.025, 0.012)
    b.rod('#532821', 0.009, 0.858, 0.931, 0.105 * z, 0.277, 0.913, 0.152 * z)
    const n = panel(body, label, -0.134, 0.737, 0.202 * z, 0.22, 0.22)
    if (z < 0) n.rotation.y = Math.PI
    for (const front of [false, true]) {
      const pivot = group(body, front ? 0.347 : -0.347, 0.635, z * 0.099)
      const leg = parts(pivot),
        k = front ? 0.045 : -0.071,
        foot = front ? 0.08 : 0.002
      leg.ball(coat, 0, -0.095, 0, 0.095, 0.18, 0.078, front ? 0.11 : -0.35)
      leg.rod(coat, 0.051, 0, -0.15, 0, k, -0.326, 0)
      leg.ball(coat, k, -0.321, 0, 0.052, 0.061, 0.053)
      leg.rod(dark, 0.038, k, -0.326, 0, foot, -0.53, 0)
      leg.rod(cream, 0.04, foot, -0.487, 0, foot, -0.56, 0)
      leg.box(black, foot + 0.021, -0.59, 0, 0.127, 0.07, 0.094, -0.1)
      leg.finish()
      limbs.push({ pivot, front, z })
    }
    // Bent knee, boot, stirrup, striped sleeve and gloves.
    b.rod(white, 0.065, -0.098, 0.968, 0.106 * z, 0.142, 0.818, 0.207 * z)
    b.rod(black, 0.049, 0.141, 0.818, 0.212 * z, 0.049, 0.616, 0.218 * z)
    b.rod(black, 0.052, 0.049, 0.616, 0.218 * z, 0.136, 0.602, 0.218 * z)
    b.rod(gold, 0.011, 0.041, 0.553, 0.238 * z, 0.177, 0.553, 0.238 * z)
    b.rod(silk, 0.062, 0.173, 1.095, 0.108 * z, 0.142, 0.948, 0.172 * z)
    b.rod(white, 0.051, 0.142, 0.948, 0.172 * z, 0.321, 0.934, 0.154 * z)
    b.rod(silk, 0.053, 0.181, 0.947, 0.17 * z, 0.243, 0.938, 0.16 * z)
    b.ball(black, 0.327, 0.939, 0.157 * z, 0.053, 0.048, 0.045)
  }
  b.ball(white, -0.105, 0.976, 0, 0.138, 0.092, 0.147)
  b.ball(silk, 0.054, 1.071, 0, 0.24, 0.13, 0.143, 0.44)
  b.ball(white, 0.065, 1.074, 0, 0.051, 0.139, 0.15, 0.44)
  b.ball(skin, 0.296, 1.211, 0, 0.126, 0.14, 0.118, -0.25)
  b.ball(black, 0.337, 1.235, 0, 0.112, 0.055, 0.136, -0.175)
  b.ball(silk, 0.278, 1.31, 0, 0.159, 0.129, 0.153, -0.27)
  b.ball(silk, 0.374, 1.292, 0, 0.129, 0.023, 0.156, -0.2)
  b.ball(cream, 0.26, 1.437, 0, 0.032, 0.027, 0.032)
  b.finish()
  const base = parts(root)
  base.ball('#523420', 0, 0.026, 0, 0.72, 0.045, 0.222)
  base.ball(gold, 0, 0.044, 0, 0.712, 0.04, 0.216)
  base.ball(silk, 0, 0.057, 0, 0.69, 0.041, 0.209)
  base.finish()
  body.position.y = 0.075
  return {
    root,
    body,
    limbs,
    run(phase, strength) {
      body.position.y = 0.075 + (0.068 + 0.068 * Math.sin(phase * 2)) * strength
      body.rotation.z = strength * 0.049 * Math.cos(phase)
      for (const { pivot, front, z } of limbs)
        pivot.rotation.z =
          z * (front ? 0.23 : -0.21) + strength * 0.75 * Math.sin(phase + (front ? 0 : 3.45) + z * 0.74)
    },
  }
}

export function point(board, progress, d = 0) {
  const t = (tau * progress) / board.sectors,
    { radius_x: a, radius_z: b } = board.track
  const x = Math.cos(t),
    z = Math.sin(t),
    len = Math.hypot(b * x, a * z)
  const exact = board.waypoints[progress]
  return [
    (exact?.x ?? a * x) + (d * b * x) / len,
    (exact?.z ?? b * z) + (d * a * z) / len,
    Math.atan2(-b * x, -a * z),
  ]
}
function oval(parent, board, d, height, y, mat) {
  const { radius_x: a, radius_z: b } = board.track
  const o = mesh(parent, new T.CylinderGeometry(1, 1, height, 144), mat, 0, y, 0)
  o.scale.set(a + d, 1, b + d)
  o.receiveShadow = true
  return o
}
const enamel = (color, metalness = 0) => new T.MeshStandardMaterial({ color, metalness, roughness: 0.53 })
function grain(wood) {
  const map = ink(512, 512, (c, w, h) => {
    const img = c.createImageData(w, h)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = 4 * (y * w + x),
          wave = y + 0.9 * Math.sin(x * 0.024 + y * 0.09) + 2 * Math.sin(x * 0.011 + y * 0.04)
        const light = wood
          ? 0.88 + 0.06 * Math.cos(wave * 1.9) + 0.044 * Math.sin(wave * 0.41) + 0.13 * Math.random()
          : 0.8 + 0.25 * Math.random() + 0.09 * (Math.floor(x / 64) % 2)
        const rgb = wood ? [83, 51, 38] : [108, 157, 72]
        rgb.forEach((v, k) => (img.data[i + k] = light * v))
        img.data[i + 3] = 255
      }
    c.putImageData(img, 0, 0)
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(wood ? 6 : 2, wood ? 9 : 1)
  return map
}
export function course(parent, board) {
  const scene = group(parent)
  const wood = mesh(
    scene,
    new T.PlaneGeometry(100, 100),
    new T.MeshStandardMaterial({ map: grain(true) }),
    0,
    -0.55,
    0,
  )
  wood.rotation.x = -Math.PI / 2
  wood.receiveShadow = true
  shadow(scene, 0, -0.545, 0, 26, 17)
  oval(scene, board, 1.51, 0.46, -0.31, enamel('#492a20'))
  oval(scene, board, 1.525, 0.044, -0.37, enamel('#ca8644', 0.42))
  oval(scene, board, 1.54, 0.079, -0.098, enamel('#ebb967', 0.45))
  oval(scene, board, 1.46, 0.058, -0.029, new T.MeshStandardMaterial({ map: grain(false) }))
  oval(scene, board, -1.16, 0.015, 0, enamel('#367b4c'))
  let p = parts(scene)
  const numbers = []
  // Continuous twin rails and individual cream posts.
  for (const d of [-1.105, 1.1]) {
    for (let i = 0; i < 144; i++) {
      const [x, z] = point(board, i / 8, d),
        [X, Z] = point(board, (i + 1) / 8, d)
      if (!(d > 0 && i >= 22 && i < 50)) {
        if (i % 2 === 0) p.cyl(cream, x, 0.116, z, 0.025, 0.234)
        p.rod(cream, 0.031, x, 0.23, z, X, 0.23, Z)
        p.rod('#dfd3ae', 0.016, x, 0.101, z, X, 0.101, Z)
      }
      p.rod('#e2cb8b', 0.023, x, 0.012, z, X, 0.012, Z)
    }
  }
  for (let i = 0; i < 18; i++) {
    const [x, z] = point(board, i, -1.53),
      col = ['#f7b953', '#8cdebc', '#abcbff'][Math.floor(i / 6)]
    p.cyl('#153e35', x, 0.044, z, 0.323, 0.078)
    p.cyl(col, x, 0.09, z, 0.296, 0.029)
    const num = ink(128, 128, (c) => {
      c.fillStyle = '#102e27'
      c.font = 'bold 87px Arial'
      c.textAlign = 'center'
      c.fillText(i, 64, 95)
    })
    numbers.push(panel(scene, num, x, 0.11, z, 0.51, 0.51, true))
    const [a, b] = point(board, i, -1.08),
      [A, B] = point(board, i, 1.08)
    p.rod('#e6dfaa', 0.012, a, 0.002, b, A, 0.002, B)
    if (i === 0)
      for (let j = 0; j < 16; j++)
        for (let k = 0; k < 2; k++)
          p.box((j + k) % 2 ? white : black, 6.97 + j * 0.137, 0.016, k * 0.137 - 0.068, 0.137, 0.013, 0.137)
  }
  for (const x of [6.87, 9.13]) {
    p.cyl(cream, x, 0.71, 0, 0.051, 1.42)
    p.ball(gold, x, 1.48, 0, 0.088, 0.088, 0.088)
    for (let k = 0; k < 4; k++) p.cyl('#b72f29', x, k * 0.25 + 0.2, 0, 0.053, 0.1)
  }
  p.finish()
  const gantry = group(scene)
  p = parts(gantry)
  p.box(pine, 8, 1.235, 0, 2.36, 0.389, 0.097)
  p.box(gold, 8, 1.43, 0, 2.39, 0.035, 0.12)
  const finish = ink(512, 96, (c) => {
    c.fillStyle = cream
    c.font = 'bold 72px Georgia'
    c.textAlign = 'center'
    c.fillText('F I N I S H', 256, 73)
  })
  panel(gantry, finish, 8, 1.236, 0.051, 2, 0.35)
  panel(gantry, finish, 8, 1.236, -0.051, 2, 0.35).rotation.y = Math.PI
  p.finish()
  const stand = group(scene)
  p = parts(stand)
  // Grandstand, two tiers of seats, striped awnings and clock pavilion.
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (const side of [-1, 1]) {
    const x = side * 1.94
    p.box('#923f2c', x, 0.415, -1.6, 2.97, 0.85, 1.18)
    for (const floor of [0, 0.64]) {
      for (let j = 0; j < 3; j++) {
        p.box('#31433e', x, 0.25 + floor + j * 0.104, -0.825 - 0.209 * j, 2.94, 0.215, 0.23)
        for (let i = 0; i < 24; i++) {
          const u = x - 1.364 + i * 0.118,
            v = 0.437 + floor + j * 0.104,
            w = -0.833 - 0.209 * j
          if (random() < 0.12) continue
          p.cyl(
            [cream, '#a53524', pine, '#38597d', gold, '#e7bebb'][Math.floor(random() * 6)],
            u,
            v,
            w,
            0.05,
            0.143,
          )
          p.ball(random() < 0.4 ? '#ac6d43' : '#fac596', u, v + 0.096, w, 0.045, 0.053, 0.045)
        }
      }
      p.box(cream, x, 0.345 + floor, -0.67, 3.04, 0.07, 0.068)
      for (let i = 0; i <= 8; i++) p.cyl(cream, x - 1.5 + i * 0.375, 0.333 + floor, -0.67, 0.017, 0.15)
    }
    for (let i = 0; i <= 6; i++) p.cyl(cream, x - 1.5 + i * 0.5, 0.877, -0.744, 0.035, 1.73)
    p.box(cream, x, 1.65, -1.326, 3.22, 0.091, 1.62)
    for (let j = 0; j < 21; j++)
      p.box(j % 2 ? '#277063' : pine, x - 1.5 + j * 0.15, 1.744, -1.32, 0.154, 0.111, 1.62)
    p.box(gold, x, 1.719, -0.505, 3.2, 0.063, 0.043)
    p.box(cream, x, 1.814, -1.27, 3.17, 0.072, 0.158)
  }
  p.box('#a84d34', 0, 1.054, -1.307, 1, 2.1, 1.35)
  for (const y of [0.18, 0.79, 1.36, 2.05]) p.box(cream, 0, y, -1.307, 1.09, 0.087, 1.42)
  for (const x of [-0.415, 0.415]) p.box(cream, x, 1.026, -0.62, 0.071, 2.05, 0.1)
  for (const y of [0.483, 1.071])
    for (const x of [-0.23, 0, 0.23]) p.box(pine, x, y, -0.625, 0.157, 0.378, 0.04)
  p.cone(pine, 0, 2.39, -1.303, 0.9, 0.66)
  const clock = ink(256, 256, (c) => {
    c.beginPath()
    c.arc(128, 128, 126, 0, tau)
    c.fillStyle = gold
    c.fill()
    c.beginPath()
    c.arc(128, 128, 114, 0, tau)
    c.fillStyle = cream
    c.fill()
    c.translate(128, 128)
    c.fillStyle = pine
    for (let i = 0; i < 12; i++) {
      c.rotate(tau / 12)
      c.fillRect(-4, 91, 8, 14)
    }
    c.rotate(-1)
    c.fillRect(-6, -65, 12, 71)
    c.rotate(2)
    c.fillRect(-5, -87, 10, 91)
  })
  panel(stand, clock, 0, 1.712, -0.588, 0.564, 0.564)
  for (const x of [-3.26, -1.35, 0, 1.35, 3.26]) {
    const y = x ? 2.55 : 3.31
    p.cyl(cream, x, y - 0.471, -1.28, 0.017, 0.95)
    p.ball(gold, x, y, -1.28, 0.042, 0.042, 0.042)
    p.box(x ? '#cd4a32' : gold, x + 0.225, y - 0.164, -1.28, 0.45, 0.229, 0.025)
    p.box(cream, x + 0.15, y - 0.164, -1.257, 0.051, 0.229, 0.025)
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 22; i++) {
      const x = side * (3.7 + random() * 1.76),
        z = (random() - 0.61) * (5.55 - Math.abs(x)) * 1.49
      const h = 0.42 + random() * 0.86
      p.cyl('#66351f', x, h * 0.34, z, 0.052, h * 0.68)
      p.ball(['#275633', '#548233', '#407447', '#779a35'][i % 4], x, h * 0.71, z, 0.185, h * 0.526, 0.194)
    }
    for (let j = 0; j < 32; j++) {
      const x = side * (0.18 + j * 0.118)
      p.box('#194732', x, 0.13, -0.244, 0.128, 0.225, 0.284)
      p.ball(j % 3 ? '#efbe61' : '#e86f62', x, 0.262, -0.218, 0.064, 0.054, 0.057)
    }
  }
  p.finish()
  return { stand, gantry, numbers }
}
