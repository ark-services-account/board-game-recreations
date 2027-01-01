import { BOT_LEVELS, COMPANIES, DEFAULTS, FEE, GAME_NAME, GRACE_MS, MAX_SEATS, PORTRAITS, SETTINGS, TURN_TIMES, displayCode, iconSvg, levelName, money, signed } from './shared.ts';
import type { Activity, Hold, PublicPlayer, PublicRoom, Settings, Snapshot, Stock, Summary } from './shared.ts';
import { LAST_ROW, NEWS_STOPS, TOP, TRACK, closingStop, dividendAt, priceOf, isSlump, stopOf } from './track.ts';

export const safe = (value: unknown) => String(value).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const disabled = (value: boolean) => value ? ' disabled' : '';
const pressed = (value: boolean) => ' aria-pressed="' + value + '"';
const button = (action: string, label: string, css = 'secondary', lock = false, value = '') =>
  `<button type="button" class="${css}" data-do="${action}"${value ? ` data-value="${safe(value)}"` : ''}${disabled(lock)}>${label}</button>`;
export const stopName = (stop: number) => /^\d+$/.test(TRACK[stop]) ? '£' + TRACK[stop] : TRACK[stop] === 'News' ? 'Market news'
  : TRACK[stop] === 'Out' ? 'Beyond 20%' : TRACK[stop];

const UI = {
  leave: 'M10 3h9v18h-9v-2h7V5h-7V3ZM8.5 7.5l1.4 1.4-2.1 2.1H15v2H7.8l2.1 2.1-1.4 1.4L4 12l4.5-4.5Z',
  gear: 'M10.3 2h3.4l.5 2.6 1.8.8 2.2-1.5 2.4 2.4-1.5 2.2.8 1.8 2.6.5v3.4l-2.6.5-.8 1.8 1.5 2.2-2.4 2.4-2.2-1.5-1.8.8-.5 2.6h-3.4l-.5-2.6-1.8-.8-2.2 1.5-2.4-2.4 1.5-2.2-.8-1.8L2 13.7v-3.4l2.6-.5.8-1.8-1.5-2.2 2.4-2.4 2.2 1.5 1.8-.8.5-2.6ZM12 8.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7Z',
  list: 'M3 5h2.5v2.5H3V5Zm5 .2h13v2H8v-2ZM3 10.8h2.5v2.5H3v-2.5Zm5 .2h13v2H8v-2Zm-5 5.8h2.5v2.5H3v-2.5Zm5 .2h13v2H8v-2Z',
  robot: 'M11 1.5h2V5h4a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3h4V1.5ZM8.5 9.5a1.6 1.6 0 1 0 0 3.2a1.6 1.6 0 1 0 0-3.2Zm7 0a1.6 1.6 0 1 0 0 3.2a1.6 1.6 0 1 0 0-3.2ZM9 15v1.6h6V15H9ZM1 10h2v5H1v-5Zm20 0h2v5h-2v-5Z',
  recentre: 'M11 2h2v3.1A7 7 0 0 1 18.9 11H22v2h-3.1A7 7 0 0 1 13 18.9V22h-2v-3.1A7 7 0 0 1 5.1 13H2v-2h3.1A7 7 0 0 1 11 5.1V2Zm1 5a5 5 0 1 0 0 10a5 5 0 1 0 0-10Zm0 3a2 2 0 1 0 0 4a2 2 0 1 0 0-4Z',
};
const logo = '<span class="logo" aria-hidden="true"><i></i><i></i><i></i></span>';
export function face(player: Pick<PublicPlayer, 'portrait' | 'bot'> | undefined, index: number) {
  const portrait = player?.portrait ?? (player?.bot ? 13 : 0) + index;
  const account = Reflect.get(globalThis, 'arkAvatar');
  const version = account?.id === portrait ? '?v=' + account.revision : '';
  const image = typeof portrait === 'string'
    ? `<img src="/avatars/${safe(portrait)}${version}" alt="">`
    : `<i class="cast col-${portrait % 7} row-${Math.floor(portrait / 7)}"></i>`;
  return `<span class="face player-face seat-${index % 8}" aria-hidden="true">${image}</span>`;
}

export function guestPicker(current: number) {
  return `<h2 id="dialog-title">Choose your avatar</h2>
    <div class="guest-cast">${Array.from({ length: PORTRAITS }, (_, i) =>
      `<button data-do="guest-avatar" data-value="${i}" aria-label="Character ${i + 1}"${pressed(current === i)}>${face({ portrait: i }, i)}</button>`
    ).join('')}</div>`;
}
export const firmBadge = (i: number, css = '') => `<span class="badge firm-${i} ${css}">${COMPANIES[i].letter}</span>`;

export function header(code: string, live: boolean, sound: boolean, reduced: boolean) {
  return `<header class="top"><div class="top-inner">
    ${!code && import.meta.env.BASE_URL !== '/' ? '<a class="brand" href="/">← ARK Game Room</a>' :
      `<span class="brand">${logo}${GAME_NAME}</span>`}
    <nav aria-label="Game options">
      ${code ? `<span class="connection ${live ? 'live' : ''}" role="status"><i></i>${live ? 'Live' : 'Reconnecting'}</span>` : ''}
      ${button('guide', 'How to Play', 'quiet')}
      <button class="quiet" data-do="sound"${pressed(sound)}>Sound ${sound ? 'on' : 'off'}</button>
      <button class="quiet" data-do="motion"${pressed(reduced)}>Reduced motion</button>
    </nav></div></header>`;
}

export function publicGames(rooms: PublicRoom[] | null, loading: boolean) {
  return `<section class="public-games" aria-labelledby="public-title">
        <h2 id="public-title">Public games</h2>
        ${rooms === null ? '<p class="small">Looking for open games…</p>' : rooms.length ? `<ul>${rooms.map(r => `<li>
          <span><b>${safe(r.host)}’s game</b><small>${r.players + r.bots} / ${MAX_SEATS} seats${r.bots ? ' · ' + r.bots + ' bot' + (r.bots > 1 ? 's' : '') : ''}</small></span>
          ${button('public-join', 'Join', 'secondary', loading, r.code)}</li>`).join('')}</ul>`
          : '<p class="small">No public tables open right now.</p>'}
      </section>`;
}

export function setup(joining: boolean, code: string, name: string, loading: boolean, rooms: PublicRoom[] | null, recent: string, guest: number) {
  const account = Reflect.get(globalThis, 'arkAvatar');
  return `<main id="main" class="setup">
    <div class="box-lid"><h1 class="sr-only">${GAME_NAME}</h1></div>
    <div class="entry-sheet">
    <div class="setup-title">
      <p class="kicker">Flutter &nbsp; / &nbsp; 2–8 players</p>
      <h2>${joining ? 'Join the table' : 'Take a seat'}</h2>
      <p>${joining ? 'Enter your name and the code from your host.' : `Start with ${money(DEFAULTS.cash)}. Trade shares and collect dividends to reach ${money(DEFAULTS.target)}.`}</p>
    </div>
    <form id="entry" autocomplete="off">
      <fieldset${disabled(loading)}>
        <div class="identity">
          <button type="button" data-do="avatar" aria-label="Change avatar">${face({ portrait: account?.id ?? guest }, 0)}<span>✎</span></button>
          <label>Display name<input name="name" value="${safe(name)}" maxlength="24" placeholder="${joining ? 'Your name' : 'Player'}" ${joining ? 'required' : ''}></label>
        </div>
        ${!joining ? `
          ${recent ? `<a class="resume" href="?room=${displayCode(recent)}">Resume ${displayCode(recent)} →</a>` : ''}
          <div class="multiplayer">
            <button class="primary" value="solo">Play solo<small>Against a bot</small></button>
            <button class="secondary" value="host">Open lobby<small>Friends &amp; bots</small></button>
          </div>` : ''}
        <div class="join-row">
          <label>Room code<input name="code" placeholder="XXX-XXX" value="${safe(code)}" maxlength="20" autocapitalize="characters" spellcheck="false"></label>
          <button class="${joining ? 'primary' : 'secondary'}" value="join">Join room</button>
        </div>
        ${joining ? button('create-mode', 'Back to game options', 'quiet') : ''}
      </fieldset>
      <p id="message" class="message" role="status"></p>
    </form>
    ${joining ? '' : publicGames(rooms, loading)}
    </div>
  </main>`;
}

function roster(room: Snapshot, host: boolean, locked: boolean) {
  return `<ul class="roster">${room.players.map((p, index) => `<li>${face(p, index)}<span class="presence ${p.online ? 'on' : ''}" aria-hidden="true"></span>
    <strong>${safe(p.name)}${p.id === room.you ? ' (you)' : ''}</strong>${p.id === room.host ? '<span class="host-tag">Host</span>' : ''}
    ${p.bot ? `<span class="bot-tag">${iconSvg(UI.robot)} Bot</span>` : `<small>${p.online ? 'Connected' : 'Away'}</small>`}
    ${p.bot && host ? `<button class="text-button" data-do="remove-bot" data-value="${safe(p.id)}"${disabled(locked)} aria-label="Remove ${safe(p.name)}">Remove</button>` : ''}</li>`).join('')}</ul>`;
}

/** The final scorecard: every player's place and net worth, best first. Equal net worth shares a place. */
export function leaderboard(room: Snapshot) {
  if (!room.result) return '';
  const standings = room.result.standings ?? [...room.players].sort((a, b) => b.wealth - a.wealth)
    .map(p => ({ id: p.id, wealth: p.wealth, cash: p.cash, shares: p.lots.reduce((a, b) => a + b, 0) }));
  const start = room.settings.cash;
  return `<ol class="scorecard" data-testid="scorecard">${standings.map((s, i) => {
    const place = standings.findIndex(o => o.wealth === s.wealth) + 1;
    const p = room.players.find(o => o.id === s.id);
    const name = p ? safe(p.name) : 'Former player';
    const change = s.wealth - start;
    return `<li class="${place === 1 ? 'first' : ''}${s.id === room.you ? ' you' : ''}">
      <span class="place">${place}</span>
      ${face(p, Math.max(0, room.players.findIndex(o => o.id === s.id)))}
      <div><b>${name}${s.id === room.you ? ' (you)' : ''}</b><small>${money(s.cash)} cash · ${s.shares} certificate${s.shares === 1 ? '' : 's'}</small></div>
      <span class="worth"><b>${money(s.wealth)}</b><small class="${change < 0 ? 'loss' : 'gain'}">${signed(change)}</small></span></li>`;
  }).join('')}</ol>`;
}

/** "Show on a TV": a read-only screen for the room at /tv/<code>, for a television or laptop everyone can see. */
function tvLink(room: Snapshot) {
  return `<div class="tv-share"><p class="small"><b>Show on a TV.</b> Open this link on a TV or laptop. It shows the board, leaderboard and news, and never takes a seat.</p>
    <div class="row"><a class="button secondary" href="${import.meta.env.BASE_URL}tv/${displayCode(room.code)}" target="_blank" rel="noopener" data-testid="tv-link">Open TV screen</a>${button('copy-tv', 'Copy TV link')}</div></div>`;
}

function result(room: Snapshot) {
  if (!room.result) return '';
  const { winners, wealth, reason, rounds } = room.result;
  const names = winners.map(id => safe(room.players.find(p => p.id === id)?.name ?? '')).join(' &amp; ');
  return `<div class="result"><p class="kicker">${room.phase === 'lobby' ? 'Previous match' : 'Final bell'}</p>
    <h2 data-testid="winner">${names} ${winners.length > 1 ? 'share the win' : 'wins'}</h2>
    <p>${money(wealth)} · Round ${rounds} · ${reason === 'target' ? 'Target reached' : 'Round limit reached'}</p>
    ${leaderboard(room)}</div>`;
}

function hostButton(room: Snapshot, now: number, locked: boolean) {
  const host = room.players.find(p => p.id === room.host);
  return room.you !== room.host && host?.awaySince != null && now >= host.awaySince + GRACE_MS
    ? button('claim', 'Take over as host', 'secondary', locked) : '';
}

export function lobby(room: Snapshot, settings: Settings, dirty: boolean, locked: boolean, now: number) {
  const host = room.you === room.host;
  const full = room.players.length >= MAX_SEATS;
  const field = (name: 'cash' | 'target' | 'rounds', label: string) =>
    `<label>${label}<input name="${name}" type="number" min="${SETTINGS[name][0]}" max="${SETTINGS[name][1]}"
      value="${Number.isNaN(settings[name]) ? '' : settings[name]}" required ${host ? '' : 'readonly'}></label>`;
  return `<main id="main" class="room-page">
    <div class="section-head"><div><p class="kicker">${room.public ? 'Public room' : 'Private room'}</p><h1>Lobby</h1></div>${button('home', 'Leave', 'quiet')}</div>
    ${result(room)}
    <div class="lobby-grid"><section class="panel invite"><p class="kicker">Room code</p><p class="code" data-testid="room-code">${displayCode(room.code)}</p>
      <div class="row">${button('copy-code', 'Copy code')}${button('copy-link', 'Copy invite link')}</div>
      ${room.summary ? button('latest-close', 'Last market close') : ''}
      <h2 class="players-title">Players <span class="muted">${room.players.length} / ${MAX_SEATS}</span></h2>${roster(room, host, locked)}${hostButton(room, now, locked)}
      ${host ? `<div class="add-bots"><p class="small">Add a bot to fill a seat:</p><div class="row">${BOT_LEVELS.map(level =>
        button('add-bot', '+ ' + levelName(level), 'secondary bot-btn', locked || full, level)).join('')}</div></div>` : ''}
      <div class="lobby-start">${host ? `${button('start', 'Start match', 'primary', locked || dirty || room.players.length < 2)}
        <p class="small">${room.players.length < 2 ? 'Invite a friend or add a bot to start.' : 'Starting locks the settings and the seats.'}</p>`
        : '<p class="small">The host will start the match when everyone is in.</p>'}</div>
    </section>
    <section class="panel"><h2>Match settings</h2>
      <form id="settings"><div class="settings-grid">
        ${field('cash', 'Starting cash (£)')}${field('target', 'Target wealth (£)')}${field('rounds', 'Maximum rounds')}
        <label>Turn time<select name="seconds"${disabled(!host)}>${TURN_TIMES.map(time =>
          `<option value="${time}" ${time === settings.seconds ? 'selected' : ''}>${time ? time + ' seconds' : 'No time limit'}</option>`).join('')}</select></label>
      </div>${host ? `<div class="row"><button class="secondary"${disabled(locked || !dirty)}>Save settings</button>
        <span id="settings-hint" class="small">${dirty ? 'Save changes before starting.' : ''}</span></div>` : ''}</form>
      <div class="public-toggle">
        <button type="button" class="switch" role="switch" aria-label="Public game" aria-checked="${room.public}" data-do="visibility"${disabled(!host || locked)}><i></i></button>
        <div><b>Public game</b><p class="small">${room.public ? 'Listed on the home page so anyone can join.' : 'Only people with the code or link can join.'}</p></div>
      </div>
      <p class="small">Each company will have ${room.players.length + 1} share certificates (one more than the number of players).</p>
      ${tvLink(room)}
    </section></div><p id="message" class="message" role="status"></p></main>`;
}

// The physical bank has five note values. Custom starting cash and news can leave loose change.
function banknotes(cash: number) {
  let left = cash;
  const bundles = [100, 50, 20, 10, 5].map(value => {
    const count = Math.floor(left / value);
    left %= value;
    return count ? `<li class="note note-${value}" aria-label="${count} × ${money(value)}">
      <span>Flutter Bank</span><b>${money(value)}</b><small>× ${count}</small></li>` : '';
  });
  if (left) bundles.push(`<li class="change">${money(left)} change</li>`);
  return cash > 0 ? `<ul class="wallet" aria-label="Cash breakdown">${bundles.join('')}</ul>` : '';
}

/** A player's popup: cash, net worth and what they own. */
export function portfolio(room: Snapshot, id = room.you) {
  const p = room.players.find(player => player.id === id)!;
  const held = COMPANIES.map((c, i) => ({ c, i, n: p.lots[i] })).filter(h => h.n > 0);
  return `<section class="portfolio">
    <div class="who">${face(p, room.players.indexOf(p))}
      <div><h2 id="dialog-title">${id === room.you ? 'Your portfolio' : safe(p.name)}</h2>
      <p class="small">${p.bot ? levelName(p.bot) + ' bot' : p.online ? 'Online' : 'Away'}${p.id === room.host ? ' · Host' : ''}</p></div></div>
    <div class="balances"><div><span>Cash</span><strong data-testid="cash">${money(p.cash)}</strong></div>
      <div><span>Net worth</span><strong data-testid="wealth">${money(p.wealth)}</strong></div></div>
    ${banknotes(p.cash)}
    <progress value="${p.wealth}" max="${room.settings.target}" aria-label="Progress towards target wealth"></progress>
    <p class="small target">${money(room.settings.target)} target</p>
    <ul class="holdings">${COMPANIES.map((c, i) => `<li class="${p.lots[i] ? '' : 'none'}">${firmBadge(i)}<span>${c.name}</span>
      <b data-testid="holding-${i}">${p.lots[i]}</b><small>${money(p.lots[i] * room.stocks[i].price)}</small></li>`).join('')}</ul>
    ${held.length ? '' : '<p class="small">No shares yet.</p>'}
  </section>`;
}

/** The share certificates for one company, fanned out like a hand of cards. One tap buys or sells. */
export function certificates(room: Snapshot, company: number, canTrade: boolean, front: number) {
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
  const canBuy = canTrade && stock.supply > 0 && you.cash >= stock.price + FEE;
  const canSell = canTrade && you.lots[company] > 0;
  const pay = dividendAt(stock.traveller);
  const close = priceOf(closingStop(stock, stock.traveller));
  const cost = stock.price + FEE;
  const hint = !canTrade ? (room.phase === 'playing' ? 'You can trade on your turn.' : 'Trading is paused.')
    : !stock.supply ? 'All certificates are held.'
    : you.cash < cost ? `You need ${money(cost - you.cash)} more to buy.`
    : `Buying leaves ${money(you.cash - cost)} in cash.`;
  return `<section class="certs firm-${company}">
    <div class="certs-head">${firmBadge(company, 'big')}
      <div><h2 id="dialog-title">${firm.name}</h2>
      <p class="small">Price <b data-testid="cert-price">${money(stock.price)}</b> · Traveller on ${stopName(stock.traveller)}</p></div></div>
    <nav class="browse" aria-label="Compare companies">${COMPANIES.map((c, i) =>
      `<button class="firm-${i}" data-do="company" data-value="${i}" aria-label="View ${c.name}"${pressed(i === company)}>${c.letter} <span>${money(room.stocks[i].price)}</span></button>`).join('')}</nav>
    <p class="certs-count" data-testid="cert-count"><b>${stock.supply} of ${stock.total}</b> certificates available${owners.length ? ' · ' + owners.join(' · ') : ''}</p>
    ${room.phase === 'playing' ? `<div class="forecast">If the market closed now <strong>${close ? money(close) + ' per certificate · ' + money(pay) + ' dividend' : 'Bankrupt · certificates cancelled'}</strong></div>` : ''}
    <div class="fan" data-n="${n}" role="list" aria-label="${firm.name} share certificates">
      ${cards.map((card, i) => {
        const state = card.owner === null ? 'free' : card.mine ? 'mine' : 'taken';
        const stub = state === 'free' ? `<button class="stub-btn buy" data-do="cert-buy"${disabled(!canBuy)} aria-label="Buy certificate ${i + 1} for ${money(cost)} including fee">Buy</button>`
          : state === 'mine' ? `<button class="stub-btn sell" data-do="cert-sell"${disabled(!canSell)} aria-label="Sell certificate ${i + 1} for ${money(stock.price)}">Sell</button>`
          : `<span class="stub-owner">${safe(card.owner)}</span>`;
        return `<div class="cert ${state}${i === front ? ' front' : ''}" role="listitem" data-x="${i - mid}" data-z="${i === front ? 50 : i}"
          aria-label="Certificate ${i + 1} of ${n}, ${state === 'free' ? 'available' : 'owned by ' + safe(card.owner)}">
          <div class="cert-stub">${stub}</div>
          <div class="cert-body">
            <p class="cert-name">${firm.name}</p>
            <span class="cert-seal">${firm.letter}</span>
            <p class="cert-title">Share<br>Certificate</p>
            <p class="cert-no">100 shares<br>No. ${i + 1} of ${n}</p>
            ${state === 'taken' ? `<p class="cert-stamp">${safe(card.owner)}</p>` : state === 'mine' ? '<p class="cert-stamp mine">Yours</p>' : ''}
          </div>
        </div>`;
      }).join('')}
    </div>
    <div class="cert-actions">
      <button class="primary buy-one" data-do="cert-buy"${disabled(!canBuy)}>Buy 1 · ${money(cost)}</button>
      <button class="secondary sell-one" data-do="cert-sell"${disabled(!canSell)}>Sell 1 · ${money(stock.price)}</button>
    </div>
    <p class="small certs-hint">Cash <b>${money(you.cash)}</b> · Buy price includes the ${money(FEE)} fee. ${hint}</p>
  </section>`;
}

function historyItems(items: Activity[], players: Snapshot['players']) {
  return items.map(item => `<li class="log-${item.type}"><span class="log-round">R${item.round || '–'}</span>
    <div><p>${safe(item.text)}</p>${item.summary ? `<button class="text-button" data-do="summary" data-value="${item.seq}">View market close</button>
      <p class="small">${item.summary.players.filter(player => player.payout > 0).map(player =>
        safe(players.find(p => p.id === player.id)?.name ?? 'Player') + ' received ' + money(player.payout)).join(' · ') || 'No dividends paid'}</p>` : ''}</div></li>`).join('');
}

export function activityView(room: Snapshot, older: Activity[], allHistory: boolean) {
  return `<h2 id="dialog-title">Activity</h2><section class="activity"><ol>${historyItems([...room.activity, ...older], room.players)}</ol>
    ${!allHistory && room.activity.length >= 40 ? button('older', 'Load earlier activity') : ''}</section>`;
}

const laneHead = (i: number) => `<span class="lane-head"><b>${COMPANIES[i].letter}</b></span>`;

/** The flat board: works without WebGL. The traveller sits on its price peg when they share a row. */
export function flatBoard(stocks: Stock[] | null, selected: number) {
  const rows = Array.from({ length: LAST_ROW + 1 }, (_, r) => LAST_ROW - r);
  const rowLabel = (stop: number) => {
    const label = TRACK[stop];
    const css = isSlump(stop) ? 'slump' : label.includes('%') ? 'band' : label === 'News' ? 'news' : label === 'Bankrupt' ? 'bust' : stop === 10 ? 'par' : '';
    const text = label === 'News' ? 'NEWS' : label === 'Bankrupt' ? 'BUST' : stop === 10 ? 'PAR 100' : label.toUpperCase();
    return `<span class="row-label ${css}">${text}</span>`;
  };
  const labels = `<div class="flat-col labels"><span class="lane-head"></span>${rows.map(rowLabel).join('')}<span class="lane-foot"></span></div>`;
  return `<div class="flat-board" data-testid="trading-board" aria-hidden="true">
    <strong class="board-title">FLUTTER</strong>${labels}
    ${COMPANIES.map((firm, i) => {
      const stock = stocks?.[i];
      const parent = stock ? stopOf(stock.price) : 10;
      const traveller = stock ? stock.traveller : 10;
      return `<button class="flat-col lane firm-${i}${selected === i ? ' picked' : ''}" data-do="company" data-value="${i}" tabindex="-1">
        ${traveller === TOP ? laneHead(i).replace('</span>', `<i class="peg traveller-peg out" data-peg="t${i}" data-stop="${TOP}"></i></span>`) : laneHead(i)}
        ${rows.map(stop => `<span class="cell${isSlump(stop) ? ' slump' : ''}${TRACK[stop].includes('%') ? ' band' : ''}${NEWS_STOPS.includes(stop) ? ' news' : ''}">
          ${isSlump(stop) ? '<em class="arrows">↓↓</em>' : NEWS_STOPS.includes(stop) ? '<em class="c-mark"></em>' : '<em class="hole"></em>'}
          ${stop === parent ? `<i class="peg price-peg" data-peg="p${i}" data-stop="${stop}"></i>` : ''}
          ${stop === traveller ? `<i class="peg traveller-peg${stop === parent ? ' stacked' : ''}" data-peg="t${i}" data-stop="${stop}"></i>` : ''}</span>`).join('')}
        <span class="lane-foot">${firm.letter}</span></button>`;
    }).join('')}${labels}
  </div>`;
}

export function gameView(room: Snapshot, shown: Stock[], locked: boolean, pending: boolean, now: number,
  boardMode: boolean, selected: number, live: boolean) {
  const you = room.players.find(player => player.id === room.you)!;
  const active = room.players.find(player => player.id === room.turn?.player);
  const yourTurn = active?.id === room.you && room.phase === 'playing';
  const canRoll = !locked && yourTurn && (room.turn?.deadline == null || room.turn.deadline > now);
  const title = room.phase === 'finished' ? 'Match complete' : room.phase === 'closing' ? 'Market closed'
    : yourTurn ? 'Your turn' : (active?.name ?? '') + '’s turn';
  const seats = room.order.length ? room.order.map(id => room.players.find(p => p.id === id)).filter(p => p !== undefined) : room.players;
  const roll = room.activity[0]?.roll;
  const latest = yourTurn && room.activity[0]?.type === 'start'
    ? 'Tap a company to buy shares before rolling.'
    : roll ? `${COMPANIES[roll.company].letter} rolled ${roll.die} · ${stopName(roll.from)} → ${stopName(roll.to)}${roll.slump ? ' (slump)' : ''}`
    : room.activity[0]?.text ?? '';
  return `<main id="main" class="game-screen${boardMode ? '' : ' flat'}">
    <div class="stage">${boardMode ? '<div id="board-slot"></div>' : flatBoard(shown, selected)}<div id="dice-slot"></div></div>
    <div class="hud-top">
      <button class="icon-btn" data-do="leave" aria-label="Leave game">${iconSvg(UI.leave)}</button>
      <div class="turn-pill${yourTurn ? ' mine' : ''}" role="status">
        <span class="pill-sub">${live ? '' : '<i class="offline"></i>Reconnecting · '}Round ${room.round} of ${room.settings.rounds}<span class="mini-target"> · ${money(room.settings.target)} goal</span></span>
        <b data-testid="turn-status">${safe(title)}</b><span id="clock" class="clock"></span>
      </div>
      <button class="icon-btn" data-do="log" aria-label="Activity">${iconSvg(UI.list)}</button>
      <button class="icon-btn" data-do="settings" aria-label="Settings">${iconSvg(UI.gear)}</button>
    </div>
    <div class="table-left">
    <div class="book-heading"><p class="kicker">The players</p><h2>Target ${money(room.settings.target)}</h2></div>
    <div class="avatars" aria-label="Players">
      ${seats.map(p => {
        const turn = p.id === active?.id && room.phase === 'playing';
        return `<button class="seat${turn ? ' current' : ''}${p.online ? '' : ' away'}" data-do="portfolio" data-value="${safe(p.id)}"
          ${turn ? 'aria-current="true"' : ''} aria-label="${safe(p.name)}${p.id === room.you ? ' (you)' : ''}, ${money(p.cash)} cash${turn ? ', their turn' : ''}">
          ${face(p, room.players.indexOf(p))}
          <b>${p.id === room.you ? 'You' : safe(p.name.replace(/\s*\(.*\)/, ''))}</b><small>${money(p.cash)}<span> cash · ${money(p.wealth)} worth</span></small>${turn ? '<em class="turn-tag">Turn</em>' : ''}</button>`;
      }).join('')}
    </div>

    <div class="board-key">
      <p class="kicker">Reading the board</p>
      <p><i class="key-price"></i> Price peg sets the trade price.</p>
      <p><i class="key-travel"></i> Traveller sets the dividend.</p>
      <p><i>C</i> Draw market news.</p>
      <p><i>↓↓</i> Fall six rows.</p>
      ${button('guide', 'How to Play', 'text-button')}
    </div></div>
    ${boardMode ? `<button class="icon-btn recentre" data-do="reset" aria-label="Reset the view">${iconSvg(UI.recentre)}</button>` : ''}
    <div class="hud-bottom">
      <div class="book-heading"><p class="kicker">Share certificates</p><h2>Buy &amp; sell</h2></div>
      <nav class="quotes" aria-label="Companies">${COMPANIES.map((firm, i) => `<button data-do="company" class="firm-${i}" data-value="${i}"
        aria-label="${firm.name}, ${money(shown[i].price)}, ${shown[i].supply} of ${shown[i].total} certificates available">
        <span class="quote-letter">${firm.letter}</span>
        <span class="quote-company">${firm.name}<small>${shown[i].supply} left · ${you.lots[i]} held${dividendAt(shown[i].traveller) ? ' · pays ' + money(dividendAt(shown[i].traveller)) : ''}</small></span>
        <b>${money(shown[i].price)}</b>${you.lots[i] ? `<em>${you.lots[i]}</em>` : ''}</button>`).join('')}</nav>
      <button class="ticker" data-do="log" aria-live="polite" aria-label="Read latest move. ${safe(latest)}">${safe(latest)}</button>
      <div class="hud-row">
        <button class="me" data-do="portfolio" data-value="${safe(room.you)}" aria-label="Your portfolio">
          <span><small>Cash</small><b data-testid="cash">${money(you.cash)}</b></span>
          <span><small>Net worth</small><b data-testid="wealth">${money(you.wealth)}</b></span></button>
        ${room.phase === 'playing' ? `<button class="primary roll-btn" data-do="roll"${disabled(!canRoll)}>${pending ? 'Sending…' : yourTurn ? 'Roll dice &amp; end turn' : 'Waiting…'}</button>`
          : room.phase === 'finished' ? (room.host === room.you ? button('rematch', 'Rematch', 'primary roll-btn', locked) : button('latest-close', 'Market close', 'secondary roll-btn'))
          : button('latest-close', 'Market close', 'secondary roll-btn')}
      </div>
    </div>
    ${room.result ? `<div class="result-float">${result(room)}</div>` : ''}
    <p id="message" class="message toast" role="status"></p>
  </main>`;
}

export function settingsView(room: Snapshot, sound: boolean, vibrate: boolean, reduced: boolean, boardMode: boolean, now: number, locked: boolean) {
  const active = room.players.find(p => p.id === room.turn?.player);
  const skip = room.host === room.you && active && !active.bot && active.id !== room.you && active.awaySince != null && now >= active.awaySince + GRACE_MS;
  const row = (action: string, label: string, on: boolean) =>
    `<li><span>${label}</span><button class="switch" role="switch" aria-checked="${on}" data-do="${action}" aria-label="${label}"><i></i></button></li>`;
  return `<h2 id="dialog-title">Settings</h2><ul class="settings-list">
    ${row('sound', 'Sound', sound)}${row('vibrate', 'Vibrate on my turn', vibrate)}${row('motion', 'Reduced motion', reduced)}${row('view', '3D board', boardMode)}</ul>
    <div class="settings-buttons">
      ${import.meta.env.BASE_URL !== '/' ? button('account', 'ARK account & friends') : ''}
      ${button('guide', 'How to Play')}${button('copy-link', 'Copy invite link')}
      ${tvLink(room)}
      ${skip ? button('skip', 'Skip ' + safe(active!.name) + '’s turn', 'secondary', locked) : ''}
      ${hostButton(room, now, locked)}
    </div>
    <p class="small">Room ${displayCode(room.code)}${room.settings.seconds ? ' · ' + room.settings.seconds + ' seconds a turn' : ' · No time limit'}</p>`;
}

export const leaveView = `<h2 id="dialog-title">Are you sure you want to leave?</h2>
  <p>Your seat and shares are kept. Open the invite link again on this device to come back.</p>`;

export function closeView(room: Snapshot, summary: Summary) {
  const you = summary.players.find(p => p.id === room.you);
  const change = you ? you.after - you.before : 0;
  return `<p class="kicker">Round ${summary.round}</p><h2 id="dialog-title">Market close</h2>
    <p>${COMPANIES[summary.breakout].name} went beyond 20%. Each certificate pays according to its traveller’s final row.</p>
    <table class="close-table"><thead><tr><th scope="col">Company</th><th scope="col">Traveller</th><th scope="col">Pays</th><th scope="col">Price</th></tr></thead>
    <tbody>${summary.stocks.map((s, i) => `<tr><th scope="row">${firmBadge(i, 'tiny')} ${COMPANIES[i].name}</th>
      <td>${stopName(s.stop)}</td><td>${s.dividend ? money(s.dividend) : '–'}</td>
      <td class="${s.bankrupt ? 'loss' : s.price > s.old ? 'gain' : s.price < s.old ? 'loss' : ''}">${s.bankrupt ? 'Bankrupt → £100' : money(s.old) + ' → ' + money(s.price)}</td></tr>`).join('')}</tbody></table>
    ${you ? `<div class="close-person"><p>Your dividends <strong>${money(you.payout)}</strong></p>
      <p>Your net worth <strong>${money(you.before)} → ${money(you.after)}</strong> <span class="${change < 0 ? 'loss' : 'gain'}">(${signed(change)})</span></p></div>` : ''}
    ${room.result && room.result.rounds === summary.round ? `<h3 class="score-title">Final leaderboard</h3>${leaderboard(room)}` : ''}`;
}

/** The market news card everyone sees when a traveller lands on a C. Says exactly which peg moved and where to. */
export function newsCard(room: Snapshot, hold: Hold) {
  const { news, company } = hold;
  const rows = news.moves.map(m => {
    const steps = m.to - m.from;
    const what = m.reset ? 'Traveller peg back to its price peg'
      : m.slump ? `Traveller peg ${steps + 6 > 0 ? 'up' : 'down'} ${Math.abs(steps + 6)}, onto a slump: falls 6 more`
      : m.jump !== undefined ? `Traveller peg lands on C at ${stopName(m.jump)} and shoots up to Market news`
      : m.to === TOP ? 'Traveller peg goes beyond 20%: the market closes'
      : `Traveller peg ${steps > 0 ? '▲ up' : '▼ down'} ${Math.abs(steps)} row${Math.abs(steps) === 1 ? '' : 's'}`;
    return `<li class="${steps > 0 ? 'up' : 'down'}">${firmBadge(m.company)}<div><b>${COMPANIES[m.company].name}</b><span>${what}</span></div>
      <small>${stopName(m.from)} → ${stopName(m.to)}</small></li>`;
  });
  for (const p of news.prices ?? []) {
    const steps = p.to - p.from;
    rows.push(`<li class="${steps > 0 ? 'up' : 'down'} price">${firmBadge(p.company)}<div><b>${COMPANIES[p.company].name}</b>
      <span>Price peg ${steps > 0 ? '▲ up' : '▼ down'} ${Math.abs(steps)} row${Math.abs(steps) === 1 ? '' : 's'}${p.carried !== undefined ? ', carrying the traveller with it' : ''}</span></div>
      <small>${money(p.from * 10)} → ${money(p.to * 10)}</small></li>`);
  }
  const bonuses = news.bonuses ?? [];
  for (const bonus of bonuses) {
    rows.push(`<li class="up">${firmBadge(bonus.company)}<div><b>${COMPANIES[bonus.company].name}</b>
      <span>Dividend: pays ${money(bonus.amount)} for each certificate</span></div><small>${money(bonus.amount)} each</small></li>`);
  }
  if (bonuses.length) {
    const paid = room.players.map(p => [p, bonuses.reduce((sum, b) => sum + p.lots[b.company] * b.amount, 0)] as const).filter(([, cash]) => cash > 0);
    rows.push(...paid.map(([p, cash]) => `<li class="up pay">${face(p, room.players.indexOf(p))}
      <div><b>${p.id === room.you ? 'You' : safe(p.name)}</b><span>${bonuses.filter(b => p.lots[b.company] > 0).map(b => p.lots[b.company] + ' × ' + COMPANIES[b.company].name).join(', ')}</span></div>
      <small class="gain">+${money(cash)}</small></li>`));
    if (!paid.length) rows.push('<li class="none"><div><span>Nobody holds those shares, so nobody is paid.</span></div></li>');
  }
  const note = news.prices ? 'Price pegs move straight away. A traveller sitting on its price peg moves with it.'
    : bonuses.length ? 'Dividends are paid now. No pegs move.'
    : 'Only traveller pegs move on this card. Price pegs move at the market close.';
  return `<div class="news-card firm-${company}" role="dialog" aria-labelledby="news-title">
    <div class="news-top"><span class="news-m" aria-hidden="true">C</span><div><p class="kicker">Market news</p>
      <p class="news-by">${COMPANIES[company].name} landed on C</p></div>
      <button class="news-x" data-do="news-close" aria-label="Close market news">×</button></div>
    <h3 id="news-title">${safe(news.title)}</h3>
    <ul class="news-moves">${rows.join('') || '<li class="none"><div><span>Nothing moves this time.</span></div></li>'}</ul>
    <p class="news-note small">${note}</p>
    <div class="news-foot"><span class="news-timer"><i></i></span><span class="news-left small"></span>
      <button class="primary" data-do="news-close">Got it</button></div>
  </div>`;
}

export const guide = `<h2 id="dialog-title">How to Play</h2><ol class="rules">
  <li><b>Get ready.</b> New tables start with ${money(DEFAULTS.cash)} and a ${money(DEFAULTS.target)} target unless the host changes them. All six companies start at £100 (Par). Each has one more share certificate than there are players. Drag the board to turn it and pinch to zoom.</li>
  <li><b>Trade on your turn.</b> Tap a lane, a letter or a stack of certificates. One certificate represents 100 ordinary shares. Prices and payouts are per certificate. Tap <i>Buy</i> on a free certificate or <i>Sell</i> on one of yours. You pay the board price plus a £10 fee to buy. Selling pays the full board price with no fee. Greyed-out certificates show who owns them.</li>
  <li><b>Roll the dice.</b> Press <i>Roll dice &amp; end turn</i>. The black letter die picks a company and the red number die moves its traveller peg up 1 to 6 rows.</li>
  <li><b>Slumps and news.</b> Land exactly on a slump and the traveller drops six rows. Land on a C (Contingencies) and the traveller shoots up to the market news row, then a headline card pops up for everyone. It can move traveller pegs, move price pegs straight away (a traveller sitting on its price peg moves with it), pay a dividend to shareholders, or send travellers back to their price pegs.</li>
  <li><b>The close.</b> When any traveller goes beyond 20%, it lands on its company sign and the market closes. Each certificate pays according to its traveller’s row, £5 in a 5% row, £10 in a 10% row and £20 at 20%. Three certificates on 10% pay £30.</li>
  <li><b>Prices move.</b> Going beyond 20% lifts the price peg £20. Finishing on a 5%, 10% or 20% row lifts it £10. A traveller on the market news row leaves the price where it is. Lower than that drops it £10, or £20 if the dice never picked it. A traveller knocked below its price peg pulls the price down with it. Bankrupt wipes out the shares and the company relists at £100.</li>
  <li><b>Win.</b> Net worth is your cash plus your shares at today’s price. The richest player wins once someone reaches the target, or when the last round closes. A leaderboard then shows where everyone finished.</li>
  <li><b>Bots and public games.</b> The host can add Easy, Medium, Hard or Extreme bots in the lobby, and switch on <i>Public game</i> to list the room on the home page.</li>
</ol>`;
