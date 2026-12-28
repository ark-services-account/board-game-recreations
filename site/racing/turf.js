import { coursePoint, colours, shades, doubles, oddsGrid, fences, circuitEdges } from './circuit.mjs'
import { ink } from './models.js'

// Registration coordinates of the print material. Keep the lane centres in
// world units so there is only one definition of the staggered turns.
const paper = '#fff8e6',
  wine = '#821f24',
  gold = '#e9c78b',
  navy = '#18233c'
const here = (q, l) => {
  const [x, z] = coursePoint(q, l)
  return [1024 + x * 102.4, 748 + z * 102.4]
}
function label(c, text, x, y, size, colour = paper, angle = 0, style = 'bold italic', width = 500) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  c.fillStyle = colour
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = style + ' ' + size + 'px Georgia, serif'
  c.fillText(text, 0, 0, width)
  c.restore()
}
function box(c, x, y, w, h, colour, line = gold, weight = 2) {
  c.fillStyle = colour
  c.fillRect(x, y, w, h)
  c.strokeStyle = line
  c.lineWidth = weight
  c.strokeRect(x, y, w, h)
}
function wash(c, x, y, w, h, light, dark) {
  const g = c.createLinearGradient(x, y, x + w, y + h)
  g.addColorStop(0, light)
  g.addColorStop(1, dark)
  return g
}
function grain(c, w, h) {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 192
  const t = tile.getContext('2d'),
    data = t.createImageData(192, 192)
  let seed = 757
  for (let i = 0; i < data.data.length; i += 4) {
    seed = (seed * 16807) % 2147483647
    data.data.fill(seed % 256, i, i + 3)
    data.data[i + 3] = 255
  }
  t.putImageData(data, 0, 0)
  c.save()
  c.globalCompositeOperation = 'overlay'
  c.globalAlpha = 0.09
  c.fillStyle = c.createPattern(tile, 'repeat')
  c.fillRect(0, 0, w, h)
  c.restore()
}
function track(c) {
  c.save()
  c.lineJoin = 'round'
  // Paint each strip between two rails, then draw a single continuous keyline.
  const rail = (lane, reverse = false) => {
    const points = 36 * 36
    for (let i = 0; i <= points; i++) c.lineTo(...here((reverse ? points - i : i) / 36, lane))
    c.closePath()
  }
  for (let l = 1; l <= 6; l++) {
    c.beginPath()
    rail(l - 0.5)
    rail(l + 0.5, true)
    c.fillStyle =
      l % 2
        ? wash(c, 0, 0, 2048, 1496, '#206a40', '#245831')
        : wash(c, 0, 0, 2048, 1496, '#318450', '#2c693c')
    c.fill('evenodd')
  }
  c.strokeStyle = '#fffdeb'
  c.lineWidth = 2.8
  for (let l = 0.5; l <= 6.5; l++) {
    c.beginPath()
    rail(l)
    c.stroke()
  }
  for (let l = 1; l <= 6; l++) {
    c.beginPath()
    for (const edge of circuitEdges(l)) {
      if (edge === 0 || edge === 11) continue
      c.moveTo(...here(edge, l - 0.5))
      c.lineTo(...here(edge, l + 0.5))
    }
    c.stroke()
    const [, y] = here(0, l)
    label(c, l, 432, y, 30, paper, Math.PI / 2)
    for (const [q, text] of [
      [7.5, 'EP'],
      [8.5, 'EP'],
      [9.5, 'EP'],
      [21.5, 'QU'],
      [22.5, 'QU'],
      [28.5, 'FW'],
    ]) {
      label(c, text, ...here(q, l), 21, paper, q > 11 ? Math.PI : 0, 'normal')
    }
  }
  const [x, y] = here(0, 0.5),
    [end, bottom] = here(11, 6.5)
  c.fillStyle = paper
  for (const dx of [-7, 2]) c.fillRect(x + dx, y, 5, bottom - y)
  c.fillStyle = '#ca3027'
  c.fillRect(end - 3, y, 6, bottom - y)
  c.beginPath()
  c.arc(end, y - 37, 36, 0, 2 * Math.PI)
  c.fill()
  label(c, 'Start', x, bottom + 26, 36)
  label(c, 'Finish', end, bottom + 26, 36)
  c.restore()
}

function placard(c, x, y, zone, turn) {
  c.save()
  c.translate(x, y)
  if (turn) c.rotate(Math.PI)
  box(c, -90, -34, 180, 68, wine)
  label(c, doubles[zone].name, 0, -11, 27, paper, 0, 'bold italic', 162)
  label(c, 'Double up for Horses ' + doubles[zone].grades.join(','), 0, 12, 14, paper, 0, 'italic', 162)
  if (!turn) label(c, 'Does not apply on the final straight', 0, 25, 11, paper, 0, 'italic', 162)
  c.restore()
}
export const silkSlots = [
  [1493, 627],
  [1197, 627],
  [1345, 845],
  [1197, 845],
  [1345, 627],
  [1493, 845],
]
export function turf(width, photo) {
  return ink(width, (width * 1496) / 2048, (c, w, h) => {
    c.scale(w / 2048, h / 1496)
    c.fillStyle = wash(c, 0, 0, 2048, 1496, '#298453', '#19623a')
    c.fillRect(0, 0, 2048, 1496)
    if (photo) {
      c.save()
      c.beginPath()
      c.moveTo(0, 1163)
      c.lineTo(326, 1496)
      c.lineTo(0, 1496)
      c.closePath()
      c.moveTo(1870, 88)
      c.lineTo(1920, 39)
      c.lineTo(2005, 121)
      c.lineTo(1955, 170)
      c.closePath()
      c.rect(604, 1465, 357, 20)
      c.clip()
      c.drawImage(photo, 0, 0, 2048, 1496, 0, 0, 2048, 1496)
      c.restore()
    }
    // Retain the photographed corners, silks and individual fence illustrations.
    c.beginPath()
    c.roundRect(426, 456, 1190, 571, 34)
    c.fillStyle = wash(c, 443, 473, 1160, 537, '#21663b', '#184d2a')
    c.fill()
    track(c)
    silkSlots.forEach(([x, y], i) => {
      const sign = y > 740 ? 1 : -1
      box(c, x - 69, y - 104, 138, 208, colours[i])
      box(c, x - 62, y - 97, 124, 194, wine, paper)
      if (photo) c.drawImage(photo, x - 67, y - 93, 134, 186, x - 67, y - 93, 134, 186)
      box(c, x - 29, y + sign * 89 - 14, 58, 28, colours[i])
      label(
        c,
        shades[i],
        x,
        y + sign * 89,
        16,
        [1, 3, 5].includes(i) ? navy : paper,
        sign < 0 ? Math.PI : 0,
        'bold italic',
        52,
      )
    })
    placard(c, 554, 487, 'FW', true)
    placard(c, 1173, 487, 'QU', true)
    placard(c, 1325, 996, 'EP', false)
    // A shallow blue wash below the water at the brook.
    const [wx, wy] = here(16, 0.5)
    box(c, wx + 3, wy + 3, 356, 105, wash(c, wx, wy, 0, 98, '#65beeb', '#224493'), paper)
    // Small broken reflections run across the brook, beneath its glossy surface.
    c.lineWidth = 1.4
    for (let i = 0; i < 95; i++) {
      const x = wx + 8 + ((i * 47) % 321),
        y = wy + 7 + ((i * 31) % 87)
      c.beginPath()
      c.moveTo(x, y)
      c.quadraticCurveTo(x + 6, y + 1.9, x + 12 + 8 * Math.sin(i), y)
      c.strokeStyle = i % 4 ? '#e5fbff4d' : '#133c7038'
      c.stroke()
    }
    for (const [q] of fences) {
      const [x, y] = here(q + 0.5, 3.5)
      c.save()
      c.translate(x, y)
      c.rotate(-coursePoint(q + 0.5, 3.5)[2])
      c.fillStyle = '#164925'
      c.fillRect(-50, -183, 100, 366)
      c.restore()
    }
    grain(c, 2048, 1496)
    c.lineWidth = 14
    c.strokeStyle = '#bd1f2a'
    c.strokeRect(0, 0, 2048, 1496)
  })
}

// A separate print plate keeps small numerals legible even on a 2K texture budget.
export function book(g) {
  return ink(1344, 1024, (c) => {
    c.scale(2, 2)
    c.fillStyle = wash(c, 0, 0, 342, 500, '#aa2229', '#78151c')
    c.fillRect(0, 0, 342, 500)
    c.fillStyle = wash(c, 342, 0, 314, 500, '#ae874b', '#896637')
    c.fillRect(342, 0, 314, 500)
    box(c, 34, 48, 260, 42, paper)
    label(c, 'Race', 69, 70, 24, navy, 0, 'italic')
    label(c, g.heat, 184, 70, 25, navy, 0, 'italic')
    label(c, 'Bookie’s Board', 320, 246, 32, paper, Math.PI / 2)
    for (const y of [117, 492]) {
      for (const [title, x, w] of [
        ['Lane', 85, 55],
        ['Stable Entry', 171, 81],
        ['Odds', 257, 55],
      ]) {
        box(c, x - w / 2, y - 11, w, 23, wine, gold, 1.4)
        label(c, title, x, y + 1, 14, paper, 0, 'bold italic', w - 5)
      }
    }
    for (let i = 0; i < 6; i++) {
      const y = 129 + i * 58.5
      box(c, 10, y + 2, 32, 54, colours[i])
      label(c, shades[i], 26, y + 30, 16, [1, 3, 5].includes(i) ? navy : paper, Math.PI / 2)
      const r = g.runners[i]
      for (let j = 0; j < 3; j++) {
        const x = 42 + 86 * j
        box(c, x, y, 86, 58.5, '#fffdf5', '#c6ac85', 1.4)
        if (r) label(c, [r.draw, r.grade, r.odds + ':1'][j], x + 43, y + 31, 24, navy, 0, 'italic')
      }
    }
    label(c, 'Odds Table', 495, 44, 33)
    label(c, 'Stable Entry', 495, 79, 19)
    label(c, 'Lane', 643, 166, 17, paper, Math.PI / 2)
    oddsGrid.forEach((row, i) => {
      label(c, i + 1, 387 + i * 44, 99, 16)
      label(c, i + 1, 353, 117 + i * 21, 16)
      row.forEach((n, j) => {
        const x = 365 + j * 44,
          y = 106 + i * 21
        box(c, x, y, 44, 21, i % 2 ? '#fffaf0' : '#fffef8', '#c2a57b', 1)
        label(c, n === 1 ? 'evens' : n + ':1', x + 22, y + 11, 15, navy, 0, n === 1 ? 'italic' : 'normal')
      })
    })
    label(c, 'Winners’ Enclosure', 496, 286, 28, paper, 0, 'bold italic', 284)
    for (const [i, txt] of ['1st', '2nd', '3rd'].entries()) {
      const x = 399 + 92 * i,
        y = i === 1 ? 368 : 392,
        a = (i - 1) * 0.17
      c.beginPath()
      c.ellipse(x, y, 38, 56, a, 0, 2 * Math.PI)
      c.fillStyle = wine
      c.fill()
      c.strokeStyle = gold
      c.lineWidth = 3
      c.stroke()
      label(c, txt, x, y, 25, paper, a)
    }
    grain(c, 656, 500)
    // Leave the two pace placards on the main print unobstructed.
    c.clearRect(0, 0, 186, 33)
    c.clearRect(618, 0, 54, 33)
  })
}
