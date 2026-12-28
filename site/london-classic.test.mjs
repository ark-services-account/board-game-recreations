import { artwork, segments, xy } from './destination-london/atlas.js'
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
// Exercise the installed roads locally, or a synthetic ring and spurs on CI.
if (!process.env.LONDON_EDITION) {
  const dir = mkdtempSync(join(tmpdir(), 'london-rules-'))
  process.env.LONDON_EDITION = dir
  after(() => rmSync(dir, { recursive: true, force: true }))
  const points = { rank: [1, 2], garage: [5, 6] },
    stops = {}
  for (let i = 0; i < 36; i++) {
    points['n' + i] = [3 * i, 4 * i]
    stops['n' + i] = ['Test ' + i, 3 * i, 4 * i, 50]
  }
  const ids = Object.keys(points)
  writeFileSync(join(dir, 'london-table.png'), '')
  writeFileSync(
    join(dir, 'london-board.json'),
    JSON.stringify({
      points,
      stops,
      roads: [
        [[...ids, 'rank'], false],
        [['n1', 'n7'], true],
      ],
      lights: ['n7', 'n10', 'n15'],
      blue: [],
    }),
  )
}
const { classic, classicPlans } = await import('./destination-london/classic.mjs')
const { driver, begin, bot, play, options, skipOffline } = await import('./destination-london/game.mjs')
function setup(seed = 24, n = 2) {
  const g = {
    phase: 'lobby',
    classic: true,
    street: true,
    shift: true,
    players: Array.from({ length: n }, (_, i) => driver('Cab' + i, i)),
  }
  begin(g, seed)
  return g
}
function doIt(g, action, id) {
  play(g, g.actor, { action, id })
}
function forceLanding(g, node) {
  const p = g.players[g.actor]
  p.node = Object.keys(classic.links).find((k) => classic.links[k].includes(node))
  g.roll = { die: 1, seat: g.actor, number: ++g.rolls, faces: [1] }
  doIt(g, 'drive', node)
}
test('Classic · legal routes on every square and roll, following all arrows', () => {
  const g = setup()
  const p = g.players[g.actor]
  p.hand = []
  p.fuel = 5
  for (const id of Object.keys(classic.links)) {
    p.node = id
    for (let die = 1; die <= 12; die++) {
      g.roll = { die }
      const plans = classicPlans(g)
      assert.ok(plans.length)
      for (const path of plans) {
        assert.equal(path.via.length, die)
        let previous = id
        for (const k of path.via) {
          assert.ok(classic.links[previous].includes(k))
          previous = k
        }
      }
    }
  }
})
test('Classic · one die, turbo, saved roll, invalid actions and skip', () => {
  const g = setup(),
    p = g.players[g.actor]
  assert.deepEqual(g, setup())
  assert.equal(p.hand.length, 3)
  assert.equal(p.score, 300)
  assert.equal(p.fuel, 3)
  doIt(g, 'roll')
  assert.equal(g.roll.faces.length, 1)
  assert.throws(() => doIt(g, 'turbo'))
  assert.throws(() => doIt(g, 'roll'))
  assert.throws(() => doIt(g, 'drive', 'bogus'))
  skipOffline(g)
  doIt(g, 'turbo')
  assert.equal(g.players[g.actor].score, 150)
  doIt(g, 'roll')
  assert.equal(g.roll.faces.length, 2)
  assert.deepEqual(classicPlans(JSON.parse(JSON.stringify(g))), classicPlans(g))
})
test('Classic · garage, voluntary fuel sale, claim and collision', () => {
  const g = setup(),
    seat = g.actor,
    p = g.players[seat],
    q = g.players[1 - seat]
  p.node = 'garage'
  doIt(g, 'fuel')
  doIt(g, 'fuel')
  assert.equal(p.score, 290)
  assert.throws(() => doIt(g, 'fuel'))
  p.fuel = 0
  doIt(g, 'request')
  assert.equal(g.offer.type, 'sell')
  doIt(g, 'sell')
  assert.equal(q.score, 350)
  assert.equal(p.score, 240)
  assert.equal(q.fuel, 2)
  const id =
    q.hand.find((k) => !classic.squares[classic.tickets[k].dropoff].light) ||
    Object.keys(classic.tickets).find((k) => !classic.squares[classic.tickets[k].dropoff].light)
  q.hand = [id]
  const dest = classic.tickets[id].dropoff
  forceLanding(g, dest)
  assert.equal(g.offer.type, 'claim')
  doIt(g, 'claim')
  assert.equal(p.node, 'rank')
  assert.equal(q.node, dest)
  assert.equal(q.fuel, 1)
  assert.equal(q.score, 350 + classic.tickets[id].amount)
  p.node = dest
  forceLanding(g, dest)
  doIt(g, 'bump')
  assert.equal(p.node, 'rank')
})
test('Classic · licence renewal, loan, repayment and elimination', () => {
  const g = setup(),
    p = g.players[g.actor]
  p.hand = []
  p.points = 9
  p.score = 50
  const speed = classic.events.find((c) => c.effect === 'speed')
  g.events.push(speed)
  forceLanding(g, classic.lights[0])
  assert.equal(p.loan, true)
  assert.equal(p.score, 50)
  assert.equal(p.points, 0)
  skipOffline(g)
  p.score = 210
  doIt(g, 'repay')
  assert.equal(p.score, 10)
  p.loan = true
  p.points = 9
  g.events.push(speed)
  forceLanding(g, classic.lights[0])
  assert.ok(p.out)
  assert.equal(g.phase, 'results')
  assert.ok(!g.winners.includes(g.players.indexOf(p)))
})
test('Classic · finish at rank and settle outstanding finance before awarding victory', () => {
  const g = setup(),
    seat = g.actor,
    p = g.players[seat],
    other = g.players[1 - seat]
  p.hand = []
  g.pile = []
  other.score = 700
  other.loan = true
  forceLanding(g, 'rank')
  assert.equal(other.score, 500)
  assert.equal(p.score, 550)
  assert.deepEqual(g.winners, [seat])
  assert.deepEqual(options(g), [])
})
test('Classic · two to six players, conserved tickets and complete shifts', () => {
  for (let i = 0; i < 20; i++) {
    const g = setup(i, (i % 5) + 2)
    for (let k = 0; k < 1200 && g.phase !== 'results'; k++) {
      play(g, g.actor, bot(g))
      const ids = [...g.pile, ...g.done, ...g.players.flatMap((p) => p.hand)]
      assert.equal(ids.length, Object.keys(classic.tickets).length)
      assert.equal(ids.length, new Set(ids).size)
    }
    assert.equal(g.phase, 'results')
  }
})

test('Classic · last voucher, saved express fare and extra fuel', () => {
  const g = setup(),
    p = g.players[g.actor]
  p.fuel = 1
  const goal = classic.tickets[p.hand[0]].dropoff
  doIt(g, 'conserve')
  forceLanding(g, goal)
  assert.equal(p.fuel, 1)
  assert.equal(p.hand.length, 3)
  skipOffline(g)
  g.events.push(classic.events.find((c) => c.effect === 'express'))
  forceLanding(
    g,
    classic.lights.find(
      (id) => !g.players.some((q) => q.hand.some((k) => classic.tickets[k].dropoff === id)),
    ),
  )
  assert.equal(p.express, true)
  skipOffline(g)
  doIt(g, 'express')
  assert.equal(p.completed, 1)
  assert.equal(p.express, false)
  assert.equal(p.fuel, 0)
  skipOffline(g)
  p.node = 'garage'
  p.fuel = 5
  p.bonus = 1
  doIt(g, 'fuel')
  assert.equal(p.fuel, 6)
  assert.throws(() => doIt(g, 'fuel'))
})

test('Classic · one perpendicular divider for every connected pair of squares', () => {
  const edges = segments(classic)
  assert.equal(
    edges.length,
    classic.roads.reduce((n, [ids]) => n + ids.length - 1, 0),
  )
  for (const { from, to, a, b, c, d, mid, t, cut } of edges) {
    assert.deepEqual(a, xy(classic.squares[from]))
    assert.deepEqual(b, xy(classic.squares[to]))
    assert.ok(classic.links[from].includes(to))
    const tangent = b.map((x, i) => 0.75 * (x - a[i] + d[i] - c[i]))
    assert.ok(Math.abs(t[0] * tangent[1] - t[1] * tangent[0]) < 1e-8)
    assert.ok(cut[0] >= -9.5 && cut[0] <= 0 && cut[1] >= 0 && cut[1] <= 9.5)
    for (let k = 0; k < 2; k++) {
      const left = (a[k] + 2 * c[k] + d[k]) / 4,
        right = (c[k] + 2 * d[k] + b[k]) / 4
      assert.ok(Math.abs(mid[k] - (left + right) / 2) < 1e-8)
    }
  }
  const svg = artwork(classic, 6, true)
  assert.doesNotMatch(svg, /NaN|undefined|Infinity|london-table.png/)
  assert.equal((svg.match(/M0 [-.0-9]+V[.0-9]+"/g) || []).length, edges.length)
})
