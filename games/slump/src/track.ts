import type { Stock } from './shared.ts';

export const MIN_SPOT = 20;
export const MAX_SPOT = 200;
export const STEP = 10;
const priceStops = Array.from({ length: 1 + (MAX_SPOT - MIN_SPOT) / STEP }, (_, i) => '£' + (MIN_SPOT + i * STEP));
export const TRACK = [...priceStops, 'Watch', '5%', '5%', 'Halt', '10%', '10%', 'Halt', '20%', 'Breakout'];
export const TOP = TRACK.length - 1;
const priceTop = priceStops.length - 1;
const bands = new Map([[priceTop + 2, 5], [priceTop + 3, 5], [priceTop + 5, 10],
  [priceTop + 6, 10], [priceTop + 8, 20], [TOP, 20]]);

export const spotStop = (price: number) => (price - MIN_SPOT) / STEP;
export const buyPrice = (stock: Stock) => stock.price + (stock.traveller === undefined ? 0 : 5);
export const sellPrice = (stock: Stock) => stock.price - (stock.traveller === undefined ? 0 : 5);

export function moveTraveller(from: number, roll: number) {
  const next = Math.min(from + roll, TOP);
  return TRACK[next] === 'Halt' ? next + 1 : next;
}

export function pegResult(stock: Stock) {
  const traveller = stock.traveller ?? spotStop(stock.price);
  const rate = bands.get(traveller) ?? 0;
  const movement = traveller === TOP ? 2 : rate ? 1 : traveller === spotStop(stock.price) ? -2 : -1;
  return { movement, rate };
}

export function newsMomentum(price: number, traveller: number) {
  const distance = traveller - spotStop(price);
  if (distance === 0 || TRACK[traveller] === 'Watch') return 0;
  if (traveller === TOP) return 4;
  const rate = bands.get(traveller);
  if (rate) return rate === 20 ? 3 : rate === 10 ? 2 : 1;
  return -4 + Math.min(3, Math.floor(distance / 3));
}
