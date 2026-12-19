/** Core movement / crossing / turn mechanics (DECISIONS #2, #3, #7). */

import test from "node:test";
import assert from "node:assert/strict";
import { DEEDS, RED_LINE_PAYMENT, START_MONEY, tariffRowFor } from "@island-hoteliers/game-data";
import { rollTurn, bankIncomeActive } from "../src/index.js";
import { makeSeats, newGame, moveFace, nightsFace, own, placeMarker, putPlayer, queueRng } from "./helpers.js";

test("createGame: every seat starts with $12,000 at position 0, seat order opens", () => {
  const g = newGame(3);
  assert.equal(g.phase, "playing");
  assert.equal(g.startedAtPlayers, 3);
  assert.equal(g.currentSeatId, "s0"); // youngest-player approximation: seat 0 opens.
  for (const p of g.players) {
    assert.equal(p.money, START_MONEY);
    assert.equal(p.position, 0);
    assert.equal(p.eliminated, false);
  }
  assert.equal(g.bankIncomeEnabled, true); // enabled at start; stop evaluated dynamically.
  assert.equal(makeSeats(2).length, 2);
});

test("Lagoon Huts example: 3 buildings, no facility, 4 nights bills $1,400", () => {
  // Data-level check first: the stay total is the nightly rate ($350) times the nights.
  const row = tariffRowFor(DEEDS.lagoon_huts, 3, false);
  assert.equal(row.stayTotals[3], 1400); // index 3 = four nights.
  assert.equal(row.stayTotals[0], 350);
  assert.equal(row.tariffStars, 3);

  // Full-flow check through rollTurn: s0 owns a developed Lagoon Huts with an entrance at idx 13;
  // s1 starts at 7 and rolls a forced 6 → lands on the rival entrance → stay bill FIRST.
  const g = newGame(2);
  own(g, "s0", "lagoon_huts", 3, false);
  placeMarker(g, "s0", "lagoon_huts", 13, DEEDS.lagoon_huts.entrance);
  putPlayer(g, "s1", 7);
  g.currentSeatId = "s1";

  const next = rollTurn(g, queueRng([moveFace(6), nightsFace(4)]));
  const bill = next.log.find((e) => e.kind === "stay_bill");
  assert.ok(bill && bill.kind === "stay_bill");
  assert.equal(bill.payerSeatId, "s1");
  assert.equal(bill.ownerSeatId, "s0");
  assert.equal(bill.hotelId, "lagoon_huts");
  assert.equal(bill.nights, 4);
  assert.equal(bill.amount, 1400);
  assert.equal(next.players.find((p) => p.seatId === "s1")!.money, START_MONEY - 1400);
  assert.equal(next.players.find((p) => p.seatId === "s0")!.money, START_MONEY + 1400);
});

test("Derived deed data: repurchase is half the land price and stays scale with nights", () => {
  for (const deed of Object.values(DEEDS)) {
    assert.equal(deed.repurchase, deed.land / 2);
    assert.equal(deed.tariffRows.length, deed.buildingCostsInOrder.length + 1);
    for (const row of deed.tariffRows) row.stayTotals.forEach((total, n) => assert.equal(total, row.stayTotals[0] * (n + 1)));
  }
  assert.equal(DEEDS.harbour_heights.entrance, 250);
  assert.equal(DEEDS.mango_grove.entrance, 200);
});

test("Repurchase protection: rival bare plot is offered; once a building exists it is protected", () => {
  // Bare plot → compulsory repurchase at half the land price, paid to the owner.
  const g = newGame(2);
  own(g, "s0", "mango_grove", 0, false);
  putPlayer(g, "s1", 1);
  g.currentSeatId = "s1";
  let next = rollTurn(g, queueRng([moveFace(6)])); // lands idx 7 (mango_grove frontage).
  assert.equal(next.pending?.kind, "buy_or_skip");
  if (next.pending?.kind === "buy_or_skip") {
    assert.deepEqual(next.pending.options, [{ hotelId: "mango_grove", price: DEEDS.mango_grove.repurchase, toBank: false }]);
  }

  // With one building the plot is protected — nothing offered there.
  const g2 = newGame(2);
  own(g2, "s0", "mango_grove", 1, false);
  putPlayer(g2, "s1", 1);
  g2.currentSeatId = "s1";
  const next2 = rollTurn(g2, queueRng([moveFace(6)]));
  assert.equal(next2.pending, null);
});

test("Movement 6 grants an extra full turn after resolution", () => {
  const g = newGame(2);
  putPlayer(g, "s0", 3); // +6 → idx 9 free_build; owns nothing → no decision opens.
  const six = rollTurn(g, queueRng([moveFace(6)]));
  assert.equal(six.players.find((p) => p.seatId === "s0")!.position, 9);
  assert.equal(six.currentSeatId, "s0"); // same player rolls again.
  assert.equal(six.extraTurnPending, false); // consumed by the turn-end bookkeeping.
  assert.deepEqual(
    six.log.filter((e) => e.kind === "turn_started").map((e) => (e as { seatId: string }).seatId),
    ["s0"],
  );

  // Control: a non-6 roll passes the turn clockwise.
  const g2 = newGame(2);
  putPlayer(g2, "s0", 3);
  const three = rollTurn(g2, queueRng([moveFace(3)])); // → idx 6 free_entrance, no plots owned.
  assert.equal(three.players.find((p) => p.seatId === "s0")!.position, 6);
  assert.equal(three.currentSeatId, "s1");
});

test("Occupied-space overflow: planes only block; landing continues to first empty space (DEC #7)", () => {
  const g = newGame(2);
  putPlayer(g, "s0", 0);
  putPlayer(g, "s1", 4);
  // s0 rolls a forced 3 → target idx 3… place s1 at idx 3 instead to force overflow to 4.
  putPlayer(g, "s1", 3);
  const next = rollTurn(g, queueRng([moveFace(3)]));
  assert.equal(next.players.find((p) => p.seatId === "s0")!.position, 4);

  // Entrance markers and deeds do NOT block movement.
  const g2 = newGame(2);
  own(g2, "s1", "lighthouse", 0, false);
  placeMarker(g2, "s1", "lighthouse", 3, 0);
  putPlayer(g2, "s0", 0);
  const next2 = rollTurn(g2, queueRng([moveFace(3)]));
  assert.equal(next2.players.find((p) => p.seatId === "s0")!.position, 3); // marker ignored for occupancy.
});

test("Red bar crossing pays $2,000 from the bank (path crosses between idx 6 and 7)", () => {
  const g = newGame(2);
  putPlayer(g, "s0", 4); // rolls 4 → path [5,6,7,8]: steps 6→7 cross the red bar; lands on buy idx 8.
  const next = rollTurn(g, queueRng([moveFace(4)]));
  const crossings = next.log.filter((e) => e.kind === "crossing");
  assert.equal(crossings.length, 1);
  assert.deepEqual(crossings[0], { kind: "crossing", landmark: "red", seatId: "s0", amount: RED_LINE_PAYMENT });
  assert.equal(next.players.find((p) => p.seatId === "s0")!.money, START_MONEY + RED_LINE_PAYMENT);

  // Landing exactly ON the bar's before-space without stepping past also crosses (6→7 step).
  const g2 = newGame(2);
  putPlayer(g2, "s0", 6); // rolls 1 → lands idx 7 immediately after the bar.
  const next2 = rollTurn(g2, queueRng([moveFace(1)]));
  assert.ok(next2.log.some((e) => e.kind === "crossing" && (e as { landmark?: string }).landmark === "red"));

  // Starting on idx 7 and rolling away never re-crosses backwards.
  const g3 = newGame(2);
  putPlayer(g3, "s0", 8);
  const next3 = rollTurn(g3, queueRng([moveFace(2)]));
  assert.equal(next3.log.filter((e) => e.kind === "crossing").length, 0);
});

test("Payday income stops for 3–4 player starts at two survivors but not for 2-player starts", () => {
  // 4-player start, two alive → income stopped.
  const g = newGame(4);
  g.players.find((p) => p.seatId === "s2")!.eliminated = true;
  g.players.find((p) => p.seatId === "s3")!.eliminated = true;
  assert.equal(bankIncomeActive(g), false);
  putPlayer(g, "s0", 5);
  const next = rollTurn(g, queueRng([moveFace(3)])); // path [6,7,8] crosses red at step 6→7.
  const crossing = next.log.find((e) => e.kind === "crossing");
  assert.ok(crossing && crossing.kind === "crossing");
  assert.equal((crossing as { amount?: number }).amount, undefined); // no payment recorded.
  assert.equal(next.players.find((p) => p.seatId === "s0")!.money, START_MONEY);

  // 2-player start keeps the income for the whole match (both players alive).
  const g2 = newGame(2);
  assert.equal(bankIncomeActive(g2), true);
  putPlayer(g2, "s0", 5);
  const pay = rollTurn(g2, queueRng([moveFace(3)])); // path [6,7,8] crosses red at step 6→7.
  const c = pay.log.find((e) => e.kind === "crossing");
  assert.ok(c && c.kind === "crossing");
  assert.equal((c as { amount?: number }).amount, RED_LINE_PAYMENT);
  assert.equal(pay.players.find((p) => p.seatId === "s0")!.money, START_MONEY + RED_LINE_PAYMENT);

  // A 2-player game where one rival is eliminated still keeps income (startedAtPlayers === 2).
  const g2b = newGame(2);
  g2b.players.find((p) => p.seatId === "s1")!.eliminated = true;
  assert.equal(bankIncomeActive(g2b), true);

  // 3-player start with all three alive → income still active.
  const g3 = newGame(3);
  assert.equal(bankIncomeActive(g3), true);
});