import * as THREE from "three";
import { DEEDS, TRACK, CROSSINGS, type HotelId } from "@island-hoteliers/game-data";
import {
  COAST,
  HALF,
  INNER_ZONES,
  LABELS,
  OUTER_ZONES,
  ROAD_HALF_WIDTH,
  SEAMS,
  SPACES,
  along,
  type Vec,
} from "./island";

/**
 * Paints the whole board in code: sea, island, the eight hotel zones, the
 * road tiles with their action icons, the two gates and the name plates.
 * The raised road tiles sample this same canvas, so everything lines up.
 */
const SIZE = 2048;
const px = (v: number) => ((v + HALF) / (2 * HALF)) * SIZE;
const unit = SIZE / (2 * HALF);

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function path(ctx: CanvasRenderingContext2D, poly: Vec[], close = true) {
  ctx.beginPath();
  poly.forEach(([x, z], i) => (i ? ctx.lineTo(px(x), px(z)) : ctx.moveTo(px(x), px(z))));
  if (close) ctx.closePath();
}
/** Smooth closed path through the points (quadratic midpoints). */
function smooth(ctx: CanvasRenderingContext2D, poly: Vec[]) {
  ctx.beginPath();
  const n = poly.length;
  const mid = (i: number): Vec => {
    const a = poly[i % n],
      b = poly[(i + 1) % n];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  };
  const m0 = mid(n - 1);
  ctx.moveTo(px(m0[0]), px(m0[1]));
  for (let i = 0; i < n; i++) {
    const m = mid(i);
    ctx.quadraticCurveTo(px(poly[i][0]), px(poly[i][1]), px(m[0]), px(m[1]));
  }
  ctx.closePath();
}
function bounds(poly: Vec[]) {
  const xs = poly.map((p) => p[0]),
    zs = poly.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}
function within(ctx: CanvasRenderingContext2D, poly: Vec[], draw: () => void) {
  ctx.save();
  smooth(ctx, poly);
  ctx.clip();
  draw();
  ctx.restore();
}
function blob(ctx: CanvasRenderingContext2D, x: number, z: number, r: number, color: string) {
  ctx.beginPath();
  ctx.arc(px(x), px(z), r * unit, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

// ---------------------------------------------------------------------------
// Terrain
// ---------------------------------------------------------------------------
function paintSea(ctx: CanvasRenderingContext2D) {
  const g = ctx.createRadialGradient(SIZE / 2, SIZE / 2, SIZE * 0.3, SIZE / 2, SIZE / 2, SIZE * 0.75);
  g.addColorStop(0, "#2bc4d3");
  g.addColorStop(1, "#0b6f9a");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SIZE, SIZE);
  const r = rng(7);
  ctx.strokeStyle = "rgba(255,255,255,0.28)";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (let i = 0; i < 260; i++) {
    const x = r() * SIZE,
      y = r() * SIZE,
      w = 14 + r() * 26;
    ctx.beginPath();
    ctx.moveTo(x - w, y);
    ctx.quadraticCurveTo(x, y - 7, x + w, y);
    ctx.stroke();
  }
}

function paintIsland(ctx: CanvasRenderingContext2D) {
  // Shallow water, surf and beach rings, then grass.
  ctx.lineJoin = "round";
  smooth(ctx, COAST);
  ctx.strokeStyle = "#7fe0e0";
  ctx.lineWidth = unit * 1.5;
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = unit * 0.62;
  ctx.stroke();
  ctx.strokeStyle = "#f5dfa6";
  ctx.lineWidth = unit * 0.42;
  ctx.stroke();
  ctx.fillStyle = "#f5dfa6";
  ctx.fill();
  const inner: Vec[] = COAST.map(([x, z]) => {
    const k = 1 - 0.55 / Math.hypot(x, z);
    return [x * k, z * k];
  });
  smooth(ctx, inner);
  ctx.fillStyle = "#83c35a";
  ctx.fill();
}

function speckle(ctx: CanvasRenderingContext2D, poly: Vec[], seed: number, colours: string[], count: number, size: [number, number]) {
  const b = bounds(poly),
    r = rng(seed);
  within(ctx, poly, () => {
    for (let i = 0; i < count; i++) {
      const x = b.x0 + r() * (b.x1 - b.x0),
        z = b.z0 + r() * (b.z1 - b.z0);
      blob(ctx, x, z, size[0] + r() * (size[1] - size[0]), colours[i % colours.length]);
    }
  });
}

function fillZone(ctx: CanvasRenderingContext2D, poly: Vec[], fill: string | CanvasGradient) {
  smooth(ctx, poly);
  ctx.fillStyle = fill;
  ctx.fill();
}

function paintLagoon(ctx: CanvasRenderingContext2D) {
  const poly = INNER_ZONES.lagoon_huts;
  fillZone(ctx, poly, "#f4e2ad");
  const inset = poly.map(([x, z]): Vec => [x * 0.93 - 0.35, z * 0.93]);
  const g = ctx.createRadialGradient(px(-4.4), px(0.8), 10, px(-4.4), px(0.8), unit * 7);
  g.addColorStop(0, "#54e0d6");
  g.addColorStop(1, "#1aa7c4");
  fillZone(ctx, inset, g);
  const r = rng(11);
  within(ctx, inset, () => {
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineWidth = 3;
    for (let i = 0; i < 46; i++) {
      const x = -8 + r() * 7,
        z = -6 + r() * 15,
        w = 0.25 + r() * 0.3;
      ctx.beginPath();
      ctx.arc(px(x), px(z), w * unit, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
  });
}

function paintEmber(ctx: CanvasRenderingContext2D) {
  const poly = INNER_ZONES.ember_lodge;
  fillZone(ctx, poly, "#4b3b3a");
  speckle(ctx, poly, 21, ["#5d4a47", "#3c2f2e", "#6b5550"], 160, [0.12, 0.42]);
  within(ctx, poly, () => {
    const r = rng(5);
    ctx.lineCap = "round";
    for (let i = 0; i < 9; i++) {
      let x = 3.5 + r() * 6,
        z = -4 + r() * 12;
      ctx.beginPath();
      ctx.moveTo(px(x), px(z));
      for (let k = 0; k < 6; k++) {
        x += (r() - 0.5) * 1.4;
        z += (r() - 0.3) * 1.2;
        ctx.lineTo(px(x), px(z));
      }
      ctx.strokeStyle = "rgba(255,120,30,0.45)";
      ctx.lineWidth = 12;
      ctx.stroke();
      ctx.strokeStyle = "#ffb43a";
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  });
}

function paintGrove(ctx: CanvasRenderingContext2D) {
  const poly = INNER_ZONES.mango_grove;
  fillZone(ctx, poly, "#6fb64a");
  within(ctx, poly, () => {
    // Orchard rows on a diagonal grid.
    for (let i = -20; i < 20; i++)
      for (let j = -20; j < 20; j++) {
        const x = i * 0.9 + (j % 2) * 0.45,
          z = j * 0.78;
        if (Math.abs(x) > 12 || Math.abs(z) > 12) continue;
        blob(ctx, x + 0.06, z + 0.07, 0.25, "rgba(30,80,30,0.35)");
        blob(ctx, x, z, 0.23, (i + j) % 3 ? "#4f9c3a" : "#5aa83f");
        blob(ctx, x + 0.08, z - 0.05, 0.06, "#ffb52e");
      }
    // Dirt paths through the grove.
    ctx.strokeStyle = "#d7b57a";
    ctx.lineWidth = unit * 0.36;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(px(1.6), px(11));
    ctx.bezierCurveTo(px(-0.6), px(5), px(2.6), px(-2), px(0.4), px(-10));
    ctx.stroke();
  });
}

function paintMast(ctx: CanvasRenderingContext2D) {
  const poly = INNER_ZONES.mast;
  fillZone(ctx, poly, "#b8b4a8");
  speckle(ctx, poly, 31, ["#a7a397", "#c9c5b8"], 70, [0.06, 0.16]);
}

function paintForest(ctx: CanvasRenderingContext2D) {
  const poly = OUTER_ZONES.driftwood_inn;
  fillZone(ctx, poly, "#3e7d43");
  speckle(ctx, poly, 41, ["#2f6a37", "#4c8f4a", "#26592f"], 360, [0.22, 0.48]);
}

function paintStart(ctx: CanvasRenderingContext2D) {
  const poly = OUTER_ZONES.start;
  fillZone(ctx, poly, "#d9c08a");
  within(ctx, poly, () => {
    // Boardwalk planks.
    for (let z = -6; z < 2; z += 0.36) {
      ctx.fillStyle = Math.round(z / 0.36) % 2 ? "#b98a55" : "#a97a48";
      ctx.fillRect(px(11), px(z), unit * 4, unit * 0.32);
    }
  });
}

function paintCape(ctx: CanvasRenderingContext2D) {
  const poly = OUTER_ZONES.lighthouse;
  fillZone(ctx, poly, "#9fa6a0");
  speckle(ctx, poly, 51, ["#8a918b", "#b5bbb4", "#7c837e"], 140, [0.14, 0.5]);
  speckle(ctx, poly, 52, ["#7bb85a"], 40, [0.15, 0.3]);
}

function paintFerry(ctx: CanvasRenderingContext2D) {
  const poly = OUTER_ZONES.ferry;
  fillZone(ctx, poly, "#c9cdd2");
  within(ctx, poly, () => {
    ctx.strokeStyle = "#f2c230";
    ctx.lineWidth = 6;
    ctx.setLineDash([22, 16]);
    ctx.beginPath();
    ctx.moveTo(px(3), px(12.4));
    ctx.lineTo(px(13), px(12.4));
    ctx.stroke();
    ctx.setLineDash([]);
  });
}

function paintHarbour(ctx: CanvasRenderingContext2D) {
  const poly = OUTER_ZONES.harbour_heights;
  fillZone(ctx, poly, "#d4d9dd");
  within(ctx, poly, () => {
    ctx.strokeStyle = "rgba(120,135,150,0.45)";
    ctx.lineWidth = 2;
    for (let v = -15; v <= 15; v += 0.75) {
      ctx.beginPath();
      ctx.moveTo(px(v), 0);
      ctx.lineTo(px(v), SIZE);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, px(v));
      ctx.lineTo(SIZE, px(v));
      ctx.stroke();
    }
  });
  speckle(ctx, poly, 61, ["#7ab85a"], 26, [0.25, 0.4]);
}

function paintCoral(ctx: CanvasRenderingContext2D) {
  const poly = OUTER_ZONES.coral_terraces;
  fillZone(ctx, poly, "#f0a68c");
  within(ctx, poly, () => {
    for (let k = 0; k < 9; k++) {
      ctx.strokeStyle = k % 2 ? "rgba(255,240,225,0.55)" : "rgba(190,95,80,0.35)";
      ctx.lineWidth = 7;
      ctx.beginPath();
      for (let z = -12; z <= 7; z += 0.5) {
        const x = -9.8 - k * 0.55 + 0.25 * Math.sin(z * 0.9 + k);
        if (z === -12) ctx.moveTo(px(x), px(z));
        else ctx.lineTo(px(x), px(z));
      }
      ctx.stroke();
    }
  });
}

function shellGlyph(ctx: CanvasRenderingContext2D, x: number, z: number, s: number, colour: string) {
  ctx.save();
  ctx.translate(px(x), px(z));
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let t = 0; t < 14; t += 0.2) {
    const r = s * unit * 0.06 * t;
    const a = t;
    if (t === 0) ctx.moveTo(0, 0);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.stroke();
  ctx.restore();
}

function paintPearlBay(ctx: CanvasRenderingContext2D) {
  const poly = OUTER_ZONES.shell_palace;
  fillZone(ctx, poly, "#f6eee2");
  within(ctx, poly, () => {
    const r = rng(71);
    for (let i = 0; i < 40; i++) shellGlyph(ctx, -14 + r() * 16, -15 + r() * 9, 0.5 + r() * 0.4, "rgba(214,150,170,0.6)");
  });
}

function zoneBorders(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.setLineDash([16, 12]);
  ctx.lineWidth = 5;
  ctx.strokeStyle = "rgba(255,255,255,0.8)";
  for (const poly of [
    INNER_ZONES.lagoon_huts,
    INNER_ZONES.ember_lodge,
    INNER_ZONES.mast,
    OUTER_ZONES.driftwood_inn,
    OUTER_ZONES.lighthouse,
    OUTER_ZONES.harbour_heights,
    OUTER_ZONES.coral_terraces,
    OUTER_ZONES.shell_palace,
  ]) {
    smooth(ctx, poly);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Road, tiles and icons
// ---------------------------------------------------------------------------
type Icon = (typeof TRACK)[number]["icon"];
const ICON_COLOUR: Record<Icon, string> = {
  start: "#0f8aa6",
  buy: "#2f9e4a",
  permit: "#2c6fd1",
  free_build: "#f09a15",
  free_entrance: "#e03a2e",
};

export function tileCorners(i: number): Vec[] {
  const [a, c] = SEAMS[i],
    [e, g] = SEAMS[(i + 1) % 30];
  return [a, e, g, c];
}

function roadBed(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  for (let k = 0; k <= 300; k++) {
    const { p } = along(k / 300);
    if (k) ctx.lineTo(px(p[0]), px(p[1]));
    else ctx.moveTo(px(p[0]), px(p[1]));
  }
  ctx.closePath();
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(30,40,40,0.35)";
  ctx.lineWidth = unit * (ROAD_HALF_WIDTH * 2 + 0.45);
  ctx.stroke();
  ctx.strokeStyle = "#e9d5a3";
  ctx.lineWidth = unit * (ROAD_HALF_WIDTH * 2 + 0.2);
  ctx.stroke();
}

function iconGlyph(ctx: CanvasRenderingContext2D, icon: Icon, x: number, y: number, r: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "white";
  ctx.strokeStyle = "white";
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const s = r / 30;
  ctx.scale(s, s);
  switch (icon) {
    case "buy": {
      // Price tag with a dollar sign.
      ctx.beginPath();
      ctx.moveTo(-18, -12);
      ctx.lineTo(6, -12);
      ctx.lineTo(20, 0);
      ctx.lineTo(6, 12);
      ctx.lineTo(-18, 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = ICON_COLOUR.buy;
      ctx.font = "bold 22px Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("$", -5, 1);
      ctx.beginPath();
      ctx.arc(10, 0, 2.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "permit": {
      // Clipboard with a tick.
      ctx.fillRect(-13, -15, 26, 31);
      ctx.fillStyle = ICON_COLOUR.permit;
      ctx.fillRect(-6, -18, 12, 6);
      ctx.strokeStyle = ICON_COLOUR.permit;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-7, 1);
      ctx.lineTo(-1, 7);
      ctx.lineTo(8, -5);
      ctx.stroke();
      break;
    }
    case "free_build": {
      // House with a plus.
      ctx.beginPath();
      ctx.moveTo(-17, -1);
      ctx.lineTo(0, -17);
      ctx.lineTo(17, -1);
      ctx.lineTo(13, -1);
      ctx.lineTo(13, 16);
      ctx.lineTo(-13, 16);
      ctx.lineTo(-13, -1);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ICON_COLOUR.free_build;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 12);
      ctx.moveTo(-6, 6);
      ctx.lineTo(6, 6);
      ctx.stroke();
      break;
    }
    case "free_entrance": {
      // Arched doorway with a step.
      ctx.beginPath();
      ctx.moveTo(-12, 14);
      ctx.lineTo(-12, -4);
      ctx.arc(0, -4, 12, Math.PI, 0);
      ctx.lineTo(12, 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-17, 14, 34, 5);
      ctx.fillStyle = ICON_COLOUR.free_entrance;
      ctx.beginPath();
      ctx.arc(6, 4, 2.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "start": {
      ctx.font = "bold 15px Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("START", 0, 0);
      break;
    }
  }
  ctx.restore();
}

function hatch(ctx: CanvasRenderingContext2D, from: Vec, to: Vec, inward: Vec) {
  const w = 0.3;
  const quad: Vec[] = [from, to, [to[0] + inward[0] * w, to[1] + inward[1] * w], [from[0] + inward[0] * w, from[1] + inward[1] * w]];
  ctx.save();
  path(ctx, quad);
  ctx.fillStyle = "#24333a";
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = "#ffd23a";
  ctx.lineWidth = 9;
  for (let k = -60; k < 60; k++) {
    const cx = px((from[0] + to[0]) / 2) + k * 18,
      cy = px((from[1] + to[1]) / 2);
    ctx.beginPath();
    ctx.moveTo(cx - 40, cy - 40);
    ctx.lineTo(cx + 40, cy + 40);
    ctx.stroke();
  }
  ctx.restore();
}

function paintTiles(ctx: CanvasRenderingContext2D) {
  for (const space of TRACK) {
    const corners = tileCorners(space.index);
    const centre = SPACES[space.index].centre;
    const shrink = corners.map(([x, z]): Vec => [x + (centre[0] - x) * 0.05, z + (centre[1] - z) * 0.05]);
    path(ctx, shrink);
    ctx.fillStyle = space.icon === "start" ? "#bfeff2" : "#fff7e6";
    ctx.fill();
    ctx.strokeStyle = "#d9c49a";
    ctx.lineWidth = 4;
    ctx.stroke();
    if (space.stripedEdge) {
      const [a, b, c, d] = shrink;
      const s = SPACES[space.index];
      if (space.stripeSide === "outside") hatch(ctx, a, b, [-s.outward[0], -s.outward[1]]);
      else hatch(ctx, d, c, s.outward);
    }
    const x = px(centre[0]),
      y = px(centre[1]);
    const r = unit * 0.62;
    ctx.beginPath();
    ctx.arc(x, y + 4, r, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = ICON_COLOUR[space.icon];
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = "white";
    ctx.stroke();
    iconGlyph(ctx, space.icon, x, y, r);
  }
  // Direction arrow beside the start space.
  const s0 = SPACES[0];
  ctx.save();
  ctx.translate(px(s0.centre[0] + s0.outward[0] * 1.9), px(s0.centre[1] + s0.outward[1] * 1.9));
  ctx.rotate(Math.atan2(s0.tangent[1], s0.tangent[0]));
  ctx.fillStyle = "#e8452c";
  ctx.strokeStyle = "white";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-50, -16);
  ctx.lineTo(10, -16);
  ctx.lineTo(10, -34);
  ctx.lineTo(54, 0);
  ctx.lineTo(10, 34);
  ctx.lineTo(10, 16);
  ctx.lineTo(-50, 16);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}

function paintGates(ctx: CanvasRenderingContext2D) {
  for (const gate of CROSSINGS) {
    const [outer, inner] = SEAMS[gate.beforeIndex];
    const dx = inner[0] - outer[0],
      dz = inner[1] - outer[1];
    const ext = 0.28;
    const a: Vec = [outer[0] - dx * ext, outer[1] - dz * ext],
      b: Vec = [inner[0] + dx * ext, inner[1] + dz * ext];
    ctx.save();
    ctx.lineCap = "round";
    ctx.strokeStyle = "white";
    ctx.lineWidth = unit * 0.5;
    path(ctx, [a, b], false);
    ctx.stroke();
    ctx.strokeStyle = gate.id === "payday_gate" ? "#e0322b" : "#f6c522";
    ctx.lineWidth = unit * 0.36;
    ctx.stroke();
    ctx.restore();
    if (gate.id === "payday_gate") {
      const cx = px(a[0] + (a[0] - b[0]) * 0.32),
        cy = px(a[1] + (a[1] - b[1]) * 0.32);
      plate(ctx, "$2,000", cx, cy, 34, "#e0322b", "white");
    }
  }
}

function plate(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, bg: string, fg: string) {
  ctx.save();
  ctx.font = `${size}px 'Lilita One', 'Arial Black', sans-serif`;
  const w = ctx.measureText(text).width + size * 1.1,
    h = size * 1.45;
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 4;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.lineWidth = 4;
  ctx.strokeStyle = "white";
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y + size * 0.06);
  ctx.restore();
}

const PLATE_COLOURS: Record<HotelId, string> = {
  lagoon_huts: "#0b7ea3",
  mango_grove: "#e07b14",
  ember_lodge: "#b8341f",
  driftwood_inn: "#6b4a2b",
  lighthouse: "#c0262d",
  harbour_heights: "#2d4d8c",
  coral_terraces: "#d2556b",
  shell_palace: "#8f5ca8",
};
export function hotelPlateColour(id: HotelId) {
  return PLATE_COLOURS[id];
}

/** Hotel name plates as camera-facing sprites, drawn over the buildings so a tall
 *  hotel never hides its own name. */
export function namePlates(): THREE.Group {
  const group = new THREE.Group();
  for (const id of Object.keys(LABELS) as HotelId[]) {
    const canvas = document.createElement("canvas");
    const size = 44;
    const draw = () => {
      const probe = canvas.getContext("2d")!;
      probe.font = `${size}px 'Lilita One', 'Arial Black', sans-serif`;
      const w = Math.ceil(probe.measureText(DEEDS[id].label).width + size * 1.1) + 24,
        h = Math.ceil(size * 1.45) + 24;
      canvas.width = w;
      canvas.height = h;
      plate(canvas.getContext("2d")!, DEEDS[id].label, w / 2, h / 2 - 2, size, PLATE_COLOURS[id], "white");
    };
    draw();
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
    const sprite = new THREE.Sprite(material);
    const fit = () => {
      const height = 1.15;
      sprite.scale.set((height * canvas.width) / canvas.height, height, 1);
    };
    fit();
    const [x, z] = LABELS[id];
    sprite.position.set(x, 0.35, z);
    sprite.renderOrder = 5;
    sprite.name = `plate:${id}`;
    group.add(sprite);
    document.fonts?.load(`${size}px 'Lilita One'`).then(() => {
      draw();
      fit();
      tex.needsUpdate = true;
    }, () => {});
  }
  return group;
}

export function paintBoard(canvas: HTMLCanvasElement) {
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  paintSea(ctx);
  paintIsland(ctx);
  paintForest(ctx);
  paintStart(ctx);
  paintCape(ctx);
  paintFerry(ctx);
  paintHarbour(ctx);
  paintCoral(ctx);
  paintPearlBay(ctx);
  paintGrove(ctx);
  paintLagoon(ctx);
  paintEmber(ctx);
  paintMast(ctx);
  zoneBorders(ctx);
  roadBed(ctx);
  paintTiles(ctx);
  paintGates(ctx);
}

let shared: THREE.CanvasTexture | null = null;
/** The board canvas as a texture: UV (0,0) is the south-west corner. */
export function boardTexture(renderer?: THREE.WebGLRenderer) {
  if (shared) return shared;
  const canvas = document.createElement("canvas");
  paintBoard(canvas);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
  shared = tex;
  // Repaint once the display font is ready so name plates use it.
  document.fonts?.load("30px 'Lilita One'").then(() => {
    paintBoard(canvas);
    tex.needsUpdate = true;
  }, () => {});
  return tex;
}

export function boardSurface(renderer: THREE.WebGLRenderer) {
  const geometry = new THREE.PlaneGeometry(2 * HALF, 2 * HALF, 1, 1);
  const map = boardTexture(renderer);
  const face = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ map, toneMapped: false }));
  face.rotation.x = -Math.PI / 2;
  face.receiveShadow = true;
  return face;
}
