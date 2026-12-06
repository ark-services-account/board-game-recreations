import type { Stock } from './shared.ts';

// The lane, bottom to top. Stop 0 is Bankrupt, stops 1–20 are the £10–£200 price rows (Par is £100),
// stop 21 is the market news row, then the dividend rows with two slumps and 20% (stop 30).
// Stop 31 ("Out") is the company sign at the end of the lane: a traveller that goes beyond 20% lands there and the market closes.
export const PRICE_TOP = 20;
export const TRACK = [
  'Bankrupt', ...Array.from({ length: PRICE_TOP }, (_, i) => String((i + 1) * 10)),
  'News', '5%', '5%', '5%', '10%', 'Slump', '10%', '10%', 'Slump', '20%', 'Out',
] as const;
export const TOP = TRACK.length - 1;
export const LAST_ROW = TOP - 1;
export const NEWS_ROW = 21;
export const NEWS_STOPS = [8, 13, NEWS_ROW];
export const SLUMP_DROP = 6;
export const PAR = 10;

export const stopOf = (price: number) => price / 10;
export const priceOf = (stop: number) => stop * 10;
export const isSlump = (stop: number) => TRACK[stop] === 'Slump';
export const isNews = (stop: number) => NEWS_STOPS.includes(stop);
/** Pounds paid per share when the market closes with the traveller on this stop. Beyond 20% pays the same as 20%. */
export const dividendAt = (stop: number) => {
  const label = TRACK[stop];
  return label === '5%' ? 5 : label === '10%' ? 10 : label === '20%' || label === 'Out' ? 20 : 0;
};
export const clampStop = (stop: number) => Math.max(0, Math.min(TOP, stop));

/**
 * Where a traveller ends after moving `steps` (negative moves down).
 * A slump drops it six rows. Landing on an M lower down the lane shoots it up to the market news row (`jump` is where it landed).
 * Anything past 20% lands on the lane's end sign.
 */
export function moveTraveller(from: number, steps: number): { to: number; slump: boolean; jump?: number } {
  const landed = clampStop(from + steps);
  if (isSlump(landed)) return { to: landed - SLUMP_DROP, slump: true };
  if (isNews(landed) && landed !== NEWS_ROW) return { to: NEWS_ROW, slump: false, jump: landed };
  return { to: landed, slump: false };
}

/** The price stop after the close, given the traveller's final stop. A traveller on the market news row leaves the price where it is. */
export function closingStop(stock: Stock, traveller: number) {
  const parent = stopOf(stock.price);
  if (traveller === TOP) return Math.min(PRICE_TOP, parent + 2);
  if (dividendAt(traveller)) return Math.min(PRICE_TOP, parent + 1);
  if (traveller === NEWS_ROW) return parent;
  if (traveller < parent) return traveller;
  return Math.max(0, parent - (stock.moved ? 1 : 2));
}
