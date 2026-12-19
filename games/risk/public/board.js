import { seaChart } from './ocean.js'
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { sin, cos, PI, hypot } = Math
const { clamp, lerp, smoothstep } = THREE.MathUtils
const V = THREE.Vector3
const W = 16.5,
  H = 10
const up = new V(0, 1, 0)
const floor = new THREE.Plane(up, 0)

// Build each mould once. Vertex tints pick out the relief in the coloured resin.
function sculpt(type, lite = false) {
  const parts = []
  function part(geometry, x, y, z, shade = 1) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    if (g !== geometry) geometry.dispose()
    g.translate(x, y, z)
    g.deleteAttribute('uv')
    const tint = new Float32Array(g.attributes.position.count * 3).fill(shade)
    g.setAttribute('color', new THREE.BufferAttribute(tint, 3))
    parts.push(g)
  }
  function oval(x, y, z, w, h, d, tilt = 0, shade) {
    part(
      new THREE.SphereGeometry(1, lite ? 6 : 12, lite ? 4 : 8).scale(w, h, d).rotateZ(tilt),
      x,
      y,
      z,
      shade,
    )
  }
  function rod(a, b, r, end = r, shade, sides = lite ? 5 : 12) {
    const dir = new V(...b).sub(new V(...a))
    const g = new THREE.CylinderGeometry(end, r, dir.length(), sides)
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir.normalize()))
    part(g, ...a.map((v, i) => (v + b[i]) / 2), shade)
  }
  function disc(y, r, top, h, shade) {
    rod([0, y, 0], [0, y + h, 0], r, top, shade, lite ? 8 : 32)
  }
  disc(0, 0.49, 0.5, 0.04, 0.55)
  disc(0.04, 0.5, 0.45, 0.06)
  disc(0.1, 0.45, 0.43, 0.014, 1.24)
  if (type === 'gun') {
    for (const s of [-1, 1]) {
      const z = 0.29 * s
      part(new THREE.TorusGeometry(0.242, 0.039, lite ? 4 : 8, lite ? 10 : 24), 0.1, 0.39, z, 0.78)
      for (let i = 0; i < 10; i++) {
        const a = (i * PI) / 5
        rod([0.1, 0.39, z], [0.1 + 0.24 * cos(a), 0.39 + 0.24 * sin(a), z], 0.017)
      }
      rod([0.1, 0.39, z], [0.1, 0.39, z * 1.21], 0.078, 0.055, 1.18)
      rod([-0.51, 0.158, s * 0.065], [0.23, 0.44, s * 0.15], 0.054, 0.09, 0.79, 6)
    }
    rod([0.1, 0.39, -0.3], [0.1, 0.39, 0.3], 0.057)
    const axis = (x) => [x, 0.56 + x * 0.29, 0]
    rod(axis(-0.28), axis(0.66), 0.155, 0.095)
    oval(...axis(-0.28), 0.12, 0.155, 0.15)
    for (const x of [-0.26, -0.12, 0.25, 0.6]) {
      const r = 0.168 - x * 0.068
      rod(axis(x), axis(x + 0.064), r, r, 1.21, 20)
    }
    rod(axis(0.66), axis(0.668), 0.074, 0.074, 0.055)
  } else {
    const mounted = type === 'horse'
    if (mounted) {
      oval(-0.06, 0.58, 0, 0.444, 0.208, 0.187, 0.09)
      oval(0.325, 0.793, 0, 0.14, 0.31, 0.139, -0.36)
      oval(0.468, 1.002, 0, 0.214, 0.107, 0.117, -0.48)
      oval(0.59, 0.921, 0, 0.086, 0.073, 0.09, -0.48, 0.84)
      oval(0.262, 0.86, 0, 0.075, 0.29, 0.098, -0.39, 0.68)
      oval(-0.486, 0.455, 0, 0.068, 0.273, 0.084, -0.36, 0.73)
      for (const s of [-1, 1]) {
        rod([0.37, 1.05, s * 0.064], [0.343, 1.19, s * 0.095], 0.042, 0.008)
        oval(0.475, 1.035, s * 0.102, 0.022, 0.022, 0.019, 0, 0.4)
        rod([0.54, 0.94, s * 0.082], [0.17, 0.91, s * 0.145], 0.013)
        for (const x of [-0.325, 0.229]) {
          const knee = [x + s * 0.072, 0.32, s * 0.105]
          const foot = [x + s * 0.151, 0.148, s * 0.125]
          rod([x, 0.57, s * 0.096], knee, 0.098, 0.049)
          rod(knee, foot, 0.047, 0.035)
          oval(...foot, 0.069, 0.045, 0.046, 0, 0.6)
        }
        rod([-0.09, 0.82, s * 0.1], [0.047, 0.65, s * 0.195], 0.073, 0.058)
        rod([0.047, 0.65, s * 0.195], [-0.046, 0.453, s * 0.202], 0.048, 0.041, 0.72)
        rod([-0.03, 1.033, s * 0.105], [0.175, 0.912, s * 0.145], 0.048)
      }
      rod([0.162, 0.925, 0.15], [0.498, 1.495, 0.15], 0.022, 0.008, 1.33)
    } else {
      for (const s of [-1, 1]) {
        const knee = [s * 0.151, 0.4, -s * 0.058]
        const foot = [s * 0.19, 0.158, -s * 0.113]
        rod([s * 0.086, 0.639, 0], knee, 0.1, 0.072)
        rod(knee, foot, 0.077, 0.06, 0.77)
        oval(foot[0] + 0.039, 0.165, foot[2], 0.119, 0.06, 0.079, 0, 0.66)
      }
      part(new THREE.BoxGeometry(0.157, 0.28, 0.285), -0.17, 0.84, 0, 0.74)
      for (const s of [-1, 1]) {
        const elbow = [s * 0.116, 0.759, s * 0.201]
        rod([0.006, 0.93, s * 0.135], elbow, 0.079, 0.059)
        rod(elbow, [s * 0.2 + 0.105, 0.944 + s * 0.075, 0.118], 0.056, 0.05)
      }
      rod([-0.331, 0.74, 0.108], [0.288, 1.015, 0.108], 0.062, 0.032, 0.71)
      rod([0.237, 0.993, 0.108], [0.675, 1.188, 0.108], 0.027)
      rod([0.658, 1.18, 0.108], [0.818, 1.252, 0.108], 0.021, 0.001, 1.35)
      rod([-0.019, 0.699, -0.141], [0.117, 0.959, 0.105], 0.027, 0.027, 1.31)
    }
    const y = mounted ? 0.773 : 0.563
    const x = mounted ? -0.065 : 0
    const k = mounted ? 0.78 : 1
    oval(x, y + 0.23 * k, 0, 0.153 * k, 0.275 * k, 0.205 * k)
    oval(x, y + 0.145 * k, 0, 0.16 * k, 0.052 * k, 0.196 * k, 0, 0.68)
    const head = y + 0.561 * k
    oval(x + 0.026, head, 0, 0.128 * k, 0.158 * k, 0.121 * k)
    oval(x + 0.145 * k, head, 0, 0.039 * k, 0.038 * k, 0.031 * k)
    oval(x + 0.039, head + 0.091 * k, 0, 0.163 * k, 0.025, 0.144 * k, 0, 0.69)
    rod([x, head + 0.09 * k, 0], [x, head + 0.279 * k, 0], 0.132 * k, 0.163 * k)
    oval(x, head + 0.282 * k, 0, 0.166 * k, 0.027, 0.166 * k, 0, 1.24)
    oval(x - 0.072, head + 0.316 * k, 0, 0.049, 0.09, 0.049, 0.32)
  }
  const result = mergeGeometries(parts)
  parts.forEach((g) => g.dispose())
  return result
}

export function createBoard(
  container,
  points,
  colors,
  onPick,
  names = [],
  links = [],
  intro = false,
  crossings = [],
) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  const canvas = renderer.domElement
  const hud = document.createElement('canvas')
  const ctx = hud.getContext('2d')
  const frame = document.createElement('div')
  frame.style.cssText = 'position:relative;width:100%;height:100%;overflow:hidden;user-select:none'
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab'
  hud.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
  frame.append(canvas, hud)
  container.append(frame)

  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 80)
  const sun = new THREE.DirectionalLight(0xfff5de, 2.3)
  sun.position.set(-5, 10, -4)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, far: 30 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.normalBias = 0.009
  sun.shadow.bias = -0.00025
  scene.add(sun, new THREE.HemisphereLight(0xfffaff, 0xc2a483, 1.85))
  const rim = new THREE.DirectionalLight(0xc4ddff, 1.4)
  rim.position.set(6, 3, 5)
  scene.add(rim)

  let raf = 0,
    dead = false
  function invalidate(shadows = false) {
    if (shadows) renderer.shadowMap.needsUpdate = true
    if (!dead && !raf) raf = requestAnimationFrame(render)
  }
  const sea = seaChart(scene, renderer, () => invalidate(true))
  let draggable = false,
    idleTimer
  const lite = { man: sculpt('man', true), horse: sculpt('horse', true), gun: sculpt('gun', true) }
  const moulds = { man: sculpt('man'), horse: sculpt('horse'), gun: sculpt('gun') }
  // Use exact denominations for the visible detachment. Very large stacks
  // retain a compact formation and carry the exact strength on the badge.
  const cast = new Map()
  function formation(n, high = false) {
    const models = high ? moulds : lite
    const code = Math.min(3, Math.floor(n / 10)) * 10 + (n % 10)
    if (!code) return { geometry: models.man, scale: 0.24 }
    const key = code + (high ? 50 : 0)
    if (!cast.has(key)) {
      const pieces = [
        ...Array(Math.floor(code / 10)).fill(models.gun),
        ...(code % 10 >= 5 ? [models.horse] : []),
        ...Array(code % 5).fill(models.man),
      ]
      const cols = Math.ceil(Math.sqrt(pieces.length))
      const group = pieces.map((geo, i) => {
        const row = Math.floor(i / cols)
        const count = Math.min(cols, pieces.length - row * cols)
        return geo
          .clone()
          .translate(
            ((i % cols) - (count - 1) * 0.5) * 1.28,
            0,
            (row - (Math.ceil(pieces.length / cols) - 1) * 0.5) * 1.28,
          )
      })
      cast.set(key, { geometry: mergeGeometries(group), scale: 0.245 / (1 + 0.23 * (cols - 1)) })
      group.forEach((x) => x.dispose())
    }
    return cast.get(key)
  }
  const paints = colors.map(
    (color) =>
      new THREE.MeshStandardMaterial({
        color,
        roughness: 0.335,
        metalness: 0.07,
        vertexColors: true,
      }),
  )
  const bases = colors.map((color) => new THREE.MeshBasicMaterial({ color }))
  const ring = new THREE.RingGeometry(0.296, 0.35, 48).rotateX(-PI / 2)
  const line = new THREE.RingGeometry(0.37, 0.387, 48).rotateX(-PI / 2)
  const gold = new THREE.MeshBasicMaterial({ color: 0xffc53e })
  const white = new THREE.MeshBasicMaterial({ color: 0xfff9df })
  const dark = new THREE.MeshBasicMaterial({ color: 0x21170f, transparent: true, opacity: 0.65 })
  const backing = new THREE.RingGeometry(0.255, 0.408, 48).rotateX(-PI / 2)
  const units = points.map(([x, y], i) => {
    const anchor = new V((x - 0.5) * W, 0.084, (y - 0.5) * H)
    const piece = new THREE.Mesh(moulds.man, paints[0])
    piece.castShadow = true
    piece.position.copy(anchor)
    const marker = new THREE.Group()
    marker.position.copy(anchor)
    marker.position.y = 0.128
    const halo = new THREE.Mesh(ring, white)
    const edge = new THREE.Mesh(line, white)
    const outline = new THREE.Mesh(backing, dark)
    marker.scale.setScalar(0.7)
    outline.position.y = 0.005
    halo.position.y = edge.position.y = 0.009
    marker.add(outline, halo, edge)
    piece.visible = marker.visible = false
    scene.add(piece, marker)
    return { i, anchor, piece, marker, halo, edge, heading: 0.18 * sin(i * 41) - 0.25 }
  })
  // The board stays in map coordinates. Only the camera rotates in portrait.
  let w = 1,
    h = 1,
    ratio = 1,
    fit = 1,
    portrait = false
  let view, tween, fight, win, selected, drag, hovered
  let targets = new Set(),
    pulseUntil = 0
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const homeView = () =>
    intro
      ? { x: portrait ? -0.8 : 1.6, z: 1.1, yaw: -0.28, tilt: 0.74, zoom: portrait ? 2.4 : 1.55 }
      : { x: 0, z: 0, yaw: portrait ? PI / 2 : 0, tilt: 0.39, zoom: 1 }
  function applyView() {
    const { yaw, tilt, zoom, x, z } = view
    const pixels = fit * zoom
    const side = h <= 600 && w > h && w <= 950
    const dx = side ? 66 : 0,
      dy = side ? -20 : portrait ? 13 : 22
    camera.left = (-w / 2 + dx) / pixels
    camera.right = (w / 2 + dx) / pixels
    camera.bottom = (-h / 2 - dy) / pixels
    camera.top = (h / 2 - dy) / pixels
    camera.position.set(x + 30 * sin(yaw) * sin(tilt), 30 * cos(tilt), z + 30 * cos(yaw) * sin(tilt))
    camera.lookAt(x, 0, z)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  function moveTo(end, ms = 480) {
    const start = { ...view }
    const angle = end.yaw - start.yaw
    start.yaw = end.yaw - Math.atan2(sin(angle), cos(angle))
    tween = { start, end, time: performance.now(), ms: reduced.matches ? 1 : ms }
    invalidate()
  }
  function home() {
    moveTo(homeView())
  }
  function focus(index, placing = false) {
    if (!units[index]) return
    const { x, z } = units[index].anchor
    moveTo(
      {
        ...view,
        x,
        z,
        zoom: placing ? clamp(view.zoom, 1.45, 3) : clamp(Math.min(w, h) / (4.6 * fit), 1.6, 5),
      },
      placing ? 300 : 480,
    )
  }
  function resize() {
    const oldPortrait = portrait
    w = Math.max(1, frame.clientWidth)
    h = Math.max(1, frame.clientHeight)
    portrait = h > w * 1.12
    const width = portrait ? H : W,
      height = portrait ? W : H
    const side = h <= 600 && w > h && w <= 950
    const inset = side ? 54 : portrait ? Math.min(h * 0.43, 334) : Math.min(h * 0.25, 174)
    fit = Math.min((w - (side ? 266 : 0)) / (width + 0.42), (h - inset) / (height * cos(0.39) + 0.28))
    ratio = Math.min(devicePixelRatio || 1, 1.85, Math.max(1, Math.sqrt(4500000 / (w * h))))
    renderer.setPixelRatio(ratio)
    renderer.setSize(w, h, false)
    hud.width = Math.round(w * ratio)
    hud.height = Math.round(h * ratio)
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    if (!view || portrait !== oldPortrait) {
      view = homeView()
      tween = null
      if (fight) fight.restore = null
      else if (selected != null && targets.has(selected)) focus(selected, true)
    }
    applyView()
    invalidate(true)
  }
  function screen(point) {
    const p = point.clone().project(camera)
    return { x: ((1 + p.x) * w) / 2, y: ((1 - p.y) * h) / 2 }
  }
  const ray = new THREE.Raycaster()
  function ground({ x, y }) {
    ray.setFromCamera({ x: (x / w) * 2 - 1, y: 1 - (y / h) * 2 }, camera)
    return ray.ray.intersectPlane(floor, new V())
  }
  let aimed, attacking
  function update(g, source, choices = []) {
    let changed =
      g.target !== aimed ||
      source !== selected ||
      choices.length !== targets.size ||
      choices.some((i) => !targets.has(i)) ||
      (win && g.winner == null)
    if (source !== selected && source != null) pulseUntil = performance.now() + 2400
    aimed = g.target
    attacking = g.phase === 'attack' || g.phase === 'defend'
    selected = source
    targets = new Set(choices)
    sea.highlight(source, targets)
    draggable = g.canDrag
    if (g.winner == null) win = null
    for (const unit of units) {
      const { owner, n } = g.board[unit.i]
      const color = g.players[owner]?.color ?? 0
      if (unit.n !== n || unit.owner !== owner || unit.color !== color) changed = true
      unit.n = n
      unit.owner = owner
      unit.color = color
      if (unit.piece.geometry !== formation(n, fit * view.zoom > 118).geometry) unit.pop = performance.now()
      unit.piece.geometry = formation(n, fit * view.zoom > 118).geometry
      unit.piece.material = paints[color]
      unit.piece.visible = n > 0
    }
    if (changed) invalidate(true)
  }
  function battle(b) {
    const a = units[b.from].anchor,
      d = units[b.to].anchor
    const centre = a.clone().lerp(d, 0.5)
    const span = a.distanceTo(d)
    const zoom = clamp(Math.min(w / (span + 2.15), h / (span + 2.9)) / fit, 0.92, 5)
    const tilt = 0.79
    // Move the action above the dice tray.
    const offset = (h * 0.135) / (fit * zoom * cos(tilt))
    moveTo(
      { ...view, x: centre.x + sin(view.yaw) * offset, z: centre.z + cos(view.yaw) * offset, tilt, zoom },
      520,
    )
    fight = {
      ...b,
      restore: fight?.restore ?? { ...view },
      time: performance.now(),
      angle: Math.atan2(a.z - d.z, d.x - a.x),
    }
    invalidate(true)
  }
  function victory(winner) {
    fight = null
    win = { winner, time: performance.now() }
    home()
    invalidate(true)
  }

  function positionPieces(now) {
    const t = fight ? (now - fight.time) / 1000 : 0
    const pulse = reduced.matches ? 0 : sin(now * 0.005) * clamp((pulseUntil - now) / 480, 0, 1)
    for (const unit of units) {
      const { i, piece, anchor, marker, halo, edge } = unit
      const chosen = i === selected || i === drag?.from
      const attacking = fight?.from === i
      const defending = fight?.to === i
      const active = chosen || i === hovered || attacking || defending || (win && unit.owner === win.winner)
      marker.visible = !!active || targets.has(i)
      halo.material = active ? gold : white
      edge.material = active ? white : (bases[unit.color] ?? white)
      marker.scale.setScalar(active ? 0.91 + 0.055 * pulse : 0.68)
      piece.position.copy(anchor)
      piece.rotation.set(0, unit.heading + (portrait ? PI / 2 : 0), 0)
      // A conquered position still has its last defender until the impact.
      piece.visible = unit.n > 0 || (defending && t < 1.5)
      const shape = formation(unit.n || 0, fit * view.zoom > 118)
      piece.geometry = shape.geometry
      let scale = shape.scale * (chosen ? 1.15 : 1)
      if (!reduced.matches && unit.pop && now - unit.pop < 360)
        scale *= 1 + 0.27 * sin((PI * (now - unit.pop)) / 360)
      if (drag?.from === i) {
        piece.position.copy(drag.point)
        piece.position.y = 0.22
        scale *= 1.32
      } else if (attacking || defending) {
        const loss = attacking ? fight.lostRed : fight.lostBlue
        const advance = smoothstep(t, 0.35, 0.93) * (1 - smoothstep(t, 1.65, 2.29))
        piece.rotation.y = fight.angle + (attacking ? 0 : PI)
        if (!reduced.matches) {
          const other = units[attacking ? fight.to : fight.from].anchor
          const distance = anchor.distanceTo(other)
          const step = Math.min(0.88, Math.max(0, distance - 0.74)) * (attacking ? 0.78 : 0.22)
          piece.position.lerp(other, (advance * step) / Math.max(0.01, distance))
          piece.position.y = anchor.y + advance * Math.abs(sin(17 * t)) * 0.064
          const recoil = loss ? Math.max(0, 1 - Math.abs(t - 1.34) * 3.4) : 0
          piece.rotation.z = recoil * 0.65
          scale += 0.065 * advance - recoil * 0.1
          if (!unit.n) scale *= 1 - smoothstep(t, 1.2, 1.5)
        }
      } else if (win && unit.owner === win.winner && !reduced.matches) {
        const wave = (now - win.time) / 1000 - (anchor.x + W / 2) * 0.08
        if (wave > 0 && wave < 1.6) piece.position.y = anchor.y + 0.32 * Math.abs(sin((wave * PI) / 0.8))
      }
      piece.scale.setScalar(scale)
      unit.base = screen(anchor)
      unit.top = screen(piece.position.clone().addScaledVector(up, scale * (unit.n >= 10 ? 0.7 : 1.4)))
    }
  }

  // Lay out in CSS pixels so numbers are readable even at overview scale.
  function badges(now) {
    ctx.clearRect(0, 0, w, h)
    const r = clamp(6.3 + fit * view.zoom * 0.062, 7.8, 16)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    // Sea crossings and chart lettering stay upright when the table turns.
    ctx.save()
    if (!intro) {
      const focus = attacking && selected != null
      const route = (a, b, active, chosen, wrap = false) => {
        const dx = b.x - a.x,
          dy = b.y - a.y,
          d = hypot(dx, dy)
        if (d < 2) return
        ctx.save()
        ctx.translate(a.x, a.y)
        ctx.rotate(Math.atan2(dy, dx))
        ctx.globalAlpha = active ? (aimed == null || chosen ? 1 : 0.48) : focus ? 0.08 : 0.45
        const ink = chosen ? '#ff8656' : active ? '#fffbd1' : '#ffda80'
        const bend = Math.min(d * 0.19, 35)
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.quadraticCurveTo(d / 2, -bend, d, 0)
        ctx.lineCap = 'round'
        ctx.strokeStyle = '#102534'
        if (!active) ctx.setLineDash([1.3, 4])
        ctx.lineWidth = active ? 4 : 1.9
        ctx.stroke()
        ctx.lineWidth = active ? 2.3 : 1.2
        ctx.strokeStyle = ink
        if (!active) ctx.setLineDash([1.3, 4])
        ctx.stroke()
        ctx.setLineDash([])
        ctx.translate(wrap ? d : d / 2, wrap ? 0 : -bend / 2)
        ctx.fillStyle = ink
        ctx.strokeStyle = '#0c212e'
        ctx.lineWidth = 2
        ctx.beginPath()
        if (active) {
          ctx.moveTo(7, 0)
          ctx.lineTo(-5, -6)
          ctx.lineTo(-2, 0)
          ctx.lineTo(-5, 6)
          ctx.closePath()
        } else if (wrap) ctx.arc(0, 0, 4, 0, PI * 2)
        ctx.stroke()
        ctx.fill()
        if (wrap && !active) {
          ctx.fillStyle = '#182332'
          ctx.fillRect(-3, -1, 6, 2)
        }
        ctx.restore()
      }
      const connect = (i, j, active) => {
        if (Math.abs(points[i][0] - points[j][0]) > 0.7) {
          const edge = (k) => screen(new V(Math.sign(units[k].anchor.x) * 8.35, 0, units[k].anchor.z))
          route(units[i].base, edge(i), active, j === aimed, true)
          if (active) route(edge(j), units[j].base, true, j === aimed)
          else route(units[j].base, edge(j), false, false, true)
        } else route(units[i].base, units[j].base, active, j === aimed)
      }
      for (const [i, j] of crossings) if (!focus || (i !== selected && j !== selected)) connect(i, j, false)
      if (focus) for (const j of targets) connect(selected, j, true)
    }
    ctx.restore()
    if (!intro) {
      ctx.fillStyle = '#d3eddf80'
      ctx.font = 'italic ' + clamp(fit * view.zoom * 0.195, 10, 22) + 'px Georgia'
      for (const [x, z, label] of [
        [-6, 2.85, 'P A C I F I C'],
        [-2, 0.5, 'Atlantic'],
        [3.25, 2.05, 'Indian Ocean'],
        [0.5, -4.35, 'Arctic Ocean'],
      ]) {
        const a = screen(new V(x, 0, z))
        ctx.fillText(label, a.x, a.y)
      }
    }
    if (!intro && !fight) {
      // A compass rose printed into the sea, independent of the HUD controls.
      const c = screen(new V(-6.65, 0, 3.91)),
        r = clamp(fit * view.zoom * 0.68, 16, 100)
      ctx.save()
      ctx.translate(c.x, c.y)
      ctx.rotate(-view.yaw)
      ctx.strokeStyle = '#ffda93ac'
      ctx.lineWidth = 1
      for (const radius of [0.63, 0.73, 0.78]) {
        ctx.beginPath()
        ctx.arc(0, 0, radius * r, 0, 2 * PI)
        ctx.stroke()
      }
      for (let j = 0; j < 32; j++) {
        ctx.beginPath()
        ctx.moveTo(0, -r * 0.64)
        ctx.lineTo(0, -r * 0.73)
        ctx.stroke()
        ctx.rotate(PI / 16)
      }
      for (let j = 0; j < 8; j++) {
        for (const dir of [-1, 1]) {
          ctx.fillStyle = dir === 1 ? '#efd19ac9' : '#a8763cb5'
          ctx.beginPath()
          ctx.moveTo(0, -r * (j % 2 ? 0.58 : 1))
          ctx.lineTo(r * 0.16 * dir, -r * 0.1)
          ctx.lineTo(0, 0)
          ctx.fill()
        }
        ctx.rotate(PI / 4)
      }
      ctx.font = 'bold ' + clamp(r * 0.34, 10, 20) + 'px Georgia'
      ctx.fillStyle = '#f5ddb3'
      ctx.fillText('N', 0, -r * 1.18)
      ctx.restore()
    }
    const shown = []
    for (const u of units) {
      u.bx = u.by = Infinity
      if (u.n == null || u.owner === -1) continue
      const { x, y } = u.base
      if (x < -r || y < -r || x > w + r || y > h + r) continue
      u.radius = r * (u.n >= 100 ? 1.25 : 1)
      const offset = Math.max(r * 0.72, fit * view.zoom * 0.147)
      u.bx = x + offset
      u.by = y + offset * 0.91
      shown.push(u)
    }
    for (let pass = 0; pass < 5; pass++) {
      for (let i = 0; i < shown.length; i++) {
        const a = shown[i]
        for (let j = 0; j < i; j++) {
          const b = shown[j]
          const dx = a.bx - b.bx,
            dy = a.by - b.by
          const d = hypot(dx, dy) || 0.01
          const overlap = (a.radius + b.radius + 2 - d) * 0.5
          if (overlap <= 0) continue
          a.bx += (dx * overlap) / d
          a.by += (dy * overlap) / d
          b.bx -= (dx * overlap) / d
          b.by -= (dy * overlap) / d
        }
      }
    }
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold ' + Math.round(r * 1.21) + 'px system-ui,sans-serif'
    for (const u of shown) {
      const highlight =
        u.i === selected || u.i === hovered || u.i === drag?.from || u.i === fight?.from || u.i === fight?.to
      const x = u.bx,
        y = u.by
      ctx.beginPath()
      ctx.arc(x, y, u.radius, 0, PI * 2)
      ctx.fillStyle = u.n ? colors[u.color] : '#102432de'
      ctx.shadowColor = '#150c06e6'
      ctx.shadowBlur = 3 * ratio
      ctx.shadowOffsetY = ratio
      ctx.fill()
      ctx.shadowColor = 'transparent'
      ctx.strokeStyle = highlight ? '#ffcf48' : u.n ? '#fff8e8' : colors[u.color]
      ctx.lineWidth = highlight ? 3 : targets.has(u.i) ? 2 : 1.2
      ctx.stroke()
      const { r: red, g, b } = paints[u.color].color
      ctx.fillStyle = 0.2126 * red + 0.7152 * g + 0.0722 * b > 0.195 ? '#14110d' : 'white'
      if (!u.n) {
        ctx.fillStyle = targets.has(u.i) ? '#ffe19e' : '#ffffff9c'
        if (targets.has(u.i)) {
          ctx.beginPath()
          ctx.arc(x, y, u.radius + 2, 0, PI * 2)
          ctx.strokeStyle = '#ffe19e'
          ctx.lineWidth = 1
          ctx.stroke()
        }
      }
      ctx.fillText(u.n || (targets.has(u.i) ? '+' : '·'), x, y + 0.35, u.radius * 1.72)
    }
    const scale = fit * view.zoom
    if (!fight)
      for (const u of shown) {
        if (scale < 102 && u.i !== selected && u.i !== hovered) {
          if (
            scale >= 52 &&
            !targets.size &&
            !shown.some((other) => other !== u && hypot(other.bx - u.base.x, other.by - u.base.y + 20) < 38)
          ) {
            ctx.font = 'bold 11px Georgia'
            ctx.fillStyle = '#fff2d1'
            ctx.strokeStyle = '#132327be'
            ctx.lineWidth = 2.5
            ctx.strokeText(names[u.i], u.base.x, u.base.y - 20)
            ctx.fillText(names[u.i], u.base.x, u.base.y - 20)
          }
          continue
        }
        const text = names[u.i]
        ctx.font = 'bold ' + clamp(scale * 0.099, 11, 18) + 'px Georgia'
        const x = u.base.x,
          y = u.base.y - Math.max(22, scale * 0.31)
        ctx.fillStyle = '#0a2028df'
        const width = ctx.measureText(text).width + 12
        ctx.beginPath()
        ctx.roundRect(x - width / 2, y - 11, width, 22, 5)
        ctx.fill()
        ctx.fillStyle = '#fff2cb'
        ctx.fillText(text, x, y)
      }
    if (drag) {
      const a = units[drag.from].base,
        b = screen(drag.point)
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.lineTo(b.x, b.y)
      ctx.setLineDash([5, 5])
      ctx.strokeStyle = '#ffdb70'
      ctx.lineWidth = 2.5
      ctx.stroke()
      ctx.setLineDash([])
    }
    if (fight) {
      const t = (now - fight.time) / 1000
      if (!reduced.matches && t > 0.65 && t < 1.94) {
        // Short volleys follow the soldiers even while the camera moves.
        ctx.save()
        for (const [source, target, delay] of [
          [fight.from, fight.to, 0.65],
          [fight.to, fight.from, 0.85],
        ]) {
          const elapsed = t - delay
          if (elapsed < 0) continue
          const a = units[source].top,
            b = units[target].top
          const u = clamp(elapsed / 0.31, 0, 1)
          if (u < 1) {
            ctx.beginPath()
            ctx.arc(lerp(a.x, b.x, u), lerp(a.y, b.y, u) - 25 * sin(PI * u), 3, 0, 2 * PI)
            ctx.fillStyle = '#ffcb6b'
            ctx.fill()
          }
          const age = elapsed - 0.31
          if (age < 0) continue
          for (let k = 0; k < 15; k++) {
            const spark = k < 8
            const r = age * (spark ? 94 : 34)
            ctx.globalAlpha = Math.max(0, 1 - age / (spark ? 0.38 : 0.76)) * (spark ? 1 : 0.32)
            ctx.fillStyle = spark ? '#ffac2e' : '#e3dbc8'
            ctx.beginPath()
            ctx.arc(
              b.x + r * cos(5 * k),
              b.y + r * sin(5 * k) - age * 35,
              spark ? 2.7 : 7 + age * 23,
              0,
              2 * PI,
            )
            ctx.fill()
          }
        }
        ctx.restore()
      }
      if (t > 1.08 && t < 2.26) {
        for (const [i, lost] of [
          [fight.from, fight.lostRed],
          [fight.to, fight.lostBlue],
        ]) {
          if (!lost) continue
          const { x, y } = units[i].top
          const dy = reduced.matches ? 30 : 12 + (t - 1) * 35
          ctx.globalAlpha = 1 - smoothstep(t, 1.91, 2.26)
          ctx.font = '900 24px system-ui,sans-serif'
          ctx.lineWidth = 4
          ctx.strokeStyle = '#471c14'
          ctx.fillStyle = '#fff4d3'
          ctx.strokeText('−' + lost, x, y - dy)
          ctx.fillText('−' + lost, x, y - dy)
        }
        ctx.globalAlpha = 1
      }
    }
    if (win && !reduced.matches) {
      const t = (now - win.time) / 1000
      if (t < 4.5) {
        ctx.globalAlpha = 1 - smoothstep(t, 3.5, 4.5)
        const color = units.find((u) => u.owner === win.winner)?.color
        for (let j = 0; j < 100; j++) {
          const x = ((j * 0.618034) % 1) * w + 36 * sin(j + t * 3)
          const y = (t * (0.41 + 0.08 * cos(j)) - ((j * 0.451) % 1)) * h
          ctx.save()
          ctx.translate(x, y)
          ctx.rotate(j + t * 4)
          ctx.fillStyle = j % 3 ? '#ffda65' : (colors[color] ?? 'white')
          ctx.fillRect(-4, -2, 9, 4 * sin(t * 7 + j))
          ctx.restore()
        }
        ctx.globalAlpha = 1
      }
    }
  }

  function render(now) {
    raf = 0
    if (fight && now - fight.time >= 2300) {
      const restore = fight.restore
      fight = null
      if (restore) moveTo(restore)
      renderer.shadowMap.needsUpdate = true
    }
    if (tween) {
      const t = smoothstep(now - tween.time, 0, tween.ms)
      for (const key of Object.keys(view)) view[key] = lerp(tween.start[key], tween.end[key], t)
      if (t === 1) tween = null
      renderer.shadowMap.needsUpdate = true
    }
    applyView()
    if (intro && !reduced.matches && !tween) {
      view.yaw = -0.28 + 0.12 * sin(now * 0.00017)
      applyView()
    }
    sea.frame(reduced.matches ? 0 : now * 0.001)
    positionPieces(now)
    if (fight || (win && now - win.time < 4500) || drag) renderer.shadowMap.needsUpdate = true
    renderer.render(scene, camera)
    badges(now)
    clearTimeout(idleTimer)
    if (!reduced.matches) idleTimer = setTimeout(() => invalidate(), 45)
    const celebrating = win && now - win.time < 4500
    const pulsing = selected != null && now < pulseUntil
    if (tween || fight || (!reduced.matches && (pulsing || celebrating))) invalidate()
  }

  function pick(p, omit) {
    let best = Math.max(21, fit * view.zoom * 0.315),
      index = null
    for (const u of units) {
      if (u.i === omit || !u.base || u.n == null) continue
      const badgeDistance = hypot(p.x - u.bx, p.y - u.by)
      if (badgeDistance <= u.radius) return u.i
      // Projected vertical span covers the body even at maximum zoom.
      const y = clamp(p.y, Math.min(u.top.y, u.base.y), Math.max(u.top.y, u.base.y))
      const d = Math.min(hypot(p.x - u.base.x, p.y - y), badgeDistance)
      if (d < best) {
        index = u.i
        best = d
      }
    }
    const id = sea.pick(ground(p))
    if (id != null && id >= 0 && id !== omit) return id
    return best < 14 ? index : null
  }
  const pointers = new Map()
  let single, pinch
  function local(e) {
    const rect = canvas.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }
  function pair() {
    const [a, b] = pointers.values()
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      dist: Math.max(8, hypot(b.x - a.x, b.y - a.y)),
      angle: Math.atan2(b.y - a.y, b.x - a.x),
    }
  }
  function interrupt() {
    tween = null
    if (fight) fight.restore = null
  }
  function constrain() {
    view.x = clamp(view.x, -W / 2, W / 2)
    view.z = clamp(view.z, -H / 2, H / 2)
    applyView()
    invalidate(true)
  }
  function transform(a, b, factor = 1, angle = 0) {
    const before = ground(a)
    view.zoom = clamp(view.zoom * factor, 0.68, 7)
    view.yaw += Math.atan2(sin(angle), cos(angle))
    applyView()
    const offset = before.sub(ground(b))
    view.x += offset.x
    view.z += offset.z
    constrain()
  }
  function down(e) {
    if (e.button !== 0 && e.button !== 2) return
    const p = local(e)
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, p)
    if (pointers.size === 1) {
      const source = pick(p)
      const center = units[source]?.base
      const lift = center && hypot(p.x - center.x, p.y - center.y) < Math.max(20, fit * view.zoom * 0.25)
      single = { ...p, from: source, lift, orbit: e.button === 2 || e.shiftKey, moved: false }
    } else {
      drag = hovered = single = null
      pinch = pair()
      invalidate(true)
    }
    canvas.style.cursor = 'grabbing'
  }
  function move(e) {
    const prev = pointers.get(e.pointerId)
    const p = local(e)
    if (!prev) {
      if (!pointers.size && e.pointerType === 'mouse')
        canvas.style.cursor = pick(p) == null ? 'grab' : 'pointer'
      return
    }
    pointers.set(e.pointerId, p)
    if (pointers.size >= 2) {
      interrupt()
      const next = pair()
      transform(pinch, next, next.dist / pinch.dist, next.angle - pinch.angle)
      pinch = next
      return
    }
    if (!single) return
    if (!single.moved && hypot(p.x - single.x, p.y - single.y) < 7) return
    interrupt()
    single.moved = true
    if (single.orbit) {
      view.yaw += (p.x - prev.x) * 0.009
      view.tilt = clamp(view.tilt + (p.y - prev.y) * 0.006, 0.05, 1.18)
      constrain()
    } else if (
      single.lift &&
      draggable === units[single.from]?.owner &&
      single.from != null &&
      units[single.from].n > 1
    ) {
      drag = { from: single.from, point: ground(p) }
      hovered = pick(p, single.from)
      invalidate(true)
    } else transform(prev, p)
  }
  function end(e) {
    if (!pointers.delete(e.pointerId)) return
    const action = single,
      drop = drag && pick(local(e), drag.from)
    single = drag = hovered = null
    pinch = pointers.size >= 2 ? pair() : null
    canvas.style.cursor = 'grab'
    invalidate(true)
    if (e.type !== 'pointerup' || !action || action.orbit) return
    if (action.from == null) {
      if (!action.moved) {
        const at = ground(action)
        if (at && hypot(at.x + 6.65, at.z - 3.91) < 0.72) home()
        else if (at && sea.nearShip(at)) moveTo({ ...view, x: at.x, z: at.z, zoom: 5, tilt: 1.06 })
      }
      return
    }
    if (!action.moved) onPick(action.from)
    else if (drop != null) onPick(action.from, drop)
  }
  function wheel(e) {
    e.preventDefault()
    interrupt()
    const p = local(e)
    transform(p, p, Math.exp(-clamp(e.deltaY * (e.deltaMode ? 16 : 1), -250, 250) * 0.0018))
  }
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, end)
  canvas.addEventListener('contextmenu', (e) => e.preventDefault())
  canvas.addEventListener('wheel', wheel, { passive: false })
  const observer = new ResizeObserver(resize)
  observer.observe(frame)
  resize()
  function dispose() {
    dead = true
    clearTimeout(idleTimer)
    sea.dispose()
    cast.forEach((v) => v.geometry.dispose())
    cancelAnimationFrame(raf)
    observer.disconnect()
    frame.remove()
    const resources = new Set([
      ...Object.values(lite),
      ...Object.values(moulds),
      ...paints,
      ...bases,
      gold,
      white,
      dark,
    ])
    scene.traverse((obj) => {
      if (obj.isMesh) resources.add(obj.geometry).add(obj.material)
    })
    resources.forEach((resource) => resource.dispose())
    sun.shadow.dispose()
    renderer.dispose()
  }
  return {
    update,
    home,
    focus,
    battle,
    victory,
    dispose,
    zoom(k) {
      moveTo({ ...view, zoom: clamp(view.zoom * k, 0.68, 7) })
    },
    tilt() {
      moveTo({ ...view, tilt: view.tilt > 0.65 ? 0.25 : 0.93 })
    },
    play() {
      intro = false
      home()
    },
  }
}
