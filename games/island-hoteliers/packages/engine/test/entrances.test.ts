/** Entrance mechanics: hatched edges, shared slots, signal-gate offers, free placements (DECISIONS #5). */

import test from "node:test";
import assert from "node:assert/strict";
import { DEEDS, START_MONEY } from "@island-hoteliers/game-data";
import { applyIntent, legalEntranceSpacesFor, rollTurn, STRIPED_BLOCKED_SPACE_INDICES } from "../src/index.js";
import { moveFace, newGame, own, putPlayer, queueRng } from "./helpers.js";

test("entrances sit on the space itself, only hatched edges are blocked, slots are shared", () => {
  assert.deepEqual([...STRIPED_BLOCKED_SPACE_INDICES], [1, 6, 7, 24, 25, 26]);
  const g = newGame(2);
  assert.deepEqual(legalEntranceSpacesFor(g, "ember_lodge"), [0,1,2,3,4,5,6]);
  assert.deepEqual(legalEntranceSpacesFor(g, "lighthouse"), [2,3,4,5]);
  g.entrances[4] = { hotelId: "ember_lodge", seatId: "s0", spaceIndex: 4, paid: 0 };
  assert.deepEqual(legalEntranceSpacesFor(g, "lighthouse"), [2,3,5]);
  assert.deepEqual(legalEntranceSpacesFor(g, "ember_lodge"), [0,1,2,3,5,6]);
});

test("explicit illegal entrance index is rejected; omitted index auto-picks a legal space", () => {
  const g2 = newGame(2);
  own(g2, "s0", "shell_palace", 1, false);
  own(g2, "s0", "lighthouse", 1, false);
  putPlayer(g2, "s0", 16); // rolls 1 → idx 17 free_entrance landing.
  g2.currentSeatId = "s0";
  const landed = rollTurn(g2, queueRng([moveFace(1)]));
  assert.equal(landed.pending?.kind, "place_entrance");

  // Explicit hatched index (6) beside the ferry terminal is rejected.
  assert.throws(
    () => applyIntent(landed, "s0", { kind: "entrance", hotelId: "lighthouse", spaceIndex: 6 }),
    /not a legal vacant space/,
  );

  // Omitted index auto-picks the first legal space for the chosen hotel.
  const auto = applyIntent(landed, "s0", { kind: "entrance", hotelId: "shell_palace" });
  const marker = Object.values(auto.entrances)[0];
  assert.ok(marker);
  assert.equal(marker.hotelId, "shell_palace");
  assert.ok([20,21,22,23,24].includes(marker.spaceIndex));
  assert.equal(marker.paid, 0); // free entrance placement costs nothing.
});

test("signal gate opens one paid-entrance offer per developed plot at its entrance price", () => {
  const g = newGame(2);
  own(g, "s0", "lighthouse", 1, false); // developed → offered .
  own(g, "s0", "shell_palace", 2, false); // developed → offered .
  own(g, "s0", "ember_lodge", 0, false); // bare → NOT offered.
  putPlayer(g, "s0", 20); // rolls 5 → path [21..25]; step 24→25 crosses the yellow bar; lands idx 25 permit.
  const rolled = rollTurn(g, queueRng([moveFace(5)]));

  assert.equal(rolled.pending?.kind, "yellow_entrances");
  if (rolled.pending?.kind !== "yellow_entrances") return;
  const offers = rolled.pending.offers;
  assert.deepEqual(
    offers.map((o) => o.hotelId).sort(),
    ["lighthouse", "shell_palace"],
  );
  for (const offer of offers) {
    assert.equal(offer.entrancePrice, DEEDS[offer.hotelId].entrance);
  }
  // The square action on idx 25 is deferred behind the signal-gate decision, not lost.
  const after = applyIntent(rolled, "s0", { kind: "skip" });
  assert.equal(after.pending?.kind, "declare_build");
});

test("accepting a yellow offer pays the entrance price to the bank and places one marker", () => {
  const g = newGame(2);
  own(g, "s0", "shell_palace", 1, false);
  putPlayer(g, "s0", 20);
  const rolled = rollTurn(g, queueRng([moveFace(5)]));
  assert.equal(rolled.pending?.kind, "yellow_entrances");

  const moneyBefore = rolled.players.find((p) => p.seatId === "s0")!.money;
  const after = applyIntent(rolled, "s0", { kind: "entrance", hotelId: "shell_palace" });
  const marker = Object.values(after.entrances)[0];
  assert.ok(marker);
  assert.equal(marker.hotelId, "shell_palace");
  assert.equal(marker.paid, DEEDS.shell_palace.entrance); // entrance price to the bank.
  assert.equal(after.players.find((p) => p.seatId === "s0")!.money, moneyBefore - DEEDS.shell_palace.entrance);
  assert.ok(after.log.some((e) => e.kind === "bank_paid" && (e as { amount: number }).amount === DEEDS.shell_palace.entrance));
  // No further offers → pending cleared; deferred square action may follow but must not re-offer entrance.
  assert.notEqual(after.pending?.kind, "yellow_entrances");
});

test("free-entrance landing places one free marker on a legal space for a developed plot", () => {
  const g = newGame(2);
  own(g, "s0", "driftwood_inn", 1, false);
  putPlayer(g, "s0", 16); // rolls 1 → idx 17 free_entrance.
  const landed = rollTurn(g, queueRng([moveFace(1)]));
  assert.equal(landed.pending?.kind, "place_entrance");
  if (landed.pending?.kind !== "place_entrance") return;
  assert.deepEqual(landed.pending.hotelIds, ["driftwood_inn"]);

  const after = applyIntent(landed, "s0", { kind: "entrance", hotelId: "driftwood_inn", spaceIndex: 28 });
  const marker = after.entrances[28];
  assert.ok(marker);
  assert.equal(marker.paid, 0);
  assert.equal(after.players.find((p) => p.seatId === "s0")!.money, START_MONEY); // free: no payment.
});
test("a hotel can accumulate entrances across multiple signal-gate crossings", () => {
  const g = newGame(2);
  own(g, "s0", "shell_palace", 1, false);
  putPlayer(g, "s0", 20);
  // First crossing pass: roll 5 from idx 20 → crosses yellow at 24→25, offer opens.
  let state = rollTurn(g, queueRng([moveFace(5)]));
  assert.equal(state.pending?.kind, "yellow_entrances");
  state = applyIntent(state, "s0", { kind: "entrance", hotelId: "shell_palace" });
  const first = Object.values(state.entrances).filter((m) => m.hotelId === "shell_palace");
  assert.equal(first.length, 1);

  // Clear the deferred permit decision from the first landing so the turn can end cleanly.
  state = applyIntent(state, "s0", { kind: "skip" });
  // Second crossing pass on the same hotel: it must be offered again despite holding a marker.
  putPlayer(state, "s0", 20);
  state.currentSeatId = "s0";
  const second = rollTurn(state, queueRng([moveFace(5)]));
  assert.equal(second.pending?.kind, "yellow_entrances");
  if (second.pending?.kind !== "yellow_entrances") return;
  assert.deepEqual(second.pending.offers.map((o) => o.hotelId), ["shell_palace"]);
  const after = applyIntent(second, "s0", { kind: "entrance", hotelId: "shell_palace" });
  const markers = Object.values(after.entrances).filter((m) => m.hotelId === "shell_palace");
  assert.equal(markers.length, 2);
  // Each placement occupies a distinct space and each costs the entrance price once more.
  assert.notEqual(markers[0].spaceIndex, markers[1].spaceIndex);
});
