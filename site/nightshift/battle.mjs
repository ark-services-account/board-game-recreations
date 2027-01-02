import { classes, guns, layouts, level } from './data.mjs'

export const clamp = (n, a, b) => Math.max(a, Math.min(b, n))
const range = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const height = (a) => (a.type === 'tower' ? 36 : a.type === 'cell' ? 54 : a.boss ? 89 : a.duck ? 41 : 61)
const centre = (a) => a.y - height(a) * 0.54
const ladder = [9, 1, 2, 3, 4, 11, 6, 5, 8, 0]
const names = [
  'Iris',
  'Echo',
  'Moss',
  'Bolt',
  'Cinder',
  'Ash',
  'Sable',
  'Flint',
  'Hex',
  'Frost',
  'Juno',
  'Lux',
]

// Intersect a ray with an axis-aligned box, returning the distance to its near face.
function hitBox(x, y, dx, dy, l, t, w, h) {
  const x1 = (l - x) / (dx || 1e-9),
    x2 = (l + w - x) / (dx || 1e-9)
  const y1 = (t - y) / (dy || 1e-9),
    y2 = (t + h - y) / (dy || 1e-9)
  const near = Math.max(0, Math.min(x1, x2), Math.min(y1, y2))
  return near <= Math.min(Math.max(x1, x2), Math.max(y1, y2)) ? near : Infinity
}
export function build(spec, profile, difficulty = 1, audio = () => {}) {
  const [title, map, mode, goal, friends, enemies, mod] = spec
  const kit = { ...profile.kits[profile.role] }
  const lanes = layouts[map]
  const upper = lanes.slice(1).filter((l) => l[1] < 410)
  const spot = ([x, y, w]) => ({ x: x + w / 2, y })
  const mid = lanes.slice(1).find(([x, y, w]) => x < 640 && x + w > 640 && y < 420) || lanes[2]
  const free = ['solo', 'ladder'].includes(mode)
  const g = {
    title,
    map,
    mode,
    goal,
    mod,
    free,
    difficulty,
    audio,
    kit,
    lanes,
    objects: [],
    people: [],
    fx: [],
    score: [0, 0],
    elapsed: 0,
    shake: 0,
    harm: 0,
    hit: 0,
    feed: [],
    strikes: [],
    uses: 0,
    heads: 0,
    best: 0,
    zone: spot(mid),
    control: -1,
    finished: false,
    cover: [
      { x: map % 2 ? 360 : 292, y: 640, w: 58, h: 74 },
      { x: map % 2 ? 920 : 988, y: 640, w: 58, h: 74 },
    ],
    supplies: [
      { x: 640, y: 640, kind: 0 },
      ...[upper[0], upper.find((l) => l[0] > 640) || upper.at(-1)].map((l, i) => ({
        ...spot(l),
        kind: i + 1,
      })),
    ].map((s) => ({ ...s, time: 0 })),
  }
  for (let i = 0; i <= friends + enemies; i++) {
    const team = free ? i : i <= friends ? 0 : 1
    const boss = mode === 'boss' && i === friends + 1
    const role = i ? (boss ? 4 : (i + map + 1) % 5) : profile.role
    const a = {
      type: 'person',
      i,
      team,
      role,
      boss,
      kills: 0,
      deaths: 0,
      name: !i
        ? 'KITE'
        : boss
          ? ['WARDEN', 'RIG', 'VALE'][map === 0 ? 0 : map === 7 ? 1 : 2]
          : names[i === 1 && team ? 10 : i - 1].toUpperCase(),
      paint: i ? (team ? 5 : 1) : kit.paint,
      helmet: i ? role % 3 : kit.helmet,
    }
    g.people.push(a)
    g.objects.push(a)
    spawn(g, a)
  }
  g.me = g.people[0]
  if (mode === 'raid') {
    for (const [i, x] of [310, 665, 1110].entries()) {
      const y = [lanes[1][1], mid[1], lanes[1][1]][i]
      const l =
        lanes.find((l) => l[1] === y && l[0] <= x && l[0] + l[2] >= x) ||
        (i === 2 ? lanes.filter((l) => l[1] === y).at(-1) : lanes[1])
      const px = clamp(x, l[0] + 40, l[0] + l[2] - 40)
      g.objects.push({
        x: px,
        y: l[1],
        type: 'cell',
        hp: 380,
        max: 380,
        shield: 0,
        team: 1,
        flash: 0,
        name: 'CELL ' + (i + 1),
      })
      g.supplies = g.supplies.filter((s) => s.y !== l[1] || Math.abs(px - s.x) > 65)
    }
  }
  return g
}
function spawn(g, a) {
  const c = classes[a.role],
    player = !a.i
  const hp = a.boss ? (g.map === 0 ? 1250 : g.map === 7 ? 1650 : 1950) : c[3]
  const bonus = player ? Math.min(30, (level(g.kit.xp) - 1) * 3) : 0
  const max = (hp + bonus) * (g.mod === 'glass' ? 0.5 : g.mod === 'elite' && a.team ? 2 : 1)
  const plating = player && g.mode === 'survival' ? 100 : 0
  const shield = g.mod === 'glass' ? 0 : c[4] + (player && g.kit.perk === 2 ? 50 : 0)
  let lane = g.lanes[0],
    x = a.team ? 1175 - (a.i % 3) * 63 : 100 + a.i * 66
  if (g.free || a.deaths || (a.i > 1 && !a.boss)) {
    const options = g.lanes.slice(1).filter((l) => g.free || (a.team ? l[0] + l[2] > 925 : l[0] < 355))
    lane = options[(a.i + a.deaths * 3) % options.length]
    x = lane[0] + lane[2] * (0.35 + 0.15 * (a.i % 3))
  }
  let load = player ? [g.kit.primary, g.kit.secondary] : [c[6], 9]
  if (g.mode === 'ladder') load = [ladder[a.kills % ladder.length]]
  if (['scope', 'pistols', 'close'].includes(g.mod)) load = [{ scope: 3, pistols: 9, close: 2 }[g.mod]]
  Object.assign(a, {
    max,
    hp: max,
    armour: shield + plating,
    shield: shield + plating,
    x,
    y: lane[1],
    vx: 0,
    vy: 0,
    angle: a.team ? Math.PI : 0,
    load,
    ammo: load.map((k) => guns[k][4]),
    slot: 0,
    dead: 0,
    cool: 0,
    reload: 0,
    flash: 0,
    kick: 0,
    walk: 0,
    cloak: 0,
    rage: 0,
    guard: a.deaths ? 1.35 : 0.65,
    streak: 0,
    charge: 0,
    lane,
    duck: false,
    leap: 0,
    think: 0,
    dir: 0,
    fireDelay: 0.5 + Math.random() * 0.65,
    jumpBuffer: 0,
    coyote: 0.09,
    target: null,
    phase: 0,
    salvo: 3,
    seek: 0,
    recovery: 0,
    lock: 0,
  })
}
const weapon = (a) => guns[a.load[a.slot]]
function add(g, obj) {
  g.fx.push({ ...obj, life: obj.time })
}
function burst(g, x, y, color, n = 8) {
  for (let i = 0; i < n; i++)
    add(g, {
      type: 'spark',
      color,
      x,
      y,
      vx: Math.random() * 460 - 230,
      vy: Math.random() * -350,
      time: 0.15 + Math.random() * 0.38,
    })
}
function note(g, a, text, color = '#ffe1a6') {
  add(g, { type: 'note', x: a.x, y: a.y - height(a) - 24, text, color, time: 0.82 })
}
export function reload(g, a = g.me) {
  const w = weapon(a)
  if (!a.reload && !a.dead && a.ammo[a.slot] < w[4]) {
    a.reload = w[5] * (!a.i && g.kit.perk === 0 ? 0.7 : 1)
    a.duration = a.reload
    if (!a.i) g.audio('reload')
  }
}
export function swap(g) {
  const a = g.me
  if (a.load.length < 2 || a.dead) return
  a.slot = 1 - a.slot
  a.reload = 0
  a.cool = 0.12
  g.audio('swap')
}
export function special(g) {
  const a = g.me
  if (a.dead || g.mod === 'bare' || (a.charge < 1 && g.mod !== 'instant') || a.rage || a.cloak || a.lock > 0)
    return
  a.charge = 0
  a.lock = 1.5
  g.uses++
  if (a.role === 0) a.rage = 7
  if (a.role === 1) {
    g.objects = g.objects.filter((b) => b.owner !== a)
    g.objects.push({
      x: a.x,
      y: a.y,
      vy: 0,
      type: 'tower',
      owner: a,
      team: 0,
      hp: 170,
      max: 170,
      shield: 0,
      name: 'SENTRY',
      ttl: 18,
      angle: 0,
      cool: 0,
      flash: 0,
    })
  }
  if (a.role === 2)
    for (const b of g.people.filter((b) => !b.team && !b.dead)) {
      b.hp = b.max
      b.shield = b.armour
      burst(g, b.x, centre(b), '#66ffba', 15)
    }
  if (a.role === 3) a.cloak = 6
  if (a.role === 4) a.guard = 6
  g.audio('special')
  note(g, a, classes[a.role][1].toUpperCase())
}
function damage(g, source, b, amount, head) {
  if (b.guard > 0) return
  const a = source.owner || source
  const absorbed = Math.min(b.shield, amount)
  b.shield -= absorbed
  b.hp -= amount - absorbed
  b.flash = 0.085
  b.recovery = 3.5
  if (b.boss && b.phase < 2 && b.hp <= (b.max * (2 - b.phase)) / 3) {
    b.phase++
    b.guard = 2.8
    b.salvo = 0.1
    note(g, b, 'SHIELD UP', '#55e9ff')
    g.audio('special')
  }
  if (a === g.me && b.type !== 'cell') {
    g.hit = 0.115
    if (!g.feedback) g.audio('hit')
    g.feedback = 0.07
  }
  if (b === g.me) {
    g.harm = 0.27
    g.shake = 3
  }
  if (b.hp > 0) return
  burst(g, b.x, centre(b), '#ffa73a', 24)
  if (b.type !== 'person') {
    if (b.type === 'cell') {
      g.score[0]++
      g.audio('break')
      g.shake = 7
    }
    return
  }
  b.dead = 2.7
  b.deaths++
  a.kills++
  a.streak++
  if (a === g.me) {
    g.best = Math.max(g.best, a.streak)
    if (head) g.heads++
    if (!a.dead) a.charge = Math.min(1, a.charge + (g.kit.perk === 4 ? 1 : 0.5))
    g.audio('kill')
    note(g, b, head ? 'HEADSHOT' : 'ELIMINATED')
  }
  if (
    !a.dead &&
    ((a === g.me && g.kit.perk === 1) || g.mod === 'vamp' || (a === g.me && g.mode === 'survival'))
  )
    a.hp = Math.min(a.max, a.hp + 35)
  g.feed.unshift({ from: a.name, to: b.name, time: 3.4, ally: !a.team })
  g.feed.length = Math.min(g.feed.length, 3)
  if (g.free) {
    g.score = [g.me.kills, Math.max(...g.people.slice(1).map((p) => p.kills))]
    if (g.mode === 'ladder') {
      a.load = [ladder[a.kills % ladder.length]]
      a.ammo = [weapon(a)[4]]
      a.reload = 0
      note(g, a, weapon(a)[0])
    }
  } else if (g.mode === 'squad' || ((g.mode === 'raid' || g.mode === 'boss') && a.team)) g.score[a.team]++
  else if (b.boss) g.score[0] = 1
}
function obstruction(g, x, y, dx, dy) {
  return Math.min(...g.cover.map((c) => hitBox(x, y, dx, dy, c.x - c.w / 2, c.y - c.h, c.w, c.h)))
}
function clear(g, a, b) {
  const angle = Math.atan2(centre(b) - centre(a), b.x - a.x)
  return (
    obstruction(g, a.x, centre(a), Math.cos(angle), Math.sin(angle)) >=
    Math.hypot(b.x - a.x, centre(b) - centre(a))
  )
}
function fire(g, a) {
  const tower = a.type === 'tower',
    w = tower ? guns[0] : weapon(a),
    player = a === g.me
  if (a.cool > 0 || a.reload > 0 || a.dead) return
  if (!tower && !a.rage && --a.ammo[a.slot] <= 0) reload(g, a)
  a.cool =
    (1 / w[3]) * (a.rage || g.mod === 'storm' ? 0.5 : 1) * (player ? 1 : tower ? 1.55 : a.boss ? 1.2 : 1.46)
  a.kick = 0.09
  if (!tower && !a.boss && a.guard <= 1.35 && (!player || a.role !== 4)) a.guard = 0
  g.audio(player ? 'fire' : 'bot', w[9])
  if (player) g.shake = Math.max(g.shake, w[2] > 60 || w[7] > 1 ? 4 : 1.6)
  const x = a.x,
    y = centre(a)
  const error =
    player || tower ? 0 : (Math.random() - 0.5) * (a.team ? [0.36, 0.235, 0.145][g.difficulty] : 0.24)
  for (let p = 0; p < w[7]; p++) {
    const ang = a.angle + error + (Math.random() - 0.5) * 2 * w[6] * (a.duck ? 0.45 : 1)
    const dx = Math.cos(ang),
      dy = Math.sin(ang)
    let dist = Math.min(w[8], obstruction(g, x, y, dx, dy)),
      victim = null
    for (const b of g.objects) {
      if (b.team === a.team || b.hp <= 0 || (a !== g.me && b.type === 'cell')) continue
      const h = height(b),
        half = b.boss ? 27 : b.type === 'cell' ? 22 : 17
      const t = hitBox(x, y, dx, dy, b.x - half, b.y - h, half * 2, h)
      if (t < dist) {
        dist = t
        victim = b
      }
    }
    const endX = x + dist * dx,
      endY = y + dist * dy
    const color = a.team ? '#ff5960' : player ? '#ffdd7a' : '#6decff'
    add(g, {
      type: 'beam',
      x: x + dx * Math.min(46, dist),
      y: y + dy * Math.min(46, dist),
      endX,
      endY,
      color,
      time: 0.095,
    })
    if (dist < w[8]) burst(g, endX, endY, color, w[7] > 1 ? 1 : 4)
    if (victim) {
      const head = victim.type === 'person' && victim.y - endY > height(victim) * 0.73
      const scale = player
        ? 1
        : tower
          ? 0.82
          : !a.team
            ? 0.54
            : [0.24, 0.46, 0.78][g.difficulty] * (g.mode === 'survival' ? 0.54 : 1)
      damage(g, a, victim, w[2] * scale * (head ? 1.55 : 1), head)
    }
  }
}
// Warn before the commander's vertical bombardment so the player can dodge.
function bombard(g, dt) {
  const boss = g.people.find((a) => a.boss)
  if (!boss || boss.dead) return
  boss.salvo -= dt
  if (boss.salvo <= 0 && !g.me.dead) {
    const count = 1 + boss.phase
    for (let i = 0; i < count; i++) {
      const x = clamp(g.me.x + (i === 0 ? 0 : i === 1 ? 175 : -175), 55, 1225)
      g.strikes.push({ x, time: 1.35 })
    }
    boss.salvo = 6 - boss.phase
    g.audio('reload')
  }
  for (const s of g.strikes) {
    s.time -= dt
    if (s.time <= 0 && !s.fired) {
      s.fired = true
      g.shake = 9
      g.audio('break')
      burst(g, s.x, 630, '#ff6941', 28)
      for (const a of g.people) {
        if (!a.dead && !a.team && Math.abs(a.x - s.x) < 55)
          damage(g, boss, a, [35, 60, 85][g.difficulty], false)
      }
    }
  }
  g.strikes = g.strikes.filter((s) => s.time > -0.22)
}
function bot(g, a, dt) {
  const tower = a.type === 'tower'
  if (!tower) {
    a.think -= dt
    a.fireDelay -= dt
  }
  if (tower || a.think <= 0 || !a.target || a.target.hp <= 0 || a.target.cloak) {
    const targets = g.objects.filter((b) => b.team !== a.team && b.hp > 0 && !b.cloak && b.type !== 'cell')
    const weight = (b) => range(a, b) + (clear(g, a, b) ? 0 : 550) + (b.guard ? 350 : 0)
    const next = targets.sort((b, c) => weight(b) - weight(c))[0]
    if (next !== a.target && !tower) a.fireDelay = 0.18 + Math.random() * 0.23
    a.target = next
    a.think = 0.2 + Math.random() * 0.22
    a.jitter = (Math.random() - 0.5) * 46
  }
  const b = a.target
  if (b) {
    a.angle = Math.atan2(centre(b) - centre(a), b.x - a.x)
    if ((tower || a.fireDelay <= 0) && range(a, b) < (tower ? 650 : weapon(a)[8]) && clear(g, a, b))
      fire(g, a)
  }
  if (tower) return
  const dest = g.mode === 'zone' ? g.zone : b
  if (!dest) {
    a.dir = 0
    return
  }
  const dx = dest.x - a.x + (a.jitter || 0),
    dy = dest.y - a.y
  const hold = g.mode === 'zone' ? 18 : Math.min(210, weapon(a)[8] * 0.35)
  a.dir = Math.abs(dx) > hold ? Math.sign(dx) : 0
  if (g.mode !== 'zone' && Math.abs(dx) < 85 && a.x > 90 && a.x < 1190) a.dir = -Math.sign(dx)
  if (a.lane && a.leap <= 0) {
    const blocked = g.cover.some(
      (c) => a.y === c.y && Math.abs(a.x - c.x) < 76 && Math.sign(c.x - a.x) === a.dir,
    )
    if (dy > 90 && a.lane !== g.lanes[0]) a.drop = true
    else if (dy < -60 || blocked || (g.mode !== 'zone' && Math.random() < dt * 0.36)) {
      a.jumpBuffer = 0.13
      a.leap = 0.48
      if (dy < -60 && !blocked) {
        const landing = g.lanes.filter((l) => l[1] < a.y && l[1] >= a.y - 185)
        const cost = ([x, y, w]) =>
          Math.abs(a.x - clamp(a.x, x + 20, x + w - 20)) + 0.5 * Math.abs(dest.x - x - w / 2)
        const l = landing.sort((l, r) => cost(l) - cost(r))[0]
        if (l) {
          a.to = clamp(dest.x, l[0] + 25, l[0] + l[2] - 25)
          a.seek = 0.74
        }
      }
    }
  }
  if (a.seek > 0) {
    a.seek -= dt
    a.dir = Math.abs(a.to - a.x) > 10 ? Math.sign(a.to - a.x) : 0
  }
}
function move(g, a, dt) {
  const speed =
    classes[a.role][5] *
    (a.i ? 0.79 : g.kit.perk === 3 ? 1.18 : 1) *
    (a.duck ? 0.38 : 1) *
    (g.mod === 'rush' ? 1.42 : 1)
  a.vx += (a.dir * speed - a.vx) * Math.min(1, dt * (a.lane ? 25 : 13))
  if (a.drop && a.lane && a.lane !== g.lanes[0]) {
    a.y += 5
    a.lane = null
    a.coyote = 0
    a.jumpBuffer = 0
  }
  a.drop = false
  if (a.coyote > 0 && a.jumpBuffer > 0) {
    a.vy = -753
    a.coyote = 0
    a.lane = null
    a.jumpBuffer = 0
    if (!a.i) g.audio('jump')
  }
  a.x = clamp(a.x + a.vx * dt, 20, 1260)
  for (const c of g.cover)
    if (a.y > c.y - c.h && Math.abs(a.x - c.x) < c.w / 2 + 15) {
      a.x = c.x + Math.sign(a.x - c.x) * (c.w / 2 + 15)
      a.vx = 0
    }
  a.walk += (Math.abs(a.vx) * dt) / 38
  const prev = a.y
  a.vy += dt * (g.mod === 'float' || g.map % 4 === 2 ? 1070 : 1550)
  a.y += dt * a.vy
  a.lane = null
  if (a.y < 157) {
    a.y = 157
    a.vy = 0
  }
  for (const l of g.lanes) {
    if (a.vy >= 0 && prev <= l[1] && a.y >= l[1] && a.x >= l[0] - 6 && a.x <= l[0] + l[2] + 6) {
      a.y = l[1]
      a.vy = 0
      a.lane = l
      a.coyote = 0.09
      break
    }
  }
}
function pickup(g, a) {
  if (g.mod === 'dry') return
  for (const s of g.supplies) {
    if (s.time || range(a, s) > 38) continue
    if (s.kind === 0 && a.hp < a.max) a.hp = a.max
    else if (s.kind === 1 && a.shield < a.armour) a.shield = a.armour
    else if (s.kind === 2 && a.ammo.some((n, i) => n < guns[a.load[i]][4])) {
      a.ammo = a.load.map((k) => guns[k][4])
      a.reload = 0
    } else continue
    s.time = 9
    note(g, a, ['HEALTH', 'ARMOUR', 'AMMO'][s.kind], '#7affbd')
    if (!a.i) g.audio('pickup')
  }
}
export function step(g, input, dt) {
  if (g.finished) return
  g.elapsed += dt
  for (const k of ['hit', 'harm', 'feedback']) g[k] = Math.max(0, (g[k] || 0) - dt)
  g.shake = Math.max(0, g.shake - dt * 32)
  for (const f of g.fx) {
    f.time -= dt
    if (f.type === 'spark') {
      f.x += f.vx * dt
      f.y += f.vy * dt
      f.vy += 830 * dt
    }
    if (f.type === 'note') f.y -= 40 * dt
  }
  g.fx = g.fx.filter((f) => f.time > 0)
  g.feed = g.feed.filter((f) => (f.time -= dt) > 0)
  for (const s of g.supplies) s.time = Math.max(0, s.time - dt)
  for (const a of g.objects) {
    if (a.dead) {
      if ((a.dead -= dt) <= 0) spawn(g, a)
      continue
    }
    if (a.hp <= 0) continue
    for (const k of [
      'guard',
      'cool',
      'kick',
      'flash',
      'cloak',
      'rage',
      'lock',
      'leap',
      'jumpBuffer',
      'coyote',
      'recovery',
    ])
      if (a[k]) a[k] = Math.max(0, a[k] - dt)
    if (a.type === 'cell') continue
    if (a.type === 'tower') {
      a.ttl -= dt
      bot(g, a, dt)
      continue
    }
    if (a.reload && (a.reload = Math.max(0, a.reload - dt)) === 0) {
      a.ammo[a.slot] = weapon(a)[4]
      if (!a.i) g.audio('swap')
    }
    if (!a.i) {
      if (!a.recovery) a.hp = Math.min(a.max, a.hp + 16 * dt)
      a.dir = input.dir
      a.duck = !!(input.down && a.lane)
      a.angle = Math.atan2(input.y - centre(a), input.x - a.x)
      if (input.fire) fire(g, a)
    } else bot(g, a, dt)
    move(g, a, dt)
    pickup(g, a)
  }
  g.objects = g.objects.filter((a) => a.type === 'person' || (a.hp > 0 && (a.type === 'cell' || a.ttl > 0)))
  if (g.mode === 'boss') bombard(g, dt)
  if (g.mode === 'zone') {
    const teams = new Set(
      g.people
        .filter((a) => !a.dead && Math.abs(g.zone.y - a.y) < 28 && Math.abs(g.zone.x - a.x) < 96)
        .map((a) => a.team),
    )
    g.control = teams.size === 1 ? [...teams][0] : teams.size === 2 ? 2 : -1
    if (g.control === 0 || g.control === 1) g.score[g.control] += dt
  }
  if (g.mode === 'survival') g.score = [g.elapsed, g.me.deaths]
  const goal = g.mode === 'raid' ? 3 : g.mode === 'boss' ? 1 : g.goal
  if (g.score[0] >= goal || g.score[1] >= (g.mode === 'survival' ? 1 : g.goal)) {
    g.finished = true
    g.win = g.score[0] >= goal && !(g.mode === 'survival' && g.me.dead)
  }
}
export function reward(p, g, section, index) {
  const first =
    g.win && ((section === 'story' && p.done === index) || (section === 'trials' && !p.stars.includes(index)))
  const k = p.kits[p.role]
  const xp = g.me.kills * 15 + g.uses * 10 + (g.win ? 90 : 20)
  const cash = g.me.kills * 6 + (g.win ? 60 : 0) + (first ? 90 : 0)
  k.xp += xp
  p.cash += cash
  p.kills += g.me.kills
  p.heads += g.heads
  p.uses += g.uses
  p.best = Math.max(p.best, g.best)
  if (g.win) {
    k.wins++
    if (!g.me.deaths) p.clean = true
    if (first && section === 'story') p.done++
    if (first && section === 'trials') p.stars.push(index)
  }
  return { xp, cash, first }
}
