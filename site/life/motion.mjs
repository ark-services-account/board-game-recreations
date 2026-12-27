// The server uses the same timeline to keep bots from running ahead of a turn.
export const spinMs = 3150,
  revealMs = 970,
  readyMs = 1120,
  driveMs = 290,
  settleMs = 890
export function duration(spin) {
  const steps = Math.max(0, (spin.path?.length || 1) - 1)
  return spinMs + revealMs + readyMs + (steps ? steps * driveMs + settleMs : 0)
}

const start = spinMs + revealMs + readyMs
export function advance(ms, delta, steps) {
  const next = ms + Math.max(0, delta)
  if (!steps || ms >= start + steps * driveMs) return next
  if (ms < start) return Math.min(next, start)
  return Math.min(next, start + (Math.floor((ms - start) / driveMs) + 1) * driveMs)
}
export function progress(ms, steps) {
  const travel = Math.min(steps, Math.max(0, ms - start) / driveMs)
  const index = Math.min(steps - 1, Math.floor(travel))
  let u = travel - index
  // Ease only at departure and the final parking spot. Carry speed through intermediate spaces.
  if (steps === 1) u = u * u * (3 - 2 * u)
  else if (!index) u = u * u * (2 - u)
  else if (index === steps - 1) u = u + u * u * (1 - u)
  return { index, landed: Math.floor(travel), u }
}
export function wheelView(ms, own) {
  if (!own) return 0
  const t = Math.max(0, Math.min(1, ms / 1140, (start - ms) / readyMs))
  return t ** 3 * (10 - 15 * t + 6 * t * t)
}

// Sort the exits visually without changing the option keys used by the server.
export function roadOptions(g, board) {
  if (!['start', 'route'].includes(g.phase)) return g.options
  const next = board.nodes[g.players[g.turn].pos].next
  const x = (o) => board.nodes[next[Number(o.key)]].x
  return [...g.options].sort((a, b) => x(a) - x(b))
}

// A loan taken automatically to cover a bill isn't a prize.
export function cashEffect(before, after) {
  if (!before || before.cash == null || after.cash == null) return 0
  return after.cash - before.cash - 20 * Math.max(0, after.loans - before.loans)
}
