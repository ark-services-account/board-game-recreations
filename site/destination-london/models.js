import * as T from 'three'
import { shift } from './common.js'
import { RoundedBoxGeometry } from './three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { data, pos, colours } from './common.js'
const dark = '#173537',
  gold = '#df9f40',
  cream = '#fff3ce',
  slate = '#405866',
  leaf = '#488658',
  red = '#ce4132',
  glass = '#315660',
  stone = '#edbd78'
const cube = new T.BoxGeometry(),
  round = new RoundedBoxGeometry(1, 1, 1, 1, 0.14)
const cylinder = new T.CylinderGeometry(0.5, 0.5, 1, 32)
const spire = new T.CylinderGeometry(0.045, 0.66, 1, 4).rotateY(Math.PI / 4)
const ball = new T.IcosahedronGeometry(0.5, 1)
const cap = new T.SphereGeometry(0.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)
const tmp = new T.Object3D()
const materials = new Map()
function material(c) {
  if (!materials.has(c))
    materials.set(
      c,
      new T.MeshStandardMaterial({ color: c, roughness: 0.62, metalness: c === gold ? 0.32 : 0.04 }),
    )
  return materials.get(c)
}
export function mesh(parent, geom, c, x, y, z, w = 1, h = 1, d = 1) {
  const m = new T.Mesh(geom, typeof c === 'string' ? material(c) : c)
  m.position.set(x, y, z)
  m.scale.set(w, h, d)
  m.castShadow = m.receiveShadow = true
  parent.add(m)
  return m
}
// A colour attribute per instance keeps the hundreds of windows and street details in a handful of draws.
export function kit(group) {
  const batches = new Map()
  let owner = null
  function part(geo, c, x, y, z, w, h, d, ry = 0, rz = 0, rx = 0) {
    if (!batches.has(geo)) batches.set(geo, [])
    tmp.position.set(x, y, z)
    tmp.scale.set(w, h, d)
    tmp.rotation.set(rx, ry, rz)
    tmp.updateMatrix()
    batches.get(geo).push([tmp.matrix.clone(), c, owner])
  }
  function finish() {
    for (const [geo, items] of batches) {
      const batch = new T.InstancedMesh(geo, material('#ffffff'), items.length)
      batch.castShadow = batch.receiveShadow = true
      items.forEach(([matrix, c], i) => {
        batch.setMatrixAt(i, matrix)
        batch.setColorAt(i, new T.Color(c))
      })
      batch.userData.places = items.map((row) => row[2])
      group.add(batch)
    }
  }
  return {
    box: (...a) => part(cube, ...a),
    disc: (...a) => part(cylinder, ...a),
    soft: (...a) => part(round, ...a),
    part,
    place: (id) => {
      owner = id
    },
    finish,
  }
}
export function print(parent, w, d, x, y, z, draw, res = 384) {
  const cvs = document.createElement('canvas')
  cvs.width = res
  cvs.height = Math.round((res * d) / w)
  const pen = cvs.getContext('2d')
  pen.scale(res / w, res / w)
  draw(pen, w, d)
  const map = new T.CanvasTexture(cvs)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const m = mesh(
    parent,
    new T.PlaneGeometry(w, d),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
    x,
    y,
    z,
  )
  m.rotation.x = -Math.PI / 2
  m.castShadow = m.receiveShadow = false
  return m
}
export function lettering(ctx, text, x, y, size, colour = dark, max = 10) {
  ctx.fillStyle = colour
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '900 ' + size + 'px Arial, sans-serif'
  ctx.fillText(text, x, y, max)
}
export function taxi(index) {
  const group = new T.Group(),
    c = colours[index]
  group.name = 'Taxi ' + (index + 1)
  const { box, soft, part, finish } = kit(group)
  const chrome = '#dce3e9',
    rubber = '#15151b'
  soft(c, -0.06, 0.193, 0, 0.648, 0.23, 0.432)
  soft(c, 0.27, 0.212, 0, 0.236, 0.184, 0.313)
  soft(c, -0.311, 0.285, 0, 0.124, 0.159, 0.402)
  box(chrome, -0.049, 0.285, 0, 0.566, 0.014, 0.427)
  box(chrome, -0.06, 0.11, 0, 0.61, 0.021, 0.454)
  soft('#546e83', -0.045, 0.32, 0, 0.515, 0.23, 0.365)
  soft(c, -0.05, 0.43, 0, 0.53, 0.066, 0.39)
  box(c, -0.067, 0.331, 0, 0.029, 0.19, 0.382)
  for (const s of [-1, 1]) {
    box(c, -0.289, 0.328, s * 0.177, 0.032, 0.19, 0.03)
    box(c, 0.196, 0.328, s * 0.177, 0.032, 0.19, 0.03)
    soft(c, 0.262, 0.184, s * 0.168, 0.221, 0.149, 0.119)
    soft(c, -0.255, 0.183, s * 0.184, 0.235, 0.136, 0.098)
    box(chrome, 0.01, 0.254, s * 0.218, 0.052, 0.012, 0.015)
    box(chrome, -0.204, 0.254, s * 0.218, 0.052, 0.012, 0.015)
    box(rubber, -0.056, 0.195, s * 0.217, 0.005, 0.147, 0.005)
    box(chrome, 0.17, 0.325, s * 0.225, 0.012, 0.012, 0.075)
    soft(c, 0.176, 0.337, s * 0.254, 0.032, 0.045, 0.047)
    part(cylinder, chrome, 0.373, 0.209, s * 0.154, 0.083, 0.022, 0.083, 0, Math.PI / 2)
    part(cylinder, '#fff1bc', 0.387, 0.209, s * 0.154, 0.061, 0.014, 0.061, 0, Math.PI / 2)
    part(cylinder, '#f79a20', 0.377, 0.153, s * 0.154, 0.026, 0.013, 0.026, 0, Math.PI / 2)
    box(red, -0.38, 0.19, s * 0.132, 0.017, 0.07, 0.05)
    for (const x of [-0.235, 0.235]) {
      part(cylinder, '#172528', x, 0.108, 0.197 * s, 0.19, 0.069, 0.19, 0, 0, Math.PI / 2)
      part(cylinder, '#c3c9be', x, 0.108, 0.234 * s, 0.093, 0.009, 0.093, 0, 0, Math.PI / 2)
    }
  }
  soft(chrome, 0, 0.109, 0, 0.81, 0.042, 0.436)
  soft(chrome, 0.389, 0.216, 0, 0.036, 0.181, 0.188)
  box(rubber, 0.41, 0.213, 0, 0.013, 0.149, 0.159)
  for (let i = -4; i <= 4; i++) box(chrome, 0.418, 0.213, i * 0.017, 0.005, 0.144, 0.005)
  soft(rubber, 0.102, 0.484, 0, 0.099, 0.083, 0.206)
  soft('#ffbf32', 0.11, 0.49, 0, 0.098, 0.071, 0.179)
  finish()
  print(
    group,
    0.205,
    0.205,
    -0.11,
    0.465,
    0,
    (ctx) => {
      ctx.fillStyle = cream
      ctx.beginPath()
      ctx.arc(0.102, 0.102, 0.101, 0, 7)
      ctx.fill()
      lettering(ctx, String(index + 1), 0.102, 0.112, 0.167)
    },
    96,
  )
  const lamp = print(
    group,
    0.163,
    0.069,
    0.161,
    0.49,
    0,
    (ctx) => lettering(ctx, 'TAXI', 0.081, 0.037, 0.056, '#291f15', 0.15),
    96,
  )
  lamp.rotation.set(0, Math.PI / 2, 0)
  return group
}
// Sweep the kerbs, tarmac and transverse seams in one coloured mesh per
// road. The spline passes through the same centres used for hit testing.
function carriageway(parent, road) {
  const line = new T.CatmullRomCurve3(
    road.ids.map((id) => {
      const [x, z] = pos(id)
      return new T.Vector3(x, 0, z)
    }),
  )
  const n = road.ids.length - 1,
    vertices = [],
    colours = []
  function strip(t, end, left, right, y, colour) {
    const c = new T.Color(colour)
    const row = (u) => {
      const p = line.getPoint(u),
        d = line.getTangent(u)
      return [left, right].map((w) => [p.x + w * d.z, y, p.z - w * d.x])
    }
    const [a, b] = row(t),
      [u, v] = row(end)
    for (const point of [a, u, b, b, u, v]) {
      vertices.push(...point)
      colours.push(c.r, c.g, c.b)
    }
  }
  for (let i = 0; i < n * 8; i++) {
    const a = i / (n * 8),
      b = (i + 1) / (n * 8)
    const trim = road.bridge ? '#edbb67' : '#fff3d3'
    strip(a, b, -0.51, 0.51, 0.191, '#2a3543')
    strip(a, b, -0.475, 0.475, 0.218, trim)
    strip(a, b, -0.438, 0.438, 0.239, Math.round(i / 8) % 2 ? '#586879' : '#677889')
    if (i % 8 === 3) strip(a, b, -0.436, 0.436, 0.243, '#b3c0bf')
    if (i % 8 === 0 || i % 8 === 7) strip(a, b, -0.03, 0.03, 0.252, '#fffcdf')
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
  geo.computeVertexNormals()
  const lane = mesh(
    parent,
    geo,
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }),
    0,
    0,
    0,
  )
  lane.castShadow = false
}
export function city(group) {
  const { part, box, disc, soft, finish, place } = kit(group)
  let seed = 45
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  for (const [y, h, w, d, c] of [
    [-0.405, 0.32, 21.35, 15.35, '#821d19'],
    [-0.246, 0.06, 21.32, 15.32, '#fff5d5'],
    [-0.148, 0.26, 21.3, 15.3, '#be211e'],
    [-0.075, 0.143, 20.66, 14.66, '#ebdbae'],
  ]) {
    mesh(group, new RoundedBoxGeometry(w, h, d, 2, 0.12), c, 0, y, 0)
  }
  for (const s of [-1, 1]) {
    box(gold, 10.19 * s, 0.006, 0, 0.055, 0.02, 14.5)
    box(gold, 0, 0.006, 7.18 * s, 20.43, 0.02, 0.055)
    for (const t of [-1, 1]) disc(gold, 10.18 * s, 0.025, 7.17 * t, 0.16, 0.05, 0.16)
  }
  function river(x) {
    return 3.14 + 0.52 * Math.sin(0.83 * x) + 2.16 * Math.exp(-((x + 8.7) ** 2) / 4)
  }
  function ribbon(width, y, c) {
    const path = new T.PlaneGeometry(20.48, width, 112, 1).rotateX(-Math.PI / 2)
    const attr = path.attributes.position
    for (let i = 0; i < attr.count; i++) attr.setZ(i, attr.getZ(i) + river(attr.getX(i)))
    const layer = mesh(group, path, c, 0, y, 0)
    layer.castShadow = false
  }
  ribbon(1.84, 0.039, '#f1db9e')
  ribbon(1.58, 0.054, '#4296bb')
  for (let i = 0; i < 83; i++) {
    const x = -10.16 + i * 0.247
    const z = river(x)
    for (let j = 0; j < 2; j++)
      box(
        rand() > 0.55 ? '#95d7c6' : '#258d99',
        x,
        0.06,
        z + rand() * 1.28 - 0.64,
        0.12 + rand() * 0.27,
        0.01,
        0.024,
      )
  }
  // Engraved street map under the raised enamel playing track.
  print(
    group,
    20.25,
    14.29,
    0,
    0.012,
    0,
    (ctx, w, h) => {
      ctx.translate(w / 2, h / 2)
      ctx.strokeStyle = '#e5d4ac'
      ctx.lineWidth = 0.022
      for (let row = -11; row <= 11; row++)
        for (let col = -13; col <= 13; col++) {
          const x = col * 0.83 + Math.sin(row * 0.32) * 0.47,
            z = row * 0.65 + Math.sin(col * 0.57) * 0.21
          ctx.save()
          ctx.translate(x, z)
          ctx.rotate(0.1 * Math.cos(row * 0.3) + 0.14 * Math.cos(col * 0.6))
          ctx.fillStyle = ['#f4eccd', '#ecdeb9', '#f0e6ca', '#e3e5bd', '#f7edcf'][Math.floor(rand() * 5)]
          ctx.fillRect(-0.36, -0.26, 0.72, 0.52)
          ctx.strokeRect(-0.36, -0.26, 0.72, 0.52)
          ctx.restore()
        }
    },
    1536,
  )
  for (const x of [-6.6, -3.3, 0, 3.3, 6.6]) {
    for (const z of [-4.13, -0.82]) {
      if (z > -1 && x === 6.6) continue
      soft('#9eb669', x, 0.035, z, 2.42, 0.05, 1.97)
      soft('#f0deac', x, 0.069, z, 2.18, 0.028, 1.18)
    }
  }
  for (const road of data.streets) carriageway(group, road)
  const labels = []
  for (const n of data.nodes) {
    const [x, z] = pos(n.id)
    disc('#2d2430', x, 0.24, z, 1.235, 0.14, 1.235)
    disc('#fff8de', x, 0.315, z, 1.123, 0.03, 1.123)
    disc('#c42f2e', x, 0.333, z, 0.99, 0.016, 0.99)
    const number = data.nodes.indexOf(n) + 1
    const marker = print(
      group,
      0.88,
      0.76,
      x,
      0.35,
      z,
      (ctx) => lettering(ctx, String(number), 0.44, 0.412, 0.52, cream),
      96,
    )
    marker.name = 'stop-number'
    const plate = print(group, 2.48, 0.48, x, 0.34, z + 0.72, (ctx, w, d) => {
      ctx.fillStyle = '#143e3c'
      ctx.beginPath()
      ctx.roundRect(0, 0, w, d, 0.1)
      ctx.fill()
      lettering(ctx, n.label, w / 2, 0.263, 0.329, '#fff5da', w - 0.13)
    })
    labels.push(plate)
  }
  function tree(x, z, size = 0.7) {
    box('#856043', x, 0.19, z, 0.075, 0.37, 0.075)
    const c = ['#237054', '#69a34c', '#388453', '#96b940', '#2f7156'][Math.floor(rand() * 5)]
    part(ball, c, x, size * 0.58 + 0.12, z, size * 0.65, size * 0.89, size * 0.69)
    part(ball, c, x + 0.11, size * 0.48 + 0.12, z + 0.1, size * 0.51, size * 0.59, size * 0.51)
  }
  function house(x, z, w, h, c, roof = slate) {
    box(c, x, 0.07 + h / 2, z, w, h, 0.58)
    box(cream, x, 0.14, z, w + 0.05, 0.1, 0.62)
    box(roof, x, h + 0.124, z, w + 0.084, 0.129, 0.68)
    box(roof, x, h + 0.224, z, w - 0.035, 0.124, 0.48)
    box('#ab5940', x + w * 0.31, h + 0.29, z - 0.13, 0.106, 0.26, 0.108)
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        for (let y = 0.34; y < h; y += 0.34)
          box(glass, x + (i - 1) * w * 0.29, y, z + s * 0.298, w * 0.138, 0.176, 0.024)
      }
    }
    box(dark, x, 0.25, z + 0.309, 0.145, 0.32, 0.027)
  }
  const fronts = ['#d27a50', '#f2ba78', '#fff1c8', '#de8c72', '#78ada1', '#e8b385']
  for (const [x, z] of [
    [-6.6, -4.23],
    [-3.3, -4.23],
    [0, -4.23],
    [-6.6, -0.88],
    [0, -0.88],
  ]) {
    for (let i = -1; i <= 1; i++) {
      place(
        (z < -2
          ? {
              '-6.6': ['paddington', 'marylebone', 'marylebone'],
              '-3.3': ['marylebone', 'euston', 'euston'],
              0: ['euston', 'kingscross', 'kingscross'],
            }
          : { '-6.6': ['nottinghill', 'kensington', 'mayfair'], 0: ['soho', 'soho', 'holborn'] })[x][i + 1],
      )
      house(x + i * 0.715, z - 0.17, 0.692, 0.67 + rand() * 0.57, fronts[Math.floor(rand() * fronts.length)])
      place(null)
      tree(x + i * 0.88, z + 0.69, 0.48 + rand() * 0.34)
    }
  }
  for (let i = 0; i < 45; i++) {
    const x = rand() * 19.7 - 9.8
    tree(x, -6.72 + rand() * 0.37, 0.45 + rand() * 0.72)
  }
  for (let i = 0; i < 16; i++) {
    const z = -5 + i * 0.63
    tree(-9.64 + rand() * 0.47, z, 0.69 + rand() * 0.45)
    tree(9.42 + rand() * 0.46, z, 0.47 + rand() * 0.73)
  }
  for (const x of [-6.6, -3.3, 0, 3.3, 6.6]) {
    for (let i = -1; i <= 1; i++) tree(x + i * 0.73, 4.6 + rand() * 0.29, 0.41 + rand() * 0.36)
    if (x !== 0) for (let i = -1; i <= 1; i++) tree(x + i * 0.7, 1.93, 0.51 + rand() * 0.21)
  }
  // Parliament and Elizabeth Tower. Separate clock faces keep their hands legible at close range.
  function tower(x, z, h, w) {
    box(stone, x, h / 2, z, w, h, w)
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        box(cream, x + sx * w * 0.46, h * 0.53, z + sz * w * 0.46, 0.072, h * 1.05, 0.072)
        for (const i of [-1, 0, 1])
          box('#865939', x + sx * w * 0.504, h * 0.52, z + i * w * 0.206, 0.018, h * 0.7, 0.053)
        for (const i of [-1, 0, 1])
          box('#865939', x + i * w * 0.206, h * 0.52, z + sz * w * 0.504, 0.053, h * 0.7, 0.018)
      }
    for (const i of [0.15, 0.55, 0.91, 1]) box(gold, x, h * i, z, w + 0.1, 0.084, w + 0.1)
  }
  place('westminster')
  tower(-2.62, -0.48, 2.27, 0.59)
  box(stone, -2.62, 2.64, -0.48, 0.718, 0.75, 0.718)
  for (let i = 0; i < 4; i++) {
    const canvas = print(
      group,
      0.59,
      0.59,
      -2.62 + Math.sin((i * Math.PI) / 2) * 0.365,
      2.64,
      -0.48 + Math.cos((i * Math.PI) / 2) * 0.365,
      (ctx) => {
        ctx.translate(0.295, 0.295)
        ctx.fillStyle = cream
        ctx.strokeStyle = dark
        ctx.lineWidth = 0.03
        ctx.beginPath()
        ctx.arc(0, 0, 0.274, 0, 7)
        ctx.fill()
        ctx.stroke()
        for (let j = 0; j < 12; j++) {
          ctx.rotate(Math.PI / 6)
          ctx.fillStyle = dark
          ctx.fillRect(-0.012, -0.246, 0.024, 0.047)
        }
        ctx.beginPath()
        ctx.moveTo(-0.126, -0.06)
        ctx.lineTo(0, 0)
        ctx.lineTo(0.126, -0.155)
        ctx.stroke()
      },
      128,
    )
    canvas.rotation.set(0, (i * Math.PI) / 2, 0)
  }
  for (const h of [2.3, 3.02]) box(gold, -2.62, h, -0.48, 0.8, 0.09, 0.8)
  part(spire, '#22635d', -2.62, 3.37, -0.48, 0.81, 0.64, 0.81)
  box(gold, -2.62, 3.61, -0.48, 0.29, 0.24, 0.29)
  part(spire, slate, -2.62, 3.99, -0.48, 0.41, 0.61, 0.41)
  disc(gold, -2.62, 4.31, -0.48, 0.062, 0.41, 0.062)
  house(-3.65, -0.85, 1.35, 0.83, stone, '#326862')
  for (let i = 0; i < 5; i++) tower(-4.27 + i * 0.28, -0.47, i === 0 ? 1.57 : 1.09, 0.197)
  // St Paul's drum, colonnade and lantern
  place('stpauls')
  const sx = 3.28,
    sz = -3.97
  house(sx, sz, 2.03, 0.77, '#f5ddae')
  for (const x of [-0.78, 0.78]) {
    tower(sx + x, sz + 0.22, 1.23, 0.23)
    part(spire, slate, sx + x, 1.44, sz + 0.22, 0.29, 0.39, 0.29)
  }
  disc(cream, sx, 1.17, sz, 1.04, 0.69, 1.04)
  for (let i = 0; i < 16; i++)
    disc(stone, sx + 0.51 * Math.sin(i * 0.393), 1.25, sz + 0.51 * Math.cos(i * 0.393), 0.086, 0.54, 0.086)
  disc(cream, sx, 1.59, sz, 1.27, 0.158, 1.27)
  part(cap, '#417573', sx, 1.67, sz, 1.2, 1.57, 1.2)
  disc(gold, sx, 2.51, sz, 0.214, 0.35, 0.214)
  part(ball, gold, sx, 2.75, sz, 0.14, 0.16, 0.14)
  place('tower')
  // Twin stone bridge towers and blue suspension stays straddle the eastern link.
  for (const z of [2.31, 4.17]) {
    for (const x of [7.47, 9.03]) {
      box('#ecd6ac', x, 1.03, z, 0.39, 1.98, 0.51)
      for (const y of [0.46, 1.49, 2]) box(cream, x, y, z, 0.48, 0.1, 0.62)
      for (const y of [0.95, 1.76]) box(glass, x, y, z + 0.264, 0.12, 0.28, 0.027)
      part(spire, '#276979', x, 2.38, z, 0.56, 0.69, 0.64)
      box(gold, x, 2.7, z, 0.04, 0.25, 0.04)
    }
    box(stone, 8.25, 1.73, z, 1.35, 0.44, 0.4)
    part(spire, slate, 8.25, 2.07, z, 0.71, 0.41, 0.54)
  }
  for (const x of [7.56, 8.94]) {
    box('#4389a2', x, 1.64, 3.24, 0.21, 0.15, 2.05)
    for (const s of [-1, 1]) {
      part(cube, '#4389a2', x, 0.94, 3.24 + s * 1.72, 0.091, 0.1, 2.03, 0, 0, s * 0.78)
      for (let i = 1; i < 5; i++)
        box(cream, x, 0.23 + i * 0.138, 3.24 + s * (2.43 - i * 0.29), 0.04, i * 0.278, 0.04)
    }
  }
  place('southbank')
  // London Eye
  const wx = 0.07,
    wz = 2.18
  part(new T.TorusGeometry(1.01, 0.046, 8, 56), cream, wx, 1.46, wz, 1, 1, 1)
  for (let i = 0; i < 20; i++) {
    const a = (i * Math.PI) / 10
    part(cube, cream, wx + 0.5 * Math.cos(a), 1.46 + 0.5 * Math.sin(a), wz, 0.99, 0.019, 0.023, 0, a)
    soft(i % 5 ? '#96c7c8' : red, wx + Math.cos(a), 1.46 + Math.sin(a), wz, 0.194, 0.143, 0.171)
  }
  for (const s of [-1, 1]) part(cube, cream, wx + s * 0.25, 0.793, wz + 0.065, 0.08, 1.52, 0.09, 0, s * 0.354)
  part(ball, red, wx, 1.46, wz + 0.06, 0.21, 0.21, 0.21)
  place('tower')
  // White Tower, modern financial district, Battersea chimneys and station canopy
  house(9.16, -4.69, 1.18, 0.95, '#e9cb98')
  for (const x of [8.66, 9.66])
    for (const z of [-5.08, -4.29]) {
      tower(x, z, 1.14, 0.32)
      part(spire, slate, x, 1.41, z, 0.4, 0.47, 0.4)
    }
  place('bank')
  for (const [x, z, h] of [
    [2.76, -1.12, 1.18],
    [3.43, -1.31, 1.69],
    [4.03, -0.79, 1.26],
  ]) {
    soft('#599495', x, h * 0.5, z, 0.54, h, 0.53)
    for (let i = 0.26; i < h; i += 0.257) box('#cfe1cc', x, i, z, 0.569, 0.052, 0.56)
  }
  place('battersea')
  house(-7.4, 5.99, 1.75, 0.68, '#bb6744')
  for (const x of [-8.12, -6.68])
    for (const z of [5.72, 6.24]) {
      box('#b35b3b', x, 0.47, z, 0.31, 0.87, 0.31)
      disc(cream, x, 1.32, z, 0.157, 0.95, 0.157)
    }
  place('kingscross')
  for (let i = 0; i < 3; i++) {
    const x = 2.79 + i * 0.57
    box('#b5684f', x, 0.403, -5.91, 0.56, 0.8, 0.92)
    part(cap, '#4b736a', x, 0.8, -5.91, 0.56, 0.65, 1)
    box(glass, x, 0.472, -5.44, 0.39, 0.53, 0.05)
  }
  place(null)
  // Station arches, markets and riverfront terraces.
  for (const [x, z, id] of [
    [-9.55, 1.91, 'chelsea'],
    [-4.08, 1.85, 'victoria'],
    [-0.08, 4.5, 'waterloo'],
    [3.32, 4.23, 'borough'],
    [6.58, 4.64, 'bermondsey'],
  ]) {
    place(id)
    const width = id === 'chelsea' ? 0.43 : 0.72
    for (const side of [-1, 1]) {
      house(
        x + (side * width) / 2,
        z,
        width,
        0.62 + rand() * 0.39,
        fronts[Math.floor(rand() * fronts.length)],
      )
      for (let k = -2; k <= 2; k++)
        box(
          k % 2 ? red : cream,
          x + (side * width) / 2 + (k * width) / 5,
          0.47,
          z + 0.38,
          width / 5,
          0.085,
          0.23,
        )
    }
  }
  place(null)
  // Riverside gardens and the eastern commercial quarter.
  place('bank')
  for (let i = 0; i < 3; i++) {
    const x = 6.42 + i * 0.6,
      z = 0.58 - i * 0.42
    house(x, z, 0.52, 0.61 + i * 0.21, fronts[i + 1])
    box(cream, x, 0.27, z + 0.31, 0.32, 0.14, 0.04)
  }
  place(null)
  for (const [x, z] of [
    [7.92, -1.14],
    [6.04, 1.31],
    [7.48, 1.21],
    [6.88, 1.35],
    [-7.4, 2.15],
    [-6.92, 2.08],
    [-7.84, 2.55],
    [-9.58, -0.31],
    [4.31, 1.38],
    [2.47, 1.37],
    [3.92, 1.69],
    [-3.17, 1.95],
  ]) {
    tree(x, z, 0.47 + rand() * 0.29)
  }
  // Green baize and brass dice tray.
  soft('#754225', 6.61, 0.13, -4.79, 3.07, 0.23, 2.85)
  soft('#f2b64d', 6.61, 0.247, -4.79, 2.95, 0.067, 2.74)
  soft('#0a4949', 6.61, 0.283, -4.79, 2.81, 0.053, 2.59)
  function bus(x, z) {
    soft(red, x, 0.356, z, 1.08, 0.59, 0.397)
    for (const y of [0.31, 0.535]) {
      box(glass, x, y, z, 1.091, 0.129, 0.406)
      for (let i = -2; i <= 2; i++) box(red, x + i * 0.221, y, z, 0.034, 0.157, 0.417)
    }
    box(cream, x, 0.424, z, 1.085, 0.04, 0.413)
    for (const k of [-1, 1])
      part(cylinder, dark, x + 0.329 * k, 0.144, z, 0.211, 0.426, 0.211, 0, 0, Math.PI / 2)
  }
  bus(-3.27, -5.16)
  bus(3.32, 1.72)
  bus(-6.72, 0.29)
  for (const [x, z] of [
    [-6.67, river(-6.67)],
    [2.89, river(2.89)],
    [6.54, river(6.54)],
  ]) {
    soft(cream, x, 0.154, z, 1.08, 0.172, 0.357)
    box('#b94237', x, 0.262, z, 0.67, 0.098, 0.321)
    box(cream, x, 0.353, z, 0.523, 0.126, 0.262)
    box(dark, x, 0.493, z, 0.106, 0.18, 0.12)
  }
  for (const x of [-7.61, -4.31, -1.01, 2.29, 5.58, 8.94]) {
    for (const z of [-3.11, 0.36, 5.37]) {
      disc(dark, x, 0.32, z, 0.055, 0.54, 0.055)
      box('#ffdb83', x, 0.628, z, 0.136, 0.175, 0.136)
      part(spire, dark, x, 0.762, z, 0.189, 0.137, 0.189)
    }
  }
  for (const x of [-5.9, 5.96, 1.16]) {
    box(red, x, 0.432, -1.63, 0.31, 0.72, 0.29)
    box('#93c5bb', x, 0.412, -1.63, 0.255, 0.492, 0.298)
    box(red, x, 0.416, -1.63, 0.035, 0.52, 0.33)
    soft(red, x, 0.81, -1.63, 0.357, 0.12, 0.354)
  }
  finish()
  return labels
}

export function shiftScenery(parent) {
  const group = new T.Group()
  parent.add(group)
  const { box, soft, disc, finish, place } = kit(group)
  for (const road of shift.additions) carriageway(group, road)
  for (const road of [...data.streets, ...shift.additions]) {
    const pts = road.ids.map(pos)
    for (let i = 1; i < pts.length; i++) {
      const [x, z] = pts[i - 1],
        [u, v] = pts[i]

      if (i === pts.length - 1) continue
      if (shift.signals.includes(road.ids[i])) {
        disc('#ffcc3e', u, 0.288, v, 0.76, 0.032, 0.76)
        soft('#162031', u, 0.31, v, 0.34, 0.038, 0.66)
        for (const [k, c] of ['#ff3838', '#ffd52a', '#34e57c'].entries())
          disc(c, u, 0.339, v + (k - 1) * 0.202, 0.166, 0.025, 0.166)
      }
      if (shift.oneWay.includes(road.id)) {
        const [a, b] = pts[i + 1],
          th = Math.atan2(a - x, b - z)
        box(cream, u, 0.28, v, 0.076, 0.018, 0.52, th)
        for (const sign of [-1, 1]) {
          const dx = 0.105 * sign,
            dz = 0.14
          box(
            cream,
            u + dx * Math.cos(th) + dz * Math.sin(th),
            0.28,
            v - dx * Math.sin(th) + dz * Math.cos(th),
            0.078,
            0.019,
            0.33,
            th - sign * 0.78,
          )
        }
      }
    }
  }
  for (const id of [shift.home, ...shift.garages]) {
    place(id)
    const [x, z] = pos(id),
      rank = id === shift.home
    const w = rank ? 1.45 : 1.25
    const c = rank ? '#ffa31e' : '#037782'
    const px = x + (id === 'tower' ? 1.1 : -1.06),
      pz = z + (rank ? 0 : id === 'tower' ? 0 : -0.81)
    // Enamel rank sign and petrol pump totems.
    soft(c, px, 0.52, pz, 0.49, 0.86, 0.38)
    box(cream, px, 0.67, pz + 0.202, 0.39, 0.24, 0.026)
    box(dark, px, 0.7, pz + 0.22, 0.29, 0.08, 0.01)
    box(dark, px + 0.28, 0.48, pz, 0.06, 0.52, 0.09)
    box(dark, px + 0.22, 0.75, pz, 0.18, 0.06, 0.09)
    soft(c, px, 1.02, pz, w, 0.13, 0.5)
    print(
      group,
      w,
      0.5,
      px,
      1.09,
      pz,
      (ctx) => lettering(ctx, rank ? 'TAXI RANK' : 'FUEL', w / 2, 0.27, 0.32, rank ? dark : cream, w - 0.07),
      192,
    )
  }
  finish()
  return group
}
export function dieModel() {
  const die = new T.Group()
  mesh(die, new RoundedBoxGeometry(1, 1, 1, 4, 0.16), '#fff7df', 0, 0, 0)
  const { part, finish } = kit(die)
  const pip = new T.SphereGeometry(0.079, 12, 8)
  for (const [number, face] of [
    [1, (a, b) => [a, 0.497, b]],
    [6, (a, b) => [a, -0.497, b]],
    [2, (a, b) => [a, b, 0.497]],
    [5, (a, b) => [a, b, -0.497]],
    [3, (a, b) => [0.497, b, a]],
    [4, (a, b) => [-0.497, b, a]],
  ]) {
    const dots =
      number === 6
        ? [
            [-1, 0],
            [1, 0],
          ]
        : number % 2
          ? [[0, 0]]
          : []
    if (number >= 2) dots.push([-1, -1], [1, 1])
    if (number >= 4) dots.push([-1, 1], [1, -1])
    for (const [a, b] of dots)
      part(
        pip,
        number === 1 ? red : '#182337',
        ...face(a * 0.245, b * 0.245),
        ...face(1, 1).map((k) => (Math.abs(k) === 0.497 ? 0.16 : 1)),
      )
  }
  finish()
  return die
}
