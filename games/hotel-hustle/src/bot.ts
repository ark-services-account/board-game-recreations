import { LOOP, SITES, SQUARES, doorSquares, nightly, siteValue } from './shared.ts';
import type { Auction, Command } from './shared.ts';
import type { Random, Room, Seat } from './game.ts';
import { buildable, buyable, facilityReady } from './game.ts';

/** Squares ahead of `from`, counting Start as no square: 1 means the very next square. */
const ahead = (from: number, to: number) => from === 0 ? to : ((to - from + LOOP) % LOOP) || LOOP;

/** Cash a bot keeps back for rent it might have to pay. */
function reserve(room: Room, seat: Seat) {
  if (seat.bot === 'easy') return 800;
  let worst = 0;
  room.doors.forEach((site, square) => {
    const state = site >= 0 ? room.sites[site] : null;
    if (!state?.owner || state.owner === seat.id) return;
    const distance = ahead(seat.pos, square);
    if (distance <= 12) worst = Math.max(worst, nightly(site, state) * (distance <= 6 ? 4 : 2.5));
  });
  return Math.max(seat.bot === 'hard' ? 1500 : 2000, Math.round(worst));
}

/** How much nightly price a site gains per pound spent on its next `count` stages. */
function gain(room: Room, site: number, count: number) {
  const def = SITES[site];
  const state = room.sites[site];
  const cost = def.stages.slice(state.built, state.built + count).reduce((a, b) => a + b, 0);
  const before = state.built ? def.rates[state.built - 1] : 0;
  const after = def.rates[Math.min(def.rates.length, state.built + count) - 1];
  const doors = room.doors.filter(index => index === site).length;
  return ((after - before) * (1 + doors)) / Math.max(1, cost);
}

const pick = <T>(values: T[], rng: Random) => values[rng(values.length)];

function bestDoor(room: Room, seat: Seat, site: number, rng: Random) {
  const squares = doorSquares(site, room.doors);
  if (seat.bot === 'easy' || !squares.length) return squares.length ? pick(squares, rng) : -1;
  const rivals = room.players.filter(p => !p.out && p.id !== seat.id);
  const score = (square: number) => rivals.reduce((total, rival) => {
    const distance = ahead(rival.pos, square);
    return total + (distance <= 6 ? 3 : distance <= 12 ? 1.5 : 1);
  }, 0) + (SQUARES[square] === 'buy' || SQUARES[square] === 'permit' ? 0.2 : 0);
  return squares.sort((a, b) => score(b) - score(a))[0];
}

export function decide(room: Room, seat: Seat, rng: Random): Command | null {
  const turn = room.turn;
  if (!turn || turn.player !== seat.id) return null;
  const id = turn.id;
  const keep = reserve(room, seat);
  const owned = room.sites.flatMap((state, index) => state.owner === seat.id ? [index] : []);
  if (turn.phase === 'roll') return { type: 'roll', turn: id };
  if (turn.phase === 'debt') {
    const options = owned.filter(index => index !== turn.debt?.keep);
    if (!options.length) return null;
    if (seat.bot === 'easy') return { type: 'sell', turn: id, site: pick(options, rng) };
    // Sell what earns least for what it would fetch.
    const earn = (index: number) => (nightly(index, room.sites[index]) + 50) / siteValue(index, room.sites[index], room.doors);
    return { type: 'sell', turn: id, site: options.sort((a, b) => earn(a) - earn(b))[0] };
  }
  if (turn.phase !== 'act') return null;
  const kind = SQUARES[seat.pos];
  if (!turn.squareDone) {
    if (kind === 'buy') {
      const options = buyable(room, seat).filter(option => seat.cash - option.price >= (seat.bot === 'easy' ? 300 : keep * 0.6));
      if (options.length && (seat.bot !== 'easy' || rng(10) < 7)) {
        const choice = seat.bot === 'easy' ? pick(options, rng)
          : seat.bot === 'medium' ? options.sort((a, b) => SITES[b.site].land - SITES[a.site].land)[0]
          // Hard: forced buy-backs are bargains, then the site that pays most for the money.
          : options.sort((a, b) => (Number(Boolean(b.seller)) - Number(Boolean(a.seller))) ||
            (SITES[b.site].facilityRate / b.price) - (SITES[a.site].facilityRate / a.price))[0];
        return { type: 'buy', turn: id, site: choice.site };
      }
    }
    if (kind === 'permit') {
      const options = buildable(room, seat).flatMap(site => {
        const def = SITES[site];
        const state = room.sites[site];
        let best: { site: number; count: number; score: number } | null = null;
        for (let count = 1; count <= def.stages.length - state.built; count++) {
          const cost = def.stages.slice(state.built, state.built + count).reduce((a, b) => a + b, 0);
          const limit = seat.bot === 'hard' ? cost * 1.4 : cost;
          if (seat.cash - limit < keep * (seat.bot === 'easy' ? 0.3 : 0.7)) break;
          const score = gain(room, site, count) * (seat.bot === 'hard' ? count : 1);
          if (!best || score >= best.score) best = { site, count, score };
        }
        return best ? [best] : [];
      });
      if (options.length) {
        const choice = seat.bot === 'easy' ? pick(options, rng) : options.sort((a, b) => b.score - a.score)[0];
        return { type: 'permit', turn: id, site: choice.site, count: choice.count };
      }
    }
    if (kind === 'build') {
      const options = buildable(room, seat, true);
      if (options.length) {
        const value = (site: number) => {
          const state = room.sites[site];
          return state.built < SITES[site].stages.length ? SITES[site].stages[state.built] : SITES[site].facility.cost;
        };
        return { type: 'free-build', turn: id, site: seat.bot === 'easy' ? pick(options, rng) : options.sort((a, b) => value(b) - value(a))[0] };
      }
    }
    if (kind === 'door') {
      const options = owned.filter(site => room.sites[site].built > 0 && doorSquares(site, room.doors).length);
      if (options.length) {
        const site = seat.bot === 'easy' ? pick(options, rng) : options.sort((a, b) => nightly(b, room.sites[b]) - nightly(a, room.sites[a]))[0];
        return { type: 'door', turn: id, site, square: bestDoor(room, seat, site, rng), paid: false };
      }
    }
  }
  for (const site of turn.doors ?? []) {
    if (!doorSquares(site, room.doors).length || seat.cash - SITES[site].entrance < keep * 0.5) continue;
    return { type: 'door', turn: id, site, square: bestDoor(room, seat, site, rng), paid: true };
  }
  for (const site of facilityReady(room, seat)) {
    if (seat.cash - SITES[site].facility.cost >= keep * (seat.bot === 'easy' ? 0.4 : 1)) return { type: 'facility', turn: id, site };
  }
  return null;
}

/** The next bid a bot would make in an auction, or 0 to stay out. */
export function bidFor(room: Room, seat: Seat, auction: Auction, rng: Random) {
  const state = room.sites[auction.site];
  const value = siteValue(auction.site, state, room.doors);
  const factor = seat.bot === 'easy' ? 0.35 + rng(30) / 100 : seat.bot === 'medium' ? 0.7 : 0.85;
  const cap = Math.min(Math.floor(value * factor), seat.cash - reserve(room, seat) / 2);
  const high = auction.high?.amount ?? 0;
  const step = high < 2000 ? 100 : high < 8000 ? 250 : 500;
  const next = Math.ceil((high + step) / 50) * 50;
  return next <= cap ? next : 0;
}
