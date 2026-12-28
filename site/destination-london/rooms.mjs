import { classic, classicInfo } from './classic.mjs'
import { handInfo } from './shift.mjs'
import { itinerary } from './streets.mjs'
import { WebSocketServer } from 'ws'
import { randomInt, randomBytes, createHash } from 'node:crypto'
import { db, play as count, record } from '../records.mjs'
import { identify } from '../accounts.mjs'
import { profile } from '../avatars.mjs'
import portraits from '../portraits.json' with { type: 'json' }
import {
  begin,
  bot,
  check,
  driver,
  options,
  play,
  rank,
  routes,
  streetPlans,
  fares,
  skipOffline,
} from './game.mjs'

const game = 'destination-london',
  ttl = 30 * 86400000
const digest = (s) => createHash('sha256').update(s).digest('hex')
db.exec(`CREATE TABLE IF NOT EXISTS london_rooms(code TEXT PRIMARY KEY, updated INTEGER, data TEXT);
CREATE INDEX IF NOT EXISTS london_expiry ON london_rooms(updated);
CREATE TABLE IF NOT EXISTS london_actions(
 code TEXT REFERENCES london_rooms(code) ON DELETE CASCADE, rev INTEGER, seat TEXT, request TEXT, action TEXT,
 PRIMARY KEY(code,rev), UNIQUE(code,seat,request));`)
const get = db.prepare('SELECT data FROM london_rooms WHERE code=? AND updated>?')
const put = db.prepare(
  'INSERT INTO london_rooms VALUES(?,?,?) ON CONFLICT(code) DO UPDATE SET updated=excluded.updated,data=excluded.data',
)
const duplicate = db.prepare('SELECT rev FROM london_actions WHERE code=? AND seat=? AND request=?')
function matches(g, status) {
  const winners = g.winners?.map((i) => g.players[i].name).join(', ') || null
  g.players.forEach((p, i) =>
    record(p.account, game, g.code, status, winners, g.code, p.name, !!g.winners?.includes(i)),
  )
}
export function expire(now = Date.now()) {
  for (const row of db.prepare('SELECT data FROM london_rooms WHERE updated<=? LIMIT 100').all(now - ttl)) {
    const g = JSON.parse(row.data)
    if (['dispatch', 'travel'].includes(g.phase)) matches(g, 'expired')
    db.prepare('DELETE FROM london_rooms WHERE code=?').run(g.code)
  }
}
function load(code) {
  check(typeof code === 'string' && /^[A-Z0-9]{6}$/.test(code), 'Enter the six-character room code.')
  const row = get.get(code, Date.now() - ttl)
  check(row, 'Room not found or expired.')
  return JSON.parse(row.data)
}
function save(g, cmd, seat = 'server') {
  g.rev++
  g.updated = Date.now()
  g.due =
    g.updated +
    (cmd.action === 'drive'
      ? 1050 +
        (g.ride.receipts?.length ? 1450 : g.ride.delivered ? 840 : 0) +
        g.ride.steps.length * 500 +
        (g.ride.pickup != null ? 650 : 0)
      : cmd.action === 'move'
        ? 840
        : 1250)
  db.exec('BEGIN IMMEDIATE')
  try {
    put.run(g.code, g.updated, JSON.stringify(g))
    db.prepare('INSERT INTO london_actions VALUES(?,?,?,?,?)').run(
      g.code,
      g.rev,
      seat,
      cmd.request || null,
      JSON.stringify({ action: cmd.action, to: cmd.to, id: cmd.id, index: cmd.index }),
    )
    const over = g.phase === 'results'
    if (over || cmd.action === 'start' || (cmd.solo === true && cmd.action === 'create')) {
      count(game, g.code, g.code, over)
      matches(g, over ? 'finished' : 'playing')
    }
    db.exec('COMMIT')
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
function add(g, input, user, ai = false) {
  check(g.phase === 'lobby' && g.players.length < 6, 'This room has started or is full. You can still watch.')
  const taken = (n) => g.players.some((p) => p.name.toLowerCase() === n.toLowerCase())
  const preset = ai
    ? portraits.findIndex((n, i) => !taken(n) && !g.players.some((p) => p.avatar.id === i))
    : Number.isInteger(input.avatar) && portraits[input.avatar]
      ? input.avatar
      : 0
  const name = ai
    ? portraits[preset]
    : user?.name ||
      String(input.name || '')
        .trim()
        .replace(/\s+/g, ' ')
        .slice(0, 20) ||
      portraits[preset]
  check(!taken(name), 'That name is taken. Choose another.')
  const available = [0, 1, 2, 3, 4, 5].filter((c) => !g.players.some((p) => p.colour === c))
  const colour = available.includes(input.colour) ? input.colour : available[0]
  const token = randomBytes(32).toString('hex')
  g.players.push({
    ...driver(name, colour),
    key: digest(token),
    account: user?.name,
    avatar: user ? profile(user.name) : { id: preset },
    bot: ai,
    ready: ai,
  })
  return token
}
function start(g, seed) {
  check(
    g.players.every((p, i) => i === g.host || p.ready),
    'Waiting for drivers to get ready.',
  )
  begin(g, seed)
}
const send = (ws, payload) => {
  if (ws.readyState !== 1) return
  if (ws.bufferedAmount > 512 * 1024) return ws.terminate()
  ws.send(JSON.stringify(payload))
}
export function attachLondon(server, seed = () => randomBytes(32).toString('hex')) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false })
  const live = new Map(),
    rates = new Map()
  function rate(key, max) {
    const now = Date.now()
    let r = rates.get(key)
    if (!r || r.until < now) rates.set(key, (r = { n: 0, until: now + 60000 }))
    return ++r.n <= max
  }
  function presence(g) {
    const room = live.get(g.code)
    return g.players.map((p) => p.bot || [...room.clients].some((s) => s.key === p.key))
  }
  function snapshot(g, ws, online) {
    const me = g.players.findIndex((p) => p.key === ws.key)
    const {
      phase,
      rev,
      code,
      round,
      market,
      condition,
      ap,
      order,
      actor,
      host,
      paused,
      winners,
      past,
      done,
    } = g
    const skip =
      actor >= 0 &&
      !online[actor] &&
      Date.now() - Math.max(g.updated, live.get(code).away.get(g.players[actor].key) || 0) >= 60000
    return {
      phase,
      street: g.street,
      classic: g.classic,
      offer: g.offer && (me === actor ? g.offer : { driver: g.offer.driver }),
      shift: g.shift,
      distances:
        g.shift && round && me >= 0 ? (g.classic ? classicInfo : handInfo)(g.players[me]) : undefined,
      ride: g.ride,
      roll: g.roll,
      estimates:
        g.street && phase === 'dispatch' && me >= 0
          ? Object.fromEntries(
              market.map((id) => {
                const job = fares[id]
                const pickup = itinerary(g.players[me].node, job.pickup).cost
                const trip = itinerary(job.pickup, job.dropoff).cost
                return [id, { pickup, trip }]
              }),
            )
          : undefined,
      plans: g.street && phase === 'travel' && (!g.shift || me === actor) ? streetPlans(g) : [],
      rev,
      code,
      round,
      market,
      condition,
      ap,
      order,
      actor,
      host,
      paused,
      winners,
      past,
      done,
      me,
      skip,
      log: g.log?.slice(-60),
      rank: rank(g.players),
      remaining: g.pile?.length,
      players: g.players.map(({ key, account, hand, stamped, ...p }, i) => ({
        ...p,
        online: online[i],
        handCount: hand?.length,
        ...(me === i ? { hand, stamped } : {}),
      })),
      options: me >= 0 && actor === me ? options(g) : [],
      routes: !g.street && phase === 'travel' ? routes(g.players[actor].node, condition) : [],
    }
  }
  function broadcast(g) {
    const room = live.get(g.code)
    if (!room) return
    const online = presence(g)
    for (const ws of room.clients) {
      if (ws.key && !g.players.some((p) => p.key === ws.key)) {
        ws.close(4001, 'Removed from room')
        continue
      }
      send(ws, { state: snapshot(g, ws, online) })
    }
  }
  function enter(ws, input) {
    const { action, code, token } = input
    const user = identify(ws.req)
    let g,
      issued,
      seat = -1
    if (action === 'create') {
      let code
      do code = Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('')
      while (get.get(code, 0))
      check(!input.classic || classic, 'This board is unavailable.')
      g = {
        classic: input.classic === true,
        phase: 'lobby',
        shift: input.classic === true || input.shift === true,
        street: input.classic === true || input.shift === true || input.street === true,
        code,
        rev: 0,
        host: 0,
        players: [],
      }
      issued = add(g, input, user)
      seat = 0
      if (input.solo === true) {
        add(g, {}, null, true)
        start(g, seed())
      }
      save(g, input, g.players[0].key)
    } else {
      g = load(code)
      if (action !== 'watch') {
        check(action === 'join' || action === 'resume', 'Join a room first.')
        seat = g.players.findIndex(
          (p) =>
            !p.bot &&
            (p.account ? p.account === user?.name : typeof token === 'string' && p.key === digest(token)),
        )
        if (seat < 0) {
          check(action === 'join', 'Sign in or join this room again.')
          issued = add(g, input, user)
          seat = g.players.length - 1
          save(g, input, g.players[seat].key)
        }
      }
    }
    ws.code = g.code
    ws.key = g.players[seat]?.key
    if (!live.has(g.code))
      live.set(g.code, { clients: new Set(), away: new Map(g.players.map((p) => [p.key, Date.now()])) })
    const room = live.get(g.code)
    room.clients.add(ws)
    if (issued) send(ws, { token: issued, code: g.code })
    broadcast(g)
  }
  function mutate(ws, input) {
    const g = load(ws.code)
    const me = g.players.findIndex((p) => p.key === ws.key)
    if (me >= 0 && g.players[me].account)
      check(identify(ws.req)?.name === g.players[me].account, 'Sign in again to continue.')
    check(me >= 0, 'Spectators cannot change the table.')
    const { action, request, index, colour } = input
    check(typeof request === 'string' && /^[\w-]{8,64}$/.test(request), 'Missing action ID.')
    const seen = duplicate.get(g.code, ws.key, request)
    if (seen) return send(ws, { ack: request, rev: seen.rev, state: snapshot(g, ws, presence(g)) })
    check(g.rev === input.rev, 'The table changed. Check your next move.')
    const host = me === g.host
    if (g.phase === 'lobby') {
      if (action === 'ready') g.players[me].ready = !g.players[me].ready
      else if (action === 'colour') {
        check(
          Number.isInteger(colour) &&
            colour >= 0 &&
            colour < 6 &&
            !g.players.some((p) => p.colour === colour),
          'That taxi is taken.',
        )
        g.players[me].colour = colour
      } else {
        check(host, 'Only the host can do that.')
        if (action === 'start') start(g, seed())
        else if (action === 'bot') add(g, {}, null, true)
        else if (action === 'remove') {
          check(Number.isInteger(index) && index !== me && g.players[index])
          g.players.splice(index, 1)
          if (index < me) g.host--
        } else check(false, 'Start the game first.')
      }
    } else if (action === 'pause' || action === 'resumeGame') {
      check(
        host && g.phase !== 'results' && g.paused === (action === 'resumeGame'),
        'Only the host can pause or resume.',
      )
      g.paused = !g.paused
    } else if (action === 'skip') {
      check(host && snapshot(g, ws, presence(g)).skip, 'Wait one minute for the driver to reconnect.')
      skipOffline(g)
    } else play(g, me, input)
    save(g, input, ws.key)
    send(ws, { ack: request, rev: g.rev })
    broadcast(g)
  }
  server.on('upgrade', (req, socket, head) => {
    if (req.url !== '/destination-london/ws') return
    const origin = process.env.PUBLIC_ORIGIN || 'http://' + req.headers.host
    const ip =
      (process.env.TRUST_CLOUDFLARE === '1' && req.headers['cf-connecting-ip']) || socket.remoteAddress
    if (req.headers.origin !== origin || !rate(ip + 'open', 120)) return socket.destroy()
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.req = req
      ws.opened = Date.now()
      ws.alive = true
      ws.on('error', () => ws.terminate())
      ws.on('pong', () => (ws.alive = true))
      ws.on('message', (buffer) => {
        try {
          check(
            rate(ip + (ws.code ? 'move' : 'join'), ws.code ? 1200 : 90),
            'Slow down and try again shortly.',
          )
          const input = JSON.parse(buffer.toString())
          check(input && typeof input.action === 'string' && input.action.length < 32)
          if (!ws.code) enter(ws, input)
          else mutate(ws, input)
        } catch (e) {
          if (!e.status && !(e instanceof SyntaxError))
            console.error('Destination London request', e.name, e.code)
          send(ws, { error: e.status ? e.message : 'Invalid request.' })
          if (ws.code) {
            try {
              const g = load(ws.code)
              send(ws, { state: snapshot(g, ws, presence(g)) })
            } catch {
              ws.close(4001, 'Room expired')
            }
          }
        }
      })
      ws.on('close', () => {
        const room = live.get(ws.code)
        if (!room) return
        room.clients.delete(ws)
        if (!room.clients.size) return live.delete(ws.code)
        if (ws.key) {
          room.away.set(ws.key, Date.now())
          room.notified = null
        }
        try {
          broadcast(load(ws.code))
        } catch {
          ws.terminate()
        }
      })
    })
  })
  const tick = setInterval(() => {
    const now = Date.now()
    for (const [code, room] of live) {
      try {
        const g = load(code)
        if (g.phase === 'results') continue
        const online = presence(g)
        const next = g.players.findIndex((p, i) => !p.bot && online[i])
        if (next < 0) continue
        const away = (i) => now - (room.away.get(g.players[i].key) || now)
        if (!online[g.host] && away(g.host) >= 15000) {
          g.host = next
          save(g, { action: 'migrate' })
          broadcast(g)
        } else if (!g.paused && g.players[g.actor]?.bot && now >= g.due) {
          const key = g.players[g.actor].key,
            cmd = bot(g)
          play(g, g.actor, cmd)
          save(g, cmd, key)
          broadcast(g)
        } else if (
          g.actor >= 0 &&
          !online[g.actor] &&
          away(g.actor) >= 60000 &&
          now - g.updated >= 60000 &&
          room.notified !== g.rev
        ) {
          room.notified = g.rev
          broadcast(g)
        }
      } catch (e) {
        if (!e.status) console.error('Destination London room', e.name, e.code)
        for (const client of room.clients) client.close(4001, 'Room unavailable')
      }
    }
  }, 250).unref()
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive || (!ws.code && Date.now() - ws.opened > 30000)) ws.terminate()
      else {
        ws.alive = false
        ws.ping()
      }
    }
    for (const [key, r] of rates) if (r.until < Date.now()) rates.delete(key)
    expire()
  }, 30000).unref()
  server.on('close', () => {
    clearInterval(tick)
    clearInterval(heartbeat)
    wss.close()
  })
}
