# Island Hoteliers

An online 3D board game for two to five players. Buy land on a small tropical island, roll for building permits, put up hotels and charge rivals for every night they stay.

Island Hoteliers is an unofficial, fan-made game inspired by classic hotel-building board games such as Hotel Tycoon (Asmodee). It is not affiliated with or endorsed by Asmodee; all trademarks belong to their owners. No artwork, text or data from any commercial game is included.

## How to play

Select **Create game**, enter a name and share the four-letter code. Friends select **Join with code**. The host can add Easy, Medium, Hard or Extreme bots and choose who goes first. Select **Change** beside your character in the lobby to pick one of 13 drawn portraits.

The island has eight hotels:

| Hotel | Where |
|---|---|
| Lagoon Huts | stilt huts over the inner lagoon |
| Mango Grove | treehouses in the orchard |
| Ember Lodge | basalt lodges on the warm lava field |
| Driftwood Inn | cabins in the pine wood |
| Lighthouse Point | the lighthouse and keeper's cottage on the rocky cape |
| Harbour Heights | glass towers by the marina |
| Coral Terraces | stepped terraces on the west cliffs |
| Seashell Palace | shell domes in Pearl Bay |

On your turn roll the movement die and follow the road. Green spaces let you buy land next to the road. Blue spaces let you roll the permit die for one of your hotels: green builds at list price, double builds at twice the price, H builds everything left for free and red refuses. Orange spaces give one free building or facility. Red spaces give a free entrance. Crossing the payday gate pays $2,000. Crossing the signal gate lets you buy entrances for hotels you have started. Land on a rival's entrance and you roll for nights and pay the bill on their deed. Run out of money and your hotels go to auction. The last solvent player wins.

Choose **3D board** on the landing page to look around the island. The slider previews construction, **Ferry** and **Lagoon** jump the camera, and selecting a hotel opens its deed. Optional auctions (calling one on bank land, or selling a hotel before you roll) are house rules.

## Install on a phone

Open the game in Safari on iPhone and choose Share, then Add to Home Screen. On Android use Install app in the browser menu. Matches need a connection, even against bots.

## Development

Use Node 22 and npm. From the repository root run `npm ci`, `npm run build`, `npm test` and `npm start`. The server listens on port 8080 unless `PORT` says otherwise. After a build, `node apps/server/scripts/reconnect.mjs`, `five-seats.mjs` and `optional-auctions.mjs` exercise the WebSocket protocol. `npm run dev` starts the Vite dev server.

`docker compose up --build -d` runs the same build in a read-only container bound to `127.0.0.1:8080`. One Node process owns all room state, so restarting it ends active games. A disconnected player can resume from the same browser tab, and bots take over their turns after a grace period.

## Docs

- [Project overview](docs/PROJECT.md)
- [Rule decisions](docs/DECISIONS.md)
- [Board layout](docs/LAYOUT.md)
- [Network protocol](docs/PROTOCOL.md)
- [3D scene contract](docs/THREE-CONTRACT.md)
