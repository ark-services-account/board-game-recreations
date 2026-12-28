import * as T from 'three'
import { orchard, canal } from './landscape.js'

// One set of contours for the printed banks, the ripple shader, boat clipping
// and the planting exclusions. Draw each colour across the entire watershed
// before narrowing the stroke, so banks never close off a junction.
export function waterways(c, reserve) {
  const mask = document.createElement('canvas')
  mask.width = 21 * 64
  mask.height = 24 * 64
  const m = mask.getContext('2d')
  m.scale(64, 64)
  m.translate(10.5, 13)
  const lake = new Path2D()
  for (const [x, z] of shoreline()) lake.lineTo(orchard.x + x, orchard.z + z)
  lake.closePath()
  const sea = new Path2D('M2.8 -13.3 C2.94 -11 5.65 -12.19 7.7 -11.26 S8.23 -8.81 10.7 -7.31 V-13.3Z')
  const streams = [
    // The canal is narrow between the two long yellow runs. Both wharves
    // open out into basins wide enough for unloading over the gunwales.
    [new Path2D('M-11 ' + canal.z + ' H11'), 0.238, 0],
    [new Path2D('M-11 ' + canal.z + ' H-9.12'), 0.646, 0],
    [new Path2D('M9.07 ' + canal.z + ' H11'), 0.646, 0],
    [new Path2D('M-9.14 -2.215 Q-9.62 -1.04 -8.21 -.37 C-7.7 .01 -8.33 1.87 -6.72 2.15'), 0.594, 1],
    [
      new Path2D('M-6.66 2.5 Q-8.25 2.36 -8.24 4.45 T-8.43 7.05 Q-8.21 8.01 -9.03 8.33 T-10.85 9.16'),
      0.374,
      1,
    ],
    [new Path2D('M-1.65 11.6 Q-.49 10.22 .45 10.5 T3.52 10.41 Q4.37 10.1 5 11.45'), 0.49, 0],
    [new Path2D('M1.88 -13.5 C3.48 -11.44 1.14 -10.49 3.21 -8.7 S7.72 -8.26 9.75 -10.75'), 0.55, 1],
  ]
  c.save()
  m.lineCap = m.lineJoin = c.lineCap = c.lineJoin = 'round'
  function edge(ctx, path, w, colour, fill = false) {
    ctx.strokeStyle = ctx.fillStyle = colour
    if (fill) ctx.fill(path)
    if (w > 0) {
      ctx.lineWidth = w
      ctx.stroke(path)
    }
  }
  for (const [extra, colour] of [
    [0.144, '#3d502c'],
    [0.104, '#bc9254'],
    [0.067, '#ffe6a8'],
    [0, '#77c8b2'],
  ]) {
    edge(c, sea, extra * 7, colour, true)
    edge(c, lake, extra, colour, true)
    for (const [p, width] of streams) edge(c, p, width + extra, colour)
  }
  for (const [path, w] of streams) reserve(path, w + 0.13)
  reserve(sea, 1.04)
  reserve(lake, 0.17)
  for (const [scale, depth] of [
    [1, 102],
    [0.87, 155],
    [0.68, 217],
    [0.39, 252],
  ]) {
    const ink = (h, v) => 'rgb(' + depth + ',' + h + ',' + v + ')'
    edge(m, sea, 0.15 * scale, ink(110, 87), true)
    edge(m, lake, 0, ink(96, 70), true)
    for (const [p, w, vertical] of streams) edge(m, p, w * scale, vertical ? ink(30, 240) : ink(240, 30))
  }
  c.restore()
  // Retain land wherever the fold-out road passes over a waterway.
  function finish(line) {
    m.globalCompositeOperation = 'destination-out'
    edge(m, line, 1.052, 'black')
    m.lineWidth = 0.416
    m.strokeRect(-10.5, -13, 21, 24)
    const map = new T.CanvasTexture(mask)
    map.wrapS = map.wrapT = T.ClampToEdgeWrapping
    map.anisotropy = 4
    return map
  }
  return { sea, finish }
}

export function shoreline() {
  return Array.from({ length: 96 }, (_, i) => {
    const a = (i * Math.PI) / 48,
      r = 1 + 0.056 * Math.sin(a * 4) + 0.041 * Math.cos(a * 7)
    return [1.85 * r * Math.cos(a), 0.97 * r * Math.sin(a)]
  })
}

// Animate the surface in the existing board material. This keeps shadows,
// raised roads, reflections and the hinge in the same depth buffer.
export function flowingWater(material, map, clock) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.waterMask = { value: map }
    shader.uniforms.seconds = clock
    shader.fragmentShader =
      'uniform sampler2D waterMask; uniform float seconds;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec4 channel=texture2D(waterMask,vMapUv);
      if(channel.a>.01){
        vec2 p=(vMapUv-.5)*vec2(21.,-24.)-vec2(0.,1.);
        vec2 flow=channel.gb;
        float t=seconds;
        float depth=channel.r;
        vec2 lake=(p-vec2(-5.62,2.27))/vec2(1.85,.97);
        float a=atan(lake.y,lake.x);
        float r=length(lake)/(1.+.056*sin(a*4.)+.041*cos(a*7.));
        float mouth=smoothstep(.46,.9,-lake.x)*(1.-smoothstep(.37,.69,abs(lake.y)));
        if(r<1.01)depth=mix(depth,1.-.61*smoothstep(.34,1.,r)*(1.-.68*mouth),1.-smoothstep(.85,1.,r));
        vec2 q=p-flow*t*.24;
        float swell=sin(6.*q.x+4.*q.y+t*.36)+cos(9.*q.y-3.*q.x-t*.54);
        float chop=sin(52.*q.y+9.*q.x+2.6*swell+t*1.7)+cos(81.*q.y+24.*q.x-1.3*t);
        float sparkle=smoothstep(1.54,2.,chop)*smoothstep(-.34,1.5,swell+.65);
        vec3 colour=mix(vec3(.135,.68,.52),vec3(.008,.11,.195),depth);
        colour+=.013*chop+.021*swell+.59*sparkle;
        diffuseColor.rgb=mix(diffuseColor.rgb,max(vec3(.003),colour),channel.a);
      }
    `,
      )
  }
}

// Every part of a barge passes behind the road ink at the same boundary,
// including the wake. Use the printed mask instead of hiding the whole boat.
export function canalMaterial(map) {
  const material = new T.MeshStandardMaterial({ roughness: 0.51 })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.waterMask = { value: map }
    shader.vertexShader =
      'varying vec2 canalUv;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
      canalUv=(instanceMatrix*vec4(transformed,1.)).xz*vec2(1./21.,-1./24.)+vec2(.5,11./24.);
      #include <project_vertex>
    `,
      )
    shader.fragmentShader =
      'varying vec2 canalUv; uniform sampler2D waterMask;\n' +
      shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `
      #include <clipping_planes_fragment>
      if(texture2D(waterMask,canalUv).a<.45)discard;
    `,
      )
  }
  return material
}
