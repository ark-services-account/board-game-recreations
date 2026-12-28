// Table prints are drawn at card scale, independent of board resolution.
import { lettering, print } from './models.js'
import { label, stopNumber } from './common.js'
const ink = '#122857',
  paper = '#fffdf2',
  red = '#c52336',
  yellow = '#ffd93e'
function fill(c, col, x, y, w, h, r = 0) {
  c.fillStyle = col
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fill()
}
function frame(c, w, h, col, edge) {
  fill(c, col, 0, 0, w, h)
  c.strokeStyle = edge
  c.lineWidth = 0.018
  c.strokeRect(0.04, 0.04, w - 0.08, h - 0.08)
}
function logo(c, x, y, w) {
  c.save()
  c.translate(x, y)
  c.scale(w / 2, w / 2)
  c.fillStyle = ink
  c.strokeStyle = paper
  c.lineWidth = 0.032
  c.beginPath()
  c.moveTo(-1, -0.08)
  c.quadraticCurveTo(0, -0.39, 1, -0.08)
  c.lineTo(1, 0.23)
  c.quadraticCurveTo(0, -0.06, -1, 0.23)
  c.closePath()
  c.fill()
  c.stroke()
  for (const [i, ch] of [...'DESTINATION'].entries()) {
    const dx = (i - 5) * 0.171
    c.save()
    c.translate(dx, dx * dx * 0.15 - 0.067)
    c.rotate(dx * 0.3)
    lettering(c, ch, 0, 0, 0.234, paper, 0.157)
    c.restore()
  }
  c.restore()
}
function cab(c, x, y, size) {
  c.save()
  c.translate(x, y)
  c.scale(size, size)
  fill(c, '#101727', -0.48, -0.13, 0.96, 0.31, 0.08)
  fill(c, '#101727', -0.33, -0.32, 0.58, 0.28, 0.09)
  fill(c, '#9bbed3', -0.28, -0.27, 0.21, 0.15, 0.025)
  fill(c, '#9bbed3', -0.03, -0.27, 0.23, 0.15, 0.02)
  fill(c, yellow, -0.14, -0.37, 0.19, 0.06)
  fill(c, paper, 0.39, -0.075, 0.08, 0.07, 0.03)
  for (const dx of [-0.29, 0.26]) {
    fill(c, ink, dx - 0.105, 0.065, 0.21, 0.21, 0.105)
    fill(c, '#ceddea', dx - 0.057, 0.113, 0.114, 0.114, 0.057)
  }
  c.restore()
}
function lamp(c, x, y, s) {
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  fill(c, ink, -0.105, -0.227, 0.21, 0.454, 0.07)
  for (const [j, hue] of ['#ff4b3e', '#ffae24', '#35d788'].entries())
    fill(c, hue, -0.058, (j - 1) * 0.136 - 0.058, 0.116, 0.116, 0.058)
  c.restore()
}
function wrap(c, words, y, w, size, colour) {
  c.font = '900 ' + size + 'px Arial'
  let rows = ['']
  for (const word of words.split(' ')) {
    const i = rows.length - 1,
      line = (rows[i] + ' ' + word).trim()
    if (rows[i] && c.measureText(line).width > w) rows.push(word)
    else rows[i] = line
  }
  rows.forEach((line, i) =>
    lettering(c, line, w / 2 + 0.105, y + (i - (rows.length - 1) / 2) * size * 1.16, size, colour, w),
  )
}
export function cardPrint(c, w, h, id, job, event) {
  frame(c, w, h, paper, ink)
  if (id === 'pile') {
    c.save()
    c.translate(0, h)
    c.rotate(-Math.PI / 2)
    fill(c, red, 0.04, 0.04, h - 0.08, w - 0.08)
    logo(c, h / 2, 0.47, 1.5)
    cab(c, h / 2, 0.8, 0.62)
    lettering(c, 'LONDON', h / 2, 1.09, 0.12, paper)
    c.restore()
  } else if (id === 'city') {
    fill(c, yellow, 0.04, 0.04, w - 0.08, h - 0.08)
    for (let row = 0; row < 4; row++)
      for (let col = 0; col < 3; col++) lamp(c, 0.216 + col * 0.411, 0.26 + row * 0.4, 0.69)
  } else if (job) {
    logo(c, w / 2, 0.22, 1.055)
    lettering(c, 'Destination Card', w / 2, 0.436, 0.102, ink)
    fill(c, red, 0.47, 0.546, 0.33, 0.221, 0.102)
    lettering(c, stopNumber(id), w / 2, 0.66, 0.149, paper)
    wrap(c, label(job.dropoff).toUpperCase(), 0.999, 1.06, 0.146, ink)
    lettering(c, '£' + job.amount, w / 2, 1.363, 0.244, red)
    lettering(c, 'ONE FUEL VOUCHER', w / 2, 1.569, 0.072, ink)
  } else {
    fill(c, yellow, 0.057, 0.057, w - 0.114, 0.465)
    lamp(c, w / 2, 0.29, 0.84)
    lettering(c, 'Traffic Light Card', w / 2, 0.64, 0.118, ink, 1.045)
    wrap(c, event.name.toUpperCase(), 0.939, 1.06, 0.118, red)
    wrap(c, event.text, 1.33, 1.06, 0.102, ink)
  }
}
export function papers(group, box) {
  const pile = (x, z, w, h, col, draw, n = 4) => {
    for (let k = 0; k < n; k++) box(k % 2 ? col : paper, x, -0.474 + k * 0.032, z, w, 0.032, h)
    const piece = print(group, w, h, x, -0.481 + n * 0.032, z, draw, 320)
    piece.userData.paper = true
  }
  for (const [i, col] of ['#b8dbe9', '#f6ddaf', '#b6d8bd', '#efb5cb'].entries()) {
    const value = '£' + [5, 10, 20, 50][i]
    pile(-9 + i * 1.86, 7.91, 1.76, 0.972, col, (c, w, h) => {
      frame(c, w, h, col, ink)
      c.lineWidth = 0.007
      c.strokeStyle = '#18295366'
      for (let j = 0; j < 33; j++) {
        c.beginPath()
        c.ellipse(w / 2, 0.5, 0.443, 0.223, Math.sin(j * 0.2) * 0.42, 0, Math.PI * 2)
        c.stroke()
      }
      lettering(c, 'ROYAL BANK OF RTL', w / 2, 0.156, 0.117, ink)
      fill(c, col, 0.551, 0.345, 0.658, 0.336, 0.165)
      lettering(c, value, w / 2, 0.531, 0.303, ink)
      for (const side of [0.26, 1.5]) lettering(c, value, side, 0.51, 0.172, ink)
      lettering(c, ['FIVE', 'TEN', 'TWENTY', 'FIFTY'][i] + ' POUNDS', w / 2, 0.82, 0.106, ink)
    })
  }
  for (let i = 0; i < 4; i++) {
    pile(
      3.37 + i * 0.98,
      7.91,
      0.96,
      1.36,
      '#f8d4dd',
      (c, w, h) => {
        frame(c, w, h, '#efbad0', paper)
        logo(c, 1.95 - i * 0.98, 0.58, 3.71)
        lettering(c, 'DRIVING LICENCE', 1.95 - i * 0.98, 1.04, 0.208, ink)
      },
      1,
    )
  }
  pile(
    7.54,
    7.91,
    1.39,
    1.36,
    '#b6dfd9',
    (c, w, h) => {
      frame(c, w, h, '#b6dfd9', paper)
      logo(c, w / 2, 0.268, 1.17)
      lettering(c, 'LOG BOOK', w / 2, 0.56, 0.159, ink)
      cab(c, w / 2, 0.842, 0.54)
      lettering(c, 'LOAN   £200', w / 2, 1.147, 0.13, ink)
    },
    1,
  )
  pile(
    9.36,
    8,
    1.22,
    1.659,
    ink,
    (c, w, h) => {
      frame(c, w, h, paper, ink)
      fill(c, '#1c4384', 0.057, 0.057, w - 0.114, 0.42)
      c.strokeStyle = paper
      c.lineWidth = 0.024
      c.strokeRect(0.46, 0.13, 0.2, 0.266)
      c.strokeRect(0.493, 0.166, 0.129, 0.077)
      c.beginPath()
      c.moveTo(0.66, 0.264)
      c.bezierCurveTo(0.84, 0.49, 0.798, 0.196, 0.739, 0.167)
      c.stroke()
      lettering(c, 'Fuel Card', w / 2, 0.633, 0.165, ink)
      lettering(c, '£5', w / 2, 1, 0.339, ink)
      lettering(c, 'Valid for one destination', w / 2, 1.317, 0.085, ink, 1.04)
      lettering(c, 'Return on payment', w / 2, 1.446, 0.085, ink, 1.04)
    },
    6,
  )
}
