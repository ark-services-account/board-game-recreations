# WebSocket protocol (client ↔ server)

Single port app: the Node server serves the built web client at `/` and accepts WebSocket at `/ws`.
All messages are JSON `{ t: <type>, ... }`. The optional game_state.animationMs field delays the next visual decision until rolls and flights have settled. Rejoining clients receive the latest state immediately. The server is authoritative: it runs the engine, the
lobby, and all bots, and broadcasts state + event streams. Clients send intents only.

## Client → server

| t | payload | notes |
|---|---|---|
| `create_lobby` | `{ name }` | reply `lobby_joined` with generated 4-char access CODE |
| `join_lobby` | `{ code, name, resumeToken? }` | join by shared access code; error `lobby_error` if full/unknown |
| `set_avatar` | `{ avatar }` | own seat before the game starts, integer from 0 to 12 |
| `leave_lobby` | `{}` | |
| `add_bot` | `{ difficulty: "easy"|"medium"|"hard"|"extreme" }` | host only; fills an empty slot |
| `remove_slot` | `{ seat }` | host only, before start |
| `start_game` | `{ firstSeatId? }` | host only; needs 2–5 seats filled |
| `roll` | `{}` | current human seat's turn |
| `act` | `{ action: Intent }` | resolve the pending decision (see below) |
| `auction_bid` | `{ amount }` or `{ pass: true }` | during any auction |
| `chat` | `{ text }` | optional lobby/table chat, broadcast as `chat` |

## Intents (`act.action`)

- `{ kind: "auction", hotelId }` opens bidding on an eligible bank plot.
- `{ kind: "sell", hotelId }` offers an owned hotel before rolling.

- `{ kind: "buy", hotelId }` — buy/repurchase one fronted plot on a buy space.
- `{ kind: "skip" }` — decline any offered action (buy space with no affordable deed, etc.).
- `{ kind: "declare_build", plotId }` selects an unfinished hotel and rolls the permit die. H completes all remaining buildings for free. Red ends planning.
- Green and double return `pending = { kind: "approve_build", plotId, face, costs }`. Each entry in `costs` is the cumulative amount for the next one, two or more buildings at the rolled price. The client may preview the quote without spending.
- `{ kind: "approve_build", count }` commits an affordable quantity on the selected hotel. A skip declines the quote at no cost. Clients cannot change the hotel or reroll at this stage.
- `{ kind: "free_build", plotId }` — choose which eligible owned plot receives the free building.
- `{ kind: "entrance", hotelId, spaceIndex? }` — place an entrance (yellow-crossing purchase or free
  entrance landing); server validates vacancy + stripe rules; `spaceIndex` optional (auto-pick).
- `{ kind: "facility", hotelId }` buys a completed hotel?s leisure facility before rolling.
- `{ kind: "done" }` — no decision pending / acknowledge.

## Server → client

| t | payload | notes |
|---|---|---|
| `lobby_state` | `{ code, seats: Seat[], hostSeat }` | seat = `{ id, name, kind: "human"|"bot", difficulty?, color, avatar? }` |
| `lobby_joined` | `{ selfSeatId, code, resumeToken }` | |
| `lobby_error` | `{ message }` | |
| `game_state` | `{ state: GameState }` | full authoritative snapshot (see engine types); sent on join and after every mutation |
| `events` | `{ events: GameEvent[] }` | ordered animation-relevant events since last snapshot |
| `decision_request` | `{ pending: PendingDecision, deadlineMs? }` | what the current player may do now |
| `chat` | `{ seatId, name, text }` | |

## GameEvent kinds (drive 3D animation + HUD log)

`dice_rolled { seatId, movement?: number, permit?: PermitFace, nights?: number }`,
`piece_moved { seatId, from, to, path: number[] }`, `bank_paid { seatId?, amount, toBank? }`,
`stay_bill { payerSeatId, ownerSeatId, hotelId, nights, amount }`, `land_bought { seatId, hotelId, price }`,
`repurchase { buyerSeatId, sellerSeatId, hotelId, price }`, `building_added { seatId, hotelId, stage }`,
`facility_added { seatId, hotelId }`, `entrance_placed { seatId, hotelId, spaceIndex, paid }`,
`crossing { landmark: "red"|"yellow", seatId, amount? }`, `auction_open { source, hotelId, sellerSeatId, minBid }`,
`auction_result { source, hotelId, winnerSeatId|null, price, cleared }`, `player_eliminated { seatId }`,
`game_over { winnerSeatId }`, `turn_started { seatId }`.

## Lobby rules

- Access code: 4 uppercase letters/digits, unique, server-generated; shareable.
- 2–5 seats per lobby; humans + bots mixed allowed; bots only added/removed by host before start.
- Host chooses the opening seat. The default is the first seat.
- Store the private resume token in sessionStorage. Only send it to restore an existing seat. On lobby_left clear the saved session.