# 20 Categories (Town, Country)

Open `/categories/` from the Game Room. Start a private room, share its link, code or QR, then ready up. The host can start once at least two players are connected and ready. Solo practice starts immediately. Guests choose a Game Room portrait. Signed-in players reuse their existing avatar, can send friend invitations from the account panel and can recover an existing seat by signing in on another device.

The default game has five five-minute rounds, 20 categories and two private hints per player per round. Difficulty changes the letter weighting, suggested timing and clue phrasing. An explicitly chosen time takes precedence. Custom durations are 60–1,200 seconds. A round can close when every player voluntarily locks their answers. In classic mode the first complete sheet of valid, distinct answers closes the round for everyone.

## Run and deploy

Use Node 24 and the existing Game Room image. No new process, public port, CDN, secret, database service or migration command is required. The default answer database is `categories.sqlite` alongside `DATABASE_PATH`. The site creates and seeds it on first boot. Set `CATEGORIES_DATABASE` for a different writable location and add it to the existing SQLite backup routine.

Use the Docker image workflow documented in [Game Room setup](../README.md). The existing proxy’s Game Room route also serves `/categories/`, `/categories/healthz` and `/api/categories`. Confirm the health route returns the expected image SHA and that the landing-page card opens the game. The same image rollback procedure applies. Keep a backup of the answer bank and avoid overwriting it during rollback.

Set `CATEGORIES_ADMINS` to a comma-separated list of **existing, owner-controlled Game Room account names** and restart the Game Room service. Check the names before adding them. Game Room allows players to register available usernames. Admin permissions are evaluated server-side and empty by default. The management page is at `/categories/admin`.

## State and scoring

Game Room runs one process. As in Quiz Master, rooms are held in memory and expire after three hours of host inactivity. The round keeps running while a player is offline. A guest reconnects with the returning tab’s saved seat token. Signed-in players can recover a seat with their account and room code. A process restart clears rooms, guest seats and per-round results. Completed signed-in multiplayer match summaries remain in Game Room history.

The server assigns the letter, start time and deadline, enforces every write and calculates all points. The browser polls the same-origin API and draws the timer from the latest server clock sample. The API returns only the requesting player’s draft answers and clues. Other players’ text, verdicts and examples are available through the results action once the round is over. The same entity can score once across a player’s categories, and matching canonical IDs within a category earn duplicate points. When several category fields resolve to the same ID, the first field submitted retains it until cleared or changed.

The bank uses SQLite indexes for exact normalized aliases and category/letter coverage. A spelling suggestion never changes the verdict. Per-seat, per-category, per-round and per-IP limits constrain probing. The API and public asset routes do not expose the wholesale answer bank. The versioned seed is available to people with access to the source repository, so the game is intended for friendly competition.

Word clues are derived from indexed accepted spellings and stored when the bank is seeded or edited. Authored clues are preferred. Requests are idempotent within the round and charge only when a clue is assigned. A category may run out of distinct clues for one player without charging another hint. Unknown released entries are counted for moderation and never accepted on the strength of a report.

## Rebuild and update data

Read [the source and licence register](SOURCES.md) before introducing a source. Python 3 with `openpyxl` is used only during preparation. Keep the upstream files outside the repository. GeoNames and other unversioned publisher URLs may return newer files. Preserve the input files if exact reproducibility against the recorded hashes matters.

```sh
uv run --no-project --with openpyxl==3.1.5 python site/categories/rebuild.py /path/to/source-cache --download
uv run --no-project --with openpyxl==3.1.5 python site/categories/rebuild.py /path/to/source-cache --verify
node site/categories/report.mjs
```

Review the new snapshot, the [coverage report](COVERAGE.md) and test results before committing changes. The bundled seed applies automatically to new SQLite files. For a whole-bank update, stop the site, back up the database and run `node site/categories/update.mjs /path/to/categories.sqlite` with the new bundle to review the planned changes. Add `--apply` to write the changes in a single transaction and restart the site. The updater preserves administrator overrides and lists upstream removals for review. For smaller edits, use the admin import with reviewed records. The importer accepts up to 500 records per transaction and updates existing canonical IDs without deleting entries omitted from a batch. Each record takes `id`, `name`, `categories`, `aliases`, `hints`, `description`, `source`, `scope`, `familiar`, `verified` and `enabled`. The admin export is an example record format and also includes a category list. Review changes to existing aliases and game categories before importing. Edits apply between rounds. A round uses consistent answer rules until its reveal, and a running match keeps its original category order.

## Verification

```sh
npm ci --prefix games/risk
npm ci --prefix site
npx --prefix site playwright install chromium
node --test site/*.test.mjs games/risk/*.test.mjs
npm run --prefix site test:categories-browser
```

The category test cases include a real answer and deliberate rejection for every default category, region and spelling rules, known aliases, timing, scoring, hint handling, private state, concurrency and imports. The factual cases are ready for independent human review. No independent review is recorded yet. Browser tests use desktop and mobile Chromium sessions, exercise network interruption and reload recovery, and check the admin permission boundary.
