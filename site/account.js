;(() => {
  const titles = {
    risk: 'Risk',
    slump: 'Flutter',
    'hotel-tycoon': 'Hotel Tycoon',
    'island-hoteliers': 'Island Hoteliers',
  }
  const path = location.pathname.split('/')[1]
  const game = path === 'flutter' ? 'slump' : Object.hasOwn(titles, path) ? path : null
  const host =
    document.getElementById('ark-account') || document.body.appendChild(document.createElement('div'))
  const root = host.attachShadow({ mode: 'open' })
  root.innerHTML = `<link rel="stylesheet" href="/account.css">
    <button class="launch ${game ? (host.id ? 'compact' : 'floating') : ''}" aria-haspopup="dialog">Create account</button>
    <dialog aria-label="ARK Game Room">
      <header><a href="/">ARK Game Room</a><button data-action="close" aria-label="Close">×</button></header>
      <main></main><div role="status"></div>
    </dialog>`
  const $ = (selector) => root.querySelector(selector)
  const button = $('.launch'),
    panel = $('dialog'),
    main = $('main'),
    notice = $('[role=status]')
  let state = { name: null },
    tab = 'friends',
    busy = false,
    register = true
  const esc = (value) => String(value).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
  const action = (key, label, target = '') =>
    `<button data-action="${key}" data-target="${esc(target)}">${label}</button>`
  function link({ game, code }, text) {
    const base =
      game === 'slump' ? '/flutter/?room=' : game === 'risk' ? '/risk/?room=' : '/' + game + '/lobby?code='
    return `<a class="go" href="${base}${encodeURIComponent(code)}">${text}</a>`
  }
  function friends() {
    const room = window.arkRoom
    const invites = state.invites
      .map(
        (
          i,
        ) => `<div class="row"><div><b>${esc(i.sender)} invited you</b><small>${titles[i.game]} · ${esc(i.code)}</small></div>
      ${link(i, 'Join')}${action('dismiss', 'Dismiss', i.sender)}</div>`,
      )
      .join('')
    return `${invites ? '<h3>Room invites</h3>' + invites : ''}
      <form><label>Add a friend<input name="target" required placeholder="Account name" maxlength="20" autocomplete="off"></label>
      <button class="go">Send request</button></form>
      <h3>${room ? 'Invite to ' + titles[room.game] + ' · ' + esc(room.code) : 'Friends'}</h3>
      ${
        state.friends
          .map((f) => {
            const presence = f.presence === 'online' ? 'Online' : titles[f.presence] || 'Offline'
            const status = f.accepted ? presence : f.incoming ? 'Wants to be friends' : 'Request sent'
            return `<div class="row"><div><b>${esc(f.name)}</b><small class="${f.presence ? 'online' : ''}">${status}</small></div>
          ${f.accepted && room ? action('invite', 'Invite', f.name) : !f.accepted && f.incoming ? action('accept', 'Accept', f.name) : ''}
          ${action('remove', f.accepted ? 'Remove' : f.incoming ? 'Decline' : 'Cancel', f.name)}</div>`
          })
          .join('') ||
        '<p>Send a request using a friend’s account name. Once they accept, you can invite them from a lobby.</p>'
      }
      ${!room && state.friends.length ? '<p>Open a game lobby to invite friends.</p>' : ''}`
  }
  function games() {
    const playing = state.games.filter((g) => g.status === 'playing' && g.game !== 'island-hoteliers')
    const finished = state.games.filter((g) => g.status === 'finished')
    const date = (g) =>
      new Date(g.updated).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
    const title = (g) => `<div><b>${titles[g.game]} · ${esc(g.code)}</b><small>${date(g)}</small></div>`
    return `<h3>In progress</h3>${
      playing
        .map((g) => `<div class="row">${title(g)}${link(g, 'Resume')}${action('hide', 'Hide', g.id)}</div>`)
        .join('') || '<p>No games in progress.</p>'
    }
      ${playing.some((g) => g.game !== 'risk') ? '<p>Return while the room is open. Sign in and join with the room code to recover your seat.</p>' : ''}
      <h3>Your record</h3>${
        state.stats
          .map(
            (g) => `<div class="row"><b>${titles[g.game]}</b>${g.wins} won · ${g.played - g.wins} lost</div>`,
          )
          .join('') || '<p>Finish a game to see your record.</p>'
      }
      <h3>Previous games</h3>${
        finished
          .map(
            (g) =>
              `<div class="row">${title(g)}<div class="result">${g.won ? '★ You won' : 'Winner'}<small>${esc(g.winner || 'No winner')}</small></div></div>`,
          )
          .join('') || '<p>No finished games yet.</p>'
      }`
  }
  function render() {
    const y = panel.scrollTop
    if (!state.name) {
      main.innerHTML = `<h2>${register ? 'Create account' : 'Sign in'}</h2>
        <p>Keep your wins, invite friends and pick up your Risk campaigns on another device. One account works across every game.</p>
        <form class="auth">
          <label>Account name<input name="name" required minlength="3" maxlength="20" autocomplete="username" autocapitalize="none"></label>
          <label>Password<input name="password" type="password" required minlength="8" maxlength="128" placeholder="At least 8 characters" autocomplete="${register ? 'new' : 'current'}-password"></label>
          <button class="go">${register ? 'Create account' : 'Sign in'}</button>
        </form>${action('switch', register ? 'I already have an account' : 'Create account')}
        ${destination ? action('guest', 'Continue as guest') : ''}
        <p>Guest play is always available. Sign in before joining a room to save your results.</p>`
    } else {
      main.innerHTML = `<div class="row"><h2>${esc(state.name)}</h2>${action('logout', 'Sign out')}</div>
        <nav>${action('friends', 'Friends' + (state.invites.length ? ' (' + state.invites.length + ')' : ''))}${action('games', 'My games')}</nav>
        ${tab === 'friends' ? friends() : games()}`
      $('[data-action="' + tab + '"]').setAttribute('aria-pressed', 'true')
    }
    panel.scrollTop = y
  }
  async function request(action = 'sync', data = {}) {
    if (busy) return
    busy = true
    try {
      const response = await fetch('/api/account', {
        method: 'POST',
        headers: { 'X-Ark': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, game, ...data }),
        signal: AbortSignal.timeout(9000),
      })
      const next = await response.json()
      if (!response.ok) throw Error(next.error)
      const changed = state.name !== next.name
      state = next
      if (changed) {
        window.arkUser = state.name
        window.dispatchEvent(new Event('ark-user'))
      }
      const count =
        state.name && state.invites.length + state.friends.filter((f) => f.incoming && !f.accepted).length
      button.textContent =
        (state.name ? (game ? 'Friends' : state.name) : game ? 'Sign up' : 'Create account') +
        (count ? ' · ' + count : '')
      button.classList.toggle('alert', !!count)
      if (
        panel.open &&
        (changed ||
          action !== 'sync' ||
          (state.name && !root.activeElement?.matches('input,main button,main a')))
      )
        render()
      if (action !== 'sync')
        notice.textContent = action === 'invite' ? 'Invite sent to ' + data.target + '.' : ''
      if (state.name && destination && panel.open) return location.assign(destination)
      if (changed && game && action !== 'sync') location.reload()
    } catch (error) {
      notice.textContent = error.message || 'Please try again.'
    } finally {
      busy = false
    }
  }
  let destination = null
  panel.addEventListener('close', () => {
    destination = null
  })
  if (!game)
    document.querySelectorAll('a.card').forEach((card) =>
      card.addEventListener('click', (event) => {
        if (
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey ||
          event.altKey ||
          event.button ||
          state.name ||
          sessionStorage.arkGuest
        )
          return
        event.preventDefault()
        destination = card.href
        button.click()
      }),
    )
  button.onclick = () => {
    notice.textContent = ''
    tab = 'friends'
    register = true
    render()
    panel.showModal()
    request()
  }
  window.addEventListener('ark-open', () => button.click())
  if (game) {
    const hideDuringPlay = () => {
      button.hidden = document.documentElement.matches('.in-game,.ark-playing')
    }
    hideDuringPlay()
    new MutationObserver(hideDuringPlay).observe(document.documentElement, { attributeFilter: ['class'] })
  }
  panel.onclick = (event) => {
    const { action, target } = event.target.dataset
    if (!action) return
    notice.textContent = ''
    if (action === 'close') return panel.close()
    if (action === 'guest' && destination) {
      sessionStorage.arkGuest = '1'
      return location.assign(destination)
    }
    if (action === 'switch') register = !register
    else if (action === 'friends' || action === 'games') tab = action
    else {
      if (
        action === 'remove' &&
        state.friends.some((f) => f.name === target && f.accepted) &&
        !confirm('Remove ' + target + ' from friends?')
      )
        return
      return request(action, {
        target,
        ...(action === 'hide' ? { id: target } : action === 'invite' ? window.arkRoom : {}),
      })
    }
    render()
  }
  panel.onsubmit = (event) => {
    event.preventDefault()
    request(
      state.name ? 'request' : register ? 'register' : 'login',
      Object.fromEntries(new FormData(event.target)),
    )
  }
  request()
  setInterval(() => {
    if (!document.hidden) request()
  }, 20000)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) request()
  })
})()
