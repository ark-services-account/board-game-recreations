import assert from 'node:assert/strict'
import test from 'node:test'
import { transition, project, card, champions, botPace } from './racing/game.mjs'
import { start, simulate } from './racing/simulate.mjs'
import { point, destinations, regionAt, laneOffset, jumpHeight } from './racing/course.mjs'
import config from './racing/config.json' with { type: 'json' }
import board from './racing/board.json' with { type: 'json' }
import horses from './racing/horses.json' with { type: 'json' }

test('six lanes stay separated through the turns and end at a distinct finish line', () => {
  assert.equal(board.track.lanes, 6)
  const [sx, sz] = point(board, 0),
    [fx, fz] = point(board, board.sectors)
  assert.ok(fx > sx + 2)
  assert.equal(sz, fz)
  const laneWidth = board.track.width / board.track.lanes
  for (let j = 0; j <= board.sectors * 24; j++) {
    const pos = j / 24
    const [x, z, a] = point(board, pos)
    const [u, v, heading] = point(board, pos + 0.00001)
    assert.ok(Math.hypot(x - u, z - v) < 0.0001)
    assert.ok(Math.cos(a - heading) > 0.99999)
    if (pos < board.sectors)
      assert.equal(regionAt(board, Math.floor(pos)), board.regions[Math.floor(pos / 6)])
    for (let i = 0; i < board.track.lanes; i++) {
      const d = laneOffset(board, i)
      const [px, pz] = point(board, pos, d)
      assert.ok(Math.abs(px) < 10 && Math.abs(pz) < 6.35)
      assert.ok(Math.abs(Math.hypot(px - x, pz - z) - Math.abs(d)) < 1e-8)
      if (i > 0) {
        const [prevX, prevZ] = point(board, pos, laneOffset(board, i - 1))
        assert.ok(Math.abs(Math.hypot(px - prevX, pz - prevZ) - laneWidth) < 1e-8)
      }
    }
  }
})
test('fences are cleared between moves and never underneath resting horses', () => {
  for (const pos of board.hurdles) {
    assert.equal(pos % 1, 0.5)
    assert.ok(jumpHeight(board, pos) > 0.3)
    assert.equal(jumpHeight(board, pos - 0.15), jumpHeight(board, pos + 0.15))
  }
  for (let i = 0; i <= board.sectors; i++) assert.equal(jumpHeight(board, i), 0)
})
test('track suggestions include bonuses, pace restrictions and all moves across the finish', () => {
  const h = horses.find((h) => h.opening_bonus)
  const preview = (pos, stamina, effect, used = false) =>
    destinations(board, config, h, { pos, stamina, used }, effect)
  assert.deepEqual(
    preview(0, 1, 'hold_advance').map((m) => m.sector),
    [3, 3],
  )
  assert.deepEqual(
    preview(0, 2, 'advance_1', true).map((m) => m.sector),
    [2, 3, 5],
  )
  assert.deepEqual(
    preview(11, 2, 'late_advance').map((m) => m.sector),
    [12, 13, 15],
  )
  assert.deepEqual(
    preview(12, 2, 'late_advance').map((m) => m.sector),
    [15, 16, 18],
  )
  assert.deepEqual(
    preview(17, 2).map((m) => m.sector),
    [18, 18, 18],
  )
  assert.deepEqual(preview(18, 5), [])
})
const act = (g, i, type, args = {}) => transition(g, { i, type, now: 1, ...args })
const tick = (g) => transition(g, { type: 'tick', now: g.deadline })
const lock = (g, i, pace = 'cruise', tacticId, target) =>
  act(g, i, 'commit_round', { pace, tacticId, target })
function field(n = 4) {
  let g = start(n)
  for (const [i, p] of g.players.entries()) g = act(g, i, 'select_horse', { id: p.candidates[0] })
  return g
}
function round(n = 4) {
  let g = field(n)
  for (const [i] of g.players.entries()) g = act(g, i, 'commit_forecast', { target: 0 })
  g.runners.forEach((r) => {
    r.used = true
  })
  return g
}
function run(g, actions) {
  for (const [i, args] of actions.entries()) {
    if (g.finish.includes(i)) continue
    if (args?.[1]) g.players[i].hand = [args[1]]
    g = lock(g, i, ...(args || []))
  }
  return g
}
test('private draft and commitments never reach another player or a spectator', () => {
  let g = start(6)
  assert.equal(new Set(g.players.flatMap((p) => p.candidates)).size, 12)
  assert.equal(g.players.flatMap((p) => p.hand).length, 18)
  g = act(g, 0, 'select_horse', { id: g.players[0].candidates[0] })
  assert.throws(() => act(g, 0, 'select_horse', { id: g.players[0].candidates[1] }))
  assert.equal(project(g, 1).runners.length, 0)
  assert.equal(project(g, -1).own, null)
  assert(!JSON.stringify(project(g, -1)).includes(g.players[0].pick))
  g = round()
  g = lock(g, 0, 'surge')
  const other = project(g, 1)
  assert.equal(other.own.choice, null)
  assert(!JSON.stringify(other).includes('surge'))
  assert(!('hand' in other.players[0]))
  assert(!('forecast' in other.players[0]))
  assert.equal(project(g, 0).own.choice.pace, 'surge')
  assert.throws(() => lock(g, 0))
  assert.throws(() => act(g, 1, 'commit_forecast', { target: 2 }))
  assert.throws(() => act(g, 1, 'settings', { heats: 2 }))
})
test('fillers are unique, follow pace policy, and finish automatically', () => {
  let g = round(2)
  assert.equal(new Set(g.runners.map((r) => r.id)).size, 4)
  assert.equal(g.runners.filter((r) => r.bot).length, 2)
  assert.equal(botPace({ pos: 15, stamina: 0 }), 'hold')
  assert.equal(botPace({ pos: 12, stamina: 2 }), 'surge')
  assert.equal(botPace({ pos: 11, stamina: 2 }), 'cruise')
  g.runners[0].pos = g.runners[1].pos = 17
  g = run(g, [[], []])
  while (g.phase === 'ROUND_RESOLVE') g = tick(g)
  assert.equal(g.phase, 'HEAT_SETTLEMENT')
  assert.equal(g.players.length, 2)
  assert.equal(g.results[0].rows.length, 2)
  assert.equal(g.finish.length, 4)
})
test('stamina limits, conditional misses, frozen decisions and deadline default', () => {
  let g = round()
  g.runners[0].stamina = 1
  g.players[0].hand = ['tactic_02']
  assert.throws(() => lock(g, 0, 'surge', 'tactic_02'))
  assert.throws(() => lock(g, 0, 'toString'))
  assert.throws(() => lock(g, 0, 'hold', 'tactic_01'))
  assert.throws(() => lock(g, 0, 'hold', 'tactic_02', 1))
  assert.throws(() => act(g, 0, 'commit_round', { now: g.deadline, pace: 'surge' }))
  g = run(g, [['hold', 'tactic_02'], ['hold'], ['hold', 'tactic_08'], ['surge', 'tactic_11']])
  assert.deepEqual(
    g.runners.map((r) => r.stamina),
    [4, 5, 5, 4],
  )
  assert.deepEqual(
    g.runners.map((r) => r.pos),
    [1, 1, 2, 4],
  )
  g = tick(g)
  g = run(g, [
    ['cruise', 'tactic_12'],
    ['cruise', 'tactic_10'],
    ['hold', 'tactic_10'],
  ])
  g = tick(g)
  assert.deepEqual(
    g.last.map((m) => m.move),
    [2, 2, 2, 2],
  )
  assert(g.last[3].timeout)
  assert.equal(g.players[0].hand.length, 0)
  g = tick(g)
  g.runners[0].pos = 12
  assert.equal(run(g, [['surge', 'tactic_12'], [], [], []]).last[0].move, 6)
})
test('shield blocks the first effective attack by seat regardless of arrival, zero floor and target validation', () => {
  let g = round()
  const ids = ['tactic_06', 'tactic_04', 'tactic_04', 'tactic_05']
  g.players.forEach((p, i) => (p.hand = [ids[i]]))
  assert.throws(() => lock(g, 0, 'hold', ids[0], 0))
  assert.throws(() => lock(g, 0, 'hold', ids[0], 4))
  assert.throws(() => lock(g, 0, 'hold', ids[0]))
  const resolve = (pace) =>
    [3, 2, 1, 0].reduce((s, i) => lock(s, i, i === 3 ? pace : 'hold', ids[i], i === 3 ? null : 3), g)
  let r = resolve('surge')
  assert.deepEqual(r.last[0].notes, ['Blocked'])
  assert.equal(r.last[3].move, 2)
  r = resolve('hold')
  assert.deepEqual(r.last[0].notes, ['No Surge'])
  assert.deepEqual(r.last[1].notes, ['Blocked'])
  assert.equal(r.last[3].move, 0)
  assert.equal(
    run(round(), [['hold', 'tactic_04', 3], ['hold', 'tactic_04', 3], [], ['hold']]).last[3].move,
    0,
  )
})
test('all affinities trigger exactly once, including when staying in a region', () => {
  let g = round(3)
  g.runners
    .slice(0, 3)
    .forEach((r, i) => Object.assign(r, { id: ['copper', 'fern', 'silver'][i], used: false, pos: i * 6 }))
  g = run(g, [['hold'], ['hold'], ['hold']])
  assert.deepEqual(
    g.last.slice(0, 3).map((m) => m.move),
    [2, 2, 2],
  )
  g = run(tick(g), [['hold'], ['hold'], ['hold']])
  assert.deepEqual(
    g.last.slice(0, 3).map((m) => m.move),
    [1, 1, 1],
  )
})
test('finish uses overshoot, stamina and the seeded tie order, then freezes positions', () => {
  let g = round()
  g.runners.forEach((r) => (r.pos = 16))
  g.tie = g.runners.map((r) => r.id).reverse()
  g.runners[1].stamina = 1
  g = run(g, [['cruise'], ['cruise'], ['cruise'], ['surge']])
  assert.deepEqual(g.finish, [3, 2, 0, 1])
  g = round()
  g.runners[0].pos = 17
  g = tick(run(g, [[], [], [], []]))
  assert.throws(() => lock(g, 0))
  g.players[1].hand = ['tactic_04']
  assert.throws(() => lock(g, 1, 'hold', 'tactic_04', 0))
  g.round = 25
  g = run(g, [null, [], ['surge'], ['hold']])
  assert.equal(g.runners[0].pos, 18)
  assert.deepEqual(g.finish, [0, 2, 1, 3])
  assert.equal(tick(g).phase, 'HEAT_SETTLEMENT')
})
test('forecasts pay independently after early finish and match ties resolve in priority order', () => {
  let g = round()
  g.players[1].forecast = 1
  g.players[2].forecast = 1
  g.runners[0].pos = 16
  g.runners[1].pos = 14
  g = run(g, [
    ['hold', 'tactic_07'],
    ['cruise', 'tactic_09'],
    ['hold', 'tactic_01'],
    ['cruise', 'tactic_07'],
  ])
  g = tick(g)
  g = run(g, [['hold', 'tactic_01'], ['hold', 'tactic_01'], [], []])
  g = tick(g)
  g.round = 25
  g = tick(run(g, [null, [], [], []]))
  const rows = g.results[0].rows
  assert.deepEqual(
    rows.map((r) => r.bonus),
    [3, 2, 1, 0],
  )
  assert.equal(rows[0].total, 16)
  assert.deepEqual(rows.map((r) => r.finish).sort(), [1, 3, 5, 8])
  const a = { score: 10, correct: 1, wins: 1 }
  assert.deepEqual(champions([a, { ...a, correct: 0, wins: 3 }]), [0])
  assert.deepEqual(champions([a, { ...a, wins: 2 }]), [1])
  assert.deepEqual(champions([a, a]), [0, 1])
})
test('clock can pause across a restart, only the host controls it', () => {
  let g = round()
  assert.throws(() => act(g, 1, 'pause'))
  g = act(g, 0, 'pause', { now: 5000 })
  assert.equal(g.deadline, null)
  assert.throws(() => lock(g, 0))
  g = act(JSON.parse(JSON.stringify(g)), 0, 'pause', { now: 9000 })
  assert.equal(g.deadline, 39001)
})
test('complete deterministic matches for two through six players reconcile all rows', () => {
  for (let n = 2; n <= 6; n++)
    for (let seed = 1; seed <= 10; seed++) {
      const g = simulate(n, seed)
      assert.deepEqual(g, simulate(n, seed))
      assert.equal(g.phase, 'MATCH_END')
      assert.equal(g.results.length, 4)
      g.players.forEach((p, i) =>
        assert.equal(
          p.score,
          g.results.reduce((s, r) => {
            const a = r.rows[i]
            return s + a.finish + a.forecast + a.bonus
          }, 0),
        ),
      )
    }
  assert.equal(Object.keys(card).length, 12)
})
