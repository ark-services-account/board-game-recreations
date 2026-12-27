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

## Limits

All peers used local networking. One restart check retained an in-memory database across listeners. A separate test restarted Node against a temporary SQLite file and verified the paused turn and duplicate-action protection. Physical iPhone, iPad and Android performance, haptics, installation, external network conditions and real family play balance remain unverified. The Android device tool could not verify daemon ownership. This host lacks an iOS Simulator and a Docker CLI. The shared Docker build and a public release were not run here. The 25–45 minute estimate is the design target.
