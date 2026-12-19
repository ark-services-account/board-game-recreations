import * as THREE from "three";
import type { HotelId } from "@island-hoteliers/game-data";
import { boxGeo, cylGeo, coneGeo, mat, put, sphereGeo } from "./kit";

/**
 * Leisure facilities, one per hotel, modelled on a 1 x 1 pad like the
 * buildings. They stay low so they never hide the hotel behind them.
 */
const deck = mat("#a7744a", { roughness: 0.8 }),
  post = mat("#5b3a22", { roughness: 0.85 }),
  water = mat("#38d0de", { roughness: 0.08, metalness: 0.1 }),
  stone = mat("#8f8a85", { roughness: 0.95 }),
  white = mat("#fbf7ef"),
  leaf = mat("#4caa40", { roughness: 0.7 });

function parasol(parent: THREE.Object3D, x: number, z: number, colour: string) {
  put(parent, cylGeo(0.012, 0.012, 0.3, 6), white, { x, z, y: 0.2 });
  put(parent, coneGeo(0.13, 0.07, 10), mat(colour), { x, z, y: 0.37 });
}
function lounger(parent: THREE.Object3D, x: number, z: number) {
  put(parent, boxGeo(0.1, 0.03, 0.22), white, { x, z, y: 0.09 });
}

function infinityPool(p: THREE.Object3D) {
  for (const x of [-0.42, 0, 0.42]) for (const z of [-0.4, 0.4]) put(p, cylGeo(0.025, 0.025, 0.12, 6), post, { x, z, y: 0.06 });
  put(p, boxGeo(1, 0.05, 1), deck, { y: 0.13, name: "deck" });
  put(p, boxGeo(0.66, 0.02, 0.5), water, { y: 0.165, x: -0.1, name: "pool" });
  parasol(p, 0.36, -0.28, "#ff7a4a");
  lounger(p, 0.36, 0.2);
}
function pavilion(p: THREE.Object3D) {
  put(p, cylGeo(0.48, 0.48, 0.05, 20), deck, { y: 0.025 });
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    put(p, cylGeo(0.018, 0.018, 0.28, 6), white, { x: Math.cos(a) * 0.32, z: Math.sin(a) * 0.32, y: 0.19 });
  }
  put(p, sphereGeo(0.38, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat("#f08a24"), { y: 0.33, sy: 0.5, name: "pavilion-roof" });
}
function hotSprings(p: THREE.Object3D) {
  for (const [x, z, r] of [
    [-0.25, 0.05, 0.26],
    [0.22, -0.12, 0.22],
    [0.24, 0.28, 0.14],
  ]) {
    put(p, cylGeo(r + 0.05, r + 0.06, 0.08, 18), stone, { x, z, y: 0.04 });
    put(p, cylGeo(r, r, 0.02, 18), mat("#9fe8ea", { roughness: 0.05, emissive: "#3fb7c0", emissiveIntensity: 0.25 }), { x, z, y: 0.085, name: "spring" });
  }
}
function campfire(p: THREE.Object3D) {
  put(p, cylGeo(0.48, 0.48, 0.05, 20), deck, { y: 0.025 });
  put(p, cylGeo(0.12, 0.14, 0.05, 12), stone, { y: 0.07 });
  put(p, coneGeo(0.07, 0.18, 8), mat("#ff9a2e", { emissive: "#ff6a00", emissiveIntensity: 1 }), { y: 0.17, name: "fire" });
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.4;
    put(p, cylGeo(0.04, 0.04, 0.3, 8), post, { x: Math.cos(a) * 0.32, z: Math.sin(a) * 0.32, y: 0.08, rz: Math.PI / 2, ry: -a });
  }
}
function pier(p: THREE.Object3D) {
  put(p, boxGeo(1, 0.04, 0.4), deck, { y: 0.12, name: "pier" });
  for (let k = 0; k < 5; k++) for (const z of [-0.18, 0.18]) put(p, cylGeo(0.025, 0.025, 0.14, 6), post, { x: -0.44 + k * 0.22, z, y: 0.06 });
  put(p, boxGeo(0.26, 0.06, 0.12), mat("#f4f1ea"), { x: 0.28, z: 0.36, y: 0.05, name: "rowing-boat" });
}
function marina(p: THREE.Object3D) {
  put(p, boxGeo(1, 0.04, 0.16), white, { y: 0.06, z: -0.3, name: "pontoon" });
  for (const x of [-0.3, 0.05, 0.4]) put(p, boxGeo(0.06, 0.04, 0.5), white, { x, y: 0.06, z: 0 });
  for (const [x, c] of [
    [-0.12, "#2c86c9"],
    [0.22, "#e0532e"],
  ] as const) {
    put(p, boxGeo(0.12, 0.07, 0.36), mat("#ffffff"), { x, y: 0.05, z: 0.06 });
    put(p, boxGeo(0.13, 0.02, 0.37), mat(c), { x, y: 0.02, z: 0.06 });
  }
}
function clifftopPool(p: THREE.Object3D) {
  put(p, boxGeo(1, 0.08, 1), mat("#ffe3cf"), { y: 0.04 });
  put(p, boxGeo(0.8, 0.02, 0.42), water, { y: 0.09, name: "pool" });
  for (const x of [-0.3, 0, 0.3]) lounger(p, x, 0.36);
  parasol(p, 0.38, -0.36, "#2ab7c9");
}
function shellFountain(p: THREE.Object3D) {
  put(p, cylGeo(0.46, 0.48, 0.08, 24), mat("#e9d6c8"), { y: 0.04 });
  put(p, cylGeo(0.38, 0.38, 0.02, 24), water, { y: 0.09 });
  put(p, cylGeo(0.05, 0.07, 0.2, 10), white, { y: 0.18 });
  put(p, sphereGeo(0.16, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat("#f6c1c8", { roughness: 0.3 }), { y: 0.27, sy: 0.4, name: "scallop" });
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    put(p, sphereGeo(0.06, 8, 6), leaf, { x: Math.cos(a) * 0.44, z: Math.sin(a) * 0.44, y: 0.1 });
  }
}

export function facility(parent: THREE.Object3D, id: HotelId) {
  const p = new THREE.Group();
  p.name = "leisure-" + id;
  parent.add(p);
  switch (id) {
    case "lagoon_huts":
      return infinityPool(p);
    case "mango_grove":
      return pavilion(p);
    case "ember_lodge":
      return hotSprings(p);
    case "driftwood_inn":
      return campfire(p);
    case "lighthouse":
      return pier(p);
    case "harbour_heights":
      return marina(p);
    case "coral_terraces":
      return clifftopPool(p);
    case "shell_palace":
      return shellFountain(p);
  }
}
