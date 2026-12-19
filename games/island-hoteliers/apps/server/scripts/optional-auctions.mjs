/** Exercise V2 auctions over real sockets on an isolated, local server. */
import assert from "node:assert/strict";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import WebSocket from "ws";

process.env.PORT = process.env.SMOKE_PORT || "18436";
await import("../dist/index.js");

async function connect() {
  const ws = new WebSocket("ws://127.0.0.1:" + process.env.PORT + "/ws");
  const inbox = [];
  ws.on("message", raw => inbox.push(JSON.parse(String(raw))));
  await once(ws, "open");
  return {
    send(message) { ws.send(JSON.stringify(message)); },
    async take(type) {
      for (let i = 0; i < 600; i++) {
        const error = inbox.find(m => m.t === "lobby_error");
        if (error) throw new Error(error.message);
        const index = inbox.findIndex(m => m.t === type);
        if (index >= 0) return inbox.splice(index, 1)[0];
        await delay(5);
      }
      throw new Error("Timed out waiting for " + type);
    },
  };
}

try {
  const host = await connect(), guest = await connect();
  host.send({t:"create_lobby", name:"Host"});
  const {code, selfSeatId: hostId} = await host.take("lobby_joined");
  guest.send({t:"join_lobby", code, name:"Guest"});
  const {selfSeatId: guestId} = await guest.take("lobby_joined");
  const clients = new Map([[hostId,host],[guestId,guest]]);
  const other = id => id === hostId ? guestId : hostId;
  async function snapshot() {
    const [a,b] = await Promise.all([host.take("game_state"),guest.take("game_state")]);
    assert.deepEqual(a.state,b.state);
    return a.state;
  }
  async function move(id, message) {
    clients.get(id).send(message);
    return snapshot();
  }

  host.send({t:"start_game"});
  let state = await snapshot();
  for (let i = 0; i < 80 && !state.pending; i++) state = await move(state.currentSeatId,{t:"roll"});
  assert.equal(state.pending?.kind,"buy_or_skip");
  const hotelId = state.pending.options.find(o => o.toBank).hotelId;
  const opener = state.currentSeatId;
  const winner = state.extraTurnPending ? opener : other(opener);
  const startingMoney = id => state.players.find(p => p.seatId === id).money;
  const before = startingMoney(winner);
  state = await move(opener,{t:"act", action:{kind:"auction",hotelId}});
  assert.equal(state.auction.source,"bank");
  state = await move(winner,{t:"auction_bid",amount:200});
  assert.equal(state.auction.highBidderSeatId,winner);
  state = await move(other(winner),{t:"auction_bid",pass:true});
  assert.equal(state.currentSeatId,winner);
  assert.equal(state.plots[hotelId].ownerSeatId,winner);
  assert.equal(startingMoney(winner),before-200);

  state = await move(winner,{t:"act",action:{kind:"sell",hotelId}});
  assert.equal(state.auction.source,"voluntary");
  state = await move(other(winner),{t:"auction_bid",pass:true});
  assert.equal(state.currentSeatId,winner);
  assert.equal(state.plots[hotelId].ownerSeatId,winner);
  state = await move(winner,{t:"act",action:{kind:"sell",hotelId}});
  state = await move(other(winner),{t:"auction_bid",amount:700});
  assert.equal(state.currentSeatId,winner);
  assert.equal(state.plots[hotelId].ownerSeatId,other(winner));
  assert.equal(startingMoney(winner),before+500);
  const last = state.log.length;
  state = await move(winner,{t:"roll"});
  assert.equal(state.log[last].kind,"dice_rolled");
  console.log("PASS: matching snapshots across bank, no-bid and sold auctions, then seller rolled");
  process.exit(0);
} catch (error) {
  console.error(error);
  process.exit(1);
}
