/**
 * Canvas-backed texture factory for the model library.
 *
 * Guarded for node-side typechecks/tests: when `document` is absent every texture
 * degrades to a 1x1 grey DataTexture instead of throwing. All draws are deterministic.
 */

import * as THREE from "three";

const textureCache = new Map<string, THREE.Texture>();

function fallbackTexture(): THREE.Texture {
  const data = new Uint8Array([128, 128, 128, 255]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

/** Create (or fetch) a cached canvas texture drawn by `draw`. */
export function canvasTexture(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.Texture {
  const hit = textureCache.get(key);
  if (hit) return hit;
  if (typeof document === "undefined") {
    const tex = fallbackTexture();
    textureCache.set(key, tex);
    return tex;
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    const tex = fallbackTexture();
    textureCache.set(key, tex);
    return tex;
  }
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/* ------------------------------------------------------------------ *
 * Small drawing primitives shared by the card / die faces.
 * ------------------------------------------------------------------ */

export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* ------------------------------------------------------------------ *
 * Dice faces: dark rounded die with gold markings.
 * ------------------------------------------------------------------ */

const DIE_GOLD = "#e9c96a";
const DIE_BLACK = "#101014";

/** Standard pip layout for one face of the movement die. */
function drawMovementFace(ctx: CanvasRenderingContext2D, w: number, h: number, pips: number): void {
  ctx.fillStyle = DIE_BLACK;
  ctx.fillRect(0, 0, w, h);
  const c = w / 2;
  const o = w * 0.26;
  const layouts: Record<number, [number, number][]> = {
    1: [[0, 0]],
    2: [[-1, -1], [1, 1]],
    3: [[-1, -1], [0, 0], [1, 1]],
    4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
    6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  };
  ctx.fillStyle = DIE_GOLD;
  for (const [dx, dy] of layouts[pips] ?? []) {
    ctx.beginPath();
    ctx.arc(c + dx * o, c + dy * o, w * 0.085, 0, Math.PI * 2);
    ctx.fill();
  }
}

export type PermitFace = "h" | "red" | "green" | "two" | "blank";

function drawPermitFace(ctx: CanvasRenderingContext2D, w: number, h: number, face: PermitFace): void {
  ctx.fillStyle = DIE_BLACK;
  ctx.fillRect(0, 0, w, h);
  const c = w / 2;
  if (face === "h") {
    ctx.fillStyle = DIE_GOLD;
    ctx.font = `bold ${Math.round(w * 0.62)}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("H", c, c + w * 0.03);
  } else if (face === "two") {
    ctx.fillStyle = DIE_GOLD;
    ctx.font = `bold ${Math.round(w * 0.6)}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("2", c, c + w * 0.03);
  } else if (face === "red" || face === "green") {
    // Coloured disc with a gold ring.
    ctx.beginPath();
    ctx.arc(c, c, w * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = DIE_GOLD;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(c, c, w * 0.27, 0, Math.PI * 2);
    ctx.fillStyle = face === "red" ? "#d62828" : "#1f9d44";
    ctx.fill();
  }
}

export function movementDieFaceTexture(pips: number): THREE.Texture {
  return canvasTexture(`die-move:${pips}`, 256, 256, (ctx, w, h) => drawMovementFace(ctx, w, h, pips));
}

export function permitDieFaceTexture(face: PermitFace): THREE.Texture {
  return canvasTexture(`die-permit:${face}`, 256, 256, (ctx, w, h) => drawPermitFace(ctx, w, h, face));
}
