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
export function openBook(g) {
  g.first = (g.heat - 1) % g.runners.length
  g.runners.forEach((r, i) => {
    const draw = (i - g.first + g.runners.length) % g.runners.length
    r.odds = 4 + Math.floor(draw / 2)
    r.slow = 0
    r.traffic = 0
  })
}
export function payout(g, p, rank) {
  const slip = p.bet
  const odds = slip ? g.runners[slip.runner].odds : 0
  const stake = slip?.stake ?? 0
  const won = slip?.runner === g.finish[0]
  const returned = won ? stake * (1 + odds) : 0
  const prize = prizes[rank] || 0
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
