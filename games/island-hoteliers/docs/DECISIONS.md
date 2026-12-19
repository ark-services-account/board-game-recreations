# Rule decisions

Where a rule could be read more than one way, these are the choices the engine makes. Code comments refer to them by number.

1. **Frontage.** Each space fronts the hotels on either side of the road, except along striped edges. `packages/game-data/src/track.ts` lists the frontage for every index. See LAYOUT.md.
2. **Start counting.** The start space is index 0. You can pass it or land on it, it pays nothing, and rolling from it moves exactly the die value through 1..29 and back to 0.
3. **Payday gate.** A player whose move crosses the gate between spaces 6 and 7 collects $2,000. If the game started with three to five players and only two remain, the payment stops. A two-player game keeps it.
4. **Permit die.** Three green faces allow building at list price, red refuses, H completes every remaining building for free and 2 allows building at double price. The planning rules below govern approval.
5. **Signal gate entrances.** On crossing the gate between spaces 24 and 25, the player may buy one entrance for each owned hotel with at least one building, paying the entrance price to the bank. The marker goes on any vacant space that hotel fronts (not a striped edge), one marker per space. A hotel can collect several entrances over the game from crossings and free-entrance spaces.
6. **Stays.** Landing on a space with a rival's entrance means a stay: roll a separate die for nights and pay the bill for the hotel's current stage, then resolve the space's own action. Hotels without an entrance on that space charge nothing.
7. **Occupied spaces.** If another plane is on the target space, move on to the first empty space and resolve there. Entrance markers and deeds never block movement.
8. **Repurchase.** On a buy space fronting a rival hotel with no buildings, the visitor may pay the repurchase price to the owner, who must sell. Once a hotel has a building it is protected.
9. **Debt.** Bare sites are auctioned first, then developed ones, in ascending land price. Bids rise in $100 steps. The winner takes the site with its buildings and entrances. A site nobody bids on returns empty to the bank. This repeats while the player is in debt and still owns something. A player with no money and no property is out.
10. **Claims.** The server settles stays and gate income automatically, so nobody can miss a claim. Entrance offers appear at the signal gate. Every optional action can be declined.
11. **First player.** The lobby suggests the youngest player and defaults to the first seat. Play then follows seating order.
12. **Money.** The 3D cash piles show five denominations. The server tracks exact balances and gives change automatically.

## Auction house rules

A player offered bank land may call an auction instead of buying. Everyone can bid, including the player who called it. An owner may also offer a hotel for sale before rolling; the seller cannot bid and keeps the hotel if nobody bids. A voluntary sale returns to the seller's turn. Debt sales keep their own rules (see 9).

## Planning rules

Up to five players can join; everyone starts with $12,000. On a permit space, choose one unfinished hotel before rolling. There is no minimum balance. Green and double show the actual prices before the player commits. The player can decline or buy as many buildings as they can afford, in build order. Approval never forces an auction. H builds all remaining stages for free; the leisure facility is bought separately. Free-build spaces still grant one building, or the facility of a completed hotel.
