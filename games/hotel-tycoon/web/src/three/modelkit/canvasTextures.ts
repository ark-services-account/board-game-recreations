/**
 * Canvas-backed texture factory for the model library (Agent M).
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

export function fillRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  color: string,
): void {
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = color;
  ctx.fill();
}

export function starPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outer: number,
  inner: number,
  points = 5,
): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (Math.PI / points) * i - Math.PI / 2;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function fillStars(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  count: number,
  color: string,
  size = 16,
): void {
  ctx.fillStyle = color;
  for (let i = 0; i < count; i += 1) {
    starPath(ctx, cx + i * (size * 2.4), cy, size, size * 0.45);
    ctx.fill();
  }
}

/** Stylised passenger-jet glyph matching the little plane icon printed on deed cards. */
export function airplaneGlyph(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  length: number,
  color: string,
): void {
  const s = length / 100;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.fillStyle = color;
  // fuselage nose at +x
  ctx.beginPath();
  ctx.moveTo(50, 0);
  ctx.lineTo(30, -9);
  ctx.lineTo(-42, -9);
  ctx.lineTo(-50, 0);
  ctx.lineTo(-42, 9);
  ctx.lineTo(30, 9);
  ctx.closePath();
  ctx.fill();
  // main wings (swept)
  ctx.beginPath();
  ctx.moveTo(18, -6);
  ctx.lineTo(-6, -46);
  ctx.lineTo(-20, -46);
  ctx.lineTo(-8, -6);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(18, 6);
  ctx.lineTo(-6, 46);
  ctx.lineTo(-20, 46);
  ctx.lineTo(-8, 6);
  ctx.closePath();
  ctx.fill();
  // tail fin
  ctx.beginPath();
  ctx.moveTo(-34, -6);
  ctx.lineTo(-46, -30);
  ctx.lineTo(-52, -30);
  ctx.lineTo(-44, -6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/* ------------------------------------------------------------------ *
 * Dice faces (P07 / P25): black rounded die with gold markings.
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
    // Coloured disc with a gold ring, exactly as printed on the permit die.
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

/* ------------------------------------------------------------------ *
 * Facade textures for hotel blocks (window grids, pagoda circles).
 * ------------------------------------------------------------------ */

export function windowGridTexture(base: string, lit: string, cols = 4, rows = 6): THREE.Texture {
  return canvasTexture(
    `facade-grid:${base}:${lit}:${cols}:${rows}`,
    256,
    384,
    (ctx, w, h) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      const cw = w / cols;
      const ch = h / rows;
      for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < cols; x += 1) {
          ctx.fillStyle = lit;
          ctx.fillRect(x * cw + cw * 0.22, y * ch + ch * 0.2, cw * 0.56, ch * 0.55);
        }
      }
    },
  );
}

export function pagodaFaceTexture(): THREE.Texture {
  return canvasTexture("facade-dragon", 256, 384, (ctx, w, h) => {
    ctx.fillStyle = "#f2d431";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#c22a1c";
    ctx.lineWidth = 5;
    const cols = 4;
    const rows = 7;
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const cx = (x + 0.5) * (w / cols);
        const cy = (y + 0.5) * (h / rows);
        if ((x + y) % 2 === 0) {
          ctx.beginPath();
          ctx.arc(cx, cy, w / cols / 3.1, 0, Math.PI * 2);
          ctx.fillStyle = "#c22a1c";
          ctx.fill();
        } else {
          ctx.strokeRect(cx - w / cols / 3.4, cy - h / rows / 3.6, (w / cols) / 1.7, (h / rows) / 1.8);
        }
      }
    }
  });
}

export function parisianFacadeTexture(): THREE.Texture {
  return canvasTexture("facade-parisian", 256, 320, (ctx, w, h) => {
    ctx.fillStyle = "#f0c23c";
    ctx.fillRect(0, 0, w, h);
    // red-orange banding at the base, as on H02
    ctx.fillStyle = "#c9502e";
    ctx.fillRect(0, h * 0.78, w, h * 0.1);
    ctx.fillStyle = "#a83a22";
    ctx.fillRect(0, h * 0.88, w, h * 0.12);
    const cols = 4;
    const rows = 6;
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const cx = (x + 0.5) * (w / cols);
        const cy = (y + 0.5) * ((h * 0.78) / rows);
        ctx.fillStyle = "#fff6e0";
        ctx.fillRect(cx - 16, cy - 20, 32, 40);
        ctx.fillStyle = "#8a5a20";
        ctx.fillRect(cx - 12, cy - 16, 24, 32);
      }
    }
  });
}

export function glassTowerTexture(): THREE.Texture {
  return canvasTexture("facade-glass", 256, 512, (ctx, w, h) => {
    ctx.fillStyle = "#7d94ad";
    ctx.fillRect(0, 0, w, h);
    const cols = 6;
    const rows = 16;
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const cw = w / cols;
        const ch = h / rows;
        ctx.fillStyle = (x * 7 + y * 13) % 5 === 0 ? "#aebfd2" : "#5f7891";
        ctx.fillRect(x * cw + 2, y * ch + 2, cw - 4, ch - 5);
      }
    }
  });
}

export function palaceFacadeTexture(): THREE.Texture {
  return canvasTexture("facade-palace", 256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#e8cf6a";
    ctx.fillRect(0, 0, w, h);
    // sandy marbling streaks like H08's printed card wrap
    ctx.strokeStyle = "rgba(190,140,60,0.5)";
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i += 1) {
      const x = (i * 37) % w;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 20, h * 0.3, x - 25, h * 0.6, x + 10, h);
      ctx.stroke();
    }
    // purple pointed arch doorways along the base
    ctx.fillStyle = "#5b2a63";
    for (let i = 0; i < 3; i += 1) {
      const cx = w * (0.2 + i * 0.3);
      ctx.beginPath();
      ctx.moveTo(cx - 18, h);
      ctx.lineTo(cx - 18, h * 0.72);
      ctx.quadraticCurveTo(cx, h * 0.55, cx + 18, h * 0.72);
      ctx.lineTo(cx + 18, h);
      ctx.closePath();
      ctx.fill();
    }
  });
}

export function bungalowPanelTexture(): THREE.Texture {
  return canvasTexture("facade-bungalow", 256, 160, (ctx, w, h) => {
    ctx.fillStyle = "#3fb8ad";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#d64a2e";
    for (let i = 0; i < 4; i += 1) {
      ctx.fillRect(i * (w / 4) + w * 0.06, 0, w * 0.06, h);
    }
    // lounge-chair pictogram
    ctx.fillStyle = "#f4e9c8";
    ctx.fillRect(w * 0.55, h * 0.55, w * 0.3, h * 0.1);
    ctx.fillRect(w * 0.82, h * 0.35, w * 0.05, h * 0.3);
  });
}

export function hutFabricTexture(): THREE.Texture {
  return canvasTexture("facade-hut", 256, 160, (ctx, w, h) => {
    ctx.fillStyle = "#d4491f";
    ctx.fillRect(0, 0, w, h);
    // white tribal patterning strips like H04/H13 card wraps
    ctx.strokeStyle = "#f5ead2";
    ctx.lineWidth = 5;
    for (let i = 0; i < 3; i += 1) {
      const x = w * (0.18 + i * 0.32);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x - 14, h * 0.5);
      ctx.lineTo(x + 10, h);
      ctx.stroke();
    }
    // arched doorway
    ctx.fillStyle = "#2b2b66";
    ctx.beginPath();
    ctx.moveTo(w * 0.42, h);
    ctx.lineTo(w * 0.42, h * 0.5);
    ctx.quadraticCurveTo(w * 0.5, h * 0.3, w * 0.58, h * 0.5);
    ctx.lineTo(w * 0.58, h);
    ctx.closePath();
    ctx.fill();
  });
}