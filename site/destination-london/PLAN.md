# Destination London · development plan and inventory

## Source review
The archive supplies a complete original game definition. Only the working title is overridden. The retail identification note does not establish edition rules. The gallery and CSV index ten external photos without embedding them. No external photos, retail art or inferred retail mechanics will be used. Reviewed the overhead diagram, both model sheets, all 48 illustrated faces, quick start, rules, board notes, data, asset and multiplayer briefs, handoff and validation checklist.

| Component | Build |
| --- | --- |
| 21 × 15 plinth | Rounded base, printed district detail, river under the playable roads, 20 labelled stops at the supplied grid coordinates |
| 30 two-way links | 24 roads and six marked bridges. Use the data flags even near Chelsea where the diagram crosses water differently. |
| 6 taxis | Numbered, distinct paint, windows, wheels and roof signs. Join order gives Paddington, King’s Cross, Tower Hill, Waterloo, Kensington, Borough. Shared stops must fit multiple cars. |
| City | Miniature clock tower, dome, twin bridge towers and supporting landmarks, streetscape, lamps, buses, boats and trees |
| 36 jobs | Draw pile, 3–7 public offers, up to one job per driver, completed pile. Pickup, drop-off, distance and credits from JSON. |
| 12 conditions | Three neutral cards, two bonus cards, six entry surcharges and one bridge surcharge. Draw one per round and retire the previous card. |
| 6 dashboards | Cab, position, held job, passenger state, four action indicators, credits, completions, score. Round track and initiative. No dice, spinner, spending or cash. |

## Sequence and checks
1. Validate the graph and data. Write deterministic shuffle, setup, rotating dispatch and travel, scoring, rejection and bot fixtures. Exercise every edge, condition, tie and deck exhaustion.
2. Integrate the shared Node site, SQLite, accounts and WebSockets. Test private snapshots, identity, stale and repeated actions, expiry, spectators, pausing and reconnect.
3. Make the whole game usable with a labelled flat map and keyboard. Then add the Three.js table, physical pieces, cards and gesture recognition. Let users override camera and motion.
4. Check the entry screen, invitations, lobby, scoring, orientation and actual play in browsers. Register the game in the existing catalogue, install and history surfaces. Document production setup and remaining hardware checks.

## Gaps
The pack gives no seed algorithm, turn timeout length or session lifetime. Use a server seed, retain inactive matches for 30 days, and allow skipping only disconnected turns after a grace period. Never time out a connected player. The example names a job by route, not ID. Use the actual job data. Rating is constant with no specified scoring effect. Treat it as metadata. Bots use normal moves. Duration and balance have not been measured with people.

## Street board revision

The pack excludes the retail layout and dice rules. Build an original road atlas using the supplied stops, fares, bridges and city effects. New games roll a six-sided die. Preview the route before rolling, count one square per pip, stop to collect and deliver, and show the held card and completed journeys. Keep old saved turns intact. Use a shared road graph for the server, 3D tiles and accessible map. Test deterministic rolls, intermediate positions, city costs, replay, reconnection, touch gestures and multiplayer results before release.

## Roll-first revision

The additional research archive includes a box photo, an overview, a component checklist and a source index. It has no open board, card faces or printed manual. The photograph informs the red edging, lettering colours, strapline and cab details. Keep the supplied game data, original 3D city and scoring. Split rolling and route choice into separate server actions. Stop on service and charge exactly one pip per square. This supersedes the route-first movement and traffic surcharges above.

## River shift revision

The supplied game data and 3D set remain the basis. Use the box reference, general roll-and-move mechanics and the requested single die. External listings are research only. The original printed manual, road coordinates and card faces are absent. This is a distinct house game.

1. Keep old room protocols. Add two waterfront links, directional streets, signal spaces, shared rank, garages, traffic deck and private three-ticket hands. Adapt the supplied job pairs into direct fares with optional via bonuses.
2. Filter hands and suggested routes by seat. Check deterministic rolls, stops, fuel, special squares, final returns, ties, bots and reconnects.
3. Draw continuous roads, signs, arrows, fuel and cards in both renderers. Verify touch, spectators, full games and the public release.

## Photographed board

The first of the three uploads gives a complete view with partial obstructions from notes and pieces. Use its landscape road network, separate rank, garage, traffic lights, one-way arrows and Thames crossings. The second shows a numbered variant behind a closed booklet. The third matches the first and shows four licence sections, a log book, £5 fuel, £5/10/20/50 notes, red destination cards, yellow traffic cards, six cabs and dice.

1. Store the supplied board texture and coordinate table outside the public code and container image. Use the same coordinates for WebGL, map, pathfinding and input.
2. Add a saved room format and private hands, opening roll, service and finance decisions, player interactions and endgame. Use the researched rules transcription. Mark unresolved spaces, names, fares and card effects as reconstructions.
3. Keep earlier saves intact. Test directed travel, reaction turns, player privacy, reloads, scoring and the live game.
