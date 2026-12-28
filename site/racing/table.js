import { colours, completed } from './circuit.mjs'
import { printTable, printedPoint, printedField, trackSample } from './printed.js'
import { rollMs, travelMs } from './book.mjs'
import { bettingKit } from './betting.js'
import * as T from 'three'
import { point, laneOffset, jumpHeight, traceRoute } from './course.mjs'
import { miniature, course, group, mesh, panel, ink, tau } from './models.js'

// Nose +1.005, tail -1.19. Centre the body on its base and leave a
// small gap even on the two short straights (4.88 / 5 per space).
export function fitRunner(m) {
  m.body.position.x = 0.0925
  m.root.scale.setScalar(((4.88 / 5) * 0.93) / 2.195)
}
const clamp = (n, a, b) => Math.max(a, Math.min(n, b))
function dispose(group) {
  group.removeFromParent()
  group.traverse((o) => {
    if (o.isInstancedMesh) o.dispose()
    else if (o.isMesh) {
      o.geometry.dispose()
      if (o.material.map && !o.material.userData.shared) o.material.map.dispose()
      o.material.dispose()
    }
  })
}
function paper(card) {
  return ink(256, 356, (c, w, h) => {
    if (!card) {
      c.fillStyle = '#151316'
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#a12024'
      c.beginPath()
      c.roundRect(12, 12, w - 24, h - 24, 10)
      c.fill()
      c.textAlign = 'center'
      c.fillStyle = '#fff8ee'
      ;['A', 'Really', 'Nasty', 'Card'].forEach((word, i) => {
        c.font = 'italic bold ' + (i ? 56 : 35) + 'px Georgia'
        c.fillText(word, 128, 86 + i * 57)
      })
      return
    }
    c.fillStyle = '#fff0ca'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#d9a45c'
    c.lineWidth = 6
    c.strokeRect(12, 12, w - 24, h - 24)
    c.lineWidth = 2
    c.strokeRect(22, 22, w - 44, h - 44)
    c.fillStyle = '#143932'
    c.textAlign = 'center'
    c.font = 'bold 18px Arial'
    c.fillText(card?.type.toUpperCase() || 'TACTICS', 128, 64)
    c.font = 'bold 86px Georgia'
    c.fillText(card?.symbol || '♞', 128, 180)
    c.font = 'bold 28px Georgia'
    card.name.split(' ').forEach((s, i) => c.fillText(s, 128, 233 + i * 34))
  })
}
export function makeTable(canvas, board, horses, cards, choose, settings) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'low-power',
  })
  const scene = new T.Scene(),
    hero = new T.PerspectiveCamera(33, 1, 0.1, 80),
    camera = new T.OrthographicCamera(-10, 10, 6, -6, 0.01, 90)
  scene.background = new T.Color('#092920')
  const sun = new T.DirectionalLight('#fff1ce', 2.25)
  sun.position.set(-7, 12, 5)
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 10, bottom: -10, near: 0.5, far: 37 })
  sun.castShadow = true
  sun.shadow.mapSize.set(1536, 1536)
  sun.shadow.normalBias = 0.014
  sun.shadow.bias = -0.0003
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const rim = new T.DirectionalLight('#ffe2a4', 1.25)
  rim.position.set(1, 4, -7)
  scene.add(sun, rim, new T.HemisphereLight('#fffdf1', '#dfad85', 1.45))
  const oldTable = group(scene)
  const printWidth =
    settings.light || navigator.deviceMemory <= 2
      ? 2048
      : Math.min(innerWidth, innerHeight) <= 760
        ? 3072
        : 4096
  const printed = printTable(
    scene,
    () => (dirty = true),
    Math.min(printWidth, renderer.capabilities.maxTextureSize),
  )
  const { stand, gantry, numbers, stops, front, stables, stewards, alignPrint, obstacles, wood } = course(
    oldTable,
    board,
  )
  scene.attach(wood)
  const [finishX, finishZ] = point(board, board.sectors)
  const targets = [],
    pieces = [],
    counter = [],
    dust = [],
    spent = []
  const backArt = paper(null)
  const faces = new Map()
  function artwork(card) {
    if (!card) return backArt
    if (!faces.has(card)) faces.set(card, paper(card))
    return faces.get(card)
  }
  let state = null,
    identity = '',
    deck,
    hand = [],
    stock,
    tray,
    kit,
    paid = 0,
    display,
    activeMove = '',
    motion = 0,
    dieStart = 0,
    dealt = 0,
    celebrate = 0,
    selected,
    locked = false
  const look = { x: 0, z: 0, yaw: 0, angle: 0.89, zoom: 1 }
  const goal = { ...look }
  let width,
    height,
    aspect = 1,
    dirty = true,
    low = false,
    frames = 0,
    slow = 0,
    last = 0
  // Opening a longer betting slip or a rival list must not rotate a phone's board.
  const portraitTable = () =>
    state?.cash && state.runners.length && innerWidth <= 760 ? innerHeight > innerWidth : aspect < 0.84
  // Display the two candidates just in front of the board, on the same wood.
  const paradeZ = 11.6
  const reset = () => {
    if (state?.phase === 'HORSE_SELECTION' && state.own)
      Object.assign(goal, {
        x: 0,
        z: state.circuit ? paradeZ - (portraitTable() ? 3.6 : 0.55) : 1.39,
        yaw: 0,
        angle: state.circuit ? 0.43 : 0.33,
        zoom: (portraitTable() ? 13.45 : 20.8) / 6.55,
      })
    else
      Object.assign(goal, {
        x: 0,
        z: 0,
        yaw: portraitTable() ? -Math.PI / 2 : 0,
        angle: portraitTable() ? 1.22 : 1.04,
        zoom: 1,
      })
    dirty = true
  }
  // Frame the course inside the space left for play. Extend the camera
  // over the margins so the same wooden table continues behind the controls.
  const surface = canvas.parentElement
  let left = 0,
    top = 0,
    screenWidth,
    screenHeight
  function resize() {
    const screen = canvas.getBoundingClientRect()
    const rect = surface.getBoundingClientRect()
    if (!rect.width || !rect.height || !screen.width || !screen.height) return
    left = rect.left - screen.left
    top = rect.top - screen.top
    screenWidth = screen.width
    screenHeight = screen.height
    width = rect.width
    height = rect.height
    aspect = width / height
    renderer.setPixelRatio(
      Math.min(
        devicePixelRatio,
        settings.light
          ? 1
          : low
            ? 1.35
            : Math.min(2.5, Math.max(1, Math.sqrt(3200000 / (screenWidth * screenHeight)))),
      ),
    )
    renderer.setSize(screenWidth, screenHeight, false)
    renderer.shadowMap.enabled = !(low || settings.light)
    hero.aspect = aspect
    hero.updateProjectionMatrix()
    if (!locked && !(settings.follow && state?.runners.length)) {
      reset()
      Object.assign(look, goal)
    }
    dirty = true
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  observer.observe(surface)
  resize()
  const pawn = (h, i) => {
    const m = miniature(
      scene,
      state?.circuit ? { ...h, color: colours[state.phase === 'HORSE_SELECTION' ? state.me : i] } : h,
      horses.indexOf(h),
      i + 1,
    )
    m.root.userData.hit = { i }
    targets.push(m.root)
    const ring = mesh(
      m.root,
      new T.RingGeometry(0.81, 0.87, 48),
      new T.MeshBasicMaterial({ color: '#ffda6c', side: T.DoubleSide }),
      0,
      0.018,
      0,
    )
    ring.rotation.x = -Math.PI / 2
    ring.scale.y = 0.45
    m.ring = ring
    pieces.push(m)
    return m
  }
  const intro = () => {
    const riders = [
      [0, 0.43, 4.94, 1.17],
      [2, -1.42, 4.06, 1],
      [6, 1.91, 4.12, 1.06],
      [1, -2.83, 4.75, 0.93],
      [9, 3.3, 4.6, 1.1],
    ]
    riders.forEach(([idx, x, z, s], i) => {
      const m = pawn(horses[idx], i)
      m.root.position.set(x, 0, z)
      m.root.rotation.y = Math.PI + 0.078 * x
      m.root.scale.setScalar(s)
      m.run(1.12 + i * 1.37, 0.61)
      m.ring.visible = false
    })
  }
  function locate(runners, i) {
    return { pos: runners[i].pos, d: laneOffset(board, (runners[i].lane ?? i + 1) - 1) }
  }
  // Painted silk tiles and the places board are live shortcuts. No private
  // forecast or hidden choice is used in either display.
  function infield(g) {
    const silkRack = group(deck, -4.75, 0.018, 0.86)
    const placings = group(deck, 4.75, 0.018, 0.86)
    for (const [base, title] of [
      [silkRack, 'SILKS'],
      [placings, 'PLACES'],
    ]) {
      mesh(base, new T.BoxGeometry(1.96, 0.046, 2.22), new T.MeshStandardMaterial({ color: '#b68f50' }))
      const art = ink(256, 290, (c, w, h) => {
        c.fillStyle = '#16352b'
        c.fillRect(0, 0, w, h)
        c.fillStyle = '#f2d399'
        c.font = 'bold 35px Georgia'
        c.textAlign = 'center'
        c.fillText(title, 128, 38)
      })
      panel(base, art, 0, 0.025, 0, 1.88, 2.14, true)
    }
    g.runners.forEach(({ id }, i) => {
      const color = horses.find((h) => h.id === id).color
      const tile = group(silkRack, ((i % 2) - 0.5) * 0.887, 0.047, -0.382 + Math.floor(i / 2) * 0.563)
      mesh(tile, new T.BoxGeometry(0.815, 0.038, 0.5), new T.MeshStandardMaterial({ color: '#f9dfae' }))
      const art = ink(192, 116, (c, w, h) => {
        c.fillStyle = '#f5e8bf'
        c.fillRect(0, 0, w, h)
        c.fillStyle = color
        c.strokeStyle = '#19312c'
        c.lineWidth = 4
        c.beginPath()
        for (const [x, y] of [
          [63, 10],
          [79, 10],
          [86, 20],
          [107, 20],
          [114, 10],
          [129, 10],
          [176, 55],
          [154, 82],
          [131, 65],
          [131, 108],
          [61, 108],
          [61, 65],
          [38, 82],
          [16, 55],
        ])
          c.lineTo(x, y)
        c.closePath()
        c.fill()
        c.stroke()
        c.textAlign = 'center'
        c.font = 'bold 75px Arial'
        c.fillStyle = '#132e28'
        c.fillText(i + 1, 96, 93)
      })
      panel(tile, art, 0, 0.021, 0, 0.8, 0.48, true)
      tile.userData.hit = { i }
      targets.push(tile)
    })
    placings.userData.hit = { results: true }
    targets.push(placings)
    for (let i = 0; i < 3; i++) {
      const art = ink(320, 96, (c, w, h) => {
        c.fillStyle = ['#e5be67', '#e5dfd1', '#cd9468'][i]
        c.fillRect(0, 0, w, h)
        c.fillStyle = '#322617'
        c.font = 'bold 48px Georgia'
        c.fillText(['1st', '2nd', '3rd'][i], 18, 65)
        c.fillStyle = '#563328'
        c.fillRect(135, 7, 178, 82)
      })
      panel(placings, art, 0, 0.036, -0.38 + i * 0.56, 1.68, 0.5, true)
    }
    return { silkRack, placings, placed: 0 }
  }
  function updatePlaces(g) {
    if (!display) return
    for (let i = display.placed; i < Math.min(g.finish.length, 3); i++) {
      const seat = g.finish[i]
      if (g.circuit) {
        const m = miniature(
          deck,
          { ...horses.find((h) => h.id === g.runners[seat].id), color: colours[seat] },
          seat,
          seat + 1,
        )
        fitRunner(m)
        m.root.rotation.y = -Math.PI / 2
        m.root.position.set(-1.59 + i * 0.9, 0.02, i === 1 ? 1.03 : 1.26)
        m.root.userData.hit = { results: true }
        targets.push(m.root)
        display.placed++
        continue
      }
      const coin = group(display.placings, 0.32, 0.082, -0.38 + i * 0.56)
      const color = horses.find((h) => h.id === g.runners[seat].id).color
      mesh(coin, new T.CylinderGeometry(0.235, 0.235, 0.074, 24), new T.MeshStandardMaterial({ color }))
      const label = ink(96, 96, (c) => {
        c.fillStyle = '#142e26'
        c.textAlign = 'center'
        c.font = 'bold 72px Arial'
        c.fillText(seat + 1, 48, 73)
      })
      panel(coin, label, 0, 0.039, 0, 0.42, 0.42, true)
      display.placed++
    }
  }
  function makeCard(parent, c, x, z, y) {
    const o = group(parent, x, y, z)
    const body = mesh(
      o,
      new T.BoxGeometry(0.76, 0.025, 1.057),
      new T.MeshStandardMaterial({ color: '#f5dbab' }),
    )
    body.castShadow = true
    panel(o, artwork(c), 0, 0.014, 0, 0.747, 1.04, true).material.userData.shared = true
    const back = panel(o, backArt, 0, -0.014, 0, 0.747, 1.04)
    back.material.userData.shared = true
    back.rotation.x = Math.PI / 2
    return o
  }
  function rebuild(g) {
    targets.length = 0
    while (pieces.length) dispose(pieces.pop().root)
    if (deck) dispose(deck)
    deck = group(scene)
    kit = null
    stock = null
    display = null
    hand = []
    counter.length = spent.length = 0
    if (!g || g.phase === 'LOBBY') return intro()
    const draft = g.phase === 'HORSE_SELECTION'
    if (!draft && !g.circuit)
      targets.push(stand, stables, stewards, gantry, ...numbers, ...stops.map((s) => s.target))
    if (!draft) display = g.circuit ? printedField(deck, g, targets) : infield(g)
    const field = draft ? (g.own?.candidates || []).map((id) => ({ id })) : g.runners
    field.forEach(({ id }, i) => {
      const m = pawn(
        horses.find((h) => h.id === id),
        i,
      )
      if (g.circuit && !draft) {
        fitRunner(m)
        // Preserve a full touch target around the smaller casting.
        mesh(
          m.root,
          new T.BoxGeometry(2.13, 1.25, 0.94),
          new T.MeshBasicMaterial({ visible: false }),
          0,
          0.63,
          0,
        )
      } else m.root.scale.setScalar(draft ? 1.4 : 0.615)
      if (draft) {
        m.root.position.set(i ? 1.5 : -1.5, 0, g.circuit ? paradeZ : 1.42)
        m.root.rotation.y = i ? Math.PI - 0.24 : 0.24
      } else {
        m.from = m.to = locate(field, i)
        const badge = ink(96, 96, (c) => {
          c.beginPath()
          c.arc(48, 48, 44, 0, tau)
          c.fillStyle = g.circuit ? colours[i] : horses.find((h) => h.id === id).color
          c.fill()
          c.lineWidth = 7
          c.strokeStyle = i === g.me ? '#ffdd77' : '#fff6dc'
          c.stroke()
          c.fillStyle = g.circuit && [0, 2, 4].includes(i) ? '#ffffff' : '#102e27'
          c.font = 'bold 70px Arial'
          c.textAlign = 'center'
          c.fillText(i + 1, 48, 73)
        })
        m.badge = panel(deck, badge, 0, 0, 0, 1, 1)
        m.badge.renderOrder = 10
        Object.assign(m.badge.material, { depthTest: false, depthWrite: false })
        m.badge.userData.hit = { i }
        targets.push(m.badge)
      }
    })
    if (draft && g.circuit) return
    tray = group(deck)
    if (g.cash && !draft) kit = bettingKit(tray, g, targets, printed)
    stock = group(tray, -3.12, 0.03, 1.07)
    for (let i = 0; i < 24 - g.players.length * 3; i++) {
      const o = makeCard(stock, null, 0, 0, i * 0.027)
      o.rotation.y = Math.sin(i) * 0.045
    }
    stock.userData.hit = { pile: true }
    targets.push(stock)
    for (let j = 0; j < g.discard.length; j++) {
      const o = makeCard(tray, cards[g.discard[j]], 3.12, 1.07, 0.04 + j * 0.027)
      o.rotation.y = Math.sin(j) * 0.19
      o.userData.hit = { discard: g.discard[j] }
      targets.push(o)
      spent.push(o)
    }
    if (!draft && g.own) {
      for (const [i, id] of g.own.hand.entries()) {
        const o = makeCard(tray, cards[id], 0, 1.116, 0.065)
        o.userData.hit = { card: i }
        targets.push(o)
        hand.push(o)
      }
      if (!g.cash)
        for (let i = 0; i < 5; i++) {
          const chip = mesh(
            tray,
            new T.CylinderGeometry(0.145, 0.145, 0.078, 24),
            new T.MeshStandardMaterial({ color: '#ffbc48', metalness: 0.35 }),
            -0.75 + 0.375 * i,
            0.07,
            1.956,
          )
          chip.userData.hit = { i: g.me }
          targets.push(chip)
          counter.push(chip)
        }
    }
  }
  function focus(i) {
    const m = pieces[i]
    if (!m) return
    const pos =
      m.to && state.circuit
        ? printedPoint(state.runners[i])
        : m.to
          ? point(board, m.to.pos, m.to.d)
          : [m.root.position.x, m.root.position.z]
    Object.assign(goal, {
      x: pos[0],
      z: pos[1],
      zoom: clamp(Math.min(20.7, 12.9 * aspect) / 3, 2.1, 6.2),
      angle: 0.49,
    })
    dirty = true
  }
  // Thin route discs sit on the turf. Separate picking geometry makes them
  // easier to tap and leaves the normal sector/runner hit areas unchanged.
  const markers = []
  const trail = new T.InstancedMesh(
    new T.CircleGeometry(0.059, 10),
    new T.MeshBasicMaterial({ color: '#ffe27a' }),
    180,
  )
  trail.frustumCulled = false
  trail.count = 0
  scene.add(trail)
  function markRoutes(routes = [], selected = 0) {
    const matrix = new T.Matrix4().makeRotationX(-Math.PI / 2)
    trail.count = 0
    markers.forEach((o) => (o.visible = false))
    if (!routes?.length) return
    const path = routes[selected].path
    for (let k = 1; k < path.length; k++) {
      const steps = path[k - 1].lane === path[k].lane ? 10 : 3
      for (let j = 1; j <= steps; j++) {
        const time = (k - 1 + j / steps) / (path.length - 1)
        const v = state.circuit ? null : traceRoute(board, path, time)
        const [x, z, , lift = 0] = state.circuit ? trackSample(path, time) : point(board, v.pos, v.d)
        trail.setMatrixAt(trail.count++, matrix.setPosition(x, 0.081 + lift, z))
      }
    }
    trail.instanceMatrix.needsUpdate = true
    routes.forEach(({ pos, lane, blocks }, i) => {
      if (!markers[i]) {
        const hit = mesh(scene, new T.CircleGeometry(0.39, 16), new T.MeshBasicMaterial({ visible: false }))
        hit.rotation.x = -Math.PI / 2
        hit.userData.hit = { route: i }
        mesh(hit, new T.CircleGeometry(0.232, 24), new T.MeshBasicMaterial({ color: '#10372b' }))
        mesh(hit, new T.RingGeometry(0.133, 0.205, 24), new T.MeshBasicMaterial(), 0, 0, 0.006)
        mesh(hit, new T.CircleGeometry(0.086, 16), new T.MeshBasicMaterial({ color: '#ffcf4d' }), 0, 0, 0.009)
        markers.push(hit)
      }
      const hit = markers[i]
      const [x, z, , rise = 0] = state.circuit
        ? trackSample([{ pos, lane }], 0)
        : point(board, pos, laneOffset(board, lane - 1))
      hit.visible = true
      hit.position.set(x, 0.095 + rise, z)
      hit.children[1].material.color.set(i === selected ? '#ffcb48' : blocks >= 0 ? '#ff9173' : '#ecfffb')
      hit.children[2].visible = i === selected
    })
  }
  function update(g, sel) {
    const old = state
    if (g?.cash && g.results.length > (old?.results.length ?? Infinity)) paid = performance.now()
    state = g
    const full = !!(g?.circuit && g.phase !== 'LOBBY')
    oldTable.visible = !full
    printed.show(full)
    selected = sel
    markRoutes(sel?.routes, sel?.route)
    stops.forEach(({ ring }, i) => {
      const choices = sel?.moves?.filter((m) => m.sector === i) || []
      const [x, z, a] = point(
        board,
        i,
        laneOffset(board, g?.runners[g.me]?.lane ? g.runners[g.me].lane - 1 : Math.max(0, g?.me ?? 0)),
      )
      ring.position.set(x, 0.04, z)
      ring.rotation.set(-Math.PI / 2, a, 0, 'YXZ')
      ring.visible = !!choices.length
      ring.material.color.set(choices.some((m) => m.pace === sel.pace) ? '#ffac16' : '#faffd3')
    })
    const draft = g?.phase === 'HORSE_SELECTION'
    const id =
      g && g.phase !== 'LOBBY'
        ? [g.code, g.match, g.heat, draft, g.discard.length, g.own?.hand.join()].join('/')
        : 'intro'
    const key = g?.phase === 'ROUND_RESOLVE' ? [g.match, g.heat, g.round].join('/') : null
    // When only bots remain, each reveal goes straight to the next reveal.
    // A snapshot after a gap must snap to the saved positions instead.
    const start =
      key &&
      key !== activeMove &&
      old?.heat === g.heat &&
      old.match === g.match &&
      ((['ROUND_COMMIT', 'ROUND_ROUTE'].includes(old.phase) && old.round === g.round) ||
        (old.phase === 'ROUND_RESOLVE' && old.round + 1 === g.round))
    if (g?.phase === 'ROUND_ROUTE' && old?.phase === 'ROUND_COMMIT' && g.round === old.round)
      dieStart = performance.now()
    else if (g?.phase !== 'ROUND_ROUTE') dieStart = 0
    if (id !== identity) {
      identity = id
      rebuild(g)
      if (draft || !old || !g || !old.runners.length || !g.runners.length) {
        locked = false
        reset()
      }
      if (!g || old?.code !== g.code) {
        activeMove = ''
        motion = dealt = celebrate = 0
      }
      if (g?.phase === 'FORECAST' && old?.phase === 'HORSE_SELECTION') dealt = performance.now()
    }
    if (g?.runners.length) {
      if (start) {
        activeMove = key
        motion = performance.now()
        if (g.finish.length > old.finish.length) celebrate = motion + (g.last[0]?.planned ? 870 : 1100)
      }
      pieces.forEach((m, i) => {
        if (start) m.from = locate(old.runners, i)
        m.to = locate(g.runners, i)
        if (!start && (!key || key !== activeMove)) m.from = m.to
      })
      if (g.phase !== 'ROUND_RESOLVE') updatePlaces(g)
      if (start && settings.follow && !locked) focus(g.me < 0 ? 0 : g.me)
    }
    dirty = true
  }
  const ray = new T.Raycaster()
  function pick(x, y) {
    const rect = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2(((x - rect.left) / rect.width) * 2 - 1, 1 - ((y - rect.top) / rect.height) * 2),
      camera,
    )
    const marker = ray.intersectObjects(markers, false).find((hit) => hit.object.visible)
    if (marker) return marker.object.userData.hit
    for (const hit of ray.intersectObjects(targets, true)) {
      let o = hit.object
      if (!o.visible) continue
      while (o && !o.userData.hit) o = o.parent
      if (o?.visible) return o.userData.hit
    }
  }
  const pointers = new Map()
  let tap,
    hold,
    pair,
    panScale = 1
  function pinch() {
    const [a, b] = [...pointers.values()]
    return {
      dist: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)),
      angle: Math.atan2(a.y - b.y, a.x - b.x),
      y: (a.y + b.y) / 2,
    }
  }
  canvas.onpointerdown = (e) => {
    if (!state || state.phase === 'LOBBY') return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    clearTimeout(hold)
    if (pointers.size === 1) {
      tap = { x: e.clientX, y: e.clientY, object: pick(e.clientX, e.clientY) }
      hold = setTimeout(() => {
        if (tap?.object) {
          const item = tap.object
          tap = null
          choose(item, true)
        }
      }, 550)
    } else {
      tap = null
      pair = pinch()
    }
  }
  canvas.onpointermove = (e) => {
    const p = pointers.get(e.pointerId)
    if (!p) return
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y
    if (tap && Math.hypot(tap.x - e.clientX, tap.y - e.clientY) < 8) return
    clearTimeout(hold)
    p.x = e.clientX
    p.y = e.clientY
    if (tap?.object?.card != null || (selected?.routes && tap?.object?.i === state.me)) return
    tap = null
    locked = true
    dirty = true
    if (pointers.size > 1) {
      const next = pinch()
      goal.zoom = clamp((goal.zoom * next.dist) / pair.dist, 0.75, 9)
      goal.yaw += Math.atan2(Math.sin(next.angle - pair.angle), Math.cos(next.angle - pair.angle))
      goal.angle = clamp(goal.angle + (next.y - pair.y) * 0.005, 0.22, 1.57)
      pair = next
    } else if (e.buttons === 2 || e.shiftKey) {
      goal.yaw -= dx * 0.008
      goal.angle = clamp(goal.angle + dy * 0.006, 0.22, 1.57)
    } else {
      const c = Math.cos(goal.yaw),
        s = Math.sin(goal.yaw)
      goal.x = clamp(goal.x - (dx * c + dy * s) * panScale, -10, 10)
      goal.z = clamp(
        goal.z - (dy * c - dx * s) * panScale,
        -7,
        state?.phase === 'HORSE_SELECTION' && state.circuit ? paradeZ + 2 : 7,
      )
    }
  }
  canvas.oncontextmenu = (e) => e.preventDefault()
  // A touch can open a dialog beneath the finger on pointerup. Suppress the
  // follow-up compatibility click so it cannot activate a newly revealed button.
  canvas.addEventListener('touchend', (event) => event.preventDefault(), { passive: false })
  canvas.onpointerup = (e) => {
    clearTimeout(hold)
    if (tap?.object) {
      const target = pick(e.clientX, e.clientY)
      if (selected?.routes && tap.object.i === state.me && target?.route != null) choose(target)
      else if (tap.object.card != null && target?.i != null) choose({ ...tap.object, drop: target.i })
      else if (Math.hypot(tap.x - e.clientX, tap.y - e.clientY) < 9) choose(tap.object)
    }
    pointers.delete(e.pointerId)
    tap = null
  }
  canvas.onpointercancel = (e) => {
    clearTimeout(hold)
    tap = null
    pointers.delete(e.pointerId)
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    locked = true
    dirty = true
    goal.zoom = clamp(goal.zoom * Math.exp(-e.deltaY * 0.0013), 0.75, 9)
  }
  function view(action) {
    locked = true
    dirty = true
    if (action === 'top' || action === 'reset') {
      reset()
      goal.angle = action === 'top' ? 1.57 : goal.angle
      locked = action === 'top'
    }
    if (action === 'angle') goal.angle = goal.angle < 0.62 ? 0.92 : 0.41
    if (action === 'orbit') goal.yaw += Math.PI / 4
    if (action === 'in' || action === 'out')
      goal.zoom = clamp(goal.zoom * (action === 'in' ? 1.33 : 0.75), 0.75, 9)
    if (action === 'follow') {
      locked = false
      focus(state.me < 0 ? 0 : state.me)
    }
    if (action === 'stables' || action === 'stewards' || action === 'grandstand') {
      const center = action === 'grandstand'
      const vertical = center && portraitTable()
      Object.assign(goal, {
        x: vertical ? 2.55 : center ? 0 : action === 'stables' ? -4.56 : 4.56,
        z: vertical ? 0 : center ? -1.7 : -1.29,
        zoom: clamp(Math.min(20.8, 13.5 * aspect) / (center ? 6.4 : 4.4), 1.9, 5),
        angle: 0.51,
        yaw: vertical ? -Math.PI / 2 : 0,
      })
    }
    if (action === 'quality') resize()
    if (typeof action === 'number') focus(action)
  }
  for (let j = 0; j < 55; j++) {
    const o = mesh(
      scene,
      new T.BoxGeometry(0.058, 0.026, 0.082),
      new T.MeshBasicMaterial({ color: ['#ffd059', '#e86535', '#90c2ff'][j % 3] }),
    )
    o.visible = false
    dust.push(o)
  }
  function draw(now) {
    const dt = now - last
    last = now
    if (!width || !height || canvas.hidden || document.hidden || !dirty) return
    const reduced = settings.reduced,
      intro = !state || state.phase === 'LOBBY'
    dirty = false
    front.visible = !intro
    obstacles.visible = !intro && !!state.runners.length
    numbers.forEach((n) => (n.visible = !intro && !!state.runners.length))
    if (intro) {
      stand.position.set(0, 0, 0)
      stand.rotation.y = 0
      alignPrint(false)
      gantry.visible = false
      stand.scale.setScalar(1)
      const portrait = aspect < 0.94
      hero.position.set(portrait ? 2.05 : 2.57, portrait ? 2.6 : 2.06, portrait ? 11.95 : 10.35)
      hero.lookAt(portrait ? 0.24 : -0.94, portrait ? 0.39 : 0.82, 4.65)
      renderer.render(scene, hero)
      return
    }
    for (const k in goal) {
      const diff = goal[k] - look[k]
      look[k] += Math.abs(diff) < 0.001 || reduced ? diff : diff * 0.21
      if (Math.abs(diff) > 0.001) dirty = true
    }
    const { x, z, yaw, angle, zoom } = look
    gantry.visible = angle < 1.14 && Math.abs(Math.sin(yaw)) > 0.38
    const racing = state.runners.length > 0
    const vertical = racing && portraitTable()
    if (!state.circuit) alignPrint(vertical, racing && !!state.cash)
    stand.scale.setScalar(vertical ? 0.49 : racing ? 0.71 : 1)
    stand.position.set(vertical ? 1.51 : 0, 0, vertical ? 0 : racing ? -0.69 : 0)
    stand.rotation.y = vertical ? -Math.PI / 2 : 0
    const full = !!state.circuit
    surface.classList.toggle(
      'near',
      (racing || !full || locked) &&
        (zoom > 1.14 || Math.abs(x) > 1 || Math.abs(z) > 1 || Math.abs(Math.sin(2 * yaw)) > 0.2),
    )
    const apron = full ? (vertical ? -10.78 : -8.08) : 1.11
    const pileX = full ? 5.6 : vertical ? 2.19 : 3.12
    if (racing) {
      if (!full) {
        display.silkRack.rotation.y = display.placings.rotation.y = stand.rotation.y
        display.silkRack.position.z = display.placings.position.z = vertical ? 0.78 : 0.86
      }
      tray.rotation.y = stand.rotation.y
      tray.position.x = full ? 0 : vertical ? -0.23 : 0
      stock.position.x = -pileX
      stock.position.z = apron
    }
    numbers.forEach((n) => (n.rotation.z = yaw))
    const wide = !portraitTable()
    const h =
      Math.max(
        (full ? (wide ? 17.7 : 23.0) : wide ? 13.3 : 20.8) * Math.sin(angle) + 2.95 * Math.cos(angle),
        ((full ? (wide ? 20.65 : 15.1) : wide ? 20.8 : 13.45) * height) / width,
      ) / zoom
    panScale = h / height
    Object.assign(camera, {
      left: -(left + width / 2) * panScale,
      right: (screenWidth - left - width / 2) * panScale,
      top: (top + height / 2) * panScale,
      bottom: -(screenHeight - top - height / 2) * panScale,
    })
    camera.updateProjectionMatrix()
    camera.position.set(
      x + 30 * Math.sin(yaw) * Math.cos(angle),
      30 * Math.sin(angle),
      z + 30 * Math.cos(yaw) * Math.cos(angle),
    )
    camera.lookAt(x, 0.28, z)
    const elapsed = motion && !reduced && state.phase === 'ROUND_RESOLVE' ? now - motion : Infinity
    const bot = state.cash && state.runners[state.turn]?.bot
    const settleT = paid && !reduced ? clamp((now - paid) / 790, 0, 1) : 1
    if (settleT < 1) dirty = true
    const planned = state.last[0]?.planned
    const dieElapsed = dieStart && !reduced ? now - dieStart : planned ? Infinity : elapsed
    if (dieElapsed < rollMs(bot)) dirty = true
    kit?.(state, dieElapsed, selected?.stake, settleT, apron)
    const u = state.cash
        ? clamp((elapsed - (planned ? 0 : rollMs(bot))) / travelMs(bot), 0, 1)
        : !motion || reduced
          ? 1
          : clamp((now - motion) / 1450, 0, 1),
      f = u * u * (3 - 2 * u)
    if (u < 1) dirty = true
    else if (racing) updatePlaces(state)
    pieces.forEach((m, i) => {
      m.ring.visible = selected?.runner === i || selected?.legal?.includes(i)
      m.ring.material.color.set(selected?.runner === i ? '#ffc638' : '#ccffd3')
      m.root.position.y = selected?.runner === i ? 0.13 : 0.024
      if (!m.to && full) m.root.position.y -= 0.55
      if (m.to) {
        const path = state.lanes && state.turn === i && u < 1 ? state.last[0]?.path : null
        const cell = path && !full ? traceRoute(board, path, f) : null
        const pos = cell?.pos ?? m.from.pos + (m.to.pos - m.from.pos) * f
        const lateral = cell?.d ?? m.from.d + (m.to.d - m.from.d) * f
        m.root.visible = !(
          state.lanes && (full ? u >= 1 && completed(state.runners[i]) : pos >= board.sectors)
        )
        if (!m.root.visible) {
          m.badge.visible = false
          return
        }
        const [x, z, a, rise, tilt] = full
          ? trackSample(path || [state.runners[i]], f)
          : point(board, pos, lateral)
        Object.assign(m.root.position, { x, z })
        const lift = rise ?? jumpHeight(board, pos)
        m.root.position.y += lift
        m.root.rotation.y = a
        m.root.rotation.z = full
          ? tilt
          : (jumpHeight(board, pos + 0.04) - jumpHeight(board, pos - 0.04)) * 1.5
        m.run(u * 24 + i, m.to.pos !== m.from.pos || m.to.d !== m.from.d ? Math.sin(Math.PI * u) : 0)
        const badge = m.badge
        badge.visible = zoom < 2.4
        const size = Math.min(full ? 0.48 : 0.56, clamp(width * 0.038, 14, 19) * panScale)
        badge.scale.setScalar(size)
        badge.quaternion.copy(camera.quaternion)
        // Keep numbers in the runner's own lane, just behind its tail.
        const tail = full ? 0.33 : 0.57 + size * 0.28
        badge.position.set(x - tail * Math.cos(a), 0.35 + lift, z + tail * Math.sin(a))
      }
    })
    hand.forEach((o, i) => {
      const t = reduced || !dealt ? 1 : clamp((now - dealt - 125 * i) / 510, 0, 1)
      if (t < 1) dirty = true
      o.position.set(
        -pileX * (1 - t) + t * ((i - (hand.length - 1) / 2) * 0.89 - (full ? 3.65 : 0)),
        0.061 + (selected?.card === i ? 0.21 : 0) + Math.sin(t * Math.PI) * 0.85,
        apron,
      )
      o.rotation.z = (1 - t) * Math.PI
      o.rotation.y = (i - 1) * -0.07
    })
    if (stock) {
      const shuffle = dealt && !reduced && now - dealt < 600
      stock.children.forEach((c, i) => {
        c.position.x = shuffle ? Math.sin((now - dealt) / 60 + i * 0.32) * 0.23 : 0
        c.rotation.y = shuffle ? Math.sin((now - dealt) / 45 + i) * 0.16 : Math.sin(i) * 0.045
      })
    }
    spent.forEach((o, i) => {
      const latest = state.last.filter((m) => m.tacticId)
      const play = latest[i - spent.length + latest.length]
      const t = play && !planned && state.phase === 'ROUND_RESOLVE' ? Math.min(1, u * 2.5) : 1
      o.position.z = apron
      o.position.x = pileX * t + (play?.i === state.me ? 0 : -pileX) * (1 - t)
      o.position.y = 0.04 + i * 0.027 + Math.sin(t * Math.PI) * 1.4
      o.rotation.z = (1 - t) * Math.PI
    })
    counter.forEach((o, i) => {
      const r = state.runners[state.me]
      o.material.color.set(i < r.stamina ? '#ffbf47' : '#314233')
      o.position.y = 0.07 + Math.sin(u * Math.PI) * 0.13
    })
    dust.forEach((o, j) => {
      const a = (now - celebrate) / 1350
      if (celebrate && !reduced && a >= 0 && a < 1) {
        o.visible = true
        dirty = true
        o.material.color.set(['#ffcd5c', '#ef7942', '#8ce4ff'][j % 3])
        o.position.set(
          (full ? 5.43 : finishX) + Math.sin(j * 23) * a * 2,
          Math.sin(a * Math.PI) * (1 + (j % 5) * 0.62),
          (full ? 4.5 : finishZ) + Math.cos(j * 19) * a * 2,
        )
        o.rotation.set(8 * a, j, 12 * a)
      } else {
        const m = pieces[j % pieces.length]
        o.visible = !!m?.to && u > 0 && u < 1 && m.to.pos !== m.from.pos
        if (o.visible) {
          const k = (u * 6 + j * 0.137) % 1
          o.material.color.set('#d9bd7d')
          o.position
            .set(-0.33 - k * 0.45, 0.045 + Math.sin(k * Math.PI) * 0.1, Math.sin(j) * 0.116)
            .applyQuaternion(m.root.quaternion)
            .add(m.root.position)
        }
      }
    })
    renderer.render(scene, camera)
    if (!low && u < 1) {
      frames++
      if (dt > 36) slow++
      if (frames >= 18 && slow / frames > 0.48) {
        low = true
        resize()
      }
    }
  }
  renderer.setAnimationLoop(draw)
  update(null)
  return { update, view }
}
