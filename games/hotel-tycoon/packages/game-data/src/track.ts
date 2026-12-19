const edition = (globalThis as typeof globalThis & {hotelEdition?:{DEEDS:Record<import("./types.js").HotelId,import("./types.js").Deed>,TRACK: import("./types.js").TrackSpace[],CROSSINGS: import("./types.js").Crossing[]}}).hotelEdition;
import type { Crossing, TrackSpace } from "./types.js";

/**
 * The 30-space coastal road, in travel order from the start harbour (0).
 * Hotels inside the loop: Ember Lodge, Mango Grove, Lagoon Huts. Hotels outside:
 * Lighthouse Point, Harbour Heights, Coral Terraces, Seashell Palace, Driftwood Inn.
 * frontagePlots lists the hotel edges a space touches, minus any hatched edge.
 */
export const TRACK: readonly TrackSpace[] = edition?.TRACK ?? [
  { index: 0, icon: "start", frontagePlots: ["ember_lodge"], stripedEdge: true, stripeSide: "outside" },
  { index: 1, icon: "permit", frontagePlots: ["ember_lodge"], stripedEdge: true, stripeSide: "outside" },
  { index: 2, icon: "buy", frontagePlots: ["lighthouse", "ember_lodge"], stripedEdge: false, stripeSide: "" },
  { index: 3, icon: "permit", frontagePlots: ["lighthouse", "ember_lodge"], stripedEdge: false, stripeSide: "" },
  { index: 4, icon: "buy", frontagePlots: ["lighthouse", "ember_lodge"], stripedEdge: false, stripeSide: "" },
  { index: 5, icon: "permit", frontagePlots: ["lighthouse", "ember_lodge"], stripedEdge: false, stripeSide: "" },
  { index: 6, icon: "free_entrance", frontagePlots: ["ember_lodge"], stripedEdge: true, stripeSide: "outside" },
  { index: 7, icon: "buy", frontagePlots: ["mango_grove"], stripedEdge: true, stripeSide: "outside" },
  { index: 8, icon: "buy", frontagePlots: ["harbour_heights", "mango_grove"], stripedEdge: false, stripeSide: "" },
  { index: 9, icon: "free_build", frontagePlots: ["harbour_heights", "lagoon_huts"], stripedEdge: false, stripeSide: "" },
  { index: 10, icon: "buy", frontagePlots: ["harbour_heights", "lagoon_huts"], stripedEdge: false, stripeSide: "" },
  { index: 11, icon: "permit", frontagePlots: ["harbour_heights", "lagoon_huts"], stripedEdge: false, stripeSide: "" },
  { index: 12, icon: "buy", frontagePlots: ["harbour_heights", "lagoon_huts"], stripedEdge: false, stripeSide: "" },
  { index: 13, icon: "permit", frontagePlots: ["harbour_heights", "lagoon_huts"], stripedEdge: false, stripeSide: "" },
  { index: 14, icon: "buy", frontagePlots: ["harbour_heights", "lagoon_huts"], stripedEdge: false, stripeSide: "" },
  { index: 15, icon: "permit", frontagePlots: ["coral_terraces", "lagoon_huts"], stripedEdge: false, stripeSide: "" },
  { index: 16, icon: "buy", frontagePlots: ["coral_terraces", "lagoon_huts"], stripedEdge: false, stripeSide: "" },
  { index: 17, icon: "free_entrance", frontagePlots: ["coral_terraces", "lagoon_huts"], stripedEdge: false, stripeSide: "" },
  { index: 18, icon: "permit", frontagePlots: ["coral_terraces", "lagoon_huts"], stripedEdge: false, stripeSide: "" },
  { index: 19, icon: "buy", frontagePlots: ["coral_terraces", "lagoon_huts"], stripedEdge: false, stripeSide: "" },
  { index: 20, icon: "buy", frontagePlots: ["shell_palace", "mango_grove"], stripedEdge: false, stripeSide: "" },
  { index: 21, icon: "permit", frontagePlots: ["shell_palace", "mango_grove"], stripedEdge: false, stripeSide: "" },
  { index: 22, icon: "buy", frontagePlots: ["shell_palace", "mango_grove"], stripedEdge: false, stripeSide: "" },
  { index: 23, icon: "free_build", frontagePlots: ["shell_palace", "mango_grove"], stripedEdge: false, stripeSide: "" },
  { index: 24, icon: "permit", frontagePlots: ["shell_palace"], stripedEdge: true, stripeSide: "inside" },
  { index: 25, icon: "permit", frontagePlots: ["driftwood_inn"], stripedEdge: true, stripeSide: "inside" },
  { index: 26, icon: "permit", frontagePlots: ["driftwood_inn"], stripedEdge: true, stripeSide: "inside" },
  { index: 27, icon: "buy", frontagePlots: ["driftwood_inn", "mango_grove"], stripedEdge: false, stripeSide: "" },
  { index: 28, icon: "free_entrance", frontagePlots: ["driftwood_inn", "mango_grove"], stripedEdge: false, stripeSide: "" },
  { index: 29, icon: "permit", frontagePlots: ["driftwood_inn", "mango_grove"], stripedEdge: false, stripeSide: "" },
];

export const CROSSINGS: readonly Crossing[] = edition?.CROSSINGS ?? [
  { id: "red_hangar", afterIndex: 6, beforeIndex: 7, label: "Payday gate: $2,000 from the bank" },
  { id: "yellow_tower", afterIndex: 24, beforeIndex: 25, label: "Signal gate: buy an entrance" },
];

/** Which zone of the island each hotel occupies. */
export const PLOT_ZONES: Record<string, { zone: string; note: string }> = {
  lighthouse: { zone: "south_cape", note: "rocky cape outside the south-east bend" },
  ember_lodge: { zone: "ember_hill", note: "volcanic hill inside the east loop" },
  harbour_heights: { zone: "harbour", note: "harbour quay along the west coast" },
  lagoon_huts: { zone: "lagoon", note: "lagoon inside the west loop" },
  mango_grove: { zone: "grove", note: "orchard at the island's heart" },
  shell_palace: { zone: "pearl_bay", note: "pearl-white bay on the north shore" },
  coral_terraces: { zone: "coral_bluff", note: "terraced bluff in the north-west" },
  driftwood_inn: { zone: "pine_point", note: "pine woods in the north-east" },
};

export const LANDMARKS = {
  ferryTerminal: { at: "south coast beside the payday gate", indexNear: 6 },
  signalMast: { at: "inside the north-east bend by the signal gate", indexNear: 25 },
} as const;
