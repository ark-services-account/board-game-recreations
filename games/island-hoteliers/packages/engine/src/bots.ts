/**
 * Server-side bot AI. `chooseAction` maps a GameState to one EngineIntent for the given seat and
 * difficulty profile (docs/PROJECT.md "Bot difficulties"). Pure: takes an Rng, returns a decision;
 * the caller applies it through applyIntent / applyAuctionBid.
 *
 * Profiles:
 * - easy    — random legal choices, no reserve discipline.
 * - medium  — greedy value heuristics (buy when affordable, best-ROI builds), modest cash reserve.
 * - hard    — traffic-aware entrance placement, tariff-maximising development, reserves sized for
 *             likely bills, avoids over-committing cash.
 * - extreme — deeper evaluation: auction strategy, targeting rival weaknesses, tight cash control.
 */

import { BUILDING_COUNTS, DEEDS, TRACK, tariffRowFor, type HotelId } from "@island-hoteliers/game-data";
import { pick, type Rng } from "./rng.js";
import {
  legalEntranceSpacesFor,
  legalActions,
  type EngineIntent,
} from "./engine.js";
import type { BotDifficulty, GameState, Intent, PendingDecision } from "./types.js";

const RESERVE = { easy: 0, medium: 800, hard: 1500, extreme: 2200 } as const;

/** Expected-bill estimate used by hard/extreme reserves: mean stay totals across rivals' entrances. */
function expectedBillPressure(state: GameState, seatId: string): number {
  let pressure = 0;
  for (const marker of Object.values(state.entrances)) {
    if (marker.seatId === seatId) continue;
    const plot = state.plots[marker.hotelId];
    const row = tariffRowFor(DEEDS[marker.hotelId], plot.buildings, plot.facility);
    pressure += row.tariffStars * 300; // rough per-marker threat weight.
  }
  return pressure;
}

/** Traffic heuristic: how many rival entrances/developed plots sit near a track index (loop distance). */
function trafficNear(state: GameState, seatId: string, spaceIndex: number): number {
  let score = 0;
  for (const marker of Object.values(state.entrances)) {
    if (marker.seatId === seatId) continue;
    const dist = Math.min(Math.abs(marker.spaceIndex - spaceIndex), 30 - Math.abs(marker.spaceIndex - spaceIndex));
    if (dist <= 6) score += 2;
  }
  for (const pl of alivePlotsForRivals(state, seatId)) {
    for (const space of TRACK) {
      if (!space.frontagePlots.includes(pl.hotelId)) continue;
      const dist = Math.min(Math.abs(space.index - spaceIndex), 30 - Math.abs(space.index - spaceIndex));
      if (dist <= 4 && pl.buildings >= 2) score += 1;
    }
  }
  return score;
}

function alivePlotsForRivals(state: GameState, seatId: string): { hotelId: HotelId; buildings: number }[] {
  return Object.values(state.plots)
    .filter((pl) => pl.ownerSeatId != null && pl.ownerSeatId !== seatId)
    .map((pl) => ({ hotelId: pl.hotelId, buildings: pl.buildings }));
}

/** Mean-nightly value of upgrading `hotelId` by one stage (tariff uplift across all night columns). */
function buildValuePerDollar(state: GameState, hotelId: HotelId): number {
  const plot = state.plots[hotelId];
  const deed = DEEDS[hotelId];
  if (plot.buildings >= BUILDING_COUNTS[hotelId]) return -1; // facility territory handled elsewhere.
  const before = tariffRowFor(deed, plot.buildings, plot.facility);
  const after = tariffRowFor(deed, plot.buildings + 1, plot.facility);
  const uplift = after.stayTotals.reduce((a, b) => a + b, 0) - before.stayTotals.reduce((a, b) => a + b, 0);
  const cost = deed.buildingCostsInOrder[plot.buildings] ?? 1;
  return uplift / Math.max(1, cost);
}

function chooseForPending(state: GameState, seatId: string, difficulty: BotDifficulty, rng: Rng): EngineIntent {
  const pending = state.pending!;
  const money = state.players.find((p) => p.seatId === seatId)!.money;
  const reserve = RESERVE[difficulty];

  switch (pending.kind) {
    case "buy_or_skip": {
      const affordable = pending.options.filter((o) => money - o.price >= (difficulty === "easy" ? 0 : reserve * 0.4));
      if (affordable.length === 0) {
        const bank = pending.options.find(o => o.toBank);
        // Try for a cheaper deed only if we can actually make the opening bid.
        return bank && money >= 100 + reserve * 0.25
          ? { kind: "auction", hotelId: bank.hotelId }
          : { kind: "skip" };
      }
      // Prefer buying land from the bank over repurchase (cheaper, and rivals keep protected plots).
      const bankFirst = [...affordable].sort((a, b) => Number(b.toBank) - Number(a.toBank));
      return difficulty === "easy" ? { kind: "buy", hotelId: pick(rng, affordable).hotelId } : { kind: "buy", hotelId: bankFirst[0].hotelId };
    }
    case "declare_build": {
      // Even a penniless player has a chance of a free hotel on H.
      const choices = pending.eligiblePlots.map(e => ({
        hotelId: e.hotelId,
        affordable: money - e.cost >= reserve * 0.3,
        value: buildValuePerDollar(state, e.hotelId),
      }));
      choices.sort((a, b) => Number(b.affordable) - Number(a.affordable) || b.value - a.value);
      return choices.length ? { kind: "declare_build", plotId: choices[0].hotelId } : { kind: "skip" };
    }
    case "approve_build": {
      const budget = money - reserve * (pending.face === "DOUBLE" ? 0.8 : 0.3);
      const count = pending.costs.filter(cost => cost <= budget).length;
      return count ? { kind: "approve_build", count } : { kind: "skip" };
    }
    case "free_build": {
      const affordable = [...pending.eligiblePlots];
      if (affordable.length === 0) return { kind: "skip" };
      // Prefer completing a hotel (facility grant / star jump), then best value.
      affordable.sort((a, b) => {
        const pa = state.plots[a.hotelId];
        const pb = state.plots[b.hotelId];
        const aComplete = pa.buildings + 1 >= BUILDING_COUNTS[pa.hotelId] ? 1 : 0;
        const bComplete = pb.buildings + 1 >= BUILDING_COUNTS[pb.hotelId] ? 1 : 0;
        if (aComplete !== bComplete) return bComplete - aComplete;
        return buildValuePerDollar(state, b.hotelId) - buildValuePerDollar(state, a.hotelId);
      });
      return { kind: "free_build", plotId: affordable[0].hotelId };
    }
    case "place_entrance": {
      // Free entrance landing: place for the highest-value developed hotel; hard/extreme weight traffic.
      const candidates = pending.hotelIds.filter((h) => legalEntranceSpacesFor(state, h).length > 0);
      if (candidates.length === 0) return { kind: "skip" };
      const scored = candidates.map((h) => ({
        h,
        score: buildValuePerDollar(state, h) + (difficulty === "hard" || difficulty === "extreme" ? trafficNear(state, seatId, legalEntranceSpacesFor(state, h)[0] ?? 0) * 0.2 : 0),
      }));
      scored.sort((a, b) => b.score - a.score);
      const hotelId = scored[0].h;
      if (difficulty === "easy") return { kind: "entrance", hotelId };
      const spaces = legalEntranceSpacesFor(state, hotelId);
      return { kind: "entrance", hotelId, spaceIndex: spaces[Math.floor(rng.next() * Math.min(spaces.length, 3))] };
    }
    case "yellow_entrances": {
      const affordable = pending.offers.filter((o) => money - o.entrancePrice >= (difficulty === "easy" ? 0 : reserve * 0.5));
      if (affordable.length === 0) return { kind: "skip" };
      // Accept offers one at a time (applyIntent keeps the rest queued); pick best value first.
      const scored = affordable.map((o) => ({ o, score: buildValuePerDollar(state, o.hotelId) + tariffRowFor(DEEDS[o.hotelId], state.plots[o.hotelId].buildings, state.plots[o.hotelId].facility).tariffStars }));
      scored.sort((a, b) => b.score - a.score);
      return { kind: "entrance", hotelId: scored[0].o.hotelId };
    }
    case "auction": {
      // Bidding is driven by chooseAuctionAction on the server; reaching here means no bid channel.
      return { kind: "done" };
    }
  }
}

function chooseFreeTurn(state: GameState, seatId: string, difficulty: BotDifficulty): EngineIntent {
  const money = state.players.find((p) => p.seatId === seatId)!.money;
  const reserve = RESERVE[difficulty];
  // A bot can try to fund development once before rolling. A failed sale must
  // not cause a second auction on the same turn, even after everyone passes.
  const last = state.log.at(-1);
  if (last?.kind === "turn_started" && money < reserve / 2) {
    const plots = Object.values(state.plots).filter(p => p.ownerSeatId === seatId);
    const bare = plots.find(p => p.buildings === 0);
    if (bare && plots.length > 1) return { kind: "sell", hotelId: bare.hotelId };
  }
  // Facility purchases: only when comfortably affordable (never drain reserves on hard+).
  for (const pl of Object.values(state.plots)) {
    if (pl.ownerSeatId !== seatId) continue;
    if (pl.buildings < BUILDING_COUNTS[pl.hotelId] || pl.facility) continue;
    const cost = DEEDS[pl.hotelId].facilityCost;
    if (money - cost >= Math.max(reserve, difficulty === "extreme" ? expectedBillPressure(state, seatId) : 0)) {
      return { kind: "facility", hotelId: pl.hotelId };
    }
  }
  return { kind: "done" }; // nothing to decide — the server rolls for this seat.
}

/** Choose this bot's next intent for `seatId`. Never returns an illegal action. */
export function chooseAction(state: GameState, seatId: string, difficulty: BotDifficulty, rng: Rng): EngineIntent {
  const legal = legalActions(state);
  if (legal.length === 0) return { kind: "done" };
  if (difficulty === "easy") return pick(rng, legal.filter(action => action.kind !== "sell"));
  if (!state.pending && !state.auction) {
    return chooseFreeTurn(state, seatId, difficulty);
  }
  if (state.pending && state.auction) {
    // Auction in flight with a pending decision — bidding channel handles it; acknowledge.
    return { kind: "done" };
  }
  return chooseForPending(state, seatId, difficulty, rng);
}

/** Bot auction behaviour: returns `{ amount }` to raise or `{ pass: true }`. Hard/extreme value
 *  developed sites and target weak rivals; medium bids sparingly; easy bids ~half the time. */
export function chooseAuctionAction(
  state: GameState,
  seatId: string,
  difficulty: BotDifficulty,
  rng: Rng,
): { amount?: number; pass?: boolean } {
  const auction = state.auction!;
  const money = state.players.find((p) => p.seatId === seatId)!.money;
  const minBid = auction.highBid + 100;

  // Nobody values a bare deed they cannot develop into income quickly beyond its land price.
  const plot = state.plots[auction.hotelId];
  const deed = DEEDS[auction.hotelId];
  let valuation = deed.land;
  if (plot.buildings > 0) {
    // As-is transfer keeps buildings: value rises with development and tariff stars.
    const row = tariffRowFor(deed, plot.buildings, plot.facility);
    valuation = deed.land + plot.buildings * 900 + row.tariffStars * 400;
  }

  // Rival targeting: a developed rival hotel is worth denying more when it faces the bidder's zone.
  if (difficulty === "extreme") {
    const rivalsBuilt = Object.values(state.plots).filter((p) => p.ownerSeatId != null && p.ownerSeatId !== seatId && p.buildings >= 2).length;
    valuation += rivalsBuilt * 150;
  }

  const aggression = difficulty === "easy" ? 0.5 : difficulty === "medium" ? 0.85 : 1;
  const ceiling = Math.floor(Math.min(money, valuation * aggression));
  if (ceiling < minBid) return { pass: true };
  // Easy bots often just let it go unless cheap.
  if (difficulty === "easy" && rng.next() < 0.4) return { pass: true };
  // Move a fraction of the way towards the valuation in optional auctions.
  // This avoids dozens of tiny raises on high-value completed resorts.
  const step = auction.source === "debt" ? (rng.next() < 0.25 ? 100 : 0)
    : Math.floor((ceiling - minBid) / 300) * 100;
  const amount = Math.min(ceiling, minBid + step);
  return { amount };
}

/** Whether `seatId` should act in the current auction (used by the server bot driver). */
export function isAuctionResponder(state: GameState, seatId: string): boolean {
  if (!state.auction || state.pending?.kind !== "auction") return false;
  if (seatId === state.auction.sellerSeatId) return false;
  const p = state.players.find((x) => x.seatId === seatId);
  if (!p || p.eliminated || seatId === state.auction.highBidderSeatId || p.money < state.auction.highBid + 100) return false;
  return !state.auction.passedSeats.includes(seatId);
}

/** Convenience type guard for pending kinds used across server/bots. */
export function pendingKindOf(pending: PendingDecision | null): PendingDecision["kind"] | null {
  return pending ? pending.kind : null;
}

/** Utility re-export so the server can filter intents without importing engine internals twice. */
export type { Intent, EngineIntent };
