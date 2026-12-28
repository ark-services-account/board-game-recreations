import { randomBytes, randomInt } from 'node:crypto'
import { readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { db, play as count, record } from '../records.mjs'
import { profile } from '../avatars.mjs'
import { read } from '../accounts.mjs'
import portraits from '../portraits.json' with { type: 'json' }
import { duration } from './motion.mjs'
import { actor, begin, bot, check, choices, driver, play } from './game.mjs'

const path =
  process.env.LIFE_EDITION || join(dirname(process.env.DATABASE_PATH || 'data/ark.sqlite'), 'life-4560.json')
export const board = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null
db.exec('CREATE TABLE IF NOT EXISTS life_rooms(code TEXT PRIMARY KEY, updated INTEGER, data TEXT)')
const load = db.prepare('SELECT data FROM life_rooms WHERE code=?')
const save = db.prepare('INSERT OR REPLACE INTO life_rooms VALUES(?,?,?)')
const limits = new Map()
const seen = new Map()
setInterval(() => {
  limits.clear()
  const now = Date.now()
  for (const [key, t] of seen) if (now - t > 180000) seen.delete(key)
  for (const row of db
    .prepare('SELECT code,data FROM life_rooms WHERE updated<? LIMIT 100')
    .all(now - 30 * 86400000)) {
    const g = JSON.parse(row.data)
    if (!['lobby', 'finished'].includes(g.phase))
      for (const p of g.players) record(p.account, 'life', g.code, 'expired', null)
    db.prepare('DELETE FROM life_rooms WHERE code=?').run(row.code)
  }
}, 60000).unref()
function add(g, input, user, bot = false) {
  const used = (name) => g.players.some((p) => p.name.toLowerCase() === name.toLowerCase())
  let avatar = user
    ? profile(user.name)
    : { preset: Number.isInteger(input.avatar) && portraits[input.avatar] ? input.avatar : 0 }
  let name =
    user?.name ||
    String(input.name || '')
      .trim()
      .slice(0, 20) ||
    portraits[avatar.preset]
  if (bot) {
    const i = portraits.findIndex((n, i) => !used(n) && !g.players.some((p) => p.avatar.preset === i))
    name = portraits[i]
    avatar = { preset: i }
  }
  if (used(name) && !user) name = name + ' ' + (g.players.length + 1)
  check(!used(name), 'That name is taken.')
  g.players.push({
    ...driver(name, avatar, bot),
    account: user?.name,
    token: randomBytes(24).toString('hex'),
  })
  return g.players.length - 1
}
export async function lifeRequest(req, user) {
  check(board, 'This table needs its edition pack.')
  check(
    req.method === 'POST' &&
      req.headers['x-ark'] === '1' &&
      req.headers['content-type'] === 'application/json' &&
      (!req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin') &&
      (!process.env.PUBLIC_ORIGIN || req.headers.origin === process.env.PUBLIC_ORIGIN),
    'Open Game Room to continue.',
  )
  const data = await read(req, 2048)
  const { action, code } = data,
    now = Date.now()
  const key =
    ((process.env.TRUST_CLOUDFLARE === '1' && req.headers['cf-connecting-ip']) || req.socket.remoteAddress) +
    (action === 'create' ? '/create' : '/play')
  limits.set(key, (limits.get(key) || 0) + 1)
  check(limits.get(key) <= (action === 'create' ? 20 : 1800), 'Please try again in a minute.')
  let g,
    me,
    changed = true
  if (action === 'create') {
    let code
    do code = Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('')
    while (load.get(code))
    g = { code, phase: 'lobby', rev: 0, players: [] }
    me = add(g, data, user)
    if (data.solo) {
      add(g, {}, null, true)
      begin(g, board)
    }
  } else {
    check(typeof code === 'string' && /^[A-Z0-9]{6}$/.test(code), 'Enter the six-character room code.')
    const row = load.get(code)
    check(row, 'Room not found.')
    g = JSON.parse(row.data)
    me = g.players.findIndex((p) => !p.bot && (p.account ? user?.name === p.account : p.token === data.token))
    if (action === 'join' && me === -1) {
      check(g.phase === 'lobby' && g.players.length < 6, 'This room has started or is full.')
      me = add(g, data, user)
    } else {
      check(me >= 0, 'Join the room first.')
      if (action === 'poll' || action === 'join') {
        const current = g.players[actor(g)]
        if (action === 'poll' && current?.bot && g.phase !== 'finished' && now >= g.due)
          play(g, board, bot(g, board))
        else changed = false
      } else {
        check(g.rev === data.rev, 'The table changed. Try again.')
        if (g.phase === 'lobby') {
          check(me === 0)
          if (action === 'bot' && g.players.length < 6) add(g, {}, null, true)
          else if (
            action === 'remove' &&
            Number.isInteger(data.index) &&
            data.index > 0 &&
            g.players[data.index]
          )
            g.players.splice(data.index, 1)
          else {
            check(action === 'start')
            begin(g, board)
          }
        } else if (action === 'replace') {
          const p = g.players[actor(g)]
          check(
            me === 0 &&
              !p.bot &&
              me !== actor(g) &&
              g.phase !== 'finished' &&
              now - Math.max(g.updated, seen.get(p.token) || 0) > 90000,
          )
          p.bot = true
        } else {
          check(action === 'play' && me === actor(g), 'Wait for your turn.')
          play(g, board, data)
        }
      }
    }
  }
  const seat = g.players[me]
  seen.set(seat.token, now)
  if (changed) {
    g.updated = now
    g.rev++
    g.due = now + (g.spin && g.spin.id !== g.previousSpin ? duration(g.spin) + 1900 : 2150)
    g.previousSpin = g.spin?.id
    save.run(g.code, now, JSON.stringify(g))
    if (g.phase === 'finished' || (g.phase === 'opening' && !g.spin)) {
      const winners = g.winners?.map((i) => g.players[i].name).join(', ') || null
      count('life', g.code, g.code, !!winners)
      g.players.forEach((p, i) =>
        record(
          p.account,
          'life',
          g.code,
          winners ? 'finished' : 'playing',
          winners,
          g.code,
          p.name,
          !!g.winners?.includes(i),
        ),
      )
    }
  }
  const { jobs, pay, deck, players, ...view } = g
  const current = players[actor(g)]
  return {
    ...view,
    me,
    token: seat.token,
    actor: actor(g),
    top: deck?.[0],
    replace:
      me === 0 &&
      current &&
      !current.bot &&
      actor(g) !== me &&
      now - Math.max(g.updated, seen.get(current.token) || 0) > 90000,
    options: me === actor(g) && g.phase !== 'finished' ? choices(g, board) : [],
    players: players.map(({ token, account, cash, ...p }, i) => ({
      ...p,
      // Other seats see the size of the pile, not an account balance.
      notes: [1, 2, 3, 4, 7, 12, 17, 22, 34, 54, 74, 94, 154, 254, 354, 454].filter((min) => cash >= min).length,
      ...(i === me || g.phase === 'finished' ? { cash } : {}),
    })),
  }
}
