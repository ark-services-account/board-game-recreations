import test from 'node:test'
import assert from 'node:assert/strict'
import {
  circuitRoutes,
  circuitEdges,
  cellKey,
  line,
  progress,
  remaining,
  completed,
  inFront,
  samplePath,
  coursePoint,
  closing,
} from './racing/circuit.mjs'
import { lobby, transition, project } from './racing/game.mjs'
import { openBook, payout } from './racing/book.mjs'
const at = (pos, lane = 1, grade = 6) => ({ pos, lane, grade })
const straight = (r, die) =>
  circuitRoutes([r], 0, die, die).find((x) => x.path.every((c) => c.lane === r.lane))
test('each bend has one cell per lane number and the second red crossing finishes', () => {
  for (let lane = 1; lane <= 6; lane++) {
    let r = at(0, lane, 0)
    const bends = [11, 17, 29, 35]
    const counts = bends.map(() => 0)
    for (let i = 1; i <= 44 + 4 * lane; i++) {
      const next = straight(r, 1)
      assert.equal(next.pos, i)
      const bend = bends.indexOf(Math.floor(progress(next)))
      if (bend >= 0 && i !== line(lane)) counts[bend]++
      assert.equal(completed(next), i === 44 + 4 * lane)
      assert.equal(closing(next), i > 32 + 4 * lane)
      assert.equal(remaining(next), 44 + 4 * lane - i)
      r = at(next.pos, lane, 0)
    }
    assert.deepEqual(counts, [lane, lane, lane, lane])
    assert.equal(straight(at(11, lane), 1).pos, 12)
    assert.equal(straight(at(line(lane) - 1, lane), 6).pos, line(lane))
  }
})
test('the printed rails bound exactly one lap of playable cells', () => {
  for (let lane = 1; lane <= 6; lane++) {
    const edges = circuitEdges(lane)
    assert.equal(edges.length, 32 + 4 * lane)
    edges.forEach((q, i) => {
      const end = edges[i + 1] ?? 36
      assert.equal((q + end) / 2, progress(at(i + 1, lane)))
    })
  }
})
test('staggered edges connect at both ends of each turn, never diagonally', () => {
  const edges = circuitRoutes([at(12)], 0, 1, 1)
  assert.deepEqual(
    edges
      .filter((r) => r.lane === 2)
      .map((r) => r.pos)
      .sort(),
    [12, 13],
  )
  for (let lane = 1; lane <= 6; lane++) {
    for (let pos = 0; pos < line(lane); pos++) {
      const r = at(pos, lane),
        a = progress(r)
      for (const die of [1, 6]) {
        const options = circuitRoutes([r], 0, die, 1)
        for (const choice of options) {
          const end = choice.path[1],
            b = progress(end)
          if (end.lane !== lane) {
            assert.ok(end.lane === lane + 1 || (die === 6 && end.lane === lane - 1))
            assert.equal(Math.floor(a), Math.floor(b))
          }
          for (const t of [0, 0.5, 1]) {
            const v = samplePath([r, end], t)
            const point = coursePoint(v.q, v.lane)
            assert.ok(point.every(Number.isFinite))
            if (t === 0.5) {
              assert.ok(Math.abs(a - v.q) <= 0.500001 && Math.abs(b - v.q) <= 0.500001)
            }
          }
        }
      }
    }
  }
})
test('a lapped runner blocks the same printed square and must be dodged', () => {
  const g = [at(37), at(2)]
  assert.equal(inFront(g, 0), 1)
  assert.equal(circuitRoutes(g, 0, 1, 1).length, 1)
  assert.equal(circuitRoutes(g, 0, 1, 1)[0].lane, 2)
  assert.equal(circuitRoutes([at(38), at(2)], 0, 1, 1).find((x) => x.lane === 1).blocks, 1)
  assert.equal(circuitRoutes([at(57, 6), at(2, 6)], 0, 3, 3)[0].stuck, true)
  assert.equal(inFront([at(11), at(48)], 0), -1)
})
test('marked grades double once on landing only, with no fresh inward move', () => {
  for (let grade = 1; grade <= 6; grade++) {
    for (const [pos, zone, grades] of [
      [8, 'EP', [1, 2, 3]],
      [22, 'QU', [1, 2, 4, 5]],
      [29, 'FW', [1, 3, 4, 6]],
    ]) {
      const c = straight(at(pos - 1, 1, grade), 1)
      assert.equal(c.bonus, grades.includes(grade) ? zone : null)
      assert.equal(c.pos, pos + Number(grades.includes(grade)))
    }
    assert.equal(straight(at(43, 1, grade), 1).bonus, null)
  }
  const routes = circuitRoutes([at(4, 4, 1)], 0, 6, 6)
  assert.ok(routes.some((x) => x.bonus && x.path.length === 13))
  for (const { path } of routes) assert.ok(path.slice(1).filter((c, i) => c.lane < path[i].lane).length <= 1)
})
test('all printed odds and stake returns use the initial draw', () => {
  const expected = [
    [1, 2, 3, 4, 5, 6],
    [2, 4, 6, 8, 10, 12],
    [3, 6, 9, 12, 15, 18],
    [4, 8, 12, 16, 20, 25],
    [5, 10, 15, 20, 25, 33],
    [6, 12, 18, 25, 33, 50],
  ]
  for (let lane = 1; lane <= 6; lane++)
    for (let grade = 1; grade <= 6; grade++) {
      const g = {
        circuit: true,
        meeting: true,
        players: [{}, {}],
        runners: [at(0, lane, grade)],
        finish: [0],
        programme: [0],
        heat: 1,
      }
      openBook(g)
      g.runners[0].lane = 1
      const p = { score: 20000, bet: { runner: 0, stake: 20000 }, correct: 0, wins: 0 }
      const receipt = payout(g, p, 1)
      assert.equal(receipt.returned, 20000 * (1 + expected[lane - 1][grade - 1]))
      assert.equal(p.score, receipt.returned)
    }
})
test('automated solo and 2 to 6 seat meetings end without sharing turf or paying twice', () => {
  for (let n = 1; n <= 6; n++) {
    let g = lobby('TRACKS', n === 1)
    const act = (type, i = 0, args = {}) => {
      g = transition(g, { type, i, now: type === 'tick' ? g.deadline : 1, ...args })
    }
    for (let i = 0; i < n; i++)
      act('seat', i, {
        cash: true,
        meeting: true,
        lanes: true,
        circuit: true,
        player: { uid: String(i), name: 'Runner ' + i },
      })
    for (let i = 1; i < n; i++) act('ready', i)
    act('start_match', 0, { seed: n })
    for (let h = 0; h < g.heats; h++) {
      if (h) act('next')
      for (let i = 0; i < n; i++)
        act('select_horse', i, { id: g.players[i].candidates[0], plan: [1, 2, 3, 4, 5, 6].slice(0, g.heats) })
      for (let i = 0; i < n; i++) act('bet', i, { stake: 0 })
      assert.ok(project(g, 0).circuit)
      for (let t = 0; t < 1200 && g.phase.startsWith('ROUND_'); t++) {
        act('tick', 0, { die: 1 + ((Math.floor(t / 2) + Math.floor(t / 13)) % 6) })
        const cells = g.runners.filter((r) => !completed(r)).map((r) => cellKey(r))
        assert.equal(new Set(cells).size, cells.length)
      }
      assert.equal(g.results.length, h + 1)
      assert.equal(g.finish.length, g.runners.length)
    }
    assert.equal(g.phase, 'MATCH_END')
  }
})
