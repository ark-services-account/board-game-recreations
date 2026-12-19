# Risk

Unofficial fan adaptation. No affiliation with or endorsement by the publisher.

The [Game Room service](../../site/README.md) hosts this game under `/risk/`. A six-character code joins a player or opens a read-only TV view at `/risk/?tv=CODE`. The host adds bots or invites players from the friends panel. Use separate browser profiles for different players.

## Edition pack

Mount a trusted edition directory at `games/risk/edition` locally or `/app/games/risk/edition:ro` in Docker. The public image excludes this directory. It contains the following files.

- `terrain.webp` supplies shaded land and borders. `relief.webp` supplies height, coastal falloff and a land mask in the red, green and blue channels.
- `atlas.png` is a greyscale territory map. Zero is sea and each land pixel stores its one-based territory number. All three images share the board’s 1.65:1 coordinates.
- `points.json` contains 42 pairs of normalised coordinates measured from the board’s top left, in territory order.
- `edition.mjs` is a trusted server module exporting names, adjacency lists, maritime pairs (`crossings`), regions, missions and goals as described in [the rules](engine.md). Never load an untrusted module.

The server sends chart textures to players’ browsers. Only host material you have permission to distribute. Without the pack the Risk endpoint returns 503 and the edition-dependent tests skip. The rest of the service stays available.

## Play

Choose a portrait and colour in the lobby. For Secret Mission, choose one of five sealed cards. The server deals the territories randomly. Select a land to zoom in and use − or + to assign units. Next empty cycles through unguarded lands. Keep at least one soldier on each and commit once all reserves are placed. Other players can place theirs concurrently. The first turn then brings the usual reinforcements.

Tap a commander for unit totals and reserves. Only your own objective and percentage are sent to your device. The 22 missions include eight additional variants, with at most one elimination card per choice of five.

Fine dots show maritime crossings. Select a stack to see legal targets or tap an enemy to select the strongest adjacent army. The displayed odds cover one exchange against maximum defence dice. The count badge is exact. One infantry represents one army, cavalry five and artillery ten. Large formations show at most three cannon models. Tap a ship to inspect it or the compass to return to the overview. Drag empty land or sea to pan. Drag an army or select two adjacent territories to attack or fortify. Pinch to zoom and twist to rotate. Roll by tapping or flicking upwards. Shake is opt-in through the field manual on browsers that support motion events. Auto repeats until one side cannot continue or the attacker stops it. The server rolls the dice and the client simulates a throw that lands on those values. Attackers roll red. Human defenders choose and roll blue before any losses apply. Bots handle their own rolls.

Open Mission and Cards on your own device. Diplomacy offers private messages and mutual, voluntary alliances. The room stores the last 300 messages. History replays individual battles against the current board or plays the sequence of territorial changes. Armies shows dice averages, streaks and territory totals. The TV view omits private hands, objectives and diplomacy.

Campaign state is saved after each action. Bots take steps while a player or TV has the room open. An absent human retains their turn until they return. See [the rule choices](engine.md) for the two-player, quick victory and card exchange conventions.
