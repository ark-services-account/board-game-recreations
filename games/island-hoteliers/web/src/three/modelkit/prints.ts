import * as THREE from "three";
import { DEEDS, tariffRowFor, type HotelId } from "@island-hoteliers/game-data";
import { HOTEL_INFO, hotelArt } from "../../hotelInfo";

/**
 * Deed cards and banknotes, drawn on canvas. Painting is async only so the
 * display fonts and the hotel illustration can load first.
 */
const TITLE = "'Lilita One', 'Arial Black', sans-serif";
const BODY = "Nunito, 'Segoe UI', Arial, sans-serif";

let fontsReady: Promise<unknown> | null = null;
function fonts() {
  if (!fontsReady)
    fontsReady =
      typeof document !== "undefined" && document.fonts
        ? Promise.all([document.fonts.load(`40px ${TITLE}`), document.fonts.load(`900 30px ${BODY}`)]).catch(() => {})
        : Promise.resolve();
  return fontsReady;
}
const images = new Map<string, Promise<HTMLImageElement | null>>();
function image(src: string) {
  let p = images.get(src);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
    images.set(src, p);
  }
  return p;
}
const money = (n: number) => "$" + n.toLocaleString("en-US");

function stars(ctx: CanvasRenderingContext2D, x: number, y: number, n: number, size: number, colour = "#f5b81c") {
  ctx.fillStyle = colour;
  for (let k = 0; k < n; k++) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? size * 0.45 : size,
        a = (Math.PI / 5) * i - Math.PI / 2;
      ctx.lineTo(x - k * size * 2.1 + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  }
}
function houses(ctx: CanvasRenderingContext2D, x: number, y: number, n: number, colour: string) {
  ctx.fillStyle = colour;
  for (let k = 0; k < n; k++) {
    const hx = x + k * 17;
    ctx.beginPath();
    ctx.moveTo(hx, y);
    ctx.lineTo(hx + 7, y - 8);
    ctx.lineTo(hx + 14, y);
    ctx.lineTo(hx + 12, y);
    ctx.lineTo(hx + 12, y + 9);
    ctx.lineTo(hx + 2, y + 9);
    ctx.lineTo(hx + 2, y);
    ctx.closePath();
    ctx.fill();
  }
}
function palm(ctx: CanvasRenderingContext2D, x: number, y: number, colour: string) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x, y + 10);
  ctx.quadraticCurveTo(x + 2, y, x, y - 6);
  ctx.stroke();
  for (const a of [-2.6, -2, -1.2, -0.5]) {
    ctx.beginPath();
    ctx.moveTo(x, y - 6);
    ctx.quadraticCurveTo(x + Math.cos(a) * 6, y - 6 + Math.sin(a) * 8, x + Math.cos(a) * 11, y - 3 + Math.sin(a) * 5);
    ctx.stroke();
  }
}

function header(ctx: CanvasRenderingContext2D, id: HotelId, w: number, subtitle: string) {
  const info = HOTEL_INFO[id];
  ctx.fillStyle = info.colour;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w, 0);
  ctx.lineTo(w, 104);
  for (let x = w; x >= 0; x -= 32) ctx.quadraticCurveTo(x - 8, 116, x - 16, 104), ctx.quadraticCurveTo(x - 24, 92, x - 32, 104);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "white";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `44px ${TITLE}`;
  ctx.fillText(DEEDS[id].label, w / 2, 46, w - 40);
  ctx.font = `900 19px ${BODY}`;
  ctx.globalAlpha = 0.85;
  ctx.fillText(subtitle.toUpperCase(), w / 2, 84);
  ctx.globalAlpha = 1;
}
function frame(ctx: CanvasRenderingContext2D, id: HotelId, w: number, h: number) {
  const info = HOTEL_INFO[id];
  ctx.fillStyle = info.tint;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = info.colour;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, w - 10, h - 10);
  ctx.strokeStyle = "white";
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, w - 28, h - 28);
}

async function paintCost(ctx: CanvasRenderingContext2D, id: HotelId, w: number, h: number) {
  const deed = DEEDS[id],
    info = HOTEL_INFO[id];
  frame(ctx, id, w, h);
  header(ctx, id, w, "Title deed");
  const art = await image(hotelArt(id));
  if (art) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(36, 128, w - 72, 150, 16);
    ctx.clip();
    ctx.drawImage(art, 36, 128, w - 72, ((w - 72) * 110) / 160);
    ctx.restore();
    ctx.strokeStyle = info.colour;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(36, 128, w - 72, 150, 16);
    ctx.stroke();
  }
  const rows: [string, number, number | null][] = [
    ["Land", deed.land, null],
    ["Repurchase", deed.repurchase, null],
    ["Entrance", deed.entrance, null],
    ...deed.buildingCostsInOrder.map((cost, i): [string, number, number] => [
      `Building ${i + 1}`,
      cost,
      tariffRowFor(deed, i + 1, false).tariffStars,
    ]),
    [info.facility, deed.facilityCost, tariffRowFor(deed, deed.buildingCostsInOrder.length, true).tariffStars],
  ];
  const top = 300,
    rowH = Math.min(40, (h - top - 40) / rows.length);
  rows.forEach(([label, value, star], i) => {
    const y = top + i * rowH + rowH / 2;
    if (i % 2 === 0) {
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      ctx.fillRect(30, y - rowH / 2, w - 60, rowH);
    }
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = "#23384a";
    ctx.font = `800 21px ${BODY}`;
    ctx.fillText(label, 46, y, 200);
    if (star) stars(ctx, 330, y, star, 8);
    ctx.textAlign = "right";
    ctx.font = `900 23px ${BODY}`;
    ctx.fillStyle = info.colour;
    ctx.fillText(money(value), w - 44, y);
  });
}

function paintTariff(ctx: CanvasRenderingContext2D, id: HotelId, w: number, h: number) {
  const deed = DEEDS[id],
    info = HOTEL_INFO[id];
  frame(ctx, id, w, h);
  header(ctx, id, w, "Price of a stay");
  ctx.fillStyle = "#23384a";
  ctx.font = `800 17px ${BODY}`;
  ctx.textAlign = "center";
  ctx.fillText("Nights", w / 2 + 62, 140);
  const left = 30,
    stageW = 138,
    cellW = (w - 60 - stageW) / 6;
  const top = 168,
    rowH = Math.min(78, (h - top - 70) / deed.tariffRows.length);
  ctx.font = `900 20px ${BODY}`;
  for (let n = 0; n < 6; n++) {
    ctx.fillStyle = info.colour;
    ctx.beginPath();
    ctx.arc(left + stageW + cellW * (n + 0.5), top - 4, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "white";
    ctx.textBaseline = "middle";
    ctx.fillText(String(n + 1), left + stageW + cellW * (n + 0.5), top - 3);
  }
  deed.tariffRows.forEach((row, r) => {
    const y = top + 18 + r * rowH;
    ctx.fillStyle = r % 2 ? "rgba(255,255,255,0.55)" : "white";
    ctx.beginPath();
    ctx.roundRect(left, y, w - 60, rowH - 6, 10);
    ctx.fill();
    houses(ctx, left + 10, y + rowH * 0.34, row.buildingsPresent, info.colour);
    if (row.facilityPresent) palm(ctx, left + 18 + row.buildingsPresent * 17, y + rowH * 0.34, "#2f9e4a");
    stars(ctx, left + 12 + (row.tariffStars - 1) * 13, y + rowH * 0.72, row.tariffStars, 6.2);
    ctx.fillStyle = "#23384a";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    row.stayTotals.forEach((amount, n) => {
      ctx.font = `900 ${amount >= 10000 ? 15 : 17}px ${BODY}`;
      ctx.fillText(String(amount), left + stageW + cellW * (n + 0.5), y + (rowH - 6) / 2, cellW - 4);
    });
  });
  ctx.font = `700 16px ${BODY}`;
  ctx.fillStyle = "#4b6275";
  ctx.fillText("Stay total = nightly rate x nights", w / 2, h - 38);
}

export async function paintDeed(c: HTMLCanvasElement, id: HotelId, side: "cost" | "tariff") {
  await fonts();
  c.width = 512;
  c.height = 676;
  const ctx = c.getContext("2d")!;
  if (side === "cost") await paintCost(ctx, id, c.width, c.height);
  else paintTariff(ctx, id, c.width, c.height);
}

const NOTE_COLOURS: Record<number, [string, string]> = {
  50: ["#d9d4c7", "#6d6658"],
  100: ["#9fd3f5", "#1f5f8c"],
  500: ["#a6dcb4", "#24704a"],
  1000: ["#f4cf73", "#8a5a10"],
  5000: ["#d6b0e6", "#6a3a86"],
};
export async function paintNote(c: HTMLCanvasElement, value: number) {
  await fonts();
  c.width = 512;
  c.height = 240;
  const ctx = c.getContext("2d")!;
  const [paper, ink] = NOTE_COLOURS[value] ?? NOTE_COLOURS[50];
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 512, 240);
  // Guilloche-style wave lines.
  ctx.strokeStyle = "rgba(255,255,255,0.45)";
  ctx.lineWidth = 2;
  for (let k = 0; k < 9; k++) {
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 8) ctx.lineTo(x, 40 + k * 20 + 9 * Math.sin(x / 30 + k));
    ctx.stroke();
  }
  ctx.strokeStyle = ink;
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, 488, 216);
  // Island medallion.
  ctx.fillStyle = "white";
  ctx.beginPath();
  ctx.arc(256, 120, 70, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#5ec7dc";
  ctx.beginPath();
  ctx.arc(256, 120, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f5dfa6";
  ctx.beginPath();
  ctx.ellipse(256, 146, 44, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  palm(ctx, 252, 124, ink);
  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `54px ${TITLE}`;
  ctx.fillText(String(value), 100, 120);
  ctx.fillText(String(value), 412, 120);
  ctx.font = `900 18px ${BODY}`;
  ctx.fillText("ISLAND BANK", 256, 34);
}

const cache = new Map<string, THREE.Texture>();
export function printTexture(key: string, paint: (c: HTMLCanvasElement) => Promise<void>): THREE.Texture {
  const old = cache.get(key);
  if (old) return old;
  if (typeof document === "undefined") return new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  const c = document.createElement("canvas");
  const [width, height] = key.startsWith("note-") ? [512, 240] : [512, 676];
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#f6e9d1";
  ctx.fillRect(0, 0, width, height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cache.set(key, tex);
  void paint(c)
    .then(() => {
      tex.needsUpdate = true;
    })
    .catch(() => cache.delete(key));
  return tex;
}
