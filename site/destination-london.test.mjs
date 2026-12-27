import test from 'node:test'
import assert from 'node:assert/strict'
import {
  begin,
  bot,
  catalogue,
  driver,
  fares,
  options,
  path,
  play,
  routes,
} from './destination-london/game.mjs'
const game = (count = 2, seed = 45) => {
  const g = { phase: 'lobby', players: Array.from({ length: count }, (_, i) => driver('Driver' + i, i)) }
  begin(g, seed)
  return g
}
test('exact graph, decks and surcharges in both directions', () => {
  const { nodes, edges, jobs, conditions } = catalogue
  assert.deepEqual([nodes.length, edges.length, jobs.length, conditions.length], [20, 30, 36, 12])
  for (const j of jobs) {
    const distance = path(j.pickup, j.dropoff, conditions[0]).cost
    assert.equal(distance, j.base_distance, j.id)
    assert.equal(j.credits, 2 + 2 * distance)
  }
  const affected = [
    null,
    'soho',
    'euston',
    'bridges',
    null,
    null,
    'borough',
    'kensington',
    'bank',
    'southbank',
    null,
    null,
  ]
  for (const [i, c] of conditions.entries()) {
    for (const e of edges)
      for (const [from, to] of [
        [e.a, e.b],
        [e.b, e.a],
      ]) {
        const cost = 1 + Number(affected[i] === to || (affected[i] === 'bridges' && e.bridge))
        assert.equal(routes(from, c).find((r) => r.to === to).cost, cost)
        const g = game()
        Object.assign(g, { condition: c, phase: 'travel', ap: 4 })
        g.players[0].node = from
        play(g, 0, { action: 'move', to, cost: 0 })
        assert.equal(g.ap, 4 - cost)
        if (cost === 2) {
          g.ap = 1
          g.players[0].node = from
          assert.throws(() => play(g, 0, { action: 'move', to }))
        }
      }
  }
})
test('one reservation, visible only, immediate refill and no reshuffle', () => {
  const g = game()
  assert.deepEqual(g, game())
  assert.throws(() => play(g, 0, { action: 'reserve', id: g.pile[0] }))
  assert.throws(() => play(g, 1, { action: 'pass' }))
  const id = g.market[0],
    next = g.pile.at(-1)
  play(g, 0, { action: 'reserve', id })
  assert.equal(g.market[0], next)
  assert.throws(() => play(g, 0, { action: 'reserve', id: next }))
  g.pile = []
  play(g, 1, { action: 'reserve', id: next })
  assert.equal(g.market.length, 2)
  assert.throws(() => play(g, 0, { action: 'reserve', id: g.market[0] }))
  assert.throws(() => play(g, 0, { action: 'move', to: 'tower' }))
  for (const seat of [0, 1]) play(g, seat, { action: 'end' })
  assert.deepEqual([g.round, g.actor, g.phase, g.ap, g.players[0].job], [2, 1, 'travel', 4, id])
})
test('pickup, delivery, bonuses, remaining movement and no double award', () => {
  for (const condition of catalogue.conditions) {
    const g = game(),
      p = g.players[0]
    g.market = ['J35']
    g.condition = condition
    play(g, 0, { action: 'reserve', id: 'J35' })
    play(g, 1, { action: 'pass' })
    assert.throws(() => play(g, 0, { action: 'dropoff' }))
    p.node = 'soho'
    assert.throws(() => play(g, 0, { action: 'pickup' }))
    p.node = 'paddington'
    play(g, 0, { action: 'pickup' })
    assert.equal(g.ap, 3)
    assert.throws(() => play(g, 0, { action: 'pickup' }))
    assert.throws(() => play(g, 0, { action: 'dropoff' }))
    p.node = 'kensington'
    play(g, 0, { action: 'dropoff', credits: 999 })
    assert.equal(p.score, ['E05', 'E11'].includes(condition.id) ? 10 : 9)
    assert.equal(p.completed, 1)
    assert.throws(() => play(g, 0, { action: 'dropoff' }))
    play(g, 0, { action: 'move', to: 'victoria' })
    assert.equal(g.ap, 1)
  }
})
test('unfinished jobs, tie on points, shared winners and terminal state', () => {
  const g = game(3)
  g.round = 8
  g.players.forEach((p, i) => Object.assign(p, { credits: i ? 6 : 9, completed: i ? 2 : 1, score: 12 }))
  play(g, 0, { action: 'reserve', id: g.market[0] })
  for (const seat of [1, 2]) play(g, seat, { action: 'pass' })
  for (const seat of [0, 1, 2]) play(g, seat, { action: 'end' })
  assert.deepEqual(g.winners, [1, 2])
  assert.throws(() => play(g, 0, { action: 'pass' }))
})
for (const count of [2, 3, 4, 5, 6])
  test(count + ' drivers complete 20 seeded matches', () => {
    for (let seed = 0; seed < 20; seed++) {
      const g = game(count, seed * 5671)
      const turns = new Set()
      let i = 0
      while (g.phase !== 'results') {
        assert.ok(++i <= count * 8 * 5)
        assert.equal(g.order[0], (g.round - 1) % count)
        if (g.phase === 'travel') {
          assert.ok(g.ap >= 1 && g.ap <= 4)
          turns.add(g.round + '-' + g.actor)
        }
        const action = bot(g)
        assert.ok(options(g).some((o) => o.action === action.action))
        play(g, g.actor, action)
      }
      assert.equal(turns.size, 8 * count)
      assert.equal(new Set([...g.past, g.condition.id]).size, 8)
      assert.equal(
        new Set([...g.pile, ...g.done, ...g.market, ...g.players.map((p) => p.job).filter(Boolean)]).size,
        Object.keys(fares).length,
      )
      assert.ok(g.done.length > 0)
      for (const p of g.players) assert.equal(p.score, p.credits + p.completed * 3)
    }
  })
