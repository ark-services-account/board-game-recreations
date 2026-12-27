# Board game recreations

Board games, trivia and word games for phones. You open a link, share a room code, and play in the browser. Bots fill empty seats. The Node servers use SQLite or in-memory rooms and render their boards with Three.js. Sign in to ARK Game Room to see friends, send invitations and keep your results.

| Game | Players | What it is | Folder |
| --- | --- | --- | --- |
| Flutter | 2 to 8 | A stock-market dice game. Buy and sell shares in six companies while news cards move the prices. Has a TV screen mode at `/tv/<room code>`. | [`games/slump`](games/slump) |
| Hotel Tycoon | 2 to 5 | Fly around a 3D board, bid for land and build hotels. Uses a separately supplied edition pack. | [`games/hotel-tycoon`](games/hotel-tycoon) |
| Risk | 2 to 6 | Secret missions, world domination and quick conquest with a separately supplied UK edition pack. | [`games/risk`](games/risk) |
| Destination London | 2 to 6 | Taxi routes, city conditions and eight rounds. Solo bots and private rooms at `/destination-london/`. | [Destination London](site/destination-london/README.md) |
| The Game of Life | 2 to 6 | A 3D road trip with a separate UK edition pack, solo bots and private rooms at `/life/`. | [Life](site/life/README.md) |
| Really Nasty Horse Racing Game | 2 to 6 | Secret forecasts and tactical cards on a 3D racecourse. Includes solo practice at `/racing/`. | [Race guide](site/racing/README.md) |
| Quiz Master | 1–100 | Open `/quiz.html` to host, join or display a live quiz. The standalone file supports solo play. | [Quiz Master](site/quiz.html) |
| 20 Categories (Town, Country) | 1–12 | Find words for a shared letter in private rooms or solo practice. Open `/categories/`. | [20 Categories](site/categories/README.md) |

## Fan-made, not official

These games are heavily inspired by commercial board games. We changed the rules where a phone needed it, and the repository excludes commercial game artwork and data. Nothing here is affiliated with, endorsed by or sponsored by any publisher or rights holder. Read [DISCLAIMER.md](DISCLAIMER.md) before you fork or host a copy.

If you hold rights to a game this resembles and want something changed or removed, open an issue and we will act on it quickly.

## Hosting under a sub-path

The Game Room server serves the landing page, accounts, Quiz Master, 20 Categories, `/destination-london/`, `/life/` and `/risk/`. Route the other two games under their own prefixes on the same origin. Build the image with `--build-arg BASE_PATH=/your-prefix`; the server reads the same `BASE_PATH` at run time. Without it, a game serves from `/`. The published images are built for `/flutter` (Flutter), `/hotel-tycoon`.

## Run Game Room and Risk

Use Node 24.15 or later. From the repository root run `npm ci --prefix games/risk`, `npm ci --prefix site`, then `node site/server.mjs`. Visit `http://localhost:8080/`. See [Game Room setup](site/README.md) for the private network, persistent storage and edition mount.

## Run the other games

You need Node 24.15 or later for Flutter, and Node 22 or later for Hotel Tycoon.

```sh
cd games/slump          # or games/hotel-tycoon
npm ci
npm run build
npm start               # http://localhost:8080
```

Each game's README lists its rules, settings and tests.

## Tests and CI

GitHub Actions runs type checks, unit tests and a Docker build for every game on each pull request. Flutter browser tests run on push and on demand. On `main`, the workflow publishes two standalone game images and the shared Game Room image, to GitHub Container Registry, tagged with the commit.

## Licence

Code is released under the [MIT licence](LICENSE). The licence covers our code and our drawn artwork only. It gives you no rights in any third-party game, name or trademark.
