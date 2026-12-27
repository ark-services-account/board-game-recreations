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
