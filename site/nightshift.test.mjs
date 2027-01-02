import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh, story, trials, guns, classes } from './nightshift/data.mjs'
import { build, step, reward, reload, swap, special } from './nightshift/battle.mjs'

const idle = { x: 1000, y: 550, dir: 0, fire: false }
function run(g, seconds, input = idle) {
  for (let i = 0; i < Math.round(seconds * 120) && !g.finished; i++) step(g, input, 1 / 120)
}

test('all missions and trials start on platforms and remain in bounds', () => {
  assert.equal(story.length, 15)
  assert.equal(trials.length, 15)
  for (const spec of [...story.map((m) => m.slice(0, 6)), ...trials]) {
    const g = build(spec, fresh())
    if (g.mode === 'raid') assert.equal(g.objects.filter((b) => b.type === 'cell').length, 3)
    if (g.mode === 'boss') assert.equal(g.people.filter((b) => b.boss).length, 1)
    for (const a of g.objects) {
      assert.ok(
        g.lanes.some(([x, y, w]) => a.x >= x && a.x <= x + w && a.y === y),
        spec[0],
      )
    }
    run(g, 8)
    for (const a of g.people) assert.ok(a.x > 0 && a.x < 1280 && a.y >= 157 && a.y <= 640, spec[0])
  }
})
test('jump, drop, fire, reload and swap with independent magazines', () => {
  const g = build(['Practice', 0, 'squad', 5, 0, 1], fresh())
  const a = g.me
  a.jumpBuffer = 0.1
  run(g, 1)
  assert.equal(a.y, 495)
  a.drop = true
  run(g, 0.5)
  assert.equal(a.y, 640)
  run(g, 0.05, { ...idle, fire: true })
  assert.equal(a.ammo[0], guns[0][4] - 1)
  swap(g)
  assert.equal(a.slot, 1)
  assert.equal(a.ammo[1], guns[9][4])
  swap(g)
  reload(g)
  run(g, 1)
  assert.equal(a.ammo[0], guns[0][4])
})
test('each class earns and consumes its own special', () => {
  for (let role = 0; role < classes.length; role++) {
    const g = build(story[0].slice(0, 6), { ...fresh(), role })
    special(g)
    assert.equal(g.uses, 0)
    g.me.hp = 10
    g.me.charge = 1
    special(g)
    assert.equal(g.uses, 1)
    assert.equal(g.me.charge, 0)
    assert.ok(
      [
        g.me.rage,
        g.objects.some((o) => o.owner === g.me),
        g.me.hp === g.me.max,
        g.me.cloak,
        g.me.guard === 6,
      ][role],
    )
    run(g, 1)
  }
})
test('one uncontested uplink second wins and only the first clear advances the campaign', () => {
  const p = fresh(),
    g = build(['Link', 1, 'zone', 1, 0, 1], p)
  Object.assign(g.me, g.zone)
  g.people[1].dead = 2
  run(g, 1.2)
  assert.ok(g.win)
  const first = reward(p, g, 'story', 0)
  const repeat = reward(p, g, 'story', 0)
  assert.equal(p.done, 1)
  assert.ok(first.cash > repeat.cash)
  reward(p, g, 'trials', 1)
  reward(p, g, 'trials', 1)
  assert.deepEqual(p.stars, [1])
})
test('a boss counters damage with two temporary shields and can be defeated', () => {
  const g = build(['Duel', 2, 'boss', 5, 0, 1], fresh(), 0)
  const boss = g.people[1]
  Object.assign(boss, {
    x: 200,
    fireDelay: 999,
    guard: 0,
    max: 120,
    hp: 120,
    shield: 0,
    think: 999,
    leap: 999,
    target: g.me,
  })
  Object.assign(g.me, { guard: 30 })
  run(g, 8, { ...idle, x: 200, y: 600, fire: true })
  assert.equal(boss.phase, 2)
  assert.ok(g.win)
})
test('a failed last stand awards no mission or challenge clear', () => {
  const p = fresh(),
    g = build(trials[5], p)
  g.me.deaths = 1
  step(g, idle, 1 / 120)
  assert.equal(g.win, false)
  reward(p, g, 'trials', 5)
  assert.deepEqual(p.stars, [])
  assert.equal(p.done, 0)
})
