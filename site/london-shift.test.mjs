import test from 'node:test'
import assert from 'node:assert/strict'
import {
  begin,
  driver,
  options,
  play,
  bot,
  streetPlans,
  skipOffline,
  catalogue,
} from './destination-london/game.mjs'
import { shiftBoard as board, handInfo } from './destination-london/shift.mjs'
function game(seed = 32, n = 2) {
  const g = {
    phase: 'lobby',
    street: true,
    shift: true,
    players: Array.from({ length: n }, (_, i) => driver('Cab' + i, i)),
  }
  begin(g, seed)
  return g
}
function rig(node, die, hand) {
  const g = game()
  Object.assign(g.players[0], { node, hand })
  g.roll = { number: 1, seat: 0, die }
  return g
}
function drive(g, to) {
  const plan = streetPlans(g).find((p) => p.to === to)
  assert.ok(plan, to)
  play(g, 0, { action: 'drive', id: plan.id })
}
test('Shift hands, deterministic dice, stale moves and skips', () => {
  const g = game(),
    copy = game()
  assert.deepEqual(g, copy)
  assert.equal(g.pile.length, 10)
  assert.ok(
    g.players.every((p) => p.node === board.home && p.fuel === 3 && p.score === 300 && p.hand.length === 3),
  )
  assert.throws(() => play(g, 1, { action: 'roll' }))
  assert.throws(() => play(g, 0, { action: 'reserve', id: g.pile[0] }))
  play(g, 0, { action: 'roll', die: 8 })
  play(copy, 0, { action: 'roll' })
  assert.deepEqual(g, copy)
  assert.throws(() => play(g, 0, { action: 'roll' }))
  assert.throws(() => play(g, 0, { action: 'drive', id: 'bogus' }))
  g.paused = true
  assert.deepEqual(options(g), [])
  assert.throws(() => play(g, 0, bot(copy)))
  g.paused = false
  skipOffline(g)
  assert.equal(g.actor, 1)
  assert.equal(g.roll, null)
})
test('Every square has legal routes on all six rolls. All stops remain reachable.', () => {
  const g = rig('paddington', 1, [])
  for (const id of Object.keys({ ...catalogue.squares, ...board.extra })) {
    g.players[0].node = id
    assert.ok(Object.values(handInfo({ node: id, hand: Object.keys(board.tickets) })).every(Number.isFinite))
    for (let die = 1; die <= 6; die++) {
      g.roll.die = die
      assert.ok(streetPlans(g).length)
      for (const p of streetPlans(g)) {
        assert.equal(p.via.length, die)
        assert.equal(new Set([id, ...p.via]).size, die + 1)
      }
    }
  }
  assert.deepEqual(
    streetPlans(rig('e02-0', 1, [])).map((p) => p.to),
    ['e02-1'],
  )
})
test('Early stops pay matching fares once, share fuel, replace cards and award six', () => {
  const hand = Object.keys(board.tickets).filter((id) => board.tickets[id].dropoff === 'bank')
  const g = rig('e16-1', 6, hand.slice()),
    p = g.players[0]
  p.stamped = [hand[0]]
  drive(g, 'bank')
  assert.equal(p.score, 325 + hand.reduce((sum, id) => sum + board.tickets[id].amount, 0))
  assert.equal(p.fuel, 2)
  assert.deepEqual(p.delivered, hand)
  assert.equal(g.actor, 0)
  assert.equal(g.ride.steps.length, 1)
  assert.equal(g.pile.length, 10 - hand.length)
  assert.deepEqual(p.stamped, [])
})
test('Refuelling, roadside service, via tips, and traffic draws', () => {
  const g = rig('e14-1', 1, ['J01'])
  drive(g, 'victoria')
  assert.equal(g.players[0].score, 290)
  assert.equal(g.players[0].fuel, 5)
  const empty = rig('e16-1', 1, ['J01'])
  empty.players[0].fuel = 0
  drive(empty, 'bank')
  assert.equal(empty.players[0].score, 250 + board.tickets.J01.amount)
  const via = rig('e01-0', 1, ['J01'])
  drive(via, 'paddington')
  assert.deepEqual(via.players[0].stamped, ['J01'])
  for (const event of board.traffic) {
    const s = rig('paddington', 2, ['J01'])
    s.events = [event]
    drive(s, 'e01-1')
    assert.equal(s.ride.event, event)
    assert.equal(s.players[0].score, 300 + event.cash)
    assert.equal(s.players[0].fuel, event.effect === 'fuel' ? 5 : 3)
    assert.equal(s.actor, event.effect === 'extra' ? 0 : 1)
  }
})
test('Only an exact finish ends the game. The bonus can leave a tie or another winner.', () => {
  const g = rig('marylebone', 4, [])
  assert.ok(!streetPlans(g).some((p) => p.to === 'paddington'))
  for (const score of [549, 550, 551]) {
    const s = rig('marylebone', 3, [])
    s.pile = []
    s.players[1].score = score
    drive(s, 'paddington')
    assert.equal(s.phase, 'results')
    assert.deepEqual(s.winners, score === 550 ? [0, 1] : score > 550 ? [1] : [0])
    assert.deepEqual(options(s), [])
  }
})
test('Two through six drivers complete seeded shifts without losing a ticket', () => {
  for (let seed = 0; seed < 100; seed++) {
    const n = 2 + (seed % 5),
      g = game(seed, n)
    while (g.phase !== 'results' && g.rolls < 400) {
      play(g, g.actor, bot(g))
      const cards = [...g.done, ...g.pile, ...g.players.flatMap((p) => p.hand)]
      assert.equal(cards.length, Math.min(n * 8, 36))
      assert.equal(new Set(cards).size, cards.length)
    }
    assert.equal(g.phase, 'results')
    assert.equal(g.pile.length, 0)
  }
})
