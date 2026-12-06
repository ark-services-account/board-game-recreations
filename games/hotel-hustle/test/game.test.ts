import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, advance, createRoom, verifyInventory, travel } from '../src/game.ts';
import type { Changes, Room, Seat } from '../src/game.ts';
import { BANK_INCOME, FRONTAGE, LOOP, SITES, SQUARES, nightly, stars } from '../src/shared.ts';
import type { Command } from '../src/shared.ts';

const NOW = 1_000_000;
const site = (id: string) => SITES.findIndex(s => s.id === id);
const seat = (id: string, name: string): Seat => ({ id, name, digest: 'd' + id, lastSeen: NOW, cash: 12_000, colour: 0, pos: 0, out: false });

/** A random source that hands out queued values first (die faces are value + 1), then zeros. */
function queue(...values: number[]) {
  const list = [...values];
  return (max: number) => {
    const value = list.length ? list.shift()! : 0;
    assert.ok(value < max, 'queued ' + value + ' for a range of ' + max);
    return value;
  };
}

/** A started room with seats in the given order, A to move. */
function game(names = ['Ada', 'Ben']) {
  const seats = names.map((name, i) => ({ ...seat(String.fromCharCode(97 + i), name), colour: i }));
  const room = createRoom('ABCDEF', seats[0], NOW);
  room.players.push(...seats.slice(1));
  run(room, seats[0], { type: 'start', revision: room.revision }, queue());
  room.order = seats.map(s => s.id);
  room.turn!.player = seats[0].id;
  return { room, seats };
}

function run(room: Room, actor: Seat, command: Command, rng = queue(), now = NOW): Changes {
  const changes: Changes = { activity: [], ledger: [] };
  act(room, actor, command, 'm' + room.sequence, now, changes, rng);
  verifyInventory(room);
  if ('revision' in command) room.revision++;
  return changes;
}
const turnId = (room: Room) => room.turn!.id;
const rollDie = (room: Room, actor: Seat, face: number, ...more: number[]) => run(room, actor, { type: 'roll', turn: turnId(room) }, queue(face - 1, ...more));
const end = (room: Room, actor: Seat) => run(room, actor, { type: 'end', turn: turnId(room) });

test('the board has the documented mix of squares and every buy square borders a site', () => {
  const count = (kind: string) => SQUARES.filter(k => k === kind).length;
  assert.equal(SQUARES.length, LOOP + 1);
  assert.deepEqual([count('permit'), count('buy'), count('build'), count('door')], [12, 12, 2, 3]);
  assert.deepEqual(SITES.map(s => s.stages.length).sort(), [1, 3, 3, 3, 4, 4, 5, 5]);
  SQUARES.forEach((kind, square) => { if (kind === 'buy') assert.ok(FRONTAGE[square].length > 0, 'square ' + square); });
  for (const s of SITES) {
    assert.equal(s.rates.length, s.stages.length);
    assert.equal(s.buyback * 2, s.land);
    assert.ok(s.squares.some(sq => SQUARES[sq] === 'buy'), s.name + ' can be bought somewhere');
  }
});

test('cars count squares from Start, wrap after 29, skip taken squares and cross the lines', () => {
  const { room, seats: [a, b] } = game();
  assert.equal(travel(room, a, 3).to, 3);
  b.pos = 3;
  assert.deepEqual(travel(room, a, 3), { from: 0, to: 4, path: [1, 2, 3, 4], red: false, yellow: false, bumped: true });
  a.pos = 27;
  assert.deepEqual(travel(room, a, 4).path, [28, 29, 1, 2]);
  a.pos = 6;
  assert.equal(travel(room, a, 2).red, true);
  a.pos = 20;
  assert.equal(travel(room, a, 2).yellow, true);
  a.pos = 0;
  b.pos = 0;
  rollDie(room, a, 6);
  assert.equal(a.pos, 6);
  end(room, a);
  assert.equal(room.turn!.player, a.id, 'a six earns another turn');
  rollDie(room, a, 2);
  assert.equal(a.pos, 8);
  assert.equal(a.cash, 12_000 + BANK_INCOME, 'crossing the red line pays the bank income');
  end(room, a);
  assert.equal(room.turn!.player, b.id);
});

test('buying bank land, forced buy-back of bare land, and no building on the turn of purchase', () => {
  const { room, seats: [a, b] } = game();
  const boat = site('riverboat');
  rollDie(room, a, 1);
  assert.equal(SQUARES[a.pos], 'buy');
  run(room, a, { type: 'buy', turn: turnId(room), site: boat });
  assert.equal(room.sites[boat].owner, a.id);
  assert.equal(a.cash, 12_000 - SITES[boat].land);
  assert.throws(() => run(room, a, { type: 'buy', turn: turnId(room), site: boat }), /already used/);
  end(room, a);
  a.pos = 5;
  b.pos = 27;
  rollDie(room, b, 3);
  assert.equal(b.pos, 1);
  run(room, b, { type: 'buy', turn: turnId(room), site: boat });
  assert.equal(room.sites[boat].owner, b.id);
  assert.equal(a.cash, 12_000 - SITES[boat].land + SITES[boat].buyback);
  assert.equal(b.cash, 12_000 - SITES[boat].buyback);
  end(room, b);
  // Once built on, the land can no longer be forced out of its owner's hands.
  room.sites[boat].built = 1;
  b.pos = 5;
  a.pos = 28;
  rollDie(room, a, 2);
  assert.equal(a.pos, 1);
  assert.throws(() => run(room, a, { type: 'buy', turn: turnId(room), site: boat }), /cannot be bought/);
});

test('planning permits: green pays list price, red refuses, free builds for nothing, double must be paid', () => {
  const { room, seats: [a, b] } = game();
  const castle = site('castle');
  room.sites[castle] = { owner: a.id, built: 0, facility: false, bought: 0 };
  const permitOn = (face: number, count = 1) => {
    a.pos = 0;
    b.pos = 20;
    room.turn!.player = a.id;
    rollDie(room, a, 2);
    assert.equal(SQUARES[a.pos], 'permit');
    run(room, a, { type: 'permit', turn: turnId(room), site: castle, count }, queue(face));
    end(room, a);
    end(room, b === undefined ? a : (rollDie(room, b, 1), b));
  };
  permitOn(0, 2);
  assert.equal(room.sites[castle].built, 2);
  assert.equal(a.cash, 12_000 - 3600 - 2700);
  permitOn(3);
  assert.equal(room.sites[castle].built, 2, 'red refuses');
  permitOn(4);
  assert.equal(room.sites[castle].built, 3, 'free');
  assert.equal(a.cash, 12_000 - 3600 - 2700);
  const before = a.cash;
  permitOn(5);
  assert.equal(room.sites[castle].built, 4);
  assert.equal(a.cash, before - 2 * 1800, 'double price');
  assert.equal(stars(castle, room.sites[castle]), 4);
});

test('a stay costs the nightly price times the nights die, and is settled before the square action', () => {
  const { room, seats: [a, b] } = game();
  const castle = site('castle');
  room.sites[castle] = { owner: b.id, built: 2, facility: false, bought: 0 };
  room.doors[11] = castle;
  a.pos = 10;
  rollDie(room, a, 1, 3);
  assert.equal(a.pos, 11);
  const rent = nightly(castle, room.sites[castle]) * 4;
  assert.equal(rent, 1600);
  assert.equal(a.cash, 12_000 - rent);
  assert.equal(b.cash, 12_000 + rent);
  // The square (a buy square) can still be used afterwards.
  run(room, a, { type: 'buy', turn: turnId(room), site: site('volcano') });
  assert.equal(room.sites[site('volcano')].owner, a.id);
});

test('entrances: free on the entrance square, paid after the yellow line, never on stripes or twice on one square', () => {
  const { room, seats: [a] } = game();
  const neon = site('neon');
  const windmill = site('windmill');
  room.sites[neon] = { owner: a.id, built: 1, facility: false, bought: 0 };
  room.sites[windmill] = { owner: a.id, built: 2, facility: false, bought: 0 };
  a.pos = 13;
  rollDie(room, a, 1);
  assert.equal(SQUARES[a.pos], 'door');
  assert.throws(() => run(room, a, { type: 'door', turn: turnId(room), site: neon, square: 20, paid: false }), /cannot go/);
  run(room, a, { type: 'door', turn: turnId(room), site: neon, square: 18, paid: false });
  assert.equal(room.doors[18], neon);
  assert.throws(() => run(room, a, { type: 'door', turn: turnId(room), site: neon, square: 17, paid: true }), /control tower/);
  end(room, a);
  end(room, (rollDie(room, room.players[1], 1), room.players[1]));
  a.pos = 20;
  rollDie(room, a, 3);
  assert.deepEqual(room.turn!.doors, [windmill, neon].sort((x, y) => x - y));
  run(room, a, { type: 'door', turn: turnId(room), site: windmill, square: 22, paid: true });
  assert.equal(a.cash, 12_000 - SITES[windmill].entrance);
  assert.throws(() => run(room, a, { type: 'door', turn: turnId(room), site: windmill, square: 23, paid: true }), /control tower/);
  assert.throws(() => run(room, a, { type: 'door', turn: turnId(room), site: neon, square: 18, paid: true }), /cannot go/);
});

test('facilities come after every building, on a later turn, or straight away from a free-building square', () => {
  const { room, seats: [a, b] } = game();
  const light = site('lighthouse');
  room.sites[light] = { owner: a.id, built: 0, facility: false, bought: 0 };
  a.pos = 0;
  rollDie(room, a, 2);
  run(room, a, { type: 'permit', turn: turnId(room), site: light, count: 1 }, queue(0));
  assert.throws(() => run(room, a, { type: 'facility', turn: turnId(room), site: light }), /later turn|turn after/);
  end(room, a);
  rollDie(room, b, 1);
  end(room, b);
  run(room, a, { type: 'facility', turn: turnId(room), site: light });
  assert.equal(room.sites[light].facility, true);
  const tree = site('treetop');
  room.sites[tree] = { owner: a.id, built: 3, facility: false, bought: 0 };
  a.pos = 3;
  rollDie(room, a, 6);
  assert.equal(SQUARES[a.pos], 'build');
  run(room, a, { type: 'free-build', turn: turnId(room), site: tree });
  assert.equal(room.sites[tree].facility, true);
});

test('a debt forces an auction; the highest bid takes the hotel as it stands, no bid clears it', () => {
  const { room, seats: [a, b, c] } = game(['Ada', 'Ben', 'Cleo']);
  const castle = site('castle');
  const boat = site('riverboat');
  const tree = site('treetop');
  room.sites[castle] = { owner: b.id, built: 4, facility: true, bought: 0 };
  room.doors[11] = castle;
  room.sites[boat] = { owner: a.id, built: 3, facility: false, bought: 0 };
  room.doors[1] = boat;
  room.sites[tree] = { owner: a.id, built: 0, facility: false, bought: 0 };
  a.cash = 500;
  a.pos = 10;
  b.pos = 25;
  c.pos = 26;
  rollDie(room, a, 1, 5);
  assert.equal(room.turn!.phase, 'debt');
  assert.equal(room.turn!.debt!.amount, 1100 * 6);
  run(room, a, { type: 'sell', turn: turnId(room), site: boat });
  assert.equal(room.turn!.phase, 'auction');
  const auction = room.auction!;
  assert.throws(() => run(room, a, { type: 'bid', auction: auction.id, amount: 1000 }), /own hotel/);
  run(room, c, { type: 'bid', auction: auction.id, amount: 6000 }, queue(), NOW + 1000);
  assert.throws(() => run(room, b, { type: 'bid', auction: auction.id, amount: 6020 }, queue(), NOW + 2000), /steps of £50/);
  const changes: Changes = { activity: [], ledger: [] };
  assert.equal(advance(room, auction.endsAt, changes, queue()), true);
  verifyInventory(room);
  assert.equal(room.sites[boat].owner, c.id);
  assert.equal(room.sites[boat].built, 3);
  assert.equal(room.doors[1], boat, 'the entrance goes with the hotel');
  // 500 + 6000 = 6500, still short of 6600: the bare treetop plot goes next and nobody bids.
  assert.equal(room.turn!.phase, 'debt');
  run(room, a, { type: 'sell', turn: turnId(room), site: tree }, queue(), auction.endsAt + 1);
  advance(room, room.auction!.endsAt, changes, queue());
  assert.equal(room.sites[tree].owner, null);
  // Nothing left: Ben takes the remaining 6500 and Ada is out.
  assert.equal(a.out, true);
  assert.equal(a.cash, 0);
  assert.equal(b.cash, 12_000 + 6500);
  assert.equal(room.turn!.player, b.id);
});

test('a double-price permit can be funded by auctioning other plots, never the plot being built', () => {
  const { room, seats: [a, b] } = game();
  const castle = site('castle');
  const boat = site('riverboat');
  room.sites[castle] = { owner: a.id, built: 0, facility: false, bought: 0 };
  room.sites[boat] = { owner: a.id, built: 1, facility: false, bought: 0 };
  a.cash = 4000;
  rollDie(room, a, 2);
  run(room, a, { type: 'permit', turn: turnId(room), site: castle, count: 1 }, queue(5));
  assert.equal(room.turn!.phase, 'debt');
  assert.throws(() => run(room, a, { type: 'sell', turn: turnId(room), site: castle }), /pay for itself/);
  run(room, a, { type: 'sell', turn: turnId(room), site: boat });
  run(room, b, { type: 'bid', auction: room.auction!.id, amount: 3500 }, queue(), NOW + 10);
  advance(room, room.auction!.endsAt, { activity: [], ledger: [] }, queue());
  assert.equal(room.sites[castle].built, 1);
  assert.equal(a.cash, 4000 + 3500 - 7200);
  assert.equal(room.turn!.phase, 'act');
});

test('the last player standing wins; with a time limit the richest wins', () => {
  const { room, seats: [a, b] } = game();
  const castle = site('castle');
  room.sites[castle] = { owner: b.id, built: 1, facility: false, bought: 0 };
  room.doors[11] = castle;
  a.cash = 100;
  a.pos = 10;
  rollDie(room, a, 1, 0);
  assert.equal(room.phase, 'finished');
  assert.deepEqual(room.result!.winners, [b.id]);
  assert.equal(room.result!.standings[0].id, b.id);

  const timed = game().room;
  const [x, y] = timed.players;
  timed.endsAt = NOW + 10;
  timed.sites[castle] = { owner: y.id, built: 0, facility: false, bought: 0 };
  rollDie(timed, x, 3);
  run(timed, x, { type: 'end', turn: timed.turn!.id }, queue(), NOW + 20);
  assert.equal(timed.phase, 'finished');
  assert.equal(timed.result!.reason, 'time');
  assert.deepEqual(timed.result!.winners, [y.id]);
});

test('four bots play a whole game to a winner without breaking any rule', () => {
  for (const levels of [['hard', 'medium', 'easy', 'hard'], ['easy', 'easy', 'medium', 'medium']] as const) {
    const host = seat('h', 'Host');
    const room = createRoom('BOTBOT', host, NOW);
    let now = NOW;
    for (const level of levels.slice(1)) run(room, host, { type: 'add-bot', level, revision: room.revision }, queue(), now);
    host.bot = levels[0];
    run(room, room.players[0], { type: 'start', revision: room.revision }, (m: number) => Math.floor(Math.random() * m), now);
    let steps = 0;
    const rng = (max: number) => Math.floor(Math.random() * max);
    while (room.phase === 'playing' && steps < 60_000) {
      const wake = Math.min(...[room.turn?.botAt, room.auction?.endsAt, room.auction ? (room.auction.botAt ?? now) : undefined]
        .filter((v): v is number => v !== undefined));
      now = Math.max(now, wake);
      advance(room, now, { activity: [], ledger: [] }, rng);
      verifyInventory(room);
      steps++;
    }
    assert.equal(room.phase, 'finished', 'game ended after ' + steps + ' steps and ' + room.turns + ' turns');
    assert.equal(room.result!.winners.length, 1);
    assert.equal(room.players.filter(p => !p.out).length, 1);
  }
});
