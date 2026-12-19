/** Exercise the real WebSocket server. Run after building with node apps/server/scripts/five-seats.mjs. */
import assert from "node:assert/strict";
import { once } from "node:events";
import WebSocket from "ws";
import { setTimeout as delay } from "node:timers/promises";
process.env.PORT = process.env.SMOKE_PORT || "18438";
await import("../dist/index.js");
async function open() {
  const ws = new WebSocket("ws://127.0.0.1:" + process.env.PORT + "/ws");
  const inbox = [];
  ws.on("message", (bytes) => inbox.push(JSON.parse(String(bytes))));
  await once(ws, "open");
  return {
    ws,
    inbox,
    send(payload) {
      ws.send(JSON.stringify(payload));
    },
    async take(type, test = () => true) {
      for (let i = 0; i < 400; i++) {
        const idx = inbox.findIndex((m) => m.t === type && test(m));
        if (idx >= 0) return inbox.splice(idx, 1)[0];
        await delay(5);
      }
      throw new Error("Timed out waiting for " + type);
    },
  };
}
try {
  const clients = await Promise.all(Array.from({ length: 6 }, () => open()));
  const [host, guest] = clients;
  host.send({ t: "create_lobby", name: "Host" });
  const { code, selfSeatId } = await host.take("lobby_joined");
  host.send({ t: "set_avatar", avatar: 12 });
  for (const client of clients.slice(1)) {
    client.send({ t: "join_lobby", code, name: "Guest" });
    if (client !== clients[5]) await client.take("lobby_joined");
  }
  const table = await host.take("lobby_state", (m) => m.seats.length === 5);
  assert.equal(table.seats[0].avatar, 12);
  assert.equal(new Set(table.seats.map((s) => s.color)).size, 5);
  assert.equal(new Set(table.seats.map((s) => s.avatar)).size, 5);
  assert.match((await clients[5].take("lobby_error")).message, /full/);
  guest.send({ t: "set_avatar", avatar: 12 });
  assert.match((await guest.take("lobby_error")).message, /picked/);
  host.send({ t: "start_game" });
  const state = (await host.take("game_state")).state;
  assert.equal(state.seats.length, 5);
  assert.equal(state.seats.find((s) => s.id === selfSeatId).avatar, 12);
  host.send({ t: "roll" });
  assert.ok(
    (await guest.take("game_state", (m) => m.animationMs > 0)).animationMs >=
      2300,
  );
  console.log(
    "PASS five seats, character conflicts, game start and movement timing",
  );
  process.exit(0);
} catch (e) {
  console.error(e);
  process.exit(1);
}
