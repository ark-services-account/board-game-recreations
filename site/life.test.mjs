import test from 'node:test'
import { cropAt, delivery, crossing } from './life/harvest.js'
import { canal, circuit, cycle, race } from './life/landscape.js'
import { cashEffect, roadOptions, advance, duration, progress, driveMs, wheelView, spinMs, settleMs } from './life/motion.mjs'
import assert from 'node:assert/strict'
import { begin, bot, choices, driver, play } from './life/game.mjs'
import { existsSync, readFileSync } from 'node:fs'

test('the plough, seedlings and harvested stubble follow the tractor across the field', () => {
  for (const u of [0.1, 0.3, 0.5, 0.7, 0.9]) {
    const stage = t => cropAt(delivery(t), u)
    assert.equal(stage(0).tilled, false)
    assert.equal(stage(10).tilled, true)
    assert.equal(stage(10).height, 0)
    assert.ok(stage(22).height > 0 && stage(22).height < 1)
    assert.equal(stage(33).ripe, 1)
    assert.equal(stage(33).height, 1)
    assert.equal(stage(44).cut, true)
    assert.equal(stage(44).height, 0)
    for (const t of [4, 15, 38]) {
      const day = delivery(t)
      const ahead = u < day.tractor
      if (t === 4) assert.equal(stage(t).tilled, !ahead)
      if (t === 15) assert.equal(stage(t).height > 0, ahead)
      if (t === 38) assert.equal(stage(t).cut, !ahead)
    }
  }
})

test('both quays wait for cargo and the bakery serves three shoppers after delivery', () => {
  for (let t = 52; t <= 56; t += 0.125) {
    assert.equal(delivery(t).truck, 1)
    assert.equal(delivery(t).hull, canal.west)
  }
  for (let t = 81; t <= 85; t += 0.125) assert.equal(delivery(t).hull, canal.east)
  assert.ok(Math.abs(delivery(72).hull - delivery(71.999).hull) < 0.001)
  assert.equal(delivery(89).cart, 0)
  assert.equal(delivery(93).bread, 1)
  for (const t of [25, 26, 27, 28]) {
    const {cart, bread, stock} = delivery(t)
    assert.equal(cart, 1)
    assert.equal(stock + bread, 1)
  }
  for (const [i, t] of [30, 35, 43, 50].entries()) {
    assert.ok(Math.abs(delivery(t).stock - (3 - i) / 3) < 1e-7)
  }
})

test('the traveller boards before each departure and walks continuously across the loop', () => {
  let previous = crossing(0)
  for (let i = 1; i < 4800; i++) {
    const now = crossing(i / 100)
    if (now.west > 0 && now.west < 1) assert.equal(now.walk, 0)
    assert.ok(Math.hypot(now.visitorX - previous.visitorX, now.visitorZ - previous.visitorZ) < .02)
    previous = now
  }
})

test('runners and cyclists stay on the painted straights and bends across the lap seam', () => {
  for (const track of [cycle, race]) {
    const { straight, bend } = track
    const lap = straight * 4 + 2 * Math.PI * bend
    for (let i = -1; i <= 200; i++) {
      const s = (i / 200) * lap
      const [x, z, yaw] = circuit(track, s)
      const distance = Math.hypot(Math.max(0, Math.abs(x) - straight), z)
      assert.ok(Math.abs(distance - bend) < 1e-8)
      const [nx, nz] = circuit(track, s + 0.0001)
      assert.ok(Math.abs((nx - x) * 10000 - Math.cos(yaw)) < 0.001)
      assert.ok(Math.abs((nz - z) * 10000 + Math.sin(yaw)) < 0.001)
    }
  }
})

const course = (...tiles) => ({
  nodes: tiles.map(([kind, v, target], id) => ({ kind, v, target, id, next: [id + 1] })),
  jobs: Array.from({ length: 10 }, (_, i) => ({ name: 'Job ' + i, degree: i < 3 })),
  salaries: Array.from({ length: 10 }, (_, i) => ({ v: i + 10, tax: i + 1 })),
  assets: [{ key: 'Boat', value: 40 }],
  cottage: 8,
})
const room = (b) => {
  const g = { players: [driver('A', {}), driver('B', {})] }
  begin(g, b)
  return g
}
const spin = (g, b, n, flags) => play(g, b, { key: 'spin', flags }, () => n)
test('paper cash changes distinguish loans from earnings', () => {
  assert.equal(cashEffect({ cash: 3, loans: 0 }, { cash: 18, loans: 1 }), -5)
  assert.equal(cashEffect({ cash: 3, loans: 0 }, { cash: 18, loans: 0 }), 15)
  assert.equal(cashEffect({ notes: 3 }, { notes: 6 }), 0)
})

test('road previews line up with the board and retain their server keys', () => {
  const b = { nodes: [{ next: [1, 2] }, { x: 4 }, { x: -3 }] }
  const g = { phase: 'route', turn: 0, players: [{ pos: 0 }], options: [{ key: '0' }, { key: '1' }] }
  assert.deepEqual(roadOptions(g, b).map((o) => o.key), ['1', '0'])
  assert.deepEqual(g.options.map((o) => o.key), ['0', '1'])
  g.phase = 'start'
  b.nodes[1].x = -4
  assert.deepEqual(roadOptions(g, b).map((o) => o.key), ['0', '1'])
  g.options.shift()
  assert.deepEqual(roadOptions(g, b), [{ key: '1' }])
  g.phase = 'move'
  assert.equal(roadOptions(g, b), g.options)
})

test('driving visits every space without braking between them and only my spin moves the camera', () => {
  const path = Array.from({ length: 9 }, (_, i) => i)
  const total = duration({ path })
  assert.equal(total, duration({}) + 8 * driveMs + settleMs)
  assert.equal(wheelView(spinMs, true), 1)
  for (const interval of [16, 90, 620]) {
    let ms = 0, last = 0
    const arrivals = []
    while (ms < total) {
      ms = advance(ms, interval, 8)
      const { index, u, landed } = progress(ms, 8)
      assert.equal(wheelView(ms, false), 0)
      assert.ok(index + u >= last)
      if (landed !== last) arrivals.push(landed)
      last = landed
    }
    assert.deepEqual(arrivals, path.slice(1))
  }
})
test('red stops and occupied spaces use the actual route for pacing', () => {
  const b = course(['start'], ['cash', 1], ['cash', 1], ['degree'])
  for (const roll of [1, 8]) {
    const g = room(b)
    g.phase = 'move'
    g.players[1].pos = 1
    spin(g, b, roll)
    const count = roll === 1 ? 2 : 3
    assert.equal(g.spin.path.length - 1, count)
    assert.equal(duration(g.spin), duration({}) + count * driveMs + settleMs)
  }
})
test('tied starts, tuition once, occupied squares and career stop', () => {
  const b = course(['start'], ['cash', 1], ['cash', 1], ['degree'], ['cash', 1])
  b.nodes[0].next = [1, 2]
  const g = room(b)
  for (const n of [5, 5, 9, 3]) spin(g, b, n)
  assert.equal(g.turn, 0)
  play(g, b, { key: '0' })
  const p = g.players[0]
  assert.deepEqual([p.cash, p.loans], [3, 1])
  g.players[1].pos = 2
  spin(g, b, 2)
  assert.equal(p.pos, 3)
  assert.equal(g.phase, 'career')
  for (const deck of ['jobs', 'pay']) {
    assert.equal(choices(g, b).length, 3)
    play(g, b, { key: deck === 'jobs' ? 'pick-2' : String(g[deck][2]) })
    assert.equal(g[deck].length, 9)
  }
  assert.ok(p.degree)
  assert.equal(g.phase, 'end')
})
test('career, university and replacement jobs deal three concealed slots, even with one eligible job', () => {
  const b = course(['start'], ['degree'], ['job'])
  for (const pos of [0, 1, 2]) for (const slot of [0, 1, 2]) {
    const g = room(b), p = g.players[0]
    g.jobs = [0, 1, 2, 7]
    g.pay = [5, 6, 7, 9]
    g.phase = pos ? 'move' : 'start'
    if (pos === 2) { p.pos = 1; spin(g, b, 1) }
    else if (pos) spin(g, b, pos)
    else play(g, b, { key: '1' })
    const cards = choices(g, b)
    assert.deepEqual(cards.map((o) => o.key), ['pick-0', 'pick-1', 'pick-2'])
    assert.ok(cards.every((o) => o.type === 'blind' && !o.detail))
    assert.throws(() => play(g, b, { key: '7' }))
    play(g, b, { key: cards[slot].key })
    assert.equal(p.job, pos === 1 ? slot : 7)
    assert.equal(p.salary, pos === 1 ? null : slot + 5)
    assert.equal(g.phase, ['move', 'salary', 'end'][pos])
    assert.ok(!g.jobs.includes(p.job))
  }
})

test('job bills go to their owner, and the matching career pays tax', () => {
  const b = course(['start'], ['cash', -8, '2'], ['tax'])
  const g = room(b)
  g.phase = 'move'
  const [a, rival] = g.players
  rival.salary = 6
  rival.job = 2
  spin(g, b, 1)
  assert.deepEqual([a.cash, a.loans, rival.cash], [15, 1, 11])
  g.phase = 'tax'
  spin(g, b, 3)
  assert.deepEqual([a.cash, rival.cash], [15, 4])
})
test('trade needs a buyer and a sale transfers exactly one card', () => {
  const b = course(['start'])
  const g = room(b)
  g.phase = 'end'
  const [a, rival] = g.players
  a.assets.push(g.deck.shift())
  assert.throws(() => play(g, b, { key: 'trade', asset: 0, price: 4, buyer: 1 }))
  play(g, b, { key: 'trade', asset: 0, price: 2, buyer: 1 })
  assert.equal(g.phase, 'trade')
  play(g, b, { key: 'yes' })
  assert.deepEqual([a.cash, a.assets, rival.cash, rival.assets], [5, [], 1, [0]])
})
test('marriage cancels movement and gifts are per rival', () => {
  const b = course(['start'], ['wedding'], ['cash', 7])
  const g = room(b)
  g.players.push(driver('C', {}), driver('D', {}))
  g.phase = 'move'
  spin(g, b, 10)
  assert.equal(g.phase, 'wedding')
  spin(g, b, 5)
  assert.deepEqual(
    g.players.map((p) => p.cash),
    [9, 1, 1, 1],
  )
})
test('retirement, bridge, shield and immediate scoring', () => {
  const b = course(['start'], ['retire'], ['bridge'], ['shield', 200, 'Boat'], ['mansion'])
  const g = room(b)
  const [a, rival] = g.players
  Object.assign(a, { cash: 110, policies: 3, loans: 1, kids: 2, salary: 5, assets: [0] })
  Object.assign(rival, { cash: 80, retired: true, finish: 'Cottage' })
  for (const expected of [260, 210, 210, 410]) {
    g.phase = 'move'
    spin(g, b, 1)
    if (g.phase === 'shield') play(g, b, { key: '0' })
    assert.equal(a.cash, expected)
  }
  assert.equal(a.salary, null)
  assert.equal(rival.cash, 130)
  assert.equal(g.phase, 'finished')
  assert.deepEqual(g.winners, [0])
})
test('casino needs two distinct flags and Mansion pays five times gross', () => {
  const b = course(['start'], ['casino', 150])
  const g = room(b)
  const p = g.players[0]
  g.phase = 'bet'
  p.pos = 1
  g.stake = 0
  assert.throws(() => spin(structuredClone(g), b, 3, [3, 3]))
  spin(g, b, 3, [2, 3])
  assert.equal(p.cash, 153)
  p.finish = 'Mansion'
  g.phase = 'stake'
  play(g, b, { key: '50' })
  spin(g, b, 4, [4, 6])
  assert.equal(p.cash, 353)
})
const file = process.env.LIFE_EDITION || 'data/life-4560.json'
test('installed edition can finish with every seat count', { skip: !existsSync(file) }, () => {
  const b = JSON.parse(readFileSync(file))
  const reach = new Set([0, b.cottage])
  for (const id of reach) for (const next of b.nodes[id].next) reach.add(next)
  assert.equal(reach.size, b.nodes.length)
  for (let i = 0; i < 100; i++) {
    const g = { players: Array.from({ length: 2 + (i % 5) }, (_, j) => driver('Car ' + j, {}, true)) }
    begin(g, b)
    for (let step = 0; step < 1500 && g.phase !== 'finished'; step++) {
      play(g, b, bot(g, b))
      assert.ok(g.players.every((p) => Number.isInteger(p.cash) && p.cash >= 0 && p.loans <= 4))
      assert.equal(g.deck.length + g.players.flatMap((p) => p.assets).length, b.assets.length)
    }
    assert.equal(g.phase, 'finished')
    assert.ok(g.winners.length > 0)
  }
})

test(
  'room seats survive reload, reject stale actions and play through to results',
  { skip: !existsSync(file) },
  async (t) => {
    process.env.DATABASE_PATH = ':memory:'
    process.env.LIFE_EDITION = file
    delete process.env.PUBLIC_ORIGIN
    const { site } = await import('./server.mjs')
    await new Promise((r) => site.listen(0, '127.0.0.1', r))
    t.after(() => site.close())
    const send = async (data, status = 200) => {
      const res = await fetch('http://127.0.0.1:' + site.address().port + '/api/life', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-ark': '1' },
        body: JSON.stringify(data),
      })
      const view = await res.json()
      assert.equal(res.status, status, view.error)
      return view
    }
    const a = await send({ action: 'create', name: 'First' })
    const code = a.code
    const b = await send({ action: 'join', name: 'Second', code })
    assert.ok(!JSON.stringify(b).includes(a.token))
    assert.equal(b.players[b.me].cash, 3)
    assert.equal(b.players[0].cash, undefined)
    assert.equal(b.players[0].notes, 3)
    const tokens = [a.token, b.token]
    await send({ code, action: 'start', token: b.token, rev: b.rev }, 400)
    let view = await send({ code, action: 'start', token: a.token, rev: b.rev })
    await send({ code, action: 'play', token: b.token, key: 'spin', rev: view.rev }, 400)
    await send({ code, action: 'play', token: a.token, key: 'spin', rev: b.rev }, 400)
    assert.equal((await send({ code, action: 'join', token: b.token })).me, 1)
    for (let i = 0; i < 800 && view.phase !== 'finished'; i++) {
      const token = tokens[view.actor]
      if (view.actor !== view.me) view = await send({ code, action: 'poll', token })
      assert.ok(!view.deck && !view.jobs && !view.pay)
      assert.equal(view.players[1 - view.me].cash, undefined)
      if (view.phase === 'career') {
        assert.equal(view.options.length, 3)
        assert.ok(view.options.every((o) => o.type === 'blind' && !o.detail))
      }
      const key = view.options[0].key
      view = await send({ code, action: 'play', token, key, flags: [4, 5], rev: view.rev })
    }
    assert.equal(view.phase, 'finished')
    assert.ok(view.players.every((p) => Number.isInteger(p.cash)))
    assert.deepEqual((await send({ code, action: 'poll', token: b.token })).winners, view.winners)
  },
)
