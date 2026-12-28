import { exhibit } from './landmarks.js'
import { segments } from './atlas.js'
import { cardPrint } from './stationery.js'
import { photoTable } from './table.js'
import * as T from 'three'
import { shift as board, myGoals, stopName } from './common.js'
import { city, shiftScenery, taxi, dieModel, mesh, print, lettering } from './models.js'
import { cityText, pos, nodes, data, jobs, label, colours } from './common.js'
const v = (x, y, z) => new T.Vector3(x, y, z)
const clamp = T.MathUtils.clamp
const gold = '#ffc552',
  cream = '#fff2cb',
  dark = '#142d59'
const block = new T.BoxGeometry(),
  disc = new T.CylinderGeometry(0.5, 0.5, 1, 32)
const ring = new T.RingGeometry(0.56, 0.647, 48)
const circle = new T.CircleGeometry(1, 36)
const basic = (color) => new T.MeshBasicMaterial({ color, side: T.DoubleSide })
function card(id, street, shift, classic) {
  const j = jobs[id],
    event = [...data.conditions, ...board.traffic, ...(data.classic?.events || [])].find((c) => c.id === id)
  const group = new T.Group()
  group.name = id
  const back = !(j || event)
  mesh(group, block, back ? dark : cream, 0, 0, 0, 1.27, 0.047, 1.72)
  print(
    group,
    1.27,
    1.72,
    0,
    0.026,
    0,
    (ctx, w, h) => {
      if (classic) return cardPrint(ctx, w, h, id, j, event)
      ctx.fillStyle = back ? (id === 'pile' ? '#c92328' : '#e1a41c') : cream
      ctx.fillRect(0, 0, w, h)
      ctx.lineWidth = 0.018
      ctx.strokeStyle = back ? gold : dark
      ctx.strokeRect(0.06, 0.06, w - 0.12, h - 0.12)
      if (back) {
        lettering(ctx, 'DESTINATION', w / 2, 0.49, 0.136, cream)
        lettering(ctx, 'LONDON', w / 2, 0.71, 0.218, gold)
        lettering(ctx, id === 'pile' ? 'FARES' : 'CITY', w / 2, 1.26, 0.16, cream)
        for (let i = 0; i < 9; i++) {
          ctx.fillStyle = gold
          ctx.fillRect(0.188 + i * 0.1, 0.96 + (i % 2) * 0.079, 0.08, 0.08)
        }
      } else {
        ctx.fillStyle = j ? dark : '#b9442c'
        ctx.fillRect(0.083, 0.083, w - 0.166, 0.3)
        lettering(
          ctx,
          j?.amount ? 'DESTINATION' : id[0] === 'L' ? 'TRAFFIC LIGHT' : j ? 'JOB ' + id : 'CITY ' + id,
          w / 2,
          0.24,
          0.124,
          cream,
        )
        if (j && shift) {
          lettering(ctx, label(j.dropoff), w / 2, 0.7, 0.22, dark, 1.07)
          lettering(ctx, j.amount ? 'LONDON' : 'via ' + label(j.pickup), w / 2, 1, 0.138, dark, 1.05)
          lettering(ctx, '£' + board.tickets[id].amount, w / 2, 1.36, 0.24, '#bb352b')
        } else if (j) {
          lettering(ctx, label(j.pickup), w / 2, 0.64, 0.149, dark, 1.04)
          lettering(ctx, '↓', w / 2, 0.86, 0.204, '#c76d28')
          lettering(ctx, label(j.dropoff), w / 2, 1.07, 0.149, dark, 1.04)
          lettering(ctx, '+' + j.credits + ' cr', w / 2, 1.398, 0.187, '#b9442c')
        } else {
          lettering(ctx, event.name, w / 2, 0.65, 0.169, dark, 1.05)
          const words = cityText(event, street).split(' ')
          for (let i = 0; i < words.length; i += 2)
            lettering(ctx, words.slice(i, i + 2).join(' '), w / 2, 0.89 + (0.151 * i) / 2, 0.115, dark, 1.03)
        }
      }
    },
    256,
  )
  return group
}
export function build(table, onAction, artwork = false) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' })
  const canvas = renderer.domElement
  // Resizing an existing WebKit WebGL drawing buffer can leave a blank layer
  // on rotation. Keep its allocation and change the visible viewport instead.
  const stableBuffer = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium/.test(navigator.userAgent)
  const side = Math.max(innerWidth, innerHeight, 900)
  const pixelRatio = Math.min(
    devicePixelRatio,
    stableBuffer ? Math.min(2, 2048 / side) : innerWidth < 750 ? 2.5 : 2,
  )
  canvas.setAttribute('aria-label', 'Destination London 3D tabletop')
  table.append(canvas)
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 140)
  const surface = new T.Group()
  scene.add(surface)
  scene.add(new T.HemisphereLight(0xfffae5, 0xa1bdb7, 1.84))
  const sun = new T.DirectionalLight(0xffedce, 2.26)
  sun.position.set(-9, 17, 8)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 0.1, far: 46 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.00035
  sun.shadow.normalBias = 0.017
  sun.shadow.radius = 3
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  scene.add(sun)
  const ground = mesh(
    scene,
    new T.PlaneGeometry(100, 100),
    new T.ShadowMaterial({ opacity: 0.31 }),
    0,
    -0.65,
    0,
  )
  ground.rotation.x = -Math.PI / 2
  ground.castShadow = false
  const oldCity = new T.Group()
  surface.add(oldCity)
  const signs = city(oldCity)
  const classicCity = photoTable(surface, invalidate, renderer.capabilities.maxTextureSize, () =>
    onAction('lost'),
  )
  const scenery = shiftScenery(surface)
  const markers = oldCity.children.filter((o) => o.name === 'stop-number')
  const buildings = oldCity.children.filter((m) => m.userData.places?.some(Boolean))
  const die = dieModel()
  const second = dieModel()
  surface.add(die, second)
  const dieFace = [
    [0, 0],
    [0, 0],
    [-Math.PI / 2, 0],
    [0, Math.PI / 2],
    [0, -Math.PI / 2],
    [Math.PI / 2, 0],
    [Math.PI, 0],
  ]
  function poseDie(value, t = 1, faces) {
    const classic = classicCity.visible
    if (classic) {
      const dice = faces || [value]
      second.visible = dice.length === 2
      for (const [i, face] of dice.entries()) {
        const obj = i ? second : die,
          f = 1 - t
        const [rx, rz] = dieFace[face]
        obj.position.set(
          (i ? 1 : -1) * (second.visible ? 0.84 : 0) + f * 0.9,
          0.13 + 2.2 * Math.abs(Math.sin(3 * Math.PI * t)) * f,
          8.14 - f * 1.4,
        )
        obj.rotation.set(rx + Math.PI * 4 * f * f, 0.2 + Math.PI * 2 * f, rz + Math.PI * 3 * f * f, 'YXZ')
        obj.scale.setScalar(1.37 + f * 0.46)
      }
      return
    }
    second.visible = false
    const [rx, rz] = dieFace[value],
      f = 1 - t
    const bounce = Math.abs(Math.sin(t * Math.PI * 3)) * f
    die.position.set(6.61 - 1.1 * f, -0.04 + 1.16 + 2.36 * bounce, -4.79 + 0.68 * f)
    die.rotation.set(rx + Math.PI * 4 * f * f, 0.23 + Math.PI * 2 * f, rz + Math.PI * 3 * f * f, 'YXZ')
    die.scale.setScalar(1.59 + bounce * 0.65)
  }
  let trip, rolling, preview
  const classicRing = new T.RingGeometry(0.268, 0.385, 32),
    normalRing = new T.RingGeometry(0.118, 0.353, 24)
  const tiles = Object.entries(data.squares).map(
    ([
      id,
      {
        at: [x, z],
      },
    ]) => {
      const tile = mesh(surface, normalRing, basic('#ff8c00'), x, 0.367, z)
      if (data.classic?.squares[id]) tile.geometry = classicRing
      tile.rotation.x = -Math.PI / 2
      tile.castShadow = false
      return { id, tile }
    },
  )
  function showRoute(route = []) {
    const ends = new Set(!trip && !g?.paused && g?.me === g?.actor ? g?.plans?.map((o) => o.to) : [])
    tiles.forEach(({ id, tile }) => {
      const chosen = route.includes(id)
      tile.visible = chosen || ends.has(id)
      tile.material.color.set(chosen ? '#ff8c00' : '#3eface')
      tile.scale.setScalar((ends.has(id) ? 1.28 : 1) * (g?.classic ? 0.82 : 1))
    })
    invalidate()
  }
  const roadCurves = new Map()
  if (data.classic)
    for (const { from, to, c, d } of segments(data.classic)) {
      const vec = ([x, y]) => v((x - 385) / 31.5, 0.354, (y - 224) / 31.5)
      roadCurves.set(from + ':' + to, [vec(c), vec(d)])
      roadCurves.set(to + ':' + from, [vec(d), vec(c)])
    }
  function travel(ride) {
    const car = cars[g.players[ride.seat].colour]
    transitions.delete(car)
    trip = {
      ride,
      car,
      start: performance.now(),
      heading: car.rotation.y,
      before: { ...goal },
      path: [
        car.position.clone(),
        ...ride.steps.map((id) => {
          const [x, z] = pos(id)
          return v(x, 0.354, z)
        }),
      ],
    }
    if (g.classic) {
      trip.curves = ride.steps.map((id, i) => {
        const pair = roadCurves.get((i ? ride.steps[i - 1] : ride.from) + ':' + id)
        return pair && new T.CubicBezierCurve3(trip.path[i], pair[0], pair[1], trip.path[i + 1])
      })
    }
    showRoute(ride.steps)
    invalidate()
  }
  function animateTrip(now) {
    const { ride, car, start, path } = trip
    const elapsed = now - start
    if (ride.die && !ride.flex) poseDie(ride.die, 1, ride.faces)
    let t = Math.max(0, elapsed)
    if (ride.pickup != null) t -= clamp(t - ride.pickup * 500, 0, 650)
    const k = Math.min(Math.floor(t / 500), path.length - 2)
    if (!manual && !settings.follow) {
      const enter = clamp(elapsed / 660, 0, 1)
      const mix = enter * enter * (3 - 2 * enter)
      goal.zoom = T.MathUtils.lerp(trip.before.zoom, 1.73, mix)
      goal.x = T.MathUtils.lerp(trip.before.x, car.position.x, mix)
      goal.z = T.MathUtils.lerp(trip.before.z, car.position.z, mix)
    }
    if (k >= 0) {
      const a = path[k],
        b = path[k + 1],
        frac = clamp(t / 500 - k, 0, 1)
      const angle = (a, b) => Math.atan2(a.z - b.z, b.x - a.x)
      const curve = trip.curves?.[k],
        prior = trip.curves?.[k - 1]
      const direction = (curve, u) => {
        const tangent = curve.getTangent(u)
        return Math.atan2(-tangent.z, tangent.x)
      }
      const end = curve ? direction(curve, frac) : angle(a, b)
      const begin = prior ? direction(prior, 1) : k ? angle(path[k - 1], a) : trip.heading
      const mix = Math.min(1, frac * 3)
      car.rotation.y =
        begin + Math.atan2(Math.sin(end - begin), Math.cos(end - begin)) * mix * mix * (3 - 2 * mix)
      if (curve) curve.getPoint(frac, car.position)
      else car.position.lerpVectors(a, b, frac - 0.082 * Math.sin(frac * Math.PI * 2))
      if (settings.follow && !manual) {
        goal.x = car.position.x
        goal.z = car.position.z
      }
    }
    renderer.shadowMap.needsUpdate = true
    animating = true
  }

  const cars = colours.map((_, i) => {
    const car = taxi(i)
    const shadow = mesh(
      car,
      circle,
      new T.MeshBasicMaterial({ color: 0x000000, opacity: 0.21, transparent: true, depthWrite: false }),
      0,
      0.005,
      0,
      0.44,
      0.24,
      1,
    )
    shadow.rotation.x = -Math.PI / 2
    surface.add(car)
    return car
  })
  const tags = document.createElement('div')
  tags.id = 'tags'
  table.append(tags)
  const stops = [
    ...data.nodes,
    ...Object.entries(data.classic?.squares || {})
      .filter(([id, s]) => s.building || id === 'rank' || id === 'garage')
      .map(([id]) => ({ id, photo: true })),
  ].map((n) => {
    const [x, z] = pos(n.id)
    const glow = mesh(surface, ring, basic(gold), x, 0.365, z)
    if (n.photo) glow.scale.setScalar(0.64)
    glow.rotation.x = -Math.PI / 2
    glow.castShadow = false
    const tag = document.createElement('span')
    tag.dataset.node = n.id
    tags.append(tag)
    return { photo: n.photo, id: n.id, point: v(x, 0.39, z), glow, tag }
  })
  const cards = new Map()
  function getCard(id) {
    const key = (classicCity.visible ? 'classic:' : '') + id
    if (!cards.has(key)) {
      const obj = card(id, g?.street, g?.shift, classicCity.visible)
      surface.add(obj)
      cards.set(key, obj)
    }
    return cards.get(key)
  }
  const chips = Array.from({ length: 5 }, () => mesh(surface, disc, gold, 0, 0, 0, 0.43, 0.109, 0.43))
  const stacks = ['pile', 'city', 'done', 'past'].map((name, i) => {
    const group = new T.Group()
    group.name = name
    for (let j = 0; j < 5; j++) mesh(group, block, j % 2 ? cream : dark, 0, -0.03 * j, 0, 1.26, 0.03, 1.7)
    surface.add(group)
    return group
  })
  const counter = mesh(surface, disc, '#c53c28', 0, 0, 0, 0.4, 0.14, 0.4)
  const rail = print(surface, 5, 0.54, 5.1, 0.14, 6.82, (p, w, h) => {
    p.fillStyle = dark
    p.beginPath()
    p.roundRect(0, 0, w, h, 0.19)
    p.fill()
    for (let i = 0; i < 8; i++) lettering(p, String(i + 1), 0.39 + i * 0.6, 0.3, 0.33, cream)
  })
  const seats = colours.map((c, i) => {
    const tray = mesh(surface, block, c, 0, -0.394, 0, 1.59, 0.18, 2.09)
    tray.name = 'Seat ' + (i + 1)
    const badge = print(
      surface,
      1.44,
      1.88,
      0,
      -0.299,
      0,
      (ctx, w, h) => {
        ctx.fillStyle = dark
        ctx.fillRect(0, 0, w, h)
        lettering(ctx, 'TAXI', w / 2, 0.55, 0.23, cream)
        lettering(ctx, String(i + 1), w / 2, 1.18, 0.61, gold)
      },
      192,
    )
    return { tray, badge }
  })
  let g,
    settings = {},
    selected,
    dragging,
    bottom = 0,
    mode = 'home',
    lastTime = 0,
    animating = false,
    raf = 0,
    slow = 0
  const view = { yaw: 0, tilt: 0.92, zoom: 1, x: 0, z: 0 },
    goal = { ...view }
  const transitions = new Map(),
    projected = new Map()
  let shuffleStart = null
  const reward = mesh(surface, disc, gold, 0, 0, 0, 0.55, 0.12, 0.55)
  reward.visible = false
  const routeIds = (a, b) => {
    const street = data.streets.find((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a))
    return street?.a === a ? street.ids : street?.ids.slice().reverse()
  }
  let portraitView = innerHeight > innerWidth,
    unit = 1,
    frame = { x: 0, y: 0, w: 1, h: 1 }
  const screen = (point) => {
    const p = point.clone().project(camera)
    return { x: ((p.x + 1) * innerWidth) / 2, y: ((1 - p.y) * innerHeight) / 2 }
  }
  function invalidate() {
    if (!raf) raf = requestAnimationFrame(draw)
  }
  function layout() {
    const w = innerWidth,
      h = innerHeight,
      portrait = h > w,
      compact = !portrait && h <= 590
    if (portraitView !== portrait && mode === 'play' && !manual) goal.yaw = portrait ? -Math.PI / 2 : 0
    portraitView = portrait
    if (artwork) {
      frame = { x: w * 0.5, y: h * 0.51, w: w * 0.9, h: h * 0.95 }
      return
    }
    if (mode === 'home') {
      if (portrait) {
        const top = document.querySelector('.facts')?.getBoundingClientRect().bottom || h * 0.3
        const end = document.querySelector('.hero .stack')?.getBoundingClientRect().top || h * 0.77
        frame = { x: w * 0.5, y: (top + end) / 2, w: w * 0.91, h: (end - top) * 0.99 }
      } else frame = { x: w * 0.69, y: h * 0.524, w: w * 0.555, h: h * 0.98 }
    } else {
      const top = portrait ? 119 : compact ? 52 : 68
      const right = compact ? (g?.shift ? Math.min(310, w * 0.44) + 20 : 273) : portrait ? 0 : 61
      const left = compact ? 52 : 0
      const end = h - (compact ? 0 : bottom)
      const tight = portrait && h < 700
      frame = {
        x: (w + left - right) / 2 + (portrait ? 9 : 0),
        y: (end + top) / 2,
        w: w - right - left - (portrait ? 16 : 0),
        h: Math.max(120, end - top),
      }
      if (tight) frame.y -= 2
    }
  }
  function cameraPose() {
    const { x, z, zoom, yaw, tilt } = view
    const w = innerWidth,
      h = innerHeight
    const cs = Math.abs(Math.cos(yaw)),
      sn = Math.abs(Math.sin(yaw))
    const dw = mode === 'home' ? 21.5 : classicCity.visible ? 25.4 : 24.7,
      dh = mode === 'home' ? 15.4 : 18.1
    unit =
      Math.min(frame.w / (cs * dw + sn * dh), frame.h / ((sn * dw + cs * dh) * Math.sin(tilt) + 1.3)) * zoom
    camera.position.set(
      x + 42 * Math.cos(tilt) * Math.sin(yaw),
      42 * Math.sin(tilt),
      z + 42 * Math.cos(tilt) * Math.cos(yaw),
    )
    camera.lookAt(x, 0, z)
    Object.assign(camera, {
      left: -frame.x / unit,
      right: (w - frame.x) / unit,
      top: frame.y / unit,
      bottom: (frame.y - h) / unit,
    })
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  function shift(obj, dest, kind, from) {
    const old = transitions.get(obj)
    if (!from && old?.dest.equals(dest)) return
    if (from) obj.position.copy(from)
    if (obj.position.distanceTo(dest) < 0.005) {
      transitions.delete(obj)
      return
    }
    if (settings.motion && kind) {
      transitions.set(obj, {
        start: performance.now(),
        from: obj.position.clone(),
        dest,
        kind,
        duration: kind === 'deal' ? 680 : 500,
      })
    } else {
      obj.position.copy(dest)
      transitions.delete(obj)
      obj.rotation.x = 0
    }
  }
  function refreshPieces(previous) {
    const playing = mode === 'play'
    const photo = !!(data.classic && (playing ? g.classic : (g?.classic ?? true)))
    classicCity.visible = photo
    oldCity.visible = !photo
    scenery.visible = !photo && (!playing || !!g.shift)
    const goals = myGoals(g)
    const players = playing
      ? g.players
      : colours.map((_, i) => ({
          colour: i,
          node: ['waterloo', 'southbank', 'bank', 'tower', 'westminster', 'nottinghill'][i],
        }))
    const current = players[g?.actor]
    const j = jobs[current?.job]
    const target = j?.[current?.onboard || (g?.street && current?.node === j?.pickup) ? 'dropoff' : 'pickup']
    const legal = g?.options.filter((o) => o.to) || []
    die.visible = !playing || !!g.street
    if (!trip) {
      poseDie(g?.roll?.die || g?.ride?.die || 5, 1, (g?.roll || g?.ride)?.faces)
      showRoute(g?.street ? preview : legal.flatMap((o) => routeIds(current.node, o.to)))
    }
    projected.clear()
    for (const [i, s] of stops.entries()) {
      s.tag.hidden =
        photo !== !!s.photo ||
        (photo &&
          !(
            goals.includes(s.id) ||
            s.id === selected ||
            (!g?.roll && (s.id === 'rank' || s.id === 'garage'))
          ))
      if (photo !== !!s.photo) {
        s.glow.visible = false
        continue
      }
      const move = legal.find((o) => o.to === s.id),
        active = current?.node === s.id
      s.glow.visible =
        playing && !!(move || active || s.id === target || goals.includes(s.id) || s.id === selected)
      s.glow.material.color.set(
        s.id === selected
          ? '#ffffff'
          : s.id === target || goals.includes(s.id)
            ? '#ff794f'
            : move
              ? gold
              : '#8effd8',
      )
      s.tag.textContent = (move ? move.cost + ' · ' : '') + (g?.shift ? stopName(s.id) : label(s.id))
      s.tag.className = move
        ? 'legal'
        : active
          ? 'here'
          : s.id === target || goals.includes(s.id)
            ? 'target'
            : ''
      if (signs[i]) signs[i].visible = !playing
    }
    tags.hidden = !playing
    for (const car of cars) car.visible = false
    for (const [i, p] of players.entries()) {
      const car = cars[p.colour],
        [x, z] = pos(p.node)
      car.visible = true
      const peers = players.filter((o) => o.node === p.node),
        slot = peers.indexOf(p)
      const many = peers.length > 1
      const dx = many ? ((slot % 2) - 0.5) * 0.75 : 0
      const dz = many ? (Math.floor(slot / 2) - (Math.ceil(peers.length / 2) - 1) / 2) * 0.49 : 0
      const moved = previous?.players[i]?.node && previous.players[i].node !== p.node
      const showCab = !playing && i < 2
      const dest =
        photo && !playing && !showCab
          ? v(
              ...[
                [-5, 0.35, -4.14],
                [2.4, 0.35, 4.94],
                [5, 0.35, -2.01],
                [-7, 0.35, 3.15],
              ][i - 2],
            )
          : showCab
            ? v(i === 0 ? (photo ? -0.51 : -1.45) : photo ? 4.45 : 2.09, 0.35, photo ? 5.18 : 5.56)
            : v(x + dx, 0.35 + (selected === p.node ? 0.14 : 0), z + dz)
      if (moved && !g.street) car.rotation.y = Math.atan2(car.position.z - dest.z, dest.x - car.position.x)
      else if (!previous?.round || !playing) car.rotation.y = [0.16, -0.24, 0.15, 1.26, 0.23, 1.57][p.colour]
      if (showCab) car.rotation.y = i === 0 ? -1.34 : -1.69
      car.scale.setScalar(
        showCab ? (photo ? 2.27 : 4.35) : many ? 0.86 : playing ? (photo ? 1.06 : 1.43) : photo ? 1.18 : 1.93,
      )
      if (car !== dragging && car !== trip?.car) {
        const via = moved && !g.street ? routeIds(previous.players[i].node, p.node) : null
        if (via && settings.motion) {
          const path = [
            car.position.clone(),
            ...via.slice(1, -1).map((id) => {
              const [u, w] = pos(id)
              return v(u, 0.354, w)
            }),
            dest,
          ]
          transitions.set(car, {
            start: performance.now(),
            duration: 500 * (path.length - 1),
            dest,
            path,
            kind: 'road',
          })
        } else shift(car, dest, playing && previous?.round && !moved ? 'drive' : null)
      }
      const { tray, badge } = seats[p.colour]
      const tx = (i % 2 ? 1 : -1) * (photo ? 11.79 : 11.43),
        tz = -4.2 + Math.floor(i / 2) * 4.2
      tray.position.set(tx, -0.394, tz)
      badge.position.set(tx, -0.299, tz)
    }
    seats.forEach(({ tray, badge }, i) => (tray.visible = badge.visible = playing && cars[i].visible))
    const shown = new Set()
    function place(id, x, z, y, kind, act) {
      const obj = getCard(id)
      const incoming = !obj.visible || !obj.userData.at
      if (incoming) obj.rotation.set(0, 0, 0)
      shown.add(obj)
      obj.visible = true
      obj.userData = { at: true, act }
      shift(
        obj,
        v(x, y, z),
        playing && (!incoming || kind) ? kind : null,
        incoming && playing && kind ? v(kind === 'flip' ? 7.7 : -8, -0.24, -8.42) : null,
      )
      if (!playing) {
        obj.position.set(x, y, z)
        obj.rotation.y = id === 'pile' ? -0.16 : 0.17
      } else obj.rotation.y = photo && id === 'pile' ? -Math.PI / 2 : 0
    }
    if (playing) {
      if (settings.motion && !previous?.round && g.round === 1) shuffleStart = performance.now()
      if (settings.motion && previous?.done && previous.done.length < g.done.length) {
        const driver = g.players[previous.actor],
          [x, z] = pos(driver.node)
        const dest = seats[driver.colour].tray.position
        reward.visible = true
        shift(reward, v(dest.x, 0.2, dest.z), 'reward', v(x, 0.94, z))
      }
      if (g.remaining) place('pile', photo ? -7.8 : -8, -8.49, -0.25, null, 'pile')
      if (g.past.length) place(g.past.at(-1), -9.68, -8.49, -0.25, 'take', 'past')
      const cityLeft = g.classic
        ? 30 - g.past.length - Number(!!g.condition)
        : g.shift
          ? 8 - g.past.length - Number(!!g.condition)
          : 12 - g.round
      stacks.forEach((obj, i) => {
        obj.visible = !![g.remaining, cityLeft, g.done.length, g.past.length][i]
        obj.position.set([photo ? -7.8 : -8, 7.8, 9.47, -9.68][i], -0.315, -8.49)
        obj.rotation.y = photo && !i ? -Math.PI / 2 : 0
        obj.scale.y = [g.remaining / 14, cityLeft / 6, g.done.length / 14, g.past.length / 6][i]
      })
      if (cityLeft) place('city', 7.8, -8.49, -0.25, null, 'condition')
      if (g.condition) place(g.condition.id, 6.23, -8.49, -0.22, 'flip', 'condition')
      if (g.shift)
        g.players[g.me]?.hand?.forEach((id, i) =>
          place(id, (i - 1) * 1.62, -8.48, -0.23, 'deal', 'card:' + id),
        )
      g.market.forEach((id, i) =>
        place(id, (i - (g.market.length - 1) / 2) * 1.59 - 0.66, -8.48, -0.23, 'deal', 'card:' + id),
      )
      g.players.forEach((p, i) => {
        if (!p.job) return
        const a = seats[p.colour].tray.position
        place(p.job, a.x, a.z, -0.225, 'take', 'card:' + p.job)
      })
      if (g.done.length) place(g.done.at(-1), 9.47, -8.48, -0.27, 'take', 'done')
    } else {
      stacks.forEach((s) => (s.visible = false))
      if (!photo) {
        place('pile', -7.1, 6.9, 0.19)
        place('city', -5.72, 7.14, 0.24)
      }
    }
    for (const obj of cards.values())
      if (!shown.has(obj)) {
        obj.visible = false
        obj.userData.at = false
        transitions.delete(obj)
      }
    counter.visible = rail.visible = playing && !g.shift
    if (rail.visible)
      shift(counter, v(2.99 + (g.round - 1) * 0.6, 0.24, 6.82), previous?.round ? 'take' : null)
    chips.forEach((chip, i) => {
      chip.visible =
        !photo && playing && g.phase === 'travel' && (g.shift ? i < current.fuel : !g.street && i < 4)
      if (chip.visible) {
        const p = seats[current.colour].tray.position
        shift(
          chip,
          v(p.x + (i - (g.shift ? 2 : 1.5)) * 0.43, -0.18, p.z + (i < g.ap ? 1.47 : -1.47)),
          previous?.round ? 'take' : null,
        )
      }
    })
    renderer.shadowMap.needsUpdate = true
    invalidate()
  }
  function draw(now) {
    raf = 0
    if (settings.flat || document.hidden || (classicCity.visible && classicCity.userData.loading)) return
    const dt = Math.min(0.1, (now - lastTime) / 1000 || 0.016)
    if (animating && dt > 0.043) slow++
    else slow = Math.max(0, slow - 1)
    if (!stableBuffer && slow > 15 && renderer.getPixelRatio() > 1.25) {
      renderer.setPixelRatio(1.25)
      slow = 0
    }
    lastTime = now
    animating = false
    for (const key of Object.keys(view)) {
      if (!settings.motion || Math.abs(view[key] - goal[key]) < 0.0005) view[key] = goal[key]
      else {
        view[key] += (goal[key] - view[key]) * (1 - Math.exp(-dt * 11))
        animating = true
      }
    }
    for (const [obj, t] of transitions) {
      const f = settings.motion ? clamp((now - t.start) / t.duration, 0, 1) : 1
      const lift = Math.sin(f * Math.PI)
      if (t.path) {
        const prog = f * (t.path.length - 1),
          k = Math.min(t.path.length - 2, Math.floor(prog))
        const a = t.path[k],
          b = t.path[k + 1]
        obj.position.lerpVectors(a, b, prog - k)
        obj.rotation.y = Math.atan2(a.z - b.z, b.x - a.x)
      } else obj.position.lerpVectors(t.from, t.dest, f * f * (3 - 2 * f))
      obj.position.y += lift * (t.path || t.kind === 'drive' ? 0 : 1.14)
      if (t.kind === 'deal' || t.kind === 'flip') obj.rotation.x = (g?.classic ? 0.38 : Math.PI) * (1 - f)
      if (t.kind === 'deal') obj.rotation.z = 0.24 * Math.sin(4 * Math.PI * f) * lift
      if (f >= 1) {
        if (obj === reward) obj.visible = false
        transitions.delete(obj)
        renderer.shadowMap.needsUpdate = true
      } else animating = true
    }
    if (rolling) {
      const f = clamp((now - rolling.start) / 980, 0, 1)
      poseDie(rolling.die, f, rolling.faces)
      renderer.shadowMap.needsUpdate = true
      if (f === 1) rolling = null
      else animating = true
    }
    if (trip) animateTrip(now)
    if (shuffleStart !== null) {
      const f = clamp((now - shuffleStart) / 600, 0, 1)
      for (const deck of stacks.slice(0, 2)) {
        deck.children.forEach((piece, i) => {
          piece.position.x = (i % 2 ? 1 : -1) * 0.61 * Math.sin(f * 3 * Math.PI) * Math.sin(f * Math.PI)
          piece.rotation.y = piece.position.x * 0.27
        })
      }
      if (f === 1) shuffleStart = null
      else animating = true
    }
    cameraPose()
    if (classicCity.visible) classicCity.userData.orient?.(view.yaw)
    if (mode === 'play') {
      for (const marker of markers) marker.rotation.set(-Math.PI / 2, view.yaw, 0, 'YXZ')
      const d = screen(die.position)
      canvas.dataset.die = [Math.round(d.x), Math.round(d.y)].join(',')
      const labels = []
      for (const s of stops) {
        if (!!s.photo !== classicCity.visible) continue
        const p = screen(s.point)
        projected.set(s.id, p)
        if (s.tag.hidden) continue
        if (s.photo) {
          const visible =
            p.x >= 0 &&
            p.x <= innerWidth &&
            p.y >= (portraitView ? 112 : 51) &&
            p.y < innerHeight - (!portraitView && innerHeight <= 590 ? 0 : bottom) - 12
          if (!visible) {
            s.tag.style.visibility = 'hidden'
            continue
          }
          labels.push(s.tag)
        }
        const size = clamp(unit * 0.41, unit < 13 ? 10 : 12, 19)
        const width = unit * (s.photo ? 4.6 : 2.84)
        const shrink = Math.min(
          1,
          width /
            ((s.photo ? Math.min(12, s.tag.textContent.length) : s.tag.textContent.length) * size * 0.494 +
              size * 0.6),
        )
        s.tag.style.cssText =
          '--shrink:' +
          shrink +
          ';font-size:' +
          size +
          'px;left:' +
          p.x +
          'px;top:' +
          (p.y + Math.max(10, unit * 0.52)) +
          'px'
      }
      if (labels.length) arrangeLabels(labels)
    }
    renderer.render(scene, camera)
    if (artwork) canvas.dataset.rendered = 'true'
    if (animating) raf = requestAnimationFrame(draw)
    else if (renderer.getPixelRatio() !== pixelRatio) {
      renderer.setPixelRatio(pixelRatio)
      slow = 0
      invalidate()
    }
  }
  // Read all label bounds together. Separate adjacent destinations at phone scale
  // without moving their rings, which mark the exact squares.
  function arrangeLabels(labels) {
    const boxes = labels.map((tag) => tag.getBoundingClientRect())
    const placed = []
    boxes.forEach((r, i) => {
      if (r.right < 0 || r.left > innerWidth || r.bottom < 0 || r.top > innerHeight) return
      const left = clamp(r.left, 5, innerWidth - r.width - 5)
      const right = left + r.width
      const neighbours = placed.filter((b) => b.left < right + 4 && b.right + 4 > left)
      const choices = [r.top, ...neighbours.flatMap((b) => [b.top - r.height - 4, b.bottom + 4])]
      choices.sort((a, b) => Math.abs(a - r.top) - Math.abs(b - r.top))
      const top =
        choices.find((y) => neighbours.every((b) => y + r.height + 3 <= b.top || b.bottom + 3 <= y)) ?? r.top
      placed.push({ left, right, top, bottom: top + r.height })
      labels[i].style.translate = left - r.left + 'px ' + (top - r.top) + 'px'
    })
  }
  function resize(height = bottom) {
    bottom = height
    layout()
    if (stableBuffer) {
      const length = Math.max(side, innerWidth, innerHeight)
      const scale = side / length
      canvas.style.width = canvas.style.height = length + 'px'
      const viewport = [0, side - innerHeight * scale, innerWidth * scale, innerHeight * scale]
      renderer.setViewport(...viewport)
      renderer.setScissor(...viewport)
      renderer.setScissorTest(true)
    } else if (
      canvas.width !== Math.floor(innerWidth * renderer.getPixelRatio()) ||
      canvas.height !== Math.floor(innerHeight * renderer.getPixelRatio())
    ) {
      renderer.setSize(innerWidth, innerHeight, false)
    }
    invalidate()
  }
  function control(action, id) {
    if (action === 'reset')
      Object.assign(goal, {
        yaw: innerHeight > innerWidth ? -Math.PI / 2 : 0,
        tilt: g?.classic ? 0.935 : 1.015,
        zoom: 1,
        x: 0,
        z: 0,
      })
    if (action === 'angle') goal.tilt = goal.tilt > 1.41 ? 0.87 : 1.57
    if (action === 'rotate') goal.yaw += Math.PI / 4
    if (action === 'zoomIn' || action === 'zoomOut')
      goal.zoom = clamp(goal.zoom * (action === 'zoomIn' ? 1.35 : 1 / 1.35), 0.59, 5.8)
    if (action === 'building') {
      const [x, z] = data.classic?.squares[id]?.building || data.landmarks[id]?.at || pos(id)
      Object.assign(goal, { x, z, zoom: 3, tilt: 0.79 })
    }
    if (action === 'focus') {
      const [x, z] = pos(id)
      Object.assign(goal, { x, z, zoom: 2.35 })
    }
    invalidate()
  }
  const pointers = new Map()
  let start,
    held,
    holdTimer,
    manual = false,
    followEnabled = false
  function closest(x, y, allowedOnly = false) {
    let best,
      dist = Infinity
    for (const [id, p] of projected) {
      if (allowedOnly && !g.options.some((o) => o.to === id)) continue
      const d = Math.hypot(x - p.x, y - p.y)
      if (d < dist && d < Math.max(22, unit * 0.85)) {
        best = id
        dist = d
      }
    }
    return best
  }
  function hit(x, y) {
    const ray = new T.Raycaster()
    ray.setFromCamera(new T.Vector2((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera)
    const dp = screen(die.position)
    if (die.visible && (ray.intersectObject(die, true).length || Math.hypot(x - dp.x, y - dp.y) < 22))
      return 'roll'
    if (second.visible && ray.intersectObject(second, true).length) return 'roll'
    for (const card of cards.values())
      if (card.visible && ray.intersectObject(card, true).length) return card.userData.act
    for (const p of g.players)
      if (cars[p.colour] !== dragging && ray.intersectObject(cars[p.colour], true).length)
        return g.classic || nodes[p.node] ? 'stop:' + p.node : 'locate:' + g.players.indexOf(p)
    if (counter.visible && ray.intersectObject(counter).length) return 'players'
    if (chips.some((chip) => chip.visible && ray.intersectObject(chip).length)) return 'players'
    for (const [i, p] of g.players.entries())
      if (ray.intersectObject(seats[p.colour].tray).length) return 'locate:' + i
    const tag = stops.find((stop) => {
      const r = stop.tag.getBoundingClientRect()
      return r.left <= x && x < r.right && r.top <= y && y < r.bottom
    })
    if (!tag && !g.paused && g.roll && g.actor === g.me && !trip) {
      const choices = g.plans
        .filter((o) => !nodes[o.to])
        .map((o) => {
          const [u, w] = pos(o.to),
            p = screen(v(u, 0.367, w))
          return { id: o.to, d: Math.hypot(p.x - x, p.y - y) }
        })
        .sort((a, b) => a.d - b.d)
      if (choices[0]?.d < Math.max(12, unit * 0.55)) return 'square:' + choices[0].id
    }
    if (!tag) {
      if (scenery.visible) {
        const service = ray
          .intersectObject(scenery, true)
          .find((h) => h.object.userData.places?.[h.instanceId])
        if (service) return 'inspect:' + service.object.userData.places[service.instanceId]
      }
      if (g.classic) {
        const stop = stops.find((s) => {
          if (!s.photo) return false
          const p = projected.get(s.id)
          return p && Math.hypot(p.x - x, p.y - y) < Math.max(9, unit * 0.34)
        })
        if (stop) return 'stop:' + stop.id
        for (const h of ray.intersectObject(classicCity, true)) {
          const id = h.object.userData.stop || h.object.userData.places?.[h.instanceId]
          if (h.object.userData.paper) return g.me >= 0 ? 'dashboard' : 'players'
          if (id) return 'building:' + id
        }
        return
      }
      const building = ray
        .intersectObjects(buildings, false)
        .find((h) => h.object.userData.places[h.instanceId])
      if (building) return 'building:' + building.object.userData.places[building.instanceId]
    }
    const id = tag?.id || closest(x, y)
    if (id) return 'stop:' + id
  }
  const point = (e) => ({ x: e.clientX, y: e.clientY })
  function cancelDrag() {
    if (dragging) {
      dragging = null
      refreshPieces(g)
    }
  }
  function pan(dx, dy) {
    const b = dy / Math.sin(view.tilt),
      cs = Math.cos(view.yaw),
      sn = Math.sin(view.yaw)
    goal.x = clamp(goal.x - (dx * cs + b * sn) / unit, -13, 13)
    goal.z = clamp(goal.z - (-dx * sn + b * cs) / unit, -11, 11)
  }
  // Pointer release already handled this gesture. A synthetic click could land
  // on a control or backdrop in the dialog just opened underneath the finger.
  canvas.addEventListener(
    'touchend',
    (e) => {
      if (mode === 'play' && e.cancelable) e.preventDefault()
    },
    { passive: false },
  )
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.onpointerdown = (e) => {
    if (mode !== 'play') return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, point(e))
    clearTimeout(holdTimer)
    if (pointers.size > 1) {
      start = null
      cancelDrag()
      manual = true
      return
    }
    held = false
    const act = hit(e.clientX, e.clientY)
    start = { ...point(e), act, rev: g.rev, orbit: e.button === 2 || e.shiftKey }
    if (act && act !== 'roll')
      holdTimer = setTimeout(() => {
        held = true
        const [key, arg] = act.split(':')
        onAction(key === 'stop' ? 'inspect' : key, arg)
      }, 540)
  }
  canvas.onpointermove = (e) => {
    const old = pointers.get(e.pointerId)
    if (!old) return
    const p = point(e),
      dx = p.x - old.x,
      dy = p.y - old.y
    pointers.set(e.pointerId, p)
    if (pointers.size === 2) {
      const other = [...pointers.values()].find((o) => o !== p)
      const dist = (q) => Math.hypot(q.x - other.x, q.y - other.y)
      const angle = (q) => Math.atan2(q.y - other.y, q.x - other.x)
      if (dist(old) > 15) {
        goal.zoom = clamp((goal.zoom * dist(p)) / dist(old), 0.59, 5.8)
        const a = angle(p) - angle(old)
        goal.yaw += Math.atan2(Math.sin(a), Math.cos(a))
      }
      goal.tilt = clamp(goal.tilt + dy * 0.003, 0.44, 1.57)
      invalidate()
      return
    }
    if (!start || held || start.rev !== g.rev) return
    if (!start.moved && Math.hypot(p.x - start.x, p.y - start.y) < 8) return
    start.moved = true
    clearTimeout(holdTimer)
    const me = g.players[g.me]
    if (start.orbit) {
      goal.yaw -= dx * 0.008
      goal.tilt = clamp(goal.tilt + dy * 0.009, 0.44, 1.57)
    } else if (
      g.actor === g.me &&
      me &&
      (start.act === 'stop:' + me.node || start.act === 'locate:' + g.me) &&
      (g.options.some((o) => o.to) || g.plans?.length) &&
      !trip
    ) {
      dragging = cars[me.colour]
      transitions.delete(dragging)
      const ray = new T.Raycaster()
      ray.setFromCamera(new T.Vector2((p.x / innerWidth) * 2 - 1, 1 - (p.y / innerHeight) * 2), camera)
      ray.ray.intersectPlane(new T.Plane(v(0, 1, 0), -0.73), dragging.position)
    } else pan(dx, dy)
    manual = true
    invalidate()
  }
  function release(e) {
    clearTimeout(holdTimer)
    pointers.delete(e.pointerId)
    if (e.type === 'pointerup' && start && start.rev === g.rev && !held && !start.orbit) {
      if (dragging) {
        const over = hit(e.clientX, e.clientY)
        const id = over?.startsWith('stop:') ? over.slice(5) : null
        const to = id ? (g.options.some((o) => o.to === id) ? id : null) : closest(e.clientX, e.clientY, true)
        if (g.street) {
          const stop = over?.startsWith('building:') ? over.slice(9) : id || closest(e.clientX, e.clientY)
          if (over?.startsWith('square:')) onAction('square', over.slice(7))
          else if (stop) onAction('inspect', stop)
        } else if (to) onAction('move', to)
      } else if (!start.moved && start.act) onAction(...start.act.split(':'))
    }
    start = null
    cancelDrag()
  }
  canvas.onpointerup = canvas.onpointercancel = release
  canvas.onwheel = (e) => {
    if (mode !== 'play') return
    e.preventDefault()
    goal.zoom = clamp(goal.zoom * Math.exp(-e.deltaY * 0.0015), 0.59, 5.8)
    manual = true
    invalidate()
  }
  document.addEventListener('visibilitychange', invalidate)
  renderer.setPixelRatio(pixelRatio)
  if (stableBuffer) renderer.setSize(side, side, false)
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    onAction('lost')
  })
  return {
    exhibit,
    resize,
    travel,
    showRoute,
    rollDie(die, faces) {
      rolling = { die, faces, start: performance.now() }
      invalidate()
    },
    finishRide() {
      if (trip && !manual && !settings.follow) Object.assign(goal, trip.before)
      trip = null
    },
    control(action, id) {
      manual = action !== 'reset'
      control(action, id)
    },
    select(id) {
      selected = id
      refreshPieces(g)
    },
    update(next, prefs, route) {
      preview = route
      const previous = g
      if (g?.rev !== next?.rev) {
        clearTimeout(holdTimer)
        dragging = null
      }
      g = next
      settings = prefs
      if (prefs.follow !== followEnabled) {
        manual = false
        followEnabled = prefs.follow
        if (followEnabled) goal.zoom = 1
      }
      const nextMode = g?.round ? 'play' : 'home'
      if (mode !== nextMode || !previous) {
        mode = nextMode
        control('reset')
        if (mode === 'home') {
          Object.assign(goal, {
            yaw: data.classic ? -0.37 : -0.48,
            tilt: data.classic ? 0.65 : 0.72,
            zoom: innerHeight > innerWidth ? 1.05 : 1.06,
          })
          Object.assign(view, goal)
        }
      }
      if (
        mode === 'play' &&
        settings.follow &&
        !manual &&
        g.actor >= 0 &&
        (g.rev !== previous?.rev || g.actor !== previous?.actor || goal.zoom === 1)
      )
        control('focus', g.players[g.actor].node)
      refreshPieces(previous)
      layout()
    },
  }
}
