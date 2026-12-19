import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RoomStore, validCode } from '../src/store.ts';

const NOW = 100_000;

test('seat credential, limits and room code remain independent', () => {
  const db = new RoomStore(':memory:', max => max - 1);
  try {
    const a = db.enter('Ada', null, '', NOW);
    const b = db.enter('Ben', a.code, '', NOW);
    assert.ok(validCode(a.code));
    assert.notEqual(a.token, b.token);
    assert.throws(() => db.get(a.code, a.code), /seat could not be recovered/);
    assert.throws(() => db.enter('No room', 'ZZZZZZ', '', NOW), /unavailable/);
    for (let i = 0; i < 6; i++) db.enter('Guest ' + i, a.code, '', NOW);
    assert.throws(() => db.enter('Full', a.code, '', NOW), /full/);
    const revision = db.get(a.code, a.token).room.revision;
    db.command(a.code, a.token, 'start', { type: 'start', revision }, NOW);
    assert.throws(() => db.enter('Late', a.code, '', NOW), /already in progress/);
    assert.equal(db.enter('Ben', a.code, b.token, NOW).token, b.token);
    const { room, seat } = db.get(a.code, a.token);
    const snapshot = JSON.stringify(db.snapshot(room, seat.id, NOW));
    for (const privateValue of [a.token, b.token, seat.digest, '"deck"', '"digest"']) assert.ok(!snapshot.includes(privateValue));
  } finally { db.close(); }
});

test('duplicate order, roll versus deadline, settlement and restart have transactional outcomes', () => {
  const directory = mkdtempSync(join(tmpdir(), 'boom-slump-'));
  const file = join(directory, 'game.sqlite');
  let store = new RoomStore(file, max => max - 1);
  try {
    const a = store.enter('Ada', null, '', NOW);
    const b = store.enter('Ben', a.code, '', NOW);
    const read = () => store.get(a.code, a.token).room;
    store.command(a.code, a.token, 'timed', { type: 'settings', revision: read().revision,
      settings: { cash: 500, target: 10_000, rounds: 12, seconds: 45 } }, NOW);
    store.command(a.code, a.token, 'start', { type: 'start', revision: read().revision }, NOW);
    const first = read().turn!;
    const buy = { type: 'trade' as const, turn: first.id, company: 5, side: 'buy' as const, quantity: 1, cash: 500, price: 100 };
    store.command(a.code, a.token, 'one-order', buy, NOW + 1);
    const revision = read().revision;
    store.command(a.code, a.token, 'one-order', buy, NOW + 2);
    assert.equal(read().revision, revision);
    assert.equal(read().players[0].cash, 390);
    assert.throws(() => store.command(a.code, a.token, 'one-order', { ...buy, quantity: 2 }, NOW + 2), /already used/);
    const expectDeck = read().deck;
    store.close();
    store = new RoomStore(file, max => max - 1);
    assert.deepEqual(read().deck, expectDeck);
    assert.deepEqual(read().turn, first);
    assert.equal(read().players[0].lots[5], 1);
    assert.throws(() => store.command(a.code, a.token, 'roll-at-deadline', { type: 'roll', turn: first.id }, first.deadline!), /turn has ended/);
    store.tick(first.deadline!);
    assert.equal(store.history(read()).filter(item => item.roll).length, 1);
    assert.match(store.history(read()).find(item => item.roll)!.text, /time ran out/);

    const second = read().turn!;
    store.command(a.code, b.token, 'early-roll', { type: 'roll', turn: second.id }, second.deadline! - 1);
    store.tick(second.deadline!);
    store.command(a.code, b.token, 'early-roll', { type: 'roll', turn: second.id }, second.deadline!);
    assert.equal(store.history(read()).filter(item => item.roll).length, 2);
    for (const [i, seat] of [a, b].entries()) {
      const turn = read().turn!;
      store.command(a.code, seat.token, 'finish-roll-' + i, { type: 'roll', turn: turn.id }, turn.deadline! - 1);
    }
    assert.equal(read().phase, 'closing');
    assert.equal(store.history(read()).filter(item => item.type === 'close').length, 1);
    const closing = read();
    store.close();
    store = new RoomStore(file);
    assert.equal(read().nextAt, closing.nextAt);
    assert.deepEqual(read().summary, closing.summary);
    store.tick(closing.nextAt!);
    assert.equal(read().round, 2);
    assert.equal(read().turn?.player, second.player);
    const database = new DatabaseSync(file, { readOnly: true });
    try {
      const kinds = database.prepare("SELECT json_extract(data, '$.kind') AS kind FROM ledger ORDER BY id").all().map(row => row.kind);
      assert.deepEqual(kinds, ['buy', 'fee', 'dividend', 'settlement']);
    } finally { database.close(); }
  } finally {
    store.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('a new seat can join a rematch lobby and its fresh match gets one more share', () => {
  const store = new RoomStore(':memory:', max => max - 1);
  try {
    const a = store.enter('Ada', null, '', NOW);
    const b = store.enter('Ben', a.code, '', NOW);
    const read = () => store.get(a.code, a.token).room;
    store.command(a.code, a.token, 'settings', { type: 'settings', revision: read().revision,
      settings: { cash: 500, target: 10_000, rounds: 1, seconds: 0 } }, NOW);
    store.command(a.code, a.token, 'start', { type: 'start', revision: read().revision }, NOW);
    for (const [i, seat] of [a, b, a, b].entries()) {
      store.command(a.code, seat.token, 'roll-' + i, { type: 'roll', turn: read().turn!.id }, NOW);
    }
    assert.equal(read().phase, 'finished');
    store.command(a.code, a.token, 'rematch', { type: 'rematch', revision: read().revision }, NOW);
    store.enter('Cleo', a.code, '', NOW);
    assert.ok(read().stocks.every(stock => stock.total === 3));
    store.command(a.code, a.token, 'start-2', { type: 'start', revision: read().revision }, NOW);
    assert.ok(read().stocks.every(stock => stock.total === 4 && stock.supply === 4));
  } finally { store.close(); }
});

test('public lobbies are listed until the match starts', () => {
  const store = new RoomStore(':memory:', max => max - 1);
  try {
    const a = store.enter('Ada', null, '', NOW);
    const read = () => store.get(a.code, a.token).room;
    assert.deepEqual(store.publicRooms(NOW), []);
    store.command(a.code, a.token, 'pub', { type: 'visibility', public: true, revision: read().revision }, NOW);
    store.command(a.code, a.token, 'bot', { type: 'add-bot', level: 'easy', revision: read().revision }, NOW);
    assert.deepEqual(store.publicRooms(NOW), [{ code: a.code, host: 'Ada', players: 1, bots: 1 }]);
    assert.equal(store.snapshot(read(), read().host, NOW).public, true);
    store.command(a.code, a.token, 'go', { type: 'start', revision: read().revision }, NOW);
    assert.deepEqual(store.publicRooms(NOW), []);
    assert.ok(read().turn);
  } finally { store.close(); }
});
