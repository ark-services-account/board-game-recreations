// A rounded rectangle with one interval between the finish and start.
// All lanes use the same sector boundaries. Offset changes distance on the
// curves but never the number of moves awarded by the rules.
export function point(board, progress, offset = 0) {
  const { halfLength, halfDepth, radius, startX } = board.track
  const a = halfLength - radius,
    b = halfDepth - radius
  const arc = (Math.PI * radius) / 2
  const perimeter = 4 * (a + b + arc)
  const distance = a - startX + (progress * perimeter) / (board.sectors + 1)
  let d = ((distance % perimeter) + perimeter) % perimeter
  const r = radius + offset
  for (let side = 0; side < 4; side++) {
    const h = side % 2 ? b : a
    const theta = (side * Math.PI) / 2
    const sin = Math.sin(theta),
      cos = Math.cos(theta)
    const cx = -a * (cos + sin),
      cz = b * (cos - sin)
    if (d <= 2 * h)
      return [cx + (2 * h - d) * cos - r * sin, cz + (2 * h - d) * sin + r * cos, Math.PI - theta]
    d -= 2 * h
    if (d < arc || side === 3) {
      const t = theta + d / radius
      return [cx - r * Math.sin(t), cz + r * Math.cos(t), Math.PI - t]
    }
    d -= arc
  }
}
export const laneOffset = (board, seat) => board.track.width * ((seat + 0.5) / board.track.lanes - 0.5)
export function jumpHeight(board, pos) {
  const distance = Math.min(...board.hurdles.map((h) => Math.abs(pos - h)))
  return 0.47 * Math.max(0, 1 - (distance / 0.47) ** 2)
}

export function regionAt(board, pos) {
  return board.regions.find((r) => pos >= r.start && pos <= r.end)
}

// Movement before any other player's hidden tactics are revealed.
export function advance(board, horse, runner, base, pace, effect) {
  const zone = regionAt(board, runner.pos)
  const bonus = !runner.used && horse[zone.name.toLowerCase() + '_bonus'] ? zone.name : null
  const extra =
    effect === 'late_advance' && runner.pos >= 12
      ? 2
      : effect === 'advance_1' ||
          effect === 'recover_1_advance_1' ||
          (effect === 'hold_advance' && pace === 'hold')
        ? 1
        : 0
  return { bonus, move: base.move + Number(!!bonus) + extra }
}

export function destinations(board, config, horse, runner, effect) {
  if (!runner || runner.pos >= board.sectors) return []
  return Object.entries(config.pace).flatMap(([pace, base]) => {
    if (runner.stamina < (base.required || 0)) return []
    const { move, bonus } = advance(board, horse, runner, base, pace, effect)
    const end = runner.pos + move
    return [{ pace, move, bonus, end, sector: Math.min(end, board.sectors) }]
  })
}

// Reachable end squares for a single turn. Equivalent prefixes have the same
// future if the inward allowance and the previous direction also match.
// Prefer advancing before moving sideways when multiple paths end together.
export function laneRoutes(board, runners, seat, die, steps) {
  const { pos, lane } = runners[seat]
  const occupied = (x, y) =>
    runners.findIndex((r, i) => i !== seat && r.pos < board.sectors && r.pos === x && r.lane === y)
  const seen = new Set(),
    ends = new Map()
  function walk(path, inward, last) {
    const here = path.at(-1)
    const key = [here.pos, here.lane, inward, last, path.length].join('/')
    if (seen.has(key)) return
    seen.add(key)
    let moved = false
    if (path.length <= steps && here.pos < board.sectors) {
      for (const delta of [0, 1, -1]) {
        if (delta === -1 && (die !== 6 || inward)) continue
        if (delta !== 0 && last === -delta) continue
        const next = { pos: here.pos + (delta === 0 ? 1 : 0), lane: here.lane + delta }
        if (next.lane < 1 || next.lane > board.track.lanes || occupied(next.pos, next.lane) >= 0) continue
        moved = true
        walk([...path, next], inward || delta === -1, delta)
      }
    }
    if (moved) return
    const id = here.pos + '/' + here.lane
    if (ends.has(id)) return
    const blocks = here.pos === board.sectors ? -1 : occupied(here.pos - 1, here.lane)
    ends.set(id, { ...here, path, blocks, stuck: here.pos < board.sectors && path.length <= steps })
  }
  walk([{ pos, lane }], false, 0)
  return [...ends.values()].sort((a, b) => b.pos - a.pos || a.path.length - b.path.length || a.lane - b.lane)
}

// Interpolate one edge at a time, including on curves. A straight interpolation
// between the endpoints would cut diagonally through blocking horses.
export function traceRoute(board, path, t) {
  const end = path.length - 1
  const f = Math.max(0, Math.min(1, t)) * end
  const i = Math.floor(f),
    a = path[i],
    b = path[Math.min(i + 1, end)]
  return {
    pos: a.pos + (b.pos - a.pos) * (f - i),
    d: laneOffset(board, a.lane - 1 + (b.lane - a.lane) * (f - i)),
  }
}
