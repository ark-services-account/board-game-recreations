import board from './board.json' with { type: 'json' }

// Scene units, west to east. Street bends are also the centres of playable spaces.
const centres = {
  paddington: [-8.46, -5.78],
  marylebone: [-5.21, -5.94],
  euston: [-1.78, -5.65],
  kingscross: [1.47, -6.03],
  nottinghill: [-8.95, -2.68],
  mayfair: [-5.01, -2.37],
  soho: [-1.29, -2.73],
  holborn: [1.76, -2.08],
  stpauls: [4.78, -2.47],
  tower: [8.44, -2.66],
  kensington: [-8.32, 1.02],
  victoria: [-5.32, 0.59],
  westminster: [-1.65, 1.12],
  bank: [5.14, 0.51],
  chelsea: [-8.79, 4.29],
  battersea: [-4.86, 5.84],
  waterloo: [-1.73, 5.67],
  southbank: [1.34, 5.98],
  borough: [5.03, 5.52],
  bermondsey: [8.74, 5.84],
}
const turns = {
  e01: [
    [-7.46, -5.33],
    [-6.30, -5.38],
  ],
  e02: [
    [-4.24, -6.23],
    [-3.03, -6.15],
  ],
  e03: [
    [-0.79, -5.46],
    [0.32, -5.5],
  ],
  e04: [
    [-8.81, -4.79],
    [-9.01, -3.77],
  ],
  e05: [
    [-4.9, -4.76],
    [-4.77, -3.58],
  ],
  e06: [
    [-1.65, -4.59],
    [-1.57, -3.61],
  ],
  e07: [
    [1.72, -4.75],
    [1.45, -3.39],
  ],
  e08: [
    [-7.88, -2.28],
    [-6.89, -2.13],
    [-5.95, -2.17],
  ],
  e09: [
    [-3.98, -2.97],
    [-2.54, -3.12],
  ],
  e10: [
    [-0.32, -2.1],
    [0.76, -2.01],
  ],
  e11: [
    [2.77, -2.26],
    [3.79, -2.35],
  ],
  e12: [
    [5.89, -2.79],
    [7.2, -2.86],
  ],
  e13: [
    [-9.14, -1.48],
    [-8.86, -0.15],
  ],
  e14: [
    [-5.25, -1.41],
    [-5.25, -0.39],
  ],
  e15: [
    [-1.31, -1.46],
    [-1.57, -0.19],
  ],
  e16: [
    [4.89, -1.44],
    [4.98, -0.45],
  ],
  e17: [
    [7.55, -2.01],
    [6.56, -1.49],
    [5.85, -0.58],
  ],
  e18: [
    [-7.29, 1.04],
    [-6.29, 0.95],
  ],
  e19: [
    [-4.1, 0.88],
    [-2.84, 1.02],
  ],
  e20: [
    [-8.72, 2.06],
    [-8.95, 3.14],
  ],
  e21: [
    [-7.83, 4.33],
    [-6.81, 4.64],
    [-5.92, 5.31],
  ],
  e22: [
    [-5.49, 1.67],
    [-5.91, 2.78],
    [-5.82, 3.87],
    [-5.12, 4.82],
  ],
  e23: [
    [-1.83, 2.28],
    [-2.48, 3.43],
    [-2.36, 4.55],
  ],
  e24: [
    [1.68, -0.95],
    [1.92, 0.21],
    [1.85, 1.36],
    [2.09, 2.5],
    [1.99, 3.64],
    [1.64, 4.84],
  ],
  e25: [
    [5.32, 1.51],
    [5.68, 2.51],
    [5.63, 3.52],
    [5.31, 4.54],
  ],
  e26: [
    [8.64, -1.55],
    [8.91, -0.49],
    [8.81, 0.59],
    [8.4, 1.59],
    [8.25, 2.62],
    [8.25, 3.67],
    [8.25, 4.72],
  ],
  e27: [
    [-3.83, 5.29],
    [-2.78, 5.25],
  ],
  e28: [
    [-0.79, 5.99],
    [0.27, 6.06],
  ],
  e29: [
    [2.52, 6.09],
    [3.85, 5.98],
  ],
  e30: [
    [6.28, 5.7],
    [7.55, 6.01],
  ],
}
export const squares = Object.fromEntries(
  board.nodes.map((n) => [n.id, { at: centres[n.id], label: n.label }]),
)
const links = new Map()
function link(from, to, edge, toward) {
  if (!links.has(from)) links.set(from, [])
  links.get(from).push({ to, edge, toward })
}
export const streets = board.edges.map((edge) => {
  const ids = [
    edge.a,
    ...turns[edge.id].map((at, i) => {
      const id = edge.id + '-' + i
      squares[id] = {
        at,
        label:
          board.nodes.find((n) => n.id === edge.a).label +
          ' – ' +
          board.nodes.find((n) => n.id === edge.b).label,
        road: edge.id,
      }
      return id
    }),
    edge.b,
  ]
  for (let i = 1; i < ids.length; i++) {
    link(ids[i - 1], ids[i], edge, edge.b)
    link(ids[i], ids[i - 1], edge, edge.a)
  }
  return { ...edge, ids }
})
export function itinerary(from, to, effect = 'none') {
  const queue = [{ node: from, via: [], cost: 0 }],
    visited = new Set()
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost)
    const here = queue.shift()
    if (here.node === to) return here
    if (visited.has(here.node)) continue
    visited.add(here.node)
    for (const { to: next, edge } of links.get(here.node)) {
      if (visited.has(next)) continue
      const extra =
        effect === 'extra_' + next || (effect === 'extra_bridges' && edge.bridge && !squares[here.node].road)
      const cost = 1 + Number(extra)
      queue.push({ node: next, via: [...here.via, { id: next, cost }], cost: here.cost + cost })
    }
  }
}

// A roll is at most six squares. Enumerate every forward branch, including
// distinct paths that arrive at the same square via different junctions.
export function drives(from, die, target) {
  const result = []
  function visit(node, via, directions) {
    if (via.length === die || node === target) {
      result.push({
        id: via.join('.'),
        via,
        directions,
        to: node,
        remaining: target ? itinerary(node, target).cost : null,
      })
      return
    }
    for (const { to, toward } of links.get(node)) {
      if (to === from || via.includes(to)) continue
      visit(to, [...via, to], directions.at(-1) === toward ? directions : [...directions, toward])
    }
  }
  visit(from, [], [])
  return result.sort((a, b) => a.remaining - b.remaining || a.via.length - b.via.length)
}
