import { connectRaces } from './racing/rooms.mjs'
import { categoriesRequest, categoriesHealthy } from './categories/api.mjs'
import { board, lifeRequest } from './life/api.mjs'
import { attachLondon } from './destination-london/rooms.mjs'
import { cover } from './destination-london/classic.mjs'
import { catalogue } from './destination-london/game.mjs'
import { quiz } from './quiz.mjs'
import { createServer } from 'node:http'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { account, identify, read } from './accounts.mjs'
import { isAdmin } from './stats.mjs'
import { profile, serveAvatar } from './avatars.mjs'
import { db, play, report, session } from './records.mjs'
import { risk } from '../games/risk/server.mjs'

const mime = {
  html: 'text/html',
  json: 'application/json',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  mp3: 'audio/mpeg',
  webmanifest: 'application/manifest+json',
  js: 'text/javascript',
  mjs: 'text/javascript',
  css: 'text/css',
  woff2: 'font/woff2',
  txt: 'text/plain',
}
const assets = new Map(
  [
    'index.html',
    'fonts/lilita-one-latin-400-normal.woff2',
    'fonts/nunito-latin-wght-normal.woff2',
    'fonts/fontsource-lilita-one-6.0.0-LICENSE.txt',
    'fonts/fontsource-variable-nunito-6.0.1-LICENSE.txt',
    'portraits.json',
    'favicon.svg',
    'slump.svg',
    'app.webmanifest',
    'install.js',
    'sw.js',
    'icon-192.png',
    'icon-512.png',
    'touch.png',
    'risk.svg',
    'racing/app.webmanifest', 'racing/icon-192.png', 'racing/icon-512.png',
    'life/index.html', 'life/play.js', 'life/scene.js', 'life/style.css', 'life/cover.jpg',
    'life/table.js', 'life/landscape.js', 'life/vignettes.js', 'life/water.js', 'life/harvest.js', 'life/pieces.js', 'life/motion.mjs', 'life/countryside.js', 'life/landmarks.js', 'life/treasury.js',
    'quiz.html',
    'categories/index.html',
    'categories/admin.html',
    'categories/credits.html',
    'categories/play.js',
    'categories/admin.js',
    'categories/style.css',
    'master.svg',
    ...readdirSync(new URL('./pictures/', import.meta.url)).filter(file => /^P[0-9]{3}\.(png|svg|jpg)$/.test(file)).map(file => 'pictures/' + file),
    'quiz.js', 'qrcode.js',
    'account.js',
    'account.css',
  ].map((file) => ['/' + file, readFileSync(new URL(file, import.meta.url))]),
)

for (const file of ['build/three.module.js','build/three.core.js','examples/jsm/geometries/RoundedBoxGeometry.js']) {
  assets.set('/life/three/'+file,readFileSync(new URL('../games/risk/node_modules/three/'+file,import.meta.url)))
}

const shiftAssets = '/nightshift/assets/' + encodeURIComponent(process.env.BUILD_SHA || 'local') + '/'
for (const name of ['cover.jpg', 'crew.jpg', 'worlds.jpg', 'theme.mp3', 'style.css', 'game.mjs', 'data.mjs', 'battle.mjs', 'art.mjs']) {
  assets.set(shiftAssets + name, readFileSync(new URL('./nightshift/' + name, import.meta.url)))
}
for (const face of ['900-italic', '700-normal']) {
  assets.set(shiftAssets + face + '.woff2', readFileSync(new URL('./node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-' + face + '.woff2', import.meta.url)))
}
assets.set(shiftAssets + 'license.txt', readFileSync(new URL('./node_modules/@fontsource/barlow-condensed/LICENSE', import.meta.url)))
assets.set('/nightshift/index.html', readFileSync(new URL('./nightshift/index.html', import.meta.url)))
for (const page of ['/index.html', '/nightshift/index.html']) {
  assets.set(page, Buffer.from(assets.get(page).toString().replaceAll('/nightshift/assets/', shiftAssets)))
}
const raceAssets='/racing/assets/'+encodeURIComponent(process.env.BUILD_SHA||'local')+'/'
for(const [family,face] of [['dm-serif-display','400-italic'],['barlow-condensed','700-normal']]){
  const name=family+'-latin-'+face+'.woff2'
  assets.set(raceAssets+name,readFileSync(new URL('./node_modules/@fontsource/'+family+'/files/'+name,import.meta.url)))
  assets.set(raceAssets+family+'-license.txt',readFileSync(new URL('./node_modules/@fontsource/'+family+'/LICENSE',import.meta.url)))
}
for(const file of ['index.html','play.js','table.js','models.js','lettering.js','course.mjs','circuit.mjs','printed.js','turf.js','garden.js','book.mjs','betting.js','style.css','cover.jpg','horses.json','board.json','tactics.json','config.json']){
  const bytes=readFileSync(new URL('./racing/'+file,import.meta.url))
  if(file==='index.html') assets.set('/racing/index.html',Buffer.from(bytes.toString().replaceAll('/racing/assets/',raceAssets)))
  else assets.set(raceAssets+file,bytes)
}
const racingPrint = process.env.RACING_PRINT || '/data/racing-print.jpg'
if(existsSync(racingPrint))assets.set(raceAssets+'printed.jpg',readFileSync(racingPrint))
assets.set(raceAssets+'print.js', Buffer.from('export default '+assets.has(raceAssets+'printed.jpg')))
assets.set('/index.html',Buffer.from(assets.get('/index.html').toString().replaceAll('/racing/assets/',raceAssets)))
// The CDN gives scripts and images a four-hour browser TTL. Keep relative
// module imports in the same release directory as the entry point.
const lifeAssets = '/life/assets/' + encodeURIComponent(process.env.BUILD_SHA || 'local') + '/'
for (const page of ['/index.html', '/life/index.html']) {
  assets.set(page, Buffer.from(assets.get(page).toString().replaceAll('/life/assets/', lifeAssets)))
}
for (const file of ['cover.jpg', 'style.css', 'play.js', 'scene.js', 'pieces.js', 'table.js', 'landscape.js', 'vignettes.js', 'water.js', 'harvest.js', 'motion.mjs', 'countryside.js', 'landmarks.js', 'treasury.js']) {
  assets.set(lifeAssets + file, assets.get('/life/' + file))
}

const london = '/destination-london/'
const release = london + 'assets/' + encodeURIComponent(process.env.BUILD_SHA || 'local') + '/'
for (const name of readdirSync(new URL('./destination-london/', import.meta.url))) {
  if (!/\.(?:css|js|woff2|svg|png|jpg|webmanifest|html|txt)$/.test(name)) continue
  const bytes = readFileSync(new URL('./destination-london/' + name, import.meta.url))
  if (!name.endsWith('.html')) assets.set(release + name, bytes)
  assets.set(london + name, bytes)
}
for (const [key, bytes] of assets) {
  if (key.startsWith('/life/three/')) assets.set(release + key.slice('/life/'.length), bytes)
}
if (catalogue.classic) {
  if (existsSync(cover)) assets.set(release + 'cover.jpg', readFileSync(cover))
}
assets.set(release + 'catalogue.js', Buffer.from('export default ' + JSON.stringify(catalogue)))
assets.set(release + 'account.js', assets.get('/account.js'))
assets.set(release + 'account.css', assets.get('/account.css'))
const adminPage = Buffer.from(
  readFileSync(new URL('./admin.html', import.meta.url), 'utf8').replace('src="/account.js"', 'src="' + release + 'account.js"'),
)
for (const page of ['/index.html', london + 'index.html', '/life/index.html', '/racing/index.html', '/categories/index.html']) {
  const html = assets.get(page).toString().replaceAll(london + 'assets/', release)
  assets.set(page, Buffer.from(html.replace('src="/account.js"', 'src="' + release + 'account.js"')))
}

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(data))
}

export const site = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  try {
    const path = req.url.split('?')[0]
    if (path === '/healthz') {
      db.prepare('SELECT 1').get()
      return json(res, 200, { ok: true, version: process.env.BUILD_SHA || 'local' })
    }
    if (path.startsWith('/avatars/') && ['GET', 'HEAD'].includes(req.method) && serveAvatar(req, res, path.slice(9))) return
    if (path === '/api/quiz' && req.method === 'POST') return json(res, 200, quiz(await read(req, 256 * 1024), play))
    const user = identify(req)
    if (path === '/racing/healthz') {
      db.prepare('SELECT code FROM races LIMIT 1').get()
      return json(res,200,{ok:true,version:process.env.BUILD_SHA||'local'})
    }
    if (path === london+'healthz') return json(res,200,{ok:true,name:'Destination London',classic:!!catalogue.classic,stops:catalogue.classic?Object.keys(catalogue.classic.tickets).length:catalogue.nodes.length,version:process.env.BUILD_SHA||'local'})
    if (path === '/life/healthz') return json(res,board ? 200 : 503,{ok:!!board,edition:board?.version,spaces:board?.nodes.length,version:process.env.BUILD_SHA||'local'})
    if (path === '/life/board') return json(res,board ? 200 : 503,board || {error:'Edition unavailable.'})
    if (path === '/api/life') return json(res,200,await lifeRequest(req,user))
    if (path === '/categories/healthz') {
      categoriesHealthy()
      return json(res, 200, { ok: true, version: process.env.BUILD_SHA || 'local' })
    }
    if (path === '/api/categories') return json(res, 200, await categoriesRequest(req, user))
    if (path === '/api/account') return json(res, 200, await account(req, res, user))
    if (path === '/admin') {
      res.setHeader('Cache-Control', 'no-store')
      if (!isAdmin(user?.name)) return res.writeHead(302, { Location: '/' }).end()
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      return res.end(req.method === 'HEAD' ? undefined : adminPage)
    }
    if (await risk(req, res, user?.name || null)) return
    const key = path === '/' ? '/index.html' : path === '/tv' ? '/quiz.html'
      : path === '/nightshift' || path === '/nightshift/' ? '/nightshift/index.html'
      : path === '/destination-london' || path === london ? london+'index.html'
      : path === '/life' || path === '/life/' ? '/life/index.html'
      : path === '/racing' || path === '/racing/' ? '/racing/index.html'
      : path === '/categories' || path === '/categories/' ? '/categories/index.html'
      : path === '/categories/admin' ? '/categories/admin.html' : path
    if (!assets.has(key) || !['GET', 'HEAD'].includes(req.method))
      return json(res, 404, { error: 'Page unavailable.' })
    res.writeHead(200, {
      'Content-Type': mime[key.split('.').pop()] + (/\.(png|jpg|woff2|mp3)$/.test(key) ? '' : '; charset=utf-8'),
      'Cache-Control': 'no-cache',
    })
    res.end(assets.get(key))
  } catch (error) {
    if (res.headersSent) return res.end()
    if (!error.status) console.error('Site request failed', error.code || error.name)
    json(res, error.status || 500, {
      error: error.status ? error.message : 'Game Room is unavailable.',
      ...(error.field ? { field: error.field } : {}),
    })
  }
})

site.on('upgrade', (req, socket) => {
  if (!['/racing/ws', '/destination-london/ws'].includes(req.url)) socket.destroy()
})
connectRaces(site)
attachLondon(site)

// This listener is for game containers on a private network only. Never proxy this port.
export const reports = createServer(async (req, res) => {
  if (!['/seat', '/match', '/avatar'].includes(req.url) || req.method !== 'POST' || req.headers.origin)
    return json(res, 403, {})
  try {
    const input = await read(req)
    if (req.url === '/avatar') {
      const user = typeof input.digest === 'string' && session(input.digest)
      return json(res, 200, { portrait: user ? profile(user.name).id : null })
    }
    if (req.url === '/seat') {
      const { game, code, match, digest } = input
      const row = db
        .prepare(
          `SELECT m.seat FROM matches m JOIN sessions s ON m.name=s.name
        WHERE m.game=? AND m.code=? AND m.match=? AND m.status='playing'
        AND s.digest=? AND s.expires>?`,
        )
        .get(game, code, match, digest, Date.now())
      const user = session(digest)
      return json(res, 200, { seat: row?.seat || null, portrait: profile(user?.name)?.id })
    }
    report(input)
    json(res, 200, { ok: true })
  } catch {
    json(res, 400, { error: 'Invalid report.' })
  }
})

if (import.meta.main) {
  site.listen(Number(process.env.PORT || 8080))
  if (process.env.ARK_REPORT_PORT) reports.listen(Number(process.env.ARK_REPORT_PORT))
}
