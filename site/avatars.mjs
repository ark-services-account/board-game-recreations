import { randomBytes, randomInt } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'
import { db } from './records.mjs'
import names from './portraits.json' with { type: 'json' }

const portraits = names.map((_, i) => readFileSync(new URL('./portraits/' + i + '.webp', import.meta.url)))
db.exec(`CREATE TABLE IF NOT EXISTS avatars (
  name TEXT PRIMARY KEY COLLATE NOCASE REFERENCES users(name),
  id TEXT UNIQUE NOT NULL, preset INTEGER, picture BLOB, revision INTEGER NOT NULL DEFAULT 1
)`)

// A random public image identifier stays stable across sessions and saved games.
export function profile(name) {
  if (!name) return null
  const lookup = db.prepare('SELECT id,preset,revision FROM avatars WHERE name=?')
  const existing = lookup.get(name)
  if (existing) return existing
  db.prepare('INSERT INTO avatars(name,id,preset) VALUES(?,?,?)').run(
    name, randomBytes(16).toString('hex'), randomInt(names.length),
  )
  return lookup.get(name)
}

// Only square RGB pixels cross the network. Construct the PNG here so no
// uploaded file, embedded metadata or active content can be served back.
function chunk(type, bytes) {
  const data = Buffer.concat([Buffer.from(type), bytes])
  const result = Buffer.alloc(data.length + 8)
  result.writeUInt32BE(bytes.length)
  data.copy(result, 4)
  result.writeUInt32BE(crc32(data), data.length + 4)
  return result
}
function png(rgb) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(128, 0)
  header.writeUInt32BE(128, 4)
  header[8] = 8
  header[9] = 2
  const rows = Buffer.alloc(128 * 385)
  for (let y = 0; y < 128; y++) rgb.copy(rows, y * 385 + 1, y * 384, (y + 1) * 384)
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0)),
  ])
}

export function saveAvatar(name, { preset, pixels }) {
  const stock = Number.isInteger(preset) && preset >= 0 && preset < names.length
  const upload = typeof pixels === 'string' && pixels.length === 65536 && /^[A-Za-z0-9+/]+$/.test(pixels)
  if (stock === upload || (stock ? pixels !== undefined : preset !== undefined))
    throw Object.assign(Error('Select a character or upload a photo.'), { status: 400 })
  profile(name)
  db.prepare('UPDATE avatars SET preset=?,picture=?,revision=revision+1 WHERE name=?').run(
    stock ? preset : null, upload ? png(Buffer.from(pixels, 'base64')) : null, name,
  )
}

export function serveAvatar(req, res, id) {
  const custom = /^[a-f0-9]{32}$/.test(id)
  const row = custom ? db.prepare('SELECT preset,picture,revision FROM avatars WHERE id=?').get(id) : null
  const data = custom ? row?.picture ?? portraits[row?.preset] : /^\d{1,2}$/.test(id) && portraits[Number(id)]
  if (!data) return false
  res.setHeader('Content-Type', row?.picture ? 'image/png' : 'image/webp')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader('Cache-Control', custom ? 'private, max-age=30' : 'public, max-age=86400')
  const tag = '"' + id + '-' + (row?.revision ?? 1) + '"'
  res.setHeader('ETag', tag)
  if (req.headers['if-none-match'] === tag) res.writeHead(304).end()
  else res.end(data)
  return true
}
