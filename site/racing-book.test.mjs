import test from 'node:test'
import assert from 'node:assert/strict'
import { lobby, transition, project, champions } from './racing/game.mjs'
import { descriptions } from './racing/book.mjs'
const act = (s, i, type, data = {}) => transition(s, { type, i, now: 0, ...data })
const tick = (s, die = 3) => transition(s, { type: 'tick', now: s.deadline, die })
function start(n = 2, heats = 2) {
  let g = lobby('ABC123', n === 1)
  for (let i = 0; i < n; i++)
    g = act(g, null, 'seat', { cash: i === 0, player: { uid: String(i), name: 'Rider ' + i } })
  g = act(g, 0, 'settings', { heats })
  for (let i = 1; i < n; i++) g = act(g, i, 'ready')
  g = act(g, 0, 'start_match', { seed: 33 })
  return pick(g)
}
function pick(g) {
  for (const [i, p] of g.players.entries()) g = act(g, i, 'select_horse', { id: p.candidates[0] })
  return g
}
function race() {
  let g = start()
  g = act(g, 0, 'bet', { stake: 250, target: 1 })
  return act(g, 1, 'bet', { stake: 0 })
}
test('sealed slips are private, immutable and limited to available play money', () => {
  let g = start()
  assert.equal(g.runners.length, 6)
  assert.deepEqual(
    g.runners.map((r) => r.odds),
    [4, 4, 5, 5, 6, 6],
  )
  for (const stake of [1, 1001, NaN, '500', -25, 0, 25.5])
    assert.throws(() => act(g, 0, 'bet', { stake, target: 2 }))
  assert.throws(() => act(g, 0, 'bet', { target: 6, stake: 25 }))
  assert.throws(() => act(g, 0, 'commit_forecast', { target: 0 }))
  g.players[0].score = 100
  assert.throws(() => act(g, 0, 'bet', { target: 0, stake: 250 }))
  g = act(g, 0, 'bet', { stake: 100, target: 5 })
  assert.deepEqual(project(g, 0).own.bet, { runner: 5, stake: 100 })
  assert.equal(project(g, 1).players[0].score, 100)
  assert.equal(project(g, 1).players[0].ready, true)
  for (const i of [1, -1]) assert.ok(!JSON.stringify(project(g, i)).includes('"stake"'))
  assert.throws(() => act(g, 0, 'bet', { stake: 0 }))
  g.players[1].score = 0
  g = act(g, 1, 'bet', { stake: 0 })
  assert.equal(g.turn, 0)
})
test('turn enforcement, timeout, no double roll, pause and rival penalty', () => {
  let g = race()
  assert.throws(() => act(g, 1, 'roll', { die: 5 }))
  assert.throws(() => act(g, 0, 'roll', { die: 7 }))
  assert.throws(() => act(g, 0, 'commit_round', { pace: 'surge' }))
  g.players[0].hand = ['tactic_04']
  assert.throws(() => act(g, 0, 'roll', { die: 2, tacticId: 'tactic_04', target: 0 }))
  g = act(g, 0, 'roll', { die: 2, tacticId: 'tactic_04', target: 1 })
  assert.equal(g.runners[1].slow, 1)
  assert.throws(() => act(g, 0, 'roll', { die: 3 }))
  g = tick(g)
  assert.equal(g.turn, 1)
  g = transition(g, { type: 'pause', i: 0, now: g.deadline - 100 })
  assert.throws(() => act(g, 1, 'roll', { die: 3 }))
  g = act(g, 0, 'pause')
  assert.equal(g.deadline, 100)
  g.runners[1].used = true
  g = tick(g, 1)
  assert.equal(g.last[0].timeout, true)
  assert.equal(g.runners[1].pos, 0)
  assert.equal(g.runners[1].slow, 0)
  assert.equal(tick(g).turn, 2)
})
test('all six cash tactics obey their conditions and use one card', () => {
  for (const [id, die, pos, move] of [
    ['03', 4, 0, 5],
    ['04', 1, 0, 1],
    ['05', 3, 0, 3],
    ['06', 4, 0, 4],
    ['10', 2, 0, 4],
    ['10', 4, 0, 4],
    ['12', 2, 12, 4],
    ['12', 2, 11, 2],
  ]) {
    const s = race(),
      tacticId = 'tactic_' + id
    assert.ok(descriptions[tacticId])
    s.runners[0].used = true
    s.runners[0].pos = pos
    if (id === '05') s.runners[0].slow = 3
    s.players[0].hand = [tacticId]
    const g = act(s, 0, 'roll', { die, tacticId, target: ['04', '06'].includes(id) ? 1 : null })
    assert.equal(g.last[0].move, move)
    assert.deepEqual(g.discard, [tacticId])
    assert.deepEqual(g.players[0].hand, [])
    if (id === '06') {
      g.runners[1].used = true
      assert.equal(tick(tick(g), 4).last[0].move, 2)
      assert.equal(tick(tick(g), 3).last[0].move, 3)
    }
  }
})
test('settle a rival win once, rotate the opener, settle a loss and reset the bank', () => {
  let g = race()
  for (const r of g.runners) r.used = true
  g.runners[1].pos = 17
  while (g.phase !== 'HEAT_SETTLEMENT') g = tick(g, 5)
  assert.equal(g.finish[0], 1)
  assert.equal(g.results[0].rows[0].returned, 1250)
  assert.deepEqual(
    g.players.map((p) => p.score),
    [2150, 1300],
  )
  g = pick(act(g, 0, 'next'))
  assert.equal(g.first, 1)
  assert.equal(g.players[0].bet, undefined)
  g = act(g, 0, 'bet', { target: 3, stake: 500 })
  g = act(g, 1, 'bet', { stake: 0 })
  g.runners[1].pos = 17
  while (g.phase !== 'MATCH_END') g = tick(g, 6)
  assert.equal(g.results[1].rows[0].returned, 0)
  assert.equal(g.results[1].rows[0].total, 1650 + g.results[1].rows[0].prize)
  assert.deepEqual(g.winners, champions(g.players))
  g = act(g, 0, 'rematch')
  assert.ok(g.cash)
  assert.deepEqual(
    g.players.map((p) => p.score),
    [1000, 1000],
  )
})
test('six races, six players, automatic rolls, seats and bank conservation', () => {
  let g = start(6, 6)
  for (let heat = 1; heat <= 6; heat++) {
    assert.equal(g.first, heat - 1)
    for (let i = 0; i < 6; i++) g = act(g, i, 'bet', { target: i, stake: 25 })
    for (let j = 0; j < 230 && g.phase.startsWith('ROUND_'); j++) g = tick(g, 1 + (j % 6))
    assert.equal(g.finish.length, 6)
    for (const [i, r] of g.results.at(-1).rows.entries()) {
      assert.equal(g.players[i].score, r.opening + r.prize + r.returned - r.stake)
    }
    if (heat !== 6) g = pick(act(g, 0, 'next'))
  }
  assert.equal(g.phase, 'MATCH_END')
})
test('graded meetings pay by field size, reveal amounts only, and preserve stable plans over six races', () => {
  for (let n = 2; n <= 6; n++) {
    let g = lobby('ABCD12', false)
    for (let i = 0; i < n; i++)
      g = act(g, null, 'seat', { cash: true, meeting: true, player: { uid: String(i), name: 'Rider ' + i } })
    for (let i = 1; i < n; i++) g = act(g, i, 'ready')
    assert.equal(g.heats, 6)
    assert.equal(g.players[0].score, 20000)
    g = act(g, 0, 'start_match', { seed: 77 })
    assert.equal(new Set(g.programme).size, 6)
    const plan = [6, 4, 2, 5, 1, 3]
    for (const invalid of [[1, 1, 2, 3, 4, 5], [], [0, 1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 7]])
      assert.throws(() => act(g, 0, 'select_horse', { id: g.players[0].candidates[0], plan: invalid }))
    for (let heat = 1; heat <= 6; heat++) {
      for (let i = 0; i < n; i++) g = act(g, i, 'select_horse', { id: g.players[i].candidates[0], plan })
      assert.equal(g.runners.length, n)
      assert.equal(new Set(g.runners.map((r) => r.lane)).size, n)
      assert.equal(g.runners[g.first].lane, Math.min(...g.runners.map((r) => r.lane)))
      assert.equal(g.runners[0].grade, plan[heat - 1])
      assert.deepEqual(project(g, 0).own.plan, plan)
      assert.ok(!JSON.stringify(project(g, -1)).includes('"plan"'))
      for (const s of [-1, 1.5, g.players[0].score + 1, '3000'])
        assert.throws(() => act(g, 0, 'bet', { stake: s, target: g.first }))
      const winner = g.first
      for (let i = 0; i < n; i++)
        g = act(g, i, 'bet', i === 1 ? { stake: 0 } : { stake: 3127, target: winner })
      const observer = project(g, -1)
      assert.equal(observer.players[0].stake, 3127)
      assert.equal(observer.players[1].stake, 0)
      assert.ok(!JSON.stringify(observer).includes('"runner":'))
      assert.equal(g.turn, winner)
      g.runners[winner].pos = 17
      while (g.phase.startsWith('ROUND_')) g = tick(g, 4)
      const rows = g.results.at(-1).rows
      const count = n === 2 ? 1 : n <= 4 ? 2 : 3
      assert.equal(rows.filter((r) => r.prize > 0).length, count)
      assert.equal(rows[1].returned, 0)
      const odds = 2 + 2 * (plan[heat - 1] - 1) + g.runners[winner].lane - 1
      assert.equal(rows[0].returned, (1 + odds) * 3127)
      assert.equal(rows[0].total, rows[0].opening + 3127 * odds + rows[0].prize)
      if (heat < 6) g = act(g, 0, 'next')
    }
    assert.equal(g.phase, 'MATCH_END')
    g = act(g, 0, 'rematch')
    assert.equal(g.players[0].score, 20000)
    assert.equal(g.programme, undefined)
    assert.ok(g.meeting)
  }
})
