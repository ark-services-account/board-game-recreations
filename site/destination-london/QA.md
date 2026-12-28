# Destination London verification

Local run on Windows, 27 December 2026, Node 26.13.0 and Playwright 1.62.1.

| Check | Observed result |
| --- | --- |
| Node suite including shared Game Room and Risk | 51 tests, 46 passed, 0 failed. Five unrelated Risk and Life checks skipped for missing private editions. |
| Destination London rules | Nine checks passed. Includes 100 seeded games, two to six seats, both directions on all 30 routes under all 12 conditions, all 36 printed distances, AP, service and winner checks. |
| Room integration | Five checks passed. Two, four and six separate WebSocket seats finished. Includes spectator permissions, readiness, full rooms, hidden data, stale revisions, replay of an acknowledged delivery, migration, timeouts, expiry and restarting a listener against the same SQLite store. |
| Chromium | Two checks passed. Touch drag, invalid drop, pinch and rotation, map, keyboard, invite, pause, spectator, reload and final standings. The second test delayed server messages by 150 ms, dropped the connection before an acknowledgement and verified one mutation after retry. |
| Firefox and WebKit | Each passed the full match through the map interface. The additional Chromium transport test was skipped in these runs. |
| Animated solo | A separate Chromium run played eight rounds in the 3D phone layout, tapping labels and action buttons. The two drivers completed seven jobs. Final scores were 46 and 39. |
| Shared 20 Categories browser regression | Two tests passed. |
| Layout review | Checked 320 × 568, 390 × 844, 430 × 932, 768 × 1024, 844 × 390 and 1366 × 820 viewports. Adjusted portrait framing, label width, controls and catalogue crop. |

## Initial local build limits

All peers used local networking. One restart check retained an in-memory database across listeners. A separate test restarted Node against a temporary SQLite file and verified the paused turn and duplicate-action protection. Physical iPhone, iPad and Android performance, haptics, installation, external network conditions and real family play balance remain unverified. The Android device tool could not verify daemon ownership. This host lacks an iOS Simulator and a Docker CLI. The shared Docker build and a public release were not run here. The 25–45 minute estimate is the design target.

## Street board revision

- Tested 35 additional seeded two-to-six-seat matches, every road in both directions, bridge and stop costs, all six faces, illegal waypoints, deliveries, resumed positions and duplicate rolls. Socket runs cover two, four and six remote seats. The four-action tests still cover earlier rooms.
- Chromium used touch input on the die mesh after a route drag. WebKit and Firefox played on the accessible map. A separate animated Chromium run used the phone layout with the 3D die. Browser emulation does not establish physical phone performance.
- One six-sided die and automatic pickup and delivery are design choices for this original street variant. The reference rulebook contains no roll rules. Human play balance, particularly long trips in eight rounds, remains unmeasured.

## Roll-first revision

Verify every starting square and face, mandatory arrival stops, no movement during a roll, duplicate roll and drive rejection, pause and reconnect with the same roll, previews on phones, and completion by two to six players. The street game uses the same movement cost on all squares. Original action-point tests still cover older saved rooms.

## Classic photographed edition

- Verified legal paths for every roll from 1 to 12 from all 213 measured squares. Seeded games with two to six drivers check card conservation and termination. A synthetic map exercises the same rule code on CI without the edition files.
- Two-driver browser games with a spectator ran in Chromium and WebKit using phone viewports. Checked hand privacy, tapping and browsing cards, Turbo Taxi, pause, reloading a roll, the full map and final scores. A public Chromium game finished after 159 drives with 42 completed fares and matching results. The server can end play while other players still hold cards.
- Checked regular motion separately in Chromium and verified adjacent Waterloo and Tate Modern labels across eight WebKit rotations. The full game automation uses reduced motion for speed. Physical phone performance remains unmeasured.
- Dispatch browser coverage uses a fixed deal and die stream through the existing server seed parameter. An arbitrary eight-round deal can legitimately end before either driver completes a fare.
