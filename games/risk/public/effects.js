import * as T from 'three'
import * as C from 'cannon-es'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

let ctx,
  music,
  enabled = false,
  beat = 0
function tone(freq, len, vol, delay = 0, kind = 'triangle', end = freq, channel = 'Effects') {
  vol *= Number(localStorage['risk' + channel] ?? 80) / 100
  if (!enabled || !vol) return
  const t = ctx.currentTime + delay,
    osc = ctx.createOscillator(),
    gain = ctx.createGain()
  osc.type = kind
  osc.frequency.setValueAtTime(freq, t)
  osc.frequency.exponentialRampToValueAtTime(end, t + len)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.014)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + len)
  osc.connect(gain).connect(ctx.destination)
  osc.start(t)
  osc.stop(t + len)
}
function melody(freq, len, vol, delay, kind, end) {
  tone(freq, len, vol, delay, kind, end, 'Music')
}
function march() {
  const root = [110, 110, 146.83, 164.81, 110, 130.81, 98, 82.41][beat++ % 8]
  melody(root, 2, 0.044)
  melody(root * 1.5, 1.4, 0.018, 0.36)
  melody(root * 2, 1.4, 0.015, 0.72)
  melody(120, 0.22, 0.06, 0, 'sine', 40)
  melody(110, 0.18, 0.035, 0.72, 'sine', 40)
}
export function soundToggle(button) {
  ctx ??= new AudioContext()
  enabled = !enabled
  if (enabled) {
    ctx.resume()
    march()
    music = setInterval(march, 1440)
  } else {
    clearInterval(music)
    ctx.suspend()
  }
  button.textContent = enabled ? 'Sound on' : 'Sound off'
}
export function audio(event) {
  if (event === 'place') {
    tone(230, 0.12, 0.15, 0, 'triangle', 80)
    return
  }
  if (event === 'turn') {
    tone(440, 0.6, 0.12)
    tone(660, 0.8, 0.14, 0.14)
  } else {
    for (let i = 0; i < 9; i++) tone(360 + Math.random() * 280, 0.09, 0.1, 0.25 + i * 0.055, 'triangle', 110)
    tone(170, 1.1, 0.32, 0.71, 'sine', 26)
    tone(100, 0.63, 0.08, 0.73, 'sawtooth', 28)
  }
}
export function fanfare() {
  ;[262, 330, 392, 523, 392, 523].forEach((v, i) => tone(v, 1.2, 0.16, i * 0.19))
}

// Simulate the throw before drawing. Orient the pips in local space so that
// the face which settles uppermost shows the authoritative server roll.
let renderer,
  serial = 0
const cube = new RoundedBoxGeometry(1, 1, 1, 4, 0.115)
const pip = new T.CircleGeometry(0.079, 16)
const ink = new T.MeshBasicMaterial({ color: 0xfff7dc })
const paints = [0xb51f15, 0x1953a3].map((color) => new T.MeshStandardMaterial({ color, roughness: 0.24 }))
const normals = [
  [0, 1, 0],
  [1, 0, 0],
  [0, 0, 1],
  [0, 0, -1],
  [-1, 0, 0],
  [0, -1, 0],
].map((v) => new T.Vector3(...v))
function die(value, paint, q) {
  const obj = new T.Mesh(cube, paint)
  obj.castShadow = true
  const top = normals.reduce((a, b) =>
    a.clone().applyQuaternion(q).y > b.clone().applyQuaternion(q).y ? a : b,
  )
  const rot = new T.Quaternion().setFromUnitVectors(normals[value - 1], top)
  normals.forEach((normal, i) => {
    const side = new T.Group(),
      v = i + 1
    side.quaternion.setFromUnitVectors(normals[2], normal).premultiply(rot)
    for (let x = -1; x <= 1; x++)
      for (let y = -1; y <= 1; y++) {
        if (x === 0 ? y !== 0 || v % 2 === 0 : y === 0 ? v !== 6 : v < 4 && (v === 1 || x !== y)) continue
        const dot = new T.Mesh(pip, ink)
        dot.position.set(x * 0.248, y * 0.248, 0.503)
        side.add(dot)
      }
    obj.add(side)
  })
  return obj
}
export async function roll(el, b) {
  const current = ++serial
  audio('battle')
  const values = [...b.red, ...b.blue]
  el.textContent = values.join(' · ')
  renderer ??= new T.WebGLRenderer({ alpha: true, antialias: true })
  renderer.setSize(800, 228, false)
  renderer.shadowMap.enabled = true
  el.replaceChildren(renderer.domElement)
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-4.3, 4.3, 1.225, -1.225, 0.1, 40)
  camera.position.set(0, 12, 2)
  camera.lookAt(0, 0.5, 0)
  const sun = new T.DirectionalLight(0xffe7c7, 3.2)
  sun.position.set(-3, 9, 2)
  sun.castShadow = true
  const floor = new T.Mesh(new T.PlaneGeometry(10, 5), new T.ShadowMaterial({ opacity: 0.55 }))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(sun, floor, new T.HemisphereLight(0xffffff, 0xe8c7a0, 1.7))
  const world = new C.World({ gravity: new C.Vec3(0, -28, 0) })
  world.defaultContactMaterial.restitution = 0.34
  const table = new C.Body({ mass: 0, shape: new C.Plane() })
  table.quaternion.setFromEuler(-Math.PI / 2, 0, 0)
  world.addBody(table)
  const dice = values.map((v, i) => {
    const x = (i - (values.length - 1) / 2) * 1.63
    const body = new C.Body({
      mass: 1,
      shape: new C.Box(new C.Vec3(0.5, 0.5, 0.5)),
      position: new C.Vec3(x, 3 + Math.random() * 2, -0.3),
    })
    body.angularVelocity.set(8 + Math.random() * 6, 5, 10 + Math.random() * 6)
    body.velocity.set(0, -2, 1)
    body.angularDamping = 0.42
    world.addBody(body)
    return { body, x, frames: [] }
  })
  for (let i = 0; i < 210; i++) {
    world.step(1 / 120)
    for (const { body, x, frames } of dice) {
      body.position.x = T.MathUtils.clamp(body.position.x, x - 0.16, x + 0.16)
      body.position.z = T.MathUtils.clamp(body.position.z, -0.36, 0.36)
      const { position: p, quaternion: q } = body
      frames.push([new T.Vector3(p.x, p.y, p.z), new T.Quaternion(q.x, q.y, q.z, q.w)])
    }
  }
  dice.forEach((d, i) => {
    d.obj = die(values[i], paints[+(i >= b.red.length)], d.frames.at(-1)[1])
    scene.add(d.obj)
  })
  const start = performance.now()
  function frame(now) {
    const i = T.MathUtils.clamp(Math.floor((now - start) / 5.8), 0, 209)
    if (current !== serial || !el.isConnected) return
    for (const d of dice) {
      const [p, q] = d.frames[i]
      d.obj.position.copy(p)
      d.obj.quaternion.copy(q)
    }
    renderer.render(scene, camera)
    if (i < 209) requestAnimationFrame(frame)
    else {
      sun.shadow.dispose()
      floor.geometry.dispose()
      floor.material.dispose()
    }
  }
  frame(start)
}
