import * as T from 'three'
import { RoundedBoxGeometry } from '/life/three/examples/jsm/geometries/RoundedBoxGeometry.js'

const width = 21,
  height = 24,
  mid = -1
function canvas(w, h) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  return el.getContext('2d')
}
function finish(ctx, repeats = 1) {
  const map = new T.CanvasTexture(ctx.canvas)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.set(repeats, repeats)
  map.anisotropy = 8
  return map
}
// Continuous paper fibres and the long rising grain of a polished dining table.
function stock(random, wood) {
  const c = canvas(1024, 1024)
  const data = c.createImageData(1024, 1024)
  const grain = Float32Array.from({ length: 1024 }, () => random() - 0.5)
  for (let x = 0; x < 1024; x++) {
    const a = (Math.PI * x) / 512
    for (let y = 0; y < 1024; y++) {
      const i = 4 * (y * 1024 + x)
      const t =
        y + 8 * Math.sin(a + y * 0.022) + 3 * Math.sin(a * 2 + y * 0.009) + 0.48 * Math.sin(6 * a + 0.04 * y)
      const n = grain[Math.floor(t) & 1023] * 0.6 + grain[Math.floor(t * 2) & 1023] * 0.4
      const value = wood
        ? 0.85 +
          0.25 * n +
          0.066 * Math.sin(t * 0.18) +
          0.031 * Math.sin(1.1 * t) +
          0.05 * Math.cos(t * 0.037) +
          0.115 * random()
        : 0.62 + 0.38 * random()
      data.data[i] = (wood ? 147 : 255) * value
      data.data[i + 1] = (wood ? 90 : 255) * value
      data.data[i + 2] = (wood ? 54 : 255) * value
      data.data[i + 3] = 255
    }
  }
  c.putImageData(data, 0, 0)
  return finish(c, wood ? 8 : 3)
}
const stops = ['start', 'wedding', 'retire', 'degree', 'bridge', 'mansion', 'cottage', 'fork']
// Printed centre lines also guide the steering, clearance checks and crossbars.
const spans = [
  [42, 46],
  [111, 114],
  [124, 126],
]
export function roads(board) {
  const { nodes } = board
  // Give the two converging lanes separate space for their last captions.
  Object.assign(nodes[56], { x: -6.62, z: -11.35 })
  Object.assign(nodes[63], { x: -5.84, z: -10.25 })
  Object.assign(nodes[65], { x: -3.26, z: -10.32 })
  Object.assign(nodes[66], { x: -3.42, z: -9.3 })
  Object.assign(nodes[67], { x: -3.49, z: -8.28 })
  Object.assign(nodes[75], { x: 3.86, z: -6.34 })
  Object.assign(nodes[76], { x: 4.41, z: -6.99 })
  Object.assign(nodes[77], { x: 4.44, z: -9.17 })
  Object.assign(nodes[78], { x: 4.58, z: -10.16 })
  Object.assign(nodes[111], { x: 6.25, z: -7.99 })
  Object.assign(nodes[114], { x: 2.57, z: -7.99 })
  Object.assign(nodes[115], { x: 1.53, z: -7.81 })
  Object.assign(nodes[124], { x: -1.96, z: -12.07 })
  Object.assign(nodes[126], { x: -4.66, z: -9.99 })
  const decks = spans.map(([start, end]) => {
    const a = nodes[start],
      b = nodes[end],
      dx = b.x - a.x,
      dz = b.z - a.z
    const length = Math.hypot(dx, dz),
      angle = Math.atan2(dz, dx)
    const along = (x, z) => ((x - a.x) * dx + (z - a.z) * dz) / length
    const arch = (s) =>
      0.012 + 1.07 * (1 - T.MathUtils.smoothstep(Math.abs(s - length / 2), 0.23, length / 2 - 0.37))
    for (let i = start; i <= end; i++) {
      const f = (i - start) / (end - start)
      Object.assign(nodes[i], { x: a.x + dx * f, z: a.z + dz * f, y: 0 })
    }
    return { a, b, start, end, length, angle, along, arch }
  })
  const edges = [],
    paths = new Map(),
    samples = []
  for (const p of nodes)
    for (const id of p.next) {
      const q = nodes[id],
        prev = nodes.filter((n) => n.next.includes(p.id)),
        incoming = nodes.filter((n) => n.next.includes(id))
      const deck = decks.find((s) => p.id >= s.start && p.id < s.end)
      const a = deck || p.next.length > 1 || prev.length !== 1 ? p : prev[0]
      const b = deck || incoming.length > 1 || q.next.length !== 1 ? q : nodes[q.next[0]]
      const curve = new T.CubicBezierCurve(
        new T.Vector2(p.x, p.z),
        new T.Vector2(p.x + (q.x - a.x) * 0.16, p.z + (q.z - a.z) * 0.16),
        new T.Vector2(q.x - (b.x - p.x) * 0.16, q.z - (b.z - p.z) * 0.16),
        new T.Vector2(q.x, q.z),
      )
      curve.arcLengthDivisions = 24
      const edge = { p, q, curve, deck }
      edges.push(edge)
      paths.set(p.id + ':' + id, edge)
      for (const v of curve.getPoints(14)) samples.push({ x: v.x, z: v.y })
    }
  // Signed distance from the rotated footprint to the nearest lane or spinner.
  function clear(x, z, w, d, angle = 0) {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    function distance(px, pz) {
      const dx = px - x,
        dz = pz - z
      return Math.hypot(
        Math.max(0, Math.abs(c * dx - s * dz) - w / 2),
        Math.max(0, Math.abs(s * dx + c * dz) - d / 2),
      )
    }
    const [wx, wz, r] = board.wheel
    return distance(wx, wz) > r + 0.31 && !samples.some((p) => distance(p.x, p.z) < 0.555)
  }
  return { edges, decks, paths, clear }
}
function caption(c, n, angle = 0) {
  const stop = stops.includes(n.kind)
  c.save()
  // Keep lettering upright. Only rotate on steep, straight stretches.
  if (Math.abs(angle) > Math.PI / 2) angle += angle > 0 ? -Math.PI : Math.PI
  if (!stop && Math.abs(angle) > 1.02) c.rotate(angle)
  c.scale(0.01, 0.01)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = stop ? '#fff6da' : '#291606'
  const text = n.kind === 'start' ? 'START' : n.title
  const words = text.split(' ')
  const rows = text.length > 10 && words.length > 1 ? [words.slice(0, -1).join(' '), words.at(-1)] : [text]
  if (n.v)
    rows.push(
      (n.kind === 'cash' ? (n.v < 0 ? '−' : '+') : '') + '£' + (Math.abs(n.v) * 1000).toLocaleString('en-GB'),
    )
  rows.forEach((s, i) => {
    const limit = rows.length > 2 && i !== 1 ? 61 : 66
    let size = stop ? 16 : 14
    c.font = 'bold ' + size + 'px Georgia'
    size = Math.min(size, (limit * size) / Math.max(1, c.measureText(s).width))
    c.font = 'bold ' + size + 'px Georgia'
    c.fillText(s, 0, (i - (rows.length - 1) / 2) * 15)
  })
  c.restore()
}
// Draw the whole road in one pass per ink. Shared edges stay continuous through bends and forks.
function print(c, board, route, image) {
  const { nodes } = board
  c.save()
  c.scale(c.canvas.width / width, c.canvas.height / height)
  c.translate(width / 2, height / 2 - mid)
  c.fillStyle = '#688643'
  c.fillRect(-10.5, -13, 21, 24)
  if (image) c.drawImage(image, -10.5, -13, 21, 24)
  const line = new Path2D(),
    elevated = new Path2D(),
    raised = [],
    edges = []
  for (const edge of route.edges) {
    const { p, q, curve, deck } = edge
    if (deck) {
      // A short printed tongue under each ramp leaves the entire adjoining label on the flat.
      if (p.id === deck.start || q.id === deck.end) {
        const v = p.id === deck.start ? p : q,
          sign = v === p ? 1 : -1
        line.moveTo(v.x, v.z)
        line.lineTo(v.x + 0.455 * sign * Math.cos(deck.angle), v.z + 0.455 * sign * Math.sin(deck.angle))
      }
      continue
    }
    edges.push(edge)
    const up = p.y > 0 || q.y > 0
    line.moveTo(p.x, p.z)
    if (up) elevated.moveTo(p.x, p.z)
    let last = p
    for (let k = 1; k <= 16; k++) {
      const v = curve.getPoint(k / 16)
      line.lineTo(v.x, v.y)
      if (up) {
        elevated.lineTo(v.x, v.y)
        const next = { x: v.x, z: v.y, y: T.MathUtils.lerp(p.y, q.y, T.MathUtils.smoothstep(k / 16, 0, 1)) }
        raised.push({ p: last, q: next })
        last = next
      }
    }
  }
  c.lineCap = c.lineJoin = 'round'
  for (const [path, ink, weight] of [
    [elevated, '#036344', 1.75],
    [line, '#241f17', 1.046],
    [line, '#fff9e0', 1],
    [line, '#271a10', 0.883],
    [line, '#feb826', 0.854],
  ]) {
    c.strokeStyle = ink
    c.lineWidth = weight
    c.stroke(path)
  }
  for (const { p, q, curve } of edges) {
    for (const [n, a, b] of [
      [p, 0, 0.5],
      [q, 0.5, 1],
    ]) {
      if (!stops.includes(n.kind) && n.kind !== 'tax') continue
      c.beginPath()
      for (let k = 0; k <= 7; k++) {
        const pos = curve.getPoint(a + ((b - a) * k) / 7)
        c.lineTo(pos.x, pos.y)
      }
      c.lineCap = 'butt'
      c.lineWidth = 0.85
      c.strokeStyle = n.kind === 'tax' ? '#ef8f28' : '#b81522'
      c.stroke()
      c.fillStyle = c.strokeStyle
      c.beginPath()
      c.arc(n.x, n.z, 0.425, 0, Math.PI * 2)
      c.fill()
    }
    const m = curve.getPoint(0.5),
      d = curve.getTangent(0.5)
    c.strokeStyle = '#4d2c16'
    c.lineWidth = 0.015
    c.beginPath()
    c.moveTo(m.x - d.y * 0.433, m.y + d.x * 0.433)
    c.lineTo(m.x + d.y * 0.433, m.y - d.x * 0.433)
    c.stroke()
  }
  for (const n of nodes) {
    if (route.decks.some((d) => n.id > d.start && n.id < d.end)) continue
    const prev = nodes.find((v) => v.next.includes(n.id)) || n
    const next = nodes[n.next[0]] || n
    c.save()
    c.translate(n.x, n.z)
    if (n.id === 134) c.translate(-0.075, -0.135)
    if (n.id === 65) c.translate(0.08, 0.085)
    if (n.id === 77) c.translate(0, -0.035)
    caption(c, n, [134, 65, 77].includes(n.id) ? 0 : Math.atan2(next.z - prev.z, next.x - prev.x))
    c.restore()
  }
  // The bound edges, centre hinge and printed registration rules.
  c.strokeStyle = '#8a101b'
  c.lineWidth = 0.41
  c.strokeRect(-10.5, -13, 21, 24)
  c.fillStyle = '#291b1380'
  c.fillRect(-10.5, mid - 0.029, 21, 0.045)
  c.fillStyle = '#fff4ca70'
  c.fillRect(-10.5, mid + 0.016, 21, 0.018)
  c.restore()
  return raised
}
function elevation(x, z, raised) {
  let h = 0,
    nearest = 0.89
  for (const { p, q } of raised) {
    if (Math.abs(x - p.x) > 1.14 || Math.abs(z - p.z) > 1.14) continue
    const dx = q.x - p.x,
      dz = q.z - p.z
    const t = T.MathUtils.clamp(((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz), 0, 1)
    const d = Math.hypot(x - p.x - t * dx, z - p.z - t * dz)
    if (d >= nearest) continue
    nearest = d
    const y = T.MathUtils.lerp(p.y, q.y, t) * 0.66
    const ridge = 0.12 * Math.sin(x * 14 - z * 4) * Math.sin(z * 15 + x)
    h =
      y *
      (1 - T.MathUtils.smoothstep(d, 0.53, 0.86 + ridge * 0.34)) *
      (1 + ridge * T.MathUtils.smoothstep(d, 0.53, 0.68))
  }
  return h
}
export function tabletop(scene, board, random, refresh, low) {
  const wood = stock(random, true),
    paper = stock(random, false)
  const desk = new T.Mesh(
    new T.PlaneGeometry(280, 280),
    new T.MeshStandardMaterial({ map: wood, bumpMap: wood, bumpScale: 0.035, roughness: 0.44 }),
  )
  desk.rotation.x = -Math.PI / 2
  desk.position.y = -0.19
  desk.receiveShadow = true
  scene.add(desk)
  const shadow = canvas(512, 512)
  shadow.shadowBlur = 7
  shadow.shadowColor = '#150602'
  shadow.fillStyle = '#0e0703'
  shadow.fillRect(15, 15, 482, 482)
  const contact = new T.Mesh(
    new T.PlaneGeometry((width * 512) / 482, (height * 512) / 482),
    new T.MeshBasicMaterial({ map: finish(shadow), transparent: true, depthWrite: false, opacity: 0.84 }),
  )
  contact.rotation.x = -Math.PI / 2
  contact.position.set(0.067, -0.184, mid + 0.05)
  scene.add(contact)
  const base = new T.Mesh(
    new RoundedBoxGeometry(width + 0.035, 0.185, height + 0.035, 3, 0.055),
    new T.MeshStandardMaterial({ color: '#75101a', roughness: 0.58, bumpMap: paper, bumpScale: 0.009 }),
  )
  base.position.set(0, -0.1, mid)
  base.castShadow = true
  scene.add(base)
  const route = roads(board)
  const scale = low ? 116 : 164
  const ctx = canvas(width * scale, height * scale)
  const raised = print(ctx, board, route)
  const sheet = finish(ctx)
  sheet.wrapS = sheet.wrapT = T.ClampToEdgeWrapping
  const art = new Image()
  art.onload = () => {
    print(ctx, board, route, art)
    sheet.needsUpdate = true
    refresh()
  }
  art.src = new URL('./countryside.jpg', import.meta.url).href
  const geo = new T.PlaneGeometry(width, height, width * 11, height * 11).rotateX(-Math.PI / 2)
  const xyz = geo.attributes.position
  for (let i = 0; i < xyz.count; i++) xyz.setY(i, elevation(xyz.getX(i), xyz.getZ(i) + mid, raised))
  geo.computeVertexNormals()
  // Keep the fold-out sheet continuous but only submit visible sections. Flat print
  // needs two triangles per section. The raised roads retain all their samples.
  const surface = new T.Group()
  const printMaterial = new T.MeshStandardMaterial({
    map: sheet,
    roughness: 0.59,
    bumpMap: paper,
    bumpScale: 0.005,
  })
  const stride = width * 11 + 1,
    span = 33
  for (let row = 0; row < height * 11; row += span)
    for (let col = 0; col < width * 11; col += span) {
      const tile = new T.BufferGeometry()
      for (const [key, attr] of Object.entries(geo.attributes)) tile.setAttribute(key, attr)
      let flat = true
      for (let j = 0; flat && j <= span; j++)
        for (let i = 0; i <= span; i++)
          if (xyz.getY((row + j) * stride + col + i) > 0) {
            flat = false
            break
          }
      const indices = [],
        step = flat ? span : 1
      for (let j = 0; j < span; j += step)
        for (let i = 0; i < span; i += step) {
          const a = (row + j) * stride + col + i,
            b = a + step * stride
          indices.push(a, b, a + step, b, b + step, a + step)
        }
      tile.setIndex(indices)
      tile.boundingSphere = new T.Sphere(
        new T.Vector3((col + span / 2) / 11 - width / 2, 0.5, (row + span / 2) / 11 - height / 2),
        2.35,
      )
      const patch = new T.Mesh(tile, printMaterial)
      patch.receiveShadow = true
      patch.castShadow = !flat
      surface.add(patch)
    }
  surface.position.z = mid
  scene.add(surface)
  const bridge = new T.Group()
  for (const d of route.decks) overpass(bridge, board, d)
  scene.add(bridge)
  function deckHeight(x, z, d) {
    return (d ? d.arch(d.along(x, z)) : elevation(x, z, raised)) + 0.022
  }
  function spanAt(id) {
    return route.decks.find((d) => id > d.start && id < d.end)
  }
  const targets = board.nodes.map((n) => new T.Vector3(n.x, deckHeight(n.x, n.z, spanAt(n.id)), n.z))
  function space(point, object) {
    const surfaceDeck = object?.userData.span || object?.parent.userData.span
    if (surfaceDeck) {
      const { start, end, along, length } = surfaceDeck
      return start + Math.round((along(point.x, point.z) / length) * (end - start))
    }
    let best = 0.63 ** 2,
      id = -1
    for (const [i, v] of targets.entries()) {
      if (spanAt(i)) continue
      const d = (point.x - v.x) ** 2 + (point.z - v.z) ** 2
      if (d < best) {
        best = d
        id = i
      }
    }
    return id
  }
  return { surface, bridge, targets, space, deckHeight, route, spanAt }
}
// A studio window and its narrow glazing bars reflected in glossy plastic.
export function daylight(renderer, scene) {
  const n = 256,
    pixels = new Uint16Array(n * n * 2)
  for (let y = 0; y < n / 2; y++)
    for (let x = 0; x < n; x++) {
      const a = (x / n - 0.5) * Math.PI * 2,
        h = (y / (n / 2) - 0.5) * Math.PI,
        i = 4 * (x + n * y)
      const light = h > 0 ? 0.57 + 0.48 * Math.sin(h) : 0.236 + 0.1 * Math.sin(12 * a)
      const side = Math.abs(a - 2.62)
      const window = side < 0.56 && h > 0.061 && h < 1.14 && side > 0.026 && Math.abs(h - 0.57) > 0.02 ? 5 : 0
      const strip = Math.abs(a + 1.33) < 0.134 && h > 0.14 && h < 1.3 ? 3.7 : 0
      const hot = window + strip
      const rgb = [light * 1.16 + hot, light + hot, light * 0.77 + hot * 1.06]
      for (let j = 0; j < 3; j++) pixels[i + j] = T.DataUtils.toHalfFloat(rgb[j])
      pixels[i + 3] = T.DataUtils.toHalfFloat(1)
    }
  const hdr = new T.DataTexture(pixels, n, n / 2, T.RGBAFormat, T.HalfFloatType)
  hdr.mapping = T.EquirectangularReflectionMapping
  hdr.needsUpdate = true
  scene.environment = hdr
  scene.environmentIntensity = 0.265
  scene.background = new T.Color('#362112')
  scene.fog = new T.Fog('#715138', 20, 46)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.92
}

// UVs and guard rails are sampled from the same height function as both car axles.
function overpass(group, board, d) {
  const { a, start, end, angle, length, arch } = d,
    margin = 0.38,
    run = length - 2 * margin
  const c = canvas(Math.round(run * 320), 320)
  c.scale(c.canvas.width / run, 320)
  c.translate(-margin, 0.5)
  for (const [colour, w] of [
    ['#fff6df', 1],
    ['#442816', 0.89],
    ['#feb826', 0.856],
  ]) {
    c.fillStyle = colour
    c.fillRect(margin, -w / 2, run, w)
  }
  c.fillStyle = '#472813'
  const step = length / (end - start)
  for (let j = start; j < end; j++) {
    c.fillRect((j - start + 0.5) * step - 0.009, -0.437, 0.018, 0.874)
    if (j === start) continue
    c.save()
    c.translate((j - start) * step, 0)
    if (start === 111) c.scale(0.81, 1)
    c.rotate(Math.abs(angle) > Math.PI / 2 ? Math.PI : 0)
    caption(c, board.nodes[j])
    c.restore()
  }
  const road = new T.PlaneGeometry(run, 1, 60, 1).rotateX(-Math.PI / 2)
  const pos = road.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setY(i, arch(pos.getX(i) + length / 2))
  road.computeVertexNormals()
  const deck = new T.Mesh(road, new T.MeshStandardMaterial({ map: finish(c), roughness: 0.55 }))
  deck.userData.span = d
  deck.rotation.y = -angle
  deck.position.set(a.x + (Math.cos(angle) * length) / 2, 0, a.z + (Math.sin(angle) * length) / 2)
  deck.receiveShadow = deck.castShadow = true
  group.add(deck)
  // Extrude each strip vertically, then bend its vertices. A rotated box can
  // break through the printed face on a steep slope.
  const ivory = new T.MeshStandardMaterial({ color: '#ffedce', roughness: 0.38 })
  for (let side = -1; side <= 1; side++) {
    const strip = new T.BoxGeometry(run, side ? 0.158 : 0.089, side ? 0.05 : 1, 60, 1, 1)
    const p = strip.attributes.position
    for (let i = 0; i < p.count; i++) {
      p.setY(i, p.getY(i) + arch(p.getX(i) + length / 2) + (side ? 0.002 : -0.052))
    }
    strip.computeVertexNormals()
    const band = new T.Mesh(strip, ivory)
    band.position.z = side * 0.507
    band.castShadow = band.receiveShadow = true
    deck.add(band)
  }
  deck.traverse((o) => {
    o.material.transparent = true
  })
  d.fade = (v) => {
    deck.traverse((o) => {
      o.material.opacity = v
      o.material.depthWrite = v > 0.97
      o.castShadow = v > 0.85
    })
  }
}
