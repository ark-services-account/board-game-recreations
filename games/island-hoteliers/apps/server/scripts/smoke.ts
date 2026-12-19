/**
 * Headless smoke test for the Island Hoteliers server + engine. Run with:
 *   npx tsx apps/server/scripts/smoke.ts
 * It (1) boots the built server in-process on a scratch port, checks /healthz, drives a full ws
 * lobby flow (create → join → leave → add bots → start → ~30 roll cycles with a scripted human),
 * and (2) verifies engine determinism by replaying a seeded 4-bot game twice. Exits 0 on success.
 */

import { setTimeout as delay } from "node:timers/promises";
import { applyAuctionBid, applyIntent, chooseAction, chooseAuctionAction, createGame, createRng, isAuctionResponder, legalActions, rollTurn, type EngineIntent } from "@island-hoteliers/engine";
import type { GameState, Seat } from "@island-hoteliers/engine";

const PORT = Number(process.env.SMOKE_PORT ?? 8199);
process.env.PORT = String(PORT);

type Msg = Record<string, any> & { t?: string };

class TestClient {
  ws!: WebSocket;
  inbox: Msg[] = [];
  waiters: Array<{ pred: (m: Msg) => boolean; resolve: (m: Msg) => void }> = [];
  errors: string[] = [];

  async connect(): Promise<void> {
    this.ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
    await new Promise<void>((resolve, reject) => {
      this.ws.addEventListener("open", () => resolve(), { once: true });
      this.ws.addEventListener("error", (e) => reject(e), { once: true });
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data)) as Msg;
      if (msg.t === "lobby_error") this.errors.push(String(msg.message));
      const idx = this.waiters.findIndex((w) => w.pred(msg));
      if (idx >= 0) this.waiters.splice(idx, 1)[0].resolve(msg);
      else this.inbox.push(msg);
    });
  }

  send(msg: Msg): void {
    this.ws.send(JSON.stringify(msg));
  }

  /** Wait for a message matching pred, consuming from inbox or future arrivals. */
  expect(pred: (m: Msg) => boolean, timeoutMs = 8000, label = "message"): Promise<Msg> {
    const existing = this.inbox.findIndex(pred);
    if (existing >= 0) return Promise.resolve(this.inbox.splice(existing, 1)[0]);
    return new Promise<Msg>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`timeout waiting for ${label}`)), timeoutMs);
      this.waiters.push({
        pred,
        resolve: (m) => {
          clearTimeout(timer);
          resolve(m);
        },
      });
    });
  }

  close(): void {
    try {
      this.ws.close();
    } catch {
      /* ignore */
    }
  }
}

/* ------------------------------------------------------------------ */
/* Part 2 first: engine determinism replay (no server needed)         */
/* ------------------------------------------------------------------ */

function botSeats(): Seat[] {
  return [
    { id: "b0", name: "easy", kind: "bot", difficulty: "easy", color: "#c218a7" },
    { id: "b1", name: "medium", kind: "bot", difficulty: "medium", color: "#1d4fd8" },
    { id: "b2", name: "hard", kind: "bot", difficulty: "hard", color: "#ffd400" },
    { id: "b3", name: "extreme", kind: "bot", difficulty: "extreme", color: "#2fae41" },
  ];
}

function playHeadless(seed: number, maxTurns: number): { state: GameState; turns: number } {
  const rng = createRng(seed);
  let state = createGame(botSeats(), seed);
  let turns = 0;
  while (state.phase !== "over" && turns < maxTurns) {
    if (state.auction && state.pending?.kind === "auction") {
      let progressed = false;
      for (const seat of state.seats) {
        if (!isAuctionResponder(state, seat.id)) continue;
        const decision = chooseAuctionAction(state, seat.id, seat.difficulty ?? "medium", rng);
        state = applyAuctionBid(state, seat.id, decision);
        progressed = true;
        break;
      }
      if (!progressed) throw new Error("headless: auction stalled");
      continue;
    }
    if (state.pending) {
      const intent: EngineIntent = chooseAction(state, state.currentSeatId, state.seats.find((s) => s.id === state.currentSeatId)!.difficulty ?? "medium", rng);
      state = applyIntent(state, state.currentSeatId, intent);
      continue;
    }
    state = rollTurn(state, rng);
    turns++;
  }
  return { state, turns };
}

function deterministicCheck(): void {
  const a = playHeadless(1234, 400);
  const b = playHeadless(1234, 400);
  const strip = (g: GameState) => JSON.stringify({ players: g.players, plots: g.plots, entrances: g.entrances, phase: g.phase, winner: g.winnerSeatId, logLen: g.log.length });
  if (strip(a.state) !== strip(b.state)) throw new Error("determinism: replays diverged");
  // Sanity invariants across the run.
  for (const p of a.state.players) {
    if (!Number.isInteger(p.money)) throw new Error("money not integral");
    if (p.position < 0 || p.position > 29) throw new Error(`position out of range: ${p.position}`);
  }
  console.log(`[smoke] engine determinism OK — ${a.turns} rollTurn cycles, phase=${a.state.phase}, winner=${a.state.winnerSeatId ?? "none"}`);
}

/* ------------------------------------------------------------------ */
/* Part 1: server + ws protocol flow                                  */
/* ------------------------------------------------------------------ */

async function serverFlow(): Promise<void> {
  // Boot the built server in-process.
  await import("../dist/index.js");
  await delay(400);

  const health = await (await fetch(`http://127.0.0.1:${PORT}/healthz`)).json();
  if (!health.ok) throw new Error("healthz not ok");
  console.log("[smoke] /healthz OK", JSON.stringify(health));

  // --- mini lobby exercising join/leave/chat/remove paths ---
  const host = new TestClient();
  await host.connect();
  host.send({ t: "create_lobby", name: "Smoke Host" });
  const joined = await host.expect((m) => m.t === "lobby_joined", 5000, "lobby_joined");
  const code = String(joined.code);
  if (!/^[A-Z2-9]{4}$/.test(code)) throw new Error(`bad access code ${code}`);
  console.log(`[smoke] create_lobby OK — code ${code}`);

  const guest = new TestClient();
  await guest.connect();
  guest.send({ t: "join_lobby", code, name: "Smoke Guest" });
  const guestJoined = await guest.expect((m) => m.t === "lobby_joined", 5000, "guest lobby_joined");
  await host.expect((m) => m.t === "lobby_state" && Array.isArray(m.seats) && m.seats.length === 2, 5000, "host sees 2 seats");
  console.log("[smoke] join_lobby OK — both clients see the seat list");

  host.send({ t: "chat", text: "hello table" });
  await guest.expect((m) => m.t === "chat" && m.text === "hello table", 5000, "chat broadcast");
  console.log("[smoke] chat OK");

  // Guest leaves; host's lobby shrinks back.
  guest.send({ t: "leave_lobby" });
  await host.expect((m) => m.t === "lobby_state" && Array.isArray(m.seats) && m.seats.length === 1, 5000, "seat removed after leave");
  guest.close();
  console.log("[smoke] leave_lobby OK");

  // --- main game: host + three bots of different difficulties ---
  for (const difficulty of ["easy", "medium", "hard"] as const) {
    host.send({ t: "add_bot", difficulty });
    await host.expect((m) => m.t === "lobby_state" && m.seats.some((s: Seat) => s.kind === "bot" && s.difficulty === difficulty), 5000, `bot ${difficulty} added`);
  }
  // Extreme is exercised headlessly above; filling the last slot here too keeps 4 seats total.
  console.log("[smoke] add_bot OK — easy/medium/hard bots seated");

  host.send({ t: "start_game" });
  const firstState = await host.expect((m) => m.t === "game_state", 8000, "initial game_state");
  if (firstState.state.seats.length !== 4) throw new Error("expected 4 seats in game state");
  console.log("[smoke] start_game OK — authoritative snapshot received");

  // Drive the game until ~30 movement-die resolutions have happened overall; the scripted human
  // rolls/decides whenever it is their turn, bots act on server timers (~1.2s think delay).
  let latest: GameState = firstState.state;
  const countRolls = (g: GameState) => g.log.filter((e) => e.kind === "dice_rolled" && (e as { movement?: number }).movement !== undefined).length;
  let decisionRounds = 0;
  const deadline = Date.now() + 240_000;
  while (countRolls(latest) < 30 && latest.phase !== "over" && Date.now() < deadline) {
    // Send at most one message per iteration, then block on the next authoritative snapshot.
    if (latest.auction && latest.pending?.kind === "auction") {
      host.send({ t: "auction_bid", pass: true }); // decline like an idle human would.
    } else if (latest.pending) {
      const legal = legalActions(latest);
      host.send({ t: "act", action: legal[Math.floor(Math.random() * legal.length)] });
      decisionRounds++;
    } else if (latest.currentSeatId === joined.selfSeatId) {
      host.send({ t: "roll" });
    }
    const msg = await host.expect((m) => m.t === "game_state", 20000, "progress").catch(() => null);
    if (msg?.t === "game_state") latest = msg.state as GameState;
    else await delay(250); // keep polling until the deadline.
  }

  const totalRolls = countRolls(latest);
  if (totalRolls < 30 && latest.phase !== "over") {
    throw new Error(`only completed ${totalRolls}/30 rollTurn cycles before timeout`);
  }
  console.log(`[smoke] played ${totalRolls} rollTurn cycles + ${decisionRounds} decision rounds without crashing (phase=${latest.phase}, winner=${latest.winnerSeatId ?? "none"})`);

  const errors = host.errors.filter((e) => !/Bid rejected|Action rejected/.test(e));
  if (errors.length > 0) throw new Error(`unexpected lobby_errors: ${errors.slice(0, 3).join(" | ")}`);

  host.close();
  await delay(200);
}

async function main(): Promise<void> {
  deterministicCheck();
  await serverFlow();
  console.log("[smoke] ALL OK");
  process.exit(0);
}

main().catch((err) => {
  console.error("[smoke] FAILED:", err);
  process.exit(1);
});