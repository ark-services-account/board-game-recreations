import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import { normalize } from './catalog.mjs'
import { fail } from './store.mjs'

const lifetime = 3 * 3600_000
const codeChars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const levels = ['easy', 'medium', 'hard']
const standardTime = { easy: 420, medium: 300, hard: 180 }
const number = (value, min, max) => Number.isInteger(value) && value >= min && value <= max
const require = (condition, message, status = 400) => { if (!condition) fail(status, message) }

export function createGameService(bank, {
  clock = Date.now, pick = randomInt, schedule = setTimeout, cancel = clearTimeout, record = () => {}, play = () => {},
} = {}) {
  const rooms = new Map()
  const seats = new Map()

  function settings(input) {
    const difficulty = input.difficulty ?? 'medium'
    const rounds = input.rounds ?? 5
    const duration = input.duration ?? standardTime[difficulty]
    const hintPenalty = input.hintPenalty ?? 0
    require(levels.includes(difficulty) && number(rounds,1,26) && number(duration,60,1200) &&
      number(hintPenalty,0,10), 'Choose 1–26 rounds, 60–1200 seconds and a valid difficulty.')
    return { rounds, duration, hintPenalty, difficulty, worldwide: input.worldwide === true, classic: input.classic === true }
  }

  function findSeat(input, account) {
    const code = typeof input.code === 'string' ? input.code.trim().toUpperCase() : ''
    const room = rooms.get(code)
    require(room && room.expires > clock(), 'This room is unavailable or has expired.', 404)
    let player = typeof input.token === 'string' && seats.get(input.token)
    if (player?.room !== room || (player.account && player.account !== account?.name)) player = null
    if (!player && account) player = [...room.players.values()].find(p => p.account === account.name)
    return { room, player }
  }

  function addPlayer(room, input, account, now) {
    require(room.players.size < 12, 'This room is full.', 409)
    const name = typeof input.name === 'string' ? input.name.normalize('NFC').trim() : ''
    require(name.length >= 2 && name.length <= 24 && !/[\p{C}\p{Zl}\p{Zp}]/u.test(name), 'Enter a display name of 2–24 characters.')
    require(![...room.players.values()].some(p => p.name.toLowerCase() === name.toLowerCase()), 'That display name is already taken.', 409)
    const player = {
      id: randomUUID(), token: randomBytes(32).toString('base64url'), room, name,
      account: account?.name, avatar: account?.avatar ?? { preset: number(input.avatar,0,19) ? input.avatar : 0 },
      seen: now, ready: room.solo, score: 0, totals: { correct: 0, unique: 0, duplicate: 0, rejected: 0, hints: 0, completed: 0 },
    }
    room.players.set(player.id, player)
    seats.set(player.token, player)
    return player
  }

  function standings(room) {
    const sorted = [...room.players.values()].sort((a,b) => b.score - a.score)
    let rank = 1
    return sorted.map((player,index) => {
      if (index && player.score !== sorted[index-1].score) rank = index+1
      return { id: player.id, name: player.name, avatar: player.avatar, score: player.score, rank,
        totals: player.totals, rounds: room.history.map(r => r.scores[player.id].score) }
    })
  }

  function chooseLetter(room, matrix) {
    let options = matrix.filter(row => !room.used.has(row.letter))
    if (!options.length) { room.used.clear(); options = matrix }
    options.sort((a,b) => a.difficulty - b.difficulty || a.letter.localeCompare(b.letter))
    const weighted = options.map((row,i) => {
      const depth = options.length === 1 ? 0 : i / (options.length - 1)
      const counts = Object.values(row.byCategory).map(category => category.total)
      const variety = counts.reduce((sum, count) => sum + Math.min(count,6),0)
      const bottlenecks = counts.filter(count => count === 1).length
      const difficulty = room.settings.difficulty
      const bias = difficulty === 'easy' ? 1 + 6 * (1-depth)**2 : difficulty === 'hard' ? 1 + 5 * depth**2 : 2
      return { letter: row.letter, weight: Math.max(1, Math.round(bias * variety / row.total * 10 / (1 + bottlenecks * 0.4))) }
    })
    let ticket = pick(weighted.reduce((sum,row) => sum + row.weight,0))
    const choice = weighted.find(row => (ticket -= row.weight) < 0).letter
    room.used.add(choice)
    return choice
  }

  function openRound(room, now) {
    const matrix = bank.coverage(room.settings.worldwide,room.categories).filter(row => row.eligible)
    require(matrix.length, 'No letter covers this game’s categories. Ask a Game Room administrator to check coverage.', 409)
    room.phase = 'round'
    room.letter = chooseLetter(room, matrix)
    room.round = room.history.length + 1
    room.starts = now + 2500
    room.deadline = room.starts + room.settings.duration * 1000
    for (const player of room.players.values()) {
      player.answers = new Map()
      player.hints = []
      player.locked = false
      player.attempts = new Map()
      player.recent = []
    }
    function onTimer() {
      const left = room.deadline - clock()
      if (room.phase !== 'round') return
      if (left > 0) { room.timer = schedule(onTimer,left); room.timer?.unref?.(); return }
      reveal(room)
    }
    room.timer = schedule(onTimer, room.deadline - now)
    room.timer?.unref?.()
  }

  function resolveAnswers(player) {
    const used = new Set()
    return new Map([...player.answers].map(([category, answer]) => {
      if (!answer.verdict.id) return [category, { text: answer.text, ...answer.verdict }]
      if (used.has(answer.verdict.id)) return [category, {
        text: answer.text, status: 'invalid', reason: 'Already used in another category',
      }]
      used.add(answer.verdict.id)
      return [category, { text: answer.text, ...answer.verdict }]
    }))
  }

  function reveal(room) {
    cancel(room.timer)
    const answers = new Map([...room.players].map(([id,p]) => [id, resolveAnswers(p)]))
    const scores = Object.fromEntries([...room.players].map(([id,p]) => [id, {
      score: 0, correct: 0, unique: 0, duplicate: 0, rejected: 0, hints: p.hints.length, completed: 0,
    }]))
    const breakdown = room.categories.map(category => {
      const used = new Map()
      for (const map of answers.values()) {
        const identity = map.get(category.id)?.id
        if (identity) used.set(identity, (used.get(identity) || 0) + 1)
      }
      const results = [...answers].map(([player, map]) => {
        const verdict = map.get(category.id) ?? { text: '', status: 'blank', reason: 'Unanswered' }
        const result = scores[player]
        const status = verdict.id ? (used.get(verdict.id) > 1 ? 'duplicate' : 'unique') : verdict.status
        const points = status === 'unique' ? 10 : status === 'duplicate' ? 5 : 0
        if (verdict.text) result.completed++
        if (points) { result.correct++; result[status]++; result.score += points }
        else if (verdict.text) {
          result.rejected++
          if (['unverified','typo'].includes(status)) bank.review(category.id,verdict.text)
        }
        return { player, status, points, text: verdict.text, reason: verdict.reason, suggestion: verdict.suggestion }
      })
      const examples = results.some(item => item.status === 'blank') ?
        bank.getExamples(category.id,room.letter,room.settings.worldwide) : []
      return { category, results, examples }
    })
    for (const [id, player] of room.players) {
      const stat = scores[id]
      stat.penalty = Math.min(stat.score,stat.hints * room.settings.hintPenalty)
      stat.score -= stat.penalty
      player.score += stat.score
      for (const key of Object.keys(player.totals)) player.totals[key] += stat[key]
    }
    room.history.push({ round: room.round, letter: room.letter, scores, breakdown })
    room.phase = room.round === room.settings.rounds ? 'finished' : 'reveal'
    if (room.phase === 'finished') play('categories',room.code,room.match,true)
    if (room.phase === 'finished' && !room.solo) saveMatch(room,'finished')
  }

  function saveMatch(room,status) {
    const winners = status === 'finished' ? standings(room).filter(p => p.rank === 1) : []
    for (const p of room.players.values()) {
      if (p.account) record(p.account,'categories',room.code,status,winners.map(w => w.name).join(', '),
        room.match,p.id,winners.some(w => w.id === p.id))
    }
  }

  function snapshot(room, player, now) {
    const data = {
      code: room.code, id: player.id, host: room.host === player.id, solo: room.solo,
      phase: room.phase, round: room.round, sequence: ++room.sequence, now, starts: room.starts, deadline: room.deadline,
      settings: room.settings, categories: room.categories, standings: standings(room),
      players: [...room.players.values()].map(p => ({
        id: p.id, ready: p.ready, connected: now - p.seen < 12000, locked: p.locked || false,
        completed: [...(p.answers?.values() ?? [])].filter(a => a.verdict.status !== 'blank').length,
      })),
    }
    if (room.phase === 'round' && now >= room.starts) {
      data.letter = room.letter
      data.hintsLeft = 2 - player.hints.length
      data.hints = player.hints.map(({ category, clue }) => ({ category, clue }))
      data.answers = Object.fromEntries([...resolveAnswers(player)].map(([key,{id,status,text,reason,suggestion}]) =>
        [key,{ text, status, reason, suggestion }]))
    }
    return data
  }

  function prune(now = clock()) {
    for (const [code, room] of rooms) {
      if (room.expires > now) continue
      if (['round','reveal'].includes(room.phase) && !room.solo) saveMatch(room,'expired')
      cancel(room.timer)
      for (const player of room.players.values()) seats.delete(player.token)
      rooms.delete(code)
    }
  }

  function start(room, now) {
    room.categories = bank.categories().filter(category => category.enabled)
    openRound(room,now)
    play('categories',room.code,room.match)
    if (!room.solo) saveMatch(room,'playing')
  }

  function act(input, account) {
    const now = clock()
    const { action } = input
    if (action === 'config') return { categories: bank.categories().filter(c => c.enabled), account: account?.name ?? null, avatar: account?.avatar }
    if (action === 'create') {
      prune(now)
      require(rooms.size < 250, 'All rooms are busy. Try again shortly.', 503)
      let code
      do { code = [...Array(7)].map(() => codeChars[pick(codeChars.length)]).join('') } while (rooms.has(code))
      const room = { code, match: randomUUID(), settings: settings(input), phase: 'lobby',
        solo: input.solo === true, expires: now + lifetime, players: new Map(), history: [], used: new Set(),
        categories: bank.categories().filter(c => c.enabled), reported: new Set(), round: 0, sequence: 0 }
      const player = addPlayer(room,input,account,now)
      room.host = player.id
      if (room.solo) {
        try { start(room,now) } catch (error) { seats.delete(player.token); throw error }
      }
      rooms.set(code,room)
      return { ...snapshot(room,player,now), token: player.token }
    }

    let { room, player } = findSeat(input, account)
    if (action === 'join') {
      if (!player) {
        require(room.phase === 'lobby' && !room.solo, 'This game has already started.', 409)
        player = addPlayer(room,input,account,now)
      }
    }
    require(player, 'Join this room to continue.', 403)
    player.seen = now
    if (room.host === player.id) room.expires = now + lifetime
    if (room.phase === 'round' && now >= room.deadline) reveal(room)

    if (action === 'join') return { ...snapshot(room,player,now), token: player.token }
    if (action === 'state') return snapshot(room,player,now)
    if (action === 'ready') {
      require(room.phase === 'lobby', 'The game has already started.', 409)
      player.ready = input.ready === true
    } else if (action === 'settings') {
      require(room.phase === 'lobby' && room.host === player.id, 'Only the host can change lobby settings.', 403)
      room.settings = settings(input)
      for (const p of room.players.values()) p.ready = false
    } else if (action === 'start') {
      require(room.host === player.id && room.phase === 'lobby', 'Only the host can start a game in the lobby.', 403)
      require(room.players.size >= 2 && [...room.players.values()].every(p => p.ready && now-p.seen < 12000),
        'At least two players must be online and everyone must be ready.', 409)
      start(room,now)
    } else if (action === 'leave') {
      require(room.phase === 'lobby', 'Games in progress keep your seat open.', 409)
      seats.delete(player.token)
      room.players.delete(player.id)
      if (!room.players.size) rooms.delete(room.code)
      else if (room.host === player.id) room.host = room.players.keys().next().value
      return { ok: true }
    } else if (action === 'remove') {
      require(room.host === player.id && room.phase === 'lobby', 'Only the host can remove lobby players.', 403)
      const target = typeof input.player === 'string' && room.players.get(input.player)
      require(target && target.id !== player.id, 'Choose another player.')
      seats.delete(target.token)
      room.players.delete(target.id)
    } else if (action === 'next') {
      require(room.host === player.id && room.phase === 'reveal' && room.round === input.round,
        'Only the host can start the next round after the reveal.', 409)
      openRound(room,now)
    } else if (action === 'results' || action === 'report') {
      const result = number(input.round,1,room.history.length) && room.history[input.round-1]
      require(result, 'Answers are available after the round ends.', 409)
      if (action === 'results') return result
      const row = result.breakdown.find(r => r.category.id === input.category)
      const rejected = row?.results.find(r => r.player === player.id)
      require(['unverified','typo'].includes(rejected?.status), 'Only your unverified answers can be reported.')
      const key = player.id + '/' + input.round + '/' + input.category
      if (!room.reported.has(key)) {
        bank.review(input.category,rejected.text,true)
        room.reported.add(key)
      }
      return { ok: true }
    } else if (['answer','hint','finish'].includes(action)) {
      require(input.round === room.round, 'This round has ended.', 409)
      if (action === 'hint') {
        const prior = player.hints?.find(h => h.request === input.request && h.category === input.category)
        if (prior) return snapshot(room,player,now)
      }
      require(room.phase === 'round' && now >= room.starts && !player.locked,
        'Answers can only change during your active round.', 409)
      const category = room.categories.find(c => c.id === input.category)
      if (action === 'answer') {
        require(category, 'Unknown category.')
        require(typeof input.text === 'string' && input.text.length <= 100 &&
          !/[\p{C}\p{Zl}\p{Zp}]/u.test(input.text), 'Enter a single answer of up to 100 characters.')
        const text = input.text.trim()
        const normalized = normalize(text,category.id)
        const prior = player.answers.get(category.id)
        if (prior?.text === text) return snapshot(room,player,now)
        if (normalized && normalized[0]?.toUpperCase() === room.letter) {
          const tested = player.attempts.get(category.id) ?? new Set()
          if (!tested.has(normalized)) {
            player.recent = player.recent.filter(time => now-time < 5000)
            require(tested.size < 24 && player.recent.length < 40, 'Too many guesses. Try another category or wait a moment.', 429)
            tested.add(normalized)
            player.attempts.set(category.id,tested)
            player.recent.push(now)
          }
        }
        const verdict = bank.validate(category.id,text,room.letter,room.settings.worldwide)
        if (verdict.status === 'blank') player.answers.delete(category.id)
        else player.answers.set(category.id,{ text, verdict })
        if (room.settings.classic && player.answers.size === room.categories.length &&
          [...resolveAnswers(player).values()].every(a => a.status === 'valid')) reveal(room)
      } else if (action === 'hint') {
        require(category, 'Unknown category.')
        require(!player.answers.has(category.id), 'Clear the answer before asking for a clue.', 409)
        require(typeof input.request === 'string' && /^[a-z0-9-]{16,50}$/i.test(input.request), 'Invalid hint request.')
        require(player.hints.length < 2, 'You have used both hints.', 409)
        const used = new Set(player.hints.map(h => h.id))
        const available = bank.clues(category.id,room.letter,room.settings.worldwide).filter(h => !used.has(h.id))
        const authored = available.filter(h => !h.wordClue)
        const pool = authored.length ? authored : available
        const exact = pool.filter(h => h.level === room.settings.difficulty)
        const choices = exact.length ? exact : pool
        require(choices.length, 'There is no unused clue for this category and letter. Your hint was saved.', 409)
        player.hints.push({ ...choices[pick(choices.length)], category: category.id, request: input.request })
      } else {
        player.locked = true
        if (room.solo || [...room.players.values()].every(p => p.locked)) reveal(room)
      }
    } else fail(404,'Unknown game action.')
    return snapshot(room,player,now)
  }

  return { act, prune, get bankBusy() { return [...rooms.values()].some(r => r.phase === 'round') } }
}
