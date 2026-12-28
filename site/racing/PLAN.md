# Really Nasty Horse Racing Game

## Pace mode inventory and initial development plan

Reviewed all 21 entries. The historical note identifies no verified edition. Its linked sources are background only. The rulebook, design direction, scenarios, handoff and checklist describe a new family race. Both board views, the silk chart, two tactic sheets, desktop and phone layouts, lifecycle and networking diagram guide the implementation. The five JSON files specify the data and protocol. Use the requested title and original art throughout.

| Component | Quantity and role |
| --- | --- |
| Six-lane turf course | One clockwise race with separate start and finish lines. The 18 spaces in each lane have matching boundaries. Four hedge jumps, railings and a finish banner. |
| Infield | A tile for each runner, three places on the results board, a grandstand, stables and stewards. Tap for race information and hold buildings for a closer look. |
| Stable | 12 named horses with silk colours and opening, middle or closing affinity. Two private candidates per human. Four to six numbered horse and jockey pieces in play. |
| Tactics | Two copies of each of 12 effects. Seven self, two rival, three forecast. Three private cards per human per heat, stock and discards. |
| Player station | Two to six seats, avatar, secret forecast, three pace choices, five stamina counters, score and readiness. Bots only fill to four runners and never earn points. |
| Match | Two or four heats. Simultaneous choices with a 35-second clock, locked reveal, standings, results ledger and rematch. No currency, spinner, dice, manual horse placement or lane choice. |

1. Load v1 data and test the seeded reducer from lobby through final ties. Test caps, sequencing, early finish, missed choices, card stacking and expiry. Simulate complete matches.
2. Reuse Game Room accounts, invitations, Node and SQLite. Add WebSockets, durable snapshots and a private event log. Validate seat, deadline, revision and idempotency on the server. Project only public facts plus the authenticated player's data.
3. Build the table and articulated miniatures from geometry, with touch camera, object selection and visual movement after lock. Add a lightweight accessible track.
4. Connect the responsive hand, private choices, timer, results, help, preferences, original effects and room recovery.
5. Exercise multiple browsers and sizes, compare a four-player match with replay, test reconnection and the existing site. Document running and backing up the shared container.

## Gaps and decisions

- The second research pack contains a red box photograph, an edition assessment, component and gameplay summaries, 27 external references and a separate game concept. Only the lid is pictured. Use its red, gold and paper lettering for the title, infield sign and deck backs. Keep the photograph out of the repository.
- The summaries describe die movement, starting positions, a riderless horse, bookmaker display, betting slips, play money and disruption cards. The pack leaves the edition, space layout, timing, movement conditions, payouts and ties unresolved. The existing pace and points rules belong to the first pack.
- The six-lane layout replaces the first pack's single oval. It uses an original rounded rectangle with independent start and finish positions. It preserves the three regions, race length and scoring of saved games. The lane for each horse follows its seat. Each hedge sits between two sectors, so no horse can finish a move on a hedge.
- The course function determines the markings, touch targets, railings, jumps, previews and animation. In portrait, turn the infield display towards the player while keeping all track positions fixed.

- The race rules specify a deadline only for pace. Horse choice and forecasts wait for explicit input. Heat advancement belongs to the host. Allow voluntary host handover and a connected player to claim an absent host after a grace period. Never silently choose a horse or forecast.
- The rulebook spends conditional cards even on a miss. Warn before lock, reject illegal targets and apply Traffic only against Surge. Steady Hands reduces Surge cost to one, with the original entry requirement.
- Solo practice is separate from the two-human minimum for private matches. It uses three non-scoring fillers. No change to competitive scores.
- Keep the existing one-process SQLite deployment. Save server-side events for deterministic replay. Use a decision revision shared by simultaneous submitters alongside an increasing snapshot revision.
- The wireframes and commercial history are not production artwork. The user-specified title supersedes the draft name.

## Dice and play-money mode

The research summary establishes dice, race prizes, private bets and a bookmaker. It leaves exact movement and payments open. This original mode keeps the six-lane board and the regional horse bonuses. Use a server roll per turn, rotating opening seat, one optional card and automatic turns for fillers or timeouts. Deal a 24-card deck of six effects, four copies each. Use a physical die, a private betting slip, banknotes, an odds board and a settlement ledger. The bank starts at £1,000 in fictional money. No purchase, deposit or cash withdrawal exists.

Record mode selection with the first seat event. Preserve existing saves and event logs. Keep stakes and picks private until settlement. Test rolls, rival cards, timeouts, bankroll arithmetic, forged requests, spectator privacy, reconnect and replay before release.

## Meeting update

Version new dice rooms separately. Use six shuffled purse cards, a private grade plan, random lane draws, a public stake and a hidden runner. Calculate awards by field size and settle win bets with returned stake. Keep the old two modes replayable. The source descriptions establish the structure, while the odds, purses and grade modifiers here are original house values. Add a skippable introductory lesson, refine the articulated miniatures, shrink the die and keep its touch target. Check saved rooms, privacy, payouts, phone interaction and the deployed build.

## Lane movement

Use the original 18-space course with a new version flag on meeting creation. Resolve the die and modifiers once. Enumerate legal routes, offer distinct endpoints to the active seat and validate the choice on the server. Spend one step per forward or lateral move, allow a single inward step on a natural six and prevent reversals, collisions and jumps through runners. Show the path, blocking opportunities and a lane picker. Preserve the pending roll across snapshots and animate each segment in order. Test forced moves, boxed runners, deadlines, replay and old rooms.

## Full course

Use the supplied overhead and eight detail views to measure the grid, the six obstacles including water, the three marked acceleration areas, the odds matrix, the book, places, six silk panels, red deck and eight illustrated denominations. Keep source photos and baked art outside source control. Build a shared graph with one to six cells on each quarter turn. Use it for occupancy across laps, route legality, forced turns, path previews, jumps, finishing, progress and replay. The opening and final straight share physical cells. Preserve earlier saves. Test every lane, transitions between unequal arcs, bonuses, blocking, odds, reconnect, phone controls and multiplayer results. The card faces and race prize cards are missing, so retain existing effects and purses.
