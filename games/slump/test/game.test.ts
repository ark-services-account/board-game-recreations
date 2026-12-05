import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, advance, createRoom, settingsFrom, verifyInventory, MOVES, OFFLINE_MS } from '../src/game.ts';
import type { Seat, Changes, Random } from '../src/game.ts';
import { CLOSE_MS, DEFAULTS, GRACE_MS, wealth, initialStocks } from '../src/shared.ts';
import { moveTraveller, pegResult, spotStop, TRACK, TOP } from '../src/track.ts';
import { newsDeck, resolveNews } from '../src/news.ts';

const NOW = 100_000;
const makeSeat = (id: string): Seat => ({ id, name: id, cash: 500, lots: [0, 0, 0, 0, 0], digest: id, lastSeen: NOW });
const fresh = (seats = 2, settings = {}, legacy = true) => {
  const room = createRoom('ABCDE2', makeSeat('A'), NOW);
  room.players.push(...Array.from({ length: seats - 1 }, (_, i) => makeSeat(String.fromCharCode(66 + i))));
  room.settings = { ...DEFAULTS, ...settings };
  const changes: Changes = { ledger: [], activity: [] };
  act(room, room.players[0], { type: 'start', revision: room.revision }, 'start', NOW, changes, max => max - 1);
  if (legacy) {
    room.stocks = initialStocks();
    room.deck = Array.from({ length: 10 }, (_, i) => i);
  }
  assert.equal(room.turn?.player, 'A');
  return { room, changes };
};

test('whole-lot buy and sale conserve inventory and post separate fees', () => {
  const { room, changes } = fresh();
  const [a, b] = room.players;
  const base = { type: 'trade' as const, turn: room.turn!.id, company: 0, price: 100 };
  assert.throws(() => act(room, b, { ...base, cash: 500, side: 'buy', quantity: 1 }, 'bad', NOW, changes), /Wait for your turn/);
  act(room, a, { ...base, cash: 500, side: 'buy', quantity: 3 }, 'buy', NOW, changes);
  assert.throws(() => act(room, a, { ...base, cash: 500, side: 'buy', quantity: 1 }, 'stale', NOW, changes), /fresh quote/);
  assert.deepEqual([a.cash, a.lots[0], room.stocks[0].supply], [198, 3, 21]);
  act(room, a, { ...base, cash: 198, side: 'sell', quantity: 2 }, 'sell', NOW, changes);
  assert.deepEqual([a.cash, a.lots[0], room.stocks[0].supply, wealth(a, room.stocks)], [396, 1, 23, 496]);
  assert.deepEqual(changes.ledger.map(row => [row.move, row.kind, row.cash]), [
    ['buy', 'buy', -300], ['buy', 'fee', -2], ['sell', 'sell', 200], ['sell', 'fee', -2],
  ]);
  verifyInventory(room);
});

test('track rolls select one company, skip both halts and close immediately on breakout', () => {
  const { room, changes } = fresh(4, { target: 10_000 }, false);
  assert.equal(room.stocks[2].supply, 5);
  room.deck = [99];
  const actor = room.players[0];
  const trade = { type: 'trade' as const, turn: room.turn!.id, company: 2, side: 'buy' as const, cash: 500, price: 105 };
  assert.throws(() => act(room, actor, { ...trade, quantity: 6 }, 'oversupply', NOW, changes), /fewer lots/);
  act(room, actor, { ...trade, quantity: 1 }, 'buy', NOW, changes);
  assert.equal(actor.cash, 393);
  assert.equal(room.stocks[2].supply, 4);
  const rng = (max: number) => max === 5 ? 2 : 5;
  for (let i = 0; i < 4; i++) {
    const turn = room.turn!;
    const player = room.players.find(seat => seat.id === turn.player)!;
    act(room, player, { type: 'roll', turn: turn.id }, 'roll', NOW, changes, rng);
    assert.equal(changes.activity.filter(item => item.roll).at(-1)?.roll?.die, 6);
    if (i < 3) {
      assert.equal(room.phase, 'playing');
      assert.equal(room.stocks[2].traveller, spotStop(100) + (i + 1) * 6);
      assert.equal(room.stocks[0].traveller, spotStop(100));
    }
  }
  assert.equal(room.phase, 'closing');
  assert.equal(room.summary?.stocks[2].pegMove, 2);
  assert.equal(room.summary?.stocks[2].dividend, 20);
  assert.equal(actor.cash, 413);
  assert.equal(room.stocks[2].price, 120);
  assert.equal(room.stocks[0].price, 80);
  assert.ok(room.stocks.every(stock => stock.traveller === spotStop(stock.price)));
  verifyInventory(room);
  TRACK.forEach((label, i) => {
    if (label === 'Halt') assert.equal(moveTraveller(i - 1, 1), i + 1);
  });
  assert.deepEqual(pegResult({ price: 100, supply: 5, momentum: 0, traveller: 10 }), { movement: -1, rate: 0 });
  assert.deepEqual(pegResult({ price: 100, supply: 5, momentum: 0, traveller: TOP - 1 }), { movement: 1, rate: 20 });
});

test('all 100 headlines preserve the input, respect caps and choose distinct companies', () => {
  const indices = newsDeck();
  assert.equal(indices.length, 100);
  assert.equal(newsDeck('calm').length, 98);
  assert.ok(newsDeck('volatile').length < 100);
  const stocks = initialStocks();
  stocks.forEach((stock, i) => { stock.momentum = i * 2 - 4; });
  const before = structuredClone(stocks);
  for (const index of indices) {
    const outcome = resolveNews(index, stocks, max => max - 1);
    assert.equal(new Set(outcome.selected).size, outcome.selected.length);
    assert.ok(outcome.applied.every((delta, i) => Math.abs(stocks[i].momentum + delta) <= 4));
    assert.deepEqual(stocks, before);
  }
  assert.deepEqual(resolveNews(40, stocks, () => 0).selected, [0, 1]);
  const ties = initialStocks();
  assert.deepEqual(resolveNews(67, ties, max => max - 1).selected, [4, 3]);
  assert.deepEqual(resolveNews(89, stocks, () => 0).applied, [0, -2, -2, -2, -2]);
  assert.deepEqual(resolveNews(99, stocks, () => 0).selected, []);
});

test('orders reject excess holdings, cash, supply and fractional lots', () => {
  const { room, changes } = fresh(2, { cash: 2500, target: 10_000 });
  const [a] = room.players;
  const base = { type: 'trade' as const, turn: room.turn!.id, company: 0, price: 100 };
  const order = (quantity: number, side: 'buy' | 'sell' = 'buy', company = 0) =>
    act(room, a, { ...base, cash: a.cash, quantity, side, company }, 'order', NOW, changes);
  assert.throws(() => order(1, 'sell'), /fewer lots to sell/);
  assert.throws(() => order(1.5), /whole number/);
  assert.throws(() => order(1, 'buy', 5), /Choose a company/);
  order(24);
  assert.throws(() => order(1), /fewer lots available/);
  assert.throws(() => order(1, 'buy', 1), /enough cash/);
  assert.equal(a.cash, 98);
  verifyInventory(room);
});

test('each die has six faces and each market-wide movement applies to every company', () => {
  for (let face = 0; face < 6; face++) {
    for (let outcome = 0; outcome < 6; outcome++) {
      const { room, changes } = fresh();
      const dice = [face, outcome];
      const rng: Random = max => { assert.equal(max, 6); return dice.shift()!; };
      act(room, room.players[0], { type: 'roll', turn: room.turn!.id }, 'roll', NOW, changes, rng);
      assert.deepEqual(changes.activity.at(-1)?.roll, { company: face, movement: MOVES[outcome] });
      assert.deepEqual(room.stocks.map((s, i) => s.momentum),
        room.stocks.map((_, i) => i === face || face === 5 ? MOVES[outcome] : 0));
      assert.equal(room.deck.length, 10);
    }
  }
});

test('market close caps momentum and prices, applies event and records dividends and before/after wealth', () => {
  const { room, changes } = fresh();
  room.deck = [0];
  const [a, b] = room.players;
  a.lots[0] = 2;
  room.stocks[0] = { price: 290, supply: 22, momentum: 3 };
  room.stocks[1] = { price: 30, supply: 24, momentum: -4 };
  act(room, a, { type: 'roll', turn: room.turn!.id }, 'r1', NOW, changes, () => 5);
  const dice = [1, 0];
  act(room, b, { type: 'roll', turn: room.turn!.id }, 'r2', NOW, changes, () => dice.shift()!);
  const summary = room.summary!;
  assert.deepEqual(summary.event.applied, [0, 1, 1, 1, 1]);
  assert.deepEqual(summary.stocks[0], { old: 290, price: 300, momentum: 4, dividend: 12 });
  assert.deepEqual(summary.stocks[1], { old: 30, price: 20, momentum: -3, dividend: 0 });
  assert.deepEqual(summary.players[0], { id: a.id, before: 1080, after: 1124, payout: 24 });
  assert.equal(a.cash, 524);
  assert.equal(room.result?.reason, 'target');
  assert.deepEqual(room.result?.winners, [a.id]);
  assert.ok(room.stocks.every(stock => stock.momentum === 0));
  assert.deepEqual(changes.ledger.slice(-2).map(row => row.kind), ['dividend', 'settlement']);
  verifyInventory(room);
});

test('event chooses its random company on the server', () => {
  const { room, changes } = fresh();
  room.deck = [2];
  const draw = [0, 2, 0, 2, 4];
  for (const actor of room.players) act(room, actor, { type: 'roll', turn: room.turn!.id }, 'roll', NOW, changes, max => {
    const index = draw.shift()!;
    assert.ok(index >= 0 && index < max);
    return index;
  });
  assert.deepEqual(room.summary?.event.applied, [0, 0, 0, 0, 2]);
  assert.equal(room.stocks[4].price, 120);
});

test('three-player opening rotation follows a market break, and exact ties share a round-limit victory', () => {
  const { room, changes } = fresh(3, { rounds: 3 });
  for (const [i, order] of [['A', 'B', 'C'], ['B', 'C', 'A'], ['C', 'A', 'B']].entries()) {
    const startAt = NOW + i * CLOSE_MS;
    for (const id of order) {
      assert.equal(room.turn?.player, id);
      act(room, room.players.find(p => p.id === id)!, { type: 'roll', turn: room.turn!.id }, 'roll', startAt, changes, () => 0);
    }
    if (i < 2) {
      assert.equal(room.phase, 'closing');
      assert.equal(room.turn, null);
      assert.equal(advance(room, startAt + CLOSE_MS - 1, changes), false);
      assert.equal(advance(room, startAt + CLOSE_MS, changes), true);
    }
  }
  assert.deepEqual(room.result, { reason: 'rounds', rounds: 3, wealth: 500, winners: ['A', 'B', 'C'] });
});

test('settings validate boundaries and host and skip permissions use the grace period', () => {
  assert.deepEqual(settingsFrom(DEFAULTS), DEFAULTS);
  assert.throws(() => settingsFrom({ ...DEFAULTS, target: 500 }), /exceed starting cash/);
  assert.throws(() => settingsFrom({ ...DEFAULTS, rounds: 31 }), /Maximum rounds/);
  assert.throws(() => settingsFrom({ ...DEFAULTS, seconds: 1 }), /turn time/);
  const { room, changes } = fresh(2, { seconds: 0 });
  const [a, b] = room.players;
  const end = NOW + OFFLINE_MS + GRACE_MS;
  b.lastSeen = end;
  assert.throws(() => act(room, b, { type: 'claim', revision: room.revision }, 'claim', end - 1, changes), /still has/);
  act(room, b, { type: 'claim', revision: room.revision }, 'claim', end, changes);
  assert.equal(room.host, b.id);
  assert.throws(() => act(room, a, { type: 'skip', turn: room.turn!.id }, 'skip', end, changes), /Only the host/);
  act(room, b, { type: 'skip', turn: room.turn!.id }, 'skip', end, changes, () => 0);
  assert.equal(room.turn?.player, b.id);
});
