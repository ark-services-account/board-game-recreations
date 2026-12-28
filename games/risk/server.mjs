import { profile } from '../../site/avatars.mjs'
import portraits from '../../site/portraits.json' with { type: 'json' }
import { DatabaseSync } from 'node:sqlite'
import { randomInt, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, existsSync, createReadStream } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = dirname(fileURLToPath(import.meta.url))
const installed = existsSync(join(root, 'edition/edition.mjs'))
const engine = installed ? await import('./engine.mjs') : null
const data = installed ? await import('./edition/edition.mjs') : null
const points = installed ? JSON.parse(readFileSync(join(root, 'edition/points.json'))) : []
let db, saveRecord, countPlay
function init() {
  if (db) return
  const path = process.env.DATABASE_PATH || 'data/ark.sqlite'
  const file = process.env.RISK_DATABASE || (path === ':memory:' ? path : join(dirname(path), 'risk.sqlite'))
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true })
  db = new DatabaseSync(file)
  db.exec(
    'PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS campaigns(code TEXT PRIMARY KEY,state TEXT NOT NULL)',
  )
}
function check(ok, msg = 'Invalid order') {
  if (!ok) throw Error(msg)
}
const get = (code) =>
  JSON.parse(db.prepare('SELECT state FROM campaigns WHERE code=?').get(code)?.state || 'null')
function save(r) {
  r.v++
  db.prepare('INSERT OR REPLACE INTO campaigns VALUES(?,?)').run(r.code, JSON.stringify(r))
}
function record(r) {
  if (r.g) countPlay('risk', r.code, r.code, r.g.phase === 'over')
  for (const p of r.seats)
    if (p.user)
      saveRecord(
        p.user,
        'risk',
        r.code,
        r.g?.phase === 'over' ? 'finished' : 'playing',
        r.g?.phase === 'over' ? r.seats[r.g.winner].name : null,
        r.code,
        p.user,
        p === r.seats[r.g?.winner],
      )
}
const seat = ({ name, color, bot, avatar }) => ({ name, color, bot, avatar: avatar ?? color })
function view(r, me) {
  const g = r.g
  const seats = r.seats.map(p => ({
    ...seat(p),
    ...(p.user && !p.customCommander ? { portrait: profile(p.user).id } : {}),
  }))
  const state = {
    me,
    code: r.code,
    v: r.v,
    mode: r.mode,
    seats,
    chat: r.chat.filter((m) => me >= 0 && (m.from === me || m.to === me)),
    pacts: r.pacts.filter((pair) => pair.includes(me)),
  }
  if (g)
    state.g = {
      ...Object.fromEntries(
        ['claiming', 'turn', 'board', 'mode', 'phase', 'winner', 'left', 'battle', 'minMove', 'round'].map(
          (k) => [k, g[k]],
        ),
      ),
      players: g.players.map((p, i) => ({
        ...seats[i],
        reserve: p.reserve,
        progress: i === me ? engine.progress(g, i) : undefined,
        count: p.cards.length,
        stats: p.stats,
        cards: i === me ? p.cards : [],
        goal: i === me && p.mission ? data.goals[data.missions.indexOf(p.mission)] : undefined,
        mission: i === me ? p.mission : null,
      })),
      event: r.event,
      log: r.log.slice(-8),
      turns: r.turns,
    }
  return state
}
function play(r, a) {
  const g = r.g,
    who = engine.actor(g)
  const from = a.from,
    to = a.to
  engine.act(g, who, a)
  r.event = { id: r.v + 1, type: a.type, who, from, to, n: a.n }
  if (a.type === 'defend') {
    const b = g.battle
    b.redStack = g.board[b.from].n + b.lostRed
    b.blueStack = g.board[b.to].n + b.lostBlue
    r.log.push({ ...b, at: r.turns })
  }
  if (a.type === 'move') r.changes.push([r.turns, g.battle.to, who])
  r.turns = g.turnNumber
  r.next = Date.now() + (a.type === 'defend' ? 2650 : a.type === 'attack' ? 1800 : 650)
}
const usingCommander = (p, index) => (!p.user || p.customCommander) && (p.avatar ?? p.color) === index
const freePortrait = (r) =>
  portraits.findIndex((_, i) => !r.seats.some((p) => usingCommander(p, i)))
function handle(a, user) {
  check(a && typeof a === 'object' && typeof a.type === 'string')
  const key = user ? 'account:' + user : 'guest:' + a.token
  check(user || (typeof a.token === 'string' && /^[a-f0-9-]{36}$/.test(a.token)), 'Refresh this page')
  if (a.type === 'info')
    return {
      user,
      portraits,
      names: data.names,
      links: data.links,
      crossings: data.crossings,
      regions: data.regions,
      points,
    }
  const clean = (s) =>
    String(s || '')
      .replace(/[\x00-\x1f]/g, '')
      .trim()
  let r
  if (a.type === 'create') {
    check(['world', 'quick', 'mission'].includes(a.mode))
    let code
    do {
      code = Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('')
    } while (get(code))
    r = { code, v: 0, mode: a.mode, seats: [], chat: [], pacts: [], log: [], turns: 1, changes: [] }
  } else {
    check(typeof a.code === 'string' && /^[A-Z2-9]{6}$/.test(a.code), 'Enter the six-character code')
    r = get(a.code)
    check(r, 'Room not found')
  }
  let me = r.seats.findIndex((p) => p.key === key)
  if (user && me < 0 && !a.tv && ['read', 'join'].includes(a.type) && /^[a-f0-9-]{36}$/.test(a.token)) {
    // A signed-in player can keep the guest seat they already hold on this browser.
    me = r.seats.findIndex((p) => p.key === 'guest:' + a.token)
    if (me >= 0) {
      const p = r.seats[me]
      p.key = key
      p.user = user
      if (!r.seats.some((other) => other !== p && other.name.toLowerCase() === user.toLowerCase())) {
        p.name = user
        if (r.g) r.g.players[me].name = user
      }
      save(r)
      record(r)
    }
  }
  if (a.tv === true) {
    check(['read', 'history'].includes(a.type))
    me = -1
  }
  if (['create', 'join'].includes(a.type) && me < 0) {
    check(!r.g && r.seats.length < 6, 'This campaign has started or is full')
    const name = user || clean(a.name).slice(0, 20)
    check(
      name && !r.seats.some((p) => p.name.toLowerCase() === name.toLowerCase()),
      'Choose a different name',
    )
    const free = [0, 1, 2, 3, 4, 5].filter((c) => !r.seats.some((p) => p.color === c))
    me = r.seats.length
    r.seats.push({
      name,
      key,
      user,
      avatar: freePortrait(r),
      color: free.includes(a.color) ? a.color : free[0],
      bot: '',
    })
    save(r)
    record(r)
  } else if (a.type === 'history') {
    check(r.g && (me >= 0 || a.tv === true))
    return { initial: r.initial, changes: r.changes, log: r.log }
  } else if (a.type === 'read') {
    check(me >= 0 || a.tv === true, 'Join this room first')
    if (
      r.g &&
      !['over', 'setup'].includes(r.g.phase) &&
      r.g.players[engine.actor(r.g)]?.bot &&
      Date.now() >= r.next
    ) {
      play(r, engine.botAction(r.g))
      save(r)
      if (r.g.phase === 'over') record(r)
    }
    if (a.v === r.v && a.me === me) return { same: true }
  } else if (a.type !== 'join') {
    check(me >= 0, 'Join this room first')
    const host = me === 0
    if (['chat', 'pact'].includes(a.type)) {
      const to = a.to
      check(Number.isInteger(to) && to !== me && r.seats[to] && !r.seats[to].bot, 'Choose another player')
      if (a.type === 'pact') {
        const i = r.pacts.findIndex(([x, y]) => x === me && y === to)
        if (i < 0) r.pacts.push([me, to])
        else r.pacts.splice(i, 1)
      } else {
        const text = clean(a.text).slice(0, 400)
        check(text)
        r.chat.push({ from: me, to, text, id: randomUUID() })
        r.chat = r.chat.slice(-300)
      }
    } else if (!r.g) {
      const free = [0, 1, 2, 3, 4, 5].filter((c) => !r.seats.some((p) => p.color === c))
      if (a.type === 'avatar') {
        check(
          Number.isInteger(a.index) &&
            a.index >= 0 &&
            a.index < portraits.length &&
            !r.seats.some((p) => usingCommander(p, a.index)),
          'Portrait taken',
        )
        r.seats[me].avatar = a.index
        r.seats[me].customCommander = true
      } else if (a.type === 'profile') {
        check(user)
        delete r.seats[me].customCommander
      } else if (a.type === 'color') {
        check(free.includes(a.color), 'Colour taken')
        r.seats[me].color = a.color
      } else {
        check(host, 'Host only')
        if (a.type === 'bot') {
          check(free.length && ['easy', 'medium', 'hard'].includes(a.level))
          const color = free[0]
          r.seats.push({
            name: ['Crimson', 'Azure', 'Pine', 'Amber', 'Iris', 'Onyx'][color] + ' ⚙',
            color,
            avatar: freePortrait(r),
            bot: a.level,
          })
        } else if (a.type === 'remove') {
          check(Number.isInteger(a.index) && r.seats[a.index]?.bot)
          r.seats.splice(a.index, 1)
          for (const pair of r.pacts) for (let i = 0; i < 2; i++) if (pair[i] > a.index) pair[i]--
          for (const m of r.chat) for (const k of ['from', 'to']) if (m[k] > a.index) m[k]--
        } else {
          check(a.type === 'start' && r.seats.length >= 2, 'Add a player or bot')
          r.g = engine.start(r.seats.map(seat), r.mode)
          r.initial = r.g.board.map((t) => t.owner)
          r.next = Date.now() + 1200
          countPlay('risk', r.code)
        }
      }
    } else {
      if (r.g.phase === 'setup') {
        if (a.type === 'claim') check(a.v === r.v, 'Map changed. Choose a territory again.')
        engine.act(r.g, me, a)
        if (a.type === 'claim') r.initial = r.g.board.map((t) => t.owner)
        r.event = { id: r.v + 1, type: a.type, who: me }
        save(r)
        if (r.g.phase === 'over') record(r)
        return view(r, me)
      }
      check(engine.actor(r.g) === me && a.v === r.v, 'Orders changed. Try again.')
      check(['trade', 'place', 'defend', 'attack', 'deploy', 'move', 'fortify', 'next'].includes(a.type))
      for (const k of ['from', 'to', 'n']) check(a[k] === undefined || Number.isSafeInteger(a[k]))
      if (a.type === 'trade')
        check(Array.isArray(a.cards) && a.cards.length === 3 && a.cards.every(Number.isInteger))
      play(r, a)
    }
    save(r)
    if (r.g?.phase === 'over') record(r)
  }
  return view(r, me)
}
export async function risk(req, res, user) {
  const path = req.url.split('?')[0]
  if (path !== '/risk' && !path.startsWith('/risk/')) return false
  if (path === '/risk') {
    res.writeHead(302, { Location: '/risk/' + req.url.slice(5) })
    res.end()
    return true
  }
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cache-Control', 'no-store')
  if (!installed) {
    res.writeHead(503, { 'content-type': 'text/plain' })
    res.end('The UK edition pack is not mounted.')
    return true
  }
  if (path === '/risk/healthz') {
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ ok: true, version: process.env.BUILD_SHA || 'local' }))
    return true
  }
  if (path === '/risk/api') {
    res.setHeader('Content-Type', 'application/json')
    try {
      check(
        req.method === 'POST' &&
          req.headers['content-type'] === 'application/json' &&
          (!req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin') &&
          (!process.env.PUBLIC_ORIGIN || req.headers.origin === process.env.PUBLIC_ORIGIN),
      )
      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body += chunk
        check(body.length <= 4096)
      }
      init()
      if (!saveRecord) ({ record: saveRecord, play: countPlay } = await import('../../site/records.mjs'))
      res.end(JSON.stringify(handle(JSON.parse(body), user)))
    } catch (e) {
      res.statusCode = 400
      res.end(JSON.stringify({ error: e.message }))
    }
    return true
  }
  const asset = path.slice(6) || 'index.html'
  const dir = asset.startsWith('edition/')
    ? ''
    : asset.startsWith('three/') || asset === 'cannon-es/dist/cannon-es.js'
      ? 'node_modules/'
      : 'public/'
  const file = join(root, dir, asset)
  if (
    !/^(?:[\w-]+\.(?:js|css|html|webp)|cannon-es\/dist\/cannon-es\.js|edition\/(?:(?:terrain|relief)\.webp|atlas\.png)|three\/(?:build|examples\/jsm)\/[\w./-]+\.js)$/.test(
      asset,
    ) ||
    asset.includes('..') ||
    !existsSync(file)
  ) {
    res.writeHead(404)
    res.end()
    return true
  }
  res.setHeader(
    'Content-Type',
    { js: 'text/javascript', css: 'text/css', html: 'text/html', png: 'image/png', webp: 'image/webp' }[
      asset.split('.').pop()
    ],
  )
  createReadStream(file)
    .on('error', () => res.destroy())
    .pipe(res)
  return true
}
