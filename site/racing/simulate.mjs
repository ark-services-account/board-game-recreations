import { lobby, transition, card } from './game.mjs'
export function start(n, seed = 1, heats = 4) {
  let g = lobby('DEMO42')
  function doIt(type, i, args) {
    g = transition(g, { type, i, now: 0, ...args })
  }
  for (let i = 0; i < n; i++) doIt('seat', i, { player: { name: 'Player ' + i, uid: String(i) } })
  doIt('settings', 0, { heats })
  for (let i = 1; i < n; i++) doIt('ready', i)
  doIt('start_match', 0, { seed })
  return g
}
export function simulate(n, seed, stats) {
  let g = start(n, seed)
  let random = seed
  const sample = (values) => {
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0
    return values[Math.floor((random * values.length) / 2 ** 32)]
  }
  function act(type, i, args) {
    g = transition(g, { type, i, now: 0, ...args })
  }
  for (let heat = 0; heat < 4; heat++) {
    if (heat) act('next', 0)
    g.players.forEach((p, i) => act('select_horse', i, { id: sample(p.candidates) }))
    g.players.forEach((p, i) => act('commit_forecast', i, { target: sample(g.runners.map((_, j) => j)) }))
    while (g.phase.startsWith('ROUND')) {
      if (g.phase === 'ROUND_RESOLVE') {
        g = transition(g, { type: 'tick', now: g.deadline })
        continue
      }
      g.players.forEach((p, i) => {
        if (g.finish.includes(i)) return
        const r = g.runners[i],
          pace = sample(r.stamina >= 2 ? ['hold', 'cruise', 'surge'] : ['hold', 'cruise'])
        const target = sample(g.runners.flatMap((_, j) => (i !== j && !g.finish.includes(j) ? [j] : [])))
        const tacticId = sample(p.hand.filter((id) => card[id].type !== 'rival' || target >= 0))
        act('commit_round', i, { pace, tacticId, target: card[tacticId]?.type === 'rival' ? target : null })
        if (stats) {
          stats.paces[pace]++
          if (tacticId) stats.plays[card[tacticId].name] = (stats.plays[card[tacticId].name] || 0) + 1
        }
      })
    }
  }
  return g
}
if (import.meta.main) {
  const stats = {
    paces: { hold: 0, cruise: 0, surge: 0 },
    plays: {},
    wins: [0, 0, 0, 0],
    rounds: 0,
    finish: 0,
    forecast: 0,
    bonus: 0,
  }
  const count = Number(process.argv[2] || 100)
  for (let seed = 1; seed <= count; seed++) {
    const g = simulate(4, seed, stats)
    for (const i of g.winners) stats.wins[i]++
    for (const { rounds, rows } of g.results) {
      stats.rounds += rounds
      for (const row of rows) for (const k of ['finish', 'forecast', 'bonus']) stats[k] += row[k]
    }
  }
  console.log({ matches: count, ...stats, roundsPerHeat: stats.rounds / (count * 4) })
}
