import type { GameEvent } from "./types.js";

// Both the client queue and the bot driver use the same clock.
export function beatMs(event: GameEvent) {
  if (event.kind === "dice_rolled") return event.movement ? 1360 : 1870;
  if (event.kind === "piece_moved")
    return Math.min(2350, 980 + 185 * event.path.length);
  return 0;
}
