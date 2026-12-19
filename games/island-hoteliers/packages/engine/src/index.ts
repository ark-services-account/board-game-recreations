/** Public API of @island-hoteliers/engine. */

export * from "./types.js";
export { beatMs } from "./pacing.js";
export { createRng, rollDie, pick, pickWeighted, shuffle, type Rng } from "./rng.js";
export {
  createGame,
  rollTurn,
  applyIntent,
  applyAuctionBid,
  legalActions,
  legalEntranceSpacesFor,
  alivePlayers,
  bankIncomeActive,
  seatOfPlayer,
  difficultyOf,
  affordableBuildCount,
  STRIPED_BLOCKED_SPACE_INDICES,
  PERMIT_DIE_FACES,
  type EngineIntent,
  type FacilityIntent,
} from "./engine.js";
export { chooseAction, chooseAuctionAction, isAuctionResponder, pendingKindOf } from "./bots.js";

// game-data passthrough so server/web can import everything from one place if desired.
export {
  DEEDS,
  TRACK,
  CROSSINGS,
  BUILDING_COUNTS,
  PLOT_ZONES,
  LANDMARKS,
  PLAYER_COLORS,
  START_MONEY,
  RED_LINE_PAYMENT,
  tariffRowFor,
  hotelList,
} from "@island-hoteliers/game-data";