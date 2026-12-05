import { COMPANIES, DEFAULTS, FEE, GRACE_MS, displayCode, initialStocks, money, normaliseCode } from './shared.ts';
import type { Activity, Command, Settings, Snapshot, Summary } from './shared.ts';
import { closeView, guide, header, landing, lobby, matchView, portfolio, safe, tableGuide, tableView, tradeAmounts, tradePanel } from './view.ts';
import { TOP, buyPrice, sellPrice } from './track.ts';
import type { mountBoard } from './board.ts';
import './style.css';
import './table.css';

const root = document.querySelector<HTMLElement>('#app')!;
const dialog = document.querySelector<HTMLDialogElement>('#dialog')!;
const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
const small = matchMedia('(max-width: 700px)');
const invite = new URL(location.href).searchParams.get('room') ?? '';
function getPreference(key: string) {
  try { return localStorage.getItem('mf-' + key); } catch { return null; }
}
function preference(key: string, value: string) {
  try { localStorage.setItem('mf-' + key, value); } catch { /* Preferences are optional. */ }
}
let mode = invite ? 'join' : '';
let codeInput = invite;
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
let selected = 0;
let quantity = 1;
let orderOpen = false;
let side: 'buy' | 'sell' = 'buy';
let older: Activity[] = [];
let allHistory = false;
let settingsVersion: string | null = null;
let pending: { id: string; command: Command } | null = null;
let sending = false;
let pulseBusy = false;
let pulseFailed = false;
let lastTick = '';
let rollUntil = 0;
let audio: AudioContext | undefined;
let dialogOpener: string | undefined;
let sound = getPreference('sound') === 'on';
let reduced = getPreference('motion') === null ? reducedQuery.matches : getPreference('motion') === 'low';
let boardMode = getPreference('view') === null ? !small.matches : getPreference('view') === '3d';
let orbit = false;
let board: ReturnType<typeof mountBoard> | undefined;
let boardLoading = false;
const canvas = document.createElement('div');
canvas.className = 'board-canvas';

class RequestError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function api<T>(path: string, post?: object): Promise<T> {
  const response = await fetch(path, {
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
  a.cash === b.cash && a.target === b.target && a.rounds === b.rounds && a.seconds === b.seconds &&
  (a.news ?? 'standard') === (b.news ?? 'standard');
const tableActive = () => Boolean(room && room.phase !== 'lobby' && room.stocks[0].traveller !== undefined);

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

function bell(event: 'trade' | 'roll' | 'close') {
  if (!sound) return;
  try {
    audio ??= new AudioContext();
    if (audio.state !== 'running') return;
    const chords = { trade: [440, 660], roll: [220, 277, 370], close: [392, 494, 587] };
    chords[event].forEach((frequency, index) => {
      const tone = audio!.createOscillator();
      const volume = audio!.createGain();
      const start = audio!.currentTime + index * 0.075;
      tone.type = 'sine';
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0.001, start);
      volume.gain.exponentialRampToValueAtTime(0.085, start + 0.012);
      volume.gain.exponentialRampToValueAtTime(0.001, start + 0.19);
      tone.connect(volume).connect(audio!.destination);
      tone.start(start);
      tone.stop(start + 0.20);
    });
  } catch { /* Audio is optional */ }
}

function mountCanvas() {
  const slot = root.querySelector('#board-slot');
  if (!slot) return;
  slot.append(canvas);
  if (board) {
    board.update(room?.stocks ?? initialStocks(), room ? selected : -1, reduced);
    return;
  }
  if (boardLoading) return;
  boardLoading = true;
  import('./board.ts').then(({ mountBoard: mount }) => {
    if (!canvas.isConnected || !boardMode) return;
    board = mount(canvas, index => { if (room?.phase !== 'lobby' && room) choose(index); }, useFallback);
    board.update(room?.stocks ?? initialStocks(), room ? selected : -1, reduced);
  }).catch(useFallback).finally(() => { boardLoading = false; });
}

function useFallback() {
  boardMode = false;
  board?.destroy();
  board = undefined;
  render();
  if (room) alertUser('3D is unavailable on this device. The 2D board is active.');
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
  const table = tableActive();
  const priorPegs = new Map([...root.querySelectorAll<HTMLElement>('[data-peg]')].map(peg => [
    peg.dataset.peg, { stop: Number(peg.dataset.stop), offset: parseFloat(getComputedStyle(peg).translate.split(' ')[1]) || 0 },
  ]));
  root.classList.toggle('reduced', reduced);
  root.classList.toggle('table-room', table);
  dialog.classList.toggle('table-dialog', table);
  root.innerHTML = header(code, connected, sound, reduced) + (state === null
    ? landing(mode, codeInput, nameInput, entryBusy, boardMode)
    : state.phase === 'lobby'
      ? lobby(state, draft ?? state.settings, draft !== null && !sameSettings(draft, state.settings), locked(), serverNow())
      : table
        ? tableView(state, older, allHistory, locked(), sending, serverNow(), rollUntil > Date.now())
        : matchView(state, older, allHistory, selected, side, quantity, locked(), sending, boardMode, orbit, serverNow(), rollUntil > Date.now()));
  if (table && !reduced && state) {
    const roll = state.activity.find(item => item.roll)?.roll;
    for (const peg of root.querySelectorAll<HTMLElement>('[data-peg]')) {
      const from = priorPegs.get(peg.dataset.peg);
      const to = Number(peg.dataset.stop);
      if (!from) continue;
      const size = peg.parentElement!.getBoundingClientRect().height;
      const breakout = rollUntil > Date.now() && roll?.stop === TOP && peg.dataset.peg === 't' + roll.company;
      if (from.stop === to && !from.offset && !breakout) continue;
      const frames = [{ translate: '0 ' + ((to - from.stop) * size + from.offset) + 'px' }];
      if (breakout) frames.push({ translate: '0 ' + (to - TOP) * size + 'px' });
      frames.push({ translate: '0 0' });
      peg.animate(frames, { duration: breakout ? 550 : 310, easing: 'ease-out' });
    }
  }
  mountCanvas();
  renderMessage();
  updateClock();
  if (dialog.open && dialog.dataset.content === 'market' && table) {
    const key = (document.activeElement as HTMLElement | null)?.dataset.do;
    const quantityFocus = document.activeElement?.getAttribute('name') === 'quantity';
    showMarket();
    if (quantityFocus) dialog.querySelector<HTMLInputElement>('[name="quantity"]')?.focus();
    else if (key) dialog.querySelector<HTMLElement>('[data-do="' + CSS.escape(key) + '"]')?.focus();
  } else if (dialog.open && dialog.dataset.content === 'portfolio' && state && table) {
    const id = dialog.dataset.player;
    if (id && state.players.some(p => p.id === id)) {
      const current = dialog.querySelector('.portfolio');
      if (current) current.outerHTML = portfolio(state, id);
    }
  }
  if (key && !dialog.open) {
    const next = root.querySelector<HTMLElement>(key);
    next?.focus({ preventScroll: true });
    if (selectedText && next instanceof HTMLInputElement) next.setSelectionRange(...selectedText);
  }
}

function updateClock() {
  const clock = document.querySelector('#clock');
  if (!room || !clock) return;
  const deadline = room.nextAt ?? room.turn?.deadline;
  const seconds = deadline == null ? null : Math.max(0, Math.ceil((deadline - serverNow()) / 1000));
  clock.textContent = seconds == null ? room.phase === 'playing' ? 'Untimed' : ''
    : room.phase === 'closing' ? 'Next round in ' + seconds + 's' : seconds + 's';
  clock.classList.toggle('urgent', room.phase === 'playing' && seconds !== null && seconds <= 10);
}

function wagerReady() {
  return Boolean(room?.turn && room.turn.player === room.you && !locked() &&
    (room.turn.deadline === null || room.turn.deadline > serverNow()));
}

function showDialog(contents: string, controls?: string, content = '') {
  dialog.dataset.content = content;
  const table = tableActive();
  dialog.classList.toggle('table-dialog', table);
  const close = '<button class="dialog-x" aria-label="Close" data-do="dismiss"' + (controls ? '' : ' autofocus') + '>×</button>';
  dialog.innerHTML = (table ? close : '') + contents + (controls || !table
    ? '<div class="dialog-actions">' + (controls ?? '<button class="secondary" data-do="dismiss" autofocus>Close</button>') + '</div>' : '');
  if (!dialog.open) {
    const opener = document.activeElement as HTMLElement | null;
    const action = opener?.dataset.do;
    const value = opener?.dataset.value;
    dialogOpener = action ? '[data-do="' + CSS.escape(action) + '"]' +
      (value ? '[data-value="' + CSS.escape(value) + '"]' : '') : undefined;
    dialog.showModal();
  }
  else if (controls) dialog.querySelector<HTMLElement>('[autofocus]')?.focus();
}

function showMarket() {
  if (!room) return;
  if (!wagerReady()) orderOpen = false;
  showDialog(tradePanel(room, selected, side, quantity, wagerReady(), orderOpen), undefined, 'market');
}

function summaryView(summary: Summary) {
  if (!room) return;
  showDialog(closeView(room, summary));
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
  room = snapshot;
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
  if (before?.phase !== room.phase && dialog.querySelector('[data-do="confirm"]')) dialog.close();
  const recent = before ? room.activity.filter(item => item.seq > before.sequence) : [];
  if (recent.some(item => item.roll)) { rollUntil = Date.now() + 550; bell('roll'); }
  if (recent.some(item => item.type === 'trade' && item.player === room?.you)) bell('trade');
  const close = room.summary && (room.phase === 'closing' || room.phase === 'finished') &&
    (before?.summary?.round !== room.summary.round || before.match !== room.match);
  if (before?.revision !== room.revision || connected !== wasConnected) render();
  if (close && room.summary) {
    bell('close');
    const summary = room.summary;
    if (tableActive() && !reduced && rollUntil > Date.now()) {
      const match = room.match;
      window.setTimeout(() => {
        if (room?.match === match && room.summary?.round === summary.round) summaryView(summary);
      }, 560);
    } else summaryView(summary);
  } else if (before && before.phase !== room.phase && !dialog.open) {
    const heading = root.querySelector<HTMLElement>('main h1');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  }
}

function disconnect(text = 'Connection interrupted. Recovering your seat…') {
  if (!connected && message === text) return;
  connected = false;
  message = text;
  if (dialog.querySelector('[data-do="confirm"]')) dialog.close();
  render();
}

function openStream() {
  source?.close();
  if (!code) return;
  const current = new EventSource(endpoint('live'));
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
  disconnect('Connecting to the exchange…');
  openStream();
}

function leave() {
  source?.close();
  source = null;
  if (dialog.open) dialog.close();
  history.replaceState(null, '', '/');
  code = '';
  room = null;
  connected = false;
  lastSignal = 0;
  pending = null;
  sending = false;
  draft = null;
  older = [];
  selected = 0;
  quantity = 1;
  message = '';
  mode = '';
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
  side = 'buy';
  quantity = 1;
  orderOpen = false;
  if (tableActive()) return showMarket();
  render();
  if (small.matches) document.querySelector('#trade-panel')?.scrollIntoView({ block: 'nearest', behavior: reduced ? 'instant' : 'smooth' });
}

function reviewOrder() {
  if (!room?.turn || !wagerReady()) return;
  const { gross, after, valid } = tradeAmounts(room, selected, side, quantity);
  if (!valid) return;
  const price = side === 'buy' ? buyPrice(room.stocks[selected]) : sellPrice(room.stocks[selected]);
  const draftOrder: Command = {
    type: 'trade', turn: room.turn.id, company: selected, side, quantity,
    cash: room.players.find(player => player.id === room?.you)!.cash, price,
  };
  showDialog(`<p class="kicker">${COMPANIES[selected].ticker}</p><h2 id="dialog-title">Confirm ${side}</h2>
    <p>${quantity} ${quantity === 1 ? 'share' : 'shares'} of ${COMPANIES[selected].name} at ${money(price)} each.</p>
    <dl class="bill"><div><dt>Gross amount</dt><dd>${money(gross)}</dd></div><div><dt>Order fee</dt><dd>${money(FEE)}</dd></div>
    <div><dt>Cash after order</dt><dd>${money(after)}</dd></div></dl>`,
    `<button class="secondary" data-do="${tableActive() ? 'market-back' : 'dismiss'}" autofocus>Cancel</button><button class="primary" data-do="confirm">Confirm ${side}</button>`);
  dialog.querySelector('[data-do="confirm"]')?.addEventListener('click', () => {
    dialog.close();
    void submitAction(draftOrder);
  }, { once: true });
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
      news: data.get('news') as Settings['news'],
    };
    const dirty = !sameSettings(draft, room.settings);
    input.form.querySelector('button')!.disabled = locked() || !dirty;
    const start = root.querySelector<HTMLButtonElement>('[data-do="start"]')!;
    start.disabled = locked() || dirty || room.players.length < 2;
    root.querySelector('#settings-hint')!.textContent = dirty ? 'Save changes before starting.' : '';
  }
  if (input.name === 'quantity' && room && input instanceof HTMLInputElement) {
    quantity = input.valueAsNumber;
    const { gross, after, valid } = tradeAmounts(room, selected, side, quantity);
    document.querySelector('#gross')!.textContent = quantity > 0 ? money(gross) : '—';
    document.querySelector('#after')!.textContent = quantity > 0 ? money(after) : '—';
    document.querySelector<HTMLButtonElement>('#review')!.disabled = !valid || !wagerReady();
    document.querySelector('#trade-hint')!.textContent = !wagerReady() ? 'Trading opens on your turn.' :
      valid ? '' : 'Check your cash, holdings and exchange supply.';
  }
}
root.addEventListener('input', updateInputs);
dialog.addEventListener('input', updateInputs);
dialog.addEventListener('submit', event => {
  if ((event.target as HTMLFormElement).id === 'trade') {
    event.preventDefault();
    reviewOrder();
  }
});
root.addEventListener('change', event => { if (event.target instanceof HTMLSelectElement) updateInputs(event); });

root.addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.target as HTMLFormElement;
  if (form.id === 'trade') return reviewOrder();
  if (form.id === 'settings' && room && draft) return void submitAction({ type: 'settings', settings: draft, revision: room.revision });
  if (form.id !== 'entry' || entryBusy) return;
  entryBusy = true;
  message = '';
  render();
  try {
    const entry = await api<{ code: string }>('/api/rooms', { name: nameInput, ...(mode === 'join' ? { code: codeInput } : {}) });
    preference('name', nameInput);
    enterRoom(entry.code);
  } catch (error) {
    message = error instanceof RequestError ? error.message : 'The exchange is unreachable. Try again shortly.';
  } finally {
    entryBusy = false;
    render();
  }
});

root.addEventListener('click', async event => {
  const target = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-do]');
  if (!target || target.disabled) return;
  const action = target.dataset.do;
  if (action === 'create-mode' || action === 'join-mode') {
    mode = action === 'create-mode' ? 'create' : 'join';
    message = '';
    render();
    root.querySelector<HTMLInputElement>('#entry input')?.focus();
  }
  if (action === 'home') leave();
  if (action === 'guide') showDialog(!room || room.phase === 'lobby' || tableActive() ? tableGuide : guide);
  if (action === 'sound') {
    sound = !sound;
    preference('sound', sound ? 'on' : 'off');
    if (sound) {
      try {
        audio ??= new AudioContext();
        await audio.resume();
        bell('trade');
      } catch { /* Audio is optional */ }
    }
    render();
  }
  if (action === 'motion') {
    reduced = !reduced;
    preference('motion', reduced ? 'low' : 'full');
    render();
  }
  if (!room) return;
  if (action === 'copy-code' || action === 'copy-link') {
    const value = action === 'copy-code' ? displayCode(room.code)
      : location.origin + '/?room=' + displayCode(room.code);
    try {
      await navigator.clipboard.writeText(value);
      alertUser(action === 'copy-code' ? 'Room code copied.' : 'Invite link copied.');
    } catch {
      showDialog('<h2 id="dialog-title">Copy invite</h2><label>Share with a friend<input readonly value="' + safe(value) + '"></label>');
      dialog.querySelector('input')?.select();
    }
  }
  if (action === 'view') {
    boardMode = !boardMode;
    preference('view', boardMode ? '3d' : '2d');
    render();
  }
  if (action === 'company') choose(Number(target.dataset.value));
  if (action === 'portfolio' && room.players.some(player => player.id === target.dataset.value)) {
    dialog.dataset.player = target.dataset.value;
    showDialog(portfolio(room, target.dataset.value), undefined, 'portfolio');
  }
  if (action === 'market-news') {
    if (room.summary) summaryView(room.summary);
    else showDialog('<h2 id="dialog-title">Market news</h2><p>The first headline is revealed when a traveller breaks out above 20%.</p>');
  }
  if (action === 'buy' || action === 'sell') {
    side = action;
    render();
  }
  if (action === 'out' || action === 'in') board?.zoom(action === 'out' ? -0.15 : 0.15);
  if (action === 'reset') board?.reset();
  if (action === 'orbit') {
    orbit = !orbit;
    board?.orbit(orbit);
    render();
  }
  if (action === 'start' || action === 'claim' || action === 'rematch') {
    await submitAction({ type: action, revision: room.revision });
  }
  if ((action === 'roll' && wagerReady() || action === 'skip') && room.turn) {
    await submitAction({ type: action, turn: room.turn.id });
  }
  if (action === 'retry') await submitAction();
  if (action === 'latest-close' && room.summary) summaryView(room.summary);
  if (action === 'summary') {
    const item = [...room.activity, ...older].find(row => row.seq === Number(target.dataset.value));
    if (item?.summary) summaryView(item.summary);
  }
  if (action === 'older') {
    const key = room.match;
    const before = older.at(-1)?.seq ?? room.activity.at(-1)?.seq;
    if (!before) return;
    target.disabled = true;
    try {
      const data = await api<Activity[]>(endpoint('history') + '?before=' + before);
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
});

dialog.addEventListener('click', event => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-do]');
  const action = button?.dataset.do;
  const bounds = dialog.getBoundingClientRect();
  const outside = event.target === dialog && (event.clientX < bounds.left || event.clientX > bounds.right ||
    event.clientY < bounds.top || event.clientY > bounds.bottom);
  if (action === 'dismiss' || outside) dialog.close();
  if (action === 'market-back') showMarket();
  if (action === 'open-order') {
    orderOpen = true;
    showMarket();
    dialog.querySelector<HTMLElement>('[data-do="buy"]')?.focus();
  }
  if (dialog.dataset.content === 'market' && (action === 'buy' || action === 'sell')) {
    side = action;
    showMarket();
    dialog.querySelector<HTMLElement>('[data-do="' + action + '"]')?.focus();
  }
});
dialog.addEventListener('close', () => {
  if (dialog.open) return;
  dialog.replaceChildren();
  if (dialogOpener) root.querySelector<HTMLElement>(dialogOpener)?.focus({ preventScroll: true });
  dialogOpener = undefined;
});

window.addEventListener('offline', () => { if (code) disconnect(); });
window.addEventListener('online', () => { if (code) openStream(); });
small.addEventListener('change', () => {
  if (getPreference('view') === null) { boardMode = !small.matches; render(); }
});
reducedQuery.addEventListener('change', () => {
  if (getPreference('motion') === null) { reduced = reducedQuery.matches; render(); }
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
    if (pulseFailed) {
      disconnect();
      openStream();
    }
    pulseFailed = true;
  }).finally(() => { pulseBusy = false; });
}, 5000);

render();
if (/^[A-Z2-9]{6}$/.test(normaliseCode(invite))) {
  const target = normaliseCode(invite);
  void api<Snapshot>('/api/rooms/' + target + '/state').then(result => {
    if (!code && !entryBusy && mode === 'join' && codeInput === invite) {
      enterRoom(target);
      accept(result);
    }
  }).catch(() => { /* A fresh invite opens the join form. */ });
}
