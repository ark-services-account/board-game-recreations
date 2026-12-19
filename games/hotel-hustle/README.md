# Hotel Hustle

Hotel Hustle (code folder `hotel-hustle`, served at hotelhustle.arkservices.app) is a 3D hotel-building board game for 2 to 4 players, made for phones held sideways. The shell (rooms, lobby, seat cookies, live updates, bots, deploy) is copied from Slump! in `apps/market-floor`.

It plays like the classic hotel-building board games, but the board, hotels, models and cards are this game's own design. The owner asked for a copy of Hotel Tycoon; that was declined. Keep it that way: no original hotel names, board layout or artwork.

## The rules

- Everyone starts on Start with £12,000 (the host can set £5,000 to £30,000). Start is not a square anyone stops on again. The road has 29 squares: 12 buy land (green), 12 planning permit (orange), 2 free building (gold) and 3 free entrance (red).
- Roll the movement die and drive. A taken square sends you on to the next free one. A 6 gives another turn after this one.
- Crossing the red line by the airport hangar pays £2,000 from the bank, every lap and for every player count. Crossing the yellow line by the control tower lets you buy one entrance per hotel that has a building.
- Stopping on a rival's entrance means a stay: the nights die is rolled and you pay one night's price × nights to the owner. The stay is settled first, then the square's own action.
- **Buy land**: buy one plot beside the square. Bank land costs its land price. A rival's plot with no building is bought from them at the forced buy-back price (half the land price) and they must sell. You build from the next turn.
- **Planning permit**: pick one owned plot and how many of its next buildings, in order. The list price must be affordable. The planning die has ✓ ✓ ✓ (build at list price), ✕ (refused), ★ (free) and ×2 (double price, which you must pay). To pay a ×2 you may auction any plot except the one being built. If even that is not enough, you build only what the cash covers at double price.
- **Free building**: the next building on one plot, or its facility once every building is up. **Free entrance**: one entrance for a hotel with a building.
- Entrances go on a road square along the hotel's frontage, one per square, never on a yellow-and-black kerb. A facility can be bought on a turn after the last building went up.
- Can't pay? Auction hotels: 15 seconds, open bids in £50 steps, no reserve, and a late bid extends the auction to 4 seconds left. The winner gets the hotel with everything on it. With no bid, the buildings come down and the land goes back to the bank. With nothing left to sell, the creditor takes your remaining cash and you are out.
- The last player standing wins. With a game length set (30 to 90 minutes), the game ends when the turn in progress at the deadline finishes, and the highest net worth wins (cash plus land, buildings, facilities and entrances at cost).

The figures for each site are in `src/shared.ts` (`SITES`). Bot-against-bot simulation puts a 4-player game at about 100 to 120 turns. With bank income always on, about 1 in 300 bot games never ends (two rich survivors). That is what the game-length setting is for.

## Code

| File | What it holds |
| --- | --- |
| `src/shared.ts` | Squares, sites, types, and the eligibility rules the server and page share |
| `src/game.ts` | The rules engine and room flow (turns, debts, auctions, timers, bots on the server clock) |
| `src/bot.ts` | Easy, Medium and Hard bots, including auction bids |
| `src/store.ts`, `src/server.ts` | SQLite storage, HTTP API and server-sent events, copied from Slump! |
| `src/layout.ts` | Board geometry: the road curve, square positions, parcels |
| `src/board.ts`, `src/models.ts` | The three.js board, dice, money, cars and the hotel models |
| `src/view.ts`, `src/client.ts`, `src/style.css` | Page, HUD, sheets, deed cards, the playback queue and phone handling |

The page shows snapshots in order. Each one's dice, car moves, money and buildings play out on the board before the next is shown (`pump` in `client.ts`). A phone that falls three or more snapshots behind jumps to the latest.

## Run locally

Use Node 24.15 or later. From `apps/hotel-hustle`:

```sh
npm ci
npm run build
npm start
npm test
npx playwright install chromium
npm run test:browser
```

Open http://localhost:8080. `HOTEL_BOT_PACE` (0.02 to 1) speeds up bots for testing. `PORT`, `HOST` and `DATABASE_PATH` work as in Slump!.

## Production

Target `https://hotelhustle.arkservices.app`, the same way as Slump!. The image is `ghcr.io/ark-services-organisation/ark-hotel-hustle:sha-<commit>`. CI (Verify, Build ARK images, Deploy ARK apps) already knows the app as `hotel-hustle`, and the deploy check reads `/healthz`.

First provisioning matches Slump!: create the `ark-hotel-hustle` Docker Image application in the ARK Coolify project on `arkhosting`. Use internal port 8080, `PUBLIC_ORIGIN=https://hotelhustle.arkservices.app`, a named volume at `/data` writable by UID 1000, health check `GET /healthz` and one replica. Add proxied DNS through `ark-host`, and set `TRUST_CLOUDFLARE=1` when the tunnel is the only way in. Do not buffer `/api/rooms/*/live`.
