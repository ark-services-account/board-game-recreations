import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { chromium } from 'playwright'

process.env.DATABASE_PATH = ':memory:'
process.env.RISK_DATABASE = ':memory:'
delete process.env.PUBLIC_ORIGIN
const { site } = await import('../server.mjs')

test('open from the hub, customise, reload and deploy with laptop controls', async (t) => {
  site.listen(0, '127.0.0.1')
  await once(site, 'listening')
  t.after(() => site.close())
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(5000)
  const click = (id) =>
    page
      .locator('[data-do="' + id + '"]')
      .first()
      .click()
  await page.goto('http://127.0.0.1:' + site.address().port + '/')
  await page.locator('a[href="/nightshift/"]').click()
  await page.getByRole('button', { name: 'Continue as guest' }).click()
  await click('profiles')
  await click('slot-1')
  await click('kit')
  await click('role-1')
  await click('gun-3')
  await click('tab-3')
  await click('helmet-2')
  await page.reload()
  const data = await page.evaluate(() => JSON.parse(localStorage.getItem('nightshift-v1')))
  assert.equal(data.slot, 1)
  assert.equal(data.profiles[1].role, 1)
  assert.equal(data.profiles[1].kits[1].primary, 3)
  assert.equal(data.profiles[1].kits[1].helmet, 2)
  assert.equal(data.profiles[0].role, 0)
  await click('story')
  assert.ok(await page.locator('[data-do="select-1"]').isDisabled())
  await click('go')
  await page.keyboard.down('d')
  await page.keyboard.press('w')
  await page.mouse.move(900, 400)
  await page.mouse.down()
  await page.waitForTimeout(300)
  await page.mouse.up()
  await page.keyboard.up('d')
  await page.keyboard.press('q')
  await page.keyboard.press('r')
  await page.keyboard.press('Escape')
  await click('settings')
  await click('back')
  await click('resume')
  await page.keyboard.press('p')
  await click('quit')
  await click('back')
  await click('custom')
  await page.locator('[data-field="2"]').selectOption('boss')
  await click('go')
  await page.waitForTimeout(300)
  assert.ok(await page.locator('#arena').isVisible())
  assert.deepEqual(errors, [])
})
