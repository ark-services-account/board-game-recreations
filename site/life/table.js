import * as T from 'three'
import { waterways, flowingWater } from './water.js'
import { landscape } from './landscape.js'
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
  Object.assign(nodes[63], { x: -5.79, z: -10.35 })
  Object.assign(nodes[65], { x: -3.26, z: -10.32 })
  nodes[66].z = -9.3
  nodes[67].z = -8.28
  nodes[75].x = 3.86
  Object.assign(nodes[76], { x: 4.41, z: -6.99 })
  Object.assign(nodes[77], { x: 4.44, z: -9.17 })
  Object.assign(nodes[78], { x: 4.58, z: -10.16 })
  Object.assign(nodes[111], { x: 6.25, z: -7.99 })
  Object.assign(nodes[114], { x: 2.57, z: -7.99 })
  Object.assign(nodes[115], { x: 1.53, z: -7.81 })
  Object.assign(nodes[124], { x: -1.96, z: -12.07 })
  Object.assign(nodes[126], { x: -4.66, z: -9.99 })
  // Keep long rows on a common axis right up to the bend.
  for (const [first, last, axis, value] of [
    [48, 53, 'x', -8.35],
    [66, 68, 'x', -3.45],
    [69, 75, 'z', -6.36],
    [97, 102, 'z', -4.1],
    [103, 109, 'z', -5.28],
    [126, 131, 'x', -4.66],
    [133, 134, 'z', -2.88],
    [153, 155, 'z', 8.1],
    [157, 159, 'z', 6.29],
  ])
    for (let i = first; i <= last; i++) nodes[i][axis] = value
  // Spread the two exits of each tight fork before laying down their borders.
  nodes[48].z = -2.23
  Object.assign(nodes[57], { x: -7.16, z: -3.89 })
  Object.assign(nodes[58], { x: -6.39, z: -4.77 })
  Object.assign(nodes[96], { x: -2.55, z: -3.09 })
  nodes[103].x = -0.63
  Object.assign(nodes[132], { x: -5.68, z: -3.51 })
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
  const point = (p) => new T.Vector2(p.x, p.z)
  const links = nodes.map(() => [])
  for (const p of nodes)
    for (const id of p.next) {
      links[p.id].push(nodes[id])
      links[id].push(p)
    }
  // Keep the tangent parallel to a straight run. Otherwise bisect the bend
  // using unit vectors so a longer neighbouring space cannot pull it sideways.
  function control(p, q, deck) {
    const v = point(p),
      axis = point(q).sub(v),
      length = axis.length()
    axis.normalize()
    if (deck || links[p.id].length !== 2) return v.addScaledVector(axis, length / 3)
    const other = links[p.id].find((n) => n !== q)
    const entering = v.clone().sub(point(other)).normalize()
    const straight = (d) => Math.min(Math.abs(d.x), Math.abs(d.y)) < 0.0001
    let tangent = axis.clone().add(entering).normalize()
    if (straight(axis) !== straight(entering) && axis.dot(entering) > 0.26)
      tangent = straight(axis) ? axis : entering
    return v.addScaledVector(tangent, length * 0.36)
  }
  const edges = [],
    paths = new Map(),
    samples = nodes
      .filter((n) => !links[n.id].length)
      .flatMap((n) => [n, { x: n.x - 0.17, z: n.z }, { x: n.x + 0.17, z: n.z }])
  for (const p of nodes)
    for (const id of p.next) {
      const q = nodes[id]
      const deck = decks.find((s) => p.id >= s.start && p.id < s.end)
      const curve = new T.CubicBezierCurve(point(p), control(p, q, deck), control(q, p, deck), point(q))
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
  return { edges, decks, paths, clear, links }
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
// Clip both spaces against one shared line normal to the road halfway
// along its arc. At a fork, divide any overlap between sibling lanes too.
function cut(cell, origin, normal) {
  const side = (v) => (v.x - origin.x) * normal.x + (v.y - origin.y) * normal.y
  const out = []
  for (let i = 0; i < cell.length; i++) {
    const a = cell[i],
      b = cell[(i + 1) % cell.length],
      da = side(a),
      db = side(b)
    if (da <= 0) out.push(a)
    if (da <= 0 !== db <= 0) out.push(a.clone().lerp(b, da / (da - db)))
  }
  return out
}
function paintSpaces(c, board, route) {
  // Raised decks have their own printing. A space on a bridge must not
  // subdivide the lower road, even if it shares a junction with it.
  const flat = board.nodes.map(() => [])
  for (const { p, q, deck } of route.edges)
    if (!deck) {
      flat[p.id].push(q)
      flat[q.id].push(p)
    }
  const cells = board.nodes.map((n) => {
    const v = new T.Vector2(n.x, n.z)
    const adjacent = flat[n.id]
    const neighbours = new Set([
      ...adjacent,
      ...adjacent.filter((q) => flat[q.id].length > 2).flatMap((q) => flat[q.id]),
    ])
    neighbours.delete(n)
    let polygon = [
      [-2, -2],
      [2, -2],
      [2, 2],
      [-2, 2],
    ].map(([x, z]) => new T.Vector2(x, z).add(v))
    for (const q of neighbours) {
      const forward = route.paths.get(n.id + ':' + q.id)
      const edge = forward || route.paths.get(q.id + ':' + n.id)
      // At a fork all three cuts must share the same intersection.
      if (edge && flat[n.id].length <= 2 && flat[q.id].length <= 2) {
        const { curve } = edge
        polygon = cut(
          polygon,
          curve.getPointAt(0.5),
          curve.getTangentAt(0.5).multiplyScalar(forward ? 1 : -1),
        )
      } else {
        const sibling = new T.Vector2(q.x, q.z)
        polygon = cut(polygon, v.clone().lerp(sibling, 0.5), sibling.sub(v))
      }
    }
    const shape = new Path2D()
    polygon.forEach((p) => shape.lineTo(p.x, p.y))
    shape.closePath()
    const lane = new Path2D()
    lane.moveTo(n.x + 0.429, n.z)
    lane.arc(n.x, n.z, 0.429, 0, Math.PI * 2)
    return { shape, lane }
  })
  // Use the swept width of each branch as a local stencil. A nearby parallel
  // road must never inherit the red ink or the lines from the next lane.
  for (const { p, q, curve, deck } of route.edges) {
    if (deck) continue
    const strip = new Path2D(),
      back = []
    for (let j = 0; j <= 16; j++) {
      const v = curve.getPoint(j / 16),
        d = curve.getTangent(j / 16)
      strip.lineTo(v.x + d.y * 0.429, v.y - d.x * 0.429)
      back.push([v.x - d.y * 0.429, v.y + d.x * 0.429])
    }
    for (const pt of back.reverse()) strip.lineTo(...pt)
    strip.closePath()
    for (const n of [p, q]) {
      cells[n.id].lane.addPath(strip)
      // A sibling divider may cross the neighbouring strip before reaching
      // the kerb. Share that stencil so there are no unprinted wedges.
      if (flat[n.id].length > 2) for (const sibling of flat[n.id]) cells[sibling.id].lane.addPath(strip)
    }
  }
  for (const n of board.nodes) {
    if (route.decks.some((d) => n.id > d.start && n.id < d.end)) continue
    const { shape, lane } = cells[n.id]
    c.save()
    c.clip(lane)
    if (stops.includes(n.kind) || n.kind === 'tax') {
      c.fillStyle = n.kind === 'tax' ? '#ef8f28' : '#b81522'
      c.fill(shape)
    }
    c.strokeStyle = '#553514'
    c.lineWidth = 0.016
    c.stroke(shape)
    c.restore()
  }
}
// Draw the whole road in one pass per ink. Shared edges stay continuous through bends and forks.
function print(c, board, route) {
  const { nodes } = board
  c.save()
  c.scale(c.canvas.width / width, c.canvas.height / height)
  c.translate(width / 2, height / 2 - mid)
  const { plantable, water } = landscape(c, waterways)
  route.plantable = plantable
  // Keep the folding seam behind the ink so it cannot be mistaken for a divider.
  c.fillStyle = '#291b1380'
  c.fillRect(-10.5, mid - 0.029, 21, 0.045)
  c.fillStyle = '#fff4ca70'
  c.fillRect(-10.5, mid + 0.016, 21, 0.018)
  const line = new Path2D(),
    elevated = new Path2D(),
    raised = []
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
  for (const n of nodes)
    if (!route.links[n.id].length) {
      line.moveTo(n.x - 0.17, n.z)
      line.lineTo(n.x + 0.17, n.z)
    }
  c.lineCap = c.lineJoin = 'round'
  for (const [path, ink, weight] of [
    [elevated, '#225332', 1.75],
    [elevated, '#477533', 1.57],
    [line, '#183f2f50', 1.16],
    [line, '#23341b75', 1.105],
    [line, '#241f17', 1.046],
    [line, '#fff9e0', 1],
    [line, '#271a10', 0.883],
    [line, '#feb826', 0.854],
  ]) {
    c.strokeStyle = ink
    c.lineWidth = weight
    c.stroke(path)
  }
  route.waterMask = water.finish(line)
  paintSpaces(c, board, route)
  for (const n of nodes) {
    if (route.decks.some((d) => n.id > d.start && n.id < d.end)) continue
    const prev = nodes.find((v) => v.next.includes(n.id)) || n
    const next = nodes[n.next[0]] || n
    c.save()
    c.translate(n.x, n.z)
    if (!route.links[n.id].length) {
      c.fillStyle = '#b81522'
      c.beginPath()
      c.roundRect(-0.597, -0.427, 1.194, 0.854, 0.427)
      c.fill()
    }
    if (n.id === 134) c.translate(-0.075, -0.135)
    if (n.id === 65) c.translate(0.08, 0.085)
    if (n.id === 77) c.translate(0, -0.035)
    caption(c, n, [134, 65, 77].includes(n.id) ? 0 : Math.atan2(next.z - prev.z, next.x - prev.x))
    c.restore()
  }
  // The bound edges.
  c.strokeStyle = '#8a101b'
  c.lineWidth = 0.41
  c.strokeRect(-10.5, -13, 21, 24)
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
export function tabletop(scene, board, random, low) {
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
  route.clock = { value: 0 }
  flowingWater(printMaterial, route.waterMask, route.clock)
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
