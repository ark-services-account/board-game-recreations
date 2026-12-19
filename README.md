# Board game recreations

Three board games rebuilt for phones. You open a link, share a room code, and play in the browser. Bots fill empty seats. Each game runs its own small Node server with SQLite or in-memory rooms, and a three.js board.

| Game | Players | What it is | Folder |
| --- | --- | --- | --- |
| Slump! | 2 to 8 | A stock-market dice game. Buy and sell shares in six companies while news cards move the prices. Has a TV screen mode at `/tv/<room code>`. | [`games/slump`](games/slump) |
| Hotel Hustle | 2 to 4 | Buy land, win building permits, build hotels and charge rivals for a stay. Made for phones held sideways. | [`games/hotel-hustle`](games/hotel-hustle) |
| Island Hoteliers | 2 to 5 | A 3D hotel-building game on a painted island board. Touch-first, with auctions and an optional bank. | [`games/island-hoteliers`](games/island-hoteliers) |

## Fan-made, not official

These games are heavily inspired by commercial board games. We changed the rules where a phone needed it, and the boards, names, artwork, cards and text are our own. Nothing here is affiliated with, endorsed by or sponsored by any publisher or rights holder. Read [DISCLAIMER.md](DISCLAIMER.md) before you fork or host a copy.

If you hold rights to a game this resembles and want something changed or removed, open an issue and we will act on it quickly.

## Hosting under a sub-path

Each game can be served under a URL prefix, so several games share one host with a small landing page at the root (`site/`). Build the image with `--build-arg BASE_PATH=/your-prefix`; the server reads the same `BASE_PATH` at run time. Without it, a game serves from `/`. The published images are built for `/flutter` (Slump!), `/hotel-hustle` and `/island-hoteliers`.

## Run a game

You need Node 24.15 or later for Slump! and Hotel Hustle, and Node 22 or later for Island Hoteliers.

```sh
cd games/slump          # or games/hotel-hustle, games/island-hoteliers
npm ci
npm run build
npm start               # http://localhost:8080
```

Each game's README lists its rules, settings and tests.

## Tests and CI

GitHub Actions runs type checks, unit tests and a Docker build for every game on each pull request. The browser tests for Slump! and Hotel Hustle run on a schedule and on demand. On `main`, the workflow publishes one container image per game, and one for the landing page, to GitHub Container Registry, tagged with the commit.

## Licence

Code is released under the [MIT licence](LICENSE). The licence covers our code and our drawn artwork only. It gives you no rights in any third-party game, name or trademark.
