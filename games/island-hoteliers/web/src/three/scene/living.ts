import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { tileCorners } from "./boardTexture";
import { BUILDING_PADS, COAST, HALF, INNER_ZONES, OUTER_ZONES, SPACES, pointInPolygon, type Vec } from "./island";

export const TRACK_Y = 0.125;
const TAU = Math.PI * 2;

/** Thirty raised road tiles that sample the painted board canvas. */
function track(map: THREE.Texture) {
  const tops: number[] = [],
    sides: number[] = [],
    uvs: number[] = [],
    tint: number[] = [];
  const vertex = (p: THREE.Vector2) => {
    tops.push(p.x, TRACK_Y, p.y);
    uvs.push(p.x / (2 * HALF) + 0.5, 0.5 - p.y / (2 * HALF));
  };
  function wall(
    a: THREE.Vector2,
    b: THREE.Vector2,
    c: THREE.Vector2,
    d: THREE.Vector2,
    low: number,
    high: number,
    hex: number,
  ) {
    sides.push(a.x, low, a.y, b.x, low, b.y, c.x, high, c.y, c.x, high, c.y, d.x, high, d.y, a.x, low, a.y);
    const color = new THREE.Color(hex);
    for (let i = 0; i < 6; i++) tint.push(color.r, color.g, color.b);
  }
  for (let i = 0; i < 30; i++) {
    const corners = tileCorners(i).map(([x, z]) => new THREE.Vector2(x, z));
    const center = corners.reduce((sum, p) => sum.add(p), new THREE.Vector2()).multiplyScalar(0.25);
    const rim: THREE.Vector2[] = [];
    corners.forEach((p, j) => {
      const prev = corners[(j + 3) % 4],
        next = corners[(j + 1) % 4];
      const curve = new THREE.QuadraticBezierCurve(p.clone().lerp(prev, 0.17), p, p.clone().lerp(next, 0.17));
      rim.push(...curve.getPoints(4).map((q) => q.lerp(center, 0.045)));
    });
    const top = rim.map((p) => p.clone().lerp(center, 0.031));
    for (let j = 0; j < rim.length; j++) {
      const k = (j + 1) % rim.length;
      vertex(center);
      vertex(top[k]);
      vertex(top[j]);
      wall(rim[j], rim[k], rim[k], rim[j], 0.002, 0.085, 0x9aa3a0);
      wall(rim[j], rim[k], top[k], top[j], 0.085, TRACK_Y, 0xfff6e0);
    }
  }
  function geometry(positions: number[]) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geo.computeVertexNormals();
    return geo;
  }
  const face = geometry(tops),
    trim = geometry(sides);
  face.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  trim.setAttribute("color", new THREE.Float32BufferAttribute(tint, 3));
  const surface = new THREE.Mesh(
    face,
    new THREE.MeshLambertMaterial({ map, toneMapped: false }),
  );
  const edge = new THREE.Mesh(
    trim,
    new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
    }),
  );
  surface.castShadow = surface.receiveShadow = edge.receiveShadow = true;
  surface.name = "Thirty raised road tiles";
  edge.name = "Bevelled tile edges";
  return [surface, edge];
}

// Bake all the painted parts of a miniature into a single vertex-coloured mesh.
// Individual trees, tyres, lamps, etc. cost no additional draw calls.
class Miniature {
  private parts: THREE.BufferGeometry[] = [];
  add(
    geometry: THREE.BufferGeometry,
    hex: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const geo = geometry.index ? geometry.toNonIndexed() : geometry;
    if (geo !== geometry) geometry.dispose();
    geo.deleteAttribute("uv");
    geo.rotateX(rx).rotateZ(rz).rotateY(ry).translate(x, y, z);
    const color = new THREE.Color(hex);
    const colors = new THREE.BufferAttribute(
      new Float32Array(geo.getAttribute("position").count * 3),
      3,
    );
    for (let i = 0; i < colors.count; i++)
      colors.setXYZ(i, color.r, color.g, color.b);
    geo.setAttribute("color", colors);
    this.parts.push(geo);
  }
  ball(
    hex: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw = 0,
  ) {
    this.add(
      new THREE.SphereGeometry(1, 8, 5).scale(w, h, d),
      hex,
      x,
      y,
      z,
      0,
      yaw,
    );
  }
  box(
    hex: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    this.add(new THREE.BoxGeometry(w, h, d), hex, x, y, z);
  }
  mesh(name: string) {
    const geometry = mergeGeometries(this.parts);
    this.parts.forEach((g) => g.dispose());
    this.parts = [];
    const result = new THREE.Mesh(
      geometry,
      new THREE.MeshLambertMaterial({ vertexColors: true }),
    );
    result.name = name;
    result.receiveShadow = true;
    return result;
  }
}

function rand(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** True when a scenery item at p would clash with the road or a building pad. */
function blocked(p: Vec, clearance: number) {
  for (const s of SPACES) if (Math.hypot(p[0] - s.centre[0], p[1] - s.centre[1]) < 1.75 + clearance) return true;
  for (const pads of Object.values(BUILDING_PADS))
    for (const [x, z, w, d] of pads) if (Math.hypot(p[0] - x, p[1] - z) < Math.max(w, d) * 0.62 + clearance) return true;
  return false;
}
function scatter(poly: Vec[], count: number, seed: number, clearance: number): Vec[] {
  const xs = poly.map((p) => p[0]),
    zs = poly.map((p) => p[1]);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const r = rand(seed),
    out: Vec[] = [];
  for (let tries = 0; tries < count * 40 && out.length < count; tries++) {
    const p: Vec = [x0 + r() * (x1 - x0), z0 + r() * (z1 - z0)];
    if (!pointInPolygon(p, poly) || blocked(p, clearance)) continue;
    if (out.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < clearance * 2.2)) continue;
    out.push(p);
  }
  return out;
}

function palm(scene: Miniature, x: number, z: number, i: number) {
  const h = 0.62 + (i % 3) * 0.11;
  scene.add(new THREE.CylinderGeometry(0.04, 0.08, h, 7), 0xb98750, x, h / 2, z, 0, 0, 0.1);
  for (let j = 0; j < 7; j++) {
    const yaw = (j * TAU) / 7 + i * 1.65,
      r = 0.2 + 0.04 * (j % 3);
    scene.add(
      new THREE.SphereGeometry(1, 5, 4).scale(r * 1.22, 0.04, 0.1),
      [0x4f9a34, 0x3d8a3a, 0x86c23f][j % 3],
      x - h * 0.05 + Math.cos(yaw) * r,
      h - 0.018 * (j % 2),
      z - Math.sin(yaw) * r,
      0,
      yaw,
      -0.14 * (j % 3),
    );
  }
  scene.ball(0x8a5a2b, x - 0.035, h - 0.08, z + 0.05, 0.06, 0.07, 0.06);
}
function pine(scene: Miniature, x: number, z: number, i: number) {
  const h = 0.7 + (i % 4) * 0.12;
  scene.add(new THREE.CylinderGeometry(0.04, 0.06, h * 0.35, 6), 0x6b4a2b, x, h * 0.17, z);
  for (let k = 0; k < 3; k++)
    scene.add(new THREE.ConeGeometry(0.3 - k * 0.07, h * 0.42, 7), [0x2c6b35, 0x347a3c, 0x3f8a45][k], x, h * (0.38 + k * 0.2), z, 0, i);
}
function rock(scene: Miniature, x: number, z: number, i: number) {
  const s = 0.18 + (i % 4) * 0.06;
  scene.ball([0x8d938e, 0x9fa59f, 0x7b817c][i % 3], x, s * 0.35, z, s, s * 0.7, s * 0.85, i);
}

function scenery() {
  const scene = new Miniature();
  // Palms along the beach ring, wherever the shore is free.
  const shore = COAST.filter((_, k) => k % 4 === 0).map(([x, z]): Vec => {
    const k = 1 - 1.05 / Math.hypot(x, z);
    return [x * k, z * k];
  });
  shore.forEach((p, i) => {
    if (!blocked(p, 0.25) && !pointInPolygon(p, OUTER_ZONES.driftwood_inn) && !pointInPolygon(p, OUTER_ZONES.lighthouse))
      palm(scene, p[0], p[1], i);
  });
  scatter(INNER_ZONES.mango_grove, 7, 3, 0.45).forEach((p, i) => palm(scene, p[0], p[1], i + 3));
  scatter(OUTER_ZONES.driftwood_inn, 26, 5, 0.32).forEach((p, i) => pine(scene, p[0], p[1], i));
  scatter(OUTER_ZONES.lighthouse, 12, 7, 0.25).forEach((p, i) => rock(scene, p[0], p[1], i));
  scatter(INNER_ZONES.ember_lodge, 6, 9, 0.3).forEach((p, i) => rock(scene, p[0], p[1], i + 1));
  const trees = scene.mesh("Palms, pines and rocks");
  trees.castShadow = true;
  return trees;
}

// +X is the direction of travel for all the moving miniatures.
function sailboat(paint: number) {
  const boat = new Miniature();
  boat.ball(0xfaf5ea, 0, 0.06, 0, 0.36, 0.09, 0.14);
  boat.box(paint, 0, 0.1, 0, 0.5, 0.04, 0.2);
  boat.box(0x8a6a48, 0, 0.36, 0, 0.025, 0.56, 0.025);
  boat.add(new THREE.ConeGeometry(0.16, 0.5, 3).scale(1, 1, 0.12), 0xffffff, -0.06, 0.4, 0, 0, Math.PI / 2);
  boat.add(new THREE.ConeGeometry(0.09, 0.34, 3).scale(1, 1, 0.12), paint, 0.1, 0.32, 0, 0, Math.PI / 2);
  return boat.mesh("Sailing boat");
}
function ferry() {
  const boat = new Miniature();
  boat.box(0xf4f1ea, 0, 0.08, 0, 0.9, 0.12, 0.3);
  boat.box(0xd9372b, 0, 0.03, 0, 0.92, 0.05, 0.31);
  boat.box(0xffffff, -0.06, 0.2, 0, 0.5, 0.12, 0.24);
  boat.box(0x2b5d8a, -0.06, 0.205, 0, 0.51, 0.04, 0.245);
  boat.box(0xf2c230, -0.12, 0.31, 0, 0.1, 0.12, 0.1);
  return boat.mesh("Ferry");
}

function fish(color: number) {
  const body = new Miniature();
  body.ball(color, 0.01, 0, 0, 0.24, 0.07, 0.09);
  body.ball(0xffffff, 0.12, 0.03, 0.05, 0.02, 0.02, 0.02);
  body.ball(0xffffff, 0.12, 0.03, -0.05, 0.02, 0.02, 0.02);
  for (const side of [-1, 1]) body.ball(color, -0.03, 0.0, 0.08 * side, 0.1, 0.015, 0.04, 0.56 * side);
  const mesh = body.mesh("Fish");
  const fins = new Miniature();
  for (const side of [-1, 1]) fins.ball(color, -0.09, 0, 0.04 * side, 0.11, 0.02, 0.04, 0.44 * side);
  const tail = fins.mesh("Tail");
  tail.position.x = -0.18;
  mesh.add(tail);
  return { body: mesh, tail };
}

function route(points: Vec[]) {
  const path = new THREE.CatmullRomCurve3(
    points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    true,
    "centripetal",
  );
  path.arcLengthDivisions = 340;
  path.updateArcLengths();
  return path;
}
function ellipse(cx: number, cz: number, rx: number, rz: number, n = 12): Vec[] {
  return Array.from({ length: n }, (_, k): Vec => [cx + rx * Math.cos((k / n) * TAU), cz + rz * Math.sin((k / n) * TAU)]);
}

export function makeLivingBoard(map: THREE.Texture) {
  const root = new THREE.Group();
  root.name = "Living board";
  root.add(...track(map), scenery());

  const ferryLane = route(ellipse(4.2, 14.45, 6.5, 0.22, 16));
  const lagoonLoop = route(ellipse(-4.6, 0.6, 1.5, 3.6, 12));
  const fishLoop = route(ellipse(-4.3, 1.2, 2.2, 5.0, 14));
  const movers = [
    { mesh: ferry(), path: ferryLane, period: 46, height: 0.0, offset: 0 },
    { mesh: sailboat(0xe0532e), path: lagoonLoop, period: 34, height: 0.03, offset: 0.1 },
    { mesh: sailboat(0x2c86c9), path: lagoonLoop, period: 34, height: 0.03, offset: 0.6 },
  ];
  const fishes = [0xff7a2e, 0xffd13b, 0xff5a7a].map((colour, i) => {
    const { body, tail } = fish(colour);
    const scale = [1.0, 0.85, 0.9][i];
    body.scale.setScalar(scale);
    return { path: fishLoop, body, tail, scale };
  });
  const shadows = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x0e3a4a, transparent: true, opacity: 0.3, depthWrite: false }),
    movers.length + fishes.length,
  );
  shadows.name = "Contact shadows";
  shadows.frustumCulled = false;
  shadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const ripple = new THREE.RingGeometry(0.87, 1, 12, 1, -Math.PI * 0.47, Math.PI * 0.94);
  ripple.rotateX(-Math.PI / 2);
  const ripples = new THREE.InstancedMesh(
    ripple,
    new THREE.MeshBasicMaterial({ color: 0xe9ffff, transparent: true, opacity: 0.66, depthWrite: false, side: THREE.DoubleSide }),
    (movers.length + fishes.length) * 2,
  );
  ripples.name = "Wakes";
  ripples.frustumCulled = false;
  ripples.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(...movers.map((m) => m.mesh), ...fishes.map((f) => f.body), shadows, ripples);

  const aux = new THREE.Object3D(),
    tangent = new THREE.Vector3();
  const place = (mesh: THREE.Object3D, path: THREE.CatmullRomCurve3, t: number, height: number) => {
    path.getPointAt(t, mesh.position);
    mesh.position.y = height;
    path.getPointAt((t + 0.005) % 1, tangent).sub(mesh.position);
    mesh.rotation.y = Math.atan2(-tangent.z, tangent.x);
  };
  function shadow(mesh: THREE.Object3D, index: number, w: number, h: number) {
    aux.position.set(mesh.position.x + 0.036, 0.012, mesh.position.z - 0.026);
    aux.rotation.y = mesh.rotation.y;
    aux.scale.set(w, 1, h);
    aux.updateMatrix();
    shadows.setMatrixAt(index, aux.matrix);
  }
  function wake(mesh: THREE.Object3D, slot: number, scale: number, t: number) {
    for (let j = 0; j < 2; j++) {
      const phase = (t * 0.95 + slot * 0.2 + j * 0.5) % 1;
      const offset = (0.14 + phase * 0.406) * scale;
      aux.position.set(mesh.position.x - offset * Math.cos(mesh.rotation.y), 0.028, mesh.position.z + offset * Math.sin(mesh.rotation.y));
      aux.rotation.y = mesh.rotation.y + Math.PI;
      const r = scale * Math.sin(Math.PI * phase) * 0.236;
      aux.scale.set(r * 0.51, 1, r);
      aux.updateMatrix();
      ripples.setMatrixAt(slot * 2 + j, aux.matrix);
    }
  }
  function animate(t: number) {
    movers.forEach((m, i) => {
      place(m.mesh, m.path, (t / m.period + m.offset) % 1, m.height);
      shadow(m.mesh, i, 0.46, 0.18);
      wake(m.mesh, i, 1.6, t);
    });
    fishes.forEach(({ body, tail, path, scale }, i) => {
      place(body, path, (t / 24 + i * 0.33) % 1, 0.06 + 0.013 * Math.sin(3 * t + i));
      const beat = Math.sin(t * 8 + i);
      body.rotation.y += beat * 0.083;
      tail.rotation.y = -beat * 0.49;
      shadow(body, i + movers.length, 0.3 * scale, 0.09 * scale);
      wake(body, i + movers.length, scale, t);
    });
    shadows.instanceMatrix.needsUpdate = ripples.instanceMatrix.needsUpdate = true;
  }
  animate(0);
  return { root, animate };
}
