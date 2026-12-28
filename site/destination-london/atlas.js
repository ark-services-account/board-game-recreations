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
  const water = 'M365 454 C379 401 334 298 400 268 S524 274 730 269'
  let art = `<defs>
 <radialGradient id="ivory"><stop stop-color="#fffef7"/><stop offset="1" stop-color="#f8e8d8"/></radialGradient>
 <radialGradient id="park"><stop stop-color="#c0df6a"/><stop offset=".6" stop-color="#82ba54"/><stop offset="1" stop-color="#277348"/></radialGradient>
 <radialGradient id="sun"><stop stop-color="#fffcd1"/><stop offset=".55" stop-color="#ffdf5c"/><stop offset="1" stop-color="#e8982e"/></radialGradient>
 <linearGradient id="blue" x2=".8" y2=".7"><stop stop-color="#377ab6"/><stop offset=".42" stop-color="#e0f6ff"/><stop offset=".78" stop-color="#91cde8"/><stop offset="1" stop-color="#7082bd"/></linearGradient>
 <linearGradient id="west" x2="1" y2=".8"><stop stop-color="#f7c5d9"/><stop offset=".65" stop-color="#cc4f8b"/><stop offset="1" stop-color="#ae3475"/></linearGradient>
 <linearGradient id="leaf" x2=".48" y2="1"><stop stop-color="#69a132"/><stop offset="1" stop-color="#155b3a"/></linearGradient>
 <pattern id="paper" width="91" height="46" patternUnits="userSpaceOnUse" patternTransform="rotate(-21)">
 <path stroke="#ffffff" stroke-opacity=".12" stroke-width="1.35" d="M0 1L86 4M20 11L79 8M36 16L90 13M0 23L70 24M20 31L91 28M10 36L73 33M4 44L90 42"/>
 </pattern>
 </defs>
 <rect x="49" y="6" width="672" height="436" fill="url(#ivory)"/>
 <path fill="url(#park)" d="M52 12H180L100 119L57 165ZM98 118L169 121L183 206L98 242Z"/>
 <path fill="#b0d668" d="M177 122L297 64L348 133L178 204Z"/>
 <path fill="url(#sun)" d="M297 64L404 42L484 139H344Z"/>
 <path fill="url(#blue)" d="M404 43L522 37L555 82L552 166L481 138Z"/>
 <path fill="url(#park)" d="M552 84L598 47L647 64L657 102L617 146L612 201L552 167Z"/>
 <path fill="#f8d968" d="M611 196L655 86L711 65V166L675 203Z"/>
 <path fill="url(#west)" d="M182 205L289 149L283 199L217 244Z"/>
 <path fill="#ffe58b" d="M218 240L287 191L290 146L417 136L485 141L479 181L377 191L333 219L260 284Z"/>
 <path fill="#276c49" d="M479 178L488 141L552 164L588 192L565 230L473 227ZM97 323L262 281L333 216L364 249L331 379L279 378L254 339L155 399Z"/>
 <path fill="url(#park)" d="M106 330L257 286L331 222L358 250L328 377L276 361L232 333L151 378ZM601 304L675 297L643 374L575 392Z"/>
 <path fill="#f9df76" d="M532 303L601 303L577 394L528 392ZM697 266L721 277V438H641Z"/>
 <path fill="#87b850" d="M469 295L530 304L530 389L478 388ZM65 366L87 309L170 429L68 438Z"/>
 <path fill="#fff" opacity=".84" d="M105 186L159 130L176 172L101 211ZM182 169L308 87L322 113L189 183ZM483 178L521 153L568 195L522 221ZM107 293L125 282L141 293L112 305Z"/>
 <path fill="none" stroke="#ffffec" stroke-width="3" opacity=".7" d="M105 113L154 166L95 211M182 127L122 166L163 218M269 344L342 267M567 89L635 132M579 380L646 321M91 73L189 15M162 113L281 16"/>
 <path fill="#81c9e7" stroke="#dff7fd" stroke-width="2" d="M119 179q17 5 27 -15t11 13q-16 21 -38 2M263 318q14 -14 28 -5t22 -8q-1 29 -50 13"/>
 <path fill="url(#park)" d="M130 336L214 315L153 387ZM156 288L241 236L261 285L161 310ZM180 148L265 91L333 123L222 137Z"/>
 <path fill="#87bfe9" stroke="#e4f4f1" stroke-width="1.7" d="M145 347Q146 338 175 335T157 362Q147 364 145 347"/>
 <rect x="49" y="6" width="672" height="436" fill="url(#paper)"/>
 <g fill="none">`
  for (const [w, col] of [
    [62, '#2e4a6d'],
    [60, '#e8e0cf'],
    [56, '#467fb9'],
    [50, '#65aedf'],
    [40, '#95ccef'],
    [31, '#bbdffb'],
    [20, '#dcf5ff'],
  ])
    art += `<path d="${water}" stroke="${col}" stroke-width="${w}"/>`
  for (let i = 0; i < 56; i++) {
    const n = Math.sin(i * 55) * 25
    art += `<path d="${water}" transform="translate(${fmt(n)} ${fmt(-n)})" opacity=".47" stroke="${i % 4 ? '#ffffff' : '#2276bd'}" stroke-width="${0.45 + (i % 3) * 0.42}" stroke-dasharray="${3 + (i % 9)} ${9 + (i % 7)} ${15 + (i % 21)} 32" stroke-dashoffset="${i * 19}"/>`
  }
  art += '</g>'
  // Stone embankments frame the riverside buildings. Leave a channel for the boats.
  art += `<path fill="#efe0cd" stroke="#877e76" stroke-width="1.4" d="M376 305L405 303L406 355L384 371L356 366L351 339L371 337Z M409 311L414 266L435 255L456 269L451 311Z M477 306L478 265L513 256L531 273L531 304Z"/>
 <path fill="none" stroke="#fffdf0" stroke-width="2.1" d="M409 306L416 268L435 258L453 270L449 309M480 306V267L513 259L529 274V302M380 308L402 308L402 357"/>`
  for (let i = 0; i < 27; i++)
    art += roadBadge(387, 97, (i * 360) / 27, '<path d="M0 0L35 -3L32 0Z" fill="#fffce3" opacity=".52"/>')
  // Small clusters of foliage and the white highlights of the printed borders.
  for (const [x, y, n] of [
    [81, 107, 18],
    [139, 195, 12],
    [152, 153, 11],
    [105, 164, 8],
    [308, 353, 19],
    [195, 317, 9],
    [316, 280, 9],
    [578, 77, 11],
    [615, 104, 21],
    [591, 155, 14],
    [409, 432, 20],
    [540, 429, 27],
    [507, 423, 13],
    [274, 431, 23],
    [694, 393, 11],
    [88, 30, 19],
    [84, 311, 9],
    [693, 78, 11],
    [339, 18, 16],
    [561, 18, 27],
    [97, 388, 16],
    [612, 363, 14],
    [235, 429, 13],
    [112, 18, 12],
    [696, 41, 14],
    [538, 206, 12],
  ]) {
    for (let i = 0; i < n; i++) {
      const u = fmt(x + Math.sin(i * 7) * Math.sqrt(i) * 4.6),
        v = fmt(y + Math.cos(i * 7) * Math.sqrt(i) * 2.7)
      art +=
        circle(u, v, 3 + (i % 4), 'url(#leaf)') +
        circle(u - 1.8, v - 2, 1 + (i % 2), i % 3 ? '#679b48' : '#a8c67c')
    }
  }
  for (const [x, y, a] of [
    [360, 313, 83],
    [573, 269, 5],
  ])
    art += roadBadge(
      x,
      y,
      a,
      `<path d="M-13 -4h16Q10 -5 14 0Q10 5 3 4h-16Z" fill="${paper}" stroke="${ink}" stroke-width=".7"/><rect x="-10" y="-3" width="16" height="6" rx="1" fill="${red}"/><path stroke="white" stroke-width="1.5" d="M-7 -2v4m4 -4v4m4 -4v4"/>`,
    )
  art += `<g stroke="#ae1d35" stroke-width="2.7" paint-order="stroke">${label(410, 160, 'LONDON!', 15.4, '#fffbe2', -2)}</g>`
  return art
}
const plaques = {
  r0_1: 'BAKER ST',
  r2_2: 'MARYLEBONE RD',
  r3_1: 'PARK RD',
  r5_2: 'EUSTON RD',
  r6_2: 'GOWER ST',
  r7_3: 'PENTONVILLE RD',
  r9_3: 'CITY RD',
  r14_4: 'TOWER HILL',
  r23_2: 'OXFORD ST',
  r24_2: 'REGENT ST',
  r26_2: 'BAYSWATER RD',
  r28_3: 'PARK LANE',
  r31_3: 'PICCADILLY',
  r33_3: 'BROMPTON RD',
  r35_2: 'THE MALL',
  r36_4: 'BIRDCAGE WALK',
  r39_4: 'VICTORIA ST',
  r42_4: 'SHAFTESBURY AVE',
  r44_2: 'STRAND',
  r45_3: 'WHITEHALL',
  r46_2: 'WATERLOO BR',
  r54_2: 'BOROUGH RD',
  r57_3: 'TOOLEY ST',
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
    if (plaques[from] && !board.blue.includes(from) && !one) {
      const a = angle > 90 ? angle - 180 : angle < -90 ? angle + 180 : angle
      arrows += roadBadge(
        ...xy(board.squares[from]),
        a,
        '<rect x="-8.8" y="-2.6" width="17.6" height="5.2" rx="2.6" fill="#fffdf2" stroke="#22354c" stroke-width=".48"/>' +
          label(0, 0, plaques[from], Math.min(2.85, 26 / plaques[from].length)),
      )
    } else if (one && !start && !board.squares[from].building)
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
      `<path fill="${ink}" stroke="${paper}" stroke-width="1.3" d="M-31 -5Q0 -12 31 -5V7Q0 2 -31 7Z"/>${label(0, -0.7, 'DESTINATION', 7.6, 'white')}`,
    )
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${672 * scale}" height="${436 * scale}" viewBox="49 6 672 436">
 ${land()}
 <g fill="none" stroke-linecap="round" stroke-linejoin="round">
 ${[
   [25, paper],
   [22.5, ink],
   [20.2, '#b9c8ce'],
   [18.8, '#8e9aaf'],
 ]
   .map(([w, color]) => `<path stroke="${color}" stroke-width="${w}" d="${path}"/>`)
   .join('')}
 <path d="${path}" stroke="#fffde9" stroke-width="1.15" stroke-dasharray="4 4"/>
 <g stroke="#43536b" stroke-width=".92" stroke-linecap="round">${cuts}</g></g>
 ${arrows}${marks}
 <rect x="51" y="8" width="668" height="432" fill="none" stroke="#b6292f" stroke-width="5"/>
 <rect x="54" y="11" width="662" height="426" fill="none" stroke="#dbac5c" stroke-width="1.35"/></svg>`
}
