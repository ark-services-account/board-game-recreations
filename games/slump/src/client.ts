import { COMPANIES, GAME_NAME, GRACE_MS, PORTRAITS, displayCode, normaliseCode } from './shared.ts';
import type { Activity, BotLevel, Command, PublicRoom, Roll, Settings, Snapshot, Stock, Summary } from './shared.ts';
import { activityView, certificates, closeView, gameView, guestPicker, guide, header, publicGames, setup, leaveView, lobby, newsCard, portfolio, safe, settingsView } from './view.ts';
import type { mountBoard } from './board.ts';
import './style.css';
import './exchange.css';

const root = document.querySelector<HTMLElement>('#app')!;
const dialog = document.querySelector<HTMLDialogElement>('#dialog')!;
const overlay = document.querySelector<HTMLElement>('#overlay')!;
const invite = new URL(location.href).searchParams.get('room') ?? '';
function getPreference(key: string) {
  try { return localStorage.getItem('mf-' + key); } catch { return null; }
}
function preference(key: string, value: string) {
  try { localStorage.setItem('mf-' + key, value); } catch { /* Preferences are optional. */ }
}
let guest = Number(getPreference('avatar') ?? Math.floor(Math.random() * PORTRAITS));
if (!Number.isInteger(guest) || guest < 0 || guest >= PORTRAITS) guest = 0;
let joining = Boolean(invite);
let codeInput = invite;
const validRoom = /^[A-Z2-9]{6}$/;
let recentRoom = getPreference('recentRoom') ?? '';
if (!validRoom.test(recentRoom)) recentRoom = '';
let nameInput = getPreference('name') ?? '';
let code = '';
let room: Snapshot | null = null;
let source: EventSource | null = null;
let connected = false;
let lastSignal = 0;
let offset = 0;
let message = '';
let entryBusy = false;
let draft: Settings | null = null;
let selected = -1;
let publicRooms: PublicRoom[] | null = null;
let front = -1;
let older: Activity[] = [];
let allHistory = false;
let settingsVersion: string | null = null;
let pending: { id: string; command: Command } | null = null;
let sending = false;
let pulseBusy = false;
let pulseFailed = false;
let lastTick = '';
let rollUntil = 0;
let shown: Stock[] | null = null;
let audio: AudioContext | undefined;
let dialogOpener: string | undefined;
let sound = getPreference('sound') !== 'off';
const motion = getPreference('motion');
let reduced = motion === null ? matchMedia('(prefers-reduced-motion: reduce)').matches : motion === 'low';
let vibrate = getPreference('vibrate') !== 'off';
let newsShown = '';
let newsRevealAt = 0;
let newsTimer = 0;
const newsClosed = new Set<string>();
let pendingSummary: Summary | null = null;
const DICE_MS = 2400;
const DICE_HITS = [0.3, 0.52, 0.68, 0.8];
let boardMode = getPreference('board') !== 'flat';
let board: ReturnType<typeof mountBoard> | undefined;
let boardLoading = false;
let announcedTurn = '';
const canvas = document.createElement('div');
canvas.className = 'board-canvas';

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
  if (!response.ok) throw new RequestError(body.error ?? 'The exchange could not confirm the request.', response.status);
  return body as T;
}
const endpoint = (route: string) => '/api/rooms/' + code + '/' + route;
const serverNow = () => Date.now() + offset;
const locked = () => !connected || Boolean(pending);
const sameSettings = (a: Settings, b: Settings) =>
  a.cash === b.cash && a.target === b.target && a.rounds === b.rounds && a.seconds === b.seconds;
const inGame = () => Boolean(room && room.phase !== 'lobby');

function alertUser(text: string) {
  message = text;
  renderMessage();
}

function renderMessage() {
  const container = document.querySelector('#message');
  if (!container) return;
  container.textContent = message;
  if (pending && !sending && connected) {
    const retry = document.createElement('button');
    retry.className = 'text-button';
    retry.dataset.do = 'retry';
    retry.textContent = 'Check request again';
    container.append(' ', retry);
  }
}

function bell(event: 'trade' | 'roll' | 'close' | 'turn' | 'clack' | 'news') {
  if (!sound) return;
  try {
    audio ??= new AudioContext();
    if (audio.state !== 'running') return;
    const chords = { trade: [523, 784], roll: [196, 247, 294, 247], close: [392, 494, 587, 784], turn: [659, 880, 1047], clack: [1400, 900], news: [784, 988, 1175, 1568] };
    chords[event].forEach((frequency, index) => {
      const tone = audio!.createOscillator();
      const volume = audio!.createGain();
      const start = audio!.currentTime + index * (event === 'roll' ? 0.05 : 0.09);
      tone.type = event === 'roll' ? 'triangle' : 'sine';
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0.001, start);
      volume.gain.exponentialRampToValueAtTime(0.09, start + 0.012);
      volume.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      tone.connect(volume).connect(audio!.destination);
      tone.start(start);
      tone.stop(start + 0.24);
    });
  } catch { /* Audio is optional */ }
}

function mountCanvas() {
  const slot = root.querySelector('#board-slot');
  if (!slot || !room) return;
  slot.append(canvas);
  if (board) {
    board.update(room.stocks, selected, reduced);
    return;
  }
  if (boardLoading) return;
  boardLoading = true;
  import('./board.ts').then(({ mountBoard: mount }) => {
    if (!canvas.isConnected || !boardMode || !room) return;
    board = mount(canvas, choose, useFallback);
    board.update(room.stocks, selected, reduced);
    insetKey = '';
    fitInsets();
  }).catch(useFallback).finally(() => { boardLoading = false; });
}

function useFallback() {
  boardMode = false;
  board?.destroy();
  board = undefined;
  render();
  if (room) alertUser('3D is not available on this device, so the flat board is showing.');
}

function render() {
  const focus = document.activeElement;
  const field = focus instanceof HTMLElement && root.contains(focus) ? focus : null;
  const key = field?.getAttribute('name') ? '[name="' + CSS.escape(field.getAttribute('name')!) + '"]'
    : field?.id ? '#' + CSS.escape(field.id)
    : field?.dataset.do ? '[data-do="' + CSS.escape(field.dataset.do) + '"]' +
      (field.dataset.value ? '[data-value="' + CSS.escape(field.dataset.value) + '"]' : '') : '';
  const selectedText = field instanceof HTMLInputElement && field.type === 'text'
    ? [field.selectionStart, field.selectionEnd] as const : null;
  const state = room;
  const priorPegs = new Map([...root.querySelectorAll<HTMLElement>('[data-peg]')].map(peg => [peg.dataset.peg, Number(peg.dataset.stop)]));
  root.classList.toggle('reduced', reduced);
  const playing = Boolean(state && state.phase !== 'lobby');
  document.documentElement.classList.toggle('in-game', playing);
  root.innerHTML = playing
    ? gameView(state!, shown ?? state!.stocks, locked() || rollUntil > Date.now() || Boolean(state!.hold), sending, serverNow(), boardMode, selected, connected)
    : header(code, connected, sound, reduced) + (state === null
      ? setup(joining, codeInput, nameInput, entryBusy || Boolean(code), publicRooms, recentRoom, guest)
      : lobby(state, draft ?? state.settings, draft !== null && !sameSettings(draft, state.settings), locked(), serverNow()));
  if (!reduced) {
    for (const peg of root.querySelectorAll<HTMLElement>('.flat-board [data-peg]')) {
      const from = priorPegs.get(peg.dataset.peg);
      const to = Number(peg.dataset.stop);
      if (from === undefined || from === to) continue;
      const size = peg.parentElement!.getBoundingClientRect().height;
      peg.animate([{ translate: '0 ' + (to - from) * size + 'px' }, { translate: '0 0' }],
        { duration: Math.min(1400, 160 * Math.abs(to - from)), easing: 'ease-in-out' });
    }
  }
  mountCanvas();
  fitInsets();
  renderMessage();
  updateClock();
  if (dialog.open && dialog.dataset.content === 'certs' && state && inGame()) showCerts();
  else if (dialog.open && dialog.dataset.content === 'settings' && state && inGame()) showSettings();
  else if (dialog.open && dialog.dataset.content === 'log' && state && inGame()) {
    const list = dialog.querySelector('.activity');
    if (list) list.outerHTML = activityView(state, older, allHistory).replace(/^<h2[^>]*>.*?<\/h2>/, '');
  }
  else if (dialog.open && dialog.dataset.content === 'portfolio' && state && inGame()) {
    const id = dialog.dataset.player;
    const current = dialog.querySelector('.portfolio');
    if (id && current && state.players.some(p => p.id === id)) current.outerHTML = portfolio(state, id);
  }
  if (key && !dialog.open) {
    const next = root.querySelector<HTMLElement>(key);
    next?.focus({ preventScroll: true });
    if (selectedText && next instanceof HTMLInputElement) next.setSelectionRange(...selectedText);
  }
}

/** Tell the 3D board how much of the screen the HUD covers, so the board is framed in the space between. */
function fitInsets() {
  if (!board || !room || room.phase === 'lobby') return;
  const stage = root.querySelector<HTMLElement>('.stage');
  const top = root.querySelector<HTMLElement>('.avatars');
  const bottom = root.querySelector<HTMLElement>('.hud-bottom');
  if (!stage || !top || !bottom) return;
  const box = stage.getBoundingClientRect();
  const header = root.querySelector<HTMLElement>('.hud-top')!.getBoundingClientRect();
  const seats = top.getBoundingClientRect();
  const controls = bottom.getBoundingClientRect();
  const centre = box.left + box.width / 2;
  const t = Math.max(header.right > centre ? header.bottom : 0, seats.right > centre ? seats.bottom : 0) - box.top;
  const b = controls.left > centre ? 0 : box.bottom - controls.top;
  const side = controls.left > centre ? box.right - controls.left : 0;
  const key = [t, b, side, box.height, box.width].map(Math.round).join(':');
  if (key === insetKey) return;
  insetKey = key;
  board.insets(Math.max(0, t), Math.max(0, b), side);
}
let insetKey = '';
window.addEventListener('resize', () => { insetKey = ''; fitInsets(); });

function updateClock() {
  const clock = document.querySelector('#clock');
  if (!room || !clock) return;
  const deadline = room.nextAt ?? room.turn?.deadline;
  const seconds = deadline == null ? null : Math.max(0, Math.ceil((deadline - serverNow()) / 1000));
  clock.textContent = seconds == null ? '' : room.phase === 'closing' ? 'Next round in ' + seconds + 's' : seconds + 's left';
  clock.classList.toggle('urgent', room.phase === 'playing' && seconds !== null && seconds <= 10);
}

function tradeReady() {
  return Boolean(room?.turn && room.turn.player === room.you && !locked() && !room.hold && rollUntil <= Date.now() &&
    (room.turn.deadline === null || room.turn.deadline > serverNow()));
}

function showDialog(contents: string, controls?: string, content = '') {
  dialog.dataset.content = content;
  const close = '<button class="dialog-x" aria-label="Close" data-do="dismiss"' + (controls ? '' : ' autofocus') + '>×</button>';
  dialog.classList.toggle('wide', content === 'certs');
  dialog.innerHTML = close + contents + (controls ? '<div class="dialog-actions">' + controls + '</div>' : '');
  // The page's CSP blocks inline style attributes, so the certificate fan positions are set here, before any style is computed.
  for (const el of dialog.querySelectorAll<HTMLElement>('[data-n], [data-x]')) {
    if (el.dataset.n) el.style.setProperty('--n', el.dataset.n);
    if (el.dataset.x) el.style.setProperty('--x', el.dataset.x);
    if (el.dataset.z) el.style.setProperty('--z', el.dataset.z);
  }
  if (!dialog.open) {
    const opener = document.activeElement as HTMLElement | null;
    const action = opener?.dataset.do;
    const value = opener?.dataset.value;
    dialogOpener = action ? '[data-do="' + CSS.escape(action) + '"]' +
      (value ? '[data-value="' + CSS.escape(value) + '"]' : '') : undefined;
    dialog.showModal();
  } else if (controls) dialog.querySelector<HTMLElement>('[autofocus]')?.focus();
}

function showSettings() {
  if (!room) return;
  showDialog(settingsView(room, sound, vibrate, reduced, boardMode, serverNow(), locked()), undefined, 'settings');
}

function confirmLeave() {
  if (!room) return leave();
  showDialog(leaveView, '<button class="secondary" data-do="dismiss" autofocus>Stay</button><button class="primary danger" data-do="leave-confirm">Leave</button>', 'leave');
}

async function loadPublic() {
  if (room || code) return;
  try {
    publicRooms = await api<PublicRoom[]>('/api/public');
  } catch { publicRooms = publicRooms ?? []; }
  if (!room && !code) {
    const list = root.querySelector('.public-games');
    const fresh = document.createElement('div');
    fresh.innerHTML = publicGames(publicRooms, entryBusy);
    const next = fresh.querySelector('.public-games');
    if (list && next) list.replaceWith(next);
  }
}

function showCerts() {
  if (!room || selected < 0) return;
  const focusKey = (document.activeElement as HTMLElement | null)?.dataset;
  const key = focusKey?.do ? '[data-do="' + CSS.escape(focusKey.do) + '"]' + (focusKey.value ? '[data-value="' + CSS.escape(focusKey.value) + '"]' : '') : '';
  const wasOpen = dialog.open && dialog.dataset.content === 'certs';
  showDialog(certificates(room, selected, tradeReady(), front), undefined, 'certs');
  if (!wasOpen) dialog.querySelector('.fan')?.classList.add('deal');
  else if (key) dialog.querySelector<HTMLElement>(key)?.focus();
}

function summaryView(summary: Summary) {
  if (!room) return;
  showDialog(closeView(room, summary), undefined, 'close');
}

/** A short banner over the board, e.g. whose turn it is or a news card. */
function banner(html: string, ms: number, css = '') {
  if (css.startsWith('turn')) overlay.querySelectorAll('.banner.turn').forEach(old => old.remove());
  const item = document.createElement('div');
  item.className = 'banner ' + css;
  item.innerHTML = html;
  overlay.append(item);
  window.setTimeout(() => {
    item.classList.add('out');
    window.setTimeout(() => item.remove(), reduced ? 0 : 400);
  }, ms);
}

function announceTurn() {
  if (!room?.turn || room.phase !== 'playing' || announcedTurn === room.turn.id) return;
  announcedTurn = room.turn.id;
  const player = room.players.find(p => p.id === room!.turn!.player);
  if (!player) return;
  if (player.id === room.you) {
    if (vibrate) try { navigator.vibrate?.([220, 120, 220]); } catch { /* Not every browser can vibrate. */ }
    bell('turn');
    if (document.hidden) document.title = '● Your turn · ' + GAME_NAME;
  }
}

function cssDice(roll: Roll) {
  const slot = root.querySelector('#dice-slot');
  if (!slot) return 0;
  const faces = (values: string[]) => values.map((v, i) => `<span class="face f${i}">${v}</span>`).join('');

  const pipFaces = [1, 6, 3, 4, 2, 5];
  const pips = (n: number) => '<i></i>'.repeat(n);
  const holder = document.createElement('div');
  holder.className = 'css-dice';
  holder.innerHTML = `<div class="cube letter">${faces(COMPANIES.map(c => c.letter))}</div>
    <div class="cube number">${faces(pipFaces.map(n => `<b class="p${n}">${pips(n)}</b>`))}</div>`;
  slot.replaceChildren(holder);
  const finals: Record<number, string> = { 1: 'rotateX(0deg) rotateY(0deg)', 6: 'rotateY(180deg)', 3: 'rotateY(-90deg)', 4: 'rotateY(90deg)', 2: 'rotateX(-90deg)', 5: 'rotateX(90deg)' };
  const cubes = holder.querySelectorAll<HTMLElement>('.cube');
  cubes.forEach((cube, k) => {
    const end = k === 0 ? finals[pipFaces[roll.company]] : finals[roll.die];
    cube.animate([
      { transform: `translate3d(${k ? 160 : -160}px, -260px, 0) rotateX(820deg) rotateY(540deg)`, offset: 0 },
      { transform: `translate3d(${k ? 50 : -50}px, 0, 0) rotateX(300deg) rotateY(200deg)`, offset: 0.4 },
      { transform: `translate3d(${k ? 25 : -25}px, -45px, 0) rotateX(120deg) rotateY(80deg)`, offset: 0.6 },
      { transform: `translate3d(${k ? 8 : -8}px, 0, 0) rotateX(20deg) rotateY(10deg) ${end}`, offset: 0.82 },
      { transform: `translate3d(0, 0, 0) ${end}`, offset: 1 },
    ], { duration: 1300, easing: 'ease-out', fill: 'forwards' });
  });
  window.setTimeout(() => holder.classList.add('out'), 3200);
  window.setTimeout(() => holder.remove(), 3700);
  return 1400;
}

function playRoll(roll: Roll, before: Snapshot) {
  if (!room) return;
  bell('roll');
  let duration = 0;
  let newsAt = 0;
  if (boardMode && board) {
    ({ duration, newsAt } = board.play(roll, before.stocks, room.stocks, reduced));
    if (!reduced) for (const hit of DICE_HITS) window.setTimeout(() => bell('clack'), hit * DICE_MS);
  } else if (!reduced) {
    shown = before.stocks;
    duration = cssDice(roll) + 200;
    newsAt = duration;
    const match = room.match;
    window.setTimeout(() => {
      shown = null;
      if (room?.match === match) render();
    }, duration);
  }
  rollUntil = Date.now() + duration;
  if (roll.news) newsRevealAt = Date.now() + newsAt;
  window.setTimeout(() => render(), duration + 20);
}

/** Shows "+£30" or "−£102" rising from a player's icon when their cash changes. */
function floatCash(changes: (readonly [string, number])[]) {
  for (const [id, delta] of changes) {
    const seat = root.querySelector<HTMLElement>('.seat[data-value="' + CSS.escape(id) + '"]');
    if (!seat) continue;
    const box = seat.getBoundingClientRect();
    const tag = document.createElement('div');
    tag.className = 'cash-float ' + (delta > 0 ? 'up' : 'down');
    tag.textContent = (delta > 0 ? '+' : '−') + '£' + Math.abs(delta).toLocaleString('en-GB');
    tag.style.setProperty('--x', box.left + box.width / 2 + 'px');
    tag.style.setProperty('--y', box.bottom + 'px');
    document.body.append(tag);
    window.setTimeout(() => tag.remove(), 1900);
  }
}

/** Keeps the market news card in step with the server's pause: shown once the dice and pegs have moved, gone when closed or time is up. */
function syncNews() {
  const layer = document.querySelector<HTMLElement>('#news-layer')!;
  const hold = room?.hold;
  if (!hold || newsClosed.has(hold.id) || hold.acked.includes(room!.you)) {
    if (layer.firstChild) {
      layer.querySelector('.news-card')?.classList.add('gone');
      window.setTimeout(() => { if (!room?.hold || newsClosed.has(newsShown)) layer.replaceChildren(); }, reduced ? 0 : 350);
    }
    window.clearTimeout(newsTimer);
    if (!hold) newsShown = '';
    return;
  }
  if (newsShown === hold.id) return updateNewsCountdown();
  const at = newsRevealAt > Date.now() ? newsRevealAt - Date.now() : Math.max(0, hold.shownAt - serverNow());
  newsShown = hold.id;
  window.clearTimeout(newsTimer);
  newsTimer = window.setTimeout(() => {
    if (!room?.hold || room.hold.id !== hold.id || newsClosed.has(hold.id)) return;
    layer.innerHTML = newsCard(room, room.hold);
    bell('news');
    if (vibrate) try { navigator.vibrate?.(60); } catch { /* optional */ }
    layer.querySelector<HTMLElement>('[data-do="news-close"]')?.focus({ preventScroll: true });
    updateNewsCountdown();
  }, at);
}

function updateNewsCountdown() {
  const hold = room?.hold;
  const bar = document.querySelector<HTMLElement>('#news-layer .news-timer i');
  const left = document.querySelector<HTMLElement>('#news-layer .news-left');
  if (!hold || !bar) return;
  const total = Math.max(1, hold.until - hold.shownAt);
  const remaining = Math.max(0, hold.until - serverNow());
  bar.style.setProperty('--left', String(Math.min(1, remaining / total)));
  const waiting = room!.players.filter(p => !p.bot && !hold.acked.includes(p.id)).length;
  if (left) left.textContent = Math.ceil(remaining / 1000) + 's · waiting for ' + waiting + ' player' + (waiting === 1 ? '' : 's');
}

document.querySelector('#news-layer')!.addEventListener('click', event => {
  const close = (event.target as HTMLElement).closest('[data-do="news-close"]');
  const hold = room?.hold;
  if (!close || !hold) return;
  newsClosed.add(hold.id);
  syncNews();
  void api<Snapshot>(endpoint('act'), { id: crypto.randomUUID(), type: 'ack-news', hold: hold.id }).then(accept).catch(() => { /* the timer releases it anyway */ });
});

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
  room = snapshot;
  if (!before || before.phase !== room.phase) {
    recentRoom = room.phase === 'finished' ? '' : code;
    preference('recentRoom', recentRoom);
  }
  Reflect.set(window, 'arkRoom', room.phase === 'lobby' ? {game:'slump',code} : null);
  if (before?.match !== room.match) {
    older = [];
    allHistory = false;
  } else if (older.length) {
    const firstNew = room.activity.at(-1)?.seq ?? 0;
    older = [...new Map([...(before?.activity ?? []), ...older].filter(item => item.seq < firstNew)
      .map(item => [item.seq, item])).values()].sort((a, b) => b.seq - a.seq);
  }
  const newSettings = JSON.stringify(room.settings);
  if (settingsVersion !== newSettings) {
    draft = null;
    settingsVersion = newSettings;
  }
  const recent = before && before.match === room.match ? room.activity.filter(item => item.seq > before.sequence) : [];
  const roll = recent.find(item => item.roll)?.roll;
  if (roll && before) playRoll(roll, before);
  if (recent.some(item => item.type === 'trade' && item.player === room?.you)) bell('trade');
  const close = room.summary && (room.phase === 'closing' || room.phase === 'finished') &&
    (before?.summary?.round !== room.summary.round || before.match !== room.match);
  if (before?.revision !== room.revision || connected !== wasConnected) render();
  const wait = Math.max(0, rollUntil - Date.now());
  if (close && room.summary) pendingSummary = room.summary;
  if (pendingSummary && !room.hold) {
    const summary = pendingSummary;
    const match = room.match;
    pendingSummary = null;
    window.setTimeout(() => {
      if (room?.match !== match || room.summary?.round !== summary.round) return;
      bell('close');
      if (dialog.open && dialog.dataset.content === 'certs') dialog.close();
      summaryView(summary);
    }, wait);
  }
  if (before && before.match === room.match && room.phase !== 'lobby') {
    const changes = room.players.map(p => [p.id, p.cash - (before.players.find(q => q.id === p.id)?.cash ?? p.cash)] as const)
      .filter(([, delta]) => delta !== 0);
    if (changes.length) window.setTimeout(() => floatCash(changes), wait);
  }
  syncNews();
  if (room.turn && room.turn.id !== announcedTurn) {
    const turn = room.turn.id;
    window.setTimeout(() => { if (room?.turn?.id === turn) announceTurn(); }, wait + (roll ? 300 : 0));
  }
  if (!room.turn || room.turn.player !== room.you) document.title = GAME_NAME;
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
        joining = true;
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
  disconnect('Connecting to the exchange…');
  openStream();
}

function leave() {
  source?.close();
  source = null;
  board?.destroy();
  board = undefined;
  if (dialog.open) dialog.close();
  history.replaceState(null, '', BASE + '/');
  code = '';
  room = null;
  Reflect.set(window, 'arkRoom', null);
  connected = false;
  lastSignal = 0;
  pending = null;
  sending = false;
  draft = null;
  older = [];
  selected = -1;
  message = '';
  joining = false;
  codeInput = '';
  publicRooms = null;
  void loadPublic();
  shown = null;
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
    accept(snapshot);
  } catch (error) {
    if (code !== roomCode || pending !== request) return;
    if (error instanceof RequestError && error.status < 500) {
      pending = null;
      message = error.message;
      if (error.status === 401) disconnect();
    } else {
      disconnect('Connection interrupted. Your request may have reached the exchange.');
      openStream();
    }
  } finally {
    if (code === roomCode) {
      sending = false;
      render();
    }
  }
}

function choose(index: number) {
  selected = index;
  front = -1;
  if (inGame()) {
    showCerts();
    board?.update(room!.stocks, selected, reduced);
  }
}

function updateInputs(event: Event) {
  const input = event.target;
  if (!(input instanceof HTMLInputElement || input instanceof HTMLSelectElement)) return;
  if (input.form?.id === 'entry') {
    if (input.name === 'name') nameInput = input.value;
    if (input.name === 'code') codeInput = input.value;
  }
  if (input.form?.id === 'settings' && room) {
    const data = new FormData(input.form);
    draft = {
      cash: Number(data.get('cash') || NaN), target: Number(data.get('target') || NaN),
      rounds: Number(data.get('rounds') || NaN), seconds: Number(data.get('seconds')),
    };
    const dirty = !sameSettings(draft, room.settings);
    input.form.querySelector('button')!.disabled = locked() || !dirty;
    const start = root.querySelector<HTMLButtonElement>('[data-do="start"]')!;
    start.disabled = locked() || dirty || room.players.length < 2;
    root.querySelector('#settings-hint')!.textContent = dirty ? 'Save changes before starting.' : '';
  }
}
root.addEventListener('input', updateInputs);
root.addEventListener('change', event => { if (event.target instanceof HTMLSelectElement) updateInputs(event); });

// Enter in the code field must never submit the first (solo) button.
root.addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.isComposing || !(event.target instanceof HTMLInputElement)) return;
  if (event.target.form?.id === 'entry' && (event.target.name === 'code' || codeInput.trim())) {
    event.preventDefault();
    root.querySelector<HTMLButtonElement>('#entry [value=join]')?.click();
  }
});

root.addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.target as HTMLFormElement;
  if (form.id === 'settings' && room && draft) return void submitAction({ type: 'settings', settings: draft, revision: room.revision });
  if (form.id !== 'entry' || entryBusy || code) return;
  const action = (event.submitter as HTMLButtonElement | null)?.value;
  const solo = action === 'solo';
  if (action === 'join' && !codeInput.trim()) {
    alertUser('Enter the room code on your invite.');
    root.querySelector<HTMLInputElement>('#entry input[name=code]')?.focus();
    return;
  }
  const name = nameInput.trim() || (solo ? 'Player' : '');
  if (!name) {
    alertUser('Choose a display name to play with others.');
    root.querySelector<HTMLInputElement>('#entry input[name="name"]')?.focus();
    return;
  }
  entryBusy = true;
  message = solo ? 'Starting match…' : 'Connecting…';
  render();
  try {
    const entry = await api<{ code: string }>('/api/rooms', { name, solo, portrait: guest, ...(action === 'join' ? { code: codeInput } : {}) });
    if (nameInput.trim()) preference('name', name);
    enterRoom(entry.code);
  } catch (error) {
    message = error instanceof RequestError ? error.message : 'The exchange is unreachable. Try again shortly.';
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

async function perform(target: HTMLButtonElement) {
  const action = target.dataset.do;
  const inDialog = dialog.contains(target);
  if (action === 'avatar') {
    if (Reflect.get(window, 'arkAvatar')) window.dispatchEvent(new Event('ark-edit-avatar'));
    else showDialog(guestPicker(guest), undefined, 'avatar');
    return;
  }
  if (action === 'guest-avatar') {
    guest = Number(target.dataset.value);
    preference('avatar', String(guest));
    dialog.close();
    render();
    return;
  }
  if (action === 'dismiss') return dialog.close();
  if (action === 'create-mode') {
    joining = false;
    codeInput = '';
    message = '';
    history.replaceState(null, '', BASE + '/');
    render();
  }
  if (action === 'public-join') {
    joining = true;
    codeInput = target.dataset.value ?? '';
    message = '';
    render();
    root.querySelector<HTMLInputElement>('#entry input[name="name"]')?.focus();
  }
  if (action === 'home' || action === 'leave') return confirmLeave();
  if (action === 'leave-confirm') return leave();
  if (action === 'guide') return showDialog(guide, undefined, 'guide');
  if (action === 'vibrate') {
    vibrate = !vibrate;
    preference('vibrate', vibrate ? 'on' : 'off');
    if (vibrate) try { navigator.vibrate?.(120); } catch { /* optional */ }
    if (dialog.dataset.content === 'settings') showSettings();
  }
  if (action === 'sound') {
    sound = !sound;
    preference('sound', sound ? 'on' : 'off');
    if (sound) { await unlockAudio(); bell('trade'); }
    render();
  }
  if (action === 'motion') {
    reduced = !reduced;
    preference('motion', reduced ? 'low' : 'full');
    render();
  }
  if (action === 'view') {
    boardMode = !boardMode;
    preference('board', boardMode ? '3d' : 'flat');
    if (!boardMode) { board?.destroy(); board = undefined; }
    insetKey = '';
    render();
  }
  if (!room) return;
  if (action === 'account') {
    dialog.close();
    window.dispatchEvent(new Event('ark-open'));
    return;
  }
  if (action === 'settings') return showSettings();
  if (action === 'log') return showDialog(activityView(room, older, allHistory), undefined, 'log');
  if (action === 'copy-code' || action === 'copy-link' || action === 'copy-tv') {
    const value = action === 'copy-code' ? displayCode(room.code)
      : action === 'copy-tv' ? location.origin + BASE + '/tv/' + displayCode(room.code)
      : location.origin + BASE + '/?room=' + displayCode(room.code);
    try {
      await navigator.clipboard.writeText(value);
      alertUser(action === 'copy-code' ? 'Room code copied.' : action === 'copy-tv' ? 'TV link copied.' : 'Invite link copied.');
      if (inDialog) dialog.close();
    } catch {
      showDialog('<h2 id="dialog-title">Copy invite</h2><label>Share with a friend<input readonly value="' + safe(value) + '"></label>');
      dialog.querySelector('input')?.select();
    }
  }
  if (action === 'company') choose(Number(target.dataset.value));
  if (action === 'portfolio' && room.players.some(player => player.id === target.dataset.value)) {
    dialog.dataset.player = target.dataset.value;
    showDialog(portfolio(room, target.dataset.value), undefined, 'portfolio');
  }
  if (action === 'reset') { board?.reset(); if (inDialog) dialog.close(); }
  if (action === 'start' || action === 'claim' || action === 'rematch') {
    if (inDialog) dialog.close();
    await submitAction({ type: action, revision: room.revision });
  }
  if (action === 'add-bot') await submitAction({ type: 'add-bot', level: target.dataset.value as BotLevel, revision: room.revision });
  if (action === 'remove-bot') await submitAction({ type: 'remove-bot', seat: target.dataset.value ?? '', revision: room.revision });
  if (action === 'visibility') await submitAction({ type: 'visibility', public: !room.public, revision: room.revision });
  if ((action === 'roll' && tradeReady() || action === 'skip') && room.turn) {
    if (inDialog) dialog.close();
    await submitAction({ type: action, turn: room.turn.id });
  }
  if ((action === 'cert-buy' || action === 'cert-sell') && room.turn && tradeReady() && selected >= 0) {
    const stock = room.stocks[selected];
    const you = room.players.find(p => p.id === room!.you)!;
    await submitAction({ type: 'trade', turn: room.turn.id, company: selected, side: action === 'cert-buy' ? 'buy' : 'sell', quantity: 1, cash: you.cash, price: stock.price });
  }
  if (action === 'retry') await submitAction();
  if (action === 'latest-close' && room.summary) summaryView(room.summary);
  if (action === 'summary') {
    const item = [...room.activity, ...older].find(row => row.seq === Number(target.dataset.value));
    if (item?.summary) summaryView(item.summary);
  }
  if (action === 'older') {
    const key = room.match;
    const beforeSeq = older.at(-1)?.seq ?? room.activity.at(-1)?.seq;
    if (!beforeSeq) return;
    target.disabled = true;
    try {
      const data = await api<Activity[]>(endpoint('history') + '?before=' + beforeSeq);
      if (!room || room.match !== key) return;
      const cutoff = room.activity.at(-1)?.seq ?? 0;
      older = [...new Map([...older, ...data].filter(item => item.seq < cutoff).map(item => [item.seq, item])).values()]
        .sort((a, b) => b.seq - a.seq);
      allHistory = data.length < 40;
      render();
    } catch {
      target.disabled = false;
      alertUser('Earlier activity is unavailable. Try again shortly.');
    }
  }
}

root.addEventListener('click', event => {
  if (sound && audio?.state !== 'running') void unlockAudio();
  const target = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-do]');
  if (!target || (target as HTMLButtonElement).disabled) return;
  void perform(target);
});

dialog.addEventListener('click', event => {
  const target = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-do]');
  const bounds = dialog.getBoundingClientRect();
  const outside = event.target === dialog && (event.clientX < bounds.left || event.clientX > bounds.right ||
    event.clientY < bounds.top || event.clientY > bounds.bottom);
  if (outside) return dialog.close();
  if (target && !target.disabled) return void perform(target);
  const card = (event.target as HTMLElement).closest<HTMLElement>('.cert');
  if (card && !target && dialog.dataset.content === 'certs') {
    front = [...card.parentElement!.children].indexOf(card);
    showCerts();
  }
});
dialog.addEventListener('close', () => {
  if (dialog.open) return;
  if (dialog.dataset.content === 'certs') {
    selected = -1;
    if (room) board?.update(room.stocks, -1, reduced);
  }
  dialog.replaceChildren();
  dialog.dataset.content = '';
  if (dialogOpener) root.querySelector<HTMLElement>(dialogOpener)?.focus({ preventScroll: true });
  dialogOpener = undefined;
});

window.addEventListener('offline', () => { if (code) disconnect(); });
window.addEventListener('online', () => { if (code) openStream(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) document.title = GAME_NAME; });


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
  updateNewsCountdown();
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
    if (pulseFailed) {
      disconnect();
      openStream();
    }
    pulseFailed = true;
  }).finally(() => { pulseBusy = false; });
}, 5000);

document.title = GAME_NAME;
render();
void loadPublic();
setInterval(() => { if (!room && !code && !document.hidden) void loadPublic(); }, 10_000);
if (validRoom.test(normaliseCode(invite))) {
  const target = normaliseCode(invite);
  void api<Snapshot>('/api/rooms/' + target + '/state').then(result => {
    if (!code && !entryBusy && joining && codeInput === invite) {
      enterRoom(target);
      accept(result);
    }
  }).catch(error => {
    if (!code && recentRoom === target && error instanceof RequestError && [401, 404].includes(error.status)) {
      recentRoom = '';
      preference('recentRoom', '');
      render();
    }
  });
}

if (import.meta.env.BASE_URL !== "/") {
  const account = document.createElement("script");
  account.src = "/account.js";
  document.head.append(account);
}

window.addEventListener('ark-user', () => {
  if (!room && !entryBusy && document.activeElement?.tagName !== 'INPUT') {
    nameInput = Reflect.get(window, 'arkUser') || getPreference('name') || '';
    render();
  }
});

window.addEventListener('ark-avatar', () => {
  if (dialog.dataset.content === 'avatar' && Reflect.get(window, 'arkAvatar')) dialog.close();
  render();
});
