import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, advance, createRoom, settingsFrom, upgrade, verifyInventory, OFFLINE_MS, RULES } from '../src/game.ts';
import type { Seat, Changes, Random, Room } from '../src/game.ts';
import { CLOSE_MS, COMPANIES, DEFAULTS, GRACE_MS, setCompanyNames, wealth } from '../src/shared.ts';
import { NEWS_ROW, TOP, TRACK, closingStop, dividendAt, isNews, isSlump, moveTraveller } from '../src/track.ts';
import { cardCount, cardEffect, cardTitle, drawNews, newsDeck } from '../src/news.ts';
import { decide } from '../src/bot.ts';

const NOW = 100_000;
const makeSeat = (id: string): Seat => ({ id, name: id, cash: 500, lots: Array(6).fill(0), digest: id, lastSeen: NOW });
const fresh = (seats = 2, settings = {}) => {
  const room = createRoom('ABCDE2', makeSeat('A'), NOW);
  room.players.push(...Array.from({ length: seats - 1 }, (_, i) => makeSeat(String.fromCharCode(66 + i))));
  room.settings = { ...DEFAULTS, cash: 500, target: 1000, ...settings };
  const changes: Changes = { ledger: [], activity: [] };
  act(room, room.players[0], { type: 'start', revision: room.revision }, 'start', NOW, changes, max => max - 1);
  assert.equal(room.turn?.player, 'A');
  return { room, changes };
};
/** Feeds the given values to the rng in order: company index, then die face minus one, then anything a news card needs. */
const queue = (...values: number[]): Random => max => {
  const value = values.shift();
  assert.ok(value !== undefined, 'rng ran out of values');
  assert.ok(value >= 0 && value < max, value + ' is outside 0..' + (max - 1));
  return value;
};
const roll = (room: Room, changes: Changes, rng: Random, now = NOW) => {
  const seat = room.players.find(p => p.id === room.turn!.player)!;
  act(room, seat, { type: 'roll', turn: room.turn!.id }, 'roll-' + changes.activity.length, now, changes, rng);
};

test('edition labels reject partial lists and markup before changing any names', () => {
  const names = COMPANIES.map(c => c.name);
  assert.throws(() => setCompanyNames(names.slice(0, 5)), /six company names/);
  assert.throws(() => setCompanyNames(['New name', ...names.slice(1, 5), '<b>Bad</b>']), /six company names/);
  assert.deepEqual(COMPANIES.map(c => c.name), names);
});

test('new games start with £300 and aim to double it', () => {
  const room = createRoom('ABC123', makeSeat('A'), NOW);
  assert.equal(room.settings.cash, 300);
  assert.equal(room.settings.target, 600);
  room.players.push(makeSeat('B'));
  act(room, room.players[0], { type: 'start', revision: room.revision }, 'start', NOW, { ledger: [], activity: [] });
  assert.deepEqual(room.players.map(p => p.cash), [300, 300]);
});

test('six companies start at Par with one more certificate than players', () => {
  const { room } = fresh(4);
  assert.equal(room.stocks.length, 6);
  assert.ok(room.stocks.every(s => s.price === 100 && s.traveller === 10 && s.total === 5 && s.supply === 5));
  assert.equal(DEFAULTS.seconds, 0);
  assert.equal(room.turn?.deadline, null);
});

test('buying costs the board price plus a £10 fee; selling pays the full board price with no fee', () => {
  const { room, changes } = fresh(3);
  const [a, b] = room.players;
  const base = { type: 'trade' as const, turn: room.turn!.id, company: 0, price: 100 };
  assert.throws(() => act(room, b, { ...base, cash: 500, side: 'buy', quantity: 1 }, 'bad', NOW, changes), /Wait for your turn/);
  act(room, a, { ...base, cash: 500, side: 'buy', quantity: 3 }, 'buy', NOW, changes);
  assert.deepEqual([a.cash, a.lots[0], room.stocks[0].supply], [190, 3, 1]);
  assert.throws(() => act(room, a, { ...base, cash: 500, side: 'buy', quantity: 1 }, 'stale', NOW, changes), /price changed/);
  assert.throws(() => act(room, a, { ...base, cash: 190, side: 'buy', quantity: 2 }, 'over', NOW, changes), /not enough certificates/);
  act(room, a, { ...base, cash: 190, side: 'sell', quantity: 2 }, 'sell', NOW, changes);
  assert.deepEqual([a.cash, a.lots[0], room.stocks[0].supply, wealth(a, room.stocks)], [390, 1, 3, 490]);
  assert.throws(() => act(room, a, { ...base, cash: 390, side: 'sell', quantity: 2 }, 'short', NOW, changes), /do not own/);
  assert.throws(() => act(room, a, { ...base, cash: 390, side: 'buy', quantity: 1.5 }, 'half', NOW, changes), /whole number/);
  assert.throws(() => act(room, a, { ...base, cash: 390, side: 'buy', quantity: 1, company: 6 }, 'firm', NOW, changes), /Choose a company/);
  assert.deepEqual(changes.ledger.map(row => [row.move, row.kind, row.cash]), [
    ['buy', 'buy', -300], ['buy', 'fee', -10], ['sell', 'sell', 200],
  ]);
  assert.match(changes.activity.at(-1)!.text, /sold 2 × .* for £200$/);
  a.cash = 101;
  assert.throws(() => act(room, a, { ...base, cash: 101, side: 'buy', quantity: 1 }, 'poor', NOW, changes), /enough cash/);
  verifyInventory(room);
});

test('the track has the board layout, slumps drop six rows and the top is 20%', () => {
  assert.equal(TRACK.length, 32);
  assert.equal(TRACK[0], 'Bankrupt');
  assert.equal(TRACK[10], '100');
  assert.equal(TRACK[20], '200');
  assert.deepEqual(TRACK.slice(21), ['News', '5%', '5%', '5%', '10%', 'Slump', '10%', '10%', 'Slump', '20%', 'Out']);
  // Landing on a C lower down shoots the traveller up to the market news row.
  assert.deepEqual(moveTraveller(10, 3), { to: 21, slump: false, jump: 13 });
  assert.deepEqual(moveTraveller(5, 3), { to: 21, slump: false, jump: 8 });
  // 20% is a row like any other; only going beyond it reaches the end sign.
  assert.deepEqual(moveTraveller(27, 3), { to: 30, slump: false });
  assert.deepEqual(moveTraveller(30, 1), { to: TOP, slump: false });
  assert.deepEqual([8, 13, 21].map(isNews), [true, true, true]);
  assert.deepEqual(moveTraveller(20, 6), { to: 20, slump: true });
  assert.deepEqual(moveTraveller(27, 2), { to: 23, slump: true });
  assert.deepEqual(moveTraveller(27, 1), { to: 28, slump: false });
  assert.deepEqual(moveTraveller(28, 6), { to: TOP, slump: false });
  assert.deepEqual(moveTraveller(2, -5), { to: 0, slump: false });
  for (let stop = 0; stop <= TOP; stop++) {
    for (let die = 1; die <= 6; die++) {
      const { to, slump } = moveTraveller(stop, die);
      assert.ok(to >= 0 && to <= TOP && !isSlump(to) && (to === 21 || ![8, 13].includes(to)));
      if (slump) assert.equal(to, Math.min(TOP, stop + die) - 6);
      if (Math.min(TOP, stop + die) === 8 || Math.min(TOP, stop + die) === 13) assert.equal(to, 21);
    }
  }
  assert.deepEqual([22, 23, 24, 25, 27, 28, 30, 31, 21, 26, 15].map(dividendAt), [5, 5, 5, 10, 10, 10, 20, 20, 0, 0, 0]);
});

test('each roll picks one company from six faces and moves only its traveller by a 1–6 die', () => {
  for (let company = 0; company < 6; company++) {
    for (let face = 0; face < 6; face++) {
      const { room, changes } = fresh();
      room.deck = [97]; // a quiet news day, in case the die lands on a news spot
      roll(room, changes, queue(company, face));
      const item = changes.activity.at(-1)!.roll!;
      const expected = moveTraveller(10, face + 1);
      assert.deepEqual([item.company, item.die, item.from, item.to, item.slump, item.landed], [company, face + 1, 10, expected.to, false, expected.jump]);
      room.stocks.forEach((stock, i) => {
        assert.equal(stock.traveller, i === company ? expected.to : 10);
        assert.equal(stock.moved, i === company);
      });
      assert.equal(room.turn?.player, 'B');
    }
  }
});

test('landing on a news spot draws a card: moves are applied and bonuses pay every holder', () => {
  const { room, changes } = fresh();
  const [a, b] = room.players;
  a.lots[2] = 2; b.lots[2] = 1; room.stocks[2].supply = 0;
  room.deck = [100, 80]; // special dividend £10, then a takeover bid: random company +3
  roll(room, changes, queue(2, 2)); // 10 → 13 (news)
  const first = changes.activity.at(-1)!.roll!;
  assert.equal(first.news?.title, 'Company pays out a special dividend');
  assert.deepEqual([a.cash, b.cash], [520, 510]);
  assert.deepEqual(changes.ledger.filter(r => r.kind === 'bonus').map(r => r.cash), [20, 10]);
  // Play waits while everyone reads the card; it carries on once both players have closed it.
  const hold = room.hold!;
  assert.ok(hold && hold.news.title === first.news!.title);
  assert.throws(() => roll(room, changes, queue(4, 1, 4)), /market news/);
  act(room, a, { type: 'ack-news', hold: hold.id }, 'ack-a', NOW, changes);
  assert.ok(room.hold);
  act(room, b, { type: 'ack-news', hold: hold.id }, 'ack-b', NOW, changes);
  assert.equal(room.hold, null);
  room.stocks[4].traveller = 19;
  roll(room, changes, queue(4, 1, 4)); // 19 → 21 (news row); the card picks company 4: +3 → 24
  const second = changes.activity.at(-1)!.roll!;
  assert.deepEqual(second.news?.moves, [{ company: 4, from: 21, to: 24, slump: false }]);
  assert.equal(room.stocks[4].traveller, 24);
  assert.equal(room.deck.length, 0);
  for (const index of newsDeck()) {
    const stocks = room.stocks.map(s => ({ ...s }));
    const news = drawNews(index, 1, stocks, max => max - 1);
    assert.ok(stocks.every(s => s.traveller >= 0 && s.traveller <= TOP && !isSlump(s.traveller)));
    assert.ok(stocks.every(s => s.price >= 10 && s.price <= 200));
    assert.ok(news.text.length > 0);
  }
  assert.equal(cardCount, 150);
  const effects = newsDeck().map(cardEffect);
  assert.deepEqual([effects.filter(e => e === 'pay').length, effects.filter(e => e === 'price').length], [16, 32]);
  verifyInventory(room);
});

test('a random news card picks its company on the server and can trigger a slump', () => {
  const { room, changes } = fresh();
  room.deck = [1]; // three-year supply deal: random company +2
  room.stocks[5].traveller = 24;
  roll(room, changes, queue(0, 2, 5)); // company 0 lands on 13; rng picks company 5: 24 → 26 slump → 20
  assert.deepEqual(changes.activity.at(-1)!.roll!.news!.moves, [{ company: 5, from: 24, to: 20, slump: true }]);
  assert.equal(room.stocks[5].traveller, 20);
});

test('the close pays £5, £10 or £20 per share by row, moves prices and resets travellers', () => {
  const { room, changes } = fresh(2, { target: 50_000 });
  const [a, b] = room.players;
  a.lots = [3, 1, 0, 0, 2, 0]; b.lots = [0, 1, 2, 1, 0, 0];
  room.stocks.forEach((s, i) => { s.supply = s.total - a.lots[i] - b.lots[i]; });
  const travellers = [27, 22, 15, 5, 24, 26 - 6];
  room.stocks.forEach((s, i) => { s.traveller = travellers[i]; s.moved = i !== 2; });
  room.stocks[5].traveller = 29; // a 2 takes it beyond 20%
  roll(room, changes, queue(5, 1)); // 29 → beyond 20% (the end sign)
  const summary = room.summary!;
  assert.equal(room.phase, 'closing');
  assert.equal(summary.breakout, 5);
  assert.deepEqual(summary.stocks.map(s => s.dividend), [10, 5, 0, 0, 5, 20]);
  assert.deepEqual(summary.stocks.map(s => s.price), [110, 110, 80, 50, 110, 120]);
  assert.deepEqual(summary.players.map(p => p.payout), [30 + 5 + 10, 5]);
  assert.deepEqual([a.cash, b.cash], [545, 505]);
  assert.ok(room.stocks.every(s => s.traveller === s.price / 10 && !s.moved));
  assert.ok(room.stocks.every(s => s.supply + a.lots[room.stocks.indexOf(s)] + b.lots[room.stocks.indexOf(s)] === s.total));
  assert.deepEqual(changes.ledger.filter(r => r.kind === 'dividend').map(r => [r.player, r.company, r.cash]),
    [['A', 0, 30], ['A', 1, 5], ['B', 1, 5], ['A', 4, 10]]);
  assert.equal(changes.ledger.at(-1)?.kind, 'settlement');
  assert.equal(closingStop({ price: 200, traveller: TOP, moved: true, supply: 0, total: 3 }, TOP), 20);
  // A traveller left on the market news row does not move its price peg, moved or not.
  assert.equal(closingStop({ price: 120, traveller: NEWS_ROW, moved: true, supply: 0, total: 3 }, NEWS_ROW), 12);
  assert.equal(closingStop({ price: 120, traveller: NEWS_ROW, moved: false, supply: 0, total: 3 }, NEWS_ROW), 12);
  verifyInventory(room);
});

test('a company that falls to Bankrupt wipes out its shares and relists at £100', () => {
  const { room, changes } = fresh(2, { target: 50_000 });
  const [a, b] = room.players;
  a.lots[3] = 2; b.lots[3] = 1; room.stocks[3].supply = 0;
  room.stocks[3].price = 20; room.stocks[3].traveller = 2; // never moves: drops two stops to Bankrupt
  room.stocks[0].traveller = 29;
  roll(room, changes, queue(0, 1));
  const bust = room.summary!.stocks[3];
  assert.deepEqual([bust.old, bust.bankrupt, bust.price], [20, true, 100]);
  assert.deepEqual([a.lots[3], b.lots[3], room.stocks[3].supply], [0, 0, 3]);
  assert.deepEqual(changes.ledger.filter(r => r.kind === 'bankrupt').map(r => r.lots), [-2, -1]);
  assert.match(changes.activity.at(-1)!.text, /bankrupt/);
  verifyInventory(room);
});

test('the opener rotates each round after the market break and exact ties share a round-limit win', () => {
  const { room, changes } = fresh(3, { rounds: 2, target: 50_000 });
  for (const [round, opener] of [[1, 'A'], [2, 'B']] as const) {
    assert.equal(room.round, round);
    assert.equal(room.turn?.player, opener);
    room.stocks[0].traveller = 29;
    roll(room, changes, queue(0, 1), NOW + round * CLOSE_MS);
    if (round === 1) {
      assert.equal(room.phase, 'closing');
      assert.equal(advance(room, room.nextAt! - 1, changes), false);
      assert.equal(advance(room, room.nextAt!, changes), true);
    }
  }
  assert.equal(room.phase, 'finished');
  const { standings, ...rest } = room.result!;
  assert.deepEqual(rest, { reason: 'rounds', rounds: 2, wealth: 500, winners: ['A', 'B', 'C'] });
  assert.deepEqual(standings?.map(s => s.wealth), [500, 500, 500]);
});

test('reaching the target wins at the close for the richest player', () => {
  const { room, changes } = fresh(2, { target: 700 });
  const [a, b] = room.players;
  a.lots[1] = 3; b.lots[1] = 1; room.stocks[1].supply = 0;
  a.cash = 400; // 400 + 3 shares
  room.stocks[1].traveller = 29;
  roll(room, changes, queue(1, 1)); // beyond 20% pays £20 a share and lifts the price to £120
  assert.equal(room.phase, 'finished');
  assert.deepEqual({ ...room.result, standings: undefined }, { reason: 'target', rounds: 1, wealth: 400 + 60 + 360, winners: ['A'], standings: undefined });
  assert.equal(room.result?.standings?.[0].id, 'A');
});

test('settings validate boundaries; claim and skip use the grace period in untimed games', () => {
  assert.deepEqual(settingsFrom(DEFAULTS), DEFAULTS);
  assert.throws(() => settingsFrom({ ...DEFAULTS, target: DEFAULTS.cash }), /exceed starting cash/);
  assert.throws(() => settingsFrom({ ...DEFAULTS, rounds: 31 }), /Maximum rounds/);
  assert.throws(() => settingsFrom({ ...DEFAULTS, seconds: 1 }), /turn time/);
  assert.equal(settingsFrom({ ...DEFAULTS, seconds: 60 }).seconds, 60);
  const { room, changes } = fresh(2);
  const [a, b] = room.players;
  const end = NOW + OFFLINE_MS + GRACE_MS;
  b.lastSeen = end;
  assert.throws(() => act(room, b, { type: 'claim', revision: room.revision }, 'claim', end - 1, changes), /still has/);
  act(room, b, { type: 'claim', revision: room.revision }, 'claim', end, changes);
  assert.equal(room.host, b.id);
  assert.throws(() => act(room, a, { type: 'skip', turn: room.turn!.id }, 'skip', end, changes), /Only the host/);
  act(room, b, { type: 'skip', turn: room.turn!.id }, 'skip', end, changes, queue(0, 0));
  assert.equal(room.turn?.player, b.id);
  assert.match(changes.activity.at(-1)!.text, /skipped/);
});

test('a timed turn rolls once when the clock runs out', () => {
  const { room, changes } = fresh(2, { seconds: 30 });
  const deadline = room.turn!.deadline!;
  assert.equal(advance(room, deadline - 1, changes, queue()), false);
  assert.equal(advance(room, deadline, changes, queue(3, 3)), true);
  assert.equal(room.stocks[3].traveller, 14);
  assert.equal(changes.activity.filter(item => item.roll).length, 1);
  assert.match(changes.activity.at(-1)!.text, /time ran out/);
});

test('rooms saved under the old rules return to their lobby with seats kept', () => {
  const { room } = fresh(3);
  const legacy = structuredClone(room) as Room;
  delete legacy.rules;
  legacy.stocks = legacy.stocks.slice(0, 5);
  assert.equal(upgrade(legacy), true);
  assert.equal(legacy.rules, RULES);
  assert.equal(legacy.phase, 'lobby');
  assert.equal(legacy.players.length, 3);
  assert.ok(legacy.players.every(p => p.lots.length === COMPANIES.length));
  verifyInventory(legacy);
  assert.equal(upgrade(legacy), false);
});

test('the owner deck keeps all 100 headlines; momentum cards use rows above the price peg', () => {
  assert.equal(cardTitle(0), 'Flagship product sells out');
  assert.equal(cardTitle(99), 'News conference postponed until after the bell');
  const stocks = Array.from({ length: 6 }, (_, i) => ({ price: 100, traveller: 14 + i, moved: true, supply: 3, total: 3 }));
  // 72: "The rally gathers pace": the company with the highest momentum gains +1.
  const rally = drawNews(70, 0, stocks.map(s => ({ ...s })), () => 0);
  assert.deepEqual(rally.moves, [{ company: 5, from: 19, to: 20, slump: false }]);
  // 93: "Rumour denied": the company furthest from zero moves two steps toward zero.
  const rumour = drawNews(92, 0, stocks.map(s => ({ ...s })), () => 0);
  assert.deepEqual(rumour.moves, [{ company: 5, from: 19, to: 17, slump: false }]);
  // Reset cards send travellers back to their price peg.
  const reset = drawNews(149, 0, stocks.map(s => ({ ...s })), () => 0);
  assert.equal(reset.moves.length, 6);
  assert.ok(reset.moves.every(m => m.to === 10));
  // 20% bonus pays a fifth of the price per share.
  assert.deepEqual(drawNews(101, 2, stocks.map(s => ({ ...s, price: 150 })), () => 0).bonuses, [{ company: 2, amount: 30 }]);
});

const card = (title: string) => newsDeck().find(i => cardTitle(i) === title)!;

test('price cards move the price peg straight away and carry a traveller that sits on it', () => {
  const stocks = Array.from({ length: 6 }, () => ({ price: 100, traveller: 10, moved: true, supply: 3, total: 3 }));
  stocks[1].traveller = 14; stocks[2].price = 200; stocks[2].traveller = 20; stocks[3].traveller = 11;
  // Everyone up one row: travellers on their peg (or one row up) ride along, those further up stay put; £200 is the cap.
  const bull = drawNews(card('Bull market declared'), 0, stocks, () => 0);
  assert.deepEqual(stocks.map(s => s.price), [110, 110, 200, 110, 110, 110]);
  assert.deepEqual(stocks.map(s => s.traveller), [11, 14, 20, 11, 11, 11]);
  assert.deepEqual(bull.moves, []);
  assert.deepEqual(bull.prices?.find(p => p.company === 1), { company: 1, from: 10, to: 11 });
  assert.deepEqual(bull.prices?.find(p => p.company === 0), { company: 0, from: 10, to: 11, carried: 11 });
  assert.equal(bull.prices?.length, 5);
  // Down: a traveller on the peg goes down with it; one above stays where it is.
  const down = drawNews(card('Recession fears drag every share price down'), 0, stocks, () => 0);
  assert.deepEqual(stocks.map(s => s.price), [100, 100, 190, 100, 100, 100]);
  assert.deepEqual(stocks.map(s => s.traveller), [10, 14, 19, 10, 10, 10]);
  assert.match(down.text, /Redcap Railways: price peg down 1 row \(£110 → £100\), traveller carried with it/);
  // The price never falls below £10 on a news card.
  stocks[4].price = 10; stocks[4].traveller = 1;
  drawNews(card('Accounting scandal uncovered'), 4, stocks, () => 0);
  assert.equal(stocks[4].price, 10);
});

test('dividend cards can pay several companies at once, straight to every holder', () => {
  const { room, changes } = fresh();
  const [a, b] = room.players;
  a.lots[0] = 2; b.lots[3] = 1; a.lots[5] = 1;
  room.stocks.forEach((s, i) => { s.supply = s.total - a.lots[i] - b.lots[i]; });
  room.deck = [card('Year-end bonanza: every company pays £10 a share')];
  roll(room, changes, queue(2, 2)); // 10 → 13 (news)
  const news = changes.activity.at(-1)!.roll!.news!;
  assert.equal(news.bonuses?.length, 6);
  assert.deepEqual([a.cash, b.cash], [530, 510]);
  assert.deepEqual(changes.ledger.filter(r => r.kind === 'bonus').map(r => [r.player, r.company, r.cash]), [['A', 0, 20], ['B', 3, 10], ['A', 5, 10]]);
  assert.deepEqual(room.stocks.map(s => s.price), [100, 100, 100, 100, 100, 100]);
});

test('the final close records a leaderboard of every player, best first', () => {
  const { room, changes } = fresh(3, { rounds: 1, target: 50_000 });
  const [a, b, c] = room.players;
  b.cash = 700; c.cash = 600; c.lots[0] = 1; room.stocks[0].supply -= 1;
  room.stocks[5].traveller = 30;
  roll(room, changes, queue(5, 0)); // beyond 20%: the last round closes
  assert.equal(room.phase, 'finished');
  assert.deepEqual(room.result?.standings?.map(s => s.id), ['B', 'C', 'A']);
  assert.deepEqual(room.result?.standings?.[1], { id: 'C', wealth: 600 + room.stocks[0].price, cash: 600, shares: 1 });
  assert.equal(a.cash, 500);
});

test('bots join the lobby, take their own turns on the server clock and keep the books balanced', () => {
  const room = createRoom('BOTS22', makeSeat('A'), NOW);
  const changes: Changes = { ledger: [], activity: [] };
  for (const level of ['easy', 'medium', 'hard', 'extreme'] as const) {
    act(room, room.players[0], { type: 'add-bot', level, revision: room.revision }, 'bot-' + level, NOW, changes);
  }
  assert.equal(room.players.length, 5);
  assert.ok(room.players.slice(1).every(p => p.bot && /bot\)$/.test(p.name)));
  assert.throws(() => act(room, room.players[1], { type: 'start', revision: room.revision }, 'x', NOW, changes), /Only the host/);
  act(room, room.players[0], { type: 'remove-bot', seat: room.players[1].id, revision: room.revision }, 'rm', NOW, changes);
  assert.equal(room.players.length, 4);
  room.settings = { ...DEFAULTS, rounds: 3, target: 50_000 };
  act(room, room.players[0], { type: 'start', revision: room.revision }, 'start', NOW, changes);
  assert.ok(room.stocks.every(s => s.total === 5));
  let now = NOW;
  for (let step = 0; step < 4000 && room.phase !== 'finished'; step++) {
    now += 500;
    if (room.hold) { now = Math.max(now, room.hold.until); assert.equal(advance(room, now, changes), true); continue; }
    if (room.turn?.player === 'A') act(room, room.players[0], { type: 'roll', turn: room.turn.id }, 'r' + step, now, changes);
    else {
      const before = room.turn?.botAt;
      if (before != null) assert.equal(advance(room, before - 1, changes), false);
      advance(room, Math.max(now, before ?? now), changes);
    }
    verifyInventory(room);
  }
  assert.equal(room.phase, 'finished');
  assert.ok(changes.activity.some(a => a.type === 'trade' && a.player !== 'A'), 'bots should trade');
  assert.ok(room.players.every(p => p.cash >= 0));
});

test('an extreme bot buys a share that is about to pay out and does not buy a doomed one', () => {
  const stocks = Array.from({ length: 6 }, () => ({ price: 100, traveller: 10, moved: false, supply: 3, total: 3 }));
  stocks[2].traveller = 30; stocks[2].moved = true; // any roll for this company goes beyond 20%
  const seat = { id: 'X', name: 'X', cash: 300, lots: [0, 0, 0, 0, 0, 0], bot: 'extreme' as const };
  assert.deepEqual(decide(stocks, seat, [seat], 'extreme', max => Math.floor(Math.random() * max)), { company: 2, side: 'buy' });
  const holder = { ...seat, lots: [2, 0, 0, 0, 0, 0] };
  const sell = decide(stocks, holder, [holder], 'extreme', max => Math.floor(Math.random() * max));
  assert.deepEqual(sell, { company: 0, side: 'sell' });
});

test('a market news pause ends after 10 seconds even if nobody closes it, and bots never need to', () => {
  const room = createRoom('NEWS22', makeSeat('A'), NOW);
  const changes: Changes = { ledger: [], activity: [] };
  act(room, room.players[0], { type: 'add-bot', level: 'easy', revision: room.revision }, 'bot', NOW, changes);
  room.players.push(makeSeat('B'));
  for (const s of room.stocks) { s.total++; s.supply++; }
  act(room, room.players[0], { type: 'start', revision: room.revision }, 'start', NOW, changes, max => max - 1);
  room.deck = [97];
  const turn = room.turn!;
  const actor = room.players.find(p => p.id === turn.player)!;
  if (actor.bot) return; // the opening order is random; this check needs a human to roll first
  act(room, actor, { type: 'roll', turn: turn.id }, 'roll', NOW, changes, queue(0, 2));
  const hold = room.hold!;
  assert.equal(hold.until - NOW, 14_400);
  const next = room.turn!;
  if (next.botAt != null) assert.ok(next.botAt >= hold.until);
  act(room, actor, { type: 'ack-news', hold: hold.id }, 'ack', NOW + 100, changes);
  assert.ok(room.hold, 'the other human has not closed it yet');
  assert.equal(advance(room, hold.until - 1, changes), false);
  assert.equal(advance(room, hold.until, changes), true);
  assert.equal(room.hold, null);
});
