import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'

process.env.DATABASE_PATH = ':memory:'
process.env.ADMIN_ACCOUNTS = 'owner, Latecomer'
delete process.env.PUBLIC_ORIGIN
const { db, play, record } = await import('./records.mjs')
// Administrators are resolved at startup, so the owner has to exist before the server loads.
db.prepare("INSERT INTO users(name,salt,hash) VALUES('Owner','','')").run()
db.prepare("INSERT INTO sessions VALUES('unused','Owner',?)").run(Date.now() + 1000)
const { site, reports } = await import('./server.mjs')
const { createHash } = await import('node:crypto')
const { quiz } = await import('./quiz.mjs')
let base
before(async () => {
  site.listen(0, '127.0.0.1')
  await once(site, 'listening')
  base = 'http://127.0.0.1:' + site.address().port
  reports.listen(0, '127.0.0.1')
  await once(reports, 'listening')
})
after(() => {
  site.close()
  reports.close()
  db.close()
})

const token = 'a'.repeat(64)
db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(
  createHash('sha256').update(token).digest('hex'), 'Owner', Date.now() + 1e9,
)
const owner = 'ark_session=' + token
let turn = 0
async function send(body, { cookie = '', agent = 'Test browser' } = {}) {
  const res = await fetch(base + '/api/account', {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json', 'x-ark': '1', 'user-agent': agent },
    body: JSON.stringify(body),
  })
  return { status: res.status, cookie: res.headers.get('set-cookie')?.split(';')[0], ...(await res.json()) }
}

test('sign-up says which field is wrong and why, and forgives stray spaces', async () => {
  const password = 'three random words'
  for (const [name, pass, field, message] of [
    ['A', password, 'name', /at least 2/],
    ['me@example.com', password, 'name', /email address/],
    ['A name that is far too long', password, 'name', /20 characters/],
    ['José', password, 'name', /letters A to Z/],
    ['Mary Jane', '', 'password', /Enter a password/],
    ['Mary Jane', 'seven77', 'password', /at least 8 characters. Yours has 7/],
    ['Mary Jane', 'Password123', 'password', /easy to guess/],
    ['Mary Jane', 'mary jane', 'password', /easy to guess/],
  ]) {
    const result = await send({ action: 'register', name, password: pass })
    assert.equal(result.status, 400)
    assert.equal(result.field, field)
    assert.match(result.error, message)
  }
  assert.equal((await send({ action: 'register', name: ' Mary  Jane ', password })).name, 'Mary Jane')
  // A retry after a lost reply signs in. A stranger still cannot take the name.
  assert.equal((await send({ action: 'register', name: 'mary jane', password })).name, 'Mary Jane')
  const taken = await send({ action: 'register', name: 'mary jane', password: 'something else' })
  assert.deepEqual([taken.status, taken.field, taken.cookie], [409, 'name', undefined])
  const wrong = await send({ action: 'login', name: 'Mary Jane ', password: 'wrong password' })
  assert.deepEqual([wrong.status, wrong.field], [401, 'password'])
  const missing = await send({ action: 'login', name: 'Nobody', password })
  assert.deepEqual([missing.status, missing.field], [401, 'name'])
  assert.equal(db.prepare("SELECT n FROM signin_problems WHERE reason='password-guessable'").get().n, 2)
})

test('only a startup administrator can open the page or read the numbers', async () => {
  // Registering a configured name later must not grant access.
  db.prepare("INSERT INTO users(name,salt,hash) VALUES('Latecomer','','')").run()
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(
    createHash('sha256').update('b'.repeat(64)).digest('hex'), 'Latecomer', Date.now() + 1e9,
  )
  const late = 'ark_session=' + 'b'.repeat(64)
  for (const cookie of ['', late]) {
    assert.equal((await fetch(base + '/admin', { headers: { cookie }, redirect: 'manual' })).status, 302)
    const denied = await send({ action: 'stats' }, { cookie })
    assert.equal(denied.status, cookie ? 403 : 401)
    assert.equal(denied.accounts, undefined)
  }
  assert.equal((await fetch(base + '/admin.html')).status, 404)
  assert.equal((await send({ action: 'sync' }, { cookie: late })).admin, undefined)
  assert.equal((await send({ action: 'sync' }, { cookie: owner })).admin, true)
  const page = await fetch(base + '/admin', { headers: { cookie: owner } })
  assert.equal(page.status, 200)
  assert.equal(page.headers.get('cache-control'), 'no-store')
  assert.match(await page.text(), /<h1>Admin<\/h1>/)
})

test('visits, page views, guest games and account records add up', async () => {
  const agent = 'Visitor ' + ++turn
  const start = (await send({ action: 'stats' }, { cookie: owner })).totals
  await send({ action: 'sync', game: 'life' }, { agent }) // A poll alone is not a visit.
  await send({ action: 'sync', page: 'home', view: true }, { agent })
  await send({ action: 'sync', game: 'life', view: true }, { agent })
  await send({ action: 'sync', page: '<script>', view: true }, { agent })
  await send({ action: 'sync', page: 'home', view: true }, { agent: 'Googlebot/2.1' })
  play('life', 'GUEST1')
  play('life', 'GUEST1', 'GUEST1', true)
  play('life', 'GUEST1')
  play('racing', 'MARY01', '1')
  record('Mary Jane', 'racing', 'MARY01', 'finished', 'Mary Jane', '1')
  const report = await fetch('http://127.0.0.1:' + reports.address().port + '/match', {
    method: 'POST',
    body: JSON.stringify({ game: 'slump', code: 'ABCDEF', match: 'one', status: 'playing', winners: [], players: [{ id: '1', name: 'Guest' }] }),
  })
  assert.equal(report.status, 200)
  const data = await send({ action: 'stats' }, { cookie: owner })
  assert.equal(data.totals.visits - start.visits, 1)
  assert.equal(data.totals.views - start.views, 2)
  assert.equal(data.totals.games - start.games, 3)
  assert.equal(data.totals.guestGames - start.guestGames, 2)
  assert.deepEqual(data.games.find((g) => g.game === 'life'), { ...data.games.find((g) => g.game === 'life'), started: 1, finished: 1, views: 1 })
  const mary = data.accounts.find((a) => a.name === 'Mary Jane')
  assert.deepEqual([mary.games, mary.finished, mary.wins, mary.favourite], [1, 1, 1, 'racing'])
  assert.ok(mary.created)
  assert.equal(data.days.length, 30)
  assert.equal(new Set(data.days.map((d) => d.day)).size, 30)
  assert.equal(data.days.at(-1).games, 3)
  assert.doesNotMatch(JSON.stringify(data), /salt|hash|digest|visitor"/)
})

test('a quiz counts once when it starts and is marked finished at the end', () => {
  const calls = []
  const count = (...args) => calls.push([args[0], args[3] === true])
  const host = quiz({ action: 'create', name: 'Ann', questions: [{ prompt: 'Q', answers: ['a', 'b'], correct: 0 }] }, count)
  assert.deepEqual(calls, [])
  quiz({ ...host, action: 'advance', expected: 'lobby', index: 0 }, count)
  assert.deepEqual(calls, [['quiz', false]])
})
