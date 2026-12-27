import { daylight, tabletop } from './table.js'
import { dial, motor, buildings } from './pieces.js'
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
  const resolution = lowPower ? 1024 : 2048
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
  const { surface, bridge, targets, space, deckHeight } = tabletop(
    scene,
    b,
    rand,
    () => {
      dirty = 3
    },
    lowPower,
  )
  buildings(scene)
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
    follow = true,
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
      seatCar(group, p.pos >= 43 && p.pos <= 45)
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
  function centre(all = false) {
    follow = true
    overview = all
    zoom = 1
    tilt = all ? 1.43 : 0.92
    angle = all ? 0 : -0.16
    dirty = 30
  }
  function update(state, animate = false) {
    g = state
    home = !g || g.phase === 'lobby'
    place()
    if (home) {
      angle = -0.28
      tilt = 0.73
      zoom = 1
      follow = true
      overview = false
    } else if (animate || !g.spin) {
      centre()
    }
    if (animate && g.spin) {
      const now = performance.now(),
        end = ((g.spin.value - 1) * tau) / 10
      turnWheel = { now, from: wheel.rotation.y, to: end + tau * 4, cut: true }
      if (g.spin.path && !reduced) move = { start: now + 1140, path: g.spin.path, i: g.spin.player }
    } else if (g?.spin && !turnWheel) wheel.rotation.y = ((g.spin.value - 1) * tau) / 10
    dirty = 30
  }
  function resize() {
    renderer.setSize(innerWidth, innerHeight, false)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    dirty = 20
  }
  window.addEventListener('resize', resize)
  const pointers = new Map()
  function pinch() {
    const [a, b] = [...pointers.values()]
    return b ? Math.hypot(b.x - a.x, b.y - a.y) : 0
  }
  canvas.onpointerdown = (e) => {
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
    const old = pinch()
    p.x = e.clientX
    p.y = e.clientY
    dragged = true
    if (old) {
      zoom = clamp((zoom * old) / Math.max(1, pinch()), 0.36, 3.6)
      angle -= dx * 0.005
      tilt = clamp(tilt + dy * 0.004, 0.37, 1.48)
    } else if (e.shiftKey || home) {
      angle -= dx * 0.009
      tilt = clamp(tilt + dy * 0.006, 0.37, 1.48)
    } else {
      const speed = (eye.distanceTo(focus) * 0.66) / innerHeight
      goal.x = clamp(goal.x - (dx * Math.cos(angle) + dy * Math.sin(angle)) * speed, -11, 11)
      goal.z = clamp(goal.z - (dy * Math.cos(angle) - dx * Math.sin(angle)) * speed, -13, 11)
      follow = false
    }
    dirty = 20
  }
  canvas.onpointercancel = (e) => pointers.delete(e.pointerId)
  canvas.onpointerup = (e) => {
    pointers.delete(e.pointerId)
    if (dragged || turnWheel?.cut) return
    ray.setFromCamera({ x: (2 * e.clientX) / innerWidth - 1, y: 1 - (2 * e.clientY) / innerHeight }, camera)
    const hit = ray.intersectObjects(
      [wheel, housing, surface, bridge, ...cars.filter((c) => c.group.visible).map((c) => c.group)],
      true,
    )[0]
    if (!hit) return
    if (hit.object === surface || hit.object === bridge) {
      const id = space(hit.point)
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
    zoom = clamp(zoom * by, 0.36, 3.6)
    dirty = 20
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    magnify(Math.exp(e.deltaY * 0.001))
  }
  const spinCamera = camera.clone()
  let slowFrames = 0,
    economy = false
  let first = true,
    lastFrame = 0
  function frame(t) {
    requestAnimationFrame(frame)
    if (document.hidden) return
    if (!move && !turnWheel && dirty <= 0) {
      return
    }
    if (!economy && lastFrame && dirty > 0) {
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
    const closeup = turnWheel?.cut && t - turnWheel.now < 1190
    if (turnWheel) {
      const v = reduced ? 1 : clamp((t - turnWheel.now) / 990, 0, 1)
      wheel.rotation.y = T.MathUtils.lerp(turnWheel.from, turnWheel.to, 1 - (1 - v) ** 3)
      if (v >= 1 && !closeup) {
        renderer.shadowMap.needsUpdate = true
        wheel.rotation.y %= tau
        turnWheel = null
      }
    }
    if (move) {
      const { path, start, i } = move,
        q = clamp((t - start) / 155, 0, path.length - 1)
      const a = targets[path[Math.floor(q)]],
        d = targets[path[Math.floor(q) + 1]]
      if (d) {
        const c = cars[i].group
        c.position.lerpVectors(a, d, q % 1)
        c.rotation.y = -Math.atan2(d.z - a.z, d.x - a.x)
        const id = path[Math.floor(q)]
        seatCar(c, id >= 42 && id <= 45)
        c.position.y += 0.062 * Math.sin((q % 1) * Math.PI)
      } else {
        move = null
        place()
        dirty = 40
      }
    }
    if (follow) {
      if (home) goal.set(wide ? -2.43 : -0.102, 0.52, wide ? 3.59 : 3.58)
      else if (overview) goal.set(0, 0.1, -1)
      else goal.copy(cars[move?.i ?? g.turn].group.position)
    }
    routeMarker.visible = routeMarker.visible && !move
    if (!home) {
      ring.position.copy(cars[move?.i ?? g.turn].group.position)
      ring.position.y += 0.036
    }
    const aspect = camera.aspect
    // Fit the physical spinner and the front car between the box title and the player slip.
    const slip = home && !wide && document.querySelector('.welcome')
    const top = slip ? document.querySelector('h1.title').getBoundingClientRect().bottom : 0
    const bottom = slip ? slip.getBoundingClientRect().top : innerHeight
    const available = Math.max(0.26, (bottom - top) / innerHeight)
    const radius = Math.min(
      140,
      zoom *
        (home
          ? wide
            ? 15.68
            : Math.max(13, 10.76 / aspect, 9.95 / available)
          : overview
            ? Math.max(45, 36 / aspect)
            : Math.max(10.1, 7.85 / aspect)),
    )
    const yaw = angle
    const k = first || reduced || economy ? 1 : 1 - Math.exp(-0.012 * Math.max(8, dt))
    focus.lerp(goal, k)
    eye
      .set(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt))
      .multiplyScalar(radius)
      .add(focus)
    camera.position.lerp(eye, k)
    camera.lookAt(focus)
    camera.setViewOffset(
      innerWidth,
      innerHeight,
      home && wide ? -innerWidth * (landscape ? 0.148 : 0.105) : 0,
      innerHeight * (home ? (wide ? 0 : 0.516 - (top + bottom) / 2 / innerHeight) : wide ? 0.04 : 0.087),
      innerWidth,
      innerHeight,
    )
    scene.fog.near = radius + 8
    scene.fog.far = radius + (home ? 19 : 27)
    const active = closeup ? spinCamera : camera
    if (closeup) {
      spinCamera.aspect = aspect
      const dist = Math.max(10.3, 10.12 / aspect)
      spinCamera.position.set(wx, 0.6 + dist * 0.866, wz + dist * 0.5)
      spinCamera.lookAt(wx, 0.6, wz)
      spinCamera.updateProjectionMatrix()
      scene.fog.near = dist + 1.2
      scene.fog.far = dist + 16
    }
    active.updateMatrixWorld()
    if (turnWheel || move) renderer.shadowMap.needsUpdate = true
    renderer.render(scene, active)
    if (first) renderer.shadowMap.needsUpdate = true
    if (reduced) dirty = first ? 1 : 0
    else if (economy && dirty > 1) dirty = 1
    first = false
  }
  resize()
  update(null)
  requestAnimationFrame(frame)
  return {
    update,
    centre,
    magnify,
    rotate() {
      angle += Math.PI / 4
      dirty = 25
    },
    peek(i) {
      goal.copy(targets[i])
      follow = false
      overview = false
      zoom = 0.72
      tilt = 1.13
      dirty = 35
    },
  }
}
