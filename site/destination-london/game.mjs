import { createHmac } from 'node:crypto'
import board from './board.json' with { type: 'json' }
import jobs from './jobs.json' with { type: 'json' }
import conditions from './city_conditions.json' with { type: 'json' }

export const catalogue = { ...board, jobs, conditions }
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
    const sample = createHmac('sha256', String(seed)).update(stream + '/' + i).digest().readUInt32BE()
    const j = Math.floor((sample / 2 ** 32) * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}
export function begin(g, seed) {
  check(g.phase === 'lobby' && g.players.length >= 2 && g.players.length <= 6, 'You need two to six drivers.')
  const pile = shuffle(
    jobs.map((j) => j.id),
    seed,
    'jobs',
  )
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
    .sort((a, b) => players[b].score - players[a].score || players[b].completed - players[a].completed)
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
  g.ap = 4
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
  if (g.phase === 'dispatch') return [...g.market.map((id) => ({ action: 'reserve', id })), { action: 'pass' }]
  const p = g.players[g.actor],
    job = fares[p.job]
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
      move: 'Choose a connected stop within your remaining actions.',
      reserve: 'Reserve one face-up job during dispatch.',
      pickup: 'Drive to your pickup first.',
      dropoff: 'Take your passenger to the destination first.',
      pass: 'You can only pass during dispatch.',
      end: 'You can only end a travel turn.',
    }[input.action] || 'Unknown action.',
  )
  const p = g.players[seat]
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
    case 'move':
      p.node = cmd.to
      note('drove to ' + stops[p.node] + ' · ' + cmd.cost + ' AP')
      break
    case 'pickup':
      p.onboard = true
      note('picked up at ' + stops[p.node])
      break
    case 'dropoff': {
      const reward = fares[p.job].credits + Number(g.condition.effect === 'bonus_credit')
      p.credits += reward
      p.completed++
      p.score = p.credits + 3 * p.completed
      g.done.push(p.job)
      p.job = null
      p.onboard = false
      note('delivered at ' + stops[p.node] + ' · +' + reward + ' credits, +3 bonus')
      break
    }
  }
  g.ap -= cmd.cost || 1
  if (!g.ap || options(g).length === 1) advance(g)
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
      if (!visited.has(e.to)) frontier.push({ node: e.to, cost: here.cost + e.cost, via: [...here.via, e.to] })
  }
}
export function bot(g) {
  const p = g.players[g.actor],
    list = options(g)
  const drive = (to) => path(p.node, to, g.condition)
  if (g.phase === 'dispatch') {
    const value = ({ id }) => {
      const j = fares[id]
      if (!j) return 0
      const distance = drive(j.pickup).cost + path(j.pickup, j.dropoff, g.condition).cost + 2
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
