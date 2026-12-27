import { test } from 'node:test'
import assert from 'node:assert/strict'
import { drives, itinerary, squares, streets } from './destination-london/streets.mjs'
import { driver, play, bot, begin, catalogue, streetPlans, skipOffline } from './destination-london/game.mjs'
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
function travelGame(seed = 27) {
  const g = game(seed)
  play(g, 0, { action: 'pass' })
  play(g, 1, { action: 'pass' })
  return g
}
test('Roll first, choose second. Reject forged routes, wrong seats and rerolls', () => {
  const g = travelGame()
  assert.deepEqual(streetPlans(g), [])
  for (const input of [
    { action: 'drive', id: 'e01-0' },
    { action: 'roll', to: 'nottinghill' },
    { action: 'move', to: 'marylebone' },
  ])
    assert.throws(() => play(g, 0, input))
  assert.equal(g.rolls, 0)
  const copy = structuredClone(g)
  play(g, 0, { action: 'roll', die: 42, steps: ['bank'] })
  play(copy, 0, { action: 'roll' })
  assert.deepEqual(g, copy)
  assert.equal(g.actor, 0)
  assert.equal(g.players[0].node, 'paddington')
  assert.equal(g.ride, undefined)
  const plans = streetPlans(g)
  assert.ok(plans.length >= 2)
  assert.throws(() => play(g, 0, { action: 'roll' }), /Already rolled/)
  assert.throws(() => play(g, 0, { action: 'end' }))
  assert.throws(() => play(g, 1, { action: 'drive', id: plans[0].id }))
  for (const id of ['bank', 'constructor', null, [], plans[0].id + '.fake'])
    assert.throws(() => play(g, 0, { action: 'drive', id }))
  assert.deepEqual(g, copy)
  const via = plans.find((o) => o.directions[0] === 'nottinghill')
  play(g, 0, { action: 'drive', id: via.id, steps: ['bank'] })
  assert.deepEqual(g.ride.steps, via.via)
  assert.equal(g.ride.steps.length, copy.roll.die)
  assert.equal(g.roll, null)
  assert.equal(g.actor, 1)
  skipOffline(copy)
  assert.equal(copy.roll, null)
  assert.equal(copy.players[0].node, 'paddington')
})
test('Every square and die face has forward paths of exactly one square per pip', () => {
  for (const from of Object.keys(squares))
    for (let die = 1; die <= 6; die++) {
      const paths = drives(from, die)
      assert.ok(paths.length)
      for (const plan of paths) {
        assert.equal(plan.via.length, die)
        assert.equal(new Set([from, ...plan.via]).size, die + 1)
        let last = from
        for (const id of plan.via) {
          assert.equal(itinerary(last, id).cost, 1)
          last = id
        }
      }
    }
})
test('Pickup and drop-off stop the cab, including on a busy road or bridge', () => {
  const job = catalogue.jobs.find((j) => j.pickup !== 'paddington')
  for (const onboard of [false, true]) {
    const target = onboard ? job.dropoff : job.pickup
    const g = travelGame()
    const p = g.players[0]
    const road = streets.find((s) => s.a === target || s.b === target)
    Object.assign(p, { job: job.id, onboard, node: road.a === target ? road.ids[1] : road.ids.at(-2) })
    g.condition = { effect: 'extra_' + target }
    play(g, 0, { action: 'roll' })
    g.roll.die = 6
    const plan = streetPlans(g)[0]
    assert.deepEqual(plan.via, [target])
    play(g, 0, { action: 'drive', id: plan.id })
    assert.equal(g.actor, 1)
    assert.equal(g.roll, null)
    assert.equal(p.node, target)
    assert.equal(p.onboard, !onboard)
    assert.equal(p.completed, Number(onboard))
    assert.equal(p.job, onboard ? null : job.id)
  }
  const g = travelGame()
  const p = g.players[0]
  Object.assign(p, { node: job.pickup, job: job.id })
  play(g, 0, { action: 'roll' })
  const plan = streetPlans(g)[0]
  play(g, 0, { action: 'drive', id: plan.id })
  assert.equal(g.ride.pickup, 0)
  assert.ok(g.ride.steps.length > 0)
  const b = travelGame()
  const bridge = streets.find((s) => s.bridge)
  b.players[0].node = bridge.a
  b.condition = { effect: 'extra_bridges' }
  play(b, 0, { action: 'roll' })
  b.roll.die = 1
  const across = streetPlans(b).find((o) => o.to === bridge.ids[1])
  play(b, 0, { action: 'drive', id: across.id })
  assert.equal(b.players[0].node, bridge.ids[1])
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
      if (cmd.action === 'roll') assert.equal(streetPlans(g).length, 0)
      play(g, g.actor, cmd)
      if (cmd.action === 'roll') {
        assert.ok(streetPlans(g).length > 0)
        assert.equal(p.node, node)
        assert.deepEqual(streetPlans(JSON.parse(JSON.stringify(g))), streetPlans(g))
      }
      if (cmd.action !== 'drive') continue
      const r = g.ride
      faces.add(r.die)
      assert.equal(r.from, node)
      assert.ok(r.steps.length <= r.die)
      if (r.steps.length < r.die) assert.ok(r.delivered || r.pickup === r.steps.length)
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
