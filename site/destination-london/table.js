import { buildLondon } from './landmarks.js'
import { papers } from './stationery.js'
import * as T from 'three'
import { mesh, print, lettering, kit } from './models.js'
import { data, pos, stopNumber } from './common.js'

import { artwork } from './atlas.js'

export function photoTable(surface, invalidate, maxTexture, onError) {
  const group = new T.Group()
  surface.add(group)
  const board = data.classic
  if (!board) return group
  const scale = Math.min(Math.floor(maxTexture / 672), navigator.deviceMemory <= 2 ? 3 : 6)
  const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(artwork(board, scale))
  // On a cold load WebKit may present a black texture before the SVG decodes.
  group.userData.loading = true
  const texture = new T.TextureLoader().load(
    src,
    () => {
      group.userData.loading = false
      invalidate()
    },
    undefined,
    onError,
  )
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 8
  const boardFace = new T.PlaneGeometry(672 / 31.5, 436 / 31.5)
  const face = mesh(group, boardFace, new T.MeshBasicMaterial({ map: texture }), 0, 0.265, 0)
  face.rotation.x = -Math.PI / 2
  face.castShadow = false
  const shade = mesh(
    group,
    boardFace,
    new T.ShadowMaterial({ opacity: 0.33, depthWrite: false }),
    0,
    0.268,
    0,
  )
  shade.rotation.x = -Math.PI / 2
  shade.castShadow = false
  numbers(group, board)

  const { box, disc, soft, finish, place } = kit(group)
  const red = '#cc3033',
    slate = '#24374e',
    ivory = '#fff6d4',
    gold = '#f8b734',
    glass = '#6098ab'
  box('#812023', 0, -0.19, 0, 21.34, 0.78, 13.85)
  box('#b22c30', 0, 0.213, 0, 21.36, 0.09, 13.87)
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
  buildLondon(group, board)
  contactShadows(group, board)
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
    c.ellipse(x, y, 63, 55, 0, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#c92d38'
    c.beginPath()
    c.ellipse(x, y, 57, 49, 0, 0, Math.PI * 2)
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

// A soft second layer beneath each footprint gives a contact shadow even
// when the directional shadow map is coarser than a miniature.
function contactShadows(group, board) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const c = cv.getContext('2d')
  const shadow = c.createRadialGradient(64, 64, 4, 64, 64, 64)
  shadow.addColorStop(0, 'rgba(25,18,12,.67)')
  shadow.addColorStop(0.52, 'rgba(25,18,12,.32)')
  shadow.addColorStop(1, 'rgba(25,18,12,0)')
  c.fillStyle = shadow
  c.fillRect(0, 0, 128, 128)
  const mat = new T.MeshBasicMaterial({ map: new T.CanvasTexture(cv), transparent: true, depthWrite: false })
  const footprints = Object.values(board.squares).filter((s) => s.building && !s.label.includes('Bridge'))
  const shadows = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, footprints.length)
  footprints.forEach(({ building: [x, z], label }, i) => {
    const r = label === 'Big Ben' || label === 'London Eye' ? 0.97 : 1.41
    shadows.setMatrixAt(i, new T.Matrix4().makeScale(r, 1, r * 0.77).setPosition(x, 0.271, z))
  })
  shadows.raycast = () => {}
  group.add(shadows)
}
