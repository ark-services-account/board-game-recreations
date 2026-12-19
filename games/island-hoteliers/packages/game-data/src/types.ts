/** Identifiers and shapes for the Island Hoteliers data layer. */

export const HOTEL_IDS = [
  "lagoon_huts",
  "mango_grove",
  "ember_lodge",
  "driftwood_inn",
  "lighthouse",
  "harbour_heights",
  "coral_terraces",
  "shell_palace",
] as const;
export type HotelId = (typeof HOTEL_IDS)[number];

/** One stay-tariff row on a deed card (bill side). */
export interface TariffRow {
  buildingsPresent: number;
  facilityPresent: boolean;
  /** Star rating shown for this development stage (rank of its nightly rate). */
  tariffStars: number;
  /** Stay totals for 1..6 nights, in game dollars. */
  stayTotals: [number, number, number, number, number, number];
}

/** A full deed: both faces of a property card. */
export interface Deed {
  id: HotelId;
  label: string;
  /** Land price paid to the bank when buying undeveloped land. */
  land: number;
  /** Compulsory-repurchase price paid to a rival owner of bare land (half the land price). */
  repurchase: number;
  /** Entrance price (signal-gate purchase / paid placement). */
  entrance: number;
  /** Building costs in construction order (increment per stage). */
  buildingCostsInOrder: number[];
  /** Recreational facility cost, bought from the bank after all buildings complete. */
  facilityCost: number;
  tariffRows: TariffRow[];
}

/** Icon on a track space (the landing action it offers). */
export type SpaceIcon =
  | "start" // start harbour and direction arrow
  | "buy" // land purchase opportunity
  | "permit" // planning-permission opportunity
  | "free_build" // free construction landing
  | "free_entrance"; // free entrance landing

export interface TrackSpace {
  /** Loop index 0..29. 0 is the start harbour. */
  index: number;
  icon: SpaceIcon;
  /** Adjacent hotel edges for entrances, and for purchase on buy spaces. */
  frontagePlots: HotelId[];
  /** True when one edge of the space is a blocked (hatched) frontage. */
  stripedEdge: boolean;
  /** Which side of travel the hatching sits on ("inside" | "outside" | ""). */
  stripeSide: "" | "inside" | "outside";
}

/** A gate painted across the track between two spaces. */
export interface Crossing {
  id: "payday_gate" | "signal_gate";
  /** The gate sits between track space `afterIndex` and `beforeIndex`. */
  afterIndex: number;
  beforeIndex: number;
  label: string;
}

export const START_MONEY = 12000;
/** Paid by the bank to a player who passes the payday gate. */
export const RED_LINE_PAYMENT = 2000;

/** Token colours for up to five players. */
export const PLAYER_COLORS = ["#c218a7", "#1d4fd8", "#ffd400", "#2fae41", "#f46b21"];
