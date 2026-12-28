// The two visits to the home straight share the same physical turf.
// q is a common coordinate along the course. Each quarter turn spans one
// unit in q and contains as many playable cells as its lane number.
export const bills = [5000, 10000, 20000, 50000, 100000, 200000, 500000, 1000000]
export const colours = ['#dc3634', '#fa8295', '#429c47', '#f7f5ef', '#377bd2', '#ffcf24']
export const shades = ['Red', 'Pink', 'Green', 'White', 'Blue', 'Yellow']
export const oddsGrid = [
  [1, 2, 3, 4, 5, 6],
  [2, 4, 6, 8, 10, 12],
  [3, 6, 9, 12, 15, 18],
  [4, 8, 12, 16, 20, 25],
  [5, 10, 15, 20, 25, 33],
  [6, 12, 18, 25, 33, 50],
]
export const doubles = {
  EP: { name: 'Early Pace', grades: [1, 2, 3] },
  QU: { name: 'Quicken Up', grades: [1, 2, 4, 5] },
  FW: { name: 'Finish Well', grades: [1, 3, 4, 6] },
}
export const fences = new Map([
  [2, 'Blackthorne'],
  [6, 'The Laurels'],
  [14, 'Briars Brook'],
  [20, 'Privet Hedge'],
  [27, 'Willows Corner'],
  [32, 'The Beeches'],
])
export const gradeZones = (grade) =>
  Object.keys(doubles)
    .filter((k) => doubles[k].grades.includes(grade))
    .join(' · ')
const lanes = [null]
for (let lane = 1; lane <= 6; lane++) {
  const cells = []
  function cell(start, end, zone) {
    const pos = cells.length,
      q = (start + end) / 2
    cells.push({ pos, lane, start, end, q, zone, id: lane + '/' + (pos % (32 + 4 * lane)), sides: [] })
  }
  cell(-1 / lane, 0)
  let q = 0
  for (const n of [11, 5, 11, 5, 11]) {
    for (let i = 0; i < n; i++, q++)
      cell(q, q + 1, q >= 7 && q <= 9 ? 'EP' : q === 21 || q === 22 ? 'QU' : q === 28 ? 'FW' : null)
    if (q === 47) break
    for (let i = 0; i < lane; i++) cell(q + i / lane, q + (i + 1) / lane)
    q++
  }
  cell(q, q + 1 / lane)
  lanes.push(cells)
}
// Shared by the print layer and movement. Ends at the return to Start.
export const circuitEdges = (lane) =>
  lanes[lane].filter((c) => c.start >= 0 && c.start < 36).map((c) => c.start)
export const line = (lane) => lanes[lane].length - 1
const square = ({ lane, pos }) => lanes[lane][pos]
export const progress = (r) => square(r).q
export const cellKey = (r) => square(r).id
export const completed = (r) => r.pos === line(r.lane)
export const closing = (r) => progress(r) >= 36
export const remaining = (r) => line(r.lane) - r.pos
for (const cells of lanes.slice(1)) {
  for (const c of cells) {
    for (const next of [c.lane + 1, c.lane - 1]) {
      // Corner contact alone isn't an edge. Two neighbours can share a side.
      for (const d of lanes[next] || [])
        if (Math.min(c.end, d.end) - Math.max(c.start, d.start) > 1e-8) c.sides.push(d)
    }
  }
}
const forward = (c) => lanes[c.lane][c.pos + 1]
function occupied(runners, i) {
  const map = new Map()
  runners.forEach((r, j) => {
    if (i !== j && !completed(r)) map.set(square(r).id, j)
  })
  return map
}
export function inFront(runners, i) {
  return occupied(runners, i).get(forward(square(runners[i]))?.id) ?? -1
}
export function circuitRoutes(runners, seat, die, steps) {
  const horse = runners[seat],
    taken = occupied(runners, seat),
    seen = new Set(),
    ends = new Map()
  const behind = new Map()
  runners.forEach((r, i) => {
    if (i !== seat && !completed(r)) behind.set(forward(square(r)).id, i)
  })
  function walk(c, path, left, inside, last, bonus) {
    if (!left && !bonus && steps && doubles[c.zone]?.grades.includes(horse.grade)) {
      bonus = c.zone
      left = die
    }
    const key = [c.lane, c.pos, left, inside, last, bonus].join('/')
    if (seen.has(key)) return
    seen.add(key)
    const { pos, lane } = c
    const route = [...path, { pos, lane }]
    let moved = false
    if (left && !completed(c)) {
      for (const d of [forward(c), ...c.sides]) {
        const delta = d.lane - lane
        if (delta < 0 && (die !== 6 || inside)) continue
        if ((delta && delta === -last) || taken.has(d.id)) continue
        moved = true
        walk(d, route, left - 1, inside || delta < 0, delta, bonus)
      }
    }
    if (moved) return
    const end = lane + '/' + pos
    if (!ends.has(end))
      ends.set(end, {
        pos,
        lane,
        path: route,
        bonus,
        blocks: completed(c) ? -1 : (behind.get(c.id) ?? -1),
        stuck: !!left && !completed(c),
      })
  }
  walk(square(horse), [], steps, false, 0, null)
  return [...ends.values()].sort(
    (a, b) => Number(completed(b)) - Number(completed(a)) || progress(b) - progress(a) || a.lane - b.lane,
  )
}

// Straight tangency points and rail spacing in tabletop units.
export function coursePoint(q, lane) {
  const [x, z, y] = rawPoint(q, lane)
  return [x, z - 0.075, y]
}
function rawPoint(q, lane) {
  const a = 5.43,
    b = 2.44,
    r = 0.36 + 0.59 * (lane - 0.5)
  if (q < 0) q += 36
  if (q >= 36) q -= 36
  let x, z, t
  if (q < 11) return [-a + (2 * a * q) / 11, b + r, 0]
  if (q < 12) {
    x = a
    z = b
    t = q - 11
  } else if (q < 17) return [a + r, b - (2 * b * (q - 12)) / 5, Math.PI / 2]
  else if (q < 18) {
    x = a
    z = -b
    t = q - 16
  } else if (q < 29) return [a - (2 * a * (q - 18)) / 11, -b - r, Math.PI]
  else if (q < 30) {
    x = -a
    z = -b
    t = q - 27
  } else if (q < 35) return [-a - r, -b + (2 * b * (q - 30)) / 5, Math.PI * 1.5]
  else {
    x = -a
    z = b
    t = q - 32
  }
  t *= Math.PI / 2
  return [x + r * Math.sin(t), z + r * Math.cos(t), t]
}
export function samplePath(path, t) {
  const f = Math.min(1, Math.max(0, t)) * (path.length - 1),
    i = Math.floor(f)
  const a = square(path[i]),
    b = square(path[i + 1] || path[i]),
    u = f - i
  const edge = (Math.max(a.start, b.start) + Math.min(a.end, b.end)) / 2
  const q = u < 0.5 ? a.q + (edge - a.q) * 2 * u : edge + (b.q - edge) * (2 * u - 1)
  return { q, lane: a.lane + (b.lane - a.lane) * u }
}
export function jump(q) {
  const t = (q + 36) % 36
  let h = 0
  for (const f of fences.keys()) h = Math.max(h, 0.43 * (1 - ((t - f - 0.5) / 0.92) ** 2))
  return h
}
