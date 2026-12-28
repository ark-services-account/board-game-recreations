import data from './catalogue.js'
export { data }
export const shift = data.shiftBoard
Object.assign(data.squares, shift.extra, data.classic?.squares)
export const myGoals = (g) => {
  const hand = g?.shift && g.players[g.me]?.hand
  return hand ? (hand.length ? hand.map((id) => jobs[id].dropoff) : [g.classic ? 'rank' : shift.home]) : []
}
export function stopName(id) {
  if (id === shift.home) return 'Paddington · Rank'
  if (shift.garages.includes(id)) return label(id) + ' · Fuel'
  return label(id)
}
export const colours = ['#171a25', '#d93228', '#2964bd', '#a772e3', '#ffb91d', '#90bb36']
export const paints = ['Black', 'Red', 'Blue', 'Violet', 'Gold', 'Lime']
export const nodes = Object.fromEntries(data.nodes.map((n) => [n.id, n]))
export const jobs = Object.fromEntries(data.jobs.map((j) => [j.id, j]))
if (data.classic) {
  Object.assign(jobs, data.classic.tickets)
  Object.assign(shift.tickets, data.classic.tickets)
}
const ticketIds = Object.keys(data.classic?.tickets || {})
export const stopNumber = (id) => String(ticketIds.indexOf(id) + 1).padStart(2, '0')
export const label = (id) => data.squares[id].label
export const pos = (id) => data.squares[id].at
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const paths = {
  back: 'M20 12H4m7-7-7 7 7 7',
  right: 'M4 12H20m-7-7 7 7-7 7',
  close: 'M5 5l14 14M19 5 5 19',
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  people: 'M2 20v-2a6 5 0 0 1 12 0v2M8 11a4 4 0 1 0 0-8 4 4 0 1 0 0 8M16 4a3.5 3.5 0 0 1 0 7m1 3q5 1 5 6',
  person: 'M4 21v-2a8 6 0 0 1 16 0v2M12 10a4 4 0 1 0 0-8 4 4 0 1 0 0 8',
  key: 'M10 15a6 6 0 1 1 4-5L22 2m-4 4 3 3M15 9l3 3M6 17h.1',
  sound: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 4q7 8 0 16',
  mute: 'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',
  menu: 'M3 6h18M3 12h18M3 18h18',
  book: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  map: 'M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15m6 3V6',
  focus: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M8 12a4 4 0 1 1 8 0 4 4 0 1 1-8 0',
  layers: 'M2 9l10-6 10 6-10 6zM2 15l10 6 10-6',
  clock: 'M12 7v5l3 2M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0',
  pin: 'M12 22S4 15 4 10a8 8 0 0 1 16 0c0 5-8 12-8 12M9 10a3 3 0 1 1 6 0 3 3 0 1 1-6 0',
  copy: 'M4 16H2V3h13v2M8 9h13v13H8z',
  check: 'M4 12l5 5L20 6',
  share: 'M12 15V2M7 7l5-5 5 5M4 11v10h16V11',
  wallet: 'M4 7h15a2 2 0 0 1 2 2v10H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2l12-2v4m4 5h-6v3h6',
  dice: 'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3ZM8 8h.2M16 8h.2M12 12h.2M8 16h.2M16 16h.2',
  card: 'M3 5h18v14H3zM3 10h18m-14 5h4',
  up: 'M5 16l7-7 7 7',
  down: 'M5 9l7 7 7-7',
  rotate: 'M3 12a9 6 0 1 1 4 5M3 8v5h5M12 3v4m0 10v4',
  play: 'M6 4v16l13-8z',
  pause: 'M8 5v14m8-14v14',
  tune: 'M3 7h3m4 0h11M3 17h11m4 0h3M6 4h4v6H6zM14 14h4v6h-4z',
}
export const icon = (k) =>
  k ? '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + paths[k] + '"/></svg>' : ''
export function cityText(card, street) {
  return street && card.effect?.startsWith?.('extra_') ? 'One square per pip. No extra cost.' : card.text
}
export function flatMap(g, selected, via = []) {
  const ends = new Set(!g?.paused && g?.me === g?.actor ? g?.plans?.map((o) => o.to) : [])
  const coord = (id) => {
    const [x, z] = pos(id)
    return [500 + x * 47, 372 + z * 47]
  }
  function symbol(e, id, x, y) {
    if (shift.signals.includes(id))
      return (
        '<g pointer-events="none" transform="translate(' +
        x +
        ' ' +
        y +
        ')"><rect x="-10" y="-20" width="20" height="40" rx="7" fill="#10243a"/><circle cy="-12" r="5" fill="#ff5041"/><circle r="5" fill="#ffdf41"/><circle cy="12" r="5" fill="#53ee90"/></g>'
      )
    if (!shift.oneWay.includes(e.id)) return ''
    const [u, v] = coord(e.ids[e.ids.indexOf(id) + 1])
    return (
      '<path pointer-events="none" transform="translate(' +
      x +
      ' ' +
      y +
      ') rotate(' +
      (Math.atan2(v - y, u - x) * 180) / Math.PI +
      ')" d="M-13 0 H12 M2 -10 L12 0 2 10" stroke="#152744" stroke-width="5" fill="none"/>'
    )
  }
  const moves = g?.options.filter((o) => o.to) || []
  const route = g?.players[g.me]?.job
  const goal = selected || (route && jobs[route][g.players[g.me].onboard ? 'dropoff' : 'pickup'])
  return (
    '<svg viewBox="0 0 1000 750" aria-label="London street map" role="group"><rect x="2" y="2" width="996" height="746" rx="26" fill="#d9dfbf" stroke="#f1c170" stroke-width="5"/><path d="M0 615Q200 495 500 511T1000 515" stroke="#65b6bd" stroke-width="59" fill="none"/>' +
    (g?.shift ? [...data.streets, ...shift.additions] : data.streets)
      .map((e) => {
        const path = e.ids.map((id) => coord(id).join(',')).join(' ')
        return (
          '<polyline points="' +
          path +
          '" fill="none" stroke="#273546" stroke-linejoin="round" stroke-width="46"/>' +
          e.ids
            .slice(1, -1)
            .map((id) => {
              const [x, y] = coord(id)
              return (
                '<rect ' +
                (ends.has(id)
                  ? 'role="button" tabindex="0" aria-label="Preview route to ' +
                    label(id) +
                    '" data-ui="square:' +
                    id +
                    '" stroke="#036052" stroke-width="5" '
                  : '') +
                'x="' +
                (x - 18) +
                '" y="' +
                (y - 18) +
                '" width="36" height="36" rx="6" fill="' +
                (via.includes(id) ? '#fda816' : ends.has(id) ? '#56f5cd' : e.bridge ? '#f5c886' : '#fff8dc') +
                '"/>' +
                (g?.shift ? symbol(e, id, x, y) : '')
              )
            })
            .join('')
        )
      })
      .join('') +
    Object.entries(data.squares)
      .filter(([id, s]) => s.road)
      .map(([id]) => {
        const [x, y] = coord(id)
        return (g?.players || [])
          .filter((p) => p.node === id)
          .map(
            (p, i) =>
              '<circle cx="' +
              (x + i * 11) +
              '" cy="' +
              y +
              '" r="19" fill="' +
              colours[p.colour] +
              '" stroke="#123" stroke-width="3"/>',
          )
          .join('')
      })
      .join('') +
    data.nodes
      .map((n) => {
        const [x, y] = coord(n.id),
          cars = g?.players.filter((p) => p.node === n.id) || [],
          move = moves.find((m) => m.to === n.id)
        return (
          '<g data-stop="' +
          n.id +
          '" tabindex="0" role="button" aria-label="' +
          n.label +
          '" transform="translate(' +
          x +
          ' ' +
          y +
          ')"><circle r="32" fill="' +
          (move || via.includes(n.id)
            ? '#ffbe39'
            : ends.has(n.id)
              ? '#56f5cd'
              : goal === n.id || myGoals(g).includes(n.id)
                ? '#f26a43'
                : '#123e41') +
          '" stroke="#fff" stroke-width="4"/><rect x="-73" y="32" width="146" height="34" rx="9" fill="#fff9e5"/><text y="56">' +
          (g?.shift
            ? shift.garages.includes(n.id)
              ? n.label + ' ⛽'
              : n.id === shift.home
                ? 'Taxi rank'
                : n.label
            : n.label) +
          '</text>' +
          (move ? '<text y="8">' + move.cost + '</text>' : '') +
          cars
            .map(
              (p, i) =>
                '<g transform="translate(' +
                (i - (cars.length - 1) / 2) * 23 +
                ' -20)"><circle r="18" stroke="#123e41" stroke-width="3" fill="' +
                colours[p.colour] +
                '"/><text y="8" fill="white">' +
                (p.colour + 1) +
                '</text></g>',
            )
            .join('') +
          '</g>'
        )
      })
      .join('') +
    '</svg>'
  )
}
