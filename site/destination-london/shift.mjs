import { squares, streets } from './streets.mjs'
import jobs from './jobs.json' with { type: 'json' }

const home = 'paddington'
const garages = ['tower', 'victoria']
const oneWay = ['e02', 'e07', 'e13', 'e16', 'e21', 'e29']
const signals = [
  'e01-1',
  'e04-0',
  'e05-1',
  'e06-0',
  'e08-1',
  'e09-0',
  'e10-1',
  'e11-0',
  'e12-1',
  'e14-1',
  'e15-0',
  'e17-1',
  'e18-0',
  'e19-1',
  'e20-0',
  'e22-2',
  'e23-2',
  'e24-1',
  'e24-4',
  'e25-1',
  'e26-2',
  'e26-6',
  'e27-1',
  'e28-0',
  'e30-1',
  'quay-1',
]
const extra = {}
function spur(id, a, b, label, points) {
  const ids = points.map((at, i) => {
    const key = id + '-' + i
    extra[key] = { at, label, road: id }
    return key
  })
  return { id, a, b, ids: [a, ...ids, b] }
}
const additions = [
  spur('quay', 'westminster', 'e24-1', 'Victoria Embankment', [
    [-0.51, 0.91],
    [0.68, 0.52],
  ]),
  spur('wharf', 'e24-1', 'bank', 'Blackfriars Quay', [
    [2.94, 0.53],
    [4.03, 0.72],
  ]),
]
const traffic = [
  ['Theatre rush', 'Your passengers tip £25.', 25],
  ['Lost umbrella', 'A grateful owner gives you £15.', 15],
  ['Green wave', 'Take another turn.', 0, 'extra'],
  ['Depot voucher', 'Get two free fuel vouchers.', 0, 'fuel'],
  ['Flat tyre', 'Pay £20 for a repair.', -20],
  ['Bus lane', 'Pay a £30 fine.', -30],
  ['Bridge works', 'Pay a £10 diversion charge.', -10],
  ['Cab wash', 'Pay £15 for a clean cab.', -15],
].map(([name, text, cash, effect], i) => ({ id: 'T' + i, name, text, cash, effect }))
const tickets = Object.fromEntries(jobs.map((j) => [j.id, { ...j, amount: j.credits * 5 }]))
export const shiftBoard = { home, garages, oneWay, signals, extra, additions, traffic, tickets }
const points = { ...squares, ...extra }
const links = Object.fromEntries(Object.keys(points).map((id) => [id, []]))
for (const { id, ids, a, b } of [...streets, ...additions]) {
  for (let i = 1; i < ids.length; i++) {
    links[ids[i - 1]].push([ids[i], b])
    if (!oneWay.includes(id)) links[ids[i]].push([ids[i - 1], a])
  }
}
// Breadth first search on the directed street graph. Costs are measured in pips.
const distances = {}
for (const start of Object.keys(points)) {
  const row = (distances[start] = { [start]: 0 })
  const queue = [start]
  for (const id of queue)
    for (const [next] of links[id]) {
      if (row[next] !== undefined) continue
      row[next] = row[id] + 1
      queue.push(next)
    }
}
export function handInfo(p) {
  return Object.fromEntries(p.hand.map((id) => [id, distances[p.node][tickets[id].dropoff]]))
}
export function startShift(g, pile, events) {
  const count = g.players.length
  Object.assign(g, {
    phase: 'travel',
    round: 1,
    actor: 0,
    order: g.players.map((_, i) => i),
    roll: null,
    market: [],
    past: [],
    done: [],
    log: ['The shift starts at Paddington.'],
    paused: false,
    events,
    pile: pile.slice(0, count * 8),
  })
  for (const p of g.players) {
    Object.assign(p, { node: home, score: 300, fuel: 3, hand: g.pile.splice(0, 3), stamped: [] })
  }
}
export function plans(g) {
  if (!g.roll) return []
  const p = g.players[g.actor],
    result = []
  const goals = p.hand.length ? p.hand.map((id) => tickets[id].dropoff) : [home]
  function visit(node, via, directions) {
    const arrived = via.length && p.hand.length && goals.includes(node)
    if (arrived || via.length === g.roll.die) {
      const remaining = Math.min(...goals.map((goal) => distances[node][goal]))
      const service = via.some((id) => garages.includes(id))
      const stamps = p.hand.filter((id) => !p.stamped.includes(id) && via.includes(tickets[id].pickup)).length
      result.push({
        id: via.join('.'),
        via,
        directions,
        to: node,
        remaining,
        service,
        stamps,
        goal: goals.find((goal) => distances[node][goal] === remaining),
        signal: signals.includes(node),
      })
      return
    }
    for (const [next, toward] of links[node]) {
      if (next === p.node || via.includes(next)) continue
      visit(next, [...via, next], directions.at(-1) === toward ? directions : [...directions, toward])
    }
  }
  visit(p.node, [], [])
  return result.sort(
    (a, b) => a.remaining - b.remaining || b.stamps - a.stamps || a.via.length - b.via.length,
  )
}
export function advanceShift(g, extra = false) {
  g.roll = null
  if (extra) {
    g.log.push(g.players[g.actor].name + ' rolls again.')
    return
  }
  g.actor = (g.actor + 1) % g.players.length
  if (!g.actor) g.round++
}
export function driveShift(g, p, id, note) {
  const plan = plans(g).find((o) => o.id === id)
  const ride = (g.ride = { ...g.roll, from: p.node, steps: plan.via, to: plan.to, receipts: [] })
  let extra = g.roll.die === 6
  const receipt = (text) => {
    ride.receipts.push(text)
    note(text)
  }
  for (const node of plan.via) {
    if (garages.includes(node) && p.fuel < 5) {
      const cost = 5 * (5 - p.fuel)
      p.score -= cost
      p.fuel = 5
      receipt('refuelled at ' + points[node].label + ' · −£' + cost)
    }
    for (const card of p.hand) {
      if (tickets[card].pickup === node && !p.stamped.includes(card)) {
        p.stamped.push(card)
        note('earned a via stamp')
      }
    }
  }
  p.node = plan.to
  if (!p.hand.length && p.node === home) {
    p.score += 250
    receipt('returned to the rank · +£250')
    g.roll = null
    g.actor = -1
    g.phase = 'results'
    const best = Math.max(...g.players.map((o) => o.score))
    g.winners = g.order.filter((i) => g.players[i].score === best)
    return
  }
  const paid = p.hand.filter((card) => tickets[card].dropoff === p.node)
  if (paid.length) {
    if (!p.fuel) {
      p.score -= 50
      receipt('used roadside fuel · −£50')
    } else p.fuel--
    for (const card of paid) {
      const tip = p.stamped.includes(card) ? 25 : 0
      const fare = tickets[card].amount + tip
      p.score += fare
      p.completed++
      p.delivered.push(card)
      p.payments ??= {}
      p.payments[card] = fare
      g.done.push(card)
      p.hand.splice(p.hand.indexOf(card), 1)
      p.stamped = p.stamped.filter((k) => k !== card)
      if (g.pile.length) p.hand.push(g.pile.pop())
      receipt('collected £' + fare + ' at ' + points[p.node].label + (tip ? ' including £25 via tip' : ''))
    }
    ride.delivered = true
    ride.job = paid[0]
  } else note('stopped at ' + points[p.node].label)
  if (plan.signal) {
    if (g.condition) g.past.push(g.condition.id)
    if (!g.events.length)
      g.events = g.past
        .splice(0)
        .reverse()
        .map((id) => traffic.find((t) => t.id === id))
    const event = (g.condition = g.events.pop())
    ride.event = event
    p.score += event.cash
    if (event.effect === 'extra') extra = true
    if (event.effect === 'fuel') p.fuel = Math.min(5, p.fuel + 2)
    receipt('drew ' + event.name + ' · ' + event.text)
  }
  advanceShift(g, extra)
}
