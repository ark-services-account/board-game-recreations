import * as T from 'three'
import { sites } from './landmarks.js'

// Painted miniatures share geometry, including the jointed parts of the animals and farm machinery.
export function countryside(scene, board, random, clear) {
  const root = new T.Group(),
    groups = new Map(),
    animation = []
  const cube = new T.BoxGeometry(),
    round = new T.SphereGeometry(1, 9, 6),
    bush = new T.IcosahedronGeometry(1, 0)
  const wheel = new T.CylinderGeometry(1, 1, 1, 16),
    spire = new T.ConeGeometry(1, 1, 8)
  const { PI, sin, cos } = Math
  function joint(parent, x, y, z) {
    const o = new T.Object3D()
    o.position.set(x, y, z)
    parent.add(o)
    return o
  }
  function part(geo, parent, color, x, y, z, w, h, d) {
    const o = joint(parent, x, y, z)
    o.scale.set(w, h, d)
    if (!groups.has(geo)) groups.set(geo, [])
    groups.get(geo).push([o, new T.Color(color)])
    return o
  }
  const box = (...args) => part(cube, ...args),
    ball = (...args) => part(round, ...args),
    leaf = (...args) => part(bush, ...args),
    post = (...args) => part(wheel, ...args)
  const ink = '#29221e',
    cream = '#ffefc6',
    red = '#ab361d',
    oak = '#69422a',
    slate = '#445269'
  const movers = []
  function moving(node) {
    movers.push(node)
    node.traverse((n) => (n.userData.moving = true))
  }
  const reserved = sites.map(([, x, z, s]) => ({ x, z, w: 1.2 * s, d: 0.76 * s }))
  function patch(x, z, w, d) {
    reserved.push({ x, z, w: w / 2, d: d / 2 })
    return joint(root, x, 0.008, z)
  }
  function fence(parent, x, z, n, angle = 0) {
    const line = joint(parent, x, 0, z)
    line.rotation.y = angle
    for (let i = 0; i <= n; i++) box(line, oak, 0.25 * i, 0.105, 0, 0.035, 0.21, 0.035)
    for (const y of [0.075, 0.157]) box(line, '#d2aa70', 0.125 * n, y, 0, 0.25 * n, 0.026, 0.026)
  }
  function cottage(x, z, s, roof, style = 0) {
    while (s > 0.27 && !clear(x, z, s * 1.33, s * 1.14)) s -= 0.025
    if (s <= 0.27) return
    const house = patch(x, z, s * 1.36, s * 1.12)
    house.scale.setScalar(s)
    box(house, '#a87b52', 0, 0.053, 0, 1.23, 0.11, 0.92)
    box(house, cream, 0, 0.31, 0, 1.1, 0.57, 0.8)
    box(house, oak, 0, 0.27, 0.414, 0.198, 0.4, 0.042)
    box(house, '#c6a580', 0, 0.083, 0.486, 0.324, 0.089, 0.184)
    for (const side of [-1, 1]) {
      const px = side * 0.353
      for (let j = 0; j < 6; j++) {
        const dz = 0.045 + j * 0.082
        box(
          house,
          new T.Color(roof).multiplyScalar(j % 2 ? 0.82 : 1.05),
          0,
          0.888 - 0.687 * dz,
          dz * side,
          1.24,
          0.078,
          0.129,
        ).rotation.x = side * 0.462
      }
      box(house, slate, px, 0.34, 0.411, 0.187, 0.219, 0.033)
      box(house, cream, px, 0.34, 0.432, 0.021, 0.212, 0.015)
      box(house, cream, px, 0.34, 0.432, 0.186, 0.022, 0.015)
      box(house, oak, px, 0.206, 0.424, 0.24, 0.042, 0.083)
      box(house, slate, side * 0.558, 0.315, 0, 0.02, 0.202, 0.223)
      box(house, cream, side * 0.574, 0.315, 0, 0.013, 0.024, 0.223)
      box(house, cream, side * 0.574, 0.315, 0, 0.013, 0.202, 0.023)
      for (let i = 0; i < 5; i++)
        box(house, cream, 0.544 * side, 0.61 + 0.055 * i, 0, 0.018, 0.063, 0.76 - 0.14 * i)
    }
    box(house, red, -0.36, 0.83, -0.14, 0.152, 0.49, 0.143)
    box(house, oak, -0.36, 1.078, -0.14, 0.19, 0.065, 0.175)
    if (style === 1) {
      box(house, cream, 0.27, 0.782, 0.22, 0.414, 1.49, 0.424)
      box(house, oak, 0.27, 1.485, 0.22, 0.488, 0.092, 0.488)
      part(spire, house, slate, 0.27, 1.882, 0.22, 0.355, 0.771, 0.355)
      ball(house, '#d5982c', 0.27, 2.284, 0.22, 0.055, 0.055, 0.055)
      for (const [col, sz, dz] of [
        [ink, 0.145, 0.44],
        [cream, 0.125, 0.46],
      ])
        post(house, col, 0.27, 1.235, dz, sz, 0.032, sz).rotation.x = PI / 2
      box(house, ink, 0.27, 1.272, 0.483, 0.017, 0.084, 0.015)
      box(house, ink, 0.304, 1.235, 0.483, 0.085, 0.018, 0.015)
    }
    if (style === 2) {
      const axle = joint(house, 0, 0.81, 0.613)
      ball(house, red, 0, 0.81, 0.667, 0.089, 0.089, 0.092)
      for (let j = 0; j < 4; j++) {
        const arm = joint(axle, 0, 0, 0)
        arm.rotation.z = (PI * j) / 2
        box(arm, oak, 0, 0.38, 0, 0.033, 0.76, 0.043)
        for (let k = 0; k < 6; k++) box(arm, cream, 0.067, 0.276 + k * 0.086, 0, 0.141, 0.074, 0.036)
      }
      moving(axle)
      animation.push((t) => (axle.rotation.z = -t * 0.67))
    }
  }
  cottage(-3.04, 6.57, 0.46, red, 2)
  cottage(3.43, 4.38, 0.73, red, 1)
  cottage(5.27, -3.98, 0.65, slate)
  cottage(-1.31, -10.96, 0.64, red)
  cottage(3.76, -11.71, 0.68, slate, 2)
  cottage(-7.91, 3.24, 0.63, slate)
  cottage(8.93, 9.57, 0.83, red, 2)
  cottage(-8.96, -11.21, 0.71, red)
  function sheep(p, x, z, size, seed) {
    const body = joint(p, x, 0, z)
    body.scale.setScalar(size)
    ball(body, '#e8dbb8', 0, 0.174, 0, 0.171, 0.111, 0.099)
    for (let i = 0; i < 7; i++)
      ball(
        body,
        i % 2 ? cream : '#fff6dd',
        0.102 * cos(i * 2.4),
        0.223,
        0.055 * sin(i * 2.4),
        0.072,
        0.068,
        0.064,
      )
    const head = joint(body, 0.121, 0.208, 0)
    ball(head, ink, 0.067, -0.014, 0, 0.064, 0.068, 0.062)
    ball(head, '#514135', 0.111, -0.042, 0, 0.039, 0.035, 0.044)
    ball(head, cream, 0.044, 0.043, 0, 0.06, 0.034, 0.051)
    const legs = []
    for (const side of [-1, 1]) {
      ball(head, ink, 0.037, 0.002, side * 0.066, 0.024, 0.019, 0.044)
      ball(head, '#fffceb', 0.096, 0.002, side * 0.049, 0.009, 0.011, 0.008)
      for (const end of [-1, 1]) {
        const leg = joint(body, end * 0.087, 0.132, side * 0.049)
        box(leg, ink, 0, -0.061, 0, 0.038, 0.132, 0.03)
        legs.push(leg)
      }
    }
    moving(body)
    animation.push((t) => {
      const a = t * 0.48 + seed
      const speed = cos(a)
      body.position.x = x + 0.245 * sin(a)
      body.position.z = z + 0.087 * sin(a * 2)
      body.rotation.y = Math.atan2(-0.174 * cos(a * 2), 0.245 * speed)
      body.position.y = 0.004 + 0.008 * Math.abs(sin(t * 6 + seed) * speed)
      head.rotation.z = -0.22 - 0.94 * (1 - Math.abs(speed)) - 0.12 * sin(4 * t + seed)
      legs.forEach(
        (leg, i) => (leg.rotation.z = (i === 0 || i === 3 ? 1 : -1) * speed * 0.525 * sin(t * 6 + seed)),
      )
    })
  }
  function pasture(x, z, w, d, size) {
    const p = patch(x, z, w, d)
    for (let j = 0; j < 7; j++)
      box(p, j % 2 ? '#71903f' : '#89a64a', 0, 0.009, d * ((j + 0.5) / 7 - 0.5), w, 0.027, d / 7)
    fence(p, -w * 0.5, -d * 0.48, Math.floor(w * 4))
    fence(p, -w * 0.5, -d * 0.48, Math.floor(d * 4), -PI / 2)
    for (let i = 0; i < 32; i++)
      leaf(
        p,
        i % 5 ? '#506a24' : '#ffcb46',
        (random() - 0.5) * w,
        0.038,
        (random() - 0.5) * d,
        0.026,
        0.047,
        0.026,
      )
    for (let i = 0; i < 3; i++)
      sheep(p, (i - 1) * w * 0.272, i === 1 ? -0.19 * d : 0.137 * d, size, i * 2.22 + x)
  }
  const sail = lake(scene, random)
  reserved.push({ x: -5.62, z: 2.27, w: 2.08, d: 1.15 })
  animation.push(sail)
  pasture(4.02, 0.02, 3.09, 1.02, 1.04)
  pasture(8.34, -11.84, 3.08, 1.11, 0.94)
  pasture(-1.66, 8.562, 2.48, 0.815, 0.92)
  pasture(6.85, 10.38, 3.47, 0.71, 0.81)
  function field(x, z, w, d, angle = 0, count = 1) {
    const p = patch(x, z, angle ? d : w, angle ? w : d)
    p.rotation.y = angle
    box(p, '#815732', 0, 0.017, 0, w, 0.034, d)
    const rows = Math.floor(d / 0.087)
    for (let j = 0; j < rows; j++) {
      const dz = d * ((j + 0.5) / rows - 0.5)
      box(p, j % 2 ? '#d29b38' : '#dcb254', 0, 0.046, dz, w, 0.041, 0.062)
      for (let k = 0; k < w * 7; k++) leaf(p, '#ebc364', (random() - 0.5) * w, 0.066, dz, 0.04, 0.049, 0.02)
    }
    for (let lane = 0; lane < count; lane++) {
      const tractor = joint(p, 0, 0.07, 0)
      const paint = [red, '#127358', '#2459aa', '#c9660e'][lane % 4]
      const scale = count > 1 ? 0.815 : 1
      tractor.scale.setScalar(scale)
      const tyre = '#232123'
      box(tractor, paint, 0.08, 0.16, 0, 0.47, 0.142, 0.195)
      box(tractor, paint, 0.16, 0.269, 0, 0.31, 0.131, 0.17)
      box(tractor, slate, 0.316, 0.222, 0, 0.02, 0.137, 0.138)
      post(tractor, ink, 0.164, 0.378, 0.046, 0.017, 0.225, 0.017)
      box(tractor, paint, -0.132, 0.492, 0, 0.291, 0.046, 0.271)
      box(tractor, '#466d76', -0.118, 0.362, 0, 0.205, 0.212, 0.212)
      box(tractor, cream, 0.14, 0.25, 0.092, 0.29, 0.025, 0.017)
      for (let j = -2; j <= 2; j++) box(tractor, '#bcc6b8', 0.329, 0.224, j * 0.024, 0.014, 0.106, 0.009)
      post(tractor, oak, 0.166, 0.494, 0.046, 0.024, 0.035, 0.024)
      ball(tractor, '#ffb630', -0.22, 0.55, 0, 0.035, 0.045, 0.035)
      const wheels = []
      for (const side of [-1, 1]) {
        box(tractor, red, -0.14, 0.315, 0.142 * side, 0.324, 0.033, 0.113)
        for (const a of [-0.24, -0.01]) box(tractor, red, a, 0.386, 0.104 * side, 0.029, 0.223, 0.028)
        ball(tractor, cream, 0.328, 0.228, 0.063 * side, 0.021, 0.025, 0.025)
        for (const [dx, r] of [
          [-0.145, 0.149],
          [0.219, 0.086],
        ]) {
          const hub = joint(tractor, dx, r, 0.137 * side)
          post(hub, tyre, 0, 0, 0, r, 0.099, r).rotation.x = PI / 2
          post(hub, cream, 0, 0, 0.053 * side, r * 0.58, 0.016, r * 0.58).rotation.x = PI / 2
          post(hub, red, 0, 0, 0.066 * side, r * 0.35, 0.016, r * 0.35).rotation.x = PI / 2
          for (let i = 0; i < 12; i++)
            box(hub, tyre, r * cos((i * PI) / 6), r * sin((i * PI) / 6), 0, 0.021, 0.04, 0.092).rotation.z =
              (i * PI) / 6
          wheels.push([hub, r])
        }
      }
      moving(tractor)
      animation.push((t) => {
        const a = t * 0.416 + x + lane * 1.35,
          run = (w / count) * 0.5 - 0.39 * scale
        tractor.position.x = run * sin(a) + ((lane + 0.5 - count * 0.5) * w) / count
        tractor.position.z = (d * 0.5 - 0.235) * cos(a)
        tractor.rotation.y = Math.atan2((d * 0.5 - 0.235) * sin(a), run * cos(a))
        for (const [hub, r] of wheels) hub.rotation.z = (-t * run * 0.32) / r
      })
    }
  }
  field(1.38, 8.558, 3.21, 0.85, 0, 3)
  field(9.52, 1.83, 4.12, 0.826, PI / 2)
  field(-9.6, -7.61, 4.88, 0.825, PI / 2, 4)
  field(5.84, -11.95, 2.26, 0.81)

  // Keep every junction, printed caption and the spinner free of foliage.
  const route = board.nodes.flatMap((n) => [
    n,
    ...n.next.map((id) => ({ x: (n.x + board.nodes[id].x) / 2, z: (n.z + board.nodes[id].z) / 2 })),
  ])
  const [wx, wz, r] = board.wheel
  const trees = []
  for (let i = 0; i < 2500; i++) {
    const x = random() * 20 - 10,
      z = random() * 23.12 - 12.56
    const s = 0.115 + random() ** 1.9 * 0.219
    if (Math.hypot(x - wx, z - wz) < (z > wz + 1.56 ? 4.09 : r + 0.47) + s) continue
    if (reserved.some((p) => Math.abs(x - p.x) < p.w + s && Math.abs(z - p.z) < p.d + s)) continue
    if (route.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (0.666 + s) ** 2)) continue
    if (!clear(x, z, 1.63 * s, 1.63 * s)) continue
    if (trees.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (s + p.s) ** 2 * 0.77)) continue
    trees.push({ x, z, s })
    const tree = joint(root, x, 0, z)
    box(tree, oak, 0, s * 0.88, 0, s * 0.27, s * 1.76, s * 0.27)
    const shade = new T.Color(['#396337', '#516824', '#596f2e', '#244c30', '#7a8536'][i % 5])
    if (i % 3) {
      for (let k = 0; k < 5; k++) {
        const a = k * PI * 0.5,
          rad = k === 4 ? 0 : s * 0.415
        leaf(
          tree,
          shade.clone().multiplyScalar(k === 4 ? 1.57 : 0.82 + k * 0.101),
          rad * cos(a),
          s * (k === 4 ? 2.23 : 1.59),
          rad * sin(a),
          s * 0.654,
          s * 0.805,
          s * 0.612,
        ).rotation.y = a * 0.29
      }
    } else {
      for (let k = 0; k < 3; k++)
        part(
          spire,
          tree,
          shade.clone().multiplyScalar(0.72 + k * 0.246),
          0,
          s * (1.22 + k * 0.59),
          0,
          s * (0.97 - k * 0.18),
          s * 1.74,
          s * (0.97 - k * 0.18),
        )
    }
  }
  // Batch the scenery by geometry. Only articulated instances need fresh matrices.
  const material = new T.MeshStandardMaterial({ roughness: 0.67 })
  const dynamic = [],
    props = new Map()
  root.updateMatrixWorld(true)
  for (const [geometry, items] of groups) {
    const regions = new Map()
    for (const item of items) {
      const [node] = item,
        xyz = node.matrixWorld.elements
      const key = Math.floor(xyz[12] / 6) + ':' + Math.floor(xyz[14] / 6)
      if (!regions.has(key)) regions.set(key, [])
      regions.get(key).push(item)
    }
    for (const batch of regions.values()) {
      const mesh = new T.InstancedMesh(geometry, material, batch.length)
      mesh.castShadow = mesh.receiveShadow = true
      batch.forEach(([o, c], i) => {
        mesh.setMatrixAt(i, o.matrixWorld)
        mesh.setColorAt(i, c)
        // Keep each tree, building or piece of machinery together when a pop-up needs its space.
        let owner = o.parent
        while (owner.parent !== root && !owner.userData.moving) owner = owner.parent
        if (o.userData.moving) {
          while (owner.parent.userData.moving) owner = owner.parent
        }
        if (!props.has(owner)) props.set(owner, [])
        const entry = { mesh, i, node: o, owner }
        props.get(owner).push(entry)
        if (o.userData.moving) dynamic.push(entry)
      })
      mesh.computeBoundingSphere()
      if (batch.some(([o]) => o.userData.moving)) mesh.boundingSphere.radius += 3
      scene.add(mesh)
    }
  }
  const tucked = new T.Matrix4().makeTranslation(0, -20, 0)
  let last = null
  function update(t, footprint = null) {
    for (const f of animation) f(t)
    for (const o of movers) o.updateMatrixWorld(true)
    if (footprint || last) {
      for (const [owner, entries] of props) {
        if (footprint === last && !owner.userData.moving) continue
        const e = owner.matrixWorld.elements
        const hide =
          !!footprint && Math.abs(e[12] - footprint.x) < 1.38 && Math.abs(e[14] - footprint.z) < 0.946
        if (owner.userData.tucked === hide) continue
        owner.userData.tucked = hide
        for (const { mesh, i, node } of entries) {
          mesh.setMatrixAt(i, hide ? tucked : node.matrixWorld)
          mesh.instanceMatrix.needsUpdate = true
        }
      }
      last = footprint
    }
    for (const { mesh, i, node, owner } of dynamic) {
      if (owner.userData.tucked) continue
      mesh.setMatrixAt(i, node.matrixWorld)
      mesh.instanceMatrix.needsUpdate = true
    }
  }
  update(0)
  return update
}

// A shallow resin lake. The optical depth follows the shoreline and the reflections
// deform with the same ripples as the little sailing boat.
function lake(scene, random) {
  const group = new T.Group()
  group.position.set(-5.62, 0.016, 2.27)
  scene.add(group)
  const shape = new T.Shape(),
    points = []
  for (let i = 0; i < 96; i++) {
    const t = (i * Math.PI) / 48,
      r = 1 + 0.056 * Math.sin(t * 4) + 0.041 * Math.cos(t * 7)
    const x = 1.85 * r * Math.cos(t),
      z = 0.97 * r * Math.sin(t)
    points.push([x, z])
    if (i) shape.lineTo(x, -z)
    else shape.moveTo(x, -z)
  }
  shape.closePath()
  const geo = new T.ShapeGeometry(shape).rotateX(-Math.PI / 2)
  const shore = new T.Mesh(geo, new T.MeshStandardMaterial({ color: '#c2ac74', roughness: 0.92 }))
  shore.scale.set(1.066, 1, 1.108)
  group.add(shore)
  const uniforms = { time: { value: 0 } }
  const water = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms,
      vertexShader: `varying vec2 p;
    void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p; uniform float time;
    void main(){
      vec2 uv=p*vec2(.54,1.03);
      float t=time*.85;
      float a=atan(uv.y,uv.x);
      float r=length(uv)/(1.+.056*sin(a*4.)+.041*cos(a*7.));
      float swell=sin(6.*p.x+3.*p.y+t)+cos(10.*p.y-4.*p.x+t*.7);
      float chop=sin(54.*p.y+2.6*swell+t*3.)+cos(83.*p.y+9.*p.x-2.*t);
      float light=smoothstep(1.59,2.,chop)*smoothstep(-.2,1.5,swell+.6);
      vec3 col=mix(vec3(.008,.096,.149),vec3(.031,.40,.397),smoothstep(.08,1.,r));
      col=mix(col,vec3(.41,.63,.418),smoothstep(.8,1.04,r+.023*chop));
      col+=.015*chop+.023*swell+.49*light;
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
    }),
  )
  water.position.y = 0.008
  group.add(water)
  const rocks = new T.InstancedMesh(
    new T.DodecahedronGeometry(1),
    new T.MeshStandardMaterial({ roughness: 0.87 }),
    72,
  )
  const o = new T.Object3D()
  for (let i = 0; i < 72; i++) {
    const [x, z] = points[(i * 7) % 96],
      s = 0.043 + random() * 0.09
    o.position.set(x * 1.032, 0.019, z * 1.05)
    o.scale.set(s, s * (0.54 + random() * 0.45), s * 0.78)
    o.rotation.y = random() * 6.28
    o.updateMatrix()
    rocks.setMatrixAt(i, o.matrix)
    rocks.setColorAt(i, new T.Color(['#939480', '#62763e', '#dec696', '#657565'][i % 4]))
  }
  rocks.castShadow = true
  group.add(rocks)
  const boat = new T.Group()
  group.add(boat)
  function add(parent, shape, color, x, y, z) {
    const m = new T.Mesh(shape, new T.MeshStandardMaterial({ color, side: T.DoubleSide }))
    m.position.set(x, y, z)
    m.castShadow = true
    parent.add(m)
    return m
  }
  boat.scale.setScalar(1.24)
  const hull = add(boat, new T.CylinderGeometry(0.285, 0.214, 0.098, 12), '#a53015', 0, 0.058, 0)
  hull.scale.z = 0.43
  const deck = add(boat, new T.CylinderGeometry(0.27, 0.27, 0.018, 12), '#f7d599', 0, 0.114, 0)
  deck.scale.z = 0.42
  add(boat, new T.CylinderGeometry(0.009, 0.013, 0.71, 7), '#6b4623', 0, 0.433, 0)
  for (const s of [-1, 1]) {
    const tri = new T.Shape()
    tri.moveTo(0.021 * s, 0.181)
    tri.lineTo(0.277 * s, 0.17)
    tri.lineTo(0.021 * s, s < 0 ? 0.736 : 0.608)
    tri.closePath()
    add(boat, new T.ShapeGeometry(tri), s < 0 ? '#fff4cd' : '#ea9837', 0, 0, 0).rotation.y = s * 0.29
  }
  for (let i = 0; i < 8; i++)
    add(
      group,
      new T.BoxGeometry(0.106, 0.05, 0.4),
      i % 2 ? '#99653b' : '#bd854d',
      -1.97 + i * 0.115,
      0.115,
      -0.04,
    )
  for (const z of [-0.217, 0.135])
    add(group, new T.CylinderGeometry(0.042, 0.046, 0.233, 9), '#6b4625', -1.197, 0.135, z)
  return (t) => {
    uniforms.time.value = t
    boat.position.set(
      0.846 * Math.sin(t * 0.37),
      0.025 + 0.009 * Math.sin(t * 2.9),
      0.385 * Math.cos(t * 0.37),
    )
    boat.rotation.set(0.035 * Math.sin(t * 2.1) - 0.085, 0.37 * t, 0.046 * Math.cos(t * 1.87))
  }
}
