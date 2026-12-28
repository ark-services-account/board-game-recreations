import { bills } from './circuit.mjs'
import * as T from 'three'
import { ink, mesh, group, panel, tau } from './models.js'
import { denominations, money, awards, rollMs } from './book.mjs'

const normals = [
  [0, 1, 0],
  [0, 0, 1],
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0, -1],
  [0, -1, 0],
]
const faces = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]]
const up = new T.Vector3(0, 1, 0)
function makeDie(tray) {
  const die = group(tray, 0, 0.5, 0)
  const geo = new T.BoxGeometry(1, 1, 1, 12, 12, 12)
  const pos = geo.attributes.position,
    normalsAttr = geo.attributes.normal
  for (let i = 0; i < pos.count; i++) {
    const p = new T.Vector3().fromBufferAttribute(pos, i)
    const inner = p.clone().clampScalar(-0.41, 0.41)
    const normal = p.sub(inner).normalize()
    inner.addScaledVector(normal, 0.09)
    pos.setXYZ(i, ...inner)
    normalsAttr.setXYZ(i, ...normal)
  }
  mesh(die, geo, new T.MeshStandardMaterial({ color: '#bf2219', roughness: 0.24 })).castShadow = true
  faces.forEach((dots, index) => {
    const face = ink(160, 160, (c) => {
      c.fillStyle = '#fff9dd'
      for (const dot of dots) {
        c.beginPath()
        c.arc(32 + (dot % 3) * 48, 32 + Math.floor(dot / 3) * 48, dots.length === 1 ? 23 : 14, 0, tau)
        c.fill()
      }
    })
    const normal = new T.Vector3(...normals[index])
    const o = panel(die, face, 0, 0, 0, 0.86, 0.86)
    o.position.copy(normal).multiplyScalar(0.502)
    o.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), normal)
  })
  die.userData.hit = { die: true }
  return die
}
export function bettingKit(tray, g, targets, print) {
  const die = makeDie(tray)
  const stakes = g.circuit ? bills : denominations(g),
    prizes = awards(g)
  die.scale.setScalar(0.52)
  const touch = mesh(
    tray,
    new T.BoxGeometry(0.99, 0.55, 0.9),
    new T.MeshBasicMaterial({ visible: false }),
    0,
    0.285,
    0,
  )
  touch.userData.hit = die.userData.hit
  targets.push(touch)
  targets.push(die)
  const notes = stakes.map((n, i) => {
    const note = group(tray, g.circuit ? -1.63 + i * 0.89 : (i - 2) * 0.78, 0.058, 1.995)
    if (g.circuit) note.scale.setScalar(1.13)
    const face = ink(256, 132, (c, w, h) => {
      c.fillStyle = ['#bee4cd', '#caddf5', '#f5d39a', '#f2b2a6', '#cbbbe5'][i % 5]
      c.fillRect(0, 0, w, h)
      c.strokeStyle = '#23382c'
      c.lineWidth = 4
      c.strokeRect(7, 7, w - 14, h - 14)
      c.lineWidth = 1
      for (let x = 12; x < w; x += 5) {
        c.beginPath()
        c.ellipse(x, 64, 14, 51, 0, 0, tau)
        c.strokeStyle = '#21302635'
        c.stroke()
      }
      c.textAlign = 'center'
      c.fillStyle = '#122f26'
      c.font = 'bold 64px Georgia'
      c.fillText(money(n), 128, 79, 222)
      c.font = 'bold 20px Arial'
      c.fillText('PLAY MONEY', 128, 111)
    })
    mesh(
      note,
      new T.BoxGeometry(0.74, 0.036, 0.394),
      new T.MeshStandardMaterial({ color: '#fadfa9' }),
    ).castShadow = true
    const surface = panel(note, face, 0, 0.02, 0, 0.738, 0.39, true)
    if (g.circuit) print.noteFace(surface, i)
    note.userData.hit = { money: n }
    targets.push(note)
    return note
  })
  if (!g.circuit)
    for (const side of [-1, 1]) {
      const rack = group(tray, side * 1.46, 0.05, 0)
      const art = ink(320, 204, (c, w, h) => {
        c.fillStyle = side < 0 ? '#15332f' : '#882c1c'
        c.fillRect(0, 0, w, h)
        c.strokeStyle = '#dba95e'
        c.lineWidth = 6
        c.strokeRect(4, 4, w - 8, h - 8)
        c.textAlign = 'center'
        c.fillStyle = '#ffe4a5'
        c.font = 'bold 34px Georgia'
        c.fillText(side < 0 ? 'WIN ODDS' : 'PRIZES', 160, 45)
        if (side < 0) {
          g.runners.forEach((r, i) => {
            c.fillStyle = '#fff9da'
            c.font = 'bold 34px Arial'
            c.fillText('#' + (i + 1) + '  ' + r.odds + '/1', 84 + (i % 2) * 150, 91 + Math.floor(i / 2) * 44)
          })
        } else {
          c.font = 'bold 37px Georgia'
          prizes.forEach((n, i) =>
            c.fillText(['1st', '2nd', '3rd'][i] + '    ' + money(n), 160, 89 + i * 44, 298),
          )
        }
      })
      mesh(rack, new T.BoxGeometry(1.52, 0.08, 0.995), new T.MeshStandardMaterial({ color: '#c69955' }))
      panel(rack, art, 0, 0.042, 0, 1.52, 0.995, true)
      rack.userData.hit = { ledger: true }
      targets.push(rack)
    }
  return function animate(state, elapsed, stake, settlement, apron) {
    const result = state.last[0]?.die || 5
    const t = Math.min(1, elapsed / rollMs(state.runners[state.turn]?.bot))
    const rest = new T.Quaternion().setFromUnitVectors(new T.Vector3(...normals[result - 1]), up)
    die.quaternion
      .setFromEuler(new T.Euler(tau * (1 - t) * 2, Math.PI * (1 - t), tau * (1 - t)))
      .multiply(rest)
    // Keep the entire odds matrix visible while players are choosing a stake.
    const resting = g.circuit && state.phase === 'FORECAST' ? -apron : 0
    touch.position.z = resting
    die.position.set(
      0.38 * Math.sin(t * tau) * (1 - t),
      0.268 + Math.abs(Math.sin(t * Math.PI * 2)) * 0.91 * (1 - t),
      resting,
    )
    for (const [i, note] of notes.entries()) {
      const picked = stakes[i] === stake
      note.position.y = 0.058 + (picked ? 0.18 : 0) + Math.sin(settlement * Math.PI) * 0.57
      note.position.z =
        (g.circuit ? apron : 1.995) + (picked ? 0.09 : 0) - (g.circuit ? -1.8 : 1.8) * (1 - settlement)
      note.rotation.y = (1 - settlement) * 0.45
    }
  }
}
