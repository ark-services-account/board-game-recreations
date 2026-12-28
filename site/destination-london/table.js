import * as T from 'three'
import { mesh, print, lettering, kit } from './models.js'
import { data, pos } from './common.js'

// Sampling the supplied photograph directly keeps all illustrations in register
// with the surveyed roads. Only the playing surface is inside the plinth.
export function photoTable(surface, invalidate) {
  const group = new T.Group()
  surface.add(group)
  const board = data.classic
  if (!board) return group
  const texture = new T.TextureLoader().load(new URL('./london-table.png', import.meta.url).href, invalidate)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  const boardFace = new T.PlaneGeometry(1, 1)
  const vert = boardFace.attributes.position,
    uv = boardFace.attributes.uv
  ;[
    [68, 10],
    [703, 7],
    [52, 440],
    [719, 439],
  ].forEach(([x, y], i) => {
    vert.setXYZ(i, (x - 385) / 31.5, (224 - y) / 31.5, 0)
    uv.setXY(i, x / 787, 1 - y / 557)
  })
  const face = mesh(group, boardFace, new T.MeshBasicMaterial({ map: texture }), 0, 0.265, 0)
  face.rotation.x = -Math.PI / 2
  face.castShadow = false
  const { box, disc, soft, part, finish, place } = kit(group)
  const roof = new T.ConeGeometry(0.408, 0.244, 4)
  const spire = new T.ConeGeometry(0.212, 0.32, 4)
  const dome = new T.SphereGeometry(0.277, 20, 12)
  const stone = '#f5d2a2',
    red = '#cc3033',
    slate = '#24374e',
    ivory = '#fff6d4',
    gold = '#f8b734',
    glass = '#6098ab'
  soft('#862021', 0, -0.18, 0, 21.46, 0.81, 14.05)
  box('#af272a', 0, 0.216, 0, 21.39, 0.08, 13.96)
  // Raised seams show the pip boundaries, even where a banknote covers the road.
  for (const [ids, one] of board.roads) {
    for (let i = 1; i < ids.length; i++) {
      const [x, z] = pos(ids[i - 1]),
        [u, v] = pos(ids[i])
      const a = Math.atan2(u - x, v - z)
      if (x < -8.45 && z > -0.6 && z < 3.3) {
        box('#61748e', (x + u) / 2, 0.279, (v + z) / 2, 0.68, 0.021, Math.hypot(u - x, v - z) + 0.13, a)
        box('#fff', (x + u) / 2, 0.303, (v + z) / 2, 0.032, 0.012, 0.29, a)
      }
      box('#313a50', (x + u) / 2, 0.314, (v + z) / 2, 0.659, 0.012, 0.022, a)
      if (one && i > 1) {
        box(ivory, x, 0.313, z, 0.04, 0.02, 0.36, a)
        for (const s of [-1, 1])
          box(
            ivory,
            x + 0.08 * Math.sin(a) + 0.064 * s * Math.cos(a),
            0.314,
            z + 0.08 * Math.cos(a) - 0.064 * s * Math.sin(a),
            0.041,
            0.022,
            0.212,
            a - s * 0.7,
          )
      }
    }
  }
  for (const id of board.lights) {
    const [x, z] = pos(id)
    place(id)
    disc('#ffcf2a', x, 0.306, z, 0.55, 0.055, 0.55)
    soft('#141827', x, 0.342, z, 0.238, 0.035, 0.49)
    for (const [i, c] of [red, '#ffb707', '#3dda80'].entries())
      disc(c, x, 0.365, z + (i - 1) * 0.143, 0.117, 0.026, 0.117)
  }
  for (const [id, s] of Object.entries(board.squares)) {
    if (!s.building) continue
    const [u, v] = s.at
    let [x, z] = s.building
    // Put the model in the neighbouring block and leave the road clear.
    const candidates = []
    for (let i = 0; i < 24; i++)
      for (const r of [0.81, 1.06, 1.27]) {
        const a = (i * Math.PI) / 12,
          px = u + r * Math.sin(a),
          pz = v + r * Math.cos(a)
        const gap = Math.min(
          10.5 - Math.abs(px),
          7 - Math.abs(pz),
          ...Object.values(board.squares).map((o) => Math.hypot(px - o.at[0], pz - o.at[1])),
        )
        if (gap > 0.57) candidates.push([Math.hypot(px - x, pz - z) - 0.27 * gap, px, pz])
      }
    if (candidates.length) [, x, z] = candidates.sort((a, b) => a[0] - b[0])[0]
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
        disc('#906944', x + side * 0.19, 0.5, z, 0.06, 0.42, 0.06)
        soft('#358350', x + side * 0.19, 0.71 - Math.abs(side) * 0.1, z, 0.276, 0.425, 0.29)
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
      z = v - 0.91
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
  // Bank and player papers on the table apron.
  for (const [i, [text, back]] of [
    ['£5', '#b7dcee'],
    ['£10', '#f7e9bc'],
    ['£20', '#c0e5da'],
    ['£50', '#f7bfd0'],
    ['LICENCE', '#efbdd0'],
    ['LOG BOOK', '#bee5df'],
  ].entries()) {
    const x = i < 4 ? -8.3 + i * 1.64 : 4 + (i - 4) * 1.95,
      z = 7.96
    for (let k = 0; k < 4; k++) box(k % 2 ? back : '#faf8ed', x, -0.36 + k * 0.036, z, 1.55, 0.032, 0.85)
    const paper = print(
      group,
      1.55,
      0.85,
      x,
      -0.23,
      z,
      (ctx, w, h) => {
        ctx.fillStyle = back
        ctx.fillRect(0, 0, w, h)
        ctx.lineWidth = 0.016
        ctx.strokeStyle = slate
        ctx.strokeRect(0.04, 0.04, w - 0.08, h - 0.08)
        lettering(ctx, i < 4 ? 'BANK OF LONDON' : 'DESTINATION', w / 2, 0.19, 0.106, slate)
        lettering(ctx, text, w / 2, 0.5, i < 4 ? 0.33 : 0.204, slate, 1.3)
      },
      192,
    )
    paper.userData.paper = true
  }
  finish()
  return group
}
