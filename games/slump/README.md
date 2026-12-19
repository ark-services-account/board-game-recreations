# Slump!

Slump! (code folder `market-floor`, served at flutter.arkservices.app) is a private browser stock-market board game for 2 to 8 players. The home page has **Create Game** and **Join Game**. **How to Play** is in the top bar. The host sets starting cash, target wealth, maximum rounds and an optional turn time (off by default) under **Match settings** in the lobby. A rematch reuses the same code. In the lobby the host can add bots (Easy, Medium, Hard, Extreme) and switch on **Public game**, which lists the room on the home page (`GET /api/public`).

The match is one full-screen page built for phones: drag the 3D board to turn it, pinch or scroll to zoom, and tap a lane or its stack of certificates to trade. Player icons along the top (or the left on wide screens) show name and cash, highlight whose turn it is and open that player's portfolio. Leave, activity and settings are icons; leaving asks first.

## The rules

- Six companies (lanes A to F) start at £100 (Par). Each company has one more share certificate than there are players.
- Each lane runs Bankrupt, £10 to £200, a market news row, then 5%, 5%, 5%, 10%, Slump, 10%, 10%, Slump, 20%. Market news spots (the M marks) sit at £80, £130 and on the news row.
- On your turn, tap a company to fan out its certificates. Free ones have **Buy**, yours have **Sell**, and other players' are greyed out with the owner's name. One tap trades one certificate at the board price. Buying adds a £10 fee; selling pays the full board price.
- **Roll dice & end turn** throws a colour die (one company, no market-wide face) and a 1 to 6 die. The company's traveller peg moves up that many rows. Landing exactly on a slump drops it six rows. Landing on a news spot pops a market news card out of the deck on the board's top-right corner for everyone. Play pauses until every human has closed it, or for at most 10 seconds (bots never hold it up). The deck has 150 cards (`src/news.ts`): the owner's 100 traveller headlines, 16 dividend cards (paid straight away, sometimes by several companies at once), 32 price-peg cards and 2 resets. On a traveller card a +N or −N moves that traveller N rows; on a price card it moves the price peg N rows (£10 each, kept between £10 and £200), and a traveller sitting on the price peg moves with it. "Momentum" means rows above the price peg.
- When a traveller goes beyond 20%, the market closes. Every share pays £5, £10 or £20 by the row its traveller is on. Prices then move: 20% gives +£20, a dividend row +£10, the market news row leaves the price as it is, lower −£10 (−£20 if never rolled), and a traveller pushed below its price peg pulls the price down to it. A company at Bankrupt cancels its shares and relists at £100. Travellers reset to their price pegs. When the match ends, a leaderboard shows every player's place, net worth, cash and shares.
- Wealth is cash plus shares at the board price. The richest player wins when someone reaches the target or the last round closes. Ties share the win.
- There is no turn pop-up: the player's icon gets a bold TURN ring. Your phone vibrates (Android) and chimes on your turn; both can be switched off separately in Settings (iPhone browsers do not support vibration, so they get a sound and a tab-title marker). The 3D board (Three.js) throws real 3D dice; the flat board, used without WebGL or on request, uses CSS 3D dice.
- Bots (`src/bot.ts`) act on the server clock (`turn.botAt`), one trade every 1.6 seconds, then roll. Easy trades at random; Medium, Hard and Extreme simulate the rest of the round 12, 80 and 320 times to value each share.
- Rooms saved under the earlier Market Floor rules go back to their lobby with their seats kept (`upgrade` in `src/game.ts`).

## TV screen

Every room has a read-only screen at `/tv/<room code>` (for example `/tv/ABC-123`). The lobby and the in-game settings have **Open TV screen** and **Copy TV link** buttons. Put it on a TV or laptop that everyone can see:

- **Lobby:** the room code in large type, a QR code to join from a phone, the players and the settings.
- **In play:** the 3D board with a fixed camera that pushes in on each roll. Alongside it are a live leaderboard with target bars, a net worth chart by round, round awards, match totals (shares traded, fees, dividends, slumps and news cards), a ticker for all six companies and the latest actions. Each trade flashes up large for a couple of seconds.
- **Big moments:** market news, the market close and the final podium take over the screen. The TV never holds play up and never takes a seat.
- **Controls:** light and dark mode, full screen and *Tap for sound*. Browsers only play audio after someone taps the page. The page asks the screen not to sleep and reconnects by itself.

Anyone with the room code can watch, just as they could join. The watch feed (`/api/watch/<code>/state|live`) is rate limited and allows six screens per room.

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

The local browser test creates three independent Chromium contexts: a desktop with the 3D board, a reduced-motion context with WebGL disabled (flat board), and an iPhone-sized touch context. It exercises copied invites, settings, the certificate fan, buying and selling from cards, the turn banner, player portfolios, loss of connection, process restart on the same SQLite file, the 3D dice, consistency through two market closes, winners, the final leaderboard and rematch. The production test creates a fresh private room from two independent browser contexts and compares the confirmed trade and exchange supply.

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
