import { circuitRoutes, completed, inFront, closing, doubles } from './circuit.mjs'
import { funds, boost, descriptions, openBook, payout, stakes, races } from './book.mjs'
import config from './config.json' with { type: 'json' }
import { advance, laneRoutes } from './course.mjs'
import board from './board.json' with { type: 'json' }
import horses from './horses.json' with { type: 'json' }
import tactics from './tactics.json' with { type: 'json' }

export const horse = Object.fromEntries(horses.map((h) => [h.id, h]))
export const card = Object.fromEntries(tactics.map((t) => [t.id, t]))
export function check(ok, message = 'That action is unavailable.') {
  if (!ok) throw Object.assign(Error(message), { rule: true })
}

// Every transition is a function of the snapshot and a dated event. The server
// records each die result as well as the match seed for deterministic replay.
function shuffle(g, values) {
  const a = values.slice()
  for (let i = a.length - 1; i > 0; i--) {
    let x = (g.rng = (g.rng + 0x6d2b79f5) >>> 0)
    x = Math.imul(x ^ (x >>> 15), x | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    const j = Math.floor((((x ^ (x >>> 14)) >>> 0) / 4294967296) * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function lobby(code, solo = false) {
  return {
    code,
    solo,
    phase: 'LOBBY',
    revision: 0,
    decision: 0,
    match: 0,
    host: 0,
    heats: solo ? 2 : 4,
    heat: 0,
    round: 0,
    players: [],
    runners: [],
    results: [],
    finish: [],
    last: [],
    discard: [],
    deadline: null,
  }
}
function deal(g) {
  if (g.meeting && g.heat === 0) {
    g.programme = shuffle(
      g,
      races.map((_, i) => i),
    ).slice(0, g.heats)
    g.automaticPlans = Array.from({ length: g.solo ? 5 : 0 }, () => shuffle(g, [1, 2, 3, 4, 5, 6]))
  }
  const stable = shuffle(
    g,
    horses.map((h) => h.id),
  )
  const deck = shuffle(
    g,
    g.cash
      ? Object.keys(descriptions).flatMap((id) => Array(4).fill(id))
      : tactics.flatMap((t) => Array(t.copies).fill(t.id)),
  )
  Object.assign(g, {
    phase: 'HORSE_SELECTION',
    heat: g.heat + 1,
    round: 0,
    runners: [],
    finish: [],
    last: [],
    discard: [],
    deadline: null,
  })
  if (g.cash) {
    g.turn = null
    g.first = null
    for (const p of g.players) delete p.bet
  }
  for (const p of g.players)
    Object.assign(p, {
      candidates: stable.splice(0, 2),
      pick: null,
      forecast: null,
      choice: null,
      hand: deck.splice(0, config.hand_size),
      bonuses: [],
    })
}
function field(g) {
  const ids = g.players.map((p) => p.pick)
  const extras = shuffle(
    g,
    horses.map((h) => h.id).filter((id) => !ids.includes(id)),
  )
  while (
    ids.length <
    (g.meeting && !g.solo ? g.players.length : g.cash ? board.track.lanes : config.minimum_runners)
  )
    ids.push(extras.pop())
  g.tie = shuffle(g, ids)
  g.runners = ids.map((id, i) => ({
    id,
    bot: i >= g.players.length,
    pos: 0,
    stamina: config.stamina_max,
    used: false,
  }))
  if (g.meeting) {
    const lanes = shuffle(g, [1, 2, 3, 4, 5, 6])
    for (const [i, r] of g.runners.entries()) {
      r.lane = lanes[i]
      if (g.lanes) r.draw = r.lane
      r.grade = (g.players[i]?.plan ?? g.automaticPlans[i - g.players.length])[g.heat - 1]
    }
  }
  if (g.cash) openBook(g)
  g.phase = 'FORECAST'
}
function bet(g, p, a, now) {
  check(p.bet === undefined, 'Your slip is already sealed.')
  if (a.stake === 0) {
    check(a.target == null, 'Pass without a runner.')
    p.bet = null
  } else {
    check(Number.isInteger(a.target) && g.runners[a.target], 'Choose a runner.')
    check(
      (g.meeting ? Number.isSafeInteger(a.stake) && a.stake > 0 : stakes.includes(a.stake)) &&
        a.stake <= p.score,
      'Choose an affordable stake.',
    )
    p.bet = { runner: a.target, stake: a.stake }
  }
  if (g.players.every((player) => player.bet !== undefined)) nextTurn(g, now)
}
function nextTurn(g, now) {
  const n = g.runners.length
  let seat = g.round === 0 ? g.first : (g.turn + 1) % n
  while (g.finish.includes(seat)) seat = (seat + 1) % n
  g.turn = seat
  g.round++
  g.phase = 'ROUND_COMMIT'
  g.deadline = now + (g.runners[seat].bot ? 250 : 30000)
}
function roll(g, i, a, now, automatic = false) {
  const r = g.runners[i],
    p = g.players[i]
  check(i === g.turn && r && !g.finish.includes(i), 'Wait for your turn to roll.')
  const { die, tacticId = null, target = null } = a
  check(Number.isInteger(die) && die >= 1 && die <= 6, 'Invalid die.')
  check(tacticId === null || p?.hand.includes(tacticId), 'That card is not in your hand.')
  const effect = card[tacticId]?.effect
  const notes = []
  if (card[tacticId]?.type === 'rival') {
    check(
      Number.isInteger(target) && g.runners[target] && target !== i && !g.finish.includes(target),
      'Choose an unfinished rival.',
    )
    const victim = g.runners[target]
    if (effect === 'slow_1') victim.slow++
    else victim.traffic++
    notes.push(card[tacticId].name + ' → #' + (target + 1))
  } else check(target === null, 'This roll takes no target.')
  if (tacticId) {
    p.hand.splice(p.hand.indexOf(tacticId), 1)
    g.discard.push(tacticId)
  }
  let move = die
  if (effect === 'shield') {
    if (r.slow || r.traffic) notes.push('Penalties cleared')
    else {
      move++
      notes.push('Clear Run +1')
    }
  } else {
    const loss = r.slow + (die >= 4 ? 2 * r.traffic : 0)
    move -= loss
    if (loss) notes.push('Penalty −' + loss)
    else if (r.traffic) notes.push('Traffic missed')
  }
  r.slow = r.traffic = 0
  const bonus = !g.circuit && advance(board, horse[r.id], r, { move: 0 }, null, null).bonus
  if (bonus) {
    move += boost(r.grade)
    r.used = true
    notes.push(bonus + ' +' + boost(r.grade))
  }
  if (['advance_1', 'late_advance', 'hold_advance'].includes(effect)) {
    const extra =
      effect === 'advance_1'
        ? 1
        : effect === 'hold_advance'
          ? die <= 2
            ? 2
            : 0
          : (g.circuit ? closing(r) : r.pos >= 12)
            ? 2
            : 0
    move += extra
    notes.push(card[tacticId].name + (extra ? ' +' + extra : ' missed'))
  }
  const from = r.pos
  if (g.lanes) {
    const steps = Math.max(0, move)
    g.last = [{ i, from, steps, move: 0, die, tacticId, target, notes, timeout: automatic && !r.bot }]
    const routes = optionsForRoll(g)
    if (!automatic && routes.length > 1) {
      g.phase = 'ROUND_ROUTE'
      g.deadline = now + 30000
      return
    }
    return moveAlong(g, routes[0], now)
  }
  r.pos = Math.min(board.sectors, r.pos + Math.max(0, move))
  if (r.pos === board.sectors) g.finish.push(i)
  g.last = [{ i, from, move: r.pos - from, die, tacticId, target, notes, timeout: automatic && !r.bot }]
  r.lastRoll = g.last[0]
  g.phase = 'ROUND_RESOLVE'
  g.deadline = now + (r.bot ? 1150 : 1700)
}
function optionsForRoll(g) {
  const m = g.last[0]
  if (g.circuit) return circuitRoutes(g.runners, g.turn, m.die, m.steps)
  return laneRoutes(board, g.runners, g.turn, m.die, m.steps)
}
function moveAlong(g, route, now) {
  const i = g.turn,
    r = g.runners[i],
    m = g.last[0]
  const planned = g.phase === 'ROUND_ROUTE'
  m.path = route.path
  m.planned = planned
  m.move = g.circuit
    ? route.path.slice(1).filter((v, k) => v.lane === route.path[k].lane).length
    : route.pos - r.pos
  if (route.bonus) m.notes.push(doubles[route.bonus].name + ' ×2')
  const blocker = g.circuit
    ? inFront(g.runners, i)
    : g.runners.findIndex(
        (other) => other.pos === r.pos + 1 && other.lane === r.lane && other.pos < board.sectors,
      )
  if (blocker >= 0) m.notes.push('Blocked by #' + (blocker + 1))
  if (r.lane !== route.lane) m.notes.push('Lane ' + r.lane + ' → ' + route.lane)
  if (route.stuck) m.notes.push('Boxed in')
  if (route.blocks >= 0) m.notes.push('Blocks #' + (route.blocks + 1))
  r.pos = route.pos
  r.lane = route.lane
  r.lastRoll = m
  if (g.circuit ? completed(r) : r.pos === board.sectors) g.finish.push(i)
  g.phase = 'ROUND_RESOLVE'
  g.deadline = now + (r.bot ? 1150 : planned ? 1250 : 1700)
}
function choosing(g, now) {
  g.phase = 'ROUND_COMMIT'
  g.round++
  g.deadline = now + config.round_seconds * 1000
  if (g.players.every((_, i) => g.finish.includes(i))) resolve(g, now)
}
export function botPace(r) {
  return r.stamina >= 2 && r.pos >= 12 ? 'surge' : r.stamina >= 1 ? 'cruise' : 'hold'
}
function commit(g, i, a, now) {
  const p = g.players[i],
    r = g.runners[i]
  check(!g.finish.includes(i), 'Your horse has already finished.')
  check(!p.choice, 'Your pace is already locked.')
  check(typeof a.pace === 'string' && Object.hasOwn(config.pace, a.pace), 'Choose a pace.')
  check(r.stamina >= (config.pace[a.pace].required || 0), 'Surge requires 2 stamina before playing a card.')
  const id = a.tacticId ?? null,
    target = a.target ?? null
  check(id === null || p.hand.includes(id), 'That card is not in your hand.')
  if (card[id]?.type === 'rival')
    check(
      Number.isInteger(target) && target !== i && g.runners[target] && !g.finish.includes(target),
      'Pick a different, unfinished runner.',
    )
  else check(target === null, 'This action takes no target.')
  p.choice = { pace: a.pace, tacticId: id, target }
  if (g.players.every((p, k) => p.choice || g.finish.includes(k))) resolve(g, now)
}

function resolve(g, now) {
  const moves = []
  g.runners.forEach((r, i) => {
    if (g.finish.includes(i)) return
    const p = g.players[i]
    const { pace, tacticId = null, target = null } = p?.choice || { pace: r.bot ? botPace(r) : 'cruise' }
    const t = card[tacticId],
      effect = t?.effect,
      base = config.pace[pace]
    const m = {
      i,
      pace,
      tacticId,
      target,
      from: r.pos,
      move: base.move,
      notes: [],
      timeout: !r.bot && !p?.choice,
    }
    moves.push(m)
    if (t) {
      p.hand.splice(p.hand.indexOf(tacticId), 1)
      g.discard.push(tacticId)
      if (t.type === 'forecast') p.bonuses.push({ effect, pace })
    }
    let delta = base.stamina_delta
    if (effect === 'save_1' && delta < 0) delta++
    if (effect === 'recover_2') delta += 2
    if (effect === 'recover_1_advance_1') delta++
    r.stamina = Math.min(config.stamina_max, r.stamina + delta)
    const { move, bonus } = advance(board, horse[r.id], r, base, pace, effect)
    m.move = move
    if (bonus) {
      r.used = true
      m.notes.push(bonus + ' +1')
    }
    if (
      ((effect === 'hold_advance' || effect === 'hold_bonus') && pace !== 'hold') ||
      (effect === 'late_advance' && r.pos < 12) ||
      (effect === 'save_1' && pace !== 'surge')
    )
      m.notes.push('Condition missed')
    p && (p.choice = null)
  })
  // Iterate in seat order, after every runner's pace and protection are known.
  const protectedSeats = new Set(moves.filter((m) => card[m.tacticId]?.effect === 'shield').map((m) => m.i))
  for (const m of moves) {
    if (m.target === null) continue
    const victim = moves.find((v) => v.i === m.target)
    if (card[m.tacticId].effect === 'surge_slow' && victim.pace !== 'surge') m.notes.push('No Surge')
    else if (protectedSeats.delete(victim.i)) {
      victim.notes.push('Blocked #' + (m.i + 1))
      m.notes.push('Blocked')
    } else {
      victim.move--
      victim.notes.push('−1 from #' + (m.i + 1))
    }
  }
  for (const m of moves) {
    m.move = Math.max(0, m.move)
    m.raw = m.from + m.move
    g.runners[m.i].pos = Math.min(board.sectors, m.raw)
  }
  const priority = (i) => g.tie.indexOf(g.runners[i].id)
  moves
    .filter((m) => m.raw >= board.sectors || g.round >= config.round_limit)
    .sort(
      (a, b) =>
        b.raw - a.raw || g.runners[b.i].stamina - g.runners[a.i].stamina || priority(a.i) - priority(b.i),
    )
    .forEach((m) => g.finish.push(m.i))
  g.last = moves
  g.phase = 'ROUND_RESOLVE'
  g.deadline = now + 1800
}

export function champions(players) {
  const vs = (a, b) => b.score - a.score || b.correct - a.correct || b.wins - a.wins
  const best = players.slice().sort(vs)[0]
  return players.flatMap((p, i) => (vs(p, best) === 0 ? [i] : []))
}
function settle(g) {
  const rows = g.players.map((p, i) => {
    if (g.cash) return payout(g, p, g.finish.indexOf(i))
    const rank = g.finish.indexOf(i),
      predicted = g.finish.indexOf(p.forecast)
    const finish = config.scoring.finish[rank],
      forecast = predicted === 0 ? config.scoring.correct_forecast : 0
    let bonus = 0
    for (const { effect, pace } of p.bonuses) {
      if (effect === 'forecast_bonus' && predicted <= 1) bonus++
      if (effect === 'second_bonus' && predicted === 1) bonus++
      if (effect === 'hold_bonus' && pace === 'hold' && predicted === 0) bonus += 2
    }
    p.score += finish + forecast + bonus
    if (forecast) p.correct++
    if (rank === 0) p.wins++
    return {
      rank: rank + 1,
      pick: p.pick,
      tip: g.runners[p.forecast].id,
      finish,
      forecast,
      bonus,
      total: p.score,
    }
  })
  g.results.push({ rows, order: g.finish.map((i) => g.runners[i].id), rounds: g.round })
  g.phase = g.heat === g.heats ? 'MATCH_END' : 'HEAT_SETTLEMENT'
  g.deadline = null
  if (g.phase === 'MATCH_END') g.winners = champions(g.players)
}

export function transition(state, { type, i, now, ...a }) {
  const g = structuredClone(state),
    p = g.players[i],
    host = i === g.host
  const inLobby = g.phase === 'LOBBY'
  const due = g.deadline !== null && now >= g.deadline
  check(!due || type === 'tick', 'The deadline has passed.')
  check(p || type === 'seat' || type === 'tick', 'Spectators can only watch.')
  let simultaneous = false
  if (type === 'seat') {
    check(
      inLobby && g.players.length < (g.solo ? 1 : config.players.max),
      'This race is full or already started. You can watch instead.',
    )
    check(
      !g.players.some((other) => other.name.toLowerCase() === a.player.name.toLowerCase()),
      'That name is taken.',
    )
    if (!g.players.length && a.cash === true) {
      g.cash = true
      if (a.meeting === true) {
        g.meeting = true
        if (a.lanes === true) g.lanes = true
        if (g.lanes && a.circuit === true) g.circuit = true
        g.heats = g.solo ? 2 : 6
      }
    }
    g.players.push({ ...a.player, ready: false, score: g.cash ? funds(g) : 0, correct: 0, wins: 0 })
  } else if (type === 'transfer' || type === 'claim') {
    check(type === 'claim' || host, 'Only the host can pass control.')
    const next = type === 'claim' ? i : a.next
    check(Number.isInteger(next) && g.players[next] && next !== g.host)
    g.host = next
  } else if (type === 'pause') {
    check(host && !inLobby && g.phase !== 'MATCH_END', 'Only the host can pause or resume.')
    if (g.paused) {
      g.paused = false
      if (g.remaining != null) g.deadline = now + g.remaining
    } else {
      g.remaining = g.deadline === null ? null : g.deadline - now
      g.deadline = null
      g.paused = true
    }
  } else {
    check(!g.paused, 'The race is paused.')
    if (type === 'tick') {
      check(due, 'Clock still running.')
      if (g.phase === 'ROUND_ROUTE') {
        g.last[0].timeout = true
        moveAlong(g, optionsForRoll(g)[0], now)
      } else if (g.cash && g.phase === 'ROUND_COMMIT') roll(g, g.turn, { die: a.die }, now, true)
      else if (g.phase === 'ROUND_COMMIT') resolve(g, now)
      else if (g.finish.length === g.runners.length) settle(g)
      else if (g.cash) nextTurn(g, now)
      else choosing(g, now)
    } else if (type === 'ready' && inLobby) {
      p.ready = !p.ready
      simultaneous = true
    } else if (type === 'settings' && host && inLobby) {
      check([config.heats, config.quick_heats].includes(a.heats) || (g.cash && a.heats === 6))
      g.heats = a.heats
      g.players.forEach((p) => (p.ready = false))
    } else if (type === 'remove' && host && inLobby) {
      check(Number.isInteger(a.next) && a.next !== i && g.players[a.next])
      g.players.splice(a.next, 1)
      if (a.next < i) g.host--
    } else if (type === 'start_match' && host && inLobby) {
      check(g.solo || g.players.length >= config.players.min, 'Invite at least one other player.')
      check(
        g.players.every((p, j) => j === i || p.ready),
        'Wait for everyone to be ready.',
      )
      g.match++
      g.rng = a.seed
      deal(g)
    } else if (type === 'select_horse' && g.phase === 'HORSE_SELECTION') {
      check(!p.pick && p.candidates.includes(a.id), 'Choose one of your two horses once.')
      if (g.meeting && g.heat === 1) {
        const plan = a.plan
        check(
          Array.isArray(plan) &&
            plan.length === g.heats &&
            new Set(plan).size === g.heats &&
            plan.every((n) => Number.isInteger(n) && n >= 1 && n <= 6),
          'Choose a different grade for every race.',
        )
        p.plan = [...plan]
      }
      p.pick = a.id
      if (g.players.every((p) => p.pick)) field(g)
      simultaneous = true
    } else if (g.cash && type === 'bet' && g.phase === 'FORECAST') {
      bet(g, p, a, now)
      simultaneous = true
    } else if (g.cash && type === 'roll' && g.phase === 'ROUND_COMMIT') {
      roll(g, i, a, now)
    } else if (g.lanes && type === 'move' && g.phase === 'ROUND_ROUTE') {
      check(i === g.turn, 'Wait for your turn to move.')
      const route = optionsForRoll(g).find((v) => v.pos === a.pos && v.lane === a.lane)
      check(route, 'Choose a highlighted destination. You cannot pass through another horse.')
      moveAlong(g, route, now)
    } else if (!g.cash && type === 'commit_forecast' && g.phase === 'FORECAST') {
      check(p.forecast === null && Number.isInteger(a.target) && g.runners[a.target], 'Choose a runner once.')
      p.forecast = a.target
      if (g.players.every((p) => p.forecast !== null)) choosing(g, now)
      simultaneous = true
    } else if (!g.cash && type === 'commit_round' && g.phase === 'ROUND_COMMIT') {
      commit(g, i, a, now)
      simultaneous = true
    } else if (type === 'next' && host && g.phase === 'HEAT_SETTLEMENT') deal(g)
    else if (type === 'rematch' && host && g.phase === 'MATCH_END') {
      const players = g.players.map(({ name, avatar, uid }) => ({
        name,
        avatar,
        uid,
        score: g.cash ? funds(g) : 0,
        correct: 0,
        wins: 0,
        ready: false,
      }))
      if (g.cash) {
        g.turn = null
        g.first = null
      }
      if (g.meeting) {
        delete g.programme
        delete g.automaticPlans
      }
      Object.assign(g, lobby(g.code, g.solo), {
        players,
        host: i,
        heats: g.heats,
        match: g.match,
        revision: g.revision,
        winners: null,
      })
    } else check(false, 'This action is unavailable in this phase.')
  }
  g.revision++
  if (!simultaneous || state.phase !== g.phase) g.decision = g.revision
  return g
}

export function project(g, i) {
  const {
    code,
    solo,
    phase,
    revision,
    decision,
    match,
    heat,
    heats,
    round,
    deadline,
    host,
    paused,
    runners,
    finish,
    results,
    last,
    discard,
    winners,
  } = g
  const players = g.players.map(
    ({ name, avatar, ready, score, correct, wins, pick, forecast, choice, bet }) => ({
      name,
      avatar,
      score,
      correct,
      wins,
      ...(g.meeting && bet !== undefined ? { stake: bet?.stake ?? 0 } : {}),
      ready:
        phase === 'HORSE_SELECTION'
          ? !!pick
          : phase === 'FORECAST'
            ? g.cash
              ? bet !== undefined
              : forecast != null
            : phase === 'ROUND_COMMIT'
              ? !!choice
              : ready,
    }),
  )
  const p = g.players[i]
  // Keep the v1 contract available alongside Game Room's compact fields.
  return {
    code,
    solo,
    phase,
    revision,
    decision,
    match,
    heat,
    heats,
    round,
    deadline,
    host,
    paused,
    runners,
    finish,
    results,
    last,
    discard,
    winners,
    players,
    ...(g.lanes ? { lanes: true } : {}),
    ...(g.circuit ? { circuit: true } : {}),
    ...(g.meeting ? { meeting: true, programme: g.programme } : {}),
    ...(g.cash ? { cash: true, turn: g.turn, first: g.first } : {}),
    me: i,
    roomId: code,
    deadlineUtc: deadline,
    runnerPositions: runners.map((r) => r.pos),
    runnerStamina: runners.map((r) => r.stamina),
    finishOrder: finish,
    publicScores: players.map((p) => p.score),
    revealedChoicesAfterLock: last,
    own: p
      ? {
          ...(g.phase === 'ROUND_ROUTE' && i === g.turn ? { routes: optionsForRoll(g) } : {}),
          ...(g.meeting ? { plan: p.plan } : {}),
          ...(g.cash ? { bet: p.bet } : {}),
          seatId: i,
          horseCandidates: p.candidates,
          ownCommittedChoice: p.choice,
          candidates: p.candidates,
          pick: p.pick,
          forecast: p.forecast,
          hand: p.hand,
          choice: p.choice,
        }
      : null,
  }
}
