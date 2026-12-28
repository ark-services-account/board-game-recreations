# Really Nasty Horse Racing Game

A fan-made game for two to six players using the supplied original race design, names, card effects and data. It has no affiliation with any commercial publisher. [Design inventory and decisions](PLAN.md) · [Repository disclaimer](../../DISCLAIMER.md)

## Play

New Dice & Betting rooms follow the full six-lane course. Pace games and older rooms keep the 18-space track. The course, odds and movement rules are fixed at room creation. Tap a silk to select or inspect a runner. The places board fills with the first three finishers. Tap it for the full results.

From the repository root, use Node 24.15 or later. This one-line setup works in a POSIX shell or PowerShell 7.

```sh
npm ci --prefix games/risk && npm ci --prefix site && node site/server.mjs
```

Visit [the racecourse](http://localhost:8080/racing/). Start solo practice to try two heats, or create a private room. A friend can follow the invitation link or enter the six-character code. Use separate browser profiles for different seats. When everyone else is ready the host starts. On another device, sign in to the same Game Room account to reclaim a seat. Guests need the same browser storage. A spectator needs only the room code.

### Dice & betting (default)

The first visit opens a four-step walkthrough. Skip it at any point, or replay it from How to play. Practice bets and rolls never reach the server.

- Start with £20,000 in play money. Private rooms default to six races, with two or four available. Each seat fields one horse. Solo practice lasts two races with five automated rivals.
- At the first horse selection, open the stable plan to swap grades between races. The suggested order assigns the strongest grades to the richest races. The plan locks with the first choice. Every grade can run once. Lanes are drawn afresh after all horses are selected. The lowest lane opens and play continues in seat order.
- Tap any runner, choose a note or enter any affordable whole-pound amount, then confirm. You can also pass. The bookmaker shows the amount staked by each seat. Only the owner sees their choice until settlement. At 5/1 a winning £2,000 stake earns £10,000 plus the £2,000 stake. Losing stakes stay with the bank.
- The shuffled programme lists the prizes before the stable plan locks. With two runners only first is paid. Three or four runners pay two places. Five or six pay three. Crossing the line and backing the winner pay independently. Most money wins, then winning bets, then race wins, then a shared victory.

**Lane changes and blocking.** New dice rooms use the [movement principles described in this review](https://www.andrew.cmu.edu/user/gc00/reviews/rnhrg.html) on the full course. Lane 1 is the inside rail. Each step goes forward or out one lane. A natural six also allows one inward step anywhere in the turn. Card and grade bonuses add steps without changing the face of the die. No diagonals, immediate reversals, moving backwards, sharing a space or passing through a horse. Spend all steps unless trapped or finished.

Tap a ring or a lane button to see the path. Gold shows the selected path. A coral ring marks a square directly ahead of a rival. Drag your runner to a ring to select it, then confirm with **Move**. Blocking forces a detour or a stop. A sole legal destination is automatic. Unattended rolls, bots and the 30-second route timeout prioritise forward progress. The server preserves the die, cards and available destinations on reconnect. The starting draw still determines the odds. Finished pieces leave the track. Earlier saves keep their original lane rules.

The [annotated anniversary rules](https://de.scribd.com/document/480866224/trnhrg-rules) describe betting, visibility, returns and paid places. [Paul Evans’s review](https://www.pevans.co.uk/Reviews/ReallyNastyHorseRacing.htm) describes variable prize cards and pricing by grade and lane. The supplied board sets all 36 odds from evens to 50/1. The six prize cards, tactical effects, whole-pound stakes and racing until all runners finish remain house rules. No payments, deposits, withdrawals or real money.

**Counting lengths.** The start is behind the double white line. The race visits 11 spaces on the first straight, then four bends with 5, 11 and 5 straight spaces between them, then the 11 home spaces again. A further forward step crosses the red line. Each bend has one space per lane number. A horse holding lane 1 needs 48 forward steps and a horse holding lane 6 needs 68. Movement around the bend uses shared edges. If two spaces share part of an edge both are candidates. Horses on different laps still occupy the same physical cells.

Landing in EP on the first straight (grades 1, 2, 3), QU (1, 2, 4, 5) or FW (1, 3, 4, 6) adds the unmodified die once, after tactics. The same inward allowance covers both parts. The late tactic only applies on the home straight. Cards and prize values were not visible in the new photographs.

**Print material.** Set RACING_PRINT to a separately mounted 2048-square JPEG texture atlas before starting the server. The upper 1496 rows contain the board with the start at bottom left. The lower 512 contain eight note faces in two rows of four in ascending order. Only use material cleared for delivery to clients. The art is excluded from source control and container builds. Without it the same rules run on a generated grid.

### Earlier dice rooms

Rooms created with the original dice mode retain the following settings.

- Everyone starts with £1,000 in play money and chooses one of two horses. Automated horses fill unused lanes to make six. The opening lane advances by one each heat. In first-turn order the pairs pay 4/1, 5/1 and 6/1.
- Back any horse or pass. Tap a runner and choose one note of £25, £50, £100, £250 or £500 up to your balance, then confirm. A sealed stake is reserved. You can inspect it with the bookmaker. Other seats and spectators see the opening balance until all six finish.
- Take turns in lane order. Tap the red die to roll 1–6. A preferred stretch adds one once per heat, on starting a turn there. Before rolling you may play one of three tactics. Overtake adds one. Late Charge adds two from space 12. Change of Pace adds two on a 1 or 2. Headwind costs a rival one on their next roll. Traffic costs them two on a 4 or higher that turn. Penalties stack, expire after one roll and cannot move a horse backwards. Clear Run removes all penalties or adds one with no penalties. After 30 seconds the server rolls without a card.
- Finish order pays £300, £150 and £75 to the owners of the top three. Automated horses take places too. A winning £50 bet at 4/1 returns £250 including the stake, even if your own horse came last. The receipt shows all bets and prizes. The largest final bank wins after 2, 4 or 6 heats, then most winning slips, then race wins. Remaining ties share victory.

### Pace & points (existing rooms and optional mode)

Choose a horse from your two private options. Secretly predict any winner, including a filler. Choose a pace every round and optionally tap one card. Swipe a card to see the next. For a rival card, pick an unfinished opponent or drag the 3D card to their horse. **Lock in** commits the choice. Long press a horse for details. Tap the three leaders for the full race order, previous plays and settled heats.

Tap a numbered space to see its occupants and distance to the finish. Rings show where your available paces would take you with your horse bonus and selected card. Pick a pace from the space and confirm with **Lock in**. Hidden rival tactics can still change where you land. The stables show horse details, the grandstand opens results and the stewards explain scoring. Hold a building to view it up close.

### Table controls

Drag the table to pan. Pinch and rotate with two fingers. Slide two fingers vertically to tilt. Shift-drag and the mouse wheel also work. On small screens the camera icon opens more controls. Use the frame icon to reset. Settings offers follow mode, reduced motion, haptics, sound, low graphics and an accessible 2D race with the same decisions. The app uses the existing online service worker. Installation requires a secure context.

## Race operations

- The 35-second deadline applies to pace. Missed choices use Cruise with no card. Horse selection and forecasts require every human, including a returning disconnected player. The room menu lets the host pause, pass control and manage seats in the lobby. A connected player can claim an absent host after 30 seconds. A host who goes away still owns their horse.
- Race decisions share a revision window until the phase changes. The server validates each seat once per choice and records idempotency keys. A tick resolves the deadline even if nobody is connected. After a 1.8-second reveal, the server starts the next round or settles the heat. A reconnect restores the current snapshot. Scoring and animations use server outcomes.
- Game Room serves a same-origin WebSocket at `/racing/ws`. The server keeps a private event stream and current snapshot in `race_events` and `races` in the shared SQLite database. The supported messages are in `protocol.json`. Timestamps are Unix milliseconds. `runner_1` is the first runner, and compact `target` indices start at zero. Unused cards, forecasts and choices are projected per connection. Forecasts are disclosed in settled rows. Reconnect credentials are issued only to the seat joining the room.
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

The dice tests cover two through six runners, including programme privacy and paid places. They exercise six heats, private slips, auto rolls, all tactics, rematches, refunds of winning stakes and resistance to forged or repeated roll commands. The full-match pace browser test uses four independent browser contexts and a spectator. It checks the scores, winners and every heat against an event replay. The mobile suite tests compact layouts, slower asset delivery, touch on 3D pieces, a card play, offline recovery, keyboard actions and 2D mode. The socket suite includes a restartable SQLite backup, 24 additional observers, invalid actions, timing, stale inputs and replayed keys. `node site/racing/cover.mjs` regenerates the catalogue image and install icons with Chromium.

The 500-seed pace simulation uses four random legal players and four heats per match. Across 2,000 heats it averaged 9.22 rounds. Players chose Hold 21,834 times, Cruise 21,692 and Surge 18,870. The finish order contributed 34,000 points, forecasts 10,035 and tactic bonuses 1,838. Winning seats appeared 138, 112, 124 and 132 times, including shared wins. Random choices do not establish balance or family play time. No balance changes were made.

The miniature meshes, animated joints, scenery, chip and card artwork and sound impulses are generated locally. The title adapts the supplied red lid photograph with drawn paper letters and system serif type. The game serves Barlow Condensed locally. Nunito, the avatar set and Three.js come from the shared site. No external image pack is needed.
