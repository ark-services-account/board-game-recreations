import type {HotelId} from "@hotel-tycoon/game-data";
/** Printed cost-side star counts per building increment (docs/source-deeds.json). */
export const COST_ROW_STARS: Record<HotelId, number[]> = {
  lagoon_huts: [1, 1, 2, 3],
  mango_grove: [1, 2, 2, 2, 3],
  ember_lodge: [1, 1, 2],
  driftwood_inn: [1, 1, 2],
  lighthouse: [1],
  harbour_heights: [1, 2, 3, 4],
  coral_terraces: [1, 2, 3, 3, 4],
  shell_palace: [1, 1, 2],
};

/** Printed star count next to the facility row. */
export const FACILITY_ROW_STARS: Record<HotelId, number> = {
  lagoon_huts: 4,
  mango_grove: 4,
  ember_lodge: 3,
  driftwood_inn: 3,
  lighthouse: 1,
  harbour_heights: 5,
  coral_terraces: 5,
  shell_palace: 3,
};
