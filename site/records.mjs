import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

const file = process.env.DATABASE_PATH || 'data/ark.sqlite'
if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true })
export const db = new DatabaseSync(file)
db.exec(`
  PRAGMA journal_mode=WAL;
  PRAGMA busy_timeout=3000;
  PRAGMA foreign_keys=ON;
  CREATE TABLE IF NOT EXISTS users (
    name TEXT PRIMARY KEY COLLATE NOCASE, salt TEXT NOT NULL, hash TEXT NOT NULL,
    seen INTEGER DEFAULT 0, activity TEXT
  );
  CREATE TABLE IF NOT EXISTS sessions (
    digest TEXT PRIMARY KEY, name TEXT REFERENCES users(name), expires INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS friends (
    sender TEXT REFERENCES users(name), recipient TEXT REFERENCES users(name),
    accepted INTEGER DEFAULT 0, PRIMARY KEY(sender,recipient)
  );
  CREATE TABLE IF NOT EXISTS invites (
    sender TEXT REFERENCES users(name), recipient TEXT REFERENCES users(name),
    game TEXT, code TEXT, created INTEGER, PRIMARY KEY(sender,recipient)
  );
  CREATE TABLE IF NOT EXISTS matches (
    name TEXT REFERENCES users(name), game TEXT, code TEXT, match TEXT, seat TEXT,
    status TEXT, winner TEXT, won INTEGER, updated INTEGER, PRIMARY KEY(name,game,code,match)
  );
  CREATE INDEX IF NOT EXISTS match_history ON matches(name,updated DESC);
`)

// Sessions last 30 days, so the oldest one dates accounts made before this column existed.
if (!db.prepare("SELECT 1 FROM pragma_table_info('users') WHERE name='created'").get())
  db.exec(`ALTER TABLE users ADD COLUMN created INTEGER;
    UPDATE users SET created=(SELECT min(expires)-2592000000 FROM sessions WHERE sessions.name=users.name)`)

// One row per game started, whoever is playing. Older guest games were never recorded.
if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name='plays'").get())
  db.exec(`CREATE TABLE plays (
      game TEXT, code TEXT, match TEXT, started INTEGER NOT NULL, finished INTEGER, PRIMARY KEY(game,code,match)
    );
    CREATE INDEX play_started ON plays(started);
    INSERT INTO plays SELECT game,code,match,min(updated),max(CASE WHEN status='finished' THEN updated END)
      FROM matches GROUP BY game,code,match`)

export function play(game, code, match = code, finished = false) {
  const now = Date.now()
  db.prepare(
    `INSERT INTO plays VALUES(?,?,?,?,?)
    ON CONFLICT DO UPDATE SET finished=coalesce(plays.finished,excluded.finished)`,
  ).run(game, code, match, now, finished ? now : null)
}

export function session(digest) {
  return db.prepare('SELECT name FROM sessions WHERE digest=? AND expires>?').get(digest, Date.now())
}

export function record(name, game, code, status, winner, match = code, seat = name, won = winner === name) {
  if (!name) return
  db.prepare(
    `INSERT INTO matches VALUES(?,?,?,?,?,?,?,?,?)
    ON CONFLICT(name,game,code,match) DO UPDATE SET
      status=excluded.status,winner=excluded.winner,won=excluded.won,updated=excluded.updated
    WHERE matches.status!='finished' AND matches.seat=excluded.seat`,
  ).run(name, game, code, match, seat, status, winner, Number(won), Date.now())
}

// Only called by the private listener. Seat IDs distinguish duplicate display names.
// Resolve the account once and keep the association even if the session expires mid-game.
export function report({ game, code, match, players, winners, status }) {
  if (
    !['slump', 'hotel-tycoon'].includes(game) ||
    !/^[A-Z0-9]{4,6}$/.test(code) ||
    !match ||
    !Array.isArray(players) ||
    !Array.isArray(winners) ||
    !['playing', 'finished', 'expired'].includes(status)
  )
    throw Error('Invalid match')
  if (status !== 'expired') play(game, code, match, status === 'finished')
  const winner =
    players
      .filter((p) => winners.includes(p.id))
      .map((p) => p.name)
      .join(', ') || null
  for (const { id, digest } of players) {
    const existing = db
      .prepare('SELECT name FROM matches WHERE game=? AND code=? AND match=? AND seat=?')
      .get(game, code, match, id)
    const name = existing?.name || (digest && session(digest)?.name)
    if (name) record(name, game, code, status, winner, match, id, winners.includes(id))
  }
}

export function history(name) {
  const games = db
    .prepare(
      `SELECT rowid AS id,game,code,status,winner,won,updated FROM matches
    WHERE name=? AND status IN ('playing','finished') ORDER BY updated DESC LIMIT 100`,
    )
    .all(name)
  const stats = db
    .prepare(
      `SELECT game,count(*) AS played,total(won) AS wins FROM matches
    WHERE name=? AND status='finished' GROUP BY game`,
    )
    .all(name)
  return { games, stats }
}
