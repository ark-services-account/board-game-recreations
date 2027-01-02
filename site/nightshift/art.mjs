import { guns, paint, classes, modes, arenas } from './data.mjs'
import { clamp } from './battle.mjs'
const ink = '#080f1c',
  gold = '#ffae36',
  blue = '#55e9ff',
  red = '#ff5065',
  white = '#fff7dd'
let c
const atlas = new Image()
atlas.src = new URL('worlds.jpg', import.meta.url)
function rect(x, y, w, h, color) {
  c.fillStyle = color
  c.fillRect(x, y, w, h)
}
function line(points, color, w = 2, fill = false) {
  c.beginPath()
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
  if (fill) {
    c.closePath()
    c.fillStyle = color
    c.fill()
    c.strokeStyle = ink
  } else c.strokeStyle = color
  c.lineWidth = w
  c.stroke()
}
const shape = (points, color, w = 2) => line(points, color, w, true)
function dot(x, y, r, color) {
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fillStyle = color
  c.fill()
}
function text(s, x, y, size, color = white, align = 'center', italic = false) {
  c.fillStyle = color
  c.textAlign = align
  c.font = size + 'px ' + (italic ? 'Strike' : 'Barlow') + ', sans-serif'
  c.fillText(s, x, y)
}
function glow(x, y, r, color) {
  const grad = c.createRadialGradient(x, y, 0, x, y, r)
  grad.addColorStop(0, color)
  grad.addColorStop(1, color + '00')
  rect(x - r, y - r, r * 2, r * 2, grad)
}
function weapon(id, tint) {
  const kind = guns[id][9]
  const length = [42, 32, 46, 58, 48, 27][kind],
    end = length - 9
  const metal = id >= 5 && id !== 9 ? '#ffd177' : '#9badbd'
  shape([-5, -4, 9, -4, 7, 2, -6, 5], '#384254', 1.6)
  shape([8, 0, 15, 0, 11, 11, 6, 10], '#596276', 1.6)
  if (kind !== 5) shape([17, 1, 24, 1, 27, 11, 19, 12], kind === 4 ? tint : '#434b5c', 1.6)
  rect(end - 2, -4, 11, 5, ink)
  rect(end, -3, 7, 1, '#9bafc5')
  rect(length - 5, -6, 6, 8, ink)
  rect(length - 4, -5, 4, 2, '#708092')
  shape([4, -6, 8, -9, end - 2, -8, end + 1, -5, end, 1, 16, 3, 4, 1], metal, 1.7)
  rect(5, -3, end - 6, 4, '#36455b')
  rect(8, -7, 10, 3, tint)
  for (let i = 20; i < end - 2; i += 4) rect(i, -6, 2, 3, '#182435')
  if (kind === 4) {
    dot(19, 7, 7, ink)
    dot(19, 7, 5, '#617285')
    dot(19, 7, 3, '#313948')
  }
  if (kind === 2) rect(22, -1, 13, 5, '#803f24')
  if (kind === 3 || kind === 0) {
    rect(10, -13, kind === 3 ? 18 : 8, 5, ink)
    rect(10, -12, 8, 1, '#859db4')
    rect(kind === 3 ? 25 : 16, -12, 2, 3, tint)
  }
  return length
}
export function drawGun(canvas, id) {
  c = canvas.getContext('2d')
  c.save()
  c.translate(25, 51)
  c.scale(3.1, 3.1)
  c.lineJoin = 'round'
  weapon(id, gold)
  c.restore()
}
function soldier(a, time) {
  const face = Math.cos(a.angle) < 0 ? -1 : 1
  const tint = a.i === 0 ? '#ff871d' : a.team ? red : blue
  const shell = a.team ? (a.boss ? '#faad55' : '#db566b') : paint[a.paint]
  const dark = a.team ? '#682844' : '#374862'
  const stride = a.duck ? 0 : a.lane ? Math.sin(a.walk) * Math.min(1, Math.abs(a.vx) / 100) : 0.75
  c.save()
  c.translate(a.x, a.y)
  c.scale(face * (a.boss ? 1.45 : 1), a.boss ? 1.45 : 1)
  c.lineJoin = 'round'
  if (a.cloak) c.globalAlpha = 0.47
  if (a.guard) {
    c.globalAlpha = 0.19
    dot(0, -31, 39, blue)
    c.globalAlpha = 0.8
    c.strokeStyle = blue
    c.lineWidth = 1
    c.stroke()
    c.globalAlpha = 1
  }
  const lift = a.duck ? 18 : Math.abs(stride) * 2
  for (const s of [-1, 1]) {
    const x = s * (7 + stride * 8),
      y = Math.min(0, s * stride * 7)
    line([s * 4, -22 + lift * 0.67, x + 3, -12 + y * 0.6, x, -5 + y], ink, 12)
    line([s * 4, -22 + lift * 0.67, x + 3, -12 + y * 0.6, x, -5 + y], dark, 8)
    shape(
      [x - 5, y - 10, x + 4, y - 10, x + 6, y - 6, x + 9, y - 4, x + 9, y, x - 6, y],
      s > 0 ? '#45556a' : '#273448',
    )
    rect(x - 3, y - 9, 6, 2, shell)
  }
  c.translate(0, lift)
  if (a.role === 1 || a.role === 4) {
    shape([-12, -43, -21, -40, -20, -20, -10, -19], dark)
    rect(-19, -36, 4, 10, tint)
    if (a.role === 1) rect(-18, -57, 2, 18, ink)
  }
  shape([-10, -42, 10, -42, 14, -30, 9, -17, -10, -17, -14, -30], dark)
  shape([-9, -39, 12, -38, 11, -28, 0, -25, -9, -29], shell)
  rect(-12, -23, 24, 5, ink)
  rect(1, -22, 6, 3, '#9daabb')
  const wave = 2 * Math.sin(time * 9 + a.i)
  shape(
    [-5, -45, -20, -45 + wave, -35, -41 + wave, -27, -40 + wave, -32, -34 + wave, -14, -39, -4, -38],
    tint,
    1.5,
  )
  shape([-11, -47, 11, -44, 9, -38, -10, -40], tint, 1.6)
  c.save()
  c.translate(0, -49)
  c.rotate(Math.sin(a.angle) * 0.35)
  shape([-14, -1, -12, -10, -5, -15, 7, -15, 15, -10, 17, -3, 15, 9, 7, 13, -7, 10, -13, 6], shell, 2.4)
  shape([-10, 4, 8, 1, 16, 2, 13, 10, 6, 13, -5, 10], dark, 1.4)
  line([5, 6, 11, 5, 10, 9], '#0f1929', 1.8)
  shape([-5, -6, 17, -6, 16, 2, 6, 5, -5, 2], ink, 1)
  shape([-2, -4, 16, -5, 15, 0, 5, 2, -2, 0], tint, 1)
  line([3, -3, 14, -4], white, 1.3)
  dot(-9, 0, 6, ink)
  dot(-9, 0, 4, '#53657b')
  dot(-9, 0, 2, dark)
  line([-10, -9, -4, -13, 6, -13], '#ffffffaa', 1.5)
  if (a.helmet === 1) {
    rect(-15, -9, 32, 5, ink)
    rect(-10, -8, 24, 2, tint)
    rect(-14, -18, 2, 11, ink)
  }
  if (a.helmet === 2) {
    shape([-8, -12, -5, -18, 3, -18, 9, -12], tint, 1.5)
    dot(10, -1, 5, ink)
    dot(10, -1, 3, tint)
  }
  c.restore()
  c.translate(0, -33)
  c.rotate(Math.atan2(Math.sin(a.angle), Math.abs(Math.cos(a.angle))))
  c.translate(-a.kick * 36, 0)
  const id = a.load[a.slot],
    len = weapon(id, tint)
  line([-6, 1, 3, 8, 16, 3], ink, 11)
  line([-6, 1, 3, 8, 16, 3], dark, 7)
  dot(15, 3, 5, ink)
  dot(15, 3, 3, '#6c8195')
  shape([-14, -3, -8, -8, 0, -6, 3, 1, -1, 6, -11, 6, -15, 2], shell, 1.8)
  rect(-12, 0, 10, 2, tint)
  if (a.role === 2) {
    rect(-8, -4, 3, 9, '#e84640')
    rect(-11, -1, 9, 3, '#e84640')
  }
  if (a.kick > 0.04) {
    glow(len + 3, -2, 23, '#ff971c')
    shape([len, -6, len + 10, -8, len + 6, -4, len + 22, -2, len + 7, 0, len + 10, 5, len, 1], '#ffe675', 0.4)
    rect(len, -4, 11, 4, white)
  }
  c.restore()
  if (a.flash) glow(a.x, a.y - 38, 40, '#fffad4')
}
export function portrait(canvas, kit, role) {
  c = canvas.getContext('2d')
  c.save()
  c.translate(229, 324)
  c.scale(4.45, 4.45)
  soldier(
    {
      ...kit,
      i: 0,
      role,
      x: 0,
      y: 0,
      kick: 0,
      lane: true,
      walk: 0,
      vx: 0,
      angle: 0.12,
      load: [kit.primary],
      slot: 0,
    },
    0,
  )
  c.restore()
}
const accents = ['#ffb248', '#fa538b', '#60eaff', '#ff6241']
function deck([x, y, w], map) {
  const hue = accents[map % 4],
    h = y === 640 ? 100 : 31
  const end = x + w
  // Underslung cable bundles and braces
  if (y < 640) {
    for (let j = 0; j < 2; j++) {
      c.beginPath()
      c.moveTo(x + 25, y + 17)
      c.quadraticCurveTo(x + w * 0.35, y + 90 + j * 11, x + w * 0.71, y + 16)
      c.lineWidth = j ? 3 : 5
      c.strokeStyle = '#0c1524'
      c.stroke()
    }
    for (let i = x + 19; i < end - 30; i += 75)
      shape([i, y + 20, i + 32, y + 20, i + 17, y + 40, i + 2, y + 40], '#222d41', 3)
  }
  rect(x, y, w, h, ink)
  for (let i = x + 4; i < end - 5; i += 71) {
    const right = Math.min(i + 68, end - 3)
    if (right - i < 12) break
    shape([i, y + 6, right, y + 6, right - 4, y + 23, i + 5, y + 23], '#445269', 1)
    rect(i + 4, y + 10, right - i - 9, 9, '#222d3d')
    for (let k = i + 9; k < right - 10; k += 11) line([k, y + 11, k - 4, y + 18], '#0d1726', 4)
    rect(i + 2, y + 19, 3, 2, '#b8c6d2')
  }
  if (y === 640) {
    rect(0, y + 34, 1280, 7, '#273447')
    for (let i = 0; i < 1300; i += 102) {
      rect(i, y + 40, 86, 35, '#151e2d')
      line([i, y + 40, i + 83, y + 75], '#25354b', 10)
    }
  }
  rect(x, y - 2, w, 5, '#a7b5c2')
  rect(x, y - 2, w, 2, white)
  rect(x, y + 4, w, 3, '#667890')
  for (const start of [x, end - 35]) {
    rect(start, y + 1, 35, 9, ink)
    for (let i = 5; i < 35; i += 9) line([start + i, y + 2, start + i - 5, y + 9], hue, 5)
    rect(start + 6, y + 14, 23, 3, hue)
    glow(start + 17, y + 15, 15, hue + '')
  }
  rect(x + w / 2 - 28, y + 5, 56, 3, hue)
}
function environment(g) {
  const m = g.map % 4
  rect(0, 0, 1280, 720, '#172638')
  if (atlas.naturalWidth) {
    const w = atlas.width / 2,
      h = atlas.height / 2
    c.save()
    if (g.map > 3) {
      c.translate(1280, 0)
      c.scale(-1, 1)
    }
    c.drawImage(atlas, w * (m % 2) + 3, h * Math.floor(m / 2) + 3, w - 6, h - 6, 0, 0, 1280, 720)
    c.restore()
  }
  rect(0, 0, 1280, 720, '#09112258')
  for (const x of [0, 1280]) {
    c.save()
    c.translate(x, 0)
    if (x) c.scale(-1, 1)
    shape([0, 0, 165, 0, 117, 25, 67, 25, 23, 101, 23, 720, 0, 720], '#182536', 5)
    line([0, 130, 62, 15, 111, 13], '#4c5767', 5)
    for (let i = 120; i < 650; i += 130) {
      rect(2, i, 19, 85, ink)
      rect(9, i + 8, 4, 32, accents[m])
    }
    c.restore()
  }
  for (const l of g.lanes) deck(l, g.map)
  for (const b of g.cover) {
    c.save()
    c.translate(b.x - b.w / 2, b.y - b.h)
    rect(0, 0, b.w, b.h, ink)
    rect(3, 3, 52, 68, '#647184')
    rect(7, 8, 44, 58, '#303d51')
    line([8, 9, 48, 63, 8, 63, 48, 9], '#141f32', 8)
    line([8, 9, 48, 63, 8, 63, 48, 9], '#526578', 4)
    rect(12, 0, 34, 4, accents[m])
    rect(18, 30, 22, 12, ink)
    text('N–7', 29, 40, 12)
    c.restore()
  }
}
function label(a) {
  const y = a.y - (a.boss ? 122 : a.duck ? 65 : a.type === 'tower' ? 56 : 87)
  const tint = a.i === 0 ? gold : a.team ? '#ff6877' : blue
  const w = a.boss ? 88 : 48
  rect(a.x - w / 2 - 3, y - 15, w + 6, 24, '#080f1de8')
  text(a.name, a.x, y - 2, 14, tint)
  rect(a.x - w / 2, y + 2, w, 4, '#465468')
  rect(a.x - w / 2, y + 2, (w * a.hp) / a.max, 4, tint)
  if (a.shield) rect(a.x - w / 2, y + 7, (w * a.shield) / a.armour, 2, white)
  if (a.i === 0) shape([a.x - 5, y - 24, a.x + 5, y - 24, a.x, y - 17], gold, 1)
}
function props(g) {
  for (const s of g.strikes) {
    if (s.fired) {
      rect(s.x - 55, 0, 110, 640, '#ff5b32c9')
      rect(s.x - 27, 0, 54, 640, white)
    } else {
      rect(s.x - 55, 0, 110, 640, '#ff264143')
      for (const edge of [-55, 55]) rect(s.x + edge, 0, 3, 640, red)
      rect(s.x - 53, 119, 106, 28, ink)
      text('MOVE   ' + s.time.toFixed(1), s.x, 140, 21, '#ff7a73')
    }
  }
  if (g.mode === 'zone') {
    const { x, y } = g.zone,
      col = [blue, red, gold][g.control] || white
    rect(x - 96, y - 85, 192, 85, col + '32')
    line([x - 96, y - 85, x - 96, y, x + 96, y, x + 96, y - 85], col, 3)
    shape([x, y - 139, x + 16, y - 123, x, y - 107, x - 16, y - 123], ink, 2)
    text('A', x, y - 116, 20, col)
    text(g.control === 2 ? 'CONTESTED' : 'UPLINK', x, y - 144, 16, white)
  }
  if (g.mod !== 'dry')
    for (const { x, y, kind, time } of g.supplies) {
      if (time) continue
      c.save()
      c.translate(x, y - 23 + Math.sin(g.elapsed * 3) * 4)
      const color = ['#75ff9b', blue, gold][kind]
      glow(0, 0, 33, color)
      rect(-17, -13, 34, 26, ink)
      rect(-15, -11, 30, 22, color)
      rect(-13, -9, 26, 18, '#132234')
      if (!kind) {
        rect(-3, -7, 6, 14, color)
        rect(-8, -3, 16, 6, color)
      } else if (kind === 1) shape([-7, -6, 7, -6, 6, 3, 0, 8, -6, 3], color, 1)
      else for (const i of [-7, -1, 5]) rect(i, -6, 4, 12, color)
      c.restore()
    }
}
function hud(g, input) {
  const a = g.me,
    w = guns[a.load[a.slot]],
    mode = g.mode
  const b = g.people.find((p) => p.boss)
  const left = mode === 'boss' ? Math.ceil(Math.max(0, b.hp / b.max) * 100) + '%' : Math.floor(g.score[0])
  const title = modes[mode][0].toUpperCase()
  shape([380, 0, 900, 0, 876, 56, 404, 56], '#081320f5')
  text(mode === 'boss' ? 'BOSS ' + left : mode === 'raid' ? left + ' / 3' : left, 455, 37, 30, blue)
  text(title, 640, 26, 24, white, 'center', true)
  text(
    mode === 'survival'
      ? 'STAY ALIVE'
      : mode === 'raid' || mode === 'boss'
        ? 'ENEMY LIMIT  ' + g.goal
        : 'TARGET  ' + g.goal,
    640,
    45,
    15,
    '#afc8d9',
  )
  text(mode === 'survival' ? g.goal + 's' : Math.floor(g.score[1]), 823, 37, 30, red)
  rect(
    403,
    54,
    b ? 236 * clamp(b.hp / b.max, 0, 1) : Math.min(236, (236 * g.score[0]) / (mode === 'raid' ? 3 : g.goal)),
    4,
    blue,
  )
  rect(877 - (236 * g.score[1]) / g.goal, 54, (236 * g.score[1]) / g.goal, 4, red)
  rect(0, 0, 229, 47, '#07111ede')
  text(arenas[g.map].toUpperCase(), 18, 31, 22, white, 'left', true)
  text(
    Math.floor(g.elapsed / 60) + ':' + String(Math.floor(g.elapsed % 60)).padStart(2, '0'),
    211,
    30,
    19,
    gold,
    'right',
  )
  for (const [i, f] of g.feed.entries()) {
    rect(1085, 66 + 28 * i, 180, 25, '#060c1ac9')
    text(f.from + '   ▸   ' + f.to, 1175, 84 + 28 * i, 16, f.ally ? blue : '#ff8592')
  }
  rect(0, 660, 1280, 60, '#070f1af5')
  text('✚', 32, 699, 23, '#9cfaba')
  text(Math.ceil(Math.max(0, a.hp)), 61, 703, 33, white, 'left', true)
  for (const [i, num, max, col] of [
    [0, a.shield, a.armour, blue],
    [1, a.hp, a.max, '#7aebb0'],
  ]) {
    rect(121, 675 + i * 17, 209, 12, '#2d3a4e')
    rect(121, 675 + i * 17, 209 * clamp(num / Math.max(1, max), 0, 1), 12, col)
    for (let j = 1; j < 10; j++) rect(121 + j * 21, 675 + i * 17, 2, 12, ink)
  }
  const ready = g.mod !== 'bare' && (a.charge >= 1 || g.mod === 'instant') && !a.lock
  const active = a.rage || a.cloak || (a.role === 4 && a.guard > 1.35 ? a.guard : 0)
  shape([477, 668, 803, 668, 788, 713, 462, 713], ready ? gold : '#223449')
  text(
    '[ E ]   ' +
      classes[a.role][1].toUpperCase() +
      '    ' +
      (g.mod === 'bare'
        ? 'OFF'
        : active
          ? Math.ceil(active) + 's'
          : ready
            ? 'READY'
            : Math.round(100 * a.charge) + '%'),
    635,
    698,
    22,
    ready ? ink : white,
  )
  text((a.load.length > 1 ? '[ Q ]   ' : '') + w[0].toUpperCase(), 1080, 698, 23, white, 'right')
  text(
    a.reload ? 'RELOADING' : a.ammo[a.slot] + ' / ' + w[4],
    1254,
    701,
    a.reload ? 24 : 34,
    gold,
    'right',
    true,
  )
  if (a.reload) {
    rect(1108, 707, 145, 3, '#485869')
    rect(1108, 707, 145 * (1 - a.reload / a.duration), 3, gold)
  }
  if (g.harm) {
    c.strokeStyle = 'rgba(255,48,55,' + g.harm * 2 + ')'
    c.lineWidth = 36
    c.strokeRect(0, 0, 1280, 720)
  }
  if (a.dead) {
    rect(447, 288, 386, 91, '#091523ec')
    text('REDEPLOYING', 640, 331, 36, white, 'center', true)
    text(Math.ceil(a.dead) + ' SECONDS', 640, 361, 21, gold)
  }
  c.save()
  c.translate(input.x, input.y)
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2)
    rect(-2, 6, 5, 12, ink)
    rect(-1, 7, 3, 10, white)
    if (g.hit) line([6, 6, 14, 14], red, 3)
  }
  dot(0, 0, 2.5, ink)
  dot(0, 0, 1.5, gold)
  c.restore()
}
export function render(ctx, g, input, motion) {
  c = ctx
  if (!g.bg || g.loaded !== atlas.naturalWidth) {
    g.bg = document.createElement('canvas')
    g.bg.width = 1280
    g.bg.height = 720
    g.loaded = atlas.naturalWidth
    c = g.bg.getContext('2d')
    environment(g)
    c = ctx
  }
  c.save()
  if (motion && g.shake) c.translate((Math.random() - 0.5) * g.shake, (Math.random() - 0.5) * g.shake)
  c.drawImage(g.bg, 0, 0)
  if (motion)
    for (let i = 0; i < 55; i++) {
      const rain = g.map % 4 === 1,
        t = g.elapsed
      const x = (i * 159 + 1800 - ((t * 26) % 1500)) % 1280,
        y = (900 + i * 87 + ((t * (rain ? 415 : -37)) % 900)) % 810
      if (rain) line([x, y, x - 5, y + 17], '#a3dcff71', 1)
      else rect(x, y, (i % 3) + 1, 2, '#ffe0a4ab')
    }
  props(g)
  for (const a of [...g.objects.slice(1), g.me]) {
    if (a.dead || a.hp <= 0) continue
    if (a.type === 'person') soldier(a, g.elapsed)
    else if (a.type === 'cell') {
      const { x, y } = a
      rect(x - 22, y - 54, 44, 54, ink)
      rect(x - 16, y - 50, 32, 44, '#a12749')
      glow(x, y - 27, 31, red)
      shape([x, y - 44, x + 11, y - 27, x, y - 10, x - 11, y - 27], a.flash ? red : white)
    } else {
      c.save()
      c.translate(a.x, a.y - 20)
      rect(-18, -7, 36, 26, ink)
      rect(-13, 0, 26, 6, blue)
      c.rotate(a.angle)
      rect(0, -5, 31, 10, ink)
      rect(1, -3, 23, 4, blue)
      c.restore()
    }
    label(a)
  }
  for (const f of g.fx) {
    c.globalAlpha = clamp((f.time / f.life) * 1.6, 0, 1)
    if (f.type === 'beam') line([f.x, f.y, f.endX, f.endY], f.color, 2.5)
    if (f.type === 'spark') rect(f.x, f.y, 4, 3, f.color)
    if (f.type === 'note') {
      rect(f.x - 58, f.y - 17, 116, 23, ink)
      text(f.text, f.x, f.y, 17, f.color)
    }
  }
  c.restore()
  hud(g, input)
}
