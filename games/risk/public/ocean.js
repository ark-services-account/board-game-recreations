import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// The coastline and water share a coordinate system with the territory hit map.
export function seaChart(scene, renderer, refresh) {
  const loader = new T.TextureLoader()
  const load = (file) => loader.load('/risk/edition/' + file, refresh)
  const terrain = load('terrain.webp'),
    height = load('relief.webp'),
    atlas = load('atlas.png')
  terrain.colorSpace = T.SRGBColorSpace
  terrain.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  atlas.minFilter = atlas.magFilter = T.NearestFilter
  atlas.generateMipmaps = false
  let hit
  const clock = { value: 0 },
    lights = { value: new Float32Array(43) }
  const surface = new T.Mesh(
    new T.PlaneGeometry(16.5, 10, 200, 120),
    new T.MeshStandardMaterial({
      map: terrain,
      displacementMap: height,
      displacementScale: 0.125,
      roughness: 0.94,
    }),
  )
  surface.material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      atlas: { value: atlas },
      lightsById: lights,
      coast: { value: height },
      seconds: clock,
    })
    s.fragmentShader =
      'uniform sampler2D atlas,coast;uniform float lightsById[43],seconds;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
   #include <map_fragment>
   if(texture2D(coast,vMapUv).b<.48) discard;
   int id=int(texture2D(atlas,vMapUv).r*255.+.5);
   float strength=lightsById[min(id,42)];
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.78,.28),max(0.,strength)*(.28+.08*sin(seconds*3.)));
   diffuseColor.rgb*=strength<0.?.62:1.;
  `,
      )
  }
  surface.receiveShadow = true
  surface.rotation.x = -Math.PI / 2
  scene.add(surface)
  const water = new T.Mesh(
    new T.PlaneGeometry(160, 160),
    new T.ShaderMaterial({
      uniforms: { t: clock, coast: { value: height } },
      vertexShader: `varying vec2 pos;void main(){pos=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
   varying vec2 pos; uniform sampler2D coast;uniform float t;
   float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
   float noise(vec2 p){vec2 f=fract(p),i=floor(p); f=f*f*(3.-2.*f);
   return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
   void main(){
    vec2 uv=pos/vec2(16.5,10.)+.5;
    float d=texture2D(coast,uv).g;
    float depth=noise(pos*1.4)+.35*noise(pos*3.9);
    vec2 p=pos*vec2(7.,22.);
    float sw=noise(p+vec2(.6*t,noise(pos*4.+t*.18)*4.));
    float wave=.55*sw+.45*noise(p*1.93+vec2(-t,2.*sw));
    float peak=smoothstep(.74,.99,wave);
    vec3 col=mix(vec3(.018,.125,.19),vec3(.035,.31,.37),depth*.62+wave*.28);
    col=mix(col,vec3(.12,.54,.55),pow(d,.6)*.92);
    col+=vec3(.08,.10,.095)*(wave-.4)+peak*vec3(.23,.26,.25);
    float lace=smoothstep(.73,.99,sin(35.*d+t*2.+4.*sw));
    col+=d*(.08+.18*lace)*vec3(.8,1.,.94);
    vec2 lines=abs(fract(pos*.83)-.5)/max(fwidth(pos*.83),vec2(.001));
    col+=.032*(1.-smoothstep(0.,.88,min(lines.x,lines.y)));
    gl_FragColor=vec4(col,1.);
   }`,
    }),
  )
  water.rotation.x = -Math.PI / 2
  water.position.y = -0.014
  scene.add(water)

  // Merge each ship's timber, canvas, brass and rigging into one draw call.
  const parts = []
  function add(g, c, x, y, z, rz = 0) {
    const geo = g.index ? g.toNonIndexed() : g
    geo.rotateZ(rz).translate(x, y, z)
    const color = new T.Color(c),
      rgb = []
    for (let i = 0; i < geo.attributes.position.count; i++) rgb.push(color.r, color.g, color.b)
    geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    parts.push(geo)
  }
  add(new T.CylinderGeometry(0.5, 0.35, 0.17, 10).scale(1, 1, 0.34), 0x502c1c, 0, 0.08, 0)
  add(new T.CylinderGeometry(0.5, 0.48, 0.033, 10).scale(1, 1, 0.34), 0xd4a057, 0, 0.17, 0)
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.264,
      h = i ? 0.67 : 0.82
    add(new T.CylinderGeometry(0.009, 0.015, h, 5), 0x6b3e22, x, h / 2 + 0.13, 0)
    for (let j = 0; j < 2; j++) {
      const g = new T.PlaneGeometry(0.37 - j * 0.08, 0.22, 10, 6)
      const a = g.attributes.position
      for (let k = 0; k < a.count; k++) a.setZ(k, 0.085 * Math.cos(a.getX(k) * 7) * Math.cos(a.getY(k) * 12))
      g.computeVertexNormals()
      g.rotateY(0.98)
      add(g, 0xffebbe, x + 0.014, h - 0.21 + j * 0.24, 0)
    }
    add(new T.BoxGeometry(0.15, 0.067, 0.012), 0xac241e, x - 0.075, h + 0.09, 0)
  }
  add(new T.CylinderGeometry(0.009, 0.009, 0.43, 6), 0x643714, 0.53, 0.217, 0, -1.3)
  const geometry = mergeGeometries(parts)
  const material = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide })
  const boats = []
  const fleet = [
    [-6.2, 1.8, 0.79, 0.69],
    [-1.82, 3.56, 0.6, 0.45],
    [3.04, 2.84, 0.71, 0.44],
    [-1.98, -0.79, 0.34, 0.26],
    [8.05, 0.64, 0.45, 0.43],
    [-2.85, -0.2, 0.26, 0.29],
  ].map(([x, z, span, size], i) => {
    const boat = new T.Mesh(geometry, material)
    boat.scale.setScalar(size)
    scene.add(boat)
    boats.push(boat)
    return (t) => {
      const a = t * 0.09 + i * 1.36
      boat.position.set(x + Math.sin(a) * span, 0.006 * Math.sin(3 * t + i), z + Math.cos(a) * span * 0.4)
      boat.rotation.set(
        0.09 * Math.sin(t * 2.2 + i),
        Math.atan2(0.4 * Math.sin(a), Math.cos(a)),
        0.044 * Math.sin(t * 2 + i),
      )
    }
  })
  return {
    nearShip(p) {
      return boats.some((b) => b.position.distanceTo(p) < 0.42)
    },
    frame(t) {
      clock.value = t
      fleet.forEach((f) => f(t))
    },
    highlight(selected, targets) {
      lights.value.fill(targets.size ? -0.5 : 0)
      for (const i of targets) lights.value[i + 1] = 0.7
      if (selected != null) lights.value[selected + 1] = 1.4
    },
    pick(point) {
      if (!atlas.image || !point) return null
      const { width, height } = atlas.image
      if (!hit) {
        const c = document.createElement('canvas')
        c.width = width
        c.height = height
        const context = c.getContext('2d')
        context.drawImage(atlas.image, 0, 0)
        hit = context.getImageData(0, 0, width, height).data
      }
      const x = Math.floor((point.x / 16.5 + 0.5) * width),
        y = Math.floor((point.z / 10 + 0.5) * height)
      if (x < 0 || x >= width || y < 0 || y >= height) return null
      return hit[4 * (x + y * width)] - 1
    },
    dispose() {
      ;[terrain, height, atlas].forEach((v) => v.dispose())
    },
  }
}
