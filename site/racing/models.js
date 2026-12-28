import * as T from 'three'
import { paperLetters } from './lettering.js'
import { point, regionAt, laneOffset } from './course.mjs'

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
// Cross sections of the cast pieces. Keep each component smooth across its
// seam, and batch the different paint colours into a single indexed mesh.
const rounded = new T.SphereGeometry(1, 14, 10)
const lacquer = new T.MeshStandardMaterial({ roughness: 0.39, metalness: 0.04 })
function sculpture(parent) {
  const xyz = [],
    rgb = [],
    tri = []
  function shape(colour, sections, upright = false, flute = 0) {
    const N = 18,
      c = new T.Color(colour)
    for (const [i, [x, y, depth, width, z = 0]] of sections.entries()) {
      for (let j = 0; j < N; j++) {
        const angle = (tau * j) / N
        const r = 1 + flute * Math.cos(6 * angle + 0.36 * i)
        const w = r * depth * Math.cos(angle)
        const h = r * width * Math.sin(angle)
        const a = xyz.length / 3,
          b = j === N - 1 ? a - N + 1 : a + 1
        xyz.push(x + (upright ? w : 0), y + (upright ? 0 : w), z + h)
        const tone = 0.9 + 0.1 * (upright ? Math.cos(angle * 2) : Math.cos(angle))
        rgb.push(c.r * tone, c.g * tone, c.b * tone)
        if (i) {
          if (upright) tri.push(a - N, a, b - N, b - N, a, b)
          else tri.push(a - N, b - N, a, b - N, b, a)
        }
      }
    }
  }
  function finish() {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    geometry.setIndex(tri)
    geometry.computeVertexNormals()
    const cast = mesh(parent, geometry, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.44 }))
    cast.castShadow = cast.receiveShadow = true
  }
  return { shape, finish }
}
export function parts(parent, fine = false) {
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
    ball: (...args) => put(fine ? rounded : sphere, ...args),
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
        const inst = new T.InstancedMesh(geo, fine ? lacquer : painted, items.length)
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
  const b = parts(body, true)
  const skin = ['#ffd1a1', '#c57f55', '#f1b480'][number % 3]
  shadow(root, 0, 0.008, 0, 1.8, 0.6).material.userData.shared = true
  // Model the croup, flank, withers and chest as one continuous form.
  const cast = sculpture(body)
  cast.shape(coat, [
    [-0.589, 0.68, 0.004, 0.003],
    [-0.566, 0.671, 0.115, 0.09],
    [-0.505, 0.68, 0.192, 0.163],
    [-0.42, 0.683, 0.229, 0.197],
    [-0.338, 0.683, 0.236, 0.205],
    [-0.24, 0.671, 0.218, 0.192],
    [-0.14, 0.647, 0.214, 0.18],
    [-0.04, 0.636, 0.222, 0.183],
    [0.08, 0.64, 0.235, 0.193],
    [0.205, 0.655, 0.246, 0.187],
    [0.306, 0.675, 0.256, 0.177],
    [0.4, 0.686, 0.237, 0.169],
    [0.48, 0.69, 0.19, 0.129],
    [0.53, 0.705, 0.112, 0.07],
    [0.552, 0.71, 0.004, 0.005],
  ])
  cast.shape(
    coat,
    [
      [0.307, 0.56, 0.096, 0.06],
      [0.339, 0.65, 0.191, 0.151],
      [0.34, 0.773, 0.196, 0.174],
      [0.376, 0.89, 0.178, 0.146],
      [0.415, 1, 0.151, 0.125],
      [0.477, 1.088, 0.145, 0.106],
      [0.547, 1.167, 0.119, 0.099],
      [0.59, 1.21, 0.078, 0.071],
      [0.603, 1.236, 0.002, 0.003],
    ],
    true,
  )
  cast.shape(coat, [
    [0.504, 1.115, 0.01, 0.01],
    [0.57, 1.106, 0.101, 0.094],
    [0.65, 1.093, 0.143, 0.132],
    [0.706, 1.094, 0.134, 0.126],
    [0.767, 1.078, 0.115, 0.105],
    [0.829, 1.039, 0.097, 0.087],
    [0.904, 0.982, 0.091, 0.081],
    [0.95, 0.954, 0.072, 0.079],
    [0.976, 0.941, 0.02, 0.039],
  ])
  cast.shape(dark, [
    [0.867, 0.971, 0.032, 0.052],
    [0.918, 0.951, 0.077, 0.087],
    [0.963, 0.935, 0.077, 0.087],
    [0.991, 0.931, 0.05, 0.068],
    [1.005, 0.938, 0.003, 0.001],
  ])
  if (index % 3 !== 1)
    cast.shape(cream, [
      [0.68, 1.23, 0.008, 0.008],
      [0.725, 1.22, 0.013, 0.039],
      [0.77, 1.187, 0.014, 0.027],
      [0.84, 1.127, 0.013, 0.015],
      [0.92, 1.052, 0.008, 0.021],
      [0.95, 1.021, 0.002, 0.004],
    ])
  cast.shape(
    dark,
    [
      [0.21, 0.882, 0.016, 0.024],
      [0.255, 0.965, 0.044, 0.065],
      [0.315, 1.063, 0.048, 0.068],
      [0.404, 1.162, 0.052, 0.061],
      [0.53, 1.236, 0.038, 0.065],
      [0.628, 1.244, 0.016, 0.057],
      [0.715, 1.222, 0.003, 0.009],
    ],
    false,
    0.085,
  )
  for (let j = 0; j < 8; j++) {
    const t = j / 8
    b.ball(
      j % 2 ? dark : '#372524',
      0.266 + 0.277 * t,
      0.948 + 0.39 * t - 0.105 * t * t,
      0,
      0.08,
      0.047,
      0.084,
      0.95 - 0.68 * t,
    )
  }
  cast.shape(
    dark,
    [
      [-1.17, 0.547, 0.004, 0.003, 0.051],
      [-1.08, 0.52, 0.04, 0.052, 0.04],
      [-0.974, 0.515, 0.07, 0.064, 0.02],
      [-0.859, 0.558, 0.089, 0.079],
      [-0.756, 0.656, 0.09, 0.076],
      [-0.651, 0.734, 0.079, 0.07],
      [-0.56, 0.761, 0.058, 0.055],
      [-0.49, 0.76, 0.015, 0.01],
    ],
    false,
    0.14,
  )
  for (let j = -1; j <= 1; j++) {
    b.ball(dark, -1.045, 0.532 + j * 0.031, 0.036 * j, 0.146, 0.019, 0.023, 0.25 * j)
  }
  // Padded saddle, curved breeches and racing jersey.
  b.ball('#381e17', -0.079, 0.845, 0, 0.276, 0.095, 0.218)
  b.box(silk, -0.096, 0.725, 0, 0.39, 0.265, 0.399)
  b.box(cream, -0.096, 0.601, 0, 0.393, 0.017, 0.401)
  b.box(gold, -0.096, 0.625, 0, 0.393, 0.009, 0.402)
  cast.shape(silk, [
    [-0.16, 1.019, 0.01, 0.055],
    [-0.095, 1.022, 0.096, 0.124],
    [0.012, 1.065, 0.111, 0.124],
    [0.13, 1.115, 0.113, 0.147],
    [0.195, 1.128, 0.087, 0.122],
    [0.233, 1.119, 0.024, 0.061],
  ])
  cast.finish()
  const label = ink(128, 128, (c) => {
    c.textAlign = 'center'
    c.fillStyle = cream
    c.strokeStyle = '#231612'
    c.lineWidth = 9
    c.font = '900 112px Georgia'
    c.strokeText(number, 64, 104)
    c.fillText(number, 64, 104)
  })
  for (const side of [-1, 1]) {
    const z = side
    b.ball(coat, 0.592, 1.24, 0.067 * z, 0.037, 0.087, 0.032, -0.11)
    b.ball(black, 0.738, 1.116, 0.12 * z, 0.027, 0.027, 0.011)
    b.ball(white, 0.746, 1.125, 0.13 * z, 0.008, 0.008, 0.005)
    b.ball(black, 0.963, 0.971, 0.079 * z, 0.017, 0.012, 0.006)
    b.rod(black, 0.014, 0.61, 1.196, 0.12 * z, 0.674, 0.966, 0.14 * z)
    b.rod(black, 0.012, 0.673, 0.97, 0.14 * z, 0.905, 0.91, 0.084 * z)
    b.rod(black, 0.017, 0.853, 1.073, 0.099 * z, 0.803, 0.92, 0.099 * z)
    b.ball(gold, 0.855, 0.933, 0.107 * z, 0.025, 0.025, 0.012)
    b.rod('#532821', 0.009, 0.858, 0.931, 0.105 * z, 0.277, 0.913, 0.152 * z)
    // Brass stirrup irons, boot tops, tailored breeches and bridle trim.
    b.rod(gold, 0.009, 0.045, 0.552, 0.239 * z, 0.123, 0.733, 0.235 * z)
    b.rod(gold, 0.009, 0.172, 0.552, 0.239 * z, 0.123, 0.733, 0.235 * z)
    b.ball('#642e1b', 0.125, 0.773, z * 0.219, 0.056, 0.021, 0.053, 0.391)
    b.ball(white, 0.019, 0.893, z * 0.162, 0.165, 0.07, 0.069, -0.58, -z * 0.36)
    b.ball(white, 0.138, 0.816, z * 0.204, 0.066, 0.071, 0.066)
    b.ball(black, 0.053, 0.618, z * 0.215, 0.053, 0.052, 0.052)
    b.ball(black, 0.137, 0.6, z * 0.217, 0.064, 0.049, 0.054)
    b.ball(silk, 0.176, 1.081, z * 0.117, 0.074, 0.086, 0.074, -0.33)
    b.ball(white, 0.148, 0.951, z * 0.168, 0.054, 0.054, 0.053)
    b.rod(white, 0.065, 0.163, 1.04, z * 0.131, 0.156, 1.012, z * 0.145)
    b.ball(gold, 0.654, 1.041, z * 0.136, 0.017, 0.017, 0.009)
    b.ball(gold, 0.853, 0.931, z * 0.114, 0.016, 0.016, 0.01)
    b.rod('#713a23', 0.008, 0.85, 0.929, z * 0.112, 0.605, 0.868, z * 0.139)
    b.rod('#713a23', 0.008, 0.605, 0.868, z * 0.139, 0.323, 0.929, z * 0.171)
    b.ball('#64301e', 0.601, 1.266, z * 0.082, 0.017, 0.06, 0.014, -0.12)
    // Visor, reflective goggles, straps and cheekbones.
    b.rod(cream, 0.008, 0.225, 1.365, 0.117 * z, 0.342, 1.338, 0.131 * z)
    b.ball(skin, 0.224, 1.217, z * 0.109, 0.026, 0.039, 0.019, 0.3)
    b.ball('#142133', 0.368, 1.232, z * 0.085, 0.082, 0.047, 0.041, -0.22, z * 0.46)
    b.ball('#7eaaba', 0.397, 1.247, z * 0.103, 0.029, 0.006, 0.009, -0.17, z * 0.47)
    b.rod(black, 0.009, 0.224, 1.274, z * 0.108, 0.281, 1.106, z * 0.061)
    b.ball(white, 0.265, 1.378, z * 0.098, 0.091, 0.012, 0.022, -0.21)
    const n = panel(body, label, -0.134, 0.737, 0.202 * z, 0.22, 0.22)
    if (z < 0) n.rotation.y = Math.PI
    for (const front of [false, true]) {
      const pivot = group(body, front ? 0.347 : -0.347, 0.635, z * 0.099)
      const leg = parts(pivot, true),
        k = front ? 0.045 : -0.071,
        foot = front ? 0.08 : 0.002
      leg.ball(coat, 0, -0.095, 0, 0.095, 0.18, 0.078, front ? 0.11 : -0.35)
      leg.ball(coat, k * 0.47, -0.215, 0, 0.063, 0.123, 0.061, front ? 0.22 : -0.39)
      leg.rod(coat, 0.047, 0, -0.15, 0, k, -0.326, 0)
      leg.ball(coat, k, -0.321, 0, 0.052, 0.061, 0.053)
      leg.finish()
      const shin = group(pivot, k, -0.326, 0),
        lower = parts(shin, true),
        toe = foot - k
      lower.rod(dark, 0.034, 0, 0, 0, toe, -0.2, 0)
      lower.ball(dark, toe, -0.19, 0, 0.044, 0.05, 0.042)
      lower.rod(
        (index + Number(front) + z) % 3 === 0 ? dark : cream,
        0.038,
        toe,
        -0.19,
        0,
        toe + 0.012,
        -0.244,
        0,
      )
      lower.ball(black, toe + 0.022, -0.266, 0, 0.073, 0.044, 0.053, -0.15)
      lower.box('#312622', toe + 0.023, -0.289, 0, 0.111, 0.013, 0.087, -0.08)
      lower.finish()
      limbs.push({ pivot, shin, front, z })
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
  b.ball(white, 0.174, 1.177, 0, 0.061, 0.066, 0.09, 0.46)
  b.ball(skin, 0.408, 1.181, 0, 0.033, 0.029, 0.034)
  b.ball(skin, 0.353, 1.13, 0, 0.059, 0.052, 0.061)
  b.ball(white, 0.065, 1.074, 0, 0.043, 0.118, 0.139, 0.44)
  b.ball(skin, 0.296, 1.211, 0, 0.126, 0.14, 0.118, -0.25)
  b.ball(black, 0.337, 1.235, 0, 0.112, 0.055, 0.136, -0.175)
  b.ball(silk, 0.278, 1.31, 0, 0.159, 0.129, 0.153, -0.27)
  b.ball(silk, 0.374, 1.292, 0, 0.129, 0.023, 0.156, -0.2)
  b.ball(cream, 0.26, 1.437, 0, 0.032, 0.027, 0.032)
  b.finish()
  const base = parts(root, true)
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
      body.position.y = 0.064 + (0.012 + 0.023 * Math.sin(phase * 2)) * strength
      body.rotation.z = strength * 0.049 * Math.cos(phase)
      for (const { pivot, shin, front, z } of limbs) {
        const cycle = phase + (front ? 0 : 3.45) + z * 0.74
        shin.rotation.z = (front ? -1 : 1) * strength * 0.96 * Math.max(0, Math.cos(cycle))
        pivot.rotation.z = z * (front ? 0.23 : -0.21) + strength * 0.89 * Math.sin(cycle)
      }
    },
  }
}

const enamel = (color, metalness = 0) => new T.MeshStandardMaterial({ color, metalness, roughness: 0.53 })
const inks = ['#f9c467', '#99dbb6', '#b2d8ff']
const width = 20,
  depth = 12.7

function printFace(board, portrait = false, cash = false) {
  const { sectors, track, regions } = board
  const half = track.width / 2
  return ink(2048, 1300, (c, w, h) => {
    c.translate(w / 2, h / 2)
    c.scale(w / width, h / depth)
    c.lineJoin = 'round'
    const path = (offset, begin = 0, end = sectors) => {
      for (let j = 0; j <= Math.abs(end - begin) * 16; j++) {
        const [x, z] = point(board, begin + (Math.sign(end - begin) * j) / 16, offset)
        c.lineTo(x, z)
      }
    }
    const stroke = (color, line) => {
      c.strokeStyle = color
      c.lineWidth = line
      c.stroke()
    }
    const line = (a, b, color, size) => {
      c.beginPath()
      c.moveTo(...a)
      c.lineTo(...b)
      stroke(color, size)
    }
    function text(s, x, z, font, col = cream) {
      c.save()
      c.translate(x, z)
      c.scale(0.01, 0.01)
      c.fillStyle = col
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = font
      c.fillText(s, 0, 0)
      c.restore()
    }
    const ground = c.createRadialGradient(0, 0, 1, 0, 0, 12)
    ground.addColorStop(0, '#27603a')
    ground.addColorStop(1, '#134329')
    c.fillStyle = ground
    c.fillRect(-10, -6.35, 20, 12.7)
    for (const [inset, thick] of [
      [0.11, 0.038],
      [0.18, 0.012],
      [0.31, 0.018],
    ]) {
      c.beginPath()
      c.rect(-10 + inset, -6.35 + inset, 20 - 2 * inset, 12.7 - 2 * inset)
      stroke('#dfbc73', thick)
    }
    // Alternate the cut of the turf along the direction of travel.
    // A solid cross-line always denotes one playable sector.
    const total = sectors + 1
    const loop = (d, color, size) => {
      c.beginPath()
      path(d, -0.5, total - 0.5)
      c.closePath()
      stroke(color, size)
    }
    loop(0, '#092f20', track.width + 0.27)
    loop(0, '#b1b577', track.width + 0.19)
    loop(0, '#215e35', track.width + 0.11)
    for (let i = 0; i < total; i++) {
      c.beginPath()
      path(-half, i - 0.5, i + 0.5)
      path(half, i + 0.5, i - 0.5)
      c.closePath()
      c.fillStyle = i % 2 ? '#30733c' : '#367f45'
      c.fill()
      line(
        point(board, i + 0.5, -half).slice(0, 2),
        point(board, i + 0.5, half).slice(0, 2),
        '#e9f2cc',
        0.022,
      )
      // Region pins on the verge leave each lane clear for its pawn.
      const col = inks[regions.indexOf(regionAt(board, Math.min(i, sectors - 1)))]
      c.beginPath()
      path(half + 0.095, i - 0.49, i + 0.49)
      stroke(col, 0.07)
      if (![0, sectors].includes(i)) {
        for (const side of [-1, 1]) {
          const [x, z, heading] = point(board, i + 0.24, side * (half - 0.25))
          c.save()
          c.translate(x, z)
          c.rotate(-heading)
          c.beginPath()
          c.moveTo(-0.08, -0.07)
          c.lineTo(0.015, 0)
          c.lineTo(-0.08, 0.07)
          stroke('#e6f0c884', 0.035)
          c.restore()
        }
      }
    }
    const step = track.width / track.lanes
    for (let lane = 0; lane <= track.lanes; lane++)
      loop(-half + lane * step, '#e6f0d5', lane === 0 || lane === track.lanes ? 0.05 : 0.023)
    loop(-half - 0.15, '#cfbd7e', 0.016)
    const [sx, sz] = point(board, 0),
      [fx, fz] = point(board, sectors)
    c.fillStyle = '#fff9df'
    c.fillRect(sx - 0.033, sz - half, 0.066, track.width)
    for (let lane = 0; lane < track.lanes; lane++) {
      text(String(lane + 1), sx + 0.24, sz + laneOffset(board, lane), 'bold 31px Georgia')
    }
    // The gap between the two lines is a direction marker.
    for (let lane = 0; lane < track.lanes; lane++) {
      const z = sz + laneOffset(board, lane)
      const x = (sx + fx) * 0.5
      line([x + 0.27, z], [x - 0.24, z], cream, 0.038)
      line([x - 0.24, z], [x - 0.105, z - 0.09], cream, 0.038)
      line([x - 0.24, z], [x - 0.105, z + 0.09], cream, 0.038)
    }
    for (const [x, s, col] of [
      [sx, 'START', '#164631'],
      [fx, 'FINISH', '#8c2e1e'],
    ]) {
      c.fillStyle = col
      c.fillRect(x - 0.81, sz + half + 0.02, 1.62, 0.41)
      text(s, x, sz + half + 0.23, 'bold 28px Georgia')
    }
    // Mottled wooded margins in the four corners, planted outside the track.
    let rnd = 109
    const next = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647
    for (const dx of [-1, 1])
      for (const dz of [-1, 1]) {
        c.save()
        c.beginPath()
        c.rect(-9.76, -6.11, 19.52, 12.22)
        c.clip()
        for (let j = 0; j < 370; j++) {
          const x = 6.25 + 3.6 * next(),
            z = 2.4 + 3.8 * next()
          if (
            Math.hypot(x - (track.halfLength - track.radius), z - (track.halfDepth - track.radius)) <
            track.radius + half + 0.5
          )
            continue
          c.beginPath()
          c.arc(dx * x, dz * z, 0.035 + 0.17 * next(), 0, tau)
          c.fillStyle = ['#113d28', '#1d502f', '#2d6030', '#456b37', '#648144'][j % 5]
          c.fill()
        }
        c.restore()
      }
    // A printed infield with space for the physical hand, stock and discards.
    c.save()
    if (portrait) {
      c.rotate(Math.PI / 2)
      c.scale(0.93, 1.18)
    }
    c.fillStyle = '#842c1e'
    c.fillRect(-2.22, -0.56, 4.44, 1.05)
    c.strokeStyle = '#e7bd78'
    c.lineWidth = 0.021
    c.strokeRect(-2.22, -0.56, 4.44, 1.05)
    if (!cash) {
      paperLetters(c, 0, -0.21, 4.07)
      text('Horse Racing Game', 0, 0.262, 'bold 41px Georgia', '#ffdc8e')
    }
    for (const sign of [-1, 1]) {
      line([2.29 * sign, -0.2], [(portrait ? 2.48 : 3.25) * sign, -0.2], gold, 0.022)
      line([2.4 * sign, -0.14], [(portrait ? 2.46 : 3.1) * sign, -0.14], gold, 0.012)
      const x = sign * (portrait ? 2.33 : 3.12)
      c.beginPath()
      c.rect(x - 0.46, 0.47, 0.92, 1.25)
      stroke('#dac38c', 0.018)
      text(sign === 1 ? 'DISCARD' : 'TACTICS', x, 1.9, 'bold 17px Georgia', '#f1d295')
    }
    if (!cash)
      for (let i = 0; i < 5; i++) {
        c.beginPath()
        c.arc(-0.75 + i * 0.375, 1.956, 0.168, 0, tau)
        stroke('#c4a969', 0.018)
      }
    regions.forEach(({ name, start, end }, j) => {
      const x = (j - 1) * 1.92
      text(name.toUpperCase(), x, portrait ? 2.425 : 2.28, 'bold 18px Georgia', inks[j])
      text(start + ' – ' + end, x, portrait ? 2.67 : 2.47, 'bold 16px Arial', cream)
    })
    c.restore()
    // Fine, repeatable paper grain and a subtle central fold.
    const image = c.getImageData(0, 0, w, h),
      data = image.data
    let seed = 41
    for (let i = 0; i < data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const tone = (seed >>> 28) - 7
      data[i] += tone
      data[i + 1] += tone
      data[i + 2] += tone
    }
    c.putImageData(image, 0, 0)
    line([0, -6.35], [0, 6.35], '#080d1648', 0.028)
    line([0.019, -6.35], [0.019, 6.35], '#fff6df48', 0.009)
  })
}
function clubhouse(scene, side) {
  const building = group(scene, side * 4.56, 0, -1.29)
  building.scale.setScalar(0.725)
  const stable = side === -1
  building.userData.hit = { place: stable ? 'stables' : 'stewards' }
  const p = parts(building)
  const roof = stable ? '#b04e30' : '#264961'
  p.box('#b69260', 0, 0.045, 0, 2.9, 0.09, 1.59)
  p.box('#d9c191', 0, 0.104, 0, 2.81, 0.038, 1.46)
  p.box(stable ? '#9b5436' : '#f2ddaa', 0, 0.48, 0, 2.52, 0.76, 1.03)
  for (const z of [-1, 1]) {
    p.box(roof, 0, 1, z * 0.32, 2.82, 0.089, 0.783, 0, 0)
    for (let j = 0; j < 18; j++) {
      const x = -1.345 + 0.157 * j
      p.rod(roof, 0.041, x, 1.23, 0, x, 0.989, 0.674 * z)
    }
  }
  for (let j = 0; j < 9; j++) {
    p.box(roof, 0, 1.21 - j * 0.029, 0, 2.78, 0.051, 0.157 * (j + 1))
  }
  p.box(cream, 0, 0.926, 0, 2.79, 0.089, 1.38)
  p.rod(gold, 0.04, -1.41, 1.27, 0, 1.41, 1.27, 0)
  for (const x of [-1.16, -0.58, 0, 0.58, 1.16]) {
    p.cyl(cream, x, 0.524, 0.605, 0.037, 0.8)
    p.box(pine, x, 0.17, 0.605, 0.105, 0.12, 0.105)
  }
  for (let j = 0; j < 4; j++) {
    const x = (j - 1.5) * 0.58
    p.box('#1c3b37', x, 0.442, 0.521, 0.46, 0.619, 0.027)
    if (stable) {
      p.box('#6c3524', x, 0.29, 0.55, 0.452, 0.32, 0.043)
      for (const sign of [-1, 1]) p.box(cream, x, 0.29, 0.577, 0.498, 0.029, 0.01, sign * 0.57)
      p.ball(j % 2 ? '#bc7950' : '#4c3229', x, 0.593, 0.596, 0.123, 0.153, 0.111)
      p.ball('#362824', x, 0.51, 0.693, 0.096, 0.077, 0.082)
      for (const a of [-1, 1]) p.cone('#523022', x + a * 0.065, 0.76, 0.579, 0.043, 0.14)
    } else {
      p.box(cream, x, 0.47, 0.544, 0.025, 0.585, 0.019)
      p.box(cream, x, 0.485, 0.544, 0.45, 0.027, 0.019)
    }
  }
  if (!stable) {
    p.cyl(cream, 0, 1.46, 0, 0.32, 0.59)
    p.cyl(pine, 0, 1.51, 0, 0.33, 0.25)
    p.cone(roof, 0, 1.894, 0, 0.459, 0.411)
    p.ball(gold, 0, 2.113, 0, 0.08, 0.08, 0.08)
  }
  const sign = ink(512, 96, (c, w, h) => {
    c.fillStyle = pine
    c.fillRect(0, 0, w, h)
    c.strokeStyle = gold
    c.lineWidth = 5
    c.strokeRect(5, 5, w - 10, h - 10)
    c.font = 'bold 62px Georgia'
    c.textAlign = 'center'
    c.fillStyle = cream
    c.fillText(stable ? 'STABLES' : 'STEWARDS', w / 2, 69)
  })

  panel(building, sign, 0, 0.13, 0.984, 2.3, 0.428, true)
  p.finish()
  return building
}
function grain() {
  const map = ink(512, 512, (c, w, h) => {
    const img = c.createImageData(w, h)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = 4 * (y * w + x),
          wave = y + 0.9 * Math.sin(x * 0.024 + y * 0.09) + 2 * Math.sin(x * 0.011 + y * 0.04)
        const light =
          0.88 + 0.06 * Math.cos(wave * 1.9) + 0.044 * Math.sin(wave * 0.41) + 0.13 * Math.random()
        const rgb = [83, 51, 38]
        rgb.forEach((v, k) => (img.data[i + k] = light * v))
        img.data[i + 3] = 255
      }
    c.putImageData(img, 0, 0)
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(6, 9)
  return map
}
export function course(parent, board) {
  const scene = group(parent)
  const wood = mesh(
    scene,
    new T.PlaneGeometry(100, 100),
    new T.MeshStandardMaterial({ map: grain() }),
    0,
    -0.55,
    0,
  )
  wood.rotation.x = -Math.PI / 2
  wood.receiveShadow = true
  shadow(scene, 0, -0.545, 0, 26, 17)
  for (const [y, h, color] of [
    [-0.29, 0.5, '#472d22'],
    [-0.35, 0.036, '#c79756'],
    [-0.06, 0.072, '#a33725'],
  ]) {
    mesh(scene, new T.BoxGeometry(width + 0.055, h, depth + 0.055), enamel(color), 0, y, 0)
  }
  const face = mesh(
    scene,
    new T.BoxGeometry(width, 0.035, depth),
    new T.MeshStandardMaterial({ map: printFace(board), roughness: 0.79 }),
    0,
    -0.0175,
    0,
  )
  face.receiveShadow = true
  let vertical = false,
    book = false
  function alignPrint(portrait, cash = false) {
    if (portrait === vertical && book === cash) return
    book = cash
    vertical = portrait
    face.material.map.dispose()
    face.material.map = printFace(board, portrait, cash)
  }
  const stables = clubhouse(scene, -1),
    stewards = clubhouse(scene, 1)
  let p = parts(scene)
  const numbers = []
  // Continuous twin rails and individual cream posts.
  const front = group(scene)
  const frontRail = parts(front)
  for (const d of [-board.track.width / 2, board.track.width / 2]) {
    for (let i = 0; i < (board.sectors + 1) * 8; i++) {
      const [x, z] = point(board, i / 8, d),
        [X, Z] = point(board, (i + 1) / 8, d)
      const rail = d > 0 && (i < 24 || i >= 132) ? frontRail : p
      if (i % 2 === 0) rail.cyl(cream, x, 0.07, z, 0.019, 0.14)
      rail.rod(cream, 0.018, x, 0.14, z, X, 0.14, Z)

      p.rod('#e2cb8b', 0.023, x, 0.012, z, X, 0.012, Z)
    }
  }
  frontRail.finish()
  const stops = []
  for (let i = 0; i <= board.sectors; i++) {
    const [x, z] = point(board, i, board.track.width / 2 + 0.215)
    const col = inks[board.regions.indexOf(regionAt(board, Math.min(i, board.sectors - 1)))]
    const num = ink(192, 192, (c) => {
      for (const [r, color] of [
        [95, '#12392e'],
        [87, cream],
        [81, col],
      ]) {
        c.beginPath()
        c.arc(96, 96, r, 0, tau)
        c.fillStyle = color
        c.fill()
      }
      c.fillStyle = '#102e27'
      c.font = 'bold 105px Arial'
      c.textAlign = 'center'
      c.fillText(i, 96, 132)
    })
    if (i > 0 && i < board.sectors) {
      const pin = panel(scene, num, x, 0.029, z, 0.52, 0.52, true)
      pin.userData.hit = { sector: i }
      numbers.push(pin)
    } else num.dispose()
    const ring = mesh(
      scene,
      new T.RingGeometry(0.255, 0.328, 48),
      new T.MeshBasicMaterial({ color: cream }),
      x,
      0.033,
      z,
    )
    ring.rotation.x = -Math.PI / 2
    ring.visible = false
    ring.scale.x = 1.65
    // Let a tap anywhere between the neighbouring dividers select this space.
    const positions = []
    for (let j = 0; j < 8; j++) {
      for (const [k, side] of [
        [0, -1],
        [1, -1],
        [1, 1],
        [0, -1],
        [1, 1],
        [0, 1],
      ]) {
        const [a, b] = point(
          board,
          i - 0.5 + (j + k) / 8,
          (side * board.track.width) / 2 + (side > 0 ? 0.45 : 0),
        )
        positions.push(a, 0.016, b)
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    const target = mesh(scene, geo, new T.MeshBasicMaterial({ side: T.DoubleSide, visible: false }))
    target.userData.hit = { sector: i }
    stops.push({ ring, target })
  }
  // Every fence straddles a sector boundary, never a resting position.
  const obstacles = group(scene)
  const shrub = parts(obstacles)
  // Group the corner groves with the hedges so they share the same draws.
  for (const dx of [-1, 1]) {
    for (const dz of [-1, 1]) {
      for (const [u, v, h] of [
        [9.27, 4.12, 0.63],
        [8.79, 4.8, 0.76],
        [8.44, 5.42, 0.52],
        [9.38, 5.33, 0.78],
        [9.12, 5.71, 0.49],
        [7.78, 5.76, 0.61],
      ]) {
        shrub.cyl('#643722', dx * u, 0.15, dz * v, 0.04, 0.3)
        shrub.ball(h > 0.65 ? '#30582b' : '#527138', dx * u, h * 0.74, dz * v, 0.23, h * 0.52, 0.24)
      }
    }
  }
  const half = board.track.width / 2
  for (const progress of board.hurdles) {
    for (let k = 0; k < 25; k++) {
      const [x, z, a] = point(board, progress, ((k - 12) * board.track.width) / 25)
      shrub.box('#243e1e', x, 0.109, z, 0.196, 0.218, 0.137, 0, a)
      shrub.ball(
        ['#356225', '#477731', '#709136', '#578936'][k % 4],
        x,
        0.211 + 0.012 * Math.sin(k * 5),
        z,
        0.124,
        0.086,
        0.11,
      )
    }
    for (const sign of [-1, 1]) {
      const [x, z] = point(board, progress, sign * half)
      shrub.cyl(cream, x, 0.285, z, 0.03, 0.57)
      shrub.ball('#cc3427', x, 0.579, z, 0.052, 0.052, 0.052)
    }
  }
  shrub.finish()
  const [fx, fz] = point(board, board.sectors)
  for (let j = 0; j < 24; j++)
    for (let k = 0; k < 2; k++) {
      const step = board.track.width / 24
      p.box(
        (j + k) % 2 ? white : black,
        fx + (k - 0.5) * step,
        0.014,
        fz - half + (j + 0.5) * step,
        step,
        0.014,
        step,
      )
    }
  for (const z of [fz - half - 0.03, fz + half + 0.03]) {
    p.cyl(cream, fx, 0.65, z, 0.047, 1.3)
    p.ball(gold, fx, 1.35, z, 0.077, 0.077, 0.077)
    for (let k = 0; k < 4; k++) p.cyl('#ac2f25', fx, k * 0.273 + 0.19, z, 0.049, 0.104)
  }
  p.finish()
  const gantry = group(scene, fx, 0, fz)
  gantry.rotation.y = Math.PI / 2
  p = parts(gantry)
  p.box('#932e23', 0, 1.17, 0, 3.23, 0.35, 0.086)
  p.box(gold, 0, 1.349, 0, 3.27, 0.032, 0.105)
  const finish = ink(512, 96, (c) => {
    c.fillStyle = cream
    c.font = 'bold 72px Georgia'
    c.textAlign = 'center'
    c.fillText('F I N I S H', 256, 73)
  })
  panel(gantry, finish, 0, 1.17, 0.046, 2, 0.34)
  panel(gantry, finish, 0, 1.17, -0.046, 2, 0.34).rotation.y = Math.PI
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
  stand.userData.hit = { place: 'grandstand' }
  gantry.userData.hit = { sector: board.sectors }
  return { stand, gantry, numbers, stops, front, stables, stewards, alignPrint, obstacles, wood }
}
