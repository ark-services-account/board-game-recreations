import * as THREE from 'three';
import { SITES } from './shared.ts';

/**
 * Toy-like 3D pieces for the board. Every site is laid out on a nominal 3.2 × 2.6 parcel and scaled to fit the real one.
 * Local axes: x runs along the road, −z faces the road, +z points away from it, y is up from the board surface.
 */
export type SiteModel = { root: THREE.Group; stages: THREE.Object3D[]; facility: THREE.Object3D; animate(timeMs: number): void };

// ---------- Shared geometry and material caches ----------
const shared = new Set<THREE.BufferGeometry | THREE.Material>();
const geoCache = new Map<string, THREE.BufferGeometry>();
const matCache = new Map<string, THREE.MeshStandardMaterial>();

function geo<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  let found = geoCache.get(key);
  if (!found) {
    found = make();
    geoCache.set(key, found);
    shared.add(found);
  }
  return found as T;
}
const box = (w: number, h: number, d: number) => geo(`box${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const cyl = (rt: number, rb: number, h: number, seg = 12, open = false) =>
  geo(`cyl${rt},${rb},${h},${seg},${open}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open));
const cone = (r: number, h: number, seg = 12) => geo(`cone${r},${h},${seg}`, () => new THREE.ConeGeometry(r, h, seg));
const ball = (r: number, detail = 0) => geo(`ico${r},${detail}`, () => new THREE.IcosahedronGeometry(r, detail));
const sphere = (r: number) => geo(`sph${r}`, () => new THREE.SphereGeometry(r, 10, 8));
const dome = (r: number, seg = 14) => geo(`dome${r},${seg}`, () => new THREE.SphereGeometry(r, seg, 6, 0, Math.PI * 2, 0, Math.PI / 2));
/** A triangular prism roof: ridge along x, `w` long, `d` deep, `h` high, base at y = 0. */
const roof = (w: number, d: number, h: number) => geo(`roof${w},${d},${h}`, () => {
  const shape = new THREE.Shape();
  shape.moveTo(-d / 2, 0);
  shape.lineTo(d / 2, 0);
  shape.lineTo(0, h);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false });
  g.translate(0, 0, -w / 2);
  g.rotateY(Math.PI / 2);
  return g;
});

type MatOptions = { emissive?: string; intensity?: number; rough?: number; opacity?: number; side?: THREE.Side };
function mat(colour: string, options: MatOptions = {}) {
  const key = colour + JSON.stringify(options);
  let found = matCache.get(key);
  if (!found) {
    found = makeMat(colour, options);
    matCache.set(key, found);
    shared.add(found);
  }
  return found;
}
function makeMat(colour: string, options: MatOptions = {}) {
  return new THREE.MeshStandardMaterial({
    color: colour, roughness: options.rough ?? 0.42, metalness: 0,
    ...(options.emissive ? { emissive: options.emissive, emissiveIntensity: options.intensity ?? 1 } : {}),
    ...(options.opacity !== undefined ? { transparent: true, opacity: options.opacity } : {}),
    ...(options.side !== undefined ? { side: options.side } : {}),
  });
}

function add(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, ry = 0) {
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
function group(parent: THREE.Object3D, x = 0, y = 0, z = 0, ry = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  parent.add(g);
  return g;
}
/** A box sitting on y (its base at y). */
const block = (parent: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, ry = 0) =>
  add(parent, box(w, h, d), m, x, y + h / 2, z, ry);
/** A plank or rope stretched between two points at the same height. */
function span(parent: THREE.Object3D, ax: number, az: number, bx: number, bz: number, y: number, width: number, thick: number, m: THREE.Material) {
  const length = Math.hypot(bx - ax, bz - az);
  return add(parent, box(length, thick, width), m, (ax + bx) / 2, y, (az + bz) / 2, -Math.atan2(bz - az, bx - ax));
}

// ---------- Palette ----------
const C = {
  white: '#f6f2ea', cream: '#efe3c4', red: '#d6372b', darkRed: '#9e2a22', brick: '#b5523b', slate: '#4b5566',
  wood: '#a86b3c', darkWood: '#6e4325', trunk: '#7a4b2a', leaf: '#3f9a4a', leafDark: '#2c7a3c', grey: '#9aa0aa',
  darkGrey: '#5e636d', stone: '#c3c6cc', water: '#3d8fd1', black: '#262a30', gold: '#e8b923', yellow: '#f2cf3a',
  glass: '#9fd8f0', navy: '#22325c', lava: '#ff6a1a', teal: '#3fd6c8',
};

const NOMINAL_W = 3.2;
const NOMINAL_D = 2.6;

function plate(root: THREE.Group, w: number, d: number, colour: string) {
  const tint = '#' + new THREE.Color(colour).lerp(new THREE.Color('#ffffff'), 0.72).getHexString();
  const ground = new THREE.Mesh(box(w, 0.02, d), mat(tint, { rough: 0.8 }));
  ground.position.y = 0.01;
  ground.receiveShadow = true;
  root.add(ground);
}

function hidden(parent: THREE.Object3D) {
  const g = group(parent);
  g.visible = false;
  return g;
}

// ---------- Small shared pieces ----------
function house(parent: THREE.Object3D, w: number, h: number, d: number, wall: string, roofColour: string, x: number, z: number, ry = 0) {
  const g = group(parent, x, 0, z, ry);
  block(g, w, h, d, mat(wall), 0, 0, 0);
  add(g, roof(w + 0.08, d + 0.1, h * 0.6), mat(roofColour), 0, h, 0);
  block(g, 0.12, 0.2, 0.02, mat(C.darkWood), 0, 0, -d / 2 - 0.005);
  for (const side of [-1, 1]) block(g, 0.1, 0.1, 0.02, mat(C.glass, { emissive: '#6a8fa0', intensity: 0.3 }), side * w * 0.3, h * 0.45, -d / 2 - 0.005);
  return g;
}

function tree(parent: THREE.Object3D, x: number, z: number, scale = 1, kind: 'pine' | 'round' | 'palm' = 'round') {
  const g = buildTree(kind, scale);
  g.position.set(x, 0, z);
  parent.add(g);
  return g;
}

function lantern(parent: THREE.Object3D, x: number, z: number, h = 0.35) {
  add(parent, cyl(0.015, 0.015, h, 5), mat(C.black), x, h / 2, z);
  add(parent, sphere(0.04), mat('#fff2b0', { emissive: '#ffcf4a', intensity: 1.4 }), x, h + 0.03, z);
}

function flag(parent: THREE.Object3D, x: number, y: number, z: number, colour: string, h = 0.25) {
  add(parent, cyl(0.012, 0.012, h, 5), mat(C.black), x, y + h / 2, z);
  add(parent, geo('pennant', () => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(0.14, -0.04);
    s.lineTo(0, -0.09);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: false });
  }), mat(colour), x, y + h, z);
}

// ---------- Sites ----------
type Built = { stages: THREE.Object3D[]; facility: THREE.Object3D; animate(t: number): void };

function lighthouse(c: THREE.Group): Built {
  const stage = hidden(c);
  // Rocky base and the striped tower.
  add(stage, cyl(0.42, 0.48, 0.12, 10), mat(C.darkGrey), 0.75, 0.06, 0.3);
  const bands = [0.3, 0.28, 0.26, 0.24];
  bands.forEach((r, i) => add(stage, cyl(r - 0.02, r, 0.3, 14), mat(i % 2 ? C.white : C.red), 0.75, 0.12 + 0.15 + i * 0.3, 0.3));
  add(stage, cyl(0.3, 0.3, 0.05, 14), mat(C.black), 0.75, 1.36, 0.3);
  add(stage, cyl(0.16, 0.16, 0.26, 10), mat('#fff6c8', { emissive: '#ffd84d', intensity: 1.1, opacity: 0.85 }), 0.75, 1.52, 0.3);
  add(stage, cone(0.22, 0.24, 12), mat(C.red), 0.75, 1.77, 0.3);
  const beam = group(stage, 0.75, 1.52, 0.3);
  for (const side of [-1, 1]) {
    add(beam, box(0.5, 0.05, 0.05), mat('#fff4b8', { emissive: '#ffe680', intensity: 1, opacity: 0.45 }), side * 0.3, 0, 0);
  }
  // The inn.
  const inn = house(stage, 1.05, 0.5, 0.62, C.cream, C.slate, -0.6, -0.3);
  block(inn, 0.1, 0.25, 0.1, mat(C.brick), 0.3, 0.6, 0.1);
  block(stage, 0.6, 0.05, 0.3, mat(C.wood), -0.6, 0, -0.75);
  // Facility: a strip of harbour water, a pier and a rowing boat.
  const facility = hidden(c);
  block(facility, 2.9, 0.02, 0.5, mat(C.water, { rough: 0.2 }), 0, 0, 0.88);
  block(facility, 0.32, 0.04, 0.85, mat(C.wood), -0.75, 0.12, 0.62);
  for (const z of [0.3, 0.62, 0.95]) for (const x of [-0.88, -0.62]) add(facility, cyl(0.025, 0.025, 0.14, 5), mat(C.darkWood), x, 0.07, z);
  lantern(facility, -0.62, 0.95, 0.3);
  const boat = group(facility, -0.25, 0.03, 0.9, 0.3);
  block(boat, 0.42, 0.08, 0.18, mat(C.red), 0, 0, 0);
  block(boat, 0.32, 0.03, 0.12, mat(C.white), 0, 0.08, 0);
  return { stages: [stage], facility, animate(t) { beam.rotation.y = t / 900; } };
}

function riverboat(c: THREE.Group): Built {
  const pond = add(c, cyl(1, 1, 0.025, 24), mat(C.water, { rough: 0.2 }), 0, 0.012, 0.12);
  pond.scale.set(1.38, 1, 0.95);
  pond.castShadow = false;
  const boat = group(c, 0, 0.025, 0.2);
  const hull = hidden(boat);
  add(hull, geo('hull', () => {
    const s = new THREE.Shape();
    s.moveTo(-0.95, -0.3);
    s.lineTo(0.65, -0.3);
    s.lineTo(1.0, 0);
    s.lineTo(0.65, 0.3);
    s.lineTo(-0.95, 0.3);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    return g;
  }), mat(C.white), 0, 0, 0);
  block(hull, 1.62, 0.04, 0.62, mat(C.red), -0.15, 0.04, 0);
  block(hull, 1.3, 0.28, 0.5, mat(C.cream), -0.1, 0.2, 0);
  block(hull, 1.2, 0.08, 0.52, mat('#2b4f7a', { emissive: '#183454', intensity: 0.4 }), -0.1, 0.3, 0);
  const upper = hidden(boat);
  block(upper, 1.45, 0.04, 0.6, mat(C.wood), -0.1, 0.48, 0);
  block(upper, 1.0, 0.24, 0.42, mat(C.white), -0.2, 0.52, 0);
  block(upper, 0.95, 0.06, 0.44, mat('#2b4f7a', { emissive: '#183454', intensity: 0.4 }), -0.2, 0.62, 0);
  block(upper, 0.3, 0.22, 0.3, mat(C.cream), 0.42, 0.52, 0);
  block(upper, 0.36, 0.04, 0.36, mat(C.red), 0.42, 0.74, 0);
  for (const z of [-0.29, 0.29]) block(upper, 1.4, 0.06, 0.02, mat(C.white), -0.1, 0.52, z);
  const wheel = hidden(boat);
  const spin = group(wheel, -1.08, 0.28, 0);
  add(spin, geo('paddleWheel', () => new THREE.CylinderGeometry(0.27, 0.27, 0.48, 14, 1, true).rotateX(Math.PI / 2)),
    mat(C.red, { side: THREE.DoubleSide }), 0, 0, 0);
  for (let k = 0; k < 6; k++) {
    const paddle = add(spin, box(0.04, 0.5, 0.46), mat(C.darkWood), 0, 0, 0);
    paddle.rotation.z = (k * Math.PI) / 6;
  }
  for (const x of [-0.25, 0.08]) {
    add(wheel, cyl(0.07, 0.08, 0.55, 10), mat(C.black), x, 0.78 + 0.27, 0);
    add(wheel, cyl(0.082, 0.082, 0.07, 10), mat(C.red), x, 1.2, 0);
  }
  const facility = hidden(c);
  block(facility, 0.3, 0.04, 0.6, mat(C.wood), 0.85, 0.04, -0.82);
  for (const z of [-1.05, -0.6]) for (const x of [0.72, 0.98]) add(facility, cyl(0.025, 0.025, 0.08, 5), mat(C.darkWood), x, 0.04, z);
  lantern(facility, 0.72, -1.05);
  lantern(facility, 0.98, -0.6);
  lantern(facility, 0.72, -0.6, 0.3);
  return { stages: [hull, upper, wheel], facility, animate(t) { spin.rotation.z = -t / 700; } };
}

function treehouse(parent: THREE.Object3D, x: number, z: number, scale: number, roofColour: string) {
  const g = group(parent, x, 0, z);
  g.scale.setScalar(scale);
  add(g, cyl(0.09, 0.14, 1.15, 8), mat(C.trunk), 0, 0.575, 0);
  for (const [dx, dy, dz, r] of [[0, 1.45, 0, 0.42], [0.25, 1.3, 0.12, 0.3], [-0.24, 1.32, -0.1, 0.32], [0.05, 1.68, 0.05, 0.3]] as const) {
    add(g, ball(r), mat(dy > 1.4 ? C.leaf : C.leafDark), dx, dy, dz);
  }
  add(g, cyl(0.36, 0.36, 0.05, 10), mat(C.darkWood), 0, 0.55, 0);
  block(g, 0.42, 0.32, 0.38, mat(C.wood), 0, 0.575, 0);
  add(g, roof(0.48, 0.46, 0.18), mat(roofColour), 0, 0.895, 0);
  block(g, 0.1, 0.16, 0.02, mat(C.darkWood), 0, 0.575, -0.2);
  // Ladder down to the ground.
  for (const side of [-1, 1]) add(g, cyl(0.012, 0.012, 0.55, 4), mat(C.darkWood), side * 0.06, 0.275, -0.36);
  for (let k = 1; k < 5; k++) block(g, 0.13, 0.015, 0.015, mat(C.darkWood), 0, k * 0.11, -0.36);
  return g;
}

function treetop(c: THREE.Group): Built {
  const spots = [[0, 0.3, 1.15], [-0.95, -0.2, 0.95], [0.95, -0.15, 0.95]] as const;
  const stages = spots.map(([x, z, s], i) => {
    const stage = hidden(c);
    treehouse(stage, x, z, s, i === 0 ? '#c0472d' : '#2f6b8f');
    return stage;
  });
  const facility = hidden(c);
  const rope = mat('#d9c08a');
  for (const [a, b] of [[0, 1], [0, 2]] as const) {
    const [ax, az, as] = spots[a];
    const [bx, bz, bs] = spots[b];
    const y = 0.6 * Math.min(as, bs);
    span(facility, ax, az, bx, bz, y, 0.12, 0.025, mat(C.wood));
    for (const off of [-0.07, 0.07]) {
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz);
      const nx = -dz / len * off;
      const nz = dx / len * off;
      span(facility, ax + nx, az + nz, bx + nx, bz + nz, y + 0.12, 0.012, 0.012, rope);
    }
  }
  // A lookout platform with a rope swing at the back.
  add(facility, cyl(0.025, 0.025, 0.8, 5), mat(C.darkWood), 1.15, 0.4, 0.8);
  add(facility, cyl(0.025, 0.025, 0.8, 5), mat(C.darkWood), 0.75, 0.4, 0.8);
  block(facility, 0.48, 0.03, 0.03, mat(C.darkWood), 0.95, 0.8, 0.8);
  add(facility, cyl(0.006, 0.006, 0.5, 4), rope, 0.95, 0.55, 0.8);
  block(facility, 0.14, 0.02, 0.06, mat(C.wood), 0.95, 0.3, 0.8);
  return { stages, facility, animate() { /* still life */ } };
}

function windmill(c: THREE.Group): Built {
  const farm = hidden(c);
  const h = house(farm, 0.9, 0.48, 0.6, C.white, C.red, -0.82, -0.25);
  block(h, 0.1, 0.25, 0.1, mat(C.brick), -0.25, 0.55, 0.12);
  block(farm, 0.5, 0.05, 0.25, mat(C.wood), -0.82, 0, -0.67);
  const barn = hidden(c);
  const b = house(barn, 0.8, 0.52, 0.6, C.red, C.darkGrey, -0.05, 0.5);
  for (const sign of [-1, 1]) {
    const brace = add(b, box(0.32, 0.03, 0.01), mat(C.white), 0, 0.17, -0.31);
    brace.rotation.z = sign * 0.85;
  }
  block(barn, 0.25, 0.25, 0.25, mat(C.yellow), 0.55, 0, 0.55, 0.3);
  const mill = hidden(c);
  add(mill, cyl(0.18, 0.3, 1.2, 8), mat(C.cream), 0.85, 0.6, 0.0);
  add(mill, cone(0.24, 0.28, 8), mat(C.darkGrey), 0.85, 1.34, 0.0);
  block(mill, 0.12, 0.22, 0.02, mat(C.darkWood), 0.85, 0, -0.29);
  const sails = group(mill, 0.85, 1.12, -0.26);
  add(sails, sphere(0.05), mat(C.darkGrey), 0, 0, 0);
  for (let k = 0; k < 4; k++) {
    const arm = group(sails);
    arm.rotation.z = (k * Math.PI) / 2;
    block(arm, 0.035, 0.52, 0.02, mat(C.darkWood), 0, 0.02, 0);
    block(arm, 0.11, 0.42, 0.012, mat(C.white), 0.065, 0.1, -0.012);
  }
  const facility = hidden(c);
  const hedge = mat(C.leafDark);
  block(facility, 1.0, 0.1, 0.06, hedge, -0.92, 0, 0.3);
  block(facility, 1.0, 0.1, 0.06, hedge, -0.92, 0, 1.08);
  block(facility, 0.06, 0.1, 0.78, hedge, -1.4, 0, 0.69);
  block(facility, 0.06, 0.1, 0.5, hedge, -0.62, 0, 0.62);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const x = -1.27 + col * 0.21;
      const z = 0.45 + row * 0.24;
      add(facility, cyl(0.012, 0.012, 0.3, 4), mat(C.leaf), x, 0.15, z);
      const head = add(facility, cyl(0.06, 0.06, 0.025, 8), mat(C.yellow), x, 0.3, z - 0.02);
      head.rotation.x = -1.1;
    }
  }
  return { stages: [farm, barn, mill], facility, animate(t) { sails.rotation.z = -t / 600; } };
}

function volcano(c: THREE.Group, glow: THREE.MeshStandardMaterial, steam: THREE.Mesh[]): Built {
  const lodge = hidden(c);
  block(lodge, 0.9, 0.55, 0.6, mat('#3a3532'), -0.8, 0, -0.35);
  block(lodge, 0.98, 0.05, 0.68, mat('#6b625b'), -0.8, 0.55, -0.35);
  for (const x of [-1.05, -0.8, -0.55]) block(lodge, 0.12, 0.14, 0.02, mat('#ffb067', { emissive: C.lava, intensity: 0.9 }), x, 0.25, -0.66);
  const bath = hidden(c);
  block(bath, 0.8, 0.34, 0.5, mat('#5b4a3f'), 0.25, 0, -0.45);
  block(bath, 0.95, 0.05, 0.62, mat(C.wood), 0.25, 0.34, -0.45);
  block(bath, 0.4, 0.1, 0.3, mat(C.wood), 0.25, 0.39, -0.45);
  block(bath, 0.16, 0.2, 0.02, mat(C.darkWood), 0.25, 0, -0.71);
  const pavilion = hidden(c);
  block(pavilion, 0.55, 0.04, 0.55, mat(C.stone), 0.95, 0, 0.1);
  for (const dx of [-0.22, 0.22]) for (const dz of [-0.22, 0.22]) add(pavilion, cyl(0.025, 0.025, 0.42, 5), mat(C.darkWood), 0.95 + dx, 0.25, 0.1 + dz);
  const top = add(pavilion, cone(0.42, 0.28, 4), mat('#b5552f'), 0.95, 0.6, 0.1);
  top.rotation.y = Math.PI / 4;
  add(pavilion, cyl(0.16, 0.16, 0.05, 10), mat(C.teal, { emissive: '#1a8a80', intensity: 0.4 }), 0.95, 0.06, 0.1);
  const cone3 = hidden(c);
  add(cone3, cyl(0.24, 0.6, 1.1, 10), mat('#5a3a2a'), -0.2, 0.55, 0.5);
  add(cone3, cyl(0.2, 0.2, 0.02, 10), glow, -0.2, 1.105, 0.5);
  for (const a of [0.4, 1.9, 3.3]) {
    const streak = add(cone3, box(0.06, 0.7, 0.02), glow, -0.2 + Math.sin(a) * 0.42, 0.65, 0.5 - Math.cos(a) * 0.42, -a);
    streak.rotation.x = Math.cos(a) * 0.33;
    streak.rotation.z = Math.sin(a) * 0.33;
  }
  for (const a of [2.6, 3.7]) block(cone3, 0.14, 0.18, 0.04, mat('#ffcf9a', { emissive: C.lava, intensity: 0.6 }), -0.2 + Math.sin(a) * 0.58, 0, 0.5 - Math.cos(a) * 0.58, -a);
  const facility = hidden(c);
  for (const [x, z, r] of [[0.72, 0.78, 0.26], [1.17, 0.72, 0.16], [1.15, -0.6, 0.18]] as const) {
    add(facility, cyl(r + 0.05, r + 0.06, 0.06, 14), mat(C.stone), x, 0.03, z);
    add(facility, cyl(r, r, 0.065, 14), mat(C.teal, { emissive: '#1fa79b', intensity: 0.5, rough: 0.15 }), x, 0.035, z);
    for (let k = 0; k < 2; k++) {
      const puff = add(facility, sphere(0.07), new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, roughness: 1 }), x, 0.1, z);
      puff.castShadow = false;
      puff.userData.base = { x, z, phase: k * 0.5 + x };
      steam.push(puff);
    }
  }
  return {
    stages: [lodge, bath, pavilion, cone3], facility,
    animate(t) {
      glow.emissiveIntensity = 1.2 + Math.sin(t / 260) * 0.25 + Math.sin(t / 97) * 0.1;
      for (const puff of steam) {
        const { x, z, phase } = puff.userData.base as { x: number; z: number; phase: number };
        const u = ((t / 2400) + phase) % 1;
        puff.position.set(x + Math.sin(u * 6 + phase) * 0.04, 0.1 + u * 0.55, z);
        puff.scale.setScalar(0.6 + u * 1.2);
        (puff.material as THREE.MeshStandardMaterial).opacity = 0.55 * (1 - u);
      }
    },
  };
}

function tower(parent: THREE.Object3D, x: number, z: number, h: number, r: number, roofColour: string) {
  add(parent, cyl(r, r * 1.08, h, 12), mat(C.grey), x, h / 2, z);
  add(parent, cone(r * 1.25, r * 1.8, 12), mat(roofColour), x, h + r * 0.9, z);
  block(parent, 0.06, 0.12, 0.02, mat(C.black), x, h * 0.6, z - r - 0.005);
  flag(parent, x, h + r * 1.8, z, '#e2453c', 0.18);
}

function castle(c: THREE.Group): Built {
  const keep = hidden(c);
  const stone = mat(C.grey);
  block(keep, 0.8, 0.9, 0.8, stone, 0, 0, 0.25);
  for (let k = 0; k < 4; k++) {
    const offset = -0.3 + k * 0.2;
    block(keep, 0.1, 0.1, 0.1, stone, offset, 0.9, -0.1);
    block(keep, 0.1, 0.1, 0.1, stone, offset, 0.9, 0.6);
    block(keep, 0.1, 0.1, 0.1, stone, -0.35, 0.9, 0.25 - 0.3 + k * 0.2);
    block(keep, 0.1, 0.1, 0.1, stone, 0.35, 0.9, 0.25 - 0.3 + k * 0.2);
  }
  block(keep, 0.2, 0.3, 0.02, mat(C.darkWood), 0, 0, -0.16);
  for (const x of [-0.2, 0.2]) block(keep, 0.08, 0.14, 0.02, mat(C.black), x, 0.55, -0.16);
  flag(keep, 0, 1.0, 0.25, '#3d5a99', 0.3);
  const east = hidden(c);
  tower(east, 0.88, 0.35, 1.1, 0.24, '#3d5a99');
  const west = hidden(c);
  tower(west, -0.88, 0.35, 1.1, 0.24, '#3d5a99');
  const gate = hidden(c);
  for (const x of [-0.25, 0.25]) {
    add(gate, cyl(0.13, 0.14, 0.7, 10), stone, x, 0.35, -0.5);
    add(gate, cone(0.16, 0.22, 10), mat('#3d5a99'), x, 0.81, -0.5);
  }
  block(gate, 0.38, 0.55, 0.22, stone, 0, 0, -0.5);
  block(gate, 0.2, 0.32, 0.02, mat(C.darkWood), 0, 0, -0.615);
  for (const side of [-1, 1]) {
    block(gate, 0.48, 0.42, 0.14, stone, side * 0.62, 0, -0.45);
    span(gate, side * 0.88, -0.45, side * 0.88, 0.2, 0.21, 0.14, 0.42, stone);
    for (let k = 0; k < 3; k++) block(gate, 0.08, 0.08, 0.14, stone, side * (0.45 + k * 0.16), 0.42, -0.45);
  }
  const facility = hidden(c);
  const water = mat(C.water, { rough: 0.2 });
  block(facility, 2.6, 0.02, 0.2, water, 0, 0, -0.82);
  for (const side of [-1, 1]) block(facility, 0.2, 0.02, 1.85, water, side * 1.25, 0, 0.0);
  block(facility, 0.34, 0.05, 0.3, mat(C.wood), 0, 0.02, -0.82);
  for (const [x, z] of [[-0.75, 0.85], [0.75, 0.85], [-0.45, 0.95], [0.45, 0.95]] as const) {
    block(facility, 0.22, 0.14, 0.22, mat(C.leafDark), x, 0, z);
    add(facility, sphere(0.05), mat('#e2457a'), x, 0.17, z);
  }
  return { stages: [keep, east, west, gate], facility, animate() { /* still life */ } };
}

function neon(c: THREE.Group, pink: THREE.MeshStandardMaterial, cyan: THREE.MeshStandardMaterial): Built {
  const body = mat('#2c2638');
  const stages: THREE.Object3D[] = [];
  const LEVEL = 0.4;
  for (let i = 0; i < 4; i++) {
    const stage = hidden(c);
    const w = 1.4 - i * 0.1;
    const dx = i % 2 ? 0.06 : -0.06;
    const y = i * LEVEL;
    block(stage, w, LEVEL - 0.02, 0.9, body, 0.1 + dx, y, 0.15);
    const strip = i % 2 ? cyan : pink;
    block(stage, w + 0.02, 0.03, 0.03, strip, 0.1 + dx, y + LEVEL - 0.05, -0.31);
    for (const side of [-1, 1]) block(stage, 0.03, LEVEL - 0.02, 0.03, strip, 0.1 + dx + side * (w / 2), y, -0.31);
    for (let k = 0; k < 3; k++) {
      const pod = add(stage, cyl(0.09, 0.09, 0.04, 12), k % 2 ? pink : cyan, 0.1 + dx + (k - 1) * w * 0.3, y + 0.2, -0.31);
      pod.rotation.x = Math.PI / 2;
    }
    if (i === 0) block(stage, 0.3, 0.3, 0.02, mat(C.glass, { emissive: '#40c8ff', intensity: 0.6 }), 0.1 + dx, 0, -0.305);
    stages.push(stage);
  }
  const lounge = hidden(c);
  const y5 = 4 * LEVEL;
  block(lounge, 0.95, 0.4, 0.7, mat('#9fd8f0', { emissive: '#3a9ad0', intensity: 0.5, opacity: 0.75 }), 0.1, y5, 0.15);
  block(lounge, 1.05, 0.05, 0.8, body, 0.1, y5 + 0.4, 0.15);
  block(lounge, 1.06, 0.03, 0.03, pink, 0.1, y5 + 0.4, -0.25);
  stages.push(lounge);
  const facility = hidden(c);
  const yTop = y5 + 0.45;
  add(facility, dome(0.3), mat('#c04bd8', { emissive: '#8a1fa8', intensity: 0.6 }), 0.1, yTop, 0.15);
  const ring = add(facility, geo('neonRing', () => new THREE.TorusGeometry(0.3, 0.025, 6, 20)), cyan, 0.1, yTop + 0.02, 0.15);
  ring.rotation.x = Math.PI / 2;
  add(facility, cyl(0.012, 0.012, 0.22, 4), mat(C.black), 0.1, yTop + 0.38, 0.15);
  add(facility, sphere(0.04), pink, 0.1, yTop + 0.51, 0.15);
  return {
    stages, facility,
    animate(t) {
      pink.emissiveIntensity = 1.3 + Math.sin(t / 380) * 0.5;
      cyan.emissiveIntensity = 1.3 + Math.cos(t / 450) * 0.5;
    },
  };
}

function observatory(c: THREE.Group): Built {
  const white = mat('#eef1f6');
  const domeMat = mat('#d9dee8', { rough: 0.3 });
  const main = hidden(c);
  add(main, cyl(0.45, 0.47, 0.45, 18), white, 0, 0.225, 0.25);
  add(main, dome(0.45, 18), domeMat, 0, 0.45, 0.25);
  const slit = add(main, box(0.1, 0.02, 0.5), mat(C.navy), 0, 0.74, 0.12);
  slit.rotation.x = 0.55;
  block(main, 0.18, 0.28, 0.06, mat(C.navy), 0, 0, -0.22);
  const twins = hidden(c);
  for (const x of [-0.86, 0.86]) {
    add(twins, cyl(0.27, 0.28, 0.3, 14), white, x, 0.15, 0.42);
    add(twins, dome(0.27, 14), domeMat, x, 0.3, 0.42);
    block(twins, 0.07, 0.02, 0.28, mat(C.navy), x, 0.5, 0.36);
  }
  const hall = hidden(c);
  block(hall, 2.0, 0.34, 0.32, white, 0, 0, 0.95);
  block(hall, 2.04, 0.05, 0.36, mat('#b7bfcc'), 0, 0.34, 0.95);
  block(hall, 1.6, 0.02, 0.06, mat(C.navy), 0, 0.39, 0.95);
  for (let k = 0; k < 4; k++) block(hall, 0.1, 0.12, 0.02, mat(C.glass, { emissive: '#4a7cd0', intensity: 0.4 }), -0.6 + k * 0.4, 0.13, 0.785);
  const suites = hidden(c);
  for (const x of [-1.15, -0.72, -0.29, 0.14]) {
    add(suites, cyl(0.16, 0.17, 0.2, 12), white, x, 0.1, -0.68);
    add(suites, dome(0.16, 12), mat(C.glass, { emissive: '#3a62b0', intensity: 0.35, opacity: 0.7, rough: 0.1 }), x, 0.2, -0.68);
  }
  const great = hidden(c);
  const mount = group(great, 0, 0.88, 0.25);
  add(mount, cyl(0.1, 0.14, 0.18, 10), mat(C.darkGrey), 0, 0.09, 0);
  const tube = group(mount, 0, 0.2, 0);
  tube.rotation.x = 0.6;
  add(tube, cyl(0.11, 0.13, 1.35, 14), white, 0, 0.62, 0);
  for (const y of [0.2, 0.85]) add(tube, cyl(0.135, 0.135, 0.06, 14), mat(C.gold), 0, y, 0);
  add(tube, cyl(0.1, 0.1, 0.02, 14), mat('#1b2440', { emissive: '#2c4a90', intensity: 0.6 }), 0, 1.3, 0);
  const facility = hidden(c);
  add(facility, cyl(0.38, 0.4, 0.14, 18), white, 0.95, 0.07, -0.55);
  add(facility, dome(0.38, 18), mat(C.navy, { rough: 0.3 }), 0.95, 0.14, -0.55);
  const star = mat('#fff3b0', { emissive: '#ffe066', intensity: 1.2 });
  for (let k = 0; k < 9; k++) {
    const a = k * 2.4;
    const up = 0.35 + (k % 3) * 0.35;
    const r = 0.385 * Math.cos(up);
    add(facility, sphere(0.018), star, 0.95 + Math.cos(a) * r, 0.14 + 0.385 * Math.sin(up), -0.55 + Math.sin(a) * r);
  }
  return { stages: [main, twins, hall, suites, great], facility, animate() { /* still life */ } };
}

export function buildSite(id: string, w: number, d: number): SiteModel {
  const def = SITES.find(site => site.id === id);
  if (!def) throw new Error('Unknown site ' + id);
  const root = new THREE.Group();
  root.name = id;
  plate(root, w, d, def.colour);
  const k = THREE.MathUtils.clamp(Math.min(w / NOMINAL_W, d / NOMINAL_D), 0.6, 1.1);
  const content = group(root, 0, 0.02, 0);
  content.scale.setScalar(k);
  let built: Built;
  switch (id) {
    case 'lighthouse': built = lighthouse(content); break;
    case 'riverboat': built = riverboat(content); break;
    case 'treetop': built = treetop(content); break;
    case 'windmill': built = windmill(content); break;
    case 'volcano':
      built = volcano(content, makeMat('#ff8a3a', { emissive: C.lava, intensity: 1.3 }), []);
      break;
    case 'castle': built = castle(content); break;
    case 'neon':
      built = neon(content, makeMat('#ff5fc8', { emissive: '#ff2fb0', intensity: 1.4 }), makeMat('#5ff3ff', { emissive: '#1fd8ff', intensity: 1.4 }));
      break;
    default: built = observatory(content); break;
  }
  if (built.stages.length !== def.stages.length) throw new Error(id + ' has ' + built.stages.length + ' stages, expected ' + def.stages.length);
  return { root, stages: built.stages, facility: built.facility, animate: built.animate };
}

// ---------- Landmarks ----------
export function buildLandmark(kind: 'hangar' | 'tower', w: number, d: number): THREE.Group {
  const root = new THREE.Group();
  root.name = kind;
  const apron = new THREE.Mesh(box(w, 0.02, d), mat('#cfd3d8', { rough: 0.85 }));
  apron.position.y = 0.01;
  apron.receiveShadow = true;
  root.add(apron);
  const k = THREE.MathUtils.clamp(Math.min(w / NOMINAL_W, d / NOMINAL_D), 0.55, 1.1);
  const c = group(root, 0, 0.02, 0);
  c.scale.setScalar(k);
  if (kind === 'hangar') {
    const r = 0.8;
    const len = 1.7;
    const shell = add(c, geo('hangarRoof', () => new THREE.CylinderGeometry(r, r, len, 18, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2)),
      mat('#c9ced6', { side: THREE.DoubleSide, rough: 0.35 }), -0.45, 0, 0.25);
    shell.castShadow = true;
    add(c, geo('hangarBack', () => new THREE.CircleGeometry(r, 18, 0, Math.PI)), mat('#c8432f', { side: THREE.DoubleSide }), -0.45, 0, 0.25 + len / 2);
    for (let k2 = -2; k2 <= 2; k2++) {
      const rib = add(c, geo('hangarRib', () => new THREE.TorusGeometry(r + 0.01, 0.02, 4, 18, Math.PI)), mat('#8c939e'), -0.45, 0, 0.25 + k2 * 0.4);
      rib.castShadow = false;
    }
    block(c, 1.62, 0.06, 0.02, mat('#d6372b'), -0.45, 0.62, 0.25 - len / 2);
    // A little propeller plane parked on the apron.
    const plane = group(c, 0.95, 0.12, -0.35, -0.5);
    const body = add(plane, cyl(0.08, 0.06, 0.7, 10), mat('#f2f0ea'), 0, 0, 0);
    body.rotation.z = Math.PI / 2;
    const nose = add(plane, cone(0.08, 0.14, 10), mat('#d6372b'), 0.42, 0, 0);
    nose.rotation.z = -Math.PI / 2;
    block(plane, 0.16, 0.025, 0.85, mat('#d6372b'), 0.05, 0.02, 0);
    block(plane, 0.1, 0.02, 0.32, mat('#d6372b'), -0.32, 0.03, 0);
    block(plane, 0.1, 0.14, 0.02, mat('#d6372b'), -0.32, 0.03, 0);
    block(plane, 0.02, 0.26, 0.04, mat(C.black), 0.5, -0.13, 0);
    for (const z of [-0.14, 0.14]) add(plane, cyl(0.035, 0.035, 0.03, 8), mat(C.black), 0.08, -0.09, z).rotation.x = Math.PI / 2;
  } else {
    block(c, 0.9, 0.35, 0.6, mat('#e9e6df'), 0, 0, 0.2);
    block(c, 0.94, 0.04, 0.64, mat('#8c939e'), 0, 0.35, 0.2);
    add(c, cyl(0.13, 0.19, 1.25, 12), mat('#e9e6df'), 0, 0.98, 0.2);
    add(c, cyl(0.2, 0.2, 0.08, 12), mat(C.yellow), 0, 1.0, 0.2);
    add(c, cyl(0.3, 0.26, 0.08, 12), mat('#8c939e'), 0, 1.64, 0.2);
    add(c, cyl(0.28, 0.24, 0.3, 8), mat(C.glass, { emissive: '#5fd0ff', intensity: 0.55, opacity: 0.8, rough: 0.1 }), 0, 1.83, 0.2);
    add(c, cyl(0.33, 0.33, 0.05, 8), mat('#3b4250'), 0, 2.0, 0.2);
    add(c, cyl(0.012, 0.012, 0.3, 4), mat(C.black), 0, 2.17, 0.2);
    add(c, sphere(0.035), mat('#ff5a4a', { emissive: '#ff2a1a', intensity: 1.5 }), 0, 2.33, 0.2);
  }
  return root;
}

// ---------- Pieces ----------
export function buildCar(colour: string): THREE.Group {
  const car = new THREE.Group();
  const body = makeMat(colour, { rough: 0.3 });
  const cream = mat(C.cream, { rough: 0.35 });
  block(car, 0.36, 0.1, 0.22, body, -0.04, 0.08, 0);
  block(car, 0.17, 0.09, 0.18, body, 0.18, 0.08, 0);
  block(car, 0.03, 0.08, 0.16, mat('#c7ccd3', { rough: 0.25 }), 0.275, 0.08, 0);
  block(car, 0.12, 0.08, 0.18, mat('#4a2e1e'), -0.08, 0.18, 0);
  block(car, 0.02, 0.08, 0.18, mat(C.glass, { opacity: 0.6, rough: 0.1 }), 0.06, 0.18, 0);
  for (const x of [-0.17, 0.17]) {
    for (const z of [-0.125, 0.125]) {
      const wheel = add(car, cyl(0.065, 0.065, 0.05, 10), mat(C.black, { rough: 0.6 }), x, 0.065, z);
      wheel.rotation.x = Math.PI / 2;
      block(car, 0.15, 0.03, 0.07, cream, x, 0.125, z * 1.04);
    }
  }
  for (const z of [-0.06, 0.06]) add(car, sphere(0.025), mat('#fff7d6', { emissive: '#ffe9a0', intensity: 0.8 }), 0.27, 0.15, z);
  block(car, 0.06, 0.04, 0.1, mat('#c7ccd3'), -0.25, 0.1, 0);
  return car;
}

export function buildDoor(colour: string): THREE.Group {
  const door = new THREE.Group();
  const frame = mat(C.white);
  const tint = makeMat(colour, { rough: 0.4 });
  block(door, 0.36, 0.03, 0.12, frame, 0, 0, 0);
  for (const x of [-0.13, 0.13]) block(door, 0.05, 0.28, 0.05, frame, x, 0.03, 0);
  add(door, geo('doorArch', () => new THREE.TorusGeometry(0.13, 0.028, 6, 10, Math.PI)), frame, 0, 0.31, 0);
  block(door, 0.2, 0.27, 0.02, tint, 0, 0.03, 0.01);
  add(door, cyl(0.012, 0.012, 0.22, 5), mat(C.black), 0, 0.5, 0);
  const pennant = add(door, geo('doorPennant', () => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(0.16, -0.045);
    s.lineTo(0, -0.1);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.015, bevelEnabled: false });
  }), tint, 0.01, 0.6, 0);
  pennant.castShadow = true;
  return door;
}

export function buildTree(kind: 'pine' | 'round' | 'palm', scale = 1): THREE.Group {
  const t = new THREE.Group();
  t.scale.setScalar(scale);
  if (kind === 'pine') {
    add(t, cyl(0.04, 0.05, 0.2, 6), mat(C.trunk), 0, 0.1, 0);
    [[0.28, 0.32, 0.3], [0.22, 0.28, 0.5], [0.15, 0.24, 0.68]].forEach(([r, h, y]) => add(t, cone(r, h, 8), mat(C.leafDark), 0, y, 0));
  } else if (kind === 'round') {
    add(t, cyl(0.04, 0.055, 0.32, 6), mat(C.trunk), 0, 0.16, 0);
    add(t, ball(0.24), mat(C.leaf), 0, 0.45, 0);
    add(t, ball(0.16), mat(C.leafDark), 0.12, 0.38, 0.06);
  } else {
    for (let k = 0; k < 4; k++) {
      const seg = add(t, cyl(0.035, 0.045, 0.16, 6), mat('#9b7448'), k * 0.025, 0.08 + k * 0.15, 0);
      seg.rotation.z = -0.12;
    }
    for (let k = 0; k < 6; k++) {
      const leaf = group(t, 0.1, 0.64, 0, (k * Math.PI) / 3);
      const blade = add(leaf, box(0.34, 0.015, 0.09), mat(C.leaf), 0.15, -0.04, 0);
      blade.rotation.z = -0.35;
    }
  }
  return t;
}

export function disposeObject(object: THREE.Object3D) {
  object.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    if (!shared.has(node.geometry)) node.geometry.dispose();
    for (const m of Array.isArray(node.material) ? node.material : [node.material]) if (!shared.has(m)) m.dispose();
  });
}
