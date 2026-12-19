/**
 * Deterministic seedable RNG (mulberry32). The engine is pure: every random draw goes through an
 * Rng instance supplied by the caller, so a seeded game replays identically.
 */

export interface Rng {
  /** Uniform float in [0, 1). */
  next(): number;
}

/** Create an Rng from a numeric seed. With no seed, derive fresh one-shot entropy. */
export function createRng(seed?: number): Rng {
  let a =
    typeof seed === "number" && Number.isFinite(seed)
      ? Math.trunc(seed) >>> 0
      : (Math.floor(Math.random() * 0xffffffff) ^ (Date.now() & 0xffffffff)) >>> 0;
  return {
    next(): number {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

/** Standard six-sided die roll: integer 1..6. */
export function rollDie(rng: Rng): number {
  return 1 + Math.floor(rng.next() * 6);
}

/** Uniform pick from a non-empty list. */
export function pick<T>(rng: Rng, items: readonly T[]): T {
  if (items.length === 0) throw new Error("pick: empty list");
  const idx = Math.min(items.length - 1, Math.floor(rng.next() * items.length));
  return items[idx];
}

/** Weighted uniform-float draw; weights clamped at 0, ties fall through to the last item. */
export function pickWeighted<T>(rng: Rng, items: readonly T[], weightOf: (item: T) => number): T {
  let total = 0;
  for (const it of items) total += Math.max(0, weightOf(it));
  if (total <= 0) return pick(rng, items);
  let roll = rng.next() * total;
  for (const it of items) {
    roll -= Math.max(0, weightOf(it));
    if (roll <= 0) return it;
  }
  return items[items.length - 1];
}

/** Fisher-Yates shuffle on a copy. */
export function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}