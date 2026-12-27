import * as T from 'three'
import { RoundedBoxGeometry } from '/life/three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { roadOptions } from './motion.mjs'

const { PI, sin, cos } = Math
const gold = '#f6ae32',
  ivory = '#fff0ca',
  navy = '#233b54',
  red = '#b22c23',
  jade = '#167764',
  brick = '#ad472f',
  roof = '#44516a',
  glass = '#254453',
  light = '#ffce64',
  walnut = '#632e1c'
const bevel = new RoundedBoxGeometry(1, 1, 1, 1, 0.092),
  cube = new T.BoxGeometry(),
  drum = new T.CylinderGeometry(1, 1, 1, 16),
  cone = new T.ConeGeometry(1, 1, 12),
  dome = new T.SphereGeometry(1, 16, 8, 0, 2 * PI, 0, PI / 2),
  hoop = new T.TorusGeometry(1, 0.034, 6, 40),
  finish = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.44, metalness: 0.09 })

// Bake the painted pieces into a single draw per rigid part. Clones share the casting.
function casting(build) {
  const vertices = [],
    normals = [],
    colors = [],
    indices = []
  const matrix = new T.Matrix4(),
    normal = new T.Matrix3(),
    point = new T.Vector3()
  function piece(shape, color, x, y, z, w, h, d, roll = 0, pitch = 0, yaw = 0) {
    const rgb = new T.Color(color),
      offset = vertices.length / 3
    matrix
      .makeRotationFromEuler(new T.Euler(pitch, yaw, roll))
      .scale(new T.Vector3(w, h, d))
      .setPosition(x, y, z)
    normal.getNormalMatrix(matrix)
    for (let i = 0; i < shape.attributes.position.count; i++) {
      point.fromBufferAttribute(shape.attributes.position, i).applyMatrix4(matrix)
      vertices.push(point.x, point.y, point.z)
      point.fromBufferAttribute(shape.attributes.normal, i).applyNormalMatrix(normal)
      normals.push(point.x, point.y, point.z)
      colors.push(rgb.r, rgb.g, rgb.b)
    }
    if (shape.index) for (const i of shape.index.array) indices.push(i + offset)
    else for (let i = 0; i < shape.attributes.position.count; i++) indices.push(i + offset)
  }
  build(
    (c, x, y, z, w, h, d, ...rot) =>
      piece(w > 0.3 && h > 0.09 && d > 0.25 ? bevel : cube, c, x, y, z, w, h, d, ...rot),
    (...args) => piece(drum, ...args),
    piece,
  )
  const geo = new T.BufferGeometry()
  for (const [name, values] of Object.entries({ position: vertices, normal: normals, color: colors }))
    geo.setAttribute(name, new T.Float32BufferAttribute(values, 3))
  geo.setIndex(indices)
  const model = new T.Mesh(geo, finish)
  model.castShadow = model.receiveShadow = true
  return model
}

function architecture(type) {
  const model = casting((box, post, part) => {
    box(walnut, 0, 0.046, 0, 2.26, 0.092, 1.16)
    box(gold, 0, 0.105, 0, 2.22, 0.042, 1.12)
    box(jade, 0, 0.142, 0, 2.18, 0.04, 1.09)
    if (['college', 'bank', 'chapel', 'estate', 'hospital', 'tower'].includes(type))
      for (const side of [-1, 1]) {
        const x = side * 0.922
        box(walnut, x, 0.203, 0.434, 0.286, 0.109, 0.157)
        for (let j = -1; j <= 1; j++) {
          part(dome, j ? '#306536' : '#739640', x + j * 0.093, 0.251, 0.433, 0.077, 0.118, 0.072)
          part(dome, j ? '#f9bd35' : '#e56641', x + j * 0.093, 0.342, 0.451, 0.033, 0.041, 0.033)
        }
      }
    function window(x, y, z, w = 0.14, h = 0.22) {
      box(ivory, x, y, z, w + 0.048, h + 0.055, 0.045)
      box(glass, x, y, z + 0.021, w, h, 0.036)
      box(ivory, x, y, z + 0.045, 0.015, h, 0.012)
      box(light, x, y + h * 0.21, z + 0.043, w * 0.75, h * 0.31, 0.012)
      box(ivory, x, y - h * 0.53, z + 0.043, w + 0.067, 0.028, 0.075)
    }
    function steps() {
      for (let i = 0; i < 3; i++)
        box(ivory, 0, 0.18 + i * 0.042, 0.483 - i * 0.065, 0.72 - i * 0.052, 0.047, 0.138)
    }
    function flag(x, y, z) {
      post(gold, x, y + 0.22, z, 0.014, 0.49, 0.014)
      part(dome, gold, x, y + 0.46, z, 0.039, 0.055, 0.039)
      box(red, x + 0.161, y + 0.354, z, 0.3, 0.163, 0.026)
      box(ivory, x + 0.161, y + 0.354, z + 0.014, 0.3, 0.026, 0.013)
    }
    if (type === 'airfield') {
      box(roof, 0, 0.18, 0, 2.13, 0.048, 0.51)
      for (let j = -4; j <= 4; j++) box(ivory, 0.226 * j, 0.207, 0, 0.115, 0.015, 0.044)
      for (const x of [-0.95, 0.95])
        for (const z of [-0.39, 0.39]) {
          post(red, x, 0.241, z, 0.044, 0.152, 0.044)
          post(gold, x, 0.334, z, 0.046, 0.041, 0.046)
        }
      post(gold, 0, 0.66, 0, 0.031, 0.93, 0.031)
      return
    }
    if (type === 'fair') {
      for (const side of [-1, 1]) {
        for (const dz of [-0.25, 0.25]) box(red, side * 0.26, 0.755, dz, 0.081, 1.32, 0.082, side * 0.414)
        box(ivory, 0, 0.224, side * 0.25, 1.34, 0.1, 0.108)
      }
      post(gold, 0, 1.35, 0, 0.12, 0.74, 0.12, 0, PI / 2)
      return
    }
    if (type === 'liner') {
      box('#4486a3', 0, 0.17, 0, 2.15, 0.042, 1.07)
      for (let j = 0; j < 4; j++)
        box(j === 3 ? red : navy, 0, 0.245 + j * 0.083, 0, 1.38 + j * 0.19, 0.092, 0.76)
      for (let i = -3; i <= 3; i++) post(gold, i * 0.218, 0.422, 0.389, 0.04, 0.025, 0.04, 0, PI / 2)
      for (let j = 0; j < 2; j++) {
        box(ivory, -0.07, 0.65 + j * 0.23, 0, 1.54 - j * 0.38, 0.234, 0.634)
        box(walnut, -0.07, 0.78 + j * 0.23, 0, 1.64 - j * 0.38, 0.04, 0.706)
        for (let i = -3 + j; i <= 3 - j; i++)
          box(glass, i * 0.203 - 0.07, 0.664 + j * 0.23, 0.321, 0.148, 0.117, 0.033)
      }
      for (let x of [-0.43, 0, 0.43]) {
        post(red, x, 1.23, 0, 0.146, 0.45, 0.146, 0.102)
        post(navy, x - 0.022, 1.46, 0, 0.15, 0.114, 0.15, 0.102)
      }
      flag(-0.958, 0.555, 0)
      return
    }
    if (type === 'chapel') {
      box(ivory, 0, 0.597, 0, 1.64, 0.87, 0.73)
      for (const s of [-1, 1]) {
        box(roof, 0, 1.16, s * 0.224, 1.84, 0.094, 0.59, 0, s * 0.64)
        for (let j = -4; j <= 4; j++)
          box('#71809a', 0.201 * j, 1.211, s * 0.256, 0.019, 0.032, 0.58, 0, s * 0.64)
        for (let i = 0; i < 2; i++) {
          const x = s * (0.433 + i * 0.246)
          window(x, 0.646, 0.364, 0.122, 0.365)
          post('#53a4ab', x, 0.832, 0.38, 0.089, 0.04, 0.089, 0, PI / 2)
        }
      }
      box(ivory, 0, 0.95, 0.158, 0.59, 1.58, 0.612)
      for (let i = -1; i <= 1; i++) box(navy, i * 0.136, 1.49, 0.473, 0.077, 0.25, 0.032)
      box(walnut, 0, 0.45, 0.474, 0.336, 0.57, 0.048)
      post(walnut, 0, 0.733, 0.476, 0.168, 0.045, 0.168, 0, PI / 2)
      box(gold, 0, 0.53, 0.504, 0.021, 0.63, 0.016)
      box(roof, 0, 1.761, 0.158, 0.695, 0.084, 0.723)
      part(cone, jade, 0, 2.15, 0.158, 0.47, 0.744, 0.47, 0, 0, PI / 4)
      post(gold, 0, 2.534, 0.158, 0.048, 0.107, 0.048)
      return
    }
    if (type === 'tower' || type === 'hospital') {
      const hospital = type === 'hospital'
      for (let i = -1; i <= 1; i++) {
        const height = i ? 1.065 : 1.84,
          x = i * 0.613
        box(hospital ? ivory : navy, x, 0.16 + height / 2, 0, 0.595, height, 0.752)
        box(hospital ? red : gold, x, 0.16 + height, 0, 0.632, 0.073, 0.798)
        for (let j = 0; j < (i ? 3 : 5); j++) {
          box(hospital ? '#408291' : '#94b9bc', x, 0.46 + j * 0.302, 0.379, 0.538, 0.187, 0.02)
          for (const dx of [-0.092, 0.092]) box(ivory, x + dx, 0.46 + j * 0.302, 0.396, 0.021, 0.19, 0.018)
        }
      }
      if (hospital) {
        box(ivory, 0, 1.718, 0.406, 0.57, 0.52, 0.058)
        for (let i = 0; i < 2; i++) box(red, 0, 1.718, 0.448, i ? 0.414 : 0.14, i ? 0.14 : 0.414, 0.027)
      } else {
        box(roof, 0, 2.075, 0, 0.43, 0.165, 0.51)
        flag(0, 2.15, 0)
      }
      steps()
      return
    }
    const hall = type === 'college',
      palace = type === 'estate',
      show = type === 'cinema'
    const wall = hall ? brick : palace ? '#f9b86c' : show ? red : '#e1d1ac'
    box(wall, 0, 0.739, -0.075, 1.946, 1.15, 0.745)
    box(ivory, 0, 0.75, -0.064, 2.013, 0.071, 0.762)
    box(ivory, 0, 1.32, -0.064, 2.058, 0.087, 0.839)
    for (const s of [-1, 1]) {
      for (const y of [0.481, 1.026]) for (const x of [0.558, 0.817]) window(x * s, y, 0.302)
      for (const z of [-0.235, 0.087])
        for (const y of [0.485, 1.04]) box(glass, 0.977 * s, y, z, 0.027, 0.242, 0.123)
      box(roof, 0, 1.482, -0.062 + s * 0.22, 2.075, 0.089, 0.545, 0, s * 0.56)
      for (let j = 0; j < 7; j++) {
        const dz = 0.067 * j
        box(
          j % 2 ? '#44556b' : '#38495f',
          0,
          1.682 - dz * 0.625,
          -0.062 + s * dz,
          2.082,
          0.03,
          0.105,
          0,
          s * 0.56,
        )
      }
      for (let j = 0; j < 5; j++) box(ivory, s * 0.971, 0.292 + j * 0.208, 0.302, 0.103, 0.104, 0.043)
      if (palace) {
        post(ivory, s * 0.834, 0.837, 0.19, 0.223, 1.364, 0.223)
        part(cone, navy, s * 0.834, 1.862, 0.19, 0.308, 0.744, 0.308)
        post(gold, s * 0.834, 2.226, 0.19, 0.039, 0.127, 0.039)
        window(s * 0.834, 1.091, 0.412)
      }
    }
    box(walnut, 0, 0.489, 0.322, 0.376, 0.658, 0.049)
    box(gold, 0, 0.51, 0.353, 0.024, 0.63, 0.016)
    steps()
    if (show) {
      for (const s of [-1, 1]) {
        box(ivory, s * 0.784, 0.883, 0.365, 0.363, 1.426, 0.188)
        box(navy, s * 0.784, 0.884, 0.463, 0.29, 1.294, 0.025)
        for (let i = 0; i < 7; i++)
          post(gold, s * 0.784, 0.36 + 0.176 * i, 0.494, 0.046, 0.057, 0.046, 0, PI / 2)
      }
      box(gold, 0, 0.944, 0.413, 1.32, 0.244, 0.319)
      box(red, 0, 0.944, 0.579, 1.252, 0.173, 0.017)
      for (let j = -4; j <= 4; j++) post(ivory, j * 0.137, 0.944, 0.591, 0.041, 0.026, 0.041, 0, PI / 2)
      post(navy, 0, 1.63, 0.291, 0.452, 0.095, 0.452, 0, PI / 2)
      for (let j = 0; j < 5; j++) {
        const a = j * PI * 0.4
        box(gold, -sin(a) * 0.157, 1.63 + cos(a) * 0.157, 0.365, 0.14, 0.413, 0.06, a)
      }
      return
    }
    for (const x of [-0.367, -0.238, 0.238, 0.367]) {
      post(ivory, x, 0.799, 0.45, 0.045, 1.02, 0.045)
      for (const y of [0.319, 1.275]) box(ivory, x, y, 0.45, 0.123, 0.092, 0.133)
    }
    box(ivory, 0, 1.333, 0.381, 0.979, 0.103, 0.322)
    for (let j = 0; j < 11; j++)
      box(j === 0 ? gold : ivory, 0, 1.391 + j * 0.027, 0.374, 0.949 - j * 0.085, 0.033, 0.298)
    post(navy, 0, 1.481, 0.533, 0.113, 0.034, 0.113, 0, PI / 2)
    post(gold, 0, 1.481, 0.557, 0.08, 0.022, 0.08, 0, PI / 2)
    post(ivory, 0, 1.693, -0.063, 0.29, 0.361, 0.29)
    for (let j = 0; j < 10; j++)
      post(glass, 0.265 * cos((j * PI) / 5), 1.745, 0.265 * sin((j * PI) / 5) - 0.063, 0.042, 0.165, 0.042)
    post(gold, 0, 1.884, -0.063, 0.351, 0.054, 0.351)
    part(dome, hall ? jade : navy, 0, 1.914, -0.063, 0.343, 0.32, 0.343)
    flag(0, 2.202, -0.063)
  })
  if (type === 'airfield') {
    const plane = casting((box, post, part) => {
      post(red, 0.126, 0, 0, 0.179, 1.135, 0.179, PI / 2)
      part(cone, red, -0.59, 0, 0, 0.177, 0.881, 0.177, PI / 2)
      part(dome, glass, 0.012, 0.105, 0, 0.206, 0.191, 0.144)
      box(red, -0.849, 0.176, 0, 0.303, 0.309, 0.048, -0.305)
      box(ivory, -0.839, 0.197, 0, 0.298, 0.05, 0.055)
      box(red, -0.842, 0.05, 0, 0.319, 0.052, 0.766)
      for (const y of [-0.094, 0.376]) {
        box(gold, 0.215, y, 0, 0.396, 0.062, 2.13)
        for (const s of [-1, 1]) {
          box(red, 0.215, y, 0.969 * s, 0.403, 0.071, 0.189)
          for (const x of [0.1, 0.356]) post(navy, x, 0.146, 0.706 * s, 0.026, 0.497, 0.026)
        }
      }
      for (const side of [-1, 1]) {
        post(navy, 0.323, -0.206, side * 0.206, 0.031, 0.339, 0.031)
        post(navy, 0.323, -0.34, side * 0.206, 0.111, 0.083, 0.111, 0, PI / 2)
        post(gold, 0.323, -0.34, side * 0.26, 0.044, 0.044, 0.044, 0, PI / 2)
      }
      post(navy, 0.676, 0, 0, 0.19, 0.165, 0.19, PI / 2)
    })
    plane.position.y = 1.19
    const prop = casting((box, post) => {
      box(walnut, 0, 0, 0, 0.05, 1.145, 0.102)
      for (const s of [-1, 1]) box(ivory, 0, 0.495 * s, 0, 0.051, 0.101, 0.105)
      post(gold, 0.034, 0, 0, 0.083, 0.163, 0.083, PI / 2)
    })
    prop.position.x = 0.805
    plane.add(prop)
    model.add(plane)
  }
  if (type === 'fair') {
    const wheel = casting((box, post, part) => {
      for (const dz of [-0.11, 0.11]) {
        part(hoop, red, 0, 0, dz, 1, 1, 1)
        part(hoop, gold, 0, 0, dz, 0.821, 0.821, 1)
        for (let j = 0; j < 6; j++) box(ivory, 0, 0, dz, 0.033, 1.99, 0.035, (j * PI) / 6)
      }
    })
    wheel.position.y = 1.35
    model.add(wheel)
    for (let j = 0; j < 12; j++) {
      const cabin = casting((box) => {
        box([jade, red, navy, gold][j % 4], 0, -0.083, 0, 0.235, 0.163, 0.301)
        box(ivory, 0, 0.034, 0, 0.219, 0.072, 0.273)
        box(red, 0, 0.088, 0, 0.264, 0.039, 0.312)
      })
      cabin.position.set(cos((j * PI) / 6), sin((j * PI) / 6), 0)
      wheel.add(cabin)
    }
  }
  return model
}

// The index identifies a space in this edition, not a translated caption.
const themes = {
  college: [1, 2, 3, 9, 10, 11, 31, 59, 61, 101],
  chapel: [24, 25, 107, 116],
  hospital: [35, 40, 41, 58, 84],
  airfield: [5, 30, 72, 102, 134, 144, 147],
  fair: [7, 14, 20, 22, 37, 45, 56, 82, 96, 112, 129, 133, 146],
  liner: [17, 21, 26, 34, 75, 76, 100, 155],
  estate: [13, 27, 28, 36, 55, 69, 79, 81, 98, 106, 114, 135, 152, 159, 161, 162],
  cinema: [8, 46, 47, 52, 54, 62, 67, 77, 89, 94, 99, 117, 123, 130],
  tower: [4, 12, 15, 23, 32, 39, 51, 80, 86, 103, 105, 132, 149],
}
export const themeFor = (id) => Object.keys(themes).find((k) => themes[k].includes(id)) || 'bank'

// Sites in the gutters beside the roads. Reserve the footprints before planting trees.
export const sites = [
  [1, -1.89, 6.247, 0.655, 0.12],
  [12, 1.89, 6.25, 0.655, -0.12],
  [11, 3.65, 10.51, 0.418, -0.04],
  [25, 5.8, 6.81, 0.632, -0.21],
  [20, 9.25, 5.74, 0.664, -0.35],
  [35, 6.52, -0.15, 0.62, -0.35],
  [161, -5.92, 4.46, 0.81, 0.23],
  [52, -7.12, -7.21, 0.497, 0.12],
  [67, -2.12, -8.58, 0.61, 0.21],
  [76, 2.883, -9.14, 0.537, -0.15],
  [84, 9.34, -5.63, 0.545, -0.38],
  [82, 9.32, -8.11, 0.585, -0.24],
  [144, -7.69, 5.56, 0.526, 0.14],
  [139, -9.383, -0.95, 0.566, 0.38],
  [149, -6.75, 9.087, 0.48, 0.033],
  [132, -6.691, -2.73, 0.435, 0],
  [86, 6.624, -4.1, 0.526, -0.1],
]

export function landmarks(scene, deckHeight, clear) {
  const built = new Map(),
    places = []
  function model(type) {
    if (!built.has(type)) built.set(type, architecture(type))
    return built.get(type).clone()
  }
  for (const [id, x, z, requested, a] of sites) {
    let s = requested
    while (s > 0.25 && !clear(x, z, 2.26 * s, 1.16 * s, a)) s -= 0.025
    if (s <= 0.25) continue
    const m = model(themeFor(id))
    m.rotation.y = a
    m.position.set(x, deckHeight(x, z, false) - 0.016, z)
    m.scale.setScalar(s)
    m.userData.tile = id
    places.push(m)
    scene.add(m)
  }
  const stage = new T.Group()
  const support = casting((box, post) => {
    for (const x of [-0.73, 0.73]) post(gold, x, -0.5, 0, 0.095, 1, 0.095)
    box(walnut, 0, -0.115, 0, 1.94, 0.23, 0.75)
  })
  scene.add(support)
  scene.add(stage)
  stage.visible = false
  let current = null,
    spot = null
  // Park the model only on scenery. Test the whole plinth including its spring overshoot.
  function findSpot(car) {
    for (const size of [0.72, 0.57, 0.44, 0.34]) {
      for (const dz of [-1.53, -1.17, -1.96, -0.68, 0.05, -2.48]) {
        for (const dx of [0, -0.65, 0.65, -1.28, 1.28, -1.81, 1.81]) {
          if (Math.hypot(dx, dz) < 1.16) continue
          const x = car.x + dx,
            z = car.z + dz
          if (Math.abs(x) > 10 - size || z < -12.65 + size * 0.61 || z > 10.64 - size * 0.61) continue
          if (Math.abs(x + 5.62) < 2.14 + size && Math.abs(z - 2.27) < 1.18 + size * 0.6) continue
          if (clear(x, z, 2.54 * size, 1.32 * size, 0.12)) return { x, z, size }
        }
      }
    }
    return false
  }
  function display(id) {
    if (id === current) return
    current = id
    spot = null
    stage.clear()
    if (id != null) {
      const m = model(themeFor(id))
      m.userData.tile = id
      stage.add(m)
    }
  }
  function frame(t, car, amount, overview) {
    stage.visible = amount > 0 && current != null
    support.visible = false
    if (stage.visible && spot === null) spot = findSpot(car)
    if (!spot) stage.visible = false
    if (stage.visible) {
      const { x: sx, z: sz } = spot
      // The rising plinth clears the raised track, even next to the crossing.
      let floor = 0
      for (const dx of [-0.93, 0, 0.93])
        for (const dz of [-0.4, 0, 0.4]) floor = Math.max(floor, deckHeight(sx + dx, sz + dz, false) - 0.02)
      if (Math.abs(sz + 1.55) < 1.08 && Math.abs(sx + 3.7) < 1.84) floor = Math.max(floor, 0.818)
      stage.position.set(sx, floor, sz)
      stage.rotation.y = 0.12
      const size = amount * spot.size
      stage.scale.setScalar(size)
      support.visible = floor > 0.04
      support.position.copy(stage.position)
      support.rotation.copy(stage.rotation)
      support.scale.set(size, floor, size)
    }
    for (const m of places) {
      const p = m.position
      m.visible =
        !stage.visible || Math.abs(p.x - stage.position.x) > 2.03 || Math.abs(p.z - stage.position.z) > 1.19
      if (car && !overview && p.z > car.z && p.z - car.z < 2.3 && Math.abs(p.x - car.x) < 1.07)
        m.visible = false
    }
    for (const m of [...places, ...stage.children]) {
      const wheel = m.children[0]
      if (wheel && themeFor(m.userData.tile) === 'airfield') {
        wheel.rotation.set(0.22 * cos(t * 1.91), -0.63 + 0.16 * cos(t * 1.16), 0.105 + 0.145 * sin(t * 1.91))
        wheel.position.y = 1.22 + 0.168 * sin(t * 1.69)
        wheel.children[0].rotation.x = t * 18
      } else if (wheel && m.visible) {
        wheel.rotation.z = t * 0.37
        for (const cabin of wheel.children) cabin.rotation.z = -wheel.rotation.z
      }
    }
    return stage.visible ? stage.position : null
  }
  function hit(ray) {
    const hits = ray.intersectObjects(
      places.filter((m) => m.visible).concat(stage.visible ? stage.children : []),
      true,
    )
    if (!hits.length) return
    let m = hits[0].object
    while (m.userData.tile == null) m = m.parent
    return { id: m.userData.tile, distance: hits[0].distance }
  }
  return { frame, hit, display }
}

// Enamel direction signs sit on the two exits. They open a preview, never spend money.
export function signposts(scene, board) {
  const signs = [-1, 1].map((side) => {
    const pole = casting((box, post) => {
      post(walnut, 0, 0.42, 0, 0.048, 0.84, 0.048)
      post(gold, 0, 0.09, 0, 0.129, 0.1, 0.129)
    })
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 176
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    const face = new T.Mesh(new T.PlaneGeometry(1.86, 0.677), new T.MeshBasicMaterial({ map }))
    face.position.set(0, 1, 0.045)
    pole.add(face)
    scene.add(pole)
    pole.visible = false
    function paint(label) {
      const c = canvas.getContext('2d')
      c.fillStyle = side < 0 ? '#8d3036' : '#183857'
      c.fillRect(0, 0, 512, 176)
      c.strokeStyle = '#ffda8c'
      c.lineWidth = 6
      c.strokeRect(9, 9, 494, 158)
      c.fillStyle = '#fff7dc'
      c.textAlign = 'center'
      c.font = 'bold 65px Georgia'
      c.fillText(label, 256 - side * 29, 111, 380)
      c.beginPath()
      c.moveTo(256 + side * 226, 88)
      c.lineTo(256 + side * 181, 48)
      c.lineTo(256 + side * 181, 128)
      c.fill()
      map.needsUpdate = true
    }
    return { pole, paint, side }
  })
  function frame(g, car, active, tilt, angle) {
    const options =
      active && ['start', 'route'].includes(g.phase) && g.me === g.actor ? roadOptions(g, board) : []
    for (const [i, sign] of signs.entries()) {
      const { pole, paint, side } = sign
      const o = options.length === 1 ? options.find((o) => Number(o.key) === i) : options[i]
      pole.visible = !!o
      if (!o) continue
      pole.userData.choice = Number(o.key)
      if (pole.userData.label !== o.label) {
        paint(o.label)
        pole.userData.label = o.label
      }
      // Keep both choices legible when looking back along the route.
      const front = tilt > 1 ? 1.96 : 2.35
      const x = side * 1.086
      pole.position.set(
        car.x + x * Math.cos(angle) + front * Math.sin(angle),
        car.y + 0.024,
        car.z + front * Math.cos(angle) - x * Math.sin(angle),
      )
      pole.rotation.y = angle
      pole.children[0].rotation.x = -tilt
    }
  }
  function hit(ray) {
    return (
      signs.find(({ pole }) => pole.visible && ray.intersectObject(pole, true).length)?.pole.userData
        .choice ?? -1
    )
  }
  return { frame, hit }
}

// A small burst of enamel confetti or spinning coins, shared by all players.
export function celebration(scene) {
  const coins = new T.InstancedMesh(
    drum,
    new T.MeshStandardMaterial({ color: gold, roughness: 0.28, metalness: 0.52 }),
    12,
  )
  const paper = new T.InstancedMesh(cube, new T.MeshStandardMaterial(), 42)
  const pose = new T.Object3D()
  for (let j = 0; j < paper.count; j++)
    paper.setColorAt(j, new T.Color([red, ivory, jade, gold, '#1382d7', '#fc669e'][j % 6]))
  for (const mesh of [coins, paper]) {
    mesh.frustumCulled = false
    mesh.visible = false
    scene.add(mesh)
  }
  return (car, elapsed, change, special) => {
    coins.visible = paper.visible = false
    if (elapsed < 0 || elapsed > 1500 || (!special && !change)) return
    const mesh = special ? paper : coins
    mesh.visible = true
    for (let i = 0; i < mesh.count; i++) {
      const u = T.MathUtils.clamp((elapsed - (i % 7) * 44) / 1200, 0, 1)
      const a = i * 2.4
      const scale = Math.min(1, u * 12, (1 - u) * 5)
      const f = mesh === paper ? u : change < 0 ? u : 1 - u
      pose.position.set(
        car.x + cos(a) * f * 2.39,
        car.y + 0.42 + u * (1 - u) * (7.6 + (i % 6) * 0.89),
        car.z + sin(a) * f * 1.48,
      )
      pose.rotation.set(a + u * 9, u * 8, a + u * 6)
      pose.scale
        .set(...(mesh === paper ? [0.079, 0.019, 0.153] : [0.123, 0.043, 0.123]))
        .multiplyScalar(scale)
      pose.updateMatrix()
      mesh.setMatrixAt(i, pose.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }
}
