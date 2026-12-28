import {
  classic,
  startClassic,
  classicOptions,
  classicPlay,
  classicPlans,
  classicBot,
  skipClassic,
} from './classic.mjs'
import { createHmac } from 'node:crypto'
import board from './board.json' with { type: 'json' }
import jobs from './jobs.json' with { type: 'json' }
import conditions from './city_conditions.json' with { type: 'json' }

import { squares, streets, itinerary, drives } from './streets.mjs'
import { shiftBoard, startShift, plans, driveShift, advanceShift } from './shift.mjs'
const landmarks = {
  paddington: { name: 'Paddington terraces', at: [-7.32, -4.23] },
  marylebone: { name: 'Marylebone mews', at: [-6.35, -4.23] },
  euston: { name: 'Euston terraces', at: [-3.2, -4.23] },
  kingscross: { name: 'Station arches', at: [3.36, -5.86] },
  nottinghill: { name: 'Notting Hill houses', at: [-7.3, -0.88] },
  mayfair: { name: 'Mayfair townhouses', at: [-5.9, -0.88] },
  soho: { name: 'Soho shops', at: [0, -0.88] },
  holborn: { name: 'Holborn terraces', at: [0.71, -0.88] },
  stpauls: { name: 'St Paul’s Cathedral', at: [3.28, -3.97] },
  tower: { name: 'Tower Bridge', at: [8.25, 3.25] },
  kensington: { name: 'Kensington shops', at: [-6.6, -0.88] },
  victoria: { name: 'Victoria market', at: [-4.08, 1.85] },
  westminster: { name: 'Elizabeth Tower & Parliament', at: [-3.35, -0.48] },
  bank: { name: 'City towers', at: [3.43, -1.31] },
  battersea: { name: 'Battersea Power Station', at: [-7.4, 5.99] },
  waterloo: { name: 'Waterloo market', at: [-0.08, 4.5] },
  southbank: { name: 'London Eye', at: [0.07, 2.18] },
  borough: { name: 'Borough Market', at: [3.32, 4.23] },
  bermondsey: { name: 'Riverside shops', at: [6.58, 4.64] },
  chelsea: { name: 'Chelsea shops', at: [-9.55, 1.91] },
}
export const catalogue = { classic, ...board, jobs, conditions, squares, streets, landmarks, shiftBoard }
export const stops = Object.fromEntries(board.nodes.map((n) => [n.id, n.label]))
export const fares = Object.fromEntries(jobs.map((j) => [j.id, j]))
export function check(ok, message = 'That action is unavailable.') {
  if (!ok) throw Object.assign(Error(message), { status: 400 })
}
export function driver(name, colour) {
  return { name, colour, credits: 0, completed: 0, score: 0, job: null, onboard: false, ready: false }
}
function shuffle(cards, seed, stream) {
  const deck = [...cards]
  for (let i = deck.length - 1; i > 0; i--) {
    const sample = createHmac('sha256', String(seed))
      .update(stream + '/' + i)
      .digest()
      .readUInt32BE()
    const j = Math.floor((sample / 2 ** 32) * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}
export function begin(g, seed) {
  check(g.phase === 'lobby' && g.players.length >= 2 && g.players.length <= 6, 'You need two to six drivers.')
  if (g.street) {
    g.diceSeed = seed
    g.rolls = 0
    for (const p of g.players) p.delivered = []
  }
  if (g.classic) return startClassic(g, shuffle)
  const pile = shuffle(
    jobs.map((j) => j.id),
    seed,
    'jobs',
  )
  if (g.shift) return startShift(g, pile, shuffle(shiftBoard.traffic, seed, 'signals'))
  Object.assign(g, {
    pile,
    events: shuffle(conditions, seed, 'city'),
    round: 0,
    market: pile.splice(0, g.players.length + 1),
    log: [],
    done: [],
    past: [],
    paused: false,
  })
  g.players.forEach((p, i) => (p.node = board.start_nodes[i]))
  nextRound(g)
}
export function rank(players) {
  return players
    .map((_, i) => i)
    .sort(
      (a, b) =>
        Number(!!players[a].out) - Number(!!players[b].out) ||
        players[b].score - players[a].score ||
        players[b].completed - players[a].completed,
    )
}
function nextRound(g) {
  if (g.round === 8) {
    g.phase = 'results'
    g.actor = -1
    const best = g.players[rank(g.players)[0]]
    g.winners = rank(g.players).filter(
      (i) => g.players[i].score === best.score && g.players[i].completed === best.completed,
    )
    return
  }
  if (g.condition) g.past.push(g.condition.id)
  g.round++
  g.condition = g.events.pop()
  g.log.push('Round ' + g.round + ' · ' + g.condition.name)
  g.order = g.players.map((_, i) => (i + g.round - 1) % g.players.length)
  g.phase = 'dispatch'
  g.actor = -1
  advance(g)
}
function advance(g) {
  if (g.street) g.roll = null
  g.ap = 0
  const remaining = g.order.slice(g.order.indexOf(g.actor) + 1)
  if (g.phase === 'dispatch') {
    const seat = remaining.find((i) => !g.players[i].job)
    if (seat !== undefined) {
      g.actor = seat
      return
    }
    g.phase = 'travel'
    g.actor = g.order[0]
  } else if (remaining.length) g.actor = remaining[0]
  else return nextRound(g)
  if (!g.street) g.ap = 4
}
export function routes(node, condition) {
  return board.edges
    .filter((e) => e.a === node || e.b === node)
    .map((e) => {
      const to = e.a === node ? e.b : e.a
      const extra = condition.effect === 'extra_' + to || (e.bridge && condition.effect === 'extra_bridges')
      return { to, cost: e.cost + Number(extra), bridge: e.bridge }
    })
}
export function options(g) {
  if (g.paused || !['dispatch', 'travel'].includes(g.phase)) return []
  if (g.classic) return classicOptions(g)
  if (g.phase === 'dispatch')
    return [...g.market.map((id) => ({ action: 'reserve', id })), { action: 'pass' }]
  const p = g.players[g.actor],
    job = fares[p.job]
  if (g.street)
    return g.roll ? streetPlans(g).map((plan) => ({ action: 'drive', id: plan.id })) : [{ action: 'roll' }]
  const list = routes(p.node, g.condition)
    .filter((e) => e.cost <= g.ap)
    .map((e) => ({ action: 'move', ...e }))
  if (job && p.node === job[p.onboard ? 'dropoff' : 'pickup'])
    list.push({ action: p.onboard ? 'dropoff' : 'pickup' })
  list.push({ action: 'end' })
  return list
}
export function play(g, seat, input) {
  check(!g.paused, 'The game is paused.')
  check(['dispatch', 'travel'].includes(g.phase) && seat === g.actor, 'Wait for your turn.')
  const cmd = options(g).find(
    (o) => o.action === input.action && (!o.to || o.to === input.to) && (!o.id || o.id === input.id),
  )
  check(
    cmd,
    {
      roll: g.roll ? 'Already rolled. Choose a route.' : 'Roll on your travel turn.',
      drive: g.roll ? 'Choose one of the highlighted routes.' : 'Roll before choosing your route.',
      move: 'Choose a connected stop within your remaining actions.',
      reserve: 'Reserve one face-up job during dispatch.',
      pickup: 'Drive to your pickup first.',
      dropoff: 'Take your passenger to the destination first.',
      pass: 'You can only pass during dispatch.',
      end: 'You can only end a travel turn.',
    }[input.action] || 'Unknown action.',
  )
  const p = g.players[seat]
  if (g.classic) return classicPlay(g, cmd)
  const note = (text) => g.log.push(p.name + ' ' + text)
  switch (cmd.action) {
    case 'reserve': {
      const i = g.market.indexOf(cmd.id)
      p.job = cmd.id
      if (g.pile.length) g.market[i] = g.pile.pop()
      else g.market.splice(i, 1)
      note('reserved ' + stops[fares[p.job].pickup] + ' → ' + stops[fares[p.job].dropoff])
      return advance(g)
    }
    case 'pass':
      note('passed dispatch')
      return advance(g)
    case 'end':
      note('ended the turn')
      return advance(g)
    case 'roll':
      check(
        input.to === undefined && input.id === undefined,
        'Refresh this page to roll first, then choose a route.',
      )
      return roll(g, note)
    case 'drive':
      return g.shift ? driveShift(g, p, cmd.id, note) : drive(g, p, cmd.id, note)
    case 'move':
      p.node = cmd.to
      note('drove to ' + stops[p.node] + ' · ' + cmd.cost + ' AP')
      break
    case 'pickup':
      p.onboard = true
      note('picked up at ' + stops[p.node])
      break
    case 'dropoff': {
      deliver(g, p, note)
      break
    }
  }
  g.ap -= cmd.cost || 1
  if (!g.ap || options(g).length === 1) advance(g)
}

function deliver(g, p, note) {
  p.delivered?.push(p.job)
  const reward = fares[p.job].credits + Number(g.condition.effect === 'bonus_credit')
  p.credits += reward
  p.completed++
  p.score = p.credits + 3 * p.completed
  g.done.push(p.job)
  p.job = null
  p.onboard = false
  note('delivered at ' + stops[p.node] + ' · +' + reward + ' credits, +3 bonus')
}

// Rolls and drives are separate commits. A seat can rejoin between them.
export function streetPlans(g) {
  if (g.classic) return classicPlans(g)
  if (g.shift) return plans(g)
  if (!g.roll) return []
  const p = g.players[g.actor],
    job = fares[p.job]
  const target = job && (p.onboard || p.node === job.pickup ? job.dropoff : job.pickup)
  return drives(p.node, g.roll.die, target)
}
function roll(g, note) {
  const sample = createHmac('sha256', String(g.diceSeed))
    .update('die/' + g.rolls)
    .digest()
    .readUInt32BE()
  const die = 1 + Math.floor((sample * 6) / 2 ** 32)
  g.roll = { number: ++g.rolls, seat: g.actor, die }
  note('rolled ' + die)
}
function drive(g, p, id, note) {
  const plan = streetPlans(g).find((o) => o.id === id)
  const ride = (g.ride = { ...g.roll, from: p.node, steps: plan.via, to: plan.to, job: p.job })
  const job = fares[p.job]
  function collect(at) {
    p.onboard = true
    ride.pickup = at
    note('picked up at ' + stops[p.node])
  }
  if (job && !p.onboard && p.node === job.pickup) collect(0)
  p.node = plan.to
  if (job && !p.onboard && p.node === job.pickup) collect(plan.via.length)
  else if (job && p.onboard && p.node === job.dropoff) {
    ride.delivered = true
    deliver(g, p, note)
  } else note('stopped at ' + squares[p.node].label)
  advance(g)
}
export function skipOffline(g) {
  check(!g.paused && ['dispatch', 'travel'].includes(g.phase), 'Cannot skip this turn.')
  g.log.push(g.players[g.actor].name + ' missed the turn while offline')
  if (g.classic) return skipClassic(g)
  if (g.shift) return advanceShift(g)
  advance(g)
}

// Positive move costs, so the cheapest frontier stop is final when visited.
export function path(from, to, condition) {
  const frontier = [{ node: from, cost: 0, via: [] }]
  const visited = new Set()
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost)
    const here = frontier.shift()
    if (here.node === to) return here
    if (visited.has(here.node)) continue
    visited.add(here.node)
    for (const e of routes(here.node, condition))
      if (!visited.has(e.to))
        frontier.push({ node: e.to, cost: here.cost + e.cost, via: [...here.via, e.to] })
  }
}
export function bot(g) {
  if (g.classic) return classicBot(g)
  const p = g.players[g.actor],
    list = options(g)
  if (g.street && g.phase === 'travel') return list[0]
  const drive = (to) => (g.street ? itinerary(p.node, to) : path(p.node, to, g.condition))
  if (g.phase === 'dispatch') {
    const value = ({ id }) => {
      const j = fares[id]
      if (!j) return 0
      const distance =
        drive(j.pickup).cost +
        (g.street ? itinerary(j.pickup, j.dropoff).cost : path(j.pickup, j.dropoff, g.condition).cost + 2)
      return ((j.credits + 3) / distance) * (distance <= (9 - g.round) * 4 ? 2 : 1)
    }
    return list.sort((a, b) => value(b) - value(a))[0]
  }
  const job = fares[p.job]
  const target = job && (p.onboard ? job.dropoff : job.pickup)
  return (
    list.find((o) => ['pickup', 'dropoff'].includes(o.action)) ||
    (target && list.find((o) => o.action === 'move' && o.to === drive(target).via[0])) ||
    list.at(-1)
  )
}
