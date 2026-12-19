/** Formatting and per-hotel theme helpers shared by the landing page, HUD and deed cards. */

import { DEEDS, type HotelId } from "@island-hoteliers/game-data";
import type { GameEvent } from "@island-hoteliers/engine";
import { HOTEL_INFO } from "./hotelInfo";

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

/** Theme colours used for chips and the deed card overlay. */
export interface HotelTheme {
  bgFrom: string;
  bgTo: string;
  accent: string;
  ink: string;
  chip: string;
}

export const HOTEL_THEMES: Record<HotelId, HotelTheme> = Object.fromEntries(
  HOTEL_IDS_ORDER.map((id) => {
    const { colour, tint } = HOTEL_INFO[id];
    return [id, { bgFrom: "#ffffff", bgTo: tint, accent: colour, ink: "#1d3346", chip: colour }];
  }),
) as Record<HotelId, HotelTheme>;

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
      if (landmark === "red" && !ev.amount) return nameOf(ev.seatId)+" passes the payday gate without income";
      if (landmark === "red") return `${nameOf(ev.seatId)} passes the payday gate — bank pays ${money(ev.amount ?? 2000)}`;
      return `${nameOf(ev.seatId)} passes the signal gate — entrances may be bought`;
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