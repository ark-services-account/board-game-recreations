export const PORTRAITS = 21;
export const GAME_NAME = 'Flutter';

// Icons are 24×24 SVG paths drawn with the even-odd fill rule, so the same path works in HTML and on the 3D board.
export const ICONS = {
  train: 'M7 2h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3l2 4h-2.4l-2-4H9.4l-2 4H5l2-4a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3ZM7 5v5h10V5H7Zm1 7.5a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3Zm8 0a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3Z',
  gem: 'M6 3h12l4 6-10 12L2 9l4-6Zm1.2 2L5.1 8.2h3.6L10.2 5H7.2Zm6.6 0 1.5 3.2h3.6L16.8 5h-3ZM12 5.6 10.6 8.2h2.8L12 5.6ZM5.4 10.2l4.9 6-1.8-6H5.4Zm5.2 0L12 15l1.4-4.8h-2.8Zm4.9 0-1.8 6 4.9-6h-3.1Z',
  factory: 'M2 22V10l6 3.5V10l6 3.5V3h4.5l1.5 19H2Zm3-5v2.5h2.5V17H5Zm5 0v2.5h2.5V17H10Zm5 0v2.5h2.5V17H15Z',
  sprout: 'M11 11h2v11h-2V11Zm1 1.5C6.8 12.5 3.5 9.4 3.5 4c5.4 0 8.5 3.3 8.5 8.5Zm0-2.5c0-5.4 3.1-8.5 8.5-8.5 0 5.4-3.3 8.5-8.5 8.5Z',
  ship: 'M2 14h20l-3.5 6.5h-13L2 14Zm4-1.5V7.5h12v5H6Zm2-3.5v2h2V9H8Zm3 0v2h2V9h-2Zm3 0v2h2V9h-2ZM10 6V2h3v4h-3Z',
  cup: 'M3 9h13v4.5A6.5 6.5 0 0 1 9.5 20A6.5 6.5 0 0 1 3 13.5V9Zm13.5 1h1.2a3.3 3.3 0 0 1 0 6.6h-2.1c.4-.6.7-1.3.9-2h1.2a1.3 1.3 0 0 0 0-2.6h-1.2V10ZM2 21h16v1.6H2V21ZM7 2.5h1.6V7H7V2.5Zm3.5-1h1.6V7h-1.6V1.5Z',
} as const;

export const COMPANIES = [
  { name: 'Redcap Railways', ticker: 'RED', letter: 'A', icon: ICONS.train, colour: '#d9332b', ink: '#ffffff' },
  { name: 'Coalbank Mining', ticker: 'COL', letter: 'B', icon: ICONS.gem, colour: '#22262b', ink: '#ffffff' },
  { name: 'Ivory Mills', ticker: 'IVO', letter: 'C', icon: ICONS.factory, colour: '#f2eee2', ink: '#22262b' },
  { name: 'Greenacre Farms', ticker: 'GRN', letter: 'D', icon: ICONS.sprout, colour: '#2f9a55', ink: '#ffffff' },
  { name: 'Bluewater Shipping', ticker: 'BLU', letter: 'E', icon: ICONS.ship, colour: '#2b6fd6', ink: '#ffffff' },
  { name: 'Goldleaf Tea', ticker: 'GLD', letter: 'F', icon: ICONS.cup, colour: '#f2c230', ink: '#22262b' },
] as const;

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
export const DEFAULTS = { cash: 500, target: 1000, rounds: 12, seconds: 0 };
export const TURN_TIMES = [0, 30, 45, 60, 90, 120];
export const SETTINGS = { cash: [100, 10_000], target: [101, 50_000], rounds: [1, 30] } as const;
export type Settings = typeof DEFAULTS;
/** price is in pounds (10–200), traveller is a track stop (see track.ts), moved is true once the colour die picks it this round. */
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
/** `landed` is set when the traveller landed on an M lower down and shot up to the market news row (`to`). */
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
