// Render the same miniatures used at the table for Game Room's catalogue.
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1050, height: 700 } })
  page.on('pageerror', console.error)
  await page.route('http://table.test/**', (route) => {
    const name = new URL(route.request().url()).pathname.slice(1)
    if (!name)
      return route.fulfill({
        contentType: 'text/html',
        body: `<style>*{margin:0}canvas{width:100%;height:100%}</style>
      <canvas></canvas><script type="importmap">{"imports":{"three":"/three.module.js"}}</script>
      <script type="module">
      import { makeTable } from './table.js'
      const [board,horses]=await Promise.all(['board','horses'].map(k=>fetch(k+'.json').then(r=>r.json())))
      makeTable(document.querySelector('canvas'),board,horses,{},()=>{},{})
      requestAnimationFrame(()=>requestAnimationFrame(()=>document.title='ready'))
      </script>`,
      })
    const file = name.startsWith('three.') ? '../../games/risk/node_modules/three/build/' + name : name
    return route.fulfill({
      contentType: name.endsWith('.json') ? 'application/json' : 'text/javascript',
      body: readFileSync(new URL(file, import.meta.url)),
    })
  })
  await page.goto('http://table.test/')
  await page.waitForFunction(() => document.title === 'ready', null, { timeout: 15000 })
  await page.screenshot({ path: 'site/racing/cover.jpg', quality: 92 })
  for (const size of [192, 512]) {
    await page.setViewportSize({ width: size, height: size })
    await page.setContent(`<style>body{margin:0;background:#082e28}</style>
      <svg viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="45" fill="none" stroke="#ffca78" stroke-width="2"/>
      <path fill="#ffca78" d="M25 80 Q22 49 44 33L40 17L54 25L60 16L62 32L83 53L75 65L55 54L64 80Z"/>
      <path fill="#082e28" d="M35 80Q29 58 45 46Q37 60 46 80M48 32L54 29L50 26Z"/>
      <circle fill="#082e28" cx="60" cy="39" r="2.5"/>
      <path stroke="#082e28" fill="none" stroke-width="2" d="M70 62L79 48M55 31L52 51L71 59"/>
      <path stroke="#fff4d8" stroke-width="3" d="M22 80H68"/>
      </svg>`)
    await page.screenshot({ path: 'site/racing/icon-' + size + '.png' })
  }
} finally {
  await browser.close()
}
