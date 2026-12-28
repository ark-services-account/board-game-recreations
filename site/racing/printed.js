import * as T from 'three'
import printed from './print.js'
import { coursePoint, fences, colours, shades, oddsGrid, progress, samplePath, jump } from './circuit.mjs'
import { ink, mesh, panel, group } from './models.js'

export const printURL = printed ? new URL('./printed.jpg', import.meta.url).href : null
export function printedPoint(r) {
  return coursePoint(progress(r), r.lane)
}
export function trackSample(path, t) {
  const { q, lane } = samplePath(path, t)
  return [...coursePoint(q, lane), jump(q), jump(q + 0.04) - jump(q - 0.04)]
}

// Standalone installations can play without the optional print material.
function turf() {
  return ink(2048, 1496, (c, w, h) => {
    c.translate(w / 2, h / 2)
    c.scale(w / 20, w / 20)
    c.fillStyle = '#17623b'
    c.fillRect(-10, -7.3, 20, 14.6)
    c.strokeStyle = '#af2427'
    c.lineWidth = 0.13
    c.strokeRect(-9.94, -7.24, 19.88, 14.48)
    c.lineWidth = 0.023
    c.strokeStyle = '#f4f2de'
    const at = (q, l) => c.lineTo(...coursePoint(q, l).slice(0, 2))
    for (let l = 0.5; l <= 6.5; l++) {
      c.beginPath()
      for (let j = 0; j <= 36 * 40; j++) at(j / 40, l)
      c.stroke()
    }
    function label(text, x, z, size = 0.24) {
      c.fillStyle = '#fff8eb'
      c.textAlign = 'center'
      c.font = 'italic bold ' + 100 * size + 'px Georgia'
      c.save()
      c.translate(x, z)
      c.scale(0.01, 0.01)
      c.fillText(text, 0, 0)
      c.restore()
    }
    for (let l = 1; l <= 6; l++) {
      for (let k = 0; k < 36; k++) {
        const n = [11, 17, 29, 35].includes(k) ? l : 1
        for (let j = 0; j < n; j++) {
          c.strokeStyle = k === 11 ? '#dc3634' : '#f4f2de'
          c.lineWidth = k === 0 || k === 11 ? 0.06 : 0.02
          c.beginPath()
          at(k + j / n, l - 0.5)
          at(k + j / n, l + 0.5)
          c.stroke()
        }
      }
      for (const [q, txt] of [
        [-1 / (2 * l), l],
        [7.5, 'EP'],
        [8.5, 'EP'],
        [9.5, 'EP'],
        [21.5, 'QU'],
        [22.5, 'QU'],
        [28.5, 'FW'],
      ]) {
        const [x, z] = coursePoint(q, l)
        label(txt, x, z + 0.07)
      }
    }
    label('Start', -5.43, 6.78, 0.4)
    label('Finish', 5.43, 6.78, 0.4)
    c.fillStyle = '#902522'
    c.fillRect(-5.44, -2.5, 3.34, 4.82)
    c.fillStyle = '#946937'
    c.fillRect(-2.1, -2.5, 3.04, 4.82)
    label('Bookie’s Board', -3.75, -2.12, 0.32)
    c.fillStyle = '#faf5df'
    c.fillRect(-5.09, -1.88, 2.62, 4.06)
    for (let i = 0; i < 6; i++) {
      c.fillStyle = colours[i]
      c.fillRect(-5.35, -1.11 + i * 0.56, 0.24, 0.53)
    }
    label('Odds Table', -0.58, -2.05, 0.3)
    oddsGrid.forEach((row, i) =>
      row.forEach((n, j) => label(n + ':1', -1.78 + j * 0.47, -1.72 + i * 0.29, 0.17)),
    )
    label('Winners’ Enclosure', -0.58, 0.52)
    for (const [i, [x, z]] of silks.entries()) {
      c.fillStyle = colours[i]
      c.fillRect(x - 0.63, z - 0.81, 1.26, 1.62)
      c.fillStyle = '#761f22'
      c.fillRect(x - 0.58, z - 0.76, 1.16, 1.52)
      label(shades[i], x, z + 0.1)
    }
  })
}
const silks = [
  [4.54, -1.15],
  [1.66, -1.15],
  [3.1, 0.97],
  [1.66, 0.97],
  [3.1, -1.15],
  [4.54, 0.97],
]
export function printTable(parent, refresh) {
  const root = group(parent)
  const slab = mesh(
    root,
    new T.BoxGeometry(20, 0.34, 14.61),
    new T.MeshStandardMaterial({ color: '#972126' }),
    0,
    -0.17,
    0,
  )
  slab.castShadow = true
  const top = panel(root, turf(), 0, 0.001, 0, 20, 14.61, true)
  top.material.transparent = false
  const shade = mesh(
    root,
    new T.PlaneGeometry(20, 14.61),
    new T.ShadowMaterial({ opacity: 0.28 }),
    0,
    0.004,
    0,
  )
  shade.rotation.x = -Math.PI / 2
  shade.receiveShadow = true
  const pending = []
  let atlas
  function map(bill) {
    const mat = atlas.clone()
    mat.repeat.set(510 / 2048, 254 / 2048)
    mat.offset.set(((bill % 4) * 512 + 1) / 2048, ((1 - Math.floor(bill / 4)) * 256 + 1) / 2048)
    mat.needsUpdate = true
    return mat
  }
  function noteFace(o, i) {
    if (!printed) return
    if (!atlas) {
      pending.push([o, i])
      return
    }
    o.material.map.dispose()
    o.material.map = map(i)
  }
  let loading = false
  function show(active) {
    root.visible = active
    if (!active || !printed || loading) return
    loading = true
    new T.TextureLoader().load(printURL, (t) => {
      t.colorSpace = T.SRGBColorSpace
      t.anisotropy = 4
      atlas = t
      top.material.map.dispose()
      t.repeat.set(1, 1496 / 2048)
      t.offset.set(0, 552 / 2048)
      top.material.map = t
      for (const [o, i] of pending) noteFace(o, i)
      pending.length = 0
      refresh()
    })
  }
  return { root, show, noteFace }
}
export function printedField(deck, g, targets) {
  function area(x, z, w, h, hit) {
    const o = mesh(
      deck,
      new T.BoxGeometry(w, 0.032, h),
      new T.MeshBasicMaterial({ visible: false }),
      x,
      0.024,
      z,
    )
    o.userData.hit = hit
    targets.push(o)
  }
  area(-2.17, -1.28, 6.1, 2.34, { ledger: true })
  area(-3.77, 1.06, 3.18, 2.25, { ledger: true })
  area(-0.63, 1.05, 3.04, 2.2, { results: true })
  silks.forEach(([x, z], i) => area(x, z, 1.38, 1.99, i < g.runners.length ? { i } : { ledger: true }))
  const inked = ink(512, 860, (c) => {
    c.textAlign = 'center'
    c.fillStyle = '#202d46'
    c.font = 'italic 46px Georgia'
    c.fillText(g.heat, 279, 30)
    g.runners.forEach((r, i) => {
      const y = 198 + i * 117
      c.fillText(r.draw, 93, y)
      c.fillText(r.grade, 250, y)
      c.fillText(r.odds + ':1', 410, y)
    })
  })
  panel(deck, inked, -3.8, 0.012, 0.21, 2.57, 4.18, true)
  for (const [q, name] of fences) {
    const [x, z, a] = coursePoint(q + 0.5, 3.5)
    const hedge = group(deck, x, 0, z)
    hedge.rotation.y = a
    hedge.userData.hit = { fence: name }
    targets.push(hedge)
    // Low, stepped turf with the printed brass medallion left visible.
    for (const side of [-1, 1]) {
      const block = mesh(
        hedge,
        new T.BoxGeometry(0.86, 0.145, 1.15),
        new T.MeshStandardMaterial({ color: '#17472d' }),
        0,
        0.072,
        side * 1.22,
      )
      block.castShadow = true
      const brush = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), new T.MeshStandardMaterial(), 65)
      const obj = new T.Object3D()
      for (let i = 0; i < 65; i++) {
        obj.position.set(
          ((i % 7) - 3) * 0.129 + 0.028 * Math.sin(i * 34 + q),
          0.15 + 0.027 * Math.cos(7 * i),
          side * (0.68 + Math.floor(i / 7) * 0.118 + 0.028 * Math.cos(i * 17 + q)),
        )
        obj.scale.set(0.134, 0.07 + 0.019 * Math.cos(i * 19), 0.119)
        obj.rotation.y = i
        obj.updateMatrix()
        brush.setMatrixAt(i, obj.matrix)
        brush.setColorAt(
          i,
          new T.Color(
            ['#24552e', '#235a32', '#2b6133', '#1c4828'][Math.floor(2 + 1.99 * Math.cos(i * 43 + q))],
          ),
        )
      }
      hedge.add(brush)
    }
    area(x, z, Math.abs(Math.cos(a)) > 0.5 ? 1 : 3.6, Math.abs(Math.cos(a)) > 0.5 ? 3.6 : 1, { fence: name })
  }
  const water = mesh(
    deck,
    new T.BoxGeometry(3.5, 0.015, 0.88),
    new T.MeshStandardMaterial({ color: '#2976cf', transparent: true, opacity: 0.28, roughness: 0.13 }),
    7.56,
    0.014,
    -1.05,
  )
  water.userData.hit = { fence: fences.get(14) }
  targets.push(water)
  const post = mesh(
    deck,
    new T.CylinderGeometry(0.087, 0.1, 0.68, 20),
    new T.MeshStandardMaterial({ color: '#fff5d5' }),
    5.43,
    0.34,
    2.36,
  )
  mesh(
    post,
    new T.CylinderGeometry(0.12, 0.12, 0.16, 20),
    new T.MeshStandardMaterial({ color: '#b32622' }),
    0,
    0.29,
    0,
  )
  post.userData.hit = { results: true }
  targets.push(post)
  return { placed: 0, placings: deck }
}
