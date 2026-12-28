import * as classic from './classic.js'
import { shiftRules, ticket, front, routeHint, shiftPanel } from './shift.js'
import { shift, stopName } from './common.js'
import { cityText, colours, paints, nodes, jobs, label, esc, icon, flatMap, data } from './common.js'
const $ = (s) => document.querySelector(s)
const main = $('main'),
  header = $('header'),
  dialog = $('dialog'),
  table = $('#table'),
  camera = $('#camera')
const root = '/destination-london/'
const storage = 'destination-london:'
const get = (k) => localStorage.getItem(storage + k)
const set = (k, v) => localStorage.setItem(storage + k, v)
let travelling = false,
  routeId,
  journey = Promise.resolve()
const plan = () => g?.plans?.find((x) => x.id === routeId) || g?.plans?.[0]
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
async function animateRoll(roll) {
  travelling = true
  const timer = document.createElement('div')
  timer.className = 'journey'
  timer.role = 'status'
  timer.textContent = g.players[roll.seat].name + ' rolls…'
  $('.dock')?.append(timer)
  try {
    if (!flat()) scene?.rollDie(roll.die, roll.faces)
    for (let i = 0; i < 4; i++) {
      await sleep(215)
      fx('tap')
    }
    await sleep(190)
  } finally {
    timer.remove()
    travelling = false
  }
}
async function animateRide(ride) {
  travelling = true
  const p = g.players[ride.seat]
  const timer = document.createElement('div')
  timer.className = 'journey'
  timer.role = 'status'
  $('.dock')?.append(timer)

  const start = performance.now()
  const until = (t) => sleep(document.hidden ? 0 : Math.max(0, start + t - performance.now()))
  const j = jobs[ride.job]
  const status = document.createElement('span')
  const show = (text) => {
    status.textContent = text
  }
  timer.replaceChildren(status)
  show(p.name + ' sets off')
  if (j && !g.shift) timer.insertAdjacentHTML('beforeend', routeCard(j.id))
  try {
    if (!flat()) scene?.travel(ride)
    let delay = 0
    const count = (i) =>
      (!ride.die
        ? p.name + ' · Express fare'
        : ride.flex
          ? p.name + ' · Bonus drive'
          : p.name + ' rolled ' + (ride.faces?.join(' + ') || ride.die)) +
      ' · ' +
      i +
      ' / ' +
      ride.steps.length +
      ' squares'
    if (g.classic) {
      const meter = document.createElement('progress')
      meter.max = ride.steps.length
      meter.value = 0
      timer.append(meter)
    }
    show(count(0))
    await until(delay)
    for (let i = 0; i <= ride.steps.length; i++) {
      if (i > 0) {
        delay += 500
        await until(delay)
        show(count(i))
        if (g.classic) timer.lastElementChild.value = i
        fx('drive')
        if (flat()) drawMap(ride.seat, ride.steps[i - 1])
      }
      if (i === ride.pickup) {
        show('Passenger aboard · Next stop ' + label(j.dropoff))
        delay += 650
        fx('paid')
        await until(delay)
      }
    }
    if (g.shift && ride.receipts.length) {
      timer.classList.add('settled')
      timer.innerHTML =
        '<div class="receipt"><strong>' +
        (ride.event
          ? 'Traffic light · ' + esc(ride.event.name)
          : ride.delivered
            ? 'Fare paid'
            : 'Taxi rank') +
        '</strong><div>' +
        ride.receipts.map(esc).join('<br>') +
        '</div></div>'
      delay += 1450
    } else if (ride.delivered) {
      timer.innerHTML = '<div><strong>Fare complete</strong>' + routeCard(ride.job) + '</div>'
      delay += 840
    } else if (ride.steps.length && nodes[ride.steps.at(-1)]) {
      show('Arrived at ' + label(ride.steps.at(-1)))
    }

    await until(delay + 520)
  } finally {
    scene?.finishRide()
    timer.remove()
    travelling = false
  }
}
let g = null,
  ws,
  pending,
  retry = 0,
  active,
  scene,
  unavailable = false,
  collapsed = false,
  selected,
  sound,
  toastTimer
const settings = {
  sound: get('sound') !== '0',
  haptic: get('haptic') === '1',
  follow: get('follow') === '1',
  flat: get('flat') === '1',
  motion: get('motion') ? get('motion') === '1' : !matchMedia('(prefers-reduced-motion: reduce)').matches,
}
let avatar = Number(get('avatar')) || 0,
  colour = Number(get('colour')) || 0
const btn = (act, title, ico = '', cls = '', attrs = '') =>
  `<button data-ui="${act}" class="${cls}" ${attrs}>${icon(ico)}${title}</button>`
const tool = (act, name, ico) => btn(act, '', ico, 'tool', `aria-label="${name}" title="${name}"`)
const face = (p) =>
  `<img class="avatar" alt="" src="/avatars/${p.avatar.id}?v=${p.avatar.revision || 1}" style="border-color:${colours[p.colour]}">`
const who = (p) => face(p) + '<b>' + esc(p.name) + '</b>'
const mine = () => g?.players[g.me]
const turn = () => g?.me >= 0 && g.actor === g.me && !g.paused
const host = () => g && g.me === g.host
const flat = () => settings.flat || unavailable
const title = '<span class="wordmark">Destination <em>London</em></span>'
const pin = (id) => btn('inspect:' + id, label(id), 'pin')
function notify(text) {
  if (dialog.open) {
    let line = dialog.querySelector('.error')
    if (!line) {
      line = document.createElement('p')
      line.className = 'error'
      line.role = 'alert'
      dialog.append(line)
    }
    line.textContent = text
    return
  }
  const el = $('#toast')
  clearTimeout(toastTimer)
  el.textContent = text
  el.hidden = false
  toastTimer = setTimeout(() => (el.hidden = true), 3400)
}
function fx(event) {
  if (settings.haptic) navigator.vibrate?.(12)
  if (!settings.sound || !sound) return
  const now = sound.currentTime
  const oscillator = sound.createOscillator(),
    vol = sound.createGain()
  oscillator.type = 'sine'
  oscillator.frequency.setValueAtTime(event === 'paid' ? 1050 : event === 'drive' ? 210 : 530, now)
  oscillator.frequency.exponentialRampToValueAtTime(event === 'paid' ? 1480 : 105, now + 0.085)
  vol.gain.setValueAtTime(0.065, now)
  vol.gain.exponentialRampToValueAtTime(0.0001, now + 0.14)
  oscillator.connect(vol).connect(sound.destination)
  oscillator.start()
  oscillator.stop(now + 0.15)
}
let clearExhibit
function showLandmark(id) {
  if (!g?.classic || !data.classic.squares[id]?.building || flat()) return showStop(id, true)
  const name = data.classic.squares[id].label
  modal(
    'exhibit',
    name,
    '<div class="exhibit" tabindex="0" aria-label="Rotate model with a drag or the arrow keys"></div>' +
      '<small>Drag to rotate</small><div class="row">' +
      btn('inspect:' + id, 'Stop details', '', 'grow') +
      btn('focus:' + id, 'Find on board', 'focus', 'gold grow') +
      '</div>',
  )
  try {
    clearExhibit = scene.exhibit(dialog.querySelector('.exhibit'), name)
  } catch (e) {
    console.warn('Close-up unavailable', e)
    dialog.close()
    scene.control('building', id)
  }
}
function modal(name, heading, body) {
  clearExhibit?.()
  clearExhibit = null
  pressedBackdrop = false
  dialog.dataset.kind = name
  dialog.innerHTML =
    '<div class="modalhead"><h2>' + heading + '</h2>' + tool('close', 'Close', 'close') + '</div>' + body
  dialog.setAttribute('aria-label', heading)
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
dialog.addEventListener('close', () => {
  if (dialog.open) return
  clearExhibit?.()
  clearExhibit = null
  selected = null
  scene?.select(null)
  if (turn() && plan() && !travelling) scene?.showRoute(plan().via)
  if (flat()) drawMap()
})
let pressedBackdrop = false
dialog.addEventListener('pointerdown', (e) => {
  pressedBackdrop = e.target === dialog
})
dialog.addEventListener('click', (e) => {
  if (pressedBackdrop && e.target === dialog) {
    const r = dialog.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close()
  }
})
function connect(input) {
  if (ws?.readyState === 0 || ws?.readyState === 1) return
  active = input
  const socket = (ws = new WebSocket(
    (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + root + 'ws',
  ))
  $('#status').textContent = g ? 'Reconnecting…' : 'Connecting…'
  let joined = false
  socket.onopen = () => socket.send(JSON.stringify(input))
  socket.onmessage = (e) => {
    journey = journey
      .then(() => receive(e))
      .catch((err) => {
        console.error(err)
        notify('Reconnecting to the table.')
        socket.close()
      })
  }
  async function receive(e) {
    if (ws !== socket) return
    const m = JSON.parse(e.data)
    if (m.token) {
      set(m.code, m.token)
      active = { action: 'resume', code: m.code, token: m.token }
    }
    if (m.ack === pending?.request && pending) pending = null
    if (m.error) {
      notify(m.error)
      pending = null
      if (!joined) {
        active = null
        socket.close()
        $('#status').textContent = ''
        if (input.action === 'resume') {
          localStorage.removeItem(storage + 'recent')
          g = null
          render()
        }
        if (!dialog.open) setup('join', input.code)
      }
      return
    }
    if (!m.state) return
    joined = true
    retry = 0
    const prev = g
    const { ride, roll } = m.state
    if (
      prev &&
      roll &&
      !roll.flex &&
      roll.number !== prev.roll?.number &&
      settings.motion &&
      !document.hidden
    ) {
      await animateRoll(roll)
      if (ws !== socket) return
    }
    if (prev && ride && ride.number !== (prev.ride?.number || 0) && settings.motion && !document.hidden) {
      await animateRide(ride)
      if (ws !== socket) return
    }
    if (roll?.number !== prev?.roll?.number) routeId = undefined
    g = m.state
    $('#status').textContent = ''
    active =
      g.me < 0 ? { action: 'watch', code: g.code } : { action: 'resume', code: g.code, token: get(g.code) }
    if (!prev) {
      dialog.close()
      history.replaceState(null, '', root + '?' + (g.me < 0 ? 'watch' : 'join') + '=' + g.code)
      if (g.me >= 0) set('recent', g.code)
    }
    if (g.phase === 'results' && get('recent') === g.code) localStorage.removeItem(storage + 'recent')
    if (prev && g.rev !== prev.rev) {
      const p = g.players[prev.actor]
      if (p && p.score > prev.players[prev.actor].score) {
        fx('paid')
        if (!g.shift && (!g.street || !settings.motion))
          notify(p.name + '  +' + (p.score - prev.players[prev.actor].score) + ' points')
      } else fx(p && p.node !== prev.players[prev.actor].node ? 'drive' : 'tap')
      if (prev.phase !== g.phase || prev.actor !== g.actor || g.roll || g.offer) collapsed = false
      if (
        ['confirm', 'action'].includes(dialog.dataset.kind) ||
        (dialog.dataset.kind === 'card' &&
          g.shift &&
          prev.players[g.me]?.hand?.includes(dialog.dataset.id) &&
          !mine()?.hand.includes(dialog.dataset.id)) ||
        (dialog.dataset.kind === 'card' &&
          !g.shift &&
          (dialog.dataset.id !== mine()?.job || prev.players[prev.me]?.onboard !== mine()?.onboard))
      )
        dialog.close()
    }
    if (
      g.shift &&
      prev &&
      ride &&
      ride.number !== prev.ride?.number &&
      !settings.motion &&
      ride.receipts.length
    )
      notify(g.players[ride.seat].name + ' ' + ride.receipts.join(' · '))
    if (pending && pending.socket !== socket) {
      pending.socket = socket
      socket.send(JSON.stringify(pending.cmd))
    }
    render()
    if (g.shift && settings.motion && mine()?.hand) {
      for (const el of main.querySelectorAll('.hand .ticket')) {
        if (!prev?.players[g.me]?.hand?.includes(el.dataset.ui.slice(5))) el.classList.add('dealt')
      }
    }
    if (g.offer && turn() && dialog.open && !g.paused) dialog.close()
    if (g.phase === 'results' && prev?.phase !== 'results') results()
    else if (dialog.open && dialog.dataset.kind === 'players') players()
  }
  socket.onclose = (e) => {
    if (socket !== ws || !active) return
    if (e.code === 4001) {
      active = null
      if (get('recent') === g?.code) localStorage.removeItem(storage + 'recent')
      location.replace(root)
      return
    }
    $('#status').textContent = 'Reconnecting…'
    setTimeout(
      () => {
        if (active && ws === socket) connect(active)
      },
      Math.min(8000, 500 * 2 ** retry++),
    )
  }
}
function send(action, extra = {}) {
  if (travelling) return
  if (ws?.readyState !== 1 || !g) return notify('Reconnecting. Try again shortly.')
  if (pending) return notify('Waiting for the table…')
  const request = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
  const cmd = { action, rev: g.rev, request, ...extra }
  pending = { request, cmd, socket: ws }
  ws.send(JSON.stringify(cmd))
  dialog.close()
}
function home() {
  header.innerHTML =
    '<a href="/">' +
    icon('back') +
    'Game Room</a><div class="row">' +
    tool('account', 'Profile and friends', 'person') +
    tool('sound', 'Toggle sound', settings.sound ? 'sound' : 'mute') +
    tool('settings', 'Settings', 'tune') +
    '</div>'
  const code = /^[A-Z0-9]{6}$/.test(get('recent')) ? get('recent') : null
  main.innerHTML = `<section class="hero">
 <div class="crest"><i></i><img src="/destination-london/cab.svg" alt=""><i></i></div>
 <h1>Destination <span>London</span></h1><div class="strap">Where to Guv?</div>
 <div class="facts">${icon('people')} 2–6 players <i></i> ${icon(data.classic ? 'dice' : 'clock')} ${data.classic ? 'Classic board' : 'River shift'}</div>
 <div class="stack">${code ? btn('resume', 'Resume ' + esc(code), 'play', 'gold') : ''}
 ${btn('create', 'Create room', 'plus', code ? 'glass' : 'gold')}
 <div class="split">${btn('join', 'Join room', 'key', 'glass')}${btn('solo', 'Play solo', 'person', 'glass')}</div>
 </div>${btn('rules', 'How to play', 'book', 'plain')}
 </section>`
}
function setup(mode, code = '') {
  const join = mode === 'join'
  const name = window.arkUser || get('name') || ''
  modal(
    'setup',
    join ? 'Join room' : mode === 'solo' ? 'Play solo' : 'Create room',
    `<form id="setup" data-mode="${mode}">
 ${join ? '<label>Room code<input name="code" value="' + esc(code || '') + '" required minlength="6" maxlength="6" placeholder="ABC123" autocapitalize="characters"></label>' : ''}
 <label>Driver name<div class="row">${window.arkUser ? '<img alt="" class="avatar" src="/avatars/' + window.arkAvatar?.id + '">' : '<button type="button" data-ui="avatar" class="portrait" aria-label="Change avatar"><img class="avatar" alt="" src="/avatars/' + avatar + '"></button>'}<input name="driver" placeholder="Your name" maxlength="20" value="${esc(name)}" ${window.arkUser ? 'readonly' : ''} required></div></label>
 <label>Choose your taxi</label><div class="paints">${swatches(colour)}</div>
 ${join ? '' : '<fieldset class="edition"><legend>Game</legend>' + (data.classic ? '<label><input type="radio" name="gameMode" value="classic" checked> Classic · London board</label>' : '') + '<label><input type="radio" name="gameMode" value="shift" ' + (data.classic ? '' : 'checked') + '> River shift · Private destinations</label><label><input type="radio" name="gameMode" value="dispatch"> Dispatch · Eight rounds</label></fieldset>'}
 <button type="submit" class="gold wide">${join ? 'Join as driver' : mode === 'solo' ? 'Start game' : 'Create room'} ${icon('right')}</button>
 ${join ? '<button type="button" data-ui="watch" class="plain wide">Watch as spectator</button>' : ''}</form>`,
  )
}
function swatches(current) {
  return colours
    .map(
      (c, i) =>
        `<button type="button" data-ui="paint:${i}" title="${paints[i]}" aria-label="${paints[i]}" aria-pressed="${i === current}" style="--paint:${c}" ${g?.players.some((p) => p.colour === i) && current !== i ? 'disabled' : ''}>${i === current ? icon('check') : i + 1}</button>`,
    )
    .join('')
}
dialog.onsubmit = (e) => {
  e.preventDefault()
  const form = e.target
  const name = form.driver.value.trim(),
    mode = form.dataset.mode
  if (!name) return form.driver.focus()
  set('name', name)
  set('colour', colour)
  set('avatar', avatar)
  const code = form.elements.code?.value.trim().toUpperCase()
  connect({
    action: mode === 'join' ? 'join' : 'create',
    street: true,
    classic: form.elements.gameMode?.value === 'classic',
    shift: form.elements.gameMode?.value === 'shift',
    code,
    name,
    colour,
    avatar,
    solo: mode === 'solo',
    token: code ? get(code) : null,
  })
}
function roster(lobby = false) {
  return g.players
    .map(
      (p, i) =>
        `<div class="driver ${g.actor === i ? 'active' : ''}">${face(p)}<div class="grow"><b>${esc(p.name)}${i === g.me ? ' · You' : ''}</b><small>${p.bot ? 'Bot · ' : !p.online ? 'Offline · ' : ''}${lobby ? (g.host === i ? 'Host' : p.ready ? 'Ready' : 'Choosing a taxi') : p.out ? 'Out of play' : g.shift ? stopName(p.node) + ' · ' + p.fuel + ' fuel · ' + p.handCount + ' left' : label(p.node) + ' · ' + p.credits + ' credits · ' + p.completed + ' jobs'}</small></div>${lobby ? (host() && i !== g.me ? tool('remove:' + i, 'Remove ' + esc(p.name), 'close') : '') : btn('locate:' + i, g.shift ? '£' + p.score : p.score + ' pts', 'focus', 'plain')}</div>`,
    )
    .join('')
}
function lobby() {
  main.innerHTML = `<div class="lobby panel"><small>PRIVATE ROOM · ${g.classic ? 'CLASSIC' : g.shift ? 'RIVER SHIFT' : 'DISPATCH'}</small><div class="between"><h2 class="code">${g.code}</h2><div class="row">${tool('copy', 'Copy link', 'copy')}${btn('share', 'Invite', 'share')}</div></div>
 ${roster(true)}
 ${mine() ? '<div class="paints">' + swatches(mine().colour) + '</div>' : '<p>Watching the lobby</p>'}
 <div class="row">${host() ? (g.players.length < 6 ? btn('bot', 'Add bot', 'plus') : '') + btn('start', 'Start game', 'play', 'gold grow') : mine() ? btn('ready', mine().ready ? 'Ready · undo' : 'Ready', 'check', 'gold grow') : ''}</div>
 ${btn('account', 'Game Room friends', 'people', 'plain wide')}</div>`
}
function routeCard(id) {
  if (g.shift) return ticket(g, id)
  const j = jobs[id]
  return `<button class="ticket" data-ui="card:${id}"><small>${mine()?.job === id ? 'MY FARE' : g.estimates?.[id] ? (g.estimates[id].pickup === 0 ? 'PICK UP HERE' : g.estimates[id].pickup + ' PIPS AWAY') : 'FARE ' + id.slice(1)} <strong>+${j.credits} cr</strong></small><span>${label(j.pickup)}</span><span>${icon('right')}${label(j.dropoff)}</span></button>`
}
function inspect(id) {
  if (g.shift) {
    selected = jobs[id].dropoff
    scene?.select(selected)
    modal('card', 'Destination card', front(g, id, btn, tool, g.classic && !flat() && !!scene))
    dialog.dataset.id = id
    return
  }
  const j = jobs[id],
    index = g.market.indexOf(id)
  if (!j) return
  selected = mine()?.job === id && mine().onboard ? j.dropoff : j.pickup
  scene?.select(selected)
  modal(
    'card',
    mine()?.job === id ? 'My destination' : 'Destination card',
    `<article class="fare"><small>DESTINATION LONDON · ${id}</small>
 <small>Pick up</small>${pin(j.pickup)}<small>Drop off</small>${pin(j.dropoff)}
 <hr><b>${j.credits} credits</b> + 3 completion points<p>${mine()?.job === id ? (mine().onboard ? 'Passenger aboard · Deliver to ' : 'Collect at ') + label(selected) : g.estimates?.[id] ? 'From your taxi · ' + g.estimates[id].pickup + ' pips to collect, then ' + g.estimates[id].trip + ' to deliver under current conditions.' : 'Fare ' + id + ' · ' + j.base_distance + ' road links'}</p></article>
 <div class="row">${index >= 0 ? tool('prev', 'Previous job', 'back') : ''}${turn() && g.phase === 'dispatch' && index >= 0 ? btn('reserve:' + id, 'Reserve job', 'check', 'gold grow') : btn('close', 'Back to board', '', 'grow')}${index >= 0 ? tool('next', 'Next job', 'right') : ''}</div>`,
  )
  dialog.dataset.id = id
}
let swipe
dialog.onpointerdown = (e) => (swipe = e.clientX)
dialog.onpointerup = (e) => {
  if (dialog.dataset.kind === 'card' && Math.abs(e.clientX - swipe) > 50) {
    const step = e.clientX < swipe ? 1 : -1
    // Keep the touched element mounted until the browser dispatches touchend.
    requestAnimationFrame(() => {
      if (dialog.open && dialog.dataset.kind === 'card') browse(step)
    })
  }
}
function browse(step) {
  const cards = g.shift ? mine()?.hand || [] : g.market
  const i = cards.indexOf(dialog.dataset.id)
  if (i >= 0) inspect(cards[(i + step + cards.length) % cards.length])
}
function routeName(route) {
  if (g.classic) return route.directions.map(label).join(' → ')
  const legs = route.directions.map(label).join(' → ')
  return (nodes[route.to] ? 'To ' : 'Towards ') + legs
}
function routeDetail(route) {
  if (g.shift) return routeHint(route)
  const count = route.via.length
  const driver = g.players[g.actor],
    job = jobs[driver.job]
  const next = driver.onboard || driver.node === job?.pickup ? 'drop-off' : 'pickup'
  const end =
    route.remaining === 0
      ? route.to === job?.pickup
        ? ' · Pick up'
        : ' · Drop off'
      : route.remaining != null
        ? ' · ' + route.remaining + ' to ' + next
        : ''
  return count + (count === 1 ? ' square' : ' squares') + end
}
function routeList(routes) {
  return (
    '<div class="routes">' +
    routes
      .map((o) =>
        btn(
          'via:' + o.id,
          esc(routeName(o)) + '<small>' + routeDetail(o) + '</small>',
          '',
          plan()?.id === o.id ? 'gold' : 'secondary',
        ),
      )
      .join('') +
    '</div>'
  )
}
function streetControls(p, chosen) {
  if (g.classic) return classic.controls(g, p, chosen, btn)
  if (!turn()) return '<span>' + esc(p.name) + ' · ' + label(p.node) + '</span>'
  if (!chosen) return btn('roll', 'Roll die', 'dice', 'gold dice')
  return (
    btn('route', 'Routes (' + g.plans.length + ')', 'map', 'secondary') +
    btn('drive', 'Drive ' + chosen.via.length, 'right', 'gold')
  )
}
function gameplay() {
  if (g.shift) {
    const [head, body] = shiftPanel(g, {
      btn,
      tool,
      face,
      title,
      chosen: plan(),
      turn: turn(),
      host: host(),
      collapsed,
      controls: streetControls,
    })
    header.innerHTML = head
    main.innerHTML = body
    return
  }
  const p = g.players[g.actor],
    dispatch = g.phase === 'dispatch',
    job = jobs[p?.job]
  const actions = g.options.filter((o) => o.to),
    service = g.options.find((o) => ['pickup', 'dropoff'].includes(o.action))
  const offer = dispatch && turn()
  const destination = job && label(p.onboard ? job.dropoff : job.pickup)
  const chosen = plan()
  const instructions = g.roll
    ? turn()
      ? routeName(chosen)
      : 'Choosing a route'
    : g.street && g.phase === 'travel'
      ? job
        ? p.onboard || job.pickup === p.node
          ? 'Take to ' + label(job.dropoff)
          : 'Collect at ' + destination
        : 'Roll to travel'
      : dispatch
        ? 'Choose a job'
        : service
          ? (service.action === 'pickup' ? 'Pick up' : 'Drop off') + ' at ' + destination
          : job
            ? (p.onboard ? 'Drop off at ' : 'Pick up at ') + destination
            : 'Move or end turn'
  const condition = btn('condition', esc(g.condition.name), 'card', 'condition')
  header.innerHTML =
    '<div class="row">' +
    btn('menu', title, 'menu', 'brand', 'aria-label="Destination London menu"') +
    '</div><div class="row">' +
    condition +
    btn('players', 'Round ' + g.round + '/8', 'people', 'round') +
    '</div>'
  if (g.phase === 'results') {
    main.innerHTML = btn('results', 'View results', 'people', 'gold finished')
    return
  }
  main.innerHTML = `<div class="dock">
 <div class="turn between">${face(p)}<div class="grow" aria-live="polite"><small>${turn() ? 'Your turn' : esc(p.name) + (p.online ? '' : ' · Offline')} · ${g.roll ? 'Rolled ' + g.roll.die + (turn() && chosen.remaining === 0 ? (chosen.to === job?.pickup ? ' · Pick up' : ' · Drop off') : '') : g.phase}</small><b>${instructions}</b></div>
 ${dispatch || g.street ? '' : '<div class="ap">' + g.ap + ' AP<div>' + [1, 2, 3, 4].map((i) => '<i class="' + (i <= g.ap ? 'on' : '') + '"></i>').join('') + '</div></div>'}
 ${tool('collapse', collapsed ? 'Expand controls' : 'Collapse controls', collapsed ? 'up' : 'down')}</div>
 ${
   collapsed
     ? ''
     : `<div class="controls">
 ${
   dispatch
     ? '<div class="offers">' + g.market.map(routeCard).join('') + '</div>'
     : g.street
       ? `<div class="moves street">
       ${streetControls(p, chosen)}
     </div>`
       : `
 ${job ? routeCard(p.job) : ''}
 <div class="moves">${actions.map((o) => btn('move:' + o.to, label(o.to) + ' <strong>' + o.cost + '</strong>', '', 'move')).join('')}
 ${service ? btn(service.action, (service.action === 'pickup' ? 'Pick up' : 'Drop off') + ' · 1 AP', 'person', 'gold') : ''}
 ${!turn() ? '<span>' + esc(p.name) + ' · ' + label(p.node) + '</span>' : ''}</div>`
 }
 ${g.street && mine()?.job ? routeCard(mine().job) : ''}
 <div class="actions">
 ${mine() ? btn('dashboard', mine().score + ' pts', 'person', 'plain') : btn('players', 'Watching', 'people', 'plain')}
 ${offer ? btn('pass', 'Pass', '', 'secondary') : turn() && !g.street ? btn('end', 'End turn', '', 'secondary') : host() && g.skip ? btn('skip', 'Skip offline turn') : btn('log', 'Turn log', 'book', 'plain')}
 </div></div>`
 }
 </div>
 ${g.paused ? '<div class="paused panel"><h2>Game paused</h2>' + (host() ? btn('resumeGame', 'Resume', 'play', 'gold') : 'Waiting for the host') + '</div>' : ''}`
}
function drawMap(seat, node) {
  const game = node ? { ...g, players: g.players.map((p, i) => (i === seat ? { ...p, node } : p)) } : g
  $('#flat').innerHTML =
    g?.classic && g.round
      ? classic.map(game, selected, turn() ? plan()?.via : [])
      : flatMap(g?.round ? game : null, selected, turn() ? plan()?.via : [])
}
function render() {
  main.dataset.revision = g?.rev || 0
  const inGame = !!g?.round
  document.body.className =
    (inGame ? 'playing' : g ? 'waiting' : 'welcome') +
    (flat() ? ' flat' : '') +
    ((g?.classic ?? data.classic) ? ' classic' : '')
  window.arkRoom = g?.phase === 'lobby' && mine() ? { game: 'destination-london', code: g.code } : null
  if (!g) home()
  else if (!inGame) {
    header.innerHTML = btn('leave', title, 'back', 'brand') + tool('rules', 'How to play', 'book')
    lobby()
  } else gameplay()
  camera.innerHTML =
    inGame && !flat()
      ? tool('reset', 'Reset camera', 'focus') +
        tool('angle', 'Overhead or angled', 'layers') +
        tool('rotate', 'Rotate view', 'rotate') +
        tool('zoomIn', 'Zoom in', 'plus') +
        tool('zoomOut', 'Zoom out', 'minus')
      : ''
  if (flat()) drawMap()
  scene?.update(g, settings, turn() ? plan()?.via : undefined)
  fit()
}
function fit() {
  const dock = $('.dock')
  const bottom = dock ? innerHeight - dock.getBoundingClientRect().top : 0
  document.body.style.setProperty('--bottom', bottom + 'px')
  scene?.resize(bottom)
}
new ResizeObserver(fit).observe(main)
window.addEventListener('resize', fit)
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
function players() {
  modal(
    'players',
    'Drivers',
    roster() +
      '<p>Initiative · ' +
      g.order.map((i) => esc(g.players[i].name)).join(' → ') +
      '</p>' +
      btn('log', 'Turn log', 'book', 'wide'),
  )
}
function results() {
  modal(
    'results',
    'Final scores',
    `<div class="victory">${g.winners.length ? g.winners.map((i) => esc(g.players[i].name)).join(' & ') + (g.winners.length > 1 ? ' share victory!' : ' wins!') : 'No eligible drivers'}</div>
 ${g.rank
   .map((i) => {
     const p = g.players[i]
     return (
       '<div class="driver">' +
       face(p) +
       '<div class="grow"><b>' +
       esc(p.name) +
       '</b><small>' +
       (g.shift
         ? (p.out ? 'Out of play' : p.completed + ' fares') +
           '</small></div><strong>£' +
           p.score +
           '</strong></div>'
         : p.credits +
           ' credits + ' +
           p.completed +
           ' × 3</small></div><strong>' +
           p.score +
           ' pts</strong></div>')
     )
   })
   .join('')}
 ${btn('leave', 'New game', 'right', 'gold wide')}`,
  )
}
function showStop(id, inspectOnly = false) {
  if (g?.classic && g.round && data.classic.squares[id]) {
    selected = id
    scene?.select(id)
    const matches = g.plans.filter((o) => o.via.includes(id))
    const building = data.classic.squares[id].building
    const at = g.players.filter((p) => p.node === id).map((p) => esc(p.name))
    return modal(
      'action',
      label(id),
      (at.length ? '<p>' + at.join(' · ') + ' here</p>' : '') +
        (id === 'garage'
          ? '<p>Fuel vouchers cost £5. Stop here to buy up to five.</p>'
          : id === 'rank'
            ? '<p>Start here. Finish here on an exact roll for £250.</p>'
            : data.classic.squares[id].light
              ? '<p>Draw a traffic card when you finish here.</p>'
              : '') +
        (mine()?.hand || [])
          .filter((k) => jobs[k].dropoff === id)
          .map(routeCard)
          .join('') +
        (matches.length
          ? routeList(matches)
          : turn()
            ? '<p>' + (g.roll ? 'No route through here on this roll.' : 'Roll to preview routes.') + '</p>'
            : '') +
        (!flat()
          ? btn(
              (building ? 'landmark:' : 'focus:') + id,
              building ? 'View building' : 'Look closer',
              'focus',
              'wide',
            )
          : ''),
    )
  }
  if (!g?.round || !nodes[id]) return
  const matching = g.plans?.filter((o) => o.directions.includes(id)) || []
  const streetPlan = matching[0]
  if (g.street) {
    selected = id
    scene?.select(id)
    if (streetPlan) scene?.showRoute(streetPlan.via)
    const links = (g.shift ? [...data.edges, ...shift.additions] : data.edges)
      .filter((e) => e.a === id || (e.b === id && (!g.shift || !shift.oneWay.includes(e.id))))
      .map((e) => label(e.a === id ? e.b : e.a))
    const cards = [
      ...new Set(
        (g.shift ? mine()?.hand || [] : [mine()?.job, ...g.market]).filter(
          (k) => k && [jobs[k].pickup, jobs[k].dropoff].includes(id),
        ),
      ),
    ]
    const at = g.players.filter((p) => p.node === id).map((p) => esc(p.name))
    return modal(
      'action',
      label(id),
      '<small>STOP ' +
        (data.nodes.indexOf(nodes[id]) + 1) +
        ' · ' +
        data.landmarks[id].name +
        (g.shift && id === shift.home
          ? ' · Taxi rank'
          : g.shift && shift.garages.includes(id)
            ? ' · Garage £5 per fuel voucher'
            : '') +
        '</small><p>' +
        (at.length ? at.join(' · ') + ' here. ' : '') +
        'Roads to ' +
        links.join(' · ') +
        '</p>' +
        (streetPlan && turn()
          ? routeList(matching)
          : turn() && g.phase === 'travel'
            ? '<p>' +
              (g.roll ? 'No route towards this stop on this roll.' : 'Roll first to see your routes.') +
              '</p>'
            : '') +
        (cards.length ? '<div class="offers">' + cards.map(routeCard).join('') + '</div>' : '') +
        (!flat() ? btn('landmark:' + id, 'View building', 'focus', 'wide') : ''),
    )
  }
  const move = g?.options.find((o) => o.to === id)
  if (move && !inspectOnly) return send('move', { to: id })
  const p = g?.players[g.actor]
  const service = p?.node === id && g.options.find((o) => ['pickup', 'dropoff'].includes(o.action))
  const route = g?.routes?.find((o) => o.to === id)
  const reason = !turn()
    ? 'Wait for your turn.'
    : g.phase === 'dispatch'
      ? 'Movement opens after dispatch.'
      : p.node === id
        ? 'Your taxi is here.'
        : !route
          ? 'There is no direct link from ' + label(p.node) + '.'
          : 'This costs ' + route.cost + ' AP. You have ' + g.ap + '.'
  selected = id
  scene?.select(id)
  modal(
    'action',
    label(id),
    '<p>' +
      g.players
        .filter((p) => p.node === id)
        .map((p) => esc(p.name))
        .join(' · ') +
      '</p>' +
      (move
        ? btn('move:' + id, 'Drive · ' + move.cost + ' AP', 'right', 'gold wide')
        : service
          ? btn(
              service.action,
              (service.action === 'pickup' ? 'Pick up' : 'Drop off') + ' · 1 AP',
              'person',
              'gold wide',
            )
          : '<p>' + reason + '</p>') +
      '<small>Direct links</small><p>' +
      data.edges
        .filter((e) => [e.a, e.b].includes(id))
        .map((e) => label(e.a === id ? e.b : e.a) + (e.bridge ? ' (bridge)' : ''))
        .join(' · ') +
      '</p>' +
      (!flat() ? btn('focus:' + id, 'Look closer', 'focus', 'wide') : ''),
  )
}
function rules() {
  if (g?.classic || (!g && data.classic)) return modal('rules', 'How to play', classic.classicRules)
  if (!g || g.shift) return modal('rules', 'How to play', shiftRules)
  modal(
    'rules',
    'How to play',
    `<p><b>Destination London</b> lasts eight rounds. Earn the highest service score by taking passengers across the city.</p>
 <h3>1 · Dispatch</h3><p>Join order sets your starting stop and first turn. The first driver rotates each round. Check the city card for this round’s effect. Drivers without a job may reserve one face-up card or pass. Reserved cards are replaced while supplies last.</p>
 ${
   g && !g.street
     ? `<h3>2 · Travel</h3><p>Each driver gets four action points (AP). Tap a lit stop or drag your cab to it. Each direct link costs 1 AP, or 2 with a surcharge. Bridges have a gold stripe. Cabs can share stops.</p>
 <p>At the pickup, spend 1 AP to collect your passenger. At the destination, spend 1 AP to drop them off. You can move after delivery. You may end early and lose unused AP.</p>`
     : `<h3>2 · Roll, choose, drive</h3><p>Tap the die or Roll die. Your taxi stays put while you choose. Check the orange preview, tap a highlighted square or stop, or open Routes. Pick a path, then tap Drive. Each pip moves your cab one square, including on bridges. Routes keep moving forward without revisiting a square.</p><p>Your cab stops at its pickup or destination, even with pips left. Extra pips expire. If you already start at the pickup, the passenger boards before you drive. Tap your fare card to check both stops.</p>`
 }
 <p>Your job stays with you until delivery. No swapping or second job this round. After round eight, unfinished jobs earn nothing.</p>
 <h3>3 · Score</h3><p>Add your credits, city bonuses and three points per delivery. Most deliveries breaks a tie. Still tied? Share the win.</p>
 <h3>At the table</h3><p>Drag the table to pan. Pinch and twist with two fingers to zoom and turn. Right-drag to orbit. Hold a piece to inspect it. Tap a job and swipe between offers. The focus button resets your view. All moves are also available below the board.</p>
 <p>Games are saved for 30 days after the last action. Reopen the room on this browser or sign back in. After one minute offline the host may pass your turn.</p>`,
  )
}
function preferences() {
  modal(
    'settings',
    'Settings',
    Object.entries({
      sound: 'Sound effects',
      haptic: 'Haptic feedback',
      motion: 'Animations',
      follow: 'Follow active taxi',
      flat: '2D map',
    })
      .map(([k, n]) =>
        btn(
          'set:' + k,
          n + '<b>' + ((k === 'flat' ? flat() : settings[k]) ? 'On' : 'Off') + '</b>',
          '',
          'pref wide',
        ),
      )
      .join('') +
      (unavailable ? '<p>3D is unavailable on this device. The map supports every game action.</p>' : ''),
  )
}
function menu() {
  modal(
    'menu',
    'Destination London',
    '<p>Room ' +
      g.code +
      '</p><div class="stack">' +
      btn('share', 'Share invitation', 'share') +
      btn('players', 'Drivers', 'people') +
      btn('log', 'Turn log', 'book') +
      btn('rules', 'How to play', 'map') +
      btn('settings', 'Settings', 'tune') +
      (host() && g.phase !== 'results'
        ? btn(g.paused ? 'resumeGame' : 'pause', g.paused ? 'Resume' : 'Pause', g.paused ? 'play' : 'pause')
        : '') +
      btn('leave', 'Save and leave', 'back') +
      '</div>',
  )
}
async function invite(share) {
  const url = location.origin + root + '?join=' + g.code
  try {
    if (share && navigator.share)
      return await navigator.share({
        title: 'Destination London',
        text: 'Join Destination London · ' + g.code,
        url,
      })
    await navigator.clipboard.writeText(url)
    notify('Invitation link copied')
  } catch (e) {
    if (e.name !== 'AbortError')
      modal('share', 'Invitation link', '<input readonly value="' + esc(url) + '">')
  }
}
function handle(action, arg) {
  switch (action) {
    case 'lost':
      unavailable = true
      render()
      notify('Switched to the 2D map.')
      return
    case 'create':
    case 'solo':
    case 'join':
      return setup(action)
    case 'watch':
      if (!$('#setup').elements.code.reportValidity()) return
      return connect({ action: 'watch', code: $('#setup').elements.code.value.trim().toUpperCase() })
    case 'resume':
      return connect({ action: 'resume', code: get('recent'), token: get(get('recent')) })
    case 'avatar':
      avatar = (avatar + 1) % 21
      $('.portrait img').src = '/avatars/' + avatar
      return
    case 'paint':
      if (g) return send('colour', { colour: +arg })
      colour = +arg
      $('.paints').innerHTML = swatches(colour)
      return
    case 'account':
      return dispatchEvent(new Event('ark-open'))
    case 'copy':
    case 'share':
      return invite(action === 'share')
    case 'leave':
      location.assign(root)
      return
    case 'rules':
      return rules()
    case 'menu':
      return menu()
    case 'settings':
      return preferences()
    case 'sound':
    case 'set': {
      const k = arg || 'sound'
      settings[k] = !settings[k]
      set(k, +settings[k])
      if (k === 'flat' && !flat()) initScene()
      render()
      if (arg) preferences()
      return
    }
    case 'players':
      return players()
    case 'results':
      return results()
    case 'log':
      return modal(
        'log',
        'Turn log',
        g.log
          .slice()
          .reverse()
          .map((l) => '<p class="log">' + esc(l) + '</p>')
          .join(''),
      )
    case 'dashboard': {
      const p = mine()
      if (g.classic) return modal('dashboard', 'Your taxi', classic.garage(g, btn, routeCard))
      if (g.shift)
        return modal(
          'dashboard',
          'Your taxi',
          rosterEntry(p) +
            '<h3>£' +
            p.score +
            ' · ' +
            p.fuel +
            '/5 fuel</h3><p>Refill at Victoria or Tower Hill for £5 per voucher. Roadside fuel costs £50.</p><div class="hand">' +
            p.hand.map(routeCard).join('') +
            '</div><p>' +
            p.completed +
            ' completed fares</p><div class="offers">' +
            p.delivered.map(routeCard).join('') +
            '</div>' +
            btn('locate:' + g.me, 'Find my taxi', 'focus', 'wide'),
        )
      return modal(
        'dashboard',
        'Your taxi',
        rosterEntry(p) +
          '<p>' +
          p.credits +
          ' credits + ' +
          p.completed +
          ' deliveries × 3 = <b>' +
          p.score +
          ' points</b></p>' +
          (p.job
            ? routeCard(p.job) + '<p>' + (p.onboard ? 'Passenger onboard' : 'Pickup pending') + '</p>'
            : '<p>No current job</p>') +
          (p.delivered?.length
            ? '<small>Completed fares</small><div class="offers">' +
              p.delivered.map(routeCard).join('') +
              '</div>'
            : '') +
          btn('locate:' + g.me, 'Find my taxi', 'focus', 'wide'),
      )
    }
    case 'roll':
      if (travelling || pending) return
      if (!turn() || g.phase !== 'travel')
        return notify(g.phase === 'dispatch' ? 'Choose fares before rolling.' : 'Wait for your turn.')
      if (g.roll) return handle('route')
      if (g.classic && !classic.can(g, 'roll'))
        return notify(g.offer ? 'Choose a response first.' : 'Refuel before rolling.')
      return send('roll')
    case 'route':
      if (!turn() || !plan() || travelling) return
      return modal(
        'action',
        'Rolled ' + g.roll.die + ' · Choose a route',
        (g.shift
          ? '<p>Choose a route, then Drive. You stop at your first matching destination.</p>'
          : '<p>Preview a route, then tap Drive. Your taxi stops at pickup or drop-off.</p>') +
          (g.classic ? btn('garageRoute', 'Nearest garage route', 'pin', 'wide') : '') +
          routeList(g.plans),
      )
    case 'garageRoute': {
      const route = g.plans.slice().sort((a, b) => a.garage - b.garage || a.via.length - b.via.length)[0]
      if (route) return handle('via', route.id)
      return
    }
    case 'square': {
      if (!turn() || !plan() || travelling) return
      const choices = g.plans.filter((o) => o.to === arg)
      if (choices.length === 1) return handle('via', choices[0].id)
      if (choices.length > 1) return modal('action', 'Choose a route', routeList(choices))
      return
    }
    case 'via':
      if (!turn() || travelling || !g.plans.some((o) => o.id === arg)) return
      routeId = arg
      collapsed = false
      dialog.close()
      render()
      return
    case 'drive':
      if (!turn() || !plan() || pending || travelling) return
      return send('drive', { id: plan().id })
    case 'condition':
      if (g.shift)
        return modal(
          'condition',
          'Traffic lights',
          '<p>Finish on a signal to draw a traffic card.</p>' +
            (g.condition
              ? '<article class="fare"><h3>' + g.condition.name + '</h3>' + g.condition.text + '</article>'
              : '') +
            btn('log', 'Turn log', 'book', 'wide'),
        )
      return modal(
        'condition',
        g.condition.name,
        '<article class="fare"><small>ROUND ' +
          g.round +
          ' ONLY</small><h3>' +
          cityText(g.condition, g.street) +
          '</h3></article>' +
          btn('close', 'Back to board', '', 'wide'),
      )
    case 'pile':
      if (g.shift)
        return modal(
          'pile',
          'Destination deck',
          '<p>' +
            g.remaining +
            ' left · ' +
            g.done.length +
            ' paid</p><div class="hand">' +
            (mine()?.hand || []).map(routeCard).join('') +
            '</div>' +
            btn('done', 'Paid fares', 'card', 'wide'),
        )
      return modal(
        'pile',
        'Dispatch deck',
        '<p>' +
          g.remaining +
          ' jobs left · ' +
          g.done.length +
          ' delivered</p><div class="offers">' +
          g.market.map(routeCard).join('') +
          '</div>',
      )
    case 'past':
      if (g.shift) return handle('log')
      return modal(
        'past',
        'Past conditions',
        g.past
          .map(
            (id, i) => '<p>Round ' + (i + 1) + ' ? ' + data.conditions.find((c) => c.id === id).name + '</p>',
          )
          .join(''),
      )
    case 'done':
      return modal(
        'done',
        'Completed jobs',
        '<div class="offers">' + (g.done.map(routeCard).join('') || 'No deliveries yet.') + '</div>',
      )
    case 'collapse':
      collapsed = !collapsed
      render()
      return
    case 'close':
      dialog.close()
      return
    case 'card':
      return inspect(arg)
    case 'next':
    case 'prev':
      return browse(action === 'next' ? 1 : -1)
    case 'reserve':
      return send(action, { id: arg })
    case 'remove':
      return send(action, { index: +arg })
    case 'building':
      if (g.classic) return showLandmark(arg)
      if (g.street) scene?.control('building', arg)
      return showStop(arg, true)
    case 'stop':
    case 'inspect':
      return showStop(arg, action === 'inspect')
    case 'move':
      return send(action, { to: arg })
    case 'landmark':
      if (g.classic) return showLandmark(arg)
      dialog.close()
      return scene?.control('building', arg)
    case 'locate':
    case 'focus': {
      const id = action === 'focus' ? arg : g.players[arg].node
      if (flat()) return g.classic || nodes[id] ? showStop(id, true) : notify(label(id))
      dialog.close()
      scene?.control('focus', id)
      return
    }
    case 'angle':
    case 'rotate':
    case 'reset':
    case 'zoomIn':
    case 'zoomOut':
      return scene?.control(action)
    case 'end':
    case 'pass':
      return modal(
        'confirm',
        action === 'pass' ? 'Pass dispatch?' : 'End turn?',
        (action === 'pass'
          ? '<p>You can still move, but you’ll have to wait until next round for a job.</p>'
          : '<p>' + g.ap + ' unused AP will be lost.</p>') +
          btn('confirm:' + action, action === 'pass' ? 'Pass' : 'End turn', 'right', 'gold wide'),
      )
    case 'confirm':
      return send(arg)
    default:
      return send(action)
  }
}
function rosterEntry(p) {
  return '<div class="driver">' + who(p) + ' · ' + label(p.node) + '</div>'
}
window.addEventListener('pageshow', () => {
  if (active && ws?.readyState === 3) connect(active)
})
window.addEventListener('online', () => {
  if (active && ws?.readyState === 3) connect(active)
})
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-ui],[data-stop]')
  if (!el) return
  if (!sound && window.AudioContext && settings.sound) {
    try {
      sound = new AudioContext()
    } catch {
      settings.sound = false
    }
  }
  sound?.resume()
  fx('tap')
  if (el.dataset.stop) return showStop(el.dataset.stop)
  handle(...el.dataset.ui.split(':'))
})
document.addEventListener('keydown', (e) => {
  if (e.target.matches('[data-ui^="square:"]') && ['Enter', ' '].includes(e.key))
    handle('square', e.target.dataset.ui.slice(7))
  if (e.target.dataset.stop && ['Enter', ' '].includes(e.key)) showStop(e.target.dataset.stop)
  if (dialog.open && dialog.dataset.kind === 'card' && ['ArrowLeft', 'ArrowRight'].includes(e.key))
    browse(e.key === 'ArrowRight' ? 1 : -1)
})
async function initScene() {
  if (scene || flat()) return
  try {
    const { build } = await import('./scene.js')
    scene = build(table, handle)
    render()
  } catch (e) {
    console.warn('3D unavailable', e)
    unavailable = true
    render()
  }
}
render()
initScene()
const params = new URLSearchParams(location.search)
const code = (params.get('join') || params.get('watch') || '').toUpperCase()
if (code) {
  if (params.has('watch')) connect({ action: 'watch', code })
  else if (get(code)) connect({ action: 'resume', code, token: get(code) })
  else setup('join', code)
}
