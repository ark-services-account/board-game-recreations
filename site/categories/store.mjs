import { DatabaseSync } from 'node:sqlite'
import { readFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { alphabet, defaults, normalize } from './catalog.mjs'

const seedDate = '2026-12-22'
export const fail = (status, message) => { throw Object.assign(Error(message), { status }) }
const check = (ok, message) => { if (!ok) fail(400, message) }
const verified = "a.enabled=1 AND a.verified=1"
const entrySelect = 'SELECT a.id,a.name,a.description,a.source,a.familiar,a.scope,a.verified,a.enabled,a.date FROM tc_answers a'

export function openBank(file = ':memory:') {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS tc_categories(
      id TEXT PRIMARY KEY, label TEXT NOT NULL, policy TEXT NOT NULL,
      ordinal INTEGER NOT NULL, enabled INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS tc_answers(
      id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, source TEXT NOT NULL,
      familiar INTEGER NOT NULL, scope TEXT NOT NULL, verified INTEGER NOT NULL,
      enabled INTEGER NOT NULL, date TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS tc_memberships(
      id TEXT REFERENCES tc_answers ON DELETE CASCADE, category TEXT REFERENCES tc_categories,
      PRIMARY KEY(id, category)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS tc_aliases(
      category TEXT, normalized TEXT, id TEXT, label TEXT NOT NULL, letter TEXT NOT NULL,
      FOREIGN KEY(id, category) REFERENCES tc_memberships ON DELETE CASCADE,
      PRIMARY KEY(category, normalized, id)
    ) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS tc_by_letter ON tc_aliases(category, letter, normalized, id);
    CREATE INDEX IF NOT EXISTS tc_by_answer ON tc_aliases(id, category);
    CREATE TABLE IF NOT EXISTS tc_hints(
      id TEXT REFERENCES tc_answers ON DELETE CASCADE, clue TEXT,
      level TEXT NOT NULL, PRIMARY KEY(id, clue)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS tc_spellings(
      id TEXT REFERENCES tc_answers ON DELETE CASCADE, label TEXT,
      PRIMARY KEY(id, label)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS tc_word_clues(
      category TEXT NOT NULL, letter TEXT NOT NULL, id TEXT NOT NULL, scope TEXT NOT NULL,
      level TEXT NOT NULL, clue TEXT NOT NULL,
      FOREIGN KEY(id, category) REFERENCES tc_memberships ON DELETE CASCADE,
      PRIMARY KEY(category, letter, scope, id, level)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS tc_rejections(
      category TEXT, normalized TEXT, sample TEXT NOT NULL, count INTEGER NOT NULL,
      reports INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'open',
      PRIMARY KEY(category, normalized)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS tc_audit(
      id INTEGER PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL,
      target TEXT NOT NULL, detail TEXT NOT NULL, stamp INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS tc_meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS tc_seed_rows(
      id TEXT PRIMARY KEY, payload TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS tc_overrides(
      id TEXT PRIMARY KEY
    );
  `)
  const categoryRows = db.prepare('SELECT id,label,policy,ordinal,enabled FROM tc_categories ORDER BY ordinal,id')
  const categoryUpsert = db.prepare(`INSERT INTO tc_categories VALUES(?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET label=excluded.label,policy=excluded.policy,ordinal=excluded.ordinal,enabled=excluded.enabled`)
  const answer = db.prepare(entrySelect + ' WHERE a.id=?')
  const membership = db.prepare('SELECT category FROM tc_memberships WHERE id=? ORDER BY category')
  const aliases = db.prepare('SELECT label FROM tc_spellings WHERE id=? ORDER BY label')
  const hints = db.prepare('SELECT clue,level FROM tc_hints WHERE id=? ORDER BY clue')
  const stamp = db.prepare('INSERT INTO tc_audit(actor,action,target,detail,stamp) VALUES(?,?,?,?,?)')
  const scope = "(? OR a.scope<>'world')"
  const lookup = db.prepare(`SELECT a.id FROM tc_aliases n JOIN tc_answers a USING(id)
    WHERE n.category=? AND n.normalized=? AND n.letter=? AND ${verified} AND ${scope}
    ORDER BY a.familiar DESC,a.id LIMIT 1`)
  const candidates = db.prepare(`SELECT n.normalized,n.label FROM tc_aliases n JOIN tc_answers a USING(id)
    WHERE n.category=? AND n.letter=? AND n.normalized>=? AND n.normalized<? AND ${verified} AND ${scope}
    ORDER BY n.normalized LIMIT 220`)
  const pool = db.prepare(`SELECT a.id,n.label,a.familiar FROM tc_aliases n
    JOIN tc_answers a USING(id) WHERE n.category=? AND n.letter=? AND ${verified} AND ${scope}
    GROUP BY a.id ORDER BY a.familiar DESC,n.label COLLATE NOCASE,a.id LIMIT 8`)
  const clues = db.prepare(`SELECT DISTINCT a.id,h.clue,h.level,0 AS wordClue FROM tc_aliases n JOIN tc_answers a USING(id)
    JOIN tc_hints h USING(id) WHERE n.category=? AND n.letter=? AND ${verified} AND ${scope}
    ORDER BY a.id,h.clue`)
  const wordClues = db.prepare(`SELECT id,clue,level,1 AS wordClue FROM tc_word_clues n
    WHERE category=? AND letter=? AND scope=? ORDER BY id,level`)
  const clueCandidates = db.prepare(`SELECT a.id,n.label,n.normalized FROM tc_aliases n JOIN tc_answers a USING(id)
    WHERE n.category=? AND n.letter=? AND ${verified} AND ${scope}
      AND length(n.normalized) BETWEEN 5 AND 25
    GROUP BY a.id ORDER BY a.familiar DESC, length(n.normalized), n.label LIMIT 6`)
  const saveWordClue = db.prepare('INSERT INTO tc_word_clues VALUES(?,?,?,?,?,?)')
  const hasSeed = db.prepare("SELECT value FROM tc_meta WHERE key='initial'")
  const saveAnswer = db.prepare(`INSERT INTO tc_answers VALUES(?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name,description=excluded.description,source=excluded.source,
    familiar=excluded.familiar,scope=excluded.scope,verified=excluded.verified,enabled=excluded.enabled,date=excluded.date`)
  const removeMemberships = db.prepare('DELETE FROM tc_memberships WHERE id=?')
  const removeHints = db.prepare('DELETE FROM tc_hints WHERE id=?')
  const removeSpellings = db.prepare('DELETE FROM tc_spellings WHERE id=?')
  const insertMembership = db.prepare('INSERT INTO tc_memberships VALUES(?,?)')
  const insertAlias = db.prepare('INSERT OR IGNORE INTO tc_aliases VALUES(?,?,?,?,?)')
  const insertSpelling = db.prepare('INSERT OR IGNORE INTO tc_spellings VALUES(?,?)')
  const insertHint = db.prepare('INSERT OR IGNORE INTO tc_hints VALUES(?,?,?)')
  const seedRows = db.prepare('SELECT id,payload FROM tc_seed_rows')
  const putSeedRow = db.prepare('INSERT OR REPLACE INTO tc_seed_rows VALUES(?,?)')
  const putOverride = db.prepare('INSERT OR IGNORE INTO tc_overrides VALUES(?)')
  const counts = db.prepare(`SELECT n.category,n.letter,COUNT(DISTINCT a.id) AS total,
    COUNT(DISTINCT CASE WHEN a.familiar=1 THEN a.id END) AS common FROM tc_aliases n
    JOIN tc_answers a USING(id) WHERE ${verified} AND ${scope} GROUP BY n.category,n.letter`)
  const reject = db.prepare(`INSERT INTO tc_rejections(category,normalized,sample,count,reports,updated)
    VALUES(?,?,?,?,?,?) ON CONFLICT(category,normalized) DO UPDATE SET
    count=count+excluded.count,reports=reports+excluded.reports,updated=excluded.updated`)
  let matrices = new Map()

  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE')
    try { const result = fn(); db.exec('COMMIT'); return result }
    catch (error) { db.exec('ROLLBACK'); matrices = new Map(); throw error }
  }

  function getAnswer(id) {
    const item = answer.get(id)
    return item && {
      ...item, categories: membership.all(id).map(row => row.category),
      aliases: aliases.all(id).map(row => row.label).filter(label => label !== item.name),
      hints: hints.all(id),
    }
  }

  function writeAnswer(item, date) {
    check(item && typeof item.id === 'string' && /^[\p{L}\p{N}][\p{L}\p{N}_.:-]{0,150}$/u.test(item.id), 'Use a valid answer ID.')
    const { id, name, source, categories, aliases = [], hints = [], description = '', scope = 'all' } = item
    const validText = (text, limit) => typeof text === 'string' && text.trim() && text.length <= limit
    check(validText(name, 100) && validText(source, 600) && typeof description === 'string' && description.length <= 800, 'A name and source are required.')
    check(Array.isArray(categories) && categories.length && categories.length <= 30 &&
      categories.every(category => typeof category === 'string' && /^[a-z][a-z0-9-]{0,29}$/.test(category)), 'Choose at least one category.')
    check(['all','uk','world'].includes(scope) && (scope === 'all' || categories.every(category => category === 'town')), 'Invalid geographic scope.')
    check(Array.isArray(aliases) && aliases.length <= 60 && aliases.every(alias => validText(alias, 100)), 'Invalid aliases.')
    check(Array.isArray(hints) && hints.length <= 20, 'Invalid clues.')
    const banned = [name, ...aliases].map(label => normalize(label).replace(/[^\p{L}\p{N}]/gu, ''))
    for (const hint of hints) {
      check(hint && validText(hint.clue, 250) && ['easy','medium','hard'].includes(hint.level), 'Invalid clue or difficulty.')
      const tokens = normalize(hint.clue).match(/[\p{L}\p{N}]+/gu) ?? []
      const revealed = tokens.some((_, i) => {
        let phrase = ''
        for (let j = i; j < tokens.length; j++) {
          phrase += tokens[j]
          if (banned.includes(phrase)) return true
        }
        return false
      })
      check(!revealed, 'A clue contains the answer or an alias.')
    }

    saveAnswer.run(id, name.trim(), description, source, Number(item.familiar === true || item.familiar === 1), scope,
      Number(item.verified === true || item.verified === 1), Number(item.enabled !== false && item.enabled !== 0), date)
    removeMemberships.run(id)
    removeHints.run(id)
    removeSpellings.run(id)
    for (const label of aliases) insertSpelling.run(id,label.trim())
    for (const category of new Set(categories)) {
      insertMembership.run(id, category)
      for (const label of [name, ...aliases]) {
        const normalized = normalize(label, category)
        const letter = normalized[0]?.toUpperCase()
        if (letter && alphabet.includes(letter)) insertAlias.run(category, normalized, id, label.trim(), letter)
      }
    }
    for (const { clue, level } of hints) insertHint.run(id, clue, level)
  }

  function seed(entries) {
    transaction(() => {
      if (hasSeed.get()) return
      defaults.forEach((category, i) => categoryUpsert.run(category.id, category.label, category.policy, i, 1))
      for (const row of entries) writeSeed(row, seedDate)
      rebuildWordClues()
      db.prepare("INSERT INTO tc_meta VALUES('initial',?)").run(seedDate)
    })
  }

  function writeSeed(row, date) {
    const [id, name, categories, source, familiar, scope, aliases, clues, description] = row
    writeAnswer({
      id, name, categories, source, familiar, scope, aliases, description, verified: true,
      hints: (clues || []).map(([level, clue]) => ({ level, clue })),
    }, date)
    putSeedRow.run(id,JSON.stringify(row))
  }

  function updateSeed(entries, apply = false) {
    check(hasSeed.get(), 'The target answer bank has not been initialised.')
    return transaction(() => {
      const previous = new Map(seedRows.all().map(row => [row.id,row.payload]))
      const overridden = new Set(db.prepare('SELECT id FROM tc_overrides').all().map(row => row.id))
      const incoming = new Set()
      const changed = []
      const preserved = []
      let added = 0
      for (const row of entries) {
        const id = row[0]
        check(!incoming.has(id),'The update contains a repeated canonical ID.')
        incoming.add(id)
        if (previous.get(id) === JSON.stringify(row)) continue
        if (overridden.has(id) || (!previous.has(id) && answer.get(id))) preserved.push(id)
        else {
          changed.push(row)
          if (!previous.has(id)) added++
        }
      }
      const missing = [...previous.keys()].filter(id => !incoming.has(id))
      const result = {
        applied: apply, added, updated: changed.length - added,
        preservedOverrides: preserved.length, upstreamRemovalsForReview: missing.length,
        preservedIds: preserved, removedUpstreamIds: missing,
      }
      if (apply && changed.length) {
        const date = new Date().toISOString().slice(0,10)
        for (const row of changed) writeSeed(row,date)
        rebuildWordClues()
        stamp.run('deployment-operator','seed update','answer bank',JSON.stringify(result),Date.now())
      }
      return result
    })
  }

  function categories() { return categoryRows.all().map(row => ({...row, enabled: Boolean(row.enabled)})) }

  function coverage(worldwide = false, active = categories().filter(c => c.enabled)) {
    const cacheKey = Number(worldwide) + '/' + active.map(c => c.id).join(',')
    if (matrices.has(cacheKey)) return matrices.get(cacheKey)
    const indexed = new Map(counts.all(Number(worldwide)).map(row => [row.category + row.letter, row]))
    const matrix = [...alphabet].map(letter => {
      const byCategory = Object.fromEntries(active.map(({id}) => {
        const row = indexed.get(id + letter)
        return [id, { total: row?.total || 0, common: row?.common || 0 }]
      }))
      const values = Object.values(byCategory)
      const covered = values.filter(row => row.total).length
      const difficulty = values.reduce((sum, row) =>
        sum + (row.total ? 1 / Math.sqrt(row.total) : 1) + 1 / (1 + row.common), 0) / (values.length || 1)
      return { letter, byCategory, covered, total: active.length, eligible: covered === active.length && covered > 0, difficulty }
    })
    matrices.set(cacheKey, matrix)
    return matrix
  }

  function rebuildWordClues() {
    db.exec('DELETE FROM tc_word_clues')
    matrices = new Map()
    for (const worldwide of [false,true]) {
      const market = worldwide ? 'world' : 'uk'
      const active = categories().filter(category => category.enabled)
      for (const row of coverage(worldwide).filter(row => row.eligible)) {
        for (const { id: category } of active) {
          const authored = new Set(clues.all(category,row.letter,Number(worldwide)).map(hint => hint.id))
          if (authored.size >= 2) continue
          const pool = clueCandidates.all(category,row.letter,Number(worldwide))
            .filter(candidate => !authored.has(candidate.id) && /^[a-z ]+$/.test(candidate.normalized))
            .slice(0,2 - authored.size)
          for (const candidate of pool) {
            const letters = candidate.normalized.replaceAll(' ','')
            const length = letters.length
            const vowels = letters.match(/[aeiou]/g)?.length || 0
            const words = candidate.normalized.split(' ').length
            const shape = `${length} letters across ${words} ${words === 1 ? 'word' : 'words'}`
            const options = [
              ['easy', `Word clue · This answer has ${shape} and ends in ${letters.at(-1).toUpperCase()}.`],
              ['medium', `Word clue · This answer has ${shape} and its second letter is ${letters[1].toUpperCase()}.`],
              ['hard', `Word clue · This answer has ${length} letters, including ${vowels} from A, E, I, O or U.`],
            ]
            for (const [level,clue] of options) saveWordClue.run(category,row.letter,candidate.id,market,level,clue)
          }
        }
      }
    }
  }

  function validate(category, display, letter, worldwide, suggest = true) {
    const normalized = normalize(display, category)
    if (!normalized) return { status: 'blank', reason: 'Unanswered' }
    if (normalized[0]?.toUpperCase() !== letter) return { status: 'invalid', reason: 'Must begin with ' + letter }
    const row = lookup.get(category, normalized, letter, Number(worldwide))
    if (row) return { status: 'valid', id: row.id }
    if (suggest && normalized.length >= 4) {
      const prefix = normalized.slice(0, 2)
      const near = new Map()
      for (const candidate of candidates.all(category, letter, prefix, prefix + '\uffff', Number(worldwide))) {
        if (oneEdit(normalized, candidate.normalized)) near.set(candidate.normalized, candidate.label)
        if (near.size > 1) break
      }
      if (near.size === 1) return { status: 'typo', reason: 'Possible spelling mistake', suggestion: near.values().next().value }
    }
    return { status: 'unverified', reason: 'This answer is unverified for this category' }
  }

  function getExamples(category, letter, worldwide) {
    return pool.all(category, letter, Number(worldwide)).slice(0, 3).map(row => row.label)
  }

  function review(category, display, reported = false) {
    reject.run(category, normalize(display, category), display, Number(!reported), Number(reported), Date.now())
  }

  function manage(action, input, actor) {
    if (action === 'adminSearch') {
      const term = String(input.query ?? '').trim().slice(0,100)
      const category = String(input.category ?? '')
      const letter = String(input.letter ?? '')
      const offset = Math.max(0, Math.min(200000, Number(input.offset) || 0)) | 0
      const rows = db.prepare(`SELECT DISTINCT a.id FROM tc_aliases n JOIN tc_answers a USING(id)
        WHERE (?='' OR n.category=?) AND (?='' OR n.letter=?) AND
        (instr(n.normalized,?)>0 OR a.id=?)
        ORDER BY a.name COLLATE NOCASE,a.id LIMIT 51 OFFSET ?`)
        .all(category,category,letter,letter,normalize(term,category),term,offset)
      return { entries: rows.slice(0,50).map(row => getAnswer(row.id)), more: rows.length > 50 }
    }
    if (action === 'adminOverview') return {
      categories: categories(), coverage: coverage(Boolean(input.worldwide)),
      rejections: db.prepare("SELECT * FROM tc_rejections WHERE state='open' ORDER BY reports DESC,count DESC,updated DESC LIMIT 100").all(),
      audit: db.prepare('SELECT * FROM tc_audit ORDER BY id DESC LIMIT 100').all(),
    }
    if (action === 'adminExport') return {
      categories: categories(), entries: db.prepare('SELECT id FROM tc_answers ORDER BY id').all().map(row => getAnswer(row.id)),
    }

    const date = new Date().toISOString().slice(0,10)
    const result = transaction(() => {
      switch (action) {
        case 'adminSave': {
          const before = getAnswer(String(input.entry?.id ?? ''))
          writeAnswer(input.entry, date)
          putOverride.run(input.entry.id)
          stamp.run(actor, 'save', input.entry.id, JSON.stringify({ before, after: getAnswer(input.entry.id) }), Date.now())
          break
        }
        case 'adminDisable': {
          const before = getAnswer(String(input.id))
          check(before, 'Answer unavailable.')
          db.prepare('UPDATE tc_answers SET enabled=0 WHERE id=?').run(before.id)
          putOverride.run(before.id)
          stamp.run(actor, 'disable', before.id, JSON.stringify(before), Date.now())
          break
        }
        case 'adminMerge': {
          const keep = getAnswer(String(input.keep)), remove = getAnswer(String(input.remove))
          check(keep?.enabled && remove?.enabled && keep.id !== remove.id, 'Choose two distinct enabled answers.')
          check(keep.verified && remove.verified && keep.scope === remove.scope, 'Both answers must be verified and have the same geographic scope.')
          writeAnswer({
            ...keep, source: [...new Set([keep.source, remove.source])].join(' | '),
            categories: [...new Set([...keep.categories, ...remove.categories])],
            aliases: [...new Set([...keep.aliases, remove.name, ...remove.aliases])],
            hints: [...keep.hints, ...remove.hints],
          }, date)
          db.prepare('UPDATE tc_answers SET enabled=0 WHERE id=?').run(remove.id)
          putOverride.run(keep.id)
          putOverride.run(remove.id)
          stamp.run(actor, 'merge', keep.id, JSON.stringify({ keep, remove }), Date.now())
          break
        }
        case 'adminCategories': {
          check(Array.isArray(input.categories) && input.categories.length <= 60 &&
            input.categories.filter(c => c?.enabled === true).length >= 1 &&
            input.categories.filter(c => c?.enabled === true).length <= 30, 'Enable between 1 and 30 categories.')
          const previous = categories()
          const ids = new Set()
          for (const [index, cat] of input.categories.entries()) {
            check(cat && /^[a-z][a-z0-9-]{0,29}$/.test(cat.id) && !ids.has(cat.id) &&
               typeof cat.label === 'string' && cat.label.trim() && cat.label.length <= 70 &&
               typeof cat.policy === 'string' && cat.policy.trim() && cat.policy.length <= 500 &&
               typeof cat.enabled === 'boolean', 'Invalid category.')
            ids.add(cat.id)
            categoryUpsert.run(cat.id, cat.label.trim(), cat.policy.trim(), index, Number(cat.enabled))
          }
          for (const cat of previous) if (!ids.has(cat.id)) categoryUpsert.run(cat.id,cat.label,cat.policy,cat.ordinal,0)
          stamp.run(actor, 'categories', 'categories', JSON.stringify({ before: previous, after: categories() }), Date.now())
          break
        }
        case 'adminReview': {
          check(['reviewed','dismissed','open'].includes(input.state), 'Invalid review state.')
          const result = db.prepare('UPDATE tc_rejections SET state=? WHERE category=? AND normalized=?')
            .run(input.state,String(input.category),String(input.normalized))
          check(result.changes, 'Submission unavailable.')
          stamp.run(actor, 'review', String(input.category), JSON.stringify({ word: input.normalized, state: input.state }), Date.now())
          break
        }
        case 'adminImport': {
          check(Array.isArray(input.entries) && input.entries.length > 0 && input.entries.length <= 500, 'Import 1–500 answer records at a time.')
          const changes = []
          for (const entry of input.entries) {
            const before = getAnswer(String(entry?.id ?? ''))
            writeAnswer(entry,date)
            putOverride.run(entry.id)
            changes.push({ id: entry.id, before, after: getAnswer(entry.id) })
          }
          stamp.run(actor, 'import', String(changes.length), JSON.stringify(changes), Date.now())
          break
        }
        default: fail(404, 'Unknown admin action.')
      }
      if (action !== 'adminReview') rebuildWordClues()
      return { ok: true }
    })
    return result
  }

  return {
    db, seed, updateSeed, hasSeed: () => Boolean(hasSeed.get()), categories, coverage, validate, getExamples, review, manage, getAnswer,
    clues: (category, letter, worldwide) => [
      ...clues.all(category, letter, Number(worldwide)),
      ...wordClues.all(category, letter, worldwide ? 'world' : 'uk'),
    ],
  }
}

function oneEdit(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false
  if (a.length < b.length) return oneEdit(b, a)
  let i = 0
  while (a[i] === b[i]) i++
  if (a.length > b.length) return a.slice(i + 1) === b.slice(i)
  return a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
}

export function readSeed() {
  return JSON.parse(gunzipSync(readFileSync(new URL('./bank-data/answers.json.gz', import.meta.url))))
}

export function seedFromFile(bank) {
  if (!bank.hasSeed()) bank.seed(readSeed())
}
