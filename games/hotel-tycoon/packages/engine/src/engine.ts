/**
 * Authoritative, deterministic, pure Hotel Tycoon engine. Every entry point takes a GameState and
 * returns a NEW state (deep clone), so the server can snapshot/broadcast safely. Randomness always
 * flows through caller-supplied Rng instances — never Math.random inside here.
 *
 * The public action union includes the facility intent and both V2 auction choices.
 */

import {
  BUILDING_COUNTS,
  DEEDS,
  PLAYER_COLORS,
  RED_LINE_PAYMENT,
  START_MONEY,
  TRACK,
  tariffRowFor,
  type HotelId,
} from "@hotel-tycoon/game-data";
import { createRng, rollDie, type Rng } from "./rng.js";
import type {
  AuctionState,
  BotDifficulty,
  EntranceMarker,
  GameEvent,
  GamePhase,
  GameState,
  Intent,
  PendingDecision,
  PermitFace,
  PlayerState,
  PlotState,
  Seat,
} from "./types.js";

/* ------------------------------------------------------------------ */
/* Engine-level extensions to the intent contract                     */
/* ------------------------------------------------------------------ */

/** Paid facility purchase: legal on any of your turns once all buildings are complete (R08). */
export interface FacilityIntent {
  kind: "facility";
  hotelId: HotelId;
}

/** Full intent union accepted by `legalActions`/`applyIntent`. Extends types.ts Intent additively. */
export type EngineIntent = Intent | FacilityIntent;

/** Per-turn memo attached to the state object out-of-band (extra property, not part of the frozen
 *  GameState shape) so deferred square actions survive structuredClone-free mutation flows and the
 *  engine stays pure at its API boundary. Created lazily by `memoOf`. */
interface TurnMemo {
  /** True when a printed square action was queued behind an open yellow-crossing decision. */
  deferredSquareAction?: boolean;
  deferredYellow?: boolean;
}

function memoOf(state: GameState): TurnMemo {
  const s = state as GameState & { turnMemo?: TurnMemo };
  if (!s.turnMemo) s.turnMemo = {};
  return s.turnMemo;
}

/* ------------------------------------------------------------------ */
/* Constants derived from game-data                                   */
/* ------------------------------------------------------------------ */

/** Spaces whose striped edge blocks entrance placement (LAYOUT.md / DECISIONS.md #5): idx 1, 6, 7
 *  (outside) and 24, 25, 26 (inside). Index 0 is striped decoratively only and NOT blocked. */
export const STRIPED_BLOCKED_SPACE_INDICES: readonly number[] = Object.freeze(
  TRACK.filter((s) => s.stripedEdge && s.index > 0).map((s) => s.index),
);

/** UK p3 outcomes, with face counts from the collector's box inventory. */
export const PERMIT_DIE_FACES: readonly PermitFace[] = Object.freeze([
  "RED", "GREEN", "GREEN", "H", "DOUBLE", "GREEN",
]);

const TRACK_LEN = TRACK.length; // 30
const AUCTION_INCREMENT = 100;

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

function cloneState(state: GameState): GameState {
  // Events are append-only. Copy their container without recloning the entire history.
  const { log, ...game } = state;
  return { ...structuredClone(game), log: log.slice() };
}

function playerOf(state: GameState, seatId: string): PlayerState {
  const p = state.players.find((x) => x.seatId === seatId);
  if (!p) throw new Error(`unknown seat ${seatId}`);
  return p;
}

export function alivePlayers(state: GameState): PlayerState[] {
  return state.players.filter((p) => !p.eliminated);
}

/** R14 dynamic bank-income check: stops when a game that started with 3–5 players is down to two
 *  survivors. A 2-player-start game keeps the income for the whole match. */
export function bankIncomeActive(state: GameState): boolean {
  if (!state.bankIncomeEnabled) return false;
  const alive = alivePlayers(state).length;
  if (state.startedAtPlayers >= 3 && alive <= 2) return false;
  return true;
}

function emit(state: GameState, event: GameEvent): void {
  state.log.push(event);
}

function ownedPlots(state: GameState, seatId: string): PlotState[] {
  return Object.values(state.plots).filter((pl) => pl.ownerSeatId === seatId);
}

/** A marker occupies a whole road square. A stripe blocks only the edge it borders.
 * The UK p3 diagram explicitly permits a marker on a buying square. */
export function legalEntranceSpacesFor(state: GameState, hotelId: HotelId): number[] {
  return TRACK.filter(space => space.frontagePlots.includes(hotelId) && !state.entrances[space.index])
    .map(space => space.index);
}

function occupiedByOtherPlane(state: GameState, seatId: string, spaceIndex: number): boolean {
  return state.players.some(
    (p) => !p.eliminated && p.seatId !== seatId && p.position === spaceIndex,
  );
}

/* ------------------------------------------------------------------ */
/* Game creation                                                       */
/* ------------------------------------------------------------------ */

/**
 * Create a fresh game. Each player starts with $12,000 (START_MONEY), every airplane on the START
 * apron (position 0). Seat order defines turn order (youngest-player approximation per PROTOCOL.md);
 * seat 0 opens. Bank income is enabled at start; the R14 stop condition is evaluated dynamically.
 * `seed` seeds nothing at setup (setup is deterministic) — callers thread their own Rng into
 * rollTurn/chooseAction — but games created from the same seats are structurally identical.
 */
export function createGame(seats: Seat[], _seed?: number): GameState {
  if (!Array.isArray(seats) || seats.length < 2 || seats.length > PLAYER_COLORS.length) {
    throw new Error("createGame: need 2..5 seats");
  }
  const ids = new Set<string>();
  seats.forEach((s, i) => {
    if (ids.has(s.id)) throw new Error(`createGame: duplicate seat id ${s.id}`);
    ids.add(s.id);
    if (!s.color) s.color = PLAYER_COLORS[i % PLAYER_COLORS.length];
  });

  const plots = {} as Record<HotelId, PlotState>;
  for (const hotelId of Object.keys(DEEDS) as HotelId[]) {
    plots[hotelId] = { hotelId, ownerSeatId: null, buildings: 0, facility: false };
  }

  const players: PlayerState[] = seats.map((s) => ({
    seatId: s.id,
    money: START_MONEY,
    position: 0,
    eliminated: false,
  }));

  return {
    phase: "playing",
    seats: structuredClone(seats),
    players,
    plots,
    entrances: {},
    currentSeatId: seats[0].id,
    extraTurnPending: false,
    bankIncomeEnabled: true,
    pending: null,
    auction: null,
    winnerSeatId: null,
    startedAtPlayers: seats.length,
    log: [],
  };
}

/* ------------------------------------------------------------------ */
/* Debt → forced auctions (R13 / DECISIONS.md #9)                     */
/* ------------------------------------------------------------------ */

/** Open the next forced auction for a negative-cash seat. Mutates in place; caller checks whether
 *  an auction was opened. Auctions run cheapest-land-first; whole deeds only; no reserve. */
function openNextAuction(state: GameState): boolean {
  const debtor = playerOf(state, state.currentSeatId);
  if (debtor.money >= 0 || state.phase === "over") return false;
  const own = ownedPlots(state, debtor.seatId).sort(
    (a, b) => DEEDS[a.hotelId].land - DEEDS[b.hotelId].land,
  );
  // Prefer bare deeds first so developed hotels stay with their income unless unavoidable; but any
  // deed may be sold — UK p4 says "auction one or more whole deeds as necessary".
  const target = own.find((pl) => pl.buildings === 0) ?? own[0];
  if (!target) return false; // no assets left → elimination handled by checkEliminationAndWin.

  openAuction(state, target.hotelId, debtor.seatId, "debt");
  return true;
}

function openAuction(state: GameState, hotelId: HotelId, sellerSeatId: string, source: AuctionState["source"]): void {
  state.auction = {
    source,
    hotelId,
    sellerSeatId,
    highBid: 0,
    highBidderSeatId: null,
    passedSeats: [],
  };
  state.pending = {
    kind: "auction",
    hotelId,
    highBid: 0,
    highBidderSeatId: null,
    mustSellSeatId: sellerSeatId,
  };
  state.phase = "auction";
  emit(state, { kind: "auction_open", source, hotelId, sellerSeatId, minBid: AUCTION_INCREMENT });
  // No solvent bidders means the result can be settled immediately.
  maybeCloseAuction(state);
}

/** Transfer the complete site. Only a failed debt auction forfeits an owned deed. */
function finishAuction(state: GameState): void {
  const auction = state.auction;
  if (!auction) return;
  const plot = state.plots[auction.hotelId];
  const source = auction.source;
  const winnerSeatId = auction.highBidderSeatId;
  const price = auction.highBid;

  if (winnerSeatId != null && price > 0) {
    const buyer = playerOf(state, winnerSeatId);
    buyer.money -= price;
    if (source !== "bank") playerOf(state, auction.sellerSeatId).money += price;
    plot.ownerSeatId = winnerSeatId; // development transfers as-is…
    // …and entrance ownership stays linked to the site after a sale (UK timing example 3):
    for (const key of Object.keys(state.entrances)) {
      const marker = state.entrances[Number(key)];
      if (marker.hotelId === auction.hotelId) marker.seatId = winnerSeatId;
    }
  } else if (source === "debt") {
    plot.ownerSeatId = null;
    plot.buildings = 0;
    plot.facility = false;
    for (const key of Object.keys(state.entrances)) {
      if (state.entrances[Number(key)].hotelId === auction.hotelId) {
        delete state.entrances[Number(key)];
      }
    }
  }

  emit(state, { kind: "auction_result", source, hotelId: auction.hotelId, winnerSeatId, price,
    cleared: source === "debt" && winnerSeatId == null });
  state.auction = null;
  state.pending = null;
  state.phase = "playing";

  if (source === "debt") drainDebtAndFinalize(state);
  if (source === "bank") finishDecisionResolution(state);
  // Voluntary sales return to the seller's pre-roll turn, even if nobody bid.
}

/** Repeatedly auction deeds until solvent/assetless, then run elimination/win and end the turn. */
function drainDebtAndFinalize(state: GameState): void {
  let guard = 0;
  const debtor = playerOf(state, state.currentSeatId);
  while (debtor.money < 0 && guard++ < 32) {
    if (!openNextAuction(state)) break;
    // An auction is open; bidding resumes via applyAuctionBid → finishAuction → here again.
    return;
  }
  checkEliminationAndWin(state);
  if (state.phase === "over") return;
  if (debtor.eliminated) {
    delete memoOf(state).deferredSquareAction;
    delete memoOf(state).deferredYellow;
    endTurnIfNeeded(state);
  } else {
    finishDecisionResolution(state);
  }
}

function checkEliminationAndWin(state: GameState): void {
  for (const p of state.players) {
    if (p.eliminated || p.money > 0) continue;
    if (ownedPlots(state, p.seatId).length === 0) {
      p.eliminated = true; // no money AND no property → out (R14).
      emit(state, { kind: "player_eliminated", seatId: p.seatId });
    }
  }
  const alive = alivePlayers(state);
  if (state.startedAtPlayers > 2 && alive.length <= 2) state.bankIncomeEnabled = false;
  if (alive.length <= 1 && state.phase !== "over") {
    state.phase = "over";
    state.winnerSeatId = alive[0]?.seatId ?? null;
    if (state.winnerSeatId) emit(state, { kind: "game_over", winnerSeatId: state.winnerSeatId });
  }
}

/* ------------------------------------------------------------------ */
/* Turn advance                                                       */
/* ------------------------------------------------------------------ */

function nextNonEliminatedSeat(state: GameState, afterSeatIndex: number): string | null {
  for (let step = 1; step <= state.seats.length; step++) {
    const idx = (afterSeatIndex + step) % state.seats.length;
    const p = playerOf(state, state.seats[idx].id);
    if (!p.eliminated) return state.seats[idx].id;
  }
  return null;
}

/** Called when the turn's actions and any liquidation are done. Moves to the next live seat unless
 *  an extra turn from a movement 6 is pending (R02). */
function endTurnIfNeeded(state: GameState): void {
  checkEliminationAndWin(state);
  if (state.phase === "over") return;
  if (playerOf(state, state.currentSeatId).eliminated) state.extraTurnPending = false;
  if (state.extraTurnPending) {
    state.extraTurnPending = false;
    emit(state, { kind: "turn_started", seatId: state.currentSeatId }); // same player rolls again.
    return;
  }
  const currentIdx = state.seats.findIndex((s) => s.id === state.currentSeatId);
  const nextSeatId = nextNonEliminatedSeat(state, currentIdx);
  if (!nextSeatId || state.seats.length <= 1) return;
  state.currentSeatId = nextSeatId;
  emit(state, { kind: "turn_started", seatId: nextSeatId });
}

/* ------------------------------------------------------------------ */
/* Landing sub-resolutions                                            */
/* ------------------------------------------------------------------ */

/** R03 + DECISIONS #6: rival-entrance stay bill resolved FIRST. Separate d6 for nights; tariff row
 *  from the deed's current buildings/facility; visitor pays the owner stayTotals[nights-1]. Own or
 *  eliminated-owner entrances bill nothing. Neighbouring hotels without an entrance bill nothing —
 *  only markers matter (R03). */
function resolveStayBill(state: GameState, rng: Rng): void {
  const visitor = playerOf(state, state.currentSeatId);
  const marker = state.entrances[visitor.position];
  if (!marker) return;
  if (marker.seatId === visitor.seatId) return;
  const owner = playerOf(state, marker.seatId);
  if (owner.eliminated) return;
  const plot = state.plots[marker.hotelId];
  const deed = DEEDS[marker.hotelId];
  const nights = rollDie(rng);
  emit(state, { kind: "dice_rolled", seatId: visitor.seatId, nights });
  const row = tariffRowFor(deed, plot.buildings, plot.facility);
  const amount = row.stayTotals[Math.min(5, Math.max(0, nights - 1))];
  visitor.money -= amount;
  owner.money += amount;
  emit(state, {
    kind: "stay_bill",
    payerSeatId: visitor.seatId,
    ownerSeatId: marker.seatId,
    hotelId: marker.hotelId,
    nights,
    amount,
  });
}

/** R04 / DECISIONS #8: buy-space options — bank land at DEEDS.land when unowned, and rival bare
 *  plots at the repurchase price (owner must sell). A rival plot with ≥1 building is protected and
 *  offers nothing. Unowned land is also eligible for a V2 auction, even below list price. */
function openBuyOrSkip(state: GameState): void {
  const seatId = state.currentSeatId;
  const spaceIndex = playerOf(state, seatId).position;
  const money = playerOf(state, seatId).money;
  const opts: { hotelId: HotelId; price: number; toBank: boolean }[] = [];
  for (const hotelId of TRACK[spaceIndex].frontagePlots) {
    const plot = state.plots[hotelId];
    const deed = DEEDS[hotelId];
    if (plot.ownerSeatId == null) {
      opts.push({ hotelId, price: deed.land, toBank: true });
    } else if (plot.ownerSeatId != null && plot.ownerSeatId !== seatId && plot.buildings === 0 && money >= deed.repurchase) {
      opts.push({ hotelId, price: deed.repurchase, toBank: false });
    }
  }
  if (opts.length === 0) return; // no affordable/eligible frontage → square action lapses.
  state.pending = { kind: "buy_or_skip", spaceIndex, options: opts };
  state.phase = "awaiting_decision";
}

/** V3 planning is free to attempt even when the next building is unaffordable. */
function openDeclareBuild(state: GameState): void {
  const seatId = state.currentSeatId;
  const eligiblePlots = ownedPlots(state, seatId)
    .filter((pl) => pl.buildings < BUILDING_COUNTS[pl.hotelId])
    .map((pl) => ({
      hotelId: pl.hotelId,
      nextStage: pl.buildings + 1, // printed-order stage number of the NEXT building.
      cost: DEEDS[pl.hotelId].buildingCostsInOrder[pl.buildings],
    }));
  if (eligiblePlots.length === 0) return;
  state.pending = { kind: "declare_build", eligiblePlots };
  state.phase = "awaiting_decision";
}

/** UK p3 grants one building or a completed hotel's facility at no charge. */
function openFreeBuild(state: GameState): void {
  const eligiblePlots = ownedPlots(state, state.currentSeatId)
    .filter(pl => !pl.facility)
    .map(pl => ({
      hotelId: pl.hotelId,
      nextStage: Math.min(pl.buildings + 1, BUILDING_COUNTS[pl.hotelId]),
      cost: 0,
    }));
  if (eligiblePlots.length === 0) return;
  state.pending = { kind: "free_build", eligiblePlots };
  state.phase = "awaiting_decision";
}

/** R11 / DECISIONS #5 free entrance landing: one free marker on any legal vacant space for an
 *  owned developed plot (≥1 building). Striped edges and occupied slots excluded. Hotels may hold
 *  several entrances over the game (box inventory: 30 markers across 8 hotels), so prior markers
 *  do not disqualify a plot here. */
function openFreeEntrance(state: GameState): void {
  const seatId = state.currentSeatId;
  const hotelIds = ownedPlots(state, seatId)
    .filter((pl) => pl.buildings >= 1 && legalEntranceSpacesFor(state, pl.hotelId).length > 0)
    .map((pl) => pl.hotelId);
  if (hotelIds.length === 0) return;
  const legalSpaces = [...new Set(hotelIds.flatMap((h) => legalEntranceSpacesFor(state, h)))].sort(
    (a, b) => a - b,
  );
  if (legalSpaces.length === 0) return; // no vacancy anywhere → the landing grants nothing.
  state.pending = { kind: "place_entrance", hotelIds, paid: false, legalSpaces };
  state.phase = "awaiting_decision";
}

/** R10 / DECISIONS #5 yellow crossing: on passing the line, offer one paid entrance purchase per
 *  owned developed plot (≥1 building) with a legal vacant adjacent space. A hotel may accumulate
 *  entrances across multiple crossings — each pass offers at most one per property (UK p3; the box
 *  inventory holds 30 markers for 8 hotels). Offers lapse when nothing is placeable/affordable. */
function openYellowCrossingOffers(state: GameState): boolean {
  const seatId = state.currentSeatId;
  const money = playerOf(state, seatId).money;
  const offers = [];
  for (const pl of ownedPlots(state, seatId)) {
    if (pl.buildings < 1) continue;
    if (legalEntranceSpacesFor(state, pl.hotelId).length === 0) continue;
    const price = DEEDS[pl.hotelId].entrance;
    if (money >= price) offers.push({ hotelId: pl.hotelId, entrancePrice: price });
  }
  if (offers.length === 0) return false;
  state.pending = { kind: "yellow_entrances", offers };
  state.phase = "awaiting_decision";
  return true;
}

/* ------------------------------------------------------------------ */
/* rollTurn                                                           */
/* ------------------------------------------------------------------ */

/**
 * Roll the movement die for the current seat and resolve the entire landing sequence in UK order:
 * occupied-space overflow → red hangar crossing income → yellow tower crossing (opens entrance
 * purchase offers) → rival-entrance stay bill FIRST → printed square action → debt liquidation →
 * end of turn. A movement 6 grants an extra full turn after resolution (R02). Returns a new state.
 */
export function rollTurn(state: GameState, rng: Rng): GameState {
  const next = cloneState(state);
  if (next.phase === "over") throw new Error("rollTurn: game is over");
  if (next.pending || next.auction) throw new Error("rollTurn: resolve pending decisions first");
  if (next.phase !== "playing" && next.phase !== "awaiting_decision") throw new Error("rollTurn: invalid phase");

  const p = playerOf(next, next.currentSeatId);
  next.extraTurnPending = false; // consumed at the start of each roll unless re-set below.

  const movement = rollDie(rng); // standard d6 (R02).
  emit(next, { kind: "dice_rolled", seatId: p.seatId, movement });

  // Advance along the loop; overflow past planes only (DECISIONS #7 — markers/deeds never block).
  const from = p.position;
  const path: number[] = [];
  let idx = from;
  for (let step = 0; step < movement; step++) {
    idx = (idx + 1) % TRACK_LEN;
    path.push(idx);
  }
  if (occupiedByOtherPlane(next, p.seatId, idx)) {
    let guard = 0;
    while (occupiedByOtherPlane(next, p.seatId, idx) && guard++ <= 2 * TRACK_LEN) {
      idx = (idx + 1) % TRACK_LEN;
      path.push(idx);
    }
  }
  p.position = idx;
  emit(next, { kind: "piece_moved", seatId: p.seatId, path, to: idx });

  // Crossings are bars BETWEEN squares — detect by stepping from `after` onto `before`.
  let crossedRed = false;
  let crossedYellow = false;
  for (let i = 0; i < path.length; i++) {
    const prev = i === 0 ? from : path[i - 1];
    if (prev === 6 && path[i] === 7) crossedRed = true;
    if (prev === 24 && path[i] === 25) crossedYellow = true;
  }

  if (crossedRed) {
    if (bankIncomeActive(next)) {
      p.money += RED_LINE_PAYMENT;
      emit(next, { kind: "crossing", landmark: "red", seatId: p.seatId, amount: RED_LINE_PAYMENT });
    } else {
      emit(next, { kind: "crossing", landmark: "red", seatId: p.seatId }); // income stopped (R14).
    }
  }

  if (crossedYellow) emit(next, { kind: "crossing", landmark: "yellow", seatId: p.seatId });
  next.extraTurnPending = movement === 6;
  // Settle a rival stay before offering discretionary spending. Preserve landing rights
  // if the visitor first has to auction deeds to pay the bill.
  resolveStayBill(next, rng);
  const memo = memoOf(next);
  memo.deferredSquareAction = true;
  memo.deferredYellow = crossedYellow;
  finishDecisionResolution(next);
  return next;
}

/** Open the pending decision for the printed action of the landing square, if any (R04–R11). */
function openSquareActionForLanding(state: GameState): void {
  const position = playerOf(state, state.currentSeatId).position;
  switch (TRACK[position].icon) {
    case "buy":
      openBuyOrSkip(state);
      break;
    case "permit":
      openDeclareBuild(state);
      break;
    case "free_build":
      openFreeBuild(state);
      break;
    case "free_entrance":
      openFreeEntrance(state);
      break;
    default:
      break; // START apron / non-action spaces: nothing further.
  }
}

/* ------------------------------------------------------------------ */
/* Decision resolution (applyIntent + auction bids)                   */
/* ------------------------------------------------------------------ */

function applyBuyOption(state: GameState, hotelId: HotelId): void {
  const pending = state.pending;
  if (!pending || pending.kind !== "buy_or_skip") throw new Error("buy: nothing offered");
  const opt = pending.options.find((o) => o.hotelId === hotelId);
  if (!opt) throw new Error(`buy: ${hotelId} not offered on this space`);
  const p = playerOf(state, state.currentSeatId);
  if (p.money < opt.price) throw new Error("buy: cannot afford");
  p.money -= opt.price;
  if (opt.toBank) emit(state, { kind: "bank_paid", seatId: p.seatId, amount: opt.price });
  const plot = state.plots[hotelId];
  if (opt.toBank) {
    plot.ownerSeatId = p.seatId;
    emit(state, { kind: "land_bought", seatId: p.seatId, hotelId, price: opt.price });
  } else {
    // Compulsory repurchase: paid to the rival owner, who must sell (R04/DEC #8).
    const sellerId = plot.ownerSeatId!;
    plot.ownerSeatId = p.seatId;
    playerOf(state, sellerId).money += opt.price;
    emit(state, { kind: "repurchase", buyerSeatId: p.seatId, sellerSeatId: sellerId, hotelId, price: opt.price });
  }
  state.pending = null;
}

/** Select a single hotel before rolling. A paid permit is only a quote. */
function resolveDeclareBuild(state: GameState, rng: Rng, plotId: HotelId): void {
  const pending = state.pending;
  if (pending?.kind !== "declare_build" || !pending.eligiblePlots.some(e => e.hotelId === plotId)) {
    throw new Error("Choose an unfinished hotel you own");
  }
  const seatId = state.currentSeatId;
  const plot = state.plots[plotId];
  const face = PERMIT_DIE_FACES[Math.min(5, Math.floor(rng.next() * 6))];
  emit(state, { kind: "dice_rolled", seatId, permit: face });
  state.pending = null;
  if (face === "H") {
    while (plot.buildings < BUILDING_COUNTS[plotId]) {
      plot.buildings++;
      emit(state, { kind: "building_added", seatId, hotelId: plotId, stage: plot.buildings, cost: 0, free: true });
    }
  } else if (face === "GREEN" || face === "DOUBLE") {
    let total = 0;
    const multiplier = face === "DOUBLE" ? 2 : 1;
    const costs = DEEDS[plotId].buildingCostsInOrder.slice(plot.buildings).map(price => {
      total += price * multiplier;
      return total;
    });
    state.pending = { kind: "approve_build", plotId, face, costs };
  }
}

function approveBuild(state: GameState, count: number): void {
  const quote = state.pending;
  if (quote?.kind !== "approve_build") throw new Error("Roll for planning permission first");
  if (!Number.isSafeInteger(count) || count < 1 || count > quote.costs.length) {
    throw new Error("Invalid building count");
  }
  const seatId = state.currentSeatId;
  const player = playerOf(state, seatId);
  if (quote.costs[count - 1] > player.money) throw new Error("You cannot afford that many buildings");
  const plot = state.plots[quote.plotId];
  for (let i = 0; i < count; i++) {
    const cost = quote.costs[i] - (quote.costs[i - 1] ?? 0);
    player.money -= cost;
    emit(state, { kind: "bank_paid", seatId, amount: cost });
    plot.buildings++;
    emit(state, { kind: "building_added", seatId, hotelId: quote.plotId, stage: plot.buildings,
      cost, doubled: quote.face === "DOUBLE" });
  }
  state.pending = null;
}

function applyFreeBuildDecision(state: GameState, plotId: HotelId): void {
  const pending = state.pending;
  if (!pending || pending.kind !== "free_build") throw new Error("free_build: not offered");
  const elig = pending.eligiblePlots.find((e) => e.hotelId === plotId);
  if (!elig) throw new Error(`free_build: ${plotId} not eligible`);
  const seatId = state.currentSeatId;
  const plot = state.plots[plotId];
  if (plot.buildings >= BUILDING_COUNTS[plotId]) {
    plot.facility = true;
    emit(state, { kind: "facility_added", seatId, hotelId: plotId, cost: 0 });
  } else {
    plot.buildings++;
    emit(state, { kind: "building_added", seatId, hotelId: plotId, stage: plot.buildings, cost: 0, free: true });
  }
  state.pending = null;
}

function placeEntranceMarker(state: GameState, hotelId: HotelId, spaceIndex: number | undefined, paid: boolean): void {
  const seatId = state.currentSeatId;
  const plot = state.plots[hotelId];
  if (plot.ownerSeatId !== seatId) throw new Error("entrance: plot not owned by the acting seat");
  // Hotels may hold several entrances over the game (box inventory: 30 markers / 8 hotels; UK p3
  // offers one purchase per developed property at each tower crossing). Placement is limited only
  // by space vacancy and striped edges via legalEntranceSpacesFor.
  const legal = legalEntranceSpacesFor(state, hotelId);
  let target = spaceIndex;
  if (target != null && !legal.includes(target)) {
    // Explicit choice must be legal (server/bots validate stripe + vacancy rules up front).
    throw new Error(`entrance: space ${target} is not a legal vacant space for ${hotelId}`);
  }
  if (target == null) {
    if (legal.length === 0) throw new Error(`entrance: no legal vacant space for ${hotelId}`);
    target = legal[0]; // auto-pick (protocol allows omitting spaceIndex).
  }
  const pricePaid = paid ? DEEDS[hotelId].entrance : 0;
  if (pricePaid > 0) {
    const p = playerOf(state, seatId);
    if (p.money < pricePaid) throw new Error("entrance: cannot afford");
    p.money -= pricePaid;
    emit(state, { kind: "bank_paid", seatId, amount: pricePaid });
  }
  // EntranceMarker.paid is the printed price actually paid to the bank (number per types.ts).
  const marker: EntranceMarker = { hotelId, seatId, spaceIndex: target, paid: pricePaid };
  state.entrances[target] = marker; // one slot per space; claiming consumes it for everyone else.
  emit(state, { kind: "entrance_placed", seatId, hotelId, spaceIndex: target, paid: pricePaid });
}

/** Paid facility purchase on your own turn once all buildings are complete (R08). Multiple eligible
 *  facilities across distinct properties may be bought while affordable — legalActions exposes each. */
function applyFacilityPurchase(state: GameState, seatId: string, hotelId: HotelId): void {
  const plot = state.plots[hotelId];
  if (!plot || plot.ownerSeatId !== seatId) throw new Error("facility: plot not owned by seat");
  if (plot.facility) throw new Error("facility: already built");
  if (plot.buildings < BUILDING_COUNTS[hotelId]) throw new Error("facility: buildings incomplete");
  const p = playerOf(state, seatId);
  const cost = DEEDS[hotelId].facilityCost;
  if (p.money < cost) throw new Error("facility: cannot afford");
  p.money -= cost;
  emit(state, { kind: "bank_paid", seatId, amount: cost });
  plot.facility = true;
  emit(state, { kind: "facility_added", seatId, hotelId, cost });
}

/** Resolve `seatId`'s intent against the pending decision. Pure: returns a new state.
 *  `rng` optionally overrides the deterministic permit-die draw (used by tests and seeded server
 *  replays); when omitted the draw is derived from the state hash so replays still match. */
export function applyIntent(state: GameState, seatId: string, intent: EngineIntent, rng?: Rng): GameState {
  const next = cloneState(state);
  if (next.phase === "over") throw new Error("applyIntent: game is over");
  if (seatId !== next.currentSeatId) throw new Error(`applyIntent: not ${seatId}'s turn`);

  // Facility purchases are legal on any free-turn moment of your own turn (R08). They do not end
  // the turn — after spending, the player still rolls or passes via `done`.
  if (intent.kind === "facility") {
    if (next.pending || next.auction) throw new Error("Buy a facility before rolling");
    if (typeof intent.hotelId !== "string") throw new Error("Invalid hotel");
    applyFacilityPurchase(next, seatId, intent.hotelId);
    return next;
  }

  const pending = next.pending;
  switch (intent.kind) {
    case "auction": {
      if (pending?.kind !== "buy_or_skip" ||
          !pending.options.some(o => o.hotelId === intent.hotelId && o.toBank) ||
          next.plots[intent.hotelId].ownerSeatId !== null) {
        throw new Error("Choose an unowned property offered on this space");
      }
      openAuction(next, intent.hotelId, "", "bank");
      return next;
    }
    case "sell": {
      if (next.phase !== "playing" || pending || next.auction) throw new Error("Sell before rolling");
      if (typeof intent.hotelId !== "string" || next.plots[intent.hotelId]?.ownerSeatId !== seatId) {
        throw new Error("You can only sell your own property");
      }
      openAuction(next, intent.hotelId, seatId, "voluntary");
      return next;
    }
    case "done": {
      if (!pending && !next.auction) {
        // No decision pending: acknowledge and hand the turn over (idle-human auto-play path).
        endTurnIfNeeded(next);
        return next;
      }
      throw new Error("applyIntent(done): a decision is pending");
    }
    case "buy": {
      if (!pending || pending.kind !== "buy_or_skip") throw new Error("buy: nothing offered");
      applyBuyOption(next, intent.hotelId);
      break;
    }
    case "skip": {
      if (!pending) throw new Error("skip: nothing to decline");
      switch (pending.kind) {
        case "auction":
          maybeCloseAuction(next); // seller (or any live seat) declining closes when exhausted.
          return next;
        default:
          next.pending = null;
          break;
      }
      break;
    }
    case "declare_build": {
      resolveDeclareBuild(next, rng ?? createTurnRng(next), intent.plotId);
      break;
    }
    case "approve_build": {
      approveBuild(next, intent.count);
      break;
    }
    case "free_build": {
      if (!pending || pending.kind !== "free_build") throw new Error("free_build: not offered");
      applyFreeBuildDecision(next, intent.plotId);
      break;
    }
    case "entrance": {
      if (!pending) throw new Error("entrance: nothing offered");
      if (pending.kind === "place_entrance") {
        if (!pending.hotelIds.includes(intent.hotelId)) throw new Error(`entrance: ${intent.hotelId} not eligible`);
        placeEntranceMarker(next, intent.hotelId, intent.spaceIndex, false);
        next.pending = null;
      } else if (pending.kind === "yellow_entrances") {
        const offer = pending.offers.find((o) => o.hotelId === intent.hotelId);
        if (!offer) throw new Error(`entrance: no yellow-crossing offer for ${intent.hotelId}`);
        placeEntranceMarker(next, intent.hotelId, intent.spaceIndex, true);
        // Partial acceptance stays open until offers run out or the player skips (DEC #5 one-per-plot).
        pending.offers = pending.offers.filter((o) => o.hotelId !== intent.hotelId &&
          o.entrancePrice <= playerOf(next, seatId).money && legalEntranceSpacesFor(next, o.hotelId).length > 0);
        if (pending.offers.length === 0) next.pending = null;
      } else {
        throw new Error("entrance: nothing offered");
      }
      break;
    }
    default: throw new Error("Unknown action");
  }

  finishDecisionResolution(next);
  return next;
}

/** Deterministic RNG for permit draws derived from the live state so applyIntent stays pure and
 *  replays match given identical states. */
function createTurnRng(state: GameState): Rng {
  let h = 2166136261 >>> 0;
  const feed = (n: number): void => {
    const v = Math.trunc(n) >>> 0;
    h = Math.imul(h ^ (v & 0xff), 16777619) >>> 0;
    h = Math.imul(h ^ ((v >>> 8) & 0xff), 16777619) >>> 0;
    h = Math.imul(h ^ ((v >>> 16) & 0xff), 16777619) >>> 0;
    h = Math.imul(h ^ ((v >>> 24) & 0xff), 16777619) >>> 0;
  };
  for (const p of state.players) {
    feed(p.money);
    feed(p.position);
    feed(p.eliminated ? 1 : 0);
    for (let i = 0; i < p.seatId.length; i++) feed(p.seatId.charCodeAt(i));
  }
  for (const pl of Object.values(state.plots)) {
    feed(pl.buildings);
    feed(pl.facility ? 1 : 0);
    feed(pl.ownerSeatId ? pl.ownerSeatId.length : -1);
    for (let i = 0; i < pl.hotelId.length; i++) feed(pl.hotelId.charCodeAt(i));
  }
  for (const key of Object.keys(state.entrances)) {
    const m = state.entrances[Number(key)];
    feed(m.spaceIndex);
    feed(DEEDS[m.hotelId].land);
    for (let i = 0; i < m.seatId.length; i++) feed(m.seatId.charCodeAt(i));
    for (let i = 0; i < m.hotelId.length; i++) feed(m.hotelId.charCodeAt(i));
  }
  return createRng(h >>> 0 || 1);
}

/** After a decision resolves: release any deferred square action, queue further liquidation, or
 *  end the turn — honouring extra turns and keeping multi-decision turns alive until all clear. */
function finishDecisionResolution(state: GameState): void {
  // More decisions still open (partial yellow acceptance etc.) — stay mid-turn.
  if (state.pending || state.auction) return;
  if (state.phase === "awaiting_decision") state.phase = "playing";

  const memo = (state as GameState & { turnMemo?: TurnMemo }).turnMemo;
  if (playerOf(state, state.currentSeatId).money < 0) {
    drainDebtAndFinalize(state);
    return;
  }
  if (memo?.deferredYellow) {
    memo.deferredYellow = false;
    if (openYellowCrossingOffers(state)) return;
  }
  if (memo?.deferredSquareAction && state.phase !== "over") {
    memo.deferredSquareAction = false;
    openSquareActionForLanding(state);
    if (state.pending) return; // the seat keeps deciding this same turn.
  }

  endTurnIfNeeded(state);
}

/* ------------------------------------------------------------------ */
/* Auction bidding                                                    */
/* ------------------------------------------------------------------ */

/** Submit an auction bid or pass. The minimum raise is $100, with no
 *  reserve, seller never bids on their own deed. Bidders act out of seat order in practice (the
 *  simplified sequence is documented as underspecified by the archive), but only live non-seller
 *  seats may respond. Only debt auctions reopen bidding for players who already passed. Closes automatically
 *  once every remaining bidder has passed or cannot afford the increment. */
export function applyAuctionBid(
  state: GameState,
  seatId: string,
  bid: { amount?: number; pass?: boolean },
): GameState {
  const next = cloneState(state);
  if (!next.auction || !next.pending || next.pending.kind !== "auction") {
    throw new Error("applyAuctionBid: no auction in progress");
  }
  if (next.phase === "over") return next;
  const auction = next.auction;
  const p = playerOf(next, seatId);
  if (p.eliminated) return next;

  if (seatId === auction.sellerSeatId) {
    // Seller auto-passes; the auction may close immediately.
    maybeCloseAuction(next);
    return next;
  }
  if (auction.highBidderSeatId === seatId) throw new Error("Already the highest bidder");
  if (auction.passedSeats.includes(seatId)) throw new Error("auction: this round already passed");

  if (bid.pass) {
    auction.passedSeats.push(seatId);
    maybeCloseAuction(next);
    return next;
  }

  const minBid = auction.highBid + AUCTION_INCREMENT;
  const amount = bid.amount ?? minBid;
  if (!Number.isFinite(amount) || Math.floor(amount) !== amount || amount < minBid) {
    throw new Error(`auction: bid must be an integer >= ${minBid}`);
  }
  if (amount > p.money) throw new Error("auction: cannot afford that bid");
  auction.highBid = amount;
  auction.highBidderSeatId = seatId;
  if (auction.source === "debt") auction.passedSeats = [];
  next.pending = { ...next.pending, highBid: amount, highBidderSeatId: seatId };
  maybeCloseAuction(next);
  return next;
}

function canAffordIncrement(state: GameState, seatId: string): boolean {
  const auction = state.auction!;
  return playerOf(state, seatId).money >= auction.highBid + AUCTION_INCREMENT;
}

/** Close the auction when no live non-seller bidder other than the standing high bidder can or
 *  will respond any further (the high bidder holds by definition — nobody outbids themselves). */
function maybeCloseAuction(state: GameState): void {
  if (!state.auction) return;
  for (const seat of state.seats) {
    if (seat.id === state.auction.sellerSeatId) continue;
    if (seat.id === state.auction.highBidderSeatId) continue; // current winner-in-waiting.
    const p = playerOf(state, seat.id);
    if (p.eliminated) continue;
    if (state.auction.passedSeats.includes(seat.id)) continue;
    if (canAffordIncrement(state, seat.id)) return; // still someone who could raise — keep open.
  }
  finishAuction(state);
}

/* ------------------------------------------------------------------ */
/* legalActions                                                       */
/* ------------------------------------------------------------------ */

/** Enumerate every intent the current seat may validly submit right now. Pure function of state. */
export function legalActions(state: GameState): EngineIntent[] {
  const actions: EngineIntent[] = [];
  if (state.phase === "over" || state.phase === "lobby") return actions;
  const pending = state.pending;
  const seatId = state.currentSeatId;
  const money = playerOf(state, seatId).money;

  // A sale and a facility purchase are both optional before rolling.
  if (!pending && !state.auction) for (const pl of ownedPlots(state, seatId)) {
    actions.push({ kind: "sell", hotelId: pl.hotelId });
    if (pl.buildings >= BUILDING_COUNTS[pl.hotelId] && !pl.facility && money >= DEEDS[pl.hotelId].facilityCost) {
      actions.push({ kind: "facility", hotelId: pl.hotelId });
    }
  }

  if (!pending && !state.auction) {
    actions.push({ kind: "done" }); // roll-pass acknowledgement; the client drives `roll` itself.
    return dedupeIntents(actions);
  }
  if (!pending && state.auction) {
    // Auction in flight — bidding is expressed via applyAuctionBid on the server protocol.
    return actions;
  }

  switch (pending!.kind) {
    case "buy_or_skip": {
      for (const opt of pending!.options) {
        if (money >= opt.price) actions.push({ kind: "buy", hotelId: opt.hotelId });
        if (opt.toBank) actions.push({ kind: "auction", hotelId: opt.hotelId });
      }
      actions.push({ kind: "skip" });
      break;
    }
    case "declare_build": {
      for (const elig of pending!.eligiblePlots) {
        actions.push({ kind: "declare_build", plotId: elig.hotelId });
      }
      actions.push({ kind: "skip" });
      break;
    }
    case "approve_build": {
      pending!.costs.forEach((cost, i) => {
        if (money >= cost) actions.push({ kind: "approve_build", count: i + 1 });
      });
      actions.push({ kind: "skip" });
      break;
    }
    case "free_build": {
      for (const elig of pending!.eligiblePlots) {
        if (money >= elig.cost) actions.push({ kind: "free_build", plotId: elig.hotelId });
      }
      actions.push({ kind: "skip" });
      break;
    }
    case "place_entrance": {
      for (const hotelId of pending!.hotelIds) {
        const spaces = legalEntranceSpacesFor(state, hotelId);
        if (spaces.length === 0) continue; // no vacancy → this hotel cannot be served now.
        for (const spaceIndex of spaces) actions.push({ kind: "entrance", hotelId, spaceIndex });
        if (!actions.some((a) => a.kind === "entrance" && a.hotelId === hotelId)) {
          actions.push({ kind: "entrance", hotelId }); // auto-pick fallback.
        }
      }
      actions.push({ kind: "skip" });
      break;
    }
    case "yellow_entrances": {
      for (const offer of pending!.offers) {
        if (money >= offer.entrancePrice && legalEntranceSpacesFor(state, offer.hotelId).length > 0) {
          actions.push({ kind: "entrance", hotelId: offer.hotelId });
        }
      }
      actions.push({ kind: "skip" });
      break;
    }
    case "auction": {
      // Bids/pass go through applyAuctionBid on the wire protocol; no engine intents here.
      break;
    }
  }
  return dedupeIntents(actions);
}

function dedupeIntents(actions: EngineIntent[]): EngineIntent[] {
  const seen = new Set<string>();
  const out: EngineIntent[] = [];
  for (const a of actions) {
    const rec = a as unknown as Record<string, unknown>;
    const key = Object.keys(rec)
      .sort()
      .map((k) => `${k}:${String(rec[k])}`)
      .join("|");
    if (!seen.has(key)) {
      seen.add(key);
      out.push(a);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Utility helpers used by bots and the server                       */
/* ------------------------------------------------------------------ */

export function seatOfPlayer(state: GameState, player: PlayerState): Seat {
  return state.seats.find((s) => s.id === player.seatId)!;
}

export function difficultyOf(seat: Seat): BotDifficulty {
  return seat.difficulty ?? "medium";
}

/** How many next-stage buildings `plot` could afford right now (1..remaining). */
export function affordableBuildCount(plot: PlotState, money: number): number {
  const deed = DEEDS[plot.hotelId];
  let running = 0;
  let count = 0;
  for (let s = plot.buildings; s < BUILDING_COUNTS[plot.hotelId]; s++) {
    if (running + (deed.buildingCostsInOrder[s] ?? 0) > money) break;
    running += deed.buildingCostsInOrder[s] ?? 0;
    count++;
  }
  return count;
}
