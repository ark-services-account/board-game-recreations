import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { chromium, webkit, firefox } from 'playwright'
process.env.DATABASE_PATH = ':memory:'
process.env.RISK_DATABASE = ':memory:'
const { site } = await import('../server.mjs')
const { classic } = await import('./classic.mjs')
const engine = process.env.LONDON_BROWSER || 'chromium'
test(
  'Classic · private journeys, reactions and return to rank',
  { skip: !classic && !process.env.LONDON_TEST_URL, timeout: 300000 },
  async (t) => {
    site.listen(0, '127.0.0.1')
    await once(site, 'listening')
    const base =
      process.env.LONDON_TEST_URL || 'http://127.0.0.1:' + site.address().port + '/destination-london/'
    const b = await { chromium, webkit, firefox }[engine].launch(
      engine === 'chromium' ? { args: ['--enable-unsafe-swiftshader'] } : {},
    )
    t.after(async () => {
      await b.close()
      site.close()
    })
    const states = [],
      errors = [],
      pages = []
    const button = (p, k) => p.locator('[data-ui="' + k + '"]').first()
    const tap = async (p, k) => button(p, k).tap()
    const player = async (p, n) => {
      await p.locator('input[name=driver]').fill(n)
      await p.locator('[type=submit]').tap()
    }
    for (let i = 0; i < 3; i++) {
      const p = await b.newPage({
        viewport: { width: i === 0 ? 390 : 360, height: 820 },
        hasTouch: true,
        isMobile: engine !== 'firefox',
        reducedMotion: 'reduce',
      })
      p.setDefaultTimeout(10000)
      p.on('pageerror', (e) => {
        console.log(e.message)
        errors.push(e.message)
      })
      p.on('websocket', (ws) =>
        ws.on('framereceived', (frame) => {
          const m = JSON.parse(frame.payload)
          if (m.error) errors.push(m.error)
          if (m.state) states[i] = m.state
        }),
      )
      await p.addInitScript(
        (useMap) => {
          localStorage.setItem('destination-london:motion', '0')
          if (useMap) localStorage.setItem('destination-london:flat', '1')
        },
        i !== 0 || engine !== 'chromium',
      )
      pages.push(p)
    }
    const [a, c, w] = pages
    await a.goto(base)
    await tap(a, 'create')
    assert.ok(await a.locator('[value=classic]').isChecked())
    await player(a, 'Rose')
    const link = base + '?join=' + (await a.locator('.code').innerText())
    await c.goto(link)
    await player(c, 'Leo')
    await tap(c, 'ready')
    await a.locator('.driver').filter({ hasText: 'Ready' }).waitFor()
    await w.goto(link)
    await tap(w, 'watch')
    await w.getByText('Watching the lobby').waitFor()
    await tap(a, 'start')
    for (const p of pages) await p.locator('.wallet').waitFor()
    const first = states[0].actor
    const p = pages[first]
    for (const s of states) {
      assert.ok(s.classic)
      s.players.forEach((o, i) => assert.equal(Boolean(o.hand), s.me === i))
      assert.equal(s.remaining, 39)
    }
    await a.locator('.ticket').first().tap()
    await tap(a, 'next')
    await a.locator('.postcard').waitFor()
    if (engine === 'chromium') {
      const inventory = await a.evaluate(async () => {
        const root = document.querySelector('script[type=module]').src.replace(/play.js.*/, '')
        const { miniature, sites } = await import(root + 'landmarks.js')
        const { data } = await import(root + 'common.js')
        const { Box3, Vector3 } = await import('three')
        const stops = Object.entries(data.classic.squares).filter(([, square]) => square.building)
        const invalid = []
        for (const [id, square] of stops) {
          const obj = miniature(square.label)
          const size = new Box3().setFromObject(obj).getSize(new Vector3())
          if (!sites[id] || !size.toArray().every((n) => Number.isFinite(n) && n > 0) || size.length() > 3.95)
            invalid.push(square.label)
          obj.traverse((part) => {
            if (part.isInstancedMesh) part.dispose()
          })
        }
        return { count: stops.length, invalid }
      })
      assert.deepEqual(inventory, { count: 45, invalid: [] })
      const name = await a.locator('.postcard h2').innerText()
      await a.locator('.postcard [data-ui^="landmark:"]').tap()
      const model = a.locator('.exhibit canvas')
      await model.waitFor()
      assert.equal(await a.locator('dialog h2').innerText(), name)
      const before = await a.locator('.exhibit').screenshot()
      await a.locator('.exhibit').press('ArrowRight')
      assert.notDeepEqual(await a.locator('.exhibit').screenshot(), before)
      await a.locator('dialog [data-ui^="inspect:"]').tap()
      assert.equal(await model.count(), 0)
      await a.locator('dialog [data-ui^="landmark:"]').tap()
      await a.locator('dialog [data-ui^="focus:"]').tap()
      await tap(a, 'reset')
    } else await tap(a, 'close')
    await tap(p, 'dashboard')
    await tap(p, 'turbo')
    await p.locator('.wallet').filter({ hasText: '£150' }).waitFor()
    if (engine === 'chromium') {
      await a.locator('canvas[data-die]').waitFor()
      await a.bringToFront()
      if (p === a) {
        const [x, y] = (await a.locator('canvas').getAttribute('data-die')).split(',').map(Number)
        await a.touchscreen.tap(x, y)
      } else await tap(p, 'roll')
    } else await tap(p, 'roll')
    await button(p, 'drive').waitFor()
    const roll = states[first].roll
    assert.equal(roll.faces.length, 2)
    assert.deepEqual(states[2].plans, [])
    await p.reload()
    await button(p, 'drive').waitFor()
    assert.deepEqual(states[first].roll, roll)
    await tap(p, 'route')
    await p.locator('.routes button').first().tap()
    await tap(a, 'menu')
    await tap(a, 'pause')
    await c.getByText('Game paused').waitFor()
    await tap(a, 'resumeGame')
    await c.getByText('Game paused').waitFor({ state: 'hidden' })
    if (engine === 'chromium') {
      await tap(a, 'menu')
      await tap(a, 'settings')
      await tap(a, 'set:flat')
      await tap(a, 'close')
    }
    assert.equal(await a.locator('#flat [data-ui]').count(), 213)
    const counts = {}
    for (let i = 0; i < 900 && states[0].phase !== 'results'; i++) {
      const { rev, actor } = states[0]
      const p = pages[actor]
      await p.locator('main[data-revision="' + rev + '"]').waitFor({ state: 'attached' })
      const s = states[actor],
        me = s.players[actor]
      const choice =
        s.options.find((o) =>
          ['fuel', 'repay', 'sell', 'claim', 'bump', 'request', 'rescue'].includes(o.action),
        ) ||
        s.options.find((o) => o.action === 'roll') ||
        s.options[0]
      const action = choice.action
      if (action === 'drive' && me.fuel === 1 && me.hand.length > 1) {
        await tap(p, 'route')
        await tap(p, 'garageRoute')
      }
      counts[action] = (counts[action] || 0) + 1
      if (action === 'repay') await tap(p, 'dashboard')
      await tap(p, action)
      await a.locator('main[data-revision="' + (rev + 1) + '"]').waitFor({ state: 'attached' })
    }
    for (const p of pages) await p.getByText('Final scores').waitFor()
    assert.deepEqual(errors, [])
    assert.deepEqual(states[0].winners, states[1].winners)
    assert.ok(states[0].done.length)
    console.log(counts, states[0].done.length, 'fares')
  },
)
