export const GAME_NAME = 'Boom & Slump';

export const COMPANIES = [
  { name: 'Redcap Railways', ticker: 'RED', letter: 'A', symbol: '◆', colour: '#d9332b', ink: '#ffffff' },
  { name: 'Coalbank Mining', ticker: 'COL', letter: 'B', symbol: '▲', colour: '#22262b', ink: '#ffffff' },
  { name: 'Ivory Mills', ticker: 'IVO', letter: 'C', symbol: '●', colour: '#f2eee2', ink: '#22262b' },
  { name: 'Greenacre Farms', ticker: 'GRN', letter: 'D', symbol: '✚', colour: '#2f9a55', ink: '#ffffff' },
  { name: 'Bluewater Shipping', ticker: 'BLU', letter: 'E', symbol: '■', colour: '#2b6fd6', ink: '#ffffff' },
  { name: 'Goldleaf Tea', ticker: 'GLD', letter: 'F', symbol: '★', colour: '#f2c230', ink: '#22262b' },
] as const;

export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const FEE = 2;
export const GRACE_MS = 60_000;
export const CLOSE_MS = 12_000;
export const DEFAULTS = { cash: 500, target: 1000, rounds: 12, seconds: 0 };
export const TURN_TIMES = [0, 30, 45, 60, 90, 120];
export const SETTINGS = { cash: [100, 10_000], target: [101, 50_000], rounds: [1, 30] } as const;
export type Settings = typeof DEFAULTS;
/** price is in pounds (10–200), traveller is a track stop (see track.ts), moved is true once the colour die picks it this round. */
export type Stock = { price: number; traveller: number; moved: boolean; supply: number; total: number };
export type Player = { id: string; name: string; cash: number; lots: number[] };
export type PublicPlayer = Player & { wealth: number; online: boolean; awaySince: number | null };
export type Turn = { id: string; player: string; deadline: number | null };
export type News = { card: number; title: string; text: string; moves: { company: number; from: number; to: number; slump: boolean }[]; bonus?: { company: number; amount: number } };
export type Roll = { company: number; die: number; from: number; to: number; slump: boolean; news?: News };
export type Result = { winners: string[]; reason: 'target' | 'rounds'; wealth: number; rounds: number };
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
  order: string[];
  round: number; turn: Turn | null; nextAt: number | null; summary: Summary | null;
  result: Result | null; activity: Activity[]; sequence: number; match: string | null;
};
export type Command =
  | { type: 'settings'; settings: Settings; revision: number }
  | { type: 'start' | 'rematch' | 'claim'; revision: number }
  | { type: 'roll' | 'skip'; turn: string }
  | { type: 'trade'; turn: string; company: number; side: 'buy' | 'sell'; quantity: number; cash: number; price: number };

export const normaliseCode = (value: string) => value.toUpperCase().replace(/[\s-]/g, '');
export const displayCode = (code: string) => code.slice(0, 3) + '-' + code.slice(3);
export const money = (value: number) => (value < 0 ? '−£' : '£') + Math.abs(value).toLocaleString('en-GB');
export const signed = (value: number) => value > 0 ? '+' + value : String(value).replace('-', '−');
export const wealth = (player: Player, stocks: Stock[]) =>
  player.cash + player.lots.reduce((total, count, index) => total + count * stocks[index].price, 0);
export const initialStocks = (shares = 3): Stock[] =>
  COMPANIES.map(() => ({ price: 100, traveller: 10, moved: false, supply: shares, total: shares }));
