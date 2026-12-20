import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { once } from 'node:events'

process.env.DATABASE_PATH = ':memory:'
process.env.RISK_DATABASE = ':memory:'
delete process.env.PUBLIC_ORIGIN
const { site } = await import('../../site/server.mjs')
const installed = existsSync(new URL('./edition/edition.mjs', import.meta.url))
test(
  'TV and diplomacy privacy, guest upgrade, remote resume and stale orders',
  { skip: !installed },
  async (t) => {
    site.listen(0, '127.0.0.1')
    await once(site, 'listening')
    t.after(() => site.close())
    const base = 'http://127.0.0.1:' + site.address().port
    let code
    function client() {
      const token = randomUUID()
      let cookie = ''
      async function post(path, data, status = 200) {
        const res = await fetch(base + path, {
          method: 'POST',
          headers: { cookie, 'content-type': 'application/json', 'x-ark': '1' },
          body: JSON.stringify(data),
        })
        cookie = res.headers.get('set-cookie')?.split(';')[0] || cookie
        const result = await res.json()
        assert.equal(res.status, status, JSON.stringify(result))
        return result
      }
      return {
        ask: (type, args = {}, status) => post('/risk/api', { code, type, token, ...args }, status),
        account: (action) => post('/api/account', { name: 'Ada', password: 'example-only', action }),
      }
    }
    const a = client(),
      b = client(),
      c = client(),
      remote = client()
    code = (await a.ask('create', { mode: 'mission', name: 'Guest' })).code
    await b.ask('join', { name: 'Bee' })
    await c.ask('join', { name: 'Sea' })
    await a.ask('bot', { level: 'hard' })
    await a.ask('avatar', { index: 6 })
    await b.ask('avatar', { index: 6 }, 400)
    await a.ask('start')
    const sealed = await a.ask('read')
    assert.equal(sealed.g.players[0].avatar, 6)
    assert.ok(!sealed.g.players[0].mission && !sealed.g.pool)
    assert.ok(sealed.g.board.every((t) => t.owner >= 0 && (t.owner === 3 ? t.n > 0 : t.n === 0)))
    await a.ask('choose', { slot: 5 }, 400)
    for (const [i, client] of [a, b, c].entries()) {
      const g = (await client.ask('choose', { slot: 4 })).g
      assert.ok(g.players[i].mission)
      await client.ask('choose', { slot: 1 }, 400)
    }
    let draft = await a.ask('read')
    for (const [i, client] of [a, b, c].entries()) {
      const g = draft.g
      const allocation = g.board.map(() => 0)
      await client.ask('muster', { allocation }, 400)
      g.board.forEach((t, id) => (allocation[id] = Number(t.owner === i)))
      allocation[allocation.indexOf(1)] += g.players[i].reserve - allocation.reduce((a, b) => a + b, 0)
      await client.ask('muster', { allocation })
    }
    await a.ask('chat', { to: 1, text: 'private' })
    await b.ask('pact', { to: 0 })
    await a.ask('pact', { to: 1 })
    await a.account('register')
    const state = await a.ask('read')
    assert.equal(state.seats[0].name, 'Ada')
    assert.ok(state.g.players[0].mission)
    assert.equal(state.g.players[1].mission, null)
    assert.equal(typeof state.g.players[0].progress, 'number')
    assert.equal(state.g.players[1].progress, undefined)
    assert.equal((await b.ask('read')).chat[0].text, 'private')
    for (const other of [await c.ask('read'), await a.ask('read', { tv: true })]) {
      assert.equal(other.g.players[0].progress, undefined)
      assert.deepEqual(other.chat, [])
      assert.deepEqual(other.pacts, [])
      assert.equal(other.g.players[0].mission, null)
      assert.ok(!JSON.stringify(other).includes('guest:'))
      assert.ok(!('deck' in other.g))
    }
    await a.ask('next', { tv: true }, 400)
    await remote.account('login')
    assert.equal((await remote.account('sync')).games[0].code, code)
    const second = await remote.ask('read')
    assert.deepEqual(second, state)
    const deploy = { to: state.g.board.findIndex((t) => !t.owner), n: state.g.left, v: state.v }
    await b.ask('deploy', deploy, 400)
    assert.equal((await remote.ask('deploy', deploy)).g.phase, 'attack')
    await a.ask('deploy', deploy, 400)
    const tv = await a.ask('read', { tv: true })
    assert.equal(tv.me, -1)
    assert.ok(tv.g.players.every((p) => !p.mission && !p.goal && !p.cards.length))
    assert.equal((await fetch(base + '/risk/edition/edition.mjs')).status, 404)
  },
)

test(
  'complete a quick match through HTTP and recover the result and battle history',
  { skip: !installed },
  async (t) => {
    const { botAction, actor } = await import('./engine.mjs')
    site.listen(0, '127.0.0.1')
    await once(site, 'listening')
    t.after(() => site.close())
    const base = 'http://127.0.0.1:' + site.address().port
    const players = []
    for (const name of ['Amber', 'Rose']) {
      let cookie = ''
      async function post(path, data) {
        const res = await fetch(base + path, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-ark': '1', cookie },
          body: JSON.stringify(data),
        })
        if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0]
        const v = await res.json()
        assert.equal(res.status, 200, v.error)
        return v
      }
      await post('/api/account', { action: 'register', name, password: 'sample-test' })
      players.push(post)
    }
    let state = await players[0]('/risk/api', { type: 'create', mode: 'quick' })
    const { code } = state
    const avatar = (await players[0]('/api/account', { action: 'avatar', preset: 20 })).avatar
    assert.equal(state.seats[0].portrait, avatar.id)
    const ask = (i, type, extra = {}) => players[i]('/risk/api', { type, code, v: state.v, ...extra })
    await ask(1, 'join')
    state = await ask(0, 'avatar', { index: 20 })
    assert.equal(state.seats[0].portrait, undefined)
    await ask(0, 'profile')
    state = await ask(0, 'start')
    assert.equal(state.g.players[0].portrait, avatar.id)
    for (let i = 0; i < 2; i++) {
      const allocation = state.g.board.map(() => 0)
      state.g.board.forEach((t, id) => (allocation[id] = Number(t.owner === i)))
      allocation[allocation.indexOf(1)] += state.g.players[i].reserve - allocation.reduce((a, b) => a + b, 0)
      state = await ask(i, 'muster', { allocation })
    }
    for (let i = 0; i < 2000 && state.g.phase !== 'over'; i++) {
      const turn = actor(state.g)
      if (state.me !== turn) state = await ask(turn, 'read')
      state.g.players[turn].bot = 'hard'
      const action = botAction(state.g)
      state = await ask(turn, action.type, action)
    }
    assert.equal(state.g.phase, 'over')
    const history = await ask(0, 'history')
    assert.ok(history.changes.length >= 3)
    assert.ok(history.log.length >= history.changes.length)
    for (let i = 0; i < 2; i++) {
      const { games, stats } = await players[i]('/api/account', { action: 'sync' })
      assert.equal(games[0].winner, state.seats[state.g.winner].name)
      assert.equal(stats[0].wins, Number(i === state.g.winner))
      assert.equal(stats[0].played, 1)
    }
  },
)
