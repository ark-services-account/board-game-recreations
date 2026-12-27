// The server uses the same timeline to keep bots from running ahead of a turn.
export const spinMs = 1750,
  revealMs = 850,
  readyMs = 420,
  hopMs = 510,
  airMs = 390,
  settleMs = 720
export function duration(spin) {
  const steps = Math.max(0, (spin.path?.length || 1) - 1)
  return spinMs + revealMs + (steps ? readyMs + steps * hopMs + settleMs : 0)
}

// Do not skip over a peak or a landing when a phone drops frames.
export function advance(ms, delta, steps) {
  const start = spinMs + revealMs + readyMs
  const next = ms + Math.max(0, delta)
  if (ms < start || ms >= start + steps * hopMs) return ms < start ? Math.min(start, next) : next
  const base = start + Math.floor((ms - start) / hopMs) * hopMs
  const phase = ms - base
  return Math.min(next, base + (phase < airMs / 2 ? airMs / 2 : phase < airMs ? airMs : hopMs))
}
export function progress(ms, steps) {
  const elapsed = Math.max(0, ms - spinMs - revealMs - readyMs)
  const index = Math.min(steps - 1, Math.floor(elapsed / hopMs))
  const phase = elapsed - index * hopMs
  const u = Math.min(1, phase / airMs)
  return { index, landed: index + Number(u === 1), u, lift: 4 * u * (1 - u) }
}

// Sort the exits visually without changing the option keys used by the server.
export function roadOptions(g, board) {
  if (!['start', 'route'].includes(g.phase)) return g.options
  const next = board.nodes[g.players[g.turn].pos].next
  const x = (o) => board.nodes[next[Number(o.key)]].x
  return [...g.options].sort((a, b) => x(a) - x(b))
}
