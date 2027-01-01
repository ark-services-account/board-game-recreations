import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { existsSync, readFileSync, mkdirSync } from 'node:fs';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isIP } from 'node:net';
import { GameError } from './game.ts';
import { COMPANIES, normaliseCode, PORTRAITS, setCompanyNames } from './shared.ts';
import type { BotLevel, Command, Settings } from './shared.ts';
import { RoomStore, validCode } from './store.ts';

const production = process.env.NODE_ENV === 'production';
const origin = process.env.PUBLIC_ORIGIN;
if (production && (!origin || !/^https:\/\/[^/]+$/.test(origin))) throw new Error('Set PUBLIC_ORIGIN to the HTTPS site origin.');
const database = resolve(process.env.DATABASE_PATH ?? 'data/market-floor.sqlite');
// The site may be served under a sub-path (for example /flutter). Set BASE_PATH to match the build.
const base = (process.env.BASE_PATH ?? '').replace(/\/+$/, '');
const dist = fileURLToPath(new URL('../dist', import.meta.url));
const edition = resolve(dirname(database), 'flutter-companies.json');
if (existsSync(edition)) setCompanyNames(JSON.parse(readFileSync(edition, 'utf8')));
function page(file: string) {
  const names = COMPANIES.map(c => c.name).join('|');
  return readFileSync(resolve(dist, file), 'utf8').replace('</head>', `<meta name="flutter-companies" content="${names}"></head>`);
}
const index = page('index.html');
const tvIndex = page('tv.html');
mkdirSync(dirname(database), { recursive: true });
const store = new RoomStore(database);
const clientVersion = process.env.BUILD_SHA ?? 'local';
const streams = new Map<string, Set<{ token: string; res: ServerResponse; watch?: boolean }>>();
const WATCHERS = 6;
const rates = new Map<string, { used: number; until: number }>();
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function touchRate(key: string, max: number, now: number) {
  let rate = rates.get(key);
  if (!rate || rate.until <= now) {
    if (rates.size >= 20_000 && !rate) throw new GameError('The exchange is busy. Try again shortly.', 429);
    rate = { used: 0, until: now + 60_000 };
    rates.set(key, rate);
  }
  if (++rate.used > max) throw new GameError('Too many requests. Wait a minute and try again.', 429);
}

function ip(req: IncomingMessage) {
  const forwarded = req.headers['cf-connecting-ip'];
  return production && process.env.TRUST_CLOUDFLARE === '1' && typeof forwarded === 'string' && isIP(forwarded)
    ? forwarded : req.socket.remoteAddress ?? 'unknown';
}

function credential(req: IncomingMessage, code: string) {
  const cookie = (req.headers.cookie ?? '').split(';').map(value => value.trim())
    .find(value => value.startsWith('mf_' + code + '='));
  const token = cookie?.slice(10) ?? '';
  return /^[A-Za-z0-9_-]{43}$/.test(token) ? token : '';
}

function ensureSameOrigin(req: IncomingMessage) {
  const requestedOrigin = origin ?? 'http://' + req.headers.host;
  if (req.headers.origin !== requestedOrigin || req.headers['x-ark'] !== '1' ||
      req.headers['sec-fetch-site'] === 'cross-site') {
    throw new GameError('This action must come from the game page.', 403);
  }
}

async function body(req: IncomingMessage) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw new GameError('Expected JSON.', 415);
  if (Number(req.headers['content-length']) > 4096) throw new GameError('The request is too large.', 413);
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 4096) throw new GameError('The request is too large.', 413);
    chunks.push(chunk);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString());
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error();
    return data as Record<string, unknown>;
  } catch {
    throw new GameError('Invalid request.', 400);
  }
}

function commandFrom(data: Record<string, unknown>): Command {
  switch (data.type) {
    case 'settings': return { type: 'settings', revision: data.revision as number, settings: data.settings as Settings };
    case 'start': case 'rematch': case 'claim':
      return { type: data.type, revision: data.revision as number };
    case 'add-bot': return { type: 'add-bot', level: data.level as BotLevel, revision: data.revision as number };
    case 'remove-bot': return { type: 'remove-bot', seat: typeof data.seat === 'string' ? data.seat : '', revision: data.revision as number };
    case 'visibility': return { type: 'visibility', public: data.public === true, revision: data.revision as number };
    case 'trade':
      return {
        type: data.type, turn: typeof data.turn === 'string' ? data.turn : '', company: data.company as number,
        side: data.side as 'buy' | 'sell', quantity: data.quantity as number,
        cash: data.cash as number, price: data.price as number,
      };
    case 'roll': case 'skip': return { type: data.type, turn: typeof data.turn === 'string' ? data.turn : '' };
    case 'ack-news': return { type: 'ack-news', hold: typeof data.hold === 'string' ? data.hold : '' };
    default: throw new GameError('Unknown game action.', 400);
  }
}

function snapshot(code: string, token: string, now = Date.now()) {
  const { room, seat } = store.get(code, token);
  return store.snapshot(room, seat.id, now);
}

function send(res: ServerResponse, line: string) {
  if (res.writableLength > 256_000) res.destroy();
  else if (!res.destroyed) res.write(line);
}

const reported = new Map<string,string>();
function report(code: string) {
  const room = store.matchState(code);
  const match = room.match;
  if (!match) return;
  const status = room.phase === 'finished' ? 'finished' : 'playing';
  if (reported.get(code) === match + status) return;
  if (reported.size > 2000) reported.clear();
  reported.set(code, match + status);
  const players = room.players.map(({id,name,accountDigest}) => ({id,name,digest:accountDigest}));
  const winners = room.result?.winners ?? [];

  const endpoint = process.env.ARK_RECORDS_URL ?? (base ? "http://site:8081" : "");
  if (!endpoint) return;
  const body = JSON.stringify({game:"slump",code:room.code,match,status,players,winners});
  async function deliver() {
    for (const delay of [0, 1500, 5000]) {
      if (delay) await new Promise(resolve => setTimeout(resolve, delay));
      try {
        const response = await fetch(endpoint + "/match", {method:"POST",body,signal:AbortSignal.timeout(3000)});
        if (response.ok) return;
      } catch { /* Account outages must not interrupt the game. */ }
    }
    console.warn("Could not synchronise a Game Room result");
  }
  void deliver();
}

function broadcast(code: string) {
  if (base || process.env.ARK_RECORDS_URL) report(code);
  for (const stream of streams.get(code) ?? []) {
    try {
      const state = stream.watch ? store.watch(code, Date.now()) : snapshot(code, stream.token);
      send(stream.res, 'id: ' + state.revision + '\ndata: ' + JSON.stringify(state) + '\n\n');
    } catch {
      stream.res.end();
    }
  }
}

const contentTypes: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml',
};

const server = createServer(async (req, res) => {
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (production) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (origin && process.env.TRUST_CLOUDFLARE === '1' && req.headers['cf-visitor'] === '{"scheme":"http"}') {
      res.writeHead(308, { Location: origin + url.pathname + url.search });
      return res.end();
    }
    if (base && (url.pathname === base || url.pathname.startsWith(base + '/'))) url.pathname = url.pathname.slice(base.length) || '/';
    if (req.method === 'GET' && url.pathname === '/healthz') {
      store.health();
      return json(res, 200, { ok: true, version: clientVersion });
    }
    if (req.method === 'GET' && url.pathname === '/api/public') {
      touchRate('public:' + ip(req), 30, Date.now());
      return json(res, 200, store.publicRooms(Date.now()));
    }
    // The TV page: read-only, no seat. Anyone with the room code can watch, as they could join.
    const watching = /^\/api\/watch\/([A-Z2-9]{6})\/(state|live)$/.exec(url.pathname);
    if (req.method === 'GET' && watching && validCode(watching[1])) {
      const [, code, route] = watching;
      const now = Date.now();
      touchRate('watch:' + ip(req), 40, now);
      const state = store.watch(code, now);
      if (route === 'state') return json(res, 200, state);
      const group = streams.get(code) ?? new Set();
      if ([...group].filter(stream => stream.watch).length >= WATCHERS) throw new GameError('Too many screens are watching this room.', 429);
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-store, no-transform',
        'X-Accel-Buffering': 'no',
      });
      const stream = { token: '', res, watch: true };
      group.add(stream);
      streams.set(code, group);
      res.on('close', () => {
        group.delete(stream);
        if (!group.size) streams.delete(code);
      });
      send(res, 'retry: 1500\n\n');
      send(res, 'id: ' + state.revision + '\ndata: ' + JSON.stringify(state) + '\n\n');
      return;
    }
    if (req.method === 'POST') ensureSameOrigin(req);
    if (req.method === 'POST' && url.pathname === '/api/rooms') {
      const now = Date.now();
      touchRate('entry:' + ip(req), 22, now);
      const input = await body(req);
      const name = typeof input.name === 'string' ? input.name.trim().replace(/\s+/g, ' ') : '';
      const code = typeof input.code === 'string' ? normaliseCode(input.code) : null;
      if (code !== null && !validCode(code)) throw new GameError('Enter the six characters on your invite.', 400);
      if (!name || [...name].length > 24 || /[\p{Cc}\p{Cf}]/u.test(name)) throw new GameError('Enter a display name of 1 to 24 characters.', 400);
      const account = /(?:^|;\s*)ark_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
      const endpoint = process.env.ARK_RECORDS_URL ?? (base ? 'http://site:8081' : '');
      let resume: {match:string,seat:string} | undefined;
      let portrait: string | number | undefined = typeof input.portrait === 'number' &&
        Number.isInteger(input.portrait) && input.portrait >= 0 && input.portrait < PORTRAITS ? input.portrait : undefined;
      if (account && endpoint) {
        const match = code ? store.matchState(code).match : null;
        const digest = createHash('sha256').update(account).digest('hex');
        try {
          const res = await fetch(endpoint + (match ? '/seat' : '/avatar'), {
            method: 'POST', signal: AbortSignal.timeout(3000),
            body: JSON.stringify({ game: 'slump', code, match, digest }),
          });
          const result = await res.json() as { seat?: string; portrait?: string };
          if (res.ok && match && result.seat) resume = { match, seat: result.seat };
          if (res.ok && result.portrait && /^[a-f0-9]{32}$/.test(result.portrait)) portrait = result.portrait;
        } catch { /* Keep local play and cookie recovery available during account outages. */ }
      }
      const entry = store.enter(name, code, code ? credential(req, code) : '', now, account, resume, input.solo === true, portrait);
      res.setHeader('Set-Cookie', 'mf_' + entry.code + '=' + entry.token +
        '; Path=' + base + '/api/rooms; HttpOnly; SameSite=Strict; Max-Age=2592000' + (production ? '; Secure' : ''));
      broadcast(entry.code);
      return json(res, 200, { code: entry.code });
    }
    const match = /^\/api\/rooms\/([A-Z2-9]{6})\/(state|live|act|pulse|history)$/.exec(url.pathname);
    if (match && validCode(match[1])) {
      const [, code, route] = match;
      const token = credential(req, code);
      const now = Date.now();
      if (!token) throw new GameError('Join this room to take a seat.', 401);
      if (req.method === 'GET' && route === 'state') return json(res, 200, snapshot(code, token, now));
      if (req.method === 'GET' && route === 'history') {
        const { room } = store.get(code, token);
        const before = Number(url.searchParams.get('before'));
        if (!Number.isSafeInteger(before) || before < 1) throw new GameError('Invalid history cursor.', 400);
        return json(res, 200, store.history(room, before));
      }
      if (req.method === 'GET' && route === 'live') {
        store.get(code, token);
        const group = streams.get(code) ?? new Set();
        if (group.size >= 32 || [...group].filter(stream => stream.token === token).length >= 4) {
          throw new GameError('Too many open tabs for this room.', 429);
        }
        store.heartbeat(code, token, now);
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-store, no-transform',
          'X-Accel-Buffering': 'no',
        });
        const stream = { token, res };
        group.add(stream);
        streams.set(code, group);
        res.on('close', () => {
          group.delete(stream);
          if (!group.size) streams.delete(code);
        });
        send(res, 'retry: 1300\n\n');
        broadcast(code);
        return;
      }
      if (req.method === 'POST' && (route === 'act' || route === 'pulse')) {
        const { seat } = store.get(code, token);
        touchRate('seat:' + seat.id, 100, now);
        if (route === 'pulse') {
          if (store.heartbeat(code, token, now)) broadcast(code);
          return json(res, 200, { now });
        }
        const data = await body(req);
        if (typeof data.id !== 'string' || !uuid.test(data.id)) throw new GameError('Missing action identifier.', 400);
        try {
          store.command(code, token, data.id, commandFrom(data), Date.now());
        } finally {
          broadcast(code);
        }
        return json(res, 200, snapshot(code, token));
      }
    }
    const tvPage = /^\/tv\/[A-Za-z2-9-]{6,7}$/.test(url.pathname);
    if (req.method === 'GET' && (url.pathname === '/' || tvPage || url.pathname.startsWith('/assets/'))) {
      if (url.pathname === '/' || tvPage) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
        return res.end(tvPage ? tvIndex : index);
      }
      const asset = resolve(dist, '.' + url.pathname);
      const type = contentTypes[extname(asset)];
      if (asset.startsWith(dist + sep + 'assets' + sep) && type) {
        let data: Buffer | undefined;
        try { data = readFileSync(asset); } catch { /* Unknown asset */ }
        if (data) {
          res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'public, max-age=31536000, immutable' });
          return res.end(data);
        }
      }
    }
    json(res, 404, { error: 'Page unavailable.' });
  } catch (error) {
    if (res.headersSent) return res.end();
    if (error instanceof GameError) return json(res, error.status, { error: error.message });
    console.error('Flutter request failed', error instanceof Error ? error.name : 'unknown');
    json(res, 500, { error: 'The exchange could not respond. Try again shortly.' });
  }
});

let beat = 0;
const clock = setInterval(() => {
  const now = Date.now();
  try {
    for (const code of store.tick(now)) broadcast(code);
    if (++beat % 10 === 0) {
      for (const group of streams.values()) {
        for (const stream of group) send(stream.res, 'event: heartbeat\ndata: ' + now + '\n\n');
      }
    }
    if (beat % 120 === 0) {
      for (const [key, value] of rates) if (value.until <= now) rates.delete(key);
      store.prune(now);
    }
  } catch (error) {
    console.error('Flutter clock failed', error instanceof Error ? error.name : 'unknown');
    process.exit(1);
  }
}, 500);

server.requestTimeout = 15_000;
server.listen(Number(process.env.PORT ?? 8080), process.env.HOST ?? '0.0.0.0', () => {
  console.log('Flutter listening on port ' + (process.env.PORT ?? 8080));
});
function stop() {
  clearInterval(clock);
  for (const group of streams.values()) for (const stream of group) stream.res.end();
  server.close(() => store.close());
}
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
