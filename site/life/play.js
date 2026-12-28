import { supply } from './treasury.js'
import { createScene, face, colours, sectors } from './scene.js'
import { cashEffect, spinMs, revealMs, roadOptions } from './motion.mjs'
const $ = (s) => document.querySelector(s),
  ui = $('#display'),
  dialog = $('#dialog')
const paths = {
  wheel: 'M12 2a10 10 0 1 0 .01 0 M12 2v20M2 12h20M5 5l14 14M5 19L19 5',
  bank: 'M2 9l10-6 10 6H2M5 12v6m5-6v6m4-6v6m5-6v6M2 21h20',
  book: 'M3 4h7l2 2 2-2h7v15h-7l-2 2-2-2H3zM12 6v15',
  degree: 'M2 9l10-6 10 6-10 6zM6 12v6q6 5 12 0v-6M22 9v8',
  career: 'M3 7h18v13H3zM8 7V4h8v3M3 11q9 6 18 0M12 12v4',
  salary: 'M2 5h20v14H2zM12 9a3 3 0 1 0 .01 0M5 12h.1m13.8 0h.1',
  status: 'M3 9l4-5h10l4 5-9 12zM3 9h18M8 9l4 12 4-12-4-5z',
  map: 'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16',
  centre: 'M12 4a8 8 0 1 0 .01 0M12 1v6m0 10v6M1 12h6m10 0h6',
  tilt: 'M2 9l10-6 10 6-10 6zM2 14l10 6 10-6',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  menu: 'M3 5h18M3 12h18M3 19h18',
  group: 'M9 3a4 4 0 1 0 .01 0M2 21v-2a7 6 0 0 1 14 0v2M16 4a4 4 0 0 1 0 7m2 3q4 1 4 7',
  edit: 'M3 21l1-5L17 3l4 4L8 20zM14 6l4 4',
  play: 'M6 3l14 9-14 9z',
  route: 'M12 22V3m-6 6 6-6 6 6M3 19l5-5m8 0 5 5',
}
const icon = (name) =>
  paths[name]
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
      paths[name] +
      '"/></svg>'
    : ''
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const money = (n) => '£' + (n * 1000).toLocaleString('en-GB')
const faceImg = (p, i = 0) =>
  '<img class="avatar" alt="" style="--paint:' +
  colours[i] +
  '" src="/avatars/' +
  (p.avatar.id ? p.avatar.id + '?v=' + p.avatar.revision : p.avatar.preset) +
  '">'
const button = (id, label, cls = '', symbol = '') =>
  '<button class="' + cls + '" data-ui="' + id + '">' + icon(symbol) + label + '</button>'
const tool = (id, name, symbol = id) =>
  '<button aria-label="' + name + '" title="' + name + '" data-ui="' + id + '">' + icon(symbol) + '</button>'
const title = '<h1 class="title"><span>The Game of</span> Life</h1>'
const row = (...items) => '<div class="row">' + items.join('') + '</div>'
const key = 'ark-life-',
  invite = new URLSearchParams(location.search).get('join')?.toUpperCase()
let board,
  scene,
  state,
  busy = false,
  flags = [],
  lastSpin = 0,
  timer,
  modal = '',
  toastTimer,
  interrupted = false
let polling = false,
  pending = null
let avatar = Number(localStorage[key + 'pic']) || 0,
  name = localStorage[key + 'name'] || ''
const me = () => state.players[state.me]
const playing = () => state && state.phase !== 'lobby'
function say(s) {
  const toast = $('#toast') || document.createElement('div')
  toast.id = 'toast'
  toast.textContent = s
  toast.hidden = false
  if (dialog.open) dialog.append(toast)
  else document.body.append(toast)
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.hidden = true), 3500)
}
function openPanel(id, label, content) {
  modal = id
  if (dialog.querySelector('#toast')) document.body.append($('#toast'))
  dialog.innerHTML =
    '<div class="stack"><div class="row between"><h2>' +
    esc(label) +
    '</h2>' +
    button('close', '×', 'close') +
    '</div>' +
    content +
    '</div>'
  if (!dialog.open) dialog.showModal()
}
dialog.onclose = () => {
  if (!dialog.open) modal = ''
  if (dialog.querySelector('#toast')) document.body.append($('#toast'))
}
function home() {
  if (state) return
  const user = window.arkUser || name || board.portraits[avatar]
  const old = localStorage[key + 'recent']
  ui.innerHTML =
    title +
    '<section class="sheet stack welcome">' +
    '<button data-ui="profile" class="driver plain">' +
    faceImg({ avatar: window.arkAvatar || { preset: avatar } }) +
    '<div class="grow name"><small>Your driver</small><strong>' +
    esc(user) +
    '</strong></div>' +
    icon('edit') +
    '</button>' +
    (old ? button('resume', 'Resume ' + esc(old), 'green', 'play') : '') +
    button('solo', 'Play solo', 'primary big', 'play') +
    row(button('create', 'Host room', 'blue grow', 'group'), button('join', 'Join room', 'grow')) +
    '</section>'
}
function join(code = '') {
  openPanel(
    'join',
    'Join a room',
    '<form class="stack" id="join"><label>Room code<input name="code" autocomplete="off" required minlength="6" maxlength="6" value="' +
      esc(code.slice(0, 6)) +
      '" placeholder="ABC123"></label>' +
      (window.arkUser
        ? ''
        : '<label>Driver name<input name="name" maxlength="20" value="' +
          esc(name) +
          '" placeholder="' +
          board.portraits[avatar] +
          '"></label>') +
      '<button class="primary">Join game</button></form>',
  )
}
function profile() {
  if (window.arkUser) return window.dispatchEvent(new Event('ark-edit-avatar'))
  openPanel(
    'profile',
    'Your driver',
    '<form class="stack" id="profile"><input name="name" maxlength="20" placeholder="' +
      board.portraits[avatar] +
      '" aria-label="Driver name" value="' +
      esc(name) +
      '">' +
      '<div class="avatars">' +
      board.portraits
        .map(
          (s, i) =>
            '<button type="button" aria-label="' +
            s +
            '" class="' +
            (avatar === i ? 'selected' : '') +
            '" data-ui="pic-' +
            i +
            '">' +
            faceImg({ avatar: { preset: i } }) +
            '</button>',
        )
        .join('') +
      '</div><button class="primary">Save driver</button></form>',
  )
}
function seats(lobby = false) {
  return state.players
    .map(
      (p, i) =>
        '<div class="row seat">' +
        faceImg(p, i) +
        '<div class="grow"><strong>' +
        esc(p.name) +
        (i === state.me ? ' · You' : '') +
        '</strong><p>' +
        (p.bot ? 'Bot · ' : '') +
        (lobby ? (i === 0 ? 'Host' : 'Ready') : esc(p.finish || board.nodes[p.pos].title)) +
        '</p></div>' +
        (lobby
          ? !state.me && i
            ? button('remove-' + i, 'Remove', 'tiny')
            : ''
          : button('car-' + i, i === state.me ? money(p.cash) : pile(p), 'tiny')) +
        '</div>',
    )
    .join('')
}
function lobby() {
  ui.innerHTML =
    '<section class="sheet stack lobby"><div class="row between"><div><small>Room code</small><strong class="code">' +
    state.code +
    '</strong></div>' +
    button('copy', 'Copy invite', 'blue tiny') +
    '</div>' +
    '<div>' +
    seats(true) +
    '</div>' +
    (state.me === 0
      ? row(
          state.players.length < 6 ? button('bot', 'Add bot', 'grow', 'plus') : '',
          state.players.length >= 2 ? button('start', 'Start game', 'primary grow') : '',
        )
      : '<p>Waiting for the host to start…</p>') +
    row(button('leave', 'Back', 'plain'), button('friends', 'Invite friends', 'grow', 'group')) +
    '</section>'
}
function describe(n) {
  const price = money(Math.abs(n.v))
  return (
    {
      start: 'Choose a job or take the university road.',
      degree: 'Stop. Choose a career and salary from three of each.',
      fork: 'Stop and choose your route next turn.',
      wedding: 'Stop for your wedding. Spin for gifts from every rival.',
      skip: 'Miss your next turn, including salary.',
      cash:
        n.v > 0
          ? 'Collect ' + price
          : n.v < 0
            ? 'Pay ' + price + (n.target != null ? ' to the ' + board.jobs[n.target].name : '')
            : 'Enjoy the drive.',
      baby: 'Add ' + n.target + ' to your family. Each rival gives ' + price + '.',
      gifts: 'Collect ' + price + ' from each rival.',
      job: 'Pick a new face-down career and salary.',
      casino: 'Keep £20,000 or choose two numbers for ' + price + '.',
      tax: 'Spin for the career that pays tax.',
      sue: 'Choose a working rival to pay ' + price + '.',
      offer: 'Buy the top Status Symbol for ' + price + ' or pass.',
      assets: 'Pay ' + price + ' per Status Symbol.',
      kids: 'Pay ' + price + ' per child.',
      redeem: 'Cash in a policy for ' + price + '.',
      rent: 'Pay ' + price + ' to a matching owner or the bank.',
      shield: 'Pay ' + price + ' or surrender a matching card.',
      steal: 'Collect up to two insurance policies from a rival.',
      swap: 'Exchange one Status Symbol with another player.',
      debt: 'Return one Status Symbol to the deck.',
      retire: 'Stop to settle loans, children and insurance. Your salary ends.',
      bridge: 'Give £50,000 to the poorest driver. If that’s you, collect it instead.',
      cottage: 'Choose two numbers each turn to win £50,000.',
      mansion: 'First arrival earns £200,000. Bet on two numbers each turn.',
    }[n.kind] || ''
  )
}
function card(type, label, detail, action = '') {
  const tag = action ? 'button' : 'div'
  return (
    '<' +
    tag +
    ' class="card ' +
    type +
    '" ' +
    action +
    '>' +
    icon(type.split(' ')[0]) +
    '<strong>' +
    esc(label) +
    '</strong><small>' +
    esc(detail) +
    '</small></' +
    tag +
    '>'
  )
}
function table() {
  const g = state,
    p = g.players[g.actor],
    turn = g.actor === g.me,
    n = board.nodes[p.pos],
    phase = g.phase
  if (phase === 'finished') {
    ui.innerHTML =
      '<section class="sheet stack"><small>Final standings</small><h2>' +
      g.winners.map((i) => esc(g.players[i].name)).join(' & ') +
      (g.winners.length > 1 ? ' tied!' : ' wins!') +
      '</h2>' +
      [...g.players]
        .sort((a, b) => b.cash - a.cash)
        .map((q) =>
          row(
            faceImg(q, g.players.indexOf(q)),
            '<strong class="grow name">' + esc(q.name) + '<p>' + q.finish + '</p></strong>',
            money(q.cash),
          ),
        )
        .join('') +
      button('leave', 'Play again', 'primary') +
      '</section>'
    return
  }
  const options = roadOptions(g, board),
    spin = g.spin,
    bet = phase === 'bet'
  let prompt =
    {
      opening: 'Who goes first?',
      start: 'Choose your path',
      route: 'Which road?',
      move: p.pos ? 'Take a spin' : 'Ready to roll?',
      career: 'Choose a career',
      salary: 'Choose a salary',
      wedding: 'Wedding gifts',
      tax: 'Who pays tax?',
      end: n.title,
      bet: 'Pick two numbers',
      stake: 'Choose your stake',
      trade: 'Trade offer',
      shield: 'Pay or use a card?',
    }[phase] || n.title
  let detail =
    {
      opening: g.notice,
      start: scene ? 'Tap a sign to see what’s ahead.' : 'Start working now or study for a degree.',
      route: scene ? 'Tap a sign to preview the road.' : 'Choose before spinning.',
      move: g.notice,
      end: g.notice,
      career: p.degree
        ? 'Pick one card. Your degree unlocks every career.'
        : 'Pick one face-down card to reveal your job and salary.',
      salary: 'Collect this amount each working turn.',
      bet: 'Match either number to win ' + money(g.stake ? g.stake * 5 : p.finish ? 50 : n.v) + '.',
      wedding: '1–3 brings £4,000 each, 4–6 brings £2,000.',
      stake: 'Match either flag for five times your stake.',
    }[phase] || describe(n)
  if (g.trade)
    detail =
      g.players[g.turn].name +
      ' offers ' +
      (g.trade.asset === 'policy' ? 'insurance' : board.assets[g.trade.asset].name) +
      ' for ' +
      money(g.trade.price) +
      '.'
  if (!turn) {
    prompt = p.name + ' · ' + prompt
    detail = g.notice
  }
  const top = board.assets[g.top]
  ui.innerHTML =
    '<div class="hud">' +
    '<button class="driver" data-ui="players">' +
    faceImg(me(), g.me) +
    '<span class="name"><small class="name">' +
    esc(me().name) +
    '</small><span class="cash">' +
    money(me().cash) +
    '</span></span></button>' +
    '<div class="push"></div>' +
    tool('bank', 'Cards and bank') +
    tool('menu', 'Game menu') +
    '</div>' +
    '<section class="sheet turn stack" aria-live="polite"><div class="row"><div class="grow">' +
    '<small class="eyebrow"><i class="pip" style="--paint:' +
    colours[g.actor] +
    '"></i>' +
    (turn ? 'Your turn' : p.bot ? 'Bot playing' : 'Waiting') +
    ' · ' +
    (p.finish || p.retired
      ? 'Retired'
      : p.job == null
        ? p.pos
          ? 'Student'
          : 'Start'
        : board.jobs[p.job].name) +
    '</small><h2>' +
    esc(prompt) +
    '</h2><p>' +
    esc(detail) +
    '</p></div>' +
    (spin
      ? '<strong class="result" style="--paint:' + sectors[spin.value - 1] + '">' + spin.value + '</strong>'
      : '') +
    '</div>' +
    (turn && phase === 'offer' && top
      ? card('status', top.name, 'Sell for ' + money(top.value), 'data-ui="asset"')
      : '') +
    (bet && turn
      ? '<div class="flags">' +
        sectors
          .map(
            (c, i) =>
              '<button class="' +
              (flags.includes(i + 1) ? 'selected' : '') +
              '" style="--paint:' +
              c +
              '" data-ui="flag-' +
              (i + 1) +
              '">' +
              (i + 1) +
              '</button>',
          )
          .join('') +
        '</div>'
      : '') +
    (turn
      ? '<div class="actions">' +
        options
          .map((o, i) => {
            const data = 'data-key="' + o.key + '"'
            if (o.type === 'blind')
              return (
                '<button class="blind" aria-label="' +
                esc(o.label) +
                '" ' +
                data +
                '><span>' +
                icon('career') +
                'Career<small>✦ ' +
                (i + 1) +
                ' ✦</small></span></button>'
              )
            if (o.type && o.type !== 'player')
              return card(o.type + (phase === 'route' && !i ? ' left-road' : ''), o.label, o.detail, data)
            if (o.key === 'spin')
              return (
                '<button class="primary spin" ' +
                data +
                (bet && flags.length !== 2 ? ' disabled' : '') +
                '>' +
                icon('wheel') +
                'Spin' +
                (phase === 'opening' ? ' to start' : '') +
                '</button>'
              )
            return (
              '<button class="' +
              (i ? '' : 'primary') +
              '" ' +
              data +
              '>' +
              esc(o.label) +
              (o.detail ? '<small>' + esc(o.detail) + '</small>' : '') +
              '</button>'
            )
          })
          .join('') +
        (phase === 'end' &&
        !p.retired &&
        !g.bought &&
        p.cash >= 25 &&
        g.players.reduce((s, q) => s + q.policies, 0) < 30
          ? '<button data-key="insure">Insure · £25k</button>'
          : '') +
        '</div>'
      : g.replace
        ? button('replace', 'Let a bot take over')
        : '') +
    '</section>'
}
function pile(p) {
  return p.notes
    ? '<span class="paper" aria-label="Cash pile">' +
        Array.from({ length: p.notes }, (_, j) => '<i style="--n:' + j + '"></i>').join('') +
        '</span>'
    : 'No cash'
}
function bank(i = state.me) {
  const g = state,
    p = g.players[i],
    pay = board.salaries[p.salary],
    own = g.actor === i && i === g.me && !['trade', 'opening', 'finished'].includes(g.phase)
  const canSell = own && !['shield', 'debt', 'swap'].includes(g.phase)
  const sell = (asset, label, value) =>
    '<div class="row"><div class="grow">' +
    label +
    '<p>Bank pays ' +
    money(value) +
    '</p></div>' +
    (canSell ? button('sell-' + asset, 'Sell', 'tiny') + button('trade-' + asset, 'Trade', 'tiny') : '') +
    '</div>'
  openPanel(
    'bank',
    i === g.me ? 'Cards & bank' : p.name,
    row(faceImg(p, i), i === g.me ? '<h2>' + money(p.cash) + '</h2>' : pile(p)) +
      (i === g.me
        ? '<div class="supply"><b>Table bank</b><span>' +
          supply(g).policies +
          ' of 30 life insurance certificates</span><span>' +
          supply(g).loans +
          ' of 12 loan cards</span></div>'
        : '') +
      '<div class="cards">' +
      (p.job != null
        ? card('career', board.jobs[p.job].name, 'Tax spin ' + (p.job + 1), 'data-ui="taxes"')
        : '') +
      (pay ? card('salary', money(pay.v), 'Tax ' + money(pay.tax)) : '') +
      card('degree', p.kids + ' children', p.married ? 'Married' : 'Single') +
      card('status', p.assets.length + ' symbols', p.policies + ' policies') +
      '</div>' +
      '<p>' +
      p.loans +
      ' of 4 loans · £25,000 to clear each or £50,000 at retirement.</p>' +
      (own && !p.retired
        ? row(
            p.loans < 4 ? button('borrow', 'Borrow £20k', 'grow') : '',
            p.loans && p.cash >= 25 ? button('repay', 'Repay £25k', 'green grow') : '',
          )
        : '') +
      (p.policies ? sell('policy', 'Insurance × ' + p.policies, 15) : '') +
      p.assets.map((id) => sell(id, board.assets[id].name, board.assets[id].value)).join('') +
      (g.top == null
        ? ''
        : '<small>Next Status Symbol</small>' + button('asset', board.assets[g.top].name, '', 'status')) +
      button('taxes', 'Careers & tax spins', 'plain'),
  )
}
function help() {
  openPanel(
    'help',
    'How to play',
    '<h3>Finish with the most cash</h3><p>Play against a bot or host a room for 2–6 drivers. Highest spin starts with £3,000 each. Start work by picking a face-down career card or borrow £20,000 for university. Graduates pick from three hidden career cards and then choose from three salaries. Board shows the paper money at every seat. Tap the bank tray for remaining certificates and loans.</p>' +
      '<h3>On the road</h3><p>Collect salary automatically, choose at forks and spin. Red stops cancel unused steps. Pass occupied spaces. Tap a space or a landmark to read about it. Tap the graduation scene to toss a cap or the athletics track to start a sprint. At a junction, tap a sign to preview the next ten spaces before choosing. Free roam keeps your view through every turn. Drag to pan, pinch to zoom or use + and −. Tap Angle and drag to rotate or tilt, then tap Angle again to pan. You can also right-drag or Shift-drag. Full board shows the whole table. Follow car tracks the active driver and shows your spins up close. Move the camera at any time to return to Free roam.</p>' +
      '<h3>Cards & bank</h3><p>Career owners collect matching bills. Your own bill is free. Tax spins charge the matching career. Buy one policy per turn at the end for £25,000. Sell for £15,000 or collect £50,000 at retirement. Tap the bank for loans, sales and trades.</p>' +
      '<h3>Retirement</h3><p>Collect £25,000 per child. Loans cost £25,000 to repay early or £50,000 at retirement. The bridge pays £50,000 to the poorest driver. First to the Mansion gets £200,000. If you run out after retiring, head to the Cottage. Play the two-number bets until everyone arrives. Only cash counts.</p>' +
      '<details><summary>Edition & table rules</summary><p>Based on the supplied UK 4560GB set. Missing card faces and unclear spaces use reconstructed values. Tied starts spin again and tied winners share victory. Unowned tax colours pay nothing. A missed turn skips salary. The bank lends automatically, up to four cards per driver and twelve total. If credit runs out, pay available cash. Below £20,000 at the Mansion, play a free Cottage bet. At a tied bridge, the crosser takes priority, then seating order.</p></details>' +
      button('close', 'Got it', 'primary'),
  )
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms))
function announce(landed) {
  const el = $('#journey'),
    spin = state.spin
  el.hidden = false
  const steps = (spin.path?.length || 1) - 1
  el.textContent =
    landed < 0
      ? state.players[spin.player].name + ' spins…'
      : landed === 0
        ? 'Spun ' + spin.value
        : landed + ' / ' + steps + '  ·  ' + board.nodes[spin.path[landed]].title
}
async function animate(spin, motion) {
  if (motion) {
    document.body.classList.add('watch-spin')
    ui.inert = true
    try {
      await motion
    } finally {
      document.body.classList.remove('watch-spin')
      ui.inert = false
      $('#journey').hidden = true
    }
    return
  }
  if (spin.player !== state.me) {
    announce(-1)
    await pause(spinMs)
    announce(0)
    await pause(revealMs)
    $('#journey').hidden = true
    return
  }
  const layer = $('#spin'),
    canvas = face()
  layer.hidden = false
  layer.innerHTML = '<div><strong>★</strong></div>'
  layer.firstChild.prepend(canvas)
  canvas.getBoundingClientRect()
  canvas.className = 'spinning'
  canvas.style.transform = 'rotate(' + (1440 - (spin.value - 1) * 36) + 'deg)'
  await pause(spinMs)
  layer.querySelector('strong').textContent = spin.value
  await pause(revealMs)
  layer.hidden = true
}
async function send(action, body = {}) {
  if (busy) {
    if (polling && action !== 'poll' && !pending) pending = { action, body, rev: state?.rev }
    return
  }
  polling = action === 'poll'
  busy = true
  clearTimeout(timer)
  try {
    const r = await fetch('/api/life', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Ark': '1' },
      body: JSON.stringify({
        action,
        code: state?.code,
        rev: state?.rev,
        token: state?.token,
        name,
        avatar,
        ...body,
      }),
      signal: AbortSignal.timeout(12000),
    })
    const next = await r.json()
    polling = false
    if (!r.ok) {
      if (action === 'poll' && ['Room not found.', 'Join the room first.'].includes(next.error)) {
        reset()
        say(next.error)
        return
      }
      if (action === 'join' && body.token) {
        localStorage.removeItem(key + body.code)
        localStorage.removeItem(key + 'recent')
        home()
        join(body.code)
      }
      throw Error(next.error)
    }
    interrupted = false
    if (action === 'poll' && next.rev === state.rev && next.replace === state.replace) return
    const fresh = next.spin && next.spin.id !== lastSpin && !!state
    lastSpin = next.spin?.id || 0
    const keep = modal === 'bank' && action === 'play' && next.phase !== 'trade'
    if (!keep && (action !== 'poll' || modal === 'trade' || modal === 'bank' || modal === 'road'))
      dialog.close()
    if (next.phase !== state?.phase) flags = []
    if (action === 'play' && state?.phase === 'career' && body.key?.startsWith('pick-')) {
      const picked = ui.querySelector('.blind[data-key="' + body.key + '"]')
      if (picked) {
        const person = next.players[next.me]
        picked.classList.add('revealed')
        picked.innerHTML =
          '<span>' +
          icon('career') +
          esc(board.jobs[person.job].name) +
          '<small>' +
          (person.salary == null ? 'Graduate' : money(board.salaries[person.salary].v)) +
          '</small></span>'
        ui.inert = true
        await pause(1700)
        ui.inert = false
      }
    }
    const change =
      fresh && next.spin.player === next.me && state.players[next.spin.player]
        ? cashEffect(state.players[next.spin.player], next.players[next.spin.player])
        : 0
    state = next
    localStorage[key + next.code] = next.token
    if (next.phase === 'finished') localStorage.removeItem(key + 'recent')
    else localStorage[key + 'recent'] = next.code
    if (location.search !== '?join=' + next.code) history.replaceState(null, '', '?join=' + next.code)
    window.arkRoom = next.phase === 'lobby' ? { game: 'life', code: next.code } : null
    document.documentElement.classList.toggle('ark-playing', playing())
    const show = fresh && !matchMedia('(prefers-reduced-motion:reduce)').matches
    const motion = scene?.update(next, !!show, announce)
    if (show) await animate(next.spin, motion)
    $('#camera').hidden = next.phase === 'finished'
    if (playing()) table()
    else lobby()
    if (keep) bank()
    if (change && playing() && ui.querySelector('.turn')) {
      const amount = document.createElement('div')
      amount.className = 'payout' + (change < 0 ? ' spent' : '')
      amount.textContent =
        (next.spin.player === next.me ? '' : next.players[next.spin.player].name + '  ') +
        (change < 0 ? '−' : '+') +
        money(Math.abs(change))
      ui.querySelector('.turn h2').after(amount)
    }
  } catch (e) {
    if (!interrupted) say(e.message || 'Trying to reconnect…')
    interrupted = action === 'poll'
  } finally {
    busy = false
    polling = false
    const waiting = pending
    pending = null
    if (waiting && state?.rev === waiting.rev) return send(waiting.action, waiting.body)
    if (state && state.phase !== 'finished')
      timer = setTimeout(poll, state.players[state.actor]?.bot ? 1050 : 1100)
  }
}
function poll() {
  if (document.hidden) {
    timer = setTimeout(poll, 1500)
    return
  }
  if (state) send('poll')
}
function enter(code) {
  return send('join', { code, token: localStorage[key + code] })
}
function reset() {
  clearTimeout(timer)
  dialog.close()
  state = null
  lastSpin = 0
  window.arkRoom = null
  document.documentElement.classList.remove('ark-playing')
  history.replaceState(null, '', '/life/')
  scene?.update(null)
  home()
}
function previewRoad(i) {
  if (!playing() || state.actor !== state.me || !['start', 'route'].includes(state.phase)) return
  const option = state.options.find((o) => o.key === String(i))
  const other = state.options.find((o) => o.key !== String(i))
  if (!option) return
  let id = board.nodes[me().pos].next[i]
  const rows = []
  while (id != null && rows.length < 10) {
    const n = board.nodes[id]
    rows.push('<li><strong>' + esc(n.title) + '</strong><span>' + esc(describe(n)) + '</span></li>')
    if (['degree', 'wedding', 'fork', 'retire', 'bridge', 'mansion', 'cottage'].includes(n.kind)) break
    id = n.next[0]
  }
  openPanel(
    'road',
    option.label,
    '<p>' +
      esc(option.detail) +
      '</p><ol class="road-list">' +
      rows.join('') +
      '</ol>' +
      '<button class="primary" data-key="' +
      i +
      '">Choose ' +
      esc(option.label) +
      '</button>' +
      (other ? button('road-' + other.key, 'Compare ' + esc(other.label)) : ''),
  )
}
function tap(type, i) {
  if (type === 'bank') return bank()
  if (type === 'road') return previewRoad(i)
  if (busy && !polling) return
  if (type === 'wheel') {
    if (state?.options.some((o) => o.key === 'spin')) {
      if (state.phase === 'bet' && flags.length !== 2) return say('Pick two numbers first.')
      return send('play', { key: 'spin', flags })
    }
    return say(playing() ? 'Choose your next action below.' : 'Start a game to spin.')
  }
  if (type === 'car') return playing() ? bank(i) : profile()
  const n = board.nodes[i]
  openPanel('tile', n.title, '<p>' + describe(n) + '</p>' + button('peek-' + i, 'See on board', '', 'centre'))
}
document.addEventListener('submit', (e) => {
  e.preventDefault()
  const f = e.target.elements
  if (f.name?.value != null) {
    name = f.name.value.trim()
    localStorage[key + 'name'] = name
  }
  if (e.target.id === 'join') enter(f.code.value.toUpperCase())
  if (e.target.id === 'profile') {
    localStorage[key + 'pic'] = avatar
    dialog.close()
    home()
  }
  if (e.target.id === 'trade')
    send('play', {
      key: 'trade',
      buyer: +f.buyer.value,
      price: +f.price.value,
      asset: f.asset.value === 'policy' ? 'policy' : +f.asset.value,
    })
})
document.addEventListener('click', async (e) => {
  const el = e.target.closest('button')
  if (!el) return
  const { ui: id, key: choice } = el.dataset
  if (choice) return send('play', { key: choice, flags })
  if (!id) return
  const [cmd, arg] = id.split('-'),
    i = Number(arg)
  switch (cmd) {
    case 'road':
      previewRoad(i)
      break
    case 'profile':
      profile()
      break
    case 'pic':
      avatar = i
      $('#profile input').placeholder = board.portraits[i]
      for (const item of dialog.querySelectorAll('[data-ui^="pic"]'))
        item.classList.toggle('selected', item === el)
      break
    case 'help':
      help()
      break
    case 'close':
      dialog.close()
      break
    case 'join':
      join()
      break
    case 'resume':
      enter(localStorage[key + 'recent'])
      break
    case 'solo':
    case 'create':
      send('create', { solo: cmd === 'solo' })
      break
    case 'bot':
    case 'start':
    case 'replace':
      send(cmd)
      break
    case 'remove':
      send('remove', { index: i })
      break
    case 'friends':
      window.dispatchEvent(new Event('ark-open'))
      break
    case 'copy':
      try {
        await navigator.clipboard.writeText(location.href)
        say('Invitation copied')
      } catch {
        openPanel('copy', 'Share this link', '<input readonly value="' + esc(location.href) + '">')
        dialog.querySelector('input').select()
      }
      break
    case 'menu':
      openPanel(
        'menu',
        'Room ' + state.code,
        button('players', 'Players', '', 'group') +
          button('log', 'Turn history', '', 'book') +
          button('help', 'How to play') +
          button('leave', 'Save & leave', 'blue') +
          '<a href="/">Game Room</a>',
      )
      break
    case 'leave':
      if (!busy) reset()
      break
    case 'log':
      openPanel(
        'log',
        'Turn history',
        '<div class="history">' + state.log.map((l) => '<p>' + esc(l) + '</p>').join('') + '</div>',
      )
      break
    case 'players':
      openPanel('players', 'Drivers', seats())
      break
    case 'bank':
      bank()
      break
    case 'car':
      bank(i)
      break
    case 'asset': {
      const a = board.assets[state.top]
      openPanel(
        'asset',
        'Next Status Symbol',
        card('status', a.name, 'Resale ' + money(a.value)) +
          '<p>Buy when offered. You can sell to the bank, trade with another driver or use it where the road allows.</p>',
      )
      break
    }
    case 'taxes':
      openPanel(
        'tax',
        'Careers & tax spins',
        board.jobs
          .map((j, i) => {
            const p = state.players.find((q) => q.job === i)
            return row(
              '<strong class="result" style="--paint:' + sectors[i] + '">' + (i + 1) + '</strong>',
              '<div class="grow">' +
                j.name +
                '<p>' +
                (j.degree ? 'Degree required' : 'Open career') +
                '</p></div>',
              esc(p?.name || 'Bank'),
            )
          })
          .join(''),
      )
      break
    case 'borrow':
    case 'repay':
      send('play', { key: cmd })
      break
    case 'sell':
    case 'trade': {
      const asset = arg === 'policy' ? 'policy' : i
      if (cmd === 'sell') return send('play', { key: cmd, asset })
      const others = state.players.flatMap((p, j) =>
        p !== me() && !p.retired && p.notes > 0
          ? ['<option value="' + j + '">' + esc(p.name) + '</option>']
          : [],
      )
      if (!others.length) return say('No eligible buyers.')
      openPanel(
        'trade',
        'Offer a sale',
        '<form class="stack" id="trade"><input type="hidden" name="asset" value="' +
          asset +
          '"><label>Buyer<select name="buyer">' +
          others.join('') +
          '</select></label><label>Price in thousands<input type="number" inputmode="numeric" required min="1" name="price" value="20"></label><button class="primary">Offer trade</button></form>',
      )
      break
    }
    case 'flag':
      if (flags.includes(i)) flags = flags.filter((n) => n !== i)
      else flags = [...flags.slice(-1), i]
      table()
      break
    case 'free':
      scene?.free()
      break
    case 'map':
      scene?.centre(true)
      break
    case 'centre':
      scene?.centre()
      break
    case 'plus':
    case 'minus':
      scene?.magnify(cmd === 'plus' ? 0.75 : 1.333)
      break
    case 'tilt':
      if (scene?.tilt()) say('Drag sideways to rotate or up and down to tilt. Tap Angle again to pan.')
      break
    case 'peek':
      dialog.close()
      scene?.peek(i)
      break
  }
})
async function init() {
  const [res, portraits] = await Promise.all([fetch('/life/board'), fetch('/portraits.json')])
  board = await res.json()
  if (!res.ok) throw Error(board.error)
  board.portraits = await portraits.json()
  home()
  // Let the menu paint before compiling shaders and building the board.
  await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)))
  try {
    scene = createScene($('#board'), board, tap)
    // The turn sheet becomes inert during a spin. Leave the camera available.
    $('#camera').innerHTML =
      '<div class="views" role="group" aria-label="Camera">' +
      button('free', 'Free roam') +
      button('map', 'Full board') +
      button('centre', 'Follow car') +
      '</div><div class="tools">' +
      tool('plus', 'Zoom in') +
      tool('minus', 'Zoom out') +
      button('tilt', 'Angle', '', 'tilt') +
      '</div>'
    if (state) scene.update(state)
  } catch (e) {
    console.error(e)
    say('3D is unavailable on this device. You can still play using the cards.')
  }
  window.addEventListener('ark-user', home)
  window.addEventListener('ark-avatar', home)
  if (invite) {
    if (localStorage[key + invite]) await enter(invite)
    else join(invite)
  }
}
init().catch((e) => {
  $('.loading').textContent = e.message
})
