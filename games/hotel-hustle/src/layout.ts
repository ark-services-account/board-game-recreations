import { LOOP, SITES } from './shared.ts';
import type { Side } from './shared.ts';

/**
 * Board geometry in world units, shared by the 3D board and the flat fallback. x runs right, z runs towards the
 * viewer (the bottom of the screen). The road is a rounded rectangle travelled anticlockwise on screen: along the
 * bottom to the right, up the right-hand side, along the top to the left and down the left-hand side.
 */
export const BOARD = { x: 10.6, z: 9.4 };
export const ROAD = { a: 6.6, b: 5.6, r: 2.2, width: 1.36 };
const straightX = 2 * (ROAD.a - ROAD.r);
const straightZ = 2 * (ROAD.b - ROAD.r);
const corner = Math.PI * ROAD.r / 2;
export const PERIMETER = 2 * straightX + 2 * straightZ + 4 * corner;
export const TILE = PERIMETER / (LOOP + 1);

export type Point = { x: number; z: number };
export type Frame = Point & { tx: number; tz: number; angle: number };

/** Position and direction of travel at arc length `s` from the start of the bottom straight. */
export function along(s: number): Frame {
  const { a, b, r } = ROAD;
  let d = ((s % PERIMETER) + PERIMETER) % PERIMETER;
  // Corners: the angle runs from θ0 down by d / r; travel is then (sin θ, −cos θ).
  const arc = (cx: number, cz: number, from: number) => {
    const t = from - d / r;
    return { x: cx + r * Math.cos(t), z: cz + r * Math.sin(t), tx: Math.sin(t), tz: -Math.cos(t) };
  };
  let f: { x: number; z: number; tx: number; tz: number };
  if (d < straightX) f = { x: -a + r + d, z: b, tx: 1, tz: 0 };
  else if ((d -= straightX) < corner) f = arc(a - r, b - r, Math.PI / 2);
  else if ((d -= corner) < straightZ) f = { x: a, z: b - r - d, tx: 0, tz: -1 };
  else if ((d -= straightZ) < corner) f = arc(a - r, -b + r, 0);
  else if ((d -= corner) < straightX) f = { x: a - r - d, z: -b, tx: -1, tz: 0 };
  else if ((d -= straightX) < corner) f = arc(-a + r, -b + r, -Math.PI / 2);
  else if ((d -= corner) < straightZ) f = { x: -a, z: -b + r + d, tx: 0, tz: 1 };
  else { d -= straightZ; f = arc(-a + r, b - r, Math.PI); }
  return { ...f, angle: Math.atan2(-f.tz, f.tx) };
}

/** Square `i` (0 = Start, 1–29) as a frame at its centre. */
export const squareFrame = (i: number) => along((i + 0.5) * TILE);
/** Unit vector from the road centre towards a side. Inside the loop is on the left of travel. */
export const sideNormal = (frame: Frame, side: Side): Point =>
  side === 'in' ? { x: frame.tz, z: -frame.tx } : { x: -frame.tz, z: frame.tx };
/** Where the red line (after square 7) and the yellow line (after square 21) cross the road. */
export const lineFrame = (after: number) => along((after + 1) * TILE);

/**
 * Hand-placed parcels: centre, size along the road (w) and away from it (d), and the y rotation that turns the
 * model's road-facing side (local −z) towards its road.
 */
export type Parcel = Point & { w: number; d: number; rot: number };
const FACE = { up: 0, down: Math.PI, left: -Math.PI / 2, right: Math.PI / 2, corner: Math.PI / 4 };
export const PARCELS: Record<string, Parcel> = {
  lighthouse: { x: 0.9, z: 7.65, w: 4.2, d: 2.5, rot: FACE.up },
  riverboat: { x: -4.05, z: 3.3, w: 3.4, d: 3.0, rot: FACE.down },
  treetop: { x: 4.05, z: 3.05, w: 3.4, d: 3.3, rot: FACE.down },
  windmill: { x: -8.75, z: -2.55, w: 5.4, d: 2.7, rot: FACE.left },
  volcano: { x: 4.05, z: -3.05, w: 3.4, d: 3.3, rot: FACE.up },
  castle: { x: 8.75, z: -1.0, w: 4.8, d: 2.7, rot: FACE.right },
  neon: { x: -1.55, z: -3.6, w: 4.2, d: 2.4, rot: FACE.up },
  observatory: { x: 0.6, z: -7.65, w: 6.4, d: 2.5, rot: FACE.down },
};
export const LANDMARKS = {
  hangar: { x: 8.75, z: 7.4, w: 3.2, d: 2.6, rot: FACE.corner } as Parcel,
  tower: { x: -5.05, z: -4.05, w: 1.6, d: 1.6, rot: -FACE.corner } as Parcel,
};
/** Where the bank sits (money flies to and from it), and where the dice land. */
export const BANK: Point = { x: 0, z: 2.4 };
export const DICE_TRAY: Point = { x: 0.2, z: 0.1 };

/** Squares in a site's frontage, for checks in tests and the flat board. */
export const frontageOf = (index: number) => SITES[index].squares;
