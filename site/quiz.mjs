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

function standings(room) {
  const sorted = [...room.players.values()].sort((a,b) => b.score - a.score)
  let rank = 0
  return sorted.map((p,i) => {
    if (!i || sorted[i-1].score !== p.score) rank = i+1
    return {name:p.name, score:p.score, rank, movement:(p.before ?? rank)-rank, gained:p.gained ?? 0,
      ...(p.previousOrder===undefined ? {} : {previousOrder:p.previousOrder})}
  })
}

function startQuestion(room,now) {
  // A shared lead-in gives polling clients time to receive the same start time.
  room.phase='question'
  room.starts=now+2000
  room.until=room.starts+room.duration
  for (const p of room.players.values()) {
    p.choice=null
    p.elapsed=null
    p.gained=0
    p.before=undefined
    p.previousOrder=undefined
  }
}

function reveal(room,now) {
  const previous=new Map(standings(room).map((p,i)=>[p.name,{rank:p.rank,order:i}]))
  for (const p of room.players.values()) {
    p.before=previous.get(p.name).rank
    p.previousOrder=previous.get(p.name).order
    p.gained=p.choice===room.questions[room.index].correct
      ? 500 + Math.round(500*(1-p.elapsed/room.duration)) : 0
    p.score+=p.gained
  }
  room.phase='reveal'
  room.until=now+8000
}

function next(room,now,play) {
  if (room.index+1===room.questions.length) {
    room.phase='finished'
    play('quiz',room.code,room.match,true)
    room.until=null
  } else {
    room.index++
    startQuestion(room,now)
  }
}

export function quiz({ action, code, token, questions, name, index, choice, expected, display, seconds=30 }, play=()=>{}) {
  const now=Date.now()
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
    requireValid([15,30,45,60].includes(seconds))
    do { code = String(randomInt(100000, 1000000)) } while (rooms.has(code))
    const host = randomUUID()
    const players = new Map()
    if (name !== undefined) {
      requireValid(validText(name,24), 'Enter a host nickname of up to 24 characters.')
      players.set(host, {name:name.trim(),score:0,choice:null})
    }
    rooms.set(code, { code, match: randomUUID(), host, questions, players, duration:seconds*1000, index: 0, phase: 'lobby', expires: Date.now() + lifetime })
    return { code, token: host }
  }
  const room = rooms.get(code)
  requireValid(room && room.expires > Date.now(), 'Room unavailable. Check the code or ask the host.')
  if (room.phase==='question' && now>=room.until) reveal(room,now)
  if (room.phase==='reveal' && room.until && now>=room.until) next(room,now,play)
  const { players, phase } = room
  const host = token === room.host
  const player = players.get(token)
  if (action === 'resume') {
    requireValid(host || player, 'Session expired.')
    return {phase, index:room.index, total:room.questions.length, name:player?.name}
  }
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
    requireValid(player && phase === 'question' && now>=room.starts && index === room.index && player.choice === null &&
      Number.isInteger(choice) && choice >= 0 && choice < q.answers.length, 'Answer already locked or voting closed.')
    player.choice = choice
    player.elapsed = now-room.starts
    if ([...players.values()].every(p=>p.choice!==null)) reveal(room,now)
  } else if (action === 'pause') {
    requireValid(host && phase==='reveal' && index===room.index && room.until)
    room.until=null
  } else if (action === 'advance') {
    requireValid(host && expected===phase && index===room.index && phase!=='finished' && players.size)
    if (phase==='lobby') { startQuestion(room,now); play('quiz',code,room.match) }
    else if (phase==='reveal') next(room,now,play)
    else {
      requireValid(now>=room.starts && (!player || player.choice!==null), 'Pick your answer before revealing.')
      reveal(room,now)
    }
  } else requireValid(action === 'state')
  requireValid(host || player || !token, 'Session expired.')
  if (host) room.expires = Date.now() + lifetime
  const roster = [...players.values()]
  return {
    phase, index: room.index, total: room.questions.length,
    serverTime:now, starts:room.starts, until:room.until, duration:room.duration,
    players: standings(room),
    answered: roster.filter(p => p.choice !== null).length,
    name: player?.name, choice: player?.choice,
    ...(phase === 'question' || phase === 'reveal' ? { prompt: q.prompt, answers: q.answers, picture: q.picture } : {}),
    ...(phase === 'reveal' ? { correct: q.correct } : {})
  }
}
