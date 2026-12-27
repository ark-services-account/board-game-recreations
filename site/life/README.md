# The Game of Life

Unofficial fan adaptation. No affiliation with the original publisher. See the [repository disclaimer](../../DISCLAIMER.md).

Run the [Game Room server](../README.md). Open `/life/` and choose solo for a two-car game or host a table for up to six, with any mix of bots and friends. A guest seat is tied to its browser. Account players can use their games list on another device. A host can hand a missing player's turn to a bot after 90 seconds offline. Idle rooms expire after 30 days.

## Edition and hosting

The edition JSON lives outside the source tree and image. Supply `LIFE_EDITION` or put `life-4560.json` beside the account database. The file is read on startup and the browser receives the rules data at `/life/board`. Do not put photographs or commercial edition data in the public repository. Check `/life/healthz` after a restart. An absent pack disables this game only.

The edition defines a directed graph of road spaces with stable integer IDs, branch destinations, positions, elevations and event types. It also supplies job, salary and asset arrays, the Cottage space and wheel placement. Monetary values are in thousands. Preserve IDs when updating an edition. Saved rooms reference those IDs. Room state is in the account database under `life_rooms` and includes private guest seat tokens. Include that table in protected backups.

The server owns rolls, decks, legal options and turn order. A revision number guards each action. A polling client advances at most one due bot action. Three.js comes from the Game Room image’s existing dependency. No separate service or build is needed.

## Rendering

The client prints the edition road over an original AI-generated countryside illustration. It builds the folding board, timber surface, spinner, cars and buildings in Three.js. The roads in table.js use a shared path for driving, printing and scenery clearance. The three raised crossings fade for the lower route. Keep the bridge and route IDs aligned if changing editions. The bank and player trays in treasury.js use approximate piles until the final standings. Only the owner receives an exact cash balance during play. Career cards are picked by slot. Graduates can draw degree-only jobs and then choose their salary. If fewer than three eligible professions remain, slots can share a career with distinct salary cards. Landmarks and landing effects in landmarks.js are keyed to edition space IDs. The close-up folds away in Board view or when panning. Tap the signs in Follow car to compare roads before choosing. Preview order is visual, so use the original option keys when sending decisions. Reduced motion skips animated turns. Moving farm scenes use instancing and a lower frame rate when idle. The shared timeline in motion.mjs uses the actual route, including forced stops and extra occupied spaces. Bots leave a reading pause after the landing. Drag to pan, pinch to zoom, use Tilt to change the elevation and Follow car to reset the view.

## Table conventions

- Unseen cards and unclear sections are reconstructed. The printed £30,000 salary has £8,000 tax. Other salary pairs, job colours, a few events and asset prices are interpretations.
- Spin again for a tied start. Share a final tie. Return rejected cards to the foot of the deck. Unowned tax colours do nothing. A missed turn skips the salary.
- Automatically borrow to meet a bill. If all credit is exhausted, pay available cash. Start the Cottage route at zero after retirement. On a cash tie at the bridge favour the crossing player, then seating order.
- At the Mansion with less than the minimum stake, take a free Cottage spin. All amounts are game money only.

Run `node --test site/life.test.mjs` from the repository root. The edition-dependent simulations and HTTP match run when the external file is present.
