// All print geometry uses the same survey coordinates as the cab centres.
export const xy = (square) => square.at.map((n, i) => n * 31.5 + (i ? 224 : 385))
const fmt = (n) => Number(n.toFixed(3))
const pair = (p) => p.map(fmt).join(' ')
export function segments(board) {
  const result = []
  for (const [ids, one] of board.roads) {
    const pts = ids.map((k) => xy(board.squares[k]))
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1],
        b = pts[i],
        prev = pts[i - 2] || a,
        next = pts[i + 1] || b
      const c = a.map((x, k) => x + (b[k] - prev[k]) / 6)
      const d = b.map((x, k) => x - (next[k] - a[k]) / 6)
      // Halfway along the cubic, with a normal perpendicular to the local tangent.
      const mid = a.map((x, k) => (x + 3 * c[k] + 3 * d[k] + b[k]) / 8)
      const [dx, dy] = a.map((x, k) => b[k] - x + d[k] - c[k])
      const angle = (Math.atan2(dy, dx) * 180) / Math.PI
      result.push({ from: ids[i - 1], to: ids[i], a, b, c, d, mid, angle, one, start: i === 1 })
    }
  }
  // Intersect adjacent dividers on the inside of acute bends. A divider
  // cannot extend into a neighbouring square at a multi-road junction.
  const ends = new Map()
  for (const seg of result) {
    const rad = (seg.angle * Math.PI) / 180
    seg.t = [Math.cos(rad), Math.sin(rad)]
    for (const id of [seg.from, seg.to]) {
      if (!ends.has(id)) ends.set(id, [])
      ends.get(id).push(seg)
    }
  }
  for (const seg of result) {
    const [tx, ty] = seg.t
    let lo = -9.5,
      hi = 9.5
    for (const id of [seg.from, seg.to])
      for (const other of ends.get(id)) {
        if (seg === other) continue
        const [ox, oy] = other.t
        const denom = tx * oy - ty * ox
        if (Math.abs(denom) < 0.00001) continue
        const y = ((other.mid[0] - seg.mid[0]) * ox + (other.mid[1] - seg.mid[1]) * oy) / denom
        const offset = (seg.mid[0] - other.mid[0] - y * ty) * -oy + (seg.mid[1] - other.mid[1] + y * tx) * ox
        if (Math.abs(offset) > 9.5) continue
        if (y < 0) lo = Math.max(lo, y)
        else hi = Math.min(hi, y)
      }
    seg.cut = [lo, hi]
  }
  return result
}
const ink = '#213656',
  paper = '#fff9e7',
  red = '#c92d38'
function label(x, y, name, size, fill = ink, angle = 0) {
  return `<text transform="translate(${x} ${y}) rotate(${angle})" y="${size * 0.35}" fill="${fill}" font-size="${size}" font-weight="900" font-family="Arial,sans-serif" text-anchor="middle">${name}</text>`
}
const circle = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`
const roadBadge = (x, y, angle, body) =>
  `<g transform="translate(${fmt(x)} ${fmt(y)}) rotate(${fmt(angle)})">${body}</g>`
function land() {
  let art = `<defs>
 <pattern id="blocks" width="46" height="33" patternUnits="userSpaceOnUse" patternTransform="rotate(-18)">
 <rect width="46" height="33" fill="#fff5db"/>
 <path d="M1 1h14v11H1zM17 1h28v11H17zM1 14h29v18H1zM32 14h13v18H32z" stroke="#e6cca1" stroke-width=".55" fill="#f6e3bf"/>
 <path d="M3 10V3h10M19 10V3h24M3 30V16h25M34 30V16h9" stroke="#fff1d5" stroke-width="1.8" fill="none"/>
 </pattern>
 <pattern id="ripples" width="21" height="8" patternUnits="userSpaceOnUse">
 <rect width="21" height="8" fill="#6fbcd4"/><path d="M1 1h6m6 3h5M3 6h1" stroke="#b7ebf1" stroke-width=".8" stroke-linecap="round"/>
 </pattern></defs>
 <rect x="49" y="6" width="672" height="436" fill="url(#blocks)"/>
 <path fill="#fce5a3" d="M188 207L293 65L402 43L486 142L478 183L334 220L261 284Z"/>
 <path fill="#efcfb3" d="M477 184L551 168L587 193L567 230L475 225Z M170 120L296 66L344 134L182 204Z"/>
 <path d="M354 448C408 365 295 282 412 256 S561 285 727 269" fill="none" stroke="#85795d" stroke-width="58"/>
 <path d="M354 448C408 365 295 282 412 256 S561 285 727 269" fill="none" stroke="#fff4d6" stroke-width="56"/>
 <path d="M354 448C408 365 295 282 412 256 S561 285 727 269" fill="none" stroke="url(#ripples)" stroke-width="50"/>
 <path fill="#b2ce87" stroke="#8db574" stroke-width="1.3" d="M92 118L169 121L187 206L97 236Z M121 330L261 284L333 219L363 248L329 380L279 380Q263 297 158 398Z M471 44L542 22L646 45L604 193L552 166Q575 84 471 44Z M67 21L184 22L174 60Q127 31 94 112L66 109Z M605 307L670 308Q659 397 577 392Z"/>
 <path fill="none" stroke="#e9ebbc" stroke-width="3.1" d="M113 115L152 160L95 211M179 125L126 166L163 217 M233 309L335 373M273 351L341 268M565 91L626 126M579 382L646 321"/>
 <path fill="#78bfc8" stroke="#ecf1ca" stroke-width="2" d="M128 181q17 5 20 -14t11 13q-12 24 -31 1M266 318q14 -14 28 -5t22 -8q-1 29 -50 13"/>
 `
  // Small tree groups around the parks, aligned to the printed map.
  for (const [x, y] of [
    [111, 151],
    [155, 188],
    [124, 212],
    [570, 64],
    [600, 116],
    [589, 148],
    [605, 89],
    [290, 338],
    [322, 284],
    [205, 339],
    [313, 361],
    [617, 362],
    [79, 37],
    [688, 412],
    [696, 65],
    [107, 410],
    [271, 418],
    [490, 410],
    [182, 32],
  ]) {
    for (let j = 0; j < 8; j++) {
      const u = fmt(x + Math.sin(j * 14) * 11),
        v = fmt(y + Math.cos(j * 4) * 8),
        r = 3 + (j % 3)
      art +=
        circle(u + 1, v + 1, r, '#478561') +
        circle(u, v, r, j % 2 ? '#75ad68' : '#639f58') +
        circle(u - 1, v - 1, 1.4, '#acd07a')
    }
  }
  for (const [x, y, angle] of [
    [375, 324, 80],
    [499, 259, 5],
    [643, 274, -4],
  ]) {
    art += roadBadge(
      x,
      y,
      angle,
      `<path d="M-13 -5h16Q10 -5 14 0Q10 5 3 5h-16Z" fill="${paper}" stroke="${ink}" stroke-width=".9"/><rect x="-10" y="-3" width="16" height="6" rx="1" fill="${red}"/><path stroke="white" stroke-width="1.5" d="M-7 -2v4m4 -4v4m4 -4v4"/>`,
    )
  }
  art += label(412, 160, 'LONDON!', 15, red, -2) + label(527, 276, 'THAMES', 6, '#1e6688', 6)
  return art
}
export function artwork(board, scale = 6, flat = false) {
  const edges = segments(board)
  let path = '',
    cuts = '',
    arrows = '',
    marks = ''
  for (const { a, b, c, d, start, mid, angle, one, from, cut } of edges) {
    path += (start ? 'M' + pair(a) : '') + 'C' + pair(c) + ' ' + pair(d) + ' ' + pair(b)
    cuts += roadBadge(...mid, angle, `<path d="M0 ${fmt(cut[0])}V${fmt(cut[1])}"/>`)
    if (one && !start && !board.squares[from].building)
      arrows += roadBadge(...a, angle, '<path d="M-6 -1H0V-4L6 0L0 4V1H-6Z" fill="#fffbed"/>')
  }
  for (const [id, s] of Object.entries(board.squares)) {
    const [x, y] = xy(s)
    const signal = () =>
      circle(0, 0, 8.7, '#ffcf40') +
      '<rect x="-3.6" y="-7.6" width="7.2" height="15.2" rx="3" fill="#142134"/>' +
      ['#ff4743', '#ffc127', '#4af89d'].map((col, i) => circle(0, 4.9 * (i - 1), 1.92, col)).join('')
    if (s.light && flat)
      marks += roadBadge(x - (s.building ? 5.5 : 0), y, 0, '<g transform="scale(.74)">' + signal() + '</g>')
    if (s.building && flat) {
      const number = Object.keys(board.tickets).indexOf('D' + id) + 1
      const dx = s.light ? 3.7 : 0
      marks += roadBadge(
        x + dx,
        y,
        0,
        '<g transform="scale(' +
          (s.light ? 0.79 : 1) +
          ')">' +
          circle(0, 0, 8.3, paper) +
          circle(0, 0, 7.3, red) +
          label(0, 0, String(number).padStart(2, '0'), 7.9, 'white') +
          '</g>',
      )
    } else if (board.blue.includes(id)) {
      marks += roadBadge(
        x,
        y,
        0,
        circle(0, 0, 8, paper) +
          circle(0, 0, 7, '#356aa1') +
          '<path d="M-4 5H2M-3 5V-5H1V5M-2 -2H0M1 0Q4 -1 3 2T5 3V-3L3 -5" fill="none" stroke="white" stroke-width="1.1"/>',
      )
    }
  }
  if (flat)
    for (const [id, name, color] of [
      ['rank', 'TAXI RANK', '#ffba41'],
      ['garage', 'GARAGE', '#96e3e0'],
    ]) {
      marks += roadBadge(
        ...xy(board.squares[id]),
        0,
        `<rect x="-18" y="-8.5" width="36" height="17" rx="8" fill="${color}" stroke="${ink}"/>${label(0, 0, name, 5.5)}`,
      )
    }
  for (const [x, y, a] of [
    [84, 71, -55],
    [675, 41, 38],
    [94, 400, 40],
    [673, 406, -37],
  ]) {
    marks += roadBadge(
      x,
      y,
      a,
      `<path fill="${ink}" stroke="${paper}" stroke-width="1.3" d="M-31 -5Q0 -12 31 -5V7Q0 2 -31 7Z"/>${label(0, -0.7, 'DESTINATION', 7, 'white')}`,
    )
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${672 * scale}" height="${436 * scale}" viewBox="49 6 672 436">
 ${land()}
 <g fill="none" stroke-linecap="round" stroke-linejoin="round">
 ${[
   [25, paper],
   [22.5, ink],
   [20.2, '#b9c8ce'],
   [18.8, '#71859d'],
 ]
   .map(([w, color]) => `<path stroke="${color}" stroke-width="${w}" d="${path}"/>`)
   .join('')}
 <path d="${path}" stroke="#fffde9" stroke-width="1.15" stroke-dasharray="4 4"/>
 <g stroke="#273e59" stroke-width="1.12" stroke-linecap="round">${cuts}</g></g>
 ${arrows}${marks}
 <rect x="51" y="8" width="668" height="432" fill="none" stroke="#b6292f" stroke-width="5"/>
 <rect x="54" y="11" width="662" height="426" fill="none" stroke="#dbac5c" stroke-width="1.35"/></svg>`
}
