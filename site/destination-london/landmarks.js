import * as T from 'three'
import { mesh } from './models.js'

const pi = Math.PI,
  tau = 2 * pi,
  sides = [-1, 1]
const limestone = '#e1d6bc',
  trim = '#fff2d6',
  sandstone = '#c19560',
  slate = '#3b4656',
  lead = '#657986',
  bronze = '#416b64',
  gold = '#e7aa37',
  glass = '#263e50',
  pale = '#97c3ca',
  brick = '#a54b35',
  red = '#cc2532',
  steel = '#247baf',
  white = '#fbfcf6'
const cube = new T.BoxGeometry(),
  cylinder = new T.CylinderGeometry(0.5, 0.5, 1, 16)
const roof = new T.CylinderGeometry(0.035, 0.707, 1, 4).rotateY(pi / 4)
const spire = new T.ConeGeometry(0.5, 1, 12),
  globe = new T.SphereGeometry(0.5, 12, 8)
const dome = new T.SphereGeometry(0.5, 32, 12, 0, tau, 0, pi / 2)
const rim = new T.TorusGeometry(0.5, 0.0065, 6, 96)
const leaves = new T.IcosahedronGeometry(0.5, 1)
const pediment = new T.CylinderGeometry(0.57735, 0.57735, 1, 3).rotateX(-pi / 2)
const curve = new T.CylinderGeometry(0.5, 0.5, 1, 20, 1, false, -pi / 2, pi).rotateX(-pi / 2)
const cache = new Map()
function finish(colour) {
  const type = [bronze, gold, lead, steel].includes(colour)
    ? 'metal'
    : [glass, pale].includes(colour)
      ? 'glazing'
      : 'stone'
  if (!cache.has(type))
    cache.set(
      type,
      new T.MeshStandardMaterial({
        roughness: type === 'metal' ? 0.41 : type === 'glazing' ? 0.22 : 0.8,
        metalness: type === 'metal' ? 0.35 : type === 'glazing' ? 0.19 : 0,
      }),
    )
  return cache.get(type)
}
// Dimensions are in model metres. All copies of a primitive with the same finish
// share a draw call, including the window reveals and balustrades.
function workshop(group) {
  const parts = new Map(),
    matrix = new T.Matrix4(),
    local = new T.Object3D()
  let id, detail
  function begin(key, x, y, z, scale, yaw = 0, close = false) {
    id = key
    detail = close
    matrix
      .makeRotationY(yaw)
      .scale(new T.Vector3(scale, scale, scale))
      .setPosition(x, y, z)
  }
  function add(shape, col, x, y, z, w, h, d, ry = 0, rz = 0, rx = 0) {
    const mat = finish(col),
      key = shape.id + '-' + mat.id
    if (!parts.has(key)) parts.set(key, { shape, mat, rows: [] })
    local.position.set(x, y, z)
    local.scale.set(w, h, d)
    local.rotation.set(rx, ry, rz, 'YXZ')
    local.updateMatrix()
    parts.get(key).rows.push([local.matrix.clone().premultiply(matrix), col, id])
  }
  function build() {
    for (const { shape, mat, rows } of parts.values()) {
      const obj = new T.InstancedMesh(shape, mat, rows.length)
      obj.castShadow = obj.receiveShadow = true
      obj.userData.places = []
      rows.forEach(([transform, col, owner], i) => {
        obj.setMatrixAt(i, transform)
        obj.setColorAt(i, new T.Color(col))
        obj.userData.places.push(owner)
      })
      group.add(obj)
    }
    parts.clear()
  }
  const box = (...args) => add(cube, ...args)
  const drum = (col, x, y, z, w, h, d = w, ...r) => add(cylinder, col, x, y, z, w, h, d, ...r)
  const ball = (col, x, y, z, w, h = w, d = w) => add(globe, col, x, y, z, w, h, d)
  function rod(col, x, y, z, u, v, w, r) {
    const a = u - x,
      b = v - y,
      c = w - z
    box(
      col,
      (x + u) / 2,
      (y + v) / 2,
      (z + w) / 2,
      Math.hypot(a, b, c),
      r,
      r,
      Math.atan2(-c, a),
      Math.atan2(b, Math.hypot(a, c)),
    )
  }
  function clock(x, y, z, r, angle = 0) {
    const cv = clockFace()
    const m = mesh(group, clockPlane, cv, 0, 0, 0)
    m.matrixAutoUpdate = false
    m.matrix
      .makeRotationY(angle)
      .scale(new T.Vector3(2 * r, 2 * r, 1))
      .setPosition(x, y, z)
      .premultiply(matrix)
    m.castShadow = m.receiveShadow = false
    m.userData.stop = id
  }
  return {
    begin,
    build,
    add,
    box,
    drum,
    ball,
    rod,
    clock,
    get detail() {
      return detail
    },
  }
}
const clockPlane = new T.PlaneGeometry(1, 1)
let clockInk
function clockFace() {
  if (clockInk) return clockInk
  const cv = document.createElement('canvas')
  cv.width = cv.height = 384
  const c = cv.getContext('2d')
  c.translate(192, 192)
  for (const [r, col] of [
    [190, '#78552b'],
    [182, gold],
    [173, '#142440'],
    [166, '#fff9db'],
    [113, '#223859'],
    [106, '#fff9df'],
  ]) {
    c.fillStyle = col
    c.beginPath()
    c.arc(0, 0, r, 0, tau)
    c.fill()
  }
  c.fillStyle = '#142440'
  c.textAlign = 'center'
  c.font = 'bold 37px Georgia'
  for (const num of ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']) {
    c.fillText(num, 0, -126, 58)
    c.fillRect(-1, -165, 2, 6)
    c.rotate(tau / 12)
  }
  for (const a of [-0.99, 1.03]) {
    c.save()
    c.rotate(a)
    c.fillRect(-6, -(a < 0 ? 90 : 133), 12, a < 0 ? 111 : 154)
    c.restore()
  }
  c.fillStyle = gold
  c.beginPath()
  c.arc(0, 0, 11, 0, tau)
  c.fill()
  const map = new T.CanvasTexture(cv)
  map.colorSpace = T.SRGBColorSpace
  return (clockInk = new T.MeshBasicMaterial({ map, alphaTest: 0.5, side: T.DoubleSide }))
}

function westminster(k) {
  const { box, add, clock, ball, rod } = k
  const stone = '#c59b5c',
    light = '#f5d696'
  box(stone, 0, 27, 0, 14, 54, 14)
  for (const side of sides) {
    for (let i = -3; i <= 3; i++) {
      const x = i * 2
      for (const [y, h] of [
        [15, 22],
        [40, 22],
        [70, 7],
      ]) {
        box(glass, x, y, side * 7.02, 1.2, h, 0.32)
        box(glass, side * 7.02, y, x, 0.32, h, 1.2)
        box(light, x + 0.78, y, side * 7.3, 0.4, h, 0.68)
        box(light, side * 7.3, y, x + 0.78, 0.68, h, 0.4)
      }
      if (k.detail)
        for (let y = 6; y < 53; y += 4) {
          box(stone, x, y, side * 7.2, 1.7, 0.44, 0.36)
          box(stone, side * 7.2, y, x, 0.36, 0.44, 1.7)
        }
    }
  }
  for (const y of [3, 26, 29, 51, 53, 65, 67, 73]) {
    box(light, 0, y, 0, 16, 1.25, 16)
    box('#755032', 0, y - 0.78, 0, 15.7, 0.3, 15.7)
  }
  box(stone, 0, 59, 0, 15.4, 11, 15.4)
  box(slate, 0, 70, 0, 13.7, 6, 13.7)
  for (let i = 0; i < 4; i++) {
    const a = (i * pi) / 2
    clock(7.78 * Math.sin(a), 59, 7.78 * Math.cos(a), 5.5, a)
    if (i < 2)
      for (const side of sides) {
        const x = side * 7,
          z = (i % 2 ? 1 : -1) * 7
        box(light, x, 36, z, 1.36, 72, 1.36)
        add(roof, gold, x, 76, z, 1.7, 7, 1.7)
      }
  }
  add(roof, '#263a45', 0, 80, 0, 15.6, 14, 15.6)
  for (const a of sides) for (const b of sides) rod(gold, 7.6 * a, 73, 7.6 * b, a, 87, b, 0.55)
  if (k.detail)
    for (const s of sides) {
      for (const i of [-1, 0, 1]) {
        for (const turn of [false, true]) {
          const u = i * 3.3,
            v = 5.6 * s
          const block = (col, y, w, h, d) =>
            box(col, turn ? v : u, y, turn ? u : v, w, h, d, turn ? pi / 2 : 0)
          block(gold, 77, 1.88, 3, 1.17)
          block(glass, 77, 1.19, 2.5, 1.29)
          add(roof, gold, turn ? v : u, 79, turn ? u : v, 2, 2, 2)
        }
      }
      for (let i = -6; i <= 6; i++) {
        box(gold, i, 66, s * 7.9, 0.24, 2.4, 0.27)
        box(gold, s * 7.9, 66, i, 0.27, 2.4, 0.24)
      }
    }
  box(gold, 0, 86, 0, 5, 1.2, 5)
  add(roof, slate, 0, 90, 0, 5, 8, 5)
  ball(gold, 0, 94, 0, 1.7)
  box(gold, 0, 95, 0, 0.42, 3, 0.42)
  // The Palace of Westminster wing at the foot of the clock.
  for (const j of [-1, 1]) {
    box(stone, j * 16, 8, 0, 17, 16, 11)
    box(light, j * 16, 16, 0, 18, 1, 12)
    add(roof, slate, j * 16, 19, 0, 18, 6, 12)
    for (let i = 0; i < 6; i++)
      for (const s of sides) {
        const x = j * (9 + i * 2.6)
        box(glass, x, 9, s * 5.56, 1.42, 9, 0.3)
        if (k.detail) {
          box(light, x, 9, s * 5.78, 0.23, 9, 0.15)
          for (const y of [6, 11]) box(stone, x, y, s * 5.79, 1.63, 0.42, 0.21)
          box(light, x + 1.1, 9, s * 5.7, 0.39, 18, 0.73)
          add(roof, gold, x + 1.1, 19, s * 5.7, 0.85, 3, 0.99)
        }
      }
  }
}
function eye(k) {
  const { add, rod, box, drum, ball } = k
  const ice = '#eaf5f7',
    silver = '#bdcdd9'
  box(lead, 0, 1, 0, 60, 2, 19)
  for (const j of sides) {
    rod(white, 27 * j, 1, 7, 0, 73, 3, 4.3)
    rod(silver, 28 * j, 1, -9, 0, 73, -3, 1.1)
    add(rim, ice, 0, 72, 2 * j, 116, 116, 116)
  }
  add(rim, white, 0, 72, 0, 121, 121, 121)
  for (let i = 0; i < 32; i++) {
    const a = (i * tau) / 32,
      x = Math.cos(a),
      y = Math.sin(a)
    const u = Math.cos(a + pi / 32),
      v = Math.sin(a + pi / 32)
    for (const j of sides) {
      rod(silver, 0, 72, j * 4, x * 58, 72 + y * 58, j * -2, k.detail ? 0.32 : 0.52)
      rod(white, x * 58, 72 + y * 58, j * 2, u * 60, 72 + v * 60, 0, 1.05)
      rod(white, x * 60, 72 + y * 60, 0, x * 58, 72 + y * 58, j * 2, 0.84)
    }
    const cx = x * 62.2,
      cy = 72 + y * 62.2
    ball(i === 25 ? red : '#508598', cx, cy, 0, 7.6, 4.7, 5)
    box(ice, cx, cy - 1.1, 0, 6.7, 0.7, 4.7)
    if (k.detail) {
      box(white, cx, cy + 1.75, 0, 5, 0.7, 3.55)
      for (const j of sides) box(white, cx + j * 1.9, cy, 0, 0.31, 3.6, 4.8)
    }
  }
  drum(lead, 0, 72, 0, 9, 15, 9, 0, 0, pi / 2)
  ball(white, 0, 72, 0, 8, 8, 18)
}
function bridge(k) {
  const { box, rod, add, ball } = k
  const blue = '#278bc3',
    grey = '#bcb298',
    green = '#405d65'
  // The through road remains open between the four piers.
  for (const s of sides) {
    const x = s * 40
    for (const j of sides) {
      const z = j * 21
      if (k.detail) {
        for (let i = 1; i <= 6; i++) {
          const span = i * 0.64
          box(limestone, x, 19 + i * 1.4, j * (17 - span / 2), 13, 1.45, span)
        }
        for (let i = 0; i < 12; i++) box(limestone, x, i * 2.25 + 1, z + j * 4, 15, 0.27, 0.56)
      }
      box(grey, x, 15, z, 15, 30, 8)
      box(limestone, x, 4, z, 18, 8, 10)
      for (const a of sides)
        for (const b of sides) {
          const u = x + a * 7,
            v = z + b * 3.7
          box(trim, u, 26, v, 2.5, 52, 2.5)
          add(roof, green, u, 56, v, 3.6, 9, 3.6)
          ball(gold, u, 61, v, 1.4)
        }
      for (const y of [12, 23, 32, 44]) box(trim, x, y, z, 17, 1.5, 10)
      for (const a of [-1, 0, 1])
        for (const y of [17, 28, 37]) box(glass, x + 4 * a, y, z + j * 4.21, 2.3, 5, 0.6)
      if (s === 1)
        for (const a of sides) {
          box(steel, 0, 40, j * 16 + a, 68, 1.2, 1)
          box(blue, 0, 44, j * 16 + a, 70, 1.3, 1)
        }
      if (s === 1) box(glass, 0, 42, j * 16, 68, 3.5, 2)
      if (s === 1 && k.detail)
        for (let i = -30; i < 30; i += 4) rod(white, i, 40, j * 17.2, i + 4, 44, j * 17.2, 0.48)
      if (s === 1) for (let i = -30; i <= 30; i += 4) box(white, i, 42, j * 17.15, 0.6, 4, 0.55)
      for (let i = 0; i < 10; i++) {
        const a = i / 10,
          b = (i + 1) / 10
        const y = (t) => 6 + 34 * t * t
        rod(blue, s * (84 - 36 * a), y(a), j * 19, s * (84 - 36 * b), y(b), j * 19, 2.1)
        box(blue, s * (84 - 36 * a), y(a) / 2, j * 19, 0.87, y(a), 0.85)
      }
    }
    box(grey, x, 36, 0, 14, 17, 43)
    for (const j of sides) {
      if (j === 1) box(trim, x, 29, 0, 17, 2, 48)
      for (let i = -3; i <= 3; i++) box(glass, x + j * 7.2, 36, 4 * i, 0.6, 7, 2.4)
    }
    if (k.detail)
      for (const j of sides) {
        for (let i = -4; i <= 4; i++) {
          box(trim, x + j * 7.19, 37, 4 * i + 2, 0.9, 14, 0.78)
          box(grey, x + j * 7.12, 48, 5 * i, 2, 2, 2.5)
        }
        for (let i = -2; i <= 2; i++) box(gold, x + j * 7.72, 31, 5 * i, 0.45, 0.45, 5)
      }
    box(trim, x, 46, 0, 17, 2, 49)
    add(roof, green, x, 54, 0, 17, 15, 37)
    box(gold, x, 62, 0, 1, 5, 1)
    if (s === 1)
      for (const z of [-18, 18]) {
        box(blue, 0, 1.5, z, 169, 3, 1.5)
        box(white, 0, 3.5, z, 169, 0.65, 1.6)
      }
  }
  if (k.detail) {
    box('#606b77', 0, -0.35, 0, 171, 1, 36)
    for (let i = -80; i <= 80; i += 7) box(white, i, 0.2, 0, 4, 0.15, 0.44)
  }
}

function cross(k, x, y, z, r) {
  k.box(gold, x, y, z, r * 0.14, r, r * 0.14)
  k.box(gold, x, y + r * 0.13, z, r * 0.64, r * 0.14, r * 0.14)
}
function rotunda(k, x, y, z, r) {
  const { drum, add, box, ball, rod } = k
  drum(limestone, x, y + 0.27 * r, z, r, 0.54 * r)
  for (let i = 0; i < 24; i++) {
    const a = (i * tau) / 24,
      b = a + pi / 24
    drum(trim, x + 0.51 * r * Math.sin(a), y + 0.25 * r, z + 0.51 * r * Math.cos(a), r * 0.059, r * 0.49)
    box(
      glass,
      x + 0.499 * r * Math.sin(b),
      y + 0.25 * r,
      z + 0.499 * r * Math.cos(b),
      r * 0.075,
      r * 0.29,
      r * 0.016,
      b,
    )
  }
  for (const [h, w, col] of [
    [0, 1.13, trim],
    [0.48, 1.13, trim],
    [0.54, 1.04, lead],
    [0.61, 0.98, trim],
    [1.12, 0.28, lead],
    [1.32, 0.22, limestone],
  ])
    drum(col, x, y + h * r, z, w * r, r * 0.055)
  add(dome, '#708893', x, y + 0.626 * r, z, 0.978 * r, 1.05 * r, 0.978 * r)
  if (k.detail)
    for (let i = 0; i < 24; i++) {
      const a = (i * tau) / 24
      function point(j) {
        const t = (j * pi) / 18,
          rad = 0.493 * r * Math.cos(t)
        return [x + Math.sin(a) * rad, y + (0.627 + 0.529 * Math.sin(t)) * r, z + Math.cos(a) * rad]
      }
      for (let j = 0; j < 8; j++) rod('#92a6ab', ...point(j), ...point(j + 1), 0.012 * r)
    }
  drum(trim, x, y + 1.23 * r, z, r * 0.19, r * 0.23)
  for (let i = 0; i < 8; i++) {
    const angle = (i * pi) / 4
    box(
      slate,
      x + 0.098 * r * Math.sin(angle),
      y + 1.22 * r,
      z + 0.098 * r * Math.cos(angle),
      0.041 * r,
      0.14 * r,
      0.02 * r,
      angle,
    )
  }
  add(dome, slate, x, y + 1.34 * r, z, 0.21 * r, 0.24 * r, 0.21 * r)
  ball(gold, x, y + 1.48 * r, z, 0.074 * r)
  cross(k, x, y + 1.58 * r, z, 0.166 * r)
}
function facade(k, c, x, z, w, h, d, n, levels = 3, base = 0) {
  const { box } = k
  box(c, x, base + h * 0.5, z, w, h, d)
  box(slate, x, base + h, z, w + 1, 0.9, d + 1)
  box(limestone, x, base + h - 0.8, z, w + 1.6, 1, d + 1.6)
  box('#898175', x, base + 0.6, z, w + 1.6, 1.2, d + 1.6)
  for (const side of sides) {
    for (let i = 0; i < n; i++)
      for (let l = 0; l < levels; l++) {
        const u = x + ((i + 0.5) / n - 0.5) * w,
          v = z + side * (d / 2 + 0.15),
          y = base + ((l + 0.53) * h) / levels
        const ww = (w / n) * 0.48,
          hh = (h / levels) * 0.54
        if (k.detail) {
          box(trim, u, y, v, ww + 0.83, hh + 1, 0.4)
          box(slate, u, y, v + side * 0.26, ww, hh, 0.37)
          box(limestone, u, y, v + side * 0.51, ww, 0.24, 0.3)
          box(limestone, u, y, v + side * 0.51, 0.23, hh, 0.3)
        } else box(glass, u, y, v, ww, hh, 0.5)
      }
    if (k.detail) {
      for (let l = 1; l < levels; l++) {
        const y = base + (l * h) / levels
        box('#bdae94', x, y, z + side * (d / 2 + 0.17), w, 0.52, 0.57)
        box('#bdae94', x + side * (w / 2 + 0.17), y, z, 0.57, 0.52, d)
      }
      for (const edge of sides)
        box(limestone, x + edge * (w / 2 - 0.33), base + h / 2, z + (side * d) / 2, 0.81, h, 0.61)
    }
    const bays = Math.max(2, Math.round((d * n) / w))
    for (let i = 0; i < bays; i++)
      for (let l = 0; l < levels; l++)
        box(
          glass,
          x + side * (w / 2 + 0.1),
          base + ((l + 0.53) * h) / levels,
          z + ((i + 0.5) / bays - 0.5) * d,
          0.4,
          (d / bays) * 0.48,
          (h / levels) * 0.54,
        )
  }
}
function portico(k, x, z, w, h, n) {
  const { box, drum, add } = k
  for (let i = 0; i < n; i++) {
    const u = x + w * (i / (n - 1) - 0.5) * 0.9
    drum(trim, u, h / 2, z, (w / n) * 0.46, h)
    for (const y of [1, h - 1]) box(limestone, u, y, z, (w / n) * 0.66, 1.25, (w / n) * 0.66)
  }
  box(trim, x, h, z - 1, w, 2, 7)
  add(pediment, limestone, x, h + w * 0.055, z - 1, w, w * 0.215, 6)
  for (let i = 0; i < 3; i++) box(limestone, x, i * 0.65 + 0.3, z + 1, w + 4 - 1.2 * i, 0.65, 11 - 2 * i)
}
function cathedral(k) {
  const { box, drum, add } = k
  facade(k, limestone, 0, 0, 40, 32, 81, 7)
  facade(k, limestone, 0, -4, 63, 30, 23, 11)
  box(lead, 0, 33, 0, 26, 4, 83)
  rotunda(k, 0, 34, -5, 46)
  portico(k, 0, 45, 28, 27, 7)
  for (const x of [-21, 21]) {
    facade(k, trim, x, 35, 14, 36, 14, 3)
    for (const [h, r, c] of [
      [37, 15, limestone],
      [47, 11, lead],
      [53, 8, trim],
    ])
      drum(c, x, h, 35, r, 2)
    drum(trim, x, 44, 35, 10, 15)
    for (const s of sides) box(glass, x + s * 2, 43, 39.65, 1.8, 6, 0.5)
    add(dome, lead, x, 52, 35, 9, 12, 9)
    k.ball(gold, x, 59, 35, 2)
  }
}
function gothic(k, abbey) {
  const { box, add, drum } = k
  facade(k, limestone, 0, -5, 35, 25, 70, 6, 2)
  add(roof, slate, 0, 30, -5, 37, 12, 72)
  facade(k, trim, 0, -5, 53, 22, 20, 8, 2)
  for (let i = -3; i <= 3; i++)
    for (const s of sides) {
      box(trim, s * 18, 15, i * 9 - 6, 3, 30, 2)
      box(glass, s * 17.6, 17, i * 9 - 2, 1, 12, 4)
    }
  for (const x of abbey ? [-17, 17] : [0]) {
    const z = abbey ? 24 : -6
    facade(k, limestone, x, z, 16, 58, 16, 3, 5)
    for (const s of sides)
      for (const t of sides) {
        box(trim, x + 7.5 * s, 31, z + 7.5 * t, 2, 62, 2)
        add(roof, limestone, x + 7.5 * s, 65, z + 7.5 * t, 2.5, 7, 2.5)
      }
    for (const y of [31, 46, 57]) box(trim, x, y, z, 18, 1.5, 18)
    for (const j of [-1, 1]) box(glass, x + 3 * j, 51, z + 8.2, 3.5, 8, 0.75)
  }
  drum(glass, 0, 22, 30.4, 12, 1, 12, 0, 0, pi / 2)
  for (let i = 0; i < 6; i++) box(trim, 0, 22, 31, 12, 0.6, 0.45, 0, (pi * i) / 6)
  cross(k, 0, 38, 8, 5)
}
function castle(k) {
  const { box, drum, add } = k
  facade(k, '#c8baa5', 0, 0, 49, 33, 44, 5, 3)
  for (const s of sides)
    for (const t of sides) {
      const x = s * 23,
        z = t * 21
      drum(limestone, x, 20, z, 11, 40)
      drum(trim, x, 39, z, 13, 3)
      add(dome, slate, x, 40, z, 12, 16, 12)
      drum(gold, x, 49, z, 0.7, 6)
      box(glass, x, 34, z + t * 5.5, 1.5, 4, 0.3)
    }
  for (let i = -4; i < 5; i++)
    for (const s of sides) {
      box(trim, i * 5, 34, s * 21, 2.8, 2, 2)
      box(trim, s * 24, 34, i * 4.7, 2, 2, 2.6)
    }
}
function ship(k) {
  const { box, drum, rod, ball } = k
  ball('#5d6876', 0, 5, 0, 175, 16, 28)
  box('#868e91', 0, 11, 0, 124, 6, 23)
  box(lead, 0, 16, 0, 69, 8, 19)
  for (const j of sides) {
    box('#c4c5bb', j * 20, 23, 0, 13, 13, 15)
    box(slate, j * 20, 26, 0, 14, 2, 16)
    drum('#8a968e', j * 8, 27, 0, 8, 19)
    drum(slate, j * 8, 36, 0, 8.2, 3)
    rod(slate, 28 * j, 18, 0, 28 * j, 47, 0, 1.4)
    rod(slate, 28 * j, 41, -9, 28 * j, 41, 9, 1.35)
    for (const i of [40, 55]) {
      drum(lead, i * j, 16, 0, 12, 6)
      for (const z of [-3, 0, 3]) rod(glass, i * j, 18, z, (i + 17) * j, 21, z, 1.15)
    }
  }
}
function market(k, green) {
  const { box, add } = k
  for (const j of [-1, 0, 1]) {
    const x = j * 18
    box(green ? bronze : sandstone, x, 6, 0, 17.6, 12, 41)
    add(curve, pale, x, 12, 0, 18, 14, 41)
    for (const i of [-2, -1, 0, 1, 2]) add(curve, bronze, x, 12, 9 * i, 19, 15, 1)
    for (const side of sides)
      for (let n = -1; n <= 1; n++) {
        box(glass, x + n * 5, 5, 20.6 * side, 4, 9, 0.6)
        box(n ? red : trim, x + n * 5, 9, 22 * side, 5, 0.7, 5)
      }
  }
}
function station(k, name) {
  const { box, add, clock } = k
  const hotel = name === 'St Pancras'
  const c = hotel
    ? '#af4931'
    : name === 'King’s Cross'
      ? '#c8a378'
      : name === 'Victoria Station'
        ? '#be805c'
        : limestone
  const spans = name === 'Waterloo' ? 4 : 2
  const w = spans === 4 ? 17 : 30
  for (let i = 0; i < spans; i++) {
    const x = w * (i - (spans - 1) / 2)
    box(lead, x, 6, -9, w, 12, 47)
    add(curve, pale, x, 12, -9, w, 22, 47)
    for (let z = -31; z <= 12; z += 7) add(curve, lead, x, 12, z, w + 1, 23, 1)
  }
  facade(k, c, 0, 14, spans * w + 5, hotel ? 32 : 24, 13, 11, hotel ? 4 : 3)
  for (const j of sides) {
    if (name === 'King’s Cross' || name === 'Waterloo') {
      add(curve, glass, j * 15, 9, 21, 23, 22, 0.8)
      box(glass, j * 15, 5, 21, 23, 9, 0.8)
      for (let i = -2; i <= 2; i++) box(trim, j * 15 + 4 * i, 10, 21.6, 0.64, 15, 0.55)
    } else {
      facade(k, c, j * 27, 17, 12, hotel ? 37 : 28, 12, 2)
      add(roof, slate, j * 27, hotel ? 44 : 32, 17, 14, hotel ? 14 : 9, 14)
    }
  }
  const x = hotel ? 17 : 0,
    h = hotel ? 57 : 33
  facade(k, c, x, 19, 11, h, 11, 2, 4)
  clock(x, h - 6, 24.8, 4.63)
  add(roof, hotel ? '#393c49' : lead, x, h + (hotel ? 11 : 3), 19, 13, hotel ? 22 : 6, 13)
  if (hotel)
    for (let i = -3; i <= 3; i++) {
      box(trim, i * 7, 16, 21, 1, 32, 1)
      add(roof, slate, i * 7, 36, 19, 6, 10, 8)
    }
}

function tree(k, x, z, h, i) {
  k.box('#68452d', x, h * 0.3, z, h * 0.12, h * 0.6, h * 0.12)
  const green = ['#356637', '#517e36', '#477b4a', '#739341'][i % 4]
  k.add(leaves, green, x, h * 0.7, z, h * 0.69, h * 0.84, h * 0.7)
  k.add(
    leaves,
    i % 2 ? '#83a94e' : '#61934c',
    x - h * 0.13,
    h * 0.85,
    z + h * 0.08,
    h * 0.48,
    h * 0.52,
    h * 0.51,
  )
}
function garden(k, name) {
  const { box, drum, add } = k
  const zoo = name === 'London Zoo'
  drum('#739f4e', 0, 0.36, 0, 58, 0.8, 39)
  drum('#77b4c8', 1, 0.94, 2, 35, 0.65, 14)
  for (let i = 0; i < 10; i++) {
    const a = i * 2.37
    if (zoo && Math.cos(a) > 0.45) continue
    tree(k, 22 * Math.sin(a), 15 * Math.cos(a), 9 + ((i * 7) % 11), i)
  }
  if (zoo) {
    // The angular steelwork of the Snowdon Aviary.
    const peaks = [
      [-20, 3, -5],
      [-10, 25, -6],
      [8, 11, -8],
      [16, 23, -6],
      [23, 2, -4],
    ]
    for (let i = 1; i < peaks.length; i++) {
      k.rod(white, ...peaks[i - 1], ...peaks[i], 0.75)
      for (const s of sides) k.rod(lead, ...peaks[i], peaks[i][0] + 5 * s, 1, 4, 0.55)
      if (k.detail)
        for (let j = 1; j < 10; j++) {
          const [x, y, z] = peaks[i].map((v, n) => v + ((peaks[i - 1][n] - v) * j) / 10)
          k.rod('#bdc9c9', x, y, z, x, 1, 4, 0.13)
        }
    }
    drum('#d2b177', 0, 1, 8, 32, 1, 14)
    const ochre = '#d59835'
    k.ball(ochre, -3, 9, 9, 9, 5, 4)
    k.rod(ochre, 0, 9, 9, 3, 19, 9, 1.97)
    k.ball(ochre, 4, 19, 9, 4.6, 2.5, 2.8)
    for (const s of sides) {
      for (const t of sides) k.rod(ochre, -3 + 3 * s, 9, 9 + t, -3 + 3.5 * s, 1, 9 + t, 0.71)
      k.ball(glass, 4.4, 19.5, 9 + 1.22 * s, 0.44)
      k.rod('#603422', 3, 19, 9 + s * 0.55, 3, 21, 9 + s * 0.55, 0.32)
      for (let i = 0; i < 4; i++) k.ball('#8a4d24', -5 + i * 1.6, 9 + Math.sin(i * 4), 9 + 1.76 * s, 1.55)
    }
  } else if (name === 'Regent’s Park') {
    drum(white, 0, 4, 3, 11, 7)
    add(spire, bronze, 0, 10, 3, 17, 7, 17)
  } else {
    for (let i = -3; i <= 3; i++) box(trim, i * 1.6, 3 - i * i * 0.2, 3, 1.7, 0.85, 12)
  }
}
function palace(k, name) {
  const { box, add } = k
  const royal = name === 'Buckingham Palace',
    c = royal ? '#cec3a7' : brick
  facade(k, c, 0, 0, 83, 22, 23, 17)
  for (const j of [-1, 0, 1]) {
    facade(k, c, 33 * j, 3, 18, 25, 25, 3)
    if (!royal) add(roof, slate, 33 * j, 29, 3, 20, 9, 26)
    for (const i of [-1, 1]) box(trim, 33 * j + i * 8, 13, 16, 1.25, 24, 1.3)
  }
  if (royal) {
    portico(k, 0, 18, 23, 21, 6)
    box(slate, 0, 12, 21, 16, 1, 5)
    for (let i = -7; i <= 7; i++) box(gold, i, 13, 23, 0.25, 2, 0.25)
    box(gold, 0, 32, 0, 0.6, 19, 0.6)
    box('#233360', 6, 38, 0, 12, 6, 0.5)
    for (const a of [-0.44, 0.44]) box(white, 6, 38, 0.31, 13, 0.7, 0.35, 0, a)
    box(white, 6, 38, 0.49, 2, 6, 0.23)
    box(white, 6, 38, 0.49, 12, 1.7, 0.23)
    box(red, 6, 38, 0.63, 12, 1.06, 0.22)
    box(red, 6, 38, 0.63, 1.2, 6, 0.22)
  } else for (let i = -3; i <= 3; i++) box(brick, 10 * i, 28, -6, 3, 11, 2)
}
function district(k, name) {
  const { box, drum, add, ball, rod } = k
  if (name === 'Tate Modern') {
    facade(k, '#a96746', 0, 0, 70, 29, 32, 16, 2)
    box(pale, 0, 32, -4, 62, 6, 21)
    box(brick, 0, 49, 11, 10, 98, 10)
    box('#ce8f67', 0, 49, 16, 3, 96, 1)
    box(pale, 0, 99, 11, 10, 3, 10)
  } else if (name === 'City Hall') {
    for (let i = 0; i < 11; i++) {
      const w = 44 - (i - 4) ** 2 * 0.56
      drum(i % 2 ? steel : '#43788c', 0, 2 + i * 4, 6 - i * 1.4, w, 4, w * 0.84)
      drum('#ccd8d5', 0, 4 + i * 4, 6 - i * 1.4, w + 0.6, 0.72, w * 0.84 + 0.5)
    }
  } else if (name === 'Shakespeare’s Globe') {
    for (let i = 0; i < 20; i++) {
      const a = (i * tau) / 20,
        x = Math.sin(a),
        z = Math.cos(a)
      box(trim, 16 * x, 9, 16 * z, 6.4, 18, 7, a)
      box('#5c3929', 19.6 * x, 9, 19.6 * z, 0.55, 18, 0.6, a)
      for (const y of [6, 12]) box('#5c3929', 19.5 * x, y, 19.5 * z, 6.35, 0.7, 0.57, a)
      box('#ae8044', 19 * x, 20, 19 * z, 7.68, 3, 11, a, 0, 0.53)
    }
    box(brick, 0, 12, -13, 16, 24, 12)
    add(roof, slate, 0, 27, -13, 19, 8, 14)
  } else if (name === 'London Bridge') {
    if (!k.detail)
      for (const j of sides) {
        box(limestone, 0, 3, j * 17, 88, 5, 2)
        box(lead, 0, 6, j * 17, 89, 1, 2)
        for (let i = -4; i <= 4; i++) box(trim, i * 10, 5, j * 17, 0.65, 3, 2.5)
      }
    if (k.detail) {
      box(lead, 0, 12, 0, 88, 3, 33)
      for (const j of sides) {
        box(limestone, 0, 13, j * 17, 88, 4, 2)
        box(lead, 0, 15, j * 17, 88, 1, 2)
        drum(limestone, j * 20, 6, 0, 5, 12, 39)
        for (let i = -40; i < 40; i += 6) box(white, i, 13.65, j * 5, 3, 0.24, 0.35)
      }
    }
  } else if (name === 'Barbican' || name === 'National Theatre' || name === 'Design Museum') {
    const towers = name === 'Barbican'
    for (const i of [-1, 0, 1]) {
      const n = towers ? 16 + i * 3 : 2 + i + 1,
        z = i ? 6 : -6
      box(glass, i * 20, n * 2, z, 17, n * 4, 17)
      for (let j = 0; j <= n; j++) box('#bbb6a6', i * 20, j * 4 + 0.55, z, 20, 1.7, 20)
      box('#aaa08b', i * 20 + 7, n * 2, z + 8, 3, n * 4 + 4, 4)
    }
    if (name === 'Design Museum') for (const j of sides) box(pale, j * 15, 18, 0, 32, 2, 36, 0, 0.16 * j)
  } else if (name === 'Trafalgar Square' || name === 'Piccadilly Circus') {
    const nelson = name === 'Trafalgar Square'
    drum('#afa699', 0, 2, 0, 25, 4)
    if (nelson) {
      box('#b8a886', 0, 7, 0, 11, 12, 11)
      drum(limestone, 0, 28, 0, 4, 34)
      box(bronze, 0, 46, 0, 7, 3, 7)
      box(slate, 0, 50, 0, 2.6, 6, 2.6)
      ball(slate, 0, 53, 0, 2.2)
      for (const i of sides) {
        drum(trim, 16 * i, 1, 1, 14, 2)
        drum(pale, 16 * i, 2, 1, 12, 1)
        drum(bronze, 16 * i, 5, 1, 5, 6)
      }
    } else {
      drum(bronze, 0, 8, 0, 4, 13)
      drum(bronze, 0, 9, 0, 14, 2)
      for (const j of sides) rod(bronze, 0, 15, 0, j * 5, 21, 0, 2.6)
      for (let i = 0; i < 7; i++)
        box([red, steel, gold][i % 3], (i - 3) * 7, 9, Math.abs(i - 3) ** 2 - 16, 7, 17, 4, (i - 3) * -0.25)
    }
  } else if (name === 'Lord’s Cricket Ground') {
    drum('#78a64a', 0, 1, 0, 76, 2, 46)
    box('#dabb78', 0, 2, 0, 8, 1, 25)
    facade(k, brick, 0, -16, 47, 13, 10, 9, 2)
    for (const j of sides) add(roof, bronze, j * 19, 17, -16, 11, 8, 11)
    for (const i of [-2, -1, 0, 1, 2]) box(trim, 13 * i, 4, 20 - i * i * 2, 13, 6, 7, 0.26 * i)
  } else if (['British Museum', 'Imperial War Museum', 'Bank of England', 'Madame Tussauds'].includes(name)) {
    const museum = name === 'British Museum'
    facade(k, limestone, 0, 0, 72, 21, 30, 13)
    portico(k, 0, 19, museum ? 58 : 33, 20, museum ? 13 : 6)
    if (museum) {
      add(dome, pale, 0, 21, 0, 45, 16, 30)
      for (const i of sides) portico(k, 30 * i, 23, 18, 20, 4)
    } else if (name !== 'Bank of England') {
      drum(white, 0, 24, 0, 29, 6)
      add(dome, name === 'Madame Tussauds' ? bronze : lead, 0, 26, 0, 30, 25, 30)
      if (name === 'Imperial War Museum') for (const j of sides) rod(lead, 3 * j, 3, 25, 3 * j, 14, 48, 2)
    }
  } else if (name === 'British Library') {
    facade(k, '#9f4331', 0, -4, 49, 21, 16, 8, 2)
    facade(k, brick, 7, 6, 32, 12, 7, 6, 2)
    box(brick, -16, 19, 1, 12, 38, 12)
    box(lead, -16, 39, 1, 13, 2, 13)
    for (const i of [-1, 0, 1]) box(glass, -16 + 3 * i, 28, 7.15, 1.5, 13, 0.5)
    for (let i = -1; i <= 1; i++) box(lead, 9, 23 + 3 * i, -3, 31 - 5 * i, 2.9, 12 - 3 * i)
    k.clock(-16, 30, 7.7, 4)
  } else if (name === 'Harrods') {
    facade(k, '#bc8057', 0, 0, 64, 32, 35, 11, 4)
    for (let i = -3; i <= 3; i++) {
      box(trim, i * 10, 17, 18, 1, 32, 1)
      box(bronze, i * 10, 7, 20, 8, 2, 6)
      if (i % 3 === 0) add(dome, bronze, i * 9, 32, 0, 16, 23, 18)
    }
  } else {
    const colour =
      {
        'Oxford Circus': limestone,
        'Baker Street': '#97664c',
        'Leicester Square': '#ad6a4d',
        Chelsea: trim,
        Knightsbridge: sandstone,
        Angel: brick,
        Bermondsey: '#915746',
      }[name] || brick
    for (let i = -1; i <= 1; i++) {
      const h = 22 + (i === 0 ? 5 : 0)
      facade(k, colour, i * 17, 0, 16.9, h, 19, 3, 3)
      add(roof, slate, i * 17, h + 3, 0, 18, 6, 21)
      box(brick, i * 17 + 6, h + 4, -4, 2.6, 8, 2.6)
      box(i === 0 ? red : bronze, i * 17, 7, 11, 16, 1.8, 4)
      box(glass, i * 17, 3, 10, 5, 6, 1)
    }
    if (name === 'Baker Street' || name === 'Angel') {
      add(rim, red, 17, 13, 14, 9, 9, 90)
      box(steel, 17, 13, 14, 12, 2, 0.75)
    }
  }
}
// Footprints fit the illustrated blocks. Heights share a common scale on
// the skyline, with extra room for rail termini and narrow streets.
export const sites = {
  r0_4: [202, 38, 0.55],
  r0_3: [141, 91, 0.43],
  r1_2: [135, 145, 0.59, 0.26],
  r3_2: [258, 45, 0.65, 0.34],
  r4_1: [289, 30, 0.46, 0.34],
  r6_3: [383, 98, 0.687, 0.12],
  r5_5: [470, 71, 0.43, -0.32],
  r6_5: [431, 115, 0.49, -0.32],
  r9_1: [517, 97, 0.49, -0.42],
  r9_2: [594, 99, 0.62, 0.33],
  r8_5: [589, 137, 0.42, -0.41],
  r8_3: [681, 118, 0.52, -0.35],
  r15_2: [700, 209, 0.384, 0.07],
  r14_5: [673, 267, 0.48, 1.49],
  r57_1: [693, 336, 0.5, 1.29],
  r56_3: [639, 271, 0.215],
  r53_2: [628, 341, 0.53],
  r52_2: [605, 270, 0.61, 1.44],
  r50_2: [503, 349, 0.56, 0.07],
  r50_1: [505, 278, 0.367],
  r48_1: [433, 273, 0.51],
  r47_1: [441, 363, 0.39, -0.21],
  ab: [390, 312, 0.385, -0.72],
  r47_2: [372, 351, 0.5, 0.06],
  r45_4: [293, 319, 0.5, -0.43],
  r39_2: [266, 320, 0.5, 0.59],
  r36_3: [201, 292, 0.342, -1.02],
  r40_2: [235, 365, 0.279, 0.22],
  r40_3: [219, 415, 0.49, 0.16],
  ah: [277, 410, 0.64, 0.03],
  ag: [330, 412, 0.71],
  r59_2: [462, 410, 0.49, 0.09],
  r57_4: [596, 414, 0.64, -0.07],
  aj: [98, 368, 0.52, -0.85],
  r33_1: [162, 244, 0.41, 0.44],
  r30_2: [237, 197, 0.43, 0.5],
  r29_3: [136, 177, 0.65, 0.47],
  r28_4: [128, 198, 0.365, 0.34],
  r26_4: [238, 138, 0.535, 0.41],
  r35_1: [300, 282, 0.48, 0.35],
  m: [315, 190, 0.65, 0.46],
  r42_2: [344, 166, 0.65, 0.19],
  r10_1: [526, 129, 0.36, -0.47],
  r20_2: [521, 193, 0.46, 1.17],
  u: [674, 143, 0.37, -0.35],
}
function model(k, name) {
  const custom = {
    'Big Ben': westminster,
    'London Eye': eye,
    'Tower Bridge': bridge,
    'St Paul’s Cathedral': cathedral,
    'Tower of London': castle,
    'HMS Belfast': ship,
    'Buckingham Palace': palace,
    'Kensington Palace': palace,
    'Royal Mews': palace,
    'King’s Cross': station,
    'St Pancras': station,
    'Liverpool Street': station,
    Waterloo: station,
    'Victoria Station': station,
  }
  if (custom[name]) custom[name](k, name)
  else if (/Park|Zoo/.test(name)) garden(k, name)
  else if (/Abbey|Southwark/.test(name)) gothic(k, name === 'Westminster Abbey')
  else if (/Market|Covent/.test(name)) market(k, name === 'Borough Market')
  else district(k, name)
}
export function buildLondon(group, board) {
  const k = workshop(group)
  for (const [id, s] of Object.entries(board.squares)) {
    if (!s.building) continue
    const [x, z, r, a = 0] = sites[id] || [s.building[0] * 31.5 + 385, s.building[1] * 31.5 + 224, 0.48]
    s.building = [(x - 385) / 31.5, (z - 224) / 31.5]
    k.begin(id, s.building[0], 0.269, s.building[1], r / 31.5, a)
    model(k, s.label)
  }
  for (const [x, z, count] of [
    [79, 108, 3],
    [142, 193, 3],
    [154, 157, 3],
    [109, 163, 5],
    [304, 356, 4],
    [185, 301, 4],
    [313, 278, 3],
    [577, 76, 3],
    [619, 100, 4],
    [594, 155, 3],
    [401, 421, 6],
    [541, 416, 6],
    [510, 411, 4],
    [272, 425, 5],
    [697, 399, 4],
    [89, 41, 4],
    [84, 311, 2],
    [690, 85, 3],
    [332, 26, 4],
    [565, 24, 6],
    [94, 389, 4],
    [611, 367, 3],
  ]) {
    k.begin(null, (x - 385) / 31.5, 0.27, (z - 224) / 31.5, 0.017)
    for (let i = 0; i < count; i++) {
      const u = 18 * Math.cos(2.4 * i),
        v = 11 * Math.sin(2.4 * i)
      const px = (x - 385) / 31.5 + u * 0.017,
        pz = (z - 224) / 31.5 + v * 0.017
      if (Object.values(board.squares).some(({ at }) => Math.hypot(px - at[0], pz - at[1]) < 0.64)) continue
      tree(k, u, v, 12 + ((i * 7) % 11), i)
    }
  }
  k.build()
}
export function miniature(name) {
  const group = new T.Group(),
    k = workshop(group)
  k.begin(null, 0, 0, 0, 1, 0, true)
  model(k, name)
  k.build()
  group.updateMatrixWorld()
  const bounds = new T.Box3().setFromObject(group),
    centre = bounds.getCenter(new T.Vector3())
  const scale = 3.72 / bounds.getSize(new T.Vector3()).length()
  group.scale.setScalar(scale)
  group.position.copy(centre).multiplyScalar(-scale)
  return group
}

// One reusable inspection stage. Redraw only on input, and release the
// instance buffers when the modal changes, including on a remote turn.
let stage
export function exhibit(host, name) {
  const renderer = (stage ??= new T.WebGLRenderer({ alpha: true, antialias: true }))
  const canvas = renderer.domElement
  host.append(canvas)
  const city = new T.Scene(),
    camera = new T.OrthographicCamera(-2, 2, 2, -2, 0.1, 40)
  const object = miniature(name)
  city.add(object)
  city.add(new T.HemisphereLight(0xe7f4ff, 0xffe1be, 1.75))
  const key = new T.DirectionalLight(0xffefdb, 2.35)
  key.position.set(-5, 8, 6)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, { left: -2, right: 2, bottom: -2, top: 2, near: 1, far: 18 })
  key.shadow.normalBias = 0.004
  key.shadow.bias = -0.00024
  const rim = new T.DirectionalLight(0xd1eeff, 1.44)
  rim.position.set(4, 4, -5)
  city.add(key, rim)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  // Leave the WebKit drawing buffer fixed during orientation changes.
  // The host clips the centred stage and the frustum follows its short edge.
  if (!canvas.dataset.ready) {
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    renderer.setSize(480, 480, false)
    canvas.dataset.ready = '1'
  }
  const floor = mesh(
    city,
    new T.PlaneGeometry(30, 30),
    new T.ShadowMaterial({ opacity: 0.43 }),
    0,
    object.position.y - 0.008,
    0,
  )
  floor.rotation.x = -pi / 2
  floor.castShadow = false
  let yaw = name === 'Tower Bridge' ? -0.78 : -0.34,
    tilt = name === 'London Eye' ? 0.16 : 0.34
  function draw() {
    const w = host.clientWidth,
      h = host.clientHeight
    if (!w || !h) return
    const span = (1.97 * 480) / Math.min(w, h)
    Object.assign(camera, { left: -span, right: span, bottom: -span, top: span })
    camera.position.set(
      7 * Math.sin(yaw) * Math.cos(tilt),
      7 * Math.sin(tilt),
      7 * Math.cos(yaw) * Math.cos(tilt),
    )
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
    renderer.render(city, camera)
  }
  const observer = new ResizeObserver(draw)
  observer.observe(host)
  let last
  canvas.onpointerdown = (e) => {
    last = [e.clientX, e.clientY]
    canvas.setPointerCapture(e.pointerId)
  }
  canvas.onpointermove = (e) => {
    if (!canvas.hasPointerCapture(e.pointerId)) return
    yaw -= (e.clientX - last[0]) * 0.014
    tilt = T.MathUtils.clamp(tilt + (e.clientY - last[1]) * 0.009, 0.03, 1.55)
    last = [e.clientX, e.clientY]
    draw()
  }
  host.onkeydown = (e) => {
    if (!e.key.startsWith('Arrow')) return
    e.preventDefault()
    yaw += { ArrowRight: 0.25, ArrowLeft: -0.25 }[e.key] || 0
    tilt = T.MathUtils.clamp(tilt + ({ ArrowUp: 0.14, ArrowDown: -0.14 }[e.key] || 0), 0.03, 1.55)
    draw()
  }
  return () => {
    observer.disconnect()
    canvas.onpointerdown = canvas.onpointermove = null
    canvas.remove()
    object.traverse((o) => {
      if (o.isInstancedMesh) o.dispose()
    })
    floor.geometry.dispose()
    floor.material.dispose()
    key.shadow.dispose()
    renderer.renderLists.dispose()
  }
}
