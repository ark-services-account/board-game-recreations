import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createHmac } from 'node:crypto'

const folder = process.env.LONDON_EDITION || dirname(process.env.DATABASE_PATH || 'data/ark.sqlite')
const file = join(folder, 'london-board.json')
export const photo = join(folder, 'london-table.png')
export const cover = join(folder, 'london-cover.jpg')
const traffic = [
  ['Fast lane', 'Take another turn.', 'again'],
  ['Free fuel', 'Keep one extra voucher.', 'fuel'],
  ['New Year’s Eve', 'Double your next fare.', 'double'],
  ['Clear roads', 'Drive up to four more squares.', 'four'],
  ['Express fare', 'Go to your nearest destination.', 'express'],
  ['Good service', 'Receive a £25 tip.', 25],
  ['Airport tip', 'Receive £50.', 50],
  ['Speed camera', 'Add three points to your licence.', 'speed'],
  ['Roadworks', 'Pay £20.', -20],
  ['Tyre repair', 'Pay £40.', -40],
  ['Unpaid fare', 'Lose your next fare.', 'miss'],
  ['Parking fine', 'Pay £30.', -30],
  ['Fuel leak', 'Return one fuel voucher.', 'leak'],
  ['Repair bill', 'Pay £50.', -50],
  ['Bus lane', 'Add three points to your licence.', 'speed'],
]
export function makeBoard(raw) {
  const { points, roads, lights, stops, blue } = raw
  const squares = {},
    tickets = {},
    links = {},
    dist = {}
  const at = ([x, y]) => [(x - 385) / 31.5, (y - 224) / 31.5]
  for (const [id, point] of Object.entries(points)) {
    const stop = stops[id]
    const label =
      stop?.[0] ||
      { rank: 'Taxi rank', garage: 'Garage' }[id] ||
      (lights.includes(id)
        ? 'Lights ' + (lights.indexOf(id) + 1)
        : 'Space ' + (Object.keys(squares).length + 1))
    squares[id] = { at: at(point), label, light: lights.includes(id), building: stop && at(stop.slice(1)) }
    if (stop) tickets['D' + id] = { id: 'D' + id, dropoff: id, amount: stop[3] }
    links[id] = []
  }
  for (const [ids, one] of roads) {
    for (let i = 1; i < ids.length; i++) {
      links[ids[i - 1]].push(ids[i])
      if (!one) links[ids[i]].push(ids[i - 1])
    }
  }
  for (const id of Object.keys(links)) {
    const row = (dist[id] = { [id]: 0 }),
      queue = [id]
    for (const k of queue)
      for (const next of links[k])
        if (row[next] === undefined) {
          row[next] = row[k] + 1
          queue.push(next)
        }
    if (queue.length !== Object.keys(links).length) throw Error('Disconnected road at ' + id)
  }
  const events = Array.from({ length: 30 }, (_, i) => {
    const [name, text, effect] = traffic[i === 29 ? 1 : i % 15]
    return { id: 'L' + i, name, text, effect }
  })
  const publicBoard = { squares, tickets, roads, lights, blue, events, links }
  return { publicBoard, dist }
}
const installed =
  existsSync(file) && existsSync(photo) ? makeBoard(JSON.parse(readFileSync(file, 'utf8'))) : null
export const classic = installed?.publicBoard
const dist = installed?.dist
const die = (g, key) =>
  1 + Math.floor((createHmac('sha256', String(g.diceSeed)).update(key).digest().readUInt32BE() * 6) / 2 ** 32)
export function startClassic(g, shuffle) {
  const pile = shuffle(Object.keys(classic.tickets), g.diceSeed, 'tickets')
  const order = g.players.map((_, i) => i)
  Object.assign(g, {
    phase: 'travel',
    round: 1,
    order,
    market: [],
    past: [],
    done: [],
    pile,
    paused: false,
    log: [],
    events: shuffle(classic.events, g.diceSeed, 'lights'),
  })
  for (const p of g.players)
    Object.assign(p, { node: 'rank', score: 300, fuel: 3, points: 0, hand: pile.splice(0, 3), payments: {} })
  let tied = order
  for (let i = 0; tied.length > 1; i++) {
    const rolls = tied.map((k) => die(g, 'start/' + i + '/' + k))
    g.log.push('Opening roll · ' + tied.map((k, j) => g.players[k].name + ' ' + rolls[j]).join(' · '))
    tied = tied.filter((_, j) => rolls[j] === Math.max(...rolls))
  }
  g.actor = g.first = tied[0]
  g.log.push(g.players[g.actor].name + ' starts at the taxi rank.')
}
const goal = (id) => classic.tickets[id].dropoff
const who = (g) => g.players[g.actor]
const bought = (p) => p.fuel - (p.bonus || 0)
function spend(p) {
  if (!bought(p)) p.bonus--
  p.fuel--
}
export function classicInfo(p) {
  return Object.fromEntries(p.hand.map((k) => [k, dist[p.node][goal(k)]]))
}
export function classicPlans(g) {
  if (!g.roll || g.offer) return []
  const p = who(g),
    targets = p.hand.length ? p.hand.map(goal) : ['rank']
  const result = []
  function visit(node, via) {
    const n = via.length,
      home = !p.hand.length && node === 'rank'
    const stop = n > 0 && p.hand.length && targets.includes(node)
    const service = node === 'garage' && bought(p) < 5
    if (n && (stop || n === g.roll.die || service || g.roll.flex)) {
      const target = targets.reduce((a, b) => (dist[node][a] <= dist[node][b] ? a : b))
      const remaining = dist[node][target]
      result.push({
        id: via.join('.'),
        via,
        to: node,
        goal: target,
        remaining,
        service,
        signal: classic.squares[node].light,
        garage: dist[node].garage,
        directions: via.filter(
          (k) => classic.squares[k].building || k === node || classic.links[k].length >= 3,
        ),
      })
      if (stop || n === g.roll.die || (home && g.roll.flex)) return
    }
    for (const next of classic.links[node]) {
      if (next === p.node || via.includes(next)) continue
      visit(next, [...via, next])
    }
  }
  visit(p.node, [])
  return result.sort((a, b) => a.remaining - b.remaining || a.via.length - b.via.length)
}
export function classicOptions(g) {
  const p = who(g),
    actions = (...list) => list.map((action) => ({ action }))
  if (g.offer) return actions(g.offer.type, 'decline')
  if (g.roll) return classicPlans(g).map(({ id }) => ({ action: 'drive', id }))
  const list = []
  if (p.loan && p.score >= 200) list.push('repay')
  if (p.fuel === 1 && p.hand.length) list.push('conserve')
  if (!p.turbo && p.score >= 150) list.push('turbo')
  if (p.express && p.hand.length && p.fuel) list.push('express')
  if (p.node === 'garage' && bought(p) < 5 && p.score >= 5) list.push('fuel')
  if (!p.fuel) {
    if (g.players.some((o) => o !== p && !o.out && o.fuel > 0 && !g.refused?.includes(g.players.indexOf(o))))
      list.push('request')
    if (!g.players.some((o) => !o.out && o.fuel)) list.push('rescue')
    list.push('wait')
  } else list.push('roll')
  return actions(...list)
}
function fund(g, p, amount) {
  if (p.score < amount && !p.loan) {
    p.loan = true
    p.score += 200
    g.log.push(p.name + ' borrowed £200 on the log book.')
  }
  if (p.score < amount) {
    p.out = true
    g.log.push(p.name + ' is out of the shift.')
    return false
  }
  p.score -= amount
  return true
}
function finish(g) {
  for (const p of g.players)
    if (p.loan) {
      if (p.score >= 200) {
        p.score -= 200
        p.loan = false
        g.log.push(p.name + ' repaid £200.')
      } else p.out = true
    }
  const seats = g.order.filter((i) => !g.players[i].out)
  g.phase = 'results'
  g.actor = -1
  g.roll = null
  g.offer = null
  const best = Math.max(...seats.map((i) => g.players[i].score))
  g.winners = seats.filter((i) => g.players[i].score === best)
}
function advance(g, again = false) {
  who(g).conserve = false
  g.roll = null
  g.offer = null
  g.refused = []
  if (g.players.filter((p) => !p.out).length <= 1) return finish(g)
  if (again && !who(g).out) {
    g.log.push(who(g).name + ' rolls again.')
    return
  }
  do {
    g.actor = (g.actor + 1) % g.players.length
    if (g.actor === g.first) g.round++
  } while (who(g).out)
}
function settle(g, p, payer, receipt) {
  const matches = p.hand.filter((id) => goal(id) === p.node)
  if (!matches.length || !p.fuel) return
  spend(p)
  for (const id of matches) {
    const amount = p.miss ? 0 : classic.tickets[id].amount * (p.double ? 2 : 1)
    p.double = p.miss = false
    const cash = payer && !fund(g, payer, amount) ? 0 : amount
    p.score += cash
    p.payments[id] = cash
    p.completed++
    p.hand.splice(p.hand.indexOf(id), 1)
    p.delivered.push(id)
    g.done.push(id)
    if (g.pile.length) p.hand.push(g.pile.pop())
    receipt('collected £' + cash + ' at ' + classic.squares[p.node].label)
  }
  return matches[0]
}
function light(g, p, receipt) {
  if (g.condition) g.past.push(g.condition.id)
  if (!g.events.length)
    g.events = g.past
      .splice(0)
      .reverse()
      .map((id) => classic.events.find((e) => e.id === id))
  const card = (g.condition = g.events.pop()),
    effect = card.effect
  g.ride.event = card
  receipt('drew ' + card.name + ' · ' + card.text)
  if (typeof effect === 'number') {
    if (effect < 0) fund(g, p, -effect)
    else p.score += effect
  } else if (effect === 'speed') {
    p.points += 3
    if (p.points === 12 && fund(g, p, 200)) {
      p.points = 0
      receipt('paid £200 for a new licence')
    }
  } else if (effect === 'fuel') {
    p.fuel++
    p.bonus = (p.bonus || 0) + 1
  } else if (effect === 'leak' && p.fuel) spend(p)
  else if (effect === 'double' || effect === 'miss') p[effect] = true
  else if (effect === 'express' && p.hand.length && p.fuel) {
    if (p.fuel === 1) {
      p.express = true
      receipt('saved Express fare for a later turn')
    } else express(g, p, receipt)
  }
  return effect
}
function express(g, p, receipt) {
  const target = p.hand.map(goal).sort((a, b) => dist[p.node][a] - dist[p.node][b])[0]
  while (p.node !== target) {
    p.node = classic.links[p.node].find((k) => dist[k][target] < dist[p.node][target])
    g.ride.steps.push(p.node)
  }
  g.ride.to = p.node
  g.ride.job = settle(g, p, null, receipt)
  g.ride.delivered = true
}
function resolve(g, again, flex) {
  if (flex && !who(g).out && who(g).fuel) {
    g.roll = { seat: g.actor, number: ++g.rolls, die: 4, flex: true, again }
    g.offer = null
  } else advance(g, again)
}
function sendBack(g, p) {
  p.node = 'rank'
  if (!p.hand.length) {
    p.score += 250
    g.log.push(p.name + ' reached the rank first and earned £250.')
    finish(g)
  }
  g.log.push(p.name + ' returned to the taxi rank.')
}
function respond(g, action) {
  const o = g.offer,
    p = who(g),
    driver = g.players[o.driver]
  g.offer = null
  if (o.type === 'sell') {
    if (action === 'sell' && fund(g, driver, 50)) {
      spend(p)
      p.score += 50
      driver.fuel++
      g.log.push(p.name + ' sold fuel to ' + driver.name + ' for £50.')
    } else (g.refused ??= []).push(g.actor)
    g.actor = o.driver
    if (driver.out) advance(g)
    return
  }
  if (action === 'claim') {
    p.node = driver.node
    settle(g, p, driver, (msg) => g.log.push(p.name + ' ' + msg))
    sendBack(g, driver)
  } else if (action === 'bump') {
    for (const other of g.players)
      if (other !== driver && other.node === driver.node && !other.out && g.phase !== 'results')
        sendBack(g, other)
  }
  if (g.phase === 'results') return
  g.actor = o.driver
  resolve(g, o.again, o.flex)
}
export function skipClassic(g) {
  if (g.offer) return respond(g, 'decline')
  advance(g)
}
export function classicPlay(g, cmd) {
  const p = who(g),
    action = cmd.action
  const note = (s) => g.log.push(p.name + ' ' + s)
  if (g.offer) return respond(g, action)
  switch (action) {
    case 'express': {
      p.express = false
      const ride = (g.ride = { number: ++g.rolls, seat: g.actor, from: p.node, steps: [], receipts: [] })
      express(g, p, (text) => {
        note(text)
        ride.receipts.push(text)
      })
      return meetings(g, p, false, false)
    }
    case 'conserve':
      p.conserve = !p.conserve
      return
    case 'turbo':
      p.score -= 150
      p.turbo = true
      note('bought Turbo Taxi for £150.')
      return
    case 'repay':
      p.loan = false
      p.score -= 200
      note('repaid the log book loan.')
      return
    case 'fuel':
      p.fuel++
      p.score -= 5
      note('bought fuel for £5.')
      return
    case 'wait':
      note('waits for fuel.')
      return advance(g)
    case 'rescue':
      if (fund(g, p, 50)) {
        p.fuel++
        note('used emergency fuel.')
      } else advance(g)
      return
    case 'request': {
      const driver = g.actor
      do g.actor = (g.actor + 1) % g.players.length
      while (!who(g).fuel || who(g).out || g.refused?.includes(g.actor))
      g.offer = { type: 'sell', driver }
      return
    }
    case 'roll': {
      const number = ++g.rolls,
        faces = [die(g, 'first/' + number)]
      if (p.turbo) faces.push(die(g, 'second/' + number))
      g.roll = {
        seat: g.actor,
        number,
        faces,
        die: faces.reduce((a, b) => a + b),
        again: p.turbo ? faces[0] === faces[1] : faces[0] === 6,
      }
      note('rolled ' + faces.join(' + '))
      return
    }
  }
  const plan = classicPlans(g).find((o) => o.id === cmd.id)
  const ride = (g.ride = { ...g.roll, steps: plan.via, from: p.node, to: plan.to, receipts: [] })
  const receipt = (text) => {
    note(text)
    ride.receipts.push(text)
  }
  g.roll = null
  p.node = plan.to
  if (!p.hand.length && p.node === 'rank') {
    p.score += 250
    receipt('earned £250 for returning first.')
    return finish(g)
  }
  if (!(p.conserve && p.fuel === 1)) ride.job = settle(g, p, null, receipt)
  p.conserve = false
  ride.delivered = !!ride.job
  if (!ride.job) note('stopped at ' + classic.squares[p.node].label)
  const effect = plan.signal ? light(g, p, receipt) : null
  const again = ride.again || effect === 'again',
    flex = effect === 'four'
  return meetings(g, p, again, flex)
}
function meetings(g, p, again, flex) {
  if (!p.out && p.node !== 'rank') {
    const claimant = g.players.findIndex(
      (o) => o !== p && !o.out && o.fuel && o.hand.some((k) => goal(k) === p.node),
    )
    if (claimant !== -1) {
      g.offer = { driver: g.actor, type: 'claim', again, flex }
      g.actor = claimant
      return
    }
    if (g.players.some((o) => o !== p && !o.out && o.node === p.node)) {
      g.offer = { driver: g.actor, type: 'bump', again, flex }
      return
    }
  }
  resolve(g, again, flex)
}
export function classicBot(g) {
  const p = who(g)
  const options = classicOptions(g)
  if (g.offer) return options[g.offer.type === 'sell' && p.fuel === 1 ? 1 : 0]
  if (g.roll) {
    const plans = classicPlans(g)
    if (p.fuel === 1 && p.hand.length > 1)
      plans.sort((a, b) => a.garage - b.garage || a.remaining - b.remaining)
    return { action: 'drive', id: plans[0].id }
  }
  const prefer = ['repay', 'fuel', 'express', 'rescue', 'request', 'turbo', 'roll', 'wait']
  return prefer.map((k) => options.find((a) => a.action === k)).find(Boolean)
}
