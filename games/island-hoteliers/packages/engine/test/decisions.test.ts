/** Decision resolution, permit die, facilities, auctions and elimination. */

import test from "node:test";
import assert from "node:assert/strict";
import { BUILDING_COUNTS, DEEDS } from "@island-hoteliers/game-data";
import { applyAuctionBid, applyIntent, chooseAction, legalActions, rollTurn } from "../src/index.js";
import type { GameState } from "../src/types.js";
import { moveFace, newGame, own, permitFace, putPlayer, queueRng } from "./helpers.js";

/** Land the current seat on a chosen space via a forced movement die. */
function landOn(g: GameState, seatId: string, fromPosition: number, steps: number): GameState {
  putPlayer(g, seatId, fromPosition);
  g.currentSeatId = seatId;
  return rollTurn(g, queueRng([moveFace(steps)]));
}

function planLagoon(face: number, cash = 12000, buildings = 0) {
  const g = newGame(2);
  own(g, "s0", "lagoon_huts", buildings);
  putPlayer(g, "s0", 10, cash);
  const landed = landOn(g, "s0", 10, 1);
  assert.equal(landed.pending?.kind, "declare_build");
  assert.deepEqual(legalActions(landed), [{ kind: "declare_build", plotId: "lagoon_huts" }, { kind: "skip" }]);
  return applyIntent(landed, "s0", { kind: "declare_build", plotId: "lagoon_huts" }, queueRng([permitFace(face)]));
}

test("A red refusal ends the turn without charging or building", () => {
  const after = planLagoon(0);
  assert.equal(after.plots.lagoon_huts.buildings, 0);
  assert.equal(after.players[0].money, 12000);
  assert.equal(after.currentSeatId, "s1");
  assert.equal(after.pending, null);
});

test("All three green faces quote the full price before any charges or construction", () => {
  for (const face of [1, 2, 5]) {
    const quote = planLagoon(face, 5900);
    assert.deepEqual(quote.pending, { kind: "approve_build", plotId: "lagoon_huts", face: "GREEN", costs: [3400, 5900, 7800, 9700] });
    assert.equal(quote.phase, "awaiting_decision");
    assert.equal(quote.currentSeatId, "s0");
    assert.equal(quote.plots.lagoon_huts.buildings, 0);
    assert.equal(quote.players[0].money, 5900);
    assert.deepEqual(legalActions(quote), [{ kind: "approve_build", count: 1 }, { kind: "approve_build", count: 2 }, { kind: "skip" }]);
    const built = applyIntent(quote, "s0", { kind: "approve_build", count: 2 });
    assert.equal(built.plots.lagoon_huts.buildings, 2);
    assert.equal(built.players[0].money, 0);
    assert.equal(built.currentSeatId, "s1");
    assert.equal(built.auction, null);
    assert.deepEqual(built.log.flatMap(e => e.kind === "building_added" ? [e.cost] : []), [3400, 2500]);
    assert.equal(built.log.filter(e => e.kind === "dice_rolled" && e.permit).length, 1);
  }
});

test("H completes every missing building for free regardless of cash and skips the facility", () => {
  for (const stages of [0, 1, 3]) {
    const after = planLagoon(3, 0, stages);
    assert.equal(after.plots.lagoon_huts.buildings, BUILDING_COUNTS.lagoon_huts);
    assert.equal(after.plots.lagoon_huts.facility, false);
    assert.equal(after.players[0].money, 0);
    assert.equal(after.currentSeatId, "s1");
    assert.equal(after.auction, null);
    assert.deepEqual(after.log.flatMap(e => e.kind === "building_added" && e.free && !e.cost ? [e.stage] : []), [1, 2, 3, 4].slice(stages));
    assert.ok(!after.log.some(e => e.kind === "bank_paid"));
  }
});

test("The silver space still grants one building, unlike H", () => {
  const g = newGame(2);
  own(g, "s0", "lagoon_huts");
  const landed = landOn(g, "s0", 8, 1);
  const after = applyIntent(landed, "s0", { kind: "free_build", plotId: "lagoon_huts" });
  assert.equal(after.plots.lagoon_huts.buildings, 1);
  assert.equal(after.players[0].money, 12000);
});

test("Paid permits can be declined with or without enough cash, without debt or auctions", () => {
  for (const face of [1, 4]) for (const cash of [0, 100, 12000]) {
    const quote = planLagoon(face, cash);
    if (cash < 3600) {
      assert.deepEqual(legalActions(quote), [{ kind: "skip" }]);
      assert.throws(() => applyIntent(quote, "s0", { kind: "approve_build", count: 1 }), /afford/);
    }
    const after = applyIntent(quote, "s0", { kind: "skip" });
    assert.equal(after.players[0].money, cash);
    assert.equal(after.plots.lagoon_huts.buildings, 0);
    assert.equal(after.currentSeatId, "s1");
    assert.equal(after.auction, null);
  }
});

test("Double quotes use the remaining stages, and approval validates quantity against actual funds", () => {
  const quote = planLagoon(4, 8800, 1);
  assert.deepEqual(quote.pending, { kind: "approve_build", plotId: "lagoon_huts", face: "DOUBLE", costs: [5000, 8800, 12600] });
  for (const count of [-1, 0, 1.1, 3, 4, Infinity, NaN]) {
    assert.throws(() => applyIntent(quote, "s0", { kind: "approve_build", count }));
  }
  assert.throws(() => applyIntent(quote, "s0", { kind: "declare_build", plotId: "lagoon_huts" }));
  assert.throws(() => applyIntent(quote, "s1", { kind: "approve_build", count: 1 }));
  const built = applyIntent(quote, "s0", { kind: "approve_build", count: 1 });
  assert.equal(built.players[0].money, 3800);
  assert.equal(built.plots.lagoon_huts.buildings, 2);
  assert.ok(built.log.some(e => e.kind === "building_added" && e.doubled && e.cost === 5000));
  assert.equal(built.auction, null);
});

test("The chosen hotel is locked once the die rolls and other hotels remain untouched", () => {
  const g = newGame(5);
  assert.equal(new Set(g.seats.map(s => s.color)).size, 5);
  assert.throws(() => newGame(6));
  own(g, "s0", "lagoon_huts");
  own(g, "s0", "mango_grove");
  own(g, "s1", "ember_lodge");
  own(g, "s0", "lighthouse", BUILDING_COUNTS.lighthouse);
  const landed = landOn(g, "s0", 10, 1);
  assert.throws(() => applyIntent(landed, "s0", { kind: "approve_build", count: 1 }));
  for (const plotId of ["lighthouse", "ember_lodge", "driftwood_inn"] as const) {
    assert.throws(() => applyIntent(landed, "s0", { kind: "declare_build", plotId }));
  }
  const quote = applyIntent(landed, "s0", { kind: "declare_build", plotId: "mango_grove" }, queueRng([permitFace(1)]));
  assert.throws(() => applyIntent(quote, "s0", { kind: "declare_build", plotId: "lagoon_huts" }));
  const after = applyIntent(quote, "s0", { kind: "approve_build", count: 1 });
  assert.equal(after.plots.mango_grove.buildings, 1);
  assert.equal(after.plots.lagoon_huts.buildings, 0);
});

test("Bots decline unaffordable double permits at all levels", () => {
  const quote = planLagoon(4, 5000);
  for (const level of ["easy", "medium", "hard", "extreme"] as const) {
    assert.deepEqual(chooseAction(quote, "s0", level, queueRng([0])), { kind: "skip" });
  }
});

test("buy space offers bank land at its listed price; buying transfers ownership", () => {
  const g = newGame(2);
  putPlayer(g, "s0", 1); // +1 → idx 2 buy (lighthouse frontage), land price from DEEDS.
  const landed = rollTurn(g, queueRng([moveFace(1)]));
  assert.equal(landed.pending?.kind, "buy_or_skip");
  if (landed.pending?.kind !== "buy_or_skip") return;
  assert.deepEqual(landed.pending.options, [{ hotelId: "lighthouse", price: DEEDS.lighthouse.land, toBank: true }, { hotelId: "ember_lodge", price: DEEDS.ember_lodge.land, toBank: true }]);

  const after = applyIntent(landed, "s0", { kind: "buy", hotelId: "lighthouse" });
  assert.equal(after.plots.lighthouse.ownerSeatId, "s0");
  assert.equal(after.players.find((p) => p.seatId === "s0")!.money, 12000 - DEEDS.lighthouse.land);
  assert.ok(after.log.some((e) => e.kind === "land_bought" && (e as { hotelId: string }).hotelId === "lighthouse"));

  // Shared frontage idx 4 offers both ember_lodge and lighthouse choices; at most one may be bought.
  const g2 = newGame(2);
  putPlayer(g2, "s0", 3); // +1 → idx 4 buy (ember_lodge + lighthouse).
  const landed2 = rollTurn(g2, queueRng([moveFace(1)]));
  assert.equal(landed2.pending?.kind, "buy_or_skip");
  if (landed2.pending?.kind !== "buy_or_skip") return;
  assert.deepEqual(landed2.pending.options.map((o) => o.hotelId).sort(), ["ember_lodge", "lighthouse"]);
  const after2 = applyIntent(landed2, "s0", { kind: "buy", hotelId: "ember_lodge" });
  assert.equal(after2.plots.ember_lodge.ownerSeatId, "s0");
  assert.equal(after2.plots.lighthouse.ownerSeatId, null); // only one deed per landing.
});

test("facility is bought from the bank on a later turn without a permit", () => {
  const g = newGame(2);
  own(g, "s0", "lighthouse", BUILDING_COUNTS.lighthouse, false); // all buildings complete.
  putPlayer(g, "s0", 0);
  g.currentSeatId = "s0";
  const actions = legalActions(g);
  assert.ok(actions.some((a) => a.kind === "facility" && a.hotelId === "lighthouse"));

  const after = applyIntent(g, "s0", { kind: "facility", hotelId: "lighthouse" });
  assert.equal(after.plots.lighthouse.facility, true);
  assert.equal(after.players.find((p) => p.seatId === "s0")!.money, 12000 - DEEDS.lighthouse.facilityCost);
  assert.ok(after.log.some((e) => e.kind === "facility_added" && (e as { hotelId: string }).hotelId === "lighthouse"));
  // The facility raises the tariff row above the one-building rate.
  const noFac = DEEDS.lighthouse.tariffRows.find((r) => !r.facilityPresent)!;
  const withFac = DEEDS.lighthouse.tariffRows.find((r) => r.facilityPresent)!;
  assert.ok(withFac.stayTotals[3] > noFac.stayTotals[3]);
});

test("auction with a bid transfers the deed AS IT STANDS (development follows ownership)", () => {
  const g = newGame(2);
  own(g, "s0", "driftwood_inn", 2, false); // developed → valued as-is by bidders.
  putPlayer(g, "s0", 9);
  g.currentSeatId = "s0";
  g.players.find((p) => p.seatId === "s0")!.money = -500; // debt without any spend this turn.
  const landed = rollTurn(g, queueRng([moveFace(2)]));
  const skipped = landed;
  assert.equal(skipped.phase, "auction");
  assert.equal(skipped.auction?.hotelId, "driftwood_inn");

  // A single bid from the only rival closes the auction immediately (nobody else can raise):
  const closed = applyAuctionBid(skipped, "s1", { amount: 3000 });
  const result = closed.log.find((e) => e.kind === "auction_result");
  assert.ok(result && result.kind === "auction_result");
  assert.equal((result as { winnerSeatId: string | null }).winnerSeatId, "s1");
  assert.equal((result as { price: number }).price, 3000);
  assert.equal(closed.plots.driftwood_inn.ownerSeatId, "s1");
  assert.equal(closed.plots.driftwood_inn.buildings, 2); // transfers as-is.
  assert.equal(closed.players.find((p) => p.seatId === "s0")!.money, -500 + 3000);
  assert.equal(closed.players.find((p) => p.seatId === "s1")!.money, 12000 - 3000);

  // A bid below the $100 increment is rejected; passes are remembered per round.
  const g2 = newGame(2);
  own(g2, "s0", "lighthouse", 0, false);
  putPlayer(g2, "s0", 9);
  g2.currentSeatId = "s0";
  g2.players.find((p) => p.seatId === "s0")!.money = -50;
  const landed2 = rollTurn(g2, queueRng([moveFace(2)]));
  const auctioning = landed2;
  assert.equal(auctioning.phase, "auction");
  assert.throws(() => applyAuctionBid(auctioning, "s1", { amount: 50 }), /integer >= 100/);
  const passedOnce = applyAuctionBid(auctioning, "s1", { pass: true });
  assert.equal(passedOnce.auction, null); // sole rival passed → no bid → deed cleared to the bank.
  assert.equal(passedOnce.plots.lighthouse.ownerSeatId, null);
  assert.equal(passedOnce.plots.lighthouse.buildings, 0);
});

test("elimination: failed liquidation of the last asset removes a broke player with no plots", () => {
  const g = newGame(3);
  own(g, "s0", "ember_lodge", 0, false); // one bare deed — the only asset.
  putPlayer(g, "s0", 4);
  g.currentSeatId = "s0";
  g.players.find((p) => p.seatId === "s0")!.money = -500;

  const landed = rollTurn(g, queueRng([moveFace(1)]));

  const auctioning = landed;
  assert.equal(auctioning.phase, "auction");
  assert.equal(auctioning.auction?.hotelId, "ember_lodge");

  // Both rivals pass: no bid → the deed returns to the bank cleared, and s0 is out (no money, no plots).
  let state = applyAuctionBid(auctioning, "s1", { pass: true });
  state = applyAuctionBid(state, "s2", { pass: true });
  assert.equal(state.players.find((p) => p.seatId === "s0")!.eliminated, true);
  assert.ok(state.log.some((e) => e.kind === "player_eliminated" && (e as { seatId: string }).seatId === "s0"));
  assert.equal(state.plots.ember_lodge.ownerSeatId, null);
  // Turn passes clockwise past the eliminated player.
  assert.equal(state.currentSeatId, "s1");
});

test("last survivor wins: eliminating the second-to-last player ends the game", () => {
  const g = newGame(2);
  own(g, "s1", "lighthouse", 0, false); // s1's only asset; s1 is in debt.
  putPlayer(g, "s1", 4);
  g.currentSeatId = "s1";
  g.players.find((p) => p.seatId === "s1")!.money = -300;

  const landed = rollTurn(g, queueRng([moveFace(1)])); // idx 5 permit → declare_build on the lighthouse opens.
  const auctioning = landed;
  assert.equal(auctioning.phase, "auction");

  const cleared = applyAuctionBid(auctioning, "s0", { pass: true }); // no bids at all.
  assert.equal(cleared.players.find((p) => p.seatId === "s1")!.eliminated, true);
  assert.equal(cleared.phase, "over");
  assert.equal(cleared.winnerSeatId, "s0");
  assert.ok(cleared.log.some((e) => e.kind === "game_over" && (e as { winnerSeatId: string }).winnerSeatId === "s0"));
});