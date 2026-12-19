import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RoomStore, validCode } from '../src/store.ts';

const NOW = 100_000;

test('seat credential, limits and room code remain independent', () => {
  const db = new RoomStore(':memory:', () => 0);
  try {
    const a = db.enter('Ada', null, '', NOW);
    const b = db.enter('Ben', a.code, '', NOW);
    assert.ok(validCode(a.code));
    assert.notEqual(a.token, b.token);
    assert.throws(() => db.get(a.code, a.code), /seat could not be recovered/);
    assert.throws(() => db.enter('No room', 'ZZZZZZ', '', NOW), /unavailable/);
    for (let i = 0; i < 2; i++) db.enter('Guest ' + i, a.code, '', NOW);
    assert.throws(() => db.enter('Full', a.code, '', NOW), /full/);
    const colours = db.get(a.code, a.token).room.players.map(p => p.colour);
    assert.deepEqual([...colours].sort(), [0, 1, 2, 3]);
    const revision = db.get(a.code, a.token).room.revision;
    db.command(a.code, a.token, 'start', { type: 'start', revision }, NOW);
    assert.throws(() => db.enter('Late', a.code, '', NOW), /already in progress/);
    assert.equal(db.enter('Ben', a.code, b.token, NOW).token, b.token);
    const { room, seat } = db.get(a.code, a.token);
    const snapshot = JSON.stringify(db.snapshot(room, seat.id, NOW));
    for (const privateValue of [a.token, b.token, seat.digest, '"digest"', '"outAt"']) assert.ok(!snapshot.includes(privateValue));
  } finally { db.close(); }
});

test('duplicate actions, a roll against the deadline and a restart have transactional outcomes', () => {
  const directory = mkdtempSync(join(tmpdir(), 'hotel-hustle-'));
  const file = join(directory, 'game.sqlite');
  let store = new RoomStore(file, () => 0);
  try {
    const a = store.enter('Ada', null, '', NOW);
    const b = store.enter('Ben', a.code, '', NOW);
    const read = () => store.get(a.code, a.token).room;
    store.command(a.code, a.token, 'timed', { type: 'settings', revision: read().revision,
      settings: { cash: 12_000, seconds: 45, minutes: 0 } }, NOW);
    store.command(a.code, a.token, 'start', { type: 'start', revision: read().revision }, NOW);
    const first = read().turn!;
    const mover = first.player === read().players[0].id ? a : b;
    const other = mover === a ? b : a;
    // rng always 0, so the die shows 1: square 1, a buy square beside the Riverboat.
    store.command(a.code, mover.token, 'one-roll', { type: 'roll', turn: first.id }, NOW + 1);
    const revision = read().revision;
    store.command(a.code, mover.token, 'one-roll', { type: 'roll', turn: first.id }, NOW + 2);
    assert.equal(read().revision, revision);
    assert.throws(() => store.command(a.code, mover.token, 'one-roll', { type: 'end', turn: first.id }, NOW + 2), /already used/);
    store.command(a.code, mover.token, 'buy', { type: 'buy', turn: first.id, site: 1 }, NOW + 3);
    const expected = read();
    store.close();
    store = new RoomStore(file, () => 0);
    assert.deepEqual(read().sites, expected.sites);
    assert.deepEqual(read().turn, expected.turn);
    const deadline = read().turn!.deadline!;
    assert.throws(() => store.command(a.code, mover.token, 'late', { type: 'end', turn: first.id }, deadline), /turn has ended/);
    assert.match(store.history(read())[0].text, /ran out of time/);
    const second = read().turn!;
    assert.equal(second.player, mover === a ? read().players[1].id : read().players[0].id);
    store.tick(second.deadline!);
    assert.equal(store.history(read()).filter(item => item.roll).length, 2, 'the clock rolls for an idle player');
    assert.equal(read().turn!.phase, 'act');
    const database = new DatabaseSync(file, { readOnly: true });
    try {
      const kinds = database.prepare("SELECT json_extract(data, '$.kind') AS kind FROM ledger ORDER BY id").all().map(row => row.kind);
      assert.deepEqual(kinds, ['land']);
    } finally { database.close(); }
    assert.ok(other);
  } finally {
    store.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('public lobbies are listed until the match starts', () => {
  const store = new RoomStore(':memory:', () => 0);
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

test('a bot game runs on the server clock to the end', () => {
  const store = new RoomStore(':memory:');
  try {
    const a = store.enter('Ada', null, '', NOW);
    const read = () => store.get(a.code, a.token).room;
    store.command(a.code, a.token, 'b1', { type: 'add-bot', level: 'hard', revision: read().revision }, NOW);
    store.command(a.code, a.token, 'b2', { type: 'add-bot', level: 'easy', revision: read().revision }, NOW);
    store.command(a.code, a.token, 'go', { type: 'start', revision: read().revision }, NOW);
    let now = NOW;
    // Ada is idle and away: the clock skips nothing, so drive her turns by hand with end/roll.
    for (let step = 0; step < 30_000 && read().phase === 'playing'; step++) {
      const room = read();
      if (room.turn && room.turn.player === room.players[0].id && !room.auction) {
        const turn = room.turn;
        const type = turn.phase === 'roll' ? 'roll' : turn.phase === 'act' ? 'end' : null;
        if (type) store.command(a.code, a.token, 'ada-' + step, { type, turn: turn.id }, now);
        else if (turn.phase === 'debt') {
          const site = room.sites.findIndex(s => s.owner === room.players[0].id);
          store.command(a.code, a.token, 'ada-' + step, { type: 'sell', turn: turn.id, site }, now);
        }
        continue;
      }
      now += 500;
      store.tick(now);
    }
    assert.equal(read().phase, 'finished');
    assert.equal(read().result!.standings.length, 3);
    store.command(a.code, a.token, 'again', { type: 'rematch', revision: read().revision }, now);
    store.enter('Cleo', a.code, '', now);
    store.command(a.code, a.token, 'go-2', { type: 'start', revision: read().revision }, now);
    assert.equal(read().players.length, 4);
    assert.ok(read().players.every(p => p.cash === 12_000 && !p.out && p.pos === 0));
    assert.ok(read().sites.every(s => s.owner === null));
  } finally { store.close(); }
});
