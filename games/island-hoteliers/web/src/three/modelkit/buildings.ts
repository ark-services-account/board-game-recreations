import * as THREE from "three";
import type { HotelId } from "@island-hoteliers/game-data";
import { boxGeo, cylGeo, coneGeo, roundedBoxGeo, mat, sphereGeo, put } from "./kit";
import { canvasTexture } from "./canvasTextures";

/**
 * The eight hotel styles, built from primitives with canvas-painted walls.
 * Each piece is modelled on a 1 x 1 pad with Y in units of the pad's shorter
 * side; the caller scales and places it on the board.
 */

const bevel = (w: number, h: number, d: number) => roundedBoxGeo(w, h, d, 0.03, 3);

function facade(key: string, wall: string, glass: string, cols: number, rows: number, opts: { door?: string; trim?: string; planks?: string } = {}) {
  return canvasTexture(`facade:${key}`, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, w, h);
    if (opts.planks) {
      ctx.strokeStyle = opts.planks;
      ctx.lineWidth = 3;
      for (let y = 10; y < h; y += 18) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    }
    const cw = w / cols,
      ch = (h * (opts.door ? 0.78 : 1)) / rows;
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        if (opts.trim) {
          ctx.fillStyle = opts.trim;
          ctx.fillRect(x * cw + cw * 0.16, y * ch + ch * 0.16, cw * 0.68, ch * 0.66);
        }
        ctx.fillStyle = glass;
        ctx.fillRect(x * cw + cw * 0.22, y * ch + ch * 0.22, cw * 0.56, ch * 0.54);
      }
    if (opts.door) {
      ctx.fillStyle = opts.door;
      ctx.beginPath();
      ctx.roundRect(w * 0.4, h * 0.8, w * 0.2, h * 0.2, [14, 14, 0, 0]);
      ctx.fill();
    }
  });
}
function curtainWall() {
  return canvasTexture("facade:curtain", 256, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, "#9fe3f0");
    g.addColorStop(0.55, "#3e8fb8");
    g.addColorStop(1, "#ff9f6b");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 4;
    for (let x = 0; x <= w; x += w / 5) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += h / 14) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  });
}
function stripes() {
  return canvasTexture("facade:lighthouse", 128, 256, (ctx, w, h) => {
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = k % 2 ? "#ffffff" : "#d8322b";
      ctx.fillRect(0, (k * h) / 4, w, h / 4);
    }
    ctx.fillStyle = "#2a4c6b";
    for (const y of [0.3, 0.55, 0.8]) ctx.fillRect(w * 0.44, h * y, w * 0.12, h * 0.07);
  });
}

const wood = mat("#8a5a34", { roughness: 0.8 }),
  darkWood = mat("#5b3a22", { roughness: 0.85 }),
  thatch = mat("#d9b45c", { roughness: 0.9 }),
  leaf = mat("#3f9a3c", { roughness: 0.7 }),
  leafLight = mat("#5cb846", { roughness: 0.7 }),
  stone = mat("#4a4644", { roughness: 0.95 }),
  slate = mat("#2f3438", { roughness: 0.7 }),
  white = mat("#fbf7ef", { roughness: 0.55 }),
  glow = mat("#ffb347", { emissive: "#ff8a1f", emissiveIntensity: 0.9 }),
  red = mat("#d8322b", { roughness: 0.45 }),
  glassMat = mat("#bfefff", { transparent: true, opacity: 0.55, roughness: 0.08 });

// A-frame roof: a triangular prism spanning x, ridge along z.
function prismRoof(w: number, h: number, d: number) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0);
  shape.lineTo(0, h);
  shape.lineTo(w / 2, 0);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false });
  g.translate(0, 0, -d / 2);
  return g;
}
const roofCache = new Map<string, THREE.BufferGeometry>();
function roof(w: number, h: number, d: number) {
  const key = `${w}:${h}:${d}`;
  let g = roofCache.get(key);
  if (!g) roofCache.set(key, (g = prismRoof(w, h, d)));
  return g;
}

function lagoonHut(p: THREE.Group, main: boolean) {
  const walls = mat("#ffffff", { map: facade("lagoon", "#f4e3c1", "#2a6f8a", 2, 1, { planks: "#d8bf92", door: "#7b4a2a" }) });
  for (const x of [-0.36, 0.36])
    for (const z of [-0.36, 0.36]) put(p, cylGeo(0.035, 0.035, 0.32, 6), darkWood, { x, z, y: 0.16 });
  put(p, bevel(0.92, 0.06, 0.92), wood, { y: 0.34, name: "deck" });
  const huts = main ? [-0.2, 0.22] : [0];
  for (const x of huts) {
    const s = main ? 0.4 : 0.56;
    put(p, boxGeo(s, 0.38, s), walls, { x, y: 0.56, name: "hut" });
    put(p, coneGeo(s * 0.86, 0.42, 4), thatch, { x, y: 0.96, ry: Math.PI / 4, name: "thatch" });
  }
  put(p, boxGeo(0.06, 0.02, 0.5), wood, { x: 0.47, y: 0.18, z: 0.2, rz: 0.9 });
}

function treehouse(p: THREE.Group, main: boolean) {
  const walls = mat("#ffffff", { map: facade("grove", "#f6c26b", "#5a3a1e", 2, 1, { planks: "#d99c45" }) });
  const h = main ? 1.15 : 0.9;
  put(p, cylGeo(0.09, 0.15, h, 8), darkWood, { y: h / 2, name: "trunk" });
  put(p, sphereGeo(0.44, 12, 8), leaf, { y: h + 0.12, sy: 0.62, name: "canopy" });
  put(p, sphereGeo(0.26, 10, 6), leafLight, { x: 0.26, y: h + 0.26, z: 0.1 });
  put(p, sphereGeo(0.24, 10, 6), leafLight, { x: -0.24, y: h + 0.22, z: -0.14 });
  const houses = main ? [[-0.16, -0.05], [0.2, 0.12]] : [[0, 0.05]];
  for (const [x, z] of houses) {
    put(p, bevel(0.46, 0.05, 0.46), wood, { x, z, y: h * 0.6 });
    put(p, boxGeo(0.32, 0.26, 0.32), walls, { x, z, y: h * 0.6 + 0.16, name: "treehouse" });
    put(p, coneGeo(0.29, 0.22, 4), red, { x, z, y: h * 0.6 + 0.4, ry: Math.PI / 4 });
  }
  for (let k = 0; k < 4; k++) put(p, boxGeo(0.12, 0.015, 0.02), wood, { x: 0.2, z: 0.33, y: 0.12 + k * 0.13 });
}

function emberLodge(p: THREE.Group, main: boolean) {
  const walls = mat("#ffffff", { map: facade("ember", "#4f4845", "#ffb347", 3, 2, { trim: "#2c2826", door: "#ff8a1f" }) });
  put(p, bevel(0.98, 0.08, 0.98), stone, { y: 0.04 });
  const h = main ? 0.62 : 0.48;
  put(p, boxGeo(0.84, h, 0.7), walls, { y: 0.08 + h / 2, name: "basalt-lodge" });
  put(p, roof(0.98, 0.34, 0.84), slate, { y: 0.08 + h, name: "slate-roof" });
  if (main) {
    put(p, boxGeo(0.4, 0.42, 0.36), walls, { x: 0.18, y: 0.08 + h + 0.12, z: -0.06 });
    put(p, roof(0.5, 0.2, 0.42), slate, { x: 0.18, y: 0.08 + h + 0.33, z: -0.06 });
  }
  put(p, boxGeo(0.12, 0.3, 0.12), stone, { x: -0.3, y: 0.08 + h + 0.2, z: 0.1 });
  put(p, boxGeo(0.08, 0.02, 0.08), glow, { x: -0.3, y: 0.08 + h + 0.36, z: 0.1 });
}

function driftwoodCabin(p: THREE.Group, main: boolean) {
  const walls = mat("#ffffff", { map: facade("drift", "#a06a3c", "#ffe7a8", 2, 1, { planks: "#7c4d28", door: "#4a2c16" }) });
  put(p, bevel(0.96, 0.06, 0.96), darkWood, { y: 0.03 });
  const h = main ? 0.46 : 0.38;
  put(p, boxGeo(0.76, h, 0.64), walls, { y: 0.06 + h / 2, name: "cabin" });
  put(p, roof(0.98, main ? 0.62 : 0.5, 0.8), mat("#3d6b47", { roughness: 0.8 }), { y: 0.06 + h, name: "a-frame" });
  put(p, boxGeo(0.12, 0.34, 0.12), stone, { x: 0.24, y: 0.06 + h + 0.24, z: -0.18 });
  if (main) {
    put(p, boxGeo(0.86, 0.04, 0.24), wood, { y: 0.1, z: 0.42, name: "porch" });
    for (const x of [-0.38, 0.38]) put(p, cylGeo(0.02, 0.02, 0.36, 6), wood, { x, y: 0.26, z: 0.5 });
  }
}

function lighthouse(p: THREE.Group) {
  put(p, cylGeo(0.48, 0.5, 0.08, 20), stone, { y: 0.04 });
  put(p, cylGeo(0.2, 0.3, 1.5, 20), mat("#ffffff", { map: stripes() }), { y: 0.83, name: "lighthouse-tower" });
  put(p, cylGeo(0.3, 0.3, 0.05, 20), slate, { y: 1.6 });
  put(p, cylGeo(0.16, 0.16, 0.22, 16), glassMat, { y: 1.74 });
  put(p, sphereGeo(0.09, 10, 8), glow, { y: 1.74, name: "lamp" });
  put(p, coneGeo(0.21, 0.22, 16), red, { y: 1.96 });
  const walls = mat("#ffffff", { map: facade("keeper", "#fbf7ef", "#2a4c6b", 2, 1, { door: "#d8322b" }) });
  put(p, boxGeo(0.42, 0.3, 0.34), walls, { x: 0.3, y: 0.23, z: 0.25, name: "keepers-cottage" });
  put(p, roof(0.5, 0.2, 0.42), red, { x: 0.3, y: 0.38, z: 0.25 });
}

function harbourTower(p: THREE.Group, i: number) {
  const h = [2.5, 2.2, 1.9, 1.6][i] ?? 1.6;
  const glass = mat("#ffffff", { map: curtainWall(), roughness: 0.2, metalness: 0.2 });
  put(p, bevel(0.98, 0.08, 0.98), mat("#c7ccd1"), { y: 0.04 });
  put(p, boxGeo(0.78, h * 0.55, 0.78), glass, { y: 0.08 + (h * 0.55) / 2, name: "glass-tower" });
  put(p, boxGeo(0.62, h * 0.45, 0.62), glass, { y: 0.08 + h * 0.55 + (h * 0.45) / 2 });
  put(p, boxGeo(0.84, 0.05, 0.84), white, { y: 0.08 + h * 0.55 });
  put(p, boxGeo(0.68, 0.06, 0.68), white, { y: 0.08 + h });
  if (i === 0) {
    put(p, cylGeo(0.22, 0.22, 0.03, 20), mat("#2f3438"), { y: 0.13 + h, name: "helipad" });
    put(p, boxGeo(0.06, 0.005, 0.2), mat("#f2c230"), { y: 0.15 + h });
  } else {
    put(p, sphereGeo(0.12, 8, 6), leafLight, { x: -0.16, y: 0.14 + h, z: 0.12, sy: 0.6 });
    put(p, sphereGeo(0.1, 8, 6), leaf, { x: 0.14, y: 0.14 + h, z: -0.1, sy: 0.6 });
  }
}

const TERRACE = ["#f7b7a3", "#ffd9b8", "#f39a8a", "#ffe8d6", "#f6c1c8"];
function coralTerrace(p: THREE.Group, i: number) {
  const tint = TERRACE[i % TERRACE.length];
  const walls = mat("#ffffff", { map: facade("coral" + i, tint, "#2f6f8f", 3, 1, { trim: "#ffffff" }) });
  const levels = i === 0 ? 3 : 2;
  for (let k = 0; k < levels; k++) {
    const s = 0.94 - k * 0.24;
    put(p, boxGeo(s, 0.34, s * 0.86), walls, { y: 0.17 + k * 0.34, z: k * 0.06, name: "terrace" });
    put(p, boxGeo(s + 0.04, 0.04, s * 0.86 + 0.04), white, { y: 0.34 + k * 0.34, z: k * 0.06 });
  }
  put(p, sphereGeo(0.09, 8, 6), leafLight, { x: 0.32, y: 0.4, z: 0.28, sy: 0.7 });
  put(p, cylGeo(0.1, 0.1, 0.12, 12), mat("#2ab7c9", { roughness: 0.1 }), { x: -0.22, y: 0.12 + levels * 0.34, z: 0.05 });
}

// A seashell dome: a lathe with fluted ribs.
let shellGeo: THREE.BufferGeometry | null = null;
function shellDome() {
  if (shellGeo) return shellGeo;
  const pts: THREE.Vector2[] = [];
  for (let k = 0; k <= 16; k++) {
    const t = k / 16;
    pts.push(new THREE.Vector2(0.5 * Math.sin((Math.PI / 2) * (1 - t)) * (1 - 0.15 * t), 0.75 * Math.sin((Math.PI / 2) * t)));
  }
  const g = new THREE.LatheGeometry(pts, 48);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      a = Math.atan2(z, x);
    const k = 1 + 0.06 * Math.abs(Math.sin(a * 6));
    pos.setXYZ(i, x * k, pos.getY(i), z * k);
  }
  g.computeVertexNormals();
  return (shellGeo = g);
}
function spire() {
  const g = new THREE.ConeGeometry(0.22, 0.9, 24, 12);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i),
      x = pos.getX(i),
      z = pos.getZ(i);
    const a = Math.atan2(z, x),
      r = Math.hypot(x, z) * (1 + 0.12 * Math.sin(a * 3 + y * 14));
    pos.setXYZ(i, Math.cos(a) * r, y, Math.sin(a) * r);
  }
  g.computeVertexNormals();
  return g;
}
const spireGeo = spire();
function shellPalace(p: THREE.Group, main: boolean) {
  const pearl = mat("#fbe6ea", { roughness: 0.3, metalness: 0.15 });
  const walls = mat("#ffffff", { map: facade("shell", "#fff4ef", "#8f5ca8", 4, 1, { door: "#8f5ca8" }) });
  put(p, cylGeo(0.48, 0.5, 0.08, 24), mat("#e9d6c8"), { y: 0.04 });
  put(p, cylGeo(0.42, 0.42, 0.34, 24), walls, { y: 0.25, name: "rotunda" });
  put(p, shellDome(), pearl, { y: 0.42, sx: 0.86, sz: 0.86, name: "shell-dome" });
  if (main) {
    put(p, spireGeo, pearl, { y: 1.3, name: "conch-spire" });
    for (const [x, z] of [[-0.34, 0.3], [0.34, 0.3]])
      put(p, sphereGeo(0.1, 10, 8), mat("#ffffff", { roughness: 0.15, metalness: 0.3 }), { x, z, y: 0.14 });
  } else put(p, sphereGeo(0.07, 10, 8), mat("#ffffff", { roughness: 0.15, metalness: 0.3 }), { y: 1.02, name: "pearl" });
}

export function buildPiece(p: THREE.Group, id: HotelId, i: number) {
  switch (id) {
    case "lagoon_huts":
      return lagoonHut(p, !i);
    case "mango_grove":
      return treehouse(p, !i);
    case "ember_lodge":
      return emberLodge(p, !i);
    case "driftwood_inn":
      return driftwoodCabin(p, !i);
    case "lighthouse":
      return lighthouse(p);
    case "harbour_heights":
      return harbourTower(p, i);
    case "coral_terraces":
      return coralTerrace(p, i);
    case "shell_palace":
      return shellPalace(p, !i);
  }
}
