/** Canonical identifiers and shapes for the Hotel Tycoon replica data layer. */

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

/** One printed stay-tariff row on a deed card (bill side). */
export interface TariffRow {
  buildingsPresent: number;
  facilityPresent: boolean;
  /** Stars printed on the tariff face for this development stage. */
  tariffStars: number;
  /** Stay totals for 1..6 nights, in game dollars. */
  stayTotals: [number, number, number, number, number, number];
}

/** A full deed: both faces of the physical property card. */
export interface Deed {
  id: HotelId;
  label: string;
  /** Printed land price paid to the bank when buying undeveloped land. */
  land: number;
  /** Printed compulsory-repurchase price paid to a rival owner of bare land. */
  repurchase: number;
  /** Printed entrance price (yellow-crossing purchase / paid placement). */
  entrance: number;
  /** Building costs in printed order (increment per stage). */
  buildingCostsInOrder: number[];
  /** Recreational facility cost, bought from the bank after all buildings complete. */
  facilityCost: number;
  tariffRows: TariffRow[];
}

/** Icon printed on a track space (the landing action it offers). */
export type SpaceIcon =
  | "start" // START apron + direction arrow (observation R00)
  | "buy" // green vehicle/land pictogram — land purchase opportunity
  | "permit" // orange construction pictogram — planning-permission opportunity
  | "free_build" // tall narrow building pictogram — free construction landing
  | "free_entrance"; // red entry pictogram — free entrance landing

export interface TrackSpace {
  /** Loop index 0..29. 0 is the START apron/arrow area. */
  index: number;
  observationId?: string; // R00..R29 reading aid from the archive
  icon: SpaceIcon;
  /** Human-readable location note from the board observations. */
  locationNote?: string;
  /** Adjacent unstriped hotel edges for entrances, and for purchase on buy spaces. */
  frontagePlots: HotelId[];
  /** True when the space edge shows yellow-black blocked frontage stripes. */
  stripedEdge: boolean;
  /** Which side of travel the stripe sits on ("inside" | "outside" | ""). */
  stripeSide: "" | "inside" | "outside";
}

/** A crossing bar painted across the track between two spaces. */
export interface Crossing {
  id: "red_hangar" | "yellow_tower";
  /** The crossing sits between track space `afterIndex` and `beforeIndex`. */
  afterIndex: number;
  beforeIndex: number;
  label: string;
}

export const START_MONEY = 12000;
export const RED_LINE_PAYMENT = 2000;

/** The four printed token colours plus orange for the fifth player. */
export const PLAYER_COLORS = ["#c218a7", "#1d4fd8", "#ffd400", "#2fae41", "#f46b21"];
