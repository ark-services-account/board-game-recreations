import { CASH_RANGE, GAME_NAME, GRACE_MS, SITES, buildableSites, displayCode, doorSquares, money, normaliseCode } from './shared.ts';
import type { Activity, BotLevel, Command, PublicRoom, Settings, Snapshot } from './shared.ts';
import {
  activityView, auctionPanel, buildSheet, buySheet, debtSheet, deedCard, doorSheet, facilitySheet, gameView, guide, header, landing,
  leaveView, lobby, permitSheet, playerSheet, resultSummary, safe, settingsView, siteSheet, squareSheet,
} from './view.ts';
import type { BoardView, Pick, mountBoard } from './board.ts';
import './style.css';

const root = document.querySelector<HTMLElement>('#app')!;
const dialog = document.querySelector<HTMLDialogElement>('#dialog')!;
const overlay = document.querySelector<HTMLElement>('#overlay')!;
const invite = new URL(location.href).searchParams.get('room') ?? '';
function getPreference(key: string) {
  try { return localStorage.getItem('hh-' + key); } catch { return null; }
}
function preference(key: string, value: string) {
  try { localStorage.setItem('hh-' + key, value); } catch { /* Preferences are optional. */ }
}
let mode = invite ? 'join' : '';
let codeInput = invite;
let nameInput = getPreference('name') ?? '';
let code = '';
let room: Snapshot | null = null;
/** The state on screen. It trails `room` while the board plays out what happened, one snapshot at a time. */
let displayed: Snapshot | null = null;
let animating = false;
const queue: Snapshot[] = [];
let source: EventSource | null = null;
let connected = false;
let lastSignal = 0;
let offset = 0;
let message = '';
let entryBusy = false;
let publicRooms: PublicRoom[] | null = null;
let older: Activity[] = [];
let allHistory = false;
let pending: { id: string; command: Command } | null = null;
let sending = false;
let pulseBusy = false;
let pulseFailed = false;
let lastTick = '';
let audio: AudioContext | undefined;
let sound = getPreference('sound') !== 'off';
let reduced = getPreference('motion') === 'low';
let vibrate = getPreference('vibrate') !== 'off';
let boardMode = getPreference('board') !== 'flat';
let board: ReturnType<typeof mountBoard> | undefined;
let boardDemo = false;
let boardLoading = false;
let announcedTurn = '';
let autoSheet = '';
let auctionKey = '';
let wakeLock: { release(): Promise<void> } | null = null;
type Sheet = { kind: string; value?: number | string };
let sheet: Sheet | null = null;
const flipped = new Set<number>();
let permitSite = -1;
let permitCount = 1;
let doorSite = -1;
const canvas = document.createElement('div');
canvas.className = 'board-canvas';
const coarse = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
// Touch devices held upright in a game are asked to turn sideways (style.css, .rotate-hint).
if (navigator.maxTouchPoints > 0) document.documentElement.classList.add('touch');

class RequestError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
async function api<T>(path: string, post?: object): Promise<T> {
  const response = await fetch(BASE + path, {
    credentials: 'same-origin',
    signal: AbortSignal.timeout(6500),
    ...(post ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Ark': '1' }, body: JSON.stringify(post) } : {}),
  });
  const body = await response.json();
  if (!response.ok) throw new RequestError(body.error ?? 'The server could not confirm that.', response.status);
  return body as T;
}
const endpoint = (route: string) => '/api/rooms/' + code + '/' + route;
const serverNow = () => Date.now() + offset;
const locked = () => !connected || Boolean(pending) || animating;
const inGame = () => Boolean(room && room.phase !== 'lobby');
const view = () => displayed ?? room;
const me = () => room?.players.find(p => p.id === room!.you);
const myTurn = () => Boolean(room?.turn && room.turn.player === room.you && room.phase === 'playing' && !room.auction);
const short = (name: string) => name.replace(/\s*\(.*\)/, '');
const nameOf = (id: string | null | undefined) => {
  const p = room?.players.find(q => q.id === id);
  return p ? (p.id === room!.you ? 'You' : short(p.name)) : 'The bank';
};

function alertUser(text: string) {
  message = text;
  renderMessage();
}

function renderMessage() {
  for (const container of document.querySelectorAll('#message')) {
    container.textContent = message;
    if (pending && !sending && connected) {
      const retry = document.createElement('button');
      retry.className = 'text-button';
      retry.dataset.do = 'retry';
      retry.textContent = 'Check request again';
      container.append(' ', retry);
    }
  }
}

type Sound = 'buy' | 'roll' | 'turn' | 'clack' | 'cash' | 'build' | 'bad' | 'win' | 'bid';
function bell(event: Sound) {
  if (!sound) return;
  try {
    audio ??= new AudioContext();
    if (audio.state !== 'running') return;
    const chords: Record<Sound, number[]> = {
      buy: [523, 659, 784], roll: [196, 247, 294], turn: [659, 880, 1047], clack: [1500, 950], cash: [1318, 1568],
      build: [392, 523, 659, 784], bad: [311, 233], win: [523, 659, 784, 1047, 1319], bid: [880, 988],
    };
    chords[event].forEach((frequency, index) => {
      const tone = audio!.createOscillator();
      const volume = audio!.createGain();
      const start = audio!.currentTime + index * (event === 'clack' ? 0.03 : 0.08);
      tone.type = event === 'bad' ? 'sawtooth' : event === 'clack' ? 'square' : 'sine';
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0.001, start);
      volume.gain.exponentialRampToValueAtTime(event === 'clack' ? 0.03 : 0.08, start + 0.012);
      volume.gain.exponentialRampToValueAtTime(0.001, start + (event === 'bad' ? 0.35 : 0.22));
      tone.connect(volume).connect(audio!.destination);
      tone.start(start);
      tone.stop(start + 0.4);
    });
  } catch { /* Audio is optional */ }
}

const boardView = (state: Snapshot): BoardView => ({
  sites: state.sites, doors: state.doors,
  players: state.players.map(p => ({ id: p.id, colour: p.colour, pos: p.pos, out: p.out })),
});

function mountCanvas() {
  const slot = root.querySelector('#board-slot');
  if (!slot) {
    // No board on this page (the lobby): free the landing page's demo board rather than keep it in memory.
    if (board) { board.destroy(); board = undefined; }
    return;
  }
  const demo = !room || room.phase === 'lobby';
  if (board && boardDemo !== demo) {
    board.destroy();
    board = undefined;
  }
  slot.append(canvas);
  if (board) {
    if (!demo && room && !animating) board.update(boardView(view()!), reduced);
    return;
  }
  if (boardLoading) return;
  boardLoading = true;
  import('./board.ts').then(({ mountBoard: mount }) => {
    if (!canvas.isConnected || !boardMode) return;
    boardDemo = demo;
    board = mount(canvas, pick, useFallback, demo);
    if (!demo && room) board.update(boardView(view()!), reduced);
    insetKey = '';
    fitInsets();
    syncHighlights();
  }).catch(error => { console.error('3D board failed', error); useFallback(); }).finally(() => { boardLoading = false; });
}

function useFallback() {
  boardMode = false;
  board?.destroy();
  board = undefined;
  render();
  if (room) alertUser('3D is not available on this device, so the flat map is showing.');
}

function render() {
  const focus = document.activeElement;
  const field = focus instanceof HTMLElement && root.contains(focus) ? focus : null;
  const key = field?.getAttribute('name') ? '[name="' + CSS.escape(field.getAttribute('name')!) + '"]'
    : field?.dataset.do ? '[data-do="' + CSS.escape(field.dataset.do) + '"]' + (field.dataset.value ? '[data-value="' + CSS.escape(field.dataset.value) + '"]' : '') : '';
  const selectedText = field instanceof HTMLInputElement && field.type === 'text' ? [field.selectionStart, field.selectionEnd] as const : null;
  const state = view();
  root.classList.toggle('reduced', reduced);
  const playing = Boolean(state && state.phase !== 'lobby');
  document.documentElement.classList.toggle('in-game', playing);
  root.innerHTML = playing
    ? gameView(state!, locked(), sending, boardMode, connected, highlightSquares())
    : (state ? header(code, connected) : '') + (state === null
      ? landing(mode, codeInput, nameInput, entryBusy, publicRooms, boardMode)
      : lobby(state, state.settings, locked(), serverNow()));
  mountCanvas();
  fitInsets();
  renderMessage();
  renderAuction(true);
  updateClock();
  if (dialog.open && room) refreshSheet();
  if (key && !dialog.open) {
    const next = root.querySelector<HTMLElement>(key);
    next?.focus({ preventScroll: true });
    if (selectedText && next instanceof HTMLInputElement) next.setSelectionRange(...selectedText);
  }
}

/** Tell the 3D board how much of the screen the HUD covers, so the board is framed in the space between. */
let insetKey = '';
function fitInsets() {
  if (!board || !room || room.phase === 'lobby') return;
  const stage = root.querySelector<HTMLElement>('.stage');
  const top = root.querySelector<HTMLElement>('.hud-top');
  const bottom = root.querySelector<HTMLElement>('.hud-bottom');
  const side = root.querySelector<HTMLElement>('.avatars');
  if (!stage || !top || !bottom || !side) return;
  const box = stage.getBoundingClientRect();
  const landscape = innerWidth > innerHeight * 1.15;
  // The HUD may overlap the board's corners a little: on a phone every pixel of board counts.
  const t = (landscape ? top.querySelector('.turn-pill')!.getBoundingClientRect().bottom - 6 : side.getBoundingClientRect().bottom) - box.top;
  const b = (box.bottom - bottom.getBoundingClientRect().top) * (landscape ? 0.55 : 1);
  const l = 0;
  const next = [t, b, l].map(Math.round).join(':') + ':' + Math.round(box.width) + 'x' + Math.round(box.height);
  if (next === insetKey) return;
  insetKey = next;
  board.insets(Math.max(0, t), Math.max(0, b), Math.max(0, l), 0);
}
window.addEventListener('resize', () => { insetKey = ''; fitInsets(); });

function updateClock() {
  const state = room;
  const clock = document.querySelector('#clock');
  if (state && clock) {
    const deadline = state.turn?.deadline;
    const seconds = deadline == null ? null : Math.max(0, Math.ceil((deadline - serverNow()) / 1000));
    clock.textContent = seconds == null ? '' : seconds + 's';
    clock.classList.toggle('urgent', seconds !== null && seconds <= 10);
  }
  const gameClock = document.querySelector('#game-clock');
  if (state?.endsAt && gameClock) {
    const left = Math.max(0, state.endsAt - serverNow());
    gameClock.textContent = left ? Math.floor(left / 60_000) + ':' + String(Math.floor(left / 1000) % 60).padStart(2, '0') + ' left' : 'last turn';
  }
  const auction = state?.auction;
  const auctionClock = document.querySelector('#auction-clock');
  const bar = document.querySelector<HTMLElement>('#auction-bar i');
  if (auction && auctionClock && bar) {
    const left = Math.max(0, auction.endsAt - serverNow());
    auctionClock.textContent = Math.ceil(left / 1000) + 's';
    bar.style.setProperty('--left', String(Math.min(1, left / Math.max(1, auction.endsAt - auction.startedAt))));
  }
}

function renderAuction(force = false) {
  const slot = root.querySelector('#auction-slot');
  if (!slot) return;
  const state = room;
  const key = state?.auction ? state.auction.id + ':' + state.auction.bids + ':' + (locked() ? 1 : 0) + ':' + (me()?.cash ?? 0) : '';
  if (!force && key === auctionKey) return;
  const typing = slot.querySelector<HTMLInputElement>('input[name="bid"]');
  const value = typing?.value ?? '';
  const focused = typing && document.activeElement === typing;
  auctionKey = key;
  slot.innerHTML = state?.auction && state.phase === 'playing' ? auctionPanel(state, serverNow(), locked()) : '';
  const input = slot.querySelector<HTMLInputElement>('input[name="bid"]');
  if (input && value) input.value = value;
  if (input && focused) input.focus({ preventScroll: true });
  updateClock();
}

/** Squares to light up on the board: where the chosen hotel can take an entrance. */
function highlightSquares() {
  if (!room || !sheet || doorSite < 0 || (sheet.kind !== 'door' && sheet.kind !== 'paid-door')) return [];
  return doorSquares(doorSite, room.doors);
}
function syncHighlights() {
  board?.highlight(highlightSquares());
  board?.select(sheet?.kind === 'site' ? Number(sheet.value) : -1);
}

function sheetHtml(item: Sheet) {
  const state = room!;
  switch (item.kind) {
    case 'site': return siteSheet(state, Number(item.value), flipped.has(Number(item.value)));
    case 'square': return squareSheet(state, Number(item.value));
    case 'player': return playerSheet(state, String(item.value));
    case 'buy': return buySheet(state);
    case 'permit': return permitSheet(state, permitSite, permitCount);
    case 'build': return buildSheet(state);
    case 'door': return doorSheet(state, false, doorSite);
    case 'paid-door': return doorSheet(state, true, doorSite);
    case 'facility': return facilitySheet(state);
    case 'debt': return debtSheet(state);
    case 'log': return activityView(mergedActivity(), state, allHistory);
    case 'settings': return settingsView(sound, vibrate, reduced, boardMode, inGame() ? state : null, serverNow(), locked());
    case 'guide': return guide;
    case 'results': return resultSummary(state);
    case 'leave': return leaveView;
    default: return '';
  }
}

function mergedActivity() {
  const items = new Map<number, Activity>();
  for (const item of [...(room?.activity ?? []), ...older]) items.set(item.seq, item);
  return [...items.values()].sort((a, b) => b.seq - a.seq);
}

function openSheet(item: Sheet) {
  if (item.kind === 'permit' && room) {
    const list = buildableSites(room, room.you);
    if (!list.includes(permitSite)) { permitSite = list[0] ?? -1; permitCount = 1; }
  }
  if ((item.kind === 'door' || item.kind === 'paid-door') && sheet?.kind !== item.kind) doorSite = -1;
  sheet = item;
  const controls = item.kind === 'leave'
    ? '<button class="secondary" data-do="dismiss" autofocus>Stay</button><button class="primary danger" data-do="leave-confirm">Leave</button>' : '';
  dialog.dataset.content = item.kind;
  dialog.className = 'sheet sheet-' + item.kind;
  dialog.innerHTML = '<button class="dialog-x" aria-label="Close" data-do="dismiss">×</button>' + (room || item.kind === 'guide' ? sheetHtml(item) : '') +
    (controls ? '<div class="dialog-actions">' + controls + '</div>' : '');
  if (!dialog.open) dialog.showModal();
  syncHighlights();
}

function refreshSheet() {
  if (!sheet || !dialog.open) return;
  const scroll = dialog.scrollTop;
  const before = dialog.querySelector('.deed.pop');
  openSheet(sheet);
  // Only the first appearance of a deed card pops; later refreshes keep it still.
  if (before) dialog.querySelectorAll('.deed.pop').forEach(el => el.classList.remove('pop'));
  dialog.scrollTop = scroll;
}

function closeSheet() {
  if (dialog.open) dialog.close();
}

/** A short banner over the board. */
function banner(html: string, ms = 1800, css = '') {
  const item = document.createElement('div');
  item.className = 'banner ' + css;
  item.innerHTML = html;
  overlay.append(item);
  window.setTimeout(() => {
    item.classList.add('out');
    window.setTimeout(() => item.remove(), reduced ? 0 : 400);
  }, ms);
}

/** A deed card that pops up in the corner when someone buys or builds. */
function cardToast(site: number, line: string) {
  const item = document.createElement('div');
  item.className = 'card-toast';
  item.innerHTML = deedCard(site, room, false, 'mini pop') + `<p>${line}</p>`;
  overlay.append(item);
  window.setTimeout(() => {
    item.classList.add('out');
    window.setTimeout(() => item.remove(), 400);
  }, 2600);
}

function floatCash(id: string, delta: number) {
  const seat = root.querySelector<HTMLElement>('.seat[data-value="' + CSS.escape(id) + '"]');
  if (!seat || !delta) return;
  const box = seat.getBoundingClientRect();
  const tag = document.createElement('div');
  tag.className = 'cash-float ' + (delta > 0 ? 'up' : 'down');
  tag.textContent = (delta > 0 ? '+' : '−') + '£' + Math.abs(delta).toLocaleString('en-GB');
  tag.style.setProperty('--x', box.right + 6 + 'px');
  tag.style.setProperty('--y', box.top + box.height / 2 + 'px');
  document.body.append(tag);
  window.setTimeout(() => tag.remove(), 1900);
}

/** Side effects for one activity item at the moment the board shows it. */
function reveal(item: Activity) {
  const actor = item.player;
  const mine = actor === room?.you;
  switch (item.type) {
    case 'roll':
      bell('clack');
      if (item.roll?.die === 6) banner('<b>Six!</b> Another turn after this one', 1500, 'gold');
      break;
    case 'income':
      bell('cash');
      floatCash(actor!, item.amount ?? 0);
      if (mine) banner('<b>+' + money(item.amount ?? 0) + '</b> from the bank', 1500, 'gold');
      break;
    case 'stay': {
      const stay = item.stay!;
      bell(mine ? 'bad' : 'cash');
      floatCash(actor!, -stay.amount);
      floatCash(stay.owner, stay.amount);
      banner(`<b>${safe(nameOf(actor))} ${mine ? 'stay' : 'stays'} ${stay.nights} night${stay.nights === 1 ? '' : 's'}</b> at ${safe(SITES[stay.site].name)} · ${money(stay.amount)}`, 2200, mine ? 'bad' : '');
      break;
    }
    case 'buy':
      bell('buy');
      floatCash(actor!, -(item.amount ?? 0));
      if (item.from) floatCash(item.from, item.amount ?? 0);
      cardToast(item.site!, `<b>${safe(nameOf(actor))}</b> bought it for ${money(item.amount ?? 0)}`);
      break;
    case 'permit': {
      const permit = item.permit!;
      const labels = { green: ['Approved', 'good'], red: ['Refused', 'bad'], free: ['Free of charge!', 'gold'], double: ['Double price!', 'bad'] } as const;
      const [label, css] = labels[permit.face];
      bell(permit.face === 'red' ? 'bad' : permit.face === 'double' ? 'bad' : 'build');
      banner(`<b>${label}</b> ${safe(SITES[permit.site].short)} · ${permit.built ? permit.built + ' building' + (permit.built === 1 ? '' : 's') : 'nothing built'}${permit.cost ? ' · ' + money(permit.cost) : ''}`, 2000, css);
      if (permit.cost) floatCash(actor!, -permit.cost);
      break;
    }
    case 'build': case 'facility':
      bell('build');
      if (item.amount) floatCash(actor!, -item.amount);
      break;
    case 'door':
      bell('build');
      if (item.amount) floatCash(actor!, -item.amount);
      break;
    case 'auction':
      if (item.amount) bell('bid');
      break;
    case 'sold':
      bell(item.to ? 'buy' : 'bad');
      banner(item.to ? `<b>Sold!</b> ${safe(SITES[item.site!].name)} goes to ${safe(nameOf(item.to))} for ${money(item.amount ?? 0)}`
        : `<b>No bids.</b> ${safe(SITES[item.site!].name)} comes down`, 2400, item.to ? '' : 'bad');
      break;
    case 'out':
      bell('bad');
      banner(`<b>${safe(nameOf(actor))}</b> ${mine ? 'are' : 'is'} out of the game`, 2600, 'bad');
      break;
    case 'end':
      bell('win');
      window.setTimeout(() => openSheet({ kind: 'results' }), 900);
      break;
  }
}

function announceTurn() {
  if (!room?.turn || room.phase !== 'playing' || announcedTurn === room.turn.id) return;
  announcedTurn = room.turn.id;
  if (room.turn.player !== room.you) return;
  if (vibrate) try { navigator.vibrate?.([200, 100, 200]); } catch { /* Not every browser can vibrate. */ }
  bell('turn');
  banner('<b>Your turn</b>', 1300, 'turn');
  if (document.hidden) document.title = '● Your turn · ' + GAME_NAME;
}

/** After the dice and car settle, open the sheet for the square you landed on, once per turn. */
function offerSheet() {
  if (!room || !myTurn() || animating || dialog.open) return;
  const turn = room.turn!;
  const key = turn.id + ':' + turn.phase + ':' + (turn.debt?.amount ?? '');
  if (autoSheet === key) return;
  autoSheet = key;
  if (turn.phase === 'debt') return openSheet({ kind: 'debt' });
  if (turn.phase !== 'act' || turn.squareDone) return;
  const action = root.querySelector<HTMLElement>('.dock .chip[data-do="sheet"]');
  const value = action?.dataset.value;
  if (value && ['buy', 'permit', 'build', 'door'].includes(value)) openSheet({ kind: value });
}

function accept(snapshot: Snapshot, fromStream = false) {
  if (snapshot.code !== code || (room && snapshot.revision < room.revision)) return;
  const before = room;
  const wasConnected = connected;
  offset = snapshot.now - Date.now();
  if (fromStream) {
    connected = true;
    lastSignal = Date.now();
    pulseFailed = false;
    if (!wasConnected && !pending && (message.startsWith('Connection') || message.startsWith('Connecting'))) message = '';
  }
  if (before?.revision === snapshot.revision) {
    if (connected !== wasConnected) render();
    return;
  }
  room = snapshot;
  if (before?.match !== room.match) { older = []; allHistory = false; }
  queue.push(snapshot);
  if (!animating) pump();
  else if (connected !== wasConnected) render();
  if (room.phase === 'playing') void holdWakeLock(); else releaseWakeLock();
  if (!room.turn || room.turn.player !== room.you) document.title = GAME_NAME;
}

/** Shows queued snapshots in order, playing each one's dice, cars and money on the board before moving on. */
function pump() {
  while (queue.length) {
    const next = queue.shift()!;
    const prev = displayed;
    const items = prev && prev.match === next.match && prev.phase !== 'lobby'
      ? next.activity.filter(item => item.seq > prev.sequence).sort((a, b) => a.seq - b.seq) : [];
    // Far behind (a phone woken from sleep): jump to the latest state instead of replaying everything.
    const skip = queue.length >= 3 || document.hidden;
    if (items.length && prev && board && boardMode && !reduced && !skip) {
      const played = board.play(items, boardView(prev), boardView(next), reduced);
      animating = true;
      items.forEach((item, index) => window.setTimeout(() => reveal(item), played.times[index] ?? 0));
      render();
      window.setTimeout(() => {
        displayed = next;
        animating = false;
        render();
        settle();
        pump();
      }, played.duration + 30);
      return;
    }
    for (const item of items) if (!skip || item.type === 'end' || item.type === 'out') reveal(item);
    displayed = next;
  }
  render();
  settle();
}

function settle() {
  if (animating) return;
  announceTurn();
  window.setTimeout(offerSheet, 60);
}

function disconnect(text = 'Connection interrupted. Recovering your seat…') {
  if (!connected && message === text) return;
  connected = false;
  message = text;
  render();
}

function openStream() {
  source?.close();
  if (!code) return;
  const current = new EventSource(BASE + endpoint('live'));
  source = current;
  current.onmessage = event => {
    if (source === current) accept(JSON.parse(event.data) as Snapshot, true);
  };
  current.addEventListener('heartbeat', () => {
    if (source === current) lastSignal = Date.now();
  });
  current.onerror = () => {
    if (source !== current) return;
    disconnect();
    void api<Snapshot>(endpoint('state')).catch(error => {
      if (source === current && error instanceof RequestError && [401, 404].includes(error.status)) {
        leave();
        mode = 'join';
        render();
        alertUser(error.message);
      }
    });
  };
}

function enterRoom(value: string) {
  code = value;
  const url = new URL(location.href);
  url.searchParams.set('room', displayCode(value));
  history.replaceState(null, '', url);
  codeInput = displayCode(value);
  disconnect('Connecting…');
  openStream();
}

function leave() {
  source?.close();
  source = null;
  closeSheet();
  history.replaceState(null, '', BASE + '/');
  code = '';
  room = null;
  displayed = null;
  queue.length = 0;
  animating = false;
  connected = false;
  lastSignal = 0;
  pending = null;
  sending = false;
  older = [];
  message = '';
  mode = '';
  publicRooms = null;
  releaseWakeLock();
  void loadPublic();
  document.title = GAME_NAME;
  render();
}

async function submitAction(command?: Command) {
  if (!connected || sending || (command && pending) || (!command && !pending)) return;
  if (command) pending = { id: crypto.randomUUID(), command };
  const request = pending!;
  const roomCode = code;
  sending = true;
  message = '';
  render();
  try {
    const snapshot = await api<Snapshot>(endpoint('act'), { id: request.id, ...request.command });
    if (code !== roomCode || pending !== request) return;
    pending = null;
    sending = false;
    accept(snapshot);
  } catch (error) {
    if (code !== roomCode || pending !== request) return;
    if (error instanceof RequestError && error.status < 500) {
      pending = null;
      message = error.message;
      bell('bad');
      if (error.status === 401) disconnect();
    } else {
      disconnect('Connection interrupted. Your move may have reached the server.');
      openStream();
    }
  } finally {
    if (code === roomCode) {
      sending = false;
      render();
    }
  }
}

function turnCommand<T extends object>(extra: T) {
  return { turn: room!.turn!.id, ...extra };
}

function pick(target: Pick) {
  if (!room || room.phase === 'lobby') return;
  if (target.kind === 'square' && sheet && (sheet.kind === 'door' || sheet.kind === 'paid-door') && doorSite >= 0 &&
    doorSquares(doorSite, room.doors).includes(target.square) && myTurn()) {
    void submitAction({ type: 'door', ...turnCommand({ site: doorSite, square: target.square, paid: sheet.kind === 'paid-door' }) });
    return;
  }
  if (target.kind === 'site') openSheet({ kind: 'site', value: target.site });
  else if (target.kind === 'square') openSheet({ kind: 'square', value: target.square });
  else openSheet({ kind: 'player', value: target.id });
}

async function goFullscreen() {
  if (!coarse) return;
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
    await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape');
  } catch { /* iPhones cannot lock; the rotate hint covers them. */ }
}

async function holdWakeLock() {
  if (wakeLock || document.hidden) return;
  try {
    const nav = navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void>; addEventListener(t: string, f: () => void): void }> } };
    const lock = await nav.wakeLock?.request('screen');
    if (!lock) return;
    wakeLock = lock;
    lock.addEventListener('release', () => { wakeLock = null; });
  } catch { /* Keeping the screen awake is a nicety. */ }
}
function releaseWakeLock() {
  void wakeLock?.release().catch(() => undefined);
  wakeLock = null;
}

async function loadPublic() {
  if (room || code) return;
  try { publicRooms = await api<PublicRoom[]>('/api/public'); } catch { publicRooms = publicRooms ?? []; }
  if (!room && !code) {
    const list = root.querySelector('.public-games');
    const fresh = document.createElement('div');
    fresh.innerHTML = landing(mode, codeInput, nameInput, entryBusy, publicRooms, boardMode);
    const next = fresh.querySelector('.public-games');
    if (list && next) list.replaceWith(next);
  }
}

function updateInputs(event: Event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || input.form?.id !== 'entry') return;
  if (input.name === 'name') nameInput = input.value;
  if (input.name === 'code') codeInput = input.value;
}
root.addEventListener('input', updateInputs);

root.addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.target as HTMLFormElement;
  if (form.id === 'bid-form' && room?.auction) {
    const amount = Number(new FormData(form).get('bid'));
    return void submitAction({ type: 'bid', auction: room.auction.id, amount });
  }
  if (form.id !== 'entry' || entryBusy) return;
  void goFullscreen();
  entryBusy = true;
  message = '';
  render();
  try {
    const entry = await api<{ code: string }>('/api/rooms', { name: nameInput, ...(mode === 'join' ? { code: codeInput } : {}) });
    preference('name', nameInput);
    enterRoom(entry.code);
  } catch (error) {
    message = error instanceof RequestError ? error.message : 'The server is unreachable. Try again shortly.';
  } finally {
    entryBusy = false;
    render();
  }
});

async function unlockAudio() {
  try {
    audio ??= new AudioContext();
    await audio.resume();
  } catch { /* Audio is optional */ }
}

function changeSetting(patch: Partial<Settings>) {
  if (!room) return;
  void submitAction({ type: 'settings', settings: { ...room.settings, ...patch }, revision: room.revision });
}

async function perform(target: HTMLElement, event: Event) {
  const action = target.dataset.do;
  const raw = target.dataset.value;
  const value = Number(raw);
  if (action === 'brand') { event.preventDefault(); return room ? openSheet({ kind: 'leave' }) : undefined; }
  if (action === 'dismiss') return closeSheet();
  if (action === 'create-mode' || action === 'join-mode') {
    mode = action === 'create-mode' ? 'create' : 'join';
    message = '';
    render();
    root.querySelector<HTMLInputElement>('#entry input')?.focus();
    return;
  }
  if (action === 'public-join') {
    mode = 'join';
    codeInput = raw ?? '';
    message = '';
    render();
    root.querySelector<HTMLInputElement>('#entry input[name="name"]')?.focus();
    return;
  }
  if (action === 'guide') return openSheet({ kind: 'guide' });
  if (action === 'leave') return openSheet({ kind: 'leave' });
  if (action === 'leave-confirm') return leave();
  if (action === 'vibrate') {
    vibrate = !vibrate;
    preference('vibrate', vibrate ? 'on' : 'off');
    if (vibrate) try { navigator.vibrate?.(120); } catch { /* optional */ }
    return refreshSheet();
  }
  if (action === 'sound') {
    sound = !sound;
    preference('sound', sound ? 'on' : 'off');
    if (sound) { await unlockAudio(); bell('buy'); }
    return refreshSheet();
  }
  if (action === 'motion') {
    reduced = !reduced;
    preference('motion', reduced ? 'low' : 'full');
    render();
    return refreshSheet();
  }
  if (action === 'view') {
    boardMode = !boardMode;
    preference('board', boardMode ? '3d' : 'flat');
    if (!boardMode) { board?.destroy(); board = undefined; }
    insetKey = '';
    render();
    return refreshSheet();
  }
  if (action === 'fullscreen') {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
    } catch { alertUser('Full screen is not available in this browser. On iPhone, add the page to your home screen.'); }
    return;
  }
  if (action === 'flip') {
    if (flipped.has(value)) flipped.delete(value); else flipped.add(value);
    target.classList.toggle('flipped');
    return;
  }
  if (!room) return;
  if (action === 'settings') return openSheet({ kind: 'settings' });
  if (action === 'log') return openSheet({ kind: 'log' });
  if (action === 'results') return openSheet({ kind: 'results' });
  if (action === 'player') return openSheet({ kind: 'player', value: raw });
  if (action === 'site') return openSheet({ kind: 'site', value });
  if (action === 'square') return pick({ kind: 'square', square: value });
  if (action === 'sheet') return openSheet({ kind: raw ?? '' });
  if (action === 'reset') return board?.reset();
  if (action === 'copy-code' || action === 'share') {
    const link = location.origin + BASE + '/?room=' + displayCode(room.code);
    if (action === 'share' && navigator.share) {
      try { await navigator.share({ title: GAME_NAME, text: 'Join my Hotel Hustle table. Code ' + displayCode(room.code), url: link }); return; } catch { /* fall back to copying */ }
    }
    try {
      await navigator.clipboard.writeText(action === 'share' ? link : displayCode(room.code));
      alertUser(action === 'share' ? 'Invite link copied.' : 'Room code copied.');
    } catch { alertUser('Code ' + displayCode(room.code) + ' · ' + link); }
    return;
  }
  // Lobby.
  if (action === 'start') { void goFullscreen(); return submitAction({ type: 'start', revision: room.revision }); }
  if (action === 'claim' || action === 'rematch') { closeSheet(); return submitAction({ type: action, revision: room.revision }); }
  if (action === 'add-bot') return submitAction({ type: 'add-bot', level: raw as BotLevel, revision: room.revision });
  if (action === 'remove-bot') return submitAction({ type: 'remove-bot', seat: raw ?? '', revision: room.revision });
  if (action === 'visibility') return submitAction({ type: 'visibility', public: !room.public, revision: room.revision });
  if (action === 'setting') return changeSetting({ [target.dataset.field ?? '']: value });
  if (action === 'cash-down' || action === 'cash-up') {
    const cash = Math.min(CASH_RANGE[1], Math.max(CASH_RANGE[0], room.settings.cash + (action === 'cash-up' ? 1000 : -1000)));
    return changeSetting({ cash });
  }
  // Turn actions.
  if (action === 'bid' && room.auction) return submitAction({ type: 'bid', auction: room.auction.id, amount: value });
  if (action === 'skip' && room.turn) { closeSheet(); return submitAction({ type: 'skip', turn: room.turn.id }); }
  if (!myTurn() && action !== 'older' && action !== 'retry') return;
  if (action === 'roll') { closeSheet(); return submitAction({ type: 'roll', ...turnCommand({}) }); }
  if (action === 'end') { closeSheet(); return submitAction({ type: 'end', ...turnCommand({}) }); }
  if (action === 'pass') { closeSheet(); return submitAction({ type: 'pass', ...turnCommand({}) }); }
  if (action === 'buy') { closeSheet(); return submitAction({ type: 'buy', ...turnCommand({ site: value }) }); }
  if (action === 'permit-site') { permitSite = value; permitCount = 1; return refreshSheet(); }
  if (action === 'permit-count') { permitCount = value; return refreshSheet(); }
  if (action === 'permit') { closeSheet(); return submitAction({ type: 'permit', ...turnCommand({ site: permitSite, count: permitCount }) }); }
  if (action === 'free-build') { closeSheet(); return submitAction({ type: 'free-build', ...turnCommand({ site: value }) }); }
  if (action === 'door-site') { doorSite = value; refreshSheet(); render(); return; }
  if (action === 'door' && sheet && doorSite >= 0) {
    const paid = sheet.kind === 'paid-door';
    const site = doorSite;
    if (!paid) closeSheet();
    return submitAction({ type: 'door', ...turnCommand({ site, square: value, paid }) });
  }
  if (action === 'facility') return submitAction({ type: 'facility', ...turnCommand({ site: value }) });
  if (action === 'sell') { closeSheet(); return submitAction({ type: 'sell', ...turnCommand({ site: value }) }); }
  if (action === 'retry') return submitAction();
  if (action === 'older') {
    const key = room.match;
    const beforeSeq = mergedActivity().at(-1)?.seq;
    if (!beforeSeq) return;
    try {
      const data = await api<Activity[]>(endpoint('history') + '?before=' + beforeSeq);
      if (!room || room.match !== key) return;
      older = [...older, ...data];
      allHistory = data.length < 40;
      refreshSheet();
    } catch { alertUser('Earlier activity is unavailable. Try again shortly.'); }
  }
}

function clickHandler(event: Event) {
  if (sound && audio?.state !== 'running') void unlockAudio();
  const target = (event.target as HTMLElement).closest<HTMLElement>('[data-do]');
  if (!target || (target as HTMLButtonElement).disabled) return;
  void perform(target, event);
}
root.addEventListener('click', clickHandler);
overlay.addEventListener('click', clickHandler);
root.addEventListener('submit', () => undefined);

dialog.addEventListener('click', event => {
  const bounds = dialog.getBoundingClientRect();
  const outside = event.target === dialog && (event.clientX < bounds.left || event.clientX > bounds.right ||
    event.clientY < bounds.top || event.clientY > bounds.bottom);
  if (outside) return closeSheet();
  clickHandler(event);
});
dialog.addEventListener('close', () => {
  if (dialog.open) return;
  sheet = null;
  doorSite = -1;
  dialog.replaceChildren();
  dialog.dataset.content = '';
  syncHighlights();
  if (room && room.phase === 'playing') render();
});

window.addEventListener('offline', () => { if (code) disconnect(); });
window.addEventListener('online', () => { if (code) openStream(); });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    document.title = GAME_NAME;
    if (room?.phase === 'playing') void holdWakeLock();
  }
});

setInterval(() => {
  if (connected && Date.now() - lastSignal > 13_000) {
    disconnect();
    openStream();
  }
  const active = room?.players.find(p => p.id === room?.turn?.player);
  const host = room?.players.find(p => p.id === room?.host);
  const now = serverNow();
  const tick = [
    room?.turn?.deadline == null || room.turn.deadline > now,
    host?.awaySince == null || host.awaySince + GRACE_MS > now,
    active?.awaySince == null || active.awaySince + GRACE_MS > now,
  ].join();
  if (tick !== lastTick) {
    lastTick = tick;
    if (room) render();
  }
  updateClock();
}, 300);

setInterval(() => {
  if (!connected || pulseBusy) return;
  const current = source;
  pulseBusy = true;
  void api<{ now: number }>(endpoint('pulse'), {}).then(data => {
    if (current !== source) return;
    pulseFailed = false;
    offset = data.now - Date.now();
  }).catch(() => {
    if (current !== source) return;
    if (pulseFailed) { disconnect(); openStream(); }
    pulseFailed = true;
  }).finally(() => { pulseBusy = false; });
}, 5000);

document.title = GAME_NAME;
render();
void loadPublic();
setInterval(() => { if (!room && !code && !document.hidden) void loadPublic(); }, 10_000);
if (/^[A-Z2-9]{6}$/.test(normaliseCode(invite))) {
  const target = normaliseCode(invite);
  void api<Snapshot>('/api/rooms/' + target + '/state').then(result => {
    if (!code && !entryBusy && mode === 'join' && codeInput === invite) {
      enterRoom(target);
      accept(result);
    }
  }).catch(() => { /* A fresh invite opens the join form. */ });
}
