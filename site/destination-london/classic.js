import { artwork } from './atlas.js'
let mapSrc
import { data, label, esc, colours, myGoals } from './common.js'
const board = data.classic
export const classicRules = `
<p><b>Destination London · Classic</b> follows the photographed board. Match the numbered red stops with the numbers on your cards. Obscured divisions, small attraction labels, fares and the traffic deck are reconstructed. The online rule transcription may differ from this printing.</p>
<h3>Start at the rank</h3><p>Each driver has £300, three fuel cards, a clean licence, a log book and three private destinations. The server rolls for first place and breaks ties. See Log for the rolls. Play proceeds in seat order.</p>
<h3>Roll, choose, drive</h3><p>Tap the die. Amber shows the preview and mint shows possible stops. Tap Routes or a lit square, then Drive. Follow one-way arrows. Reach a ticket and stop even with pips left. The bank pays you and replaces your ticket while the deck lasts. Tap a ticket to locate it.</p>
<p>A six gives another turn. Open Your taxi before rolling to buy Turbo Taxi for £150. It gives you two dice and another turn for doubles. A light draws a traffic card after any fare. Four speeding cards mean 12 points and a £200 licence renewal.</p>
<h3>Fuel and money</h3><p>Spend one voucher per fare stop. Choose Garage in Routes and stop there to buy fuel at £5 each up to five. Bonus vouchers are extra. With one voucher, Express fare is saved for a future turn. Empty? Request a £50 voucher from another driver. They can refuse. The game offers emergency fuel only if everyone is empty.</p>
<p>A £200 log book loan covers a shortfall automatically. Repay it from Your taxi. Any remaining loan is settled before scoring. If you can’t pay, you’re out.</p>
<h3>Meeting another taxi</h3><p>Land on another cab to send it back to the rank. If someone stops on your destination you may reveal it, move there and charge them the fare. Claiming costs fuel and returns their taxi to the rank.</p>
<h3>End of the shift</h3><p>Once your tickets and the deck are empty, roll exactly to the rank for £250. This ends the game. Highest eligible balance wins. Equal winners share victory.</p>
<p>House conventions include automatic settlement of bills, exact return on a normal roll, service stops, shared ties and no repeated squares during a drive. The blue markings are visible on the print. Their special function is unverified.</p>`
export const can = (g, action) => g.options.some((o) => o.action === action)
export function controls(g, p, chosen, btn) {
  const buttons = {
    express: 'Express fare',
    claim: 'Claim fare',
    bump: 'Send back',
    sell: 'Sell · £50',
    decline: 'Decline',
    request: 'Ask for fuel',
    wait: 'Wait',
    rescue: 'Fuel · £50',
    fuel: 'Fuel · £5',
  }
  if (!chosen)
    return (
      Object.entries(buttons)
        .filter(([k]) => can(g, k))
        .map(([k, t]) => btn(k, t, '', k === 'decline' || k === 'wait' ? 'secondary' : 'gold'))
        .join('') +
      (can(g, 'roll') ? btn('roll', p.turbo ? 'Roll dice' : 'Roll die', 'dice', 'gold dice') : '')
    )
  return (
    btn('route', 'Routes (' + g.plans.length + ')', 'map', 'secondary') +
    btn('drive', 'Drive ' + chosen.via.length, 'right', 'gold')
  )
}
export function message(g, chosen, turn) {
  const p = g.players[g.actor]
  if (g.offer) {
    const who = esc(g.players[g.offer.driver].name)
    if (!turn) return 'Waiting for a decision'
    if (g.offer.type === 'sell') return who + ' needs one fuel card'
    if (g.offer.type === 'claim') return who + ' landed on ' + label(g.players[g.offer.driver].node)
    return 'Another cab is on your square'
  }
  if (!turn) return label(p.node)
  if (chosen)
    return (
      (chosen.service
        ? 'Garage'
        : chosen.remaining
          ? 'Towards ' + label(chosen.goal) + ' · ' + chosen.remaining + ' left'
          : 'Stop at ' + label(chosen.to)) + (chosen.signal ? ' · Lights' : '')
    )
  if (!p.fuel) return p.node === 'garage' ? 'Buy fuel to continue' : 'Out of fuel'
  if (can(g, 'fuel')) return 'Garage · Buy up to ' + (5 - p.fuel + (p.bonus || 0)) + ' vouchers'
  if (!p.handCount) return 'Return to the rank · exact roll'
  return p.conserve && p.fuel === 1
    ? 'Saving last voucher'
    : p.fuel === 1
      ? 'Last voucher · Aim for the garage'
      : p.turbo
        ? 'Turbo Taxi · Doubles roll again'
        : 'Roll to reach a destination'
}
export function garage(g, btn, ticket) {
  const p = g.players[g.me]
  return `<div class="papers"><div><b>Driving licence</b><div class="licence">${[0, 3, 6, 9].map((k, i) => '<b>' + (p.points > k ? '3 pts' : ['DES', 'TIN', 'ATI', 'ON'][i]) + '</b>').join('')}</div></div><div><b>Log book</b><p>${p.loan ? '£200 outstanding' : 'Clear'}</p></div></div>
 <p>£${p.score} · ${p.fuel} fuel · ${p.points}/12 points${p.out ? ' · Out of play' : ''}${p.double ? ' · Double fare' : ''}${p.miss ? ' · Next fare unpaid' : ''}</p>
 ${can(g, 'conserve') ? btn('conserve', p.conserve ? 'Collect the next fare' : 'Save last voucher this turn', 'card', 'wide') : ''}
 ${can(g, 'repay') ? btn('repay', 'Repay £200', 'check', 'wide') : ''}
 ${p.turbo ? '<p>Turbo Taxi · Two dice</p>' : can(g, 'turbo') ? btn('turbo', 'Buy Turbo Taxi · £150', 'plus', 'gold wide') : '<p>Turbo Taxi costs £150. Buy it before you roll.</p>'}
 <p>Refuel at the garage in the top right. Each voucher costs £5. With one voucher you can choose to keep it and forgo a fare this turn.</p>
 <div class="hand">${p.hand.map(ticket).join('')}</div>
 <p>${p.completed} paid tickets</p><div class="offers">${p.delivered.map(ticket).join('')}</div>
 ${btn('locate:' + g.me, 'Find my taxi', 'focus', 'wide')}`
}
export function map(g, selected, via) {
  const goals = myGoals(g)
  const xy = (id) => board.squares[id].at.map((v, i) => v * 31.5 + (i ? 224 : 385))
  const ends = new Set(g.plans.map((o) => o.to))
  const captions = []
  const caption = (id) => {
    const [x, y] = xy(id)
    const text = label(id),
      width = Math.min(159, text.length * 8.7 + 8)
    const cx = Math.max(52 + width / 2, Math.min(718 - width / 2, x))
    const cy = [-17, 26, -36, 45, -55, 64]
      .map((offset) => y + offset)
      .find(
        (ty) =>
          ty > 20 &&
          ty < 439 &&
          captions.every(([u, v, w]) => Math.abs(ty - v) > 17 || Math.abs(u - cx) > (w + width) / 2),
      )
    if (!cy) return ''
    captions.push([cx, cy, width])
    return `<text x="${cx - x}" y="${cy - y}" textLength="${width - 6}" lengthAdjust="spacingAndGlyphs" style="font-size:14px;paint-order:stroke;stroke:white;stroke-width:4px">${esc(text)}</text>`
  }
  mapSrc ??= 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(artwork(board, 3, true))
  return `<svg viewBox="49 6 672 436" role="group" aria-label="London board">
 <image href="${mapSrc}" x="49" y="6" width="672" height="436"/>
 ${Object.keys(board.squares)
   .map((id) => {
     const [x, y] = xy(id),
       target = goals.includes(id) || id === selected
     const cars = g.players.filter((p) => p.node === id)
     const key = ends.has(id) ? 'square:' + id : 'inspect:' + id
     const color = via?.includes(id)
       ? '#ff9e17'
       : ends.has(id)
         ? '#44ffbc'
         : target
           ? '#c52328'
           : 'transparent'
     return `<g transform="translate(${x} ${y})" data-ui="${key}" tabindex="0" role="button" aria-label="${esc(label(id))}">
 <circle r="9" fill="transparent" stroke="${color}" stroke-width="3"/>
 ${target ? caption(id) : ''}
 ${cars.map((p, i) => '<circle cx="' + (i * 9 - 4 * (cars.length - 1)) + '" r="9" stroke="white" stroke-width="2" fill="' + colours[p.colour] + '"/>').join('')}</g>`
   })
   .join('')}</svg>`
}
