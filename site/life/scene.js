import { treasury } from './treasury.js'
import { daylight, tabletop } from './table.js'
import { cashEffect, spinMs, revealMs, wheelView, duration, advance, progress } from './motion.mjs'
import { landmarks, signposts, celebration } from './landmarks.js'
import { countryside } from './countryside.js'
import { dial, motor } from './pieces.js'
import * as T from 'three'
export const colours = ['#c31922', '#174bac', '#f8ac18', '#8340cd', '#0cbe94', '#fa669d']
export const sectors = [
  '#ffbd22',
  '#ff722b',
  '#ed3247',
  '#f95299',
  '#bd247a',
  '#773ccd',
  '#3053bd',
  '#15a6e6',
  '#00a787',
  '#8ecf32',
]
const tau = Math.PI * 2,
  clamp = T.MathUtils.clamp,
  V = T.Vector3
export function face(size = 1024, printed = false) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d'),
    r = size / 2
  c.translate(r, r)
  for (let i = 0; i < 10; i++) {
    const gradient = c.createRadialGradient(0, 0, r * 0.43, 0, 0, r)
    gradient.addColorStop(0, '#' + new T.Color(sectors[i]).multiplyScalar(0.47).getHexString())
    gradient.addColorStop(0.26, sectors[i])
    gradient.addColorStop(0.88, '#' + new T.Color(sectors[i]).multiplyScalar(0.81).getHexString())
    gradient.addColorStop(1, '#' + new T.Color(sectors[i]).multiplyScalar(0.32).getHexString())
    c.fillStyle = gradient
    c.beginPath()
    c.moveTo(0, 0)
    c.arc(0, 0, r, -Math.PI * 0.6, -Math.PI * 0.4)
    c.fill()
    if (!printed) {
      c.strokeStyle = '#fff6cf'
      c.lineWidth = r * 0.012
      c.stroke()
      c.font = '900 ' + r * 0.244 + 'px Georgia'
      c.textAlign = 'center'
      c.fillStyle = '#16235088'
      c.fillText(i + 1, 0, -r * 0.616)
      c.fillStyle = '#fff7d7'
      c.fillText(i + 1, 0, -r * 0.643)
      c.beginPath()
      c.arc(0, -r * 0.902, r * 0.018, 0, tau)
      c.fill()
    }
    c.rotate(tau / 10)
  }
  return canvas
}
function texture(canvas) {
  const t = new T.CanvasTexture(canvas)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
export function createScene(canvas, b, onTap) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  })
  const lowPower = (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4
  renderer.setPixelRatio(Math.min(devicePixelRatio, lowPower ? 1.23 : 1.72))
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(36, 1, 0.1, 310)
  daylight(renderer, scene)
  const sun = new T.DirectionalLight(0xffe8ce, 3.25)
  sun.position.set(-11, 15, -7)
  scene.add(new T.HemisphereLight(0xe1edff, 0x957258, 0.31), sun)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 0.1, far: 50 })
  sun.shadow.camera.updateProjectionMatrix()
  const resolution = lowPower || innerWidth < 600 ? 1024 : 2048
  sun.shadow.mapSize.set(resolution, resolution)
  sun.shadow.normalBias = 0.018
  sun.shadow.bias = -0.00023
  sun.shadow.radius = 3.35
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  const [wx, wz, r] = b.wheel
  let seed = 4560
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const { surface, bridge, targets, space, deckHeight, route, spanAt } = tabletop(scene, b, rand, lowPower)
  const village = countryside(scene, b, rand, route)
  const funds = treasury(scene, colours)
  const town = landmarks(scene, deckHeight, route.clear),
    signs = signposts(scene, b),
    burst = celebration(scene)
  let arrival = null,
    replay = null
  const { wheel, housing } = dial(scene, texture(face(1024, true)), wx, wz, r, sectors)
  const cars = []
  const routeMarker = new T.Group()
  scene.add(routeMarker)
  for (let i = 0; i < 2; i++) {
    const tip = new T.Mesh(
      new T.ConeGeometry(0.13, 0.29, 4),
      new T.MeshBasicMaterial({ color: i ? '#2776e6' : '#fffbcc' }),
    )
    tip.rotation.x = Math.PI / 2
    const holder = new T.Group()
    holder.add(tip)
    routeMarker.add(holder)
  }
  const ring = new T.Mesh(
    new T.RingGeometry(0.565, 0.608, 64),
    new T.MeshBasicMaterial({ color: '#fff4bc', side: T.DoubleSide }),
  )
  ring.rotation.x = -Math.PI / 2
  scene.add(ring)
  let g,
    home = true,
    overview = false,
    follow = false,
    rotating = false,
    freeRadius = 16,
    freeX = 0,
    freeY = 0,
    dragged = false,
    angle = -0.17,
    tilt = 0.88,
    zoom = 1,
    move = null,
    turnWheel = null
  const focus = new V(),
    goal = new V(),
    eye = new V(),
    ray = new T.Raycaster()
  const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches
  let dirty = 5
  // Keep both axles on the moulded surface, including the elevated crossing.
  function seatCar(car, bridge) {
    const { x, z } = car.position
    const dx = 0.337 * Math.cos(car.rotation.y),
      dz = -0.337 * Math.sin(car.rotation.y)
    const front = deckHeight(x + dx, z + dz, bridge),
      back = deckHeight(x - dx, z - dz, bridge)
    car.rotation.order = 'YXZ'
    car.rotation.z = Math.atan2(front - back, 0.674)
    car.position.y = (front + back) / 2
  }
  function place() {
    const people = home ? [{ pos: 0, married: true, kids: 1 }] : g.players
    while (cars.length < people.length) cars.push(motor(scene, colours[cars.length]))
    cars.forEach(({ group, pegs }, i) => {
      const p = people[i]
      group.visible = !!p
      if (!p) return
      pegs.forEach((parts, j) => parts.forEach((m) => (m.visible = j < 1 + Number(!!p.married) + p.kids)))
      const same = people.filter((q) => q.pos === p.pos)
      const count = same.length,
        idx = same.indexOf(p),
        a = (idx * tau) / count
      group.position.copy(targets[p.pos])
      const n = b.nodes[p.pos],
        dest = b.nodes[n.next[g?.turn === i ? g.route || 0 : 0]] || n
      group.rotation.y = -Math.atan2(dest.z - n.z, dest.x - n.x)
      if (count > 1) {
        const spread = count > 3 ? 0.67 : 0.41
        group.position.x += Math.cos(a) * spread
        group.position.z += Math.sin(a) * spread
        group.rotation.y = 0
      }
      group.scale.setScalar(count > 1 ? 0.78 : 1.03)
      seatCar(group, spanAt(p.pos))
      if (home) {
        group.rotation.z = 0
        group.position.set(-0.23, 0.018, 6.94)
        group.scale.setScalar(1.86)
        group.rotation.y = -0.67
      }
    })

    ring.visible = !home
    routeMarker.visible = !home && ['move', 'start', 'route'].includes(g.phase)
    if (routeMarker.visible) {
      const node = b.nodes[g.players[g.turn].pos]
      routeMarker.children.forEach((obj, i) => {
        obj.visible = !!node.next[i] && (g.route == null || g.route === i)
        if (!obj.visible) return
        const dst = b.nodes[node.next[i]]
        obj.position.lerpVectors(targets[node.id], targets[dst.id], 0.6)
        obj.position.y += 0.23
        obj.rotation.y = Math.atan2(dst.x - node.x, dst.z - node.z)
      })
    }
    renderer.shadowMap.needsUpdate = true
    dirty = 5
  }
  let frameOffset = null,
    fitRadius = 0
  function fitBoard() {
    const controls = document.querySelector('.views')
    const sheet = document.querySelector('.turn')
    if (!controls || !sheet) return
    const sideways = innerHeight <= 520 && innerWidth > innerHeight
    const top = sideways ? 76 : controls.getBoundingClientRect().bottom + 8
    const bottom = sideways ? innerHeight - 83 : sheet.getBoundingClientRect().top - 8
    const room = Math.max(0.24, (bottom - top) / innerHeight)
    fitRadius = Math.max(54.7 / room, (sideways ? 64 : g.players.length <= 2 ? 36 : 46.8) / camera.aspect)
    frameOffset = 0.5 - (top + bottom) / 2 / innerHeight
  }
  function view(mode, rotate = false) {
    if (mode === 'board') fitBoard()
    else {
      frameOffset = null
      fitRadius = 0
    }
    follow = mode === 'follow'
    overview = mode === 'board'
    rotating = rotate
    document.body.dataset.view = mode
    const selected = { free: mode === 'free', map: overview, centre: follow, tilt: rotating }
    for (const control of document.querySelectorAll('#camera button')) {
      if (control.dataset.ui in selected) control.setAttribute('aria-pressed', selected[control.dataset.ui])
    }
    dirty = 3
  }
  // Release at the rendered pose, including halfway through a wheel close-up or
  // a view transition. Neither a change of driver nor a fork changes this radius.
  let wheelPose = false
  const wheelFocus = new V()
  function release(rotate = rotating) {
    if (wheelPose) {
      camera.copy(spinCamera)
      focus.copy(wheelFocus)
      wheelPose = false
    }
    if (follow || overview || rotate !== rotating) view('free', rotate)
    if (move) move.cinematic = false
    const eyeVector = camera.position.clone().sub(focus)
    freeRadius = eyeVector.length()
    angle = Math.atan2(eyeVector.x, eyeVector.z)
    tilt = Math.atan2(eyeVector.y, Math.hypot(eyeVector.x, eyeVector.z))
    freeX = (camera.view?.offsetX || 0) / innerWidth
    freeY = (camera.view?.offsetY || 0) / innerHeight
    zoom = 1
    goal.copy(focus)
    transitionStart = 0
  }
  function frameFree(target, radius, pitch) {
    view('free')
    freeX = innerHeight <= 520 && innerWidth > innerHeight ? -0.145 : 0
    freeY = innerWidth > 780 ? 0.04 : 0.092
    goal.copy(target)
    zoom = 1
    freeRadius = radius
    angle = 0
    tilt = pitch
    transitionStart = performance.now()
  }
  let transitionStart = 0
  function centre(all = false) {
    if (wheelPose) release()
    transitionStart = performance.now()
    view(all ? 'board' : 'follow')
    zoom = 1
    tilt = all ? 1.524 : 0.856
    angle = 0
    dirty = 36
  }
  function update(state, animate = false, announce) {
    const wasHome = home,
      previous = g
    g = state
    home = !g || g.phase === 'lobby'
    place()
    funds.update(home ? null : animate && previous ? previous : g)
    if (home) replay = null
    if (home || previous?.turn !== g.turn || animate || ['move', 'start', 'route'].includes(g.phase)) {
      arrival = null
    }
    if (home) {
      turnWheel = null
      angle = -0.28
      tilt = 0.73
      zoom = 1
      view('free')
    } else if (wasHome) {
      turnWheel = null
      const start = targets[g.players[g.me]?.pos ?? 0].clone()
      const opening = g.players[g.me]?.pos === 0
      if (opening) start.z -= 2.17
      frameFree(start, Math.max(opening ? 19 : 13, (opening ? 12.75 : 9.5) / camera.aspect), 0.97)
    }
    dirty = 35
    if (animate && g.spin && !reduced) {
      const spin = g.spin,
        end = ((spin.value - 1) * tau) / 10
      turnWheel = { now: performance.now(), from: wheel.rotation.y, to: end + tau * 4, cut: true }
      return new Promise((resolve) => {
        move = {
          spin,
          cinematic: follow && spin.player === g.me,
          i: spin.player,
          ms: 0,
          last: performance.now(),
          finish: duration(spin),
          resolve,
          announce,
          count: -1,
          before: previous?.players[spin.player],
        }
        announce(-1)
      })
    }
    if (g?.spin) wheel.rotation.y = ((g.spin.value - 1) * tau) / 10
  }
  function resize() {
    renderer.setSize(innerWidth, innerHeight, false)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    if (overview) fitBoard()
    if (!home && !overview && !follow) {
      freeX = innerHeight <= 520 && innerWidth > innerHeight ? -0.145 : 0
      freeY = innerWidth > 780 ? 0.04 : 0.092
    }
    dirty = 20
  }
  window.addEventListener('resize', resize)
  const pointers = new Map()
  function gesture() {
    const [a, b] = [...pointers.values()]
    return b
      ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }
      : { ...a, d: 0 }
  }
  // Intersect the board plane before and after a gesture. The same point stays under the fingers.
  function under(x, y) {
    ray.setFromCamera({ x: (x * 2) / innerWidth - 1, y: 1 - (y * 2) / innerHeight }, camera)
    return ray.ray.at(Math.max(0, -ray.ray.origin.y / Math.min(-0.08, ray.ray.direction.y)), new V())
  }
  function carRadius() {
    const fork = ['start', 'route'].includes(g?.phase)
    return fork ? Math.max(11.7, 7.94 / camera.aspect) : Math.max(10.2, 6.64 / camera.aspect)
  }
  function mapRadius() {
    return fitRadius || Math.max(49, 36.8 / camera.aspect)
  }
  function navigate(before, after, scale) {
    if (home) return
    release()
    const anchor = under(before.x, before.y)
    const radius = camera.position.distanceTo(focus)
    const next = clamp(
      radius * scale,
      Math.min(radius, Math.max(4, 3.7 / camera.aspect)),
      Math.max(radius, mapRadius()),
    )
    camera.position
      .sub(focus)
      .multiplyScalar(next / radius)
      .add(focus)
    camera.updateMatrixWorld()
    const offset = anchor.sub(under(after.x, after.y))
    freeRadius = next
    goal
      .copy(focus)
      .add(offset)
      .clamp(new V(-14, 0, -16), new V(14, 1.4, 14))
    camera.position.add(offset.subVectors(goal, focus))
    focus.copy(goal)
    camera.updateMatrixWorld()
    dirty = 2
  }
  function orient(out, yaw, pitch, radius) {
    return out
      .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(radius)
  }
  function orbit(dx, dy) {
    release()
    angle -= dx * 0.009
    tilt = clamp(tilt + dy * 0.006, 0.38, 1.56)
    orient(camera.position, angle, tilt, freeRadius).add(focus)
    camera.lookAt(focus)
    camera.updateMatrixWorld()
    dirty = 3
  }
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.onpointerdown = (e) => {
    if (pointers.size >= 2) return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    dragged = pointers.size > 1
  }
  canvas.onpointermove = (e) => {
    const p = pointers.get(e.pointerId)
    if (!p) return
    const dx = e.clientX - p.x,
      dy = e.clientY - p.y
    if (!dragged && Math.hypot(dx, dy) < 5) return
    const start = gesture()
    p.x = e.clientX
    p.y = e.clientY
    dragged = true
    const end = gesture()
    const by = start.d ? start.d / Math.max(1, end.d) : 1
    if (home) {
      if (start.d) zoom = clamp(zoom * by, 0.55, 2)
      else angle -= dx * 0.009
      dirty = 22
    } else if (!start.d && (rotating || e.shiftKey || e.buttons & 2)) orbit(dx, dy)
    else navigate(start, end, by)
  }
  canvas.onpointercancel = (e) => pointers.delete(e.pointerId)
  canvas.onpointerup = (e) => {
    if (!pointers.delete(e.pointerId)) return
    if (dragged || move || turnWheel?.cut || e.button !== 0 || e.shiftKey) return
    ray.setFromCamera({ x: (2 * e.clientX) / innerWidth - 1, y: 1 - (2 * e.clientY) / innerHeight }, camera)
    const hit = ray
      .intersectObjects(
        [wheel, housing, surface, bridge, ...cars.filter((c) => c.group.visible).map((c) => c.group)],
        true,
      )
      .find((hit) => (hit.object.material?.opacity !== undefined ? hit.object.material.opacity > 0.25 : true))
    const seat = funds.hit(ray)
    if (seat != null) return onTap(seat < 0 ? 'bank' : 'car', seat)
    const choice = signs.hit(ray)
    if (choice >= 0) return onTap('road', choice)
    const building = town.hit(ray)
    if (building && (!hit || building.distance < hit.distance)) {
      if (g?.phase === 'start' && g.me === g.actor && [1, 12].includes(building.id))
        return onTap('road', building.id === 1 ? 0 : 1)
      return onTap('tile', building.id)
    }
    if (!hit) return
    if (
      hit.object.parent === surface ||
      hit.object.parent === bridge ||
      hit.object.parent.parent === bridge
    ) {
      const id = space(hit.point, hit.object)
      if (!reduced && hit.object.parent === surface) {
        const tile = village.hit(ray, hit.distance) ?? (id < 0 ? village.pick(hit.point) : null)
        if (tile != null) {
          replay = { tile, time: performance.now() }
          dirty = 3
          return
        }
      }
      if (id >= 0) onTap('tile', id)
    } else if (hit.object.parent === wheel || hit.object.parent === housing) {
      if (home)
        turnWheel = {
          now: performance.now(),
          from: wheel.rotation.y,
          to: wheel.rotation.y + tau * (4 + rand()),
        }
      else onTap('wheel')
    } else
      onTap(
        'car',
        cars.findIndex((c) => c.group === hit.object.parent),
      )
  }
  function magnify(by) {
    if (home) {
      zoom = clamp(zoom * by, 0.55, 2)
      dirty = 20
      return
    }
    const centre = { x: innerWidth / 2, y: innerHeight / 2 }
    navigate(centre, centre, by)
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    const by = Math.exp(e.deltaY * 0.0013)
    if (home) magnify(by)
    else navigate(e, e, by)
  }
  const spinCamera = camera.clone()
  let lastShadow = 0,
    slowFrames = 0,
    economy = false
  const openingTime = performance.now()
  let first = true,
    lastFrame = 0
  function frame(t) {
    requestAnimationFrame(frame)
    if (document.hidden) return
    // Keep the passive scenery from monopolising the GPU on slower browsers.
    if (replay && (move || t - replay.time >= 2100)) replay = null
    const resting = !replay && !move && !turnWheel && dirty <= 0 && (!arrival || t - arrival.time > 1600)
    if (resting && (g?.phase === 'lobby' || document.querySelector('dialog[open]'))) return
    if (resting && (reduced || t - lastFrame < (economy ? 440 : lowPower ? 105 : 64))) return
    if (!economy && lastFrame && dirty > 0 && !reduced) {
      slowFrames = t - lastFrame > 108 ? slowFrames + 1 : 0
      if (slowFrames >= 4) {
        economy = true
        renderer.setPixelRatio(Math.min(devicePixelRatio, 1.15))
        dirty = 2
      }
    }
    const dt = t - lastFrame
    lastFrame = t
    dirty--
    const landscape = innerHeight <= 520 && innerWidth > innerHeight
    const wide = landscape || (innerWidth > 780 && innerWidth / innerHeight > 1.03)
    if (move) {
      const delta = Math.max(0, t - move.last)
      move.ms = advance(move.ms, delta, (move.spin.path?.length || 1) - 1)
      move.last = t
      if (move.ms >= spinMs && move.count === -1) {
        move.count = 0
        move.announce(0)
      }
    }
    const mix = move && follow ? wheelView(move.ms, move.cinematic) : 0
    const closeup = mix === 1
    if (turnWheel) {
      const v = reduced ? 1 : clamp((move ? move.ms : t - turnWheel.now) / spinMs, 0, 1)
      const coast = 1 - (1 - v) ** 2.36
      const tick = T.MathUtils.smoothstep(v, 0.81, 0.95) * Math.sin((1 - v) * Math.PI * 14) * 0.061
      wheel.rotation.y = T.MathUtils.lerp(turnWheel.from, turnWheel.to, coast) + tick
      if (v >= 1) {
        wheel.rotation.y %= tau
        turnWheel = null
        renderer.shadowMap.needsUpdate = true
      }
    }
    let roadId = home ? null : g.players[g.turn].pos
    if (move) {
      const { spin, i, ms } = move,
        path = spin.path
      if (path?.length > 1) {
        const { index, u, landed } = progress(ms, path.length - 1)
        roadId = path[index + (u > 0.5 ? 1 : 0)]
        const road = route.paths.get(path[index] + ':' + path[index + 1])
        const pt = road.curve.getPointAt(u),
          tangent = road.curve.getTangentAt(u)
        const c = cars[i].group
        c.position.set(pt.x, 0, pt.y)
        const heading = -Math.atan2(tangent.y, tangent.x)
        c.rotation.y +=
          Math.atan2(Math.sin(heading - c.rotation.y), Math.cos(heading - c.rotation.y)) *
          (1 - Math.exp(-dt / 62))
        seatCar(c, road.deck)
        const p = g.players[i],
          before = move.before
        const family = (q) => 1 + Number(!!q.married) + q.kids
        if (before && family(p) > family(before)) {
          const f = landed === path.length - 1 ? clamp((ms - move.finish + 890) / 670, 0, 1) : 0
          cars[i].pegs.forEach((parts, j) => {
            if (j >= family(before) && j < family(p))
              for (const piece of parts) {
                piece.visible = f > 0
                piece.userData.seat ??= piece.position.y
                piece.position.y = piece.userData.seat + 1.84 * (1 - f) ** 2
              }
          })
        }
        if (landed === path.length - 1 && !arrival) {
          const tile = b.nodes[path.at(-1)]
          arrival = {
            time: t,
            change: i === g.me ? cashEffect(before, p) : 0,
            special: ['degree', 'wedding', 'baby', 'retire', 'mansion', 'cottage'].includes(tile.kind),
          }
          arrival.tile = tile.id
        }
        if (landed !== move.count) {
          move.count = landed
          move.announce(landed)
        }
      }
      if (ms >= move.finish) {
        funds.update(g)
        move.resolve()
        move = null
        place()
        dirty = 32
      }
    }
    const car = home ? null : cars[move?.i ?? g.turn].group.position
    for (const deck of route.decks) {
      const underneath = deck.start === 42 ? [134, 135] : deck.start === 111 ? [76, 77] : [64, 65]
      const fade = !overview && underneath.includes(roadId)
      const opacity = fade ? 0.105 : 1
      deck.opacity ??= 1
      if (Math.abs(opacity - deck.opacity) > 0.001) {
        deck.opacity = reduced ? opacity : T.MathUtils.lerp(deck.opacity, opacity, 1 - Math.exp(-dt * 0.008))
        deck.fade(deck.opacity)
        dirty = 4
        renderer.shadowMap.needsUpdate = true
      }
    }
    const showTown = car && !overview && tilt < 1.3 && (follow || focus.distanceTo(car) < 5)
    const elapsed = arrival && showTown ? t - arrival.time : -1
    const f = clamp(elapsed / 620, 0, 1)
    const pop = f === 0 ? 0 : f === 1 ? 1 : 1 + (2.7 * (f - 1) + 1.7) * (f - 1) ** 2
    const time = reduced ? 68 : 60 + Math.max(0, t - openingTime) * 0.001
    const landing = arrival && !reduced ? (t - arrival.time) / 1000 : -1
    town.frame(time, arrival?.tile, landing)
    const road = showTown && !move && ['start', 'route'].includes(g.phase)
    signs.frame(g, road ? targets[g.players[g.turn].pos] : car, road, tilt, angle)
    burst(car, elapsed, arrival?.change, arrival?.special)
    if (home || follow || overview) {
      if (home) goal.set(wide ? -2.43 : -0.102, 0.52, wide ? 3.59 : 3.58)
      else if (overview) goal.set(0, 0.1, -1)
      else {
        goal.copy(cars[move?.i ?? g.turn].group.position)
        if (road) goal.copy(targets[g.players[g.turn].pos])
        if (move && !arrival) goal.y = Math.max(0.12, car.y * 0.72)
        if (showTown) {
          goal.y += 0.28 + pop * 0.31
          goal.z -= pop * 0.44
        }
      }
    }
    routeMarker.visible = routeMarker.visible && !move
    if (overview && dirty > 0 && !move) fitBoard()
    if (!home) {
      ring.position.copy(cars[move?.i ?? g.turn].group.position)
      ring.position.y += 0.036
      ring.visible = !move || !!arrival
      ring.scale.setScalar(1)
    }
    const aspect = camera.aspect
    // Fit the physical spinner and the front car between the box title and the player slip.
    const slip = home && !wide && document.querySelector('.welcome')
    const top = slip ? document.querySelector('h1.title').getBoundingClientRect().bottom : 0
    const bottom = slip ? slip.getBoundingClientRect().top : innerHeight
    const available = Math.max(0.26, (bottom - top) / innerHeight)
    const radius = Math.min(
      195,
      zoom *
        (home
          ? wide
            ? 15.68
            : Math.max(13, 10.76 / aspect, 9.95 / available)
          : overview
            ? mapRadius()
            : follow
              ? carRadius()
              : freeRadius),
    )
    const yaw = angle
    const ease = T.MathUtils.smoothstep(t - transitionStart, 0, 385)
    const k =
      first || reduced
        ? 1
        : 1 - Math.exp(-(move?.spin.path?.length > 1 ? 0.009 : 0.0052) * clamp(dt, 8, 155) * ease)
    // Interpolate around the target. A straight flight from the reverse
    // side to Follow car could otherwise flip through a vertical view.
    eye.subVectors(camera.position, focus)
    const oldYaw = Math.atan2(eye.x, eye.z)
    const oldPitch = Math.atan2(eye.y, Math.hypot(eye.x, eye.z))
    const turn = Math.atan2(Math.sin(yaw - oldYaw), Math.cos(yaw - oldYaw))
    focus.lerp(goal, k)
    orient(
      camera.position,
      oldYaw + turn * k,
      T.MathUtils.lerp(oldPitch, tilt, k),
      T.MathUtils.lerp(eye.length(), radius, k),
    ).add(focus)
    orient(eye, yaw, tilt, radius).add(focus)
    if (
      !reduced &&
      (camera.position.distanceToSquared(eye) > 0.0001 || focus.distanceToSquared(goal) > 0.0001)
    )
      dirty = Math.max(2, dirty)
    // Keep useful depth precision when the entire table is in view. The printed
    // sheet and the red binding are only a fraction of a centimetre apart.
    camera.near = Math.max(0.15, (camera.position.y - 3.2) * 0.59)
    camera.lookAt(focus)
    const free = !home && !follow && !overview
    const offsetX = free
      ? freeX
      : home && wide
        ? -(landscape ? 0.148 : 0.105)
        : landscape && !home
          ? -0.145
          : 0
    const offsetY = free
      ? freeY
      : home
        ? wide
          ? 0
          : 0.516 - (top + bottom) / 2 / innerHeight
        : (frameOffset ?? (wide ? 0.04 : road && innerHeight <= 690 ? 0.141 : 0.087))
    camera.setViewOffset(
      innerWidth,
      innerHeight,
      T.MathUtils.lerp(camera.view?.offsetX ?? 0, innerWidth * offsetX, k),
      T.MathUtils.lerp(camera.view?.offsetY ?? 0, innerHeight * offsetY, k),
      innerWidth,
      innerHeight,
    )
    const distance = camera.position.distanceTo(focus)
    scene.fog.near = distance + 8
    scene.fog.far = distance + (home ? 19 : 27)
    wheelPose = !!mix
    const active = mix ? spinCamera : camera
    if (mix) {
      const dist = Math.max(10.1, 9.7 / aspect)
      spinCamera.copy(camera)
      const target = wheelFocus.copy(focus).lerp(new V(wx, 0.58, wz), mix)
      spinCamera.position.lerp(new V(wx, 0.58 + dist * 0.91, wz + dist * 0.415), mix)
      spinCamera.near = Math.max(0.15, (spinCamera.position.y - 3.2) * 0.59)
      spinCamera.lookAt(target)
      spinCamera.view.offsetX *= 1 - mix
      spinCamera.view.offsetY *= 1 - mix
      spinCamera.updateProjectionMatrix()
      scene.fog.near = T.MathUtils.lerp(scene.fog.near, dist + 1.2, mix)
      scene.fog.far = T.MathUtils.lerp(scene.fog.far, dist + 16, mix)
    }
    active.updateMatrixWorld()
    if (!closeup)
      village.update(time, replay?.tile ?? arrival?.tile, replay ? (t - replay.time) * 0.001 : landing)
    if (
      (move?.spin.path && move.ms > spinMs + revealMs) ||
      (!reduced && t - lastShadow > (turnWheel ? 100 : 650))
    ) {
      renderer.shadowMap.needsUpdate = true
      lastShadow = t
    }
    renderer.render(scene, active)
    if (first) renderer.shadowMap.needsUpdate = true
    if (reduced) dirty = first ? 1 : 0
    else if (economy && dirty > 2) dirty = 2
    first = false
  }
  resize()
  update(null)
  requestAnimationFrame(frame)
  return {
    update,
    centre,
    magnify,
    free() {
      release(false)
    },
    tilt() {
      release(!rotating)
      return rotating
    },
    peek(i) {
      frameFree(targets[i], Math.max(6.8, 4.7 / camera.aspect), 1.13)
    },
  }
}
