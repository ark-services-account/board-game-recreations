# Project overview

Island Hoteliers is an original digital game in the hotel-building genre. The rules mechanics (movement, permit die, entrances, stays, auctions) follow the familiar pattern of that genre. Everything players see is drawn in code for this project: the board, buildings, landmarks, deeds, banknotes, portraits, icons and landing scene.

## What is procedural

- **Board**: `web/src/three/scene/island.ts` defines the road loop, coast and hotel zones in board units. `boardTexture.ts` paints them onto a 2048 px canvas (sea, beaches, zone ground, road tiles with icons, gates). `living.ts` adds raised tiles, palms, rocks, boats and fish.
- **Hotels and facilities**: `web/src/three/modelkit/buildings.ts` and `facilities.ts` build each style from primitives, with facades from canvas textures.
- **Landmarks**: the ferry terminal and signal mast are modelled in `web/src/three/models.ts`.
- **Deeds and banknotes**: `web/src/three/modelkit/prints.ts` paints both sides of each deed and each note on canvas.
- **Interface art**: portraits (`components/Portrait.tsx`), hotel scenes (`hotelInfo.ts`), the landing scene (`components/IslandBackdrop.tsx`) and the app icon (`web/public/hotel.svg`) are hand-written SVG. `web/scripts/icons.mjs` renders the PNG icons from that SVG.

## Game data

`packages/game-data` holds the track (30 spaces, the icon on each and which hotels each space fronts) and per-hotel parameters: land price, entrance price, building prices, facility price and a nightly rate per development stage. Stay bills, repurchase prices and star ratings are derived from those parameters rather than stored as tables.

## Implementation

The TypeScript workspaces are `packages/game-data`, `packages/engine`, `apps/server` and `web`. The server owns turns, dice and money. React renders decisions, portraits, touch controls and the lobby. Three.js draws the board, models and animated pieces. Bot strategy lives in `packages/engine/src/bots.ts`: Easy chooses at random, Medium weighs value, Hard and Extreme also consider traffic, reserves and auction risk.

## Testing

`npm test` runs the engine suite: complete bot matches, crossings, construction, entrance placement, stays, auctions and elimination. The scripts in `apps/server/scripts` drive real WebSocket sessions against a built server.
