import * as T from 'three'
import { crossing, delivery } from './harvest.js'
import { station, campus, race, cycle, circuit } from './landscape.js'

const { PI, sin, cos } = Math
const scarlet = '#b32b20',
  ivory = '#fff3d3',
  navy = '#173b55',
  mint = '#278569',
  gold = '#ffc64c',
  leather = '#78391d',
  ink = '#211f26',
  blue = '#2786b7'
const skin = ['#d99860', '#f4bf8d', '#995337', '#ffc692']
const ring = new T.TorusGeometry(1, 0.103, 5, 16)
const skirt = new T.CylinderGeometry(0.62, 1, 1, 12)
const parasol = new T.ConeGeometry(1, 1, 1, 1, true, 0, PI / 6)
const pennant = new T.BufferGeometry()
pennant.setAttribute(
  'position',
  new T.Float32BufferAttribute([0, 0, 0, -1, 0, 1, -1, 0, -1, 0, 0, 0, -1, 0, -1, -1, 0, 1], 3),
)
pennant.computeVertexNormals()

// Vignettes are drawn with the same instanced parts as the farm. Local +X
// points forward on a figure, so the same joints work on foot and on a bike.
export function vignettes({ patch, joint, box, ball, post, part, leaf, moving, animation, fence }) {
  const clamp01 = (x) => Math.max(0, Math.min(1, x))
  const spots = []
  function sceneAt(id, x, z, w, d) {
    spots.push({ id, x, z, w, d })
    const root = patch(x, z, w, d)
    root.userData.sceneId = id
    return root
  }
  // The extra phase is a full lap. Both position and speed join smoothly.
  function bonusLap(track, elapsed) {
    if (elapsed < 0 || elapsed >= 2) return 0
    const u = elapsed / 2
    return (track.straight * 4 + track.bend * PI * 2) * u * u * (3 - 2 * u)
  }
  function person(parent, x, z, s, colour, face, pose, yaw = 0) {
    const p = joint(parent, x, 0, z)
    p.rotation.y = yaw
    p.scale.setScalar(s)
    const complexion = skin[face % 4],
      hair = [leather, '#583122', ink, '#a85923'][face % 4]
    const runner = pose === 'run',
      seated = pose === 'desk' || pose === 'cycle'
    const torso = joint(p, 0, 0.242, 0)
    torso.rotation.z = pose === 'cycle' ? -0.56 : runner ? -0.17 : 0
    ball(torso, colour, 0, 0.094, 0, 0.074, 0.145, 0.099)
    post(torso, ivory, 0, 0.213, 0, 0.056, 0.04, 0.056)
    const head = joint(torso, 0, 0.302, 0)
    ball(head, complexion, 0, 0, 0, 0.083, 0.094, 0.081)
    ball(head, hair, -0.017, 0.045, 0, 0.084, 0.061, 0.087)
    ball(head, hair, -0.061, 0.006, 0, 0.038, 0.071, 0.085)
    ball(head, complexion, 0.08, -0.007, 0, 0.016, 0.017, 0.017)
    for (const side of [-1, 1]) {
      ball(head, ink, 0.07, 0.007, side * 0.039, 0.008, 0.012, 0.008)
      ball(head, complexion, -0.006, -0.011, side * 0.08, 0.016, 0.021, 0.013)
    }
    if (pose === 'graduate' || pose === 'bride') part(skirt, p, colour, 0, 0.203, 0, 0.145, 0.344, 0.15)
    if (pose === 'graduate') {
      for (const side of [-1, 1])
        box(torso, gold, 0.07, 0.148, side * 0.041, 0.014, 0.164, 0.023).rotation.x = side * 0.28
    }
    if (pose === 'cycle') {
      ball(head, ivory, 0.022, 0.069, 0, 0.105, 0.058, 0.092)
      box(head, colour, 0.086, 0.069, 0, 0.122, 0.016, 0.141)
    }
    if (runner) {
      box(torso, ivory, 0.07, 0.11, 0, 0.018, 0.1, 0.12)
      box(torso, navy, 0.081, 0.112, 0, 0.009, 0.064, 0.012)
    }
    const limbs = []
    for (const side of [-1, 1]) {
      const hip = joint(p, 0, 0.245, side * 0.045)
      const knee = joint(hip, 0, -0.119, 0)
      const arm = joint(torso, 0, 0.172, side * 0.101)
      const elbow = joint(arm, 0, -0.112, 0)
      const trousers = runner ? complexion : navy
      ball(hip, navy, 0, -0.05, 0, 0.042, 0.084, 0.044)
      ball(knee, trousers, 0, -0.055, 0, 0.028, 0.072, 0.03)
      ball(knee, runner ? ivory : ink, 0.021, -0.116, 0, 0.052, 0.025, 0.033)
      ball(arm, colour, 0, -0.049, 0, 0.036, 0.078, 0.035)
      ball(elbow, runner ? complexion : colour, 0, -0.045, 0, 0.028, 0.064, 0.028)
      ball(elbow, complexion, 0, -0.113, 0, 0.033, 0.036, 0.029)
      hip.rotation.z = seated ? 1.48 : 0.1
      knee.rotation.z = -hip.rotation.z
      arm.rotation.z = seated ? 0.48 : 0.02
      elbow.rotation.z = seated ? 1.04 : 0.23
      limbs.push({ hip, knee, arm, elbow, side })
    }
    if (pose === 'wave' || pose === 'graduate') {
      limbs[1].arm.rotation.z = 2.37
      limbs[1].elbow.rotation.z = 0.56
    }
    if (pose === 'desk') {
      box(p, leather, 0, 0.216, 0, 0.186, 0.033, 0.21)
      box(p, leather, 0, 0.112, 0, 0.101, 0.219, 0.116)
      box(p, leather, 0.222, 0.307, 0, 0.205, 0.042, 0.337)
      box(p, '#a36c37', 0.222, 0.17, 0, 0.106, 0.27, 0.224)
      box(p, ivory, 0.195, 0.334, 0, 0.145, 0.015, 0.211)
      post(p, ink, 0.163, 0.383, 0.091, 0.009, 0.139, 0.009).rotation.z = 0.29
      head.rotation.z = -0.34
    }
    function stride(phase) {
      torso.position.y = 0.244 + 0.044 * sin(phase) ** 2
      for (const { hip, knee, arm, elbow, side } of limbs) {
        const step = sin(phase) * side
        hip.rotation.z = 0.24 + 0.83 * step
        knee.rotation.z = -0.21 - 0.98 * Math.max(0, side * cos(phase))
        arm.rotation.z = -0.55 - 0.85 * step
        elbow.rotation.z = 1.35
      }
    }
    return { p, torso, head, limbs, stride }
  }

  // The cottage path crosses the outflow on its way to the original pier.
  const piers = patch(-5.62, 2.27, 4.37, 2.42)
  for (const [x, z, n] of [
    [-7.53, 2.37, 10],
    [-4.93, 2.59, 9],
  ]) {
    for (let i = 0; i < n; i++)
      box(piers, i % 2 ? leather : '#b77a45', x + 5.62, 0.091, z - 2.27 + i * 0.101, 0.316, 0.065, 0.096)
    for (const side of [-1, 1]) {
      post(piers, leather, x + 5.62 + side * 0.147, 0.104, z - 2.27, 0.029, 0.203, 0.029)
      post(piers, ivory, x + 5.62 + side * 0.147, 0.207, z - 2.27, 0.029, 0.027, 0.029)
    }
  }
  // Carry the coastal road over the stream north of the high road.
  const footbridge = patch(7.18, -8.45, 0.46, 1.12)
  for (let i = -5; i <= 5; i++)
    box(footbridge, i % 2 ? leather : '#ad7239', 0, 0.061, 0.1 * i, 0.386, 0.062, 0.097)
  for (const side of [-1, 1]) {
    for (const k of [-0.49, 0, 0.49]) post(footbridge, leather, 0.175 * side, 0.112, k, 0.023, 0.21, 0.023)
    box(footbridge, ivory, 0.175 * side, 0.199, 0, 0.038, 0.036, 1.08)
  }
  // Move the traveller continuously from deck to landing to front door.
  const guest = person(piers, 0, 0, 0.57, scarlet, 1, 'stand')
  box(guest.p, leather, 0, 0.214, 0.155, 0.173, 0.124, 0.072)
  box(guest.p, gold, 0, 0.224, 0.193, 0.034, 0.021, 0.009)
  moving(guest.p)
  animation.push((t) => {
    const { visitorX, visitorY, visitorZ, walk, heading, forward } = crossing(t)
    guest.p.position.set(visitorX + 5.62, visitorY, visitorZ - 2.27)
    guest.p.rotation.y = heading + (!forward && walk > 0 ? PI : 0)
    const stride = walk > 0.001 && walk < 0.999 ? sin(24 * walk) : 0
    for (const { hip, arm, side } of guest.limbs) {
      hip.rotation.z = 0.53 * side * stride
      arm.rotation.z = -0.44 * side * stride
    }
  })
  // Three customers leave the promenade in turn, then carry a loaf back
  // past the lighthouse. The stall stock falls as each sale completes.
  const promenade = patch(9.19, -7.36, 0.73, 1.84)
  for (const [i, sale] of [33, 40, 48].entries()) {
    const customer = person(promenade, 0, 0, 0.56, [mint, gold, blue][i], i, 'stand')
    const loaf = ball(customer.p, '#f7b946', 0.135, 0.303, 0, 0.064, 0.066, 0.139)
    moving(customer.p)
    animation.push((t) => {
      const u = delivery(t).s - sale
      const way = clamp01((u + 3) / 3) - clamp01((u - 1) / 3)
      customer.p.position.z = -0.78 + way * (1.53 - i * 0.297)
      customer.p.position.x = -0.148 + 0.29 * (1 - way)
      customer.p.rotation.y =
        -PI * 0.54 * (1 - clamp01((u + 0.48) / 0.48)) + PI * 0.46 * clamp01((u - 0.8) / 0.62)
      customer.p.scale.setScalar(0.56 * Math.max(0.001, Math.min(1, way * 6)))
      loaf.scale.set(0.064, 0.066, 0.139).multiplyScalar(Math.max(0.001, clamp01(u * 2)))
      for (const { hip, arm, side } of customer.limbs) {
        hip.rotation.z = 0.57 * side * sin(way * 22)
        arm.rotation.z = u > 0.28 ? 0.9 : -hip.rotation.z
      }
    })
  }
  // Textbooks, desks, the degree ceremony and the open situations column
  // occupy the narrow green island inside the university loop.
  const school = sceneAt(11, campus.x, campus.z, 6.91, 0.87)
  const covers = [navy, scarlet, mint, '#784043', leather]
  for (let j = 0; j < 3; j++)
    for (let k = 0; k < 3 + j; k++) {
      const book = joint(school, -2.58 + j * 0.566, 0.049 + 0.104 * k, 0.027 * cos(k + j))
      book.rotation.y = 0.29 * sin(k * 3.73 + j)
      for (const y of [-0.042, 0.042]) box(book, covers[(k + j) % 5], 0, y, 0, 0.423, 0.018, 0.51)
      box(book, ivory, 0, 0, 0, 0.395, 0.072, 0.484)
      box(book, covers[(k + j) % 5], -0.204, 0, 0, 0.034, 0.097, 0.515)
      for (const z of [-0.175, 0.175]) box(book, gold, -0.222, 0.002, z, 0.005, 0.074, 0.018)
      box(book, gold, 0, 0.053, -0.04, 0.258, 0.007, 0.144)
      box(book, covers[(k + j) % 5], 0, 0.057, -0.04, 0.236, 0.007, 0.126)
      for (const z of [-0.063, -0.021]) box(book, gold, 0, 0.062, z, 0.149, 0.006, 0.013)
    }
  for (let i = 0; i < 4; i++) {
    const student = person(
      school,
      -0.86 + 0.54 * (i % 2),
      i < 2 ? -0.189 : 0.183,
      0.82,
      [blue, scarlet, mint, gold][i],
      i,
      'desk',
    )
    moving(student.head)
    animation.push((t) => (student.head.rotation.z = -0.31 + 0.21 * cos(t * 1.56 + i * 3)))
  }
  const tutor = person(school, 0.44, 0, 1.07, '#902f3e', 1, 'wave', PI)
  moving(tutor.limbs[1].arm)
  animation.push((t) => (tutor.limbs[1].arm.rotation.z = 1.78 + 0.45 * sin(t * 1.61)))
  box(school, leather, 1.68, 0.051, 0, 1.37, 0.1, 0.65)
  box(school, '#c88339', 1.68, 0.113, 0, 1.26, 0.042, 0.58)
  const grad = person(school, 1.39, 0, 1.09, navy, 2, 'graduate', -0.32)
  grad.p.position.y = 0.136
  const dean = person(school, 2.02, 0, 1.09, '#8a3039', 3, 'graduate', PI + 0.31)
  dean.p.position.y = 0.136
  post(school, ivory, 1.72, 0.541, 0, 0.047, 0.33, 0.047).rotation.z = PI / 2
  post(school, scarlet, 1.72, 0.541, 0, 0.051, 0.044, 0.051).rotation.z = PI / 2
  function cap(p) {
    const m = joint(p, 0, 0.097, 0)
    post(m, ink, 0, 0, 0, 0.09, 0.059, 0.09)
    box(m, navy, 0, 0.032, 0, 0.236, 0.022, 0.236).rotation.y = PI / 4
    post(m, gold, 0, -0.018, 0.155, 0.009, 0.13, 0.009)
    ball(m, gold, 0, -0.087, 0.155, 0.016, 0.028, 0.016)
    return m
  }
  cap(dean.head)
  const hat = cap(grad.head)
  moving(hat)
  animation.push((t, tile, elapsed) => {
    const u = Math.min(1, tile === 11 && elapsed >= 0 && elapsed < 2 ? elapsed / 1.36 : (t % 6) / 1.45)
    hat.position.y = 0.097 + 4 * u * (1 - u) * 0.45
    hat.rotation.z = 2 * PI * u
  })
  const reader = person(school, 3.03, -0.008, 1.02, mint, 0, 'stand', -PI / 2)
  for (const side of [-1, 1]) {
    const page = joint(reader.p, 0.17, 0.366, 0.134 * side)
    page.rotation.y = side * 0.32
    box(page, ivory, 0, 0, 0, 0.018, 0.293, 0.276)
    box(page, navy, 0.011, 0.091, 0, 0.009, 0.042, 0.225)
    for (let i = 0; i < 7; i++)
      for (const x of [-0.056, 0.056]) box(page, ink, 0.011, 0.044 - 0.024 * i, x, 0.008, 0.009, 0.093)
  }
  moving(reader.head)
  animation.push((t) => (reader.head.rotation.y = 0.36 * sin(t * 1.1)))

  // The walk from Start to the offices and the couple at the church.
  const square = sceneAt(12, 1.209, 6.318, 0.85, 0.52)
  for (let i = 0; i < 3; i++) {
    const adult = person(
      square,
      -0.233 + i * 0.243,
      -0.03 + 0.021 * i,
      0.628,
      [blue, scarlet, navy][i],
      i,
      'wave',
      -PI / 2,
    )
    box(adult.p, leather, 0.035, 0.206, -0.135, 0.219, 0.153, 0.063)
    box(adult.p, gold, 0.035, 0.225, -0.169, 0.034, 0.019, 0.009)
    moving(adult.limbs[1].arm)
    animation.push(
      (t, tile, elapsed) =>
        (adult.limbs[1].arm.rotation.z = 2.15 + 0.4 * sin(t * (tile === 12 && elapsed < 2 ? 7 : 2.5) + i)),
    )
  }
  const church = sceneAt(25, 5.83, 7.342, 1.48, 0.43)
  const bride = person(church, -0.204, 0, 0.93, ivory, 1, 'bride', -0.55)
  const groom = person(church, 0.215, 0, 0.95, navy, 0, 'stand', PI + 0.55)
  box(groom.torso, ivory, 0.069, 0.132, 0, 0.018, 0.146, 0.058)
  box(groom.torso, ink, 0.08, 0.182, 0, 0.018, 0.032, 0.065)
  post(groom.head, ink, 0, 0.126, 0, 0.086, 0.133, 0.086)
  post(groom.head, ink, 0, 0.074, 0, 0.126, 0.021, 0.126)
  ball(bride.head, ivory, -0.045, 0.082, 0, 0.106, 0.062, 0.102)
  for (let i = 0; i < 9; i++)
    ball(
      bride.p,
      i % 2 ? scarlet : '#ffabb0',
      0.153 + 0.036 * sin(i * 2.4),
      0.38 + 0.046 * cos(i * 2.4),
      0.091 + 0.036 * sin(i),
      0.034,
      0.036,
      0.035,
    )
  for (const figure of [bride, groom]) {
    moving(figure.torso)
    animation.push(
      (t, tile, elapsed) =>
        (figure.torso.rotation.z =
          -0.12 * (1 + sin(tile === 25 && elapsed >= 0 && elapsed < 2 ? elapsed * 3 : t * 0.94))),
    )
  }
  function travel(p, path, d) {
    const [x, z, yaw] = circuit(path, d)
    p.position.x = x
    p.position.z = z
    p.rotation.y = yaw
  }
  const track = sceneAt(42, race.x, race.z, 3.7, 1.086)
  for (let i = 0; i < 3; i++) {
    const runner = person(track, 0, 0, 0.72, [scarlet, blue, gold][i], i, 'run')
    moving(runner.p)
    animation.push((t, tile, elapsed) => {
      const lap = tile === 42 ? bonusLap(race, elapsed) : 0
      travel(runner.p, race, t * 0.78 + i * 2.26 + lap)
      runner.stride(t * 10 + i + lap * 1.76)
    })
  }
  for (const z of [0.076, 0.61]) post(track, ivory, 0.61, 0.397, z, 0.017, 0.797, 0.017)
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 3; j++)
      box(track, (i + j) % 2 ? ink : ivory, 0.61, 0.635 + j * 0.064, 0.12 + 0.064 * i, 0.028, 0.065, 0.065)
  // The narrow grey lane through the high road is the cycle race.
  const lane = sceneAt(53, cycle.x, cycle.z, 1, 3.8)
  lane.rotation.y = PI / 2
  for (let i = 0; i < 2; i++) {
    const bike = joint(lane, 0, 0, 0)
    const colour = i ? scarlet : gold
    const rider = person(bike, 0, 0, 0.65, colour, i, 'cycle')
    rider.p.position.y = 0.112
    const hubs = []
    for (const side of [-1, 1]) {
      const hub = joint(bike, 0.154 * side, 0.103, 0)
      part(ring, hub, ink, 0, 0, 0, 0.098, 0.098, 0.098)
      for (let j = 0; j < 4; j++) box(hub, ivory, 0, 0, 0, 0.009, 0.19, 0.009).rotation.z = (j * PI) / 4
      hubs.push(hub)
      box(bike, colour, 0.079 * side, 0.156, 0, 0.017, 0.202, 0.018).rotation.z = side * 0.94
    }
    box(bike, ink, 0.16, 0.223, 0, 0.015, 0.266, 0.02)
    box(bike, colour, 0.04, 0.246, 0, 0.241, 0.021, 0.019)
    moving(bike)
    animation.push((t, tile, elapsed) => {
      const distance = t * 0.869 + i * 3.17 + (tile === 53 ? bonusLap(cycle, elapsed) : 0)
      travel(bike, cycle, distance)
      for (const hub of hubs) hub.rotation.z = -distance / 0.101
      for (const { hip, knee, side } of rider.limbs) {
        hip.rotation.z = 1.21 + 0.51 * side * sin(t * 6.13)
        knee.rotation.z = -1.35 + 0.49 * side * cos(t * 6.13)
      }
    })
  }

  // The steam engine in the retirement loop. Crank travel and the coupling
  // rod are linked to the distance covered along the printed rails.
  const platform = sceneAt(149, station.x, station.z, 2.73, 0.62)
  const train = joint(platform, 0, 0.011, 0)
  box(train, scarlet, 0, 0.136, 0, 1.37, 0.075, 0.287)
  post(train, mint, 0.237, 0.286, 0, 0.151, 0.711, 0.151).rotation.z = PI / 2
  for (const x of [-0.03, 0.34, 0.578])
    post(train, gold, x, 0.286, 0, 0.154, 0.024, 0.154).rotation.z = PI / 2
  post(train, ink, 0.621, 0.286, 0, 0.145, 0.065, 0.145).rotation.z = PI / 2
  post(train, gold, 0.66, 0.286, 0, 0.047, 0.022, 0.047).rotation.z = PI / 2
  post(train, ink, 0.443, 0.462, 0, 0.056, 0.252, 0.056)
  post(train, leather, 0.443, 0.588, 0, 0.081, 0.072, 0.081)
  post(train, gold, 0.443, 0.618, 0, 0.084, 0.023, 0.084)
  post(train, gold, 0.124, 0.44, 0, 0.071, 0.101, 0.071)
  box(train, mint, -0.369, 0.34, 0, 0.457, 0.361, 0.326)
  box(train, ink, -0.369, 0.561, 0, 0.52, 0.08, 0.401)
  const rods = []
  for (const side of [-1, 1]) {
    for (const x of [-0.474, -0.271]) {
      box(train, gold, x, 0.391, 0.165 * side, 0.16, 0.185, 0.022)
      box(train, navy, x, 0.39, 0.18 * side, 0.128, 0.159, 0.018)
    }
    for (const x of [-0.475, -0.19, 0.095, 0.38]) {
      post(train, ink, x, 0.122, 0.162 * side, 0.122, 0.04, 0.122).rotation.x = PI / 2
      post(train, scarlet, x, 0.122, 0.189 * side, 0.093, 0.021, 0.093).rotation.x = PI / 2
    }
    rods.push(box(train, ivory, 0, 0.121, 0.21 * side, 0.93, 0.026, 0.026))
  }
  for (const x of [-1.178, 1.178]) box(platform, scarlet, x, 0.093, 0, 0.064, 0.191, 0.33)
  moving(train)
  const puffs = []
  for (let j = 0; j < 5; j++) {
    const cloud = joint(platform, 0, 0, 0)
    for (let k = 0; k < 3; k++)
      ball(
        cloud,
        k === 1 ? '#eee2cd' : '#fff9ef',
        0.045 * cos(k * 2.1),
        0.034 * sin(k * 2.1),
        0.043 * sin(k * 2.1),
        0.061,
        0.061,
        0.068,
      )
    moving(cloud)
    puffs.push(cloud)
  }
  animation.push((t, tile, elapsed) => {
    const chuff = tile === 149 && elapsed >= 0 && elapsed < 2 ? sin((PI * elapsed) / 2) : 0
    const x = 0.421 * sin(t * 0.81)
    train.position.x = x
    for (const rod of rods) {
      rod.position.x = -0.045 + 0.061 * sin(x / 0.122)
      rod.position.y = 0.119 + 0.061 * cos(x / 0.122)
    }
    puffs.forEach((cloud, i) => {
      const life = (t * 0.59 + i * 0.2) % 1
      cloud.position.set(
        0.443 + 0.421 * sin((t - life / 0.59) * 0.81) - 0.64 * life,
        0.648 + 0.42 * life,
        0.044 * sin(life * 6),
      )
      cloud.scale.setScalar((0.84 + 0.85 * chuff) * sin(PI * life))
    })
  })
  // A low footbridge over the stream and a striped hang-glider in the
  // bottom margin next to the hang-gliding space.
  const bridge = patch(1.96, 10.51, 0.53, 0.695)
  bridge.rotation.y = 0.34
  for (let i = -4; i <= 4; i++)
    box(bridge, i % 2 ? '#aa6a32' : '#bd8245', 0, 0.092 - 0.003 * i * i, i * 0.076, 0.415, 0.053, 0.071)
  for (const x of [-0.18, 0.18]) fence(bridge, x, -0.3, 2, -PI / 2)
  const glider = sceneAt(5, -4.15, 10.394, 1.62, 0.54)
  const kite = joint(glider, 0, 0.47, 0)
  kite.scale.setScalar(0.82)
  for (const side of [-1, 1]) {
    const wing = joint(kite, 0, 0, 0)
    wing.rotation.y = side * 0.89
    part(pennant, wing, side < 0 ? gold : scarlet, 0, 0, 0, 0.67, 1, 0.251)
    part(pennant, wing, ivory, 0, 0.006, 0, 0.67, 1, 0.093)
    box(wing, ink, -0.32, -0.15, 0, 0.012, 0.671, 0.012).rotation.z = -1.14
  }
  ball(kite, blue, -0.27, -0.287, 0, 0.19, 0.062, 0.056)
  ball(kite, gold, -0.083, -0.26, 0, 0.061, 0.064, 0.059)
  moving(kite)
  animation.push((t, tile, elapsed) => {
    kite.position.set(
      0.44 * sin(t * 0.63),
      0.476 +
        0.064 * cos(t * 1.27) +
        (tile === 5 && elapsed >= 0 && elapsed < 2 ? 0.41 * sin((PI * elapsed) / 2) : 0),
      0.035 * sin(t),
    )
    kite.rotation.set(0.18 * cos(t * 0.63), -PI / 2 + 0.38 * sin(t * 0.63), 0.14 * sin(t * 1.27))
  })
  const shore = sceneAt(79, 7.63, -11.6, 5.34, 1.84)
  for (const [x, z, colour] of [
    [-1.62, 0.22, scarlet],
    [-0.96, 0.29, mint],
    [-0.29, 0.48, gold],
  ]) {
    post(shore, ivory, x, 0.229, z, 0.016, 0.451, 0.016)
    for (let i = 0; i < 12; i++)
      part(parasol, shore, i % 2 ? ivory : colour, x, 0.423, z, 0.298, 0.158, 0.298).rotation.y = (i * PI) / 6
    box(shore, colour, x + 0.09, 0.02, z + 0.144, 0.17, 0.023, 0.358).rotation.y = -0.43
  }
  const light = joint(shore, 1.53, 0, 1.72)
  for (let i = 0; i < 16; i++)
    leaf(
      light,
      i % 2 ? '#675e46' : '#8f825e',
      0.268 * sin((2 * PI * i) / 16),
      0.04,
      0.268 * cos((2 * PI * i) / 16),
      0.16,
      0.102,
      0.143,
    )
  for (let j = 0; j < 5; j++)
    post(light, j % 2 ? scarlet : ivory, 0, 0.113 + 0.22 * j, 0, 0.236 - 0.019 * j, 0.222, 0.236 - 0.019 * j)
  post(light, ink, 0, 1.132, 0, 0.227, 0.057, 0.227)
  post(light, gold, 0, 1.263, 0, 0.134, 0.222, 0.134)
  part(new T.ConeGeometry(1, 1, 12), light, scarlet, 0, 1.468, 0, 0.202, 0.19, 0.202)
  const beacon = joint(light, 0, 1.28, 0)
  box(beacon, ivory, 0, 0, 0.14, 0.12, 0.149, 0.025)
  moving(beacon)
  animation.push((t, tile, elapsed) => {
    const flash = tile === 79 && elapsed >= 0 && elapsed < 2 ? sin((elapsed * PI) / 2) ** 2 : 0
    beacon.rotation.y = t * 1.77 + PI * 4 * flash
    beacon.scale.setScalar(1 + 0.7 * flash)
  })
  for (let i = 0; i < 2; i++) {
    const boat = joint(shore, 0, 0.023, 0)
    ball(boat, i ? scarlet : navy, 0, 0.044, 0, 0.32, 0.072, 0.095)
    post(boat, leather, 0, 0.336, 0, 0.01, 0.597, 0.01)
    for (const side of [-1, 1]) {
      const sail = new T.BufferGeometry()
      const A = [0.017 * side, 0.14, 0],
        B = [0.257 * side, 0.14, 0.041],
        C = [0.017 * side, side > 0 ? 0.53 : 0.63, 0]
      sail.setAttribute('position', new T.Float32BufferAttribute([...A, ...B, ...C, ...A, ...C, ...B], 3))
      sail.computeVertexNormals()
      part(sail, boat, side > 0 ? ivory : gold, 0, 0, 0, 1, 1, 1)
    }
    for (const side of [-1, 1]) {
      box(boat, '#bef2e7', -0.24, -0.022, side * 0.112, 0.442, 0.008, 0.014).rotation.y = side * 0.26
      box(boat, '#effdeb', -0.394, -0.018, side * 0.125, 0.13, 0.009, 0.013).rotation.y = side * 0.24
    }
    moving(boat)
    animation.push((t) => {
      const a = t * 0.32 + i * PI + 0.86
      boat.position.set(0.18 + 1.52 * sin(a), 0.037 + 0.008 * sin(t * 2.6 + i), -0.52 + 0.31 * cos(a))
      boat.rotation.set(0.145 * sin(a), Math.atan2(0.31 * sin(a), 1.52 * cos(a)), 0.054 * sin(t * 2.2))
    })
  }
  return ({ x, z }) => spots.find((p) => Math.abs(p.x - x) <= p.w / 2 && Math.abs(p.z - z) <= p.d / 2)?.id
}
