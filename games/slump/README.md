# Market Floor

Market Floor is a private browser party game for 2–8 players. On the home screen, **Create Game** opens a lobby and **Join Game** accepts a code or an invite. **How to Play** is in the top bar. The host can adjust starting cash, target wealth, maximum rounds and turn time under **Match settings** in the lobby. A rematch uses the same code.

## Run locally

Use Node 24.15 or later. From `apps/market-floor`:

```sh
npm ci
npm run build
npm start
```

Open http://localhost:8080. Use separate browser profiles or private contexts for independent seats. The server uses `data/market-floor.sqlite` by default. You can set `PORT`, `HOST` and `DATABASE_PATH` in the environment.

```sh
npm test
npx playwright install chromium
npm run test:browser
MARKET_LIVE_URL=https://flutter.arkservices.app npm run test:browser
```

The local browser test creates three independent Chromium contexts, including a touch viewport and a context with WebGL disabled. It exercises copied invites, settings, keyboard actions, the 3D and 2D boards, buy and sell orders, loss of connection, process restart on the same SQLite file, consistency through two market closes, winners and rematch. The production test creates a fresh private room from two independent browser contexts and compares the confirmed trade and exchange supply.

## Server guarantees

- Authenticated POST requests carry the ARK CSRF header and must come from the configured origin. The shared code allows room entry. An HttpOnly, SameSite=Strict cookie holds a per-seat reconnect credential, Secure in production. SQLite records its hash. Reloading or reopening the invite in the same browser restores the seat. Active room codes are unique and entry attempts are rate-limited.
- The server sends complete revisioned snapshots via same-origin server-sent events. A reconnect receives the latest snapshot and does not need a queue of missed messages. The activity panel can page back through earlier moves in the current match. No private credentials or unrevealed cards appear in snapshots.
- SQLite transactions commit game state, the activity log, each cash and lot movement, every fee and dividend, the settlement and accepted action IDs together. A stale turn cannot accept an order or roll. At or after a timed deadline the clock wins the race, even when the same request hits the server before the timer callback. Each order checks the reviewed cash and price on confirmation.
- The round opens after a shared 12-second break in which the settlement and new prices are visible. Each player can dismiss and reopen the summary independently. The server persists the break and turn deadlines, remaining event deck, room roster, roles, portfolio and results. A process restart resolves an expired turn once and then gives the next turn its full duration.
- A seat is marked away after 16 seconds without a heartbeat. After 60 further seconds away a connected player may claim the host role, or the host may skip that seat in an untimed match. Returning players recover their portfolios; a transferred host role stays with the new host. Rooms expire after seven days of inactivity.

## Production

Target `https://flutter.arkservices.app`. The ARK **Verify** workflow runs the rules, storage and browser tests. **Build ARK images** publishes `ghcr.io/ark-services-account/ark-market-floor:sha-<commit>` and the ARK deploy workflow checks `/healthz` against the expected build and checks the home page. Once the hosting connector lists the app, normal releases and rollbacks use **Deploy ARK apps** with apps set to `market-floor`.

For first provisioning, create the `ark-market-floor` Docker Image application in the ARK Coolify project on `arkhosting` and point it at the green SHA tag. Use these values.

| Setting | Value |
| --- | --- |
| Internal port | 8080 |
| Public hostname | `flutter.arkservices.app` |
| Origin setting | `PUBLIC_ORIGIN=https://flutter.arkservices.app` |
| Persistence | Dedicated named Docker volume mounted at `/data`, writable by UID 1000 |
| Health check | HTTP `GET /healthz` on port 8080 |
| Replicas | One |
| Cloudflare | Proxied DNS through `ark-host` with edge HTTPS, route to the Coolify proxy |
| Client IP | `TRUST_CLOUDFLARE=1` when the tunnel is the sole public ingress |

Avoid proxy buffering or caching for `/api/rooms/*/live`. The service sends an SSE heartbeat every five seconds. Keep SQLite and its WAL on the same local volume. Use SQLite’s online backup API for a consistent copy while the service runs. An image rollback reuses the same volume. On an unsuccessful first release, stop the app while keeping its volume for recovery.
