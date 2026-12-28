import { WebSocketServer } from 'ws'
import { randomBytes, randomInt, createHash } from 'node:crypto'
import { identify } from '../accounts.mjs'
import { db, play, record } from '../records.mjs'
import { profile } from '../avatars.mjs'
import avatars from '../portraits.json' with { type: 'json' }
import { check, lobby, project, transition } from './game.mjs'

db.exec(`CREATE TABLE IF NOT EXISTS races(code TEXT PRIMARY KEY,updated INTEGER,due INTEGER,state TEXT,auth TEXT);
CREATE INDEX IF NOT EXISTS race_clock ON races(due);
CREATE TABLE IF NOT EXISTS race_events(code TEXT REFERENCES races(code) ON DELETE CASCADE,
  revision INTEGER,uid TEXT,key TEXT,event TEXT,PRIMARY KEY(code,revision),UNIQUE(code,uid,key));`)
const lookup = db.prepare('SELECT * FROM races WHERE code=?')
const save = db.prepare(`INSERT INTO races VALUES(?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET
 updated=excluded.updated,due=excluded.due,state=excluded.state,auth=excluded.auth`)
const append = db.prepare('INSERT INTO race_events VALUES(?,?,?,?,?)')
const duplicate = db.prepare('SELECT 1 FROM race_events WHERE code=? AND uid=? AND key=?')
const due = db.prepare('SELECT code FROM races WHERE due<=? ORDER BY due LIMIT 100')
const hash = (x) => createHash('sha256').update(x).digest('hex')
const token = () => randomBytes(24).toString('hex')
function matchSeed(g) {
  const fixed = Number(process.env.RACING_PRACTICE_SEED)
  return g.solo && Number.isInteger(fixed) && fixed >= 0 && fixed < 2 ** 32 ? fixed : randomInt(2 ** 32)
}
const channels = new Map(),
  limits = new Map(),
  absent = new Map()
const online = (code, uid) => [...(channels.get(code) || [])].some((c) => c.uid === uid && c.readyState === 1)
function load(code) {
  const row = lookup.get(code)
  check(row, 'Room not found. Check the six letters and numbers.')
  return { g: JSON.parse(row.state), auth: JSON.parse(row.auth) }
}
function send(ws, data) {
  if (ws.bufferedAmount > 256 * 1024) return ws.terminate()
  if (ws.readyState === 1) ws.send(JSON.stringify(data))
}
function snapshot(ws, { g }) {
  const me = g.players.findIndex((p) => p.uid === ws.uid)
  if (ws.uid && me < 0) return ws.close(4003, 'Seat removed')
  const presence = g.players.map((p) => online(g.code, p.uid))
  send(ws, {
    state: project(g, me),
    presence,
    now: Date.now(),
    claimAt: presence[g.host] ? null : absent.get(g.code) + 30000,
  })
}
function broadcast(room) {
  const { g } = room
  if (online(g.code, g.players[g.host].uid)) absent.delete(g.code)
  else if (!absent.has(g.code)) absent.set(g.code, Date.now())
  for (const ws of channels.get(g.code) || []) snapshot(ws, room)
}
function apply(room, event, key = null) {
  if (room.g.cash && room.g.phase === 'ROUND_COMMIT' && ['roll', 'tick'].includes(event.type))
    event.die = randomInt(1, 7)
  const g = transition(room.g, event)
  const auth = room.auth
  if (event.type === 'remove') delete auth[room.g.players[event.next].uid]
  db.exec('BEGIN IMMEDIATE')
  try {
    save.run(g.code, event.now, g.deadline, JSON.stringify(g), JSON.stringify(auth))
    append.run(g.code, g.revision, room.g.players[event.i]?.uid || null, key, JSON.stringify(event))
    const ended = g.phase === 'MATCH_END' && room.g.phase !== 'MATCH_END'
    if (event.type === 'start_match' || ended) play('racing', g.code, String(g.match), ended)
    if (!g.solo && (event.type === 'start_match' || ended)) {
      const winner = g.winners?.map((i) => g.players[i].name).join(', ') || null
      g.players.forEach((p, i) =>
        record(
          auth[p.uid].account,
          'racing',
          g.code,
          winner ? 'finished' : 'playing',
          winner,
          String(g.match),
          p.uid,
          !!g.winners?.includes(i),
        ),
      )
    }
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
  room.g = g
  broadcast(room)
}
export function replay(code) {
  const { g } = load(code)
  return db
    .prepare('SELECT event FROM race_events WHERE code=? ORDER BY revision')
    .all(code)
    .reduce((s, row) => transition(s, JSON.parse(row.event)), lobby(code, g.solo))
}

function limit(key, n) {
  const count = (limits.get(key) || 0) + 1
  check(count <= n, 'Too many requests. Try again in a minute.')
  limits.set(key, count)
}
function enter(ws, a, account, ip) {
  const create = a.type === 'create_room'
  limit(ip + '/join', 100)
  if (create) limit(ip + '/create', 20)
  let code = a.code,
    room
  if (create) {
    do code = Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('')
    while (lookup.get(code))
    room = { g: lobby(code, a.solo === true), auth: {} }
  } else {
    check(typeof code === 'string' && /^[A-Z0-9]{6}$/.test(code), 'Enter a six-character code.')
    room = load(code)
  }
  const { auth, g } = room
  let uid = null
  if (a.type !== 'watch') {
    const digest = typeof a.token === 'string' ? hash(a.token) : null
    uid = Object.keys(auth).find((k) =>
      auth[k].account ? auth[k].account === account : auth[k].digest === digest,
    )
    if (!uid) {
      check(create || a.type === 'join_room', 'Seat unavailable. Sign in or join on your original device.')
      const name = account || (typeof a.name === 'string' && a.name.trim())
      check(name && name.length <= 20 && !/[<>\p{Cc}\p{Cf}]/u.test(name), 'Use a name of 1–20 characters.')
      const avatar = account
        ? profile(account)
        : { preset: Number.isInteger(a.avatar) && avatars[a.avatar] ? a.avatar : 0 }
      uid = randomBytes(12).toString('hex')
      const secret = token()
      auth[uid] = { account, digest: hash(secret) }
      apply(room, {
        type: 'seat',
        cash: create && ['cash', 'meeting'].includes(a.mode),
        meeting: create && a.mode === 'meeting',
        lanes: create && a.mode === 'meeting',
        circuit: create && a.mode === 'meeting',
        player: { uid, name, avatar },
        now: Date.now(),
      })
      send(ws, { code, token: secret, reconnectToken: secret })
      if (g.solo) apply(room, { type: 'start_match', i: 0, seed: matchSeed(g), now: Date.now() })
    }
  }
  ws.uid = uid
  ws.code = code
  if (!channels.has(code)) channels.set(code, new Set())
  channels.get(code).add(ws)
  broadcast(room)
}
function command(ws, a) {
  const room = load(ws.code)
  const { g } = room,
    now = Date.now()
  if (a.type === 'request_snapshot') return snapshot(ws, room)
  const i = g.players.findIndex((p) => p.uid === ws.uid)
  check(i >= 0, 'Spectators can only watch.')
  const key = a.idempotencyKey
  check(typeof key === 'string' && /^[\w-]{8,80}$/.test(key), 'Missing action ID.')
  if (duplicate.get(ws.code, ws.uid, key)) return snapshot(ws, room)
  check(
    Number.isInteger(a.expectedRevision) &&
      a.expectedRevision >= g.decision &&
      a.expectedRevision <= g.revision,
    'The table changed. Check your choices.',
  )
  check(
    [
      'ready',
      'settings',
      'start_match',
      'select_horse',
      'commit_forecast',
      'commit_round',
      'bet',
      'roll',
      'move',
      'pause',
      'transfer',
      'claim',
      'remove',
      'next',
      'rematch',
    ].includes(a.type),
  )
  if (a.type === 'claim')
    check(
      !online(g.code, g.players[g.host].uid) && now - absent.get(g.code) >= 30000,
      'Wait 30 seconds for the host to reconnect.',
    )
  const { type, next, heats, id, pace, tacticId } = a
  let target = a.target
  if (a.targetRunnerId !== undefined) {
    check(
      target === undefined && typeof a.targetRunnerId === 'string' && /^runner_[1-6]$/.test(a.targetRunnerId),
      'Choose one runner.',
    )
    target = Number(a.targetRunnerId.slice(7)) - 1
  }
  const event = { type, i, now }
  if (type === 'settings') event.heats = heats
  if (type === 'transfer' || type === 'remove') event.next = next
  if (type === 'select_horse') {
    event.id = id
    if (g.meeting && g.heat === 1) event.plan = a.plan
  }
  if (type === 'commit_forecast') event.target = target
  if (type === 'bet') Object.assign(event, { target, stake: a.stake })
  if (type === 'move') Object.assign(event, { pos: a.pos, lane: a.lane })
  if (type === 'roll') Object.assign(event, { target, tacticId })
  if (type === 'commit_round') Object.assign(event, { pace, target, tacticId })
  if (type === 'start_match') event.seed = matchSeed(g)
  apply(room, event, key)
}
function logError(e) {
  console.error('Race service', e.code || e.name)
}
export function connectRaces(site) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false })
  site.on('upgrade', (req, socket, head) => {
    if (req.url !== '/racing/ws') return
    socket.on('error', () => socket.destroy())
    const ip =
      (process.env.TRUST_CLOUDFLARE === '1' && req.headers['cf-connecting-ip']) || req.socket.remoteAddress
    try {
      limit(ip + '/open', 150)
      const origin = req.headers.origin
      check(
        origin &&
          (process.env.PUBLIC_ORIGIN
            ? origin === process.env.PUBLIC_ORIGIN
            : ['http://', 'https://'].some((s) => s + req.headers.host === origin)),
      )
      wss.handleUpgrade(req, socket, head, (ws) => {
        ws.alive = true
        ws.on('pong', () => {
          ws.alive = true
        })
        ws.on('error', () => ws.terminate())
        ws.on('message', (data) => {
          try {
            limit(ip + '/play', 1800)
            const a = JSON.parse(data)
            check(a && typeof a.type === 'string')
            if (!ws.code) {
              check(['create_room', 'join_room', 'resume_seat', 'watch'].includes(a.type))
              enter(ws, a, identify(req)?.name || null, ip)
            } else command(ws, a)
          } catch (e) {
            if (!e.rule && !(e instanceof SyntaxError)) logError(e)
            send(ws, { error: e.rule ? e.message : 'Unable to process that request.' })
          }
        })
        ws.on('close', () => {
          const group = channels.get(ws.code)
          if (!group) return
          group.delete(ws)
          if (!group.size) {
            channels.delete(ws.code)
            absent.delete(ws.code)
          } else broadcast(load(ws.code))
        })
      })
    } catch {
      socket.destroy()
    }
  })
  const clock = setInterval(() => {
    try {
      const now = Date.now()
      for (const { code } of due.all(now)) apply(load(code), { type: 'tick', now })
    } catch (e) {
      logError(e)
    }
  }, 150).unref()
  const ping = setInterval(() => {
    for (const c of wss.clients) {
      if (!c.alive || !c.code) c.terminate()
      else {
        c.alive = false
        c.ping()
      }
    }
  }, 15000).unref()
  const cleanup = setInterval(() => {
    limits.clear()
    for (const { code } of db
      .prepare('SELECT code FROM races WHERE updated<? LIMIT 100')
      .all(Date.now() - 30 * 86400000)) {
      if (channels.has(code)) continue
      db.prepare(
        "UPDATE matches SET status='expired' WHERE game='racing' AND code=? AND status='playing'",
      ).run(code)
      db.prepare('DELETE FROM races WHERE code=?').run(code)
    }
  }, 60000).unref()
  site.on('close', () => {
    for (const timer of [clock, ping, cleanup]) clearInterval(timer)
    wss.close()
  })
}
