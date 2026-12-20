/** Shared state contract for the Hotel Tycoon engine (authoritative on the server). */

import { DEEDS, type Deed, type HotelId } from "@hotel-tycoon/game-data";

export type BotDifficulty = "easy" | "medium" | "hard" | "extreme";

export interface Seat {
  id: string;
  name: string;
  kind: "human" | "bot";
  difficulty?: BotDifficulty;
  avatar?: number;
  portrait?: string;
  /** Hex color from PLAYER_COLORS. */
  color: string;
}

/** A placed entrance marker on a track space, belonging to one hotel plot. */
export interface EntranceMarker {
  hotelId: HotelId;
  seatId: string;
  /** Track space index the marker stands on (one marker per space, shared slots). */
  spaceIndex: number;
  paid: number;
}

export interface PlotState {
  hotelId: HotelId;
  ownerSeatId: string | null;
  buildings: number;
  facility: boolean;
}

export type PermitFace = "RED" | "GREEN" | "H" | "DOUBLE" | "BLANK";

export interface PlayerState {
  seatId: string;
  money: number;
  position: number; // track index; starts at 0 (START)
  eliminated: boolean;
}

export type PendingDecision =
  | { kind: "buy_or_skip"; spaceIndex: number; options: { hotelId: HotelId; price: number; toBank: boolean }[] }
  | { kind: "declare_build"; eligiblePlots: { hotelId: HotelId; nextStage: number; cost: number }[] }
  /** costs[i] is the final price for the next i + 1 buildings on the chosen plot. */
  | { kind: "approve_build"; plotId: HotelId; face: "GREEN" | "DOUBLE"; costs: number[] }
  | { kind: "free_build"; eligiblePlots: { hotelId: HotelId; nextStage: number; cost: number }[] }
  | { kind: "place_entrance"; hotelIds: HotelId[]; paid: boolean; legalSpaces: number[] }
  | { kind: "yellow_entrances"; offers: { hotelId: HotelId; entrancePrice: number }[] }
  | { kind: "auction"; hotelId: HotelId; highBid: number; highBidderSeatId: string | null; mustSellSeatId: string };

export type AuctionSource = "bank" | "voluntary" | "debt";

export interface AuctionState {
  source: AuctionSource;
  hotelId: HotelId;
  /** Empty for bank auctions, where every player can bid. */
  sellerSeatId: string;
  highBid: number;
  highBidderSeatId: string | null;
  passedSeats: string[];
}

export type GamePhase = "lobby" | "playing" | "awaiting_decision" | "auction" | "over";

export interface GameState {
  phase: GamePhase;
  seats: Seat[];
  players: PlayerState[];
  plots: Record<HotelId, PlotState>;
  /** spaceIndex -> marker (shared slot across hotels). */
  entrances: Record<number, EntranceMarker>;
  currentSeatId: string;
  /** true while an extra turn from a movement 6 is pending. */
  extraTurnPending: boolean;
  bankIncomeEnabled: boolean;
  pending: PendingDecision | null;
  auction: AuctionState | null;
  winnerSeatId: string | null;
  startedAtPlayers: number;
  log: GameEvent[];
}

export type GameEvent =
  | { kind: "dice_rolled"; seatId: string; movement?: number; permit?: PermitFace; nights?: number }
  | { kind: "piece_moved"; seatId: string; path: number[]; to: number }
  | { kind: "bank_paid"; seatId: string; amount: number }
  | { kind: "stay_bill"; payerSeatId: string; ownerSeatId: string; hotelId: HotelId; nights: number; amount: number }
  | { kind: "land_bought"; seatId: string; hotelId: HotelId; price: number }
  | { kind: "repurchase"; buyerSeatId: string; sellerSeatId: string; hotelId: HotelId; price: number }
  | { kind: "building_added"; seatId: string; hotelId: HotelId; stage: number; cost: number; doubled?: boolean; free?: boolean }
  | { kind: "facility_added"; seatId: string; hotelId: HotelId; cost: number }
  | { kind: "entrance_placed"; seatId: string; hotelId: HotelId; spaceIndex: number; paid: number }
  | { kind: "crossing"; landmark: "red" | "yellow"; seatId: string; amount?: number }
  | { kind: "auction_open"; source: AuctionSource; hotelId: HotelId; sellerSeatId: string; minBid: number }
  | { kind: "auction_result"; source: AuctionSource; hotelId: HotelId; winnerSeatId: string | null; price: number; cleared: boolean }
  | { kind: "player_eliminated"; seatId: string }
  | { kind: "game_over"; winnerSeatId: string }
  | { kind: "turn_started"; seatId: string };

export type Intent =
  | { kind: "buy"; hotelId: HotelId }
  | { kind: "auction"; hotelId: HotelId }
  | { kind: "sell"; hotelId: HotelId }
  | { kind: "skip" }
  | { kind: "declare_build"; plotId: HotelId }
  | { kind: "approve_build"; count: number }
  | { kind: "free_build"; plotId: HotelId }
  | { kind: "entrance"; hotelId: HotelId; spaceIndex?: number }
  | { kind: "done" };

export function deedOf(hotelId: HotelId): Deed {
  return DEEDS[hotelId];
}
