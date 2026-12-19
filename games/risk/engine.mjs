import { randomInt } from 'node:crypto'
import { names, links, regions, missions, goals } from './edition/edition.mjs'

const ids = names.map((_, i) => i)
const levels = ['', 'easy', 'medium', 'hard']
const inRange = (n, min, max) => Number.isInteger(n) && n >= min && n <= max
const pick = (list) => list[randomInt(list.length)]
const current = (g) => g.players[g.turn]
const owns = (g, id) => g.board[id].owner === g.turn
const controls = (g, region) => region.ids.every((id) => owns(g, id))
const goalOf = (player) => goals[missions.indexOf(player.mission)]

function check(ok, reason) {
  if (!ok) throw new Error(reason)
}

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    const item = list[i]
    list[i] = list[j]
    list[j] = item
  }
  return list
}

export function start(players, mode) {
  check(Array.isArray(players) && inRange(players.length, 2, 6), 'Choose two to six players')
  check(['mission', 'world', 'quick'].includes(mode), 'Unknown game mode')
  const colors = new Set(players.map((p) => p.color))
  check(colors.size === players.length, 'Choose different colours')
  const pool = shuffle(missions.filter((_, i) => goals[i].color == null || colors.has(goals[i].color)))
  // Shuffle every territory without geographical constraints. Randomise who gets any remainder too.
  const order = shuffle(players.map((_, i) => i))
  const board = shuffle(ids.map((i) => ({ owner: order[i % players.length], n: 0 })))
  const seats = players.map(({ name, color, bot = '' }, seat) => {
    check(inRange(color, 0, 5) && levels.includes(bot), 'Invalid colour or bot')
    return {
      name,
      color,
      bot,
      avatar: players[seat].avatar ?? seat,
      reserve: 50 - 5 * players.length,
      cards: [],
      mission: '',
      eliminatedBy: null,
      stats: {
        turns: 0,
        reinforcements: 0,
        battles: 0,
        conquests: 0,
        kills: 0,
        losses: 0,
        eliminations: 0,
        trades: 0,
        cards: 0,
      },
    }
  })
  const g = {
    players: seats,
    mode,
    board,
    turn: 0,
    turnNumber: 0,
    round: 1,
    winner: null,
    battle: null,
    minMove: 0,
    deck: shuffle([...ids, -1, -1]),
    discard: [],
    trades: 0,
  }
  g.phase = 'setup'
  g.left = 0
  g.pool = pool
  g.claiming = false
  for (const [index, p] of seats.entries())
    if (p.bot && mode === 'mission') act(g, index, { type: 'choose', slot: randomInt(5) })
  advanceClaims(g)
  return g
}

// Older saved campaigns may still be partway through a manual land draft.
function claim(g, id) {
  check(Number.isInteger(id) && g.board[id]?.owner === -1, 'Pick an unclaimed territory')
  g.board[id] = { owner: g.turn, n: 1 }
  current(g).reserve--
  g.turn = (g.turn + 1) % g.players.length
}

function advanceClaims(g) {
  while (g.board.some((t) => t.owner === -1)) {
    if (!current(g).bot) return
    const free = ids.filter((i) => g.board[i].owner === -1)
    const connected = free.filter((i) => links[i].some((j) => owns(g, j)))
    claim(g, pick(current(g).bot !== 'easy' && connected.length ? connected : free))
  }
  g.turn = 0
  g.claiming = false
  g.opening = g.players.map((_, i) => g.board.filter((t) => t.owner === i).length)
  for (const [index, p] of g.players.entries()) {
    if (!p.bot) continue
    const places = ids.filter((id) => g.board[id].owner === index)
    const front = places.filter((id) => links[id].some((j) => g.board[j].owner !== index))
    const allocation = ids.map((id) => Number(g.board[id].owner === index && !g.board[id].n))
    for (let i = allocation.reduce((a, b) => a + b, 0); i < p.reserve; i++)
      allocation[pick(p.bot === 'easy' || !front.length ? places : front)]++
    act(g, index, { type: 'muster', allocation })
  }
}

// Keep at most one elimination objective among the five face-down cards.
// The shuffled remainder is stable between requests and never sent to a client.
function choices(g, p) {
  const result = []
  let elimination = false
  for (const card of g.pool) {
    const { color } = goals[missions.indexOf(card)]
    if (color != null) {
      if (color === p.color || elimination) continue
      elimination = true
    }
    result.push(card)
    if (result.length === 5) break
  }
  return result
}

export function progress(g, index) {
  const p = g.players[index]
  const goal = g.mode === 'mission' ? goalOf(p) : { count: g.mode === 'quick' ? 24 : ids.length, min: 1 }
  if (!goal) return null
  if (g.winner === index) return 100
  if (g.claiming && goal.color != null) return 0
  const held = (id) => g.board[id].owner === index && g.board[id].n > 0
  let fraction
  if (goal.ids) {
    const shares = regions.map((r) => r.ids.filter(held).length / r.ids.length)
    const required = goal.ids.map((i) => shares[i])
    if (goal.extra) required.push(Math.max(...shares.filter((_, i) => !goal.ids.includes(i))))
    fraction = required.reduce((a, b) => a + b, 0) / required.length
  } else if (goal.color != null) {
    const target = g.players.findIndex((other) => other.color === goal.color)
    const left = g.board.filter((t) => t.owner === target).length
    fraction = 1 - left / (g.opening?.[target] ?? Math.ceil(ids.length / g.players.length))
  } else {
    fraction = ids.filter((i) => held(i) && g.board[i].n >= goal.min).length / goal.count
  }
  return Math.max(0, Math.min(100, Math.floor(fraction * 100)))
}

function won(g) {
  const owned = g.board.filter((t) => t.owner === g.turn)
  if (owned.length === names.length) return true
  if (g.mode === 'quick') return owned.length >= 24
  if (g.mode !== 'mission') return false
  const goal = goalOf(current(g))
  if (goal.color != null) return g.players.some((p) => p.color === goal.color && p.eliminatedBy === g.turn)
  if (goal.count) return owned.filter((t) => t.n >= goal.min).length >= goal.count
  return (
    goal.ids.every((i) => controls(g, regions[i])) &&
    (!goal.extra || regions.filter((r) => controls(g, r)).length > goal.ids.length)
  )
}

function finishIfWon(g) {
  if (!won(g)) return false
  g.winner = g.turn
  g.phase = 'over'
  g.left = 0
  return true
}

function begin(g) {
  g.turnNumber++
  g.phase = 'deploy'
  g.conquered = false
  const stats = current(g).stats
  stats.turns++
  if (finishIfWon(g)) return
  g.left = Math.max(3, Math.floor(ids.filter((id) => owns(g, id)).length / 3))
  for (const region of regions) if (controls(g, region)) g.left += region.bonus
  stats.reinforcements += g.left
}

function end(g) {
  if (finishIfWon(g)) return
  if (g.conquered) {
    if (!g.deck.length) g.deck = shuffle(g.discard.splice(0))
    if (g.deck.length) {
      current(g).cards.push(g.deck.pop())
      current(g).stats.cards++
    }
  }
  do {
    g.turn = (g.turn + 1) % g.players.length
    if (g.turn === 0) g.round++
  } while (g.players[g.turn].eliminatedBy !== null)
  begin(g)
}

function validSet(cards) {
  const symbols = new Set(cards.map((id) => id % 3))
  return cards.includes(-1) || symbols.size === 1 || symbols.size === 3
}

function trade(g, indices) {
  const { cards, stats } = current(g)
  check(
    Array.isArray(indices) &&
      indices.length === 3 &&
      new Set(indices).size === 3 &&
      Array.from(indices).every((i) => inRange(i, 0, cards.length - 1)),
    'Select three different cards',
  )
  const set = indices.map((i) => cards[i])
  check(validSet(set), 'Select three alike or one of each')
  const bonus = set.find((id) => id >= 0 && owns(g, id))
  const value = [4, 6, 8, 10, 12][g.trades] ?? 15 + (g.trades - 5) * 5
  g.trades++
  g.left += value
  if (bonus !== undefined) g.board[bonus].n += 2
  stats.reinforcements += value + (bonus !== undefined ? 2 : 0)
  stats.trades++
  g.discard.push(...set)
  for (const i of [...indices].sort((a, b) => b - a)) cards.splice(i, 1)
}

const roll = (n) => Array.from({ length: n }, () => randomInt(1, 7)).sort((a, b) => b - a)

function attack(g, from, to, n) {
  const source = g.board[from],
    target = g.board[to]
  check(!owns(g, to), 'Attack an enemy territory')
  check(inRange(n, 1, Math.min(3, source.n - 1)), 'Invalid number of attack dice')
  g.battle = {
    from,
    to,
    red: roll(n),
    blue: [],
    attacker: g.turn,
    defender: target.owner,
    redStack: source.n,
    blueStack: target.n,
  }
  g.phase = 'defend'
}

function defend(g, count) {
  const { from, to, red } = g.battle
  const source = g.board[from],
    target = g.board[to],
    n = red.length
  check(inRange(count, 1, Math.min(2, target.n)), 'Choose available defence dice')
  const blue = roll(count)
  g.phase = 'attack'
  const comparisons = Math.min(red.length, blue.length)
  let lostRed = 0
  for (let i = 0; i < comparisons; i++) if (red[i] <= blue[i]) lostRed++
  const lostBlue = comparisons - lostRed
  const defender = target.owner
  Object.assign(g.battle, { blue, lostRed, lostBlue })
  source.n -= lostRed
  target.n -= lostBlue
  const a = current(g).stats,
    d = g.players[defender].stats
  a.battles++
  a.losses += lostRed
  a.kills += lostBlue
  d.losses += lostBlue
  d.kills += lostRed
  if (!target.n) {
    target.owner = g.turn
    g.phase = 'move'
    g.minMove = n
  }
}

function occupy(g, n) {
  const { from, to, defender } = g.battle
  check(inRange(n, g.minMove, g.board[from].n - 1), 'Invalid occupation size')
  g.board[from].n -= n
  g.board[to] = { owner: g.turn, n }
  g.minMove = 0
  g.conquered = true
  g.phase = 'attack'
  const player = current(g)
  player.stats.conquests++
  if (!g.board.some((t) => t.owner === defender)) {
    const defeated = g.players[defender]
    defeated.eliminatedBy = g.turn
    player.stats.eliminations++
    player.cards.push(...defeated.cards.splice(0))
    for (const rival of g.players) {
      if (rival !== player && goalOf(rival)?.color === defeated.color) rival.mission = missions.at(-1)
    }
  }
}

function distribute(g, index, allocation, total) {
  check(
    Array.isArray(allocation) &&
      allocation.length === ids.length &&
      ids.every(
        (id) => inRange(allocation[id], 0, total) && (!allocation[id] || g.board[id].owner === index),
      ) &&
      allocation.reduce((sum, n) => sum + n, 0) === total,
    'Allocate the exact reserve to your own territories',
  )
  if (g.phase === 'setup')
    check(
      g.board.every((t, id) => t.owner !== index || t.n + allocation[id] >= 1),
      'Place at least one unit on every territory',
    )
  ids.forEach((id) => (g.board[id].n += allocation[id]))
}

export function actor(g) {
  return g.phase === 'defend' ? g.battle.defender : g.turn
}

export function act(g, index, action) {
  check(g.phase !== 'over', 'Game over')
  if (g.phase === 'setup') {
    const p = g.players[index]
    check(p && p.reserve > 0, 'Already deployed')
    if (g.mode === 'mission' && !p.mission) {
      check(action.type === 'choose' && inRange(action.slot, 0, 4), 'Pick one of five missions')
      const eligible = choices(g, p)
      p.mission = eligible[action.slot]
      g.pool.splice(g.pool.indexOf(p.mission), 1)
      return
    }
    if (g.claiming) {
      check(action.type === 'claim' && g.turn === index, 'Wait for your turn to claim land')
      claim(g, action.to)
      advanceClaims(g)
      return
    }
    check(action.type === 'muster', 'Place your starting armies')
    distribute(g, index, action.allocation, p.reserve)
    p.reserve = 0
    if (g.players.every((p) => !p.reserve)) {
      delete g.pool
      begin(g)
    }
    return
  }
  if (g.phase === 'defend') {
    check(index === g.battle.defender && action.type === 'defend', 'Waiting for the defending army')
    defend(g, action.n)
    return
  }
  check(index === g.turn, 'Wait for your turn')
  const { type, from, to, n, cards } = action ?? {}
  const territory = (id) => inRange(id, 0, names.length - 1)
  if (g.phase === 'deploy') {
    if (type === 'trade') trade(g, cards)
    else if (type === 'place') {
      check(current(g).cards.length < 5, 'Trade cards before deploying')
      distribute(g, index, action.allocation, g.left)
      g.left = 0
      g.phase = 'attack'
    } else {
      check(type === 'deploy', 'Place your reinforcements')
      check(current(g).cards.length < 5, 'Trade cards before deploying')
      check(territory(to) && owns(g, to), 'Reinforce your own territory')
      check(inRange(n, 1, g.left), 'Invalid number of reinforcements')
      g.board[to].n += n
      g.left -= n
      if (!g.left) g.phase = 'attack'
    }
    finishIfWon(g)
  } else if (g.phase === 'move') {
    check(type === 'move', 'Occupy the conquered territory')
    occupy(g, n)
    finishIfWon(g)
  } else if (type === 'next') {
    if (g.phase === 'attack') g.phase = 'fortify'
    else end(g)
  } else {
    check(type === g.phase, 'Action unavailable in this phase')
    check(
      territory(from) && territory(to) && owns(g, from) && links[from].includes(to),
      'Choose your own territory and a neighbour',
    )
    if (type === 'attack') attack(g, from, to, n)
    else {
      check(owns(g, to), 'Fortify a friendly territory')
      check(inRange(n, 1, g.board[from].n - 1), 'Leave at least one army behind')
      g.board[from].n -= n
      g.board[to].n += n
      end(g)
    }
  }
}

// Only inspect our hand, our goal and public board information.
function bestSet(g) {
  const { cards } = current(g)
  let best,
    high = -Infinity
  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) {
      for (let k = j + 1; k < cards.length; k++) {
        const set = [cards[i], cards[j], cards[k]]
        if (!validSet(set)) continue
        const score = (set.some((id) => id >= 0 && owns(g, id)) ? 3 : 0) - set.filter((id) => id < 0).length
        if (score > high) {
          best = [i, j, k]
          high = score
        }
      }
    }
  }
  return best
}

function objectiveValue(g, to, goal) {
  const owner = g.board[to].owner
  const rival = g.players[owner]
  const index = regions.findIndex((r) => r.ids.includes(to))
  const region = regions[index]
  const missing = region.ids.filter((id) => !owns(g, id)).length
  let score = region.bonus / missing
  if (region.ids.every((id) => g.board[id].owner === owner)) score += region.bonus
  if (goal?.ids?.includes(index)) score += 3
  if (goal?.color === rival.color) score += 4
  if (g.board.filter((t) => t.owner === owner).length === 1) score += 5 + rival.cards.length
  return score
}

export function botAction(g) {
  const player = g.players[actor(g)]
  check(player.bot && g.phase !== 'over', 'No active bot')
  if (g.phase === 'defend') return { type: 'defend', n: Math.min(2, g.board[g.battle.to].n) }
  const easy = player.bot === 'easy',
    hard = player.bot === 'hard'
  const goal = goalOf(player)
  const { board, phase } = g
  const enemies = (id) => links[id].filter((to) => !owns(g, to))
  const friendly = ids.filter((id) => owns(g, id))
  const next = { type: 'next' }
  if (phase === 'move') {
    const { from, to } = g.battle
    const fork = enemies(from).length && enemies(to).length
    const leave =
      fork && board[from].n >= 16 ? Math.floor(board[from].n / 3) : hard && goal?.min === 2 ? 2 : 1
    const n = !enemies(to).length && enemies(from).length ? g.minMove : board[from].n - leave
    return { type: 'move', n: Math.max(g.minMove, n) }
  }
  if (phase === 'fortify') {
    if (easy && randomInt(2)) return next
    let best = next,
      high = 0
    for (const from of friendly) {
      if (enemies(from).length) continue
      const n = board[from].n - (hard && goal?.min === 2 ? 2 : 1)
      if (n < 1) continue
      for (const to of links[from]) {
        const threats = enemies(to)
        if (!threats.length) continue
        const score = n + Math.max(...threats.map((id) => board[id].n)) - board[to].n
        if (score > high) {
          best = { type: 'fortify', from, to, n }
          high = score
        }
      }
    }
    return best
  }
  if (phase === 'deploy') {
    const cards = bestSet(g)
    if (cards) return { type: 'trade', cards }
    if (hard && goal?.min === 2) {
      const weak = friendly.filter((id) => board[id].n === 1)
      const need = goal.count - (friendly.length - weak.length)
      if (friendly.length >= goal.count && need <= g.left) return { type: 'deploy', to: weak[0], n: 1 }
    }
  }
  const options = []
  for (const from of friendly) {
    const available = board[from].n - 1
    for (const to of enemies(from)) {
      const margin = available - board[to].n
      // Large forces can challenge slightly bigger stacks. Engage them before
      // picking off single armies, or both sides can keep bypassing each other.
      const large = available >= 6
      const threshold = large ? -Math.floor(available / 5) : easy ? -1 : Number(g.conquered)
      if (phase === 'attack' && (!available || margin < threshold)) continue
      const strength = phase === 'attack' && large ? available + board[to].n : margin
      const score = strength + (hard ? objectiveValue(g, to, goal) : 0)
      options.push({ from, to, score })
    }
  }
  if (!options.length) return next
  const { from, to } =
    easy && randomInt(2) ? pick(options) : options.reduce((a, b) => (a.score >= b.score ? a : b))
  if (phase === 'deploy') return { type: 'deploy', to: from, n: g.left }
  if (easy && g.conquered && board[from].n < 6 && randomInt(5) === 0) return next
  return { type: 'attack', from, to, n: Math.min(3, board[from].n - 1) }
}
