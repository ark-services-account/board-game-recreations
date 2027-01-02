# ARK Game Room

Run from the repository root with Node 24.15+.

Nightshift is a single-player arena shooter at `/nightshift/`. It runs locally in the browser with three pilot slots under `nightshift-v1`. Progress is device-specific. Move with A and D, jump with W, crouch with S and drop with S + W. Aim and fire with the mouse. Q switches weapons, R reloads, E uses a charged ability and Esc pauses. Start on Recruit for a gentler campaign.

The Nightshift story, art and soundtrack are original to this project. The server versions all game assets together and serves Barlow Condensed from the existing Fontsource dependency. Run `node --test site/nightshift.test.mjs` for the simulation and `node --test site/nightshift/browser.mjs` with Playwright Chromium installed for the laptop controls and save flow.

```sh
npm ci --prefix games/risk
npm ci --prefix site
node --test site/*.test.mjs games/risk/*.test.mjs
node site/server.mjs
```

The public listener serves the site on port 8080, including `/api/account`, `/account.js`, `/account.css` and `/risk/`. Keep the other games on their existing paths on the same HTTPS origin. Set `PUBLIC_ORIGIN` to the exact origin without a trailing slash. Only enable `TRUST_CLOUDFLARE=1` behind a trusted proxy that supplies the client IP. The production cookie requires HTTPS.

Build with `docker build -f site/Dockerfile -t ark-room .`. Persist a writable volume at `/data` for the Node user. Back up the SQLite databases, including their WAL files, using SQLite-aware backups. The default local paths are `data/ark.sqlite` and `data/risk.sqlite`. Override with `DATABASE_PATH` and `RISK_DATABASE`. These contain personal data, password hashes, sessions, match records and private messages. Restrict access to backups.

The Docker image starts a second listener on `ARK_REPORT_PORT=8081` for match reports and seat lookups. Keep it on an isolated internal network shared only by the trusted game containers. Never publish or proxy this port. The games use `http://site:8081` when built with a URL prefix. Set `ARK_RECORDS_URL` if the service uses a different internal name. Use a single Game Room instance. Verify `/healthz` and `/risk/healthz` separately.

Sign in before joining a game. Accounts use local usernames and passwords with 30-day sessions. Friend requests require acceptance. Invitations expire after 30 minutes. Players can return to a recorded seat while the original game room exists. Hotel Tycoon uses in-memory rooms and disconnect timers. Flutter retains its own room expiry policy. Risk persists campaigns across restarts, and the same browser can attach a guest seat to a signed-in account. Older matches from before account integration cannot be attributed retrospectively.

Account names take 2 to 20 letters, numbers, spaces, dashes or underscores. Passwords need 8 characters, with no composition rules. A short list of common passwords is refused. The server returns the field at fault, and the form shows the message beside it. There is no password reset.

## Admin page

Set `ADMIN_ACCOUNTS` to a comma-separated list of account names. Each account must exist before the process starts. Later registrations never gain access, so restart after creating one. Administrators get an **Admin** button linking to `/admin`. Everyone else is sent to the home page, and the `stats` action returns 403.

The page shows games started and finished, visits, page views, accounts and sign-in problems. `plays` holds one row per game started, guests included. A visit ends after 30 minutes without an open page. Visitors are stored as a hash of IP address and browser with a random salt that is deleted daily. No tracking cookie is set. Sign-in problems are daily counts with no names or passwords. Solo quizzes run in the browser and are not counted.

See [Risk setup](../games/risk/README.md) for the required external assets.

## Really Nasty Horse Racing Game

Open [the race guide](racing/README.md) for `/racing/`. The room socket at `/racing/ws` needs WebSocket upgrades. The race uses the existing account database, shared avatars and match history. No separate edition mount is needed.

## 20 Categories

Open `/categories/` for private rooms and solo practice. The word game uses the existing Game Room account, avatar and invite APIs. Its local answer bank defaults to `categories.sqlite` beside `DATABASE_PATH`. Include it in the database backups and verify `/categories/healthz` after an image update. See the [game and deployment notes](categories/README.md) for admin configuration, data sources, updates and tests.

The installable Game Room uses a root-scoped manifest and standalone display on HTTPS. The service worker supplies a connection message for offline navigations and never caches games or account data. Dismissing the install banner hides it for a week. The footer can reopen it.

## Player avatars

Open your account and choose **Avatar**. Selecting a portrait replaces any uploaded photo. Photos are public to anyone with the image link. The browser crops a JPG, PNG or WebP file of up to 8 MB and sends only 128 × 128 RGB pixels. The service encodes a PNG and stores it in the existing SQLite database. Backups of that database include profile pictures.

The game services resolve an account's random public portrait ID via the private listener. Keep the session digest out of player snapshots. Numeric cast IDs follow the order in `portraits.json`. Append new entries to preserve old choices. Risk maps its original commander IDs separately. Flutter uses a compact seven-column sprite sheet for standalone guests and bots. Room-specific choices in Risk and Hotel Tycoon leave the account default unchanged.

## Quiz Master

Open `/quiz.html` and choose **Create Game** or **Join Game**. The host selects topics and settings, then chooses **Host & play**, **Host only** or **Play solo**. Guests scan the lobby QR or enter the six-digit code before play starts.

Live games use a shared server clock. After a two-second countdown, players have 15, 30, 45 or 60 seconds. Correct answers earn 500 points plus up to 500 for the fraction of time remaining. Incorrect answers and timeouts earn zero. Solo mode keeps the 500-point base after the timer. Live scores update together when everyone answers, time expires or the host ends a question early. Equal scores share a rank. The leaderboard shows points gained and positions moved for eight seconds. Hosts can pause the countdown or advance immediately. Final standings stay visible until the room closes.

Lists stay in the creator's browser until hosted. Enter one question per line, e.g. `Capital of Italy? | Milan | *Rome | Venice`. Live rooms run in memory on one Game Room process and expire three hours after host activity stops. Restarting the process clears rooms. Use the public or LAN address when hosting, as a QR code generated on localhost points back to the scanning device.

Choose one topic, or enable **Mix topics** on **All** to combine written and picture rounds. **Pictures** and **Trivia** remove selections of the other format. Use **Next · Quiz settings** to choose difficulty, length and shuffle, then review the selected topics before hosting or playing solo. The 960-question family bank has 291 easy, 429 medium and 240 hard questions. All levels uses each of the 60 pictures once by default. Include follow-ups to use all 120 picture prompts. Personal lists use all levels. The host shuffles once before creating a room so every player sees the same order. Short shuffled games include both formats when available.

For a separate display, bookmark `/tv` in the TV browser. Scan its pairing QR with the host phone, then create a room in that browser and press **Send to TV**. The paired page must be open. The TV returns to standby when the host ends the room. Use **Reset pairing** on the TV to forget previous hosts.

## Destination London

Open [Destination London](/destination-london/) or read the [game setup](destination-london/README.md). The site serves the game, install metadata and WebSocket endpoint. The account database holds the rooms and move log. Allow same-origin upgrades to /destination-london/ws.
