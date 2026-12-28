import { createHash, randomBytes } from 'node:crypto'
import { db } from './records.mjs'

const pages = new Set(['home', 'quiz', 'admin', 'slump', 'hotel-tycoon', 'risk', 'categories', 'life', 'racing', 'destination-london'])
const pause = 30 * 60000
const online = 65000

db.exec(`
  CREATE TABLE IF NOT EXISTS visits (
    id INTEGER PRIMARY KEY, visitor TEXT NOT NULL, started INTEGER NOT NULL, last INTEGER NOT NULL, member TEXT
  );
  CREATE INDEX IF NOT EXISTS visit_recent ON visits(visitor,last);
  CREATE INDEX IF NOT EXISTS visit_last ON visits(last);
  CREATE TABLE IF NOT EXISTS views (day TEXT, page TEXT, n INTEGER NOT NULL, PRIMARY KEY(day,page));
  CREATE TABLE IF NOT EXISTS visit_salts (day TEXT PRIMARY KEY, salt TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS signin_problems (day TEXT, reason TEXT, n INTEGER NOT NULL, PRIMARY KEY(day,reason));
`)

// Resolved once at startup, so nobody can become an administrator by
// registering a configured name that does not exist yet.
const admins = new Set(
  (process.env.ADMIN_ACCOUNTS || '')
    .split(',')
    .map((name) => db.prepare('SELECT name FROM users WHERE name=?').get(name.trim())?.name)
    .filter(Boolean),
)
export const isAdmin = (name) => admins.has(name)

const format = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/London' })
export const day = (time = Date.now()) => format.format(time)

let salt
function visitorId(ip, agent) {
  const today = day()
  if (salt?.day !== today) {
    // Deleting yesterday's salt means stored IDs cannot be tied back to an IP address.
    db.prepare('DELETE FROM visit_salts WHERE day!=?').run(today)
    db.prepare('INSERT OR IGNORE INTO visit_salts VALUES(?,?)').run(today, randomBytes(16).toString('hex'))
    salt = db.prepare('SELECT day,salt FROM visit_salts WHERE day=?').get(today)
  }
  return createHash('sha256').update(salt.salt + ip + '\n' + agent).digest('hex').slice(0, 32)
}

// Every open page syncs every 20 seconds, which keeps a long game inside one visit.
export function visit({ ip, agent = '', page, view, member = null }) {
  if (/bot|crawl|spider|headless/i.test(agent)) return
  const now = Date.now()
  const visitor = visitorId(ip, agent)
  const current = db
    .prepare('SELECT id FROM visits WHERE visitor=? AND last>? ORDER BY last DESC LIMIT 1')
    .get(visitor, now - pause)
  if (current) db.prepare('UPDATE visits SET last=?,member=coalesce(?,member) WHERE id=?').run(now, member, current.id)
  else if (view) db.prepare('INSERT INTO visits(visitor,started,last,member) VALUES(?,?,?,?)').run(visitor, now, now, member)
  if (view && pages.has(page))
    db.prepare('INSERT INTO views VALUES(?,?,1) ON CONFLICT DO UPDATE SET n=n+1').run(day(now), page)
}

export function problem(reason) {
  db.prepare('INSERT INTO signin_problems VALUES(?,?,1) ON CONFLICT DO UPDATE SET n=n+1').run(day(), reason)
}

export function stats() {
  const now = Date.now()
  const week = now - 7 * 86400000
  const one = (sql, ...args) => db.prepare(sql).get(...args)
  const all = (sql, ...args) => db.prepare(sql).all(...args)

  // Step through noon so clock changes never skip or repeat a date.
  const noon = Date.parse(day(now) + 'T12:00:00Z')
  const days = Array.from({ length: 30 }, (_, i) => ({
    day: day(noon - (29 - i) * 86400000), visits: 0, games: 0, accounts: 0,
  }))
  const byDay = new Map(days.map((d) => [d.day, d]))
  const recent = now - 32 * 86400000
  const tally = (key, rows) => {
    for (const { t } of rows) {
      const d = byDay.get(day(t))
      if (d) d[key]++
    }
  }
  tally('visits', all('SELECT started AS t FROM visits WHERE started>?', recent))
  tally('games', all('SELECT started AS t FROM plays WHERE started>?', recent))
  tally('accounts', all('SELECT created AS t FROM users WHERE created>?', recent))

  const favourites = new Map()
  for (const { name, game } of all('SELECT name,game,count(*) AS n FROM matches GROUP BY name,game ORDER BY n DESC,game'))
    if (!favourites.has(name)) favourites.set(name, game)
  return {
    now,
    since: one('SELECT min(started) AS t FROM visits').t,
    totals: {
      ...one('SELECT count(*) AS games, count(finished) AS finished, coalesce(sum(started>?),0) AS gamesWeek FROM plays', week),
      ...one('SELECT count(*) AS visits, coalesce(sum(started>?),0) AS visitsWeek, coalesce(sum(last>?),0) AS online FROM visits', week, now - online),
      visitorsToday: new Set(
        all('SELECT visitor,started FROM visits WHERE started>?', now - 86400000 * 1.1)
          .filter((v) => day(v.started) === day(now))
          .map((v) => v.visitor),
      ).size,
      ...one('SELECT coalesce(sum(n),0) AS views FROM views'),
      ...one('SELECT count(*) AS accounts, coalesce(sum(created>?),0) AS accountsWeek FROM users', week),
      ...one(`SELECT count(*) AS guestGames FROM plays p WHERE NOT EXISTS
        (SELECT 1 FROM matches m WHERE m.game=p.game AND m.code=p.code AND m.match=p.match)`),
    },
    days,
    games: all(`SELECT p.game, count(*) AS started, count(p.finished) AS finished, max(p.started) AS last,
        (SELECT coalesce(sum(n),0) FROM views v WHERE v.page=p.game) AS views
      FROM plays p GROUP BY p.game ORDER BY started DESC, last DESC`),
    accounts: all(`SELECT u.name, u.created, nullif(u.seen,0) AS seen, u.seen>? AS online, count(m.game) AS games,
        coalesce(sum(m.status='finished'),0) AS finished, coalesce(sum(m.status='finished' AND m.won),0) AS wins
      FROM users u LEFT JOIN matches m ON m.name=u.name GROUP BY u.name ORDER BY games DESC, u.seen DESC`, now - online)
      .map((a) => ({ ...a, favourite: favourites.get(a.name) ?? null })),
    problems: all('SELECT reason, sum(n) AS n, max(day) AS last FROM signin_problems GROUP BY reason ORDER BY n DESC'),
  }
}
