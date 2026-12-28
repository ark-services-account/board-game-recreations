import test from 'node:test'
import { coursePoint, progress } from './circuit.mjs'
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
test('the racing miniature clears adjoining spaces throughout its stride', async () => {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  try {
    const p = await browser.newPage()
    await p.goto(url)
    const limits = await p.evaluate(async () => {
      const base = document.querySelector('script[src$="/play.js"]').src
      const { miniature } = await import(new URL('models.js', base))
      const { fitRunner } = await import(new URL('table.js', base))
      const T = await import('three')
      const horse = miniature(new T.Group(), { color: '#9b3021' }, 0, 1)
      fitRunner(horse)
      const bounds = new T.Box3()
      for (let i = 0; i < 24; i++) {
        horse.run((i * Math.PI) / 12, i === 0 ? 0 : 1)
        bounds.expandByObject(horse.root, true)
      }
      return [bounds.min.x, bounds.max.x, bounds.min.z, bounds.max.z]
    })
    const halfSpace = 4.88 / 10
    assert.ok(limits[0] > -halfSpace && limits[1] < halfSpace, JSON.stringify(limits))
    assert.ok(limits[1] - limits[0] > 0.84)
    assert.ok(limits[2] > -0.295 && limits[3] < 0.295)
  } finally {
    await browser.close()
  }
})
test(
  'portrait taps inspect the three landmarks and select a pace from the track without committing',
  { timeout: 45000 },
  async () => {
    const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
    try {
      const p = await browser.newPage({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
        reducedMotion: 'reduce',
      })
      p.setDefaultTimeout(7000)
      const tap = (k) =>
        p
          .locator('[data-do="' + k + '"]:visible')
          .first()
          .tap()
      await p.goto(url)
      await tap('endTour')
      await tap('solo')
      await p.selectOption('#mode', 'pace')
      await p.fill('#nickname', 'Robin')
      await p.locator('[type=submit]').tap()
      for (const k of ['target:0', 'pick', 'target:1', 'forecast']) await tap(k)
      await p.locator('[data-do=lock]').waitFor()
      await p.waitForTimeout(650)
      const box = await p.locator('#surface').boundingBox()
      const hit = (x, y) => p.touchscreen.tap(box.x + box.width * x, box.y + box.height * y)
      for (const [x, y, key] of [
        [0.414, 0.704, 'stables'],
        [0.414, 0.286, 'stewards'],
        [0.5, 0.4, 'grandstand'],
      ]) {
        await hit(x, y)
        await p.locator('[data-do="visit:' + key + '"]').waitFor()
        await tap('close')
      }
      await hit(0.546, 0.705)
      await p.locator('[data-do="focus:0"]').waitFor()
      await tap('close')
      await hit(0.546, 0.285)
      await p.locator('#sheet [data-do="runner:0"]').waitFor()
      await tap('close')
      await hit(0.81, 0.67)
      await p.locator('#sheetTitle').waitFor()
      assert.equal(await p.locator('#sheetTitle').textContent(), 'Sector 2')
      const choice = p.locator('[data-do^="route:"]').first()
      const pace = (await choice.getAttribute('data-do')).split(':')[1]
      await choice.tap()
      assert.ok(await p.locator('[data-do="pace:' + pace + '"].chosen').count())
      assert.ok(await p.locator('[data-do=lock]').isEnabled())
      await tap('camera')
      await tap('view:top')
      await tap('view:reset')
    } finally {
      await browser.close()
    }
  },
)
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
        await tap('endTour')
        await tap('solo')
        await p.selectOption('#mode', 'pace')
        await p.fill('#nickname', 'Scout')
        await p.locator('[type=submit]').tap()
        await p.waitForSelector('[data-do=pick]')
        const is3D = await p.locator('#table').isVisible()
        console.log(engine.name(), is3D ? 'WebGL' : '2D')
        if (engine === chromium) assert(is3D)
        if (is3D) {
          await p.waitForTimeout(1350)
          const box = await p.locator('#surface').boundingBox()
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
for (const engine of [chromium, webkit, firefox]) {
  test(
    engine.name() + ' taps a private slip, checks the balance, rolls and resumes',
    { timeout: 55000 },
    async () => {
      const browser = await engine.launch({
        args: engine === chromium ? ['--enable-unsafe-swiftshader'] : [],
      })
      try {
        const p = await browser.newPage({
          viewport: { width: 390, height: 844 },
          hasTouch: true,
          reducedMotion: 'reduce',
          isMobile: engine !== firefox,
        })
        p.setDefaultTimeout(9000)
        const errors = []
        p.on('pageerror', (e) => errors.push(e.message))
        process.env.RACING_PRACTICE_SEED = '69'
        let roll, planning
        p.on('websocket', (socket) =>
          socket.on('framereceived', ({ payload }) => {
            const g = JSON.parse(payload).state
            if (g?.phase === 'ROUND_ROUTE') planning = g
            if (g?.phase === 'ROUND_RESOLVE' && g.turn === 0) roll = g.last[0]
          }),
        )
        const tap = (k) =>
          p
            .locator('[data-do="' + k + '"]:visible')
            .first()
            .tap()
        await p.goto(url)
        if (engine === chromium) {
          for (const key of ['tour:1', 'sample:5000', 'tour:2', 'sampleRoll', 'sampleBlock', 'tour:3'])
            await tap(key)
          assert.match(await p.locator('#sheet').innerText(), /£30,000/)
        }
        await tap('endTour')
        await tap('solo')
        assert.equal(await p.inputValue('#mode'), 'meeting')
        await p.fill('#nickname', 'Scout')
        await p.locator('button[type=submit]').tap()
        await tap('stable')
        await p.selectOption('[data-heat="0"]', '6')
        await tap('close')
        for (const key of ['target:0', 'pick']) await tap(key)
        if (engine === chromium) {
          await p.locator('[data-do=skipBet]').waitFor()
          for (const [width, height] of [
            [320, 640],
            [740, 360],
            [1280, 800],
            [390, 844],
          ]) {
            await p.setViewportSize({ width, height })
            const layout = await p.evaluate(() => {
              const table = document.querySelector('#table').getBoundingClientRect()
              const surface = document.querySelector('#surface').getBoundingClientRect()
              const dock = document.querySelector('#dock').getBoundingClientRect()
              return {
                full: table.width === innerWidth && table.height === innerHeight,
                clear: surface.bottom <= dock.top + 1 || surface.right <= dock.left + 1,
                fits: ['#bar', '#dock'].every((sel) => {
                  const el = document.querySelector(sel)
                  return el.scrollWidth <= el.clientWidth + 1
                }),
              }
            })
            assert.deepEqual(layout, { full: true, clear: true, fits: true }, width + 'px tabletop')
            await tap('fold')
            const tab = await p.locator('.unfold').boundingBox()
            assert.ok(tab.width > 100 && tab.x + tab.width <= width + 1)
            await tap('fold')
          }
          await tap('standings')
          assert.equal(await p.locator('#sheetTitle').textContent(), 'Race order')
          await tap('close')
        }
        for (const key of ['target:2', 'stake:2000']) await tap(key)
        assert.match(await p.locator('#dock').innerText(), /including stake/)
        if (engine === chromium) {
          await tap('ledger')
          await p.locator('.priceGrid').locator('..').locator('summary').tap()
          assert.equal(await p.locator('.priceGrid td').count(), 36)
          assert.equal(await p.locator('.priceGrid td').last().textContent(), '50/1')
          await p.locator('details summary').last().tap()
          assert.equal(await p.locator('.banknotes button').count(), 8)
          await tap('bill:0')
          await tap('useNote:0')
          assert.match(await p.locator('[data-do=bet]').innerText(), /5,000/)
          await tap('stake:2000')
        }
        await tap('bet')
        await tap('ledger')
        const slip = await p.locator('#sheet').innerText()
        assert.match(slip, /£18,000 available/)
        assert.match(slip, /£2,000 reserved/)
        await tap('close')
        await p.reload()
        await p.locator('[data-do=roll]').waitFor({ timeout: 18000 })
        assert.match(await p.locator('#dock').innerText(), /£2,000 on #3/)
        await tap('card:0')
        await tap('use')
        if (engine === chromium) {
          await p.waitForTimeout(650)
          const box = await p.locator('#surface').boundingBox()
          await p.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height * 0.495)
        } else {
          await p.setViewportSize({ width: 740, height: 360 })
          await tap('roll')
        }
        await p.locator('[data-do=move]').waitFor()
        const choice = planning.own.routes.findIndex((opt) => opt.lane === 2)
        assert.ok(choice >= 0)
        const die = planning.last[0].die
        assert.equal(planning.runners[0].pos, 0)
        await p.reload()
        await p.locator('[data-do=move]').waitFor()
        assert.equal(planning.last[0].die, die)
        if (engine === chromium) {
          // Project the chosen cell onto the portrait camera, then exercise the actual raycaster.
          await p.waitForTimeout(700)
          const box = await p.locator('#surface').boundingBox()
          const dest = planning.own.routes[choice]
          const [x, z] = coursePoint(progress(dest), dest.lane)
          const scale = Math.min(box.width / 15.1, box.height / (23 * Math.sin(1.22) + 2.95 * Math.cos(1.22)))
          await p.touchscreen.tap(
            box.x + box.width / 2 + z * scale,
            box.y + box.height / 2 - (x * Math.sin(1.22) - 0.185 * Math.cos(1.22)) * scale,
          )
        } else await tap('lane:' + choice)
        assert.match(await p.locator('[data-do=move]').innerText(), /lane 2/i)
        await tap('move')
        await p.waitForFunction(
          () =>
            document.querySelector('.rolled') ||
            document.querySelector('#dock')?.innerText.includes('Automated runner'),
        )
        assert.equal(roll?.die, die)
        assert.equal(roll.path.at(-1).lane, 2)
        await tap('ledger')
        await p.waitForTimeout(2050)
        assert.ok(await p.locator('#sheet').isVisible())
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        assert.deepEqual(errors, [])
      } finally {
        await browser.close()
      }
    },
  )
}
