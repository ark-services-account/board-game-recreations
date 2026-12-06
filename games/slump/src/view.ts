import { COMPANIES, FEE, GAME_NAME, GRACE_MS, SETTINGS, TURN_TIMES, displayCode, money, signed } from './shared.ts';
import type { Activity, Settings, Snapshot, Stock, Summary } from './shared.ts';
import { NEWS_STOPS, TOP, TRACK, dividendAt, isSlump, stopOf } from './track.ts';

export const safe = (value: unknown) => String(value).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const disabled = (value: boolean) => value ? ' disabled' : '';
const pressed = (value: boolean) => ' aria-pressed="' + value + '"';
const button = (action: string, label: string, css = 'secondary', lock = false, value = '') =>
  `<button type="button" class="${css}" data-do="${action}"${value ? ` data-value="${safe(value)}"` : ''}${disabled(lock)}>${label}</button>`;
export const stopName = (stop: number) => /^\d+$/.test(TRACK[stop]) ? '£' + TRACK[stop] : TRACK[stop] === 'News' ? 'Market news' : TRACK[stop];
const plural = (n: number, word: string) => n + ' ' + word + (n === 1 ? '' : 's');
const logo = '<span class="logo" aria-hidden="true"><i></i><i></i><i></i></span>';

export function header(code: string, live: boolean, sound: boolean, reduced: boolean) {
  return `<header class="top"><div class="top-inner">
    <a class="brand" href="/" aria-label="${GAME_NAME} home">${logo}<span>${GAME_NAME}</span></a>
    <nav aria-label="Game options">
      ${code ? `<span class="connection ${live ? 'live' : ''}" role="status"><i></i>${live ? 'Live' : 'Reconnecting'}</span>` : ''}
      ${button('guide', 'How to Play', 'quiet')}
      <button class="quiet" data-do="sound"${pressed(sound)}>Sound ${sound ? 'on' : 'off'}</button>
      <button class="quiet" data-do="motion"${pressed(reduced)}>Reduced motion</button>
    </nav></div></header>`;
}

export function landing(mode: string, code: string, name: string, loading: boolean, boardMode: boolean) {
  return `<main id="main" class="landing">
    <section class="hero-copy">
      <p class="kicker">The family stock-market board game</p>
      <h1>Boom <span>&amp;</span> Slump</h1>
      <p class="intro">Buy share certificates, roll the dice and ride six companies up the board. Watch out for the slumps.</p>
      <div class="join-tabs" aria-label="Room entry">
        <button data-do="create-mode"${pressed(mode === 'create')}>Create Game</button>
        <button data-do="join-mode"${pressed(mode === 'join')}>Join Game</button>
      </div>
      ${mode ? `<form id="entry" class="entry" autocomplete="off">
        ${mode === 'join' ? `<label>Room code<input name="code" placeholder="XXX-XXX" value="${safe(code)}" maxlength="20" autocapitalize="characters" required></label>` : ''}
        <label>Display name<input name="name" value="${safe(name)}" maxlength="24" placeholder="Your name" required></label>
        <button class="primary"${disabled(loading)}>${loading ? 'Connecting…' : mode === 'join' ? 'Join room' : 'Open lobby'}</button>
      </form>` : '<p class="facts">2–8 players · Phones, tablets and computers · No sign-up</p>'}
      <p id="message" class="message" role="status"></p>
    </section>
    <section class="hero-board" aria-label="Board preview">
      ${boardMode ? '<div id="board-slot" class="hero-canvas"></div>' : `<div class="hero-flat">${flatBoard(null, -1)}</div>`}
    </section>
    <section class="steps" aria-label="How it works">
      <div><b>1</b><h2>Buy certificates</h2><p>Tap a company to fan out its share certificates. Every company has one more certificate than there are players.</p></div>
      <div><b>2</b><h2>Roll two dice</h2><p>The colour die picks a company and the number die moves its traveller peg up the board. Land on a slump and it drops six rows.</p></div>
      <div><b>3</b><h2>Cash in at the close</h2><p>When a traveller reaches 20%, the market closes. Shares in the 5%, 10% and 20% rows pay £5, £10 or £20 each.</p></div>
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
    <div class="section-head"><div><p class="kicker">Private room</p><h1>Lobby</h1></div>${button('home', 'Back to home', 'quiet')}</div>
    ${result(room)}
    <div class="lobby-grid"><section class="panel invite"><p class="kicker">Room code</p><p class="code" data-testid="room-code">${displayCode(room.code)}</p>
      <div class="row">${button('copy-code', 'Copy code')}${button('copy-link', 'Copy invite link')}</div>
      ${room.summary ? button('latest-close', 'Last market close') : ''}
      <p class="small">Share the code or link to invite up to 7 friends.</p>
      <h2>Players <span class="muted">${room.players.length} / 8</span></h2>${roster(room)}${hostButton(room, now, locked)}</section>
    <section class="panel"><h2>Match settings</h2>
      <form id="settings"><div class="settings-grid">
        ${field('cash', 'Starting cash (£)')}${field('target', 'Target wealth (£)')}${field('rounds', 'Maximum rounds')}
        <label>Turn time<select name="seconds"${disabled(!host)}>${TURN_TIMES.map(time =>
          `<option value="${time}" ${time === settings.seconds ? 'selected' : ''}>${time ? time + ' seconds' : 'No time limit'}</option>`).join('')}</select></label>
      </div>${host ? `<div class="row"><button class="secondary"${disabled(locked || !dirty)}>Save settings</button>
        <span id="settings-hint" class="small">${dirty ? 'Save changes before starting.' : ''}</span></div>` : ''}</form>
      <p class="small">Each company will have ${room.players.length + 1} share certificates (one more than the number of players).</p>
      <div class="lobby-start">${host ? `${button('start', 'Start match', 'primary', locked || dirty || room.players.length < 2)}
        <p class="small">${room.players.length < 2 ? 'Invite at least one more player.' : 'Starting locks the settings and the seats.'}</p>`
        : '<p class="small">The host will start the match when everyone is in.</p>'}</div>
    </section></div><p id="message" class="message" role="status"></p></main>`;
}

export function portfolio(room: Snapshot, id = room.you) {
  const you = room.players.find(p => p.id === id)!;
  return `<section class="portfolio"><h2 id="dialog-title">${id === room.you ? 'Your portfolio' : safe(you.name) + '’s portfolio'}</h2>
    <div class="balances"><div><span>Cash</span><strong data-testid="cash">${money(you.cash)}</strong></div>
      <div><span>Total wealth</span><strong data-testid="wealth">${money(you.wealth)}</strong></div></div>
    <progress value="${you.wealth}" max="${room.settings.target}" aria-label="Progress towards target wealth"></progress>
    <p class="small target">${money(room.settings.target)} target</p>
    <table><thead><tr><th scope="col">Company</th><th scope="col">Shares</th><th scope="col">Value</th></tr></thead><tbody>
      ${COMPANIES.map((c, i) => `<tr class="firm-${i}"><th scope="row"><span class="chip-dot"></span> ${c.name}</th>
        <td data-testid="holding-${i}">${you.lots[i]}</td><td>${money(you.lots[i] * room.stocks[i].price)}</td></tr>`).join('')}
    </tbody></table></section>`;
}

export type Confirm = { company: number; side: 'buy' | 'sell'; card: number } | null;

/** The share certificates for one company, fanned out like a hand of cards. */
export function certificates(room: Snapshot, company: number, canTrade: boolean, confirm: Confirm, front: number) {
  const firm = COMPANIES[company];
  const stock = room.stocks[company];
  const you = room.players.find(p => p.id === room.you)!;
  const cards: { owner: string | null; mine: boolean }[] = [];
  for (let i = 0; i < stock.supply; i++) cards.push({ owner: null, mine: false });
  for (let i = 0; i < you.lots[company]; i++) cards.push({ owner: you.name, mine: true });
  for (const player of room.players) {
    if (player.id === room.you) continue;
    for (let i = 0; i < player.lots[company]; i++) cards.push({ owner: player.name, mine: false });
  }
  const n = cards.length;
  const mid = (n - 1) / 2;
  const owners = room.players.filter(p => p.lots[company] > 0)
    .map(p => (p.id === room.you ? 'you own ' : safe(p.name) + ' owns ') + p.lots[company]);
  const cost = stock.price + FEE;
  const traveller = stock.traveller;
  const pay = dividendAt(traveller);
  return `<section class="certs firm-${company}">
    <div class="certs-head"><span class="badge" aria-hidden="true">${firm.symbol}</span>
      <div><h2 id="dialog-title">${firm.name}</h2>
      <p class="small">Price <b data-testid="cert-price">${money(stock.price)}</b> · Traveller on ${stopName(traveller)}${pay ? ' (pays £' + pay + ' a share at the close)' : ''}</p></div></div>
    <p class="certs-count" data-testid="cert-count"><b>${stock.supply} of ${stock.total}</b> certificates available${owners.length ? ' · ' + owners.join(' · ') : ''}</p>
    <div class="fan" data-n="${n}" role="list" aria-label="${firm.name} share certificates">
      ${cards.map((card, i) => {
        const x = i - mid;
        const confirming = confirm && confirm.company === company && confirm.card === i;
        const state = card.owner === null ? 'free' : card.mine ? 'mine' : 'taken';
        const action = state === 'free' ? `<button class="corner-btn buy" data-do="cert-buy" data-value="${i}"${disabled(!canTrade || you.cash < cost)}
            aria-label="Buy certificate ${i + 1} for ${money(stock.price)}">Buy<small>${money(stock.price)}</small></button>`
          : state === 'mine' ? `<button class="corner-btn sell" data-do="cert-sell" data-value="${i}"${disabled(!canTrade)}
            aria-label="Sell certificate ${i + 1} for ${money(stock.price)}">Sell<small>${money(stock.price)}</small></button>`
          : `<span class="corner-owner">${safe(card.owner)}</span>`;
        return `<div class="cert ${state}${confirming ? ' confirming' : ''}${i === front ? ' front' : ''}" role="listitem" data-x="${x}" data-z="${i === front || confirming ? 50 : i}"
          aria-label="Certificate ${i + 1} of ${n}, ${state === 'free' ? 'available' : 'owned by ' + safe(card.owner)}">
          <div class="cert-face">
            <div class="cert-corner">${action}</div>
            <div class="cert-ribbon">${firm.name}</div>
            <div class="cert-seal"><span>${firm.symbol}</span></div>
            <p class="cert-title">Share Certificate</p>
            <p class="cert-text">One ordinary share</p>
            <p class="cert-no">No. ${i + 1} of ${n}</p>
            ${state === 'taken' ? `<p class="cert-stamp">Owned by ${safe(card.owner)}</p>` : state === 'mine' ? '<p class="cert-stamp mine">Yours</p>' : ''}
          </div>
          ${confirming ? `<div class="cert-confirm">
            <p><b>${confirm!.side === 'buy' ? 'Buy' : 'Sell'} 1 share</b></p>
            <dl><div><dt>Price</dt><dd>${money(stock.price)}</dd></div><div><dt>Fee</dt><dd>${money(FEE)}</dd></div>
            <div><dt>Cash after</dt><dd data-testid="cash-after">${money(you.cash + (confirm!.side === 'buy' ? -stock.price : stock.price) - FEE)}</dd></div></dl>
            <button class="primary" data-do="cert-confirm">Confirm ${confirm!.side}</button>
            <button class="text-button" data-do="cert-cancel">Cancel</button></div>` : ''}
        </div>`;
      }).join('')}
    </div>
    <p class="small certs-hint">${canTrade ? 'Tap Buy or Sell in the corner of a certificate. Each trade costs a £2 fee.'
      : room.phase === 'playing' ? 'You can buy and sell on your turn.' : 'Trading opens when the next round starts.'}</p>
  </section>`;
}

function historyItems(items: Activity[], players: Snapshot['players']) {
  return items.map(item => `<li class="log-${item.type}"><span class="log-round">R${item.round || '–'}</span>
    <div><p>${safe(item.text)}</p>${item.summary ? `<button class="text-button" data-do="summary" data-value="${item.seq}">View market close</button>
      <p class="small">${item.summary.players.filter(player => player.payout > 0).map(player =>
        safe(players.find(p => p.id === player.id)?.name ?? 'Player') + ' received ' + money(player.payout)).join(' · ') || 'No dividends paid'}</p>` : ''}</div></li>`).join('');
}

const laneHead = (i: number) => `<span class="lane-head"><b>${COMPANIES[i].letter}</b><i>${COMPANIES[i].symbol}</i></span>`;

/** The flat board: works without WebGL and on very small screens. */
export function flatBoard(stocks: Stock[] | null, selected: number) {
  const rows = Array.from({ length: TOP + 1 }, (_, r) => TOP - r);
  const rowLabel = (stop: number) => {
    const label = TRACK[stop];
    const css = isSlump(stop) ? 'slump' : label.includes('%') ? 'band' : label === 'News' ? 'news' : label === 'Bankrupt' ? 'bust' : stop === 10 ? 'par' : '';
    const text = label === 'News' ? 'MARKET NEWS' : label === 'Bankrupt' ? 'BUST' : stop === 10 ? 'PAR 100' : label.toUpperCase();
    return `<span class="row-label ${css}">${text}</span>`;
  };
  return `<div class="flat-board" data-testid="trading-board" aria-hidden="true">
    <div class="flat-col labels"><span class="lane-head"></span>${rows.map(rowLabel).join('')}<span class="lane-foot"></span></div>
    ${COMPANIES.map((firm, i) => {
      const stock = stocks?.[i];
      const parent = stock ? stopOf(stock.price) : 10;
      const traveller = stock ? stock.traveller : 10;
      return `<button class="flat-col lane firm-${i}${selected === i ? ' picked' : ''}" data-do="company" data-value="${i}" tabindex="-1">
        ${laneHead(i)}
        ${rows.map(stop => `<span class="cell${isSlump(stop) ? ' slump' : ''}${TRACK[stop].includes('%') ? ' band' : ''}${NEWS_STOPS.includes(stop) ? ' news' : ''}">
          ${isSlump(stop) ? '<em class="arrows">↓↓</em>' : NEWS_STOPS.includes(stop) ? '<em class="c-mark"></em>' : '<em class="hole"></em>'}
          ${stop === parent ? `<i class="peg price-peg" data-peg="p${i}" data-stop="${stop}"></i>` : ''}
          ${stop === traveller ? `<i class="peg traveller-peg" data-peg="t${i}" data-stop="${stop}"></i>` : ''}</span>`).join('')}
        <span class="lane-foot">${firm.letter}</span></button>`;
    }).join('')}
    <div class="flat-col labels right"><span class="lane-head"></span>${rows.map(rowLabel).join('')}<span class="lane-foot"></span></div>
  </div>`;
}

export function gameView(room: Snapshot, shown: Stock[], older: Activity[], allHistory: boolean, locked: boolean,
  pending: boolean, now: number, boardMode: boolean, orbit: boolean, selected: number) {
  const you = room.players.find(player => player.id === room.you)!;
  const active = room.players.find(player => player.id === room.turn?.player);
  const yourTurn = active?.id === room.you;
  const canTrade = !locked && yourTurn && (room.turn?.deadline == null || room.turn.deadline > now);
  const title = room.phase === 'finished' ? 'Match complete' : room.phase === 'closing' ? 'Market closed'
    : yourTurn ? 'Your turn' : (active?.name ?? '') + '’s turn';
  const inOrder = room.order.map(id => room.players.find(player => player.id === id)).filter(p => p !== undefined);
  const skip = room.host === room.you && active && active.id !== room.you && active.awaySince != null && now >= active.awaySince + GRACE_MS;
  return `<main id="main" class="room-page game">
    <section class="turn-strip${yourTurn && room.phase === 'playing' ? ' mine' : ''}" aria-label="Turn">
      <div class="turn-copy"><span class="kicker">Round ${room.round} of ${room.settings.rounds} · Room ${displayCode(room.code)}</span>
        <h1 data-testid="turn-status">${safe(title)}</h1>
        <span id="clock" class="clock"></span>
        ${pending ? '<span class="small" role="status">Sending…</span>' : yourTurn && room.phase === 'playing' ? '<span class="small">Buy or sell, then roll.</span>' : ''}</div>
      <div class="row turn-actions">
        ${room.phase === 'playing' ? button('roll', 'Roll dice &amp; end turn', 'primary roll-btn', !canTrade) : button('latest-close', 'Market close')}
        ${room.phase === 'finished' && room.host === room.you ? button('rematch', 'Rematch', 'primary', locked) : ''}
        ${skip ? button('skip', 'Skip disconnected player', 'secondary', locked) : ''}${hostButton(room, now, locked)}
      </div>
    </section>
    ${result(room)}
    <p id="message" class="message" role="status"></p>
    <div class="game-grid">
      <section class="board-area" aria-label="Board">
        <div class="board-tools">
          <button class="secondary" data-do="view"${pressed(!boardMode)}>${boardMode ? 'Flat board' : '3D board'}</button>
          ${boardMode ? `<span class="row cam"><button class="secondary" data-do="out" aria-label="Zoom out">−</button><button class="secondary" data-do="in" aria-label="Zoom in">+</button>
            <button class="secondary" data-do="orbit"${pressed(orbit)}>Rotate</button><button class="secondary" data-do="reset">Reset view</button></span>` : ''}
        </div>
        ${boardMode ? '<div class="board-3d"><div id="board-slot"></div><div id="dice-slot"></div></div>' : `<div class="board-flat-wrap">${flatBoard(shown, selected)}<div id="dice-slot"></div></div>`}
        <div class="companies" aria-label="Companies: tap to see share certificates">
          ${COMPANIES.map((firm, i) => {
            const stock = shown[i];
            return `<button class="company firm-${i}" data-do="company" data-value="${i}" aria-haspopup="dialog"
              aria-label="${firm.name}, ${money(stock.price)}, ${stock.supply} of ${stock.total} certificates available">
              <span class="badge">${firm.symbol}</span><span class="company-name">${firm.name}</span>
              <strong data-testid="price-${i}">${money(stock.price)}</strong>
              <span class="avail"><b>${stock.supply}</b>/${stock.total} left</span>
              ${you.lots[i] ? `<span class="owned">You: ${you.lots[i]}</span>` : ''}</button>`;
          }).join('')}
        </div>
      </section>
      <aside class="rail">
        <section class="panel wallet">
          <div class="balances"><div><span>Cash</span><strong data-testid="cash">${money(you.cash)}</strong></div>
            <div><span>Wealth</span><strong data-testid="wealth">${money(you.wealth)}</strong></div></div>
          <progress value="${you.wealth}" max="${room.settings.target}" aria-label="Progress towards target wealth"></progress>
          <p class="small target">${money(room.settings.target)} target</p>
          ${button('portfolio', 'Your portfolio', 'secondary', false, room.you)}
        </section>
        <section class="panel"><h2>Players</h2><ul class="seats">
          ${inOrder.map(player => `<li><button class="seat${player.id === active?.id ? ' current' : ''}" data-do="portfolio" data-value="${safe(player.id)}"
            ${player.id === active?.id ? 'aria-current="true"' : ''}><span class="presence ${player.online ? 'on' : ''}" aria-hidden="true"></span>
            <b>${safe(player.name)}${player.id === room.you ? ' (you)' : ''}</b>${player.id === room.host ? '<span class="host-tag">Host</span>' : ''}
            <small>${money(player.cash)} cash · ${money(player.wealth)}</small></button></li>`).join('')}</ul></section>
        <section class="panel activity"><h2>Activity</h2><ol>${historyItems([...room.activity, ...older], room.players)}</ol>
          ${!allHistory && room.activity.length >= 40 ? button('older', 'Load earlier activity') : ''}</section>
      </aside>
    </div>
  </main>`;
}

export function closeView(room: Snapshot, summary: Summary) {
  const you = summary.players.find(p => p.id === room.you);
  const change = you ? you.after - you.before : 0;
  return `<p class="kicker">Round ${summary.round}</p><h2 id="dialog-title">Market close</h2>
    <p>${COMPANIES[summary.breakout].name} reached 20%. Shares pay out by where each traveller finished.</p>
    <table class="close-table"><thead><tr><th scope="col">Company</th><th scope="col">Traveller</th><th scope="col">Per share</th><th scope="col">Old</th><th scope="col">New</th></tr></thead>
    <tbody>${summary.stocks.map((s, i) => `<tr class="firm-${i}"><th scope="row"><span class="chip-dot"></span> ${COMPANIES[i].name}</th>
      <td>${stopName(s.stop)}</td><td>${s.dividend ? money(s.dividend) : '–'}</td><td>${money(s.old)}</td>
      <td class="${s.bankrupt ? 'loss' : s.price > s.old ? 'gain' : s.price < s.old ? 'loss' : ''}">${s.bankrupt ? 'Bankrupt · relists £100' : money(s.price)}</td></tr>`).join('')}</tbody></table>
    ${you ? `<div class="close-person"><p>Your dividends <strong>${money(you.payout)}</strong></p>
      <p>Your wealth <strong>${money(you.before)} → ${money(you.after)}</strong> <span class="${change < 0 ? 'loss' : 'gain'}">(${signed(change)})</span></p></div>` : ''}`;
}

export function newsCard(title: string, text: string, company: number) {
  return `<div class="news-pop firm-${company}" role="status"><span class="c-mark big" aria-hidden="true"></span>
    <div><p class="kicker">Market news</p><h3>${safe(title)}</h3><p>${safe(text)}</p></div></div>`;
}

export const guide = `<h2 id="dialog-title">How to Play</h2><ol class="rules">
  <li><b>Get ready.</b> Six companies start at £100 (Par). Each one has one more share certificate than there are players. Everyone starts with the same cash.</li>
  <li><b>Trade on your turn.</b> Tap a company to fan out its certificates. Tap <i>Buy</i> on a free one or <i>Sell</i> on one of yours. You pay or receive the board price, plus a £2 fee per trade. Greyed-out certificates show who owns them.</li>
  <li><b>Roll the dice.</b> Press <i>Roll dice &amp; end turn</i>. The colour die picks one company. The number die moves that company’s traveller peg up 1 to 6 rows.</li>
  <li><b>Slumps and news.</b> Land exactly on a slump and the traveller drops six rows. Land on a C (market news) and a news card is read out. It can move pegs up or down, or pay a bonus to shareholders.</li>
  <li><b>The close.</b> When any traveller reaches 20%, the market closes. Every share pays out by where its traveller sits: £5 in a 5% row, £10 in a 10% row and £20 at 20%. If you hold 3 shares in a company on 10%, you get £30.</li>
  <li><b>Prices move.</b> Reaching 20% lifts a company’s price peg £20. Finishing in a dividend row lifts it £10. Finishing lower drops it £10, or £20 if the colour die never picked it. A traveller pushed below its price peg pulls the price down with it. A company that hits Bankrupt wipes out its shares and relists at £100.</li>
  <li><b>Win.</b> Wealth is your cash plus your shares at the current price. The richest player wins once someone reaches the target, or when the last round closes. Ties share the win.</li>
  <li><b>Lost connection?</b> Reopen the invite link on the same device to get your seat back. If someone drops out, the host can skip their turn after a minute.</li>
</ol>`;
