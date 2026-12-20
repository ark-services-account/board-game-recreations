/**
 * Hotel Tycoon authoritative server: static web client + WebSocket lobby/game hub (docs/PROTOCOL.md).
 * Single port (PORT, default 8080). The engine runs here; clients send intents and render snapshots.
 */

import { createHash, randomInt, randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer, type WebSocket } from "ws";
import { PLAYER_COLORS } from "@hotel-tycoon/game-data";
import {
  beatMs,
  applyAuctionBid,
  applyIntent,
  chooseAction,
  chooseAuctionAction,
  createGame,
  createRng,
  isAuctionResponder,
  legalActions,
  rollTurn,
  type EngineIntent,
} from "@hotel-tycoon/engine";
import type { BotDifficulty, GameState, Seat } from "@hotel-tycoon/engine";

/* ------------------------------------------------------------------ */
/* Configuration                                                       */
/* ------------------------------------------------------------------ */

const PORT = Number(process.env.PORT ?? 8080);
const BOT_THINK_MS = 1550;
const IDLE_AUTOPLAY_MS = 15000; // disconnected human seat auto-plays after this long.

/** Built web client (fallback message when absent). Resolved relative to this module so both
 *  `node apps/server/dist/index.js` and `tsx apps/server/src/index.ts` find hotel-tycoon/web/dist. */
function resolveWebDist(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  for (const candidate of [path.resolve(here, "../../web/dist"), path.resolve(here, "../../../web/dist")]) {
    if (existsSync(candidate)) return candidate;
  }
  return "";
}
const WEB_DIST = resolveWebDist();

/* ------------------------------------------------------------------ */
/* Lobby / room model                                                  */
/* ------------------------------------------------------------------ */

interface ClientConn {
  ws: WebSocket;
  seatId: string;
}

interface Room {
  accounts: Map<string,string>;
  reported?: string;
  code: string;
  hostSeatIndex: number;
  seats: Seat[];
  /** seatId -> live socket owner. A missing entry means the human is disconnected (seat idle). */
  connections: Map<string, ClientConn>;
  resumeTokens: Map<string, string>;
  vacantTimer?: NodeJS.Timeout;
  disconnectTimers: Map<string, NodeJS.Timeout>;
  started: boolean;
  game: GameState | null;
  rngSeed: number;
  rng: ReturnType<typeof createRng>;
  /** Index into game.log up to which events have already been delivered as deltas. */
  pendingEvents: number;
  driverTimer: NodeJS.Timeout | null;
  lastMutationAt: number;
}

const rooms = new Map<string, Room>();
const codeClients = new Map<WebSocket, string>(); // ws -> room code

function makeCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no ambiguous I/O/0/1.
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = "";
    for (let i = 0; i < 4; i++) code += alphabet[randomInt(alphabet.length)];
    if (!rooms.has(code)) return code;
  }
  throw new Error("could not allocate an access code");
}

/* ------------------------------------------------------------------ */
/* Messaging helpers                                                   */
/* ------------------------------------------------------------------ */

type OutMessage =
  | { t: "lobby_state"; code: string; seats: Seat[]; hostSeat: number }
  | { t: "lobby_joined"; selfSeatId: string; code: string; resumeToken: string }
  | { t: "lobby_left" }
  | { t: "lobby_error"; message: string }
  | { t: "game_state"; animationMs?: number; state: GameState }
  | { t: "events"; events: GameState["log"] }
  | { t: "decision_request"; pending: NonNullable<GameState["pending"]>; deadlineMs?: number }
  | { t: "chat"; seatId: string; name: string; text: string };

function send(ws: WebSocket, msg: OutMessage): void {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}

function broadcast(room: Room, msg: OutMessage): void {
  for (const conn of room.connections.values()) send(conn.ws, msg);
}

function lobbyStateMsg(room: Room): OutMessage {
  return { t: "lobby_state", code: room.code, seats: room.seats, hostSeat: room.hostSeatIndex };
}

function broadcastLobby(room: Room): void {
  broadcast(room, lobbyStateMsg(room));
}

function sendToSeat(room: Room, seatId: string | null, msg: OutMessage): void {
  if (!seatId) return;
  const conn = room.connections.get(seatId);
  if (conn) send(conn.ws, msg);
}

/* ------------------------------------------------------------------ */
/* Lobby lifecycle                                                     */
/* ------------------------------------------------------------------ */

function sanitizeName(name: unknown): string {
  return typeof name === "string" ? name.slice(0, 24).replace(/[^\w \-.']/g, "").trim() : "";
}

function freeAvatar(room: Room) {
  let i = 0;
  while (room.seats.some(s => !s.portrait && s.avatar === i)) i++;
  return i;
}
function uniqueColor(room: Room): string {
  const used = new Set(room.seats.map((s) => s.color));
  return PLAYER_COLORS.find((c) => !used.has(c)) ?? "#9e9e9e";
}

function createRoom(ws: WebSocket, name: string): Room {
  const seatId = `seat_${randomUUID()}`;
  const room: Room = {
    accounts: new Map(),
    code: makeCode(),
    hostSeatIndex: 0,
    seats: [{ id: seatId, name: sanitizeName(name) || "Host", kind: "human", avatar: 0, portrait: portraits.get(ws), color: PLAYER_COLORS[0] }],
    connections: new Map([[seatId, { ws, seatId }]]),
    resumeTokens: new Map([[seatId, randomUUID()]]),
    disconnectTimers: new Map(),
    started: false,
    game: null,
    rngSeed: Math.floor(Math.random() * 2 ** 31),
    rng: createRng(),
    pendingEvents: 0,
    driverTimer: null,
    lastMutationAt: Date.now(),
  };
  rooms.set(room.code, room);
  codeClients.set(ws, room.code);
  send(ws, { t: "lobby_joined", selfSeatId: seatId, code: room.code, resumeToken: room.resumeTokens.get(seatId)! });
  broadcastLobby(room);
  return room;
}

async function joinRoom(ws: WebSocket, code: unknown, name: unknown, token: unknown): Promise<void> {
  const key = typeof code === "string" ? code.trim().toUpperCase() : "";
  const room = rooms.get(key);
  if (!room) return send(ws, { t: "lobby_error", message: `No lobby with code ${key || "?"}` });
  const existing = connSeatId(room, ws);
  let seat = existing ? room.seats.find(s => s.id === existing) : undefined;
  if (!seat && token !== undefined) {
    seat = room.seats.find(s => s.kind === "human" && typeof token === "string" && room.resumeTokens.get(s.id) === token);
    if (!seat) return send(ws, { t: "lobby_error", message: "This saved seat has expired." });
  }
  // A fresh browser has no tab token. Resolve the authenticated seat on
  // the private account service and re-check the room after awaiting I/O.
  const digest = sessions.get(ws);
  const endpoint = process.env.ARK_RECORDS_URL ?? (BASE_PATH ? "http://site:8081" : "");
  if (!seat && room.started && digest && endpoint) {
    try {
      const res = await fetch(endpoint + "/seat", {method:"POST",signal:AbortSignal.timeout(3000),
        body:JSON.stringify({game:"hotel-tycoon",code:key,match:room.seats[0].id,digest})});
      const result = await res.json() as { seat?: string };
      if (ws.readyState !== 1 || rooms.get(key) !== room || codeClients.has(ws)) return;
      if (res.ok && result.seat && room.resumeTokens.has(result.seat))
        seat = room.seats.find(s => s.kind === "human" && s.id === result.seat);
    } catch { return send(ws, {t:"lobby_error",message:"Account service unavailable. Try again."}); }
  }
  if (!seat) {
    if (room.started) return send(ws, { t: "lobby_error", message: "That game has already started" });
    if (room.seats.length >= 5) return send(ws, { t: "lobby_error", message: "Lobby is full (5 seats)" });
    seat = {
      id: `seat_${randomUUID()}`,
      name: sanitizeName(name) || `Player ${room.seats.length + 1}`,
      kind: "human",
      avatar: freeAvatar(room), portrait: portraits.get(ws), color: uniqueColor(room),
    };
    room.seats.push(seat);
    room.resumeTokens.set(seat.id, randomUUID());
  }
  if (!existing && codeClients.has(ws)) leaveRoom(ws);
  const previous = room.connections.get(seat.id)?.ws;
  if (previous && previous !== ws) {
    detachSocket(room, previous);
    send(previous, { t: "lobby_left" });
  }
  clearTimeout(room.vacantTimer);
  room.vacantTimer = undefined;
  clearTimeout(room.disconnectTimers.get(seat.id));
  room.disconnectTimers.delete(seat.id);
  room.connections.set(seat.id, { ws, seatId: seat.id });
  codeClients.set(ws, room.code);
  send(ws, { t: "lobby_joined", selfSeatId: seat.id, code: room.code, resumeToken: room.resumeTokens.get(seat.id)! });
  broadcastLobby(room);
  if (room.game) {
    send(ws, { t: "game_state", state: room.game });
    if (room.game.pending) send(ws, { t: "decision_request", pending: room.game.pending });
    armDriver(room);
  }
}

function detachSocket(room: Room, ws: WebSocket): void {
  for (const [seatId, conn] of [...room.connections.entries()]) {
    if (conn.ws === ws) room.connections.delete(seatId);
  }
  if (codeClients.get(ws) === room.code) codeClients.delete(ws);
}

function removeSeat(room: Room, id: string): void {
  const host = room.seats[room.hostSeatIndex]?.id;
  room.seats = room.seats.filter(s => s.id !== id);
  room.resumeTokens.delete(id);
  clearTimeout(room.disconnectTimers.get(id));
  room.disconnectTimers.delete(id);
  const owner = room.seats.find(s => s.id === host) ??
    room.seats.find(s => room.connections.has(s.id)) ?? room.seats.find(s => s.kind === "human");
  room.hostSeatIndex = Math.max(0, room.seats.findIndex(s => s === owner));
  broadcastLobby(room);
}

function leaveRoom(ws: WebSocket, disconnected = false): void {
  const room = rooms.get(codeClients.get(ws) ?? "");
  if (!room) return;
  const seatId = connSeatId(room, ws);
  if (!seatId) return;
  detachSocket(room, ws);
  if (!disconnected) room.resumeTokens.delete(seatId);
  if (!room.started) {
    // Briefly preserve a lobby slot across reloads. A deliberate exit is immediate.
    if (!disconnected) removeSeat(room, seatId);
    else room.disconnectTimers.set(seatId, setTimeout(() => {
      room.disconnectTimers.delete(seatId);
      if (!room.started && !room.connections.has(seatId)) removeSeat(room, seatId);
    }, 45000));
  } else {
    room.lastMutationAt = Date.now();
    armDriver(room);
  }
  maybeDisposeRoom(room);
}

function maybeDisposeRoom(room: Room): void {
  if (room.connections.size || room.vacantTimer) return;
  clearDriver(room);
  const dispose = () => {
    if (room.connections.size || rooms.get(room.code) !== room) return;
    for (const timer of room.disconnectTimers.values()) clearTimeout(timer);
    if (room.started && room.game?.phase !== "over") report(room,"expired");
    rooms.delete(room.code);
  };
  if (!room.resumeTokens.size) dispose();
  else room.vacantTimer = setTimeout(dispose, room.started ? 30 * 60_000 : 50_000);
}

/* ------------------------------------------------------------------ */
/* Game start and engine wiring                                        */
/* ------------------------------------------------------------------ */

function startGame(room: Room, bySeatId: string | null, firstSeatId?: unknown): void {
  if (room.started) return;
  if (bySeatId !== room.seats[room.hostSeatIndex]?.id) {
    return sendToSeat(room, bySeatId, { t: "lobby_error", message: "Only the host can start the game" });
  }
  if (room.seats.length < 2 || room.seats.length > 5) {
    return sendToSeat(room, bySeatId, { t: "lobby_error", message: "Need 2–5 seats to start" });
  }
  if (!room.seats.some((s) => s.kind === "human")) {
    return sendToSeat(room, bySeatId, { t: "lobby_error", message: "At least one human seat is required" });
  }

  if (room.seats.some(s => s.kind === "human" && !room.connections.has(s.id))) {
    return sendToSeat(room, bySeatId, { t: "lobby_error", message: "A player disconnected. Wait for them or remove their seat." });
  }
  const first = firstSeatId == null ? 0 : room.seats.findIndex(seat => seat.id === firstSeatId);
  if (first < 0) {
    return sendToSeat(room, bySeatId, { t: "lobby_error", message: "The starting player has left. Choose another player." });
  }
  // Rotate the clockwise order for this match only. The lobby host stays unchanged.
  const turnOrder = [...room.seats.slice(first), ...room.seats.slice(0, first)];
  for (const [id, conn] of room.connections) {
    const digest = sessions.get(conn.ws);
    if (digest) room.accounts.set(id,digest);
  }
  room.started = true;
  room.rngSeed = randomInt(1, 2 ** 32);
  room.rng = createRng(room.rngSeed);
  room.game = createGame(turnOrder, room.rngSeed);
  room.pendingEvents = 0;
  room.lastMutationAt = Date.now();
  room.game.log.push({ kind: "turn_started", seatId: room.game.currentSeatId });
  broadcastGameState(room);
  armDriver(room);
}

const portraits = new WeakMap<WebSocket, string>();
async function resolvePortrait(ws: WebSocket) {
  const digest = sessions.get(ws);
  const endpoint = process.env.ARK_RECORDS_URL ?? (BASE_PATH ? "http://site:8081" : "");
  if (!digest || !endpoint) return;
  try {
    const res = await fetch(endpoint + "/avatar", {
      method: "POST", signal: AbortSignal.timeout(2000), body: JSON.stringify({ digest }),
    });
    const { portrait } = await res.json() as { portrait?: string };
    if (res.ok && portrait && /^[a-f0-9]{32}$/.test(portrait)) portraits.set(ws, portrait);
  } catch { /* The table can still open with local characters. */ }
}
const sessions = new WeakMap<WebSocket,string>();
function report(room: Room,status: string) {
  if (!room.accounts.size || room.reported === status) return;
  room.reported = status;
  const players = room.seats.map(({id,name}) => ({id,name,digest:room.accounts.get(id)}));
  const winners = room.game?.winnerSeatId ? [room.game.winnerSeatId] : [];
  const match = room.seats[0].id;

  const endpoint = process.env.ARK_RECORDS_URL ?? (BASE_PATH ? "http://site:8081" : "");
  if (!endpoint) return;
  const body = JSON.stringify({game:"hotel-tycoon",code:room.code,match,status,players,winners});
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

function broadcastGameState(room: Room): void {
  if (!room.game) return;
  report(room,room.game.phase === "over" ? "finished" : "playing");
  const animationMs = room.game.log.slice(room.pendingEvents).reduce((sum,e) => sum + beatMs(e), 0);
  if (animationMs) room.lastMutationAt = Date.now() + animationMs - 850;
  broadcast(room, { t: "game_state", state: room.game, animationMs });
  flushEventDelta(room);
  if (room.game.log.length > 150) {
    room.game.log = room.game.log.slice(-100);
    room.pendingEvents = room.game.log.length;
  }
  sendDecisionRequest(room);
}

/** Ordered event deltas since the last snapshot (PROTOCOL.md `events`). */
function flushEventDelta(room: Room): void {
  if (!room.game) return;
  const delta = room.game.log.slice(room.pendingEvents);
  room.pendingEvents = room.game.log.length;
  if (delta.length > 0) broadcast(room, { t: "events", events: delta });
}

/** Tell everyone what the deciding seat may do now (broadcast-all simplification for a party game). */
function sendDecisionRequest(room: Room): void {
  if (!room.game?.pending) return;
  broadcast(room, { t: "decision_request", pending: room.game.pending });
}

/* ------------------------------------------------------------------ */
/* Driver loop: bots on a think delay, idle humans auto-play           */
/* ------------------------------------------------------------------ */

function clearDriver(room: Room): void {
  if (room.driverTimer) clearInterval(room.driverTimer);
  room.driverTimer = null;
}

function armDriver(room: Room): void {
  clearDriver(room);
  if (!room.connections.size || !room.started || !room.game || room.game.phase === "over") return;
  room.driverTimer = setInterval(() => tickDrivers(room), 300);
}

/** Seats that owe an action right now but have no live socket and are not bot-driven. */
function idleWaitingSeat(room: Room): Seat | null {
  const game = room.game!;
  if (game.auction && game.pending?.kind === "auction") {
    for (const seat of game.seats) {
      const player = game.players.find((p) => p.seatId === seat.id)!;
      if (player.eliminated) continue;
      if (seat.kind !== "human" || room.connections.has(seat.id)) continue;
      if (isAuctionResponder(game, seat.id)) return seat;
    }
    return null;
  }
  if (!game.pending) return null; // free turns are rolled by the client or auto-rolled below.
  const seat = game.seats.find((s) => s.id === game.currentSeatId);
  if (seat && seat.kind === "human" && !room.connections.has(seat.id)) return seat;
  return null;
}

function tickDrivers(room: Room): void {
  if (!room.game || room.game.phase === "over" || !room.started) return;
  const game = room.game;
  const now = Date.now();
  const elapsed = now - room.lastMutationAt;

  // 1) Auction bots respond after their think delay.
  if (game.auction && game.pending?.kind === "auction") {
    for (const seat of room.seats) {
      if (seat.kind !== "bot" || !isAuctionResponder(game, seat.id)) continue;
      if (elapsed < BOT_THINK_MS) continue;
      const decision = chooseAuctionAction(game, seat.id, seat.difficulty ?? "medium", room.rng);
      try {
        room.game = applyAuctionBid(game, seat.id, decision);
      } catch {
        room.game = applyAuctionBid(game, seat.id, { pass: true });
      }
      afterMutation(room);
      return;
    }
  }

  // 2) Bot on a pending decision or free turn acts after its think delay.
  const currentSeat = game.seats.find((s) => s.id === game.currentSeatId);
  if (!game.auction && currentSeat?.kind === "bot" && elapsed >= BOT_THINK_MS) {
    try {
      botAct(room, currentSeat);
    } catch {
      forceEndTurn(room);
    }
    afterMutation(room);
    return;
  }

  // 3) Idle disconnected humans auto-play after the grace period (random legal action / done).
  const idle = idleWaitingSeat(room);
  if (idle && elapsed >= IDLE_AUTOPLAY_MS) {
    try {
      idleAct(room, idle);
    } catch {
      forceEndTurn(room);
    }
    afterMutation(room);
    return;
  }

  // 4) Free turn whose current seat is a disconnected human: auto-roll so play never stalls.
  if (!game.pending && !game.auction && currentSeat?.kind === "human" && !room.connections.has(currentSeat.id) && elapsed >= IDLE_AUTOPLAY_MS) {
    try {
      room.game = rollTurn(game, room.rng);
    } catch {
      forceEndTurn(room);
    }
    afterMutation(room);
  }
}

function botAct(room: Room, seat: Seat): void {
  const game = room.game!;
  if (!game.pending && !game.auction) {
    const first = chooseAction(game, seat.id, seat.difficulty ?? "medium", room.rng);
    if (first.kind === "facility" || first.kind === "sell") {
      applyCurrentIntent(room, seat.id, first);
      return;
    }
    room.game = rollTurn(game, room.rng);
    return;
  }
  const intent = chooseAction(game, seat.id, seat.difficulty ?? "medium", room.rng);
  applyCurrentIntent(room, seat.id, intent);
}

function idleAct(room: Room, seat: Seat): void {
  const game = room.game!;
  if (game.auction && game.pending?.kind === "auction" && isAuctionResponder(game, seat.id)) {
    room.game = applyAuctionBid(game, seat.id, { pass: true }); // idle humans simply decline to bid.
    return;
  }
  const actions = legalActions(game);
  const intent: EngineIntent = actions.length > 0 ? actions[Math.floor(Math.random() * actions.length)] : { kind: "done" };
  applyCurrentIntent(room, seat.id, intent);
}

function applyCurrentIntent(room: Room, seatId: string, intent: EngineIntent): void {
  room.game = applyIntent(room.game!, seatId, intent, room.rng);
}

function forceEndTurn(room: Room): void {
  try {
    applyCurrentIntent(room, room.game!.currentSeatId, { kind: "done" });
  } catch {
    /* keep state as-is; the next tick retries */
  }
}

/** Called after every engine mutation: broadcast snapshot + delta, then re-arm the driver. */
function afterMutation(room: Room): void {
  room.lastMutationAt = Date.now();
  broadcastGameState(room);
  armDriver(room);
}

/* ------------------------------------------------------------------ */
/* Client message handling                                            */
/* ------------------------------------------------------------------ */

type InMessage = { t?: string } & Record<string, unknown>;

function connSeatId(room: Room, ws: WebSocket): string | null {
  for (const [seatId, conn] of room.connections.entries()) {
    if (conn.ws === ws) return seatId;
  }
  return null;
}

function normalizeDifficulty(value: unknown): BotDifficulty | null {
  const v = String(value ?? "");
  return v === "easy" || v === "medium" || v === "hard" || v === "extreme" ? v : null;
}

function handleMessage(ws: WebSocket, raw: string): void {
  let msg: InMessage;
  try {
    msg = JSON.parse(raw) as InMessage;
  } catch {
    return send(ws, { t: "lobby_error", message: "Malformed JSON" });
  }
  if (!msg || typeof msg !== "object" || typeof msg.t !== "string") return;
  const roomCode = codeClients.get(ws);
  const room = roomCode ? rooms.get(roomCode) : undefined;

  switch (msg.t) {
    case "create_lobby": {
      if (roomCode) leaveRoom(ws);
      createRoom(ws, sanitizeName(msg.name));
      return;
    }
    case "join_lobby": {
      void joinRoom(ws, msg.code, msg.name, msg.resumeToken).catch(() => send(ws, {t:"lobby_error",message:"Could not join room."}));
      return;
    }
    case "leave_lobby": {
      leaveRoom(ws);
      return;
    }
    case "set_avatar": {
      if (!room || room.started) return;
      const seat = room.seats.find(s => s.id === connSeatId(room, ws));
      const n = msg.avatar;
      if (!seat) return;
      if (n === -1 && portraits.has(ws)) {
        seat.portrait = portraits.get(ws);
        broadcastLobby(room);
        return;
      }
      if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n >= 21) return;
      const taken = room.seats.find(s => !s.portrait && s.avatar === n && s !== seat);
      if (taken && taken.kind !== "bot")
        return send(ws, { t: "lobby_error", message: "Someone just picked that character. Choose another." });
      if (taken) taken.avatar = seat.portrait ? freeAvatar(room) : seat.avatar;
      delete seat.portrait;
      seat.avatar = n;
      broadcastLobby(room);
      return;
    }
    case "add_bot": {
      if (!room || room.started) return send(ws, { t: "lobby_error", message: "Bots can only be added before the game starts" });
      const seatId = connSeatId(room, ws);
      if (seatId !== room.seats[room.hostSeatIndex]?.id) return send(ws, { t: "lobby_error", message: "Only the host can add bots" });
      if (room.seats.length >= 5) return send(ws, { t: "lobby_error", message: "Lobby is full (5 seats)" });
      const difficulty = normalizeDifficulty(msg.difficulty);
      if (!difficulty) return send(ws, { t: "lobby_error", message: "Unknown bot difficulty" });
      const names = ["Luna", "Hugo", "Felix", "Cleo", "Mira", "Jules"];
      const botName = names.find(name => !room.seats.some(s => s.name.toLowerCase() === name.toLowerCase()))!;
      room.seats.push({
        id: `bot_${randomUUID()}`,
        name: botName,
        kind: "bot",
        difficulty,
        avatar: freeAvatar(room), color: uniqueColor(room),
      });
      broadcastLobby(room);
      return;
    }
    case "remove_slot": {
      if (!room || room.started) return send(ws, { t: "lobby_error", message: "Slots can only be removed before the game starts" });
      const seatId = connSeatId(room, ws);
      if (seatId !== room.seats[room.hostSeatIndex]?.id) return send(ws, { t: "lobby_error", message: "Only the host can remove slots" });
      const target = typeof msg.seat === "string" ? msg.seat : "";
      const idx = room.seats.findIndex((s) => s.id === target);
      if (idx < 0) return send(ws, { t: "lobby_error", message: "No such slot" });
      if (idx === room.hostSeatIndex) return send(ws, { t: "lobby_error", message: "The host cannot remove their own seat" });
      const removed = room.connections.get(target);
      if (removed) {
        detachSocket(room, removed.ws);
        send(removed.ws, { t: "lobby_left" });
      }
      removeSeat(room, target);
      maybeDisposeRoom(room);
      return;
    }
    case "start_game": {
      if (!room) return send(ws, { t: "lobby_error", message: "Not in a lobby" });
      startGame(room, connSeatId(room, ws), msg.firstSeatId);
      return;
    }
    case "roll": {
      if (!room?.game || !room.started) return;
      const seatId = connSeatId(room, ws);
      if (seatId !== room.game.currentSeatId) return;
      if (room.game.pending || room.game.auction || room.game.phase === "over") return;
      try {
        room.game = rollTurn(room.game, room.rng);
      } catch (err) {
        return send(ws, { t: "lobby_error", message: `Roll failed: ${(err as Error).message}` });
      }
      afterMutation(room);
      return;
    }
    case "act": {
      if (!room?.game || !room.started) return;
      const seatId = connSeatId(room, ws);
      if (seatId !== room.game.currentSeatId) return;
      const action = msg.action as EngineIntent | undefined;
      if (!action || typeof action.kind !== "string" || action.kind === "done" || room.game.auction) return;
      try {
        applyCurrentIntent(room, seatId, action);
      } catch (err) {
        return send(ws, { t: "lobby_error", message: `Action rejected: ${(err as Error).message}` });
      }
      afterMutation(room);
      return;
    }
    case "auction_bid": {
      if (!room?.game || !room.started) return;
      const game = room.game;
      if (!game.auction || game.pending?.kind !== "auction") return;
      const seatId = connSeatId(room, ws);
      if (!seatId) return;
      const player = game.players.find((p) => p.seatId === seatId);
      if (!player || player.eliminated || !isAuctionResponder(game, seatId)) return;
      const amount = typeof msg.amount === "number" ? msg.amount : undefined;
      const pass = msg.pass === true;
      try {
        room.game = applyAuctionBid(game, seatId, pass ? { pass: true } : { amount });
      } catch (err) {
        return send(ws, { t: "lobby_error", message: `Bid rejected: ${(err as Error).message}` });
      }
      afterMutation(room);
      return;
    }
    case "chat": {
      if (!room) return;
      const seatId = connSeatId(room, ws);
      const seat = room.seats.find((s) => s.id === seatId);
      const text = typeof msg.text === "string" ? msg.text.slice(0, 280) : "";
      if (!seat || !text.trim()) return;
      broadcast(room, { t: "chat", seatId: seat.id, name: seat.name, text });
      return;
    }
    default:
      return send(ws, { t: "lobby_error", message: `Unknown message type ${String(msg.t ?? "")}` });
  }
}

/* ------------------------------------------------------------------ */
/* HTTP: static client + health check                                 */
/* ------------------------------------------------------------------ */

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".map": "application/json; charset=utf-8",
};

function serveStatic(res: ServerResponse, urlPath: string): void {
  if (!WEB_DIST) {
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
    res.end("Hotel Tycoon server is running. The web client has not been built yet (web/dist missing).\nWebSocket endpoint: /ws");
    return;
  }
  const rel = decodeURIComponent((urlPath.split("?")[0] || "/").replace(/^\/+/, ""));
  let filePath = path.normalize(path.join(WEB_DIST, rel));
  if (!filePath.startsWith(WEB_DIST + path.sep)) filePath = path.join(WEB_DIST, "index.html");
  if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
    // SPA fallback for client-side routes (/lobby?code=…, /game).
    filePath = path.join(WEB_DIST, "index.html");
    if (!existsSync(filePath)) {
      res.writeHead(404, { "content-type": "text/plain" });
      res.end("Not found");
      return;
    }
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { "content-type": MIME[ext] ?? "application/octet-stream", "cache-control": "no-cache" });
  res.end(readFileSync(filePath));
}

const BASE_PATH=(process.env.BASE_PATH ?? "").replace(/\/+$/, "");
const httpServer = createServer((req: IncomingMessage, res: ServerResponse) => {
  let url = req.url ?? "/";
  if (BASE_PATH && url === BASE_PATH) { res.writeHead(308,{location:BASE_PATH+"/"});res.end();return; }
  if (BASE_PATH && url.startsWith(BASE_PATH+"/")) url=url.slice(BASE_PATH.length);
  if (url === "/edition.js") {
    res.writeHead(200,{"content-type":"application/javascript","cache-control":"no-store"});
    res.end("globalThis.hotelEdition="+JSON.stringify(Reflect.get(globalThis,"hotelEdition")??null)+";");
    return;
  }
  if (url === "/healthz") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, version: process.env.BUILD_SHA ?? "local", edition: !!Reflect.get(globalThis,"hotelEdition"), lobbies: rooms.size, uptimeSec: Math.round(process.uptime()) }));
    return;
  }
  try { serveStatic(res, url); }
  catch { if (!res.headersSent) res.writeHead(400); res.end(); }
});

const wss = new WebSocketServer({ server: httpServer, path: BASE_PATH + "/ws", maxPayload: 8192 });
const awaitingPong = new Set<WebSocket>();
setInterval(() => {
  for (const ws of wss.clients) {
    if (awaitingPong.has(ws)) ws.terminate();
    else {
      awaitingPong.add(ws);
      ws.ping();
    }
  }
}, 20000).unref();

wss.on("connection", (ws: WebSocket, req: IncomingMessage) => {
  const token = /(?:^|;\s*)ark_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie ?? "")?.[1];
  const allowed = process.env.PUBLIC_ORIGIN ? [process.env.PUBLIC_ORIGIN] :
    ["http://" + req.headers.host, "https://" + req.headers.host];
  if (token && req.headers.origin && allowed.includes(req.headers.origin))
    sessions.set(ws,createHash("sha256").update(token).digest("hex"));
  // Resolve once per connection before handling its ordered lobby messages.
  const ready = resolvePortrait(ws);
  let period = Date.now();
  let messages = 0;
  ws.on("pong", () => awaitingPong.delete(ws));
  ws.on("message", async (data: Buffer | string) => {
    if (Date.now() - period >= 1000) { period = Date.now(); messages = 0; }
    if (++messages > 32) return ws.close(1008, "Slow down");
    await ready;
    if (ws.readyState !== 1) return;
    try { handleMessage(ws, data.toString()); }
    catch { send(ws, { t: "lobby_error", message: "Invalid request" }); }
  });
  ws.on("close", () => {
    awaitingPong.delete(ws);
    leaveRoom(ws, true);
  });
  ws.on("error", () => {/* the close handler cleans up */});
});

httpServer.listen(PORT, () => {
  console.log(`Hotel Tycoon server listening on http://localhost:${PORT} (web/dist: ${WEB_DIST || "missing"})`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    for (const room of rooms.values()) clearDriver(room);
    wss.close();
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1500).unref();
  });
}
