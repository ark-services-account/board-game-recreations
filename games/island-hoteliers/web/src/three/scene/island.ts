/**
 * Island Hoteliers board geometry, in board units. The board is 30 x 30 with
 * x to the east and z to the south (towards the default camera). Everything
 * the scene needs (road, spaces, zones, building pads, scenery anchors) is
 * derived here from a handful of hand-placed control points, so the painted
 * texture, the raised road tiles and the 3D pieces always agree.
 *
 * Pure maths only: no three.js, no DOM.
 */
import type { HotelId } from "@island-hoteliers/game-data";

export type Vec = [number, number];
export const HALF = 15;

export const ROAD_HALF_WIDTH = 1.08;

/** Closed road loop, travelled clockwise on screen (east, south, west, north). */
const CONTROL: Vec[] = [
  [10.9, -2.2],
  [10.7, 2.6],
  [9.2, 6.9],
  [5.6, 9.5],
  [0.8, 10.3],
  [-3.9, 9.9],
  [-7.6, 7.6],
  [-9.0, 3.6],
  [-8.6, -0.8],
  [-8.4, -5.0],
  [-6.2, -8.6],
  [-2.0, -10.2],
  [2.4, -9.2],
  [5.3, -10.4],
  [8.6, -8.9],
  [10.5, -5.9],
];

function catmull(p0: Vec, p1: Vec, p2: Vec, p3: Vec, t: number): Vec {
  const t2 = t * t,
    t3 = t2 * t;
  const f = (a: number, b: number, c: number, d: number) =>
    0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])];
}

/** Dense polyline of the road centre line. */
const DENSE: Vec[] = (() => {
  const out: Vec[] = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i + n - 1) % n],
      p1 = CONTROL[i],
      p2 = CONTROL[(i + 1) % n],
      p3 = CONTROL[(i + 2) % n];
    for (let k = 0; k < 64; k++) out.push(catmull(p0, p1, p2, p3, k / 64));
  }
  return out;
})();
const CUMULATIVE = (() => {
  const c = [0];
  for (let i = 1; i <= DENSE.length; i++) {
    const a = DENSE[i - 1],
      b = DENSE[i % DENSE.length];
    c.push(c[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return c;
})();
export const ROAD_LENGTH = CUMULATIVE[CUMULATIVE.length - 1];

/** Point and unit tangent at fraction f (0..1) of the loop's length. */
export function along(f: number): { p: Vec; t: Vec } {
  const s = (((f % 1) + 1) % 1) * ROAD_LENGTH;
  let lo = 0,
    hi = CUMULATIVE.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (CUMULATIVE[mid] <= s) lo = mid;
    else hi = mid;
  }
  const a = DENSE[lo],
    b = DENSE[(lo + 1) % DENSE.length];
  const k = (s - CUMULATIVE[lo]) / Math.max(1e-9, CUMULATIVE[lo + 1] - CUMULATIVE[lo]);
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return { p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], t: [(b[0] - a[0]) / len, (b[1] - a[1]) / len] };
}

/** Space 0 sits a little north of due east. */
const START_F = 0.975;
const f = (index: number) => START_F + index / 30;

export interface Space {
  index: number;
  centre: Vec;
  tangent: Vec;
  /** Unit normal pointing away from the loop's interior. */
  outward: Vec;
}
function outwardOf(t: Vec): Vec {
  // Clockwise travel with z south: the interior lies to the right of travel.
  return [t[1], -t[0]];
}
export const SPACES: Space[] = Array.from({ length: 30 }, (_, index) => {
  const { p, t } = along(f(index));
  return { index, centre: p, tangent: t, outward: outwardOf(t) };
});

/** Seam i separates space i-1 from space i: [outer point, inner point]. */
export const SEAMS: [Vec, Vec][] = Array.from({ length: 30 }, (_, i) => {
  const { p, t } = along(f(i - 0.5));
  const o = outwardOf(t);
  const w = ROAD_HALF_WIDTH;
  return [
    [p[0] + o[0] * w, p[1] + o[1] * w],
    [p[0] - o[0] * w, p[1] - o[1] * w],
  ];
});

const add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k];

/** Road edge from seam a to seam b (b > a, may exceed 30), sampled finely. */
function edge(a: number, b: number, side: 1 | -1, offset = 0): Vec[] {
  const out: Vec[] = [];
  const steps = (b - a) * 4;
  for (let k = 0; k <= steps; k++) {
    const { p, t } = along(f(a - 0.5 + (k / steps) * (b - a)));
    out.push(add(p, outwardOf(t), side * (ROAD_HALF_WIDTH + offset)));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Coastline: an irregular island that leaves open sea around the board edge.
// ---------------------------------------------------------------------------
export const COAST: Vec[] = (() => {
  const out: Vec[] = [];
  for (let k = 0; k < 180; k++) {
    const a = (k / 180) * Math.PI * 2;
    const c = Math.cos(a),
      s = Math.sin(a);
    // Rounded square that reaches into each corner, plus gentle bays.
    const sq = 1 / Math.pow(Math.pow(Math.abs(c), 7) + Math.pow(Math.abs(s), 7), 1 / 7);
    let r = 13.85 * sq;
    r += 0.34 * Math.sin(5 * a + 0.7) + 0.22 * Math.sin(9 * a + 2.1) + 0.12 * Math.sin(17 * a);
    out.push([Math.max(-14.7, Math.min(14.7, r * c)), Math.max(-14.7, Math.min(14.7, r * s))]);
  }
  return out;
})();

// ---------------------------------------------------------------------------
// Zones. Outer zones run from the road to the board edge (the sea is painted
// on top); inner zones meet at hand-placed junctions inside the loop.
// ---------------------------------------------------------------------------
function seamOutward(i: number): Vec {
  return outwardOf(along(f(i - 0.5)).t);
}
/** First crossing of a ray with the coastline: the hit point and the coast segment index. */
function coastHit(from: Vec, dir: Vec): { p: Vec; seg: number } {
  let best = { t: Infinity, seg: 0 };
  for (let i = 0; i < COAST.length; i++) {
    const a = COAST[i],
      b = COAST[(i + 1) % COAST.length];
    const ex = b[0] - a[0],
      ez = b[1] - a[1];
    const den = dir[0] * ez - dir[1] * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((a[0] - from[0]) * ez - (a[1] - from[1]) * ex) / den;
    const u = ((a[0] - from[0]) * dir[1] - (a[1] - from[1]) * dir[0]) / den;
    if (t > 0 && u >= 0 && u <= 1 && t < best.t) best = { t, seg: i };
  }
  return { p: add(from, dir, best.t), seg: best.seg };
}
/** Land between the road (seams a..b) and the coast, bounded by the seam normals. */
function outerZone(a: number, b: number): Vec[] {
  const near = edge(a, b, 1);
  const start = coastHit(near[0], seamOutward(a));
  const end = coastHit(near[near.length - 1], seamOutward(b));
  const n = COAST.length;
  const shore: Vec[] = [];
  for (let i = end.seg; i !== start.seg; i = (i - 1 + n) % n) shore.push(COAST[i]);
  return [...near, end.p, ...shore, start.p];
}

/** Junctions where the three inner zones and the mast yard meet. */
const J = {
  lagoonSouth: [-1.9, 4.3] as Vec,
  lagoonNorth: [-2.4, -3.6] as Vec,
  emberNorth: [3.8, -3.0] as Vec,
  emberSouth: [3.0, 5.2] as Vec,
  mastWest: [-0.2, -5.4] as Vec,
  mastEast: [4.2, -5.6] as Vec,
};

export const INNER_ZONES = {
  lagoon_huts: [...edge(9, 20, -1), J.lagoonNorth, J.lagoonSouth],
  ember_lodge: [...edge(0, 7, -1), J.emberSouth, J.emberNorth],
  mango_grove: [
    ...edge(7, 9, -1),
    J.lagoonSouth,
    J.lagoonNorth,
    ...edge(20, 24, -1),
    J.mastWest,
    J.mastEast,
    ...edge(27, 30, -1),
    J.emberNorth,
    J.emberSouth,
  ],
  mast: [...edge(24, 27, -1), J.mastEast, J.mastWest],
};

export const OUTER_ZONES = {
  driftwood_inn: outerZone(25, 30),
  start: outerZone(30, 32),
  lighthouse: outerZone(32, 36),
  ferry: outerZone(36, 38),
  harbour_heights: outerZone(38, 45),
  coral_terraces: outerZone(45, 50),
  shell_palace: outerZone(50, 55),
};

export const ZONES: Record<HotelId, Vec[]> = {
  lagoon_huts: INNER_ZONES.lagoon_huts,
  mango_grove: INNER_ZONES.mango_grove,
  ember_lodge: INNER_ZONES.ember_lodge,
  driftwood_inn: OUTER_ZONES.driftwood_inn,
  lighthouse: OUTER_ZONES.lighthouse,
  harbour_heights: OUTER_ZONES.harbour_heights,
  coral_terraces: OUTER_ZONES.coral_terraces,
  shell_palace: OUTER_ZONES.shell_palace,
};

// ---------------------------------------------------------------------------
// Pieces: building pads, labels and landmarks.
// ---------------------------------------------------------------------------
/** [x, z, width, depth, yaw]. Building stages first, the leisure facility last. */
export type Pad = [number, number, number, number, number];

export const BUILDING_PADS: Record<HotelId, Pad[]> = {
  lagoon_huts: [
    [-5.0, 0.4, 2.0, 2.0, 0],
    [-6.0, 4.6, 1.8, 1.8, 0.3],
    [-5.6, -3.2, 1.8, 1.8, -0.3],
    [-3.0, -1.4, 1.8, 1.8, 0.1],
    [-3.6, 3.2, 3.0, 2.0, 0.3],
  ],
  mango_grove: [
    [1.0, 0.0, 2.2, 2.2, 0],
    [2.6, 7.2, 1.7, 1.7, 0.2],
    [0.6, -3.6, 1.7, 1.7, -0.2],
    [2.0, 3.6, 1.7, 1.7, 0.5],
    [-0.8, -7.4, 1.6, 1.6, 0.1],
    [-0.2, 2.6, 2.4, 1.6, 0],
  ],
  ember_lodge: [
    [6.8, 1.6, 2.1, 2.1, 0],
    [5.6, 5.2, 1.9, 1.9, 0.4],
    [8.0, -2.8, 1.9, 1.9, -0.3],
    [5.4, -1.4, 3.0, 1.8, 0.2],
  ],
  driftwood_inn: [
    [11.6, -11.4, 2.0, 2.0, 0.6],
    [8.3, -12.2, 1.6, 1.6, 0.2],
    [12.6, -8.2, 1.6, 1.6, 0.9],
    [10.6, -13.4, 3.4, 1.4, 0.15],
  ],
  lighthouse: [
    [12.9, 10.9, 1.8, 1.8, 0],
    [13.7, 4.6, 3.0, 1.2, 1.57],
  ],
  harbour_heights: [
    [-10.6, 10.6, 2.0, 2.0, 0.8],
    [-7.0, 12.4, 1.8, 1.8, 0.4],
    [-12.4, 7.4, 1.8, 1.8, 1.1],
    [-3.8, 12.6, 1.6, 1.6, 0.1],
    [-10.0, 13.2, 3.2, 1.4, 0.6],
  ],
  coral_terraces: [
    [-11.4, 0.4, 1.9, 1.9, 1.57],
    [-11.5, -3.3, 1.6, 1.6, 1.57],
    [-11.4, 3.8, 1.6, 1.6, 1.57],
    [-13.0, -1.5, 1.5, 1.5, 1.57],
    [-13.1, 2.1, 1.5, 1.5, 1.57],
    [-11.8, -7.2, 2.6, 1.5, 1.0],
  ],
  shell_palace: [
    [-8.6, -10.6, 2.2, 2.2, -0.7],
    [-12.0, -10.4, 1.7, 1.7, -0.9],
    [-5.0, -12.6, 1.7, 1.7, -0.35],
    [-10.2, -13.2, 2.8, 1.5, -0.4],
  ],
};

/** Where each hotel's name plate is painted and the camera looks when focusing on it. */
export const LABELS: Record<HotelId, Vec> = {
  lagoon_huts: [-4.4, -1.4],
  mango_grove: [1.0, -1.4],
  ember_lodge: [6.4, 3.1],
  driftwood_inn: [9.4, -10.2],
  lighthouse: [12.6, 8.4],
  harbour_heights: [-6.8, 10.6],
  coral_terraces: [-11.6, -5.8],
  shell_palace: [-6.6, -9.6],
};
export const FOCUS: Record<HotelId, Vec> = Object.fromEntries(
  (Object.keys(BUILDING_PADS) as HotelId[]).map((id) => {
    const pads = BUILDING_PADS[id];
    const x = pads.reduce((s, p) => s + p[0], 0) / pads.length,
      z = pads.reduce((s, p) => s + p[1], 0) / pads.length;
    return [id, [x, z]];
  }),
) as Record<HotelId, Vec>;

export const LANDMARKS = {
  ferry: [8.4, 12.4] as Vec,
  mast: [2.0, -6.6] as Vec,
  volcano: [8.0, 4.0] as Vec,
};
/** Scenic camera stops for the board tour. */
export const VIEWPOINTS = {
  harbour: [-6.0, 12.4] as Vec,
  lagoon: [-4.2, 1.0] as Vec,
};

export function pointInPolygon([x, z]: Vec, poly: Vec[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i],
      [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
