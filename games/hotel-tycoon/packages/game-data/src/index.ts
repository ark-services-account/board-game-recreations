export * from "./types.js";
export * from "./deeds.js";
export * from "./track.js";

import { DEEDS } from "./deeds.js";
import type { Deed, HotelId } from "./types.js";

/** Look up the tariff row for a hotel's current development state. */
export function tariffRowFor(deed: Deed, buildingsPresent: number, facilityPresent: boolean) {
  const rows = deed.tariffRows.filter(
    (r) => r.buildingsPresent === buildingsPresent && r.facilityPresent === facilityPresent,
  );
  if (rows.length === 0) {
    // Facility rows exist only at full development; fall back to highest completed stage.
    const maxB = Math.max(...deed.tariffRows.map((r) => r.buildingsPresent));
    const fallback = deed.tariffRows.filter(
      (r) => r.buildingsPresent === Math.min(buildingsPresent, maxB) && !r.facilityPresent,
    );
    return fallback[fallback.length - 1] ?? deed.tariffRows[0];
  }
  return rows[rows.length - 1];
}

export function hotelList(): HotelId[] {
  return Object.keys(DEEDS) as HotelId[];
}