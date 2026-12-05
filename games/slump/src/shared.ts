export const COMPANIES = [
  { name: 'Bracken Rail', ticker: 'BRK', symbol: '◆', colour: '#eeb95d', sector: 'Transport' },
  { name: 'Tern Current', ticker: 'TRN', symbol: '▲', colour: '#62d6b3', sector: 'Tidal power' },
  { name: 'Quill Circuit', ticker: 'QLL', symbol: '✳', colour: '#ac9dff', sector: 'Electronics' },
  { name: 'Morrow Loom', ticker: 'MRW', symbol: '●', colour: '#f79294', sector: 'Textiles' },
  { name: 'Glassroot Labs', ticker: 'GLR', symbol: '■', colour: '#86c4fa', sector: 'Horticulture' },
] as const;

export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const LOTS = 24;
export const FEE = 2;
export const GRACE_MS = 60_000;
export const CLOSE_MS = 12_000;
export const DEFAULTS = { cash: 500, target: 1000, rounds: 12, seconds: 45 };
export const TURN_TIMES = [0, 15, 30, 45, 60, 90];
export const SETTINGS = { cash: [100, 10_000], target: [101, 50_000], rounds: [1, 30] } as const;
export type Settings = typeof DEFAULTS & { news?: 'standard' | 'calm' | 'volatile' };
export type Stock = { price: number; momentum: number; supply: number; traveller?: number; total?: number };
export type Player = { id: string; name: string; cash: number; lots: number[] };
export type PublicPlayer = Player & { wealth: number; online: boolean; awaySince: number | null };
export type Turn = { id: string; player: string; deadline: number | null };
export type Roll = { company: number; movement: number; die?: number; stop?: number };
export type Result = { winners: string[]; reason: 'target' | 'rounds'; wealth: number; rounds: number };
export type Summary = {
  round: number;
  event: { name: string; company: number; movement: number; applied: number[]; selected?: number[]; called?: number[] };
  stocks: { old: number; price: number; momentum: number; dividend: number; pegMove?: number; rate?: number }[];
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
  order?: string[];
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
export const money = (value: number) => '£' + value.toLocaleString('en-GB');
export const signed = (value: number) => value > 0 ? '+' + value : String(value).replace('-', '−');
export const wealth = (player: Player, stocks: Stock[]) =>
  player.cash + player.lots.reduce((total, count, index) => total + count * stocks[index].price, 0);
export const initialStocks = (): Stock[] => COMPANIES.map(() => ({ price: 100, momentum: 0, supply: LOTS }));
