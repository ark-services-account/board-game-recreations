import { randomInt, randomUUID } from 'node:crypto';
import { BOT_LEVELS, BOT_NAMES, CLOSE_MS, COMPANIES, DEFAULTS, FEE, GRACE_MS, MAX_SEATS, SETTINGS, TURN_TIMES, initialStocks, levelName, money, wealth } from './shared.ts';
import { decide } from './bot.ts';
import type { Activity, Command, Hold, News, Player, Result, Settings, Snapshot, Stock, Summary, Turn } from './shared.ts';
import { drawNews, newsDeck } from './news.ts';
import { TOP, TRACK, closingStop, dividendAt, isNews, moveTraveller, priceOf, stopOf } from './track.ts';

export class GameError extends Error {
  readonly status: number;
  constructor(message: string, status = 409) {
    super(message);
    this.status = status;
  }
}

export type Seat = Player & { digest: string; accountDigest?: string; lastSeen: number };
export type Room = {
  code: string; revision: number; updated: number; phase: Snapshot['phase']; settings: Settings;
  host: string; players: Seat[]; stocks: Stock[]; order: string[]; cursor: number;
  round: number; turn: Turn | null; nextAt: number | null; summary: Summary | null;
  result: Result | null; deck: number[]; sequence: number; match: string | null; rules?: number; public?: boolean; hold?: Hold | null;
};

export type Ledger = {
  round: number; move: string; kind: 'buy' | 'sell' | 'fee' | 'dividend' | 'bonus' | 'bankrupt' | 'settlement';
  player?: string; company?: number; cash?: number; lots?: number; summary?: Summary;
};
export type Changes = { activity: Activity[]; ledger: Ledger[] };
export type Random = (max: number) => number;

export const RULES = 4;
export const OFFLINE_MS = 16_000;
// SLUMP_BOT_PACE (default 1) scales bot thinking time; tests set it lower so a bot round finishes quickly.
const pace = Math.min(1, Math.max(0.05, Number(globalThis.process?.env?.SLUMP_BOT_PACE ?? 1) || 1));
export const BOT_FIRST_MS = Math.round(4500 * pace);
// The news card appears once the dice and pegs have finished moving, then stays up for at most 10 seconds.
export const NEWS_REVEAL_MS = Math.round(4400 * pace);
export const NEWS_MS = Math.round(10_000 * pace);
export const BOT_STEP_MS = Math.round(1600 * pace);
const botRandom: Random = max => Math.floor(Math.random() * max);
export const online = (seat: Seat, now: number) => Boolean(seat.bot) || now < seat.lastSeen + OFFLINE_MS;
export const awaySince = (seat: Seat, now: number) => online(seat, now) ? null : seat.lastSeen + OFFLINE_MS;
export const expired = (seat: Seat, now: number) => !seat.bot && now >= seat.lastSeen + OFFLINE_MS + GRACE_MS;
export const stopLabel = (stop: number) => /^\d+$/.test(TRACK[stop]) ? '£' + TRACK[stop] : TRACK[stop] === 'Out' ? 'beyond 20%' : TRACK[stop];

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
  for (const [field, value, name] of [
    ['cash', cash, 'Starting cash'], ['target', target, 'Target wealth'], ['rounds', rounds, 'Maximum rounds'],
  ] as const) {
    const [min, max] = SETTINGS[field];
    if (!Number.isInteger(value) || value < min || value > max) {
      throw new GameError(name + ' must be between ' + min + ' and ' + max + '.', 400);
    }
  }
  if (target <= cash) throw new GameError('Target wealth must exceed starting cash.', 400);
  if (!TURN_TIMES.includes(seconds)) throw new GameError('Choose an available turn time.', 400);
  return { cash, target, rounds, seconds };
}

export function createRoom(code: string, seat: Seat, now: number): Room {
  return {
    code, host: seat.id, players: [seat], updated: now, revision: 1, phase: 'lobby', settings: { ...DEFAULTS },
    stocks: initialStocks(2), order: [], cursor: 0, round: 0, turn: null, nextAt: null, summary: null,
    result: null, deck: [], sequence: 0, match: null, rules: RULES,
  };
}

/** Rooms saved under an older ruleset go back to their lobby with the same seats. Returns true if it changed. */
export function upgrade(room: Room) {
  if (room.rules === RULES) return false;
  room.rules = RULES;
  room.phase = 'lobby';
  room.stocks = initialStocks(room.players.length + 1);
  room.turn = null;
  room.nextAt = null;
  room.summary = null;
  room.result = null;
  room.deck = [];
  room.order = [];
  room.match = null;
  const { cash, target, rounds } = room.settings;
  room.settings = { cash, target, rounds, seconds: 0 };
  for (const player of room.players) player.lots = Array(COMPANIES.length).fill(0);
  return true;
}

function log(room: Room, changes: Changes, item: Omit<Activity, 'seq' | 'round'>) {
  changes.activity.push({ ...item, seq: ++room.sequence, round: room.round });
}

function openTurn(room: Room, now: number) {
  const index = (room.round - 1 + room.cursor) % room.order.length;
  const player = room.order[index];
  const bot = room.players.find(seat => seat.id === player)?.bot;
  room.turn = {
    id: randomUUID(), player,
    deadline: room.settings.seconds && !bot ? now + room.settings.seconds * 1000 : null,
    ...(bot ? { botAt: now + BOT_FIRST_MS, botSteps: 0 } : {}),
  };
}

function releaseHold(room: Room, now: number) {
  room.hold = null;
  if (room.phase === 'closing' && room.nextAt !== null) room.nextAt = Math.min(room.nextAt, now + CLOSE_MS);
  const turn = room.turn;
  if (!turn) return;
  if (turn.botAt != null) turn.botAt = Math.min(turn.botAt, now + Math.round(BOT_FIRST_MS / 3));
  if (turn.deadline != null) turn.deadline = Math.min(turn.deadline, now + room.settings.seconds * 1000);
}

/** One bot action: a single trade, or the roll that ends its turn. */
function botTurn(room: Room, now: number, changes: Changes, rng: Random) {
  const turn = room.turn!;
  const seat = room.players.find(player => player.id === turn.player)!;
  const choice = (turn.botSteps ?? 0) < 4 ? decide(room.stocks, seat, room.players, seat.bot!, botRandom) : null;
  if (choice) {
    const stock = room.stocks[choice.company];
    trade(room, seat, { type: 'trade', turn: turn.id, company: choice.company, side: choice.side, quantity: 1, cash: seat.cash, price: stock.price },
      turn.id + ':' + (turn.botSteps ?? 0), changes);
    turn.botSteps = (turn.botSteps ?? 0) + 1;
    turn.botAt = now + BOT_STEP_MS;
    return;
  }
  endTurn(room, now, rng, changes, turn.id, '');
}

function addBot(room: Room, level: Room['players'][number]['bot'], now: number) {
  if (!level || !BOT_LEVELS.includes(level)) throw new GameError('Choose a bot level.', 400);
  if (room.players.length >= MAX_SEATS) throw new GameError('This room is full (eight seats).');
  const taken = new Set(room.players.map(player => player.name));
  const base = BOT_NAMES[level].find(name => !taken.has(name + ' (' + levelName(level) + ' bot)')) ?? BOT_NAMES[level][0];
  let name = base + ' (' + levelName(level) + ' bot)';
  for (let n = 2; taken.has(name); n++) name = base + ' ' + n + ' (' + levelName(level) + ' bot)';
  room.players.push({
    id: randomUUID(), name, bot: level, digest: 'bot:' + randomUUID(), lastSeen: now,
    cash: room.settings.cash, lots: Array(COMPANIES.length).fill(0),
  });
  for (const stock of room.stocks) { stock.total++; stock.supply++; }
}

function start(room: Room, changes: Changes, now: number, rng: Random) {
  room.phase = 'playing';
  room.match = randomUUID();
  room.round = 1;
  room.cursor = 0;
  room.summary = null;
  room.result = null;
  room.nextAt = null;
  room.hold = null;
  const opening = shuffled(room.players, rng).map(seat => ({ seat, roll: 1 + rng(6) }));
  opening.sort((a, b) => b.roll - a.roll);
  room.order = opening.map(({ seat }) => seat.id);
  room.stocks = initialStocks(room.players.length + 1);
  room.deck = shuffled(newsDeck(), rng);
  for (const player of room.players) {
    player.cash = room.settings.cash;
    player.lots = Array(COMPANIES.length).fill(0);
  }
  openTurn(room, now);
  log(room, changes, { type: 'start', text: 'Opening rolls · ' +
    opening.map(({ seat, roll }) => seat.name + ' ' + roll).join(' · ') });
}

function trade(room: Room, actor: Seat, command: Extract<Command, { type: 'trade' }>, move: string, changes: Changes) {
  const { company, side, quantity } = command;
  const stock = Number.isInteger(company) ? room.stocks[company] : undefined;
  if (!stock || !Number.isInteger(quantity) || quantity < 1 || quantity > stock.total || (side !== 'buy' && side !== 'sell')) {
    throw new GameError('Choose a company and a whole number of shares.', 400);
  }
  if (actor.cash !== command.cash || stock.price !== command.price) {
    throw new GameError('Your cash or the price changed. Check the new price.');
  }
  const gross = quantity * stock.price;
  const lots = side === 'buy' ? quantity : -quantity;
  const cash = side === 'buy' ? -gross : gross;
  if (lots > stock.supply) throw new GameError('There are not enough certificates left to buy.');
  if (actor.lots[company] + lots < 0) throw new GameError('You do not own that many certificates.');
  // The fee is charged on buying only; a sale pays the full market value.
  const fee = side === 'buy' ? FEE : 0;
  if (actor.cash + cash - fee < 0) throw new GameError('You do not have enough cash, including the £' + FEE + ' fee.');
  stock.supply -= lots;
  actor.lots[company] += lots;
  actor.cash += cash - fee;
  changes.ledger.push({ round: room.round, move, kind: side, player: actor.id, company, cash, lots });
  if (fee) changes.ledger.push({ round: room.round, move, kind: 'fee', player: actor.id, company, cash: -fee });
  log(room, changes, {
    type: 'trade', move, player: actor.id, trade: { company, side, quantity, gross, fee, cash: actor.cash },
    text: actor.name + (side === 'buy' ? ' bought ' : ' sold ') + quantity + ' × ' + COMPANIES[company].name +
      ' for ' + money(gross) + (fee ? ' (+ ' + money(fee) + ' fee)' : ''),
  });
}

function payBonus(room: Room, news: News, move: string, changes: Changes) {
  for (const bonus of news.bonuses ?? []) {
    for (const player of room.players) {
      const cash = player.lots[bonus.company] * bonus.amount;
      if (!cash) continue;
      player.cash += cash;
      changes.ledger.push({ round: room.round, move, kind: 'bonus', player: player.id, company: bonus.company, cash });
    }
  }
}

function settle(room: Room, breakout: number, now: number, changes: Changes, move: string) {
  const before = room.players.map(seat => wealth(seat, room.stocks));
  const payouts = room.players.map(() => 0);
  const stocks = room.stocks.map((stock, company) => {
    const old = stock.price;
    const stop = stock.traveller;
    const dividend = dividendAt(stop);
    room.players.forEach((player, index) => {
      const cash = player.lots[company] * dividend;
      if (!cash) return;
      player.cash += cash;
      payouts[index] += cash;
      changes.ledger.push({ round: room.round, move, kind: 'dividend', company, player: player.id, cash });
    });
    const next = closingStop(stock, stop);
    const bankrupt = next <= 0;
    if (bankrupt) {
      for (const player of room.players) {
        if (!player.lots[company]) continue;
        changes.ledger.push({ round: room.round, move, kind: 'bankrupt', company, player: player.id, lots: -player.lots[company] });
        stock.supply += player.lots[company];
        player.lots[company] = 0;
      }
    }
    stock.price = bankrupt ? 100 : priceOf(next);
    stock.traveller = stopOf(stock.price);
    stock.moved = false;
    return { old, price: stock.price, stop, dividend, bankrupt };
  });
  const players = room.players.map((player, index) => ({
    id: player.id, before: before[index], after: wealth(player, room.stocks), payout: payouts[index],
  }));
  const summary: Summary = { round: room.round, breakout, stocks, players };
  room.summary = summary;
  changes.ledger.push({ round: room.round, move, kind: 'settlement', summary });
  const bust = stocks.flatMap((s, i) => s.bankrupt ? [COMPANIES[i].name] : []);
  log(room, changes, {
    type: 'close', move, summary,
    text: COMPANIES[breakout].name + ' went beyond 20%, so the market closes' +
      (bust.length ? ' · ' + bust.join(', ') + ' went bankrupt and relist at £100' : '') + '.',
  });
  const highest = Math.max(...players.map(player => player.after));
  if (highest >= room.settings.target || room.round >= room.settings.rounds) {
    room.result = {
      wealth: highest, winners: players.filter(player => player.after === highest).map(player => player.id),
      reason: highest >= room.settings.target ? 'target' : 'rounds', rounds: room.round,
      standings: room.players
        .map((player, index) => ({ id: player.id, wealth: players[index].after, cash: player.cash, shares: player.lots.reduce((a, b) => a + b, 0) }))
        .sort((a, b) => b.wealth - a.wealth),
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
  const company = rng(COMPANIES.length);
  const die = 1 + rng(6);
  const stock = room.stocks[company];
  const from = stock.traveller;
  const { to, slump, jump } = moveTraveller(from, die);
  stock.traveller = to;
  stock.moved = true;
  let news: News | undefined;
  if (!slump && isNews(to)) {
    if (!room.deck.length) room.deck = shuffled(newsDeck(), rng);
    news = drawNews(room.deck.shift()!, company, room.stocks, rng);
    payBonus(room, news, move, changes);
    room.hold = { id: randomUUID(), company, news, shownAt: now + NEWS_REVEAL_MS, until: now + NEWS_REVEAL_MS + NEWS_MS, acked: [] };
  }
  const roll = { company, die, from, to, slump, ...(jump !== undefined ? { landed: jump } : {}), ...(news ? { news } : {}) };
  log(room, changes, {
    type: 'roll', move, player: actor.id, roll,
    text: actor.name + ' rolled ' + COMPANIES[company].name + ' and a ' + die + ' · ' +
      (slump ? 'landed on a slump and dropped to ' : jump !== undefined ? 'landed on M at ' + stopLabel(jump) + ' and shot up to the market news row'
        : to === TOP ? 'went beyond 20%' : 'moved to ' + stopLabel(to)) +
      (news ? ' · News: ' + news.title + '. ' + news.text : '') + reason,
  });
  room.cursor++;
  const top = room.stocks[company].traveller === TOP ? company : room.stocks.findIndex(s => s.traveller === TOP);
  if (top >= 0) {
    settle(room, top, now, changes, move);
    if (room.hold && room.phase === 'closing') room.nextAt = room.hold.until + CLOSE_MS;
  } else openTurn(room, room.hold?.until ?? now);
}

export function advance(room: Room, now: number, changes: Changes, rng: Random = randomInt) {
  if (room.hold && room.hold.until <= now) {
    releaseHold(room, now);
    return true;
  }
  if (room.hold) return false;
  if (room.phase === 'playing' && room.turn?.botAt != null && room.turn.botAt <= now) {
    botTurn(room, now, changes, rng);
    return true;
  }
  if (room.phase === 'closing' && room.nextAt !== null && room.nextAt <= now) {
    room.phase = 'playing';
    room.nextAt = null;
    room.round++;
    room.cursor = 0;
    openTurn(room, now);
    return true;
  }
  if (room.turn?.deadline != null && room.turn.deadline <= now) {
    endTurn(room, now, rng, changes, room.turn.id, ' · time ran out');
    return true;
  }
  return false;
}

export function act(room: Room, actor: Seat, command: Command, move: string, now: number, changes: Changes, rng: Random = randomInt) {
  if ('revision' in command && command.revision !== room.revision) throw new GameError('The room changed. Check the latest state and try again.');
  if (command.type === 'claim') {
    const host = room.players.find(player => player.id === room.host)!;
    if (!expired(host, now) || !online(actor, now)) throw new GameError('The host still has their seat and controls.');
    room.host = actor.id;
    log(room, changes, { type: 'host', player: actor.id, text: actor.name + ' took over as host.' });
    return;
  }
  if (command.type !== 'roll' && command.type !== 'trade' && command.type !== 'ack-news') {
    if (room.host !== actor.id) throw new GameError('Only the host can do that.', 403);
  }
  if (command.type === 'add-bot' || command.type === 'remove-bot' || command.type === 'visibility') {
    if (room.phase !== 'lobby') throw new GameError('Seats are locked during a match.');
    if (command.type === 'visibility') room.public = command.public === true;
    else if (command.type === 'add-bot') addBot(room, command.level, now);
    else {
      const index = room.players.findIndex(player => player.id === command.seat && player.bot);
      if (index < 0) throw new GameError('That bot has already left.');
      room.players.splice(index, 1);
      room.stocks = initialStocks(room.players.length + 1);
      for (const player of room.players) player.lots = Array(COMPANIES.length).fill(0);
    }
    return;
  }
  if (command.type === 'rematch') {
    if (room.phase !== 'finished') throw new GameError('Finish this match before starting a rematch.');
    room.phase = 'lobby';
    return;
  }
  if (command.type === 'settings' || command.type === 'start') {
    if (room.phase !== 'lobby') throw new GameError('Settings and seats are locked during a match.');
    if (command.type === 'settings') room.settings = settingsFrom(command.settings);
    else {
      if (room.players.length < 2) throw new GameError('At least two players are needed.');
      start(room, changes, now, rng);
    }
    return;
  }
  if (command.type === 'ack-news') {
    const hold = room.hold;
    if (!hold || hold.id !== command.hold) return;
    if (!hold.acked.includes(actor.id)) hold.acked.push(actor.id);
    if (room.players.every(player => player.bot || hold.acked.includes(player.id))) releaseHold(room, now);
    return;
  }
  if (!('turn' in command) || room.phase !== 'playing' || room.turn?.id !== command.turn) {
    throw new GameError('That turn has ended. The board has been updated.');
  }
  if (command.type === 'skip') {
    const active = room.players.find(player => player.id === room.turn!.player)!;
    if (!expired(active, now)) throw new GameError('That player is still within their reconnect grace period.');
    endTurn(room, now, rng, changes, room.turn.id, ' · disconnected player skipped');
    return;
  }
  if (room.hold) throw new GameError('Wait for the market news to finish.');
  if (room.turn.player !== actor.id) throw new GameError('Wait for your turn.');
  if (command.type === 'trade') trade(room, actor, command, move, changes);
  else if (command.type === 'roll') endTurn(room, now, rng, changes, room.turn.id, '');
}

export function verifyInventory(room: Room) {
  for (const [index, stock] of room.stocks.entries()) {
    const holdings = room.players.map(player => player.lots[index]);
    if (![stock.supply, ...holdings].every(value => Number.isInteger(value) && value >= 0)
      || holdings.reduce((sum, lots) => sum + lots, stock.supply) !== stock.total) {
      throw new Error('Exchange inventory invariant failed.');
    }
  }
}
