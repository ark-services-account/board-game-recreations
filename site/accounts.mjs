import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { isIP } from 'node:net'
import { db, history, session } from './records.mjs'
import { profile, saveAvatar } from './avatars.mjs'
import { isAdmin, problem, stats, visit } from './stats.mjs'
import portraits from './portraits.json' with { type: 'json' }

const derive = promisify(scrypt)
const digest = (token) => createHash('sha256').update(token).digest('hex')
const lifetime = 30 * 86400
const games = ['slump', 'hotel-tycoon', 'risk', 'categories', 'life', 'racing', 'destination-london']
const rates = new Map()
const fail = (status, message, field, reason) => {
  throw Object.assign(Error(message), { status, field, reason })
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

function address(req) {
  const cf = req.headers['cf-connecting-ip']
  return process.env.TRUST_CLOUDFLARE === '1' && typeof cf === 'string' && isIP(cf) ? cf : req.socket.remoteAddress
}

function allowed(key, maximum) {
  const now = Date.now()
  if (!rates.has(key) || rates.get(key).until < now) {
    if (rates.size > 20000) return false
    rates.set(key, { until: now + 60000, count: 0 })
  }
  return ++rates.get(key).count <= maximum
}

function limit(req, auth) {
  if (!allowed(address(req) + (auth ? '/auth' : '/social'), auth ? 15 : 300))
    fail(429, auth ? 'Too many tries. Wait a minute, then try again.' : 'Please try again in a minute.')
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

const guessable = new Set(
  `password password1 password12 password123 passw0rd 12345678 123456789 1234567890 87654321 qwertyui
  qwertyuiop qwerty12 qwerty123 iloveyou letmein1 football baseball sunshine princess superman welcome1
  abc12345 abcd1234 1q2w3e4r liverpool arsenal1 chelsea1`.split(/\s+/),
)

function checkName(name) {
  if (name.length < 2) fail(400, 'Enter a name with at least 2 characters.', 'name', 'name-short')
  if (name.includes('@')) fail(400, 'Choose a player name. An email address won’t work here.', 'name', 'name-email')
  if (name.length > 20) fail(400, 'Keep your name to 20 characters or fewer.', 'name', 'name-long')
  if (!/^[A-Za-z0-9 _-]+$/.test(name))
    fail(400, 'Use only the letters A to Z, numbers, spaces, dashes and underscores.', 'name', 'name-symbols')
}

function checkPassword(name, password) {
  if (!password) fail(400, 'Enter a password.', 'password', 'password-short')
  if (password.length < 8)
    fail(400, `Use at least 8 characters. Yours has ${password.length}.`, 'password', 'password-short')
  if (password.length > 128) fail(400, 'Keep your password to 128 characters or fewer.', 'password', 'password-long')
  const plain = password.toLowerCase()
  if (guessable.has(plain) || plain === name.toLowerCase() || /^(.)\1+$/.test(plain))
    fail(400, 'That password is too easy to guess. Try three random words.', 'password', 'password-guessable')
}

async function authenticate(res, action, input) {
  try {
    return await enter(res, action, input)
  } catch (error) {
    if (error.reason) problem(error.reason)
    throw error
  }
}

async function enter(res, action, input) {
  // Phone keyboards often add a space after a suggested word.
  let name = typeof input.name === 'string' ? input.name.trim().replace(/\s+/g, ' ') : ''
  const password = typeof input.password === 'string' ? input.password : ''
  if (action === 'register') {
    checkName(name)
    checkPassword(name, password)
  } else {
    if (!name) fail(400, 'Enter your account name.', 'name')
    if (!password) fail(400, 'Enter your password.', 'password')
    if (password.length > 128) fail(401, 'Wrong password. Try again.', 'password', 'login-password')
  }
  const row = db.prepare('SELECT * FROM users WHERE name=?').get(name)
  const salt = row?.salt || randomBytes(16).toString('hex')
  const hash = await derive(password, salt, 64)
  const matches = row && timingSafeEqual(hash, Buffer.from(row.hash, 'hex'))
  if (action === 'register') {
    // The right password signs an existing player in, e.g. when a slow connection hid the first reply.
    if (
      !matches &&
      (row ||
        !db
          .prepare('INSERT OR IGNORE INTO users(name,salt,hash,created) VALUES(?,?,?,?)')
          .run(name, salt, hash.toString('hex'), Date.now()).changes)
    )
      fail(409, `${row?.name ?? name} is already taken. If that’s you, sign in. If not, try another name.`, 'name', 'name-taken')
  } else if (!row)
    fail(401, 'No account has that name. Check the spelling or create an account.', 'name', 'login-name')
  else if (!matches) fail(401, 'Wrong password. Try again.', 'password', 'login-password')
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
    if (action === 'stats') {
      if (!isAdmin(name)) fail(403, 'Only the Game Room owner can see this.')
      return stats()
    }
    if (action === 'avatar') saveAvatar(name, input)
    else social(name, input)
  }
  const ip = address(req)
  const view = input.view === true && allowed(ip + '/view', 60)
  visit({ ip, agent: req.headers['user-agent'], page: games.includes(game) ? game : input.page, view, member: name })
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
  return { name, ...(isAdmin(name) ? { admin: true } : {}), avatar, portraits, friends, invites, ...history(name) }
}
