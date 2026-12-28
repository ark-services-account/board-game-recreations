import { isIP } from 'node:net'
import { dirname, join } from 'node:path'
import { read } from '../accounts.mjs'
import { profile } from '../avatars.mjs'
import { db, play, record } from '../records.mjs'
import { createGameService } from './game.mjs'
import { fail, openBank, seedFromFile } from './store.mjs'

const accountPath = process.env.DATABASE_PATH || 'data/ark.sqlite'
const filename = process.env.CATEGORIES_DATABASE ||
  (accountPath === ':memory:' ? ':memory:' : join(dirname(accountPath),'categories.sqlite'))
const bank = openBank(filename)
seedFromFile(bank)
const game = createGameService(bank,{ record, play })
const existingAccount = db.prepare('SELECT name FROM users WHERE name=?')
const configured = (process.env.CATEGORIES_ADMINS || '').split(',').map(name => name.trim()).filter(Boolean)
const administrators = new Set(configured.map(name => existingAccount.get(name)?.name.toLowerCase()).filter(Boolean))
if (configured.some(name => !administrators.has(name.toLowerCase())))
  console.warn('20 Categories ignored administrator names without existing Game Room accounts.')
const rates = new Map()
const adminRead = new Set(['adminSearch','adminOverview','adminExport'])
const adminWrite = new Set(['adminSave','adminDisable','adminMerge','adminCategories','adminReview','adminImport'])

setInterval(() => {
  const now = Date.now()
  for (const [key, value] of rates) if (value.end < now) rates.delete(key)
  game.prune(now)
},30000).unref()

function limit(req, bucket, maximum) {
  const cf = req.headers['cf-connecting-ip']
  const ip = process.env.TRUST_CLOUDFLARE === '1' && typeof cf === 'string' && isIP(cf) ? cf : req.socket.remoteAddress
  const key = ip + '/' + bucket
  const now = Date.now()
  let entry = rates.get(key)
  if (!entry || entry.end <= now) {
    if (rates.size >= 20000 && !entry) fail(429,'Game Room is busy. Try again shortly.')
    entry = { end: now + 60000, count: 0 }
    rates.set(key,entry)
  }
  if (++entry.count > maximum) fail(429,'Too many requests. Try again in a minute.')
}

export function categoriesHealthy() { bank.db.prepare('SELECT 1 FROM tc_meta LIMIT 1').get() }

export async function categoriesRequest(req, user) {
  const expectedOrigin = process.env.PUBLIC_ORIGIN || `http://${req.headers.host}`
  if (req.method !== 'POST' || req.headers['x-ark'] !== '1' || req.headers['content-type'] !== 'application/json' ||
    (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') ||
    (req.headers.origin && req.headers.origin !== expectedOrigin)) fail(403,'Open Game Room to continue.')

  const admin = Boolean(user && administrators.has(user.name.toLowerCase()))
  limit(req, 'requests', 1800)
  const input = await read(req, admin ? 1024 * 1024 : 4096)
  const action = input.action
  if (adminRead.has(action) || adminWrite.has(action)) {
    if (!admin) fail(403,'Answer bank access is restricted to administrators.')
    limit(req, 'admin', action === 'adminExport' ? 4 : 100)
    if (adminWrite.has(action) && action !== 'adminReview') {
      game.prune()
      if (game.bankBusy) fail(409,'Wait until active rounds finish before changing the answer bank.')
    }
    try { return bank.manage(action,input,user.name) }
    catch (error) {
      if (String(error.code).startsWith('ERR_SQLITE') && /constraint/i.test(error.message))
        fail(400,'An entry refers to an unknown category or conflicts with an existing record.')
      throw error
    }
  }
  if (['create','join'].includes(action)) limit(req,action,action === 'create' ? 15 : 45)
  if (['answer','hint','report'].includes(action)) limit(req,'words',420)
  return {
    ...game.act(input,user ? { name: user.name, avatar: profile(user.name) } : null),
    ...(action === 'config' ? { admin } : {}),
  }
}
