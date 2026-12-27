# Destination London

An independent eight-round taxi game for two to six drivers. The title follows the project brief. Rules and content come from the supplied original design. No affiliation with a commercial publisher is implied. The reference materials do not establish rights to the title. See the [project disclaimer](../../DISCLAIMER.md) before distribution.

## Play locally

Use Node 24.15 or later. From the repository root run

```sh
npm ci --prefix games/risk
npm ci --prefix site
node site/server.mjs
```

Open [Destination London](http://localhost:8080/destination-london/). Pick **Play solo** for a two-driver match against the computer, or **Create room** to invite people and optionally add bots. Joining guests can tap the portrait to cycle through characters. Choose a different cab in the lobby if the requested paint was already taken. Non-host drivers tap **Ready**. Share a link or six-character code. Spectators use **Join room → Watch as spectator**.

A localhost invitation only works on the same computer. For remote play, all participants must use the same reachable site origin with WebSocket upgrades enabled. On a home network open the host's LAN address before copying an invitation. HTTPS enables installation, the system share sheet and clipboard access where supported.

## At the table

- Select a job to read both stops and swipe between offers. Reserving a job replaces it immediately when a card remains. Pass if you prefer to move without one. Initiative rotates each round.
- New rooms use the street board. Tap the city card for the round’s rule. The highlighted route leads to your pickup or, with a passenger, to your destination. Tap a stop or a building to plan a different route before rolling. Dragging the taxi to a stop previews the choice. The Route button lists alternatives and their costs.
- Tap the physical die or Roll die. A server roll gives one to six pips and the taxi follows the cheapest route through the chosen stop. Each step costs one pip, with a possible extra pip to enter a busy stop or begin crossing a bridge. A short roll leaves your taxi on its last affordable square. Pickups are automatic, including when starting on a pickup. The cab uses remaining pips to continue towards the passenger or destination. A delivery or reaching a chosen stop without a job ends movement. If you pass dispatch, the initial route is to the nearest other stop.
- Tap the held card to see your passenger and destination, or the score to reopen completed fares. Saved rooms created before the street release keep their original four-action turns.
- Hold a cab or stop to inspect it. Drag free space to pan, pinch to zoom and twist to turn. Two fingers moving vertically tilt the view. Right-drag or Shift-drag to orbit on desktop. The focus tool resets your view. Manual changes suspend automatic tracking until reset.
- The chevron collapses the turn controls. Select your points for your own job and the round counter for standings. All moves have buttons. The 2D map in Settings supports Tab and Enter. Motion, automatic framing, sound and vibration are optional. Vibration depends on device support.
- The score is job credits plus any city bonuses, plus three points per completed job. A tie goes to the driver with more completed jobs, then to shared victory. There is no payment for unfinished jobs.
- **Save and leave** exits this browser. Pause the table first to stop play for everyone. A disconnected host can be replaced by a connected driver after 15 seconds. The host may skip an offline driver's current turn after one minute of inactivity. A driver who stays connected has no time limit. With no humans connected the server suspends progression.

## Architecture and persistence

The existing Game Room Node process serves the game under `/destination-london/`. It supplies shared portraits, sign-in, invitations, history, versioned static modules and Three.js. The original reference pack has no dice or travel squares. This project’s street variant adds both, with 20 numbered stops and 77 road squares in streets.mjs. The browser never chooses a die face, a deck order, awards points or writes game state. `game.mjs` owns deterministic transitions. `rooms.mjs` handles WebSocket connections, rate limits, snapshots, action IDs and room revisions. A private random seed feeds separate job and condition shuffles. Only test fixtures inject a fixed seed.

The browser stores a random opaque return token for each guest seat. The server stores its digest. Signed-in drivers can recover a seat by account on another device. Room links only contain the code. Anyone with the code can watch. Closing or clearing guest storage can lose access to a seat. The snapshot and action records commit together in SQLite. Inactive rooms and their action records expire after 30 days. Signed-in results stay in Game Room history.

## Host

Use the existing [site image and account storage](../README.md). Run one instance with durable writable storage under `/data`. The compose example builds the shared site from this repository. Set `PUBLIC_ORIGIN` to the HTTPS origin without a trailing slash. Configure a TLS reverse proxy for the site with WebSocket upgrade support on `/destination-london/ws`. Keep the private reporting port off the public network.

```sh
docker compose -f site/destination-london/compose.yaml up -d --build
```

The example publishes only the local HTTP listener on port 8080. Verify `/healthz` and `/destination-london/healthz`. Set a distinct `BUILD_ID` for each image release. Leave `TRUST_CLOUDFLARE` disabled unless the trusted proxy controls the connecting-IP header. Back up the SQLite volume with a SQLite-aware tool. The game needs connectivity for every match, including solo. The service worker never caches game state.

## Tests

```sh
node --test site/*.test.mjs games/risk/*.test.mjs
node site/node_modules/playwright/cli.js install chromium firefox webkit
node --test site/destination-london/browser.mjs
```

Set `LONDON_BROWSER` to `firefox` or `webkit` for the other engines. The Chromium suite covers 3D input, the map fallback and interrupted WebSockets. Browser tests use isolated databases. The catalogue cover and install icons can be regenerated with `node site/destination-london/artwork.mjs`.

## Asset manifest

| Source | Purpose |
| --- | --- |
| `board.json`, `jobs.json`, `city_conditions.json` | Original supplied network, 36 jobs and 12 conditions, unchanged |
| `models.js`, `scene.js` | Procedural miniature architecture, skyline, river, traffic, cab models, card faces, draw piles, player trays and counters. Shared Three.js geometry and instance colours replace external model downloads. |
| `common.js`, `cab.svg`, `style.css` | Original fallback map, icons, taxi mark, paper and table styling |
| `cover.jpg`, `icon-192.png`, `icon-512.png` | Rendered from the table and taxi mark |
| `display.woff2` | Barlow Condensed 800, Latin subset, SIL OFL in `barlow-LICENSE.txt` |
| Game Room fonts and avatars | Existing Nunito, licence in `site/fonts`, and shared player portraits |
| `play.js` | Original short synthesised audio effects |

See [the pre-build review](PLAN.md) and [verification notes](QA.md).
