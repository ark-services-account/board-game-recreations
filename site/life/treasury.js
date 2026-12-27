import * as T from 'three'

export const supply = (g) => ({
  policies: 30 - g.players.reduce((sum, p) => sum + p.policies, 0),
  loans: 12 - g.players.reduce((sum, p) => sum + p.loans, 0),
})
const palettes = [
  ['#295b4f', '#bbe2bc'],
  ['#743441', '#f6c2b4'],
  ['#704215', '#f8dd95'],
  ['#414883', '#c2d7f7'],
]

function print(draw) {
  const el = document.createElement('canvas')
  el.width = 512
  el.height = 224
  draw(el.getContext('2d'))
  const tex = new T.CanvasTexture(el)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
function note(i, certificate = false) {
  const [ink, paper] = palettes[i]
  return print((c) => {
    c.fillStyle = paper
    c.fillRect(0, 0, 512, 224)
    c.strokeStyle = ink
    for (let j = 0; j < 4; j++) {
      const s = 7 + j * 4
      c.lineWidth = j === 1 ? 4 : 1.5
      c.strokeRect(s, s, 512 - 2 * s, 224 - 2 * s)
    }
    c.globalAlpha = 0.46
    for (let j = -15; j <= 15; j++) {
      c.beginPath()
      c.ellipse(256, 112, 212, 57, j * 0.017, 0, Math.PI * 2)
      c.stroke()
    }
    c.globalAlpha = 1
    c.fillStyle = paper
    c.fillRect(55, 72, 402, 80)
    c.fillStyle = ink
    c.textAlign = 'center'
    c.font = 'bold 28px Georgia'
    c.fillText(certificate ? 'ARK ASSURANCE' : 'BANK OF LIFE', 256, 51)
    c.font = 'bold 53px Georgia'
    c.fillText(certificate ? 'LIFE POLICY' : ['£1,000', '£5,000', '£20,000', '£100,000'][i], 256, 131)
    c.font = 'italic 22px Georgia'
    c.fillText(certificate ? 'Certificate of insurance' : 'Game Room • Play money', 256, 192)
    for (const x of [46, 466])
      for (const y of [50, 190]) {
        c.font = 'bold 29px Georgia'
        c.fillText(certificate ? '✦' : '£', x, y)
      }
  })
}
export function treasury(scene, colours) {
  const root = new T.Group()
  root.position.y = -0.181
  root.visible = false
  scene.add(root)
  const box = new T.BoxGeometry(),
    sheet = new T.PlaneGeometry().rotateX(-Math.PI / 2)
  const materials = new Map()
  function add(parent, x, y, z, w, h, d, paint, angle = 0) {
    if (!materials.has(paint))
      materials.set(
        paint,
        new T.MeshStandardMaterial(
          paint.isTexture ? { map: paint, roughness: 0.72 } : { color: paint, roughness: 0.51 },
        ),
      )
    const m = new T.Mesh(h ? box : sheet, materials.get(paint))
    m.position.set(x, y, z)
    m.scale.set(w, h || 1, d)
    m.rotation.y = angle
    m.receiveShadow = true
    m.castShadow = !!h
    parent.add(m)
    return m
  }
  function label(parent, x, y, z, w, d) {
    const texture = print(() => {})
    add(parent, x, y, z, w, 0, d, texture)
    return (name, color) => {
      const c = texture.image.getContext('2d')
      c.fillStyle = '#feebbd'
      c.fillRect(0, 0, 512, 224)
      c.fillStyle = color
      c.fillRect(6, 12, 500, 200)
      c.fillStyle = '#fff5d9'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = 'bold 109px Georgia'
      c.save()
      c.translate(256, 113)
      const sx = Math.min(1, (2.6 * d) / w)
      c.scale(sx, 1)
      c.fillText(name, 0, 0, 460 / sx)
      c.restore()
      texture.needsUpdate = true
    }
  }
  const notes = palettes.map((_, i) => note(i))
  const tray = new T.Group()
  root.add(tray)
  tray.position.set(6.15, 0, -15.13)
  tray.userData.seat = -1
  add(tray, 0, 0.12, 0, 8, 0.24, 3.87, '#593822')
  add(tray, 0, 0.255, 0, 7.78, 0.05, 3.65, '#19493f')
  for (let j = 0; j < 4; j++) {
    const x = (j % 2) * 2.12 - 2.68,
      z = 0.16 + Math.floor(j / 2) * 1.09
    add(tray, x, 0.421, z, 1.98, 0.28, 0.924, palettes[j][1])
    add(tray, x, 0.572, z, 1.98, 0, 0.924, notes[j])
  }
  add(tray, 0.576, 0.42, 0.64, 0.102, 0.4, 2.4, '#bd803d')
  const policy = add(tray, 2.207, 0.65, 0.59, 2.72, 0.73, 1.38, '#f4e7be')
  const face = add(tray, 2.207, 1.03, 0.59, 2.72, 0, 1.38, note(2, true))
  label(tray, -1.59, 0.32, -1.08, 4.18, 1.124)('BANK', '#173a33')
  const remaining = label(tray, 2.19, 0.32, -1.08, 3.02, 1.124)
  const seats = []
  function makeSeat(i) {
    const group = new T.Group()
    root.add(group)
    group.userData.seat = i
    add(group, 0, 0.049, 0, 6.59, 0.096, 3.28, '#513321')
    add(group, 0, 0.108, 0, 6.45, 0.039, 3.16, '#efe0b3')
    add(group, 0, 0.136, 0, 6.34, 0.031, 3.03, '#173f34')
    const tag = label(group, 0, 0.16, -0.906, 6.26, 1.127)
    const bills = []
    for (let j = 0; j < 16; j++) {
      const i = Math.floor(j / 4),
        x = -1.84 + (j % 4) * 1.19 + 0.13 * Math.sin(j * 4),
        z = 0.41 + i * 0.103
      const a = 0.086 * Math.cos(j * 5) - x * 0.096
      const y = 0.192 + j * 0.05
      bills.push([
        add(group, x, y, z, 2.27, 0.046, 1.042, palettes[i][1], a),
        add(group, x, y + 0.026, z, 2.27, 0, 1.042, notes[i], a),
      ])
    }
    return { group, tag, bills }
  }
  let key = ''
  function update(g) {
    root.visible = !!g
    if (!g) return
    const next = JSON.stringify(g.players.map((p) => [p.name, p.notes, p.policies, p.bot]))
    if (next === key) return
    key = next
    const count = g.players.length
    const positions = [
      [count > 4 ? -4 : 0, 12.98, 0],
      [-3.15, -15.07, 0],
      [-12.57, count > 5 ? -5 : 0, Math.PI / 2],
      [12.57, -1, -Math.PI / 2],
      [4, 12.98, 0],
      [-12.57, 3, Math.PI / 2],
    ]
    while (seats.length < count) seats.push(makeSeat(seats.length))
    seats.forEach(({ group, tag, bills }, i) => {
      const p = g.players[i]
      group.visible = !!p
      if (!p) return
      const [x, z, a] = positions[i]
      group.position.set(x, 0, z)
      group.rotation.y = a
      tag(p.name + (p.bot ? ' • Bot' : ''), new T.Color(colours[i]).multiplyScalar(0.46).getStyle())
      bills.forEach((pair, j) => pair.forEach((m) => (m.visible = j < p.notes)))
    })
    const { policies } = supply(g)
    remaining(policies + ' policies', '#7e2926')
    policy.visible = face.visible = policies > 0
    policy.scale.y = policies * 0.025
    policy.position.y = 0.29 + policy.scale.y / 2
    face.position.y = 0.296 + policy.scale.y
  }
  function hit(ray) {
    if (!root.visible) return
    const m = ray.intersectObjects(
      root.children.filter((g) => g.visible).flatMap((g) => g.children.filter((v) => v.visible)),
      false,
    )[0]?.object
    return m?.parent.userData.seat
  }
  return { update, hit }
}
