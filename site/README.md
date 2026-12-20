# ARK Game Room

Run from the repository root with Node 24.15+.

```sh
npm ci --prefix games/risk
node --test site/*.test.mjs games/risk/*.test.mjs
node site/server.mjs
```

The public listener serves the site on port 8080, including `/api/account`, `/account.js`, `/account.css` and `/risk/`. Keep the other games on their existing paths on the same HTTPS origin. Set `PUBLIC_ORIGIN` to the exact origin without a trailing slash. Only enable `TRUST_CLOUDFLARE=1` behind a trusted proxy that supplies the client IP. The production cookie requires HTTPS.

Build with `docker build -f site/Dockerfile -t ark-room .`. Persist a writable volume at `/data` for the Node user. Back up both SQLite databases, including their WAL files, using SQLite-aware backups. The default local paths are `data/ark.sqlite` and `data/risk.sqlite`. Override with `DATABASE_PATH` and `RISK_DATABASE`. These contain personal data, password hashes, sessions, match records and private messages. Restrict access to backups.

The Docker image starts a second listener on `ARK_REPORT_PORT=8081` for match reports and seat lookups. Keep it on an isolated internal network shared only by the trusted game containers. Never publish or proxy this port. The games use `http://site:8081` when built with a URL prefix. Set `ARK_RECORDS_URL` if the service uses a different internal name. Use a single Game Room instance. Verify `/healthz` and `/risk/healthz` separately.

Sign in before joining a game. Accounts use local usernames and passwords with 30-day sessions. Friend requests require acceptance. Invitations expire after 30 minutes. Players can return to a recorded seat while the original game room exists. Hotel Tycoon uses in-memory rooms and disconnect timers. Flutter retains its own room expiry policy. Risk persists campaigns across restarts, and the same browser can attach a guest seat to a signed-in account. Older matches from before account integration cannot be attributed retrospectively.

See [Risk setup](../games/risk/README.md) for the required external assets.

The installable Game Room uses a root-scoped manifest and standalone display on HTTPS. The service worker supplies a connection message for offline navigations and never caches games or account data. Dismissing the install banner hides it for a week. The footer can reopen it.

## Player avatars

Open your account and choose **Avatar**. Selecting a portrait replaces any uploaded photo. Photos are public to anyone with the image link. The browser crops a JPG, PNG or WebP file of up to 8 MB and sends only 128 × 128 RGB pixels. The service encodes a PNG and stores it in the existing SQLite database. Backups of that database include profile pictures.

The game services resolve an account's random public portrait ID via the private listener. Keep the session digest out of player snapshots. Numeric cast IDs follow the order in `portraits.json`. Append new entries to preserve old choices. Risk maps its original commander IDs separately. Flutter uses a compact seven-column sprite sheet for standalone guests and bots. Room-specific choices in Risk and Hotel Tycoon leave the account default unchanged.
