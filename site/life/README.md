# The Game of Life

Unofficial fan adaptation. No affiliation with the original publisher. See the [repository disclaimer](../../DISCLAIMER.md).

Run the [Game Room server](../README.md). Open `/life/` and choose solo for a two-car game or host a table for up to six, with any mix of bots and friends. A guest seat is tied to its browser. Account players can use their games list on another device. A host can hand a missing player's turn to a bot after 90 seconds offline. Idle rooms expire after 30 days.

## Edition and hosting

The edition JSON lives outside the source tree and image. Supply `LIFE_EDITION` or put `life-4560.json` beside the account database. The file is read on startup and the browser receives the rules data at `/life/board`. Do not put photographs or commercial edition data in the public repository. Check `/life/healthz` after a restart. An absent pack disables this game only.

The edition defines a directed graph of road spaces with stable integer IDs, branch destinations, positions, elevations and event types. It also supplies job, salary and asset arrays, the Cottage space and wheel placement. Monetary values are in thousands. Preserve IDs when updating an edition. Saved rooms reference those IDs. Room state is in the account database under `life_rooms` and includes private guest seat tokens. Include that table in protected backups.

The server owns rolls, decks, legal options and turn order. A revision number guards each action. A polling client advances at most one due bot action. Three.js comes from the Game Room image’s existing dependency. No separate service or build is needed.

## Rendering

The client redraws the scenery from the upright board photographs. The road, scenery and miniatures share coordinates. Edit landscape.js for the printed ground, paths and building plots. Its planting checks keep trees off the water, paving and runway. The running and cycling figures in vignettes.js use the same oval dimensions as the printed circuits. Tap the university scene, train, cyclists, church or marathon to replay the local animation. Test these alongside a neighbouring space with motion enabled. Reduced motion keeps the scenes still.

The local scenery clock in scene.js drives the waterways, farms and village independently of the turn. In harvest.js the 72-second cycle takes grain from the western field via lorry, winch and barge to the eastern mill, then delivers bread to the seaside market. Check both transfers at 52–56 and 9–13 seconds and the sales at 33, 40 and 48. The lake traveller follows a separate 47-second timetable. Keep both boarding points aligned with the piers. In water.js a single canvas mask controls the water shader and hides boat parts behind the playable route. Draw every bank at each width before drawing the next layer to leave river mouths open.

The client builds the folding board, timber surface, spinner, cars and buildings in Three.js. The roads in table.js use a shared path for driving, printing and scenery clearance. The three raised crossings fade for the lower route. Keep the bridge and route IDs aligned if changing editions. The bank and player trays in treasury.js use approximate piles until the final standings. Only the owner receives an exact cash balance during play. Career cards are picked by slot. Graduates can draw degree-only jobs and then choose their salary. If fewer than three eligible professions remain, slots can share a career with distinct salary cards. Landmarks and landing effects in landmarks.js are keyed to edition space IDs. At junctions, tap a sign to compare roads before choosing. The printing uses one shared divider for each pair of spaces. Check tight forks and bridges from overhead and at a low angle when editing the route. Preview order is visual, so use the original option keys when sending decisions. Reduced motion skips animated turns. Moving farm scenes use instancing and a lower frame rate when idle. The shared timeline in motion.mjs uses the actual route, including forced stops and extra occupied spaces. Bots leave a reading pause after the landing. Free roam is the default and stays put through spins and changes of driver. Drag to pan and pinch to zoom. Select Angle and drag to orbit and tilt, or use Shift-drag or right-drag. Full board fits the table. Follow car tracks the active player and frames the wheel on local spins. Check that panning during a drive and taking control during a wheel close-up both return to Free roam without snapping.

## Table conventions

- Unseen cards and unclear sections are reconstructed. The printed £30,000 salary has £8,000 tax. Other salary pairs, job colours, a few events and asset prices are interpretations.
- Spin again for a tied start. Share a final tie. Return rejected cards to the foot of the deck. Unowned tax colours do nothing. A missed turn skips the salary.
- Automatically borrow to meet a bill. If all credit is exhausted, pay available cash. Start the Cottage route at zero after retirement. On a cash tie at the bridge favour the crossing player, then seating order.
- At the Mansion with less than the minimum stake, take a free Cottage spin. All amounts are game money only.

Run `node --test site/life.test.mjs` from the repository root. The edition-dependent simulations and HTTP match run when the external file is present.
