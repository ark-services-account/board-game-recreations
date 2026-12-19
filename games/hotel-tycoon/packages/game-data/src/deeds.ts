const edition = (globalThis as typeof globalThis & {hotelEdition?:{DEEDS:Record<import("./types.js").HotelId,import("./types.js").Deed>,TRACK: import("./types.js").TrackSpace[],CROSSINGS: import("./types.js").Crossing[]}}).hotelEdition;
import type { Deed, HotelId, TariffRow } from "./types.js";

/**
 * Island Hoteliers hotel parameters. Each hotel is described by plain rule
 * parameters: land price, entrance price, building costs, facility cost and a
 * nightly rate for each development stage. The stay table on a deed is derived
 * from those: a stay costs nightly rate x nights (1..6). Repurchase of bare land
 * is half the land price. Star ratings rank the nightly rates (capped at five).
 */
interface HotelSpec {
  label: string;
  land: number;
  entrance: number;
  buildings: number[];
  facility: number;
  /** Nightly rate with 1..n buildings, then the rate with every building plus the facility. */
  nightly: number[];
}

const SPECS: Record<HotelId, HotelSpec> = {
  lagoon_huts: { label: "Lagoon Huts", land: 2400, entrance: 200, buildings: [3400, 2500, 1900, 1900], facility: 2800, nightly: [150, 250, 350, 450, 650] },
  mango_grove: { label: "Mango Grove", land: 2600, entrance: 200, buildings: [3200, 2300, 1700, 1700, 1700], facility: 3800, nightly: [150, 250, 300, 350, 450, 750] },
  ember_lodge: { label: "Ember Lodge", land: 1100, entrance: 100, buildings: [2100, 1500, 1300], facility: 600, nightly: [100, 150, 200, 400] },
  driftwood_inn: { label: "Driftwood Inn", land: 1800, entrance: 150, buildings: [2500, 1300, 1300], facility: 1800, nightly: [100, 150, 250, 450] },
  lighthouse: { label: "Lighthouse Point", land: 600, entrance: 100, buildings: [1700], facility: 300, nightly: [350, 600] },
  harbour_heights: { label: "Harbour Heights", land: 2800, entrance: 250, buildings: [3800, 2700, 1900, 1900], facility: 3200, nightly: [200, 400, 550, 750, 1050] },
  coral_terraces: { label: "Coral Terraces", land: 2500, entrance: 250, buildings: [3500, 2400, 2400, 1800, 1800], facility: 2600, nightly: [200, 300, 400, 500, 650, 950] },
  shell_palace: { label: "Seashell Palace", land: 1400, entrance: 100, buildings: [2300, 1100, 600], facility: 1100, nightly: [100, 150, 200, 400] },
};

function deedFrom(id: HotelId, spec: HotelSpec): Deed {
  const ranks = [...new Set(spec.nightly)].sort((a, b) => a - b);
  const n = spec.buildings.length;
  const tariffRows: TariffRow[] = spec.nightly.map((rate, i) => ({
    buildingsPresent: Math.min(i + 1, n),
    facilityPresent: i === n,
    tariffStars: Math.min(5, ranks.indexOf(rate) + 1),
    stayTotals: [1, 2, 3, 4, 5, 6].map((nights) => rate * nights) as TariffRow["stayTotals"],
  }));
  return {
    id,
    label: spec.label,
    land: spec.land,
    repurchase: spec.land / 2,
    entrance: spec.entrance,
    buildingCostsInOrder: [...spec.buildings],
    facilityCost: spec.facility,
    tariffRows,
  };
}

export const DEEDS: Record<HotelId, Deed> = edition?.DEEDS ?? Object.fromEntries(
  (Object.keys(SPECS) as HotelId[]).map((id) => [id, deedFrom(id, SPECS[id])]),
) as Record<HotelId, Deed>;

/** Buildings per hotel at full development (28 in total). */
export const BUILDING_COUNTS: Record<HotelId, number> = Object.fromEntries(
  (Object.keys(SPECS) as HotelId[]).map((id) => [id, SPECS[id].buildings.length]),
) as Record<HotelId, number>;
