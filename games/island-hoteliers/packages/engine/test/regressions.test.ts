import test from "node:test";
import assert from "node:assert/strict";
import { applyAuctionBid, applyIntent, chooseAction, chooseAuctionAction, createRng,
  isAuctionResponder, legalEntranceSpacesFor, PERMIT_DIE_FACES, rollTurn, TRACK } from "../src/index.js";
import { moveFace, newGame, nightsFace, own, placeMarker, putPlayer, queueRng } from "./helpers.js";

test("Every UK die symbol is represented, with the three green faces", () => {
  assert.deepEqual([...PERMIT_DIE_FACES].sort(), ["DOUBLE", "GREEN", "GREEN", "GREEN", "H", "RED"]);
});

test("Free construction works without cash and grants the facility after the last stage", () => {
  const game = newGame();
  own(game, "s0", "lighthouse", 1);
  putPlayer(game, "s0", 8, 0);
  const turn = rollTurn(game, queueRng([moveFace(1)]));
  const next = applyIntent(turn, "s0", {kind:"free_build",plotId:"lighthouse"});
  assert.equal(next.players[0].money, 0);
  assert.equal(next.plots.lighthouse.facility, true);
  assert.equal(next.currentSeatId, "s1");
});

test("buying space remains available after settling a stay through liquidation", () => {
  const g = newGame(3);
  own(g, "s0", "driftwood_inn");
  own(g, "s1", "ember_lodge", 1);
  placeMarker(g, "s1", "ember_lodge", 4);
  putPlayer(g, "s0", 3, 1);
  const debt = rollTurn(g, queueRng([moveFace(1), nightsFace(3)]));
  assert.equal(debt.phase, "auction");
  const bid = applyAuctionBid(debt, "s1", {amount:3500});
  assert.equal(isAuctionResponder(bid, "s1"), false);
  assert.throws(() => applyAuctionBid(bid, "s1", {amount:3600}));
  const solvent = applyAuctionBid(bid, "s2", {pass:true});
  assert.equal(solvent.pending?.kind, "buy_or_skip");
  const done = applyIntent(solvent, "s0", {kind:"buy",hotelId:"lighthouse"});
  assert.equal(done.currentSeatId, "s1");
  assert.equal(done.log.filter(e => e.kind === "stay_bill").length, 1);
});

test("A six cannot return a turn to an eliminated player", () => {
  const g = newGame(3);
  own(g, "s1", "ember_lodge", 1);
  placeMarker(g, "s1", "ember_lodge", 6);
  putPlayer(g, "s0", 0, 1);
  const next = rollTurn(g, queueRng([moveFace(6), nightsFace(1)]));
  assert.equal(next.players[0].eliminated, true);
  assert.equal(next.currentSeatId, "s1");
  assert.equal(next.bankIncomeEnabled, false);
});

test("An auction with no solvent bidders resolves without waiting for input", () => {
  const g = newGame(3);
  own(g, "s0", "ember_lodge");
  putPlayer(g, "s0", 3, -100);
  putPlayer(g, "s1", 0, 50);
  putPlayer(g, "s2", 0, 99);
  const next = rollTurn(g, queueRng([moveFace(1)]));
  assert.equal(next.auction, null);
  assert.equal(next.plots.ember_lodge.ownerSeatId, null);
  assert.equal(next.currentSeatId, "s1");
});

test("Mixed-difficulty matches complete with only valid placements, turns and auction responders", () => {
  for (let seed = 1; seed <= 12; seed++) {
    let state = newGame(2 + seed % 4);
    const rng = createRng(seed);
    for (let i = 0; i < 3000 && state.phase !== "over"; i++) {
      const id = state.currentSeatId;
      const difficulties = ["easy","medium","hard","extreme"] as const;
      const level = (id: string) => difficulties[(seed + Number(id.slice(1))) % 4];
      assert.equal(state.players.find(p => p.seatId === id)?.eliminated, false);
      if (state.auction) {
        const responder = state.seats.find(s => isAuctionResponder(state,s.id));
        assert.ok(responder);
        state = applyAuctionBid(state,responder.id,chooseAuctionAction(state,responder.id,level(responder.id),rng));
      } else {
        const choice = chooseAction(state,id,level(id),rng);
        if (choice.kind === "entrance" && choice.spaceIndex !== undefined) {
          assert.ok(legalEntranceSpacesFor(state,choice.hotelId).includes(choice.spaceIndex));
        }
        state = choice.kind === "done" ? rollTurn(state,rng) : applyIntent(state,id,choice,rng);
      }
      for (const marker of Object.values(state.entrances)) {
        assert.ok(TRACK[marker.spaceIndex].frontagePlots.includes(marker.hotelId));
        assert.equal(state.plots[marker.hotelId].ownerSeatId, marker.seatId);
      }
    }
    assert.equal(state.phase,"over","timed out on seed " + seed);
    assert.ok(state.winnerSeatId);
  }
});
