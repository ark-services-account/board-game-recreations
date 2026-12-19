# Rules engine

Import `start(players, mode)`, `act(g, index, action)` and `botAction(g)` from
`./engine.mjs`. Mount the private edition module at `./edition/edition.mjs`
before running or testing. It supplies names, links, regions, missions and
their matching machine-readable goals.

Pass 2–6 players in turn order with name, unique integer color (red, blue,
green, yellow, purple, black from zero) and bot (empty string, easy, medium
or hard). The first seat starts. The returned state is JSON. Keep the deck,
discard, other hands and other missions private. Never forward bot proposals
to clients before applying them. The server must authenticate the seat.
`act` mutates the state or throws Error on illegal input. `botAction` proposes
one action for the current bot without changing the game.

| Phase | Action fields | Effect |
| --- | --- | --- |
| setup | type choose, slot 0–4 | Secret Mission only. Select one of five eligible face-down cards from the shuffled pool. |
| setup | type claim, to | Only for saved rooms already in a manual draft. |
| setup | type muster, allocation | Submit an array of 42 counts, one per territory, summing to the full reserve. All players must finish before the first turn. |
| deploy | type place, allocation | Place all current reinforcements at once using the same format. |
| deploy | type trade, cards [i,j,k] | Three distinct zero-based hand indices. Mandatory at five or more cards before placing armies. |
| deploy | type deploy, to, n | Place 1 through left on a friendly territory. Attack starts automatically at zero. |
| attack | type attack, from, to, n | Roll 1–3 dice against an adjacent enemy. Leave at least one army behind. The turn pauses until defence. |
| defend | type defend, n | Only the target owner may roll one or two blue dice, limited by the garrison. Ties favour defence. |
| move | type move, n | Transfer minMove through board[battle.from].n − 1 total armies. Until then the defeated territory has zero armies and its new owner. |
| attack | type next | Enter fortify. |
| fortify | type fortify, from, to, n | Move once to a friendly neighbour, leaving at least one behind, then end the turn. |
| fortify | type next | End without moving. |

Territories and seats are zero-based. Board entries are {owner,n}. The last
battle stores from, to, attacker and defender seat indices, descending red
and blue dice, lostRed and lostBlue. Game fields include turn (seat),
turnNumber and round (one-based), left, phase, minMove, conquered (earned a card),
trades (global set count), winner (null until over). Player fields include
cards, mission (display string), eliminatedBy (seat or null) and stats
(turns started, reinforcements awarded including trades, battles initiated,
conquests, kills and losses in armies, eliminations, trades and cards drawn).

## Rule choices

The reference archive lacks an authenticated complete manual. We use the
[later UK rules and optional escalating sets](https://www.kent.ac.uk/smsas/personal/odl/riskfaq.htm)
with these conventions for online play.

* Shuffle territory ownership with equal counts (within one). Any surplus lands go to randomly chosen seats. Each player manually distributes their full army with at least one on each land. Each seat starts with 40/35/30/25/20
  armies for 2/3/4/5/6 players. Two players duel directly without neutrals.
* Each turn awards max(3, floor(territories / 3)) plus full region bonuses.
  Card IDs are territory indices, with −1 wild. ID modulo 3 gives the symbol
  (infantry, cavalry, artillery). Trade three alike or three different,
  wilds substituting freely. Sets pay 4, 6, 8, 10, 12, 15, then five more
  each time. The first owned territory in the submitted set gets two extra
  armies, once per set. Captured hands wait until next turn for trading.
  One card is drawn at turn end after any conquests. Discards recycle.
* world requires eliminating all rivals. quick is a house race to 24
  territories. mission uses the private objectives, including for duels
  as an extension. Unused colours are excluded. Own colours are excluded before selection. Losing the target to another player switches the objective to 24.
  Victory is checked on your own turn, including after fortification.
