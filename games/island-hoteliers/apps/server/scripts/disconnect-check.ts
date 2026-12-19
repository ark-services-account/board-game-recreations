/** Temp check: a human seat that disconnects mid-game is auto-played by the server after the
 *  idle timeout. Run: npx tsx apps/server/scripts/disconnect-check.ts */

import { setTimeout as delay } from "node:timers/promises";
import { legalActions, type GameState } from "@island-hoteliers/engine";

const PORT = 8198;
process.env.PORT = String(PORT);

type Msg = Record<string, any> & { t?: string };

function connect(): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
    ws.addEventListener("open", () => resolve(ws), { once: true });
    ws.addEventListener("error", (e) => reject(e), { once: true });
  });
}

async function expectFrom(ws: WebSocket, pred: (m: Msg) => boolean, timeoutMs: number): Promise<Msg | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      ws.removeEventListener("message", onMessage);
      resolve(null);
    }, timeoutMs);
    const onMessage = (ev: MessageEvent) => {
      const msg = JSON.parse(String(ev.data)) as Msg;
      if (pred(msg)) {
        clearTimeout(timer);
        ws.removeEventListener("message", onMessage);
        resolve(msg);
      }
    };
    ws.addEventListener("message", onMessage);
  });
}

async function main(): Promise<void> {
  await import("../dist/index.js");
  await delay(300);

  const a = await connect();
  a.send(JSON.stringify({ t: "create_lobby", name: "Alpha" }));
  const joinedA = (await expectFrom(a, (m) => m.t === "lobby_joined", 5000))!;
  const code = String(joinedA.code);

  const b = await connect();
  const bothSeated = expectFrom(a, (m) => m.t === "lobby_state" && m.seats.length === 2, 5000);
  b.send(JSON.stringify({ t: "join_lobby", code, name: "Bravo" }));
  await expectFrom(b, (m) => m.t === "lobby_joined", 5000);
  const lobbyA = (await bothSeated)!;
  const alphaSeatId = String(lobbyA.seats[0].id); // creator is seat 0 / host.
  const bravoSeatId = String(lobbyA.seats.find((s: Msg) => s.id !== alphaSeatId).id);

  a.send(JSON.stringify({ t: "start_game", firstSeatId: bravoSeatId }));
  const first = (await expectFrom(a, (m) => m.t === "game_state", 8000))!;
  let latest: GameState = first.state as GameState;
  console.log(`[disconnect-check] game started — seats ${latest.seats.map((s) => s.id).join(",")}`);

  if (latest.currentSeatId !== bravoSeatId) throw new Error("Opening seat was not rotated");
  // Disconnect the opening player before any action. No bots are present to move play along.
  b.close();
  console.log("[disconnect-check] Bravo disconnected mid-game; expecting idle auto-play within ~15s");
  const deadline = Date.now() + 90_000;
  let sawBravoResolve = false;
  while (Date.now() < deadline && latest.phase !== "over") {
    // Only Alpha is driven now; watch for the turn passing beyond the idle Bravo seat.
    if (latest.pending && latest.currentSeatId === alphaSeatId) {
      if (latest.pending.kind === "auction") {
        a.send(JSON.stringify({ t: "auction_bid", pass: true }));
      } else {
        const legal = legalActions(latest);
        a.send(JSON.stringify({ t: "act", action: legal[Math.floor(Math.random() * legal.length)] }));
      }
    } else if (!latest.pending && !latest.auction && latest.currentSeatId === alphaSeatId) {
      a.send(JSON.stringify({ t: "roll" }));
    }
    const msg = await expectFrom(a, (m) => m.t === "game_state", 20000);
    if (!msg) continue;
    const prev = latest;
    latest = msg.state as GameState;
    // Proof: the idle Bravo seat's turn was resolved without any message from him.
    if (prev.currentSeatId === bravoSeatId && latest.currentSeatId !== bravoSeatId) {
      sawBravoResolve = true;
      break;
    }
  }

  if (!sawBravoResolve) {
    throw new Error("idle Bravo seat never auto-played");
  }
  console.log(`[disconnect-check] OK — game kept moving after disconnect (phase=${latest.phase}, winner=${latest.winnerSeatId ?? "none"}, rolls=${latest.log.filter((e: Msg) => e.kind === "dice_rolled" && typeof e.movement === "number").length})`);
  a.close();
  process.exit(0);
}

main().catch((err) => {
  console.error("[disconnect-check] FAILED:", err);
  process.exit(1);
});