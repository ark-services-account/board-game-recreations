import * as T from 'three'
import { ink, mesh, parts, panel, tau } from './models.js'
import { coursePoint, fences } from './circuit.mjs'

// Raised details share the slab's lifetime. The print and game state can
// change independently without reseeding the garden or allocating new meshes.
export function garden(parent, compact) {
  const trim = parts(parent)
  let seed = 1438
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const crowns = []

  function tuft(x, y, z, w, h, d, tone) {
    crowns.push([x, y, z, w, h, d, random() * tau, tone])
  }
  const palettes = [
    ['#123a29', '#205532', '#377239', '#579042'],
    ['#163d22', '#2b5425', '#497533', '#76933a'],
    ['#093b2b', '#135737', '#226e43', '#438948'],
  ]
  function shrub(x, z, r, p) {
    const tones = palettes[p % 3],
      height = r * (0.85 + random() * 0.56)
    tuft(x, height * 0.24, z, r, height * 0.55, r, tones[0])
    const count = compact ? 10 : 20
    for (let i = 0; i < count; i++) {
      const t = i / count,
        angle = i * 2.4,
        spread = r * 0.76 * Math.sqrt(t)
      const dx = x + spread * Math.cos(angle),
        dz = z + spread * Math.sin(angle)
      const y = height * (0.73 - 0.42 * t + 0.11 * random())
      const size = r * (0.29 + random() * 0.23)
      tuft(dx, y, dz, size, size * 0.91, size, tones[Math.floor(2.5 + random() - t * 1.4)])
      if (p % 4 === 2 && random() > 0.62) {
        for (let j = 0; j < 3; j++) {
          const a = (j * tau) / 3
          tuft(
            dx + 0.035 * Math.sin(a),
            y + size * 0.85,
            dz + 0.035 * Math.cos(a),
            0.033,
            0.029,
            0.033,
            p % 8 === 2 ? '#ef907f' : '#ffe3a6',
          )
        }
      }
    }
  }
  // Low islands over the printed tree line. Leave both corner marks clear.
  const beds = [
    [-9.51, -5.74, 0.4],
    [-9.36, -6.6, 0.53],
    [-8.72, -6.83, 0.39],
    [-8, -6.35, 0.44],
    [-7.6, -6.84, 0.35],
    [-6.82, -6.91, 0.28],
    [-5.98, -6.95, 0.21],
    [-5.18, -6.89, 0.32],
    [-4.77, -6.96, 0.2],
    [-4.04, -6.93, 0.28],
    [-1.95, -6.94, 0.23],
    [-1.42, -6.94, 0.25],
    [-0.76, -6.88, 0.31],
    [-0.18, -6.81, 0.35],
    [0.37, -6.89, 0.3],
    [3.3, -6.88, 0.29],
    [4.19, -6.97, 0.22],
    [4.72, -6.84, 0.34],
    [5.24, -6.85, 0.29],
    [5.94, -6.89, 0.24],
    [6.38, -6.81, 0.37],
    [7.19, -6.85, 0.35],
    [7.64, -6.54, 0.41],
    [8.12, -6.85, 0.28],
    [9.51, -5.31, 0.32],
    [9.54, 5.93, 0.33],
    [9.29, 6.72, 0.47],
    [8.71, 6.82, 0.33],
    [8.24, 6.28, 0.44],
    [7.69, 6.83, 0.34],
    [6.64, 6.89, 0.28],
    [6.23, 7, 0.15],
    [4.85, 7.04, 0.13],
    [4.6, 6.98, 0.18],
    [4.19, 7, 0.17],
    [-4.63, 7, 0.14],
    [-6.19, 6.96, 0.14],
    [-6.57, 6.83, 0.34],
    [-6.96, 6.64, 0.25],
  ]
  beds.forEach(([x, z, r], i) => shrub(x, z, r, i))
  const borderCount = crowns.length
  const badges = []
  for (const [q, name] of fences) {
    const [x, z, a] = coursePoint(q + 0.5, 3.5)

    trim.box('#113a20', x, 0.073, z, 0.9, 0.144, 3.5, 0, a)
    for (const sign of [-1, 1]) {
      const rows = compact ? 8 : 11
      for (let i = 0; i < rows; i++) {
        for (let j = 0; j < 6; j++) {
          const u = (j - 2.5) * 0.154 + (random() - 0.5) * 0.057
          const v = sign * (0.65 + (i * 1.05) / (rows - 1) + random() * 0.05)
          const dx = x + u * Math.cos(a) + v * Math.sin(a)
          const dz = z - u * Math.sin(a) + v * Math.cos(a)
          const h = 0.15 + random() * 0.049 - 0.06 * Math.abs(u)
          tuft(
            dx,
            h,
            dz,
            0.132,
            0.073 + random() * 0.043,
            0.131,
            palettes[q % 3][1 + Math.floor(random() * 2)],
          )
          if (!compact)
            tuft(dx + 0.04, h + 0.074, dz, 0.072, 0.041, 0.071, palettes[q % 3][2 + Math.floor(random() * 2)])
        }
      }
    }
    trim.box('#164925', x, 0.195, z, 0.94, 0.11, 1.18, 0, a)
    const badge = panel(parent, null, x, 0.26, z, 1.1, 1.17, true)
    badge.rotation.z = a
    badges.push({ badge, q, name })
  }
  // One irregular low-poly crown with a darker underside, instanced for
  // all the boxwood, mixed border plants and flower heads.
  const geo = new T.IcosahedronGeometry(1, compact ? 0 : 1)
  const points = geo.attributes.position
  const tones = []
  for (let i = 0; i < points.count; i++) {
    const { x, y, z } = new T.Vector3().fromBufferAttribute(points, i)
    const s = 1 + 0.09 * Math.cos(9 * x + 17 * y - 15 * z)
    points.setXYZ(i, s * x, s * y, s * z)
    const k = 0.69 + 0.31 * y
    tones.push(k, k, k)
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(tones, 3))
  const leaves = new T.InstancedMesh(geo, new T.MeshLambertMaterial({ vertexColors: true }), crowns.length)
  const stem = new T.Object3D()
  crowns.forEach(([x, y, z, w, h, d, r, tint], i) => {
    stem.rotation.y = r
    stem.position.set(x, y, z)
    stem.scale.set(w, h, d)
    stem.updateMatrix()
    leaves.setMatrixAt(i, stem.matrix)
    leaves.setColorAt(i, new T.Color(tint))
  })
  leaves.castShadow = leaves.receiveShadow = true
  parent.add(leaves)
  if (!compact) sprigs(parent, leaves, borderCount)

  // Follow the little white posts printed alongside the straights and bends.
  const rail = '#fff9e0',
    red = '#bf2a26'
  function railing(path) {
    let last
    path.forEach(([x, z], i) => {
      trim.cyl(rail, x, 0.106, z, 0.04, 0.21)
      trim.cyl(red, x, 0.179, z, 0.041, 0.032)
      trim.ball(rail, x, 0.225, z, 0.054, 0.039, 0.054)
      if (i) trim.rod(rail, 0.027, ...last, x, 0.137, z)
      last = [x, 0.137, z]
    })
  }
  railing(Array.from({ length: 6 }, (_, i) => [-4.1 + i * 1.326, 6.63]))
  railing(Array.from({ length: 5 }, (_, i) => [-5.42 + i * 1.326, 2.52]))
  for (const sign of [-1, 1]) {
    const path = Array.from({ length: 5 }, (_, i) => [sign * 9.55, -2.78 + 1.29 * i])
    for (let i = 1; i <= (sign > 0 ? 4 : 2); i++) {
      const t = i * 0.325
      path.push([sign * (5.43 + 4.12 * Math.cos(t)), 2.365 + 4.12 * Math.sin(t)])
    }
    railing(path)
  }
  // Painted winning post with concentric target.
  trim.cyl(rail, 5.43, 0.378, 2.36, 0.078, 0.756)
  trim.cyl(red, 5.43, 0.104, 2.36, 0.101, 0.09)
  trim.cyl(red, 5.43, 0.635, 2.36, 0.082, 0.105)
  trim.ball('#f5b445', 5.43, 0.792, 2.36, 0.087, 0.085, 0.087)
  trim.rod(red, 0.173, 5.43, 0.5, 2.3, 5.43, 0.5, 2.42)
  trim.rod(rail, 0.09, 5.43, 0.5, 2.29, 5.43, 0.5, 2.43)
  trim.finish()
  return function illustrations(photo) {
    const sources = {
      2: [717, 1215],
      6: [1120, 1215],
      14: [1802, 688],
      20: [1320, 274],
      27: [608, 274],
      32: [237, 739],
    }
    for (const { badge, q, name } of badges) {
      badge.material.map?.dispose()
      badge.material.map = ink(256, 272, (c) => {
        c.translate(128, 136)
        c.beginPath()
        c.ellipse(0, 0, 121, 81, 0, 0, tau)
        c.fillStyle = '#e9b551'
        c.fill()
        if (photo) {
          c.save()
          c.clip()
          c.rotate(coursePoint(q + 0.5, 3.5)[2])
          const [x, y] = sources[q]
          c.drawImage(photo, x - 55, y - 55, 110, 110, -126, -126, 252, 252)
          c.restore()
        }
        c.strokeStyle = '#d49c43'
        c.lineWidth = 5
        c.stroke()
        c.font = 'bold italic 45px Georgia, serif'
        c.textAlign = 'center'
        const words = name.split(' ')
        for (const [i, word] of words.entries()) {
          c.lineWidth = 8
          c.strokeStyle = '#112e19'
          c.strokeText(word, 0, i ? 124 : -94, 246)
          c.fillStyle = '#fff8e3'
          c.fillText(word, 0, i ? 124 : -94, 246)
        }
      })
      badge.material.needsUpdate = true
    }
  }
}

// Folded leaves along the outer shrubs. Reuse each crown's transform and
// palette, with a single draw for the fine detail and no extra shadow pass.
function sprigs(parent, crowns, count) {
  const vertices = [],
    tints = []
  function vertex(x, y, z, shade) {
    vertices.push(x, y, z)
    const tone = shade * (0.37 + y * 0.8)
    tints.push(tone, tone, tone)
  }
  for (let i = 0; i < 24; i++) {
    const a = i * 2.4 + 0.27 * Math.sin(37 * i),
      x = Math.cos(a),
      z = Math.sin(a),
      y = (i + 0.48 * Math.sin(19 * i)) / 25
    const r = Math.sqrt(1 - y * y)
    for (const side of [-1, 1]) {
      vertex(x * r * 0.85, y * 0.85, z * r * 0.85, 0.55)
      vertex(x * r - z * side * 0.15, y + 0.12, z * r + x * side * 0.15, side === 1 ? 1 : 0.76)
      vertex(x * r * 1.13 - 0.12 * z, y + 0.23, z * r * 1.13 + 0.12 * x, 1.36)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(tints, 3))
  // Vary the pigment with height so both faces share the crown's shading.
  const sprigs = new T.InstancedMesh(
    geo,
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
    count,
  )
  sprigs.instanceMatrix = crowns.instanceMatrix
  sprigs.instanceColor = crowns.instanceColor
  parent.add(sprigs)
}
