import * as T from 'three'

const TAU = Math.PI * 2
const { sin, cos, sqrt, min, max } = Math
const sat = (x) => min(1, max(0, x))
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (t) => sat(t) ** 2 * (3 - 2 * sat(t))
const level = -0.14

// A wraparound height field provides continuous shore detail and moving ripple normals.
function field(random) {
  const samples = Float32Array.from({ length: 65536 }, () => random() - 0.5)
  return (x, y) => {
    const a = Math.floor(x),
      b = Math.floor(y),
      u = smooth(x - a),
      v = smooth(y - b)
    const i = a & 255,
      j = (a + 1) & 255,
      k = (b & 255) * 256,
      l = ((b + 1) & 255) * 256
    return lerp(lerp(samples[k + i], samples[k + j], u), lerp(samples[l + i], samples[l + j], u), v)
  }
}
function waveTexture(noise) {
  const n = 256,
    w = new Float32Array(n * n),
    pixels = new Uint8Array(w.length * 4)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let s = 0
      for (const scale of [8, 16, 32, 64, 128]) s += noise((x / scale) * 8, (y / scale) * 8) * sqrt(scale)
      w[x + n * y] = s
    }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = x + n * y
      pixels[i * 4] = 255 * sat(0.5 + (w[((x + 1) % n) + n * y] - w[((x + n - 1) % n) + n * y]) * 0.084)
      pixels[i * 4 + 1] = 255 * sat(0.5 + (w[x + n * ((y + 1) % n)] - w[x + n * ((y + n - 1) % n)]) * 0.084)
      pixels[i * 4 + 2] = 255 * sat(0.5 + w[i] / 20)
      pixels[i * 4 + 3] = 255
    }
  const tex = new T.DataTexture(pixels, n, n)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.generateMipmaps = tex.needsUpdate = true
  return tex
}

// Bright sky, a sun disk and a dark tree line give metal and lacquer something to reflect.
export function daylight(renderer, scene) {
  const n = 256,
    pixels = new Uint16Array(n * n * 2)
  for (let y = 0; y < n / 2; y++)
    for (let x = 0; x < n; x++) {
      const a = (x / n - 0.5) * TAU,
        h = (y / (n / 2) - 0.5) * Math.PI,
        i = 4 * (x + n * y)
      const skyline = 0.045 * sin(8 * a) + 0.023 * sin(29 * a) + 0.015 * sin(74 * a)
      const sky = h > skyline
      const light = sky ? 1.45 - 0.96 * sin(h) : 0.095 + 0.07 * sin(12 * a)
      const dot = max(0, cos(h) * cos(a - 2.86) * 0.68 + sin(h) * 0.733)
      const hot = 6 * dot ** 32 + 95 * dot ** 500
      const stripe = sky && h < 0.48 && h > 0.18 && cos(5 * a) > 0.56 ? 3.5 : 0
      const rgb = [
        light * (sky ? 0.78 : 0.6) + hot + stripe,
        light + hot * 0.86 + stripe,
        light * (sky ? 1.34 : 0.45) + hot * 0.64 + stripe,
      ]
      for (let j = 0; j < 3; j++) pixels[i + j] = T.DataUtils.toHalfFloat(rgb[j])
      pixels[i + 3] = T.DataUtils.toHalfFloat(1)
    }
  const hdr = new T.DataTexture(pixels, n, n / 2, T.RGBAFormat, T.HalfFloatType)
  hdr.mapping = T.EquirectangularReflectionMapping
  hdr.needsUpdate = true
  scene.environment = hdr
  scene.environmentIntensity = 0.46
  scene.background = new T.Color('#b9d8ec')
  scene.fog = new T.Fog('#e0e3dc', 18, 41)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.03
}

export function landscape({ scene, renderer, board, random, refresh }) {
  const noise = field(random)
  const [wx, wz, r] = board.wheel
  const pools = [
    [-6.45, 0.7, 2.26, 1.88],
    [-7.32, 2.5, 1.3, 1.66],
    [3.4, -10.8, 1.09, 1.81],
    [7.54, 2.05, 2.18, 0.85],
    [1, 11.45, 3.8, 1.1],
    [-0.86, -9.95, 1.77, 0.77],
    [1.98, 3.46, 2.47, 2.0],
    [-3.37, 2.26, 1.85, 2.47],
    [-0.16, -0.35, 3.68, 0.78],
    [9.3, 1.67, 2.9, 0.68],
    [-9.34, 1.4, 3.54, 0.85],
    [3.99, 1.84, 1.72, 0.88],
  ]
  const summits = [
    [8.91, 9.53, 1.58, 2.15],
    [9.45, 8, 1.48, 1.81],
    [-9.31, -9.27, 1.55, 2.38],
    [-9.42, -7.79, 1.42, 1.86],
    [5.21, -12, 1.37, 1.94],
    [4.36, -12.42, 1.18, 1.32],
  ]
  const hills = [
    [7.17, 8.37, 1.62, 0.66],
    [-8.4, -7.9, 1.67, 0.68],
    [5.69, -10.33, 1.69, 0.53],
  ]
  const size = 32,
    segments = 224
  const geo = new T.PlaneGeometry(size, size, segments, segments)
  geo.rotateX(-Math.PI / 2)
  const xyz = geo.attributes.position,
    colour = new Float32Array(3 * xyz.count)
  const heights = new Uint8Array(xyz.count * 4)
  const heightsAt = new Float32Array(xyz.count)
  const shade = document.createElement('canvas')
  shade.width = shade.height = 1024
  const ctx = shade.getContext('2d')
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, 1024, 1024)
  function shadow(x, z, w, d, strength = 0.6) {
    ctx.save()
    ctx.translate(512 + x * 32, 512 + z * 32)
    ctx.scale(w * 32, d * 32)
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, 'rgba(0,0,0,' + strength + ')')
    g.addColorStop(0.45, 'rgba(0,0,0,' + strength * 0.76 + ')')
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
  for (const n of board.nodes) shadow(n.x, n.z, 0.95, 0.86, 0.72 / (1 + n.y))
  shadow(wx, wz, r * 1.28, r * 1.28, 0.93)
  const peaks = [...summits, ...hills]
  const grass = new T.Color(),
    sand = new T.Color('#f1c885'),
    stone = new T.Color('#776957'),
    snow = new T.Color('#fff9ed')
  for (let j = 0; j < xyz.count; j++) {
    const x = xyz.getX(j),
      z = xyz.getZ(j)
    const rough = noise(x * 1.2, z * 1.2) + 0.44 * noise(x * 4, z * 4) + 0.22 * noise(x * 11, z * 11)
    const m = noise(0.55 * x, 0.55 * z),
      delta = 0.27 * rough + 0.34 * m
    const a = Math.max(Math.abs(x) - 7.7, 0),
      c = Math.max(Math.abs(z + 0.74) - 10.04, 0)
    const edge = 3.11 - sqrt(a * a + c * c) + delta * 1.5
    let bank = 10
    for (const [cx, cz, w, d] of pools) {
      const xx = (x - cx) / w,
        zz = (z - cz) / d
      bank = min(bank, (sqrt(xx * xx + zz * zz) - 1) * min(w, d))
    }
    const dist = sqrt((x - wx) ** 2 + (z - wz) ** 2)
    let shore = min(edge, max(bank + delta, r + 0.07 - dist + delta * 0.34))
    let y =
      0.021 + m * 0.061 + rough * 0.054 - 0.61 * (1 - smooth((shore + 0.48) / 0.89)) - max(0, -edge) * 0.48
    for (const [cx, cz, w, h] of peaks) {
      const falloff = max(0, 1 - sqrt((x - cx) ** 2 + (z - cz) ** 2) / w)
      y += falloff * (h + 0.46 * rough + 0.13 * sin(15 * x + 3 * z))
    }
    y = min(y, dist < r ? 0.025 : 10)
    xyz.setY(j, y)
    heightsAt[j] = y
    heights[4 * j] = 255 * sat((level - y) / 1.5)
    heights[4 * j + 3] = 255
    const meadow = 0.53 + m * 0.18 + 0.08 * rough
    grass.setRGB(0.19 + meadow * 0.11, 0.29 + meadow * 0.31, 0.039 + meadow * 0.027)
    grass.lerp(sand, 1 - smooth((shore - 0.01 + rough * 0.16) * 3.2))
    grass.lerp(stone, smooth((y - 0.22 + rough * 0.32) * 2.4))
    grass.lerp(snow, smooth((y - 1.01 + 0.38 * rough) * 2.3))
    grass.multiplyScalar(0.81 + rough * 0.26 + m * 0.18)
    grass.toArray(colour, 3 * j)
  }
  geo.computeVertexNormals()
  geo.setAttribute('color', new T.BufferAttribute(colour, 3))
  geo.setAttribute('uv1', geo.attributes.uv.clone())
  const ao = new T.CanvasTexture(shade)
  ao.channel = 1
  const terrainMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, aoMap: ao })
  // Share vertex buffers but cull distant tiles, especially during close-ups.
  const terrain = new T.Group()
  const indices = geo.index.array,
    step = segments / 4
  for (let row = 0; row < 4; row++)
    for (let column = 0; column < 4; column++) {
      const tile = new T.BufferGeometry(),
        triangles = []
      for (const [name, attribute] of Object.entries(geo.attributes)) tile.setAttribute(name, attribute)
      for (let k = row * step; k < (row + 1) * step; k++) {
        const offset = (k * segments + column * step) * 6
        triangles.push(...indices.subarray(offset, offset + step * 6))
      }
      tile.setIndex(triangles)
      tile.boundingSphere = new T.Sphere(
        new T.Vector3(((column - 1.5) * size) / 4, 0, ((row - 1.5) * size) / 4),
        6.4,
      )
      const mesh = new T.Mesh(tile, terrainMat)
      mesh.receiveShadow = mesh.castShadow = true
      terrain.add(mesh)
    }
  scene.add(terrain)
  const heath = new T.TextureLoader().load('/life/heath.jpg', () => {
    terrainMat.map = heath
    terrainMat.bumpMap = heath
    terrainMat.bumpScale = 0.033
    terrainMat.needsUpdate = true
    refresh()
  })
  heath.wrapS = heath.wrapT = T.RepeatWrapping
  heath.repeat.set(5.5, 5.5)
  heath.anisotropy = 4
  function ground(x, z) {
    const a = (x / size + 0.5) * segments,
      c = (z / size + 0.5) * segments
    const i = Math.floor(a) + Math.floor(c) * (segments + 1)
    const u = a % 1,
      v = c % 1
    return lerp(
      lerp(heightsAt[i], heightsAt[i + 1], u),
      lerp(heightsAt[i + segments + 1], heightsAt[i + segments + 2], u),
      v,
    )
  }
  const depth = new T.DataTexture(heights, segments + 1, segments + 1)
  depth.magFilter = depth.minFilter = T.LinearFilter
  depth.needsUpdate = true
  const mirror = new T.PerspectiveCamera()
  const target = new T.WebGLRenderTarget(320, 320)
  const projection = new T.Matrix4()
  const uniforms = {
    ...T.UniformsUtils.clone(T.UniformsLib.lights),
    islandCentre: { value: new T.Vector2(wx, wz) },
    flow: { value: waveTexture(noise) },
    time: { value: 0 },
    depthField: { value: depth },
    reflected: { value: target.texture },
    projectWater: { value: projection },
  }
  const ocean = new T.Mesh(
    new T.PlaneGeometry(380, 380),
    new T.ShaderMaterial({
      uniforms,
      lights: true,
      vertexShader: `
     #include <common>
     #include <shadowmap_pars_vertex>
     varying vec3 world;
     varying vec4 reflectedPosition;
     uniform mat4 projectWater;
     void main(){
       vec4 worldPosition=modelMatrix*vec4(position,1.);
       vec3 transformedNormal=normalMatrix*normal;
       #include <shadowmap_vertex>
       world=worldPosition.xyz;
       reflectedPosition=projectWater*vec4(world,1.);
       gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
     }`,
      fragmentShader: `
     #include <common>
     #include <packing>
     uniform bool receiveShadow;
     #include <shadowmap_pars_fragment>
     #include <shadowmask_pars_fragment>
     varying vec3 world;
     varying vec4 reflectedPosition;
     uniform sampler2D flow,depthField,reflected;
     uniform float time;
     uniform vec2 islandCentre;
     void main(){
       vec2 p=world.xz;
       vec2 uv=clamp(p/32.*(${segments}./${segments + 1}.)+.5,0.,1.);
       float depth=texture2D(depthField,uv).r;
       vec3 w0=texture2D(flow,p*vec2(.17,.31)+time*vec2(.011,.018)).rgb;
       vec3 w1=texture2D(flow,p.yx*vec2(.56,.39)+time*vec2(-.023,.009)).rgb;
       vec3 w2=texture2D(flow,p*vec2(.91,1.62)-time*vec2(.033,.017)).rgb;
       vec2 gradient=(w0.xy-.5)*.29+(w1.yx-.5)*.185+(w2.xy-.5)*.109;
       vec3 normal=normalize(vec3(gradient.x,1.,gradient.y));
       vec3 eye=normalize(cameraPosition-world);
       vec3 sun=normalize(vec3(-.15,.7,-.7));
       float sparkle=clamp(dot(normal,normalize(eye+sun)),0.,1.);
       float facing=clamp(dot(eye,normal),0.,1.);
       vec2 mirrorUV=reflectedPosition.xy/reflectedPosition.w*.5+.5;
       vec3 reflection=texture2D(reflected,clamp(mirrorUV+gradient*.116,.002,.998)).rgb;
       vec2 edge=smoothstep(vec2(0.),vec2(.08),min(mirrorUV,1.-mirrorUV));
       reflection=mix(vec3(.44,.68,.84),reflection,edge.x*edge.y);
       vec3 water=mix(vec3(.22,.74,.61),vec3(.005,.26,.31),smoothstep(0.,.29,depth));
       water=mix(water,vec3(.006,.06,.13),smoothstep(.28,1.,depth));
       float light=1.-abs(w0.b+w1.b-1.);
       water+=vec3(.12,.39,.31)*pow(light,14.)*max(.0,.63-depth);
       float rim=1.-smoothstep(.004,.079+(.4-w1.b)*.065,depth);
       float froth=smoothstep(.43,.63,w2.b+.27*sin(depth*76.-time*1.7))*rim;
       water=mix(water,reflection,.16+.72*pow(1.-facing,3.));
       float moat=length(p-islandCentre);
       water*=.34+.66*smoothstep(2.69,3.27,moat);
       water*=.58+.42*smoothstep(.29,1.1,abs(p.y-.31)+max(0.,abs(p.x+6.08)-1.71));
       water+=vec3(1.,.86,.58)*(pow(sparkle,120.)*.62+pow(sparkle,850.)*8.);
       water+=vec3(.64,.77,.72)*froth;
       water*=mix(vec3(.36,.51,.66),vec3(1.),getShadowMask());
       water=mix(water,vec3(.69,.78,.83),smoothstep(12.,34.,length(world.xz)));
       gl_FragColor=vec4(water,1.);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
     }`,
    }),
  )
  ocean.receiveShadow = true
  ocean.position.y = level
  ocean.rotation.x = -Math.PI / 2
  scene.add(ocean)
  const forward = new T.Vector3(),
    prior = new T.Matrix4()
  let captured = false,
    previousTime = -1
  function render(camera, seconds, force = false) {
    uniforms.time.value = seconds
    if (!force && captured && (seconds - previousTime < 0.18 || prior.equals(camera.matrixWorld))) return
    camera.updateMatrixWorld()
    prior.copy(camera.matrixWorld)
    previousTime = seconds
    captured = true
    mirror.projectionMatrix.copy(camera.projectionMatrix)
    mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
    mirror.position.copy(camera.position)
    mirror.position.y = 2 * level - camera.position.y
    camera.getWorldDirection(forward)
    forward.y *= -1
    mirror.up.set(0, -1, 0)
    mirror.lookAt(forward.add(mirror.position))
    mirror.updateMatrixWorld()
    projection.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
    const shadowPending = renderer.shadowMap.needsUpdate
    renderer.shadowMap.needsUpdate = false
    ocean.visible = false
    terrain.visible = false
    renderer.setRenderTarget(target)
    renderer.render(scene, mirror)
    renderer.setRenderTarget(null)
    renderer.shadowMap.needsUpdate = shadowPending
    ocean.visible = true
    terrain.visible = true
  }
  return { ground, shadow, render, level }
}
