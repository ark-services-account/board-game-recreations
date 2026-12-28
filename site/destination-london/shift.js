import { message } from './classic.js'
import { stopNumber, label, esc, shift, stopName } from './common.js'
export const shiftRules = `
<p><b>Destination London · River shift</b> is a house game. Finish with the most money. Equal balances share the win.</p>
<h3>Read your tickets</h3>
<p>Everyone leaves the Paddington taxi rank with £300, three fuel vouchers and three private fares. Tap a ticket to see the destination and swipe to browse. Visit the smaller “via” stop along the way for a £25 tip. It’s optional.</p>
<h3>Roll and drive</h3>
<p>Play in seat order. Roll one die, then choose a highlighted road or open Routes. Amber marks your preview. Tap Drive to commit. Each pip moves one square. Follow the arrows on one-way roads. A six gives another turn.</p>
<p>You stop at the first destination in your hand, even with pips left. Collect every matching fare and spend one fuel voucher for the stop. Each paid ticket is replaced while the deck lasts. You can share squares.</p>
<h3>Fuel and lights</h3>
<p>Passing through Victoria or Tower Hill fills your tank to five before payment at £5 a voucher. With no fuel, the next fare uses £50 roadside service. Charges can put you in debt. Finish on a traffic light to draw a card. A second extra turn on the same roll does not stack.</p>
<h3>Back to the rank</h3>
<p>There are eight tickets per driver, up to 36 in total. When the deck and your hand are empty, finish a roll exactly on the taxi rank. The first cab home earns £250 and ends the shift.</p>
<p>Drag to pan, pinch to zoom and twist to turn. Hold a landmark to inspect it. Rejoin a saved room within 30 days. Hosts can skip a driver after a minute offline.</p>`
function value(g, id, amount, tip) {
  if (!g.classic) return amount + (tip ? 25 : 0)
  return g.players.find((p) => id in p.payments)?.payments[id] ?? amount
}
export function ticket(g, id) {
  const j = shift.tickets[id],
    tip = g.players[g.me]?.stamped?.includes(id) || g.players.some((p) => p.payments?.[id] > j.amount)
  return `<button class="ticket fareSlip" data-ui="card:${id}"><span>${g.classic ? `<i class="stopNo">${stopNumber(id)}</i>` : ''}${label(j.dropoff)}</span><small>${g.distances?.[id] != null ? g.distances[id] + ' away' : 'Paid'} <strong>£${value(g, id, j.amount, tip)}</strong></small></button>`
}
export function front(g, id, btn, tool, models = false) {
  const j = shift.tickets[id],
    p = g.players[g.me],
    tip = p?.stamped?.includes(id) || g.players.some((player) => player.payments?.[id] > j.amount),
    held = p?.hand?.includes(id)
  return `<article class="fare postcard"><small>DESTINATION LONDON · ${g.classic ? 'FARE' : id}</small>
 ${g.classic ? `<div class="stamp"><i class="stopNo">${stopNumber(id)}</i></div>` : ''}
 <h2>${label(j.dropoff)}</h2>
 <strong>£${value(g, id, j.amount, tip)}</strong>
 <p>${g.classic ? (held ? 'Return one fuel voucher' : 'Fare settled') : tip ? '✓ £25 tip secured' : 'Via ' + label(j.pickup) + ' · £25 optional tip'}</p>
 ${held ? '<p>' + (g.distances[id] === 0 ? 'Leave and return to collect.' : g.distances[id] + ' squares by the shortest route.') + '</p>' : ''}
 <div class="row">${btn('inspect:' + j.dropoff, 'Inspect stop', 'pin', 'grow')}${models ? btn('landmark:' + j.dropoff, 'View 3D', 'focus', 'grow') : ''}</div></article>
 <div class="row">${held ? tool('prev', 'Previous destination', 'back') : ''}${btn('close', 'Back to board', '', 'gold grow')}${held ? tool('next', 'Next destination', 'right') : ''}</div>`
}
export function routeHint(o) {
  const extras = [
    o.signal ? 'Traffic light' : '',
    o.service ? 'Garage' : '',
    o.stamps ? 'Via tip' : '',
  ].filter(Boolean)
  return [
    o.via.length + ' sq',
    o.remaining ? o.remaining + ' to ' + stopName(o.goal) : 'Arrive',
    ...extras,
  ].join(' · ')
}
export function shiftPanel(g, { btn, tool, face, title, chosen, turn, host, collapsed, controls }) {
  const p = g.players[g.actor],
    me = g.players[g.me]
  const head =
    btn('menu', title, 'menu', 'brand', 'aria-label="Destination London menu"') +
    '<div class="row">' +
    btn('pile', g.remaining + ' left', 'card', 'round') +
    btn('players', 'Drivers', 'people', 'round') +
    '</div>'
  if (g.phase === 'results') return [head, btn('results', 'View results', 'people', 'gold finished')]
  const instruction = g.classic
    ? message(g, chosen, turn)
    : g.roll
      ? turn
        ? chosen.remaining
          ? 'Towards ' + stopName(chosen.goal) + ' · ' + chosen.remaining + ' left'
          : 'Stop at ' + stopName(chosen.to)
        : 'Choosing a route'
      : !p.handCount
        ? 'Return to the rank · exact roll'
        : turn
          ? p.fuel <= 1
            ? 'Low fuel · Victoria or Tower Hill'
            : 'Roll to reach a destination'
          : label(p.node)
  const body = `<div class="dock shift">
 <div class="turn between">${face(p)}<div class="grow" aria-live="polite"><small>${turn ? 'Your turn' : esc(p.name) + (p.online ? '' : ' · Offline')} · ${g.roll ? (g.roll.flex ? 'Bonus drive' : 'Rolled ' + (g.roll.faces?.join(' + ') || g.roll.die)) : 'Round ' + g.round}</small><b>${instruction}</b></div>
 ${tool('collapse', collapsed ? 'Expand controls' : 'Collapse controls', collapsed ? 'up' : 'down')}</div>
 ${
   collapsed
     ? ''
     : `<div class="shiftBody">
 <div class="moves street">${turn ? controls(p, chosen) : btn('log', g.log.at(-1) ? esc(g.log.at(-1)) : 'Turn log', 'book', 'plain lastMove')}</div>
 ${me?.hand.length ? '<div class="hand">' + me.hand.map((id) => ticket(g, id)).join('') + '</div>' : ''}
 <div class="between wallet">${me ? btn('dashboard', '£' + me.score + ' · Fuel ' + me.fuel + (me.bonus ? ' incl. ' + me.bonus + ' bonus' : '/5'), 'wallet', 'plain') : btn('players', 'Watching', 'people', 'plain')}
 ${host && g.skip ? btn('skip', 'Skip offline turn') : btn('log', 'Log', 'book', 'plain')}
 ${tool('rules', 'How to play', 'map')}</div></div>`
 }
 </div>
 ${g.paused ? '<div class="paused panel"><h2>Game paused</h2>' + (host ? btn('resumeGame', 'Resume', 'play', 'gold') : 'Waiting for the host') + '</div>' : ''}`
  return [head, body]
}
