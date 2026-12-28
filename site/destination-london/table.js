import { papers } from './stationery.js'
import * as T from 'three'
import { mesh, print, lettering, kit } from './models.js'
import { data, pos, stopNumber } from './common.js'

import { artwork } from './atlas.js'

export function photoTable(surface, invalidate, maxTexture) {
  const group = new T.Group()
  surface.add(group)
  const board = data.classic
  if (!board) return group
  const scale = Math.min(Math.floor(maxTexture / 672), navigator.deviceMemory <= 2 ? 3 : 6)
  const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(artwork(board, scale))
  const texture = new T.TextureLoader().load(src, invalidate)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 8
  const boardFace = new T.PlaneGeometry(672 / 31.5, 436 / 31.5)
  const face = mesh(group, boardFace, new T.MeshBasicMaterial({ map: texture }), 0, 0.265, 0)
  face.rotation.x = -Math.PI / 2
  face.castShadow = false
  const shade = mesh(group, boardFace, new T.ShadowMaterial({ opacity: 0.13 }), 0, 0.267, 0)
  shade.rotation.x = -Math.PI / 2
  shade.castShadow = false
  numbers(group, board)

  const { box, disc, soft, part, finish, place } = kit(group)
  const roof = new T.ConeGeometry(0.408, 0.244, 4)
  const spire = new T.ConeGeometry(0.212, 0.32, 4)
  const canopy = new T.IcosahedronGeometry(0.5, 1)
  const dome = new T.SphereGeometry(0.277, 20, 12)
  const stone = '#f5d2a2',
    red = '#cc3033',
    slate = '#24374e',
    ivory = '#fff6d4',
    gold = '#f8b734',
    glass = '#6098ab'
  soft('#862021', 0, -0.18, 0, 21.46, 0.81, 14.05)
  box('#af272a', 0, 0.216, 0, 21.39, 0.08, 13.96)
  const placed = []
  for (const id of board.lights) {
    const [cx, z] = pos(id)
    const combined = !!board.squares[id].building
    const x = cx - (combined ? 0.167 : 0)
    if (combined) {
      soft('#172238', x, 0.307, z, 0.173, 0.052, 0.413)
      for (const [i, c] of [red, '#ffb707', '#3dda80'].entries())
        disc(c, x, 0.337, z + (i - 1) * 0.125, 0.098, 0.024, 0.098)
      continue
    }
    place(id)
    disc('#ffcf2a', x, 0.306, z, 0.46, 0.055, 0.46)
    soft('#141827', x, 0.342, z, 0.21, 0.035, 0.43)
    for (const [i, c] of [red, '#ffb707', '#3dda80'].entries())
      disc(c, x, 0.365, z + (i - 1) * 0.131, 0.108, 0.026, 0.108)
  }
  for (const [id, s] of Object.entries(board.squares)) {
    if (!s.building) continue
    const [u, v] = s.at
    let [x, z] = s.building
    // Put the model in the neighbouring block and leave the road clear.
    const candidates = []
    for (let i = 0; i < 24; i++)
      for (const r of [0.85, 1.04, 1.25, 1.49, 1.76]) {
        const a = (i * Math.PI) / 12,
          px = u + r * Math.sin(a),
          pz = v + r * Math.cos(a)
        const gap = Math.min(
          10.5 - Math.abs(px),
          7 - Math.abs(pz),
          ...Object.values(board.squares).map((o) => Math.hypot(px - o.at[0], pz - o.at[1])),
        )
        if (
          !(px > -0.75 && px < 2.51 && pz > -2.51 && pz < -1.34) &&
          gap > 0.72 &&
          placed.every(([x, z]) => Math.hypot(px - x, pz - z) > 0.81)
        )
          candidates.push([
            Math.hypot(px - x, pz - z) - 0.4 * gap + (pz > v && Math.abs(px - u) < 0.6 ? 0.56 : 0),
            px,
            pz,
          ])
      }
    if (candidates.length) [, x, z] = candidates.sort((a, b) => a[0] - b[0])[0]
    placed.push([x, z])
    s.building = [x, z]
    place(id)
    const index = Object.keys(board.squares).indexOf(id)
    const h = 0.32 + (index % 4) * 0.12
    const c = [stone, '#c97c58', '#ecc69c', '#e2af7f', ivory][index % 5]
    const tower = (x, z, w, h, c) => {
      box(c, x, 0.29 + h / 2, z, w, h, w)
      box(slate, x, 0.3 + h, z, w + 0.065, 0.08, w + 0.065)
      for (const side of [-1, 1])
        for (const xoff of [-0.21, 0.21])
          for (let y = 0.43; y < 0.25 + h; y += 0.21) {
            box(glass, x + w * xoff, y, z + side * w * 0.5, w * 0.195, 0.1, 0.02)
            box(glass, x + side * w * 0.5, y, z + w * xoff, 0.02, 0.1, w * 0.195)
          }
    }
    const name = s.label
    if (name === 'Big Ben') {
      tower(x, z, 0.36, 1.45, '#d6a357')
      box(stone, x, 1.96, z, 0.435, 0.43, 0.435)
      for (let f = 0; f < 4; f++) {
        const a = (f * Math.PI) / 2
        const clock = print(
          group,
          0.39,
          0.39,
          x + Math.sin(a) * 0.221,
          1.96,
          z + Math.cos(a) * 0.221,
          (ctx) => {
            ctx.fillStyle = ivory
            ctx.beginPath()
            ctx.arc(0.195, 0.195, 0.183, 0, 7)
            ctx.fill()
            ctx.lineWidth = 0.024
            ctx.strokeStyle = slate
            ctx.stroke()
            ctx.beginPath()
            ctx.moveTo(0.12, 0.12)
            ctx.lineTo(0.195, 0.195)
            ctx.lineTo(0.195, 0.06)
            ctx.stroke()
          },
          96,
        )
        clock.rotation.set(0, a, 0)
        clock.userData.stop = id
      }
      box(gold, x, 2.19, z, 0.47, 0.065, 0.47)
      part(new T.ConeGeometry(0.32, 0.68, 4), slate, x, 2.55, z, 1, 1, 1, Math.PI / 4)
      disc(gold, x, 2.97, z, 0.043, 0.24, 0.043)
    } else if (name === 'London Eye') {
      part(new T.TorusGeometry(0.495, 0.029, 6, 36), ivory, x, 1, z, 1, 1, 1)
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8
        box(ivory, x + 0.245 * Math.cos(a), 1 + 0.245 * Math.sin(a), z, 0.49, 0.018, 0.02, 0, a)
        soft(i % 4 ? glass : red, x + 0.495 * Math.cos(a), 1 + 0.495 * Math.sin(a), z, 0.105, 0.105, 0.13)
      }
      for (const k of [-1, 1]) box(slate, x + 0.12 * k, 0.65, z, 0.045, 0.73, 0.055, 0, k * 0.34)
    } else if (name.includes('Paul') || name.includes('Museum')) {
      tower(x, z, 0.52, 0.43, ivory)
      disc(stone, x, 0.88, z, 0.45, 0.32, 0.45)
      part(dome, glass, x, 1.06, z, 1, 1, 1)
      disc(gold, x, 1.38, z, 0.065, 0.18, 0.065)
    } else if (name.includes('Tower') || name.includes('Abbey') || name.includes('Palace')) {
      tower(x, z, 0.43, 0.39, c)
      for (const side of [-1, 1]) {
        tower(x + side * 0.239, z, 0.207, 0.827, stone)
        part(spire, slate, x + 0.239 * side, 1.31, z, 1, 1, 1, Math.PI / 4)
      }
    } else if (name.includes('Park') || name.includes('Zoo')) {
      for (const side of [-1, 0, 1]) {
        const pz = z + (side === 0 ? -0.12 : 0.08)
        disc('#906944', x + side * 0.19, 0.48, pz, 0.06, 0.37, 0.06)
        part(
          canopy,
          ['#3a7f50', '#69a851', '#408f60'][side + 1],
          x + side * 0.19,
          0.69 - Math.abs(side) * 0.1,
          pz,
          0.36,
          0.46,
          0.36,
        )
      }
    } else {
      tower(x, z, 0.42, h, c)
      part(roof, [slate, '#8d462f', '#4c695e'][index % 3], x, 0.46 + h, z, 1, 1, 1, Math.PI / 4)
      box('#b8603b', x + 0.14, 0.48 + h, z - 0.1, 0.065, 0.26, 0.07)
      box('#ffedca', x, 0.48, z - 0.22, 0.43, 0.054, 0.055)
      box('#835035', x, 0.41, z + 0.22, 0.08, 0.22, 0.04)
      box(index % 2 ? red : glass, x, 0.48, z + 0.23, 0.51, 0.077, 0.14)
    }
  }
  for (const id of ['rank', 'garage']) {
    const [u, v] = pos(id)
    place(id)
    const x = u,
      z = v - 0.73
    box(id === 'rank' ? gold : glass, x, 0.5, z, 1.28, 0.42, 0.49)
    print(
      group,
      1.42,
      0.53,
      x,
      0.72,
      z,
      (ctx, w, h) => {
        ctx.fillStyle = id === 'rank' ? gold : glass
        ctx.fillRect(0, 0, w, h)
        lettering(
          ctx,
          id === 'rank' ? 'TAXI RANK' : 'GARAGE',
          w / 2,
          0.28,
          0.225,
          id === 'rank' ? slate : ivory,
          1.35,
        )
      },
      192,
    ).userData.stop = id
  }
  place(null)
  papers(group, box)
  finish()
  return group
}
// Pack the whole set into a single mesh. Rotate the quads in the board
// plane so stop numbers remain readable through an orbit or orientation change.
function numbers(group, board) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 1024
  const c = cv.getContext('2d')
  const geo = new T.BufferGeometry(),
    uv = [],
    indices = [],
    centres = []
  const ids = Object.keys(board.tickets)
  for (const [i, id] of ids.entries()) {
    const x = (i % 8) * 128 + 64,
      y = Math.floor(i / 8) * 128 + 64
    c.fillStyle = '#fff9e7'
    c.beginPath()
    c.arc(x, y, 61, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#c92d38'
    c.beginPath()
    c.arc(x, y, 54, 0, Math.PI * 2)
    c.fill()
    lettering(c, stopNumber(id), x, y + 3, 64, '#ffffff', 96)
    const s = board.squares[board.tickets[id].dropoff]
    centres.push([s.at[0] + (s.light ? 0.117 : 0), s.at[1], s.light ? 0.216 : 0.277])
    for (const [a, b] of corners) uv.push((x + a * 64) / 1024, 1 - (y + b * 64) / 1024)
    const k = i * 4
    indices.push(k, k + 2, k + 1, k, k + 3, k + 2)
  }
  const coordinates = new T.BufferAttribute(new Float32Array(centres.length * 12), 3)
  geo.setAttribute('position', coordinates)
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  const map = new T.CanvasTexture(cv)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const tokens = mesh(
    group,
    geo,
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
    0,
    0.29,
    0,
  )
  tokens.frustumCulled = tokens.castShadow = tokens.receiveShadow = false
  tokens.raycast = () => {}
  let last
  group.userData.orient = (yaw) => {
    if (last === yaw) return
    last = yaw
    const cos = Math.cos(yaw),
      sin = Math.sin(yaw)
    let k = 0
    for (const [x, z, r] of centres)
      for (const [a, b] of corners) {
        coordinates.setXYZ(k++, x + r * (a * cos + b * sin), 0, z + r * (b * cos - a * sin))
      }
    coordinates.needsUpdate = true
  }
  group.userData.orient(0)
}
const corners = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
]
