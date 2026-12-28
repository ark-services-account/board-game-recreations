// Produce the catalogue art from the same procedural models that players see.
import { join } from 'node:path'
import { chromium } from 'playwright'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
process.env.DATABASE_PATH = ':memory:'
process.env.RISK_DATABASE = ':memory:'
const { site } = await import('../server.mjs')
site.listen(0, '127.0.0.1')
await once(site, 'listening')
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const p = await browser.newPage({ viewport: { width: 900, height: 600 } })
  const dir = fileURLToPath(new URL('.', import.meta.url))
  const url = 'http://127.0.0.1:' + site.address().port + '/destination-london/'
  await p.goto(url)
  await p.locator('canvas').waitFor()
  await p.evaluate(async () => {
    document.body.className = 'art' + (document.body.classList.contains('classic') ? ' classic' : '')
    document.querySelector('main').hidden = true
    document.querySelector('header').style.display = 'none'
    document.querySelector('#table').style.display = 'none'
    const { build } = await import(
      document.querySelector('script[type=module]').src.replace('play.js', 'scene.js')
    )
    const s = build(document.body, () => {}, true)
    s.update(null, { motion: false })
    s.resize(0)
  })
  await p.locator('body > canvas[data-rendered]').waitFor()
  const edition = process.env.LONDON_EDITION
  await p.screenshot({ path: edition ? join(edition, 'london-cover.jpg') : dir + 'cover.jpg', quality: 94 })
  await p.goto(url + 'cab.svg')
  for (const size of edition ? [] : [192, 512]) {
    await p.setViewportSize({ width: size, height: size })
    await p.screenshot({ path: dir + 'icon-' + size + '.png', omitBackground: true })
  }
} finally {
  await browser.close()
  site.close()
}
