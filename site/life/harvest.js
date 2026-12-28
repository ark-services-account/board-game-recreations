import { canal } from './landscape.js'

const { PI, sin, cos } = Math
const cream = '#ffefc6',
  brown = '#76401f',
  red = '#b73520',
  navy = '#19304a',
  green = '#176554',
  gold = '#efaf32',
  iron = '#393740'
const clamp = (x) => Math.min(1, Math.max(0, x))
const mix = (a, b, k) => a + (b - a) * k
function ramp(s, a, b) {
  const k = clamp((s - a) / (b - a))
  return k * k * (3 - 2 * k)
}
// All transfers run on one clock, independent of the turn state and frame
// rate. One harvest goes out as the previous shipment reaches the bakery.
export function delivery(time) {
  const s = ((time % 72) + 72) % 72
  const days = Math.floor(time / 72)
  const trip = (s + 16) % 72
  // Ease only near the quays, keeping a steady speed in the open channel.
  function cruise(u) {
    const k = clamp(u / 25)
    return (k < 0.08 ? (k * k) / 0.16 : k > 0.92 ? 0.92 - (1 - k) ** 2 / 0.16 : k - 0.04) / 0.92
  }
  const course = cruise(trip) - cruise(trip - 30)
  return {
    s,
    days,
    tractor: 1 - ramp(s, 0, 9) + ramp(s, 11, 20) - ramp(s, 34, 43) + ramp(s, 55, 66),
    truck: ramp(s, 47, 52) - ramp(s, 57, 63),
    hull: mix(canal.west, canal.east, course),
    wake: ramp(trip, 0, 2) - ramp(trip, 23, 25) - ramp(trip, 30, 32) + ramp(trip, 53, 55),
    pickup: ramp(s, 52, 56),
    unload: ramp(s, 9, 13),
    cart: ramp(s, 18, 25) - ramp(s, 29, 36),
    bread: ramp(s, 15, 18) - ramp(s, 25, 28),
    stock: ramp(s, 25, 28) - [33, 40, 48].reduce((sold, at) => sold + ramp(s, at, at + 1) / 3, 0),
  }
}

// The launch, its sails and the passenger share a timetable. The different
// crossing and delivery periods give a different view on each trip.
export function crossing(time) {
  const s = time % 47
  const outbound = ramp(s, 2, 13),
    returning = ramp(s, 25, 36)
  const west = outbound - returning
  const cottage = ramp(s, 13, 18) - ramp(s, 20, 25)
  const estate = ramp(s, 36, 41) - ramp(s, 44, 49) + 1 - ramp(s + 47, 44, 49)
  const x = mix(-4.74, -6.427, west),
    z = mix(2.35, 2.23, west) - 0.41 * sin(PI * west)
  const shore = cottage + estate
  const walk = Math.max(0, Math.min(1, shore))
  const overPier = ramp(cottage, 0, 0.41)
  const overStream = ramp(cottage, 0.41, 1)
  const visitorX = x - 0.19 - 0.916 * overPier + 0.17 * overStream - 0.584 * ramp(estate, 0.59, 1)
  const visitorZ = z + 1.46 * overStream + 1.26 * ramp(estate, 0, 0.67)
  const forward = (s >= 2 && s < 19) || (s >= 36 && s < 42)
  return {
    x,
    z,
    west,
    visitorX,
    visitorZ,
    visitorY: 0.171 - 0.039 * ramp(walk, 0, 0.22) - 0.125 * ramp(walk, 0.76, 1),
    walk,
    heading:
      cottage > 0
        ? mix(PI, 1.5 * PI, ramp(cottage, 0.32, 0.49))
        : mix(PI, 1.5 * PI, ramp(estate, 0, 0.1) - ramp(estate, 0.56, 0.75)),
    forward,
  }
}

// Distance along each row determines when the plough, drill and header
// reach that particular patch. The field keeps its stubble until ploughed.
export function cropAt(day, x) {
  const { s, tractor } = day
  const tilled = s >= 9 || x >= tractor
  const growing = s >= 11 && (s >= 20 || x <= tractor)
  const cut = s >= 34 && (s >= 43 || x >= tractor)
  const height = growing && !cut ? 0.12 + 0.88 * ramp(s, 12 + x * 9, 24 + x * 5) : 0
  const ripe = ramp(s, 23 + x * 4, 30 + x * 3)
  return { tilled, cut, height, ripe }
}

export function harvest({ patch, box, leaf, ball, post, joint, moving, animation, tractor, plots }) {
  for (const [x, z, w, d, angle, offset] of plots) {
    const field = patch(x, z, d, w)
    field.rotation.y = angle
    box(field, brown, 0, 0.02, 0, w, 0.038, d)
    const run = w - 1.04
    const rows = 8
    const crop = []
    const columns = Math.round(run / 0.128)
    for (let j = 0; j < rows; j++) {
      const y = d * ((j + 0.5) / rows - 0.5)
      box(field, j % 2 ? '#804624' : '#965b37', 0, 0.04, y, w, 0.018, d / rows - 0.012)
    }
    for (let i = 0; i < columns; i++) {
      const u = i / (columns - 1),
        row = joint(field, (u - 0.5) * run, 0.052, 0)
      const stubble = joint(row, 0, 0, 0),
        leaves = joint(row, 0, 0, 0),
        ears = joint(row, 0, 0, 0)
      for (let j = 0; j < rows; j++) {
        const dz = d * ((j + 0.5) / rows - 0.5),
          h = 0.117 + 0.023 * sin(8 * i + 13 * j)
        box(stubble, '#cd9b48', 0, 0.015, dz, 0.124, 0.03, 0.059)
        leaf(leaves, j % 2 ? '#609438' : '#7da82f', 0, h * 0.52, dz, 0.082, h * 0.64, 0.058)
        leaf(ears, j % 2 ? '#f8c445' : '#e39c26', 0, h * 0.61, dz, 0.089, h * 0.71, 0.064)
        leaf(ears, '#ffe07a', 0.018, h * 1.26, dz, 0.04, 0.046, 0.024)
      }
      crop.push({ u, stubble, leaves, ears })
      moving(row)
    }
    const { body, wheels } = tractor(field, offset ? green : red)
    body.scale.setScalar(0.86)
    const plough = joint(body, -0.395, -0.03, 0)
    const cutter = joint(body, 0.401, 0.068, 0)
    box(plough, iron, 0, 0.087, 0, 0.081, 0.058, d)
    for (let j = -3; j <= 3; j++) {
      box(plough, '#a99270', -0.043, 0.056, (j * d) / 7, 0.119, 0.078, 0.033).rotation.y = 0.38
    }
    box(plough, gold, 0, 0.155, 0, 0.135, 0.1, 0.61)
    box(cutter, red, 0, 0.009, 0, 0.152, 0.052, d * 1.08)
    const reel = joint(cutter, 0.045, 0.107, 0)
    for (let k = 0; k < 4; k++)
      box(reel, iron, 0.08 * cos((k * PI) / 2), 0.08 * sin((k * PI) / 2), 0, 0.017, 0.017, d * 1.08)
    for (const side of [-1, 1]) post(reel, red, 0, 0, side * d * 0.54, 0.1, 0.027, 0.1).rotation.x = PI / 2
    const bin = joint(body, -0.429, 0.122, 0)
    box(bin, green, 0, 0.052, 0, 0.332, 0.131, 0.307)
    const grain = box(bin, gold, 0, 0.121, 0, 0.291, 0.119, 0.255)
    // Fold out the unloading auger over the waiting lorry or grain store.
    const auger = joint(field, -run / 2 + 0.36, 0.252, 0)
    const reach = offset ? 1.151 : 1.23
    box(auger, green, 0, 0.196, 0, 0.095, 0.414, 0.094)
    box(auger, cream, -reach / 2, 0.403, 0, reach, 0.071, 0.071)
    box(auger, red, -reach, 0.361, 0, 0.089, 0.119, 0.09)
    const kernels = Array.from({ length: 12 }, (_, i) =>
      ball(auger, i % 2 ? gold : '#ffcd72', -reach, 0, 0, 0.015, 0.023, 0.015),
    )
    if (offset) {
      const barn = joint(field, -run / 2 - reach + 0.36, 0, 0)
      post(barn, cream, 0, 0.138, 0, 0.179, 0.277, 0.179)
      post(barn, red, 0, 0.28, 0, 0.195, 0.044, 0.195)
      post(barn, brown, 0, 0.305, 0, 0.163, 0.009, 0.163)
      for (let j = 0; j < 6; j++) box(barn, brown, 0, 0.05 + j * 0.042, 0.187, 0.132, 0.014, 0.016)
    }
    moving(auger)
    moving(body)
    animation.push((t) => {
      const day = delivery(t + offset)
      const { s, tractor: progress } = day
      for (const { u, leaves, stubble, ears } of crop) {
        const { height, ripe, cut, tilled } = cropAt(day, u)
        stubble.scale.setScalar(cut || !tilled ? 1 : 0.001)
        leaves.scale.setScalar(height ? 1 : 0.001)
        leaves.scale.y = Math.max(0.001, height * (1 - ripe * 0.48))
        ears.scale.setScalar(height * ripe ? 1 : 0.001)
        ears.scale.y = Math.max(0.001, height * ripe)
      }
      body.position.x = (progress - 0.5) * run
      body.position.y = 0.052
      body.rotation.y = PI * (1 + ramp(s, 9, 11) + ramp(s, 30, 33) + ramp(s, 48, 53) + ramp(s, 68, 72))
      const travel = (ramp(s, 0, 9) + ramp(s, 11, 20) + ramp(s, 34, 43) + ramp(s, 55, 66)) * run
      for (const [wheel, r] of wheels) wheel.rotation.z = -travel / (r * 0.86)
      const work = ramp(s, 30, 33) - ramp(s, 45, 48)
      plough.scale.setScalar(Math.max(0.001, 1 - ramp(s, 20, 22)))
      cutter.scale.setScalar(Math.max(0.001, work))
      bin.scale.copy(cutter.scale)
      reel.rotation.z = -ramp(s, 34, 43) * PI * 32
      grain.scale.y = 0.001 + 0.119 * (ramp(s, 34, 43) - ramp(s, 44, 47))
      grain.position.y = 0.084 + grain.scale.y * 0.5
      auger.scale.setScalar(Math.max(0.001, ramp(s, 42.95, 44) - ramp(s, 47, 47.9)))
      kernels.forEach((seed, i) => {
        const f = (s * 2 + i / 12) % 1
        seed.position.y = 0.309 - (offset ? 0.246 : 0.312) * f * f
        seed.position.z = 0.032 * sin(i * 7 + s * 6)
        seed.scale.setScalar(s > 44 && s < 47 ? 0.018 : 0.001)
      })
    })
  }
  const west = patch(canal.west, canal.z, 1.12, 1.15)
  const east = patch(canal.east, canal.z, 1.22, 1.15)
  for (const bank of [west, east]) {
    for (let i = 0; i < 10; i++)
      box(bank, i % 2 ? '#a36338' : '#b77a45', i * 0.108 - 0.486, 0.043, -0.389, 0.103, 0.082, 0.242)
    for (const side of [-1, 1]) {
      post(bank, brown, side * 0.49, 0.084, -0.273, 0.036, 0.169, 0.036)
      post(bank, cream, side * 0.49, 0.167, -0.273, 0.036, 0.024, 0.036)
    }
  }
  function lorry(parent, paint) {
    const body = joint(parent, 0, 0.016, 0)
    box(body, iron, 0, 0.119, 0, 0.731, 0.068, 0.302)
    box(body, paint, 0.232, 0.207, 0, 0.261, 0.164, 0.325)
    box(body, '#406377', 0.195, 0.329, 0, 0.194, 0.119, 0.296)
    box(body, cream, 0.195, 0.395, 0, 0.243, 0.035, 0.338)
    box(body, iron, 0.366, 0.193, 0, 0.021, 0.084, 0.19)
    box(body, brown, -0.139, 0.166, 0, 0.441, 0.054, 0.314)
    for (const side of [-1, 1]) {
      box(body, paint, -0.14, 0.208, side * 0.153, 0.443, 0.089, 0.018)
      ball(body, cream, 0.382, 0.228, side * 0.122, 0.022, 0.022, 0.022)
      for (const x of [-0.229, 0.217]) {
        post(body, iron, x, 0.088, 0.152 * side, 0.091, 0.061, 0.091).rotation.x = PI / 2
        post(body, cream, x, 0.088, 0.185 * side, 0.045, 0.009, 0.045).rotation.x = PI / 2
      }
    }
    body.scale.setScalar(0.844)
    return body
  }
  const truck = lorry(west, red)
  truck.rotation.y = -PI / 2
  moving(truck)
  // A double-ended canal boat reverses out of the wharf without turning
  // across the neighbouring yellow spaces.
  const hull = joint(west, 0, 0.015, 0)
  hull.userData.afloat = true
  box(hull, navy, 0, 0.033, 0, 0.77, 0.068, 0.182)
  box(hull, cream, 0, 0.074, 0, 0.758, 0.026, 0.186)
  for (const side of [-1, 1]) {
    box(hull, red, 0, 0.092, 0.085 * side, 0.76, 0.034, 0.02)
    ball(hull, navy, 0.372 * side, 0.038, 0, 0.09, 0.047, 0.091)
    box(hull, green, side * 0.297, 0.116, 0, 0.15, 0.059, 0.171)
  }
  box(hull, cream, -0.286, 0.168, 0, 0.164, 0.082, 0.156)
  box(hull, red, -0.286, 0.219, 0, 0.182, 0.027, 0.182)
  for (const side of [-1, 1]) box(hull, navy, -0.286, 0.171, side * 0.08, 0.106, 0.055, 0.016)
  post(hull, iron, 0.31, 0.178, 0, 0.032, 0.099, 0.032)
  post(hull, red, 0.31, 0.214, 0, 0.034, 0.025, 0.034)
  const foam = joint(hull, 0, 0.001, 0)
  for (let i = 0; i < 7; i++)
    box(foam, '#b5f1e3', -0.48 - i * 0.068, 0, 0.06 * sin(i * 5), 0.048, 0.004, 0.013)
  moving(hull)

  function load(parent) {
    const crate = joint(parent, 0, 0, 0)
    box(crate, '#904723', 0, 0.036, 0, 0.327, 0.076, 0.154)
    for (let i = -2; i <= 2; i++)
      for (const side of [-1, 1]) {
        ball(crate, i % 2 ? '#f3be5b' : '#f7dca1', i * 0.063, 0.087, 0.036 * side, 0.033, 0.049, 0.035)
        box(crate, brown, i * 0.063, 0.039, side * 0.078, 0.01, 0.08, 0.008)
      }
    moving(crate)
    return crate
  }
  const cargo = load(hull)
  // Use separate bank instances for the few seconds the sacks are over
  // land, outside the boat material's clipping mask.
  const atFarm = load(west),
    atMill = load(east)
  function hoist(bank, side) {
    const x = side * 0.415
    post(bank, navy, x, 0.386, -0.41, 0.048, 0.75, 0.048)
    box(bank, gold, x * 0.5, 0.77, -0.41, 0.55, 0.074, 0.066)
    box(bank, gold, 0, 0.767, -0.302, 0.062, 0.075, 0.691)
    const cable = post(bank, iron, 0, 0.591, 0, 0.008, 0.236, 0.008)
    moving(cable)
    return (k, y) => {
      cable.position.z = mix(-0.585, 0, k)
      cable.scale.y = 0.771 - y
      cable.position.y = 0.77 - cable.scale.y / 2
    }
  }
  const winch = hoist(west, -1),
    crane = hoist(east, 1)
  // Flour goes up the lane to the striped stall below the beach.
  const market = patch(9.44, -6.82, 0.788, 1.21)
  const cart = lorry(east, green)
  cart.rotation.y = PI / 2
  const loaves = joint(cart, -0.145, 0.219, 0)
  for (let i = -1; i <= 1; i++) ball(loaves, '#ffcc67', i * 0.108, 0.01, 0, 0.064, 0.071, 0.129)
  moving(cart)
  const goods = []
  for (let i = -4; i <= 4; i++) {
    const dz = i * 0.102
    box(market, i % 2 ? cream : red, 0.08, 0.551, dz, 0.515, 0.047, 0.105).rotation.z = 0.19
    box(market, i % 2 ? cream : red, -0.17, 0.463, dz, 0.049, 0.105, 0.105)
    const loaf = ball(market, '#ffb63c', -0.065, 0.309, dz, 0.109, 0.054, 0.044)
    moving(loaf)
    goods.push(loaf)
  }
  box(market, brown, 0.02, 0.15, 0, 0.356, 0.287, 0.993)
  for (const side of [-1, 1]) post(market, cream, 0.191, 0.306, side * 0.447, 0.021, 0.528, 0.021)
  animation.push((t) => {
    const day = delivery(t)
    const { s, hull: x, truck: u, pickup, unload, wake } = day
    truck.position.z = mix(-2.137, -0.467, u)
    hull.position.set(x - canal.west, 0.013 + 0.003 * sin(3 * t), 0)
    foam.scale.set(wake || 0.001, 0.9, Math.abs(wake) || 0.001)
    foam.position.y = -0.011 + 0.002 * cos(11 * t)
    atFarm.position.set(
      0,
      0.17 + 0.328 * sin(PI * pickup) - 0.078 * pickup,
      truck.position.z - 0.118 + 0.585 * pickup,
    )
    atFarm.scale.setScalar(Math.max(0.001, ramp(s, 44, 47) - Number(s >= 56)))
    atMill.position.set(0, 0.092 + 0.33 * sin(PI * unload) + 0.019 * unload, -0.585 * unload)
    atMill.scale.setScalar(s >= 9 && s < 15 ? 1 - ramp(s, 13, 15) : 0.001)
    cargo.scale.setScalar(s >= 56 || s < 9 ? 1 : 0.001)
    winch(s < 52 ? 0 : pickup, s < 52 || s >= 56 ? 0.59 : atFarm.position.y + 0.13)
    crane(s < 9 ? 1 : 1 - unload, s < 9 || s >= 13 ? 0.59 : atMill.position.y + 0.13)
    cart.position.x = 9.027 - canal.east
    cart.position.z = mix(-1.22, -4.685, day.cart)
    loaves.scale.setScalar(Math.max(0.001, day.bread))
    goods.forEach((loaf, i) => {
      const available = clamp(day.stock * 9 - i)
      const transfer = ramp(s, 25 + i * 0.21, 26.11 + i * 0.21)
      loaf.scale.set(0.109, 0.054, 0.044).multiplyScalar(Math.max(0.001, s < 28 ? transfer : available))
      loaf.position.x = mix(-0.413, -0.065, transfer)
      loaf.position.y = 0.309 + 0.128 * sin(PI * transfer)
    })
  })
}
