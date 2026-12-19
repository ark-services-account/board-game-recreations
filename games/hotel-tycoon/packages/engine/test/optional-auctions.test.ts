import test from "node:test";
import assert from "node:assert/strict";
import {
  applyAuctionBid, applyIntent, chooseAction, chooseAuctionAction, createRng,
  isAuctionResponder, legalActions, rollTurn,
} from "../src/index.js";
import { moveFace, newGame, own, placeMarker, putPlayer, queueRng } from "./helpers.js";

const auction = {kind:"auction", hotelId:"lighthouse"} as const;
const sell = {kind:"sell", hotelId:"lighthouse"} as const;

test("Bank auction remains available below list price and the initiator can win", () => {
  const g = newGame();
  putPlayer(g, "s0", 1, 350);
  const offer = rollTurn(g, queueRng([moveFace(1)]));
  assert.ok(legalActions(offer).some(a => a.kind === "auction" && a.hotelId === "lighthouse"));
  assert.ok(!legalActions(offer).some(a => a.kind === "buy"));
  assert.throws(() => applyIntent(offer, "s0", {kind:"buy",hotelId:"lighthouse"}), /afford/);
  const open = applyIntent(offer, "s0", auction);
  assert.equal(open.auction?.source, "bank");
  assert.equal(open.auction?.sellerSeatId, "");
  assert.ok(isAuctionResponder(open, "s0"));
  assert.throws(() => applyAuctionBid(open, "s0", {amount:400}), /afford/);
  const raise = applyAuctionBid(open, "s0", {amount:200});
  const next = applyAuctionBid(raise, "s1", {pass:true});
  assert.equal(next.currentSeatId, "s1");
  assert.equal(next.plots.lighthouse.ownerSeatId, "s0");
  assert.equal(next.players[0].money, 150);
  assert.equal(next.players[1].money, 12000);
  assert.equal(offer.plots.lighthouse.ownerSeatId, null);
});

test("Only the offered bank plots can be auctioned instead of buying", () => {
  const g = newGame();
  own(g, "s1", "lighthouse");
  own(g, "s0", "lagoon_huts");
  assert.throws(() => applyIntent(g, "s0", auction));
  assert.throws(() => applyIntent(g, "s0", sell));
  const landed = rollTurn(g, queueRng([moveFace(2)]));
  assert.throws(() => applyIntent(landed, "s0", auction));
  assert.throws(() => applyIntent(landed, "s0", {kind:"auction",hotelId:"mango_grove"}));
  assert.throws(() => applyIntent(landed, "s0", {kind:"sell",hotelId:"lagoon_huts"}));
  assert.throws(() => applyIntent(landed, "s1", sell));
  assert.ok(legalActions(landed).some(a => a.kind === "buy" && a.hotelId === "lighthouse"));
  assert.ok(!legalActions(landed).some(a => a.kind === "auction" && a.hotelId === "lighthouse"));
});

test("A bank auction with no bids leaves the plot open and honours movement six", () => {
  const g = newGame();
  putPlayer(g, "s0", 26);
  const offer = rollTurn(g, queueRng([moveFace(6)]));
  const open = applyIntent(offer, "s0", auction);
  const firstPass = applyAuctionBid(open, "s0", {pass:true});
  const next = applyAuctionBid(firstPass, "s1", {pass:true});
  assert.equal(next.plots.lighthouse.ownerSeatId, null);
  assert.equal(next.phase, "playing");
  assert.equal(next.currentSeatId, "s0");
  assert.equal(next.extraTurnPending, false);
  assert.equal(next.pending, null);
  assert.equal(next.auction, null);
  assert.equal(next.log.filter(e => e.kind === "turn_started").length, 1);
});

test("No bid leaves a voluntary seller's developed property intact before rolling", () => {
  const g = newGame();
  own(g, "s0", "lighthouse", 1, true);
  placeMarker(g, "s0", "lighthouse", 3);
  const open = applyIntent(g, "s0", sell);
  assert.equal(open.auction?.source, "voluntary");
  assert.equal(isAuctionResponder(open, "s0"), false);
  assert.throws(() => rollTurn(open, queueRng([0])));
  const closed = applyAuctionBid(open, "s1", {pass:true});
  assert.equal(closed.currentSeatId, "s0");
  assert.equal(closed.phase, "playing");
  assert.deepEqual(closed.plots, g.plots);
  assert.deepEqual(closed.players, g.players);
  assert.deepEqual(closed.entrances, g.entrances);
  assert.ok(closed.log.some(e => e.kind === "auction_result" && !e.cleared && !e.winnerSeatId));
  assert.equal(rollTurn(closed, queueRng([moveFace(1)])).players[0].position, 1);
});

test("Voluntary auction transfers the entire hotel, credits the seller and preserves pre-roll", () => {
  const g = newGame(4);
  own(g, "s0", "lighthouse", 1, true);
  placeMarker(g, "s0", "lighthouse", 2);
  placeMarker(g, "s0", "lighthouse", 4);
  let state = applyIntent(g, "s0", sell);
  state = applyAuctionBid(state, "s1", {pass:true});
  state = applyAuctionBid(state, "s2", {amount:1500});
  assert.equal(isAuctionResponder(state, "s1"), false);
  assert.throws(() => applyAuctionBid(state, "s1", {amount:2000}), /passed/);
  assert.throws(() => applyAuctionBid(state, "s3", {amount:1550}));
  state = applyAuctionBid(state, "s3", {amount:1700});
  state = applyAuctionBid(state, "s2", {pass:true});
  assert.equal(state.players[0].money, 13700);
  assert.equal(state.players[3].money, 10300);
  assert.equal(state.plots.lighthouse.ownerSeatId, "s3");
  assert.equal(state.plots.lighthouse.facility, true);
  assert.equal(state.plots.lighthouse.buildings, 1);
  assert.deepEqual(Object.values(state.entrances).map(m => m.seatId), ["s3", "s3"]);
  assert.equal(state.currentSeatId, "s0");
  assert.equal(state.pending, null);
  assert.equal(state.auction, null);
  assert.ok(!legalActions(state).some(a => a.kind === "sell"));
});

test("No solvent bidder immediately releases the seller and the bot does not relist", () => {
  const g = newGame();
  own(g, "s0", "lighthouse");
  own(g, "s0", "lagoon_huts");
  putPlayer(g,"s0",0,50);
  putPlayer(g,"s1",0,50);
  g.log.push({kind:"turn_started",seatId:"s0"});
  const rng = createRng(22);
  const first = chooseAction(g,"s0","hard",rng);
  assert.equal(first.kind,"sell");
  const state = applyIntent(g,"s0",first);
  assert.equal(state.auction,null);
  assert.equal(chooseAction(state,"s0","hard",rng).kind,"done");
});

test("Bidders at all four bot levels can settle a bank auction within a bounded number of raises", () => {
  const g = newGame(4);
  const rng = createRng(718);
  const levels = ["easy","medium","hard","extreme"] as const;
  const offer = rollTurn(g, queueRng([moveFace(2)]));
  let state = applyIntent(offer,"s0",auction);
  for (let step = 0; state.auction && step < 20; step++) {
    const i = state.seats.findIndex(s => isAuctionResponder(state, s.id));
    assert.ok(i >= 0);
    const id = state.seats[i].id;
    state = applyAuctionBid(state,id,chooseAuctionAction(state,id,levels[i],rng));
  }
  assert.equal(state.currentSeatId,"s1");
  assert.equal(state.auction,null);
  assert.ok(state.plots.lighthouse.ownerSeatId);
});
