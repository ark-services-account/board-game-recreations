import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { act, advance, createRoom, GameError, online, awaySince, upgrade, verifyInventory, OFFLINE_MS } from './game.ts';
import type { Changes, Random, Room, Seat } from './game.ts';
import { CODE_ALPHABET, COMPANIES, DEFAULTS, MAX_SEATS, wealth } from './shared.ts';
import type { Activity, Command, PublicRoom, Snapshot, Summary, Watch } from './shared.ts';

const WEEK = 7 * 24 * 60 * 60 * 1000;
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const empty = (): Changes => ({ activity: [], ledger: [] });
export const validCode = (value: string) =>
  value.length === 6 && [...value].every(character => CODE_ALPHABET.includes(character));

export class RoomStore {
  private readonly db: DatabaseSync;
  private readonly rng: Random;

  constructor(path: string, rng: Random = randomInt) {
    this.rng = rng;
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS rooms (
        code TEXT PRIMARY KEY, state TEXT NOT NULL, wake INTEGER, updated INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS room_wake ON rooms(wake);
      CREATE INDEX IF NOT EXISTS room_updated ON rooms(updated);
      CREATE TABLE IF NOT EXISTS activity (
        code TEXT REFERENCES rooms(code) ON DELETE CASCADE, match TEXT NOT NULL, seq INTEGER, data TEXT NOT NULL,
        PRIMARY KEY(code, seq)
      );
      CREATE INDEX IF NOT EXISTS activity_match ON activity(code, match, seq);
      CREATE TABLE IF NOT EXISTS ledger (
        id INTEGER PRIMARY KEY, code TEXT REFERENCES rooms(code) ON DELETE CASCADE,
        match TEXT NOT NULL, data TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS ledger_room ON ledger(code);
      CREATE TABLE IF NOT EXISTS requests (
        code TEXT REFERENCES rooms(code) ON DELETE CASCADE, seat TEXT, id TEXT, body TEXT NOT NULL,
        PRIMARY KEY(code, seat, id)
      );
    `);
  }

  close() { this.db.close(); }
  health() { this.db.prepare('SELECT count(*) FROM sqlite_schema').get(); }

  private transaction<T>(work: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  private read(code: string): Room {
    const row = this.db.prepare('SELECT state FROM rooms WHERE code = ?').get(code);
    if (!row) throw new GameError('This room is unavailable. Check the invite code.', 404);
    const room = JSON.parse(String(row.state)) as Room;
    if (upgrade(room)) room.revision++;
    return room;
  }

  private seat(room: Room, token: string) {
    const seat = token && room.players.find(player => player.digest === digest(token));
    if (!seat) throw new GameError('Your seat could not be recovered on this browser.', 401);
    return seat;
  }

  private save(room: Room, now: number, changes = empty(), revision = true, touch = true) {
    verifyInventory(room);
    if (revision) room.revision++;
    if (touch) room.updated = now;
    const timers = room.players.filter(player => !player.bot && online(player, now)).map(player => player.lastSeen + OFFLINE_MS);
    if (room.turn?.botAt != null) timers.push(room.turn.botAt);
    if (room.hold) timers.push(room.hold.until);
    if (room.turn?.deadline != null) timers.push(room.turn.deadline);
    if (room.nextAt !== null) timers.push(room.nextAt);
    const wake = timers.length ? Math.min(...timers) : null;
    this.db.prepare(`
      INSERT INTO rooms(code, state, wake, updated) VALUES (?, ?, ?, ?)
      ON CONFLICT(code) DO UPDATE SET state = excluded.state, wake = excluded.wake, updated = excluded.updated
    `).run(room.code, JSON.stringify(room), wake, room.updated);
    const match = room.match ?? '';
    const activity = this.db.prepare('INSERT INTO activity VALUES (?, ?, ?, ?)');
    for (const item of changes.activity) activity.run(room.code, match, item.seq, JSON.stringify(item));
    const ledger = this.db.prepare('INSERT INTO ledger(code, match, data) VALUES (?, ?, ?)');
    for (const item of changes.ledger) ledger.run(room.code, match, JSON.stringify(item));
  }

  enter(name: string, code: string | null, token: string, now: number, account?: string, resume?: {match:string,seat:string}, solo = false, portrait?: Seat['portrait']) {
    return this.transaction(() => {
      const room = code ? this.read(code) : null;
      const existing = token && room?.players.find(player => player.digest === digest(token));
      if (room && existing) return { code: room.code, token };
      if (room && resume && room.match === resume.match) {
        const player = room.players.find(p => p.id === resume.seat && !p.bot);
        if (player) {
          const fresh = randomBytes(32).toString('base64url');
          player.digest = digest(fresh);
          if (typeof portrait === 'string') player.portrait = portrait;
          player.lastSeen = now;
          this.save(room,now);
          return {code:room.code,token:fresh};
        }
      }
      if (room?.phase !== undefined && room.phase !== 'lobby') throw new GameError('This match is already in progress. Wait for a rematch.');
      if (room && room.players.length >= MAX_SEATS) throw new GameError('This room is full (eight seats).');
      if (!room && Number(this.db.prepare('SELECT count(*) AS n FROM rooms').get()?.n) >= 2000) {
        throw new GameError('The exchange is at room capacity. Try again later.', 503);
      }
      const credential = randomBytes(32).toString('base64url');
      const seat: Seat = {
        id: randomUUID(), name, portrait, accountDigest: account ? digest(account) : undefined, digest: digest(credential), lastSeen: now,
        cash: room?.settings.cash ?? DEFAULTS.cash, lots: Array(COMPANIES.length).fill(0),
      };
      if (room) {
        room.players.push(seat);
        this.save(room, now);
        return { code: room.code, token: credential };
      }
      for (let attempt = 0; attempt < 20; attempt++) {
        const candidate = Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
        if (this.db.prepare('SELECT 1 FROM rooms WHERE code = ?').get(candidate)) continue;
        const created = createRoom(candidate, seat, now);
        const changes = empty();
        if (solo) {
          act(created, seat, { type: 'add-bot', level: 'medium', revision: created.revision }, randomUUID(), now, changes, this.rng);
          act(created, seat, { type: 'start', revision: created.revision }, randomUUID(), now, changes, this.rng);
        }
        this.save(created, now, changes, false);
        return { code: candidate, token: credential };
      }
      throw new GameError('Could not reserve a room code. Try again.', 503);
    });
  }

  matchState(code: string) { return this.read(code); }

  get(code: string, token: string) {
    const room = this.read(code);
    return { room, seat: this.seat(room, token) };
  }

  heartbeat(code: string, token: string, now: number) {
    this.get(code, token);
    const changed = this.tickRoom(code, now);
    return this.transaction(() => {
      const { room, seat } = this.get(code, token);
      const returned = !online(seat, now);
      seat.lastSeen = now;
      this.save(room, now, empty(), returned);
      return changed || returned;
    });
  }

  command(code: string, token: string, id: string, command: Command, now: number) {
    // The clock gets its own committed transaction so rejected late orders still advance the room.
    this.get(code, token);
    this.tickRoom(code, now);
    return this.transaction(() => {
      const { room, seat } = this.get(code, token);
      const prior = this.db.prepare('SELECT body FROM requests WHERE code = ? AND seat = ? AND id = ?').get(code, seat.id, id);
      const body = JSON.stringify(command);
      if (prior) {
        if (prior.body !== body) throw new GameError('That request identifier was already used.');
        return;
      }
      const changes = empty();
      act(room, seat, command, id, now, changes, this.rng);
      seat.lastSeen = now;
      this.save(room, now, changes);
      this.db.prepare('INSERT INTO requests VALUES (?, ?, ?, ?)').run(code, seat.id, id, body);
    });
  }

  private tickRoom(code: string, now: number) {
    return this.transaction(() => {
      const due = this.db.prepare('SELECT wake FROM rooms WHERE code = ? AND wake <= ?').get(code, now);
      if (!due) return false;
      const room = this.read(code);
      const changes = empty();
      const advanced = advance(room, now, changes, this.rng);
      this.save(room, now, changes, true, advanced);
      return true;
    });
  }

  tick(now: number) {
    const due = this.db.prepare('SELECT code FROM rooms WHERE wake <= ?').all(now);
    return due.map(row => String(row.code)).filter(code => this.tickRoom(code, now));
  }

  /** Open public lobbies, newest first, whose host has been seen in the last few minutes. */
  publicRooms(now: number): PublicRoom[] {
    const rows = this.db.prepare(`SELECT state FROM rooms WHERE json_extract(state, '$.public') = 1
      AND json_extract(state, '$.phase') = 'lobby' AND updated > ? ORDER BY updated DESC LIMIT 60`).all(now - 3 * 60 * 60 * 1000);
    return rows.map(row => JSON.parse(String(row.state)) as Room)
      .filter(room => room.players.length < MAX_SEATS && room.players.some(p => p.id === room.host && now < p.lastSeen + 5 * 60_000))
      .slice(0, 20)
      .map(room => ({ code: room.code, host: room.players.find(p => p.id === room.host)!.name,
        players: room.players.filter(p => !p.bot).length, bots: room.players.filter(p => p.bot).length }));
  }

  prune(now: number) {
    this.db.prepare('DELETE FROM rooms WHERE updated < ?').run(now - WEEK);
  }

  history(room: Room, before = room.sequence + 1): Activity[] {
    return this.db.prepare('SELECT data FROM activity WHERE code = ? AND match = ? AND seq < ? ORDER BY seq DESC LIMIT 40')
      .all(room.code, room.match ?? '', before).map(row => JSON.parse(String(row.data)) as Activity);
  }

  /** The read-only view for the TV page: no seat, nobody's credentials, plus match history for the charts. */
  watch(code: string, now: number): Watch {
    const room = this.read(code);
    const base = this.snapshot(room, '', now);
    const match = room.match ?? '';
    const stats = { slumps: 0, news: 0, traded: 0, fees: 0, dividends: 0 };
    const rounds: Watch['tv']['rounds'] = [];
    for (const row of this.db.prepare('SELECT data FROM ledger WHERE code = ? AND match = ? ORDER BY id').all(code, match)) {
      const item = JSON.parse(String(row.data)) as { kind: string; cash?: number; lots?: number; summary?: Summary };
      if (item.kind === 'buy' || item.kind === 'sell') stats.traded += Math.abs(item.lots ?? 0);
      else if (item.kind === 'fee') stats.fees -= item.cash ?? 0;
      else if (item.kind === 'dividend' || item.kind === 'bonus') stats.dividends += item.cash ?? 0;
      else if (item.kind === 'settlement' && item.summary) {
        rounds.push({ round: item.summary.round, wealth: Object.fromEntries(item.summary.players.map(p => [p.id, p.after])) });
      }
    }
    for (const row of this.db.prepare(`SELECT data FROM activity WHERE code = ? AND match = ? AND json_extract(data, '$.type') = 'roll'`).all(code, match)) {
      const roll = (JSON.parse(String(row.data)) as Activity).roll;
      if (roll?.slump) stats.slumps++;
      if (roll?.news) stats.news++;
    }
    return { ...base, tv: { rounds, stats } };
  }

  snapshot(room: Room, you: string, now: number): Snapshot {
    const { code, revision, phase, settings, host, stocks, round, turn, nextAt, summary, result, sequence, match } = room;
    return {
      code, revision, now, phase, settings, host, you, stocks, round, turn, nextAt, summary, result, sequence, match, order: room.order,
      public: room.public === true, hold: room.hold ?? null,
      activity: this.history(room),
      players: room.players.map(player => ({
        id: player.id, name: player.name, portrait: player.portrait, cash: player.cash, lots: player.lots, ...(player.bot ? { bot: player.bot } : {}),
        wealth: wealth(player, stocks), online: online(player, now), awaySince: awaySince(player, now),
      })),
    };
  }
}
