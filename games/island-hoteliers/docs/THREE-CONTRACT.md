# 3D module contract (web/src/three)

All modules are TypeScript ESM importing `three` and `@island-hoteliers/game-data`. The board lies in the XZ plane with +Y up. It is 30 x 30 world units centred on the origin. Positions come from `scene/island.ts` (see LAYOUT.md).

## models.ts: pure builders

```ts
export function createHotelModel(hotelId: HotelId, buildings: number, facility: boolean): THREE.Group
export function createLandmark(kind: "signal_mast" | "ferry_terminal"): THREE.Group
export function createAirplane(colorHex: string): THREE.Group          // player token, about 1.2 units long
export function createEntranceMarker(hotelLabelColorHint?: string): THREE.Group
export function createMovementDie(): THREE.Mesh
export function createPermitDie(): THREE.Mesh                          // faces: H, red, three green, 2
export function createDeedCardFace(hotelId: HotelId, side: "cost" | "tariff"): THREE.Mesh
export function createBanknoteStack(amountDenominations?: number[]): THREE.Group
```

Builders are deterministic and cheap (roughly 5k triangles or fewer), grouped under a named root with `userData.hotelId` so the scene can swap stages as buildings go up. Hotel styles live in `modelkit/buildings.ts`, facilities in `modelkit/facilities.ts`, and deed and banknote faces in `modelkit/prints.ts`.

## boardScene.ts: scene controller

```ts
export interface SceneCallbacks {
  onSpaceClick?(index: number): void;
  onDeedClick?(hotelId: HotelId): void;
}
export interface GameSceneHandle {
  applyState(state: GameState): void;    // plots, entrances, planes, ownership, turn highlight
  playEvents(events: GameEvent[]): void; // dice, movement, bill floaters
  dispose(): void;
}
export function createGameScene(container: HTMLElement, cb: SceneCallbacks): GameSceneHandle
```

The scene builds the table and lighting, the painted board (`scene/boardTexture.ts`), raised road tiles and scenery (`scene/living.ts`), hotel name plates as camera-facing sprites, ownership outlines (`scene/parcels.ts`), staged hotel models on their pads, the two landmarks, the player planes, the dice and the paper trays of deeds and cash.

## Integration notes

- `web/src/net.ts` exposes `connectGame()` per PROTOCOL.md. Routes: `/` landing, `/lobby?code=`, `/game`. The game page mounts a div, calls `createGameScene` and feeds `game_state` and `events` into the handle. HUD overlays read GameState directly.
- Keep all three.js imports inside `web/src/three/**` so the landing page stays light.
