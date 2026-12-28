import { test } from 'node:test'
import { once } from 'node:events'
import { createServer } from 'node:http'
import assert from 'node:assert/strict'
import { chromium, webkit, firefox } from 'playwright'
import { bot, streetPlans } from './game.mjs'
process.env.DATABASE_PATH = ':memory:'
process.env.RISK_DATABASE = ':memory:'
delete process.env.PUBLIC_ORIGIN
const { site: app } = await import('../server.mjs')
const { attachLondon } = await import('./rooms.mjs')
// Dispatch can legitimately end with zero fares. Use a repeatable deal and
// rolls so the scripted Marylebone detour also exercises completed fares.
const site = createServer((req, res) => app.emit('request', req, res))
attachLondon(site, () => 'dispatch')
const { db } = await import('../records.mjs')
const engine = process.env.LONDON_BROWSER || 'chromium'
const ui = (p, key) => p.locator('[data-ui="' + key + '"]').first()
const click = (p, key) => ui(p, key).click()
const visible = (locator) => locator.waitFor({ state: 'visible' })
const player = async (p, name) => {
  await p.locator('input[name=driver]').fill(name)
  await p.locator('[type=submit]').click()
}
test(
  'Destination London · ' + engine + ' · phone, tablet, desktop and spectator',
  { timeout: 160000 },
  async (t) => {
    site.listen(0, '127.0.0.1')
    await once(site, 'listening')
    const url = 'http://127.0.0.1:' + site.address().port + '/destination-london/'
    const browser = await { chromium, webkit, firefox }[engine].launch(
      engine === 'chromium' ? { args: ['--enable-unsafe-swiftshader'] } : {},
    )
    t.after(async () => {
      await browser.close()
      site.close()
    })
    const errors = []
    const page = async (width, height, flat) => {
      const p = await browser.newPage({
        viewport: { width, height },
        hasTouch: true,
        isMobile: engine !== 'firefox' && width < 900,
      })
      p.setDefaultTimeout(9000)
      p.on('pageerror', (e) => errors.push(e.message))
      await p.addInitScript((useMap) => {
        localStorage.setItem('destination-london:motion', '0')
        if (useMap) localStorage.setItem('destination-london:flat', '1')
      }, flat)
      return p
    }
    const a = await page(390, 844, engine !== 'chromium'),
      b = await page(1280, 790, true),
      watch = await page(768, 1024, true)
    await a.goto(url)
    assert.equal(await a.title(), 'Destination London')
    if (engine === 'chromium') await visible(a.locator('canvas'))
    await ui(a, 'create').tap()
    await a.locator('[value=dispatch]').check()
    await click(a, 'paint:2')
    await player(a, 'Avery')
    const code = await a.locator('.code').innerText()
    const join = url + '?join=' + code
    await b.goto(join)
    await player(b, 'Robin')
    await click(b, 'ready')
    await visible(a.locator('.driver').filter({ hasText: 'Ready' }))
    await watch.goto(join)
    await click(watch, 'watch')
    await visible(watch.getByText('Watching the lobby'))
    await click(a, 'start')
    await visible(a.locator('.ticket').first())
    await visible(watch.getByText('Watching', { exact: true }))
    await click(a, 'menu')
    await click(a, 'pause')
    await visible(b.getByText('Game paused'))
    await click(a, 'resumeGame')
    await b.getByText('Game paused').waitFor({ state: 'hidden' })
    await a.locator('.ticket').first().tap()
    await click(a, 'next')
    await a.locator('[data-ui^="reserve:"]').tap()
    await visible(b.locator('.turn small').filter({ hasText: /Your turn/i }))
    await b.locator('.ticket').first().focus()
    await b.keyboard.press('Enter')
    await b.locator('[data-ui^="reserve:"]').click()
    await visible(ui(a, 'roll'))
    await a.locator('.controls>.ticket').tap()
    await visible(a.getByText('My destination', { exact: true }))
    await click(a, 'close')
    assert.equal(await ui(a, 'route').count(), 0)
    const state = () => JSON.parse(db.prepare('SELECT data FROM london_rooms WHERE code=?').get(code).data)
    if (engine === 'chromium') {
      await click(a, 'angle')
      await click(a, 'zoomIn')
      await click(a, 'reset')
      const target = a.locator('#tags [data-node=marylebone]')
      await a.bringToFront()
      await a.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
      )
      const touch = await a.context().newCDPSession(a)
      const gesture = (type, ...touchPoints) => touch.send('Input.dispatchTouchEvent', { type, touchPoints })
      const frame = () =>
        a.evaluate(
          () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
        )
      const before = await target.boundingBox()
      await gesture('touchStart', { x: 130, y: 350, id: 0 }, { x: 260, y: 350, id: 1 })
      await gesture('touchMove', { x: 100, y: 310, id: 0 }, { x: 290, y: 390, id: 1 })
      await gesture('touchEnd')
      await frame()
      assert.notDeepEqual(await target.boundingBox(), before)
      assert.equal(state().rolls, 0)
      await click(a, 'reset')
      await frame()
      const centre = async (el) => {
        const r = await el.boundingBox()
        return { x: r.x + r.width / 2, y: r.y + r.height / 2, id: 0 }
      }
      const clock = await a.locator('[data-node="westminster"]').boundingBox()
      await a.touchscreen.tap(clock.x + clock.width / 2 - 32, clock.y - 16)
      await visible(ui(a, 'landmark:westminster'))
      await ui(a, 'landmark:westminster').tap()
      await a.locator('dialog[open]').waitFor({ state: 'hidden' })
      await click(a, 'reset')
      await frame()
      const [x, y] = (await a.locator('canvas').getAttribute('data-die')).split(',').map(Number)
      await a.touchscreen.tap(x, y)
      await visible(ui(a, 'drive'))
      await frame()
      const source = await centre(a.locator('#tags .here'))
      await gesture('touchStart', source)
      await gesture('touchMove', { x: 12, y: 126, id: 0 })
      await gesture('touchEnd')
      await frame()
      assert.equal(state().rolls, 1)
      await gesture('touchStart', source)
      await gesture('touchMove', await centre(target))
      await gesture('touchEnd')
      await visible(a.locator('dialog[open] [data-ui^="via:"]').first())
      await click(a, 'close')
    } else await ui(a, 'roll').tap()
    await visible(ui(a, 'drive'))
    const rolled = state()
    assert.equal(rolled.players[0].node, 'paddington')
    assert.equal(rolled.actor, 0)
    assert.equal(rolled.rolls, 1)
    assert.equal(await ui(a, 'roll').count(), 0)
    await a.reload()
    await visible(ui(a, 'drive'))
    assert.deepEqual(state().roll, rolled.roll)
    const marylebone = streetPlans(rolled).find((o) => o.directions[0] === 'marylebone')
    await click(a, 'route')
    await click(a, 'via:' + marylebone.id)
    assert.equal(state().rev, rolled.rev)
    await click(a, 'drive')
    await visible(ui(b, 'roll'))
    const saved = state()
    assert.deepEqual(saved.ride.steps, marylebone.via)
    assert.equal(saved.ride.steps[0], 'e01-0')
    await a.reload()
    await visible(a.locator('.dock'))
    assert.equal(state().players[0].job, saved.players[0].job)
    assert.equal(state().players[0].node, saved.players[0].node)
    await a.setViewportSize({ width: 844, height: 390 })
    await click(a, 'collapse')
    await click(a, 'collapse')
    await click(a, 'menu')
    await click(a, 'settings')
    if (engine === 'chromium') await click(a, 'set:flat')
    await click(a, 'close')
    await a.setViewportSize({ width: 360, height: 740 })
    await visible(a.locator('#flat [data-stop]').first())
    assert.equal(await a.locator('#flat svg [data-stop]').count(), 20)
    assert.equal(await a.locator('#flat svg rect[width="36"]').count(), 77)
    await b.reload()
    await visible(b.locator('.dock'))
    await watch.reload()
    await visible(watch.locator('.dock'))
    // Drive the real controls. The fixture chooses ordinary moves without modifying the room.
    for (let i = 0; i < 85 && state().phase !== 'results'; i++) {
      const g = state(),
        p = [a, b][g.actor]
      await visible(p.locator('main[data-revision="' + g.rev + '"] .dock'))
      const cmd = bot(g)
      await visible(p.locator('.turn small').filter({ hasText: /Your turn/i }))
      if (cmd.action === 'reserve') {
        await click(p, 'card:' + cmd.id)
        await click(p, 'reserve:' + cmd.id)
      } else if (cmd.action === 'move') await p.locator('#flat [data-stop="' + cmd.to + '"]').press('Enter')
      else {
        await click(p, cmd.action)
        if (['end', 'pass'].includes(cmd.action)) await click(p, 'confirm:' + cmd.action)
      }
      for (let k = 0; k < 100 && state().rev === g.rev; k++) await p.waitForTimeout(15)
      assert.equal(
        state().rev,
        g.rev + 1,
        JSON.stringify(cmd) +
          ' ' +
          (state().rev === g.rev ? await p.locator('body').innerText() : '') +
          ' ' +
          errors,
      )
    }
    for (const p of [a, b, watch]) await visible(p.getByText('Final scores'))
    assert.deepEqual(errors, [])
    assert.equal(state().round, 8)
    assert.ok(state().done.length)
  },
)

test(
  'delayed messages, connection loss before acknowledgement and automatic retry',
  { skip: engine !== 'chromium', timeout: 35000 },
  async (t) => {
    const { site } = await import('../server.mjs?recovery')
    site.listen(0, '127.0.0.1')
    await once(site, 'listening')
    const url = 'http://127.0.0.1:' + site.address().port + '/destination-london/'
    const browser = await chromium.launch()
    t.after(async () => {
      await browser.close()
      site.close()
    })
    const p = await browser.newPage({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true })
    await p.addInitScript(() => localStorage.setItem('destination-london:flat', '1'))
    let drop = false,
      attempts = 0,
      cut = false
    await p.routeWebSocket('**/destination-london/ws', (route) => {
      attempts++
      const upstream = route.connectToServer()
      route.onMessage((message) => upstream.send(message))
      upstream.onMessage(async (message) => {
        if (cut && attempts === 1) return
        if (drop && !cut && JSON.parse(message).ack) {
          cut = true
          await route.close({ code: 1012, reason: 'Restart' })
          return
        }
        await new Promise((resolve) => setTimeout(resolve, 150))
        route.send(message)
      })
    })
    await p.goto(url)
    await click(p, 'create')
    await player(p, 'Driver')
    const code = await p.locator('.code').innerText()
    drop = true
    await click(p, 'bot')
    await visible(p.locator('.driver').nth(1))
    assert.ok(cut && attempts >= 2)
    await p.waitForTimeout(700)
    assert.equal(await p.locator('.driver').count(), 2)
    assert.equal(JSON.parse(db.prepare('SELECT data FROM london_rooms WHERE code=?').get(code).data).rev, 2)
  },
)

test('River shift · private destinations, roll recovery and finish', { timeout: 150000 }, async (t) => {
  const { site } = await import('../server.mjs?shift')
  site.listen(0, '127.0.0.1')
  await once(site, 'listening')
  const url =
    process.env.LONDON_TEST_URL || 'http://127.0.0.1:' + site.address().port + '/destination-london/'
  const browser = await { chromium, webkit, firefox }[engine].launch(
    engine === 'chromium' ? { args: ['--enable-unsafe-swiftshader'] } : {},
  )
  t.after(async () => {
    await browser.close()
    site.close()
  })
  const errors = [],
    states = []
  const pages = await Promise.all(
    [0, 1, 2].map(async (i) => {
      const p = await browser.newPage({
        viewport: { width: i === 0 ? 390 : 360, height: 800 },
        hasTouch: true,
        isMobile: engine !== 'firefox',
      })
      p.setDefaultTimeout(8500)
      p.on('pageerror', (e) => errors.push(e.message))
      p.on('websocket', (ws) =>
        ws.on('framereceived', (frame) => {
          const m = JSON.parse(frame.payload)
          if (m.state) states[i] = m.state
          if (m.error) errors.push(m.error)
        }),
      )
      await p.addInitScript(
        (flat) => {
          localStorage.setItem('destination-london:motion', '0')
          if (flat) localStorage.setItem('destination-london:flat', '1')
        },
        i !== 0 || engine !== 'chromium',
      )
      return p
    }),
  )
  const [a, b, w] = pages
  await a.goto(url)
  await ui(a, 'create').tap()
  await a.locator('[value=shift]').check()
  await player(a, 'Ellis')
  const join = url + '?join=' + (await a.locator('.code').innerText())
  await b.goto(join)
  await player(b, 'Kim')
  await click(b, 'ready')
  await visible(a.locator('.driver').filter({ hasText: 'Ready' }))
  await w.goto(join)
  await click(w, 'watch')
  await visible(w.getByText('Watching the lobby'))
  await click(a, 'start')
  await visible(ui(a, 'roll'))
  await visible(ui(w, 'players').last())
  await visible(w.locator('.wallet'))
  assert.equal(await w.locator('.ticket').count(), 0)
  assert.equal(await a.locator('.hand .ticket').count(), 3)
  for (const s of states) {
    assert.ok(s.shift)
    assert.ok(!s.pile && !s.diceSeed && !s.events)
    s.players.forEach((p, i) => assert.equal(Boolean(p.hand), i === s.me))
  }
  if (engine === 'chromium') await visible(a.locator('canvas'))
  const capture = async (name) => {
    if (process.env.LONDON_SHOTS) {
      await a.waitForTimeout(350)
      await a.screenshot({ path: process.env.LONDON_SHOTS + '/' + name + '.png' })
    }
  }
  await capture('table')
  await a.locator('.ticket').first().tap()
  await click(a, 'next')
  await visible(a.locator('.postcard'))
  await capture('card')
  await click(a, 'close')
  await ui(a, 'roll').tap()
  await visible(ui(a, 'drive'))
  const die = states[0].roll
  assert.ok(states[0].plans.length)
  await visible(b.locator('.turn small').filter({ hasText: 'Rolled' }))
  assert.equal(states[1].plans.length, 0)
  await a.reload()
  await visible(ui(a, 'drive'))
  assert.deepEqual(states[0].roll, die)
  await capture('roll')
  await click(a, 'route')
  await visible(a.locator('.routes button').first())
  await a.locator('.routes button').first().tap()
  await a.setViewportSize({ width: 800, height: 390 })
  await capture('landscape')
  await a.setViewportSize({ width: 390, height: 800 })
  if (engine === 'chromium') {
    await click(a, 'menu')
    await click(a, 'settings')
    await click(a, 'set:flat')
    await click(a, 'close')
  }
  await visible(a.locator('#flat [data-stop=paddington]'))
  assert.equal(await a.locator('#flat svg [data-stop]').count(), 20)
  assert.equal(await a.locator('#flat svg rect[width="36"]').count(), 81)
  let moves = 0
  for (; moves < 500 && states[0].phase !== 'results'; moves++) {
    const s = states[0],
      p = pages[s.actor]
    const next = s.roll ? 'drive' : 'roll'
    await ui(p, next).tap()
    await a.locator('main[data-revision="' + (s.rev + 1) + '"]').waitFor({ state: 'attached' })
  }
  for (const p of pages) await visible(p.getByText('Final scores'))
  assert.ok(states[0].done.length > 0)
  assert.deepEqual(states[0].winners, states[1].winners)
  assert.deepEqual(errors, [])
  console.log(engine, moves, 'actions', states[0].done.length, 'fares')
})
