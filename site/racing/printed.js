import * as T from 'three'
import printed from './print.js'
import { coursePoint, fences, progress, samplePath, jump } from './circuit.mjs'
import { garden } from './garden.js'
import { turf, book, silkSlots } from './turf.js'
import { mesh, panel, group } from './models.js'

export const printURL = printed ? new URL('./printed.jpg', import.meta.url).href : null
export function printedPoint(r) {
  return coursePoint(progress(r), r.lane)
}
export function trackSample(path, t) {
  const { q, lane } = samplePath(path, t)
  return [...coursePoint(q, lane), jump(q), jump(q + 0.04) - jump(q - 0.04)]
}

export function printTable(parent, refresh, width) {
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
  const top = panel(root, null, 0, 0.001, 0, 20, 14.61, true)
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
  let atlas, illustrations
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
    if (!active || loading) return
    loading = true
    illustrations = garden(root, width <= 2048)
    illustrations(null)
    top.material.map = turf(printed ? 2048 : width)
    top.material.needsUpdate = true
    if (!printed) return
    new T.TextureLoader().load(printURL, (t) => {
      t.colorSpace = T.SRGBColorSpace
      t.anisotropy = 4
      atlas = t
      top.material.map.dispose()
      top.material.map = turf(width, t.image)
      illustrations(t.image)
      for (const [o, i] of pending) noteFace(o, i)
      pending.length = 0
      refresh()
    })
  }
  return { root, show, noteFace }
}
export function printedField(deck, g, targets) {
  function area(x, z, w, h, hit, height = 0.032) {
    const o = mesh(
      deck,
      new T.BoxGeometry(w, height, h),
      new T.MeshBasicMaterial({ visible: false }),
      x,
      0.008 + height / 2,
      z,
    )
    o.userData.hit = hit
    targets.push(o)
  }
  area(-2.17, -1.28, 6.1, 2.34, { ledger: true })
  area(-3.77, 1.06, 3.18, 2.25, { ledger: true })
  area(-0.63, 1.05, 3.04, 2.2, { results: true })
  silkSlots.forEach(([x, z], i) =>
    area((x - 1024) / 102.4, (z - 748) / 102.4, 1.38, 1.99, i < g.runners.length ? { i } : { ledger: true }),
  )
  panel(
    deck,
    book(g),
    (462 + 336 - 1024) / 102.4,
    0.012,
    (490 + 256 - 748) / 102.4,
    672 / 102.4,
    512 / 102.4,
    true,
  )
  for (const [q, name] of fences) {
    const [x, z, a] = coursePoint(q + 0.5, 3.5)
    area(
      x,
      z,
      Math.abs(Math.cos(a)) > 0.5 ? 1 : 3.6,
      Math.abs(Math.cos(a)) > 0.5 ? 3.6 : 1,
      { fence: name },
      0.255,
    )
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
  area(5.43, 2.36, 0.38, 0.38, { results: true }, 0.82)
  return { placed: 0, placings: deck }
}
