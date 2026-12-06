export const GAME_NAME = 'Hotel Hustle';

/**
 * The road is a loop of 29 squares (1–29). Square 0 is the Start apron: everyone begins there, and nobody can stop
 * on it again. Travel runs 1 → 29 → 1. `in` is the side of the road inside the loop, `out` the side outside it.
 */
export type SquareKind = 'start' | 'buy' | 'permit' | 'build' | 'door';
export type Side = 'in' | 'out';
export const LOOP = 29;
/** The red line (hangar, bank pays £2,000) lies between squares 7 and 8; the yellow line (control tower, buy entrances) between 21 and 22. */
export const RED_AFTER = 7;
export const YELLOW_AFTER = 21;
export const BANK_INCOME = 2000;

export const SQUARES: SquareKind[] = [
  'start',
  'buy', 'permit', 'buy', 'permit', 'door', 'buy', 'permit', // 1–7, then the red line
  'buy', 'build', 'permit', 'buy', 'buy', 'permit', 'door', 'buy', 'permit', 'buy', 'permit', 'buy', 'build', 'permit', // 8–21, then the yellow line
  'buy', 'permit', 'door', 'buy', 'permit', 'buy', 'permit', 'permit', // 22–29
];

export const SQUARE_NAMES: Record<SquareKind, string> = {
  start: 'Start', buy: 'Buy land', permit: 'Planning permit', build: 'Free building', door: 'Free entrance',
};

export type SiteDef = {
  id: string; name: string; short: string; colour: string; ink: string;
  land: number; buyback: number; entrance: number;
  /** Cost of each building stage, in the order they must be built. */
  stages: number[]; stageNames: string[];
  facility: { name: string; cost: number };
  /** Price of one night with 1, 2, … all stages built, then with the facility added. */
  rates: number[]; facilityRate: number;
  side: Side; squares: number[];
  /** Road squares along this site's frontage where an entrance may not go (yellow-and-black kerb). */
  striped: number[];
  blurb: string;
};

// Eight sites, cheapest first. The figures are this game's own, tuned by simulated bot games.
export const SITES: SiteDef[] = [
  {
    id: 'lighthouse', name: 'Lighthouse Inn', short: 'Lighthouse', colour: '#e5533d', ink: '#ffffff',
    land: 600, buyback: 300, entrance: 100, stages: [1700], stageNames: ['Lighthouse and inn'],
    facility: { name: 'Harbour pier', cost: 300 }, rates: [350], facilityRate: 550,
    side: 'out', squares: [2, 3, 4], striped: [], blurb: 'One building, and it pays well from the first night.',
  },
  {
    id: 'riverboat', name: 'Riverboat Rooms', short: 'Riverboat', colour: '#2b7bb9', ink: '#ffffff',
    land: 1000, buyback: 500, entrance: 100, stages: [2000, 1500, 1300], stageNames: ['Hull and lower deck', 'Upper deck', 'Paddle wheel and funnels'],
    facility: { name: 'Lantern jetty', cost: 500 }, rates: [100, 150, 250], facilityRate: 450,
    side: 'in', squares: [27, 28, 29, 1], striped: [29], blurb: 'A paddle steamer moored in the lake by Start.',
  },
  {
    id: 'treetop', name: 'Treetop Lodge', short: 'Treetop', colour: '#3f8f46', ink: '#ffffff',
    land: 1500, buyback: 750, entrance: 150, stages: [2300, 1100, 700], stageNames: ['Great oak lodge', 'Second treehouse', 'Third treehouse'],
    facility: { name: 'Rope-bridge trail', cost: 1000 }, rates: [100, 200, 300], facilityRate: 500,
    side: 'in', squares: [4, 5, 6, 7, 8, 9], striped: [8], blurb: 'Cabins in the canopy, joined by rope bridges.',
  },
  {
    id: 'windmill', name: 'Windmill Farm Stay', short: 'Windmill', colour: '#d9a21b', ink: '#22262b',
    land: 2000, buyback: 1000, entrance: 150, stages: [2500, 1300, 1200], stageNames: ['Farmhouse', 'Barn suites', 'Windmill'],
    facility: { name: 'Sunflower maze', cost: 1800 }, rates: [100, 150, 300], facilityRate: 550,
    side: 'out', squares: [22, 23, 24, 25], striped: [24], blurb: 'Hay, sails and a sunflower maze beside the control tower.',
  },
  {
    id: 'volcano', name: 'Volcano Spa', short: 'Volcano', colour: '#b8452a', ink: '#ffffff',
    land: 2400, buyback: 1200, entrance: 200, stages: [3500, 2500, 1800, 1700], stageNames: ['Lava-stone lodge', 'Bathhouse', 'Steam pavilion', 'Volcano suites'],
    facility: { name: 'Hot-spring pools', cost: 2800 }, rates: [150, 300, 350, 500], facilityRate: 650,
    side: 'in', squares: [11, 12, 13, 14, 15], striped: [], blurb: 'Warm pools at the foot of a sleeping volcano.',
  },
  {
    id: 'castle', name: 'Castle Keep', short: 'Castle', colour: '#7a7f8c', ink: '#ffffff',
    land: 2600, buyback: 1300, entrance: 200, stages: [3600, 2700, 1900, 1800], stageNames: ['Keep', 'East tower', 'West tower', 'Gatehouse and walls'],
    facility: { name: 'Moat garden', cost: 3200 }, rates: [200, 400, 600, 800], facilityRate: 1100,
    side: 'out', squares: [9, 10, 11, 12], striped: [], blurb: 'Every stage adds a star. The priciest stay on the board.',
  },
  {
    id: 'neon', name: 'Neon Capsule Tower', short: 'Neon', colour: '#8e44c9', ink: '#ffffff',
    land: 2500, buyback: 1250, entrance: 200, stages: [3200, 2300, 1800, 1800, 1700], stageNames: ['Ground pods', 'Second block', 'Third block', 'Fourth block', 'Sky lounge'],
    facility: { name: 'Rooftop arcade', cost: 3800 }, rates: [150, 300, 300, 350, 450], facilityRate: 750,
    side: 'in', squares: [17, 18, 19, 20], striped: [20], blurb: 'Stacked sleeping pods that glow after dark.',
  },
  {
    id: 'observatory', name: 'Observatory Dome', short: 'Observatory', colour: '#22325c', ink: '#ffffff',
    land: 2700, buyback: 1350, entrance: 250, stages: [3400, 2600, 2400, 1800, 1700], stageNames: ['Visitor dome', 'Twin domes', 'Telescope hall', 'Star suites', 'Great telescope'],
    facility: { name: 'Planetarium', cost: 2600 }, rates: [200, 300, 400, 500, 650], facilityRate: 1000,
    side: 'out', squares: [15, 16, 17, 18, 19], striped: [], blurb: 'Sleep under the stars, quite literally.',
  },
];

/** Which sites border each square, as [site index, side]. Index 0 (Start) borders nothing. */
export const FRONTAGE: [number, Side][][] = SQUARES.map((_, square) =>
  SITES.flatMap((site, index) => site.squares.includes(square) ? [[index, site.side] as [number, Side]] : []));

export const PLAYER_COLOURS = [
  { name: 'Red', hex: '#e2453c' }, { name: 'Teal', hex: '#1f9e95' },
  { name: 'Gold', hex: '#e8a917' }, { name: 'Violet', hex: '#7c4dd8' },
] as const;

/** The planning die: three green faces (build at list price), one red (refused), one free, one double price. */
export type PermitFace = 'green' | 'red' | 'free' | 'double';
export const PERMIT_FACES: PermitFace[] = ['green', 'green', 'green', 'red', 'free', 'double'];

export const BOT_LEVELS = ['easy', 'medium', 'hard'] as const;
export type BotLevel = typeof BOT_LEVELS[number];
export const BOT_NAMES: Record<BotLevel, string[]> = {
  easy: ['Penny', 'Toby', 'Mabel'], medium: ['Archie', 'Rosa', 'Wilf'], hard: ['Margot', 'Desmond', 'Ivy'],
};
export const levelName = (level: BotLevel) => level[0].toUpperCase() + level.slice(1);

export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const MAX_SEATS = 4;
export const GRACE_MS = 60_000;
export const AUCTION_MS = 15_000;
export const AUCTION_TAIL_MS = 4_000;
export const DEFAULTS = { cash: 12_000, seconds: 0, minutes: 0 };
export const TURN_TIMES = [0, 30, 45, 60, 90, 120];
export const GAME_LENGTHS = [0, 30, 45, 60, 90];
export const CASH_RANGE = [5_000, 30_000] as const;
export type Settings = typeof DEFAULTS;

export type Player = {
  id: string; name: string; cash: number; colour: number; pos: number; out: boolean; bot?: BotLevel;
};
export type PublicPlayer = Player & { worth: number; online: boolean; awaySince: number | null };
/** `built` counts building stages (0 = bare land). `bought` is the turn number it was bought, so it cannot be built on that turn. */
export type SiteState = { owner: string | null; built: number; facility: boolean; bought: number };

export type Debt = {
  amount: number; creditor: string | null; reason: 'rent' | 'permit';
  /** The plot a double-price permit is for: it cannot be auctioned to pay for itself. */
  keep?: number;
  /** For a permit: how many stages are waiting to be built once the money is found. */
  build?: { site: number; count: number };
};
export type Auction = {
  id: string; site: number; seller: string; startedAt: number; endsAt: number;
  high: { player: string; amount: number } | null; bids: number;
  /** When the bots next weigh up a bid (server only; harmless to show). */
  botAt?: number;
};
export type Phase = 'roll' | 'act' | 'debt' | 'auction';
export type Turn = {
  id: string; player: string; number: number; phase: Phase; deadline: number | null; botAt?: number;
  /** Set once the movement die has been rolled this turn. */
  die?: number; extra?: boolean;
  /** The landing square's own action has been used or passed. */
  squareDone?: boolean;
  /** Sites that may still buy one paid entrance after crossing the yellow line this turn. */
  doors?: number[];
  debt?: Debt | null;
};

export type Roll = { die: number; from: number; to: number; path: number[]; bumped: boolean; red: boolean; yellow: boolean };
export type Stay = { site: number; owner: string; square: number; nights: number; rate: number; amount: number };
export type PermitRoll = { site: number; count: number; face: PermitFace; cost: number; built: number };

export type Activity = {
  seq: number; turn: number; text: string; player?: string;
  type: 'start' | 'roll' | 'income' | 'stay' | 'buy' | 'permit' | 'build' | 'facility' | 'door' | 'auction' | 'sold' | 'out' | 'end' | 'host' | 'pass';
  roll?: Roll; stay?: Stay; permit?: PermitRoll;
  site?: number; square?: number; amount?: number; from?: string | null; to?: string | null;
};
export type Standing = { id: string; worth: number; cash: number; sites: number; out: boolean; place: number };
export type Result = { winners: string[]; reason: 'last' | 'time'; standings: Standing[]; turns: number };
export type Snapshot = {
  code: string; revision: number; now: number; phase: 'lobby' | 'playing' | 'finished';
  settings: Settings; host: string; you: string; players: PublicPlayer[]; sites: SiteState[];
  doors: number[]; ready: number[]; order: string[]; public: boolean; turn: Turn | null; auction: Auction | null;
  endsAt: number | null; result: Result | null; activity: Activity[]; sequence: number; match: string | null;
};
export type PublicRoom = { code: string; host: string; players: number; bots: number };
export type Command =
  | { type: 'settings'; settings: Settings; revision: number }
  | { type: 'start' | 'rematch' | 'claim'; revision: number }
  | { type: 'add-bot'; level: BotLevel; revision: number }
  | { type: 'remove-bot'; seat: string; revision: number }
  | { type: 'visibility'; public: boolean; revision: number }
  | { type: 'roll' | 'end' | 'pass' | 'skip'; turn: string }
  | { type: 'buy'; turn: string; site: number }
  | { type: 'permit'; turn: string; site: number; count: number }
  | { type: 'free-build'; turn: string; site: number }
  | { type: 'door'; turn: string; site: number; square: number; paid: boolean }
  | { type: 'facility'; turn: string; site: number }
  | { type: 'sell'; turn: string; site: number }
  | { type: 'bid'; auction: string; amount: number };

export const normaliseCode = (value: string) => value.toUpperCase().replace(/[\s-]/g, '');
export const displayCode = (code: string) => code.slice(0, 3) + '-' + code.slice(3);
export const money = (value: number) => (value < 0 ? '−£' : '£') + Math.abs(value).toLocaleString('en-GB');

/** Price of one night at a site as it stands (0 with no building). */
export function nightly(index: number, state: SiteState) {
  const site = SITES[index];
  if (!state.built) return 0;
  return state.facility ? site.facilityRate : site.rates[state.built - 1];
}

/** Star rating shown on the deed: one star per distinct nightly price reached. */
export function stars(index: number, state: { built: number; facility: boolean }) {
  const site = SITES[index];
  if (!state.built) return 0;
  const levels = [...new Set([...site.rates, site.facilityRate])].sort((a, b) => a - b);
  return levels.indexOf(state.facility ? site.facilityRate : site.rates[state.built - 1]) + 1;
}

/** What a site is worth at cost: land, the stages built and the facility. Entrances count at their price. */
export function siteValue(index: number, state: SiteState, doors: number[]) {
  const site = SITES[index];
  const entrances = doors.filter(owner => owner === index).length;
  return site.land + site.stages.slice(0, state.built).reduce((a, b) => a + b, 0) +
    (state.facility ? site.facility.cost : 0) + entrances * site.entrance;
}

export function worth(player: Player, sites: SiteState[], doors: number[]) {
  return player.cash + sites.reduce((total, state, index) => total + (state.owner === player.id ? siteValue(index, state, doors) : 0), 0);
}

/** The next square from `pos`: Start (0) leads to 1, and 29 wraps back to 1. */
export const nextSquare = (pos: number) => pos >= LOOP ? 1 : pos + 1;

/** Squares where `site` could have an entrance: along its frontage, not striped, and not already taken. */
export function doorSquares(index: number, doors: number[]) {
  const site = SITES[index];
  return site.squares.filter(square => !site.striped.includes(square) && doors[square] === -1);
}

/** The parts of a game the eligibility rules look at, so the server and the page share one set of rules. */
export type Table = { sites: SiteState[]; doors: number[]; turn: Turn | null; ready?: number[] };
export type Offer = { site: number; price: number; seller: string | null };
const ownedSites = (table: Table, id: string) => table.sites.flatMap((state, index) => state.owner === id ? [index] : []);

/** Sites the player may buy from square `pos`, with the price and who gets paid. */
export function offers(table: Table, id: string, pos: number): Offer[] {
  if (SQUARES[pos] !== 'buy') return [];
  return FRONTAGE[pos].flatMap(([index]): Offer[] => {
    const state = table.sites[index];
    if (!state.owner) return [{ site: index, price: SITES[index].land, seller: null }];
    if (state.owner !== id && state.built === 0) return [{ site: index, price: SITES[index].buyback, seller: state.owner }];
    return [];
  });
}

/** Sites the player can build on this turn: owned, not bought this turn, not finished (or, with `facility`, facility missing). */
export function buildableSites(table: Table, id: string, facility = false) {
  const number = table.turn?.number ?? 0;
  return ownedSites(table, id).filter(index => {
    const state = table.sites[index];
    if (state.bought >= number) return false;
    return state.built < SITES[index].stages.length || (facility && !state.facility);
  });
}

/** Finished sites whose facility can be bought: every building was up before this turn began. */
export function facilitySites(table: Table, id: string) {
  const number = table.turn?.number ?? 0;
  return ownedSites(table, id).filter(index => {
    const state = table.sites[index];
    return state.built === SITES[index].stages.length && !state.facility && (table.ready?.[index] ?? 0) < number;
  });
}

/** Sites that could take an entrance now: built on, with a free, unstriped square along the frontage. */
export function doorSites(table: Table, id: string) {
  return ownedSites(table, id).filter(index => table.sites[index].built > 0 && doorSquares(index, table.doors).length > 0);
}

export const iconSvg = (path: string, css = '') =>
  `<svg class="icon ${css}" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${path}"/></svg>`;
