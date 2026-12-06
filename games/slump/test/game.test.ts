import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, advance, createRoom, settingsFrom, upgrade, verifyInventory, OFFLINE_MS, RULES } from '../src/game.ts';
import type { Seat, Changes, Random, Room } from '../src/game.ts';
import { CLOSE_MS, COMPANIES, DEFAULTS, GRACE_MS, wealth } from '../src/shared.ts';
import { TOP, TRACK, closingStop, dividendAt, isNews, isSlump, moveTraveller } from '../src/track.ts';
import { cardCount, drawNews, newsDeck } from '../src/news.ts';

const NOW = 100_000;
const makeSeat = (id: string): Seat => ({ id, name: id, cash: 500, lots: Array(6).fill(0), digest: id, lastSeen: NOW });
const fresh = (seats = 2, settings = {}) => {
  const room = createRoom('ABCDE2', makeSeat('A'), NOW);
  room.players.push(...Array.from({ length: seats - 1 }, (_, i) => makeSeat(String.fromCharCode(66 + i))));
  room.settings = { ...DEFAULTS, ...settings };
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

test('six companies start at Par with one more certificate than players', () => {
  const { room } = fresh(4);
  assert.equal(room.stocks.length, 6);
  assert.ok(room.stocks.every(s => s.price === 100 && s.traveller === 10 && s.total === 5 && s.supply === 5));
  assert.equal(DEFAULTS.seconds, 0);
  assert.equal(room.turn?.deadline, null);
});

test('buying and selling at the board price conserves certificates and charges a £2 fee each time', () => {
  const { room, changes } = fresh(3);
  const [a, b] = room.players;
  const base = { type: 'trade' as const, turn: room.turn!.id, company: 0, price: 100 };
  assert.throws(() => act(room, b, { ...base, cash: 500, side: 'buy', quantity: 1 }, 'bad', NOW, changes), /Wait for your turn/);
  act(room, a, { ...base, cash: 500, side: 'buy', quantity: 3 }, 'buy', NOW, changes);
  assert.deepEqual([a.cash, a.lots[0], room.stocks[0].supply], [198, 3, 1]);
  assert.throws(() => act(room, a, { ...base, cash: 500, side: 'buy', quantity: 1 }, 'stale', NOW, changes), /price changed/);
  assert.throws(() => act(room, a, { ...base, cash: 198, side: 'buy', quantity: 2 }, 'over', NOW, changes), /not enough certificates/);
  act(room, a, { ...base, cash: 198, side: 'sell', quantity: 2 }, 'sell', NOW, changes);
  assert.deepEqual([a.cash, a.lots[0], room.stocks[0].supply, wealth(a, room.stocks)], [396, 1, 3, 496]);
  assert.throws(() => act(room, a, { ...base, cash: 396, side: 'sell', quantity: 2 }, 'short', NOW, changes), /do not own/);
  assert.throws(() => act(room, a, { ...base, cash: 396, side: 'buy', quantity: 1.5 }, 'half', NOW, changes), /whole number/);
  assert.throws(() => act(room, a, { ...base, cash: 396, side: 'buy', quantity: 1, company: 6 }, 'firm', NOW, changes), /Choose a company/);
  assert.deepEqual(changes.ledger.map(row => [row.move, row.kind, row.cash]), [
    ['buy', 'buy', -300], ['buy', 'fee', -2], ['sell', 'sell', 200], ['sell', 'fee', -2],
  ]);
  a.cash = 101;
  assert.throws(() => act(room, a, { ...base, cash: 101, side: 'buy', quantity: 1 }, 'poor', NOW, changes), /enough cash/);
  verifyInventory(room);
});

test('the track has the board layout, slumps drop six rows and the top is 20%', () => {
  assert.equal(TRACK.length, 31);
  assert.equal(TRACK[0], 'Bankrupt');
  assert.equal(TRACK[10], '100');
  assert.equal(TRACK[20], '200');
  assert.deepEqual(TRACK.slice(21), ['News', '5%', '5%', '5%', '10%', 'Slump', '10%', '10%', 'Slump', '20%']);
  assert.deepEqual([8, 13, 21].map(isNews), [true, true, true]);
  assert.deepEqual(moveTraveller(20, 6), { to: 20, slump: true });
  assert.deepEqual(moveTraveller(27, 2), { to: 23, slump: true });
  assert.deepEqual(moveTraveller(27, 1), { to: 28, slump: false });
  assert.deepEqual(moveTraveller(28, 6), { to: TOP, slump: false });
  assert.deepEqual(moveTraveller(2, -5), { to: 0, slump: false });
  for (let stop = 0; stop <= TOP; stop++) {
    for (let die = 1; die <= 6; die++) {
      const { to, slump } = moveTraveller(stop, die);
      assert.ok(to >= 0 && to <= TOP && !isSlump(to));
      if (slump) assert.equal(to, Math.min(TOP, stop + die) - 6);
    }
  }
  assert.deepEqual([22, 23, 24, 25, 27, 28, 30, 21, 26, 15].map(dividendAt), [5, 5, 5, 10, 10, 10, 20, 0, 0, 0]);
});

test('each roll picks one company from six faces and moves only its traveller by a 1–6 die', () => {
  for (let company = 0; company < 6; company++) {
    for (let face = 0; face < 6; face++) {
      const { room, changes } = fresh();
      room.deck = [30]; // a quiet news day, in case the die lands on a news spot
      roll(room, changes, queue(company, face));
      const item = changes.activity.at(-1)!.roll!;
      const expected = moveTraveller(10, face + 1);
      assert.deepEqual([item.company, item.die, item.from, item.to, item.slump], [company, face + 1, 10, expected.to, false]);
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
  room.deck = [10, 0]; // special dividend £10, then record profits +4
  roll(room, changes, queue(2, 2)); // 10 → 13 (news)
  const first = changes.activity.at(-1)!.roll!;
  assert.equal(first.news?.title, 'Special dividend declared');
  assert.deepEqual([a.cash, b.cash], [520, 510]);
  assert.deepEqual(changes.ledger.filter(r => r.kind === 'bonus').map(r => r.cash), [20, 10]);
  room.stocks[4].traveller = 19;
  roll(room, changes, queue(4, 1)); // 19 → 21 (news row) → +4 → 25
  const second = changes.activity.at(-1)!.roll!;
  assert.deepEqual(second.news?.moves, [{ company: 4, from: 21, to: 25, slump: false }]);
  assert.equal(room.stocks[4].traveller, 25);
  assert.equal(room.deck.length, 0);
  for (const index of newsDeck()) {
    const stocks = room.stocks.map(s => ({ ...s }));
    const news = drawNews(index, 1, stocks, max => max - 1);
    assert.ok(stocks.every(s => s.traveller >= 0 && s.traveller <= TOP && !isSlump(s.traveller)));
    assert.ok(news.text.length > 0);
  }
  assert.equal(cardCount, 32);
  verifyInventory(room);
});

test('a random news card picks its company on the server and can trigger a slump', () => {
  const { room, changes } = fresh();
  room.deck = [13]; // export licence: random company +2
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
  room.stocks[5].traveller = 29; // one roll short of the top
  roll(room, changes, queue(5, 0)); // 29 → 30 (20%)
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
  verifyInventory(room);
});

test('a company that falls to Bankrupt wipes out its shares and relists at £100', () => {
  const { room, changes } = fresh(2, { target: 50_000 });
  const [a, b] = room.players;
  a.lots[3] = 2; b.lots[3] = 1; room.stocks[3].supply = 0;
  room.stocks[3].price = 20; room.stocks[3].traveller = 2; // never moves: drops two stops to Bankrupt
  room.stocks[0].traveller = 29;
  roll(room, changes, queue(0, 0));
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
    roll(room, changes, queue(0, 0), NOW + round * CLOSE_MS);
    if (round === 1) {
      assert.equal(room.phase, 'closing');
      assert.equal(advance(room, room.nextAt! - 1, changes), false);
      assert.equal(advance(room, room.nextAt!, changes), true);
    }
  }
  assert.equal(room.phase, 'finished');
  assert.deepEqual(room.result, { reason: 'rounds', rounds: 2, wealth: 500, winners: ['A', 'B', 'C'] });
});

test('reaching the target wins at the close for the richest player', () => {
  const { room, changes } = fresh(2, { target: 700 });
  const [a, b] = room.players;
  a.lots[1] = 3; b.lots[1] = 1; room.stocks[1].supply = 0;
  a.cash = 400; // 400 + 3 shares
  room.stocks[1].traveller = 29;
  roll(room, changes, queue(1, 0)); // 20% pays £20 a share and lifts the price to £120
  assert.equal(room.phase, 'finished');
  assert.deepEqual(room.result, { reason: 'target', rounds: 1, wealth: 400 + 60 + 360, winners: ['A'] });
});

test('settings validate boundaries; claim and skip use the grace period in untimed games', () => {
  assert.deepEqual(settingsFrom(DEFAULTS), DEFAULTS);
  assert.throws(() => settingsFrom({ ...DEFAULTS, target: 500 }), /exceed starting cash/);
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
