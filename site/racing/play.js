import {
  bills,
  colours,
  shades,
  line,
  completed,
  closing,
  remaining,
  inFront,
  progress,
  gradeZones,
  oddsGrid,
  doubles,
  fences,
} from './circuit.mjs'
import hasPrint from './print.js'
const billArt = (n, i) =>
  hasPrint
    ? '<span class="bill" style="background-image:url(' +
      new URL('./printed.jpg', import.meta.url).href +
      ');background-position:' +
      ((i % 4) * 100) / 3 +
      '% ' +
      (i < 4 ? 600 / 7 : 100) +
      '%"></span>'
    : ''
import {
  bank,
  awards,
  funds,
  raceAt,
  boost,
  suggested,
  returnFor,
  denominations,
  descriptions,
  money,
  rollMs,
  travelMs,
} from './book.mjs'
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
  ticket: 'M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4zM15 6v2m0 3v2m0 3v2',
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
const silk = (id, i) =>
  `<b class="silk" style="--silk:${g?.circuit ? colours[i] : horse[id].color};color:${g?.circuit && [0, 2, 4].includes(i) ? 'white' : '#102e27'}">${i + 1}</b>`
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
  const dice = hooves && g.cash
  const automated = dice && g.runners[g.turn].bot
  const rollTime = dice && !g.last[0]?.planned ? rollMs(automated) / 1000 : 0
  const impacts = hooves ? [0, 0.083, 0.2, 0.35, 0.433, 0.55, 0.7, 0.783, 0.9, 1.05, 1.133, 1.25] : [0]
  const beats = dice
    ? [
        ...(rollTime ? [rollTime * 0.5, rollTime * 0.89, rollTime] : []),
        ...(g.last[0].move || g.last[0].path?.length > 1
          ? impacts.filter((t) => t < travelMs(automated) / 1000).map((t) => t + rollTime + 0.05)
          : []),
      ]
    : impacts
  for (const offset of beats) {
    const clack = dice && offset <= rollTime
    const src = audio.createBufferSource(),
      filter = audio.createBiquadFilter(),
      vol = audio.createGain(),
      t = audio.currentTime + offset
    src.buffer = b
    filter.type = 'lowpass'
    filter.frequency.value = clack ? 4200 : hooves ? 480 + Math.random() * 270 : 1950
    vol.gain.setValueAtTime(clack ? 0.18 : hooves ? 0.45 : 0.17, t)
    vol.gain.exponentialRampToValueAtTime(0.001, t + (clack ? 0.033 : 0.08))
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
  if (!sheet.open && panel === 'tour') {
    localStorage.raceTour = '1'
    panel = ''
    if (deferredJoin) {
      deferredJoin = false
      entry('join', join)
    }
    return
  }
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
    ${join ? '' : '<label>Game mode<select id="mode"><option value="meeting">Dice &amp; betting · £20,000 play money</option><option value="pace">Pace &amp; points</option></select></label>'}
    <p>${join ? 'Join as a player or watch from the stands.' : type === 'solo' ? 'Try two heats against automated runners. Practice stays out of your match history.' : 'Share a private code with up to five friends. Choose the length in the lobby.'}</p>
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
    mode: el('mode')?.value,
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
      if (
        (g.phase === 'ROUND_ROUTE' && before?.phase === 'ROUND_COMMIT') ||
        (g.phase === 'ROUND_RESOLVE' && ['ROUND_COMMIT', 'ROUND_ROUTE'].includes(before?.phase))
      )
        clickSound(true)
      draft = {}
      actionKey = key
      // Leave the table clear while watching other runners, then restore the player's actions.
      if (!g.cash || !g.phase.startsWith('ROUND_') || (g.me === g.turn && g.phase !== 'ROUND_RESOLVE'))
        folded = false
      const inRace = g.cash && g.phase.startsWith('ROUND_') && before?.heat === g.heat
      const reading = inRace && ['room', 'ledger', 'standings', 'result', 'discard'].includes(panel)
      if (!reading && !['help', 'gear', 'tour'].includes(panel)) sheet.close()
    }
    render()
    if (sheet.open) {
      const y = sheet.scrollTop
      if (panel === 'room') room()
      if (panel === 'standings') standings()
      if (panel === 'ledger') ledger()
      sheet.scrollTop = y
    }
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
let lesson = 0,
  sampleStake = 2000,
  practiceRoll = false,
  practiceBlock = false
function tour(step = 0) {
  lesson = step
  if (step === 0) {
    sampleStake = 2000
    practiceRoll = false
    practiceBlock = false
  }
  const pages = [
    [
      'Plan your stable',
      `Start with £20,000 in play money. The biggest bank wins. Before race one, pair one grade with each race. Grade 1 is strongest. ${!g || g.circuit ? 'Pass the red line twice. Each bend costs one step per lane number.' : 'Save it for a big prize.'}`,
      '<div class="lessonArt"><div class="miniRace">♞ <b>Grand Trophy</b><strong>£100,000</strong></div><div class="miniRace">Grade 1 <span>Favourite stretch</span> +3</div></div>',
    ],
    [
      'Try a win bet',
      'Tap a sample note. Back any one horse or pass. Everyone can see the stake. Only you see the pick until the race ends. These practice taps spend nothing.',
      '<div class="slip"><b>♞ &nbsp; Orchard Drift · 5/1</b><div class="notes">' +
        [1000, 2000, 5000]
          .map((n) => btn('sample:' + n, money(n), sampleStake === n ? 'chosen' : ''))
          .join('') +
        '</div><small>Win return ' +
        money(returnFor(sampleStake, 5)) +
        ' including your stake</small></div>',
    ],
    [
      'Take a turn',
      g && !g.lanes
        ? 'The lowest lane starts. Play a tactic if you like, then roll. First across space 18 wins.'
        : practiceBlock
          ? 'Three steps forward and one out put you in front of the blue horse. It must change lanes or stop if trapped. In a race, pick a marker and confirm with Move.'
          : 'The lowest lane starts. Moving out costs one step. A natural 6 allows one step in. Try rolling, then block the blue horse.',
      '<div class="lessonArt"><div class="practiceLane"><b class="' +
        (practiceBlock ? 'cutAcross' : practiceRoll ? 'gallop' : '') +
        '">♞</b></div>' +
        (g && !g.lanes ? '' : '<div class="practiceLane rivalLane"><b>♞</b></div>') +
        (practiceRoll && (!g || g.lanes) && !practiceBlock
          ? btn('sampleBlock', 'Rolled 4 · Try blocking', 'demoDie')
          : btn('sampleRoll', practiceRoll ? 'Reset example' : '⚄  Try the die', 'demoDie')) +
        '</div>',
    ],
    [
      'Collect your winnings',
      'Your horse can win prize money even if you backed a rival. Only bets on the winner pay. A losing slip costs its stake. Tap the odds board to check the book.',
      '<div class="slip"><b>Example · Your 5/1 pick wins</b>' +
        row('Stake returned<strong>' + money(sampleStake) + '</strong>') +
        row('Profit<strong>' + money(sampleStake * 5) + '</strong>') +
        row('Total returned<strong>' + money(sampleStake * 6) + '</strong>') +
        '</div>',
    ],
  ]
  const [title, copy, art] = pages[step]
  show(
    'How to play',
    `<div class="lesson"><small>Dice &amp; betting · ${step + 1} of 4</small>
 <div class="steps">${pages.map((_, i) => '<i class="' + (i <= step ? 'lit' : '') + '"></i>').join('')}</div>
 <h2>${title}</h2>${art}<p>${copy}</p>
 <div class="flex">${btn('endTour', 'Skip', 'link')}${step ? btn('tour:' + (step - 1), 'Back') : ''}${step === 3 ? btn('endTour', 'Done', 'primary') : btn('tour:' + (step + 1), 'Next', 'primary')}</div></div>`,
    'tour',
  )
}
function zoneList() {
  return Object.entries(doubles)
    .map(([k, z]) => row('<b>' + k + ' · ' + z.name + '</b>Grades ' + z.grades.join(', ')))
    .join('')
}
function meetingHelp() {
  show(
    'Dice & betting',
    `<div class="rules">${btn('tour:0', 'Replay walkthrough', 'primary')}
 <h3>Plan before the draw</h3><p>Start with £20,000 in play money. Each player races one horse. Practice adds five automated rivals. Choose a unique grade per race in your private stable plan, then lock it with your first horse. ${g && !g.circuit ? 'Grades 1–2 earn +3, 3–4 earn +2 and 5–6 earn +1 in their preferred stretch.' : 'Your grade determines which marked spaces double a roll.'}</p>
 <h3>Read the book</h3><p>Each race draws new lanes. The runner number identifies the silk. A lower grade number and an inside lane give shorter odds. Bet any whole amount up to your bank on one winner, or pass. Stakes are public, picks are secret. At 5/1 a winning £2,000 returns £12,000 including your stake.</p>
 ${!g || g.circuit ? '<h3>Pass the red line twice</h3><p>Race along the opening straight, then complete one full lap. The second crossing wins. Each bend has one space in lane 1 through six in lane 6. Changing lanes on a bend requires a shared edge.</p><h3>Double up</h3><p>Land on a matching mark to add the die once. Early Pace (EP) applies on the opening straight only. Quicken Up (QU) and Finish Well (FW) are on the far side. A six still allows just one inward step.</p>' + zoneList() : '<h3>Race to 18</h3>'}<p>Lowest lane starts, then turns follow the numbered silks. You have 30 seconds. Tap a card to inspect it and choose a rival if needed. Tap the die to roll. Timeouts roll without a card. Hedges are automatic.</p>
 ${!g || g.lanes ? '<h3>Change lanes and block</h3><p>Lane 1 is inside. Each step moves forward or one lane out. A natural 6 also allows one step in. No diagonal moves, immediate reversals or passing through horses. Finish directly ahead of a rival to block their next step. They must detour or stop if boxed in.</p><p>Tap a marked space or a lane button to preview the path. Confirm with Move. Forced moves happen automatically. After 30 seconds the server chooses the route with the most forward progress. Crossing the line clears the lane. Changing lanes never changes the odds.</p>' : ''}
 <h3>Settle up</h3><p>Two runners pay first place. Three or four pay the first two. Five or six pay the first three. The biggest bank wins, then most winning bets, then race wins. Identical records share victory.</p>
 <p>${g && !g.circuit ? 'House values apply to the prize cards, grade bonuses and odds.' : 'Use the Bookie’s Board for the printed odds and notes. Prize cards and tactics use house rules.'}</p>
 ${btn('close', 'Got it', 'primary')}</div>`,
    'help',
  )
}
function gradePlan() {
  return g.own.plan ?? draft.plan ?? suggested(g)
}
function stablePlan() {
  const grades = gradePlan(),
    locked = !!g.own.plan
  show(
    'Your stable',
    `<p>${locked ? 'Your entries are locked.' : 'The suggested plan puts your best grades in the richest races. G means grade. Choose a grade to swap entries. Lock your first horse to confirm.'}</p>
 ${g.programme
   .map((_, i) =>
     row(`<span><b>${i + 1} · ${raceAt(g, i).name}</b><small>${awards(g, i).map(money).join(' / ')}</small></span>
 <select data-heat="${i}" aria-label="Grade for race ${i + 1}" ${locked ? 'disabled' : ''}>${[1, 2, 3, 4, 5, 6].map((n) => '<option value="' + n + '" ' + (n === grades[i] ? 'selected' : '') + '>G' + n + (g.circuit ? ' · ' + gradeZones(n) : ' · +' + boost(n)) + '</option>').join('')}</select>`),
   )
   .join('')}
 <small>Use each grade at most once. Grade 1 is strongest. ${g.circuit ? 'Marked zones double a roll for the listed grade.' : 'The bonus applies in your horse’s favourite stretch.'} Prizes use house values.</small>${btn('close', 'Back to horses', 'primary')}`,
    'stable',
  )
}
sheet.addEventListener('change', (e) => {
  if (e.target.dataset.heat == null) return
  const i = Number(e.target.dataset.heat),
    value = Number(e.target.value),
    plan = [...gradePlan()],
    j = plan.indexOf(value)
  if (j >= 0) plan[j] = plan[i]
  plan[i] = value
  draft.plan = plan
  render()
  stablePlan()
})
function stakesList() {
  return g.meeting
    ? '<h3>Public stakes</h3>' +
        g.players
          .map((p, i) =>
            row(
              silk(g.runners[i].id, i) +
                '<b>' +
                esc(p.name) +
                '</b><strong>' +
                (p.stake === undefined ? 'Deciding' : p.stake ? money(p.stake) : 'Pass') +
                '</strong>',
            ),
          )
          .join('')
    : ''
}
function customStake() {
  show(
    'Set your stake',
    `<label>Whole pounds · up to ${available()}<input type="text" inputmode="numeric" id="customStake" maxlength="14" value="${draft.stake || ''}"></label><small id="stakeError" role="alert"></small>${btn('setStake', 'Review slip', 'primary')}`,
    'custom',
  )
}
function cashHelp() {
  if (!g || g.meeting) return meetingHelp()

  show(
    'Dice & betting · House rules',
    `<div class="rules">
  <h3>Build your bank</h3><p>Start with ${money(bank)} in play money. The richest player after the last heat wins. Ties go to more winning bets, then more race wins, then a shared victory. No real money is involved.</p>
  <h3>Back a horse</h3><p>Choose any runner, including an opponent or an automated horse. Select an affordable note or pass. Odds are fixed by the order of the first turn. The first two pay 4/1, the middle pair 5/1 and the last two 6/1. A £50 winner at 4/1 returns £250 including your stake. Slips stay private until settlement.</p>
  <h3>Race clockwise</h3><p>The first lane to roll rotates each heat. On your turn, optionally play one tactic, then tap the red die. Advance the roll plus any modifiers. Each horse gains one space the first time it starts a turn in its preferred stretch. Hedges are automatic. Unused cards expire each heat. A 30-second timeout rolls without a card.</p>
  <h3>Collect</h3><p>The first three across space 18 earn £300, £150 and £75. Automated horses can take a place. Bets on them pay as usual. Winnings, prizes and lost stakes are settled together. You can still race without money.</p>${btn('close', 'Got it', 'primary')}</div>`,
    'help',
  )
}
function balance(i) {
  const p = g.players[i]
  if (!p) return 'Automated'
  return g.cash ? money(p.score) : p.score + ' pts'
}
const runnerName = (i) => horse[g.runners[i].id].name
function reserved() {
  return g.phase === 'FORECAST' || g.phase.startsWith('ROUND_') ? g.own?.bet?.stake || 0 : 0
}
function available() {
  return money(g.players[g.me].score - reserved())
}
function ticket() {
  if (g.results.length === g.heat && g.heat) return 'Heat settled'
  const slip = g.own?.bet
  return slip
    ? `<b>${money(slip.stake)} on ${runnerName(slip.runner)}</b><small>${g.runners[slip.runner].odds}/1 · Returns ${money(returnFor(slip.stake, g.runners[slip.runner].odds))} if first</small>`
    : slip === null
      ? 'No bet this heat'
      : 'No bet placed yet'
}
function printedBook() {
  return (
    '<details><summary>Odds table · lane by grade</summary><table class="priceGrid"><tr><th>Lane</th>' +
    [1, 2, 3, 4, 5, 6].map((n) => '<th>G' + n + '</th>').join('') +
    '</tr>' +
    oddsGrid
      .map(
        (row, i) =>
          '<tr><th>' +
          (i + 1) +
          '</th>' +
          row.map((n) => '<td>' + (n === 1 ? 'EVS' : n + '/1') + '</td>').join('') +
          '</tr>',
      )
      .join('') +
    '</table></details><details><summary>Play money · eight denominations</summary><div class="banknotes">' +
    bills.map((n, i) => btn('bill:' + i, billArt(n, i) + money(n))).join('') +
    '</div></details>'
  )
}
function inspectBill(i) {
  const n = bills[i]
  const can =
    g.own &&
    g.phase === 'FORECAST' &&
    g.own.bet === undefined &&
    draft.runner != null &&
    g.players[g.me].score >= n
  show(
    money(n),
    '<div class="noteZoom">' +
      billArt(n, i) +
      '</div><p>Play money · ' +
      (g.own ? available() + ' available' : 'Bookmaker') +
      '</p>' +
      (can ? btn('useNote:' + i, 'Select this stake', 'primary') : '') +
      btn('ledger', 'Back to bookmaker'),
    'money',
  )
}
function ledger() {
  show(
    'Bookmaker',
    `<div class="slip">
  ${g.own ? `<b>${available()} available</b>${reserved() ? '<small>' + money(reserved()) + ' reserved · Bank ' + balance(g.me) + '</small>' : ''}<p>${ticket()}</p>` : ''}
  ${g.runners.map((r, i) => row(silk(r.id, i) + '<b>' + runnerName(i) + (g.meeting ? '<small>Grade ' + r.grade + ' · Draw ' + (r.draw ?? r.lane) + '</small>' : '') + '</b><strong>' + r.odds + '/1</strong>')).join('')}
  ${stakesList()}</div><p>${g.meeting ? raceAt(g).name : 'Prize money'} · ${awards(g).map(money).join(' / ')}</p>
  ${g.circuit ? printedBook() : ''}${btn('standings', 'Race order & accounts')}${btn('close', 'Back to race', 'primary')}`,
    'ledger',
  )
}
function betting() {
  const i = draft.runner
  const account = g.players[g.me].score
  const runner = g.runners[i]
  const header = `<div class="personal"><b>${runner ? 'Your stake' : 'Pick a winner'}</b>${btn('ledger', money(account), 'small bank')}${btn('skipBet', 'Pass', 'small')}</div>`
  if (!runner)
    return (
      header +
      `<small>${g.meeting ? raceAt(g).name + ' · ' + awards(g).map(money).join(' / ') : 'Private slip · Pick any winner or pass'}</small>
    <div class="choices book">${g.runners.map((r, k) => btn('target:' + k, silk(r.id, k) + '<span>' + runnerName(k) + (g.meeting ? '<small>G' + r.grade + ' · Lane ' + r.lane + '</small>' : '') + '</span><b>' + r.odds + '/1</b>')).join('')}</div>
    ${g.meeting ? btn('ledger', 'View stakes · Your pick stays secret', 'recap') : ''}`
    )
  const stake = draft.stake || 0
  return (
    header +
    `<div class="slip">
    ${row(silk(runner.id, i) + '<b>' + runnerName(i) + ' · ' + runner.odds + '/1</b>' + btn('changeBet', 'Change', 'small'))}
    <div class="notes">${denominations(g)
      .map((n) =>
        btn(
          'stake:' + n,
          (g.circuit && bills.includes(n) ? billArt(n, bills.indexOf(n)) : '') +
            (g.meeting ? '£' + n / 1000 + 'k' : money(n)),
          stake === n ? 'chosen' : '',
          n > account,
        ),
      )
      .join('')}</div>
    ${g.meeting ? btn('custom', 'Other amount', 'small') : ''} ${g.circuit ? btn('ledger', 'View notes', 'small') : ''}
    <small>${stake ? 'Returns ' + money(returnFor(stake, runner.odds)) + ' including stake · Risk ' + money(stake) : 'Choose a stake in play money'}</small>
    </div>${btn('bet', stake ? 'Place ' + money(stake) + ' bet' : 'Place bet', 'primary', !stake)}`
  )
}
function moveLabel(m) {
  return m.die
    ? 'Rolled ' +
        m.die +
        (m.timeout ? ' · Auto' : '') +
        (m.path ? ' · Forward ' : ' · Moved ') +
        m.move +
        (m.notes.length ? ' · ' + m.notes.join(' · ') : '')
    : cap(m.pace)
}
function rollDice() {
  if (!canPlay()) return toast('Wait for your turn to roll.')
  const rival = tactic()?.type === 'rival'
  if (rival && draft.runner == null) return toast('Choose a rival first.')
  send('roll', { tacticId: tactic()?.id, target: rival ? draft.runner : null })
}
function chooseRoute(index) {
  if (!g.own?.routes?.[index] || g.paused) return
  draft.route = index
  folded = false
  sheet.close()
  render()
}
function blockerAhead(r) {
  if (g.circuit) return inFront(g.runners, g.runners.indexOf(r))
  return g.lanes
    ? g.runners.findIndex((x) => x.pos === r.pos + 1 && x.pos < board.sectors && x.lane === r.lane)
    : -1
}
const crosses = (r) => (g.circuit ? completed(r) : r.pos === board.sectors)
const destination = (r) => (crosses(r) ? 'Finish' : g.circuit ? remaining(r) + ' left' : 'Space ' + r.pos)
function laneControls(m, header, stub) {
  const routes = g.own?.routes
  if (!routes) return header + '<small>Rolled ' + m.die + ' · Choosing a route</small>' + stub
  const selected = draft.route ?? 0
  const end = routes[selected]
  const start = g.runners[g.turn]
  const ahead = blockerAhead(start)
  const guide =
    (routes.length > 4 ? routes.length + ' routes · ' : '') +
    (m.die === 6 ? 'One inward step allowed' : 'Inward step needs a 6')
  const desc = []
  for (let j = 1; j < end.path.length; j++) {
    const delta = end.path[j].lane - end.path[j - 1].lane
    const dir = delta === 0 ? 'forward' : delta === 1 ? 'out' : 'in'
    if (desc.at(-1)?.dir === dir) desc.at(-1).count++
    else desc.push({ dir, count: 1 })
  }
  const summary =
    (end.bonus ? end.bonus + ' ×2 · ' : '') + desc.map((part) => part.count + ' ' + part.dir).join(' · ')
  const effect = end.stuck
    ? 'Boxed in after ' + (end.path.length - 1) + ' steps'
    : crosses(end)
      ? 'Finish'
      : end.blocks >= 0
        ? 'Blocks #' + (end.blocks + 1)
        : ''
  return `<div class="routeHead"><b class="pip">${'⚀⚁⚂⚃⚄⚅'[m.die - 1]}</b><b>${m.steps} ${m.steps === 1 ? 'step' : 'steps'} · Lane ${start.lane}</b>${btn('ledger', 'Slip', 'small')}</div>
  <small>${ahead >= 0 ? '#' + (ahead + 1) + ' ahead · ' : ''}${guide}${m.notes.length ? ' · ' + m.notes.join(' · ') : ''}</small>
  <div class="destinations" aria-label="Choose a destination">${routes
    .map((r, i) =>
      btn(
        'lane:' + i,
        '<b>Lane ' +
          r.lane +
          '</b><small>' +
          destination(r) +
          '</small>' +
          (r.blocks >= 0
            ? '<em>Block #' + (r.blocks + 1) + '</em>'
            : r.bonus
              ? '<em>' + r.bonus + ' ×2</em>'
              : ''),
        i === selected ? 'chosen' : '',
      ),
    )
    .join('')}</div>
  <small class="pathText">${summary}${effect ? ' · <b>' + effect + '</b>' : ''}</small>
  ${btn('move', 'Move to lane ' + end.lane + ' · ' + destination(end), 'primary')}`
}
function diceControls() {
  const i = g.turn,
    r = g.runners[i],
    t = tactic(),
    rival = t?.type === 'rival'
  const me = g.me === i
  const tickets = btn('ledger', g.own ? available() + ' left' : 'Odds', 'small bank')
  const header = `<div class="personal">${silk(r.id, i)}<b>${me ? 'Your turn' : runnerName(i)}</b>${tickets}</div>`
  const m = g.last[0]
  const slip = g.own?.bet
  const recap = slip
    ? money(slip.stake) +
      ' on #' +
      (slip.runner + 1) +
      ' · ' +
      money(returnFor(slip.stake, g.runners[slip.runner].odds)) +
      ' if first'
    : g.own
      ? 'No bet · ' + available() + ' available'
      : 'Odds & prizes'
  const stub = btn('ledger', icon('ticket') + recap, 'recap')
  if (g.phase === 'ROUND_ROUTE') return laneControls(m, header, stub)
  if (g.phase === 'ROUND_RESOLVE')
    return `<div class="rolled">${silk(r.id, i)} <b>${runnerName(i)}</b> <b class="pip">${'⚀⚁⚂⚃⚄⚅'[m.die - 1]}</b></div><small>${moveLabel(m)}</small>${stub}`
  if (!me)
    return (
      header +
      '<small>' +
      esc(g.players[i]?.name || 'Automated runner') +
      ' to roll · ' +
      finishText(i) +
      '</small>' +
      stub
    )
  const blocker = blockerAhead(r)
  const risk = [
    g.circuit && !closing(r) ? gradeZones(r.grade) + ' ×2' : '',
    blocker >= 0 ? 'Blocked by #' + (blocker + 1) : '',
    r.slow ? '−' + r.slow + ' next roll' : '',
    r.traffic ? '−' + 2 * r.traffic + ' on 4+' : '',
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    header +
    `<small>${runnerName(i)} · ${finishText(i)}${risk ? ' · ' + risk : ''}</small>
    <div class="hand">${g.own.hand.map((id, j) => btn('card:' + j, '<b>' + cards[id].symbol + '</b> ' + cards[id].name, draft.card === j ? 'chosen' : '')).join('')}</div>
    ${rival ? '<small>Choose a rival</small>' + targets() : ''}
    ${t && warning(t) ? '<small class="warn">' + warning(t) + '</small>' : ''}
    ${btn('roll', '<span class="pip">⚄</span> Roll die' + (t ? ' · ' + t.name : ''), 'primary', rival && draft.runner == null)}${stub}`
  )
}
function accounts(result) {
  return (
    '<p>' +
    (g.meeting ? raceAt(g, g.results.indexOf(result)).name + ' · ' : '') +
    horse[result.order[0]].name +
    ' won · Play money</p>' +
    result.rows
      .map(
        (r, i) =>
          `<div class="slip">${row('<b>' + esc(g.players[i].name) + ' · #' + r.rank + '</b><strong>' + money(r.total) + '</strong>')}
   <small>${horse[r.pick].name} · Prize ${money(r.prize)}</small>
   <small>${r.tip ? money(r.stake) + ' on ' + horse[r.tip].name + ' at ' + r.odds + '/1 · ' + (r.returned ? 'Returned ' + money(r.returned) : 'Lost') : 'No bet'}</small>
   <small>${money(r.opening)} − ${money(r.stake)} + ${money(r.returned)} + ${money(r.prize)} = ${money(r.total)}</small></div>`,
      )
      .join('')
  )
}

function help() {
  if (!g || g.cash) return cashHelp()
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
  return `<div class="lobby"><small>Private room · ${g.cash ? 'Dice & betting' : 'Pace & points'}</small>
    <div class="code">${g.code} ${tool('copy', 'Share invitation', 'invite')}</div>
    ${g.players.map((p, i) => row(avatar(p.avatar) + `<strong>${esc(p.name)}${i === g.me ? ' · You' : ''}</strong><small>${!presence[i] ? 'Away' : i === g.host ? 'Host' : p.ready ? 'Ready' : 'Waiting'}</small>`)).join('')}
    ${g.meeting ? '<p>One horse per player · ' + money(funds(g)) + ' each</p>' : g.cash ? '<p>Six runners · £1,000 each in play money</p>' : g.players.length < 4 ? '<p>Automated horses fill the field to four runners.</p>' : ''}
    <div class="flex">${(g.cash ? [2, 4, 6] : [2, 4]).map((n) => btn('heats:' + n, n + ' heats', g.heats === n ? 'chosen' : '', !host)).join('')}</div>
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
      .sort((a, b) =>
        g.circuit ? progress(g.runners[b]) - progress(g.runners[a]) : g.runners[b].pos - g.runners[a].pos,
      ),
  ]
}
function finishText(i) {
  const k = g.finish.indexOf(i)
  if (g.circuit && k < 0) {
    const r = g.runners[i]
    return (
      'L' +
      r.lane +
      ' · ' +
      (closing(r) ? 'Home' : progress(r) < 11 ? 'Opening' : 'Circuit') +
      ' · ' +
      remaining(r) +
      ' left'
    )
  }
  return k >= 0
    ? '#' + (k + 1) + ' finished'
    : (g.lanes ? 'L' + g.runners[i].lane + ' · ' : '') + g.runners[i].pos + '/18'
}
function standings() {
  const list = order()
    .map((i) => {
      const r = g.runners[i],
        m = g.phase === 'ROUND_ROUTE' && g.turn === i ? null : (r.lastRoll ?? g.last.find((m) => m.i === i)),
        p = g.players[i]
      return btn(
        'runner:' + i,
        silk(r.id, i) +
          `<span>${horse[r.id].name} · ${esc(p?.name || 'Auto')}<small>${finishText(i)} · ${g.cash ? r.odds + '/1' : r.stamina + ' stamina'} · ${balance(i)}</small>
      ${m?.die ? '<small>' + moveLabel(m) + '</small>' : m ? `<small>${cap(m.pace)}${m.timeout ? ' (timeout)' : ''} ${m.tacticId ? ' · ' + cards[m.tacticId].name : ''}${m.target != null ? ' → #' + (m.target + 1) : ''} · +${m.move} ${m.notes.join(' · ')}</small>` : ''}</span>`,
        'field',
      )
    })
    .join('')
  show(
    'Race order',
    (g.cash && g.runners.length ? btn('ledger', 'Bookmaker & slip') : '') +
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
    ${g.circuit ? '<p>' + shades[i] + ' · Draw ' + r.draw + ' · Grade ' + r.grade + ' · ' + r.odds + '/1</p><p>Doubles on ' + gradeZones(r.grade) + '</p>' : `<p>Lane ${r.lane ?? i + 1}${g.meeting ? ' · Grade ' + r.grade + ' · +' + boost(r.grade) : ''} · ${g.cash ? r.odds + '/1' : r.stamina + ' of 5 stamina'} · ${region(r.id)} bonus ${r.used ? 'used' : 'available'}</p>`}
    ${blockerAhead(r) >= 0 ? '<p>Blocked by #' + (blockerAhead(r) + 1) + '. Move around them or stop if boxed in.</p>' : ''}
    ${legal().includes(i) ? btn('target:' + i, g.phase === 'FORECAST' ? (g.cash ? 'Back this horse' : 'Choose for forecast') : 'Target runner', 'primary') : ''}
    ${!settings.flat ? btn('focus:' + i, 'View close up') : ''}${btn('standings', 'All runners')}`,
    'runner',
  )
}
function warning(t) {
  const r = g.runners[g.me]
  if (!r) return ''
  if (g.circuit) return t.effect === 'late_advance' && !closing(r) ? 'No bonus until the home straight.' : ''
  if (g.cash) return t.effect === 'late_advance' && r.pos < 12 ? 'No bonus before sector 12.' : ''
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
    `<div class="paper ${t.type}"><small>${t.type}</small><div class="symbol">${t.symbol}</div><h2>${t.name}</h2><p>${g.circuit && t.effect === 'late_advance' ? 'Add two steps if you start on the home straight.' : g.cash ? descriptions[t.id] : t.description}</p></div>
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
  return (
    (!g.cash || g.turn === g.me) &&
    g.me >= 0 &&
    g.phase === 'ROUND_COMMIT' &&
    !g.own.choice &&
    !g.finish.includes(g.me) &&
    !g.paused
  )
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
  if (g.phase === 'FORECAST' && (g.cash ? g.own.bet === undefined : g.own.forecast == null))
    return g.runners.map((_, i) => i)
  return canPlay() && tactic()?.type === 'rival' ? rivals() : []
}
function previews() {
  if (g.cash || !canPlay()) return []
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
  const laneButtons = (g.own?.routes ?? [])
    .map((r, i) => (r.pos === sector ? btn('lane:' + i, 'Preview lane ' + r.lane) : ''))
    .join('')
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
      laneButtons +
      (moves.length
        ? choices + '<small>Projected before rival tactics. Confirm with Lock in.</small>'
        : !g.cash && canPlay()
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
              (g.cash ? r.odds + '/1' : r.stamina) +
              (g.cash ? ' odds</small></span>' : ' stamina</small></span>'),
            'field',
          ),
        )
        .join(''),
    ],
    stewards: [
      'Stewards’ pavilion',
      g.cash
        ? '<p>Prizes in finish order · ' +
          awards(g).map(money).join(' / ') +
          '</p>' +
          btn('ledger', 'Bookmaker') +
          btn('help', 'Race rules')
        : '<p>First place earns 8 points, second earns 5, third earns 3 and all other places earn 1. A correct forecast earns 5.</p><p>When horses cross together, distance past the line decides. Stamina breaks a tie, followed by the draw.</p>' +
          btn('help', 'Race rules'),
    ],
  }[place]
  show(title, content + btn('visit:' + place, 'View close up'), 'building')
}
function choose(hit, long = false) {
  if (!g || g.paused) return
  tap()
  if (hit.route != null) return chooseRoute(hit.route)
  if (hit.sector != null) return inspectSpace(hit.sector)
  if (hit.fence)
    return show(
      hit.fence,
      '<p>Horses jump the hedge automatically.' +
        (hit.fence === fences.get(14) ? ' The blue water lies just beyond the hedge.' : '') +
        '</p>' +
        btn('help', 'Course rules'),
      'fence',
    )
  if (hit.ledger) return ledger()
  if (hit.die && g.own?.routes && !long) return toast('Choose a highlighted space and confirm your move.')
  if (hit.die) return long || g.phase === 'FORECAST' ? cashHelp() : rollDice()
  if (hit.money) {
    if (g.circuit && (long || g.phase !== 'FORECAST' || draft.runner == null))
      return inspectBill(bills.indexOf(hit.money))
    if (g.phase === 'FORECAST' && g.own && g.own.bet === undefined && draft.runner != null) {
      if (hit.money > g.players[g.me].score) return toast('Not enough play money.')
      draft.stake = hit.money
      render()
      return
    }
    return ledger()
  }
  if (hit.results) return standings()
  if (hit.place) return long ? table.view(hit.place) : visit(hit.place)
  if (hit.pile)
    return show(
      g.circuit ? 'Really Nasty Cards' : 'Tactic deck',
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
  const grade = g.meeting ? gradePlan()[g.heat - 1] : null
  return `<h2>Choose your horse</h2>${grade ? btn('stable', raceAt(g).name + ' · ' + money(awards(g)[0]) + ' to win<br>Grade ' + grade + ' · ' + (g.heat === 1 ? 'Edit stable plan' : 'View stable plan'), 'racePlan') : ''}<div class="flex">${g.own.candidates
    .map((id, i) =>
      btn(
        'target:' + i,
        `<b class="horse" style="color:${g.circuit ? colours[g.me] : horse[id].color}">♞</b><span>${horse[id].name}<small>${g.circuit ? 'Doubles on ' + gradeZones(grade) : region(id) + ' +' + boost(grade)}</small></span>`,
        draft.runner === i ? 'chosen' : '',
      ),
    )
    .join('')}</div>
    ${btn('pick', g.meeting && g.heat === 1 ? 'Lock horse & plan' : 'Lock horse', 'primary', !id)}`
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
  if (g.cash) return accounts(result)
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
    ${players.map((p) => row(avatar(p.avatar) + `<b>${esc(p.name)}</b><small>${p.correct} ${g.cash ? 'bets won' : 'tips'} · ${p.wins} ${p.wins === 1 ? 'win' : 'wins'}</small><strong>${g.cash ? money(p.score) : p.score + ' pts'}</strong>`)).join('')}
    ${g.cash ? accounts(g.results[g.heat - 1]) : btn('result:' + (g.heat - 1), 'Heat breakdown')}
    ${host ? btn(end ? 'rematch' : 'next', end ? 'Rematch' : 'Next heat', 'primary') : '<small>Waiting for the host</small>'}
    ${end ? btn('leave', 'Back to title', 'link') : ''}`
}
function dockContent() {
  const n = g.players.filter((p, i) => p.ready || (g.phase === 'ROUND_COMMIT' && g.finish.includes(i))).length
  if (g.paused)
    return `<h2>Race paused</h2>${g.host === g.me ? btn('pause', 'Resume race', 'primary') : 'Waiting for the host'}`
  if (g.phase === 'LOBBY') return lobby()
  if (['HEAT_SETTLEMENT', 'MATCH_END'].includes(g.phase)) return results()
  if (g.cash && ['ROUND_COMMIT', 'ROUND_ROUTE', 'ROUND_RESOLVE'].includes(g.phase)) return diceControls()
  if (g.cash && g.phase === 'FORECAST') {
    if (g.own?.bet === undefined && g.own) return betting()
    return (
      '<h2>Betting open</h2>' +
      (g.own ? ticket() : '') +
      '<small>' +
      n +
      ' of ' +
      g.players.length +
      ' slips sealed</small>' +
      btn('ledger', 'Bookmaker')
    )
  }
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
        `${silk(r.id, i)}<span>${horse[r.id].name} · ${g.cash ? (r.odds ? r.odds + '/1' : '') : r.stamina + ' ⚡'}<progress max="${g.circuit && r.lane ? line(r.lane) : 18}" value="${r.pos}"></progress></span><b>${g.lanes && r.lane ? 'L' + r.lane + ' · ' : ''}${r.pos}/${g.circuit && r.lane ? line(r.lane) : 18}</b>`,
        'lane ' + (draft.runner === i ? 'chosen' : ''),
      ),
    )
    .join('')
}
function raceBar(lobbyMode) {
  const turn = g.round ? (g.cash ? 'Turn ' : 'Round ') + g.round : ''
  const heat = lobbyMode ? 'Race lobby' : 'Heat ' + g.heat + '/' + g.heats
  const heading = `<b class="phase">${heat}</b>${turn ? '<span class="turn">' + turn + '</span>' : ''}<b id="time"></b>`
  const leaders = g.runners.length
    ? `<button data-do="standings" class="leaders" title="Race order and accounts" aria-label="${heat} ${turn} · Race order and accounts">
        ${heading}<span class="podium">${order()
          .slice(0, 3)
          .map((i) => silk(g.runners[i].id, i))
          .join('')}</span>
        <span class="fieldLabel">Race order</span>${icon('fold')}</button>`
    : '<div class="leaders">' + heading + '</div>'
  const tools =
    lobbyMode || settings.flat
      ? ''
      : `<div id="tools">
    <div class="views">${[
      ['reset', 'Reset view'],
      ['top', 'Overhead'],
      ['angle', 'Table angle'],
      ['orbit', 'Rotate'],
      ['in', 'Zoom in'],
      ['out', 'Zoom out'],
    ]
      .map(([k, l]) => tool(k, l, 'view:' + k))
      .join('')}</div>
    ${tool('camera', 'Toggle camera controls')}</div>`
  return tool('menu', 'Room controls', 'room') + leaders + tool('help', 'How to play') + tools
}
function render() {
  const lobbyMode = g.phase === 'LOBBY'
  document.body.className =
    (lobbyMode ? 'waiting' : 'playing') + (folded ? ' folded' : '') + (settings.flat ? ' simple' : '')
  const active = document.activeElement?.dataset.do
  const expanded = el('tools')?.classList.contains('expanded')
  el('bar').innerHTML = raceBar(lobbyMode)
  if (expanded) el('tools')?.classList.add('expanded')
  el('tools')?.querySelector('[data-do="camera"]').setAttribute('aria-expanded', String(!!expanded))
  const heading =
    !g.cash && g.phase === 'ROUND_COMMIT' && g.last.length
      ? btn(
          'standings',
          'Last round · ' + g.last.map((m) => '#' + (m.i + 1) + ' +' + m.move).join('  '),
          'recap',
        )
      : ''
  dock.classList.toggle('rolling', !!g.cash && g.phase.startsWith('ROUND_') && !g.paused && !folded)
  dock.innerHTML =
    (lobbyMode
      ? ''
      : folded
        ? btn('fold', icon('open') + (canPlay() ? 'Your turn' : 'Show controls'), 'unfold')
        : tool('fold', 'Hide controls', 'fold')) + (folded ? '' : heading + dockContent())
  const chosen = dock.querySelector('.destinations .chosen')
  if (chosen)
    chosen.parentElement.scrollTop = Math.max(
      0,
      chosen.offsetTop + chosen.offsetHeight - chosen.parentElement.clientHeight + 4,
    )
  if (active && !sheet.open)
    document.querySelector('main [data-do="' + CSS.escape(active) + '"]')?.focus({ preventScroll: true })
  el('flat').hidden = !settings.flat || lobbyMode
  canvas.hidden = settings.flat
  if (settings.flat) flatTrack()
  table?.update(g, {
    runner: draft.runner ?? (g.cash && g.turn != null ? g.turn : g.runners.length && g.me >= 0 ? g.me : null),
    card: draft.card,
    legal: legal(),
    moves: previews(),
    routes: !g.paused ? g.own?.routes : null,
    route: draft.route ?? 0,
    pace: draft.pace,
    stake: draft.stake || reserved(),
  })
  tick()
}
function tick() {
  const time = el('time')
  if (!time) return
  const left = Math.max(0, Math.ceil((g.deadline - skew - Date.now()) / 1000))
  time.textContent = g.paused
    ? 'Paused'
    : ['ROUND_COMMIT', 'ROUND_ROUTE'].includes(g.phase) && !(g.cash && g.runners[g.turn].bot)
      ? left + 's'
      : ''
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
    case 'tour':
      return tour(i)
    case 'sample':
      sampleStake = i
      return tour(lesson)
    case 'sampleBlock':
      practiceBlock = true
      return tour(lesson)
    case 'sampleRoll':
      practiceBlock = false
      practiceRoll = !practiceRoll
      return tour(lesson)
    case 'endTour':
      return sheet.close()
    case 'stable':
      return stablePlan()
    case 'custom':
      return customStake()
    case 'setStake': {
      const v = el('customStake').value.trim(),
        amount = Number(v)
      if (!/^\d+$/.test(v) || amount < 1 || amount > g.players[g.me].score) {
        el('stakeError').textContent = 'Choose a whole amount from £1 to ' + available()
        return
      }
      draft.stake = amount
      sheet.close()
      break
    }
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
      el('tools')
        .querySelector('[data-do="camera"]')
        .setAttribute('aria-expanded', String(el('tools').classList.toggle('expanded')))
      return
    case 'view':
      if (arg === 'reset') {
        el('tools').classList.remove('expanded')
        el('tools').querySelector('[data-do="camera"]').setAttribute('aria-expanded', 'false')
      }
      return table?.view(arg)
    case 'focus':
      sheet.close()
      return table?.view(i)
    case 'target':
      return choose({ i })
    case 'pick':
      return send('select_horse', {
        id: g.own.candidates[draft.runner],
        plan: g.meeting && g.heat === 1 ? gradePlan() : undefined,
      })
    case 'bill':
      return inspectBill(i)
    case 'useNote':
      draft.stake = bills[i]
      sheet.close()
      render()
      return
    case 'ledger':
      return ledger()
    case 'changeBet':
      draft.runner = null
      break
    case 'stake':
      draft.stake = i
      break
    case 'bet':
      return send('bet', { stake: draft.stake, target: draft.runner })
    case 'skipBet':
      return send('bet', { stake: 0 })
    case 'roll':
      return rollDice()
    case 'lane':
      return chooseRoute(i)
    case 'move': {
      const end = g.own?.routes?.[draft.route ?? 0]
      if (end) return send('move', { lane: end.lane, pos: end.pos })
      return
    }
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
let deferredJoin = false
if (localStorage.raceTour !== '1' && !query.has('watch') && (!join || !localStorage['race:' + join])) {
  deferredJoin = !!join
  tour()
} else if (join) {
  if (query.has('watch')) openRoom({ type: 'watch', code: join })
  else if (localStorage['race:' + join])
    openRoom({ type: 'resume_seat', code: join, token: localStorage['race:' + join] })
  else entry('join', join)
}
loadTable()
