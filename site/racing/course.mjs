// Positions are indexed by game progress, not by distance or polar angle.
// Each knot is a physical space. The final progress value returns to the line.
export function point(board, progress, offset = 0) {
  const { sectors: n, waypoints: p } = board
  const i = Math.floor(progress),
    t = progress - i
  const at = (j) => p[((j % n) + n) % n]
  const a = at(i - 1),
    b = at(i),
    c = at(i + 1),
    d = at(i + 2)
  function axis(k) {
    const v = (c[k] - a[k]) / 2,
      w = (d[k] - b[k]) / 2
    const h = c[k] - b[k],
      u = 3 * h - 2 * v - w,
      q = v + w - 2 * h
    return [b[k] + t * (v + t * (u + t * q)), v + t * (2 * u + 3 * t * q)]
  }
  const [x, dx] = axis('x'),
    [z, dz] = axis('z')
  const len = Math.hypot(dx, dz)
  return [x + (offset * dz) / len, z - (offset * dx) / len, Math.atan2(-dz, dx)]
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
    return [{ pace, move, bonus, end, sector: end >= board.sectors ? 0 : end }]
  })
}
