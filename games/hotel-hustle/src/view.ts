import {
  BOT_LEVELS, CASH_RANGE, FRONTAGE, GAME_LENGTHS, GAME_NAME, GRACE_MS, LOOP, MAX_SEATS, PLAYER_COLOURS, SITES, SQUARES, SQUARE_NAMES,
  TURN_TIMES, buildableSites, displayCode, doorSites, doorSquares, facilitySites, iconSvg, levelName, money, nightly, offers, siteValue, stars,
} from './shared.ts';
import type { Activity, PublicPlayer, PublicRoom, Settings, Snapshot } from './shared.ts';
import { PARCELS, ROAD, PERIMETER, along, squareFrame, sideNormal, BOARD } from './layout.ts';
import { SQUARE_COLOURS, SQUARE_ICONS } from './squares.ts';

export const safe = (value: unknown) => String(value).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const disabled = (value: boolean) => value ? ' disabled' : '';
const button = (action: string, label: string, css = 'secondary', lock = false, value: string | number = '') =>
  `<button type="button" class="${css}" data-do="${action}"${value !== '' ? ` data-value="${safe(value)}"` : ''}${disabled(lock)}>${label}</button>`;

export const UI = {
  leave: 'M10 3h9v18h-9v-2h7V5h-7V3ZM8.5 7.5l1.4 1.4-2.1 2.1H15v2H7.8l2.1 2.1-1.4 1.4L4 12l4.5-4.5Z',
  gear: 'M10.3 2h3.4l.5 2.6 1.8.8 2.2-1.5 2.4 2.4-1.5 2.2.8 1.8 2.6.5v3.4l-2.6.5-.8 1.8 1.5 2.2-2.4 2.4-2.2-1.5-1.8.8-.5 2.6h-3.4l-.5-2.6-1.8-.8-2.2 1.5-2.4-2.4 1.5-2.2-.8-1.8L2 13.7v-3.4l2.6-.5.8-1.8-1.5-2.2 2.4-2.4 2.2 1.5 1.8-.8.5-2.6ZM12 8.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7Z',
  list: 'M3 5h2.5v2.5H3V5Zm5 .2h13v2H8v-2ZM3 10.8h2.5v2.5H3v-2.5Zm5 .2h13v2H8v-2Zm-5 5.8h2.5v2.5H3v-2.5Zm5 .2h13v2H8v-2Z',
  help: 'M12 2a10 10 0 1 1 0 20a10 10 0 0 1 0-20Zm0 14a1.3 1.3 0 1 0 0 2.6a1.3 1.3 0 0 0 0-2.6Zm.1-10.2c-2.3 0-3.8 1.4-3.9 3.4h2.2c.1-.9.7-1.5 1.6-1.5s1.5.5 1.5 1.3c0 .7-.4 1.1-1.3 1.7-1 .6-1.5 1.3-1.4 2.6v.6h2.1v-.5c0-.8.3-1.1 1.3-1.7 1.1-.7 1.7-1.6 1.7-2.8 0-1.9-1.5-3.1-3.8-3.1Z',
  robot: 'M11 1.5h2V5h4a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3h4V1.5ZM8.5 9.5a1.6 1.6 0 1 0 0 3.2a1.6 1.6 0 1 0 0-3.2Zm7 0a1.6 1.6 0 1 0 0 3.2a1.6 1.6 0 1 0 0-3.2ZM9 15v1.6h6V15H9ZM1 10h2v5H1v-5Zm20 0h2v5h-2v-5Z',
  recentre: 'M11 2h2v3.1A7 7 0 0 1 18.9 11H22v2h-3.1A7 7 0 0 1 13 18.9V22h-2v-3.1A7 7 0 0 1 5.1 13H2v-2h3.1A7 7 0 0 1 11 5.1V2Zm1 5a5 5 0 1 0 0 10a5 5 0 0 0 0-10Zm0 3a2 2 0 1 1 0 4a2 2 0 0 1 0-4Z',
  car: 'M6.5 6h8.2c.8 0 1.5.4 1.9 1.1L18.3 10H20a2 2 0 0 1 2 2v4h-2.1a2.8 2.8 0 0 1-5.4 0H9.4a2.8 2.8 0 0 1-5.4 0H2v-4.5C2 10.7 2.7 10 3.5 10h.7l1.1-3.1C5.5 6.3 6 6 6.5 6Zm.6 1.8L6.2 10h4.3V7.8H7.1Zm5.2 0V10h4l-1-1.8c-.2-.3-.5-.4-.8-.4h-2.2ZM6.7 14.6a1.2 1.2 0 1 0 0 2.4a1.2 1.2 0 0 0 0-2.4Zm10.5 0a1.2 1.2 0 1 0 0 2.4a1.2 1.2 0 0 0 0-2.4Z',
  share: 'M17 2a3.5 3.5 0 1 1-2.6 5.8l-5.6 3a3.5 3.5 0 0 1 0 2.4l5.6 3A3.5 3.5 0 1 1 13.5 18l-5.7-3a3.5 3.5 0 1 1 0-6l5.7-3A3.5 3.5 0 0 1 17 2Z',
  crown: 'M3 7l4.5 3.5L12 4l4.5 6.5L21 7l-2 11H5L3 7Zm2.3 12.5h13.4V21H5.3v-1.5Z',
  star: 'M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9L12 2.5Z',
  expand: 'M3 3h7v2H6.4l4.3 4.3-1.4 1.4L5 6.4V10H3V3Zm11 0h7v7h-2V6.4l-4.3 4.3-1.4-1.4L17.6 5H14V3ZM3 14h2v3.6l4.3-4.3 1.4 1.4L6.4 19H10v2H3v-7Zm15.6 5-4.3-4.3 1.4-1.4 4.3 4.3V14h2v7h-7v-2h3.6Z',
};

const logo = `<span class="logo" aria-hidden="true"><svg viewBox="0 0 40 40"><rect x="5" y="14" width="12" height="22" rx="2"/><rect x="19" y="5" width="16" height="31" rx="2"/><rect x="23" y="10" width="3" height="3"/><rect x="28" y="10" width="3" height="3"/><rect x="23" y="16" width="3" height="3"/><rect x="28" y="16" width="3" height="3"/><rect x="8" y="19" width="3" height="3"/><rect x="12" y="19" width="2" height="3"/></svg></span>`;
const short = (name: string) => name.replace(/\s*\(.*\)/, '');
const initials = (name: string) => short(name).trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
const colourClass = (player: { colour: number }) => 'pc-' + player.colour;
const starIcons = (count: number, css = '') => Array.from({ length: count }, () => iconSvg(UI.star, css)).join('');
const starRow = (count: number, max: number) => `<span class="stars" role="img" aria-label="${count} of ${max} stars">${starIcons(count)}${starIcons(Math.max(0, max - count), 'dim')}</span>`;
const maxStars = (index: number) => new Set([...SITES[index].rates, SITES[index].facilityRate]).size;
const playerById = (room: Snapshot, id: string | null) => room.players.find(p => p.id === id);
const you = (room: Snapshot) => playerById(room, room.you)!;

export function header(code: string, live: boolean) {
  return `<header class="topbar"><button class="brand" data-do="brand" aria-label="${GAME_NAME} home">${logo}<b>${GAME_NAME}</b></button>
    <nav>${code ? `<span class="live${live ? ' on' : ''}">${live ? 'Live' : 'Connecting…'}</span>` : ''}
    <button class="icon-btn" data-do="guide" aria-label="How to play">${iconSvg(UI.help)}</button></nav></header>`;
}

export function landing(mode: string, code: string, name: string, loading: boolean, rooms: PublicRoom[] | null, board: boolean) {
  const form = mode ? `<form id="entry" class="entry-card" autocomplete="off">
      <h2>${mode === 'join' ? 'Join a game' : 'Start a new game'}</h2>
      <label>Your name<input name="name" maxlength="24" value="${safe(name)}" required placeholder="e.g. Sam" autocomplete="nickname"></label>
      ${mode === 'join' ? `<label>Room code<input name="code" value="${safe(code)}" required placeholder="ABC-123" maxlength="7" autocapitalize="characters" spellcheck="false" class="code-input"></label>` : ''}
      <div class="row"><button class="primary big"${disabled(loading)}>${loading ? 'One moment…' : mode === 'join' ? 'Join game' : 'Create game'}</button>
      ${button(mode === 'join' ? 'create-mode' : 'join-mode', mode === 'join' ? 'Start a new game instead' : 'I have a code', 'text-button')}</div>
      <p id="message" class="message" role="status"></p></form>`
    : `<div class="cta-row">${button('create-mode', 'Create game', 'primary big')}${button('join-mode', 'Join with a code', 'secondary big')}</div>
      <p id="message" class="message" role="status"></p>`;
  const list = rooms === null ? '<p class="muted small">Looking for open tables…</p>'
    : rooms.length ? `<ul class="rooms">${rooms.map(room => `<li><div><b>${safe(room.host)}’s table</b>
        <span class="small muted">${room.players} player${room.players === 1 ? '' : 's'}${room.bots ? ' · ' + room.bots + ' bot' + (room.bots === 1 ? '' : 's') : ''} · ${room.players + room.bots}/${MAX_SEATS} seats</span></div>
        ${button('public-join', 'Join', 'secondary', false, displayCode(room.code))}</li>`).join('')}</ul>`
    : '<p class="muted small">No open tables right now. Start one and tick “Public game” in the lobby.</p>';
  return `<main id="main" class="landing">
    <section class="hero">
      <div class="hero-board">${board ? '<div id="board-slot" class="demo"></div>' : ''}</div>
      <div class="hero-copy">
        <p class="kicker">2–4 players · phones first</p>
        <h1>Build the island’s<br>best hotels.</h1>
        <p class="lead">Buy land, roll for planning permits, put up your hotel stage by stage and charge rivals for every night they stay. Last hotelier with money wins.</p>
        ${form}
      </div>
    </section>
    <section class="features">
      <article><h3>Roll, buy, build</h3><p>Throw the die to drive round the island. Land beside a plot to buy it, then ask the planners to build.</p></article>
      <article><h3>Charge for the night</h3><p>Entrances on the road send guests to your door. A second die decides how many nights they stay.</p></article>
      <article><h3>Bid or go bust</h3><p>Short of cash? Your hotels go to auction. Everyone else can bid for them, with everything on them.</p></article>
    </section>
    <section class="public-games"><h2>Open tables</h2>${list}</section>
    <footer class="foot"><span>${GAME_NAME} · a game by ARK</span>${button('guide', 'How to play', 'text-button')}</footer>
  </main>`;
}

function seatCard(room: Snapshot, seat: PublicPlayer | undefined, index: number, host: boolean, locked: boolean, now: number) {
  if (!seat) {
    return `<li class="seat-card empty"><span class="car-badge pc-empty">${iconSvg(UI.car)}</span><div><b>Empty seat</b>
      <span class="small muted">Share the code, or add a bot.</span></div>
      ${host ? `<div class="bot-pick">${BOT_LEVELS.map(level => button('add-bot', levelName(level), 'chip', locked, level)).join('')}</div>` : ''}</li>`;
  }
  const away = seat.awaySince !== null;
  return `<li class="seat-card ${colourClass(seat)}"><span class="car-badge ${colourClass(seat)}">${seat.bot ? iconSvg(UI.robot) : iconSvg(UI.car)}</span>
    <div><b>${safe(short(seat.name))}${seat.id === room.you ? ' <em>you</em>' : ''}</b>
    <span class="small muted">${PLAYER_COLOURS[seat.colour].name} car${seat.bot ? ' · ' + levelName(seat.bot) + ' bot' : ''}${seat.id === room.host ? ' · host' : ''}${away ? ' · away' : ''}</span></div>
    ${host && seat.bot ? button('remove-bot', 'Remove', 'text-button', locked, seat.id) : ''}
    ${away && seat.id === room.host && room.you !== room.host && seat.awaySince! + GRACE_MS <= now ? button('claim', 'Become host', 'chip', locked) : ''}
    <i class="seat-index">${index + 1}</i></li>`;
}

function segmented(name: string, values: number[], current: number, label: (v: number) => string, host: boolean, locked: boolean) {
  return `<div class="segmented" role="radiogroup">${values.map(v => `<button type="button" role="radio" aria-checked="${v === current}"
    data-do="setting" data-field="${name}" data-value="${v}"${disabled(!host || locked)}>${label(v)}</button>`).join('')}</div>`;
}

export function lobby(room: Snapshot, settings: Settings, locked: boolean, now: number) {
  const host = room.you === room.host;
  const seats = Array.from({ length: MAX_SEATS }, (_, i) => room.players[i]);
  const ready = room.players.length >= 2;
  return `<main id="main" class="lobby">
    ${room.result ? resultSummary(room) : ''}
    <section class="lobby-head">
      <div><p class="kicker">${room.public ? 'Public table' : 'Private table'}</p><h1>Lobby</h1></div>
      <div class="code-box"><span class="small muted">Room code</span><b data-testid="room-code">${displayCode(room.code)}</b>
        <div class="row">${button('share', iconSvg(UI.share) + ' Invite', 'secondary')}${button('copy-code', 'Copy code', 'text-button')}</div></div>
    </section>
    <div class="lobby-grid">
      <section class="panel"><h2>Players <span class="muted">${room.players.length}/${MAX_SEATS}</span></h2>
        <ul class="seats">${seats.map((seat, i) => seatCard(room, seat, i, host, locked || room.players.length >= MAX_SEATS, now)).join('')}</ul>
      </section>
      <section class="panel"><h2>Game settings</h2>
        <div class="setting"><span>Starting cash</span><div class="stepper">
          ${button('cash-down', '−', 'step', !host || locked || settings.cash <= CASH_RANGE[0])}<b data-testid="cash-setting">${money(settings.cash)}</b>${button('cash-up', '+', 'step', !host || locked || settings.cash >= CASH_RANGE[1])}</div></div>
        <div class="setting"><span>Turn timer</span>${segmented('seconds', TURN_TIMES, settings.seconds, v => v ? v + 's' : 'Off', host, locked)}</div>
        <div class="setting"><span>Game length</span>${segmented('minutes', GAME_LENGTHS, settings.minutes, v => v ? v + ' min' : 'No limit', host, locked)}</div>
        <p class="small muted">${settings.minutes ? 'When time is up, the richest player (cash plus land and buildings at cost) wins.' : 'Play until one hotelier is left with money.'}</p>
        <div class="setting"><span>Public game<small class="muted">${room.public ? 'Listed on the home page.' : 'Only people with the code can join.'}</small></span>
          <button type="button" class="switch" role="switch" aria-checked="${room.public}" aria-label="Public game" data-do="visibility"${disabled(!host || locked)}><i></i></button></div>
        <div class="lobby-start">${host ? button('start', ready ? 'Start game' : 'Need at least 2 players', 'primary big', locked || !ready)
          : '<p class="small muted">The host will start the game when everyone is in.</p>'}</div>
      </section>
    </div>
    <p id="message" class="message" role="status"></p></main>`;
}

/** What the current player can do right now, as buttons for the action dock. */
export type Action = { do: string; label: string; primary?: boolean; value?: string | number };
export function actions(room: Snapshot): Action[] {
  const turn = room.turn;
  const me = you(room);
  if (!turn || turn.player !== room.you || room.phase !== 'playing' || room.auction) return [];
  if (turn.phase === 'roll') {
    const list: Action[] = [{ do: 'roll', label: 'Roll', primary: true }];
    if (facilitySites(room, me.id).length) list.unshift({ do: 'sheet', label: 'Facilities', value: 'facility' });
    return list;
  }
  if (turn.phase === 'debt') return [{ do: 'sheet', label: 'Auction a hotel', primary: true, value: 'debt' }];
  if (turn.phase !== 'act') return [];
  const list: Action[] = [];
  const kind = SQUARES[me.pos];
  if (!turn.squareDone) {
    if (kind === 'buy' && offers(room, me.id, me.pos).length) list.push({ do: 'sheet', label: 'Buy land', value: 'buy' });
    if (kind === 'permit' && buildableSites(room, me.id).length) list.push({ do: 'sheet', label: 'Planning permit', value: 'permit' });
    if (kind === 'build' && buildableSites(room, me.id, true).length) list.push({ do: 'sheet', label: 'Free building', value: 'build' });
    if (kind === 'door' && doorSites(room, me.id).length) list.push({ do: 'sheet', label: 'Free entrance', value: 'door' });
  }
  const paid = (turn.doors ?? []).filter(site => doorSquares(site, room.doors).length);
  if (paid.length) list.push({ do: 'sheet', label: 'Buy entrances (' + paid.length + ')', value: 'paid-door' });
  if (facilitySites(room, me.id).length) list.push({ do: 'sheet', label: 'Facilities', value: 'facility' });
  list.push({ do: 'end', label: turn.extra ? 'End turn · roll again' : 'End turn', primary: true });
  return list;
}

export function gameView(room: Snapshot, locked: boolean, pending: boolean, boardMode: boolean, live: boolean, highlight: number[]) {
  const me = you(room);
  const active = playerById(room, room.turn?.player ?? null);
  const yourTurn = active?.id === room.you && room.phase === 'playing';
  const title = room.phase === 'finished' ? 'Game over' : room.auction ? 'Auction'
    : yourTurn ? (room.turn?.phase === 'roll' ? 'Your turn · roll' : room.turn?.phase === 'debt' ? 'Raise money' : 'Your turn')
    : short(active?.name ?? '') + '’s turn';
  const seats = room.order.length ? room.order.map(id => playerById(room, id)!).filter(Boolean) : room.players;
  const latest = room.activity[0]?.text ?? '';
  const list = actions(room);
  const owned = room.sites.filter(s => s.owner === me.id).length;
  return `<main id="main" class="game${boardMode ? '' : ' flat'}${yourTurn ? ' my-turn' : ''}">
    <div class="stage">${boardMode ? '<div id="board-slot"></div>' : flatBoard(room, highlight)}</div>
    <div class="hud-top">
      <button class="icon-btn" data-do="leave" aria-label="Leave game">${iconSvg(UI.leave)}</button>
      <div class="turn-pill${yourTurn ? ' mine' : ''}" role="status">
        <span class="pill-sub">${live ? '' : '<i class="offline"></i>Reconnecting · '}Turn ${room.turn?.number ?? room.result?.turns ?? 0}${room.endsAt ? ' · <span id="game-clock"></span>' : ''}</span>
        <b data-testid="turn-status">${safe(title)}</b><span id="clock" class="clock"></span>
      </div>
      <div class="hud-icons">
        <button class="icon-btn" data-do="log" aria-label="Activity">${iconSvg(UI.list)}</button>
        <button class="icon-btn" data-do="guide" aria-label="How to play">${iconSvg(UI.help)}</button>
        <button class="icon-btn" data-do="settings" aria-label="Settings">${iconSvg(UI.gear)}</button>
      </div>
    </div>
    <div class="avatars" aria-label="Players">
      ${seats.map(p => {
        const turn = p.id === active?.id && room.phase === 'playing';
        return `<button class="seat ${colourClass(p)}${turn ? ' current' : ''}${p.online ? '' : ' away'}${p.out ? ' out' : ''}" data-do="player" data-value="${safe(p.id)}"
          ${turn ? 'aria-current="true"' : ''} aria-label="${safe(p.name)}${p.id === room.you ? ' (you)' : ''}, ${money(p.cash)}${p.out ? ', out' : ''}${turn ? ', their turn' : ''}">
          <span class="face ${colourClass(p)}">${p.bot ? iconSvg(UI.robot) : safe(initials(p.name))}</span>
          <span class="seat-text"><b>${p.id === room.you ? 'You' : safe(short(p.name))}</b><small>${p.out ? 'Out' : money(p.cash)}</small></span>${turn ? '<em class="turn-tag">Turn</em>' : ''}</button>`;
      }).join('')}
    </div>
    ${boardMode ? `<button class="icon-btn recentre" data-do="reset" aria-label="Reset the view">${iconSvg(UI.recentre)}</button>` : ''}
    <div class="hud-bottom">
      <button class="me ${colourClass(me)}" data-do="player" data-value="${safe(room.you)}" aria-label="Your hotels and cash">
        <span><small>Cash</small><b data-testid="cash">${money(me.cash)}</b></span>
        <span><small>Worth</small><b data-testid="worth">${money(me.worth)}</b></span>
        <span><small>Hotels</small><b>${owned}</b></span></button>
      <p class="ticker" aria-live="polite">${safe(latest)}</p>
      <div class="dock">
        ${room.phase === 'finished'
          ? (room.host === room.you ? button('rematch', 'Back to lobby', 'primary big', locked) : button('results', 'Results', 'secondary big'))
          : list.length ? list.map(a => button(a.do, pending && a.primary ? 'Sending…' : a.label, a.primary ? 'primary big' + (a.do === 'roll' ? ' roll' : '') : 'chip', locked, a.value ?? '')).join('')
          : `<span class="waiting">${room.auction ? 'Auction in progress' : yourTurn ? 'Moving…' : 'Waiting for ' + safe(short(active?.name ?? '…'))}</span>`}
      </div>
    </div>
    <div id="auction-slot"></div>
    <p id="message" class="message toast" role="status"></p>
  </main>`;
}

/** The flat board: an SVG drawing of the same layout, for devices without WebGL. */
export function flatBoard(room: Snapshot | null, highlight: number[] = []) {
  const px = 40;
  const X = (x: number) => ((x + BOARD.x) * px).toFixed(1);
  const Y = (z: number) => ((z + BOARD.z) * px).toFixed(1);
  const path = Array.from({ length: 121 }, (_, k) => { const f = along(k / 120 * PERIMETER); return (k ? 'L' : 'M') + X(f.x) + ' ' + Y(f.z); }).join(' ') + 'Z';
  const parcels = SITES.map((site, index) => {
    const p = PARCELS[site.id];
    const state = room?.sites[index];
    const owner = state?.owner ? playerById(room!, state.owner) : null;
    const deg = -p.rot * 180 / Math.PI;
    const rect = `<rect x="${(-p.w / 2 * px).toFixed(1)}" y="${(-p.d / 2 * px).toFixed(1)}" width="${(p.w * px).toFixed(1)}" height="${(p.d * px).toFixed(1)}"`;
    return `<g class="parcel" data-do="site" data-value="${index}"><g transform="translate(${X(p.x)} ${Y(p.z)}) rotate(${deg.toFixed(1)})">
      ${rect} class="parcel-fill site-${site.id}"/>${owner ? `${rect} class="parcel-owner ${colourClass(owner)}"/>` : ''}</g>
      <text x="${X(p.x)}" y="${(Number(Y(p.z)) - 4).toFixed(1)}" class="parcel-name">${safe(site.short)}</text>
      <text x="${X(p.x)}" y="${(Number(Y(p.z)) + 14).toFixed(1)}" class="parcel-built">${state?.built ? state.built + '/' + site.stages.length + (state.facility ? ' +F' : '') : state?.owner ? 'Land' : money(site.land)}</text></g>`;
  }).join('');
  const tiles = Array.from({ length: LOOP + 1 }, (_, square) => {
    const f = squareFrame(square);
    const kind = SQUARES[square];
    const door = room?.doors[square] ?? -1;
    const owner = door >= 0 ? playerById(room!, room!.sites[door].owner) : null;
    const n = door >= 0 ? sideNormal(f, SITES[door].side) : null;
    return `<g class="tile${highlight.includes(square) ? ' lit' : ''}" data-do="square" data-value="${square}">
      <circle cx="${X(f.x)}" cy="${Y(f.z)}" r="${(ROAD.width * 0.36 * px).toFixed(1)}" fill="${SQUARE_COLOURS[kind]}"/>
      <text x="${X(f.x)}" y="${(Number(Y(f.z)) + 4).toFixed(1)}" class="tile-no">${square || 'GO'}</text>
      ${owner && n ? `<circle cx="${X(f.x + n.x * 0.55)}" cy="${Y(f.z + n.z * 0.55)}" r="6" class="door-dot ${colourClass(owner)}"/>` : ''}</g>`;
  }).join('');
  const cars = (room?.players ?? []).filter(p => !p.out).map((p, i) => {
    const f = squareFrame(p.pos);
    const offset = p.pos === 0 ? (i - 1.5) * 9 : 0;
    return `<circle cx="${(Number(X(f.x)) + offset).toFixed(1)}" cy="${Y(f.z)}" r="9" class="car-dot ${colourClass(p)}" data-do="player" data-value="${safe(p.id)}"/>`;
  }).join('');
  return `<div class="flat-board"><svg viewBox="0 0 ${(BOARD.x * 2 * px).toFixed(0)} ${(BOARD.z * 2 * px).toFixed(0)}" role="img" aria-label="Board">
    <rect width="100%" height="100%" class="grass"/><path d="${path}" class="road" stroke-width="${(ROAD.width * px).toFixed(1)}"/>
    ${parcels}${tiles}${cars}</svg></div>`;
}

/** A title deed. The front has the costs, the back the nightly prices; it flips when tapped. */
export function deedCard(index: number, room: Snapshot | null, flipped = false, css = '') {
  const site = SITES[index];
  const state = room?.sites[index] ?? { owner: null, built: 0, facility: false, bought: 0 };
  const owner = room ? playerById(room, state.owner) : undefined;
  const current = state.built ? (state.facility ? site.rates.length : state.built - 1) : -1;
  const rows = [...site.rates.map((rate, k) => ({ label: (k + 1) + ' building' + (k ? 's' : ''), rate, stars: stars(index, { built: k + 1, facility: false }) })),
    { label: '+ ' + site.facility.name, rate: site.facilityRate, stars: stars(index, { built: site.stages.length, facility: true }) }];
  return `<div class="deed ${css}${flipped ? ' flipped' : ''}" data-do="flip" data-value="${index}" data-colour-index="${index}" role="button" aria-label="${safe(site.name)} title deed. Tap to turn over.">
    <div class="deed-inner">
      <div class="deed-face front site-${site.id}">
        <div class="deed-band"><span class="deed-kicker">Title deed</span><b>${safe(site.name)}</b>${starRow(stars(index, state), maxStars(index))}</div>
        <dl class="deed-costs">
          <div><dt>Land</dt><dd>${money(site.land)}</dd></div>
          <div><dt>Forced buy-back</dt><dd>${money(site.buyback)}</dd></div>
          <div><dt>Entrance</dt><dd>${money(site.entrance)}</dd></div>
        </dl>
        <ol class="deed-stages">${site.stages.map((cost, k) => `<li class="${k < state.built ? 'done' : ''}"><span>${safe(site.stageNames[k])}</span><b>${money(cost)}</b></li>`).join('')}
          <li class="facility${state.facility ? ' done' : ''}"><span>${safe(site.facility.name)}</span><b>${money(site.facility.cost)}</b></li></ol>
        <p class="deed-owner">${owner ? 'Owned by <b class="' + colourClass(owner) + '">' + safe(owner.id === room?.you ? 'you' : short(owner.name)) + '</b>' : 'For sale by the bank'}</p>
      </div>
      <div class="deed-face back site-${site.id}">
        <div class="deed-band"><span class="deed-kicker">Price of a stay</span><b>${safe(site.short)}</b></div>
        <table class="rates"><thead><tr><th>Nights</th>${[1, 2, 3, 4, 5, 6].map(n => `<th>${n}</th>`).join('')}</tr></thead>
          <tbody>${rows.map((row, k) => `<tr class="${k === current ? 'now' : ''}"><th>${safe(row.label)} <span class="stars mini">${starIcons(row.stars)}</span></th>${[1, 2, 3, 4, 5, 6].map(n => `<td>${(row.rate * n).toLocaleString('en-GB')}</td>`).join('')}</tr>`).join('')}</tbody></table>
        <p class="small">Guests pay one night’s price times the nights die.</p>
      </div>
    </div></div>`;
}

const sheetHead = (title: string, sub = '') => `<header class="sheet-head"><h2 id="dialog-title">${title}</h2>${sub ? `<p class="small muted">${sub}</p>` : ''}</header>`;

export function siteSheet(room: Snapshot, index: number, flipped: boolean) {
  const site = SITES[index];
  const state = room.sites[index];
  const entrances = room.doors.flatMap((s, square) => s === index ? [square] : []);
  const owner = playerById(room, state.owner);
  const rate = nightly(index, state);
  return `${sheetHead(safe(site.name), safe(site.blurb))}
    <div class="sheet-deed">${deedCard(index, room, flipped, 'pop')}</div>
    <ul class="facts">
      <li><span>Owner</span><b>${owner ? safe(owner.id === room.you ? 'You' : short(owner.name)) : 'The bank'}</b></li>
      <li><span>Built</span><b>${state.built} of ${site.stages.length}${state.facility ? ' + ' + safe(site.facility.name) : ''}</b></li>
      <li><span>One night</span><b>${rate ? money(rate) : '—'}</b></li>
      <li><span>Entrances</span><b>${entrances.length ? entrances.map(s => 'square ' + s).join(', ') : 'none yet'}</b></li>
      <li><span>Road squares</span><b>${site.squares.join(', ')}${site.striped.length ? ' (no entrance on ' + site.striped.join(', ') + ')' : ''}</b></li>
      ${owner ? `<li><span>Worth at cost</span><b>${money(siteValue(index, state, room.doors))}</b></li>` : ''}
    </ul>`;
}

export function squareSheet(room: Snapshot, square: number) {
  const kind = SQUARES[square];
  const door = room.doors[square];
  const help: Record<string, string> = {
    start: 'Everyone starts here. Nobody stops on it again.',
    buy: 'Buy one plot beside this square: bank land at its price, or a rival’s bare land at the forced buy-back price.',
    permit: 'Choose one of your plots and how many buildings, then roll the planning die: green builds at list price, red refuses, the star builds free and ×2 doubles the price.',
    build: 'Add one building to one of your plots for free, or its facility if every building is up.',
    door: 'Place one free entrance for a hotel that has at least one building.',
  };
  const sides = FRONTAGE[square].map(([index, side]) => `${safe(SITES[index].name)} (${side === 'in' ? 'inside' : 'outside'}${SITES[index].striped.includes(square) ? ', striped kerb' : ''})`);
  const owner = door >= 0 ? playerById(room, room.sites[door].owner) : null;
  return `${sheetHead(square ? 'Square ' + square + ' · ' + SQUARE_NAMES[kind] : 'Start', help[kind])}
    <ul class="facts"><li><span>Beside</span><b>${sides.join(' · ') || 'No hotel plots'}</b></li>
      <li><span>Entrance</span><b>${door >= 0 ? safe(SITES[door].name) + ' · ' + safe(owner ? (owner.id === room.you ? 'yours' : short(owner.name)) : '') + ' · ' + money(nightly(door, room.sites[door])) + ' a night' : 'None'}</b></li></ul>`;
}

export function buySheet(room: Snapshot) {
  const me = you(room);
  const list = offers(room, me.id, me.pos);
  return `${sheetHead('Buy land', 'You may buy one plot beside square ' + me.pos + '. Building starts from your next turn.')}
    <div class="deed-row">${list.map(offer => {
      const seller = playerById(room, offer.seller);
      return `<div class="offer">${deedCard(offer.site, room, false, 'pop')}
        <p class="small">${seller ? 'Forced buy-back from ' + safe(short(seller.name)) : 'From the bank'}</p>
        ${button('buy', 'Buy for ' + money(offer.price), 'primary', me.cash < offer.price, offer.site)}</div>`;
    }).join('')}</div>
    <div class="sheet-actions">${button('pass', 'Don’t buy', 'secondary')}</div>`;
}

export function permitSheet(room: Snapshot, chosen: number, count: number) {
  const me = you(room);
  const list = buildableSites(room, me.id);
  const site = chosen >= 0 ? SITES[chosen] : null;
  const state = chosen >= 0 ? room.sites[chosen] : null;
  const left = site && state ? site.stages.length - state.built : 0;
  const n = Math.max(1, Math.min(count, left));
  const cost = site && state ? site.stages.slice(state.built, state.built + n).reduce((a, b) => a + b, 0) : 0;
  return `${sheetHead('Planning permit', 'Pick a plot and how many buildings, in order, then roll the planning die.')}
    <div class="pick-list">${list.map(index => {
      const s = room.sites[index];
      return `<button type="button" class="pick site-${SITES[index].id}${index === chosen ? ' on' : ''}" data-do="permit-site" data-value="${index}" aria-pressed="${index === chosen}">
        <b>${safe(SITES[index].name)}</b><span class="small">${s.built} of ${SITES[index].stages.length} built · next ${money(SITES[index].stages[s.built])}</span></button>`;
    }).join('')}</div>
    ${site && state ? `<div class="permit-box">
      <div class="setting"><span>Buildings</span><div class="stepper">${button('permit-count', '−', 'step', n <= 1, n - 1)}<b>${n}</b>${button('permit-count', '+', 'step', n >= left, n + 1)}</div></div>
      <ol class="deed-stages compact">${site.stages.map((c, k) => k < state.built ? '' : `<li class="${k < state.built + n ? 'chosen' : ''}"><span>${safe(site.stageNames[k])}</span><b>${money(c)}</b></li>`).join('')}</ol>
      <div class="die-legend"><span class="g">Green (3 faces) · pay ${money(cost)}</span><span class="r">Red · refused</span><span class="f">Star · free</span><span class="d">×2 · pay ${money(cost * 2)}</span></div>
      ${button('permit', me.cash < cost ? 'You need ' + money(cost) : 'Roll the planning die', 'primary big', me.cash < cost, chosen)}
    </div>` : '<p class="small muted">Choose a plot above.</p>'}
    <div class="sheet-actions">${button('pass', 'Skip the permit', 'secondary')}</div>`;
}

export function buildSheet(room: Snapshot) {
  const me = you(room);
  const list = buildableSites(room, me.id, true);
  return `${sheetHead('Free building', 'Add the next building to one plot for nothing, or its facility if every building is up.')}
    <div class="pick-list">${list.map(index => {
      const s = room.sites[index];
      const site = SITES[index];
      const next = s.built < site.stages.length ? site.stageNames[s.built] + ' (' + money(site.stages[s.built]) + ')' : site.facility.name + ' (' + money(site.facility.cost) + ')';
      return `<button type="button" class="pick site-${site.id}" data-do="free-build" data-value="${index}"><b>${safe(site.name)}</b><span class="small">Adds ${safe(next)}</span></button>`;
    }).join('')}</div>
    <div class="sheet-actions">${button('pass', 'Skip', 'secondary')}</div>`;
}

export function doorSheet(room: Snapshot, paid: boolean, chosen: number) {
  const me = you(room);
  const list = paid ? (room.turn?.doors ?? []).filter(site => doorSquares(site, room.doors).length) : doorSites(room, me.id);
  const squares = chosen >= 0 ? doorSquares(chosen, room.doors) : [];
  return `${sheetHead(paid ? 'Buy entrances' : 'Free entrance', paid ? 'You passed the control tower: buy one entrance for each hotel with a building.' : 'Put one free entrance on the road beside a hotel with a building.')}
    <div class="pick-list">${list.map(index => `<button type="button" class="pick site-${SITES[index].id}${index === chosen ? ' on' : ''}" data-do="door-site" data-value="${index}" aria-pressed="${index === chosen}">
      <b>${safe(SITES[index].name)}</b><span class="small">${paid ? money(SITES[index].entrance) + ' · ' : ''}${money(nightly(index, room.sites[index]))} a night</span></button>`).join('')}</div>
    ${chosen >= 0 ? `<p class="small">Tap a glowing square on the board, or choose one here:</p>
      <div class="square-pick">${squares.map(sq => button('door', 'Square ' + sq, 'chip', paid && me.cash < SITES[chosen].entrance, sq)).join('')}</div>` : ''}
    <div class="sheet-actions">${button(paid ? 'dismiss' : 'pass', paid ? 'Done' : 'Skip', 'secondary')}</div>`;
}

export function facilitySheet(room: Snapshot) {
  const me = you(room);
  return `${sheetHead('Facilities', 'Every building is up on these hotels. A facility raises the nightly price.')}
    <div class="pick-list">${facilitySites(room, me.id).map(index => {
      const site = SITES[index];
      return `<div class="pick static site-${site.id}"><b>${safe(site.facility.name)} · ${safe(site.short)}</b>
        <span class="small">${money(site.rates.at(-1)!)} → ${money(site.facilityRate)} a night</span>
        ${button('facility', 'Open for ' + money(site.facility.cost), 'primary', me.cash < site.facility.cost, index)}</div>`;
    }).join('')}</div>`;
}

export function debtSheet(room: Snapshot) {
  const me = you(room);
  const debt = room.turn?.debt;
  if (!debt) return sheetHead('All settled');
  const creditor = playerById(room, debt.creditor);
  const options = room.sites.flatMap((s, index) => s.owner === me.id && index !== debt.keep ? [index] : []);
  return `${sheetHead('Raise ' + money(debt.amount - me.cash), 'You owe ' + money(debt.amount) + ' to ' + (creditor ? safe(short(creditor.name)) : 'the bank') + ' and have ' + money(me.cash) + '. Put a hotel up for auction: the highest bid wins it with everything on it. With no bids, it is cleared and goes back to the bank.')}
    <div class="pick-list">${options.map(index => `<div class="pick static site-${SITES[index].id}"><b>${safe(SITES[index].name)}</b>
      <span class="small">${room.sites[index].built} building${room.sites[index].built === 1 ? '' : 's'} · worth ${money(siteValue(index, room.sites[index], room.doors))} at cost</span>
      ${button('sell', 'Auction it', 'primary', false, index)}</div>`).join('')}</div>`;
}

export function playerSheet(room: Snapshot, id: string) {
  const player = playerById(room, id);
  if (!player) return sheetHead('Player left');
  const owned = room.sites.flatMap((s, index) => s.owner === id ? [index] : []);
  return `${sheetHead(safe(player.id === room.you ? 'You' : short(player.name)), PLAYER_COLOURS[player.colour].name + ' car' + (player.bot ? ' · ' + levelName(player.bot) + ' bot' : '') + (player.out ? ' · out of the game' : ' · on square ' + (player.pos || 'Start')))}
    <ul class="facts"><li><span>Cash</span><b>${money(player.cash)}</b></li><li><span>Net worth</span><b>${money(player.worth)}</b></li></ul>
    ${owned.length ? `<div class="pick-list">${owned.map(index => `<button type="button" class="pick site-${SITES[index].id}" data-do="site" data-value="${index}">
      <b>${safe(SITES[index].name)}</b><span class="small">${room.sites[index].built}/${SITES[index].stages.length} built${room.sites[index].facility ? ' + facility' : ''} · ${money(nightly(index, room.sites[index]))} a night · ${room.doors.filter(d => d === index).length} entrance${room.doors.filter(d => d === index).length === 1 ? '' : 's'}</span></button>`).join('')}</div>`
      : '<p class="muted small">No hotels yet.</p>'}`;
}

export function auctionPanel(room: Snapshot, now: number, locked: boolean) {
  const auction = room.auction;
  if (!auction) return '';
  const me = you(room);
  const seller = playerById(room, auction.seller)!;
  const high = auction.high ? playerById(room, auction.high.player) : null;
  const left = Math.max(0, Math.ceil((auction.endsAt - now) / 1000));
  const floor = (auction.high?.amount ?? 0) + 50;
  const canBid = me.id !== seller.id && !me.out;
  const steps = [50, 250, 1000].map(step => Math.ceil(((auction.high?.amount ?? 0) + step) / 50) * 50);
  return `<section class="auction" role="dialog" aria-label="Auction">
    <div class="auction-head"><span class="kicker">Auction</span><b>${safe(SITES[auction.site].name)}</b><span class="auction-clock" id="auction-clock">${left}s</span></div>
    <div class="auction-body">${deedCard(auction.site, room, false, 'mini')}
      <div class="auction-info"><p class="small">${safe(seller.id === room.you ? 'You are' : short(seller.name) + ' is')} selling to pay a debt. No reserve.</p>
        <p class="auction-high">${high ? 'Highest bid <b>' + money(auction.high!.amount) + '</b> · ' + safe(high.id === room.you ? 'you' : short(high.name)) : 'No bids yet'}</p>
        ${canBid ? `<div class="bid-row">${steps.map(amount => button('bid', money(amount), 'chip', locked || amount > me.cash || amount < floor, amount)).join('')}</div>
          <form id="bid-form" class="bid-form"><input name="bid" type="number" inputmode="numeric" min="${floor}" step="50" max="${me.cash}" placeholder="${floor}" aria-label="Your bid in pounds"><button class="primary"${disabled(locked)}>Bid</button></form>`
          : '<p class="small muted">Watch the bids roll in.</p>'}
      </div></div><div class="auction-bar" id="auction-bar"><i></i></div></section>`;
}

export function resultSummary(room: Snapshot) {
  const result = room.result;
  if (!result) return '';
  const names = result.winners.map(id => playerById(room, id)?.name ?? 'Someone').map(short);
  return `<section class="result-card"><span class="crown">${iconSvg(UI.crown)}</span><h2>${names.map(safe).join(' and ')} win${names.length > 1 ? '' : 's'}!</h2>
    <p class="small muted">${result.reason === 'last' ? 'Last hotelier standing' : 'Richest when the time ran out'} · ${result.turns} turns</p>
    <ol class="standings">${result.standings.map(row => {
      const p = playerById(room, row.id);
      return `<li class="${p ? colourClass(p) : ''}"><span class="place">${row.place}</span><b>${safe(p ? short(p.name) : 'Left')}</b><span>${row.out ? 'Out' : money(row.worth)}</span></li>`;
    }).join('')}</ol></section>`;
}

export function activityView(items: Activity[], room: Snapshot, all: boolean) {
  return `${sheetHead('Activity')}<ol class="activity">${items.map(item => {
    const p = playerById(room, item.player ?? null);
    return `<li class="${p ? colourClass(p) : ''}"><span class="small muted">Turn ${item.turn}</span> ${safe(item.text)}</li>`;
  }).join('')}</ol>${all ? '' : button('older', 'Show earlier', 'text-button')}`;
}

export function settingsView(sound: boolean, vibrate: boolean, reduced: boolean, boardMode: boolean, room: Snapshot | null, now: number, locked: boolean) {
  const toggle = (action: string, label: string, on: boolean, note = '') =>
    `<div class="setting"><span>${label}${note ? `<small class="muted">${note}</small>` : ''}</span><button type="button" class="switch" role="switch" aria-checked="${on}" aria-label="${label}" data-do="${action}"><i></i></button></div>`;
  const active = room?.players.find(p => p.id === room.turn?.player);
  const host = room?.players.find(p => p.id === room.host);
  return `${sheetHead('Settings')}
    ${toggle('sound', 'Sound', sound)}${toggle('vibrate', 'Vibrate on your turn', vibrate, 'Android only')}
    ${toggle('motion', 'Animations', !reduced)}${toggle('view', '3D board', boardMode, 'Off shows a flat map')}
    <div class="setting"><span>Full screen</span>${button('fullscreen', iconSvg(UI.expand) + ' Toggle', 'chip')}</div>
    ${room && active && active.awaySince !== null && active.awaySince + GRACE_MS <= now && room.turn ? button('skip', 'Skip ' + safe(short(active.name)) + '’s turn', 'secondary', locked) : ''}
    ${room && host && host.awaySince !== null && host.awaySince + GRACE_MS <= now && room.host !== room.you ? button('claim', 'Become host', 'secondary', locked) : ''}`;
}

export const leaveView = `${sheetHead('Leave the game?', 'Your seat is kept: open the invite again on this phone to come back.')}`;

export const guide = `${sheetHead('How to play')}<ol class="rules">
  <li><b>Goal.</b> Be the last hotelier with money. Everyone starts with £12,000 (the host can change it). With a game length set, the richest player wins when time is up.</li>
  <li><b>Move.</b> Roll the die and drive that many squares. If the square is taken, carry on to the next free one. Roll a 6 and you get another turn.</li>
  <li><b>Stay.</b> Stop on a rival’s entrance and you are their guest: a second die sets the nights, and you pay one night’s price times the nights. Then you still use the square.</li>
  <li><b>Buy land.</b> On a green square, buy one plot beside it. A rival’s plot with no building on it can be bought from them at the forced buy-back price, and they must sell.</li>
  <li><b>Build.</b> On an orange square, choose one of your plots and how many buildings (in order). Roll the planning die: green builds at list price (three faces), red refuses, the gold star builds free and ×2 doubles the price. You must pay a ×2, even if it means an auction.</li>
  <li><b>Free squares.</b> Gold gives one free building (or the facility once every building is up). Red gives one free entrance.</li>
  <li><b>Airport.</b> Pass the red line by the hangar and the bank pays you £2,000, every lap. Pass the yellow line by the control tower to buy one entrance per hotel.</li>
  <li><b>Entrances.</b> One per square, on the road beside the hotel, never on a yellow-and-black kerb. No entrance, no guests.</li>
  <li><b>Facilities.</b> On a later turn after a hotel’s last building, buy its facility for the top price.</li>
  <li><b>Short of cash?</b> Auction hotels (15 seconds, no reserve) until you can pay. Nobody bids and the hotel comes down. Nothing left to sell and you are out.</li>
</ol>`;

export { SITES, money };
