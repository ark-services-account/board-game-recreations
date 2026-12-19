import * as THREE from "three";
import type { HotelId } from "@island-hoteliers/game-data";
import { BUILDING_COUNTS } from "@island-hoteliers/game-data";
import {
  boxGeo,
  coneGeo,
  capsuleGeo,
  cylGeo,
  mat,
  planeGeo,
  put,
  roundedBoxGeo,
  sphereGeo,
  tagRoot,
} from "./modelkit/kit";
import { movementDieFaceTexture, permitDieFaceTexture, type PermitFace } from "./modelkit/canvasTextures";
import { paintNote, paintDeed, printTexture } from "./modelkit/prints";
import { buildPiece } from "./modelkit/buildings";
import { facility as addFacility } from "./modelkit/facilities";
import { BUILDING_PADS } from "./scene/layout";

export function createHotelModel(hotelId: HotelId, buildings: number, facility: boolean) {
  const root = new THREE.Group(),
    pads = BUILDING_PADS[hotelId],
    max = BUILDING_COUNTS[hotelId];
  const count = Math.min(max, Math.max(0, Math.floor(buildings) || 0));
  function at(i: number) {
    const [x, z, w, d, yaw] = pads[i];
    const piece = new THREE.Group();
    piece.name = hotelId + "-" + i;
    piece.position.set(x, 0, z);
    piece.rotation.y = yaw;
    piece.scale.set(w, Math.min(w, d), d);
    root.add(piece);
    return piece;
  }
  for (let i = 0; i < count; i++) buildPiece(at(i), hotelId, i);
  if (facility) addFacility(at(max), hotelId);
  return tagRoot(root, "hotel", { id: hotelId, hotelId, buildings: count, facility, maxBuildings: max });
}

export function createLandmark(kind: "signal_mast" | "ferry_terminal") {
  const root = new THREE.Group();
  const white = mat("#f7f4ee", { roughness: 0.5 }),
    steel = mat("#59636b", { roughness: 0.4, metalness: 0.4 }),
    yellow = mat("#f6c522", { roughness: 0.45 }),
    red = mat("#d8322b", { roughness: 0.45 });
  if (kind === "signal_mast") {
    // A lattice weather mast with signal flags and a lamp.
    put(root, cylGeo(0.42, 0.46, 0.1, 16), mat("#9aa0a3"), { y: 0.05 });
    for (const [x, z] of [
      [-0.16, -0.16],
      [0.16, -0.16],
      [0.16, 0.16],
      [-0.16, 0.16],
    ])
      put(root, cylGeo(0.022, 0.03, 2.3, 6), steel, { x: x * 0.7, z: z * 0.7, y: 1.2, rx: -z * 0.05, rz: x * 0.05, name: "mast-leg" });
    for (let k = 0; k < 7; k++)
      put(root, boxGeo(0.26 - k * 0.012, 0.025, 0.26 - k * 0.012), k % 2 ? yellow : steel, { y: 0.3 + k * 0.3 });
    put(root, sphereGeo(0.09, 12, 8), mat("#ffdd66", { emissive: "#ffb000", emissiveIntensity: 0.8 }), { y: 2.42, name: "lamp" });
    put(root, boxGeo(0.02, 0.5, 0.02), steel, { y: 2.2, x: 0.15 });
    put(root, boxGeo(0.28, 0.16, 0.01), yellow, { x: 0.3, y: 2.35, name: "flag" });
    put(root, boxGeo(0.28, 0.16, 0.01), red, { x: 0.3, y: 2.15 });
  } else {
    // A small ferry terminal: glass hall, wave roof, clock tower.
    put(root, boxGeo(1.6, 0.06, 0.9), mat("#c9cdd2"), { y: 0.03 });
    put(root, boxGeo(1.3, 0.5, 0.6), mat("#bfefff", { transparent: true, opacity: 0.7, roughness: 0.1 }), { y: 0.31, name: "hall" });
    for (const x of [-0.65, -0.22, 0.22, 0.65]) put(root, boxGeo(0.04, 0.5, 0.62), white, { x, y: 0.31 });
    put(root, roundedBoxGeo(1.5, 0.08, 0.8, 0.03, 3), white, { y: 0.6, name: "wave-roof" });
    put(root, boxGeo(0.24, 0.9, 0.24), white, { x: 0.62, y: 0.5, z: -0.2, name: "clock-tower" });
    put(root, cylGeo(0.09, 0.09, 0.02, 16), mat("#2d4d8c"), { x: 0.62, y: 0.82, z: -0.08, rx: Math.PI / 2 });
    put(root, coneGeo(0.19, 0.2, 4), red, { x: 0.62, y: 1.05, z: -0.2, ry: Math.PI / 4 });
  }
  return tagRoot(root, "landmark", { id: kind, landmarkKind: kind });
}

function sweptWing(half: number, root: number, tip: number, sweep: number) {
  const shape = new THREE.Shape();
  shape.moveTo(0, root / 2);
  shape.lineTo(half, tip / 2 - sweep);
  shape.lineTo(half, -tip / 2 - sweep);
  shape.lineTo(0, -root / 2);
  shape.lineTo(-half, -tip / 2 - sweep);
  shape.lineTo(-half, tip / 2 - sweep);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.026,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.012,
    bevelThickness: 0.012,
  });
}
const wings = sweptWing(0.543, 0.245, 0.042, 0.193),
  tail = sweptWing(0.225, 0.122, 0.026, 0.105);
export function createAirplane(colorHex: string) {
  const root = new THREE.Group(),
    body = mat(colorHex, { roughness: 0.31 });
  put(root, capsuleGeo(0.084, 0.92, 6, 14), body, { rx: Math.PI / 2, y: 0.129, name: "fuselage" });
  put(root, sphereGeo(0.083, 12, 8), body, { z: -0.456, y: 0.126, sz: 1.91, name: "nose" });
  put(root, wings, body, { rx: -Math.PI / 2, y: 0.105, z: -0.115, name: "wings" });
  put(root, tail, body, { rx: -Math.PI / 2, y: 0.145, z: 0.39, name: "tailplane" });
  put(root, roundedBoxGeo(0.035, 0.235, 0.13, 0.016), body, { y: 0.228, z: 0.442, rx: 0.46, name: "fin" });
  for (const sign of [-1, 1]) {
    put(root, cylGeo(0.055, 0.06, 0.192, 12), body, {
      x: sign * 0.223,
      y: 0.063,
      z: -0.076,
      rx: Math.PI / 2,
      name: "jet",
    });
    put(root, cylGeo(0.036, 0.036, 0.008, 12), mat(colorHex, { roughness: 1 }), {
      x: sign * 0.223,
      y: 0.063,
      z: -0.175,
      rx: Math.PI / 2,
      name: "inlet",
    });
  }
  return tagRoot(root, "airplane", { id: colorHex, colorHex });
}
export function createEntranceMarker(hotelLabelColorHint?: string) {
  const root = new THREE.Group();
  for (let i = 0; i < 3; i++)
    put(
      root,
      roundedBoxGeo(0.55 - i * 0.087, 0.055, 0.279 - i * 0.063, 0.015, 3),
      mat("#e92512", { roughness: 0.32 }),
      { y: 0.0275 + 0.055 * i, name: "entrance-step" },
    );
  return tagRoot(root, "entrance", { id: hotelLabelColorHint ?? "unowned" });
}

function die(id: string, faces: THREE.Texture[]) {
  const mesh = new THREE.Mesh(
    roundedBoxGeo(0.9, 0.9, 0.9, 0.196, 10),
    faces.map((map) => mat("#ffffff", { map, roughness: 0.31 })),
  );
  mesh.name = id + "-die";
  mesh.userData = { kind: "die", id };
  return mesh;
}
export function createMovementDie() {
  return die("movement", [2, 5, 1, 6, 3, 4].map(movementDieFaceTexture));
}
export function createPermitDie() {
  const faces: PermitFace[] = ["h", "red", "green", "two", "green", "green"];
  return die("permit", faces.map(permitDieFaceTexture));
}
export function createDeedCardFace(hotelId: HotelId, side: "cost" | "tariff") {
  const map = printTexture(hotelId + side, (c) => paintDeed(c, hotelId, side));
  const mesh = new THREE.Mesh(planeGeo(2.4, 3.17), mat("#ffffff", { map, roughness: 0.75 }));
  mesh.name = "deed-" + hotelId + "-" + side;
  mesh.userData = { kind: "deed-face", hotelId, deedSide: side };
  return mesh;
}
const noteColors: Record<number, string> = {
  50: "#d3d1cb",
  100: "#8bcafa",
  500: "#96d4ab",
  1000: "#efc468",
  5000: "#ce9fde",
};
export function createBanknoteStack(amountDenominations?: number[]) {
  const root = new THREE.Group();
  const denominations = amountDenominations?.length ? amountDenominations : [5000, 1000, 500, 100, 50];
  denominations.forEach((value, i) => {
    const layer = new THREE.Group();
    layer.position.set(((i % 2) - 0.5) * 0.045, i * 0.036, ((i % 3) - 1) * 0.019);
    layer.rotation.y = ((i % 5) - 2) * 0.036;
    root.add(layer);
    put(layer, boxGeo(1.05, 0.035, 0.5), mat(noteColors[value] ?? "#cccccc"), {
      y: 0.0175,
      name: "note-" + value,
    });
    const map = printTexture("note-" + value, (c) => paintNote(c, value));
    put(layer, planeGeo(1.05, 0.5), mat("#ffffff", { map }), {
      rx: -Math.PI / 2,
      y: 0.0356,
      name: "print-" + value,
    });
  });
  return tagRoot(root, "banknotes", { id: denominations.join("-"), denominations });
}
