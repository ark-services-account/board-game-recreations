import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { isIP } from 'node:net'
import { db, history, session } from './records.mjs'
import { profile, saveAvatar } from './avatars.mjs'
import portraits from './portraits.json' with { type: 'json' }

const derive = promisify(scrypt)
const digest = (token) => createHash('sha256').update(token).digest('hex')
const lifetime = 30 * 86400
const games = ['slump', 'hotel-tycoon', 'risk', 'categories', 'life', 'racing', 'destination-london']
const rates = new Map()
const fail = (status, message) => {
  throw Object.assign(Error(message), { status })
}
const cookie = (req) => /(?:^|;\s*)ark_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1]
export const identify = (req) => (cookie(req) ? session(digest(cookie(req))) : null)

export async function read(req, maximum = 8192) {
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    if ((size += chunk.length) > maximum) fail(413, 'Request too large.')
    chunks.push(chunk)
  }
  try {
    const input = JSON.parse(Buffer.concat(chunks).toString())
    if (input && typeof input === 'object' && !Array.isArray(input)) return input
  } catch {}
  fail(400, 'Expected a JSON object.')
}

function limit(req, auth) {
  const cf = req.headers['cf-connecting-ip']
  const ip =
    process.env.TRUST_CLOUDFLARE === '1' && typeof cf === 'string' && isIP(cf) ? cf : req.socket.remoteAddress
  const key = ip + (auth ? '/auth' : '/social')
  const now = Date.now()
  if (!rates.has(key) || rates.get(key).until < now) {
    if (rates.size > 20000) fail(429, 'Please try again later.')
    rates.set(key, { until: now + 60000, count: 0 })
  }
  if (++rates.get(key).count > (auth ? 15 : 300)) fail(429, 'Please try again in a minute.')
}
setInterval(() => {
  const now = Date.now()
  for (const [key, value] of rates) if (value.until < now) rates.delete(key)
  db.prepare('DELETE FROM sessions WHERE expires<=?').run(now)
  db.prepare('DELETE FROM invites WHERE created<=?').run(now - 1800000)
}, 60000).unref()

function setCookie(res, token) {
  const secure = process.env.NODE_ENV === 'production' || process.env.PUBLIC_ORIGIN?.startsWith('https:')
  res.setHeader(
    'Set-Cookie',
    'ark_session=' +
      token +
      '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
      (token ? lifetime : 0) +
      (secure ? '; Secure' : ''),
  )
}

async function authenticate(res, action, { name, password }) {
  if (typeof name !== 'string' || !/^[A-Za-z0-9_-]{3,20}$/.test(name))
    fail(400, 'Use 3–20 letters, numbers, underscores or dashes.')
  if (typeof password !== 'string' || password.length < 8 || password.length > 128)
    fail(400, 'Use a password of 8–128 characters.')
  const row = db.prepare('SELECT * FROM users WHERE name=?').get(name)
  const salt = row?.salt || randomBytes(16).toString('hex')
  const hash = await derive(password, salt, 64)
  if (action === 'register') {
    if (
      !db
        .prepare('INSERT OR IGNORE INTO users(name,salt,hash) VALUES(?,?,?)')
        .run(name, salt, hash.toString('hex')).changes
    )
      fail(409, 'That name is already taken.')
  } else if (!row || !timingSafeEqual(hash, Buffer.from(row.hash, 'hex')))
    fail(401, 'Check your name and password.')
  const token = randomBytes(32).toString('hex')
  name = row?.name ?? name
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token), name, Date.now() + lifetime * 1000)
  setCookie(res, token)
  return name
}

function social(name, { action, target, game, code, id }) {
  if (action === 'dismiss') {
    db.prepare('DELETE FROM invites WHERE recipient=? AND sender=?').run(name, String(target))
    return
  }
  if (action === 'hide') {
    db.prepare("UPDATE matches SET status='hidden' WHERE name=? AND rowid=? AND status='playing'").run(
      name,
      Number(id),
    )
    return
  }
  const other = db.prepare('SELECT name FROM users WHERE name=?').get(String(target).trim())?.name
  if (!other || other === name) fail(404, 'Enter another player’s exact account name.')
  const pair = [name, other, other, name]
  const where = 'WHERE (sender=? AND recipient=?) OR (sender=? AND recipient=?)'
  const relation = db.prepare('SELECT * FROM friends ' + where).get(...pair)
  if (action === 'request' && !relation)
    db.prepare('INSERT INTO friends(sender,recipient) VALUES(?,?)').run(name, other)
  else if (action === 'accept' && relation?.recipient === name)
    db.prepare('UPDATE friends SET accepted=1 WHERE sender=? AND recipient=?').run(other, name)
  else if (action === 'remove') {
    db.prepare('DELETE FROM friends ' + where).run(...pair)
    db.prepare('DELETE FROM invites ' + where).run(...pair)
  } else if (action === 'invite' && relation?.accepted) {
    if (!games.includes(game) || typeof code !== 'string' || !/^[A-Z0-9]{4,10}$/.test(code))
      fail(400, 'Invalid room.')
    db.prepare('INSERT OR REPLACE INTO invites VALUES(?,?,?,?,?)').run(name, other, game, code, Date.now())
  } else fail(409, 'Check your friend list and try again.')
}

export async function account(req, res, user) {
  if (
    req.method !== 'POST' ||
    req.headers['x-ark'] !== '1' ||
    req.headers['content-type'] !== 'application/json' ||
    (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') ||
    (process.env.PUBLIC_ORIGIN && req.headers.origin !== process.env.PUBLIC_ORIGIN)
  )
    fail(403, 'Open Game Room to continue.')
  const input = await read(req, user ? 66560 : 8192)
  const { action, game } = input
  let name = user?.name
  if (action !== 'sync') limit(req, ['login', 'register'].includes(action))
  if (action === 'login' || action === 'register') name = await authenticate(res, action, input)
  else if (action === 'logout') {
    if (cookie(req)) db.prepare('DELETE FROM sessions WHERE digest=?').run(digest(cookie(req)))
    setCookie(res, '')
    return { name: null }
  } else if (action !== 'sync') {
    if (!name) fail(401, 'Sign in first.')
    if (action === 'avatar') saveAvatar(name, input)
    else social(name, input)
  }
  if (!name) return { name: null }
  const now = Date.now()
  db.prepare('UPDATE users SET seen=?,activity=? WHERE name=?').run(
    now,
    games.includes(game) ? game : null,
    name,
  )
  const avatar = profile(name)
  const friends = db
    .prepare(
      `SELECT u.name, a.id AS avatarId, a.revision AS avatarRevision, f.accepted, f.recipient=? AS incoming,
      CASE WHEN f.accepted AND seen>? THEN coalesce(activity,'online') END AS presence
    FROM friends f JOIN users u ON u.name=CASE WHEN sender=? THEN recipient ELSE sender END
    LEFT JOIN avatars a ON a.name=u.name
    WHERE sender=? OR recipient=? ORDER BY accepted,presence DESC,u.name`,
    )
    .all(name, now - 65000, name, name, name)
  const invites = db
    .prepare('SELECT sender,game,code FROM invites WHERE recipient=? AND created>? ORDER BY created DESC')
    .all(name, now - 1800000)
  return { name, avatar, portraits, friends, invites, ...history(name) }
}
