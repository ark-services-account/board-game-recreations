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
// Draw the whole road in one pass per ink. Shared edges stay continuous through bends and forks.
function print(c, board, image) {
  const { nodes } = board
  c.save()
  c.scale(c.canvas.width / width, c.canvas.height / height)
  c.translate(width / 2, height / 2 - mid)
  c.fillStyle = '#688643'
  c.fillRect(-10.5, -13, 21, 24)
  if (image) c.drawImage(image, -10.5, -13, 21, 24)
  const edges = []
  const line = new Path2D()
  const elevated = new Path2D()
  const raised = []
  for (const p of nodes) {
    for (const id of p.next) {
      const q = nodes[id]
      if (p.id >= 42 && p.id <= 45) continue
      const prev = nodes.find((n) => n.next.includes(p.id)) || p
      const next = nodes[q.next[0]] || q
      const a = p.next.length > 1 ? p : prev
      const b = q.next.length > 1 ? q : next
      const curve = new T.CubicBezierCurve(
        new T.Vector2(p.x, p.z),
        new T.Vector2(p.x + (q.x - a.x) * 0.17, p.z + (q.z - a.z) * 0.17),
        new T.Vector2(q.x - (b.x - p.x) * 0.17, q.z - (b.z - p.z) * 0.17),
        new T.Vector2(q.x, q.z),
      )
      const up = p.y > 0 || q.y > 0
      line.moveTo(p.x, p.z)
      if (up) elevated.moveTo(p.x, p.z)
      for (let k = 1; k <= 14; k++) {
        const v = curve.getPoint(k / 14)
        line.lineTo(v.x, v.y)
        if (up) elevated.lineTo(v.x, v.y)
      }
      edges.push({ p, q, curve })
      if (up) raised.push({ p, q })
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
    if (n.id >= 43 && n.id <= 45) continue
    const prev = nodes.find((v) => v.next.includes(n.id)) || n
    const next = nodes[n.next[0]] || n
    const angle = Math.atan2(next.z - prev.z, next.x - prev.x)
    c.save()
    c.translate(n.x, n.z)
    if (n.id && n.next.length === 1) c.rotate(angle + (Math.abs(angle) > Math.PI / 2 ? Math.PI : 0))
    const stop = stops.includes(n.kind)
    c.fillStyle = stop ? '#fff4cf' : '#120a04'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.scale(0.01, 0.01)
    const mark = n.v ? (n.v < 0 ? 'Pay ' : 'Receive ') + '£' + Math.abs(n.v) + ',000' : ''
    const words = n.title.split(' ')
    const rows =
      words.length > 1 && n.title.length > 10 ? [words.slice(0, -1).join(' '), words.at(-1)] : [n.title]
    if (mark) rows.push(mark)
    if (n.kind === 'start') rows[0] = 'START'
    rows.forEach((s, i) => {
      c.font = 'bold ' + (n.kind === 'start' ? 19 : 14) + 'px "Times New Roman",serif'
      c.fillText(s, 0, (i - (rows.length - 1) / 2) * 15, 76)
    })
    if (['job', 'tax', 'wedding', 'casino', 'baby', 'sue', 'offer'].includes(n.kind)) {
      c.beginPath()
      c.arc(0, -45, 12, 0, 2 * Math.PI)
      c.lineWidth = 2
      c.strokeStyle = '#fff9e2'
      c.fillStyle = ['#183963', '#97214a', '#246146'][n.id % 3]
      c.fill()
      c.stroke()
      c.fillStyle = '#fff9e0'
      c.font = 'bold 15px Georgia'
      c.fillText({ baby: '♥', wedding: '♥', tax: '£', casino: '♠', job: '★' }[n.kind] || '♦', 0, -44)
    }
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
  let h = 0
  for (const { p, q } of raised) {
    const dx = q.x - p.x,
      dz = q.z - p.z
    const t = T.MathUtils.clamp(((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz), 0, 1)
    const d = Math.hypot(x - p.x - t * dx, z - p.z - t * dz)
    if (d > 0.91) continue
    const y = T.MathUtils.lerp(p.y, q.y, T.MathUtils.smoothstep(t, 0, 1)) * 0.74
    const ridge = 0.12 * Math.sin(x * 14 - z * 4) * Math.sin(z * 15 + x)
    h = Math.max(
      h,
      y *
        (1 - T.MathUtils.smoothstep(d, 0.53, 0.86 + ridge * 0.34)) *
        (1 + ridge * T.MathUtils.smoothstep(d, 0.45, 0.68)),
    )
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
  const scale = low ? 84 : 128
  const ctx = canvas(width * scale, height * scale)
  const raised = print(ctx, board)
  const sheet = finish(ctx)
  sheet.wrapS = sheet.wrapT = T.ClampToEdgeWrapping
  const art = new Image()
  art.onload = () => {
    print(ctx, board, art)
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
  const bridge = overpass(scene, board)
  const targets = board.nodes.map(
    (n) =>
      new T.Vector3(n.x, (n.id >= 43 && n.id <= 45 ? arch(n.x) : elevation(n.x, n.z, raised)) + 0.022, n.z),
  )
  function deckHeight(x, z, bridge) {
    return (bridge ? arch(x) : elevation(x, z, raised)) + 0.022
  }
  function space(point) {
    let best = 0.63 ** 2,
      id = -1
    for (const [i, v] of targets.entries()) {
      const d = (point.x - v.x) ** 2 + (point.z - v.z) ** 2
      if (d < best) {
        best = d
        id = i
      }
    }
    return id
  }
  return { surface, bridge, targets, space, deckHeight }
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

// The long straight crosses the final road. A separate arched deck keeps both routes playable.
const arch = (x) => 0.012 + 1.045 * (1 - T.MathUtils.smoothstep(Math.abs(x + 3.7), 0.22, 2.18))
function overpass(scene, board) {
  const c = canvas(1024, 256)
  c.fillStyle = '#fff6df'
  c.fillRect(0, 0, 1024, 256)
  c.fillStyle = '#442816'
  c.fillRect(0, 22, 1024, 212)
  c.fillStyle = '#feb826'
  c.fillRect(0, 25, 1024, 206)
  c.fillStyle = '#27150c'
  c.textAlign = 'center'
  for (let i = 0; i < 4; i++) c.fillRect(127 + 256 * i, 24, 3, 209)
  for (let i = 0; i < 3; i++) {
    const n = board.nodes[45 - i],
      x = (i + 1) * 256
    c.font = 'bold 34px "Times New Roman",serif'
    c.fillText(n.title, x, n.v ? 118 : 139, 198)
    if (n.v) c.fillText((n.v < 0 ? 'Pay ' : 'Receive ') + '£' + Math.abs(n.v) + ',000', x, 154, 201)
  }
  const ivory = new T.MeshStandardMaterial({ color: '#f5ecd9', roughness: 0.35 })
  const group = new T.Group()
  scene.add(group)
  const road = new T.PlaneGeometry(4.4, 1.064, 56, 1).rotateX(-Math.PI / 2)
  const pos = road.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setY(i, arch(pos.getX(i) - 3.7))
  road.computeVertexNormals()
  const deck = new T.Mesh(road, new T.MeshStandardMaterial({ map: finish(c), roughness: 0.51 }))
  deck.position.set(-3.7, 0, -1.55)
  deck.receiveShadow = deck.castShadow = true
  group.add(deck)
  const box = new T.BoxGeometry()
  const blocks = []
  for (let i = 0; i < 56; i++) {
    const dx = 4.4 / 56,
      x = -5.9 + i * dx,
      y = arch(x),
      dy = arch(x + dx) - y
    for (const side of [0, -1, 1]) {
      const mesh = new T.Mesh(box, ivory)
      mesh.scale.set(Math.hypot(dx, dy) + 0.009, side ? 0.24 : 0.133, side ? 0.065 : 1.062)
      mesh.position.set(x + dx / 2, y + dy / 2 + (side ? 0.009 : -0.104), -1.55 + side * 0.553)
      mesh.rotation.z = Math.atan2(dy, dx)
      mesh.updateMatrix()
      blocks.push(mesh.matrix)
    }
  }
  const beams = new T.InstancedMesh(box, ivory, blocks.length)
  blocks.forEach((m, i) => beams.setMatrixAt(i, m))
  beams.castShadow = beams.receiveShadow = true
  group.add(beams)
  return deck
}
