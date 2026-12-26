const $ = (selector, parent = document) => parent.querySelector(selector)
const screen = $('#screen')
const notice = $('#notice')
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => '&#' + char.charCodeAt(0) + ';')
const titles = { valid: 'Valid', unique: 'Unique', duplicate: 'Shared answer', blank: 'Unanswered',
  invalid: 'Rejected', unverified: 'Unverified', typo: 'Possible typo' }
const durations = [[60,'1 minute'],[90,'90 seconds'],[120,'2 minutes'],[180,'3 minutes'],[240,'4 minutes'],
  [300,'5 minutes'],[420,'7 minutes'],[600,'10 minutes']]
const suggestedTime = { easy: 420, medium: 300, hard: 180 }
const params = new URLSearchParams(location.search)
let config = { categories: [], account: null }
let state, seat, shown, resultKey, shownResults, historyRound, avatar = 0
let anchor = { client: 0, server: 0 }
let busy = false, pollRunning = false, reconnecting = false
let lobbySignature = ''
let roundWake
const drafts = new Map()
const checks = new Map()
const pendingHints = new Map()
let writes = Promise.resolve()

function say(message = '') { notice.textContent = message }
function image(p, extra = '') {
  const avatar = p?.avatar
  if (!avatar) return ''
  const src = /^[a-f0-9]{32}$/.test(avatar.id) ? '/avatars/' + avatar.id + '?v=' + Number(avatar.revision)
    : '/avatars/' + (Number.isInteger(avatar.preset) ? avatar.preset : 0)
  return `<img class="avatar ${extra}" src="${src}" alt="" width="38" height="38">`
}
const inviteUrl = code => location.origin + '/categories/?join=' + encodeURIComponent(code)
const remaining = () => state ? Math.max(0,state.deadline - estimatedNow()) : 0
const estimatedNow = () => anchor.server + performance.now() - anchor.client

async function api(action, data = {}, withSeat = true) {
  const sent = performance.now()
  const response = await fetch('/api/categories',{
    method:'POST', headers:{ 'Content-Type':'application/json','X-Ark':'1' },
    body:JSON.stringify({ ...(withSeat && seat ? { code:seat.code,token:seat.token } : {}), ...data, action }),
    signal: AbortSignal.timeout(6500),
  })
  const result = await response.json()
  if (!response.ok) throw Object.assign(Error(result.error || 'Game Room is unavailable.'),{ status:response.status })
  if (result.phase) {
    result.anchor = { client: performance.now(), server: result.now + (performance.now() - sent)/2 }
  }
  return result
}

function setSeat(data) {
  seat = { code:data.code, token:data.token }
  sessionStorage.setItem('tc-room',JSON.stringify(seat))
  if (!data.solo) history.replaceState(null,'','/categories/?join=' + data.code)
  else history.replaceState(null,'','/categories/')
}

function home(clear = false) {
  if (clear) {
    sessionStorage.removeItem('tc-room')
    history.replaceState(null,'','/categories/')
  }
  state = null
  seat = null
  shown = 'home'
  resultKey = null
  shownResults = null
  window.arkRoom = null
  draftReset()
  document.documentElement.classList.remove('ark-playing')
  const joinCode = clear ? '' : (params.get('join') || '').toUpperCase()
  screen.innerHTML = `
    <div class="welcome">
      <section class="hero">
        <h1>20 Categories <span class="hero-title">(Town, Country)</span></h1>
        <p>One letter, twenty categories. Race the clock to find answers nobody else thinks of.</p>
        <div class="tiles" aria-hidden="true"><span>T</span><span>O</span><span>W</span><span>N</span></div>
        <dl class="scoring"><div><dt>Unique</dt><dd>10 pts</dd></div><div><dt>Shared</dt><dd>5 pts</dd></div><div><dt>Blank or rejected</dt><dd>0 pts</dd></div></dl>
      </section>
      <section class="panel stack">
        <div class="modes" role="group" aria-label="Choose how to play">
          <button aria-controls="setup">Start a game</button>
          <button aria-controls="join">Join a room</button>
        </div>
        <form class="stack" id="setup">
          <div class="identity">
            <label>Display name<input name="name" required minlength="2" maxlength="24" autocomplete="nickname" placeholder="Your name" value="${esc(config.account || '')}"></label>
            ${config.avatar ? image(config,'large') : `<details class="portrait-picker">
              <summary aria-label="Choose a portrait">${image({avatar:{preset:avatar}})}</summary>
              <div class="avatars">${Array.from({length:20},(_,i) =>
                `<button type="button" data-avatar="${i}" aria-label="Portrait ${i+1}" aria-pressed="${i === avatar}">${image({avatar:{preset:i}})}</button>`).join('')}</div>
            </details>`}
          </div>
          ${settingsForm({ rounds:5, difficulty:'medium', duration:300, hintPenalty:0 })}
          <div class="actions"><button name="mode" value="group">Create private room</button><button class="quiet" name="mode" value="solo">Solo practice</button></div>
        </form>
        <form class="stack" id="join">
          <label>Room code<input name="code" required pattern="[A-Za-z2-9]{7}" maxlength="7" autocapitalize="characters" spellcheck="false" placeholder="7-character code" value="${esc(joinCode)}"></label>
          <button>Join room</button>
        </form>
      </section>
    </div>`
  bindSettings($('#setup'))
  const modes = screen.querySelectorAll('.modes button')
  function selectMode(id) {
    for (const button of modes) {
      const form = document.getElementById(button.getAttribute('aria-controls'))
      form.hidden = form.id !== id
      button.setAttribute('aria-pressed',String(!form.hidden))
      if (!form.hidden) form.prepend($('.identity'))
    }
  }
  for (const button of modes) button.onclick = () => selectMode(button.getAttribute('aria-controls'))
  selectMode(joinCode ? 'join' : 'setup')
  $('#setup').addEventListener('submit',event => {
    event.preventDefault()
    const form = event.currentTarget
    enter('create',{ ...readSettings(form), name:form.elements.name.value, avatar, solo:event.submitter?.value === 'solo' })
  })
  $('#join').addEventListener('submit',event => {
    event.preventDefault()
    const form = event.currentTarget
    enter('join',{ code:form.elements.code.value,name:form.elements.name.value,avatar })
  })
}

function settingsForm(settings) {
  const custom = !durations.some(([seconds]) => seconds === settings.duration)
  return `
    <div class="fields">
      <label>Rounds<input name="rounds" type="number" min="1" max="26" value="${settings.rounds}" required></label>
      <label>Difficulty<select name="difficulty">${Object.keys(suggestedTime).map(level =>
        `<option value="${level}" ${level === settings.difficulty ? 'selected' : ''}>${level[0].toUpperCase() + level.slice(1)}</option>`).join('')}</select></label>
      <label>Round duration<select name="duration">${durations.map(([seconds,name]) =>
        `<option value="${seconds}" ${seconds === settings.duration ? 'selected' : ''}>${name}</option>`).join('')}
        <option value="custom" ${custom ? 'selected' : ''}>Custom duration</option></select></label>
      <label data-custom ${custom ? '' : 'hidden'}>Custom seconds<input name="custom" type="number" min="60" max="1200" value="${settings.duration}"></label>
      <label>Hint cost (points)<input name="hintPenalty" type="number" min="0" max="10" value="${settings.hintPenalty}" required></label>
    </div>
    <label class="check"><input type="checkbox" name="worldwide" ${settings.worldwide ? 'checked' : ''}> Allow towns and cities worldwide</label>
    <label class="check"><input type="checkbox" name="classic" ${settings.classic ? 'checked' : ''}> Classic mode · first complete valid sheet ends the round</label>`
}

function bindSettings(form) {
  const { difficulty,duration,custom } = form.elements
  const toggle = () => {
    $('[data-custom]',form).hidden = duration.value !== 'custom'
    custom.disabled = duration.value !== 'custom'
    custom.required = !custom.disabled
  }
  difficulty.onchange = () => { duration.value = suggestedTime[difficulty.value]; toggle() }
  duration.onchange = toggle
  toggle()
}

function readSettings(form) {
  const data = Object.fromEntries(new FormData(form))
  return { rounds:Number(data.rounds),difficulty:data.difficulty,
    duration:Number(data.duration === 'custom' ? data.custom : data.duration),
    worldwide:Boolean(data.worldwide),classic:Boolean(data.classic),hintPenalty:Number(data.hintPenalty) }
}

function busyWhile(operation) {
  if (busy) return
  busy = true
  say()
  return operation().catch(error => say(error.message)).finally(() => { busy = false })
}

function enter(action, data) {
  void busyWhile(async () => {
    const snapshot = await api(action,data,false)
    setSeat(snapshot)
    receive(snapshot)
  })
}

function receive(next) {
  if (state && next.code === state.code && next.sequence < state.sequence) return
  const key = next.phase + '-' + next.round + (next.letter ? '-open' : '')
  if (state?.round !== next.round || (state?.phase === 'round' && next.phase !== 'round')) draftReset()
  state = next
  anchor = next.anchor
  clearTimeout(roundWake)
  if (next.phase === 'round' && !next.letter) {
    roundWake = setTimeout(poll,Math.max(0,next.starts - estimatedNow()) + 20)
  }
  window.arkRoom = next.phase === 'lobby' ? { game:'categories',code:next.code } : null
  document.documentElement.classList.toggle('ark-playing', next.phase === 'round')
  if (shown !== key) {
    const previous = shown
    shown = key
    if (next.phase === 'lobby') renderLobby()
    else if (next.phase === 'round') {
      renderRound()
      if (next.letter && previous === 'round-' + next.round) $('.answer-card input')?.focus({ preventScroll:true })
    } else {
      historyRound = next.round
      shownResults = null
      resultKey = null
      renderResults()
      void loadResults()
    }
    if (previous && !key.startsWith('round-' + next.round + '-open')) $('#game').focus({ preventScroll:true })
  }
  if (next.phase === 'lobby') updateLobby()
  if (next.phase === 'round') updateRound()
}

function durationLabel(seconds) {
  return durations.find(item => item[0] === seconds)?.[1] || seconds + ' seconds'
}

function playerList(progress = false) {
  return `<ol class="player-list">${state.standings.map(p => {
    const live = state.players.find(item => item.id === p.id)
    const detail = state.phase === 'lobby' ? (live.connected ? (live.ready ? 'Ready' : 'Getting ready') : 'Disconnected')
      : progress ? (live.locked ? 'Finished' : `${live.completed}/${state.categories.length} entered${live.connected ? '' : ' · offline'}`) : ''
    return `<li>${state.phase === 'lobby' ? '' : `<span class="rank" aria-label="Rank ${p.rank}">${p.rank}</span>`}
      ${image(p)}<span class="label">${esc(p.name)}${p.id === state.id ? ' <small>(you)</small>' : ''}
      ${detail ? `<small style="display:block">${detail}</small>` : ''}</span>
      ${state.phase === 'lobby' && state.host && p.id !== state.id ?
        `<button class="quiet" data-remove="${p.id}" aria-label="Remove ${esc(p.name)}">Remove</button>` : ''}
      ${state.phase !== 'lobby' ? `<strong class="points">${p.score} pts</strong>` : ''}</li>`
  }).join('')}</ol>`
}

function renderLobby() {
  lobbySignature = ''
  screen.innerHTML = `<div class="columns">
    <section class="panel stack">
      <div><p class="eyebrow">Private room</p><h1 style="font-size:clamp(2rem,6vw,4rem)">Game lobby</h1></div>
      <div class="lobby-code"><output aria-label="Room code">${esc(state.code)}</output><button class="quiet" data-action="copy">Copy invitation</button></div>
      <label>Invitation link<input id="invitation" readonly value="${esc(inviteUrl(state.code))}"></label>
      <details><summary>Show invitation QR code</summary><div id="invite-qr"></div></details>
      <p id="room-settings"></p>
      <div class="actions" id="lobby-actions"></div>
      ${state.host ? `<details id="settings"><summary>Change game settings</summary><form class="stack" id="edit-settings">
        ${settingsForm(state.settings)}<div><button>Save settings</button></div></form></details>` : ''}
    </section>
    <aside class="panel"><h2>Players</h2><div id="lobby-players"></div></aside>
  </div>`
  const qr = globalThis.qrcode
  if (qr) {
    const code = qr(0,'M')
    code.addData(inviteUrl(state.code))
    code.make()
    $('#invite-qr').innerHTML = code.createImgTag(4,4,'Invitation QR code')
  }
  const editor = $('#edit-settings')
  if (editor) {
    bindSettings(editor)
    editor.addEventListener('submit',event => {
      event.preventDefault()
      void command('settings', readSettings(editor))
    })
  }
}

function updateLobby() {
  const key = JSON.stringify([state.host,state.settings,state.players])
  if (key === lobbySignature) return
  if (lobbySignature && Boolean($('#edit-settings')) !== state.host) renderLobby()
  lobbySignature = key
  const { rounds,duration,difficulty,classic,worldwide } = state.settings
  $('#room-settings').textContent = `${rounds} ${rounds === 1 ? 'round' : 'rounds'} · ${durationLabel(duration)} · ${difficulty[0].toUpperCase() + difficulty.slice(1)} · ${worldwide ? 'Worldwide towns' : 'UK towns'}${classic ? ' · Classic mode' : ''}`
  const me = state.players.find(player => player.id === state.id)
  const canStart = state.players.length >= 2 && state.players.every(p => p.ready && p.connected)
  const oldFocus = document.activeElement?.dataset.action
  $('#lobby-actions').innerHTML = `<button data-action="ready" aria-pressed="${me.ready}">${me.ready ? 'Unready' : 'Ready up'}</button>
    ${state.host ? `<button data-action="start" ${canStart ? '' : 'disabled'}>Start game</button>` : ''}
    <button class="quiet" data-action="leave">Leave room</button>
    ${state.host && !canStart ? '<small>Two or more connected players must be ready.</small>' : ''}`
  if (['ready','start','leave'].includes(oldFocus)) $([ '[data-action="',oldFocus,'"]' ].join(''))?.focus()
  $('#lobby-players').innerHTML = playerList()
}

function renderRound() {
  if (!state.letter) {
    screen.innerHTML = `<section class="panel stack"><p class="eyebrow">Round ${state.round} of ${state.settings.rounds}</p>
      <h2>Get ready</h2><p class="clock" id="countdown">3</p></section>`
    updateClock()
    return
  }
  screen.innerHTML = `<div class="roundbar" aria-label="Round information">
    <div class="letter" aria-label="Letter ${state.letter}">${state.letter}</div>
    <div><p class="metric">Round ${state.round}/${state.settings.rounds}</p><p class="clock" id="countdown" aria-label="Time remaining"></p></div>
    <p class="metric"><strong id="completed"></strong>Completed</p>
    <p class="metric"><strong id="hint-count"></strong>Hints left</p>
    <progress id="sheet-progress" aria-label="Answers completed" max="${state.categories.length}"></progress>
  </div>
  <div class="columns game-columns">
    <section aria-label="Answers">
      <div class="answer-grid">${state.categories.map(category => `<article class="answer-card" data-category="${category.id}">
        <label for="word-${category.id}">${esc(category.label)}</label>
        <div class="field-row"><input id="word-${category.id}" maxlength="100" autocomplete="off" autocapitalize="sentences" spellcheck="false"
          aria-describedby="status-${category.id} clue-${category.id}"><button type="button" class="quiet" data-hint="${category.id}" aria-label="Hint for ${esc(category.label)}">Hint</button></div>
        <p class="field-status" id="status-${category.id}" aria-live="polite"></p><p class="clues" id="clue-${category.id}" aria-live="polite"></p>
      </article>`).join('')}</div>
      <div class="finish-row"><button data-action="finish">Finish my answers</button></div>
    </section>
    <aside class="panel"><h2>Leaderboard</h2><div id="live-players"></div></aside>
  </div>`
  for (const category of state.categories) {
    const input = $('#word-' + category.id)
    input.addEventListener('input',() => {
      drafts.set(category.id,input.value)
      clearTimeout(checks.get(category.id))
      if (!input.value.trim()) pushAnswer(category.id)
      else checks.set(category.id,setTimeout(() => pushAnswer(category.id),330))
      updateRound()
    })
    input.addEventListener('blur',() => { if (drafts.has(category.id)) pushAnswer(category.id) })
    input.addEventListener('keydown',event => {
      if (event.key !== 'Enter' || event.isComposing) return
      event.preventDefault()
      const fields = [...screen.querySelectorAll('.answer-card input')]
      const next = fields[fields.indexOf(input)+1] || $('[data-action=finish]')
      next?.focus()
    })
  }
}

function updateClock() {
  const clock = $('#countdown')
  if (!clock || state?.phase !== 'round') return
  if (!state.letter) { clock.textContent = Math.max(0,Math.ceil((state.starts-estimatedNow())/1000)); return }
  const seconds = Math.ceil(remaining()/1000)
  clock.textContent = Math.floor(seconds/60) + ':' + String(seconds%60).padStart(2,'0')
  clock.classList.toggle('urgent', seconds <= 15)
  if (!seconds) for (const input of screen.querySelectorAll('.answer-card input,.answer-card button,[data-action=finish]')) input.disabled = true
}

function updateRound() {
  updateClock()
  if (!state.letter) return
  const player = state.players.find(p => p.id === state.id)
  const locked = player.locked || remaining() <= 0
  $('#sheet-progress').value = player.completed
  $('#completed').textContent = `${player.completed}/${state.categories.length}`
  $('#hint-count').textContent = state.hintsLeft + '/2'
  const finish = $('[data-action=finish]')
  finish.disabled = locked
  finish.textContent = player.locked ? 'Answers locked' : 'Finish my answers'
  const progress = playerList(true)
  const standings = $('#live-players')
  if (standings.dataset.signature !== progress) {
    standings.innerHTML = progress
    standings.dataset.signature = progress
  }
  for (const category of state.categories) {
    const answer = state.answers[category.id]
    const draft = drafts.get(category.id)
    const input = $('#word-' + category.id)
    const row = input.closest('article')
    const text = draft ?? answer?.text ?? ''
    if (input.value !== text && document.activeElement !== input) input.value = text
    const status = draft !== undefined ? '' : answer?.status
    row.dataset.status = status || ''
    input.disabled = locked
    input.setAttribute('aria-invalid',String(['invalid','unverified','typo'].includes(status)))
    $('[data-hint]',row).disabled = locked || Boolean(text.trim()) || !state.hintsLeft || pendingHints.get(category.id)?.inFlight === true
    const field = $('#status-' + category.id)
    const feedback = draft !== undefined ? 'Checking…' : answer?.suggestion ? `Did you mean ${answer.suggestion}?`
      : answer?.reason || (status === 'valid' ? '✓ Valid' : '')
    if (field.textContent !== feedback) field.textContent = feedback
    const clues = state.hints.filter(item => item.category === category.id).map(h => h.clue).join(' · ')
    const clue = $('#clue-' + category.id)
    if (clue.textContent !== clues) clue.textContent = clues
  }
}

function draftReset() {
  for (const timeout of checks.values()) clearTimeout(timeout)
  drafts.clear()
  checks.clear()
  pendingHints.clear()
}

function pushAnswer(category) {
  clearTimeout(checks.get(category))
  checks.delete(category)
  const round = state?.round
  const room = seat
  const text = drafts.get(category)
  if (text === undefined) return writes
  writes = writes.then(async () => {
    if (state?.phase !== 'round' || state.round !== round || seat !== room || drafts.get(category) !== text) return
    try {
      const next = await api('answer',{ category, round, text })
      if (drafts.get(category) === text) drafts.delete(category)
      receive(next)
    } catch (error) {
      if (error.status && drafts.get(category) === text) {
        drafts.delete(category)
        const field = $('#word-' + category)
        if (field) field.value = state?.answers?.[category]?.text ?? ''
        if (state?.phase === 'round') updateRound()
      }
      if (!error.status) reconnecting = true
      say(error.status ? error.message : 'Connection lost. Unsaved answers will retry when you reconnect.')
    }
  })
  return writes
}

async function command(action, data = {}) {
  const room = seat
  return busyWhile(async () => {
    if (action === 'finish') {
      await Promise.all([...drafts.keys()].map(pushAnswer))
      if (state?.phase !== 'round') return
      if (drafts.size) throw Error('Some answers have not reached the server. Try again after reconnecting.')
    }
    const next = await api(action,{ round:state.round,...data })
    if (seat !== room) return
    if (action === 'leave') home(true)
    else if (action !== 'report') receive(next)
  })
}

function renderResults() {
  const final = state.phase === 'finished'
  const winners = state.standings.filter(player => player.rank === 1).map(p => p.name)
  screen.innerHTML = `<section class="panel stack">
    <div class="score-head"><div><p class="eyebrow">${final ? 'Final standings' : 'Round ' + state.round + ' complete'}</p>
      <h2>${final ? (state.solo ? 'Practice complete' : winners.length > 1 ? 'Joint winners' : 'Winner') : 'Round results'}</h2>
      ${final && !state.solo ? `<p>${esc(winners.join(', '))}</p>` : ''}</div>
      ${final ? '<button data-action="home">Play again</button>' : state.host ?
        '<button data-action="next">Next round</button>' : '<small>Waiting for the host</small>'}
    </div>
    ${playerList()}
    ${final ? totalsTable() : ''}
    <label style="max-width:260px">Show round<select id="results-round">${Array.from({length:state.round},(_,i) =>
      `<option value="${i+1}" ${historyRound === i+1 ? 'selected' : ''}>Round ${i+1}</option>`).join('')}</select></label>
  </section><section id="reveal" class="stack" style="margin-top:16px" aria-label="Category results"><p>Loading answers…</p></section>`
  $('#results-round').addEventListener('change',event => {
    historyRound = Number(event.target.value)
    void loadResults()
  })
}

function totalsTable() {
  return `<div class="summary-table"><table><caption>Game statistics</caption><thead><tr>
    <th scope="col">Player</th><th scope="col">Points by round</th><th scope="col">Completed</th>
    <th scope="col">Correct</th><th scope="col">Unique</th><th scope="col">Shared</th><th scope="col">Rejected</th><th scope="col">Hints</th>
    </tr></thead><tbody>${state.standings.map(p => `<tr><th scope="row">${esc(p.name)}</th><td>${p.rounds.join(' · ')}</td>
      ${['completed','correct','unique','duplicate','rejected','hints'].map(k => `<td>${p.totals[k]}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
}

async function loadResults() {
  const round = historyRound
  const room = seat
  const key = seat.code + '-' + round
  if (resultKey === key) return
  resultKey = key
  try {
    const results = await api('results',{ round })
    if (seat !== room || resultKey !== key || !$('#reveal')) return
    shownResults = results
    const players = Object.fromEntries(state.standings.map(p => [p.id,p]))
    $('#reveal').innerHTML = `
      <section class="panel"><h2>Round ${round} · Letter ${results.letter}</h2>
        <ul class="player-list">${state.standings.map(p => {
          const score = results.scores[p.id]
          return `<li><span class="label">${esc(p.name)}</span><small>${score.correct} correct · ${score.hints} hints${score.penalty ? ` · ${score.penalty} points deducted` : ''}</small><strong>${score.score} pts</strong></li>`
        }).join('')}</ul></section>
      <div class="results-grid">${results.breakdown.map(({ category,results,examples }) => `<article class="panel"><h3>${esc(category.label)}</h3>
        ${results.map(row => `<div class="result-row"><div><small>${esc(players[row.player]?.name)}</small>
          <strong>${esc(row.text || 'Unanswered')}</strong>
          <small class="${row.status}">${esc(titles[row.status])}${row.reason && row.status !== 'blank' ? ' · ' + esc(row.reason) : ''}${row.suggestion ? ' · ' + esc(row.suggestion) : ''}</small></div>
          <strong>${row.points} pts</strong>${row.player === state.id && ['typo','unverified'].includes(row.status) ?
            `<div><button class="quiet" data-report="${category.id}">Report answer</button></div>` : ''}</div>`).join('')}
        ${examples.length ? `<small>Examples · ${examples.map(esc).join(', ')}</small>` : ''}</article>`).join('')}</div>`
  } catch (error) {
    if (resultKey !== key) return
    resultKey = null
    if ($('#reveal')) $('#reveal').innerHTML = '<button data-action="results">Retry loading answers</button>'
    say(error.message)
  }
}

screen.addEventListener('click',event => {
  const button = event.target.closest('button')
  if (!button || button.disabled) return
  const { action, hint, remove, report, avatar: portrait } = button.dataset
  if (portrait !== undefined) {
    avatar = Number(portrait)
    const picker = button.closest('details')
    $('summary',picker).innerHTML = image({avatar:{preset:avatar}})
    picker.open = false
    $('summary',picker).focus()
    for (const option of screen.querySelectorAll('[data-avatar]')) option.setAttribute('aria-pressed',String(option === button))
  } else if (action === 'copy') {
    void busyWhile(async () => {
      try { await navigator.clipboard.writeText(inviteUrl(state.code)); say('Invitation link copied.') }
      catch { $('#invitation').select(); say('Copy the selected invitation link to share it.') }
    })
  } else if (remove) {
    void command('remove',{ player:remove })
  } else if (hint) {
    if (busy) return
    const room = seat
    const previous = pendingHints.get(hint)
    const request = previous?.id ?? (globalThis.crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)),b => b.toString(16).padStart(2,'0')).join(''))
    pendingHints.set(hint,{ id:request,inFlight:true })
    updateRound()
    void busyWhile(async () => {
      try { receive(await api('hint',{ category:hint, round:state.round, request })) }
      catch (error) {
        if (!error.status && room === seat) pendingHints.set(hint,{ id:request,inFlight:false })
        throw error
      } finally {
        if (pendingHints.get(hint)?.inFlight) pendingHints.delete(hint)
        if (state?.phase === 'round' && room === seat) updateRound()
      }
    })
  } else if (report && shownResults) {
    const round = shownResults.round
    void busyWhile(async () => {
      await api('report',{ round, category:report })
      button.disabled = true
      button.textContent = 'Reported'
    })
  } else if (action === 'home') home(true)
  else if (action === 'results') void loadResults()
  else if (action === 'ready') void command('ready',{ ready:button.getAttribute('aria-pressed') !== 'true' })
  else if (['start','finish','next','leave'].includes(action)) void command(action)
})

async function poll() {
  if (!seat || pollRunning || busy || state?.phase === 'finished') return
  pollRunning = true
  const room = seat
  try {
    const next = await api('state')
    if (seat !== room) return
    receive(next)
    if (reconnecting) {
      reconnecting = false
      say('Reconnected.')
      if (state.phase === 'round') for (const category of drafts.keys()) pushAnswer(category)
    }
  } catch (error) {
    if (seat !== room) return
    if ([403,404].includes(error.status)) { home(true); say(error.message) }
    else if (!reconnecting) { reconnecting = true; say('Connection lost. Reconnecting…') }
  } finally { pollRunning = false }
}

$('#rules').onclick = () => {
  $('#policies').innerHTML = (state?.categories || config.categories).map(c => `<dt>${esc(c.label)}</dt><dd>${esc(c.policy)}</dd>`).join('')
  $('#guide').showModal()
}
$('#close-guide').onclick = () => $('#guide').close()

async function main() {
  try {
    config = await api('config',{},false)
    $('#admin-link').hidden = !config.admin
    let previous
    try { previous = JSON.parse(sessionStorage.getItem('tc-room')) } catch {}
    const invite = params.get('join')?.toUpperCase()
    if (previous?.code && (!invite || invite === previous.code)) {
      seat = previous
      try { const next = await api('join'); setSeat(next); receive(next); return }
      catch (error) {
        if (![400,403,404,409].includes(error.status)) { say('Connection lost. Reconnecting…'); reconnecting = true; return }
        sessionStorage.removeItem('tc-room')
        say(error.message)
      }
    }
    if (invite && config.account) {
      try {
        const next = await api('join',{ code:invite },false)
        setSeat(next)
        receive(next)
        return
      } catch (error) { if (error.status !== 400) say(error.message) }
    }
  } catch (error) { say(error.message) }
  home()
}

setInterval(poll,900)
setInterval(updateClock,160)
window.addEventListener('online',poll)
document.addEventListener('visibilitychange',() => { if (!document.hidden) void poll() })
window.addEventListener('ark-user', async () => {
  try {
    const latest = await api('config',{},false)
    $('#admin-link').hidden = !latest.admin
    if (shown === 'home' && config.account !== latest.account && !busy) {
      config = latest
      home()
    } else config = latest
  } catch {}
})
void main()
