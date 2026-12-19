import * as THREE from "three";
import type { HotelId } from "@hotel-tycoon/game-data";
import { boxGeo, cylGeo, coneGeo, roundedBoxGeo, mat, sphereGeo, put } from "./kit";
import { wrapTexture } from "./prints";

const snow = mat("#fffaf6", { roughness: 0.38 }),
  grey = mat("#868686"),
  red = mat("#b60814", { roughness: 0.35 });
const glass = mat("#c9edff", { transparent: true, opacity: 0.24, roughness: 0.05, side: THREE.DoubleSide });
glass.depthWrite = false;
const gold = mat("#ffdc58", { roughness: 0.38 });
const bevel = (w: number, h: number, d: number) => roundedBoxGeo(w, h, d, 0.023, 3);

// Each miniature is built locally on a 1 x 1 pad, with Y in units of the
// shorter footprint dimension. The caller then registers it on the board.
function igloo(p: THREE.Group) {
  put(p, sphereGeo(0.43, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), snow, { z: -0.06, name: "igloo-dome" });
  for (const y of [0.11, 0.22, 0.33, 0.397]) {
    put(p, new THREE.TorusGeometry(Math.sqrt(0.43 ** 2 - y * y), 0.004, 4, 28), mat("#d8dae0"), {
      y,
      z: -0.06,
      rx: Math.PI / 2,
    });
  }
  put(p, cylGeo(0.18, 0.18, 0.28, 20, false, -Math.PI / 2, Math.PI), snow, {
    rx: -Math.PI / 2,
    z: 0.36,
    name: "arched-tunnel",
  });
  put(p, cylGeo(0.143, 0.143, 0.01, 20, false, -Math.PI / 2, Math.PI), mat("#414156"), {
    rx: -Math.PI / 2,
    z: 0.5,
    name: "entry",
  });
}
function ice(p: THREE.Group, wall: THREE.Material) {
  put(p, boxGeo(0.76, 1.32, 0.77), wall, { y: 0.72, name: "ice-tower" });
  put(p, bevel(0.96, 0.09, 0.94), snow, { y: 1.39 });
  for (let k = 0; k < 8; k++) {
    const a = (Math.PI * k) / 4,
      x = 0.34 * Math.cos(a),
      z = 0.34 * Math.sin(a);
    put(p, sphereGeo(0.173, 8, 5), snow, { x, y: 0.09, z, sy: 0.58, name: "drift" });
    put(p, sphereGeo(0.138, 8, 5), snow, { x: x * 0.75, y: 1.43, z: z * 0.75, sy: 1 + (k % 2) * 0.55 });
  }
  for (let i = 0; i < 4; i++)
    put(p, coneGeo(0.15, 0.42 + (i % 2) * 0.21, 6), snow, {
      x: (i % 2) * 0.23 - 0.115,
      z: Math.floor(i / 2) * 0.21 - 0.105,
      y: 1.57,
      name: "ice-spire",
    });
}
function pyramid(p: THREE.Group) {
  const g = coneGeo(0.705, 0.78, 4);
  put(p, g, glass, { ry: Math.PI / 4, y: 0.39, name: "glass-pyramid" });
  const lines = new THREE.LineSegments(
    new THREE.EdgesGeometry(g),
    new THREE.LineBasicMaterial({ color: "#d6eaff", transparent: true, opacity: 0.88 }),
  );
  lines.rotation.y = Math.PI / 4;
  lines.position.y = 0.39;
  p.add(lines);
}
function mango_grove(p: THREE.Group, wall: THREE.Material) {
  put(p, bevel(0.98, 0.12, 0.99), grey, { y: 0.06 });
  put(p, boxGeo(0.88, 1.36, 0.93), wall, { y: 0.8, name: "parisian-block" });
  put(p, bevel(1, 0.08, 1), grey, { y: 1.5 });
  put(p, cylGeo(0.48, 0.705, 0.32, 4), grey, { y: 1.69, ry: Math.PI / 4, name: "mansard" });
  for (const x of [-0.44, 0.44])
    for (const z of [-0.35, -0.13, 0.13, 0.35]) {
      put(p, bevel(0.12, 0.14, 0.12), grey, { x, y: 1.6, z, name: "dormer" });
      put(p, boxGeo(0.125, 0.075, 0.07), mat("#383338"), { x, y: 1.59, z });
    }
  for (const z of [-0.28, 0, 0.28]) put(p, bevel(0.1, 0.12, 0.08), grey, { z, y: 1.9, name: "chimney" });
}
// Four curved roof surfaces meeting along raised corner ridges, H03/H18.
function pagodaRoof() {
  const g = new THREE.PlaneGeometry(1, 1, 16, 8),
    v = g.attributes.position;
  for (let i = 0; i < v.count; i++) {
    const u = v.getX(i) * 2,
      t = v.getY(i) + 0.5,
      r = 0.59 - 0.49 * t;
    v.setXYZ(i, u * r, 0.25 * t * t + 0.14 * u ** 4 * (1 - t) + 0.018 * Math.cos(u * 8 * Math.PI), r);
  }
  g.computeVertexNormals();
  return g;
}
const eaves = pagodaRoof();
function pagoda(p: THREE.Group, wall: THREE.Material) {
  for (let i = 0; i < 3; i++) put(p, bevel(1 - 0.1 * i, 0.066, 1 - 0.1 * i), red, { y: 0.033 + 0.063 * i });
  put(p, boxGeo(0.67, 1.93, 0.67), wall, { y: 1.14, name: "pagoda" });
  const tile = mat("#d01421", { roughness: 0.32, side: THREE.DoubleSide });
  for (let k = 0; k < 4; k++) put(p, eaves, tile, { ry: (k * Math.PI) / 2, y: 2.09, name: "swept-eaves" });
  put(p, bevel(0.22, 0.125, 0.22), red, { y: 2.31 });
}
// A single moulded scalloped canopy. Radial corrugations run from hub to rim.
function canopy(leaves: boolean) {
  const g = new THREE.SphereGeometry(0.5, 96, 7, 0, Math.PI * 2, 0, Math.PI / 2);
  const v = g.attributes.position;
  for (let i = 0; i < v.count; i++) {
    const x = v.getX(i),
      z = v.getZ(i),
      r = Math.hypot(x, z) * 2;
    const wave = Math.abs(Math.sin(6 * Math.atan2(z, x))),
      edge = 1 - (1 - wave) * (leaves ? 0.27 : 0.092) * r ** 4;
    v.setXYZ(i, x * edge, v.getY(i) * 0.22 + wave * r * 0.038, z * edge);
  }
  g.computeVertexNormals();
  return g;
}
const leaf = canopy(true),
  thatch = canopy(false);
function lodge(p: THREE.Group, wall: THREE.Material, main: boolean) {
  const h = main ? 0.86 : 0.62,
    green = mat("#55b725", { roughness: 0.33, side: THREE.DoubleSide });
  put(p, cylGeo(0.42, 0.37, 0.24, 12), green, { y: 0.125 });
  put(p, leaf, green, { y: 0.21, sx: 1.29, sz: 1.29, sy: 1.8, name: "leaf-platform" });
  put(p, boxGeo(0.52, h, 0.52), wall, { y: 0.3 + h / 2, name: "hut" });
  put(p, leaf, green, { y: 0.3 + h, sx: 0.94, sz: 0.94, name: "leaf-canopy" });
}
function coconut(p: THREE.Group, wall: THREE.Material, main: boolean) {
  const teak = mat("#693c25"),
    roof = mat("#794529", { roughness: 0.5, side: THREE.DoubleSide });
  for (const x of [-0.35, 0.35])
    for (const z of [-0.35, 0.35]) {
      put(p, cylGeo(0.03, 0.025, 0.18, 6), teak, { x, z, y: 0.09 });
      put(p, cylGeo(0.035, 0.035, 0.45, 6), red, { x, z, y: 0.44 });
    }
  put(p, bevel(0.89, 0.095, 0.86), teak, { y: 0.18 });
  put(p, boxGeo(0.7, 0.45, 0.7), wall, { y: 0.45, name: "bungalow" });
  for (const x of main ? [-0.215, 0.215] : [0]) {
    put(p, thatch, roof, { x, y: 0.67, sx: main ? 0.63 : 1.13, sz: 1.17, sy: 1.6, name: "parasol" });
    put(p, cylGeo(0.025, 0.04, 0.1, 8), teak, { x, y: 0.87 });
  }
}
function highRise(p: THREE.Group, wall: THREE.Material, i: number) {
  const h = [3.3, 3.08, 2.77, 2.22][i];
  put(p, bevel(0.98, 0.08, 0.98), grey, { y: 0.04 });
  put(p, boxGeo(0.86, h, 0.86), wall, { y: 0.08 + h / 2, name: "silver-tower" });
  for (let k = 0; k < (i === 0 ? 5 : 3); k++) {
    const s = 0.98 - k * (i === 0 ? 0.17 : 0.12);
    put(p, bevel(s, 0.115, s), grey, { y: h + 0.13 + 0.11 * k, name: "stepped-crown" });
  }
  if (i !== 0)
    put(p, coneGeo(0.5, i === 1 ? 0.18 : 0.36, 4), grey, {
      ry: Math.PI / 4,
      y: h + (i === 1 ? 0.488 : 0.58),
    });
  if (i < 2) put(p, cylGeo(0.027, 0.04, 0.29, 8), grey, { y: h + (i === 0 ? 0.733 : 0.545) });
}
function sandPalace(p: THREE.Group, wall: THREE.Material, main: boolean) {
  const h = main ? 0.96 : 1.12;
  put(p, bevel(0.98, 0.07, 0.98), gold, { y: 0.035 });
  put(p, boxGeo(0.87, h, 0.87), wall, { y: 0.07 + h / 2, name: "palace" });
  put(p, bevel(1, 0.12, 1), gold, { y: h + 0.12 });
  for (let i = 0; i < 4; i++)
    for (let k = 0; k < (main ? 8 : 5); k++) {
      const a = (i * Math.PI) / 2,
        u = (k / (main ? 7 : 4) - 0.5) * 0.83;
      put(p, bevel(0.074, 0.135, 0.074), gold, {
        x: Math.cos(a) * u + Math.sin(a) * 0.45,
        z: Math.cos(a) * 0.45 - Math.sin(a) * u,
        y: h + 0.23,
      });
    }
  put(p, sphereGeo(0.362, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), gold, {
    y: h + 0.18,
    sy: 0.89,
    name: "golden-dome",
  });
  put(p, coneGeo(0.056, 0.1, 10), gold, { y: h + 0.52 });
}
function reef(p: THREE.Group) {
  // The aquarium is open underneath, so the printed coral on B01 shows through.
  const hood = cylGeo(0.47, 0.47, 0.51, 32, true, -Math.PI / 2, Math.PI);
  const rib = mat("#eef8ff", { roughness: 0.13, transparent: true, opacity: 0.56 });
  put(p, hood, glass, { rx: -Math.PI / 2, rz: Math.PI / 2, y: 0.018, name: "aquarium-vault" });
  for (const sign of [-1, 1]) {
    put(p, sphereGeo(0.47, 16, 10, sign === 1 ? Math.PI / 2 : -Math.PI / 2, Math.PI, 0, Math.PI / 2), glass, {
      sx: 0.51,
      y: 0.018,
      x: sign * 0.255,
    });
  }
  for (let i = -3; i <= 3; i++)
    put(p, cylGeo(0.473, 0.473, 0.007, 28, true, -Math.PI / 2, Math.PI), rib, {
      x: i * 0.084,
      rx: -Math.PI / 2,
      rz: Math.PI / 2,
      y: 0.018,
      name: "vault-rib",
    });
}
export function buildPiece(p: THREE.Group, id: HotelId, i: number) {
  if (id === "lighthouse") return reef(p);
  if (id === "lagoon_huts" && !i) return igloo(p);
  if (id === "mango_grove" && !i) return pyramid(p);
  const wall = mat("#ffffff", {
    map: wrapTexture(id),
    roughness: id === "harbour_heights" ? 0.22 : 0.62,
    transparent: id === "lagoon_huts",
    opacity: id === "lagoon_huts" ? 0.82 : 1,
  });
  switch (id) {
    case "lagoon_huts":
      return ice(p, wall);
    case "mango_grove":
      return mango_grove(p, wall);
    case "ember_lodge":
      return pagoda(p, wall);
    case "coral_terraces":
      return coconut(p, wall, !i);
    case "driftwood_inn":
      return lodge(p, wall, !i);
    case "harbour_heights":
      return highRise(p, wall, i);
    case "shell_palace":
      return sandPalace(p, wall, !i);
  }
}
