import { createBoard } from './board.js'
import { roll, audio, soundToggle, fanfare } from './effects.js'
const $ = (id) => document.getElementById(id)
const esc = (s) =>
  String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const colors = ['#bd2727', '#235dab', '#207447', '#d69b13', '#883cac', '#252529']
const shades = ['Red', 'Blue', 'Green', 'Yellow', 'Purple', 'Black']
const dot = (p) => `<span class="dot" style="--c:${colors[p.color]}"></span>`
const btn = (id, title, cls = '', disabled = false) =>
  `<button data-do="${id}" class="${cls}" ${disabled ? 'disabled' : ''}>${title}</button>`
const modes = { mission: 'Secret Mission', world: 'World Domination', quick: 'Quick Conquest' }
const goals = {
  mission: 'Complete your private objective before your rivals.',
  world: 'Eliminate all opposing armies.',
  quick: 'Be first to hold 24 territories.',
}
const params = new URLSearchParams(location.search)
const tv = params.has('tv')
const token = (localStorage.riskKey ??= Array.from(crypto.getRandomValues(new Uint8Array(18)), (v) =>
  v.toString(16).padStart(2, '0'),
).join(''))
let reenactment,
  room,
  info,
  board,
  from = null,
  to = null,
  n = 1,
  busy = false,
  animating = false,
  cardSet = [],
  tab = '',
  timer,
  recipient,
  homeTimer
const sheet = $('sheet'),
  article = sheet.querySelector('article')
function notify(s) {
  const el = $('notice')
  ;(sheet.open ? sheet : document.body).append(el)
  el.hidden = false
  el.textContent = s
  clearTimeout(timer)
  timer = setTimeout(() => (el.hidden = true), 3500)
}
function open(html, key = '') {
  sheet.dataset.tab = key
  tab = key
  article.innerHTML = html
  if (!sheet.open) sheet.showModal()
}
sheet.onclose = () => {
  tab = ''
  cardSet = []
  document.body.append($('notice'))
}
const name = (i) => esc(room.seats[i].name)
const land = (i) => esc(info.names[i])
const num = (b, i) => b.filter((t) => t.owner === i).length
function myTurn() {
  const { me, g } = room
  if (tv || me < 0 || !g || g.phase === 'over') return false
  if (g.claiming) return me === g.turn
  if (g.phase === 'setup') return g.players[me].reserve > 0
  return me === (g.phase === 'defend' ? g.battle.defender : g.turn)
}
async function fetchState(a) {
  const res = await fetch('./api', {
    method: 'POST',
    signal: AbortSignal.timeout(12000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, tv, code: room?.code, v: room?.v, me: room?.me, ...a }),
  })
  const v = await res.json()
  if (v.error) throw Error(v.error)
  return v
}
async function send(type, fields = {}, quiet = false) {
  if (busy && type === 'read') return
  if (busy) {
    await busy.catch(() => {})
    if (type === 'read') return
  }
  const action = fetchState({ type, ...fields })
  busy = action
  try {
    const next = await action
    if (next.same) return
    const old = room
    room = next
    $('code').textContent = room.code
    if (!old) {
      window.arkRoom = { game: 'risk', code: room.code }
      if (!tv) {
        localStorage.lastRisk = room.code
        history.replaceState(null, '', '?room=' + room.code)
      }
    }
    if (!room.g) {
      lobby()
      return
    }
    const g = room.g,
      changed = old?.g?.event?.id !== g.event?.id
    window.arkRoom = null
    document.documentElement.classList.add('ark-playing')
    if (!old?.g) {
      $('desk').hidden = true
      $('game').hidden = false
      board.play?.()
      document.body.classList.add('playing')
      if (sheet.open && tab !== 'draft') sheet.close()
    }
    if (changed || !old?.g) {
      if (!(old?.g?.phase === 'setup' && g.phase === 'setup' && allocating())) from = to = null
      n = 1
      cardSet = []
      if (g.phase === 'move') n = g.minMove
      if (g.phase === 'defend') n = Math.min(2, g.board[g.battle.to].n)
      if (myTurn() && (old?.g?.turn !== room.me || (old?.g?.phase === 'setup' && g.phase !== 'setup'))) {
        if (!localStorage.noBuzz && navigator.userActivation?.hasBeenActive)
          navigator.vibrate?.([90, 60, 120])
        audio('turn')
      }
      if (g.phase === 'over') {
        board.victory(g.winner)
        fanfare()
        repeatAttack = false
      }
    }
    if (
      tab === 'diplomacy' &&
      (!old ||
        old.chat.length !== room.chat.length ||
        JSON.stringify(old.pacts) !== JSON.stringify(room.pacts))
    )
      diplomacy()
    if (
      old &&
      room.chat.at(-1)?.id !== old.chat.at(-1)?.id &&
      room.chat.at(-1)?.to === room.me &&
      tab !== 'diplomacy'
    )
      notify('New private dispatch')
    draw()
    briefing()
    if (old?.g?.claiming && !g.claiming && !tv)
      notify('All territories claimed · Place the rest of your army')
    if (old?.g?.phase === 'setup' && g.phase === 'deploy' && myTurn())
      notify('Round 1 · Place your first reinforcements')
    if (changed && old?.g && g.event?.type === 'attack') {
      if (myTurn()) {
        if (sheet.open) sheet.close()
        board.focus(g.battle.to)
      }
      const el = $('roll')
      el.innerHTML = '<div></div>' + name(g.turn) + ' rolls red'
      const tray = el.firstChild
      roll(tray, g.battle).catch(() => {})
      setTimeout(() => {
        if (tray === el.firstChild) el.replaceChildren()
      }, 1700)
    }
    if (changed && old?.g && g.event?.type === 'defend') showBattle(g.battle, true)
  } catch (e) {
    if (!quiet) {
      repeatAttack = false
      notify(e.message)
    } else if (room) notify('Connection interrupted · retrying')
  } finally {
    busy = false
  }
}
// Keep the original nine numeric commander IDs in saved campaigns.
const castId = (index) => [4, 5, 6, 7, 8, 9, 10, 11, 12, 0, 1, 2, 3][index] ?? index
function portrait(p) {
  const id = p.portrait ?? castId(p.avatar ?? p.color)
  const revision = window.arkAvatar?.id === id ? '?v=' + window.arkAvatar.revision : ''
  return `<span class="portrait" style="--c:${colors[p.color]}"><img alt="" src="/avatars/${id}${revision}"></span>`
}
window.addEventListener('ark-avatar', () => {
  if (room && !room.g) lobby()
})
function startPage() {
  const last = localStorage.lastRisk
  $('desk').innerHTML =
    `<div class="brand"><div class="crest">✦</div><div class="kicker">The world conquest game</div><h1>RISK</h1><div class="kicker">✧ &nbsp; 1992 &nbsp; • &nbsp; United Kingdom &nbsp; ✧</div></div>
 <section class="panel welcome"><div class="eyebrow">2 — 6 commanders</div><h2>Choose your campaign</h2>
 <div class="modes">${Object.entries(modes)
   .map(([key, label], i) =>
     btn('mode-' + key, `<em>${['♜', '♛', '⚔'][i]}</em>${label}`, i ? '' : 'selected'),
   )
   .join('')}</div>
 <p id="goal">${goals.mission}</p><input type="hidden" id="mode" value="mission">
 ${info.user ? '<p>Commanding as <b>' + esc(info.user) + '</b></p>' : '<input id="name" maxlength="20" placeholder="Commander name" aria-label="Commander name" autocomplete="nickname">'}
 ${btn('create', 'Create room &nbsp; →', 'primary wide')}
 <div class="divider">or join a room</div>
 <div class="join"><input id="join" maxlength="6" placeholder="Room code" aria-label="Room code">${btn('join', 'Join')}${btn('watch', 'TV')}</div>
 ${last ? btn('return', '↻ &nbsp; Resume ' + esc(last), 'wide ghost') : ''}</section>`
  if (!sessionStorage.riskSideways && matchMedia('(orientation:portrait)').matches) {
    $('desk').insertAdjacentHTML(
      'beforeend',
      '<aside id="sideways"><span aria-hidden="true">↻</span><div><b>Try landscape</b><br>Turn your device sideways for a wider board.</div><button aria-label="Dismiss tip">×</button></aside>',
    )
    const tip = $('sideways')
    $('desk').prepend(tip)
    tip.querySelector('button').onclick = () => tip.remove()
    sessionStorage.riskSideways = '1'
    setTimeout(() => {
      if (getComputedStyle(tip).position === 'fixed') tip.remove()
    }, 7000)
  }
  $('join').value = params.get('room') || ''
  if ($('name')) $('name').value = localStorage.riskName || ''
}
function lobby() {
  const { code, seats, me, mode } = room
  const host = me === 0
  const level = $('level')?.value || 'medium'
  $('desk').innerHTML =
    `<section class="roster panel"><div class="eyebrow">${modes[mode]} &nbsp; • &nbsp; ${seats.length} / 6</div><h2>War council</h2>
 <div class="captains">${seats.map((p, i) => `<div class="captain ${me === i ? 'mine' : ''}">${me === i ? btn('edit', portrait(p) + '<i>✎</i>', 'face') : portrait(p)}<b>${name(i)}</b><small>${i === 0 ? 'Host' : p.bot || 'Commander'}${me === i ? ' · You' : ''}</small>${host && p.bot ? btn('remove-' + i, '×', 'kick') : ''}</div>`).join('')}
 ${host && seats.length < 6 ? btn('bot', '<span>＋</span>Add bot', 'empty') : ''}</div>
 ${host && seats.length < 6 ? `<div class="row">Bot difficulty <select id="level">${['easy', 'medium', 'hard'].map((x) => '<option ' + (x === level ? 'selected' : '') + '>' + x + '</option>').join('')}</select></div>` : ''}
 </section><section class="panel council"><div class="eyebrow">Room code</div><h2 class="room">${code}</h2><p>${goals[mode]}</p>
 ${
   tv
     ? 'Waiting for the host…'
     : `<div class="row">${btn('invite', 'Copy link')}${btn('account', 'Invite friends')}${btn('tv', 'TV')}</div>
 <div class="divider">Your army</div><div class="palette">${colors.map((c, i) => `<button data-do="color-${i}" aria-label="${shades[i]}" title="${shades[i]}" style="--c:${c}" class="swatch ${seats[me].color === i ? 'chosen' : ''}" ${seats.some((p) => p.color === i) ? 'disabled' : ''}>${seats[me].color === i ? '✓' : ''}</button>`).join('')}</div>
 ${btn('edit', 'Change portrait', 'wide ghost')}
 ${host ? btn('start', 'Begin campaign &nbsp; →', 'primary wide', seats.length < 2) : '<p>Waiting for the host…</p>'}`
 }</section>`
}
let draft = [],
  draftKey = '',
  choice = null
const pool = () => (room.g.phase === 'setup' ? room.g.players[room.me]?.reserve : room.g.left)
const allocating = () => !room.g.claiming && myTurn() && ['deploy', 'setup'].includes(room.g.phase)
function plan() {
  const { g, me } = room
  const key = [room.code, me, g.phase, g.turn, g.round, pool()].join('/')
  if (key !== draftKey) {
    draftKey = key
    try {
      draft = JSON.parse(sessionStorage.getItem('risk/' + key)) || []
    } catch {
      draft = []
    }
    if (!Array.isArray(draft) || draft.length > pool() || draft.some((i) => g.board[i]?.owner !== me))
      draft = []
  }
  const allocation = g.board.map(() => 0)
  draft.forEach((i) => allocation[i]++)
  return allocation
}
function place(i) {
  if (room.g.players[room.me].cards.length >= 5) return cards()
  if (room.g.board[i].owner !== room.me) return notify('Choose one of your highlighted territories')
  to = i
  board.focus(i, true)
  draw()
}
function unguarded(allocation) {
  return room.g.board.flatMap((t, j) => (t.owner === room.me && !t.n && !allocation[j] ? [j] : []))
}
function adjust(delta) {
  if (!allocating() || to === null) return
  const allocation = plan(),
    missing = unguarded(allocation)
  if (delta > 0) {
    if (draft.length >= pool() || (pool() - draft.length <= missing.length && !missing.includes(to))) return
    draft.push(to)
  } else {
    const last = draft.lastIndexOf(to)
    if (last < 0) return
    draft.splice(last, 1)
  }
  sessionStorage.setItem('risk/' + draftKey, JSON.stringify(draft))
  if (!localStorage.noBuzz && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(12)
  audio('place')
  draw()
}
function briefing() {
  const { g, me } = room
  if (tv || g.phase !== 'setup' || !g.players[me].reserve) return
  const self = g.players[me]
  if (g.mode === 'mission' && !self.mission) {
    if (tab === 'draft') return
    open(
      `<div class="eyebrow">Private orders &nbsp; / &nbsp; 01</div><h2>What’s your secret mission?</h2><p>Pick one card. Only you can see your orders.</p>
   <div class="fan">${Array.from({ length: 5 }, (_, i) => `<button aria-label="Choose mission ${i + 1}" style="--i:${i - 2}" data-do="choose-${i}"><span>✦</span><strong>R</strong><span>✦</span></button>`).join('')}</div>`,
      'draft',
    )
  } else if (tab === 'draft') {
    const chosen = article.querySelectorAll('.fan button')[choice]
    if (chosen) chosen.classList.add('flipped')
    setTimeout(() => {
      if (tab === 'draft')
        open(
          `<div class="eyebrow">For your eyes only</div><h2>Your secret mission</h2><div class="mission reveal">♜<br>${esc(self.mission)}</div>${btn('brief', 'See my territories →', 'primary wide')}`,
          'reveal',
        )
    }, 420)
  } else if (!sheet.open && !sessionStorage.getItem('brief/' + room.code + '/' + me)) explain()
}
function explain() {
  const { g, me } = room
  open(
    `<div class="eyebrow">Field orders &nbsp; / &nbsp; 02</div><h2>Deploy your army</h2><p>${esc(g.players[me].mission || goals[g.mode])}</p>
 <div class="ordersIntro">${portrait(g.players[me])}<b>${num(g.board, me)} territories · ${pool()} reserves</b></div>
 <p>${g.claiming ? 'Take turns claiming one empty territory at a time.' : 'Your territories were dealt at random. Place at least one unit on each. Tap a highlighted land, then use − and + to set its army. Keep going until your reserves are empty.'}</p>
 <div class="values"><b>♟ 1<small>Infantry</small></b><b>♞ 5<small>Cavalry</small></b><b>♜ 10<small>Artillery</small></b></div>
 ${btn('understood', 'Place my armies →', 'primary wide')}`,
    'brief',
  )
}
function targets() {
  const { g, me } = room
  if (!myTurn()) return []
  if (g.claiming) return []
  if (allocating()) return g.board.flatMap((t, i) => (t.owner === me ? [i] : []))
  if (g.phase === 'move') return [g.battle.to]
  if (from === null) return g.phase === 'attack' ? sources() : []
  return info.links[from].filter((i) => (g.board[i].owner === me) === (g.phase === 'fortify'))
}
function pick(i, j) {
  if (animating) return
  if (room.g.claiming) {
    if (!myTurn()) return notify('Waiting for ' + room.seats[room.g.turn].name)
    if (room.g.board[i].owner !== -1) return notify('That land has already been claimed')
    return send('claim', { to: i, v: room.v })
  }
  if (!myTurn()) {
    board.focus(i)
    notify(land(i) + ' · ' + room.seats[room.g.board[i].owner].name)
    return
  }
  const { g, me } = room,
    t = g.board[i]
  if (allocating()) {
    return place(i)
  } else if (g.phase === 'attack' || g.phase === 'fortify') {
    if (from !== null && targets().includes(i) && j == null) {
      to = i
      n = Math.min(g.phase === 'attack' ? 3 : Infinity, g.board[from].n - 1)
    } else if (t.owner === me && t.n > 1) {
      if (g.phase === 'attack' && !sources().includes(i)) return notify('No enemy borders this army')
      from = i
      to = null
      if (j != null && j !== i) return pick(j)
    } else if (g.phase === 'attack' && t.owner !== me) {
      const valid = info.links[i].filter((id) => sources().includes(id))
      if (!valid.length) return notify('No adjacent army can attack here')
      if (from !== null) return notify('No direct route. Select another army first.')
      from = valid.sort((a, b) => g.board[b].n - g.board[a].n)[0]
      to = i
      n = Math.min(3, g.board[from].n - 1)
    } else return notify('Select an army of two or more on the front line')
  }
  draw()
}
function amount(min, max, action, label) {
  n = Math.min(max, Math.max(min, n))
  return `<div class="row">${max > min ? `<input aria-label="Quantity" id="qty" type="range" min="${min}" max="${max}" value="${n}">` : ''}<b id="amount">${n}</b>${btn(action, label, 'primary', animating)}${action === 'move' || action === 'defend' ? '' : btn('clear', '×')}</div>`
}
let repeatAttack = false,
  shake = false
async function toggleShake() {
  if (!window.DeviceMotionEvent) return notify('Motion sensing unavailable')
  if (
    !shake &&
    DeviceMotionEvent.requestPermission &&
    (await DeviceMotionEvent.requestPermission()) !== 'granted'
  )
    return notify('Motion permission declined')
  shake = !shake
  sheet.close()
  notify(shake ? 'Shake to roll after choosing a target' : 'Shake off')
}
window.addEventListener('devicemotion', (e) => {
  if (
    !shake ||
    animating ||
    busy ||
    sheet.open ||
    !(room?.g?.phase === 'defend' || (room?.g?.phase === 'attack' && to !== null)) ||
    document.hidden
  )
    return
  const a = e.acceleration
  if (a && Math.hypot(a.x, a.y, a.z) > 21) order(room.g.phase)
})
function sources() {
  const { g, me } = room
  return g.board.flatMap((t, i) =>
    t.owner === me && t.n > 1 && info.links[i].some((j) => g.board[j].owner !== me) ? [i] : [],
  )
}
const maritime = (i, j) => info.crossings.some((pair) => pair.includes(i) && pair.includes(j))
function strength(i) {
  const g = room.g
  const deployed = g.board.reduce((sum, t) => sum + (t.owner === i ? t.n : 0), 0)
  const reserve =
    g.phase === 'setup' ? g.players[i].reserve : g.phase === 'deploy' && g.turn === i ? g.left : 0
  const pending = i === room.me && allocating() ? draft.length : 0
  return { total: deployed + reserve, field: deployed + pending, reserve: reserve - pending }
}
function commander(i) {
  const g = room.g,
    p = g.players[i],
    s = strength(i)
  const lands = g.board.flatMap((t, j) => (t.owner === i ? [j] : []))
  const planned = i === room.me && allocating() ? plan() : []
  const count = (j) => g.board[j].n + (planned[j] || 0)
  open(
    portrait(p) +
      '<h2>' +
      name(i) +
      '</h2><div class="values"><b>' +
      s.total +
      '<small>Total units</small></b><b>' +
      s.field +
      '<small>On map</small></b><b>' +
      s.reserve +
      '<small>Reserves</small></b></div><p>' +
      lands.length +
      ' territories · ' +
      p.count +
      ' cards</p>' +
      lands
        .sort((a, b) => count(b) - count(a))
        .map((j) => btn('locate-' + j, land(j) + ' · ' + count(j), 'wide ghost'))
        .join(''),
    'commander',
  )
}
// Enumerate a single exchange, assuming the defender takes every available die.
const chances = new Map()
function rollPreview(red, blue) {
  const key = red * 10 + blue
  if (!chances.has(key)) {
    let hits = 0
    const outcomes = 6 ** (red + blue)
    for (let value = 0; value < outcomes; value++) {
      let k = value
      const dice = Array.from({ length: red + blue }, () => {
        const d = k % 6
        k = Math.floor(k / 6)
        return d
      })
      const a = dice.slice(0, red).sort((a, b) => b - a),
        b = dice.slice(red).sort((a, b) => b - a)
      if (a.some((d, i) => d > b[i])) hits++
    }
    chances.set(key, Math.round((100 * hits) / outcomes))
  }
  return chances.get(key) + '% chance to inflict a loss vs ' + blue + ' blue ' + (blue === 1 ? 'die' : 'dice')
}
function routeList() {
  const { g } = room
  return (
    '<div class="routes">' +
    targets()
      .sort((a, b) => Number(maritime(from, b)) - Number(maritime(from, a)))
      .map((j) =>
        btn(
          'pick-' + j,
          (maritime(from, j) ? '⚓ ' : '') + land(j) + ' · ' + g.board[j].n,
          maritime(from, j) ? 'seaLink' : '',
        ),
      )
      .join('') +
    '</div>'
  )
}
function draw() {
  const { g, me } = room
  const { phase, battle: b, board: map, turn } = g
  const active = myTurn()
  const acting = phase === 'defend' ? b.defender : turn
  if (allocating()) plan()
  $('status').innerHTML = g.players
    .map((p, i) =>
      btn(
        'stats-' + i,
        portrait(p) +
          `<span>${name(i)}<small>${strength(i).total} units · ${num(map, i)} lands</small></span>`,
        i === (phase === 'setup' && !g.claiming ? me : acting) ? 'active' : '',
      ),
    )
    .join('')
  let title = active ? 'Your turn' : name(acting),
    details = '',
    shown = g
  if (animating) {
    title = 'Battle in progress'
  } else if (phase === 'over') {
    title = 'Victory · ' + name(g.winner)
    details = btn('stats', 'Campaign results', 'primary')
  } else if (phase === 'setup' && active && g.mode === 'mission' && !g.players[me].mission) {
    title = 'Your orders await'
    details = btn('draft', 'Choose mission', 'primary')
  } else if (g.claiming) {
    const left = map.filter((t) => t.owner === -1).length
    title = active ? 'Claim a territory' : name(turn) + ' is choosing'
    details =
      '<small>' +
      left +
      ' unclaimed' +
      (tv ? '' : ' · ' + g.players[me].reserve + ' units in reserve') +
      '</small>' +
      (active ? btn('vacant', 'Choose by name', 'ghost') : '')
  } else if (phase === 'setup' && !active) {
    title = 'Gathering armies'
    details = g.players.filter((p) => !p.reserve).length + ' of ' + g.players.length + ' ready'
  } else if (phase === 'defend') {
    title = land(b.from) + ' → ' + land(b.to)
    details = `<div class="row"><b class="red">Red &nbsp; ${b.red.join(' · ')}</b>${active ? amount(1, Math.min(2, map[b.to].n), 'defend', 'Roll blue') : name(b.defender) + ' to defend'}</div>`
  } else if (!active)
    details =
      'Round ' +
      g.round +
      ' · ' +
      { deploy: 'Reinforcing', attack: 'Attacking', move: 'Advancing', fortify: 'Fortifying' }[phase]
  else if (allocating()) {
    const allocation = plan(),
      remaining = pool() - draft.length
    shown = { ...g, board: map.map((t, i) => ({ ...t, n: t.n + allocation[i] })) }
    const missing = unguarded(allocation)
    const count = to === null ? 0 : map[to].n + allocation[to]
    const locked = remaining <= missing.length && !missing.includes(to)
    title = to === null ? 'Choose a territory' : land(to)
    details =
      g.players[me].cards.length >= 5
        ? btn('cards', 'Trade a set first', 'primary')
        : '<div class="distribute"><small><b>' +
          remaining +
          '</b> in reserve' +
          (missing.length ? ' · ' + missing.length + ' empty' : '') +
          '</small>' +
          (to === null
            ? '<span>Tap a highlighted land</span>'
            : '<div class="counter">' +
              btn('less', '−', '', !allocation[to]).replace(
                '<button',
                '<button aria-label="Remove one unit"',
              ) +
              '<strong aria-live="polite">' +
              count +
              '</strong>' +
              btn('more', '+', '', !remaining || locked).replace(
                '<button',
                '<button aria-label="Add one unit"',
              ) +
              '</div>') +
          '<div class="actions">' +
          (to === null ? '' : btn('overview', 'Map', 'ghost')) +
          (missing.length
            ? btn('empty', 'Next empty', 'primary')
            : remaining
              ? btn('cycle', 'Next land')
              : btn('commit', 'Deploy', 'primary')) +
          '</div></div>'
  } else if (phase === 'move') {
    title = 'Advance into ' + land(b.to)
    details = amount(g.minMove, map[b.from].n - 1, 'move', 'Advance')
  } else {
    const attack = phase === 'attack'
    title =
      from === null
        ? attack
          ? 'Attack a neighbour'
          : 'Fortify once'
        : land(from) + (to === null ? ' → …' : ' → ' + land(to))
    details =
      to === null
        ? `<div class="row"><small>${from === null ? 'Tap or drag a stack of 2+' : attack ? 'Choose an enemy' : 'Choose a friendly neighbour'}</small>${from === null ? '' : btn('clear', '×')}${btn('next', attack ? 'Finish attacks' : 'End turn')}</div>`
        : amount(1, Math.min(map[from].n - 1, attack ? 3 : Infinity), phase, attack ? 'Roll red' : 'Fortify')
    if (attack) {
      if (from === null) {
        title = sources().length ? 'Choose an attacking army' : 'No available attacks'
        details =
          '<div class="row"><small>' +
          (sources().length ? 'Tap a lit stack or an enemy' : 'Fortify to prepare your next turn') +
          '</small>' +
          btn('next', 'Finish attacks') +
          '</div>'
      } else if (to === null) {
        title = land(from) + ' · ' + (map[from].n - 1) + ' available'
        details = routeList() + btn('clear', 'Change army', 'ghost')
      } else {
        title =
          land(from) + ' ' + map[from].n + (maritime(from, to) ? ' ⚓ ' : ' → ') + land(to) + ' ' + map[to].n
        details =
          '<small>' +
          name(map[to].owner) +
          ' defends · Ties favour blue</small><small class="odds" id="odds">' +
          rollPreview(n, Math.min(2, map[to].n)) +
          '</small>' +
          details
      }
    }
  }
  if ((animating || (phase === 'defend' && g.turn === me)) && repeatAttack)
    details = btn('stop', 'Stop auto-roll')
  $('orders').innerHTML = `<h3>${title}</h3>${details}`
  if ($('qty'))
    $('qty').oninput = (e) => {
      $('amount').textContent = n = +e.target.value
      if ($('odds')) $('odds').textContent = rollPreview(n, Math.min(2, map[to].n))
    }
  const current = $('status').querySelector('.active')
  if (current && $('status').scrollWidth > $('status').clientWidth)
    $('status').scrollLeft = current.offsetLeft - 65
  const rollButton = document.querySelector('[data-do="attack"], [data-do="defend"]')
  if (rollButton) {
    if (phase === 'attack') rollButton.insertAdjacentHTML('afterend', btn('auto', 'Repeat'))
    rollButton.style.touchAction = 'none'
    let y
    rollButton.onpointerdown = (e) => {
      y = e.clientY
      rollButton.setPointerCapture(e.pointerId)
    }
    rollButton.onpointerup = (e) => {
      if (y - e.clientY > 25) {
        rollButton.onclick = (e) => e.stopPropagation()
        order(phase)
      }
    }
  }
  $('nav').innerHTML =
    (tv
      ? ''
      : btn(
          'mission',
          '<i class="armyTotal">' +
            strength(me).total +
            ' units</i>Mission' +
            (g.players[me].progress == null ? '' : ' ' + g.players[me].progress + '%'),
        ) +
        btn('cards', '<i>♢</i>Cards · ' + g.players[me].cards.length) +
        btn('diplomacy', '<i>✉</i>Diplomacy')) + btn('menu', '<i>☰</i>Menu')
  shown = { ...shown, target: to, canDrag: active && ['attack', 'fortify'].includes(phase) ? me : -1 }
  if (phase === 'defend' && !animating) {
    board.update(g, b.from, [b.to])
    return
  }
  board.update(
    reenactment || shown,
    animating ? null : phase === 'move' ? b.from : (from ?? to),
    animating ? [] : targets(),
  )
}
async function order(type) {
  if (animating || !myTurn()) return
  const args = { n, v: room.v }
  if (from !== null) args.from = from
  if (to !== null) args.to = to
  await send(type, args)
}
function showBattle(b, blueOnly = false) {
  clearTimeout(homeTimer)
  animating = true
  if (b.redStack) {
    const map = room.g.board.slice()
    map[b.from] = { owner: b.attacker, n: b.redStack }
    map[b.to] = { owner: b.defender, n: b.blueStack }
    reenactment = { ...room.g, board: map }
  }
  draw()
  board.battle(b)
  const el = $('roll')
  el.innerHTML = '<div></div>' + land(b.from) + ' → ' + land(b.to)
  roll(el.firstChild, blueOnly ? { ...b, red: [] } : b).catch(() => {})
  const tray = el.firstChild
  setTimeout(() => {
    if (tray !== el.firstChild) return
    if (reenactment) {
      reenactment.board[b.from].n -= b.lostRed
      reenactment.board[b.to].n -= b.lostBlue
      board.update(reenactment, null, [])
    }
    el.lastChild.textContent =
      'Attack ' +
      b.red.join(' · ') +
      '  /  Defence ' +
      b.blue.join(' · ') +
      '  —  losses ' +
      b.lostRed +
      ' : ' +
      b.lostBlue
  }, 1250)
  homeTimer = setTimeout(() => {
    reenactment = null
    el.replaceChildren()
    if (tv || room.me === b.defender) board.home()
    animating = false
    const g = room.g
    if (
      repeatAttack &&
      myTurn() &&
      g.phase === 'attack' &&
      g.board[b.from].n > 1 &&
      !document.hidden &&
      !sheet.open
    ) {
      from = b.from
      to = b.to
      n = Math.min(3, g.board[from].n - 1)
      draw()
      order('attack')
    } else {
      repeatAttack = false
      if (
        blueOnly &&
        myTurn() &&
        g.phase === 'attack' &&
        g.board[b.from].n > 1 &&
        g.board[b.to].owner !== room.me
      ) {
        from = b.from
        to = b.to
        n = Math.min(3, g.board[from].n - 1)
      }
      draw()
    }
  }, 2460)
}
function flatBoard() {
  const el = $('surface')
  return {
    home() {
      el.firstChild.style.minWidth = '100%'
    },
    focus(i) {
      el.firstChild.style.minWidth = '850px'
      el.querySelectorAll('button')[i].scrollIntoView({ block: 'center', inline: 'center' })
    },
    battle() {},
    victory() {},
    update(g, s, t) {
      el.innerHTML =
        '<div class="flat">' +
        info.points
          .map(
            ([x, y], i) =>
              `<button data-do="pick-${i}" title="${land(i)}" class="${s === i || t.includes(i) ? 'target' : ''}" style="left:${100 * x}%;top:${100 * y}%;background:${colors[g.players[g.board[i].owner]?.color] || '#174755'}">${g.board[i].n || '+'}</button>`,
          )
          .join('') +
        '</div>'
    },
  }
}
function cards() {
  const hand = room.g.players[room.me].cards
  open(
    `<h2>Territory cards</h2><p>Trade three matching symbols or three different ones during deployment. Wild cards stand in for any symbol.</p><div class="row">${hand.map((id, i) => btn('card-' + i, id < 0 ? '★ Wild' : land(id) + '<br>·<br>' + ['Infantry', 'Cavalry', 'Artillery'][id % 3], 'card ' + (cardSet.includes(i) ? 'selected' : ''))).join('') || 'Conquer a territory to earn a card at turn end.'}</div>${btn('trade', 'Trade selected', 'primary wide', cardSet.length !== 3 || !myTurn() || room.g.phase !== 'deploy')}`,
    'cards',
  )
}
function diplomacy() {
  const { me, seats, pacts, chat } = room
  const others = seats.map((p, i) => i).filter((i) => i !== me && !seats[i].bot)
  if (!others.length)
    return open('<h2>Diplomacy</h2>Private dispatches are available between human commanders.')
  if (!others.includes(recipient)) recipient = others[0]
  const sent = pacts.some(([x, y]) => x === me && y === recipient),
    received = pacts.some(([x, y]) => x === recipient && y === me)
  const draft = $('draft')?.value || '',
    focus = document.activeElement?.id === 'draft'
  open(
    `<h2>Diplomacy</h2><div class="row">${others.map((i) => btn('talk-' + i, name(i), i === recipient ? 'selected' : '')).join('')}</div>
 <small>${sent && received ? 'Alliance active' : received ? 'Alliance offered' : sent ? 'Offer pending' : 'Private channel'} · Agreements are voluntary</small>
 <div class="row">${btn('pact', sent ? (received ? 'Break alliance' : 'Withdraw offer') : received ? 'Accept alliance' : 'Offer alliance')}</div>
 <div class="chat">${chat
   .filter((m) => m.from === recipient || m.to === recipient)
   .map((m) => `<p><b>${name(m.from)}</b> · ${esc(m.text)}</p>`)
   .join('')}</div>
 <input id="draft" maxlength="400" placeholder="Private message">${btn('post', 'Send to ' + name(recipient), 'primary wide')}`,
    'diplomacy',
  )
  $('draft').value = draft
  if (focus) $('draft').focus()
  $('draft').onkeydown = (e) => {
    if (e.key === 'Enter') dispatch('post')
  }
  article.querySelector('.chat').scrollTop = 1e6
}
async function stats() {
  const { log } = await fetchState({ type: 'history' })
  const contested = new Map()
  const rolls = room.seats.map(() => ({ sum: 0, count: 0, streak: 0, best: 0 }))
  for (const b of log) {
    contested.set(b.to, (contested.get(b.to) || 0) + 1)
    for (const [player, dice, losses, other] of [
      [b.attacker, b.red, b.lostRed, b.lostBlue],
      [b.defender, b.blue, b.lostBlue, b.lostRed],
    ]) {
      const line = rolls[player]
      line.sum += dice.reduce((a, v) => a + v, 0)
      line.count += dice.length
      line.streak = losses < other ? line.streak + 1 : 0
      line.best = Math.max(line.best, line.streak)
    }
  }
  const hottest = [...contested].sort((a, b) => b[1] - a[1])[0]

  const g = room.g
  open(
    '<h2>Army report</h2><p>Round ' +
      g.round +
      ' · ' +
      modes[g.mode] +
      '</p>' +
      g.players
        .map((p, i) => {
          const s = p.stats,
            owned = g.board.filter((t) => t.owner === i)
          return `<div class="line">${dot(p)}<b>${name(i)} ${g.winner === i ? '♛' : ''}</b> · ${owned.length} lands · ${owned.reduce((n, t) => n + t.n, 0)} troops</div><p><small>${s.battles} attacks · ${s.conquests} taken · ${s.kills} kills · ${s.losses} lost · ${p.count} cards${rolls[i].count ? '<br>Mean die ' + (rolls[i].sum / rolls[i].count).toFixed(2) + ' · Best streak ' + rolls[i].best : ''}</small></p>${g.phase === 'over' ? esc(p.mission) : ''}`
        })
        .join('') +
      (hottest ? '<p>Most contested · ' + land(hottest[0]) + ' (' + hottest[1] + ' rolls)</p>' : '') +
      '<h3>Continent bonuses</h3>' +
      info.regions.map((r) => r.name + ' +' + r.bonus).join(' · '),
  )
}
let archive
async function timeline() {
  archive = await fetchState({ type: 'history' })
  open(
    `<h2>War history</h2><div id="atlas"></div><label id="date"></label><input type="range" id="time" min="0" max="${archive.changes.length}" value="0">${btn('play', '▶ Play conquests', 'wide')}<h3 style="margin-top:20px">Battle replays</h3>${
      archive.log
        .map((b, i) =>
          btn(
            'replay-' + i,
            land(b.from) + ' → ' + land(b.to) + ' · ' + b.lostRed + ' / ' + b.lostBlue,
            'wide',
          ),
        )
        .reverse()
        .join('') || 'No battles yet.'
    }`,
    'history',
  )
  $('time').oninput = frame
  frame()
}
function frame() {
  const i = +$('time').value,
    owners = archive.initial.slice()
  for (const [, id, owner] of archive.changes.slice(0, i)) owners[id] = owner
  $('date').textContent = i
    ? 'Turn ' + archive.changes[i - 1][0] + ' · ' + land(archive.changes[i - 1][1])
    : 'Opening positions'
  $('atlas').innerHTML =
    '<div class="flat">' +
    info.points
      .map(
        ([x, y], j) =>
          `<i class="dot" style="position:absolute;left:${x * 100}%;top:${y * 100}%;transform:translate(-50%,-50%);--c:${colors[room.seats[owners[j]]?.color] || 'transparent'}"></i>`,
      )
      .join('') +
    '</div>'
}
function objective() {
  const { g, me } = room
  const self = g.players[me]
  if (g.mode === 'mission' && !self.mission) return briefing()
  const goal = self.goal || { count: g.mode === 'quick' ? 24 : g.board.length, min: 1 }
  const owns = (i) => g.board[i].owner === me
  let rows = ''
  function progress(label, have, total, id) {
    rows +=
      '<div class="progress"><div>' +
      esc(label) +
      ' · ' +
      have +
      ' / ' +
      total +
      '</div><progress max="' +
      total +
      '" value="' +
      have +
      '"></progress></div>'
    if (id >= 0) rows += btn('locate-' + id, 'Locate ' + land(id), 'ghost')
  }
  if (goal.ids) {
    for (const id of goal.ids) {
      const region = info.regions[id]
      progress(
        region.name,
        region.ids.filter(owns).length,
        region.ids.length,
        region.ids.find((i) => !owns(i)),
      )
    }
    if (goal.extra)
      progress(
        'Other continent',
        Number(info.regions.some((r, i) => !goal.ids.includes(i) && r.ids.every(owns))),
        1,
      )
  } else if (goal.color != null) {
    const target = g.players.findIndex((p) => p.color === goal.color)
    const left = num(g.board, target)
    progress(
      'Rival territories remaining',
      left,
      g.board.length,
      g.board.findIndex((t) => t.owner === target),
    )
  } else {
    progress(
      goal.min > 1 ? 'Garrisoned territories' : 'Territories held',
      g.board.filter((t, i) => owns(i) && t.n >= goal.min).length,
      goal.count,
    )
  }
  open(
    '<h2>' +
      modes[g.mode] +
      ' · ' +
      self.progress +
      '%' +
      '</h2><div class="mission">' +
      esc(self.mission || goals[g.mode]) +
      '</div>' +
      rows,
    'objective',
  )
}
let playback
async function dispatch(id) {
  const [type, index] = id.split('-'),
    i = +index
  switch (type) {
    case 'mode':
      $('mode').value = index
      $('goal').textContent = goals[index]
      document
        .querySelectorAll('.modes button')
        .forEach((b) => b.classList.toggle('selected', b.dataset.do === id))
      return
    case 'edit':
      return open(
        '<h2>Choose your commander</h2>' +
          (info.user ? btn('profile', 'Use account avatar') : '') +
          '<div class="faces">' +
          info.portraits
            .map((_, i) =>
              btn(
                'avatar-' + i,
                portrait({ color: room.seats[room.me].color, avatar: i }) + info.portraits[castId(i)],
                '',
                room.seats.some((p) => !p.portrait && p.avatar === i),
              ),
            )
            .join('') +
          '</div>',
      )
    case 'profile':
      sheet.close()
      return send('profile')
    case 'avatar':
      sheet.close()
      return send('avatar', { index: i })
    case 'draft':
      return briefing()
    case 'choose':
      if (choice !== null) return
      choice = i
      article.querySelectorAll('.fan button')[i].classList.add('picked')
      await send('choose', { slot: i })
      if (!room.g.players[room.me].mission) {
        choice = null
        article.querySelector('.picked')?.classList.remove('picked')
      }
      return
    case 'brief':
      return explain()
    case 'understood':
      sessionStorage.setItem('brief/' + room.code + '/' + room.me, '1')
      sheet.close()
      return
    case 'less':
      return adjust(-1)
    case 'more':
      return adjust(1)
    case 'overview':
      to = null
      board.home()
      return draw()
    case 'empty':
    case 'cycle': {
      const options = type === 'empty' ? unguarded(plan()) : targets()
      return place(options.find((j) => j > (to ?? -1)) ?? options[0])
    }
    case 'commit': {
      const key = draftKey
      await send(room.g.phase === 'setup' ? 'muster' : 'place', { allocation: plan(), v: room.v })
      if (!allocating() || draftKey !== key) {
        sessionStorage.removeItem('risk/' + key)
        board.home()
      }
      return
    }
    case 'in':
    case 'out':
      return board.zoom?.(type === 'in' ? 1.45 : 0.69)
    case 'tilt':
      return board.tilt?.()
    case 'menu':
      return open(
        '<h2>War council</h2><p>Room ' +
          room.code +
          '</p><div class="row">' +
          btn('stats', 'Armies') +
          btn('history', 'War history') +
          (tv ? btn('full', 'Fullscreen') : btn('tv', 'TV view') + btn('account', 'Friends')) +
          btn('guide', 'Field manual') +
          '</div><a class="btn wide" href="./">Return to lobby</a>',
      )
    case 'guide':
      return $('help').click()
    case 'defend':
      return order('defend')

    case 'shake':
      return toggleShake()
    case 'auto':
      repeatAttack = true
      return order('attack')
    case 'stop':
      repeatAttack = false
      draw()
      return
    case 'account':
      sheet.close()
      window.dispatchEvent(new Event('ark-open'))
      return
    case 'create':
    case 'join': {
      const player = $('name')?.value || info.user
      if (!player?.trim()) return notify('Enter your name')
      localStorage.riskName = player
      return send(type, { name: player, mode: $('mode').value, code: $('join').value.trim().toUpperCase() })
    }
    case 'return':
      return send('read', { code: localStorage.lastRisk })
    case 'watch':
      location.href = '?tv=' + encodeURIComponent($('join').value.trim().toUpperCase())
      return
    case 'invite': {
      const url = location.origin + '/risk/?room=' + room.code
      try {
        await navigator.clipboard.writeText(url)
        notify('Invite link copied')
      } catch {
        open('<p>' + esc(url) + '</p>')
      }
      return
    }
    case 'tv':
      window.open('?tv=' + room.code, '_blank', 'noopener')
      return
    case 'full':
      return document.documentElement.requestFullscreen?.()
    case 'color':
      return send(type, { color: i })
    case 'remove':
      return send(type, { index: i })
    case 'bot':
      return send(type, { level: $('level').value })
    case 'start':
      return send(type)
    case 'clear':
      from = to = null
      draw()
      return
    case 'attack':
    case 'move':
    case 'fortify':
    case 'next':
    case 'deploy':
      return order(type)
    case 'vacant':
      return open(
        '<h2>Claim a territory</h2>' +
          info.regions
            .map((region) => {
              const free = region.ids.filter((j) => room.g.board[j].owner === -1)
              return free.length
                ? '<h3>' +
                    esc(region.name) +
                    '</h3>' +
                    free.map((j) => btn('claim-' + j, land(j), 'ghost')).join('')
                : ''
            })
            .join(''),
        'vacant',
      )
    case 'claim':
      sheet.close()
      if (room.g.claiming) return pick(i)
      return
    case 'pick':
      return pick(i)
    case 'stats':
      return Number.isInteger(i) ? commander(i) : stats()
    case 'mission':
      return objective()
    case 'locate':
      sheet.close()
      board.focus(i)
      notify(land(i))
      return
    case 'cards':
      return cards()
    case 'card':
      if (cardSet.includes(i)) cardSet.splice(cardSet.indexOf(i), 1)
      else if (cardSet.length < 3) cardSet.push(i)
      return cards()
    case 'trade': {
      const cards = cardSet.slice()
      sheet.close()
      return send(type, { cards })
    }
    case 'talk':
      recipient = i
      $('draft').value = ''
      return diplomacy()
    case 'diplomacy':
      return diplomacy()
    case 'post': {
      const text = $('draft').value
      if (text.trim()) {
        $('draft').value = ''
        return send('chat', { text, to: recipient })
      }
      return
    }
    case 'pact':
      return send(type, { to: recipient })
    case 'history':
      return timeline()
    case 'play': {
      clearInterval(playback)
      $('time').value = 0
      frame()
      playback = setInterval(() => {
        if (tab !== 'history' || +$('time').value >= archive.changes.length) return clearInterval(playback)
        $('time').stepUp()
        frame()
      }, 420)
      return
    }
    case 'replay':
      sheet.close()
      return showBattle(archive.log[i])
  }
}
document.addEventListener('click', (e) => {
  const button = e.target.closest('[data-do]')
  if (button) dispatch(button.dataset.do).catch((e) => notify(e.message))
})
document.addEventListener('input', (e) => {
  const channel = e.target.dataset.volume
  if (channel) localStorage['risk' + channel] = e.target.value
})
$('help').onclick = () =>
  open(
    `<h2>Field manual</h2><p>Territories are dealt randomly. Place at least one unit on each of yours. Use Next empty to find the rest. Play a direct duel or bring up to six armies. Win by completing your objective, owning all 42 lands or taking 24 in Quick Conquest.</p><h3>1 · Reinforce</h3><p>Trade sets, then select a territory and use − and + to allocate your units. Earn one army per three lands, at least three, plus continent bonuses.</p><h3>2 · Attack</h3><p>Fine dotted routes cross the sea. Tap a lit stack to see every attack route, including the Pacific crossing, or tap an enemy to choose the strongest adjacent force. Choose up to three dice, then tap or flick Roll dice upwards. Repeat keeps rolling against that neighbour until stopped, conquered or down to one army. After red rolls, the defender chooses and rolls up to two blue dice. Compare highest pairs, ties favour defence. Advance after victory.</p><h3>3 · Fortify</h3><p>Move once to an adjacent friendly territory or end your turn. Earn a card if you took land. Trade at five cards.</p><p>Drag to pan, pinch to zoom and twist to rotate. Shift-drag to tilt on desktop. Tap ⌖ to reset. Open TV on another device using the same room code. Sign in before joining to resume on another device.</p>${['Music', 'Effects'].map((channel) => `<label>${channel}<input type="range" min="0" max="100" value="${Number(localStorage['risk' + channel] ?? 80)}" data-volume="${channel}"></label>`).join('')}<label>Feedback</label>${btn('shake', shake ? 'Disable shake' : 'Shake to roll')} ${btn('buzz', localStorage.noBuzz ? 'Enable vibrations' : 'Mute vibrations')}`,
  )
$('home').onclick = () => board.home()
$('sound').onclick = () => soundToggle($('sound'))
document.addEventListener('click', (e) => {
  if (e.target.dataset.do === 'buzz') {
    if (localStorage.noBuzz) delete localStorage.noBuzz
    else localStorage.noBuzz = '1'
    sheet.close()
  }
})
async function init() {
  info = await fetchState({ type: 'info' })
  try {
    board = createBoard(
      $('surface'),
      info.points,
      colors,
      (...args) => {
        if (room?.g) pick(...args)
      },
      info.names,
      info.links,
      true,
      info.crossings,
    )
  } catch (e) {
    console.warn(e)
    board = flatBoard()
  }
  sheet.addEventListener('cancel', (e) => {
    if (tab === 'draft' || tab === 'reveal') e.preventDefault()
  })
  if (tv) {
    document.body.classList.add('tv')
    await send('read', { code: params.get('tv') })
    if (!room)
      $('desk').innerHTML =
        '<div class="panel">Room unavailable. <a href="./">Enter a different code</a></div>'
  } else {
    startPage()
    if (params.has('room')) await send('read', { code: params.get('room').toUpperCase() }, true)
    const script = document.createElement('script')
    script.src = '/account.js'
    document.body.append(script)
  }
  setInterval(() => {
    if (room && !busy && !document.hidden) send('read', {}, true)
  }, 650)
}
init().catch((e) => notify(e.message))
