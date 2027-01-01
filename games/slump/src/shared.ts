export const PORTRAITS = 21;
export const GAME_NAME = 'Flutter';

// Lane order is also the order of the six faces on the company die.
export const COMPANIES = [
  { name: 'Redcap Railways', letter: 'A', colour: '#da4945', ink: '#ffffff' },
  { name: 'Coalbank Mining', letter: 'B', colour: '#292a2b', ink: '#ffffff' },
  { name: 'Ivory Mills', letter: 'C', colour: '#f2eee2', ink: '#22262b' },
  { name: 'Greenacre Farms', letter: 'D', colour: '#eca57e', ink: '#22262b' },
  { name: 'Bluewater Shipping', letter: 'E', colour: '#477ec4', ink: '#ffffff' },
  { name: 'Goldleaf Tea', letter: 'F', colour: '#f4ce43', ink: '#22262b' },
];

// An optional, separately supplied set of company names is shared by the server, game and TV.
// Limit the alphabet because names are also used in generated markup and accessible labels.
export function setCompanyNames(names: unknown) {
  if (!Array.isArray(names) || names.length !== COMPANIES.length ||
      !names.every(name => typeof name === 'string' && /^[A-Za-z][A-Za-z .-]{1,39}$/.test(name))) {
    throw new Error('Expected six company names in lane order');
  }
  COMPANIES.forEach((company, i) => { company.name = names[i]; });
}
if (typeof document !== 'undefined') {
  const names = document.querySelector<HTMLMetaElement>('meta[name="flutter-companies"]')?.content;
  if (names) setCompanyNames(names.split('|'));
}

export const BOT_LEVELS = ['easy', 'medium', 'hard', 'extreme'] as const;
export type BotLevel = typeof BOT_LEVELS[number];
export const BOT_NAMES: Record<BotLevel, string[]> = {
  easy: ['Penny', 'Toby', 'Mabel'], medium: ['Archie', 'Rosa', 'Wilf'],
  hard: ['Margot', 'Desmond', 'Ivy'], extreme: ['Sterling', 'Vera', 'Cornelius'],
};
export const levelName = (level: BotLevel) => level[0].toUpperCase() + level.slice(1);

export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const MAX_SEATS = 8;
export const FEE = 10;
export const GRACE_MS = 60_000;
export const CLOSE_MS = 12_000;
export const DEFAULTS = { cash: 300, target: 600, rounds: 12, seconds: 0 };
export const TURN_TIMES = [0, 30, 45, 60, 90, 120];
export const SETTINGS = { cash: [100, 10_000], target: [101, 50_000], rounds: [1, 30] } as const;
export type Settings = typeof DEFAULTS;
/** price is in pounds (10–200), traveller is a track stop (see track.ts), moved is true once the letter die picks it this round. */
export type Stock = { price: number; traveller: number; moved: boolean; supply: number; total: number };
export type Player = { id: string; portrait?: string | number; name: string; cash: number; lots: number[]; bot?: BotLevel };
export type PublicPlayer = Player & { wealth: number; online: boolean; awaySince: number | null };
export type Turn = { id: string; player: string; deadline: number | null; botAt?: number; botSteps?: number };
/**
 * What a market news card did. `moves` are traveller pegs; `prices` are price (parent) pegs, in stops, with `carried` set
 * when a traveller sitting on (or passed by) the price peg moved with it; `bonuses` are dividends paid straight away.
 */
export type News = {
  card: number; title: string; text: string;
  moves: { company: number; from: number; to: number; slump: boolean; reset?: boolean; jump?: number }[];
  prices?: { company: number; from: number; to: number; carried?: number }[];
  bonuses?: { company: number; amount: number }[];
};
/** `landed` is set when the traveller landed on a C lower down and shot up to the market news row (`to`). */
export type Roll = { company: number; die: number; from: number; to: number; slump: boolean; landed?: number; news?: News };
/** A market news card everyone is reading. Play waits until every human has closed it or `until` passes. */
export type Hold = { id: string; company: number; news: News; shownAt: number; until: number; acked: string[] };
/** `standings` is every player's final net worth, best first, for the end-of-match leaderboard. */
export type Standing = { id: string; wealth: number; cash: number; shares: number };
export type Result = { winners: string[]; reason: 'target' | 'rounds'; wealth: number; rounds: number; standings?: Standing[] };
export type Summary = {
  round: number; breakout: number;
  stocks: { old: number; price: number; stop: number; dividend: number; bankrupt: boolean }[];
  players: { id: string; before: number; after: number; payout: number }[];
};
export type Activity = {
  seq: number; round: number; type: 'trade' | 'roll' | 'close' | 'host' | 'start';
  text: string; move?: string; player?: string; roll?: Roll; summary?: Summary;
  trade?: { company: number; side: 'buy' | 'sell'; quantity: number; gross: number; fee: number; cash: number };
};
export type Snapshot = {
  code: string; revision: number; now: number; phase: 'lobby' | 'playing' | 'closing' | 'finished';
  settings: Settings; host: string; you: string; players: PublicPlayer[]; stocks: Stock[];
  order: string[]; public: boolean; hold: Hold | null;
  round: number; turn: Turn | null; nextAt: number | null; summary: Summary | null;
  result: Result | null; activity: Activity[]; sequence: number; match: string | null;
};
/**
 * What the TV page sees: the room as a spectator (`you` is empty) plus each round's closing net worth
 * and running totals for the whole match.
 */
export type Watch = Snapshot & {
  tv: {
    rounds: { round: number; wealth: Record<string, number> }[];
    stats: { slumps: number; news: number; traded: number; fees: number; dividends: number };
  };
};
export type PublicRoom = { code: string; host: string; players: number; bots: number };
export type Command =
  | { type: 'settings'; settings: Settings; revision: number }
  | { type: 'start' | 'rematch' | 'claim'; revision: number }
  | { type: 'add-bot'; level: BotLevel; revision: number }
  | { type: 'remove-bot'; seat: string; revision: number }
  | { type: 'visibility'; public: boolean; revision: number }
  | { type: 'roll' | 'skip'; turn: string }
  | { type: 'ack-news'; hold: string }
  | { type: 'trade'; turn: string; company: number; side: 'buy' | 'sell'; quantity: number; cash: number; price: number };

export const normaliseCode = (value: string) => value.toUpperCase().replace(/[\s-]/g, '');
export const displayCode = (code: string) => code.slice(0, 3) + '-' + code.slice(3);
export const money = (value: number) => (value < 0 ? '−£' : '£') + Math.abs(value).toLocaleString('en-GB');
export const signed = (value: number) => value > 0 ? '+' + value : String(value).replace('-', '−');
export const wealth = (player: Player, stocks: Stock[]) =>
  player.cash + player.lots.reduce((total, count, index) => total + count * stocks[index].price, 0);
export const initialStocks = (shares = 3): Stock[] =>
  COMPANIES.map(() => ({ price: 100, traveller: 10, moved: false, supply: shares, total: shares }));
export const iconSvg = (path: string, css = '') =>
  `<svg class="icon ${css}" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${path}"/></svg>`;
