import { destinations, regionAt } from './course.mjs'
import { paperLetters } from './lettering.js'
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
const el = (id) => document.getElementById(id)
paperLetters(el('lettering').getContext('2d'), 600, 90, 1180)
const [board, horses, tactics, config] = await Promise.all(
  ['board', 'horses', 'tactics', 'config'].map((name) =>
    fetch(new URL(name + '.json', import.meta.url)).then((r) => r.json()),
  ),
)
const horse = Object.fromEntries(horses.map((h) => [h.id, h]))
const cards = Object.fromEntries(
  tactics.map((t, i) => [
    t.id,
    { ...t, symbol: ['♛', '↻', '»', '≋', '◇', '⊘', '★', 'ϟ', 'Ⅱ', '⇄', '✤', '➤'][i] },
  ]),
)
const settings = {
  light: false,
  flat: false,
  reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  sound: true,
  haptic: false,
  follow: false,
  ...JSON.parse(localStorage.raceOptions || '{}'),
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt() + ';')
const paths = {
  camera: 'M3 6h4l2-3h6l2 3h4v14H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  back: 'M20 12H4m7-7-7 7 7 7',
  close: 'M5 5l14 14M5 19 19 5',
  help: 'M9 9a3 3 0 1 1 4 2.8c-1 .4-1 1-1 2M12 17v.2M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  gear: 'M3 6h5m4 0h9M3 17h10m4 0h4M8 3v6m8 5v6',
  account: 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
  add: 'M12 5v14M5 12h14',
  join: 'M3 12h13m-5-5 5 5-5 5M15 3h6v18h-6',
  top: 'M2 12a10 6 0 1 0 20 0 10 6 0 1 0-20 0M6 12a6 3 0 1 0 12 0 6 3 0 1 0-12 0',
  angle: 'M2 17 19 4v13ZM6 14l2 3',
  reset: 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5M12 10v4m-2-2h4',
  orbit: 'M7 7h-4v-4M3 7q3-4 9-4a9 9 0 1 1-9 11',
  in: 'M4 12h16M12 4v16',
  out: 'M4 12h16',
  menu: 'M3 6h18M3 12h18M3 18h18',
  fold: 'M5 9l7 7 7-7',
  open: 'M5 15l7-7 7 7',
  sound: 'M3 9h4l5-5v16l-5-5H3ZM16 8q4 4 0 8M19 4q7 8 0 16',
  muted: 'M3 9h4l5-5v16l-5-5H3ZM16 9l6 6m-6 0 6-6',
  copy: 'M8 8h12v13H8zM4 16V3h11',
  flag: 'M5 22V3M5 4q4-3 8 0t8 0v10q-4 3-8 0t-8 0',
}
const icon = (k) => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[k]}"/></svg>`
const btn = (action, text, cls = '', disabled = false) =>
  `<button data-do="${action}" class="${cls}" ${disabled ? 'disabled' : ''}>${text}</button>`
const tool = (k, label, action = k) =>
  `<button data-do="${action}" class="tool" aria-label="${label}" title="${label}">${icon(k)}</button>`
const row = (html) => `<div class="row">${html}</div>`
const cap = (s) => s[0].toUpperCase() + s.slice(1)
const avatar = (a) => `<img class="avatar" alt="" src="/avatars/${a.id ?? a.preset}?v=${a.revision || 0}">`
const silk = (id, i) => `<b class="silk" style="--silk:${horse[id].color}">${i + 1}</b>`
const region = (id) => board.regions.find((r) => horse[id][r.name.toLowerCase() + '_bonus']).name
const sheet = el('sheet'),
  dock = el('dock'),
  canvas = el('table')
let table,
  g,
  presence = [],
  claimAt,
  skew = 0,
  socket,
  credentials,
  attempt = 0,
  retry,
  pending = false,
  delay,
  folded = false,
  draft = {},
  actionKey = '',
  panel = '',
  cardIndex = 0,
  avatarIndex = Number(localStorage.raceAvatar || 0),
  audio,
  previousToast
function toast(text) {
  const node = el('toast')
  clearTimeout(previousToast)
  node.textContent = text
  node.hidden = false
  previousToast = setTimeout(() => (node.hidden = true), 3800)
}
function tap() {
  if (settings.haptic) navigator.vibrate?.(12)
  if (settings.sound && window.AudioContext) {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') audio.resume().catch(() => {})
  }
}
// Short filtered noise impulses for card taps and alternating hoof impacts.
function clickSound(hooves = false) {
  if (!audio || !settings.sound) return
  const b = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.085), audio.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  for (const offset of hooves
    ? [0, 0.083, 0.2, 0.35, 0.433, 0.55, 0.7, 0.783, 0.9, 1.05, 1.133, 1.25]
    : [0]) {
    const src = audio.createBufferSource(),
      filter = audio.createBiquadFilter(),
      vol = audio.createGain(),
      t = audio.currentTime + offset
    src.buffer = b
    filter.type = 'lowpass'
    filter.frequency.value = hooves ? 480 + Math.random() * 270 : 1950
    vol.gain.setValueAtTime(hooves ? 0.45 : 0.17, t)
    vol.gain.exponentialRampToValueAtTime(0.001, t + 0.08)
    src.connect(filter).connect(vol).connect(audio.destination)
    src.start(t)
  }
}
function show(title, content, id) {
  panel = id
  sheet.innerHTML = `<div class="sheetHead"><h2 id="sheetTitle">${title}</h2>${tool('close', 'Close')}</div>${content}`
  if (!sheet.open) sheet.showModal()
  sheet.scrollTop = 0
}
sheet.onclose = () => {
  if (!sheet.open) panel = ''
}
sheet.addEventListener('click', (e) => {
  if (e.target === sheet) {
    const r = sheet.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) sheet.close()
  }
})
function home() {
  document.body.className = 'home'
  el('bar').innerHTML =
    `<a class="brand" href="/">${icon('back')} Game Room</a><div class="tools">${btn('help', icon('help') + ' How to play', 'link help')}${tool(settings.sound ? 'sound' : 'muted', 'Toggle sound', 'sound')}${tool('gear', 'Settings')}${tool('account', 'Game Room account')}</div>`
  const recent = localStorage.lastRace
  el('recent').innerHTML =
    recent && /^[A-Z0-9]{6}$/.test(recent) ? btn('resume', 'Resume ' + recent, 'link') : ''
  const [host, join, solo] = document.querySelectorAll('.menuButtons button')
  for (const button of [host, join, solo]) button.disabled = false
  host.innerHTML = icon('add') + 'Create a room'
  join.innerHTML = icon('join') + 'Join a room'
  solo.innerHTML = icon('flag') + 'Solo practice'
  dock.replaceChildren()
  el('tools').replaceChildren()
  table?.update(null)
}
function entry(type, code = '') {
  const join = type === 'join'
  show(
    join ? 'Join a room' : type === 'solo' ? 'Solo practice' : 'Create a room',
    `
    <form id="entry" data-kind="${type}">
    ${join ? `<label>Room code<input id="code" required maxlength="6" minlength="6" placeholder="6 characters" value="${esc(code)}" autocapitalize="characters" autocomplete="off"></label>` : ''}
    ${
      window.arkUser
        ? row(avatar(window.arkAvatar) + `<b>${esc(window.arkUser)}</b>`)
        : `<label>Your name<input id="nickname" required maxlength="20" autocomplete="nickname" placeholder="Display name" value="${esc(localStorage.raceName || '')}"></label>
      <div class="avatars">${Array.from({ length: 10 }, (_, i) => `<button type="button" data-do="avatar:${i}" aria-label="Avatar ${i + 1}" aria-pressed="${avatarIndex === i}">${avatar({ preset: i })}</button>`).join('')}</div>`
    }
    <p>${join ? 'Join as a player or watch from the stands.' : type === 'solo' ? 'Try two heats against three automated runners. Practice stays out of your match history.' : 'Share a private code with up to five friends. Choose the length in the lobby.'}</p>
    <button class="primary" type="submit">${join ? 'Join race' : type === 'solo' ? 'Start practice' : 'Create private room'}</button>
    ${join ? '<button type="button" data-do="watch">Watch as spectator</button>' : ''}
    <div role="alert" id="entryError"></div></form>`,
    'entry',
  )
}
function enter(watch = false) {
  const form = el('entry'),
    type = form.dataset.kind,
    code = el('code')?.value.toUpperCase().trim()
  const name = el('nickname')?.value.trim() || window.arkUser
  if (!watch && !name) return (el('entryError').textContent = 'Enter a display name.')
  if (name) localStorage.raceName = name
  localStorage.raceAvatar = avatarIndex
  openRoom({
    type: watch ? 'watch' : type === 'join' ? 'join_room' : 'create_room',
    name,
    code,
    token: localStorage['race:' + code],
    avatar: avatarIndex,
    solo: type === 'solo',
  })
}
sheet.onsubmit = (e) => {
  e.preventDefault()
  enter()
}
function connection(message = '') {
  el('connection').hidden = !message
  el('connection').textContent = message
}
function leave() {
  clearTimeout(retry)
  credentials = null
  const old = socket
  socket = null
  old?.close()
  g = null
  window.arkRoom = null
  draft = {}
  actionKey = ''
  pending = false
  connection()
  sheet.close()
  history.replaceState(null, '', '/racing/')
  home()
}
function openRoom(input) {
  clearTimeout(retry)
  credentials = input
  socket?.close()
  const ws = (socket = new WebSocket(
    (location.protocol === 'https:' ? 'wss' : 'ws') + '://' + location.host + '/racing/ws',
  ))
  connection(g ? 'Reconnecting…' : 'Connecting…')
  ws.onopen = () => ws.send(JSON.stringify(input))
  ws.onmessage = (e) => {
    if (socket !== ws) return
    const data = JSON.parse(e.data)
    if (data.token) {
      localStorage['race:' + data.code] = data.token
      credentials = { type: 'resume_seat', code: data.code, token: data.token }
      return
    }
    pending = false
    clearTimeout(delay)
    if (data.error) {
      if (!g || (input.type === 'resume_seat' && attempt)) {
        connection()
        socket = null
        ws.close()
        if (g) leave()
        if (el('entryError') && sheet.open) el('entryError').textContent = data.error
        else toast(data.error)
      } else {
        toast(data.error)
        ws.send(JSON.stringify({ type: 'request_snapshot' }))
      }
      return
    }
    connection()
    attempt = 0
    const before = g
    g = data.state
    presence = data.presence
    claimAt = data.claimAt
    skew = data.now - Date.now()
    const spectator = g.me < 0
    credentials = {
      type: spectator ? 'watch' : 'resume_seat',
      code: g.code,
      token: localStorage['race:' + g.code],
    }
    if (!spectator) localStorage.lastRace = g.code
    if (!before) {
      sheet.close()
      history.replaceState(null, '', '/racing/?join=' + g.code + (spectator ? '&watch=1' : ''))
    }
    window.arkRoom = g.phase === 'LOBBY' ? { game: 'racing', code: g.code } : null
    const key = [g.match, g.heat, g.round, g.phase].join('/')
    if (key !== actionKey) {
      if (g.phase === 'ROUND_RESOLVE' && before?.phase === 'ROUND_COMMIT') clickSound(true)
      draft = {}
      actionKey = key
      folded = false
      if (!['help', 'gear'].includes(panel)) sheet.close()
    }
    render()
    if (sheet.open && panel === 'room') room()
    if (sheet.open && panel === 'standings') standings()
  }
  ws.onclose = (e) => {
    if (socket !== ws || !credentials) return
    if (e.code === 4003) {
      leave()
      toast('This seat was removed from the lobby.')
      return
    }
    if (!g && credentials.type === 'create_room') {
      connection()
      toast('Could not create a room. Try again.')
      return
    }
    connection('Reconnecting…')
    retry = setTimeout(() => openRoom(credentials), Math.min(10000, 500 * 2 ** attempt++))
  }
}
function send(type, fields = {}) {
  if (pending || socket?.readyState !== 1) return toast('Waiting for the table to reconnect.')
  pending = true
  const key = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
  socket.send(JSON.stringify({ type, ...fields, expectedRevision: g.revision, idempotencyKey: key }))
  delay = setTimeout(() => {
    if (pending) openRoom(credentials)
  }, 5000)
}
window.addEventListener('online', () => {
  if (credentials && socket?.readyState !== 1) openRoom(credentials)
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !credentials) return
  if (socket?.readyState === 1) socket.send(JSON.stringify({ type: 'request_snapshot' }))
  else openRoom(credentials)
})
function help() {
  show(
    'How to play',
    `<div class="rules">
    <h3>1 · Pick your horse</h3><p>Choose one of two horses in secret each heat. Your horse moves one extra sector the first time it starts a round in its favourite stretch. Opening covers 0–5, Middle 6–11 and Closing 12–17.</p>
    <h3>2 · Predict the winner</h3><p>Tap any runner, even a rival or automated horse, then lock your forecast. It stays private until the heat ends. A correct pick earns 5 points.</p>
    <h3>3 · Set your pace</h3><p>Follow your numbered lane clockwise. Every lane has 18 spaces from start to finish. Horses jump hedges automatically.</p>
    <p>Everyone chooses together. Hold moves 1 and restores 1 stamina, up to 5. Cruise moves 2. Surge moves 4 and needs 2 stamina. A missed 35-second deadline means Cruise without a card.</p>
    <h3>4 · Play dirty</h3><p>Tap a card to read it. Swipe to see the next one. You may play one each round. Choose a rival on the track or in the list. Confirm with Lock in. Cards are spent even if the condition misses. Clear Run blocks the first eligible attack in seat order.</p>
    <h3>5 · Take the finish</h3><p>Reach 18. Ties in a round go to the greatest distance past the line, then stamina, then a pre-drawn order. The same ranking applies after round 25. Finishers stop playing.</p>
    <p>Each heat pays 8, 5, 3, then 1 point per remaining human by position. Automated horses take places but score nothing. Forecast cards score separately. Most points wins, then correct forecasts, then heat wins, then a shared victory.</p>
    <h3>Explore the table</h3><p>Tap a numbered space to inspect it. A ring marks a possible destination before rival tactics. Tap the stables for horses, the grandstand for results or the stewards for scoring. Hold a building for a close-up. Drag to pan. Pinch to zoom, twist to orbit or slide two fingers vertically to tilt. Long press a runner to inspect it. On desktop, Shift-drag to orbit. View controls and the field list work with a keyboard. Turn on the 2D track in Settings for a lighter view.</p>
    ${btn('close', 'Got it', 'primary')}</div>`,
    'help',
  )
}
const prefs = {
  sound: 'Sound effects',
  haptic: 'Haptic feedback',
  follow: 'Follow my horse',
  reduced: 'Reduce motion',
  light: 'Low graphics',
  flat: '2D track',
}
function options() {
  show(
    'Settings',
    Object.entries(prefs)
      .map(
        ([k, v]) =>
          `<label class="toggle">${v}<input type="checkbox" data-pref="${k}" ${settings[k] ? 'checked' : ''}></label>`,
      )
      .join('') + btn('help', 'How to play'),
    'gear',
  )
}
sheet.onchange = async (e) => {
  const k = e.target.dataset.pref
  if (!k) return
  settings[k] = e.target.checked
  localStorage.raceOptions = JSON.stringify(settings)
  if (k === 'follow' && g?.runners.length) table?.view(settings.follow ? 'follow' : 'reset')
  if (k === 'flat' && !settings.flat) await loadTable()
  table?.view('quality')
  refresh()
}
function copy() {
  const link = location.origin + '/racing/?join=' + g.code
  if (navigator.share) return navigator.share({ title: document.title, url: link }).catch(() => {})
  if (navigator.clipboard)
    navigator.clipboard.writeText(link).then(
      () => toast('Invitation link copied.'),
      () => prompt('Invitation link', link),
    )
  else prompt('Invitation link', link)
}
function room() {
  const host = g.me === g.host
  show(
    'Room ' + g.code,
    `<div class="stack">
    ${g.players
      .map((p, i) =>
        row(
          avatar(p.avatar) +
            `<strong>${esc(p.name)}${i === g.me ? ' · You' : ''}</strong><small>${i === g.host ? 'Host · ' : ''}${presence[i] ? 'Online' : 'Away'}</small>` +
            (host && i !== g.me
              ? btn('pass:' + i, 'Make host', 'small') +
                (g.phase === 'LOBBY' ? btn('remove:' + i, 'Remove', 'small') : '')
              : ''),
        ),
      )
      .join('')}
    ${g.me >= 0 && claimAt ? btn('claim', 'Take over as host') : ''}
    ${host && !['LOBBY', 'MATCH_END'].includes(g.phase) ? btn('pause', g.paused ? 'Resume race' : 'Pause race', 'primary') : ''}
    ${!g.solo ? btn('invite', icon('copy') + ' Share invitation') : ''}
    ${btn('account', 'Game Room friends') + btn('gear', 'Settings') + btn('help', 'How to play') + btn('leave', 'Back to title', 'link')}
    </div>`,
    'room',
  )
}
function lobby() {
  const host = g.host === g.me,
    me = g.players[g.me]
  const ready = (g.players.length > 1 && g.players.every((p, i) => i === g.host || p.ready)) || g.solo
  return `<div class="lobby"><small>Private room</small>
    <div class="code">${g.code} ${tool('copy', 'Share invitation', 'invite')}</div>
    ${g.players.map((p, i) => row(avatar(p.avatar) + `<strong>${esc(p.name)}${i === g.me ? ' · You' : ''}</strong><small>${!presence[i] ? 'Away' : i === g.host ? 'Host' : p.ready ? 'Ready' : 'Waiting'}</small>`)).join('')}
    ${g.players.length < 4 ? '<p>Automated horses fill the field to four runners.</p>' : ''}
    <div class="flex">${[2, 4].map((n) => btn('heats:' + n, n + ' heats', g.heats === n ? 'chosen' : '', !host)).join('')}</div>
    ${host ? btn('start', 'Start match', 'primary', !ready) : me ? btn('ready', me.ready ? 'Cancel ready' : 'Ready', 'primary') : 'Watching as spectator'}
    ${host && !ready ? '<small>' + (g.players.length < 2 ? 'Invite at least one other player.' : 'Waiting for everyone to be ready.') + '</small>' : ''}
    ${!g.solo ? btn('invite', 'Share invitation', 'link') : ''}
    </div>`
}
function order() {
  return [
    ...g.finish,
    ...g.runners
      .map((_, i) => i)
      .filter((i) => !g.finish.includes(i))
      .sort((a, b) => g.runners[b].pos - g.runners[a].pos),
  ]
}
function finishText(i) {
  const k = g.finish.indexOf(i)
  return k >= 0 ? '#' + (k + 1) + ' finished' : g.runners[i].pos + '/18'
}
function standings() {
  const list = order()
    .map((i) => {
      const r = g.runners[i],
        m = g.last.find((m) => m.i === i),
        p = g.players[i]
      return btn(
        'runner:' + i,
        silk(r.id, i) +
          `<span>${horse[r.id].name} · ${esc(p?.name || 'Auto')}<small>${finishText(i)} · ${r.stamina} stamina · ${p ? p.score + ' pts' : 'Automated'}</small>
      ${m ? `<small>${cap(m.pace)}${m.timeout ? ' (timeout)' : ''} ${m.tacticId ? ' · ' + cards[m.tacticId].name : ''}${m.target != null ? ' → #' + (m.target + 1) : ''} · +${m.move} ${m.notes.join(' · ')}</small>` : ''}</span>`,
        'field',
      )
    })
    .join('')
  show(
    'Race order',
    list +
      g.results.map((r, i) => btn('result:' + i, 'Heat ' + (i + 1) + ' results')).join('') +
      btn('close', 'Back to race', 'primary'),
    'standings',
  )
}
function inspectRunner(i) {
  const r = g.runners[i]
  if (!r) return
  show(
    horse[r.id].name,
    `<p>${silk(r.id, i)} ${esc(g.players[i]?.name || 'Automated runner')} · ${finishText(i)}</p>
    <p>Lane ${i + 1} · ${r.stamina} of 5 stamina · ${region(r.id)} bonus ${r.used ? 'used' : 'available'}</p>
    ${legal().includes(i) ? btn('target:' + i, g.phase === 'FORECAST' ? 'Choose for forecast' : 'Target runner', 'primary') : ''}
    ${!settings.flat ? btn('focus:' + i, 'View close up') : ''}${btn('standings', 'All runners')}`,
    'runner',
  )
}
function warning(t) {
  const r = g.runners[g.me]
  if (!r) return ''
  if (['hold_bonus', 'hold_advance'].includes(t.effect) && draft.pace !== 'hold')
    return 'Requires Hold for the bonus.'
  if (t.effect === 'late_advance' && r.pos < 12) return 'No bonus before sector 12.'
  if (t.effect === 'save_1' && draft.pace !== 'surge') return 'Only Surge costs stamina.'
  if (t.effect === 'recover_2' && r.stamina === 5 && draft.pace !== 'surge') return 'Stamina already full.'
  return ''
}
function inspectCard(i, discard) {
  const hand = g.own?.hand || []
  cardIndex = (i + hand.length) % hand.length
  const t = cards[discard || hand[cardIndex]]
  if (!t) return
  const play = !discard && canPlay(),
    noRival = t.type === 'rival' && !rivals().length
  show(
    discard ? 'Played tactic' : 'Your tactics',
    `<div class="paper ${t.type}"><small>${t.type}</small><div class="symbol">${t.symbol}</div><h2>${t.name}</h2><p>${t.description}</p></div>
    ${!discard && hand.length > 1 ? row(btn('prev', '‹', 'arrow') + (cardIndex + 1) + ' / ' + hand.length + btn('nextCard', '›', 'arrow')) : ''}
    ${play ? `<p>${noRival ? 'All rivals have finished.' : warning(t)}</p>${btn('use', draft.card === cardIndex ? 'Put back' : t.type === 'rival' ? 'Select a rival' : 'Choose card', 'primary', noRival)}` : ''}`,
    discard ? 'discard' : 'hand',
  )
}
let swipe
sheet.addEventListener('touchstart', (e) => (swipe = e.touches[0].clientX), { passive: true })
sheet.addEventListener(
  'touchend',
  (e) => {
    const dx = e.changedTouches[0].clientX - swipe
    if (panel === 'hand' && Math.abs(dx) > 48) inspectCard(cardIndex - Math.sign(dx))
  },
  { passive: true },
)
function canPlay() {
  return g.me >= 0 && g.phase === 'ROUND_COMMIT' && !g.own.choice && !g.finish.includes(g.me) && !g.paused
}
function rivals() {
  return g.runners.flatMap((_, i) => (i !== g.me && !g.finish.includes(i) ? [i] : []))
}
function tactic() {
  return cards[g.own?.hand?.[draft.card]]
}
function legal() {
  if (!g?.own || g.paused) return []
  if (g.phase === 'HORSE_SELECTION' && !g.own.pick) return [0, 1]
  if (g.phase === 'FORECAST' && g.own.forecast == null) return g.runners.map((_, i) => i)
  return canPlay() && tactic()?.type === 'rival' ? rivals() : []
}
function previews() {
  if (!canPlay()) return []
  const runner = g.runners[g.me]
  return destinations(board, config, horse[runner.id], runner, tactic()?.effect)
}
function inspectSpace(sector) {
  const zone = regionAt(board, Math.min(sector, board.sectors - 1))
  const runners = g.runners
    .map((r, i) =>
      r.pos === sector
        ? btn('runner:' + i, silk(r.id, i) + horse[r.id].name + ' · ' + finishText(i), 'field')
        : '',
    )
    .join('')
  const moves = previews().filter((m) => m.sector === sector)
  const choices = moves
    .map((m) =>
      btn(
        'route:' + m.pace,
        'Choose ' + cap(m.pace) + ' · +' + m.move + (m.bonus ? ' including ' + m.bonus + ' bonus' : ''),
        'primary',
      ),
    )
    .join('')
  show(
    sector === 0 ? 'Start' : sector === board.sectors ? 'Finish' : 'Sector ' + sector,
    '<p>' +
      zone.name +
      ' · ' +
      zone.start +
      '–' +
      zone.end +
      ' · ' +
      (sector === board.sectors ? 'Finish line' : board.sectors - sector + ' to the line') +
      '</p>' +
      (runners || '<p>No runners here.</p>') +
      (moves.length
        ? choices + '<small>Projected before rival tactics. Confirm with Lock in.</small>'
        : canPlay()
          ? '<p>No available pace reaches this space. Tap a ring on the track to preview a move.</p>'
          : '') +
      btn('close', 'Back to race'),
    'sector',
  )
}
function visit(place) {
  const [title, content] = {
    grandstand: ['Grandstand', btn('standings', 'Race order and results', 'primary')],
    stables: [
      'Stables',
      g.runners
        .map((r, i) =>
          btn(
            'runner:' + i,
            silk(r.id, i) +
              '<span>' +
              horse[r.id].name +
              '<small>' +
              region(r.id) +
              ' bonus ' +
              (r.used ? 'used' : 'available') +
              ' · ' +
              r.stamina +
              ' stamina</small></span>',
            'field',
          ),
        )
        .join(''),
    ],
    stewards: [
      'Stewards’ pavilion',
      '<p>First place earns 8 points, second earns 5, third earns 3 and all other places earn 1. A correct forecast earns 5.</p><p>When horses cross together, distance past the line decides. Stamina breaks a tie, followed by the draw.</p>' +
        btn('help', 'Race rules'),
    ],
  }[place]
  show(title, content + btn('visit:' + place, 'View close up'), 'building')
}
function choose(hit, long = false) {
  if (!g || g.paused) return
  tap()
  if (hit.sector != null) return inspectSpace(hit.sector)
  if (hit.results) return standings()
  if (hit.place) return long ? table.view(hit.place) : visit(hit.place)
  if (hit.pile)
    return show(
      'Tactic deck',
      '<p>Three cards per player, dealt at the start of every heat. Played cards go to the discard pile. The full deck is shuffled before the next deal.</p>',
      'deck',
    )
  if (hit.discard) return inspectCard(0, hit.discard)
  if (hit.card != null) {
    if (
      hit.drop != null &&
      canPlay() &&
      cards[g.own.hand[hit.card]].type === 'rival' &&
      rivals().includes(hit.drop)
    ) {
      draft.card = hit.card
      draft.runner = hit.drop
      render()
      return
    }
    return inspectCard(hit.card)
  }
  if (!long && legal().includes(hit.i)) {
    draft.runner = hit.i
    sheet.close()
    render()
  } else if (g.phase === 'HORSE_SELECTION') table?.view(hit.i)
  else inspectRunner(hit.i)
}
function selection() {
  const id = g.own.candidates[draft.runner]
  return `<h2>Choose your horse</h2><div class="flex">${g.own.candidates
    .map((id, i) =>
      btn(
        'target:' + i,
        `<b class="horse" style="color:${horse[id].color}">♞</b><span>${horse[id].name}<small>${region(id)} +1</small></span>`,
        draft.runner === i ? 'chosen' : '',
      ),
    )
    .join('')}</div>
    ${btn('pick', 'Lock horse', 'primary', !id)}`
}
function targets() {
  return `<div class="choices">${legal()
    .map((i) =>
      btn(
        'target:' + i,
        silk(g.runners[i].id, i) + horse[g.runners[i].id].name,
        draft.runner === i ? 'chosen' : '',
      ),
    )
    .join('')}</div>`
}
function controls() {
  const r = g.runners[g.me],
    t = tactic(),
    rival = t?.type === 'rival'
  return `<div class="personal">${silk(r.id, g.me)} <b>${horse[r.id].name}</b><span class="energy" aria-label="${r.stamina} stamina">${[1, 2, 3, 4, 5].map((n) => `<i class="${n <= r.stamina ? 'lit' : ''}"></i>`).join('')}</span>${btn('tip', 'Forecast', 'small')}</div>
    <div class="hand">${g.own.hand.map((id, i) => btn('card:' + i, `<b>${cards[id].symbol}</b> ${cards[id].name}`, draft.card === i ? 'chosen' : '')).join('')}</div>
    ${rival ? `<small>Target an unfinished rival</small>${targets()}` : ''}
    ${t && warning(t) ? `<small class="warn">${warning(t)} Card still spent.</small>` : ''}
    <div class="paces">${Object.entries(config.pace)
      .map(([key, p]) =>
        btn(
          'pace:' + key,
          `<span>${cap(key)}<small>${p.move} move${p.move > 1 ? 's' : ''} · ${p.stamina_delta > 0 ? '+1' : p.stamina_delta === 0 ? '0' : '−2'}⚡</small></span>`,
          draft.pace === key ? 'chosen' : '',
          r.stamina < p.required,
        ),
      )
      .join('')}</div>
    ${r.stamina < 2 ? '<small>Surge needs 2 stamina.</small>' : ''}
    ${btn('lock', 'Lock in' + (draft.pace ? ' · ' + cap(draft.pace) : ''), 'primary', !draft.pace || (rival && draft.runner == null))}`
}
function summary(index) {
  const result = g.results[index]
  return (
    `<p>${horse[result.order[0]].name} won in a field of ${result.order.length}.</p>` +
    result.rows
      .map((r, i) =>
        row(
          `<span><b>${esc(g.players[i].name)} · #${r.rank}</b><small>${horse[r.pick].name} · Tip ${horse[r.tip].name}</small>
    <small>${r.finish} finish + ${r.forecast} forecast + ${r.bonus} cards</small></span><strong>+${r.finish + r.forecast + r.bonus}</strong>`,
        ),
      )
      .join('')
  )
}
function results() {
  const end = g.phase === 'MATCH_END',
    host = g.me === g.host
  const players = g.players
    .slice()
    .sort((a, b) => b.score - a.score || b.correct - a.correct || b.wins - a.wins)
  return `<h2>${end ? g.winners.map((i) => esc(g.players[i].name)).join(' & ') + (g.winners.length === 1 ? ' wins!' : ' share victory!') : 'Heat ' + g.heat + ' results'}</h2>
    ${players.map((p) => row(avatar(p.avatar) + `<b>${esc(p.name)}</b><small>${p.correct} tips · ${p.wins} wins</small><strong>${p.score} pts</strong>`)).join('')}
    ${btn('result:' + (g.heat - 1), 'Heat breakdown')}
    ${host ? btn(end ? 'rematch' : 'next', end ? 'Rematch' : 'Next heat', 'primary') : '<small>Waiting for the host</small>'}
    ${end ? btn('leave', 'Back to title', 'link') : ''}`
}
function dockContent() {
  const n = g.players.filter((p, i) => p.ready || (g.phase === 'ROUND_COMMIT' && g.finish.includes(i))).length
  if (g.paused)
    return `<h2>Race paused</h2>${g.host === g.me ? btn('pause', 'Resume race', 'primary') : 'Waiting for the host'}`
  if (g.phase === 'LOBBY') return lobby()
  if (['HEAT_SETTLEMENT', 'MATCH_END'].includes(g.phase)) return results()
  if (g.phase === 'ROUND_RESOLVE')
    return `<h2>They’re off!</h2><small>${g.last.map((m) => '#' + (m.i + 1) + ' ' + cap(m.pace) + ' +' + m.move).join(' · ')}</small>`
  if (g.me < 0) return `<h2>Watching the race</h2>${n} of ${g.players.length} ready`
  if (g.phase === 'HORSE_SELECTION' && !g.own.pick) return selection()
  if (g.phase === 'FORECAST' && g.own.forecast == null)
    return `<h2>Who will win?</h2><small>Secret forecast · 5 points for a correct pick</small>${targets()}${btn('forecast', 'Lock forecast', 'primary', draft.runner == null)}`
  if (canPlay()) return controls()
  return `<h2>${g.finish.includes(g.me) ? 'Across the line' : g.own.choice ? cap(g.own.choice.pace) + ' locked' : 'Choice locked'}</h2>
    <small>${n} of ${g.players.length} ready</small>`
}
function flatTrack() {
  const list =
    g.phase === 'HORSE_SELECTION'
      ? g.own?.candidates?.map((id) => ({ id, pos: 0, stamina: 5 })) || []
      : g.runners
  el('flat').innerHTML = list
    .map((r, i) =>
      btn(
        'target:' + i,
        `${silk(r.id, i)}<span>${horse[r.id].name} · ${r.stamina} ⚡<progress max="18" value="${r.pos}"></progress></span><b>${r.pos}/18</b>`,
        'lane ' + (draft.runner === i ? 'chosen' : ''),
      ),
    )
    .join('')
}
function raceCard() {
  if (!g.runners.length || !['ROUND_COMMIT', 'ROUND_RESOLVE'].includes(g.phase) || g.paused) return ''
  const rows = order()
    .map((i) => {
      const r = g.runners[i],
        p = g.players[i]
      return btn(
        'runner:' + i,
        silk(r.id, i) +
          '<span>' +
          horse[r.id].name +
          '</span><small>' +
          finishText(i) +
          '</small><b>' +
          (p ? p.score : '—') +
          '</b>',
        'classRow',
      )
    })
    .join('')
  return '<div class="classList"><small>Race order <span>Pts</span></small>' + rows + '</div>'
}
function render() {
  const lobbyMode = g.phase === 'LOBBY'
  document.body.className =
    (lobbyMode ? 'waiting' : 'playing') + (folded ? ' folded' : '') + (settings.flat ? ' simple' : '')
  const active = document.activeElement?.dataset.do
  el('bar').innerHTML = `${tool('menu', 'Room controls', 'room')}
    <b class="phase">${lobbyMode ? 'Race lobby' : 'Heat ' + g.heat + '/' + g.heats + (g.round ? ' · R' + g.round : '')}</b>
    <b id="time"></b>
    ${
      g.runners.length
        ? btn(
            'standings',
            order()
              .slice(0, 3)
              .map((i) => silk(g.runners[i].id, i))
              .join('') + '<span>Field</span>',
            'leaders',
          )
        : ''
    }
    ${tool('help', 'How to play')}`
  el('tools').innerHTML =
    lobbyMode || settings.flat
      ? ''
      : [
          ['reset', 'Reset view'],
          ['top', 'Overhead'],
          ['angle', 'Table angle'],
          ['orbit', 'Rotate'],
          ['in', 'Zoom in'],
          ['out', 'Zoom out'],
        ]
          .map(([k, l]) => tool(k, l, 'view:' + k))
          .join('') + tool('camera', 'Toggle camera controls')
  const heading =
    g.phase === 'ROUND_COMMIT' && g.last.length
      ? btn(
          'standings',
          'Last round · ' + g.last.map((m) => '#' + (m.i + 1) + ' +' + m.move).join('  '),
          'recap',
        )
      : ''
  dock.innerHTML =
    (lobbyMode ? '' : tool(folded ? 'open' : 'fold', folded ? 'Show controls' : 'Hide controls', 'fold')) +
    (folded ? '' : raceCard() + heading + dockContent())
  if (active && !sheet.open)
    document.querySelector('main [data-do="' + CSS.escape(active) + '"]')?.focus({ preventScroll: true })
  el('flat').hidden = !settings.flat || lobbyMode
  canvas.hidden = settings.flat
  if (settings.flat) flatTrack()
  table?.update(g, {
    runner: draft.runner ?? (g.runners.length && g.me >= 0 ? g.me : null),
    card: draft.card,
    legal: legal(),
    moves: previews(),
    pace: draft.pace,
  })
  tick()
}
function tick() {
  const time = el('time')
  if (!time) return
  const left = Math.max(0, Math.ceil((g.deadline - skew - Date.now()) / 1000))
  time.textContent = g.paused ? 'Paused' : g.phase === 'ROUND_COMMIT' ? left + 's' : ''
  time.classList.toggle('warn', left <= 7)
  const claim = sheet.querySelector('[data-do=claim]')
  if (claim && claimAt) claim.disabled = claimAt > Date.now() + skew
}
setInterval(tick, 250)
function refresh() {
  document.documentElement.classList.toggle('still', settings.reduced)
  canvas.hidden = settings.flat
  if (g) render()
  else {
    el('flat').hidden = true
    home()
  }
}
document.addEventListener('click', (e) => {
  const button = e.target.closest('[data-do]')
  if (!button || button.disabled) return
  tap()
  clickSound()
  const [action, arg] = button.dataset.do.split(':'),
    i = Number(arg)
  switch (action) {
    case 'host':
    case 'join':
    case 'solo':
      return entry(action)
    case 'resume':
      return openRoom({
        type: 'resume_seat',
        code: localStorage.lastRace,
        token: localStorage['race:' + localStorage.lastRace],
      })
    case 'avatar':
      avatarIndex = i
      sheet.querySelectorAll('.avatars button').forEach((b, k) => b.setAttribute('aria-pressed', i === k))
      return
    case 'watch':
      return enter(true)
    case 'close':
      return sheet.close()
    case 'help':
      return help()
    case 'account':
      sheet.close()
      return window.dispatchEvent(new Event('ark-open'))
    case 'sound':
      settings.sound = !settings.sound
      localStorage.raceOptions = JSON.stringify(settings)
      return home()
    case 'gear':
      return options()
    case 'room':
      return room()
    case 'invite':
      return copy()
    case 'leave':
      return leave()
    case 'pass':
    case 'remove':
      if (confirm((action === 'pass' ? 'Pass control to ' : 'Remove ') + g.players[i].name + '?'))
        send(action === 'pass' ? 'transfer' : 'remove', { next: i })
      return
    case 'heats':
      return send('settings', { heats: i })
    case 'start':
      return send('start_match')
    case 'ready':
    case 'pause':
    case 'claim':
    case 'next':
    case 'rematch':
      sheet.close()
      return send(action)
    case 'standings':
      return standings()
    case 'result':
      return show('Heat ' + (i + 1), summary(i) + btn('standings', 'All results'), 'result')
    case 'runner':
      return inspectRunner(i)
    case 'camera':
      el('tools').classList.toggle('expanded')
      return
    case 'view':
      if (arg === 'reset') el('tools').classList.remove('expanded')
      return table?.view(arg)
    case 'focus':
      sheet.close()
      return table?.view(i)
    case 'target':
      return choose({ i })
    case 'pick':
      return send('select_horse', { id: g.own.candidates[draft.runner] })
    case 'forecast':
      return send('commit_forecast', { target: draft.runner })
    case 'fold':
      folded = !folded
      break
    case 'tip':
      return show(
        'Your forecast',
        '<p>' + horse[g.runners[g.own.forecast].id].name + ' to win · private until settlement</p>',
        'tip',
      )
    case 'card':
      return inspectCard(i)
    case 'nextCard':
      return inspectCard(cardIndex + 1)
    case 'prev':
      return inspectCard(cardIndex - 1)
    case 'use':
      draft.card = draft.card === cardIndex ? null : cardIndex
      draft.runner = null
      sheet.close()
      break
    case 'visit':
      sheet.close()
      return table?.view(arg)
    case 'route':
      sheet.close()
      if (!previews().some((m) => m.pace === arg)) return
      folded = false
      draft.pace = arg
      break
    case 'pace':
      draft.pace = arg
      break
    case 'lock':
      return send('commit_round', {
        pace: draft.pace,
        tacticId: tactic()?.id,
        target: tactic()?.type === 'rival' ? draft.runner : null,
      })
  }
  render()
})
async function loadTable() {
  if (table || settings.flat) return
  try {
    const { makeTable } = await import('./table.js')
    table = makeTable(canvas, board, horses, cards, choose, settings)
    if (g) render()
  } catch (error) {
    console.warn('Using 2D track', error.message)
    settings.flat = true
    refresh()
  }
}
canvas.addEventListener('webglcontextlost', () => {
  settings.flat = true
  refresh()
  toast('Graphics interrupted. Using the 2D track.')
})
refresh()
const query = new URLSearchParams(location.search),
  join = query.get('join')?.toUpperCase()
if (join) {
  if (query.has('watch')) openRoom({ type: 'watch', code: join })
  else if (localStorage['race:' + join])
    openRoom({ type: 'resume_seat', code: join, token: localStorage['race:' + join] })
  else entry('join', join)
}
loadTable()
