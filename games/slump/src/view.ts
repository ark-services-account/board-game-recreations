import { COMPANIES, FEE, GRACE_MS, LOTS, SETTINGS, TURN_TIMES, displayCode, money, signed } from './shared.ts';
import type { Activity, Settings, Snapshot, Summary } from './shared.ts';
import { TRACK, TOP, buyPrice, sellPrice, spotStop } from './track.ts';

export const safe = (value: unknown) => String(value).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const disabled = (value: boolean) => value ? ' disabled' : '';
const pressed = (value: boolean) => ' aria-pressed="' + value + '"';
const button = (action: string, label: string, css = 'secondary', lock = false) =>
  `<button type="button" class="${css}" data-do="${action}"${disabled(lock)}>${label}</button>`;

export function header(code: string, live: boolean, sound: boolean, reduced: boolean) {
  return `<header class="top"><div class="top-inner">
    <a class="brand" href="/" aria-label="Market Floor home"><span aria-hidden="true" class="mark">▥</span> MARKET FLOOR</a>
    <nav aria-label="Game options">
      ${code ? `<span class="connection ${live ? 'live' : ''}" role="status"><i></i>${live ? 'Live' : 'Reconnecting'}</span>` : ''}
      ${button('guide', 'How to Play', 'quiet')}
      <button class="quiet" data-do="sound"${pressed(sound)}>Sound ${sound ? 'on' : 'off'}</button>
      <button class="quiet" data-do="motion"${pressed(reduced)}>Reduced motion</button>
    </nav></div></header>`;
}

export function landing(mode: string, code: string, name: string, loading: boolean, boardMode: boolean) {
  return `<main id="main" class="landing">
    <section class="hero-copy"><p class="kicker">A tabletop market game</p>
      <h1>Market<br>Floor<span>.</span></h1>
      <p class="intro">Trade five companies, move the market, and see who leaves the floor with the biggest portfolio.</p>
      <div class="join-tabs" aria-label="Room entry">
        <button data-do="create-mode"${pressed(mode === 'create')}>Create Game</button>
        <button data-do="join-mode"${pressed(mode === 'join')}>Join Game</button>
      </div>
      ${mode ? `<form id="entry" class="entry" autocomplete="off">
        ${mode === 'join' ? `<label>Room code<input name="code" placeholder="XXX-XXX" value="${safe(code)}" maxlength="20" autocapitalize="characters" required></label>` : ''}
        <label>Display name<input name="name" value="${safe(name)}" maxlength="24" placeholder="Your name" required></label>
        <button class="primary"${disabled(loading)}>${loading ? 'Connecting…' : mode === 'join' ? 'Join room' : 'Open lobby'} <span aria-hidden="true">↗</span></button>
      </form>` : '<p class="small facts">2–8 players <span>·</span> Private invite codes</p>'}
      <p id="message" class="message" role="status"></p>
    </section>
    <section class="hero-board" aria-label="Market board preview">
      <div class="hero-label"><span>THE EXCHANGE</span><span>FIVE LISTINGS</span></div>
      ${boardMode ? '<div id="board-slot" class="hero-canvas"></div>' : `<div class="preview-companies">${COMPANIES.map((c, i) =>
        `<div class="company-${i}"><span>${c.symbol}</span><strong>${c.name}</strong><small>${c.ticker} · £100</small></div>`).join('')}</div>`}
      <div class="hero-label hero-bottom"><span>PRICE PEG ○</span><span>MOMENTUM PEG ◇</span></div>
    </section>
  </main>`;
}

function roster(room: Snapshot, showWealth = false) {
  return `<ul class="roster">${room.players.map(p => `<li><span class="presence ${p.online ? 'on' : ''}" aria-hidden="true"></span>
    <strong>${safe(p.name)}${p.id === room.you ? ' (you)' : ''}</strong>${p.id === room.host ? '<span class="host-tag">Host</span>' : ''}
    <small>${p.online ? 'Connected' : 'Away'}</small>${showWealth ? `<b>${money(p.wealth)}</b>` : ''}</li>`).join('')}</ul>`;
}

function result(room: Snapshot) {
  if (!room.result) return '';
  const { winners, wealth, reason, rounds } = room.result;
  const names = winners.map(id => safe(room.players.find(p => p.id === id)?.name ?? '')).join(' &amp; ');
  return `<div class="result"><p class="kicker">${room.phase === 'lobby' ? 'Previous match' : 'Final bell'}</p>
    <h2 data-testid="winner">${names} ${winners.length > 1 ? 'share the win' : 'wins'}</h2>
    <p>${money(wealth)} · Round ${rounds} · ${reason === 'target' ? 'Target reached' : 'Round limit reached'}</p></div>`;
}

function hostButton(room: Snapshot, now: number, locked: boolean) {
  const host = room.players.find(p => p.id === room.host);
  return room.you !== room.host && host?.awaySince != null && now >= host.awaySince + GRACE_MS
    ? button('claim', 'Take over as host', 'secondary', locked) : '';
}

export function lobby(room: Snapshot, settings: Settings, dirty: boolean, locked: boolean, now: number) {
  const host = room.you === room.host;
  const field = (name: 'cash' | 'target' | 'rounds', label: string) =>
    `<label>${label}<input name="${name}" type="number" min="${SETTINGS[name][0]}" max="${SETTINGS[name][1]}"
      value="${Number.isNaN(settings[name]) ? '' : settings[name]}" required ${host ? '' : 'readonly'}></label>`;
  return `<main id="main" class="room-page">
    <div class="section-head"><div><p class="kicker">Private room</p><h1>Trading lobby</h1></div>${button('home', 'Back to home', 'quiet')}</div>
    ${result(room)}
    <div class="lobby-grid"><section class="panel invite"><p class="kicker">Room code</p><p class="code" data-testid="room-code">${displayCode(room.code)}</p>
      <div class="row">${button('copy-code', 'Copy code')}${button('copy-link', 'Copy invite link')}</div>
      ${room.summary ? button('latest-close', 'Previous round summary') : ''}
      <p class="small">Share the code or link to invite up to 7 friends.</p>
      <h2>Seats <span class="muted">${room.players.length} / 8</span></h2>${roster(room)}${hostButton(room, now, locked)}</section>
    <section class="panel"><h2>Match settings</h2>
      <form id="settings"><div class="settings-grid">
        ${field('cash', 'Starting cash (£)')}${field('target', 'Target wealth (£)')}${field('rounds', 'Maximum rounds')}
        <label>Turn time<select name="seconds"${disabled(!host)}>${TURN_TIMES.map(time =>
          `<option value="${time}" ${time === settings.seconds ? 'selected' : ''}>${time ? time + ' seconds' : 'Untimed'}</option>`).join('')}</select></label>
        <label>Market news<select name="news"${disabled(!host)}>${['standard', 'calm', 'volatile'].map(pace =>
          `<option value="${pace}" ${pace === (settings.news ?? 'standard') ? 'selected' : ''}>${pace[0].toUpperCase() + pace.slice(1)}</option>`).join('')}</select></label>
      </div>${host ? `<div class="row"><button class="secondary"${disabled(locked || !dirty)}>Save settings</button>
        <span id="settings-hint" class="small">${dirty ? 'Save changes before starting.' : ''}</span></div>` : ''}</form>
      <div class="lobby-start">${host ? `${button('start', 'Start match ↗', 'primary', locked || dirty || room.players.length < 2)}
        <p class="small">${room.players.length < 2 ? 'Invite at least one more player.' : 'Starting locks settings and seats.'}</p>`
        : '<p class="small">The host will start the match when the group is ready.</p>'}</div>
    </section></div><p id="message" class="message" role="status"></p></main>`;
}

export function portfolio(room: Snapshot, id = room.you, inDialog = true) {
  const you = room.players.find(p => p.id === id)!;
  return `<section class="panel portfolio"><h2${inDialog ? ' id="dialog-title"' : ''}>${id === room.you ? 'Your portfolio' : safe(you.name) + '’s portfolio'}</h2>
    <div class="balances"><div><span>Cash</span><strong data-testid="cash">${money(you.cash)}</strong></div>
      <div><span>Total wealth</span><strong data-testid="wealth">${money(you.wealth)}</strong></div></div>
    <progress value="${you.wealth}" max="${room.settings.target}" aria-label="Progress towards target wealth"></progress>
    <p class="small target">${money(room.settings.target)} target</p>
    <table><thead><tr><th scope="col">Company</th><th scope="col">Lots</th><th scope="col">Value</th></tr></thead><tbody>
      ${COMPANIES.map((c, i) => `<tr class="company-${i}"><th scope="row"><span>${c.symbol}</span> ${c.ticker}</th>
        <td data-testid="holding-${i}">${you.lots[i]}</td><td>${money(you.lots[i] * room.stocks[i].price)}</td></tr>`).join('')}
    </tbody></table></section>`;
}

export function tradeAmounts(room: Snapshot, company: number, side: 'buy' | 'sell', quantity: number) {
  const stock = room.stocks[company];
  const you = room.players.find(p => p.id === room.you)!;
  const gross = quantity * (side === 'buy' ? buyPrice(stock) : sellPrice(stock));
  const after = you.cash + gross * (side === 'buy' ? -1 : 1) - FEE;
  const valid = Number.isInteger(quantity) && quantity > 0 && quantity <= LOTS && after >= 0 &&
    quantity <= (side === 'buy' ? stock.supply : you.lots[company]);
  return { gross, after, valid };
}

export function tradePanel(room: Snapshot, company: number, side: 'buy' | 'sell', quantity: number, canTrade: boolean, orderOpen = true) {
  const firm = COMPANIES[company];
  const stock = room.stocks[company];
  const you = room.players.find(p => p.id === room.you)!;
  const { gross, after, valid } = tradeAmounts(room, company, side, quantity);
  const traveller = stock.traveller;
  return `<section id="trade-panel" class="panel trade company-${company}">
    <div class="company-head"><span class="company-symbol">${firm.symbol}</span><div><h2${traveller === undefined ? '' : ' id="dialog-title"'}>${firm.name}</h2><p class="small">${firm.ticker} · ${firm.sector}</p></div></div>
    <dl class="stats"><div><dt>Spot price</dt><dd>${money(stock.price)}</dd></div><div><dt>${traveller === undefined ? 'Momentum' : 'Traveller stop'}</dt><dd>${traveller === undefined ? signed(stock.momentum) : TRACK[traveller]}</dd></div>
    <div><dt>Buy price</dt><dd>${money(buyPrice(stock))}</dd></div><div><dt>Sell price</dt><dd>${money(sellPrice(stock))}</dd></div>
    <div><dt>Available shares</dt><dd>${stock.supply} / ${stock.total ?? LOTS}</dd></div><div><dt>Your shares</dt><dd>${you.lots[company]}</dd></div></dl>
    ${traveller === undefined ? '' : `<p class="market-momentum small">News momentum <b>${signed(stock.momentum)}</b></p>`}
    ${!orderOpen ? canTrade ? button('open-order', 'Trade shares', 'primary') : '<p class="small">Trading opens on your turn.</p>' : `
    <form id="trade"><div class="row toggle"><button type="button" data-do="buy"${pressed(side === 'buy')}>Buy</button><button type="button" data-do="sell"${pressed(side === 'sell')}>Sell</button></div>
      <label>Quantity<input name="quantity" inputmode="numeric" type="number" min="1" max="${stock.total ?? LOTS}" value="${Number.isNaN(quantity) ? '' : quantity}" required></label>
      <dl class="bill"><div><dt>Gross amount</dt><dd id="gross">${quantity > 0 ? money(gross) : '—'}</dd></div><div><dt>Order fee</dt><dd>${money(FEE)}</dd></div>
        <div><dt>Cash after order</dt><dd id="after">${quantity > 0 ? money(after) : '—'}</dd></div></dl>
      <button class="primary" id="review"${disabled(!valid || !canTrade)}>Review ${side}</button>
      <p class="small" id="trade-hint">${!canTrade ? 'Trading opens on your turn.' : valid ? '' : 'Check your cash, holdings and exchange supply.'}</p>
    </form>`}</section>`;
}

function historyItems(items: Activity[], players: Snapshot['players']) {
  return items.map(item => `<li><span class="log-round">R${item.round || '–'}</span>
    <div><p>${safe(item.text)}</p>${item.summary ? `<button class="text-button" data-do="summary" data-value="${item.seq}">View round close</button>
      <p class="small">${item.summary.stocks.map((s, i) => COMPANIES[i].ticker + ' ' + money(s.old) + ' → ' + money(s.price) +
        (s.dividend ? ' · ' + money(s.dividend) + '/lot' : '')).join(' / ')}</p>
      <p class="small">${item.summary.players.filter(player => player.payout > 0).map(player =>
        safe(players.find(p => p.id === player.id)?.name ?? 'Player') + ' received ' + money(player.payout)).join(' · ') || 'No dividends paid'}</p>` : ''}</div></li>`).join('');
}

export function matchView(room: Snapshot, older: Activity[], allHistory: boolean, company: number, side: 'buy' | 'sell',
  quantity: number, locked: boolean, pending: boolean, boardMode: boolean, orbit: boolean, now: number, animate: boolean) {
  const active = room.players.find(p => p.id === room.turn?.player);
  const canTrade = !locked && active?.id === room.you && (room.turn?.deadline == null || room.turn.deadline > now);
  const roll = room.activity.find(item => item.roll)?.roll;
  const title = room.phase === 'finished' ? 'Match complete' : room.phase === 'closing' ? 'Market closed'
    : active?.id === room.you ? 'Your turn' : (active?.name ?? '') + '’s turn';
  return `<main id="main" class="room-page match-page">
    <div class="section-head"><div><p class="kicker">Room ${displayCode(room.code)}</p><h1>The exchange</h1></div>
      <div class="row">${button('copy-link', 'Copy invite link', 'quiet')}${button('home', 'Back to home', 'quiet')}</div></div>
    ${result(room)}
    <section class="turn-bar"><div><span class="kicker">Round ${room.round} / ${room.settings.rounds}</span>
      <h2 data-testid="turn-status">${safe(title)}</h2></div><span id="clock" class="clock" aria-label="Time remaining"></span>
      <div class="row turn-actions">
        ${pending ? '<span class="small" role="status">Awaiting confirmation…</span>' : ''}
        ${room.phase === 'playing' ? button('roll', 'Roll &amp; End Turn', 'primary', !canTrade) : ''}
        ${room.phase === 'closing' || room.phase === 'finished' ? button('latest-close', 'Round summary') : ''}
        ${room.phase === 'finished' && room.host === room.you ? button('rematch', 'Rematch', 'primary', locked) : ''}
        ${room.host === room.you && room.turn?.deadline === null && active?.awaySince != null && now >= active.awaySince + GRACE_MS
          ? button('skip', 'Skip disconnected seat', 'secondary', locked) : ''}${hostButton(room, now, locked)}
      </div></section><p id="message" class="message" role="status"></p>
    <div class="play-grid"><div class="board-column">
      <section class="panel floor"><div class="board-head"><div><h2>Market board</h2><p class="small">Round-close price and live momentum</p></div>
        <button class="secondary" data-do="view"${pressed(!boardMode)}>${boardMode ? '2D view' : '3D view'}</button></div>
        ${boardMode ? `<div class="board-wrap"><div id="board-slot"></div>
          <div class="zoom" aria-label="Board camera"><button data-do="out" aria-label="Zoom out">−</button>
          <button data-do="in" aria-label="Zoom in">+</button><button data-do="orbit"${pressed(orbit)}>Orbit</button>
          <button data-do="reset">Reset view</button></div></div>` : ''}
        <div class="company-list ${boardMode ? '' : 'flat'}" aria-label="Select company">
          ${COMPANIES.map((firm, i) => `<button class="company-card company-${i}" data-do="company" data-value="${i}"${pressed(company === i)}>
            <span><i>${firm.symbol}</i> ${firm.ticker}</span><span class="company-name">${firm.name}</span>
            <strong data-testid="price-${i}">${money(room.stocks[i].price)}</strong>
            <span class="movement ${room.stocks[i].momentum < 0 ? 'down' : ''}">◇ ${signed(room.stocks[i].momentum)} momentum</span>
          </button>`).join('')}
        </div>
        ${roll ? `<div class="dice ${animate ? 'throw' : ''}" role="status"><span aria-hidden="true">⚄</span>
          Last roll <strong>${COMPANIES[roll.company]?.name ?? 'Whole market'} · ${signed(roll.movement)}</strong></div>` : ''}
      </section>
      <section class="panel activity"><h2>Activity history</h2><ol>${historyItems([...room.activity, ...older], room.players)}</ol>
        ${!allHistory && room.activity.length >= 40 ? button('older', 'Load earlier activity') : ''}
      </section></div>
    <aside class="side-column">${tradePanel(room, company, side, quantity, canTrade)}${portfolio(room, room.you, false)}
      <section class="panel"><h2>Players</h2>${roster(room, true)}</section></aside></div></main>`;
}

export function closeView(room: Snapshot, summary: Summary) {
  const you = summary.players.find(p => p.id === room.you);
  const change = you ? you.after - you.before : 0;
  const event = summary.event;
  return `<p class="kicker">Market news · Round ${summary.round}</p><h2 id="dialog-title">Market close</h2>
    <p><b>${safe(event.name)}</b></p>
    ${event.selected ? `<ul class="news-effects">${event.selected.map(i => `<li><b>${COMPANIES[i].name}</b>
      <span>${signed(event.applied[i])} momentum${event.called?.[i] !== event.applied[i] ? ' (capped from ' + signed(event.called![i]) + ')' : ''}</span></li>`).join('') ||
      '<li>No companies moved.</li>'}</ul>`
      : `<p>${COMPANIES[event.company]?.name ?? 'Whole market'} · ${signed(event.movement)} momentum</p>`}
    <table class="close-table"><thead><tr><th scope="col">Company</th><th scope="col">Old</th><th scope="col">New</th><th scope="col">Per lot</th></tr></thead>
    <tbody>${summary.stocks.map((s, i) => `<tr class="company-${i}"><th scope="row"><span>${COMPANIES[i].symbol}</span> ${COMPANIES[i].ticker}</th>
      <td>${money(s.old)}</td><td class="${s.price > s.old ? 'gain' : s.price < s.old ? 'loss' : ''}">${money(s.price)}</td>
      <td>${money(s.dividend)}${s.rate ? ' · ' + s.rate + '%' : ''}</td></tr>`).join('')}</tbody></table>
    ${you ? `<div class="close-person"><p>Your dividend <strong>${money(you.payout)}</strong></p>
      <p>Your wealth <strong>${money(you.before)} → ${money(you.after)}</strong> <span class="${change < 0 ? 'loss' : 'gain'}">(${signed(change)} GBP)</span></p></div>` : ''}`;
}

const stops = [...TRACK].reverse();

export function tableView(room: Snapshot, older: Activity[], allHistory: boolean, locked: boolean,
  pending: boolean, now: number, animate: boolean) {
  const you = room.players.find(player => player.id === room.you)!;
  const active = room.players.find(player => player.id === room.turn?.player);
  const canTrade = !locked && active?.id === room.you && (room.turn?.deadline == null || room.turn.deadline > now);
  const roll = room.activity.find(item => item.roll)?.roll;
  const title = room.phase === 'finished' ? 'Match complete' : room.phase === 'closing' ? 'Market closed'
    : active?.id === room.you ? 'Your turn' : (active?.name ?? '') + '’s turn';
  const inOrder = (room.order ?? room.players.map(player => player.id)).map(id => room.players.find(player => player.id === id)!);
  const split = Math.ceil(inOrder.length / 2);
  const seats = (players: typeof room.players) => players.map(player => {
    const i = room.players.indexOf(player);
    const turn = player.id === active?.id;
    return `<button class="seat seat-${i}${turn ? ' current' : ''}" type="button" data-do="portfolio" data-value="${safe(player.id)}"
      ${turn ? 'aria-current="true"' : ''} aria-label="${safe(player.name)} portfolio, ${money(player.cash)} cash${turn ? ', current turn' : ''}">
      <span class="person" aria-hidden="true"><i></i></span><b>${safe(player.name)}</b><small>${money(player.cash)}</small>
      ${turn ? '<strong class="seat-status">Rolling</strong>' : player.online ? '' : '<strong class="seat-status">Away</strong>'}
    </button>`;
  }).join('');

  return `<main id="main" class="room-page game-table">
    <div class="table-heading"><div><p class="kicker">Room ${displayCode(room.code)}</p><h1>The exchange</h1></div>
      <div class="row">${button('copy-link', 'Invite', 'quiet')}${button('home', 'Leave table', 'quiet')}</div></div>
    ${result(room)}
    <p id="message" class="message" role="status"></p>
    <div class="table-grid">
      <section class="table-main" aria-labelledby="market-board-title">
        <div class="table-caption"><h2 id="market-board-title">Market board</h2>
          ${button('market-news', 'Market news', 'news-card')}</div>
        <div class="board-seating">
          <div class="seat-bank" aria-label="Players on the left">${seats(inOrder.slice(0, split))}</div>
          <div class="trading-board" data-testid="trading-board">
            <div class="track-axis" aria-hidden="true"><span class="track-heading">Spot</span>
              ${stops.map(label => `<span class="axis-stop ${label.includes('%') ? 'dividend-band' : label === 'Halt' ? 'halt-band' : label === 'Breakout' ? 'breakout-band' : ''}">${label === 'Breakout' ? '↑' : label}</span>`).join('')}
              <span class="track-footer">GBP</span>
            </div>
            ${COMPANIES.map((firm, i) => {
              const stock = room.stocks[i];
              const parent = spotStop(stock.price);
              const traveller = stock.traveller;
              return `<button class="market-lane company-${i}" data-do="company" data-value="${i}"
                aria-label="${firm.name}, ${money(stock.price)} spot, ${stock.supply} shares available" aria-haspopup="dialog">
                <span class="track-heading"><i>${firm.symbol}</i><b>${firm.ticker}</b></span>
                ${stops.map((label, row) => {
                  const stop = TOP - row;
                  return `<span aria-hidden="true" class="lane-stop${label === 'Halt' ? ' halt-band' : ''}${label.includes('%') ? ' dividend-band' : ''}${stop === TOP ? ' breakout-band' : ''}">
                    ${stop === parent ? `<i class="track-peg parent-peg" data-peg="p${i}" data-stop="${stop}"></i>` : ''}
                    ${stop === traveller ? `<i class="track-peg traveller-peg" data-peg="t${i}" data-stop="${stop}"></i>` : ''}</span>`;
                }).join('')}
                <strong class="track-footer" data-testid="price-${i}">${money(stock.price)}</strong></button>`;
            }).join('')}
          </div>
          <div class="seat-bank" aria-label="Players on the right">${seats(inOrder.slice(split).reverse())}</div>
        </div>
        <div class="board-key"><span><i class="track-peg parent-peg"></i> Parent</span><span><i class="track-peg traveller-peg"></i> Traveller</span></div>
      </section>
      <aside class="table-rail">
        <section class="panel wallet">
          <button class="secondary" data-do="portfolio" data-value="${safe(room.you)}">Your portfolio</button>
          <div class="balances"><div><span>Cash</span><strong data-testid="cash">${money(you.cash)}</strong></div>
            <div><span>Wealth</span><strong data-testid="wealth">${money(you.wealth)}</strong></div></div>
          <progress value="${you.wealth}" max="${room.settings.target}" aria-label="Progress towards target wealth"></progress>
          <p class="small target">${money(room.settings.target)} target</p>
        </section>
        <section class="panel activity"><h2>Activity history</h2><ol>${historyItems([...room.activity, ...older], room.players)}</ol>
          ${!allHistory && room.activity.length >= 40 ? button('older', 'Load earlier activity') : ''}</section>
      </aside>
    </div>
    <section class="table-turn" aria-label="Turn controls">
      <div class="turn-copy"><span class="kicker">Round ${room.round} / ${room.settings.rounds}</span>
        <h2 data-testid="turn-status">${safe(title)}</h2><span id="clock" class="clock"></span></div>
      ${roll && roll.die ? `<div class="table-dice${animate ? ' throw' : ''}" role="status" aria-label="Last roll ${COMPANIES[roll.company].name}, ${roll.die}">
        <span class="colour-die company-${roll.company}">${COMPANIES[roll.company].symbol}</span><b class="number-die">${roll.die}</b></div>` : ''}
      <div class="row turn-actions">
        ${pending ? '<span class="small" role="status">Sending…</span>' : ''}
        ${room.phase === 'playing' ? button('roll', 'Roll dice', 'primary', !canTrade) : button('latest-close', 'Round summary')}
        ${room.phase === 'finished' && room.host === room.you ? button('rematch', 'Rematch', 'primary', locked) : ''}
        ${room.host === room.you && room.turn?.deadline === null && active?.awaySince != null && now >= active.awaySince + GRACE_MS
          ? button('skip', 'Skip disconnected seat', 'secondary', locked) : ''}${hostButton(room, now, locked)}
      </div>
    </section>
  </main>`;
}

export const tableGuide = `<h2 id="dialog-title">How to Play</h2><ol class="rules">
  <li><b>Take your seat.</b> The opening rolls set the turn order. Tap any player to see their cash, shares and wealth.</li>
  <li><b>Trade on your turn.</b> Tap a coloured lane for its spot, buy and sell prices. The exchange starts each company with one more share than the number of players. Buy at spot plus £5, sell at spot minus £5, and pay £2 per order.</li>
  <li><b>Roll two dice.</b> The colour picks a company and the number moves its traveller up one to six spaces. A traveller skips over a halt if it would land there. The parent marks the spot price.</li>
  <li><b>Breakout closes the round.</b> Keep taking turns until a traveller passes 20%. A breakout raises its parent two stops. Any dividend stop raises its parent one stop and pays the shown percentage of the last spot. A traveller below those stops drops its parent one stop, or two if it stood still.</li>
  <li><b>Read the news.</b> At close a card applies momentum within −4 to +4. Each applied point adds or removes one spot step, and each positive applied point pays £3 more per share. Spot stays between £20 and £200; all travellers return to their parents.</li>
  <li><b>Finish on top.</b> The richest player wins when someone reaches the target or the last round closes. Ties share the win.</li>
</ol>`;

export const guide = `<h2 id="dialog-title">How to Play</h2><ol class="rules">
  <li><b>Take a seat.</b> Invite 2–8 players. The host sets starting cash, target wealth, round limit and turn time. All five companies open at £100 with 24 exchange lots each.</li>
  <li><b>Trade on your turn.</b> Buy or sell whole lots at the displayed price. Each confirmed order costs £2. You can place several orders, limited by cash, holdings and exchange inventory.</li>
  <li><b>Roll to close your turn.</b> One die picks a company or the whole market. The other moves momentum by −2, −1, 0, +1, +1 or +2, bounded at −4 to +4. When time expires, the exchange rolls for you.</li>
  <li><b>Watch the market close.</b> After everyone rolls, one market event changes momentum. Prices move £10 per point, bounded at £20 to £300. Each positive point pays £3 per lot. Momentum resets and the next player in the rotation opens the next round after a 12-second market break.</li>
  <li><b>Win on wealth.</b> Cash plus the current value of your holdings is your wealth. At close, the richest player wins if anyone reaches the target or the round limit is reached. Exact ties share the win.</li>
  <li><b>Rejoin on the same browser.</b> Your seat and holdings stay in the room. After 60 seconds marked away, a connected player can claim an absent host’s controls. In an untimed match, the host can skip an absent player’s turn after the same grace period.</li>
</ol>`;
