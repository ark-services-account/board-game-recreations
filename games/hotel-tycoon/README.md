# Hotel Tycoon

> Unofficial fan-made game. No publisher affiliation or endorsement. See the [disclaimer](../../DISCLAIMER.md).

Choose a character and share a four-character lobby code. Two to five players can join, including bots. Choose a plot before rolling for planning, then confirm an affordable number of buildings or decline. H finishes the remaining buildings free. Leisure facilities are separate.

## Running a table

Use Node 22 or newer. Run `npm ci`, `npm run build`, `npm test` and `npm start`. Set BASE_PATH at build and runtime for a subdirectory. The server listens on port 8080 and exposes /healthz and the prefixed /ws socket. Seats can rejoin the same running process. Restarting clears rooms.

## Edition files

The repository and image exclude commercial artwork and data. Tests use the original Island Hoteliers sample economy. For the full visual experience mount your own edition read-only at /app/web/dist/edition in the image or copy it to web/dist/edition after a local build. Keep it outside version control. The server reads data.json on startup and serves the same configuration to browsers. Use REQUIRE_EDITION=1 in production.

The JSON contains DEEDS, TRACK and CROSSINGS using the identifiers in packages/game-data. The cards directory holds H01.jpg through H08.jpg. The textures directory holds board.jpg, H01 through H04, H06 through H08, P03, P06, P09 and P28 as JPEGs. Layout and atlas coordinates are in web/src/three. Files served to players are visible to their browsers. Only supply material you have permission to use.
