import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { once } from 'node:events'

process.env.DATABASE_PATH = ':memory:'
delete process.env.PUBLIC_ORIGIN
const { site, reports } = await import('./server.mjs')
const { db, record } = await import('./records.mjs')
const address = (server) => 'http://127.0.0.1:' + server.address().port
before(async () => {
  for (const server of [site, reports]) {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
  }
})
after(() => {
  site.close()
  reports.close()
  db.close()
})

function client() {
  let cookie = ''
  return {
    get digest() {
      return createHash('sha256').update(cookie.split('=')[1]).digest('hex')
    },
    async send(action, data = {}, status = 200) {
      const res = await fetch(address(site) + '/api/account', {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json', 'x-ark': '1' },
        body: JSON.stringify({ action, ...data }),
      })
      if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0]
      const info = await res.json()
      assert.equal(res.status, status, JSON.stringify(info))
      return info
    },
  }
}
const password = 'test password'

test('static allowlist, health, account CSRF and internal listener separation', async () => {
  for (const path of ['/', '/favicon.svg', '/account.js', '/account.css', '/risk.svg', '/healthz']) {
    assert.equal((await fetch(address(site) + path)).status, 200)
  }
  for (const path of ['/server.mjs', '/records.mjs', '/match'])
    assert.equal((await fetch(address(site) + path)).status, 404)
  assert.equal((await fetch(address(site) + '/api/account', { method: 'POST' })).status, 403)
  assert.equal(
    (await fetch(address(reports) + '/match', { method: 'POST', headers: { Origin: 'https://example.org' } }))
      .status,
    403,
  )
})

test('unique identity, login, logout, pending requests, presence, invites and removal', async () => {
  const a = client(),
    b = client()
  assert.equal((await a.send('sync')).name, null)
  await a.send('register', { name: 'Ada', password })
  await b.send('register', { name: 'ada', password: 'another password' }, 409)
  await b.send('register', { name: 'Ben', password })
  await b.send('logout')
  await b.send('login', { name: 'ben', password: 'incorrect' }, 401)
  assert.equal((await b.send('login', { name: 'ben', password })).name, 'Ben')
  await a.send('request', { target: 'ben' })
  const invite = { target: 'Ben', game: 'risk', code: 'ABCD' }
  await a.send('invite', invite, 409)
  await a.send('accept', { target: 'Ben' }, 409)
  assert.equal((await b.send('sync')).friends[0].presence, null)
  await b.send('accept', { target: 'Ada', game: 'slump' })
  assert.equal((await a.send('sync')).friends[0].presence, 'slump')
  await a.send('invite', { ...invite, code: '../bad' }, 400)
  await a.send('invite', invite)
  assert.deepEqual((await b.send('sync')).invites, [{ sender: 'Ada', game: 'risk', code: 'ABCD' }])
  await b.send('dismiss', { target: 'Ada' })
  assert.equal((await b.send('sync')).invites.length, 0)
  await a.send('invite', invite)
  await a.send('remove', { target: 'Ben' })
  const data = await b.send('sync')
  assert.deepEqual(data.friends, [])
  assert.deepEqual(data.invites, [])
  await b.send('logout')
  await b.send('request', { target: 'Ada' }, 401)
})

test('server-only results, ties, rematches, winner identity, expiry and replay', async () => {
  const a = client(),
    b = client()
  await a.send('register', { name: 'Casey', password })
  await b.send('register', { name: 'Dee', password })
  record('Casey', 'risk', 'ABCDE', 'playing', null)
  assert.equal((await a.send('sync')).games[0].status, 'playing')
  record('Casey', 'risk', 'ABCDE', 'finished', 'Casey')
  record('Casey', 'risk', 'ABCDE', 'playing', null)
  const match = {
    game: 'slump',
    code: 'ABCDEF',
    match: 'one',
    players: [
      { id: '1', name: 'Alex', digest: a.digest },
      { id: '2', name: 'Alex', digest: b.digest },
      { id: '3', name: 'Casey' },
    ],
  }
  const report = async (status, winners = []) => {
    const res = await fetch(address(reports) + '/match', {
      method: 'POST',
      body: JSON.stringify({ ...match, status, winners }),
    })
    assert.equal(res.status, 200)
  }
  await report('playing')
  const seat = async (digest) =>
    (
      await (
        await fetch(address(reports) + '/seat', {
          method: 'POST',
          body: JSON.stringify({ ...match, digest }),
        })
      ).json()
    ).seat
  assert.equal(await seat(a.digest), '1')
  assert.equal(await seat(b.digest), '2')
  assert.equal(await seat('unknown'), null)
  await report('finished', ['2'])
  assert.equal(await seat(a.digest), null)
  await report('finished', ['1'])
  assert.equal((await a.send('sync')).games.find((g) => g.game === 'slump').won, 0)
  assert.equal((await b.send('sync')).games[0].won, 1)
  match.match = 'two'
  await report('playing')
  db.prepare('UPDATE sessions SET expires=0 WHERE digest=?').run(a.digest)
  assert.equal((await a.send('sync')).name, null)
  await report('finished', ['1', '2'])
  const data = await a.send('login', { name: 'Casey', password })
  assert.equal(data.games.length, 3)
  assert.deepEqual(data.stats, [
    { game: 'risk', played: 1, wins: 1 },
    { game: 'slump', played: 2, wins: 1 },
  ])
  assert.ok(data.games.some((g) => g.winner === 'Alex, Alex'))
})

test('Life cover, style, modules and artwork share a release-specific cache key', async () => {
  const base = address(site)
  const path = '/life/assets/' + encodeURIComponent(process.env.BUILD_SHA || 'local') + '/'
  const home = await (await fetch(base + '/')).text()
  const game = await (await fetch(base + '/life/')).text()
  assert.ok(home.includes('src="' + path + 'cover.jpg"'))
  assert.ok(game.includes('href="' + path + 'style.css"'))
  assert.ok(game.includes('src="' + path + 'play.js"'))
  for (const name of ['cover.jpg', 'style.css', 'play.js', 'scene.js', 'table.js', 'pieces.js', 'landscape.js', 'vignettes.js', 'water.js', 'harvest.js', 'motion.mjs', 'countryside.js', 'landmarks.js', 'treasury.js']) {
    const response = await fetch(base + path + name)
    assert.equal(response.status, 200, name)
    assert.equal((await response.arrayBuffer()).byteLength > 0, true, name)
  }
  assert.equal((await fetch(base + path + 'board')).status, 404)
})

test('Game Room offers nine games and a standalone app with working icons', async () => {
  const base = address(site)
  const html = await (await fetch(base)).text()
  assert.equal(html.match(/class="card"/g).length, 9)
  assert.match(html, /href="\/nightshift\/"[^]*?Play Nightshift/)
  const shift = await (await fetch(base + '/nightshift/')).text()
  const release = shift.match(/src="(\/nightshift\/assets\/[^/]+\/)game\.mjs"/)[1]
  for (const file of ['game.mjs', 'battle.mjs', 'art.mjs', 'data.mjs', 'crew.jpg', 'cover.jpg', 'worlds.jpg', 'style.css', 'theme.mp3', '700-normal.woff2', '900-italic.woff2']) {
    assert.equal((await fetch(base + release + file, { method: 'HEAD' })).status, 200)
  }
  assert.equal((await fetch(base + '/nightshift/browser.mjs')).status, 404)
  assert.match(html, /href="\/racing\/"[^]*?Play Really Nasty Horse Racing Game/)
  assert.equal((await fetch(base + '/racing/healthz')).status,200)
  assert.equal((await fetch(base + '/racing/rooms.mjs')).status,404)
  assert.doesNotMatch(html, /<link[^>]*rel="stylesheet"[^>]*https?:|fonts\.googleapis\.com/)
  const fonts = [...html.matchAll(/url\((\/fonts\/[^)]+\.woff2)\)/g)]
  assert.equal(fonts.length, 2)
  for (const [, path] of fonts) {
    const font = await fetch(base + path)
    assert.equal(font.headers.get('content-type'), 'font/woff2')
    assert.equal(Buffer.from(await font.arrayBuffer()).toString('ascii', 0, 4), 'wOF2')
  }
  assert.ok(html.includes('href="/destination-london/"'))
  assert.ok(html.includes('href="/life/"'))
  for (const path of [
    '/life/', '/life/play.js', '/life/scene.js', '/life/table.js',
    '/life/pieces.js', '/life/style.css', '/life/cover.jpg', '/life/landscape.js', '/life/vignettes.js', '/life/three/build/three.module.js',
  ])
    assert.equal((await fetch(base + path)).status, 200)
  assert.ok(html.includes('href="/quiz.html"'))
  assert.ok(html.includes('href="/categories/"'))
  assert.ok(!html.includes('island-hoteliers'))
  assert.match(html, /href="\/flutter\/"[^]*?Play Flutter/)
  assert.match(await (await fetch(base + '/account.js')).text(), /slump: 'Flutter'/)
  const response = await fetch(base + '/app.webmanifest')
  assert.match(response.headers.get('content-type'), /application\/manifest\+json/)
  const manifest = await response.json()
  assert.match(manifest.description, /Flutter/)
  assert.equal(manifest.display, 'standalone')
  assert.equal(manifest.start_url, '/')
  for (const icon of manifest.icons) {
    const data = Buffer.from(await (await fetch(base + icon.src)).arrayBuffer())
    assert.equal(icon.sizes, data.readUInt32BE(16) + 'x' + data.readUInt32BE(20))
  }
  for (const file of ['/install.js', '/sw.js']) assert.equal((await fetch(base + file)).status, 200)
})

test('shared avatars survive login, only accept a preset or 128-square RGB, and replace uploads', async () => {
  const user = client()
  await user.send('avatar', { preset: 0 }, 401)
  const auth = { name: 'Jules', password }
  const initial = await user.send('register', auth)
  const id = initial.avatar.id
  assert.match(id, /^[0-9a-f]{32}$/)
  assert.equal(initial.portraits.length, 21)
  const url = address(site) + '/avatars/'
  for (const i of initial.portraits.keys()) {
    const img = await fetch(url + i)
    assert.equal(img.headers.get('content-type'), 'image/webp')
    assert.ok((await img.arrayBuffer()).byteLength > 1000)
  }
  await user.send('avatar', { preset: -1 }, 400)
  await user.send('avatar', { preset: 21 }, 400)
  await user.send('avatar', { pixels: 'data:image/svg+xml,<svg/>' }, 400)
  await user.send('avatar', { pixels: 'X'.repeat(70000) }, 413)
  const pixels = Buffer.alloc(128 * 128 * 3, 96).toString('base64')
  await user.send('avatar', { pixels, preset: 4 }, 400)
  const custom = await user.send('avatar', { pixels })
  assert.equal(custom.avatar.preset, null)
  assert.equal(custom.avatar.id, id)
  const photo = await fetch(url + id)
  assert.equal(photo.headers.get('content-type'), 'image/png')
  const png = Buffer.from(await photo.arrayBuffer())
  assert.equal(png.readUInt32BE(16), 128)
  assert.equal(png.readUInt32BE(20), 128)
  await user.send('logout')
  assert.deepEqual((await user.send('login', auth)).avatar, custom.avatar)
  const lookup = await fetch(address(reports) + '/avatar', {
    method: 'POST', body: JSON.stringify({ digest: user.digest }),
  })
  assert.deepEqual(await lookup.json(), { portrait: id })
  const changed = await user.send('avatar', { preset: 20 })
  assert.equal(changed.avatar.revision, custom.avatar.revision + 1)
  assert.deepEqual(await (await fetch(url + id)).arrayBuffer(), await (await fetch(url + 20)).arrayBuffer())
  assert.equal(db.prepare('SELECT picture FROM avatars WHERE id=?').get(id).picture, null)
})

test('Destination London title, install metadata and versioned client files', async () => {
  const base = address(site) + '/destination-london/'
  const path = base + 'assets/' + encodeURIComponent(process.env.BUILD_SHA || 'local') + '/'
  const response = await fetch(base)
  const html = await response.text()
  assert.ok(html.includes(new URL(path).pathname + 'account.js'))
  assert.match(await (await fetch(path + 'account.js')).text(), /'destination-london': 'Destination London'/)
  assert.match(html, /<title>Destination London<\/title>/)
  const manifest = await (await fetch(base + 'app.webmanifest')).json()
  assert.equal(manifest.name, 'Destination London')
  assert.equal(manifest.short_name, manifest.name)
  assert.equal(manifest.start_url, '/destination-london/')
  assert.equal((await (await fetch(base + 'healthz')).json()).name, manifest.name)
  for (const icon of manifest.icons) {
    const bytes = Buffer.from(await (await fetch(base + icon.src)).arrayBuffer())
    assert.equal(icon.sizes, bytes.readUInt32BE(16) + 'x' + bytes.readUInt32BE(20))
  }
  for (const name of ['play.js', 'common.js', 'scene.js', 'catalogue.js', 'models.js', 'cover.jpg', 'style.css', 'display.woff2', 'three/build/three.module.js'])
    assert.equal((await fetch(path + name)).status, 200)
  for (const name of ['game.mjs', 'rooms.mjs', 'browser.mjs'])
    assert.equal((await fetch(path + name)).status, 404)
})
