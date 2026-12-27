import * as T from 'three'

// Needle clusters on inclined branches stay visible from above and from the side.
function fir(random) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const c = canvas.getContext('2d')
  c.lineCap = 'round'
  function branch(x, y, angle, len, width, depth) {
    const endX = x + Math.cos(angle) * len,
      endY = y + Math.sin(angle) * len
    c.lineWidth = width
    c.strokeStyle = depth === 2 ? '#887652' : depth ? '#a0a68a' : random() > 0.5 ? '#d9dfbe' : '#ffffef'
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(endX, endY)
    c.stroke()
    if (!depth) return
    for (let i = 0; i < 14; i++)
      for (const side of [-1, 1]) {
        const f = (i + random()) / 15
        branch(
          x + (endX - x) * f,
          y + (endY - y) * f,
          angle + side * (0.41 + random() * 0.78),
          len * (0.27 + 0.3 * random()) * (1 - 0.78 * f),
          width * 0.61,
          depth - 1,
        )
      }
  }
  branch(128, 253, -Math.PI / 2, 227, 8, 2)
  const tex = new T.CanvasTexture(canvas)
  const pos = [],
    colors = [],
    uv = []
  for (let layer = 0; layer < 7; layer++) {
    const count = 8 - Math.floor(layer * 0.64)
    for (let j = 0; j < count; j++) {
      const a = (j * Math.PI * 2) / count + layer * 3.1 + random() * 0.41
      const len = (1 - layer * 0.117) * (0.35 + random() * 0.14),
        dx = Math.cos(a),
        dz = Math.sin(a)
      const up = 0.74 + layer * 0.092,
        dy = -len * (0.69 - layer * 0.164)
      const hue = 0.42 + 0.075 * layer
      for (const [u, v] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 0],
        [1, 1],
        [0, 1],
      ]) {
        const w = len * (u - 0.5) * 1.12
        pos.push(dx * v * len - dz * w, up + v * dy + w * (layer % 2 ? 0.29 : -0.29), dz * v * len + dx * w)
        uv.push(u, v)
        const f = hue * (v ? 0.98 : 0.42)
        colors.push(f, f, f)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  return [
    geo,
    new T.MeshLambertMaterial({ map: tex, alphaTest: 0.33, side: T.DoubleSide, vertexColors: true }),
  ]
}
export function grove({ scene, land, b, buildings, random, rock, post, oval, base, cone }) {
  const route = b.nodes.flatMap((n) => [
    n,
    ...n.next.map((id) => ({ x: (n.x + b.nodes[id].x) / 2, z: (n.z + b.nodes[id].z) / 2 })),
  ])
  const [wx, wz, r] = b.wheel
  const clear = (x, z, gap) =>
    (x - wx) ** 2 + (z - wz) ** 2 > (r + gap + 0.13) ** 2 &&
    !route.some((n) => (x - n.x) ** 2 + (z - n.z) ** 2 < (0.61 + gap) ** 2) &&
    !buildings.some(([a, d, w]) => (x - a) ** 2 + (z - d) ** 2 < (0.77 * w + gap) ** 2)
  const trunks = [],
    needles = fir(random)
  // A few crossed sprays of leaves give each crown a ragged silhouette.
  const canopy = document.createElement('canvas')
  canopy.width = canopy.height = 128
  const ctx = canopy.getContext('2d')
  let seed = 5617
  const toss = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
  for (let i = 0; i < 720; i++) {
    const a = toss() * Math.PI * 2,
      d = 55 * Math.sqrt(toss()),
      x = 64 + Math.cos(a) * d,
      y = 64 + Math.sin(a) * d
    const light = Math.round(106 + 94 * toss() + 0.45 * (112 - y))
    ctx.fillStyle = 'rgb(' + light + ',' + light + ',' + Math.floor(light * 0.85) + ')'
    ctx.beginPath()
    ctx.ellipse(x, y, 4 + 4 * toss(), 2 + 2 * toss(), toss() * Math.PI, 0, Math.PI * 2)
    ctx.fill()
  }
  const shrub = new T.BufferGeometry()
  const points = [],
    texels = [],
    normals = []
  for (const [yaw, tilt] of [
    [0, 0],
    [1.57, 0.15],
    [0.65, 1.47],
    [2.4, -0.68],
    [0.9, 0.67],
  ]) {
    const plane = new T.PlaneGeometry(2.3, 2.24).rotateX(tilt).rotateY(yaw).toNonIndexed()
    points.push(...plane.attributes.position.array)
    texels.push(...plane.attributes.uv.array)
    normals.push(...plane.attributes.normal.array)
  }
  shrub.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  shrub.setAttribute('uv', new T.Float32BufferAttribute(texels, 2))
  shrub.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  shrub.userData.material = new T.MeshLambertMaterial({
    map: new T.CanvasTexture(canopy),
    emissive: 0x1d250c,
    alphaTest: 0.36,
    side: T.DoubleSide,
  })
  const leaves = ['#51862f', '#779631', '#a49837', '#428543', '#5c791f', '#9fa631']
  const stones = ['#a5957c', '#887f72', '#65625b', '#aea188', '#847665']
  const greens = ['#2d6649', '#3f7844', '#33735a', '#395f45', '#719644']
  const grass = [],
    hues = []
  const col = new T.Color()
  for (let i = 0; i < 15030; i++) {
    const x = random() * 22.6 - 11.3,
      z = random() * 27.3 - 14.43,
      y = land.ground(x, z)
    if (
      (Math.abs(x + 0.18) < 1.97 && Math.abs(z - 6.47) < 1.86) ||
      y < land.level - 0.06 ||
      y > 1.15 ||
      !clear(x, z, 0.02)
    )
      continue
    if (y < -0.015) {
      if (i < 5300) {
        const s = random() ** 2 * 0.19 + 0.042
        rock(stones[i % stones.length], x, y - 0.02, z, s * 1.45, s * 0.87, s, random() * 6)
        land.shadow(x, z, s * 2, s * 1.3, 0.64)
      }
      continue
    }
    const s = (0.37 + random() ** 2 * 0.76) * (Math.abs(x) < 4.4 ? 0.77 : 1)
    if (i < 2100 && clear(x, z, 0.39 * s) && y < 0.87) {
      post('#684931', x, y + 0.36 * s - 0.06, z, 0.035 * s, 0.93 * s, 0.035 * s)
      land.shadow(x, z, 0.64 * s, 0.55 * s, 0.9)
      if (random() < 0.7) {
        const obj = new T.Object3D()
        obj.position.set(x, y - 0.14 * s, z)
        obj.rotation.y = random() * 6
        obj.scale.set(s, s * (0.78 + random() * 0.42), s)
        obj.updateMatrix()
        trunks.push([obj.matrix, new T.Color(greens[i % 5]).multiplyScalar(2.12)])
      } else {
        const tint = new T.Color(leaves[i % leaves.length])
        for (let j = 0; j < 8; j++) {
          const a = j * 2.4,
            r = j < 6 ? 0.19 : 0.054,
            h = j < 6 ? 0.57 : 0.81
          const k = 0.14 + random() * 0.105
          base(
            shrub,
            tint.clone().multiplyScalar(j < 6 ? 1.18 + random() * 0.55 : 2.38),
            x + s * r * Math.cos(a),
            y + s * (h + random() * 0.14),
            z + s * r * Math.sin(a),
            k * s,
            k * 1.36 * s,
            k * s,
            a,
          )
        }
      }
    } else if (i < 4200 && clear(x, z, 0.12)) {
      const s = 0.06 + random() * 0.135
      land.shadow(x, z, s * 1.55, s * 1.5, 0.7)
      base(shrub, leaves[i % 6], x, y + s * 0.38, z, s * 1.25, s, s, random() * 6)
      if (i % 5 === 0)
        for (let j = 0; j < 5; j++)
          oval(
            ['#fff3be', '#ff922d', '#d86b91'][i % 3],
            x + (random() - 0.5) * s * 1.6,
            y + s * 1.28,
            z + (random() - 0.5) * s,
            0.029,
            0.024,
            0.029,
          )
    } else if (i > 4200 && y < 0.48) {
      col.set(leaves[i % 6])
      for (let k = 0; k < 4; k++) {
        const px = x + random() * 0.13,
          pz = z + random() * 0.13,
          h = 0.028 + random() * 0.092
        grass.push(
          px,
          y - 0.022,
          pz,
          px + 0.018,
          y - 0.022,
          pz + 0.01,
          px + (random() - 0.38) * 0.07,
          y + h,
          pz + 0.04,
        )
        hues.push(0.04, 0.06, 0.01, 0.04, 0.06, 0.01, col.r * 1.8, col.g * 1.65, col.b * 1.4)
      }
    }
  }
  const forest = new T.InstancedMesh(...needles, trunks.length)
  trunks.forEach(([m, c], i) => {
    forest.setMatrixAt(i, m)
    forest.setColorAt(i, c)
  })
  forest.castShadow = forest.receiveShadow = true
  scene.add(forest)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(grass, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(hues, 3))
  geo.computeVertexNormals()
  const meadow = new T.Mesh(geo, new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true }))
  meadow.receiveShadow = true
  scene.add(meadow)
}
