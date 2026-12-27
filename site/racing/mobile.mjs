import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { chromium, webkit, firefox } from 'playwright'
process.env.DATABASE_PATH = ':memory:'
process.env.RISK_DATABASE = ':memory:'
delete process.env.PUBLIC_ORIGIN
const { site } = await import('../server.mjs')
site.listen(0, '127.0.0.1')
await once(site, 'listening')
test.after(() => site.close())
const url = 'http://127.0.0.1:' + site.address().port + '/racing/'
for (const engine of [chromium, webkit, firefox]) {
  test(
    engine.name() + ' compact mobile controls, hand and network interruption',
    { timeout: 55000 },
    async () => {
      const browser = await engine.launch(
        engine === chromium ? { args: ['--enable-unsafe-swiftshader'] } : {},
      )
      const errors = []
      try {
        const p = await browser.newPage({
          viewport: { width: 360, height: 740 },
          isMobile: engine !== firefox,
          hasTouch: true,
        })
        p.setDefaultTimeout(11000)
        const tap = (k) =>
          p
            .locator('[data-do="' + k + '"]:visible')
            .first()
            .tap()
        p.on('pageerror', (e) => errors.push(e.message))
        await p.route('**/racing/assets/**', async (r) => {
          await new Promise((f) => setTimeout(f, 150))
          await r.continue()
        })
        await p.goto(url)
        await tap('solo')
        await p.fill('#nickname', 'Scout')
        await p.locator('[type=submit]').tap()
        await p.waitForSelector('[data-do=pick]')
        const is3D = await p.locator('#table').isVisible()
        console.log(engine.name(), is3D ? 'WebGL' : '2D')
        if (engine === chromium) assert(is3D)
        if (is3D) {
          await p.waitForTimeout(1350)
          const box = await p.locator('#table').boundingBox()
          await p.touchscreen.tap(box.x + box.width * 0.27, box.y + box.height * 0.445)
          await p.locator('[data-do=pick]:enabled').waitFor()
        } else await tap('target:0')
        await tap('pick')
        await p.waitForSelector('[data-do=forecast]')
        await tap('target:1')
        await tap('forecast')
        await p.locator('#dock [data-do="card:0"]').waitFor()
        await tap('card:0')
        await tap('use')
        if (await p.locator('#dock .choices').count()) await tap('target:1')
        await tap('pace:cruise')
        await tap('lock')
        await p.getByText('They’re off!').waitFor()
        await p.context().setOffline(true)
        await p.waitForTimeout(700)
        await p.context().setOffline(false)
        await p.reload()
        await p.waitForSelector('[data-do=lock]')
        assert.equal(await p.locator('#dock .hand button').count(), 2)
        await tap('room')
        await tap('gear')
        if (is3D) await p.locator('[data-pref=flat]').check()
        await tap('close')
        await p.locator('#flat').waitFor()
        for (const [width, height] of [
          [320, 640],
          [740, 360],
          [1024, 768],
        ]) {
          await p.setViewportSize({ width, height })
          const fits = await p.evaluate(() =>
            ['#dock', '#bar', '#flat'].every((s) => {
              const a = document.querySelector(s)
              return a.scrollWidth <= a.clientWidth + 1
            }),
          )
          assert(fits, 'No horizontal overflow at ' + width)
        }
        await p.locator('[data-do="pace:hold"]').press('Enter')
        await p.locator('[data-do=lock]').press('Enter')
        await p.getByText('They’re off!').waitFor()
        assert.deepEqual(errors, [])
      } finally {
        await browser.close()
      }
    },
  )
}
