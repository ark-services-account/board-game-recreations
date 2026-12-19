import qrcode from 'qrcode-generator';
import { CLOSE_MS, COMPANIES, GAME_NAME, displayCode, levelName, money, normaliseCode, signed } from './shared.ts';
import type { Activity, PublicPlayer, Summary, Watch } from './shared.ts';
import { closeView, firmBadge, flatBoard, initials, newsCard, safe, stopName } from './view.ts';
import { dividendAt } from './track.ts';
import type { mountBoard } from './board.ts';
import './style.css';
import './tv.css';

// Slump! TV: a read-only screen for the lounge. It never takes a seat and never holds up play.
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
const code = normaliseCode(decodeURIComponent(location.pathname.slice(BASE.length).split('/')[2] ?? ''));
const app = document.querySelector<HTMLElement>('#app')!;
const SEATS = ['#d9332b', '#2b6fd6', '#2f9a55', '#8a4fd1', '#e07b17', '#0f8b8d', '#c2185b', '#5d4037'];
const pref = (key: string) => { try { return localStorage.getItem('mf-tv-' + key); } catch { return null; } };
const setPref = (key: string, value: string) => { try { localStorage.setItem('mf-tv-' + key, value); } catch { /* optional */ } };

let room: Watch | null = null;
let offset = 0;
let connected = false;
let missing = false;
let source: EventSource | null = null;
let board: ReturnType<typeof mountBoard> | undefined;
let boardLoading = false;
let flat = false;
let rollUntil = 0;
let audio: AudioContext | undefined;
let theme = pref('theme') === 'light' ? 'light' : 'dark';
let takeover: { key: string; until: number } | null = null;
let pendingClose: Summary | null = null;
let shownNews = '';
let wake: { release(): Promise<void> } | null = null;

const now = () => Date.now() + offset;
const seatColour = (id: string) => SEATS[Math.max(0, room?.players.findIndex(p => p.id === id) ?? 0) % SEATS.length];
const face = (p: PublicPlayer | undefined, index: number) =>
  `<span class="face seat-${index % 8}">${p?.bot ? '🤖' : safe(initials(p?.name ?? '?'))}</span>`;

app.innerHTML = `<main class="tv" id="main" data-theme="${theme}">
  <header class="tv-top">
    <p class="tv-brand">${GAME_NAME}<span>TV</span></p>
    <p class="tv-code">Room <b>${safe(displayCode(code))}</b></p>
    <p class="tv-status" id="tv-status" aria-live="polite"></p>
    <div class="tv-tools">
      <button class="tv-tool" id="tv-sound" aria-label="Tap for sound">🔈 Tap for sound</button>
      <button class="tv-tool" id="tv-theme" aria-label="Switch light or dark mode">◐</button>
      <button class="tv-tool" id="tv-full" aria-label="Full screen">⛶</button>
    </div>
  </header>
  <section class="tv-lobby" id="tv-lobby" hidden></section>
  <section class="tv-board" id="tv-board" hidden></section>
  <aside class="tv-side" id="tv-side" hidden></aside>
  <section class="tv-bottom" id="tv-bottom" hidden><div class="tv-ticker" id="tv-ticker"></div><ol class="tv-feed" id="tv-feed"></ol></section>
  <div class="tv-takeover" id="tv-takeover" hidden></div>
  <div class="tv-flashes" id="tv-flashes" aria-live="polite"></div>
  <p class="tv-offline" id="tv-offline" hidden>Reconnecting…</p>
</main>`;
const $ = (id: string) => document.getElementById(id)!;

// ---- Controls: sound, theme, full screen, keeping the screen awake ----
$('tv-sound').addEventListener('click', () => {
  audio ??= new AudioContext();
  void audio.resume();
  $('tv-sound').remove();
  bell('turn');
});
$('tv-theme').addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  setPref('theme', theme);
  $('main').dataset.theme = theme;
});
$('tv-full').addEventListener('click', () => {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen?.().catch(() => { /* not every TV browser allows it */ });
});
async function keepAwake() {
  try {
    const lock = (navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock;
    if (lock && !wake && document.visibilityState === 'visible') {
      wake = await lock.request('screen');
      (wake as unknown as EventTarget).addEventListener?.('release', () => { wake = null; });
    }
  } catch { wake = null; }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void keepAwake(); });
void keepAwake();

function bell(event: 'trade' | 'roll' | 'close' | 'turn' | 'news') {
  if (!audio || audio.state !== 'running') return;
  const chords = { trade: [523, 784], roll: [196, 247, 294, 247], close: [392, 494, 587, 784], turn: [659, 880, 1047], news: [784, 988, 1175, 1568] };
  chords[event].forEach((frequency, index) => {
    const tone = audio!.createOscillator();
    const volume = audio!.createGain();
    const start = audio!.currentTime + index * 0.09;
    tone.type = event === 'roll' ? 'triangle' : 'sine';
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0.001, start);
    volume.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.4);
    tone.connect(volume).connect(audio!.destination);
    tone.start(start);
    tone.stop(start + 0.45);
  });
}

// ---- Views ----
function qrSvg(text: string) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let path = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) path += `M${c + 2} ${r + 2}h1v1h-1z`;
  return `<svg class="tv-qr" viewBox="0 0 ${n + 4} ${n + 4}" role="img" aria-label="QR code to join this room"><rect width="100%" height="100%" fill="#fff"/><path d="${path}" fill="#111"/></svg>`;
}

function lobbyView(r: Watch) {
  const link = location.origin + BASE + '/?room=' + displayCode(r.code);
  return `<div class="tv-join">
      <p class="tv-kicker">Join on your phone</p>
      <p class="tv-bigcode" data-testid="tv-code">${safe(displayCode(r.code))}</p>
      ${qrSvg(link)}
      <p class="tv-link">${safe(link.replace(/^https?:\/\//, ''))}</p>
    </div>
    <div class="tv-waiting">
      <p class="tv-kicker">${r.result ? 'Rematch lobby' : 'In the lobby'} · ${r.players.length} of 8 seats</p>
      <ul class="tv-roster">${r.players.map((p, i) => `<li>${face(p, i)}<b>${safe(p.name)}</b>
        <small>${p.bot ? levelName(p.bot) + ' bot' : p.id === r.host ? 'Host' : p.online ? 'Ready' : 'Away'}</small></li>`).join('')}</ul>
      <dl class="tv-settings"><div><dt>Starting cash</dt><dd>${money(r.settings.cash)}</dd></div>
        <div><dt>Target</dt><dd>${money(r.settings.target)}</dd></div>
        <div><dt>Rounds</dt><dd>${r.settings.rounds}</dd></div>
        <div><dt>Turn timer</dt><dd>${r.settings.seconds ? r.settings.seconds + ' s' : 'Off'}</dd></div></dl>
      ${r.result ? `<div class="tv-last"><p class="tv-kicker">Last match</p>${podium(r, true)}</div>` : '<p class="tv-hint">The host starts the match from their phone.</p>'}
    </div>`;
}

function standings(r: Watch) {
  return [...r.players].sort((a, b) => b.wealth - a.wealth);
}

function sideView(r: Watch) {
  const list = standings(r);
  const target = r.settings.target;
  const rows = list.map(p => {
    const index = r.players.indexOf(p);
    const place = list.findIndex(o => o.wealth === p.wealth) + 1;
    const turn = r.turn?.player === p.id;
    const shares = p.lots.reduce((a, b) => a + b, 0);
    return `<li class="${turn ? 'turn' : ''}${p.online || p.bot ? '' : ' away'}">
      <span class="place">${place}</span>${face(p, index)}
      <div class="who"><b>${safe(p.name)}</b><small>${money(p.cash)} cash · ${shares} share${shares === 1 ? '' : 's'}</small>
        <span class="bar"><i class="seat-${index % 8}" data-w="${Math.min(100, Math.round(p.wealth / target * 100))}"></i></span></div>
      <span class="worth">${money(p.wealth)}</span></li>`;
  }).join('');
  return `<section class="tv-panel"><h2>Leaderboard <small>target ${money(target)}</small></h2><ol class="tv-board-list" data-testid="tv-leaderboard">${rows}</ol></section>
    ${chart(r)}${awards(r)}${statsView(r)}`;
}

function chart(r: Watch) {
  const rounds = r.tv.rounds;
  if (!rounds.length) return '';
  const points = [{ round: 0, wealth: Object.fromEntries(r.players.map(p => [p.id, r.settings.cash])) }, ...rounds];
  const values = points.flatMap(p => Object.values(p.wealth));
  const lo = Math.min(...values, r.settings.cash);
  const hi = Math.max(...values, r.settings.cash + 1);
  const W = 300, H = 90, last = points.length - 1;
  const x = (i: number) => 8 + i / Math.max(1, last) * (W - 16);
  const y = (v: number) => H - 8 - (v - lo) / (hi - lo) * (H - 16);
  const lines = r.players.map(p => {
    const d = points.map((pt, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(pt.wealth[p.id] ?? r.settings.cash).toFixed(1)}`).join('');
    return `<path d="${d}" stroke="${seatColour(p.id)}"/>`;
  }).join('');
  return `<section class="tv-panel"><h2>Net worth by round</h2>
    <svg class="tv-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Net worth of each player after each round">
      <line class="base" x1="8" x2="${W - 8}" y1="${y(r.settings.cash).toFixed(1)}" y2="${y(r.settings.cash).toFixed(1)}"/>${lines}</svg>
    <p class="tv-axis"><span>Start</span><span>Round ${rounds.at(-1)!.round}</span></p></section>`;
}

function awards(r: Watch) {
  const s = r.summary;
  if (!s || !s.players.length) return '';
  const name = (id: string) => safe(r.players.find(p => p.id === id)?.name ?? 'Former player');
  const byChange = [...s.players].sort((a, b) => (b.after - b.before) - (a.after - a.before));
  const top = byChange[0];
  const low = byChange.at(-1)!;
  const payer = [...s.players].sort((a, b) => b.payout - a.payout)[0];
  return `<section class="tv-panel"><h2>Round ${s.round} awards</h2><ul class="tv-awards">
    <li><span>🚀</span><div><small>Biggest gainer</small><b>${name(top.id)}</b></div><em class="gain">${signed(top.after - top.before)}</em></li>
    ${low.id !== top.id ? `<li><span>📉</span><div><small>Biggest faller</small><b>${name(low.id)}</b></div><em class="${low.after < low.before ? 'loss' : 'gain'}">${signed(low.after - low.before)}</em></li>` : ''}
    ${payer.payout > 0 ? `<li><span>💷</span><div><small>Top dividends</small><b>${name(payer.id)}</b></div><em class="gain">${money(payer.payout)}</em></li>` : ''}
  </ul></section>`;
}

function statsView(r: Watch) {
  const s = r.tv.stats;
  const tile = (label: string, value: string) => `<div><b>${value}</b><small>${label}</small></div>`;
  return `<section class="tv-panel"><h2>This match</h2><div class="tv-stats">
    ${tile('Shares traded', String(s.traded))}${tile('Fees paid', money(s.fees))}${tile('Dividends paid', money(s.dividends))}
    ${tile('Slumps', String(s.slumps))}${tile('News cards', String(s.news))}</div></section>`;
}

function tickerView(r: Watch) {
  return r.stocks.map((s, i) => {
    const open = r.summary && r.phase !== 'closing' ? r.summary.stocks[i].price : 100;
    const change = r.phase === 'closing' && r.summary ? s.price - r.summary.stocks[i].old : s.price - open;
    const pays = dividendAt(s.traveller);
    return `<div class="tv-stock firm-${i}" data-firm="${i}">${firmBadge(i)}
      <div><b>${COMPANIES[i].name}</b><small>Traveller ${stopName(s.traveller)}${pays ? ' · pays £' + pays : ''} · ${s.supply}/${s.total} left</small></div>
      <span class="px"><b>${money(s.price)}</b><small class="${change > 0 ? 'gain' : change < 0 ? 'loss' : ''}">${change ? signed(change) : '–'}</small></span></div>`;
  }).join('');
}

function feedView(items: Activity[]) {
  return items.slice(0, 7).map(item => `<li class="log-${item.type}"><span>R${item.round || '–'}</span>${safe(item.text)}</li>`).join('');
}

function podium(r: Watch, compact = false) {
  const list = r.result?.standings ?? standings(r).map(p => ({ id: p.id, wealth: p.wealth, cash: p.cash, shares: p.lots.reduce((a, b) => a + b, 0) }));
  const player = (id: string) => r.players.find(p => p.id === id);
  const place = (w: number) => list.findIndex(o => o.wealth === w) + 1;
  const step = (s: typeof list[number] | undefined, n: number) => s ? `<div class="step step-${n}">
      ${face(player(s.id), Math.max(0, r.players.findIndex(p => p.id === s.id)))}
      <b>${safe(player(s.id)?.name ?? 'Former player')}</b><span>${money(s.wealth)}</span><div class="block">${place(s.wealth)}</div></div>` : '';
  const rest = list.slice(3).map(s => `<li><span>${place(s.wealth)}</span><b>${safe(player(s.id)?.name ?? 'Former player')}</b><em>${money(s.wealth)}</em></li>`).join('');
  return `<div class="tv-podium${compact ? ' compact' : ''}" data-testid="tv-podium">${step(list[1], 2)}${step(list[0], 1)}${step(list[2], 3)}</div>
    ${rest ? `<ol class="tv-rest">${rest}</ol>` : ''}`;
}

function statusText(r: Watch) {
  if (r.phase === 'lobby') return 'Waiting for the host to start';
  if (r.phase === 'finished') return 'Final bell';
  if (r.phase === 'closing') return `Round ${r.round} of ${r.settings.rounds} · Market closed`;
  const p = r.players.find(o => o.id === r.turn?.player);
  const left = r.turn?.deadline ? Math.max(0, Math.ceil((r.turn.deadline - now()) / 1000)) : null;
  return `Round ${r.round} of ${r.settings.rounds} · <b class="turn-name">${p ? safe(p.name) : '…'}</b> to play${left !== null ? ` · <span class="clock${left <= 10 ? ' low' : ''}">${left}s</span>` : ''}${r.hold ? ' · <span class="paused">Reading the news</span>' : ''}`;
}

// ---- Board ----
async function ensureBoard() {
  if (board || boardLoading || flat) return;
  boardLoading = true;
  try {
    const { mountBoard: mount } = await import('./board.ts');
    board = mount($('tv-board'), () => { /* nobody controls the TV */ }, () => { useFlat(); }, false, true);
    if (room) board.update(room.stocks, -1, false);
  } catch {
    useFlat();
  } finally {
    boardLoading = false;
  }
}
function useFlat() {
  board?.destroy();
  board = undefined;
  flat = true;
  paintFlat();
}
function paintFlat() {
  if (flat && room) $('tv-board').innerHTML = flatBoard(room.stocks, -1);
}

// ---- Big moments ----
function showTakeover(key: string, html: string, until: number, css = '') {
  takeover = { key, until };
  const el = $('tv-takeover');
  el.className = 'tv-takeover ' + css;
  el.innerHTML = `<div class="tv-sheet">${html}</div>`;
  el.hidden = false;
}
function hideTakeover() {
  takeover = null;
  $('tv-takeover').hidden = true;
}

function flash(text: string, company: number) {
  const item = document.createElement('div');
  item.className = 'tv-flash firm-' + company;
  item.innerHTML = firmBadge(company) + '<span>' + safe(text) + '</span>';
  $('tv-flashes').append(item);
  window.setTimeout(() => item.classList.add('out'), 2200);
  window.setTimeout(() => item.remove(), 2700);
  const card = document.querySelector<HTMLElement>('.tv-stock[data-firm="' + company + '"]');
  card?.classList.remove('pulse');
  void card?.offsetWidth;
  card?.classList.add('pulse');
}

/** Decides what fills the screen right now: market news, the market close, the final podium, or nothing. */
function moments() {
  if (!room) return;
  const t = Date.now();
  if (t < rollUntil) return;
  const hold = room.hold;
  if (hold && now() >= hold.shownAt - 200) {
    if (takeover?.key !== 'news-' + hold.id) {
      showTakeover('news-' + hold.id, newsCard(room, hold), Infinity, 'news');
      if (shownNews !== hold.id) { shownNews = hold.id; bell('news'); }
    }
    const left = Math.max(0, hold.until - now());
    const bar = document.querySelector<HTMLElement>('.tv-takeover .news-timer i');
    bar?.style.setProperty('--left', String(Math.min(1, left / Math.max(1, hold.until - hold.shownAt))));
    const label = document.querySelector('.tv-takeover .news-left');
    if (label) label.textContent = 'Back to the board in ' + Math.ceil(left / 1000) + ' s';
    return;
  }
  if (takeover?.key.startsWith('news-')) hideTakeover();
  if (pendingClose) {
    const summary = pendingClose;
    pendingClose = null;
    bell('close');
    showTakeover('close-' + summary.round, `<div class="tv-close">${closeView(room, summary)}</div>`, t + (room.phase === 'finished' ? 9000 : CLOSE_MS - 1500), 'close');
    return;
  }
  if (takeover && t >= takeover.until) hideTakeover();
  if (!takeover && room.phase === 'finished' && room.result) {
    const winners = room.result.winners.map(id => safe(room!.players.find(p => p.id === id)?.name ?? '')).join(' & ');
    showTakeover('podium', `<p class="tv-kicker">Final bell · ${room.result.reason === 'target' ? 'target reached' : 'last round closed'}</p>
      <h1 data-testid="tv-winner">${winners} ${room.result.winners.length > 1 ? 'share the win' : 'wins'}!</h1>${podium(room)}`, Infinity, 'podium');
  }
  if (takeover?.key === 'podium' && room.phase !== 'finished') hideTakeover();
}

// ---- State ----
function render() {
  if (!room) return;
  const r = room;
  const lobby = r.phase === 'lobby';
  $('tv-status').innerHTML = statusText(r);
  $('tv-lobby').hidden = !lobby;
  for (const id of ['tv-board', 'tv-side', 'tv-bottom']) $(id).hidden = lobby;
  $('main').classList.toggle('in-lobby', lobby);
  if (lobby) {
    $('tv-lobby').innerHTML = lobbyView(r);
    return;
  }
  void ensureBoard();
  $('tv-side').innerHTML = sideView(r);
  $('tv-side').querySelectorAll<HTMLElement>('.bar i').forEach(bar => bar.style.setProperty('width', bar.dataset.w + '%'));
  $('tv-ticker').innerHTML = tickerView(r);
  $('tv-feed').innerHTML = feedView(r.activity);
  paintFlat();
}

function accept(next: Watch) {
  if (next.code !== code || (room && next.revision < room.revision)) return;
  const before = room;
  offset = next.now - Date.now();
  room = next;
  const recent = before && before.match === next.match ? next.activity.filter(item => item.seq > before.sequence).reverse() : [];
  for (const item of recent) {
    if (item.trade) {
      const p = next.players.find(o => o.id === item.player);
      flash(`${p?.name ?? 'Someone'} ${item.trade.side === 'buy' ? 'bought' : 'sold'} ${item.trade.quantity} × ${COMPANIES[item.trade.company].name} · ${money(item.trade.gross)}`, item.trade.company);
      bell('trade');
    }
  }
  const roll = recent.find(item => item.roll)?.roll;
  if (roll && before && board) {
    bell('roll');
    const { duration } = board.play(roll, before.stocks, next.stocks, false);
    rollUntil = Date.now() + duration;
  } else if (board) board.update(next.stocks, -1, false);
  if (next.summary && (next.phase === 'closing' || next.phase === 'finished') &&
      (before?.summary?.round !== next.summary.round || before?.match !== next.match) && before) pendingClose = next.summary;
  if (before?.match !== next.match) hideTakeover();
  render();
  moments();
}

function connect() {
  source?.close();
  const current = new EventSource(BASE + '/api/watch/' + code + '/live');
  source = current;
  current.onmessage = event => {
    connected = true;
    $('tv-offline').hidden = true;
    accept(JSON.parse(event.data) as Watch);
  };
  current.onerror = () => {
    connected = false;
    $('tv-offline').hidden = false;
    void fetch(BASE + '/api/watch/' + code + '/state').then(res => {
      if (res.status === 404) {
        missing = true;
        current.close();
        app.innerHTML = `<main class="tv tv-missing" data-theme="${theme}"><h1>${GAME_NAME} TV</h1><p>Room ${safe(displayCode(code))} is not open. Check the code on the host’s phone.</p></main>`;
      }
    }).catch(() => { /* EventSource keeps retrying */ });
  };
}

window.setInterval(() => {
  if (!room || missing) return;
  if (room.phase === 'playing') $('tv-status').innerHTML = statusText(room);
  moments();
  if (!connected) $('tv-offline').hidden = false;
}, 500);

if (code.length === 6) connect();
else app.innerHTML = `<main class="tv tv-missing" data-theme="${theme}"><h1>${GAME_NAME} TV</h1><p>Open the TV link from the game’s lobby.</p></main>`;
