/** Exercise the real WebSocket server. Run after building with node apps/server/scripts/reconnect.mjs. */
import assert from "node:assert/strict";
import { once } from "node:events";
import WebSocket from "ws";
import { setTimeout as delay } from "node:timers/promises";
process.env.PORT = process.env.SMOKE_PORT || "18433";
await import("../dist/index.js");
async function open() {
  const ws = new WebSocket("ws://127.0.0.1:" + process.env.PORT + "/ws");
  const inbox = [];
  ws.on("message", bytes => inbox.push(JSON.parse(String(bytes))));
  await once(ws, "open");
  return {
    ws, inbox,
    send(payload) { ws.send(JSON.stringify(payload)); },
    async take(type, test = () => true) {
      for (let i = 0; i < 400; i++) {
        const idx = inbox.findIndex(m => m.t === type && test(m));
        if (idx >= 0) return inbox.splice(idx, 1)[0];
        await delay(5);
      }
      throw new Error("Timed out waiting for " + type);
    },
  };
}
try {
  const host = await open(), guest = await open(), replacement = await open();
  host.send({t:"create_lobby", name:"Alex"});
  const {code, selfSeatId, resumeToken} = await host.take("lobby_joined");
  assert.ok(resumeToken);
  guest.send({t:"join_lobby", code, name:"Alex"});
  const guestId = (await guest.take("lobby_joined")).selfSeatId;
  assert.notEqual(guestId, selfSeatId);
  assert.ok(!JSON.stringify(await guest.take("lobby_state")).includes(resumeToken));
  guest.send({t:"start_game"});
  assert.match((await guest.take("lobby_error")).message, /host/);
  host.send({t:"start_game"});
  const start = (await host.take("game_state")).state;
  assert.equal(start.currentSeatId, selfSeatId);
  host.ws.close();
  await once(host.ws, "close");
  replacement.send({t:"join_lobby", code, name:"Alex"});
  assert.match((await replacement.take("lobby_error")).message, /started/);
  replacement.send({t:"join_lobby", code, resumeToken:selfSeatId});
  assert.match((await replacement.take("lobby_error")).message, /expired/);
  replacement.send({t:"join_lobby", code, resumeToken});
  assert.equal((await replacement.take("lobby_joined")).selfSeatId, selfSeatId);
  assert.deepEqual((await replacement.take("game_state")).state, start);
  replacement.send({t:"roll"});
  const rolled = (await replacement.take("game_state")).state;
  assert.ok(rolled.players[0].position > 0);
  replacement.send({t:"start_game"});
  replacement.send({t:"join_lobby",code, resumeToken});
  assert.deepEqual((await replacement.take("game_state")).state, rolled);
  guest.send({t:"leave_lobby"});
  replacement.send({t:"leave_lobby"});
  await delay(50);
  assert.equal((await (await fetch("http://127.0.0.1:" + process.env.PORT + "/healthz")).json()).lobbies, 0);
  const second = await open();
  guest.send({t:"create_lobby",name:"Guest"});
  const game = await guest.take("lobby_joined");
  second.send({t:"join_lobby",code:game.code,name:"Future host"});
  const next = await second.take("lobby_joined");
  guest.send({t:"leave_lobby"});
  const lobby = await second.take("lobby_state", m => m.seats.length === 1);
  assert.equal(lobby.seats[lobby.hostSeat].id, next.selfSeatId);
  second.send({t:"add_bot",difficulty:"extreme"});
  const withBot = await second.take("lobby_state", m => m.seats.some(s => s.difficulty === "extreme"));
  second.send({t:"add_bot",difficulty:"extreme"});
  const withPair = await second.take("lobby_state", m => m.seats.length === 3);
  assert.notEqual(withPair.seats[1].name, withPair.seats[2].name);
  second.send({t:"start_game", firstSeatId:"departed"});
  assert.match((await second.take("lobby_error")).message, /starting player/);
  second.send({t:"start_game", firstSeatId:withBot.seats[1].id});
  const game2 = (await second.take("game_state")).state;
  assert.equal(game2.currentSeatId, withBot.seats[1].id);
  assert.deepEqual(game2.seats.map(s => s.id), [withPair.seats[1].id, withPair.seats[2].id, next.selfSeatId]);
  console.log("PASS: private seat recovery, host handoff, game continuity and room cleanup");
  process.exit(0);
} catch (error) {
  console.error(error);
  process.exit(1);
}
