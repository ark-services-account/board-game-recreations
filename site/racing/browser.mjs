import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { chromium } from 'playwright'

process.env.DATABASE_PATH = ':memory:'
process.env.RISK_DATABASE = ':memory:'
delete process.env.PUBLIC_ORIGIN
const { site } = await import('../server.mjs')
const { replay } = await import('./rooms.mjs')
const { db } = await import('../records.mjs')
test(
  'four private browsers, spectator and reconnect finish four heats and agree with replay',
  { timeout: 240000 },
  async () => {
    site.listen(0, '127.0.0.1')
    await once(site, 'listening')
    const url = 'http://127.0.0.1:' + site.address().port + '/racing/'
    const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
    const pages = [],
      errors = [],
      views = []
    async function client(width, height, flat = true) {
      const i = pages.length
      const p = await browser.newPage({ viewport: { width, height }, isMobile: i > 0, hasTouch: true })
      pages.push(p)
      p.setDefaultTimeout(11000)
      p.on('pageerror', (e) => errors.push(e.message))
      p.on('websocket', (ws) =>
        ws.on('framereceived', ({ payload }) => {
          const data = JSON.parse(payload)
          if (data.state) views[i] = data.state
          if (data.error) errors.push(data.error)
        }),
      )
      await p.addInitScript(
        (flat) => (localStorage.raceOptions = JSON.stringify({ flat, reduced: true, sound: false })),
        flat,
      )
      await p.goto(url)
      await tap(p, 'endTour')
      return p
    }
    const button = (p, k) => p.locator('[data-do="' + k + '"]:visible').first()
    const tap = (p, k) => button(p, k).tap()
    const join = async (p, name, code) => {
      await tap(p, code ? 'join' : 'host')
      if (!code) await p.selectOption('#mode', 'pace')
      if (code) await p.fill('#code', code)
      await p.fill('#nickname', name)
      await p.locator('#entry button[type=submit]').tap()
      await p.locator('.code').waitFor()
    }
    try {
      const host = await client(1280, 800, false)
      await join(host, 'Copper')
      const code = views[0].code
      const others = [await client(390, 844), await client(820, 390), await client(768, 1024)]
      for (const [i, p] of others.entries()) {
        await join(p, 'Rider ' + (i + 2), code)
        await tap(p, 'ready')
      }
      const racers = pages.slice()
      const viewer = await client(360, 740)
      await tap(viewer, 'join')
      await viewer.fill('#code', code)
      await tap(viewer, 'watch')
      await viewer.locator('.code').waitFor()
      await tap(host, 'start')
      await button(host, 'pick').waitFor()
      assert.equal(await host.locator('#table').isVisible(), true)
      assert.equal(new Set(views.map((v) => v.me)).size, 5)
      assert.equal(views[4].own, null)
      for (let heat = 1; heat <= 4; heat++) {
        await Promise.all(
          racers.map(async (p, i) => {
            await button(p, 'pick').waitFor()
            assert.equal(await p.evaluate(() => document.body.scrollWidth <= innerWidth), true)
            await tap(p, 'target:' + (i % 2))
            await tap(p, 'pick')
          }),
        )
        await button(host, 'forecast').waitFor()
        if (heat === 1) {
          await tap(host, 'room')
          await tap(host, 'pause')
          await others[0].getByText('Race paused').waitFor()
          await tap(host, 'pause')
        }
        await Promise.all(
          racers.map(async (p, i) => {
            await button(p, 'forecast').waitFor()
            await tap(p, 'target:' + i)
            await tap(p, 'forecast')
          }),
        )
        for (let round = 1; round <= 25; round++) {
          await host.waitForFunction(() =>
            document.querySelector('[data-do=lock],[data-do=next],[data-do=rematch]'),
          )
          if (views[0].phase !== 'ROUND_COMMIT') break
          assert.equal(views[0].round, round)
          assert.equal(views[4].own, null)
          if (round === 1 && heat === 1) {
            await tap(host, 'card:0')
            await host.locator('.paper').waitFor()
            await tap(host, 'nextCard')
            await tap(host, 'close')
            for (const k of ['top', 'angle', 'orbit', 'in', 'out', 'reset']) await tap(host, 'view:' + k)
            const before = views[1].own
            await others[0].reload()
            await button(others[0], 'lock').waitFor()
            assert.deepEqual(views[1].own, before)
          }
          const pace = round <= 2 ? 'surge' : 'cruise'
          await Promise.all(
            racers.map(async (p) => {
              await tap(p, 'pace:' + pace)
              await tap(p, 'lock')
            }),
          )
          await host.waitForFunction(() => !document.querySelector('[data-do=lock]'))
          if (round === 1 && heat === 1) {
            await viewer.reload()
            await viewer.locator('.playing').waitFor()
            assert.equal(views[4].own, null)
          }
        }
        if (heat < 4) await tap(host, 'next')
      }
      await button(host, 'rematch').waitFor()
      await Promise.all(pages.map((p) => p.locator('#dock [data-do="result:3"]').waitFor()))
      const recorded = JSON.parse(db.prepare('SELECT state FROM races WHERE code=?').get(code).state)
      const game = replay(code)
      assert.deepEqual(game, recorded)
      assert.equal(game.results.length, 4)
      for (const v of views) {
        assert.deepEqual(v.results, game.results)
        assert.deepEqual(v.winners, game.winners)
        assert.deepEqual(
          v.players.map((p) => p.score),
          game.players.map((p) => p.score),
        )
      }
      await tap(host, 'rematch')
      await button(host, 'start').waitFor()
      assert.deepEqual(errors, [])
    } catch (e) {
      console.error(
        views.map((v) => [v.me, v.phase, v.heat, v.round]),
        errors,
      )
      throw e
    } finally {
      await browser.close()
      site.close()
    }
  },
)
