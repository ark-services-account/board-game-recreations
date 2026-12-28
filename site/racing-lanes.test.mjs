import test from 'node:test'
import assert from 'node:assert/strict'
import { lobby, transition, project } from './racing/game.mjs'
import { laneRoutes, traceRoute, laneOffset } from './racing/course.mjs'
import board from './racing/board.json' with { type: 'json' }
const cell = (pos, lane) => ({ pos, lane })
const act = (s, i, type, args = {}) => transition(s, { i, type, now: 1, ...args })
const tick = (s, die = 3) => transition(s, { type: 'tick', now: s.deadline, die })
function meeting(n = 2, seed = 42) {
  let g = lobby('ABC123', n === 1)
  for (let i = 0; i < n; i++)
    g = act(g, null, 'seat', {
      cash: true,
      meeting: true,
      lanes: true,
      player: { uid: String(i), name: 'Seat ' + i },
    })
  for (let i = 1; i < n; i++) g = act(g, i, 'ready')
  g = act(g, 0, 'start_match', { seed })
  return open(g)
}
function open(g) {
  for (const [i, p] of g.players.entries())
    g = act(g, i, 'select_horse', { id: p.candidates[0], plan: [1, 2, 3, 4, 5, 6].slice(0, g.heats) })
  for (let i = 0; i < g.players.length; i++) g = act(g, i, 'bet', { stake: 100, target: 0 })
  return g
}
function fixture(...positions) {
  const g = meeting(positions.length)
  g.turn = 0
  positions.forEach(([pos, lane], i) => Object.assign(g.runners[i], { pos, lane, draw: lane, used: true }))
  return g
}

test('full routes use adjacent unoccupied cells, respect the natural die and cannot reverse', () => {
  for (let lane = 1; lane <= 6; lane++)
    for (let die = 1; die <= 6; die++)
      for (let steps = 0; steps <= 11; steps++) {
        const runners = [cell(5, lane), cell(6, 3), cell(6, 4), cell(7, 5), cell(8, 2)]
        const routes = laneRoutes(board, runners, 0, die, steps)
        assert.ok(routes.length)
        assert.equal(routes.length, new Set(routes.map((r) => r.lane + '-' + r.pos)).size)
        for (const r of routes) {
          assert.equal(r.stuck, r.path.length - 1 < steps)
          let inward = 0,
            prev = 0
          for (let j = 1; j < r.path.length; j++) {
            const a = r.path[j - 1],
              b = r.path[j],
              diff = b.lane - a.lane
            assert.ok(b.lane >= 1 && b.lane <= 6 && b.pos >= a.pos)
            assert.equal(Math.abs(diff) + b.pos - a.pos, 1)
            assert.ok(!runners.some((x) => x.pos === b.pos && x.lane === b.lane))
            assert.ok(!diff || diff !== -prev)
            prev = diff
            if (diff < 0) inward++
          }
          assert.ok(inward <= (die === 6 ? 1 : 0))
        }
      }
  const open = [cell(0, 3)]
  assert.ok(!laneRoutes(board, open, 0, 5, 6).some((r) => r.lane < 3))
  assert.ok(laneRoutes(board, open, 0, 6, 3).some((r) => r.lane === 2 && r.pos === 2))
})
test('step around a blocker, interpolate every edge, and stop if completely trapped', () => {
  const start = fixture([2, 4], [3, 4], [2, 6])
  const g = act(start, 0, 'roll', { die: 3 })
  const best = project(g, 0).own.routes[0]
  assert.deepEqual(best.path, [cell(2, 4), cell(2, 5), cell(3, 5), cell(4, 5)])
  assert.deepEqual(traceRoute(board, best.path, 1 / 3), { pos: 2, d: laneOffset(board, 4) })
  assert.deepEqual(traceRoute(board, best.path, 0.5), { pos: 2.5, d: laneOffset(board, 4) })
  const boxed = act(fixture([2, 5], [2, 6], [3, 5]), 0, 'roll', { die: 4 })
  assert.equal(boxed.phase, 'ROUND_RESOLVE')
  assert.equal(boxed.runners[0].pos, 2)
  assert.ok(boxed.last[0].notes.includes('Boxed in'))
  assert.equal(act(fixture([2, 6], [3, 6]), 0, 'roll', { die: 6 }).phase, 'ROUND_ROUTE')
})
test('confirmed block costs the following horse a step and preserves the original odds and draw', () => {
  const initial = fixture([2, 1], [3, 2])
  const plan = act(initial, 0, 'roll', { die: 3 })
  const choice = project(plan, 0).own.routes.find((r) => r.pos === 4 && r.lane === 2)
  assert.equal(choice.blocks, 1)
  const moved = act(plan, 0, 'move', choice)
  assert.equal(moved.runners[0].draw, 1)
  assert.equal(moved.runners[0].odds, initial.runners[0].odds)
  assert.equal(moved.runners[0].lane, 2)
  assert.ok(moved.last[0].notes.includes('Blocks #2'))
  const response = act(tick(moved), 1, 'roll', { die: 2 })
  assert.deepEqual(project(response, 1).own.routes[0].path, [cell(3, 2), cell(3, 3), cell(4, 3)])
})
test('pending rolls persist through pause and reconnect, reject forged actions and default once', () => {
  const s = fixture([3, 3], [7, 2])
  s.players[0].hand = ['tactic_03']
  const g = act(s, 0, 'roll', { die: 5, tacticId: 'tactic_03' })
  assert.equal(g.phase, 'ROUND_ROUTE')
  assert.equal(g.last[0].steps, 6)
  assert.equal(g.runners[0].pos, 3)
  assert.deepEqual(g.players[0].hand, [])
  assert.ok(!project(g, 1).own.routes)
  assert.equal(project(g, -1).own, null)
  assert.throws(() => act(g, 1, 'move', cell(9, 3)))
  assert.throws(() => act(g, 0, 'roll', { die: 6 }))
  for (const move of [cell(3, 3), cell(8, 2), cell(9, 4), cell(9, '3'), cell(99, 3), cell(4, 7)])
    assert.throws(() => act(g, 0, 'move', move))
  const paused = act(g, 0, 'pause')
  assert.throws(() => act(paused, 0, 'move', cell(9, 3)))
  const resumed = act(JSON.parse(JSON.stringify(paused)), 0, 'pause')
  assert.deepEqual(project(resumed, 0).own.routes, project(g, 0).own.routes)
  const done = tick(resumed, 1)
  assert.equal(done.last[0].die, 5)
  assert.equal(done.last[0].timeout, true)
  assert.equal(done.runners[0].pos, 9)
  assert.throws(() => act(done, 0, 'move', cell(9, 3)))
  assert.equal(tick(done).turn, 1)
})
test('finish stops a route immediately, frees the square, and two horses can finish in the same lane', () => {
  const g = fixture([17, 6], [16, 6])
  const first = act(g, 0, 'roll', { die: 5 })
  const second = act(tick(first), 1, 'roll', { die: 4 })
  assert.deepEqual(first.last[0].path, [cell(17, 6), cell(18, 6)])
  assert.deepEqual(second.finish, [0, 1])
  assert.equal(tick(second).phase, 'HEAT_SETTLEMENT')
})
test('solo and multiplayer lane races progress with all players away, without collisions or duplicate payouts', () => {
  for (let n = 1; n <= 6; n++) {
    let g = meeting(n, n)
    for (let t = 0; t < 1200 && g.phase !== 'MATCH_END'; t++) {
      if (g.phase === 'HEAT_SETTLEMENT') g = open(act(g, 0, 'next'))
      else g = tick(g, (t % 6) + 1)
      const onCourse = g.runners.filter((r) => r.pos !== 18)
      assert.equal(new Set(onCourse.map((r) => r.pos + '/' + r.lane)).size, onCourse.length)
    }
    assert.equal(g.phase, 'MATCH_END')
    assert.equal(g.results.length, g.heats)
    assert.equal(g.finish.length, g.runners.length)
    assert.ok(act(g, 0, 'rematch').lanes)
  }
})
