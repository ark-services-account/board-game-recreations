import { COMPANIES } from './shared.ts';
import type { News, Stock } from './shared.ts';
import { moveTraveller, TOP } from './track.ts';

type Who = 'this' | 'random' | 'all' | 'others' | 'cheapest' | 'dearest';
type Card = { title: string; who: Who; steps?: number; bonus?: number };

// Drawn when a traveller lands on a news spot. "this" is the company whose traveller landed there.
const cards: Card[] = [
  { title: 'Record half-year profits', who: 'this', steps: 4 },
  { title: 'Takeover rumours', who: 'this', steps: 3 },
  { title: 'New contract signed', who: 'this', steps: 2 },
  { title: 'Chairman buys shares', who: 'this', steps: 2 },
  { title: 'Favourable press', who: 'this', steps: 1 },
  { title: 'Strike at the works', who: 'this', steps: -4 },
  { title: 'Fire at the main depot', who: 'this', steps: -3 },
  { title: 'Order cancelled', who: 'this', steps: -2 },
  { title: 'Director resigns', who: 'this', steps: -2 },
  { title: 'Poor quarterly figures', who: 'this', steps: -1 },
  { title: 'Special dividend declared', who: 'this', bonus: 10 },
  { title: 'Bonus payout to shareholders', who: 'this', bonus: 5 },
  { title: 'Rival goes into liquidation', who: 'random', steps: 3 },
  { title: 'Export licence granted', who: 'random', steps: 2 },
  { title: 'Royal visit to the factory', who: 'random', steps: 2 },
  { title: 'Bumper harvest reported', who: 'random', steps: 1 },
  { title: 'Fraud inquiry opened', who: 'random', steps: -4 },
  { title: 'Product recall', who: 'random', steps: -3 },
  { title: 'Floods hit supply routes', who: 'random', steps: -2 },
  { title: 'Price war breaks out', who: 'random', steps: -1 },
  { title: 'Bank rate cut', who: 'all', steps: 2 },
  { title: 'Trade boom', who: 'all', steps: 1 },
  { title: 'General election jitters', who: 'all', steps: -1 },
  { title: 'Bank rate raised', who: 'all', steps: -2 },
  { title: 'Investors pile in elsewhere', who: 'others', steps: 1 },
  { title: 'Sector scandal spreads', who: 'others', steps: -1 },
  { title: 'Bargain hunters return', who: 'cheapest', steps: 3 },
  { title: 'Rescue loan agreed', who: 'cheapest', steps: 2 },
  { title: 'Profit-taking on the leader', who: 'dearest', steps: -3 },
  { title: 'Market favourite disappoints', who: 'dearest', steps: -2 },
  { title: 'Quiet day on the exchange', who: 'this', steps: 0 },
  { title: 'Analysts sit on the fence', who: 'all', steps: 0 },
];

export const newsDeck = () => cards.map((_, index) => index);
export const cardCount = cards.length;

const plural = (n: number) => Math.abs(n) === 1 ? 'space' : 'spaces';
export function describe(card: Card, company: number, picked: number[]) {
  const names = picked.map(i => COMPANIES[i].name);
  const list = names.length === COMPANIES.length ? 'Every company' : names.join(', ') || 'No company';
  if (card.bonus) return COMPANIES[company].name + ' pays £' + card.bonus + ' per share to its holders.';
  if (!card.steps) return 'No pegs move.';
  return list + (card.steps > 0 ? ' moves up ' : ' moves down ') + Math.abs(card.steps) + ' ' + plural(card.steps) + '.';
}

/** Applies the card to `stocks` (travellers only) and reports what happened. Uses `rng` for random picks. */
export function drawNews(index: number, company: number, stocks: Stock[], rng: (max: number) => number): News {
  const card = cards[index];
  const all = stocks.map((_, i) => i);
  let picked: number[];
  if (card.bonus || card.who === 'this') picked = [company];
  else if (card.who === 'all') picked = all;
  else if (card.who === 'others') picked = all.filter(i => i !== company);
  else if (card.who === 'random') picked = [all[rng(all.length)]];
  else {
    const prices = stocks.map(s => s.price);
    const best = card.who === 'cheapest' ? Math.min(...prices) : Math.max(...prices);
    const tied = all.filter(i => prices[i] === best);
    picked = [tied[rng(tied.length)]];
  }
  const news: News = { card: index, title: card.title, text: describe(card, company, picked), moves: [] };
  if (card.bonus) {
    news.bonus = { company, amount: card.bonus };
    return news;
  }
  if (!card.steps) return news;
  for (const i of picked) {
    const from = stocks[i].traveller;
    if (from === TOP) continue;
    const { to, slump } = moveTraveller(from, card.steps);
    stocks[i].traveller = to;
    news.moves.push({ company: i, from, to, slump });
  }
  return news;
}
