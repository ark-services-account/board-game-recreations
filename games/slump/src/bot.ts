import { FEE } from './shared.ts';
import type { BotLevel, Player, Stock } from './shared.ts';
import { TOP, closingStop, dividendAt, moveTraveller, priceOf } from './track.ts';

type Random = (max: number) => number;
export type Choice = { company: number; side: 'buy' | 'sell' } | null;

/** Plays the rest of the round with random dice and returns what one share of each company gains or loses by the close. */
function simulate(stocks: Stock[], rng: Random) {
  const sim = stocks.map(s => ({ ...s }));
  for (let rolls = 0; rolls < 400 && !sim.some(s => s.traveller === TOP); rolls++) {
    const s = sim[rng(sim.length)];
    s.traveller = moveTraveller(s.traveller, 1 + rng(6)).to;
    s.moved = true;
  }
  return sim.map((s, i) => {
    const next = closingStop(s, s.traveller);
    const after = next <= 0 ? 0 : priceOf(next);
    return dividendAt(s.traveller) + after - stocks[i].price;
  });
}

export function expectedGain(stocks: Stock[], samples: number, rng: Random) {
  const total = stocks.map(() => 0);
  for (let n = 0; n < samples; n++) simulate(stocks, rng).forEach((v, i) => { total[i] += v; });
  return total.map(v => v / samples);
}

const PROFILE: Record<Exclude<BotLevel, 'easy'>, { samples: number; noise: number; margin: number; reserve: number }> = {
  medium: { samples: 12, noise: 10, margin: 5, reserve: 60 },
  hard: { samples: 80, noise: 3, margin: 2, reserve: 20 },
  extreme: { samples: 320, noise: 0, margin: 0.5, reserve: 0 },
};

/** The bot's next trade on its turn, or null when it is ready to roll. */
export function decide(stocks: Stock[], seat: Player, _players: Player[], level: BotLevel, rng: Random): Choice {
  const affordable = stocks.flatMap((s, i) => s.supply > 0 && seat.cash >= s.price + FEE ? [i] : []);
  const owned = seat.lots.flatMap((n, i) => n > 0 ? [i] : []);
  if (level === 'easy') {
    const r = rng(100);
    if (r < 30 && affordable.length) return { company: affordable[rng(affordable.length)], side: 'buy' };
    if (r >= 30 && r < 40 && owned.length) return { company: owned[rng(owned.length)], side: 'sell' };
    return null;
  }
  const { samples, noise, margin, reserve } = PROFILE[level];
  const gain = expectedGain(stocks, samples, rng).map(v => v + (noise ? (rng(2 * noise * 10 + 1) / 10 - noise) : 0));
  const worst = owned.sort((a, b) => gain[a] - gain[b])[0];
  if (worst !== undefined && gain[worst] < -(FEE + margin)) return { company: worst, side: 'sell' };
  const best = affordable.filter(i => seat.cash - stocks[i].price - FEE >= reserve).sort((a, b) => gain[b] - gain[a])[0];
  if (best !== undefined && gain[best] > FEE + margin) return { company: best, side: 'buy' };
  return null;
}
