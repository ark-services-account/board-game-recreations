# Really Nasty Horse Racing Game

A fan-made game for two to six players using the supplied original race design, names, card effects and data. It has no affiliation with any commercial publisher. [Design inventory and decisions](PLAN.md) · [Repository disclaimer](../../DISCLAIMER.md)

## Play

The six-lane course uses the original 18-space pace and forecast rules. Follow the arrows clockwise from the start to the chequered line. Every horse stays in its numbered lane and clears the four hedges automatically. Tap a silk to select or inspect a runner. The places board fills with the first three finishers. Tap it for the full results.

From the repository root, use Node 24.15 or later. This one-line setup works in a POSIX shell or PowerShell 7.

```sh
npm ci --prefix games/risk && npm ci --prefix site && node site/server.mjs
```

Visit [the racecourse](http://localhost:8080/racing/). Start solo practice to try two heats, or create a private room. A friend can follow the invitation link or enter the six-character code. Use separate browser profiles for different seats. When everyone else is ready the host starts. On another device, sign in to the same Game Room account to reclaim a seat. Guests need the same browser storage. A spectator needs only the room code.

Choose a horse from your two private options. Secretly predict any winner, including a filler. Choose a pace every round and optionally tap one card. Swipe a card to see the next. For a rival card, pick an unfinished opponent or drag the 3D card to their horse. **Lock in** commits the choice. Long press a horse for details. Tap the three leaders for the full race order, previous plays and settled heats.

Tap a numbered space to see its occupants and distance to the finish. Rings show where your available paces would take you with your horse bonus and selected card. Pick a pace from the space and confirm with **Lock in**. Hidden rival tactics can still change where you land. The stables show horse details, the grandstand opens results and the stewards explain scoring. Hold a building to view it up close.

Drag the table to pan. Pinch and rotate with two fingers. Slide two fingers vertically to tilt. Shift-drag and the mouse wheel also work. On small screens the camera icon opens more controls. Use the frame icon to reset. Settings offers follow mode, reduced motion, haptics, sound, low graphics and an accessible 2D race with the same decisions. The app uses the existing online service worker. Installation requires a secure context.

## Race operations

- The 35-second deadline applies to pace. Missed choices use Cruise with no card. Horse selection and forecasts require every human, including a returning disconnected player. The room menu lets the host pause, pass control and manage seats in the lobby. A connected player can claim an absent host after 30 seconds. A host who goes away still owns their horse.
- Race decisions share a revision window until the phase changes. The server validates each seat once per choice and records idempotency keys. A tick resolves the deadline even if nobody is connected. After a 1.8-second reveal, the server starts the next round or settles the heat. A reconnect restores the current snapshot. Scoring and animations use server outcomes.
- Game Room serves a same-origin WebSocket at `/racing/ws`. The server keeps a private event stream and current snapshot in `race_events` and `races` in the shared SQLite database. The supplied v1 contract is in `protocol.json`. Timestamps are Unix milliseconds. `runner_1` is the first runner, and compact `target` indices start at zero. Unused cards, forecasts and choices are projected per connection. Forecasts are disclosed in settled rows. Reconnect credentials are issued only to the seat joining the room.
- Results for signed-in multiplayer seats appear in Game Room history. Solo practice is unranked. The process expires rooms with no connections after 30 days without updates. Keep stable IDs and compatible reducers when changing rules. Replay runs only on the server and needs the matching rules version.

## Container and hosting

```sh
docker compose --env-file site/racing/env.example -f site/racing/compose.yaml up --build -d
```

The example uses a reproducible **solo** deal with seed 42. Create a fresh room each time. Private matches always get a random server seed. For hosting, set `PUBLIC_ORIGIN` to the exact HTTPS origin without a trailing slash, drop the practice seed and set a unique `BUILD_ID` per release. Run one Game Room instance. The Compose file binds only the local proxy port. Proxy the entire origin with WebSocket upgrades to port 8080, using the shared service on an existing Game Room deployment. Keep port 8081 private. A loopback invitation works only on that computer.

Check `/racing/healthz`, the release asset paths in `/racing/`, and `docker compose -f site/racing/compose.yaml logs room`. Preserve the named volume. Use the SQLite online backup API or stop the service before copying the complete data directory including WAL files. Store backups privately. To restore, stop the service, retain the current data separately, restore the complete backup to an empty data volume writable by the container's node user, check `PRAGMA integrity_check`, restart and reconnect with the original browser. A database backup contains accounts, sessions and private match state.

## Verification

```sh
node --test site/*.test.mjs games/risk/*.test.mjs
node site/racing/simulate.mjs 500
npx --prefix site playwright install chromium webkit firefox
node --test site/racing/browser.mjs
node --test site/racing/mobile.mjs
```

The full-match browser test uses four independent browser contexts and a spectator. It checks the scores, winners and every heat against an event replay. The mobile suite tests compact layouts, slower asset delivery, touch on 3D pieces, a card play, offline recovery, keyboard actions and 2D mode. The socket suite includes a restartable SQLite backup, 24 additional observers, invalid actions, timing, stale inputs and replayed keys. `node site/racing/cover.mjs` regenerates the catalogue image and install icons with Chromium.

The 500-seed simulation uses four random legal players and four heats per match. Across 2,000 heats it averaged 9.22 rounds. Players chose Hold 21,834 times, Cruise 21,692 and Surge 18,870. The finish order contributed 34,000 points, forecasts 10,035 and tactic bonuses 1,838. Winning seats appeared 138, 112, 124 and 132 times, including shared wins. Random choices do not establish balance or family play time. No balance changes were made.

The miniature meshes, animated joints, scenery, chip and card artwork and sound impulses are generated locally. The title adapts the supplied red lid photograph with drawn paper letters and system serif type. The game serves Barlow Condensed locally. Nunito, the avatar set and Three.js come from the shared site. No external image pack is needed.
