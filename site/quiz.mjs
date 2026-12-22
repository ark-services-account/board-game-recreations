import { randomInt, randomUUID } from 'node:crypto'

const rooms = new Map()
const displays = new Map()
const lifetime = 3 * 60 * 60 * 1000
setInterval(() => {
  for (const [id, tv] of displays) if (tv.seen < Date.now()-30000) displays.delete(id)
  for (const [code, room] of rooms) if (room.expires < Date.now()) rooms.delete(code)
}, 60000).unref()

function requireValid(ok, message = 'Invalid quiz request.') {
  if (!ok) throw Object.assign(new Error(message), { status: 400 })
}

function validText(value, length) {
  return typeof value === 'string' && value.trim() && value.length <= length
}

export function quiz({ action, code, token, questions, name, index, choice, expected, display }) {
  if (action === 'display' || action === 'send') {
    requireValid(typeof display === 'string' && /^[a-f0-9-]{36}$/.test(display))
    const tv = displays.get(display)
    if (action === 'display') {
      requireValid(tv || displays.size < 1000, 'Too many displays.')
      displays.set(display, {seen:Date.now()})
      return tv?.room && rooms.get(tv.code) === tv.room ? {code:tv.code} : {}
    }
    requireValid(rooms.has(code) && rooms.get(code).host === token)
    requireValid(tv && tv.seen > Date.now()-6000, 'Open the paired TV page at /tv and try again.')
    displays.set(display, {seen:tv.seen, code, room:rooms.get(code)})
    return {}
  }
  if (action === 'create') {
    requireValid(rooms.size < 500, 'All rooms are busy. Try again later.')
    requireValid(Array.isArray(questions) && questions.length && questions.length <= 960 &&
      questions.every(q => validText(q?.prompt, 500) && Array.isArray(q.answers) &&
        (q.picture === undefined || (typeof q.picture === 'string' && /^P0(0[1-9]|[1-5][0-9]|60)$/.test(q.picture))) &&
        q.answers.length >= 2 && q.answers.length <= 4 && q.answers.every(a => validText(a, 250)) &&
        Number.isInteger(q.correct) && q.correct >= 0 && q.correct < q.answers.length),
      'Use up to 960 questions, 500 characters per question and 250 per answer.')
    do { code = String(randomInt(100000, 1000000)) } while (rooms.has(code))
    const host = randomUUID()
    const players = new Map()
    if (name !== undefined) {
      requireValid(validText(name,24), 'Enter a host nickname of up to 24 characters.')
      players.set(host, {name:name.trim(),score:0,choice:null})
    }
    rooms.set(code, { host, questions, players, index: 0, phase: 'lobby', expires: Date.now() + lifetime })
    return { code, token: host }
  }
  const room = rooms.get(code)
  requireValid(room && room.expires > Date.now(), 'Room unavailable. Check the code or ask the host.')
  const { players, phase } = room
  const host = token === room.host
  const player = players.get(token)
  if (action === 'join') {
    requireValid(phase === 'lobby', 'This quiz has already started.')
    requireValid(players.size < 100, 'Room full.')
    requireValid(validText(name, 24), 'Enter a nickname of up to 24 characters.')
    name = name.trim()
    requireValid(![...players.values()].some(p => p.name.toLowerCase() === name.toLowerCase()), 'Nickname taken. Try another.')
    token = randomUUID()
    players.set(token, { name, score: 0, choice: null })
    return { code, token }
  }
  if (action === 'close') {
    requireValid(host)
    rooms.delete(code)
    return {}
  }
  const q = room.questions[room.index]
  if (action === 'answer') {
    requireValid(player && phase === 'question' && index === room.index && player.choice === null &&
      Number.isInteger(choice) && choice >= 0 && choice < q.answers.length, 'Answer already locked or voting closed.')
    player.choice = choice
  } else if (action === 'advance') {
    requireValid(host && expected === phase && index === room.index && phase !== 'finished' && players.size)
    if (phase === 'question') {
      requireValid(!player || player.choice !== null, 'Pick your answer before revealing.')
      for (const p of players.values()) if (p.choice === q.correct) p.score++
      room.phase = 'reveal'
    } else {
      if (phase === 'reveal') room.index++
      room.phase = room.index === room.questions.length ? 'finished' : 'question'
      for (const p of players.values()) p.choice = null
    }
    return {}
  } else requireValid(action === 'state')
  requireValid(host || player || !token, 'Session expired.')
  if (host) room.expires = Date.now() + lifetime
  const roster = [...players.values()]
  return {
    phase, index: room.index, total: room.questions.length,
    players: roster.map(({ name, score }) => ({ name, score })).sort((a,b) => b.score - a.score),
    answered: roster.filter(p => p.choice !== null).length,
    name: player?.name, choice: player?.choice,
    ...(phase === 'question' || phase === 'reveal' ? { prompt: q.prompt, answers: q.answers, picture: q.picture } : {}),
    ...(phase === 'reveal' ? { correct: q.correct } : {})
  }
}
