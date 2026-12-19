import * as THREE from "three";
import type { HotelId } from "@island-hoteliers/game-data";
import { BUILDING_PADS as PADS, FOCUS, LANDMARKS, SPACES, VIEWPOINTS, type Pad } from "./island";

// three.js views of the board geometry in island.ts.
const path = SPACES.map((s) => new THREE.Vector3(s.centre[0], 0, s.centre[1]));
export const SPACE_POSES = SPACES.map((s) => ({
  position: path[s.index],
  index: s.index,
  tangent: new THREE.Vector2(s.tangent[0], s.tangent[1]),
  outward: new THREE.Vector2(s.outward[0], s.outward[1]),
}));
export function spacePosition(index: number) {
  return path[((index % 30) + 30) % 30].clone();
}
export function crossingMidpoint(after: number, before: number) {
  return spacePosition(after).lerp(spacePosition(before), 0.5);
}
export const PLOT_SPOTS: Record<HotelId, [number, number]> = FOCUS;
export const BUILDING_PADS: Record<HotelId, Pad[]> = PADS;
export const LANDMARK_ANCHORS = {
  ferry: { x: LANDMARKS.ferry[0], z: LANDMARKS.ferry[1] },
  mast: { x: LANDMARKS.mast[0], z: LANDMARKS.mast[1] },
};
export const VIEW_SPOTS = VIEWPOINTS;
export const TABLE_Y = -0.22;
export const BOARD_THICKNESS = -TABLE_Y;
