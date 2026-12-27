import { test } from 'node:test'
import assert from 'node:assert/strict'
import { itinerary, squares, streets } from './destination-london/streets.mjs'
import { driver, play, bot, begin, catalogue, streetPlans } from './destination-london/game.mjs'
function game(seed, count = 2) {
  const g = {
    street: true,
    phase: 'lobby',
    players: Array.from({ length: count }, (_, i) => driver('P' + i, i)),
  }
  begin(g, seed)
  return g
}
test('Every street is reversible and each square is reachable. City costs apply once.', () => {
  assert.equal(Object.keys(squares).length, 97)
  for (const { ids, bridge } of streets)
    for (const order of [ids, ids.slice().reverse()]) {
      const a = order[0],
        b = order.at(-1)
      assert.deepEqual(
        itinerary(a, b).via.map((p) => p.id),
        order.slice(1),
      )
      assert.equal(itinerary(a, b, 'extra_bridges').cost, ids.length - 1 + Number(bridge))
      assert.equal(itinerary(a, b, 'extra_' + b).cost, ids.length)
    }
  for (const id of Object.keys(squares)) assert.ok(itinerary(id, 'soho'))
})
test('The server rejects forged paths, honours a via stop and ignores supplied die faces', () => {
  const g = game(27)
  play(g, 0, { action: 'pass' })
  play(g, 1, { action: 'pass' })
  for (const to of ['paddington', 'e01-0', 'constructor', null])
    assert.throws(() => play(g, 0, { action: 'roll', to }))
  assert.equal(g.rolls, 0)
  const copy = structuredClone(g)
  play(g, 0, { action: 'roll', to: 'nottinghill', die: 42, steps: ['bank'] })
  play(copy, 0, { action: 'roll', to: 'nottinghill' })
  assert.deepEqual(g, copy)
  assert.equal(g.ride.steps[0], 'e04-0')
  assert.throws(() => play(g, 0, { action: 'roll' }))
})
test('Street journeys, intermediate saves, automatic pickup and payout, two to six seats', () => {
  const faces = new Set()
  let pickedUp = 0,
    delivered = 0
  for (let i = 0; i < 35; i++) {
    const g = game('dice' + i, 2 + (i % 5))
    while (g.phase !== 'results') {
      const cmd = bot(g),
        p = g.players[g.actor],
        node = p.node
      if (cmd.action === 'roll') assert.ok(streetPlans(g).length >= 19)
      play(g, g.actor, cmd)
      if (cmd.action !== 'roll') continue
      const r = g.ride
      faces.add(r.die)
      assert.equal(r.from, node)
      assert.ok(r.steps.length <= r.die)
      assert.equal(p.node, r.steps.at(-1) || node)
      let last = node
      for (const step of r.steps) {
        assert.equal(itinerary(last, step).cost, 1)
        last = step
      }
      if (r.pickup != null) {
        pickedUp++
        assert.equal([node, ...r.steps][r.pickup], catalogue.jobs.find((j) => j.id === r.job).pickup)
      }
      if (r.delivered) {
        delivered++
        assert.equal(p.node, catalogue.jobs.find((j) => j.id === r.job).dropoff)
        assert.equal(p.delivered.at(-1), r.job)
        assert.equal(p.score, p.credits + p.completed * 3)
      }
      if (g.phase === 'travel') assert.deepEqual(streetPlans(JSON.parse(JSON.stringify(g))), streetPlans(g))
    }
    assert.equal(g.rolls, g.players.length * 8)
    assert.equal(g.done.length, g.players.flatMap((p) => p.delivered).length)
  }
  assert.equal(faces.size, 6)
  assert.ok(pickedUp >= delivered && delivered > 0)
})
