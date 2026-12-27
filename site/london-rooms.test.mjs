import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { bot } from './destination-london/game.mjs'
process.env.DATABASE_PATH = ':memory:'
delete process.env.PUBLIC_ORIGIN
const { attachLondon, expire } = await import('./destination-london/rooms.mjs')
const { db } = await import('./records.mjs')
async function fixture(t) {
  let server
  const clients = []
  async function listen() {
    server = createServer()
    attachLondon(server, () => 'fixed-room-fixture')
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
  }
  async function close() {
    for (const c of clients) c.ws.terminate()
    server.close()
    await once(server, 'close')
  }
  await listen()
  t.after(close)
  async function open(input) {
    const addr = '127.0.0.1:' + server.address().port
    const ws = new WebSocket('ws://' + addr + '/destination-london/ws', { origin: 'http://' + addr })
    const c = {
      ws,
      queue: [],
      wait(filter) {
        return new Promise((resolve) => {
          const check = () => {
            const index = c.queue.findIndex(filter)
            if (index >= 0) {
              ws.off('message', check)
              resolve(c.queue.splice(index, 1)[0])
            }
          }
          ws.on('message', check)
          check()
        })
      },
      send(data) {
        ws.send(JSON.stringify({ request: randomUUID(), ...data }))
      },
      async state(rev = 1) {
        return (await c.wait((m) => m.state?.rev >= rev)).state
      },
    }
    clients.push(c)
    ws.on('message', (b) => {
      const m = JSON.parse(b)
      if (m.token) c.token = m.token
      c.queue.push(m)
    })
    await once(ws, 'open')
    c.send(input)
    return c
  }
  return { open, close, listen }
}
test(
  'authoritative sockets, spectators, duplicate delivery, reconnection and expiry',
  { timeout: 20000 },
  async (t) => {
    const { open, close, listen } = await fixture(t)
    let a = await open({ action: 'create', name: 'Alice', colour: 3 })
    const { code } = await a.state()
    let b = await open({ action: 'join', name: 'Bob', code, colour: 3 })
    const watcher = await open({ action: 'watch', code })
    let s = await watcher.state()
    assert.equal(s.me, -1)
    assert.notEqual(s.players[0].colour, s.players[1].colour)
    assert.doesNotMatch(JSON.stringify(s), /key|token|account|pile|events/)
    watcher.send({ action: 'bot', rev: s.rev })
    assert.match((await watcher.wait((m) => m.error)).error, /Spectators/)
    b.send({ action: 'ready', rev: 2 })
    await a.state(3)
    a.send({ action: 'start', rev: 3 })
    s = await a.state(4)
    b.send({ action: 'pass', rev: 4 })
    assert.match((await b.wait((m) => m.error)).error, /turn/)
    a.send({ action: 'pause', rev: s.rev })
    s = await a.state(5)
    assert.equal(s.paused, true)
    a.send({ action: 'pass', rev: 5 })
    assert.match((await a.wait((m) => m.error)).error, /paused/)
    a.send({ action: 'resumeGame', rev: 5 })
    s = await a.state(6)
    a.send({ action: 'pass', rev: 4 })
    assert.match((await a.wait((m) => m.error)).error, /changed/)
    let restarted = false,
      paid = false
    while (s.phase !== 'results') {
      const player = s.actor === 0 ? a : b
      const cmd = { ...bot(s), rev: s.rev, request: randomUUID() }
      player.send(cmd)
      s = await player.state(s.rev + 1)
      if (cmd.action === 'dropoff') {
        paid = true
        player.send(cmd)
        const reply = await player.wait((m) => m.ack === cmd.request && m.state)
        assert.deepEqual(reply.state.players, s.players)
        assert.equal(reply.state.rev, s.rev)
      }
      if (!restarted && paid && s.ap > 0) {
        restarted = true
        await close()
        await listen()
        a = await open({ action: 'resume', code, token: a.token })
        b = await open({ action: 'resume', code, token: b.token })
        const recovered = await b.state()
        assert.equal(recovered.me, 1)
        for (const k of ['rev', 'players', 'ap', 'actor', 'round', 'market', 'condition'])
          assert.deepEqual(recovered[k], s[k])
      }
    }
    assert.ok(paid && restarted)
    assert.equal(s.round, 8)
    assert.ok(s.winners.length)
    expire(Date.now() + 31 * 86400000)
    assert.equal(db.prepare('SELECT count(*) n FROM london_actions').get().n, 0)
    const gone = await open({ action: 'watch', code })
    assert.match((await gone.wait((m) => m.error)).error, /expired/)
  },
)

for (const count of [2, 4, 6])
  test(count + ' remote seats complete eight rounds with no leaked draws', { timeout: 20000 }, async (t) => {
    const { open } = await fixture(t)
    const host = await open({ action: 'create', street: true, name: 'Host' })
    let s = await host.state()
    const seats = [host]
    for (let i = 1; i < count; i++) {
      const player = await open({ action: 'join', code: s.code, name: 'Guest ' + i })
      seats.push(player)
      s = await player.state()
      player.send({ action: 'ready', rev: s.rev })
      s = await host.state(s.rev + 1)
    }
    if (count === 6) {
      const extra = await open({ action: 'join', code: s.code, name: 'Extra' })
      assert.match((await extra.wait((m) => m.error)).error, /full/)
    }
    host.send({ action: 'start', rev: s.rev })
    s = await host.state(s.rev + 1)
    while (s.phase !== 'results') {
      assert.equal(
        s.market.length,
        Math.min(count + 1, 36 - s.done.length - s.players.filter((p) => p.job).length),
      )
      assert.doesNotMatch(JSON.stringify(s), /"(token|key|account|events|pile|diceSeed)":/)
      const actor = seats[s.actor]
      const cmd = { ...bot(s), rev: s.rev, request: randomUUID() }
      actor.send(cmd)
      s = await host.state(s.rev + 1)
      if (['roll', 'drive'].includes(cmd.action) && (s.roll || s.ride).number === 1) {
        actor.send(cmd)
        const copy = await actor.wait((m) => m.ack === cmd.request && m.state)
        assert.deepEqual(copy.state.roll, s.roll)
        assert.deepEqual(copy.state.ride, s.ride)
        assert.equal(copy.state.rev, s.rev)
      }
    }
    for (const c of seats.slice(1)) assert.deepEqual((await c.state(s.rev)).winners, s.winners)
  })
test('Pause and disconnect after rolling keep the die and routes for just one drive', async (t) => {
  const { open } = await fixture(t)
  const a = await open({ action: 'create', street: true, name: 'Host', solo: true })
  let s = await a.state()
  a.send({ action: 'pass', rev: s.rev })
  await a.state(2)
  s = await a.state(3)
  a.send({ action: 'roll', rev: s.rev })
  s = await a.state(4)
  assert.ok(s.roll && s.plans.length)
  a.send({ action: 'pause', rev: s.rev })
  await a.state(5)
  a.ws.terminate()
  const b = await open({ action: 'resume', code: s.code, token: a.token })
  const resumed = await b.state(5)
  assert.equal(resumed.paused, true)
  assert.deepEqual(resumed.roll, s.roll)
  assert.deepEqual(resumed.plans, s.plans)
  b.send({ action: 'resumeGame', rev: 5 })
  await b.state(6)
  b.send({ action: 'roll', rev: 6 })
  assert.match((await b.wait((m) => m.error)).error, /Already rolled/)
  b.send({ action: 'drive', id: s.plans[0].id, rev: 6 })
  const driven = await b.state(7)
  assert.equal(driven.roll, null)
  assert.deepEqual(driven.ride.steps, s.plans[0].via)
})
test('offline host migration and grace period for skipping', { timeout: 8000 }, async (t) => {
  const { open } = await fixture(t)
  const host = await open({ action: 'create', name: 'Host' })
  const { code } = await host.state()
  const guest = await open({ action: 'join', name: 'Guest', code })
  guest.send({ action: 'ready', rev: 2 })
  await host.state(3)
  host.send({ action: 'start', rev: 3 })
  await guest.state(4)
  host.ws.terminate()
  await guest.wait((m) => m.state && !m.state.players[0].online)
  const clock = Date.now
  t.after(() => {
    Date.now = clock
  })
  Date.now = () => clock() + 16000
  const migrated = await guest.state(5)
  assert.equal(migrated.host, 1)
  guest.send({ action: 'skip', rev: 5 })
  assert.match((await guest.wait((m) => m.error)).error, /minute/)
  Date.now = () => clock() + 80000
  await guest.wait((m) => m.state?.skip)
  guest.send({ action: 'skip', rev: 5 })
  assert.equal((await guest.state(6)).actor, 1)
  const reconnect = await open({ action: 'resume', code, token: host.token })
  assert.equal((await reconnect.state()).me, 0)
})

test(
  'saved turn survives closing the database and starting a new Node process',
  { timeout: 20000 },
  async (t) => {
    const { mkdtemp, rm } = await import('node:fs/promises')
    const { spawn } = await import('node:child_process')
    const { tmpdir } = await import('node:os')
    const { join } = await import('node:path')
    const dir = await mkdtemp(join(tmpdir(), 'london-rooms-'))
    let child
    const stop = async () => {
      if (child && child.exitCode === null && !child.signalCode) {
        const exit = once(child, 'exit')
        child.kill()
        await exit
      }
    }
    t.after(async () => {
      await stop()
      await rm(dir, { recursive: true, force: true })
    })
    async function start() {
      child = spawn(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          "import { createServer } from 'node:http'; import { attachLondon } from '" +
            new URL('./destination-london/rooms.mjs', import.meta.url).href +
            "'; const s=createServer(); attachLondon(s); s.listen(0,'127.0.0.1',()=>process.send(s.address().port))",
        ],
        {
          windowsHide: true,
          env: { ...process.env, DATABASE_PATH: join(dir, 'room.sqlite') },
          stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
        },
      )
      const [port] = await once(child, 'message')
      const ws = new WebSocket('ws://127.0.0.1:' + port + '/destination-london/ws', {
        origin: 'http://127.0.0.1:' + port,
      })
      await once(ws, 'open')
      return ws
    }
    let token
    function exchange(ws, input) {
      return new Promise((resolve, reject) => {
        const receive = (b) => {
          const m = JSON.parse(b)
          if (m.token) token = m.token
          if (m.error) reject(Error(m.error))
          if (m.state) {
            ws.off('message', receive)
            resolve(m.state)
          }
        }
        ws.on('message', receive)
        ws.send(JSON.stringify(input))
      })
    }
    const a = await start()
    const g = await exchange(a, { action: 'create', solo: true, name: 'London' })
    const reserve = { action: 'reserve', id: g.market[0], rev: g.rev, request: randomUUID() }
    const reserved = await exchange(a, reserve)
    const turn = await exchange(a, { action: 'pause', rev: reserved.rev, request: randomUUID() })
    await stop()
    const b = await start()
    const restored = await exchange(b, { action: 'resume', code: g.code, token })
    assert.equal(restored.me, 0)
    assert.equal(restored.paused, true)
    assert.deepEqual(restored.players, turn.players)
    assert.deepEqual(restored.market, turn.market)
    const repeated = await exchange(b, reserve)
    assert.equal(repeated.rev, turn.rev)
    b.close()
  },
)
