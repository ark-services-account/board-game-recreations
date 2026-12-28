import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { backup, DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
process.env.DATABASE_PATH = ':memory:'
process.env.RISK_DATABASE = ':memory:'
delete process.env.PUBLIC_ORIGIN
const { site } = await import('./server.mjs')
const { db } = await import('./records.mjs')
const { replay } = await import('./racing/rooms.mjs')
test(
  'WebSocket seat privacy, concurrent lock, replay, deadlines, reconnect and durable backup',
  { timeout: 20000 },
  async (t) => {
    site.listen(0, '127.0.0.1')
    await once(site, 'listening')
    const clients = []
    const tmp = mkdtempSync(join(tmpdir(), 'race-save-'))
    t.after(() => {
      clients.forEach((c) => c.terminate())
      site.close()
      rmSync(tmp, { recursive: true, force: true })
    })
    const host = '127.0.0.1:' + site.address().port
    const connect = async (origin = 'http://' + host) => {
      const socket = new WebSocket('ws://' + host + '/racing/ws', { origin })
      clients.push(socket)
      let messages = [],
        resolve
      socket.on('message', (data) => {
        const m = JSON.parse(data)
        messages.push(m)
        resolve?.()
      })
      const send = (a) => socket.send(JSON.stringify(a))
      async function wait(pred) {
        while (!messages.some(pred)) await new Promise((r) => (resolve = r))
        const i = messages.findIndex(pred)
        return messages.splice(0, i + 1)[i]
      }
      const state = async (pred = () => true) => (await wait((m) => m.state && pred(m.state))).state
      const error = async () => (await wait((m) => m.error)).error
      await once(socket, 'open')
      return { send, wait, state, error, socket }
    }
    const cmd = (type, s, payload = {}) => ({
      type,
      expectedRevision: s.revision,
      idempotencyKey: randomUUID(),
      ...payload,
    })
    await assert.rejects(connect('https://other.invalid'))
    const a = await connect(),
      b = await connect(),
      c = await connect()
    a.send({ type: 'create_room', name: 'Alice' })
    const { token, code } = await a.wait((m) => m.token)
    b.send({ type: 'join_room', name: 'Bob', code })
    const second = await b.state()
    assert.equal(second.me, 1)
    c.send({ type: 'watch', code })
    const spectate = await c.state()
    c.send(cmd('start_match', spectate))
    assert.match(await c.error(), /Spectators/)
    b.send(cmd('start_match', second))
    assert.match(await b.error(), /unavailable/)
    b.send(cmd('ready', second))
    const ready = await a.state((s) => s.players[1]?.ready)
    a.send(cmd('start_match', ready))
    let first = await a.state((s) => s.phase === 'HORSE_SELECTION')
    const draft = await b.state((s) => s.phase === 'HORSE_SELECTION')
    const pick = cmd('select_horse', first, { id: first.own.candidates[0] })
    a.send(pick)
    const locked = await a.state((s) => !!s.own.pick)
    a.send(pick)
    const repeated = await a.state()
    assert.deepEqual(locked, repeated)
    const watch = await c.state((s) => s.phase === 'HORSE_SELECTION' && s.players[0].ready)
    assert.equal(watch.own, null)
    assert(!JSON.stringify(watch).includes(first.own.candidates[0]))
    assert(!JSON.stringify(watch).includes(token))
    b.send(cmd('select_horse', draft, { id: draft.own.candidates[1] }))
    first = await a.state((s) => s.phase === 'FORECAST')
    b.send(cmd('commit_forecast', first, { target: 1 }))
    a.send(cmd('commit_forecast', first, { target: 0 }))
    first = await a.state((s) => s.phase === 'ROUND_COMMIT')
    a.send(cmd('commit_round', first, { pace: 'surge' }))
    const other = await b.state((s) => s.phase === 'ROUND_COMMIT' && s.players[0].ready)
    assert(!JSON.stringify(other).includes('surge'))
    assert(!JSON.stringify(other).includes(token))
    a.socket.close()
    const d = await connect()
    d.send({ type: 'resume_seat', code, token: 'wrong' })
    assert.match(await d.error(), /Seat unavailable/)
    d.send({ type: 'resume_seat', code, token })
    const own = await d.state()
    assert.equal(own.own.forecast, 0)
    assert.equal(own.own.choice.pace, 'surge')
    assert.deepEqual(own.own.hand, first.own.hand)
    b.send(cmd('commit_round', draft, { pace: 'hold' }))
    assert.match(await b.error(), /changed/)
    // Force the persisted deadline to expire without another client request.
    const row = JSON.parse(db.prepare('SELECT state FROM races WHERE code=?').get(code).state)
    const before = join(tmp, 'before.sqlite')
    await backup(db, before)
    const restored = new DatabaseSync(before)
    assert.deepEqual(
      JSON.parse(restored.prepare('SELECT state FROM races WHERE code=?').get(code).state),
      replay(code),
    )
    restored.close()
    row.deadline = 1
    db.prepare('UPDATE races SET state=?,due=1 WHERE code=?').run(JSON.stringify(row), code)
    const reveal = await d.state((s) => s.phase === 'ROUND_RESOLVE')
    assert.equal(reveal.last[1].pace, 'cruise')
    assert.equal(reveal.last[1].timeout, true)
    // A separate room exercises the dice protocol with two seats and a spectator.
    const owner = await connect(),
      guest = await connect(),
      viewer = await connect()
    owner.send({ type: 'create_room', mode: 'cash', name: 'Jo' })
    const ticket = await owner.wait((m) => m.token)
    guest.send({ type: 'join_room', code: ticket.code, name: 'Ali' })
    viewer.send({ type: 'watch', code: ticket.code })
    guest.send(cmd('ready', await guest.state()))
    owner.send(cmd('start_match', await owner.state((s) => s.players[1]?.ready)))
    for (const seat of [owner, guest]) {
      const deal = await seat.state((s) => s.phase === 'HORSE_SELECTION')
      seat.send(cmd('select_horse', deal, { id: deal.own.candidates[0] }))
    }
    const betting = await owner.state((s) => s.phase === 'FORECAST')
    owner.send(cmd('bet', betting, { stake: 250, target: 5 }))
    const sealed = await guest.state((s) => s.phase === 'FORECAST' && s.players[0].ready)
    assert.equal(sealed.players[0].score, 1000)
    assert.ok(!JSON.stringify(sealed).includes('"stake"'))
    guest.send(cmd('bet', betting, { stake: 0 }))
    const turn = await viewer.state((s) => s.phase === 'ROUND_COMMIT')
    assert.equal(turn.turn, 0)
    assert.ok(!JSON.stringify(turn).includes('"stake"'))
    guest.send(cmd('roll', turn))
    assert.match(await guest.error(), /your turn/)
    owner.socket.close()
    const resumed = await connect()
    resumed.send({ type: 'resume_seat', code: ticket.code, token: ticket.token })
    assert.deepEqual((await resumed.state()).own.bet, { runner: 5, stake: 250 })
    const attack = cmd('roll', turn, { die: 99, move: 18, score: 1e9 })
    resumed.send(attack)
    resumed.send(attack)
    const rolled = await resumed.state((s) => s.phase === 'ROUND_RESOLVE')
    assert.deepEqual(await resumed.state(), rolled)
    const face = rolled.last[0].die
    assert.ok(face >= 1 && face <= 6)
    assert.ok(rolled.runners[0].pos <= face + 1)
    assert.equal(rolled.players[0].score, 1000)
    assert.equal((await viewer.state((s) => s.phase === 'ROUND_RESOLVE')).last[0].die, face)
    assert.deepEqual(
      replay(ticket.code),
      JSON.parse(db.prepare('SELECT state FROM races WHERE code=?').get(ticket.code).state),
    )
    // Seed 69 draws lane one and a +1 card so even a 1 allows a choice.
    process.env.RACING_PRACTICE_SEED = '69'
    const solo = await connect()
    solo.send({ type: 'create_room', name: 'Rider', mode: 'meeting', solo: true })
    const invite = await solo.wait((m) => m.token)
    const stable = await solo.state((s) => s.phase === 'HORSE_SELECTION')
    solo.send(cmd('select_horse', stable, { id: stable.own.candidates[0], plan: [6, 1] }))
    const field = await solo.state((s) => s.phase === 'FORECAST')
    solo.send(cmd('bet', field, { stake: 0 }))
    const readyToRoll = await solo.state((s) => s.phase === 'ROUND_COMMIT')
    solo.send(cmd('roll', readyToRoll, { die: 99, tacticId: 'tactic_03' }))
    const preview = await solo.state((s) => s.phase === 'ROUND_ROUTE')
    assert.equal(preview.runners[0].pos, 0)
    assert.equal(preview.runners[0].lane, 1)
    const next = preview.own.routes.find((r) => r.lane === 2)
    assert.ok(next)
    solo.socket.close()
    const returned = await connect()
    returned.send({ type: 'resume_seat', code: invite.code, token: invite.token })
    const rejoined = await returned.state()
    assert.deepEqual(rejoined.own.routes, preview.own.routes)
    assert.equal(rejoined.last[0].die, preview.last[0].die)
    returned.send(cmd('move', rejoined, { pos: 18, lane: 2 }))
    assert.match(await returned.error(), /destination/)
    const move = cmd('move', rejoined, { pos: next.pos, lane: 2, path: [{ pos: 18, lane: 1 }] })
    returned.send(move)
    returned.send(move)
    const confirmed = await returned.state((s) => s.phase === 'ROUND_RESOLVE')
    assert.deepEqual(confirmed.last[0].path, next.path)
    assert.deepEqual(await returned.state(), confirmed)
    assert.deepEqual(
      replay(invite.code),
      JSON.parse(db.prepare('SELECT state FROM races WHERE code=?').get(invite.code).state),
    )
    const more = await Promise.all(Array.from({ length: 24 }, () => connect()))
    await Promise.all(
      more.map(async (spectator) => {
        spectator.send({ type: 'watch', code })
        const view = await spectator.state()
        assert.equal(view.own, null)
        assert.equal(view.me, -1)
      }),
    )
  },
)
