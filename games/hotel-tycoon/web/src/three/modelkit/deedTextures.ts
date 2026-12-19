/**
 * Deed card face textures (P03). Both faces are drawn at 1024 x 1460 from the
 * canonical DEEDS data plus printed cost-side star patterns recovered from
 * docs/source-deeds.json. Deterministic; guarded for node via canvasTexture().
 */

import * as THREE from "three";
import type { HotelId } from "@hotel-tycoon/game-data";
import { DEEDS, BUILDING_COUNTS } from "@hotel-tycoon/game-data";
import {
  canvasTexture,
  fillRoundRect,
  fillStars,
  airplaneGlyph,
  roundRect,
} from "./canvasTextures.js";

export interface HotelTheme {
  /** Card paper colour (P03 per-hotel theme). */
  cardBg: string;
  /** Nameplate colour behind the hotel label. */
  plate: string;
  /** Ink for printed text on the card. */
  ink: string;
  /** Secondary accent used for icons and rules. */
  accent: string;
  /** Base sheet colour under the assembled model. */
  base: string;
}

export const HOTEL_THEME: Record<HotelId, HotelTheme> = {
  lagoon_huts: { cardBg: "#5d89a6", plate: "#173a56", ink: "#f2f8fc", accent: "#bfe6f5", base: "#cfe4f2" },
  mango_grove: { cardBg: "#7c1f33", plate: "#a02a44", ink: "#fdf3e3", accent: "#e8c96a", base: "#6f9e4a" },
  ember_lodge: { cardBg: "#b3202a", plate: "#1c1c1c", ink: "#ffe9a8", accent: "#f2d431", base: "#e8d23b" },
  driftwood_inn: { cardBg: "#a8763b", plate: "#54340f", ink: "#fff6e0", accent: "#2f7a35", base: "#2f7a35" },
  lighthouse: { cardBg: "#8fb8cf", plate: "#1d5fa8", ink: "#0d2c4c", accent: "#ffffff", base: "#ead9a8" },
  harbour_heights: { cardBg: "#28549c", plate: "#ffd400", ink: "#f4f8ff", accent: "#9aa1a8", base: "#5d8f46" },
  coral_terraces: { cardBg: "#b06a2a", plate: "#7a4a1c", ink: "#fff2d8", accent: "#3fb8ad", base: "#efe6c0" },
  shell_palace: { cardBg: "#8a6a34", plate: "#5d1f24", ink: "#ffe9c4", accent: "#e8cf6a", base: "#d9c25a" },
};

import {COST_ROW_STARS,FACILITY_ROW_STARS} from "../../stars.js";
const CARD_W = 1024;
const CARD_H = 1460;

function drawHeaderBand(
  ctx: CanvasRenderingContext2D,
  w: number,
  theme: HotelTheme,
  label: string,
): void {
  // Photo-band style header: gradient strip + nameplate with the hotel label.
  const grad = ctx.createLinearGradient(0, 0, 0, 190);
  grad.addColorStop(0, shade(theme.cardBg, -18));
  grad.addColorStop(1, theme.cardBg);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, 190);
  fillRoundRect(ctx, 46, 52, w - 92, 88, 14, theme.plate);
  ctx.fillStyle = theme.ink;
  ctx.font = "bold 52px Georgia, 'Times New Roman', serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label.toUpperCase(), w / 2, 98);
}

function drawFooterStrip(ctx: CanvasRenderingContext2D, h: number, theme: HotelTheme): void {
  ctx.fillStyle = shade(theme.cardBg, -30);
  ctx.fillRect(0, h - 70, CARD_W, 70);
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, CARD_W - 28, CARD_H - 28);
}

/** Lighten (amount > 0) or darken (amount < 0) a hex colour. */
function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const clamp = (v: number) => Math.min(255, Math.max(0, v));
  const r = clamp(((n >> 16) & 255) + amount);
  const g = clamp(((n >> 8) & 255) + amount);
  const b = clamp((n & 255) + amount);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}

/** Simple per-hotel building pictogram used on cost-face rows. */
function drawBuildingIcon(ctx: CanvasRenderingContext2D, hotelId: HotelId, x: number, y: number, s: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 100, s / 100);
  const theme = HOTEL_THEME[hotelId];
  ctx.fillStyle = shade(theme.cardBg, 40);
  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 4;
  switch (hotelId) {
    case "lagoon_huts": {
      ctx.fillRect(-30, -60, 22, 90);
      ctx.fillRect(2, -80, 24, 110);
      ctx.strokeRect(-30, -60, 22, 90);
      ctx.strokeRect(2, -80, 24, 110);
      break;
    }
    case "mango_grove": {
      ctx.fillRect(-45, -40, 90, 70);
      ctx.beginPath();
      ctx.moveTo(-50, -40);
      ctx.lineTo(0, -45);
      ctx.lineTo(45, -40);
      ctx.closePath();
      ctx.fill();
      ctx.strokeRect(-45, -40, 90, 70);
      break;
    }
    case "ember_lodge": {
      ctx.fillRect(-25, -60, 50, 90);
      ctx.beginPath();
      ctx.moveTo(-45, -60);
      ctx.quadraticCurveTo(0, -95, 45, -60);
      ctx.quadraticCurveTo(0, -75, -45, -60);
      ctx.closePath();
      ctx.fillStyle = "#c22a1c";
      ctx.fill();
      break;
    }
    case "driftwood_inn": {
      ctx.fillRect(-30, -30, 60, 60);
      ctx.beginPath();
      ctx.arc(0, -45, 38, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = "#2f9e3a";
      ctx.fill();
      break;
    }
    case "lighthouse": {
      roundRect(ctx, -50, -25, 100, 50, 24);
      ctx.stroke();
      break;
    }
    case "harbour_heights": {
      ctx.fillRect(-45, -50, 24, 80);
      ctx.fillRect(-14, -75, 26, 105);
      ctx.fillRect(18, -40, 24, 70);
      break;
    }
    case "coral_terraces": {
      ctx.fillRect(-32, -10, 64, 40);
      ctx.beginPath();
      ctx.moveTo(-48, -10);
      ctx.lineTo(0, -55);
      ctx.lineTo(48, -10);
      ctx.closePath();
      ctx.fillStyle = "#7a5230";
      ctx.fill();
      break;
    }
    case "shell_palace": {
      ctx.fillRect(-45, -30, 90, 60);
      ctx.beginPath();
      ctx.arc(0, -30, 30, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

function drawFacilityIcon(ctx: CanvasRenderingContext2D, hotelId: HotelId, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  const theme = HOTEL_THEME[hotelId];
  ctx.fillStyle = theme.accent;
  switch (hotelId) {
    case "lagoon_huts": // igloo dome
      ctx.beginPath();
      ctx.arc(0, 10, 34, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      break;
    case "mango_grove": // glass pyramid
      ctx.beginPath();
      ctx.moveTo(-36, 24);
      ctx.lineTo(0, -34);
      ctx.lineTo(36, 24);
      ctx.closePath();
      ctx.fill();
      break;
    case "ember_lodge": // pavilion roof
      ctx.beginPath();
      ctx.moveTo(-40, 10);
      ctx.quadraticCurveTo(0, -40, 40, 10);
      ctx.quadraticCurveTo(0, -8, -40, 10);
      ctx.closePath();
      ctx.fill();
      break;
    case "driftwood_inn": {
      // greenhouse: domed glass over a pool
      roundRect(ctx, -42, -6, 84, 30, 8);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -6, 30, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "lighthouse": // extra palm
      ctx.fillRect(-4, -10, 8, 40);
      for (let i = 0; i < 5; i += 1) {
        const a = (Math.PI / 4) * i + Math.PI;
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.quadraticCurveTo(Math.cos(a) * 26, -10 + Math.sin(a) * 26, Math.cos(a) * 40, -2 + Math.sin(a) * 30);
        ctx.lineWidth = 8;
        ctx.strokeStyle = theme.accent;
        ctx.stroke();
      }
      break;
    case "harbour_heights": // rooftop garden platform
      roundRect(ctx, -40, -4, 80, 16, 6);
      ctx.fill();
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.arc(i * 24, -14, 9, 0, Math.PI * 2);
        ctx.fillStyle = "#3fa34d";
        ctx.fill();
      }
      break;
    case "coral_terraces": // tiki bar
      fillRoundRect(ctx, -34, -8, 68, 34, 6, "#7a5230");
      ctx.beginPath();
      ctx.moveTo(-44, -8);
      ctx.lineTo(0, -40);
      ctx.lineTo(44, -8);
      ctx.closePath();
      ctx.fillStyle = "#5d3c1e";
      ctx.fill();
      break;
    case "shell_palace": // fountain courtyard
      roundRect(ctx, -42, 0, 84, 26, 8);
      ctx.fill();
      ctx.fillRect(-5, -34, 10, 34);
      ctx.beginPath();
      ctx.arc(0, -38, 10, 0, Math.PI * 2);
      ctx.fill();
      break;
  }
  ctx.restore();
}

/** Cost (purchase) face of a deed card. */
export function deedCostTexture(hotelId: HotelId): THREE.Texture {
  return canvasTexture(`deed-cost:${hotelId}`, CARD_W, CARD_H, (ctx, w, h) => {
    const deed = DEEDS[hotelId];
    const theme = HOTEL_THEME[hotelId];
    ctx.fillStyle = theme.cardBg;
    ctx.fillRect(0, 0, w, h);

    // top-right: airplane glyph with land / repurchase pair (as printed on P03).
    airplaneGlyph(ctx, w - 250, 120, 150, theme.ink);
    ctx.fillStyle = theme.ink;
    ctx.font = "bold 46px Arial, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(String(deed.land), w - 170, 96);
    ctx.fillText(String(deed.repurchase), w - 170, 152);
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w - 180, 60);
    ctx.lineTo(w - 180, 176);
    ctx.stroke();

    // nameplate top-left
    fillRoundRect(ctx, 40, 60, 380, 96, 12, theme.plate);
    ctx.fillStyle = theme.ink;
    ctx.font = "bold 44px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(deed.label.toUpperCase(), 230, 110);

    // building rows in printed order: icon + cost line + stars.
    const rowTop = 560;
    const rowGap = (h - 70 - 300 - rowTop) / Math.max(1, deed.buildingCostsInOrder.length);
    for (let i = 0; i < deed.buildingCostsInOrder.length; i += 1) {
      const y = rowTop + i * rowGap;
      ctx.strokeStyle = shade(theme.cardBg, 24);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(80, y + 40);
      ctx.lineTo(w - 90, y + 40);
      ctx.stroke();
      drawBuildingIcon(ctx, hotelId, 150, y, 96);
      // stacked-increment glyphs: show (i+1) mini blocks fading in
      for (let k = 0; k <= i; k += 1) {
        ctx.fillStyle = k === i ? theme.accent : shade(theme.cardBg, 30);
        ctx.fillRect(240 + k * 26, y - 8, 20, 30);
      }
      ctx.fillStyle = theme.ink;
      ctx.font = "bold 44px Arial, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(String(deed.buildingCostsInOrder[i]), w - 330, y + 8);
      fillStars(ctx, w - 190, y + 8, COST_ROW_STARS[hotelId][i] ?? 1, "#ffd75e", 15);
    }

    // facility row
    const fy = h - 210;
    ctx.strokeStyle = shade(theme.cardBg, 24);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(80, fy + 40);
    ctx.lineTo(w - 90, fy + 40);
    ctx.stroke();
    drawFacilityIcon(ctx, hotelId, 150, fy);
    ctx.fillStyle = theme.ink;
    ctx.font = "bold 44px Arial, sans-serif";
    ctx.fillText(String(deed.facilityCost), w - 330, fy + 8);
    fillStars(ctx, w - 190, fy + 8, FACILITY_ROW_STARS[hotelId], "#ffd75e", 15);

    drawFooterStrip(ctx, h, theme);
  });
}

/** Tariff (stay-bill) face: photo-band header + star rows x nights grid. */
export function deedTariffTexture(hotelId: HotelId): THREE.Texture {
  return canvasTexture(`deed-tariff:${hotelId}`, CARD_W, CARD_H, (ctx, w, h) => {
    const deed = DEEDS[hotelId];
    const theme = HOTEL_THEME[hotelId];
    ctx.fillStyle = shade(theme.cardBg, 26);
    ctx.fillRect(0, 0, w, h);

    // hotel "photo" band: deterministic gradient skyline strip evoking the printed photo.
    const bandH = 300;
    const grad = ctx.createLinearGradient(0, 0, 0, bandH);
    grad.addColorStop(0, shade(theme.accent, -10));
    grad.addColorStop(1, shade(theme.cardBg, 10));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, bandH);
    ctx.fillStyle = shade(theme.plate, 0);
    for (let i = 0; i < 9; i += 1) {
      const bw = 60 + ((i * 53) % 70);
      const bh = 70 + ((i * 91) % 120);
      ctx.globalAlpha = 0.55;
      ctx.fillRect(i * (w / 9) + 8, bandH - bh, bw, bh);
    }
    ctx.globalAlpha = 1;

    drawHeaderBand(ctx, w, theme, deed.label);

    // table area
    const top = bandH + 190;
    const left = 60;
    const right = w - 60;
    const stageColW = 150;
    const starColW = 70;
    const nightCols = 6;
    const cellW = (right - left - stageColW - starColW) / nightCols;
    const rowH = (h - 90 - top) / Math.max(1, deed.tariffRows.length);

    ctx.fillStyle = shade(theme.cardBg, -24);
    roundRect(ctx, left, top - 64, right - left, 64 + rowH * deed.tariffRows.length, 10);
    ctx.fill();

    // night column headers 1..6
    ctx.fillStyle = theme.ink;
    ctx.font = "bold 34px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let n = 0; n < nightCols; n += 1) {
      ctx.fillText(String(n + 1), left + stageColW + starColW + cellW * (n + 0.5), top - 32);
    }

    for (let r = 0; r < deed.tariffRows.length; r += 1) {
      const row = deed.tariffRows[r];
      const y = top + r * rowH;
      // development-stage glyph: building count pips + facility marker
      ctx.fillStyle = theme.accent;
      for (let b = 0; b < row.buildingsPresent; b += 1) {
        ctx.fillRect(left + 18 + b * 24, y + rowH / 2 - 16, 18, 32);
      }
      if (row.facilityPresent) {
        ctx.beginPath();
        ctx.arc(left + stageColW - 26, y + rowH / 2, 12, 0, Math.PI * 2);
        ctx.fill();
      }
      // stars column
      fillStars(ctx, left + stageColW + 8, y + rowH / 2, row.tariffStars, "#ffd75e", 12);
      // stay totals grid
      ctx.fillStyle = theme.ink;
      ctx.font = "bold 30px Arial, sans-serif";
      for (let n = 0; n < nightCols; n += 1) {
        const cx = left + stageColW + starColW + cellW * (n + 0.5);
        ctx.fillText(String(row.stayTotals[n]), cx, y + rowH / 2);
      }
      ctx.strokeStyle = shade(theme.cardBg, -40);
      ctx.lineWidth = 2;
      roundRect(ctx, left + 6, y + 4, right - left - 12, rowH - 8, 8);
      ctx.stroke();
    }

    drawFooterStrip(ctx, h, theme);
  });
}

/** Number of buildings a hotel owns at full development (for scene staging bounds). */
export function maxBuildings(hotelId: HotelId): number {
  return BUILDING_COUNTS[hotelId];
}