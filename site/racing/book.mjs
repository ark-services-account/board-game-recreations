import { oddsGrid } from './circuit.mjs'
// House rules for play money only. Amounts are whole pounds.
export const rollMs = (bot) => (bot ? 390 : 570)
export const travelMs = (bot) => (bot ? 630 : 960)
export const bank = 1000
export const prizes = [300, 150, 75]
export const stakes = [25, 50, 100, 250, 500]
export const money = (n) => '£' + n.toLocaleString('en-GB')
export const descriptions = {
  tactic_03: 'Add one space to this roll.',
  tactic_04: 'Take one space off a rival’s next roll.',
  tactic_05: 'Clear all penalties on your horse. If there are none, add one space.',
  tactic_06: 'Take two spaces off a rival’s next roll of 4 or more. Expires after their next roll.',
  tactic_10: 'If you roll 1 or 2, add two spaces.',
  tactic_12: 'Add two spaces if you start this turn in the closing stretch (12 or later).',
}
// New meetings use an original, shuffled programme. Old saves retain their original bank and prizes.
export const openingBank = 20000
export const notes = [1000, 2000, 5000, 10000, 20000]
export const races = [
  { name: 'Meadow Sprint', purse: [20000, 10000, 5000] },
  { name: 'Orchard Chase', purse: [30000, 15000, 7500] },
  { name: 'Harbour Plate', purse: [40000, 20000, 10000] },
  { name: 'Saffron Stakes', purse: [50000, 25000, 12500] },
  { name: 'Crown Cup', purse: [75000, 35000, 15000] },
  { name: 'Grand Trophy', purse: [100000, 50000, 25000] },
]
export const funds = (g) => (g.meeting ? openingBank : bank)
export const denominations = (g) => (g.meeting ? notes : stakes)
export const raceAt = (g, i = g.heat - 1) => races[g.programme?.[i]]
export function awards(g, i = g.heat - 1) {
  if (!g.meeting) return prizes
  const size = g.solo ? 6 : g.players.length
  return raceAt(g, i).purse.slice(0, size <= 2 ? 1 : size <= 4 ? 2 : 3)
}
export const boost = (grade) => (grade ? 4 - Math.ceil(grade / 2) : 1)
export const oddsFor = (grade, lane) => 2 + 2 * (grade - 1) + lane - 1
export const returnFor = (stake, odds) => stake * (1 + odds)
export function suggested(g) {
  return g.programme.map((id) => 1 + g.programme.filter((other) => other > id).length)
}
export function openBook(g) {
  g.first = g.meeting
    ? g.runners.findIndex((r) => r.lane === Math.min(...g.runners.map((x) => x.lane)))
    : (g.heat - 1) % g.runners.length
  g.runners.forEach((r, i) => {
    const draw = (i - g.first + g.runners.length) % g.runners.length
    r.odds = g.circuit
      ? oddsGrid[r.lane - 1][r.grade - 1]
      : g.meeting
        ? oddsFor(r.grade, r.lane)
        : 4 + Math.floor(draw / 2)
    r.slow = 0
    r.traffic = 0
  })
}
export function payout(g, p, rank) {
  const slip = p.bet
  const odds = slip ? g.runners[slip.runner].odds : 0
  const stake = slip?.stake ?? 0
  const won = slip?.runner === g.finish[0]
  const returned = won ? returnFor(stake, odds) : 0
  const prize = awards(g)[rank] || 0
  const opening = p.score
  p.score += prize + returned - stake
  if (won) p.correct++
  if (rank === 0) p.wins++
  return {
    rank: rank + 1,
    pick: p.pick,
    tip: slip ? g.runners[slip.runner].id : null,
    stake,
    odds,
    returned,
    prize,
    opening,
    total: p.score,
  }
}
