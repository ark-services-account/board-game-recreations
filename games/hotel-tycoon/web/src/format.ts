/** Formatting + per-hotel visual theme helpers shared by landing, HUD and deed cards. */

import { DEEDS, type HotelId } from "@hotel-tycoon/game-data";
import type { GameEvent } from "@hotel-tycoon/engine";

export function money(amount: number): string {
  return `$${amount.toLocaleString("en-US")}`;
}

export const HOTEL_IDS_ORDER: HotelId[] = [
  "lagoon_huts",
  "mango_grove",
  "ember_lodge",
  "driftwood_inn",
  "lighthouse",
  "harbour_heights",
  "coral_terraces",
  "shell_palace",
];

/** Zone-inspired theme colours (per the board/box art) used for chips and deed cards. */
export interface HotelTheme {
  /** Card background gradient stops (dark luxury friendly). */
  bgFrom: string;
  bgTo: string;
  /** Name plate / accent colour. */
  accent: string;
  /** Primary text on the card face. */
  ink: string;
  chip: string;
}

export const HOTEL_THEMES: Record<HotelId, HotelTheme> = {
  lagoon_huts: { bgFrom: "#dceef8", bgTo: "#9cc3de", accent: "#2b6ea8", ink: "#123c5e", chip: "#7fb2d9" },
  mango_grove: { bgFrom: "#f7ddc4", bgTo: "#e09a63", accent: "#a3272e", ink: "#4a1d10", chip: "#e09a63" },
  ember_lodge: { bgFrom: "#a12323", bgTo: "#5e0f14", accent: "#d9a441", ink: "#ffe9c4", chip: "#c03030" },
  driftwood_inn: { bgFrom: "#cdb58c", bgTo: "#8a744e", accent: "#1f5c33", ink: "#2b2412", chip: "#6d8a4e" },
  lighthouse: { bgFrom: "#a8dcE8", bgTo: "#5aa7c8", accent: "#0e6d8c", ink: "#083a4d", chip: "#5ab7d9" },
  harbour_heights: { bgFrom: "#8fa0b2", bgTo: "#54637a", accent: "#ffd400", ink: "#f4f7fb", chip: "#7c8ea6" },
  coral_terraces: { bgFrom: "#e8b25a", bgTo: "#2f7d3a", accent: "#1c5c2a", ink: "#fff7e0", chip: "#3f8a45" },
  shell_palace: { bgFrom: "#ecc96b", bgTo: "#c99a3a", accent: "#7b4fa0", ink: "#4a3410", chip: "#d9b45a" },
};

export function hotelLabel(hotelId: HotelId): string {
  return DEEDS[hotelId].label;
}

/** Human-readable ticker line for a game event (engine GameEvent shapes). */
export function describeEvent(ev: GameEvent, nameOf: (seatId: string) => string): string | null {
  switch (ev.kind) {
    case "dice_rolled": {
      const bits = [`${nameOf(ev.seatId)} rolls`];
      if (typeof ev.movement === "number") bits.push(`movement ${ev.movement}`);
      if (ev.permit) bits.push(`permit ${ev.permit === "DOUBLE" ? "x2" : ev.permit}`);
      if (typeof ev.nights === "number") bits.push(`${ev.nights} night${ev.nights > 1 ? "s" : ""}`);
      return bits.join(" — ");
    }
    case "piece_moved":
      return `${nameOf(ev.seatId)} moves to space ${ev.to}`;
    case "bank_paid":
      return `${nameOf(ev.seatId)} pays the bank ${money(ev.amount)}`;
    case "stay_bill":
      return `${nameOf(ev.payerSeatId)} pays ${nameOf(ev.ownerSeatId)} ${money(ev.amount)} for a ${ev.nights}-night stay at ${hotelLabel(ev.hotelId)}`;
    case "land_bought":
      return `${nameOf(ev.seatId)} buys ${hotelLabel(ev.hotelId)} for ${money(ev.price)}`;
    case "repurchase":
      return `${nameOf(ev.buyerSeatId)} repurchases ${hotelLabel(ev.hotelId)} from ${nameOf(ev.sellerSeatId)} for ${money(ev.price)}`;
    case "building_added":
      return ev.free
        ? `${nameOf(ev.seatId)} builds free at ${hotelLabel(ev.hotelId)}`
        : `${nameOf(ev.seatId)} builds stage ${ev.stage} at ${hotelLabel(ev.hotelId)}${ev.doubled ? " (double cost)" : ""} — ${money(ev.cost)}`;
    case "facility_added":
      return `${nameOf(ev.seatId)} adds the facility at ${hotelLabel(ev.hotelId)} — ${money(ev.cost)}`;
    case "entrance_placed":
      return `${nameOf(ev.seatId)} places an entrance for ${hotelLabel(ev.hotelId)} at space ${ev.spaceIndex}${ev.paid ? ` (${money(ev.paid)})` : " (free)"}`;
    case "crossing": {
      const landmark = ev.landmark ?? (ev as { kind?: string }).kind;
      if (landmark === "red" && !ev.amount) return nameOf(ev.seatId)+" passes the hangar without income";
      if (landmark === "red") return `${nameOf(ev.seatId)} crosses the red hangar bar — bank pays ${money(ev.amount ?? 2000)}`;
      return `${nameOf(ev.seatId)} passes the yellow tower crossing — entrances may be bought`;
    }
    case "auction_open":
      return `Auction opens for ${hotelLabel(ev.hotelId)} from ${money(ev.minBid)}`;
    case "auction_result":
      return ev.winnerSeatId
        ? `Auction: ${nameOf(ev.winnerSeatId)} wins ${hotelLabel(ev.hotelId)} for ${money(ev.price)}`
        : ev.source === "voluntary" ? hotelLabel(ev.hotelId)+" stays with its owner" : hotelLabel(ev.hotelId)+" stays with the bank";
    case "player_eliminated":
      return `${nameOf(ev.seatId)} is eliminated`;
    case "game_over":
      return `${nameOf(ev.winnerSeatId)} wins the game!`;
    case "turn_started":
      return `${nameOf(ev.seatId)}'s turn`;
    default:
      return null;
  }
}