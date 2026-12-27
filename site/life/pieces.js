import * as T from 'three'
import { RoundedBoxGeometry } from '/life/three/examples/jsm/geometries/RoundedBoxGeometry.js'

const tau = 2 * Math.PI
const paint = (color, metalness = 0, roughness = 0.32) =>
  new T.MeshStandardMaterial({ color, metalness, roughness })
const brass = paint('#ecb55e', 0.78, 0.23),
  chrome = paint('#f1f4ef', 0.94, 0.16),
  cream = paint('#fff3d7', 0.09, 0.27)
const enamel = paint('#0c4541', 0.51, 0.22)
const bronze = paint('#724029', 0.64, 0.34)
const black = paint('#171717', 0.14, 0.59)
const sphere = new T.SphereGeometry(1, 16, 10)
const pin = new T.SphereGeometry(1, 7, 5)
const tyre = new T.TorusGeometry(0.106, 0.037, 10, 32)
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
export function motor(scene, color) {
  const group = new T.Group(),
    pegs = []
  scene.add(group)
  const body = paint(color, 0.39, 0.2),
    leather = paint('#612716', 0, 0.57),
    glass = paint('#9bd2da', 0.54, 0.13)
  const lamp = paint('#fff3bd', 0.35, 0.19)
  lamp.emissive.set('#ffcb7b')
  lamp.emissiveIntensity = 0.54
  const part = (...args) => put(group, ...args)
  part(panel, body, 0, 0.202, 0, 1.02, 0.19, 0.52)
  part(panel, body, 0.324, 0.29, 0, 0.391, 0.16, 0.491)
  part(panel, leather, -0.111, 0.304, 0, 0.57, 0.056, 0.422)
  part(panel, chrome, 0.515, 0.165, 0, 0.063, 0.059, 0.55)
  part(panel, chrome, -0.509, 0.154, 0, 0.068, 0.052, 0.546)
  part(panel, black, 0.526, 0.264, 0, 0.015, 0.111, 0.243)
  for (let j = -2; j <= 2; j++) part(frame, chrome, 0.537, 0.263, 0.042 * j, 0.014, 0.104, 0.009)
  part(panel, chrome, 0.348, 0.369, 0, 0.32, 0.014, 0.015)
  part(sphere, chrome, 0.467, 0.389, 0, 0.028, 0.021, 0.017)
  part(panel, glass, 0.163, 0.421, 0, 0.021, 0.179, 0.424, 0, 0, 0.27)
  part(panel, chrome, 0.14, 0.505, 0, 0.025, 0.019, 0.46)
  for (let j = 0; j < 3; j++) {
    part(panel, leather, 0.04 - j * 0.187, 0.344, 0, 0.162, 0.08, 0.403)
    part(panel, cream, -0.042 - j * 0.187, 0.382, 0, 0.045, 0.109, 0.413, 0, 0, 0.19)
  }
  part(new T.TorusGeometry(0.053, 0.008, 6, 18), black, 0.117, 0.431, 0.112, 1, 1, 1, 0, 1.15)
  for (const side of [-1, 1]) {
    const z = side * 0.249
    part(panel, body, -0.139, 0.328, z, 0.716, 0.101, 0.05)
    part(frame, chrome, -0.139, 0.378, z, 0.696, 0.013, 0.05)
    part(frame, chrome, 0, 0.232, side * 0.265, 0.952, 0.018, 0.018)
    part(panel, chrome, 0.164, 0.419, side * 0.219, 0.022, 0.19, 0.021, 0, 0, 0.255)
    part(sphere, chrome, 0.123, 0.4, 0.291 * side, 0.021, 0.023, 0.032)
    part(sphere, chrome, 0.502, 0.284, 0.172 * side, 0.042, 0.063, 0.062)
    part(sphere, lamp, 0.526, 0.286, 0.172 * side, 0.026, 0.046, 0.046)
    part(panel, brass, -0.515, 0.26, 0.174 * side, 0.04, 0.05, 0.086)
    for (const end of [-1, 1]) {
      const x = end * 0.313
      part(new T.TorusGeometry(0.155, 0.032, 8, 22, Math.PI), body, x, 0.145, 0.233 * side, 1, 1, 1.55)
      part(tyre, black, x, 0.144, 0.26 * side)
      part(drum, cream, x, 0.144, 0.272 * side, 0.097, 0.055, 0.097, Math.PI / 2)
      part(sphere, chrome, x, 0.144, 0.301 * side, 0.071, 0.071, 0.028)
      part(sphere, brass, x, 0.144, 0.325 * side, 0.025, 0.025, 0.012)
    }
  }
  combine(group)
  const contactMesh = part(new T.PlaneGeometry(1.32, 0.85), shadow, 0, 0.022, 0, 1, 1, 1, -Math.PI / 2)
  contactMesh.castShadow = false
  const peg = [paint('#3a9bde', 0.15, 0.22), paint('#ff8199', 0.12, 0.25)]
  for (let j = 0; j < 6; j++) {
    const x = 0.051 - 0.187 * Math.floor(j / 2),
      z = j % 2 ? -0.104 : 0.104,
      m = peg[j % 2]
    const h = j < 2 ? 0.64 : 0.578
    pegs.push([part(drum, m, x, 0.44, z, 0.059, 0.21, 0.059), part(sphere, m, x, h, z, 0.092, 0.095, 0.092)])
  }
  return { group, pegs }
}

export function dial(scene, face, x, z, r) {
  const wheel = new T.Group(),
    housing = new T.Group()
  scene.add(wheel, housing)
  wheel.position.set(x, 0.565, z)
  housing.position.set(x, 0, z)
  const disc = (mat, radius, y, h) =>
    put(housing, new T.CylinderGeometry(radius, radius, h, 96), mat, 0, y, 0)
  const rim = (group, mat, radius, y, tube) =>
    put(group, new T.TorusGeometry(radius, tube, 10, 112), mat, 0, y, 0, 1, 1, 1, Math.PI / 2)
  disc(enamel, r * 1.065, 0.025, 0.56)
  rim(housing, brass, r * 1.051, 0.194, 0.038)
  rim(housing, enamel, r * 1.009, 0.32, 0.126)
  disc(bronze, r * 1.003, 0.428, 0.187)
  rim(housing, brass, r, 0.498, 0.075)
  rim(housing, cream, r * 0.959, 0.517, 0.034)
  const surface = put(
    wheel,
    new T.CircleGeometry(r * 0.949, 112),
    new T.MeshStandardMaterial({ map: face, roughness: 0.31, metalness: 0.11 }),
    0,
    0,
    0,
    1,
    1,
    1,
    -Math.PI / 2,
  )
  for (let i = 0; i < 60; i++) {
    const a = (tau * i) / 60
    put(housing, pin, brass, r * 1.038 * Math.sin(a), 0.448, r * 1.038 * Math.cos(a), 0.025, 0.026, 0.025)
  }
  for (let j = 0; j < 10; j++) {
    const a = (tau * (j + 0.5)) / 10
    put(wheel, drum, brass, r * 0.906 * Math.sin(a), 0.087, -r * 0.906 * Math.cos(a), 0.044, 0.17, 0.044)
    put(wheel, sphere, cream, r * 0.906 * Math.sin(a), 0.172, -r * 0.906 * Math.cos(a), 0.055, 0.055, 0.055)
    put(
      wheel,
      frame,
      brass,
      r * 0.675 * Math.sin(a),
      0.017,
      -r * 0.675 * Math.cos(a),
      0.022,
      0.03,
      r * 0.44,
      0,
      -a,
    )
  }
  disc(brass, r * 0.478, 0.622, 0.126)
  rim(housing, cream, r * 0.455, 0.692, 0.049)
  disc(cream, r * 0.436, 0.708, 0.121)
  rim(housing, brass, r * 0.394, 0.765, 0.016)
  disc(enamel, r * 0.32, 0.836, 0.172)
  rim(housing, brass, r * 0.316, 0.912, 0.039)
  disc(brass, r * 0.289, 0.946, 0.064)
  disc(enamel, r * 0.257, 0.984, 0.056)
  const star = new T.Shape()
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10,
      l = i % 2 ? 0.244 : 0.473
    star[i ? 'lineTo' : 'moveTo'](Math.sin(a) * l, Math.cos(a) * l)
  }
  put(
    housing,
    new T.ExtrudeGeometry(star, { depth: 0.028, bevelSize: 0.019, bevelThickness: 0.022, bevelSegments: 3 }),
    brass,
    0,
    1.01,
    0,
    1,
    1,
    1,
    -Math.PI / 2,
  )
  const arrow = new T.Shape()
  arrow.moveTo(-0.205, 0)
  arrow.lineTo(0.205, 0)
  arrow.lineTo(0, -0.71)
  arrow.closePath()
  put(
    housing,
    new T.ExtrudeGeometry(arrow, { depth: 0.055, bevelSize: 0.03, bevelThickness: 0.028, bevelSegments: 3 }),
    paint('#cf1e26', 0.22, 0.24),
    0,
    0.82,
    -r * 1.084,
    1,
    1,
    1,
    -Math.PI / 2,
  )
  put(housing, drum, brass, 0, 0.686, -r * 1.078, 0.108, 0.487, 0.108)
  combine(housing)
  return { wheel, surface, housing }
}

// The menu car sits on a short timber jetty. The playable board keeps its original start tile.
export function jetty(scene) {
  const group = new T.Group()
  group.position.set(-0.18, 0, 6.47)
  group.rotation.y = -0.72
  const planks = ['#89532d', '#96603c', '#a96a3b', '#9c5c32'].map((c) => paint(c, 0, 0.77))
  for (let i = 0; i < 17; i++) {
    const x = (i - 8) * 0.184
    put(group, frame, planks[(i * 7) % 4], x, 0.29, 0, 0.181, 0.102, 1.89)
    for (const side of [-1, 1]) {
      put(group, drum, bronze, x, 0.344, side * 0.787, 0.019, 0.012, 0.019)
    }
  }
  for (const side of [-1, 1]) {
    put(group, frame, bronze, 0, 0.186, 0.819 * side, 3.156, 0.194, 0.13)
    put(group, frame, brass, 0, 0.252, 0.894 * side, 3.121, 0.028, 0.025)
    for (const end of [-1, 1]) {
      put(group, drum, bronze, 1.435 * end, 0.027, 0.831 * side, 0.078, 0.86, 0.078)
      put(group, drum, brass, 1.435 * end, 0.446, 0.831 * side, 0.081, 0.048, 0.081)
    }
  }
  combine(group)
  scene.add(group)
  return group
}
export function sailboat(scene, x, z, scale, angle) {
  const group = new T.Group()
  group.position.set(x, -0.135, z)
  group.rotation.y = angle
  group.scale.setScalar(scale)
  put(group, sphere, enamel, 0, 0.022, 0, 0.486, 0.103, 0.164)
  put(group, sphere, cream, 0, 0.057, 0, 0.483, 0.084, 0.161)
  put(group, sphere, bronze, 0, 0.109, 0, 0.354, 0.034, 0.114)
  put(group, drum, brass, -0.029, 0.574, 0, 0.012, 1, 0.012)
  for (const sign of [-1, 1]) {
    const shape = new T.Shape()
    shape.moveTo(0, 0)
    shape.lineTo(0, sign === 1 ? 0.704 : 0.81)
    shape.quadraticCurveTo(0.12 * sign, 0.41, sign * 0.36, 0)
    shape.closePath()
    const sail = paint(sign === 1 ? '#c44024' : '#fff4d8', 0.02, 0.73)
    sail.side = T.DoubleSide
    put(group, new T.ShapeGeometry(shape), sail, sign * 0.032 - 0.029, 0.224, 0)
  }
  put(group, frame, paint('#c42b21'), -0.122, 1.038, 0, 0.183, 0.078, 0.012)
  scene.add(group)
  return group
}
