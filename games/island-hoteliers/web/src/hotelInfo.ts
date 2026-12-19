/** Per-hotel presentation: colours, facility names and hand-written SVG art. */
import type { HotelId } from "@island-hoteliers/game-data";

export interface HotelInfo {
  /** Strong colour for name plates and chips. */
  colour: string;
  /** Pale tint for card paper. */
  tint: string;
  facility: string;
  tagline: string;
}

export const HOTEL_INFO: Record<HotelId, HotelInfo> = {
  lagoon_huts: { colour: "#0b7ea3", tint: "#dff4f7", facility: "Infinity pool", tagline: "Thatched huts on stilts over the lagoon" },
  mango_grove: { colour: "#e07b14", tint: "#fdf0dc", facility: "Garden pavilion", tagline: "Treehouses in the island orchard" },
  ember_lodge: { colour: "#b8341f", tint: "#f7e4df", facility: "Hot springs", tagline: "Basalt lodges on the warm hillside" },
  driftwood_inn: { colour: "#6b4a2b", tint: "#f1e8dc", facility: "Campfire deck", tagline: "Log cabins under the pines" },
  lighthouse: { colour: "#c0262d", tint: "#fbe3e1", facility: "Fishing pier", tagline: "A keeper's suite at the cape" },
  harbour_heights: { colour: "#2d4d8c", tint: "#e2e9f6", facility: "Marina", tagline: "Glass towers above the quay" },
  coral_terraces: { colour: "#d2556b", tint: "#fbe6e8", facility: "Cliff-top pool", tagline: "Stepped pastel terraces on the bluff" },
  shell_palace: { colour: "#8f5ca8", tint: "#f2e8f6", facility: "Pearl fountain", tagline: "Fluted domes on the pearl-white bay" },
};

const scenes: Record<HotelId, string> = {
  lagoon_huts: `
    <rect y="62" width="160" height="48" fill="#3cc8d6"/>
    <path d="M0 78 Q20 74 40 78 T80 78 T120 78 T160 78" stroke="#bff4f6" stroke-width="2" fill="none"/>
    <g fill="#5b3a22"><rect x="30" y="64" width="3" height="20"/><rect x="58" y="64" width="3" height="20"/><rect x="92" y="60" width="3" height="24"/><rect x="128" y="60" width="3" height="24"/></g>
    <rect x="24" y="60" width="42" height="5" fill="#a7744a"/><rect x="86" y="56" width="50" height="5" fill="#a7744a"/>
    <rect x="32" y="44" width="26" height="16" fill="#f4e3c1"/><path d="M27 45 L45 26 L63 45Z" fill="#d9b45c"/>
    <rect x="95" y="38" width="32" height="18" fill="#f4e3c1"/><path d="M89 39 L111 16 L133 39Z" fill="#d9b45c"/>
    <rect x="106" y="45" width="8" height="11" fill="#7b4a2a"/>`,
  mango_grove: `
    <rect y="74" width="160" height="36" fill="#6fb64a"/>
    <rect x="72" y="46" width="12" height="40" fill="#5b3a22"/>
    <ellipse cx="78" cy="38" rx="48" ry="26" fill="#3f9a3c"/><ellipse cx="104" cy="30" rx="22" ry="14" fill="#5cb846"/><ellipse cx="52" cy="32" rx="20" ry="12" fill="#5cb846"/>
    <rect x="58" y="50" width="40" height="5" fill="#a7744a"/><rect x="64" y="34" width="28" height="17" fill="#f6c26b"/>
    <path d="M60 35 L78 22 L96 35Z" fill="#d8322b"/>
    <g fill="#ffb52e"><circle cx="40" cy="40" r="3"/><circle cx="116" cy="44" r="3"/><circle cx="100" cy="22" r="3"/></g>`,
  ember_lodge: `
    <path d="M0 80 L40 52 L64 60 L100 30 L120 40 L160 66 L160 110 L0 110Z" fill="#4b3b3a"/>
    <path d="M94 34 Q100 20 106 34" stroke="#ff8a1f" stroke-width="4" fill="none"/>
    <rect x="34" y="66" width="62" height="28" fill="#4f4845"/><path d="M28 67 L65 46 L102 67Z" fill="#2f3438"/>
    <g fill="#ffb347"><rect x="42" y="74" width="10" height="9"/><rect x="60" y="74" width="10" height="9"/><rect x="78" y="74" width="10" height="9"/></g>
    <path d="M10 104 Q40 96 60 104 T120 102" stroke="#ff8a1f" stroke-width="3" fill="none"/>`,
  driftwood_inn: `
    <rect y="76" width="160" height="34" fill="#3e7d43"/>
    <g fill="#2c6b35"><path d="M14 80 L26 40 L38 80Z"/><path d="M124 80 L138 34 L152 80Z"/><path d="M106 82 L116 52 L126 82Z"/></g>
    <rect x="46" y="58" width="58" height="30" fill="#a06a3c"/>
    <g stroke="#7c4d28" stroke-width="2"><line x1="46" y1="66" x2="104" y2="66"/><line x1="46" y1="74" x2="104" y2="74"/><line x1="46" y1="82" x2="104" y2="82"/></g>
    <path d="M38 60 L75 24 L112 60Z" fill="#3d6b47"/><rect x="68" y="70" width="12" height="18" fill="#4a2c16"/>
    <rect x="90" y="30" width="7" height="18" fill="#4a4644"/>`,
  lighthouse: `
    <rect y="80" width="160" height="30" fill="#2bb6cf"/>
    <path d="M30 84 Q60 64 110 70 L130 84Z" fill="#9fa6a0"/>
    <path d="M70 72 L76 20 L88 20 L94 72Z" fill="#ffffff"/>
    <path d="M72 58 L92 58 L93 66 L71 66Z M74 36 L90 36 L91 44 L73 44Z" fill="#d8322b"/>
    <rect x="73" y="14" width="18" height="7" fill="#bfefff"/><path d="M71 15 L82 5 L93 15Z" fill="#d8322b"/>
    <circle cx="82" cy="17" r="3" fill="#ffb347"/>
    <rect x="96" y="60" width="20" height="12" fill="#fbf7ef"/><path d="M94 61 L106 53 L118 61Z" fill="#d8322b"/>`,
  harbour_heights: `
    <rect y="86" width="160" height="24" fill="#2b9fc2"/>
    <rect y="80" width="160" height="8" fill="#c7ccd1"/>
    <g fill="#3e8fb8"><rect x="26" y="20" width="26" height="62"/><rect x="62" y="34" width="24" height="48"/><rect x="96" y="44" width="22" height="38"/><rect x="126" y="52" width="20" height="30"/></g>
    <g stroke="#cfeffa" stroke-width="1.4"><line x1="26" y1="34" x2="52" y2="34"/><line x1="26" y1="48" x2="52" y2="48"/><line x1="26" y1="62" x2="52" y2="62"/><line x1="62" y1="48" x2="86" y2="48"/><line x1="62" y1="62" x2="86" y2="62"/><line x1="96" y1="58" x2="118" y2="58"/></g>
    <rect x="22" y="18" width="34" height="3" fill="#ffffff"/><circle cx="39" cy="14" r="4" fill="#2f3438"/>
    <path d="M12 98 L30 98 L26 104 L16 104Z" fill="#ffffff"/>`,
  coral_terraces: `
    <path d="M0 110 L0 64 Q50 54 80 60 T160 58 L160 110Z" fill="#f0a68c"/>
    <rect x="22" y="70" width="116" height="22" fill="#f7b7a3"/><rect x="38" y="50" width="84" height="20" fill="#ffd9b8"/><rect x="56" y="32" width="48" height="18" fill="#f39a8a"/>
    <g fill="#ffffff"><rect x="20" y="68" width="120" height="3"/><rect x="36" y="48" width="88" height="3"/><rect x="54" y="30" width="52" height="3"/></g>
    <g fill="#2f6f8f"><rect x="34" y="76" width="9" height="9"/><rect x="56" y="76" width="9" height="9"/><rect x="96" y="76" width="9" height="9"/><rect x="118" y="76" width="9" height="9"/><rect x="52" y="56" width="9" height="8"/><rect x="100" y="56" width="9" height="8"/><rect x="76" y="37" width="9" height="8"/></g>
    <rect x="66" y="58" width="24" height="6" fill="#2ab7c9"/>`,
  shell_palace: `
    <rect y="78" width="160" height="32" fill="#f6eee2"/>
    <rect x="42" y="64" width="76" height="20" fill="#fff4ef"/>
    <path d="M40 66 Q80 10 120 66Z" fill="#fbe6ea"/>
    <g stroke="#e3b8c4" stroke-width="2" fill="none"><path d="M80 18 L58 64"/><path d="M80 18 L70 64"/><path d="M80 18 L90 64"/><path d="M80 18 L102 64"/></g>
    <path d="M74 22 L80 0 L86 22Z" fill="#fbe6ea"/>
    <g fill="#8f5ca8"><rect x="54" y="70" width="8" height="14" rx="4"/><rect x="76" y="70" width="8" height="14" rx="4"/><rect x="98" y="70" width="8" height="14" rx="4"/></g>
    <circle cx="30" cy="88" r="5" fill="#ffffff"/><circle cx="132" cy="90" r="4" fill="#ffffff"/>`,
};

const cache = new Map<HotelId, string>();
/** A small illustration of the hotel as an SVG data URI. */
export function hotelArt(id: HotelId): string {
  let uri = cache.get(id);
  if (!uri) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 110"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fd3f5"/><stop offset="1" stop-color="#e9f8ff"/></linearGradient></defs><rect width="160" height="110" fill="url(#s)"/>${scenes[id]}</svg>`;
    uri = "data:image/svg+xml," + encodeURIComponent(svg.replace(/\s+/g, " "));
    cache.set(id, uri);
  }
  return uri;
}
