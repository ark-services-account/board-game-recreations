import { randomInt, randomUUID } from 'node:crypto';
import {
  AUCTION_MS, AUCTION_TAIL_MS, BANK_INCOME, BOT_LEVELS, BOT_NAMES, CASH_RANGE, DEFAULTS, GAME_LENGTHS, GRACE_MS,
  LOOP, MAX_SEATS, PERMIT_FACES, RED_AFTER, SITES, SQUARES, TURN_TIMES, YELLOW_AFTER,
  buildableSites, doorSquares, facilitySites, levelName, money, nextSquare, nightly, offers, worth,
} from './shared.ts';
import type {
  Activity, Auction, BotLevel, Command, Debt, Player, Result, Settings, SiteState, Snapshot, Standing, Turn,
} from './shared.ts';
import { decide, bidFor } from './bot.ts';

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
  host: string; players: Seat[]; sites: SiteState[]; doors: number[]; order: string[];
  turn: Turn | null; auction: Auction | null; turns: number; endsAt: number | null;
  result: Result | null; sequence: number; match: string | null; rules?: number; public?: boolean;
  /** When each finished player went out, so the final standings put the last survivors first. */
  outAt?: Record<string, number>;
  /** Turn number at which each site's last stage was finished: its facility can be bought from the next turn. */
  ready?: number[];
};
export type Ledger = { turn: number; move: string; kind: string; player?: string; to?: string | null; cash: number; site?: number };
export type Changes = { activity: Activity[]; ledger: Ledger[] };
export type Random = (max: number) => number;

export const RULES = 1;
export const OFFLINE_MS = 16_000;
// HOTEL_BOT_PACE (default 1) scales bot thinking time; tests set it lower so bot games finish quickly.
const pace = Math.min(1, Math.max(0.02, Number(globalThis.process?.env?.HOTEL_BOT_PACE ?? 1) || 1));
/** Time a bot waits before its first move, and after a roll so people can watch the dice and car. */
export const BOT_FIRST_MS = Math.round(2200 * pace);
export const BOT_AFTER_ROLL_MS = Math.round(4200 * pace);
export const BOT_STEP_MS = Math.round(1700 * pace);
export const BOT_BID_MS = Math.round(1800 * pace);
const botRandom: Random = max => Math.floor(Math.random() * max);

export const online = (seat: Seat, now: number) => Boolean(seat.bot) || now < seat.lastSeen + OFFLINE_MS;
export const awaySince = (seat: Seat, now: number) => online(seat, now) ? null : seat.lastSeen + OFFLINE_MS;
export const expired = (seat: Seat, now: number) => !seat.bot && now >= seat.lastSeen + OFFLINE_MS + GRACE_MS;

const emptySites = (): SiteState[] => SITES.map(() => ({ owner: null, built: 0, facility: false, bought: 0 }));
const emptyDoors = () => Array(LOOP + 1).fill(-1) as number[];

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
  const { cash, seconds, minutes } = input as Settings;
  if (!Number.isInteger(cash) || cash < CASH_RANGE[0] || cash > CASH_RANGE[1] || cash % 500) {
    throw new GameError('Starting cash must be £5,000 to £30,000 in steps of £500.', 400);
  }
  if (!TURN_TIMES.includes(seconds)) throw new GameError('Choose an available turn time.', 400);
  if (!GAME_LENGTHS.includes(minutes)) throw new GameError('Choose an available game length.', 400);
  return { cash, seconds, minutes };
}

export function createRoom(code: string, seat: Seat, now: number): Room {
  return {
    code, host: seat.id, players: [seat], updated: now, revision: 1, phase: 'lobby', settings: { ...DEFAULTS },
    sites: emptySites(), doors: emptyDoors(), order: [], turn: null, auction: null, turns: 0, endsAt: null,
    result: null, sequence: 0, match: null, rules: RULES,
  };
}

/** Rooms saved under an older ruleset go back to their lobby with the same seats. Returns true if it changed. */
export function upgrade(room: Room) {
  if (room.rules === RULES) return false;
  room.rules = RULES;
  room.phase = 'lobby';
  room.sites = emptySites();
  room.doors = emptyDoors();
  room.turn = null;
  room.auction = null;
  room.result = null;
  room.order = [];
  room.match = null;
  return true;
}

const seatOf = (room: Room, id: string) => room.players.find(player => player.id === id)!;
const nameOf = (room: Room, id: string | null) => id ? seatOf(room, id).name : 'the bank';
const alive = (room: Room) => room.order.map(id => seatOf(room, id)).filter(player => !player.out);
const ownedBy = (room: Room, id: string) => room.sites.flatMap((state, index) => state.owner === id ? [index] : []);

function log(room: Room, changes: Changes, item: Omit<Activity, 'seq' | 'turn'>) {
  changes.activity.push({ ...item, seq: ++room.sequence, turn: room.turns });
}

function pay(room: Room, changes: Changes, move: string, kind: string, from: string | null, to: string | null, amount: number, site?: number) {
  if (amount <= 0) return;
  if (from) {
    const payer = seatOf(room, from);
    if (payer.cash < amount) throw new Error('Payment exceeds cash.');
    payer.cash -= amount;
  }
  if (to) seatOf(room, to).cash += amount;
  changes.ledger.push({ turn: room.turns, move, kind, player: from ?? undefined, to, cash: amount, ...(site !== undefined ? { site } : {}) });
}

function schedule(room: Room, now: number, delay = BOT_STEP_MS) {
  const turn = room.turn;
  if (!turn) return;
  const seat = seatOf(room, turn.player);
  delete turn.botAt;
  turn.deadline = null;
  if (turn.phase === 'auction') return;
  if (seat.bot) turn.botAt = now + delay;
  else if (room.settings.seconds) turn.deadline = now + room.settings.seconds * 1000;
}

function openTurn(room: Room, player: string, now: number) {
  room.turns++;
  room.turn = { id: randomUUID(), player, number: room.turns, phase: 'roll', deadline: null };
  schedule(room, now, BOT_FIRST_MS);
}

function addBot(room: Room, level: BotLevel | undefined, now: number) {
  if (!level || !BOT_LEVELS.includes(level)) throw new GameError('Choose a bot level.', 400);
  if (room.players.length >= MAX_SEATS) throw new GameError('This room is full (four seats).');
  const taken = new Set(room.players.map(player => player.name));
  const base = BOT_NAMES[level].find(name => !taken.has(name + ' (' + levelName(level) + ' bot)')) ?? BOT_NAMES[level][0];
  let name = base + ' (' + levelName(level) + ' bot)';
  for (let n = 2; taken.has(name); n++) name = base + ' ' + n + ' (' + levelName(level) + ' bot)';
  room.players.push({
    id: randomUUID(), name, bot: level, digest: 'bot:' + randomUUID(), lastSeen: now,
    cash: room.settings.cash, colour: freeColour(room), pos: 0, out: false,
  });
}

export function freeColour(room: Room) {
  for (let colour = 0; colour < MAX_SEATS; colour++) if (!room.players.some(p => p.colour === colour)) return colour;
  return room.players.length % MAX_SEATS;
}

function start(room: Room, changes: Changes, now: number, rng: Random) {
  room.phase = 'playing';
  room.match = randomUUID();
  room.result = null;
  room.auction = null;
  room.turns = 0;
  room.sites = emptySites();
  room.doors = emptyDoors();
  room.outAt = {};
  room.ready = SITES.map(() => 0);
  room.endsAt = room.settings.minutes ? now + room.settings.minutes * 60_000 : null;
  const opening = shuffled(room.players, rng).map(seat => ({ seat, roll: 1 + rng(6) }));
  opening.sort((a, b) => b.roll - a.roll);
  room.order = opening.map(({ seat }) => seat.id);
  for (const player of room.players) {
    player.cash = room.settings.cash;
    player.pos = 0;
    player.out = false;
  }
  log(room, changes, { type: 'start', text: 'Opening rolls · ' + opening.map(({ seat, roll }) => seat.name + ' ' + roll).join(' · ') +
    ' · ' + opening[0].seat.name + ' goes first.' });
  openTurn(room, room.order[0], now);
}

/** Where a car ends up: `die` squares on, then on to the next free square if that one is taken. */
export function travel(room: Room, player: Seat, die: number) {
  const path: number[] = [];
  let pos = player.pos;
  let red = false;
  let yellow = false;
  const step = () => {
    const next = nextSquare(pos);
    if (pos === RED_AFTER && next === RED_AFTER + 1) red = true;
    if (pos === YELLOW_AFTER && next === YELLOW_AFTER + 1) yellow = true;
    pos = next;
    path.push(pos);
  };
  for (let k = 0; k < die; k++) step();
  let bumped = false;
  const taken = new Set(room.players.filter(p => !p.out && p.id !== player.id).map(p => p.pos));
  for (let guard = 0; taken.has(pos) && guard < LOOP; guard++) {
    step();
    bumped = true;
  }
  return { from: player.pos, to: pos, path, red, yellow, bumped };
}

function roll(room: Room, actor: Seat, move: string, now: number, changes: Changes, rng: Random) {
  const turn = room.turn!;
  if (turn.phase !== 'roll') throw new GameError('You have already rolled this turn.');
  const die = 1 + rng(6);
  const trip = travel(room, actor, die);
  actor.pos = trip.to;
  turn.die = die;
  turn.extra = die === 6;
  turn.squareDone = false;
  turn.phase = 'act';
  const where = SQUARES[trip.to];
  log(room, changes, {
    type: 'roll', player: actor.id, roll: { die, ...trip },
    text: actor.name + ' rolled a ' + die + (trip.bumped ? ', found the square taken and moved on' : '') + ' to square ' + trip.to +
      (where === 'buy' ? ' (buy land)' : where === 'permit' ? ' (planning permit)' : where === 'build' ? ' (free building)' : ' (free entrance)') +
      (die === 6 ? ' · a six, so another turn follows' : '') + '.',
  });
  if (trip.red) {
    pay(room, changes, move, 'income', null, actor.id, BANK_INCOME);
    log(room, changes, { type: 'income', player: actor.id, amount: BANK_INCOME, text: actor.name + ' passed the hangar and collected ' + money(BANK_INCOME) + ' from the bank.' });
  }
  if (trip.yellow) {
    turn.doors = ownedBy(room, actor.id).filter(index => room.sites[index].built > 0);
    if (turn.doors.length) {
      log(room, changes, { type: 'pass', player: actor.id, text: actor.name + ' passed the control tower and may buy one entrance for each hotel.' });
    }
  }
  const door = room.doors[trip.to];
  const state = door >= 0 ? room.sites[door] : null;
  if (state?.owner && state.owner !== actor.id) {
    const nights = 1 + rng(6);
    const rate = nightly(door, state);
    const amount = rate * nights;
    const owner = state.owner;
    log(room, changes, {
      type: 'stay', player: actor.id, site: door, square: trip.to,
      stay: { site: door, owner, square: trip.to, nights, rate, amount },
      text: actor.name + ' stayed ' + nights + ' night' + (nights === 1 ? '' : 's') + ' at ' + SITES[door].name + ' (' +
        nameOf(room, owner) + ') · ' + money(rate) + ' × ' + nights + ' = ' + money(amount) + '.',
    });
    if (actor.cash >= amount) pay(room, changes, move, 'rent', actor.id, owner, amount, door);
    else beginDebt(room, actor, { amount, creditor: owner, reason: 'rent' }, move, now, changes);
  }
  if (turn.phase === 'act' || turn.phase === 'roll') schedule(room, now, BOT_AFTER_ROLL_MS);
}

function beginDebt(room: Room, actor: Seat, debt: Debt, move: string, now: number, changes: Changes) {
  const turn = room.turn!;
  turn.debt = debt;
  turn.phase = 'debt';
  log(room, changes, {
    type: 'pass', player: actor.id,
    text: actor.name + ' owes ' + money(debt.amount) + ' to ' + nameOf(room, debt.creditor) + ' but has ' + money(actor.cash) +
      ', so must auction hotels to raise it.',
  });
  settleDebt(room, actor, move, now, changes);
}

/** Pays the debt once there is enough cash. Otherwise waits for an auction, or ends things if nothing is left to sell. */
function settleDebt(room: Room, actor: Seat, move: string, now: number, changes: Changes) {
  const turn = room.turn!;
  const debt = turn.debt!;
  const sellable = ownedBy(room, actor.id).filter(index => index !== debt.keep);
  if (actor.cash >= debt.amount) {
    pay(room, changes, move, debt.reason, actor.id, debt.creditor, debt.amount, debt.build?.site);
    if (debt.build) build(room, debt.build.site, debt.build.count);
    log(room, changes, {
      type: 'pass', player: actor.id,
      text: actor.name + ' paid ' + money(debt.amount) + ' to ' + nameOf(room, debt.creditor) +
        (debt.build ? ' and built ' + stagesText(debt.build.count) + ' at ' + SITES[debt.build.site].name : '') + '.',
    });
    turn.debt = null;
    turn.phase = 'act';
    schedule(room, now);
    return;
  }
  if (sellable.length) {
    turn.phase = 'debt';
    schedule(room, now);
    return;
  }
  turn.debt = null;
  if (debt.build) {
    // Nothing else to sell: build only the stages the cash covers at double price.
    const site = SITES[debt.build.site];
    const start = room.sites[debt.build.site].built;
    let count = 0;
    let cost = 0;
    while (count < debt.build.count && cost + 2 * site.stages[start + count] <= actor.cash) cost += 2 * site.stages[start + count++];
    pay(room, changes, move, 'permit', actor.id, null, cost, debt.build.site);
    if (count) build(room, debt.build.site, count);
    log(room, changes, {
      type: 'pass', player: actor.id,
      text: actor.name + ' could not raise the double price, so built ' + (count ? stagesText(count) + ' for ' + money(cost) : 'nothing') +
        ' at ' + site.name + '.',
    });
    turn.phase = 'act';
    schedule(room, now);
    return;
  }
  const cash = actor.cash;
  pay(room, changes, move, debt.reason, actor.id, debt.creditor, cash);
  log(room, changes, {
    type: 'pass', player: actor.id,
    text: actor.name + ' had nothing left to sell and handed over the last ' + money(cash) + ' to ' + nameOf(room, debt.creditor) + '.',
  });
  eliminate(room, actor, now, changes);
}

function eliminate(room: Room, actor: Seat, now: number, changes: Changes) {
  actor.out = true;
  room.outAt = { ...room.outAt, [actor.id]: room.sequence + 1 };
  for (const index of ownedBy(room, actor.id)) clearSite(room, index);
  log(room, changes, { type: 'out', player: actor.id, text: actor.name + ' is out of the game.' });
  if (alive(room).length <= 1) return finish(room, 'last', changes);
  if (room.turn?.player === actor.id) nextTurn(room, now, changes, true);
}

function clearSite(room: Room, index: number) {
  room.sites[index] = { owner: null, built: 0, facility: false, bought: 0 };
  room.doors = room.doors.map(site => site === index ? -1 : site);
}

const stagesText = (count: number) => count === 1 ? 'one building' : count + ' buildings';

function build(room: Room, index: number, count: number) {
  const state = room.sites[index];
  state.built = Math.min(SITES[index].stages.length, state.built + count);
  if (state.built === SITES[index].stages.length) {
    room.ready ??= SITES.map(() => 0);
    room.ready[index] = room.turns;
  }
}

export const buyable = (room: Room, player: Seat) => offers(room, player.id, player.pos);
export const buildable = (room: Room, player: Seat, facility = false) => buildableSites(room, player.id, facility);
export const facilityReady = (room: Room, player: Seat) => facilitySites(room, player.id);

function own(room: Room, actor: Seat, site: number) {
  if (!Number.isInteger(site) || site < 0 || site >= SITES.length) throw new GameError('Choose a hotel site.', 400);
  if (room.sites[site].owner !== actor.id) throw new GameError('You do not own ' + SITES[site].name + '.');
  return room.sites[site];
}

function squareAction(room: Room, actor: Seat, kind: string) {
  const turn = room.turn!;
  if (turn.phase !== 'act') throw new GameError(turn.phase === 'roll' ? 'Roll the die first.' : 'Settle your debt first.');
  if (turn.squareDone) throw new GameError('You have already used this square.');
  if (SQUARES[actor.pos] !== kind) throw new GameError('This square does not offer that.');
}

function buy(room: Room, actor: Seat, site: number, move: string, changes: Changes) {
  squareAction(room, actor, 'buy');
  const offer = buyable(room, actor).find(option => option.site === site);
  if (!offer) throw new GameError('That land cannot be bought from here.');
  if (actor.cash < offer.price) throw new GameError('You need ' + money(offer.price) + ' to buy ' + SITES[site].name + '.');
  pay(room, changes, move, 'land', actor.id, offer.seller, offer.price, site);
  room.sites[site] = { owner: actor.id, built: 0, facility: false, bought: room.turn!.number };
  room.turn!.squareDone = true;
  log(room, changes, {
    type: 'buy', player: actor.id, site, amount: offer.price, from: offer.seller,
    text: actor.name + ' bought ' + SITES[site].name + ' for ' + money(offer.price) +
      (offer.seller ? ', forcing ' + nameOf(room, offer.seller) + ' to sell the bare land' : '') + '.',
  });
}

function permit(room: Room, actor: Seat, site: number, count: number, move: string, now: number, changes: Changes, rng: Random) {
  squareAction(room, actor, 'permit');
  own(room, actor, site);
  if (!buildable(room, actor).includes(site)) {
    throw new GameError(room.sites[site].bought >= room.turn!.number ? 'You can build on land from the turn after you buy it.' : 'Every building is already up there.');
  }
  const state = room.sites[site];
  const left = SITES[site].stages.length - state.built;
  if (!Number.isInteger(count) || count < 1 || count > left) throw new GameError('Choose 1 to ' + left + ' buildings.', 400);
  const cost = SITES[site].stages.slice(state.built, state.built + count).reduce((a, b) => a + b, 0);
  if (actor.cash < cost) throw new GameError('You need ' + money(cost) + ' to ask for ' + stagesText(count) + '.');
  const face = PERMIT_FACES[rng(PERMIT_FACES.length)];
  room.turn!.squareDone = true;
  const charge = face === 'green' ? cost : face === 'double' ? cost * 2 : 0;
  const built = face === 'red' ? 0 : count;
  log(room, changes, {
    type: 'permit', player: actor.id, site, amount: charge,
    permit: { site, count, face, cost: charge, built },
    text: actor.name + ' asked to build ' + stagesText(count) + ' at ' + SITES[site].name + ' · ' +
      (face === 'green' ? 'approved at ' + money(cost) : face === 'red' ? 'refused' : face === 'free' ? 'approved free of charge'
        : 'approved at double price, ' + money(charge)) + '.',
  });
  if (face === 'red') return;
  if (face === 'double' && actor.cash < charge) {
    return beginDebt(room, actor, { amount: charge, creditor: null, reason: 'permit', keep: site, build: { site, count } }, move, now, changes);
  }
  pay(room, changes, move, 'permit', actor.id, null, charge, site);
  build(room, site, count);
}

function freeBuild(room: Room, actor: Seat, site: number, changes: Changes) {
  squareAction(room, actor, 'build');
  const state = own(room, actor, site);
  if (!buildable(room, actor, true).includes(site)) throw new GameError('Nothing can be added there right now.');
  room.turn!.squareDone = true;
  const facility = state.built === SITES[site].stages.length;
  if (facility) state.facility = true;
  else build(room, site, 1);
  log(room, changes, {
    type: 'build', player: actor.id, site,
    text: actor.name + ' added ' + (facility ? 'the ' + SITES[site].facility.name : 'the ' + SITES[site].stageNames[state.built - 1]) +
      ' to ' + SITES[site].name + ' for free.',
  });
}

function door(room: Room, actor: Seat, site: number, square: number, paid: boolean, move: string, changes: Changes) {
  const turn = room.turn!;
  const state = own(room, actor, site);
  if (turn.phase !== 'act') throw new GameError('Roll the die first.');
  if (!state.built) throw new GameError('A hotel needs at least one building before it gets an entrance.');
  if (!doorSquares(site, room.doors).includes(square)) throw new GameError('An entrance cannot go on that square.');
  const price = SITES[site].entrance;
  if (paid) {
    if (!turn.doors?.includes(site)) throw new GameError('You can buy an entrance for this hotel after passing the control tower.');
    if (actor.cash < price) throw new GameError('You need ' + money(price) + ' for an entrance.');
    pay(room, changes, move, 'entrance', actor.id, null, price, site);
    turn.doors = turn.doors.filter(index => index !== site);
  } else {
    squareAction(room, actor, 'door');
    turn.squareDone = true;
  }
  room.doors[square] = site;
  log(room, changes, {
    type: 'door', player: actor.id, site, square, amount: paid ? price : 0,
    text: actor.name + ' placed ' + (paid ? 'an entrance for ' + money(price) : 'a free entrance') + ' to ' + SITES[site].name + ' on square ' + square + '.',
  });
}

function facility(room: Room, actor: Seat, site: number, move: string, changes: Changes) {
  const turn = room.turn!;
  if (turn.phase !== 'act' && turn.phase !== 'roll') throw new GameError('Settle your debt first.');
  own(room, actor, site);
  if (!facilityReady(room, actor).includes(site)) throw new GameError('The facility can be bought on a turn after every building is up.');
  const cost = SITES[site].facility.cost;
  if (actor.cash < cost) throw new GameError('You need ' + money(cost) + ' for the ' + SITES[site].facility.name + '.');
  pay(room, changes, move, 'facility', actor.id, null, cost, site);
  room.sites[site].facility = true;
  log(room, changes, { type: 'facility', player: actor.id, site, amount: cost,
    text: actor.name + ' opened the ' + SITES[site].facility.name + ' at ' + SITES[site].name + ' for ' + money(cost) + '.' });
}

function sell(room: Room, actor: Seat, site: number, now: number, changes: Changes) {
  const turn = room.turn!;
  if (turn.phase !== 'debt' || !turn.debt) throw new GameError('Hotels are only auctioned to pay a debt.');
  own(room, actor, site);
  if (site === turn.debt.keep) throw new GameError('This plot is the one being built on, so it cannot pay for itself.');
  turn.phase = 'auction';
  delete turn.botAt;
  turn.deadline = null;
  const bidders = alive(room).filter(player => player.id !== actor.id && player.cash > 0);
  room.auction = { id: randomUUID(), site, seller: actor.id, startedAt: now, endsAt: now + AUCTION_MS, high: null, bids: 0 };
  log(room, changes, { type: 'auction', player: actor.id, site,
    text: actor.name + ' put ' + SITES[site].name + ' up for auction' + (bidders.length ? '. Bidding is open for 15 seconds.' : ', but nobody can bid.') });
  if (!bidders.length) room.auction.endsAt = now;
}

export function bid(room: Room, actor: Seat, auctionId: string, amount: number, now: number, changes: Changes) {
  const auction = room.auction;
  if (!auction || auction.id !== auctionId || now >= auction.endsAt) throw new GameError('That auction has closed.');
  if (actor.id === auction.seller) throw new GameError('You cannot bid on your own hotel.');
  if (actor.out) throw new GameError('You are out of the game.');
  const floor = (auction.high?.amount ?? 0) + 50;
  if (!Number.isInteger(amount) || amount < floor || amount % 50) throw new GameError('Bid at least ' + money(floor) + ', in steps of £50.', 400);
  if (amount > actor.cash) throw new GameError('You only have ' + money(actor.cash) + '.');
  auction.high = { player: actor.id, amount };
  auction.bids++;
  auction.endsAt = Math.max(auction.endsAt, now + AUCTION_TAIL_MS);
  log(room, changes, { type: 'auction', player: actor.id, site: auction.site, amount,
    text: actor.name + ' bid ' + money(amount) + ' for ' + SITES[auction.site].name + '.' });
}

function closeAuction(room: Room, now: number, changes: Changes) {
  const auction = room.auction!;
  const seller = seatOf(room, auction.seller);
  room.auction = null;
  const move = auction.id;
  if (auction.high && seatOf(room, auction.high.player).cash >= auction.high.amount) {
    const buyer = seatOf(room, auction.high.player);
    pay(room, changes, move, 'auction', buyer.id, seller.id, auction.high.amount, auction.site);
    room.sites[auction.site].owner = buyer.id;
    log(room, changes, { type: 'sold', player: buyer.id, site: auction.site, amount: auction.high.amount, from: seller.id, to: buyer.id,
      text: buyer.name + ' won ' + SITES[auction.site].name + ' for ' + money(auction.high.amount) + ', with everything on it.' });
  } else {
    clearSite(room, auction.site);
    log(room, changes, { type: 'sold', player: seller.id, site: auction.site, amount: 0, from: seller.id, to: null,
      text: 'Nobody bid for ' + SITES[auction.site].name + '. Its buildings come down and the land goes back to the bank.' });
  }
  const turn = room.turn!;
  turn.phase = 'debt';
  settleDebt(room, seller, move, now, changes);
}

function standings(room: Room): Standing[] {
  const rows = room.players.map(player => ({
    id: player.id, worth: player.out ? 0 : worth(player, room.sites, room.doors), cash: player.cash,
    sites: ownedBy(room, player.id).length, out: player.out, at: room.outAt?.[player.id] ?? Infinity,
  }));
  rows.sort((a, b) => (b.at - a.at) || (b.worth - a.worth));
  return rows.map(({ at: _at, ...row }, index) => ({ ...row, place: index + 1 }));
}

function finish(room: Room, reason: Result['reason'], changes: Changes) {
  const table = standings(room);
  const best = table[0];
  const winners = reason === 'last' ? [best.id] : table.filter(row => !row.out && row.worth === best.worth).map(row => row.id);
  room.result = { winners, reason, standings: table, turns: room.turns };
  room.phase = 'finished';
  room.turn = null;
  room.auction = null;
  log(room, changes, { type: 'end', text: winners.map(id => seatOf(room, id).name).join(' and ') +
    (reason === 'last' ? ' is the last hotelier standing and wins!' : ' had the highest net worth when time ran out and ' + (winners.length > 1 ? 'share the win!' : 'wins!')) });
}

function nextTurn(room: Room, now: number, changes: Changes, skipExtra = false) {
  const turn = room.turn!;
  const current = seatOf(room, turn.player);
  if (room.endsAt !== null && now >= room.endsAt) return finish(room, 'time', changes);
  if (!skipExtra && turn.extra && !current.out) return openTurn(room, current.id, now);
  const at = room.order.indexOf(turn.player);
  for (let k = 1; k <= room.order.length; k++) {
    const id = room.order[(at + k) % room.order.length];
    if (!seatOf(room, id).out) return openTurn(room, id, now);
  }
}

function endTurn(room: Room, actor: Seat, now: number, changes: Changes, reason = '') {
  const turn = room.turn!;
  if (turn.phase === 'roll') throw new GameError('Roll the die before ending your turn.');
  if (turn.phase !== 'act') throw new GameError('Settle your debt first.');
  if (reason) log(room, changes, { type: 'pass', player: actor.id, text: actor.name + reason });
  nextTurn(room, now, changes);
}

/** One bot decision, or the clock acting for a human whose turn time ran out. */
function autoStep(room: Room, now: number, changes: Changes, rng: Random, timedOut: boolean) {
  const turn = room.turn!;
  const seat = seatOf(room, turn.player);
  const move = turn.id + ':' + room.sequence;
  if (timedOut) {
    if (turn.phase === 'roll') return roll(room, seat, move, now, changes, rng);
    if (turn.phase === 'act') return endTurn(room, seat, now, changes, ' ran out of time.');
  }
  const command = seat.bot && !timedOut ? decide(room, seat, botRandom) : null;
  if (turn.phase === 'debt') {
    const options = ownedBy(room, seat.id).filter(index => index !== turn.debt?.keep)
      .sort((a, b) => room.sites[a].built - room.sites[b].built || SITES[a].land - SITES[b].land);
    const site = command?.type === 'sell' && options.includes(command.site) ? command.site : options[0];
    return sell(room, seat, site, now, changes);
  }
  if (command) {
    // A bot's choice is checked like anyone else's. If it is refused, everything is put back and the bot rolls or ends its turn.
    const backup = structuredClone(room);
    const counts = [changes.activity.length, changes.ledger.length];
    try {
      return play(room, seat, command, move, now, changes, rng);
    } catch (error) {
      if (!(error instanceof GameError)) throw error;
      Object.assign(room, backup);
      changes.activity.length = counts[0];
      changes.ledger.length = counts[1];
    }
  }
  const current = room.turn!;
  if (current.phase === 'roll') return roll(room, seat, move, now, changes, rng);
  return endTurn(room, seat, now, changes);
}

function play(room: Room, actor: Seat, command: Command, move: string, now: number, changes: Changes, rng: Random) {
  const before = room.turn?.phase;
  switch (command.type) {
    case 'roll': return roll(room, actor, move, now, changes, rng);
    case 'end': return endTurn(room, actor, now, changes);
    case 'pass':
      squareAction(room, actor, SQUARES[actor.pos]);
      room.turn!.squareDone = true;
      break;
    case 'buy': buy(room, actor, command.site, move, changes); break;
    case 'permit': permit(room, actor, command.site, command.count, move, now, changes, rng); break;
    case 'free-build': freeBuild(room, actor, command.site, changes); break;
    case 'door': door(room, actor, command.site, command.square, command.paid === true, move, changes); break;
    case 'facility': facility(room, actor, command.site, move, changes); break;
    case 'sell': return sell(room, actor, command.site, now, changes);
    default: throw new GameError('Unknown game action.', 400);
  }
  if (room.turn && room.turn.phase === before && room.turn.phase !== 'auction') schedule(room, now);
}

export function advance(room: Room, now: number, changes: Changes, rng: Random = randomInt) {
  if (room.phase !== 'playing' || !room.turn) return false;
  const auction = room.auction;
  if (auction) {
    if (auction.endsAt <= now) {
      closeAuction(room, now, changes);
      return true;
    }
    // Bots weigh up a bid every couple of seconds.
    if (auction.botAt === undefined || auction.botAt <= now) {
      auction.botAt = now + BOT_BID_MS;
      for (const seat of shuffled(alive(room), botRandom)) {
        if (!seat.bot || seat.id === auction.seller || auction.high?.player === seat.id) continue;
        const amount = bidFor(room, seat, auction, botRandom);
        if (amount) {
          bid(room, seat, auction.id, amount, now, changes);
          break;
        }
      }
      return true;
    }
    return false;
  }
  const turn = room.turn;
  if (turn.botAt != null && turn.botAt <= now) {
    autoStep(room, now, changes, rng, false);
    return true;
  }
  if (turn.deadline != null && turn.deadline <= now) {
    autoStep(room, now, changes, rng, true);
    return true;
  }
  return false;
}

export function act(room: Room, actor: Seat, command: Command, move: string, now: number, changes: Changes, rng: Random = randomInt) {
  if ('revision' in command && command.revision !== room.revision) throw new GameError('The room changed. Check the latest state and try again.');
  if (command.type === 'claim') {
    const host = seatOf(room, room.host);
    if (!expired(host, now) || !online(actor, now)) throw new GameError('The host still has their seat and controls.');
    room.host = actor.id;
    log(room, changes, { type: 'host', player: actor.id, text: actor.name + ' took over as host.' });
    return;
  }
  if (command.type === 'bid') {
    if (room.phase !== 'playing') throw new GameError('That auction has closed.');
    return bid(room, actor, command.auction, command.amount, now, changes);
  }
  const lobbyOnly = ['add-bot', 'remove-bot', 'visibility', 'settings', 'start'];
  if (lobbyOnly.includes(command.type) || command.type === 'rematch') {
    if (room.host !== actor.id) throw new GameError('Only the host can do that.', 403);
  }
  if (lobbyOnly.includes(command.type) && room.phase !== 'lobby') throw new GameError('Settings and seats are locked during a match.');
  switch (command.type) {
    case 'visibility': room.public = command.public === true; return;
    case 'add-bot': return addBot(room, command.level, now);
    case 'remove-bot': {
      const index = room.players.findIndex(player => player.id === command.seat && player.bot);
      if (index < 0) throw new GameError('That bot has already left.');
      room.players.splice(index, 1);
      return;
    }
    case 'settings': room.settings = settingsFrom(command.settings); return;
    case 'start':
      if (room.players.length < 2) throw new GameError('At least two players are needed.');
      return start(room, changes, now, rng);
    case 'rematch':
      if (room.phase !== 'finished') throw new GameError('Finish this match before starting a rematch.');
      room.phase = 'lobby';
      return;
  }
  if (!('turn' in command) || room.phase !== 'playing' || room.turn?.id !== command.turn) {
    throw new GameError('That turn has ended. The board has been updated.');
  }
  if (command.type === 'skip') {
    const active = seatOf(room, room.turn.player);
    if (!expired(active, now)) throw new GameError('That player is still within their reconnect grace period.');
    room.turn.deadline = now;
    return autoStep(room, now, changes, rng, true);
  }
  if (room.turn.player !== actor.id) throw new GameError('Wait for your turn.');
  if (room.auction) throw new GameError('Wait for the auction to finish.');
  play(room, actor, command, move, now, changes, rng);
}

export function verifyInventory(room: Room) {
  for (const player of room.players) {
    if (!Number.isInteger(player.cash) || player.cash < 0) throw new Error('Cash invariant failed.');
  }
  room.sites.forEach((state, index) => {
    const site = SITES[index];
    if (state.built < 0 || state.built > site.stages.length || (state.facility && state.built !== site.stages.length)) {
      throw new Error('Site invariant failed.');
    }
    if (state.owner && !room.players.some(p => p.id === state.owner && !p.out)) throw new Error('Owner invariant failed.');
    if (!state.owner && (state.built || state.facility)) throw new Error('Bank land invariant failed.');
  });
  room.doors.forEach((site, square) => {
    if (site === -1) return;
    const state = room.sites[site];
    if (!state?.owner || !state.built || !SITES[site].squares.includes(square) || SITES[site].striped.includes(square)) {
      throw new Error('Entrance invariant failed.');
    }
  });
}
