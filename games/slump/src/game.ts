import { randomInt, randomUUID } from 'node:crypto';
import { CLOSE_MS, COMPANIES, DEFAULTS, FEE, GRACE_MS, LOTS, SETTINGS, TURN_TIMES, initialStocks, money, signed, wealth } from './shared.ts';
import type { Activity, Command, Player, Result, Settings, Snapshot, Stock, Summary, Turn } from './shared.ts';

export class GameError extends Error {
  readonly status: number;
  constructor(message: string, status = 409) {
    super(message);
    this.status = status;
  }
}

export type Seat = Player & { digest: string; lastSeen: number };
export type Room = {
  code: string; revision: number; updated: number; phase: Snapshot['phase']; settings: Settings;
  host: string; players: Seat[]; stocks: Stock[]; order: string[]; cursor: number;
  round: number; turn: Turn | null; nextAt: number | null; summary: Summary | null;
  result: Result | null; deck: number[]; sequence: number; match: string | null;
};

export type Ledger = {
  round: number; move: string; kind: 'buy' | 'sell' | 'fee' | 'dividend' | 'settlement';
  player?: string; company?: number; cash?: number; lots?: number; summary?: Summary;
};
export type Changes = { activity: Activity[]; ledger: Ledger[] };
export type Random = (max: number) => number;

const EVENTS = [
  { name: 'The opening bell draws a crowd', target: 'all', movement: 1 },
  { name: 'Overnight freight bottleneck', target: 'all', movement: -1 },
  { name: 'A surprise export order', target: 'random', movement: 2 },
  { name: 'Equipment recall', target: 'random', movement: -2 },
  { name: 'New coastal energy tender', target: 1, movement: 2 },
  { name: 'Signal box overhaul', target: 0, movement: -2 },
  { name: 'Independent chip award', target: 2, movement: 2 },
  { name: 'Specialist dye shortage', target: 3, movement: -1 },
  { name: 'A bumper seed trial', target: 4, movement: 2 },
  { name: 'The credit desk tightens terms', target: 'all', movement: -2 },
] as const;
export const MOVES = [-2, -1, 0, 1, 1, 2] as const;
export const OFFLINE_MS = 16_000;

export const online = (seat: Seat, now: number) => now < seat.lastSeen + OFFLINE_MS;
export const awaySince = (seat: Seat, now: number) => online(seat, now) ? null : seat.lastSeen + OFFLINE_MS;
export const expired = (seat: Seat, now: number) => now >= seat.lastSeen + OFFLINE_MS + GRACE_MS;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));
const nameOf = (index: number) => COMPANIES[index]?.name ?? 'the whole market';

function shuffled<T>(values: T[], rng: Random) {
  const copy = [...values];
  for (let index = copy.length - 1; index > 0; index--) {
    const swap = rng(index + 1);
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

export function settingsFrom(input: unknown): Settings {
  if (!input || typeof input !== 'object') throw new GameError('Enter valid room settings.', 400);
  const { cash, target, rounds, seconds } = input as Settings;
  for (const [field, value, label] of [
    ['cash', cash, 'Starting cash'], ['target', target, 'Target wealth'], ['rounds', rounds, 'Maximum rounds'],
  ] as const) {
    const [min, max] = SETTINGS[field];
    if (!Number.isInteger(value) || value < min || value > max) {
      throw new GameError(label + ' must be between ' + min + ' and ' + max + '.', 400);
    }
  }
  if (target <= cash) throw new GameError('Target wealth must exceed starting cash.', 400);
  if (!TURN_TIMES.includes(seconds)) throw new GameError('Choose an available turn time.', 400);
  return { cash, target, rounds, seconds };
}

export function createRoom(code: string, seat: Seat, now: number): Room {
  return {
    code, host: seat.id, players: [seat], updated: now, revision: 1, phase: 'lobby', settings: { ...DEFAULTS },
    stocks: initialStocks(), order: [], cursor: 0, round: 0, turn: null, nextAt: null, summary: null,
    result: null, deck: [], sequence: 0, match: null,
  };
}

function log(room: Room, changes: Changes, item: Omit<Activity, 'seq' | 'round'>) {
  changes.activity.push({ ...item, seq: ++room.sequence, round: room.round });
}

function openTurn(room: Room, now: number) {
  const index = (room.round - 1 + room.cursor) % room.order.length;
  room.turn = {
    id: randomUUID(), player: room.order[index],
    deadline: room.settings.seconds ? now + room.settings.seconds * 1000 : null,
  };
}

function start(room: Room, changes: Changes, now: number, rng: Random) {
  room.phase = 'playing';
  room.match = randomUUID();
  room.round = 1;
  room.cursor = 0;
  room.summary = null;
  room.result = null;
  room.nextAt = null;
  room.order = shuffled(room.players.map(seat => seat.id), rng);
  room.stocks = initialStocks();
  room.deck = shuffled(EVENTS.map((_, index) => index), rng);
  for (const player of room.players) {
    player.cash = room.settings.cash;
    player.lots = Array(COMPANIES.length).fill(0);
  }
  openTurn(room, now);
  log(room, changes, { type: 'start', text: 'The opening bell rings. Trading begins.' });
}

function trade(room: Room, actor: Seat, command: Extract<Command, { type: 'trade' }>, move: string, changes: Changes) {
  const { company, side, quantity } = command;
  if (!Number.isInteger(company) || company < 0 || company >= COMPANIES.length ||
      !Number.isInteger(quantity) || quantity < 1 || quantity > LOTS || (side !== 'buy' && side !== 'sell')) {
    throw new GameError('Choose a company and enter a whole number of lots from 1 to 24.', 400);
  }
  const stock = room.stocks[company];
  if (actor.cash !== command.cash || stock.price !== command.price) {
    throw new GameError('Your cash or the price changed. Review a fresh quote.');
  }
  const gross = quantity * stock.price;
  const lots = side === 'buy' ? quantity : -quantity;
  const cash = side === 'buy' ? -gross : gross;
  if (lots > stock.supply) throw new GameError('The exchange has fewer lots available.');
  if (actor.lots[company] + lots < 0) throw new GameError('Your portfolio has fewer lots to sell.');
  if (actor.cash + cash - FEE < 0) throw new GameError('You do not have enough cash including the order fee.');
  stock.supply -= lots;
  actor.lots[company] += lots;
  actor.cash += cash - FEE;
  changes.ledger.push(
    { round: room.round, move, kind: side, player: actor.id, company, cash, lots },
    { round: room.round, move, kind: 'fee', player: actor.id, company, cash: -FEE },
  );
  log(room, changes, {
    type: 'trade', move, player: actor.id, trade: { company, side, quantity, gross, fee: FEE, cash: actor.cash },
    text: actor.name + (side === 'buy' ? ' bought ' : ' sold ') + quantity + ' × ' + COMPANIES[company].ticker +
      ' for ' + money(gross) + ' · ' + money(FEE) + ' fee',
  });
}

function applyMovement(room: Room, company: number, movement: number) {
  return room.stocks.map((stock, index) => {
    if (company !== COMPANIES.length && company !== index) return 0;
    const next = clamp(stock.momentum + movement, -4, 4);
    const applied = next - stock.momentum;
    stock.momentum = next;
    return applied;
  });
}

function settle(room: Room, now: number, rng: Random, changes: Changes, move: string) {
  if (!room.deck.length) room.deck = shuffled(EVENTS.map((_, index) => index), rng);
  const card = EVENTS[room.deck.shift()!];
  const company = card.target === 'random' ? rng(COMPANIES.length)
    : card.target === 'all' ? COMPANIES.length : card.target;
  const applied = applyMovement(room, company, card.movement);
  const before = room.players.map(seat => wealth(seat, room.stocks));
  const stocks = room.stocks.map(stock => {
    const old = stock.price;
    stock.price = clamp(old + 10 * stock.momentum, 20, 300);
    const info = { old, price: stock.price, momentum: stock.momentum, dividend: 3 * Math.max(0, stock.momentum) };
    stock.momentum = 0;
    return info;
  });
  const players = room.players.map((player, index) => {
    let payout = 0;
    stocks.forEach((stock, companyIndex) => {
      const cash = player.lots[companyIndex] * stock.dividend;
      if (!cash) return;
      payout += cash;
      changes.ledger.push({ round: room.round, move, kind: 'dividend', company: companyIndex, player: player.id, cash });
    });
    player.cash += payout;
    return { id: player.id, before: before[index], after: wealth(player, room.stocks), payout };
  });
  const summary = { round: room.round, event: { name: card.name, company, movement: card.movement, applied }, stocks, players };
  room.summary = summary;
  changes.ledger.push({ round: room.round, move, kind: 'settlement', summary });
  log(room, changes, {
    type: 'close', move, summary,
    text: card.name + ' · ' + nameOf(company) + ' ' + signed(card.movement) + ' momentum',
  });
  const highest = Math.max(...players.map(player => player.after));
  if (highest >= room.settings.target || room.round >= room.settings.rounds) {
    room.result = {
      wealth: highest, winners: players.filter(player => player.after === highest).map(player => player.id),
      reason: highest >= room.settings.target ? 'target' : 'rounds', rounds: room.round,
    };
    room.phase = 'finished';
  } else {
    room.phase = 'closing';
    room.nextAt = now + CLOSE_MS;
  }
  room.turn = null;
}

function endTurn(room: Room, now: number, rng: Random, changes: Changes, move: string, reason: string) {
  const actor = room.players.find(player => player.id === room.turn!.player)!;
  const roll = { company: rng(COMPANIES.length + 1), movement: MOVES[rng(MOVES.length)] };
  const applied = applyMovement(room, roll.company, roll.movement);
  log(room, changes, {
    type: 'roll', move, player: actor.id, roll,
    text: actor.name + ' rolled ' + nameOf(roll.company) + ' ' + signed(roll.movement) +
      (applied.some((amount, index) => (roll.company === index || roll.company === COMPANIES.length) && amount !== roll.movement)
        ? ' (limited by the momentum cap)' : '') + reason,
  });
  room.cursor++;
  if (room.cursor >= room.order.length) settle(room, now, rng, changes, move);
  else openTurn(room, now);
}

export function advance(room: Room, now: number, changes: Changes, rng: Random = randomInt) {
  if (room.phase === 'closing' && room.nextAt !== null && room.nextAt <= now) {
    room.phase = 'playing';
    room.nextAt = null;
    room.round++;
    room.cursor = 0;
    openTurn(room, now);
    return true;
  }
  if (room.turn?.deadline != null && room.turn.deadline <= now) {
    endTurn(room, now, rng, changes, room.turn.id, ' · time expired');
    return true;
  }
  return false;
}

export function act(room: Room, actor: Seat, command: Command, move: string, now: number, changes: Changes, rng: Random = randomInt) {
  if ('revision' in command && command.revision !== room.revision) throw new GameError('The room changed. Review the latest state and try again.');
  if (command.type === 'claim') {
    const host = room.players.find(player => player.id === room.host)!;
    if (!expired(host, now) || !online(actor, now)) throw new GameError('The host still has their seat and controls.');
    room.host = actor.id;
    log(room, changes, { type: 'host', player: actor.id, text: actor.name + ' took over as host.' });
    return;
  }
  if (command.type === 'start' || command.type === 'settings' || command.type === 'rematch' || command.type === 'skip') {
    if (room.host !== actor.id) throw new GameError('Only the host can do that.', 403);
  }
  if (command.type === 'rematch') {
    if (room.phase !== 'finished') throw new GameError('Finish this match before requesting a rematch.');
    room.phase = 'lobby';
    return;
  }
  if (command.type === 'settings' || command.type === 'start') {
    if (room.phase !== 'lobby') throw new GameError('Settings and seats are locked during a match.');
    if (command.type === 'settings') room.settings = settingsFrom(command.settings);
    else {
      if (room.players.length < 2) throw new GameError('At least two seated players are required.');
      start(room, changes, now, rng);
    }
    return;
  }
  if (!('turn' in command) || room.phase !== 'playing' || room.turn?.id !== command.turn) {
    throw new GameError('That turn has ended. The board has been updated.');
  }
  if (command.type === 'skip') {
    const active = room.players.find(player => player.id === room.turn!.player)!;
    if (room.turn.deadline !== null || !expired(active, now)) throw new GameError('The current seat is still within its reconnect grace period.');
    endTurn(room, now, rng, changes, room.turn.id, ' · disconnected seat skipped');
    return;
  }
  if (room.turn.player !== actor.id) throw new GameError('Wait for your turn.');
  if (command.type === 'trade') trade(room, actor, command, move, changes);
  else if (command.type === 'roll') endTurn(room, now, rng, changes, room.turn.id, '');
}

export function verifyInventory(room: Room) {
  for (const [index, stock] of room.stocks.entries()) {
    const holdings = room.players.map(player => player.lots[index]);
    if (![stock.supply, ...holdings].every(value => Number.isInteger(value) && value >= 0)
      || holdings.reduce((total, lots) => total + lots, stock.supply) !== LOTS) {
      throw new Error('Exchange inventory invariant failed.');
    }
  }
}
