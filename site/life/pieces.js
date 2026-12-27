import * as T from 'three'
import { RoundedBoxGeometry } from '/life/three/examples/jsm/geometries/RoundedBoxGeometry.js'

const tau = 2 * Math.PI
const paint = (color, metalness = 0, roughness = 0.32) =>
  new T.MeshStandardMaterial({ color, metalness, roughness })
const cream = paint('#fff0d6', 0, 0.29)
const green = paint('#02734f', 0, 0.34)
const sphere = new T.SphereGeometry(1, 16, 10)
const drum = new T.CylinderGeometry(1, 1, 1, 16)
const panel = new RoundedBoxGeometry(1, 1, 1, 1, 0.14)
const frame = new RoundedBoxGeometry(1, 1, 1, 1, 0.11)
function put(group, shape, mat, x, y, z, w = 1, h = 1, d = 1, rx = 0, ry = 0, rz = 0) {
  const mesh = new T.Mesh(shape, mat)
  mesh.position.set(x, y, z)
  mesh.scale.set(w, h, d)
  mesh.rotation.set(rx, ry, rz)
  mesh.castShadow = mesh.receiveShadow = true
  group.add(mesh)
  return mesh
}
// Batch static details with a common finish. Moving pegs remain separate.
function combine(group) {
  const byMaterial = new Map()
  for (const part of group.children) {
    if (!byMaterial.has(part.material)) byMaterial.set(part.material, [])
    byMaterial.get(part.material).push(part)
  }
  for (const [mat, items] of byMaterial) {
    if (items.length === 1) continue
    const xyz = [],
      normals = [],
      indices = []
    for (const m of items) {
      m.updateMatrix()
      const geo = m.geometry.clone().applyMatrix4(m.matrix)
      const offset = xyz.length / 3
      xyz.push(...geo.attributes.position.array)
      normals.push(...geo.attributes.normal.array)
      if (geo.index) for (const i of geo.index.array) indices.push(i + offset)
      else for (let i = 0; i < geo.attributes.position.count; i++) indices.push(offset + i)
      group.remove(m)
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
    geo.setIndex(indices)
    put(group, geo, mat, 0, 0, 0)
  }
}
function contact() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const c = canvas.getContext('2d'),
    g = c.createRadialGradient(64, 64, 2, 64, 64, 64)
  g.addColorStop(0, 'rgba(16,9,3,.88)')
  g.addColorStop(0.6, 'rgba(29,17,10,.64)')
  g.addColorStop(1, 'rgba(30,18,6,0)')
  c.fillStyle = g
  c.fillRect(0, 0, 128, 128)
  return new T.MeshBasicMaterial({
    map: new T.CanvasTexture(canvas),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  })
}
const shadow = contact()

function footprint(group, w, d) {
  const s = put(group, new T.PlaneGeometry(w, d), shadow, 0, 0.011, 0, 1, 1, 1, -Math.PI / 2)
  s.castShadow = s.receiveShadow = false
  s.raycast = () => {}
}
export function motor(scene, color) {
  const group = new T.Group(),
    pegs = []
  scene.add(group)
  const resin = paint(color, 0, 0.245),
    dark = paint(new T.Color(color).multiplyScalar(0.105), 0, 0.59)
  const box = (x, y, z, w, h, d) => put(group, panel, resin, x, y, z, w, h, d)
  box(0, 0.172, 0, 1.04, 0.173, 0.51)
  box(0.35, 0.293, 0, 0.34, 0.14, 0.526)
  box(-0.48, 0.28, 0, 0.084, 0.153, 0.53)
  box(0.158, 0.362, 0, 0.046, 0.23, 0.508).rotation.z = 0.18
  for (const side of [-1, 1]) {
    box(-0.14, 0.267, 0.246 * side, 0.727, 0.123, 0.054)
    box(0, 0.137, 0.26 * side, 1.019, 0.042, 0.037)
    for (const x of [-0.337, 0.335]) {
      const z = side * 0.248
      put(group, drum, resin, x, 0.13, z, 0.136, 0.096, 0.136, Math.PI / 2)
      put(group, drum, resin, x, 0.13, z * 1.19, 0.087, 0.02, 0.087, Math.PI / 2)
      put(group, drum, resin, x, 0.13, z * 1.23, 0.039, 0.019, 0.039, Math.PI / 2)
    }
    put(group, sphere, resin, 0.507, 0.281, 0.18 * side, 0.042, 0.057, 0.057)
  }
  box(0.525, 0.146, 0, 0.05, 0.059, 0.555)
  for (let i = -3; i <= 3; i++) box(0.516, 0.258, 0.032 * i, 0.022, 0.12, 0.013)
  const peg = [paint('#88bde7', 0, 0.265), paint('#f9aa99', 0, 0.27)]
  for (let j = 0; j < 6; j++) {
    const x = 0.045 - 0.189 * Math.floor(j / 2),
      z = j % 2 ? -0.107 : 0.107
    put(group, drum, dark, x, 0.262, z, 0.066, 0.01, 0.066)
    put(group, new T.TorusGeometry(0.068, 0.008, 6, 18), resin, x, 0.267, z, 1, 1, 1, Math.PI / 2)
  }
  combine(group)
  footprint(group, 1.61, 0.978)
  for (let j = 0; j < 6; j++) {
    const x = 0.045 - 0.189 * Math.floor(j / 2),
      z = j % 2 ? -0.107 : 0.107,
      col = peg[j % 2]
    pegs.push([
      put(group, drum, col, x, 0.441, z, 0.054, 0.364, 0.054),
      put(group, sphere, col, x, 0.677, z, 0.088, 0.09, 0.088),
    ])
  }
  return { group, pegs }
}
// Raised numerals are attached to the outside hoop, as on a one-piece moulded spinner.
const strokes = [
  [
    [0, 0.5],
    [0.26, 0.35],
    [0.285, 0],
    [0.26, -0.35],
    [0, -0.5],
    [-0.26, -0.35],
    [-0.285, 0],
    [-0.26, 0.35],
    [0, 0.5],
  ],
  [
    [-0.23, 0.31],
    [0, 0.5],
    [0, -0.5],
  ],
  [
    [-0.27, 0.26],
    [-0.14, 0.47],
    [0.16, 0.455],
    [0.26, 0.24],
    [0.17, 0.04],
    [-0.27, -0.46],
    [0.28, -0.46],
  ],
  [
    [-0.24, 0.4],
    [0.04, 0.5],
    [0.25, 0.34],
    [0.21, 0.12],
    [-0.03, 0.016],
    [0.2, -0.07],
    [0.27, -0.29],
    [0.04, -0.49],
    [-0.26, -0.39],
  ],
  [
    [0.14, -0.5],
    [0.14, 0.5],
    [-0.34, -0.16],
    [0.3, -0.16],
  ],
  [
    [0.23, 0.46],
    [-0.205, 0.46],
    [-0.245, 0.02],
    [0.023, 0.09],
    [0.247, -0.04],
    [0.246, -0.31],
    [0.014, -0.488],
    [-0.257, -0.397],
  ],
  [
    [0.2, 0.49],
    [-0.16, 0.223],
    [-0.28, -0.123],
    [-0.18, -0.425],
    [0.12, -0.468],
    [0.27, -0.23],
    [0.185, 0.01],
    [-0.066, 0.065],
    [-0.24, -0.052],
  ],
  [
    [-0.3, 0.47],
    [0.27, 0.47],
    [-0.165, -0.51],
  ],
  [
    [0, 0.015],
    [-0.247, 0.261],
    [0, 0.5],
    [0.247, 0.261],
    [0, 0.015],
    [-0.295, -0.26],
    [0, -0.5],
    [0.295, -0.26],
    [0, 0.015],
  ],
  [
    [-0.2, -0.49],
    [0.16, -0.223],
    [0.28, 0.123],
    [0.18, 0.425],
    [-0.12, 0.468],
    [-0.27, 0.23],
    [-0.185, -0.01],
    [0.066, -0.065],
    [0.24, 0.052],
  ],
]
function numeral(group, num, angle, r) {
  const digits = String(num)
  for (let i = 0; i < digits.length; i++) {
    const d = +digits[i]
    const points = strokes[d].map(([x, y]) =>
      new T.Vector3((x + (i - 0.59 * (digits.length - 1)) * 0.675) * 0.65, 0, -r - y * 0.65).applyAxisAngle(
        new T.Vector3(0, 1, 0),
        -angle,
      ),
    )
    const path = new T.CurvePath()
    if ([1, 4, 5, 7].includes(d)) {
      const linear = d === 5 ? 2 : points.length - 1
      for (let j = 0; j < linear; j++) path.add(new T.LineCurve3(points[j], points[j + 1]))
      if (d === 5) path.add(new T.CatmullRomCurve3(points.slice(2)))
    } else path.add(new T.CatmullRomCurve3(points))
    put(group, new T.TubeGeometry(path, 56, 0.065, 8, false), cream, 0, 0.136, 0)
    for (const pt of [points[0], points.at(-1)])
      put(group, sphere, cream, pt.x, 0.136, pt.z, 0.065, 0.065, 0.065)
  }
}
function shell(group, r) {
  const vertices = [],
    indices = []
  const rings = [
    [0.94, 0.26],
    [0.966, 0.45],
    [1, 0.48],
    [1.04, 0.455],
    [1.09, 0.36],
    [1.126, 0.12],
    [1.127, 0.015],
    [1.142, 0],
  ]
  for (const [j, [scale, h]] of rings.entries()) {
    for (let i = 0; i < 144; i++) {
      const a = (i * tau) / 144
      const pulse =
        Math.sin(a * 9) + Math.sin(a * 21) * 0.38 + Math.cos(a * 34) * 0.26 + Math.cos(a * 6) * 0.65
      const k = T.MathUtils.smoothstep(j, 1, 4)
      const radius = scale * r + k * (pulse * 0.055 + 0.31 * Math.exp(-(Math.min(a, tau - a) ** 2) * 14))
      vertices.push(radius * Math.sin(a), h + 0.055 * k * pulse * Math.sin(j * 0.46), -radius * Math.cos(a))
      if (j) {
        const v = j * 144 + i,
          w = j * 144 + ((i + 1) % 144)
        indices.push(v - 144, w - 144, v, v, w - 144, w)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  green.side = T.DoubleSide
  put(group, g, green, 0, 0, 0)
}
export function dial(scene, face, x, z, r, sectors) {
  const wheel = new T.Group(),
    housing = new T.Group()
  scene.add(wheel, housing)
  wheel.position.set(x, 0.504, z)
  housing.position.set(x, 0, z)
  shell(housing, r)
  put(housing, new T.CylinderGeometry(r, r, 0.36, 100), green, 0, 0.19, 0)
  const arc = 1.88
  const band = (mat, inside, outside, y) =>
    put(
      housing,
      new T.RingGeometry(inside, outside, 96, 1, -Math.PI / 2 - arc / 2, arc),
      mat,
      0,
      y,
      0,
      1,
      1,
      1,
      -Math.PI / 2,
    )
  const strip = new T.Shape()
  strip.absarc(0, 0, 3.87, -Math.PI / 2 - arc / 2, -Math.PI / 2 + arc / 2, false)
  strip.absarc(0, 0, 2.54, -Math.PI / 2 + arc / 2, -Math.PI / 2 - arc / 2, true)
  strip.closePath()
  put(
    housing,
    new T.ExtrudeGeometry(strip, {
      depth: 0.196,
      bevelThickness: 0.083,
      bevelSize: 0.086,
      bevelSegments: 5,
      curveSegments: 70,
    }),
    green,
    0,
    0.084,
    0,
    1,
    1,
    1,
    -Math.PI / 2,
  )
  const ctx = document.createElement('canvas')
  ctx.width = ctx.height = 1024
  const c = ctx.getContext('2d')
  c.translate(512, 512)
  for (let i = 0; i < 10; i++) {
    const a = ((i - 4.5) * arc) / 10
    c.save()
    c.rotate(a)
    c.fillStyle = sectors[9 - i]
    c.beginPath()
    c.moveTo(0, 0)
    c.arc(0, 0, 515, Math.PI / 2 - arc / 20 - 0.003, Math.PI / 2 + arc / 20 + 0.003)
    c.fill()
    c.font = 'bold 38px Arial'
    c.textAlign = 'center'
    c.strokeStyle = '#392213'
    c.lineWidth = 3
    c.fillStyle = '#fff8dc'
    c.strokeText(10 - i, 0, 487)
    c.fillText(10 - i, 0, 487)
    c.restore()
    for (const s of [2.987, 3.69])
      put(housing, drum, paintHole, -s * Math.sin(a), 0.37, s * Math.cos(a), 0.041, 0.005, 0.041)
  }
  const decal = new T.CanvasTexture(ctx)
  decal.colorSpace = T.SRGBColorSpace
  decal.anisotropy = 8
  band(new T.MeshStandardMaterial({ map: decal, roughness: 0.42 }), 3.105, 3.572, 0.377)
  const surface = put(
    wheel,
    new T.CircleGeometry(r * 0.957, 128),
    new T.MeshStandardMaterial({ map: face, roughness: 0.41 }),
    0,
    0,
    0,
    1,
    1,
    1,
    -Math.PI / 2,
  )
  put(wheel, new T.CylinderGeometry(r * 0.969, r * 0.965, 0.194, 128), cream, 0, -0.105, 0)
  put(wheel, new T.TorusGeometry(r * 0.955, 0.078, 12, 128), cream, 0, 0.099, 0, 1, 1, 1, Math.PI / 2)
  put(wheel, new T.CylinderGeometry(1.48, 1.543, 0.137, 112), cream, 0, 0.172, 0)
  put(wheel, new T.TorusGeometry(1.482, 0.033, 12, 112), cream, 0, 0.235, 0, 1, 1, 1, Math.PI / 2)
  put(wheel, new T.CylinderGeometry(0.598, 0.705, 0.86, 10), cream, 0, 0.663, 0)
  put(wheel, new T.TorusGeometry(0.58, 0.023, 10, 80), cream, 0, 1.091, 0, 1, 1, 1, Math.PI / 2)
  put(wheel, drum, cream, 0, 1.099, 0, 0.045, 0.013, 0.045)
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10,
      b = a + tau / 20
    numeral(wheel, i + 1, a, 2.025)
    put(wheel, frame, cream, 2.405 * Math.sin(a), 0.144, -2.405 * Math.cos(a), 0.092, 0.111, 0.141, 0, -a)
    put(wheel, frame, cream, 1.078 * Math.sin(a), 0.258, -1.078 * Math.cos(a), 0.104, 0.052, 0.587, 0, -a)
    put(wheel, frame, cream, 2 * Math.sin(b), 0.108, -2 * Math.cos(b), 0.069, 0.114, 0.948, 0, -b)
    put(wheel, frame, cream, 2.465 * Math.sin(b), 0.229, -2.465 * Math.cos(b), 0.065, 0.368, 0.111, 0, -b)
  }
  put(housing, new T.CylinderGeometry(0.185, 0.274, 0.678, 20), green, 0, 0.344, -2.875)
  put(housing, drum, cream, 0, 0.713, -2.875, 0.152, 0.142, 0.152)
  put(housing, frame, cream, 0, 0.791, -2.5, 0.043, 0.042, 0.845)
  combine(housing)
  combine(wheel)
  footprint(housing, 8.84, 9.44)
  return { wheel, surface, housing }
}
const paintHole = paint('#07211b')
export function buildings(scene) {
  const group = new T.Group()
  scene.add(group)
  for (const [x, z, s, large] of [
    [-2.54, 6.38, 0.79],
    [3.43, 4.42, 0.79],
    [-5.96, 4.09, 0.96, true],
    [-6.73, 5.18, 0.55],
    [5.67, -3.98, 0.82, true],
    [-1, -10.98, 0.64],
    [3.76, -11.71, 0.65],
  ]) {
    const block = (dx, h, w, y, d, dz = 0, rot = 0) =>
      put(group, frame, cream, x + dx * s, h * s, z + dz * s, w * s, y * s, d * s, rot)
    block(0, 0.06, 1.28, 0.12, 0.96)
    block(0, 0.326, 1.09, 0.53, 0.79)
    for (const side of [-1, 1]) {
      block(0, 0.733, 1.232, 0.09, 0.58, 0.21 * side, side * 0.533)
      block(0.35 * side, 0.343, 0.19, 0.245, 0.034, 0.41)
      block(0.35 * side, 0.345, 0.132, 0.19, 0.023, 0.431)
      if (large) {
        block(0.661 * side, 0.343, 0.384, 0.686, 0.85)
        block(0.661 * side, 0.693, 0.428, 0.124, 0.896)
        block(0.661 * side, 0.84, 0.315, 0.22, 0.707)
      }
    }
    block(0.31, 0.876, 0.168, 0.388, 0.17, -0.136)
    block(0, 0.283, 0.215, 0.355, 0.055, 0.419)
    block(0, 0.121, 0.32, 0.088, 0.141, 0.461)
    const sMesh = put(
      group,
      new T.PlaneGeometry(2.06 * s, 1.62 * s),
      shadow,
      x,
      0.016,
      z,
      1,
      1,
      1,
      -Math.PI / 2,
    )
    sMesh.castShadow = sMesh.receiveShadow = false
  }
  // Keep contact shadow UVs intact when batching the ivory mouldings.
  const shadows = group.children.filter((m) => m.material === shadow)
  group.remove(...shadows)
  combine(group)
  group.add(...shadows)
}
