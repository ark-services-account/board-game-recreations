// Coordinates follow the upright 4560GB sheet, with Start at the near edge.
// Both the ink and the moving pieces use these same paths and plots.
export const canal = { z: -2.215, west: -9.58, east: 9.47 }
export const campus = { x: 0, z: 8.57 }
export const runway = { x: 9.37, z: 2.12 }
export const station = { x: -6.63, z: 9.024 }
export const orchard = { x: -5.62, z: 2.27 }
export const race = { x: 4.01, z: -0.13, straight: 1.23, bend: 0.345 }
export const cycle = { x: -7.08, z: -7.36, straight: 1.38, bend: 0.276 }
export const plots = [
  [-9.63, -7.34, 5.04, 0.804, Math.PI / 2, 0],
  [-1.98, -9.16, 3.46, 0.93, Math.PI / 2, 29],
]
export const pastures = [[6.77, 10.41, 3.27, 0.68, 0.75]]
export const cottages = [
  [-7.18, 4.08, 0.51, 0],
  [5.14, -4.04, 0.62, 0],
  [3.47, -9.51, 0.562, 0],
  [-8.87, -11.33, 0.72, 2],
  [9.66, -3.43, 0.599, 2],
]
export const sites = [
  [1, -1.87, 6.23, 0.69, 0, 'college'],
  [12, 2.19, 6.16, 0.59, -0.12, 'tower'],
  [25, 5.86, 6.76, 0.646, -0.19, 'chapel'],
  [20, 9.34, 5.89, 0.52, -0.36, 'fair'],
  [35, 6.64, -0.17, 0.55, 0, 'hospital'],
  [161, -5.85, 4.06, 0.675, 0, 'estate'],
  [30, runway.x, runway.z, 0.55, Math.PI / 2, 'airfield'],
  [132, -6.62, -2.78, 0.446, 0, 'tower'],
  [52, -6.89, -9.61, 0.36, 0, 'cinema'],
  [79, 6.27, -9.147, 0.49, 0.05, 'estate'],
  [86, 6.67, -4.05, 0.502, 0, 'tower'],
]

// The left and right straights join half circles at a constant walking speed.
export function circuit({ straight: a, bend: r }, s) {
  const end = Math.PI * r
  const length = 4 * a + 2 * end
  s = ((s % length) + length) % length
  if (s < 2 * a) return [s - a, r, 0]
  s -= 2 * a
  if (s < end) return [a + r * Math.sin(s / r), r * Math.cos(s / r), s / r]
  s -= end
  if (s < 2 * a) return [a - s, -r, Math.PI]
  const u = (s - 2 * a) / r
  return [-a - r * Math.sin(u), -r * Math.cos(u), Math.PI + u]
}

// Draw the ground once in board units. Layered washes, fine hatching, borders
// and stippled hedges give the printed sheet detail even at car height.
export function landscape(c, waterways) {
  // Keep the actual painted contours for planting tests. Sampling the
  // centreline of the track alone misses pavements, rivers and the runway.
  const margins = []
  function reserve(path, width) {
    margins.push([path, width])
  }
  let seed = 4560
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const { sin, cos, PI } = Math
  c.save()
  const rect = (ink, x, z, w, d) => {
    c.fillStyle = ink
    c.fillRect(x, z, w, d)
  }
  function spot(ink, x, z, w, d = w) {
    c.beginPath()
    c.ellipse(x, z, w, d, 0, 0, 2 * PI)
    c.fillStyle = ink
    c.fill()
  }
  function line(path, ink, w) {
    c.lineWidth = w
    c.strokeStyle = ink
    c.stroke(path)
  }
  function avenue(data, w, paving = '#f5dfad') {
    const path = new Path2D(data)
    reserve(path, w + 0.11)
    line(path, '#304325', w + 0.09)
    line(path, '#9b884c', w + 0.057)
    line(path, paving, w)
    c.setLineDash([0.015, 0.134])
    line(path, '#855c3938', w * 0.89)
    c.setLineDash([])
  }
  function gradient(x, z, x2, z2, colours) {
    const g = c.createLinearGradient(x, z, x2, z2)
    colours.forEach((ink, i) => g.addColorStop(i / (colours.length - 1), ink))
    return g
  }
  function hedge(ax, az, bx, bz, r = 0.105) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / r)
    for (let i = 0; i <= n; i++) {
      const x = ax + ((bx - ax) * i) / n + rand() * 0.046,
        z = az + ((bz - az) * i) / n + rand() * 0.043,
        s = r * (0.91 + 0.31 * rand())
      spot('#223c26a9', x + s * 0.31, z + s * 0.45, s * 1.21, s)
      spot('#153d29', x, z, s)
      for (let k = 0; k < 11; k++) {
        const u = rand() * PI * 2,
          d = rand() * 0.65 * s
        spot(
          ['#23582f', '#397035', '#619137', '#a4af45'][Math.floor(k / 3)],
          x + cos(u) * d - 0.024,
          z + sin(u) * d - 0.035,
          s * (0.49 - k * 0.029),
        )
      }
    }
  }
  rect(gradient(-7, -11, 7, 11, ['#315a37', '#83a343', '#337740', '#86ad48', '#386531']), -10.5, -13, 21, 24)
  for (let i = 0; i < 730; i++) {
    const x = rand() * 22 - 11,
      z = rand() * 25 - 13.5,
      r = 0.22 + rand() * 1.33
    const g = c.createRadialGradient(x, z, 0, x, z, r)
    g.addColorStop(0, i % 2 ? '#c7c85a55' : '#004d394b')
    g.addColorStop(1, '#70984a00')
    rect(g, x - r, z - r, r * 2, r * 2)
  }
  for (let i = 0; i < 19; i++) rect(i % 2 ? '#3e813bd4' : '#75a642d9', -8.74 + i * 0.31, 0.47, 0.312, 5.7)
  for (const [x, z, w, d, angle] of plots) {
    c.save()
    c.translate(x, z)
    c.rotate(-angle)
    rect('#825333', -w / 2, -d / 2, w, d)
    for (let i = 0.035; i < d; i += 0.068) {
      rect('#cf953c', -w / 2, i - d / 2, w, 0.051)
      rect('#ffdc70', -w / 2, i - d / 2, w, 0.014)
    }
    c.restore()
  }
  // Small clumps of grass and inked leaves, with a second colour pass for
  // highlights. Leave the road and paving layers free of these details.
  for (let i = 0; i < 610; i++) {
    const x = rand() * 21 - 10.5,
      z = rand() * 24 - 13
    const r = 0.05 + rand() * 0.17
    for (let j = 0; j < 10; j++) {
      const a = rand() * PI * 2,
        u = x + r * rand() * cos(a),
        v = z + r * rand() * sin(a)
      spot('#28492785', u, v, r * 0.21, r * 0.156)
      spot(j % 2 ? '#96ae3c' : '#64943f', u - 0.006, v - 0.011, r * 0.189, r * 0.125)
      if (j % 4 === 0) spot('#fff4ad', u, v - 0.019, r * 0.069)
    }
  }
  for (let i = 0; i < 33000; i++) {
    const x = rand() * 21 - 10.5,
      z = rand() * 24 - 13
    rect(i % 3 ? '#2945233b' : '#ffe79864', x, z, 0.011 + rand() * 0.063, 0.008 + rand() * 0.008)
    if (i % 12 === 0) {
      const ink = ['#ffedbb', '#ffd147', '#fbf3d3', '#fba95d'][(i % 13) % 4]
      for (let k = 0; k < 3; k++) spot(ink, x + 0.11 * rand(), z + 0.09 * rand(), 0.009 + rand() * 0.012)
    }
  }
  for (const row of [
    [-7.76, 3.565, -4.62, 3.565],
    [-8.38, 5.57, -7.12, 5.57],
    [-3.31, 2.34, -3.33, 5.83],
    [-3.26, 6.66, -2.68, 6.66],
    [-7.79, 7.05, -4.48, 7.05],
    [-2.86, 8.89, 3.68, 8.89, 0.071],
    [-2.89, 8.21, 3.68, 8.21, 0.063],
    [-9.02, -10.72, -9.02, -4.32, 0.1],
    [-7.77, -8.91, -7.77, -5.11, 0.096],
    [-2.78, -11.42, -2.78, -7.09, 0.085],
    [2.22, -11.43, 2.48, -8.85],
    [3.04, 5.98, 4.19, 5.38],
    [8.81, 4.18, 8.82, 1.28, 0.092],
    [-0.05, -0.79, 6.04, -0.79, 0.08],
    [8.83, -7.86, 8.85, -3.21],
    [4.97, 10.02, 8, 10.02, 0.07],
    [-10.05, 6.5, -10.05, 1.7, 0.12],
  ])
    hedge(...row)
  const water = waterways(c, reserve)
  // Gravel and sleepers inside the last bend of the retirement road.
  const bed = station.z
  rect('#54473a', station.x - 1.33, bed - 0.267, 2.66, 0.534)
  for (let i = 0; i < 480; i++)
    spot(
      i % 2 ? '#837867' : '#b6a683',
      station.x + rand() * 2.62 - 1.31,
      bed + rand() * 0.538 - 0.269,
      0.014 + rand() * 0.026,
    )
  for (let i = -9; i <= 9; i++) rect('#513321', station.x + i * 0.134 - 0.033, bed - 0.191, 0.066, 0.382)
  for (const dz of [-0.123, 0.123]) rect('#d7ccac', station.x - 1.33, bed + dz - 0.016, 2.66, 0.032)
  for (const [path, width] of [
    ['M-1.83 6.39 Q-1.17 6.86 -.15 6.43 L1.56 6.45 2.45 6.07', 0.53],
    ['M-4.01 8.2 Q-4.68 6.63 -3.45 6.01 L-2.01 6.32', 0.21],
    [
      'M-7.58 6.47 L-7.63 5.42 L-7.18 4.24 L-6.99 5.15 L-5.6 5.12 L-4.11 5.62 M-5.85 4 L-5.74 5.12 M-7.41 4.52 L-7.56 2.26 M-4.93 3.31 V3.63 L-5.61 3.71',
      0.19,
    ],
    ['M4.51 7.21 L6.11 7.13 Q6.82 6.95 7.54 6.1', 0.32],
    ['M-6.91 -10.03 L-7.03 -9.19 M-7.08 -5.62 Q-7.42 -3.96 -6.62 -2.48', 0.18],
    [
      'M3.47 -9.51 V-9.06 L3.94 -8.99 L6.81 -8.96 Q7.16 -8.96 7.18 -8.73 V-7.85 L7.05 -4.12 L4.92 -4.03 M6.23 -9.31 V-8.8 M7.08 -5.55 L8.21 -5.55',
      0.24,
    ],
    ['M-9.58 -2.51 L-9.63 -4.94 M-9.63 -9.68 Q-9.67 -11.34 -8.87 -11.33', 0.369],
    [
      'M9.47 -2.46 L9.027 -3.05 V-7.3 L9.62 -7.61 M9.027 -3.39 H9.66 M9.027 -5.55 H8.13 M9.59 -7.61 L9.1 -8.35 L8.06 -8.09',
      0.32,
    ],
    ['M-1.98 -7.52 Q-1.51 -7.23 -1.53 -6.43 M-1.98 -10.74 L-1.8 -11.98', 0.19],
    ['M-9.64 -1.98 V1.4 L-9.1 2.17 M-8.07 7.72 L-7.84 9.04 M-5.41 9.06 L-5.03 9.38', 0.205],
    [
      'M-1.47 6.46 L-1.24 7.53 M2.1 6.2 L1.74 7.54 M4.24 7.81 L4.59 7.18 M-1.95 8.56 L-1.87 7.48 M3.67 8.56 L4 9.6',
      0.154,
    ],
    ['M2.45 -.12 L2.1 -.16 L1.82 -1.59 M5.57 -.13 H6.68 L7.41 -1.55', 0.17],
    ['M6.6 -.12 Q8.34 .85 9.3 1.92 L9.52 5.92 L7.87 5.39', 0.26],
    ['M-3.28 8.55 H4.12', 0.51],
  ])
    avenue(path, width)
  for (const [x, z, s] of [...sites.map(([, x, z, s]) => [x, z, s * 1.43]), ...cottages]) {
    spot('#3a532cbd', x + 0.07, z + 0.076, s * 1.06, s * 0.65)
    spot('#91aa46', x, z, s, s * 0.63)
    spot('#dac486', x, z, s * 0.85, s * 0.51)
  }
  for (const [track, angle] of [
    [race, 0],
    [cycle, PI / 2],
  ]) {
    const { x, z, straight: a, bend: r } = track
    c.save()
    c.translate(x, z)
    c.rotate(-angle)
    const p = new Path2D()
    p.roundRect(-a - r, -r, 2 * (a + r), 2 * r, r)
    line(p, '#42472f', 0.354)
    line(p, '#fbebc5', 0.31)
    line(p, track === race ? '#bf6b43' : '#777f73', 0.265)
    c.setLineDash([0.103, 0.085])
    line(p, '#f8e8b8', 0.014)
    c.restore()
  }
  // Tree belts around the margins and the quarter-acre plots.
  for (const row of [
    [-9.97, -12.35, -3.28, -12.52, 0.19],
    [-9.89, -12.42, -10, -9.81, 0.203],
    [-7.79, 5.66, -7.72, 4.25, 0.094],
    [-6.53, 5.57, -5.36, 5.54, 0.104],
    [-9.86, 10.48, -5.48, 10.47, 0.122],
    [2.39, 5.5, 4.54, 4.95, 0.131],
    [2.96, 1.91, 4.36, 1.08, 0.119],
    [-2.59, -11.23, -2.27, -11.14, 0.14],
    [-5.25, -5.19, -5, -3.96, 0.097],
    [-7.27, -3.38, -6.54, -3.88, 0.108],
    [4.65, -8.66, 6.71, -8.65, 0.121],
    [6.84, -7.49, 6.81, -4.48, 0.1],
    [9.97, -7.35, 9.96, 0.5, 0.168],
    [9.97, 4.28, 9.91, 10.31, 0.19],
    [9.01, 7.15, 8.24, 9.58, 0.12],
    [-9.38, -0.38, -8.63, 0.63, 0.121],
  ])
    hedge(...row)
  const strip = new Path2D()
  strip.rect(runway.x - 0.34, runway.z - 1.74, 0.68, 3.48)
  reserve(strip, 0.72)
  c.save()
  c.translate(runway.x, runway.z)
  c.rotate(-PI / 2)
  rect('#e2d7b9', -1.7, -0.31, 3.4, 0.62)
  rect('#546165', -1.67, -0.28, 3.34, 0.56)
  for (let i = -1.57; i < 1.6; i += 0.22) rect('#fff4d7', i, 0, 0.12, 0.03)
  c.restore()
  c.restore()
  const test = document.createElement('canvas').getContext('2d')
  function plantable(x, z, r) {
    if (test.isPointInPath(water.sea, x, z)) return false
    for (const [path, width] of margins) {
      test.lineWidth = width + 2 * r
      if (test.isPointInStroke(path, x, z)) return false
    }
    return true
  }
  return { plantable, water }
}
