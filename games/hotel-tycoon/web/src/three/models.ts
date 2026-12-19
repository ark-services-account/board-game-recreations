import * as THREE from "three";
import type { HotelId } from "@hotel-tycoon/game-data";
import { BUILDING_COUNTS } from "@hotel-tycoon/game-data";
import {
  boxGeo,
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
import { paintNote, paintDeed, printTexture, wrapTexture } from "./modelkit/prints";
import { buildPiece } from "./modelkit/buildings";
import { facility as addFacility } from "./modelkit/facilities";
import { BUILDING_PADS } from "./scene/layout";
export { HOTEL_THEME } from "./modelkit/deedTextures";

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

export function createLandmark(kind: "control_tower" | "hangar") {
  const root = new THREE.Group();
  const plaster = mat("#d7cabb", { roughness: 0.46 }),
    trim = mat("#ebe0c7"),
    dark = mat("#695339");
  if (kind === "control_tower") {
    put(root, boxGeo(0.76, 0.08, 0.76), plaster, { y: 0.04 });
    put(root, boxGeo(0.62, 1.42, 0.62), mat("#ffffff", { map: wrapTexture("tower") }), {
      y: 0.79,
      name: "striped-shaft",
    });
    put(root, boxGeo(0.72, 0.085, 0.72), trim, { y: 1.525 });
    put(root, cylGeo(0.58, 0.53, 0.18, 32), plaster, { y: 1.65, name: "gallery" });
    put(root, cylGeo(0.605, 0.6, 0.062, 32), trim, { y: 1.75 });
    put(root, cylGeo(0.455, 0.53, 0.45, 32), plaster, { y: 1.995, name: "cab" });
    put(root, cylGeo(0.46, 0.46, 0.09, 32), trim, { y: 2.235 });
    for (let k = 0; k < 20; k++) {
      const a = (k * Math.PI) / 10;
      put(root, boxGeo(0.07, 0.125, 0.044), trim, {
        x: Math.sin(a) * 0.566,
        z: Math.cos(a) * 0.566,
        y: 1.665,
        ry: a,
      });
      if (k % 2 === 0)
        put(root, boxGeo(0.015, 0.31, 0.018), trim, {
          x: Math.sin(a) * 0.51,
          z: Math.cos(a) * 0.51,
          y: 1.933,
          ry: a,
          rx: -0.154,
        });
    }
  } else {
    const arch = (r: number, d: number, open = false) => cylGeo(r, r, d, 32, open, -Math.PI / 2, Math.PI);
    put(root, arch(0.5, 1.11), plaster, { rx: -Math.PI / 2, name: "barrel-roof" });
    for (let i = 0; i < 17; i++) {
      const a = (i / 16 - 0.5) * Math.PI;
      put(root, boxGeo(0.024, 0.029, 1.105), trim, {
        x: 0.5 * Math.sin(a),
        y: 0.5 * Math.cos(a),
        rz: -a,
        name: "roof-rib",
      });
    }
    for (const side of [-1, 1]) {
      put(root, arch(0.531, 0.037, true), mat("#eddec2", { side: THREE.DoubleSide }), {
        rx: -Math.PI / 2,
        z: 0.55 * side,
      });
      put(root, arch(0.467, 0.01), mat("#ecb637"), { rx: -Math.PI / 2, z: 0.559 * side });
      put(root, boxGeo(0.82, 0.237, 0.012), dark, { y: 0.118, z: 0.569 * side });
      for (let i = 0; i < 7; i++)
        put(root, boxGeo(0.76, 0.026, 0.016), mat("#d99819"), {
          y: 0.017 + i * 0.029,
          z: 0.579 * side,
          name: "roller-door",
        });
      for (const x of [-0.2, 0, 0.2])
        put(root, boxGeo(0.035, 0.14, 0.012), dark, { x, y: 0.311, z: 0.569 * side });
    }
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
