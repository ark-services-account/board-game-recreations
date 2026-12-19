/** Shared fixtures for engine tests. Not a *.test.ts file — imported by the suites below. */

import { PLAYER_COLORS, type HotelId } from "@island-hoteliers/game-data";
import { createGame, legalActions, type Rng } from "../src/index.js";
import type { GameState, Seat } from "../src/types.js";

export function makeSeats(n: number): Seat[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `s${i}`,
    name: `Player ${i + 1}`,
    kind: "human" as const,
    color: PLAYER_COLORS[i % PLAYER_COLORS.length],
  }));
}

export function newGame(n = 2): GameState {
  return createGame(makeSeats(n), 42);
}

/** Fixed RNG producing the given [0,1) floats in order; extra draws reuse the last value. */
export function queueRng(values: number[]): Rng {
  let i = 0;
  return {
    next(): number {
      const v = values[Math.min(i, values.length - 1)] ?? 0.5;
      i += 1;
      return v;
    },
  };
}

/** Float that forces a d6 movement face f (1..6) through rollDie's floor mapping. */
export function moveFace(f: number): number {
  return (f - 1 + 0.5) / 6;
}

/** Float that forces permit-die index k (0-based into PERMIT_DIE_FACES). */
export function permitFace(k: number): number {
  return (k + 0.5) / 6;
}

/** Force a nights draw of n on the stay die. */
export function nightsFace(n: number): number {
  return (n - 1 + 0.5) / 6;
}

export function putPlayer(g: GameState, seatId: string, position: number, money?: number): void {
  const p = g.players.find((x) => x.seatId === seatId)!;
  p.position = position;
  if (money !== undefined) p.money = money;
}

export function own(g: GameState, seatId: string, hotelId: HotelId, buildings = 0, facility = false): void {
  g.plots[hotelId] = { hotelId, ownerSeatId: seatId, buildings, facility };
}

export function placeMarker(g: GameState, seatId: string, hotelId: HotelId, spaceIndex: number, paid = 0): void {
  g.entrances[spaceIndex] = { hotelId, seatId, spaceIndex, paid };
}

/** Collect legal actions as strings for concise assertions. */
export function legalStrings(g: GameState): string[] {
  return legalActions(g).map((a) => JSON.stringify(a));
}