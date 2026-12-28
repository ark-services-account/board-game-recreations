;(() => {
  // Load the stylesheet from the same release as this script.
  const styles = (document.currentScript?.src || '/account.js').replace('account.js', 'account.css')
  const titles = {
    risk: 'Risk',
    'destination-london': 'Destination London',
    life: 'The Game of Life',
    racing: 'Really Nasty Horse Racing Game',
    categories: '20 Categories',
    slump: 'Flutter',
    'hotel-tycoon': 'Hotel Tycoon',
    'island-hoteliers': 'Island Hoteliers',
  }
  const path = location.pathname.split('/')[1]
  const game = path === 'flutter' ? 'slump' : Object.hasOwn(titles, path) ? path : null
  const host =
    document.getElementById('ark-account') || document.body.appendChild(document.createElement('div'))
  const root = host.attachShadow({ mode: 'open' })
  root.innerHTML = `<link rel="stylesheet" href="${styles}">
    <button class="launch ${game ? (host.id ? 'compact' : 'floating') : ''}" aria-haspopup="dialog">Create account</button>
    <a class="go owner" href="/admin" hidden>Admin</a>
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
    current = null,
    acting = false,
    viewed = false,
    register = true
  const esc = (value) => String(value).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
  const action = (key, label, target = '') =>
    `<button data-action="${key}" data-target="${esc(target)}">${label}</button>`
  function link({ game, code }, text) {
    const base =
      game === 'slump' ? '/flutter/?room=' : game === 'destination-london' ? '/destination-london/?join=' : game === 'racing' ? '/racing/?join=' : game === 'life' ? '/life/?join=' : game === 'risk' ? '/risk/?room=' : game === 'categories' ? '/categories/?join=' : '/' + game + '/lobby?code='
    return `<a class="go" href="${base}${encodeURIComponent(code)}">${text}</a>`
  }
  const picture = (avatar) => avatar
    ? `<img class="portrait" src="/avatars/${avatar.id}?v=${avatar.revision}" alt="">` : ''
  function avatars() {
    return `<h3>Your Game Room avatar</h3>
      <p>Choose a character to save it across Game Room games. Your avatar is visible to other players, spectators and anyone with its image link.</p>
      <input hidden type="file" accept="image/jpeg,image/png,image/webp" aria-label="Choose a picture">
      <div class="photo">${action('upload', 'Upload a photo')}<small>JPG, PNG or WebP · up to 8 MB</small></div>
      <div class="characters">${state.portraits.map((name, i) =>
        `<button data-action="preset" data-target="${i}" aria-pressed="${state.avatar.preset === i}">
          <img src="/avatars/${i}" alt="">${esc(name)}</button>`).join('')}</div>`
  }
  let crop
  function stopCrop() {
    crop?.close()
    crop = null
  }
  panel.onchange = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    event.target.value = ''
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 ** 2) {
      notice.textContent = 'Choose a JPG, PNG or WebP file up to 8 MB.'
      return
    }
    const owner = state.name
    try {
      const image = await createImageBitmap(file)
      if (!panel.open || tab !== 'avatar' || state.name !== owner) return image.close()
      stopCrop()
      crop = image
      $('.photo').innerHTML = `<canvas width="128" height="128" tabindex="0" aria-label="Avatar preview. Drag or use arrow keys to position."></canvas>
        <div><small>Drag to reposition</small><label>Zoom<input type="range" min="1" max="3" step=".05" value="1"></label>
        ${action('savePhoto', 'Save photo')} ${action('cancelPhoto', 'Cancel')}</div>`
      const canvas = $('canvas')
      const ctx = canvas.getContext('2d', { alpha: false })
      const zoom = $('input[type=range]')
      let x = image.width / 2, y = image.height / 2
      function paint(dx = 0, dy = 0) {
        const size = Math.min(image.width, image.height) / Number(zoom.value)
        const scale = size / canvas.clientWidth
        x = Math.min(image.width - size / 2, Math.max(size / 2, x - dx * scale))
        y = Math.min(image.height - size / 2, Math.max(size / 2, y - dy * scale))
        ctx.fillStyle = '#164873'
        ctx.fillRect(0, 0, 128, 128)
        ctx.drawImage(image, x - size / 2, y - size / 2, size, size, 0, 0, 128, 128)
      }
      let last
      canvas.onpointerdown = e => {
        canvas.setPointerCapture(e.pointerId)
        last = e
      }
      canvas.onpointermove = e => {
        if (canvas.hasPointerCapture(e.pointerId) && last) {
          paint(e.clientX - last.clientX, e.clientY - last.clientY)
          last = e
        }
      }
      canvas.onkeydown = e => {
        const step = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] }[e.key]
        if (!step) return
        e.preventDefault()
        paint(...step)
      }
      zoom.oninput = () => paint()
      paint()
      zoom.focus()
    } catch {
      stopCrop()
      notice.textContent = 'Could not open this picture. Try another image.'
    }
  }
  function savePhoto() {
    const data = $('canvas').getContext('2d').getImageData(0, 0, 128, 128).data
    let rgb = ''
    for (let i = 0; i < data.length; i += 4) rgb += String.fromCharCode(data[i], data[i+1], data[i+2])
    return request('avatar', { pixels: btoa(rgb) })
  }
  function friends() {
    const room = window.arkRoom
    const friendPhoto = (friend) => picture(friend?.avatarId && { id: friend.avatarId, revision: friend.avatarRevision })
    const invites = state.invites
      .map(
        (
          i,
        ) => `<div class="row"><div class="friend">${friendPhoto(state.friends.find(f => f.name === i.sender))}<div><b>${esc(i.sender)} invited you</b><small>${titles[i.game]} · ${esc(i.code)}</small></div></div>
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
            return `<div class="row"><div class="friend">${friendPhoto(f)}<div><b>${esc(f.name)}</b><small class="${f.presence ? 'online' : ''}">${status}</small></div></div>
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
    stopCrop()
    const y = panel.scrollTop
    if (!state.name) {
      main.innerHTML = `<h2>${register ? 'Create account' : 'Sign in'}</h2>
        <p>Keep your wins, invite friends and pick up your Risk campaigns on another device. One account works across every game.</p>
        <form class="auth" novalidate>
          <div class="field"><label>Account name<input name="name" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" aria-describedby="name-error name-hint"></label>
            <p class="error" id="name-error" role="alert"></p>
            ${register ? '<small id="name-hint">2 to 20 characters. Spaces are fine. Other players see this name.</small>' : ''}</div>
          <div class="field"><label>Password<input name="password" type="password" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="${register ? 'new' : 'current'}-password" aria-describedby="password-error password-hint"></label>
            <button type="button" class="show" data-action="show" aria-label="Show password">Show</button>
            <p class="error" id="password-error" role="alert"></p>
            ${register ? '<small id="password-hint">At least 8 characters. You don’t need capitals, numbers or symbols. There’s no password reset yet, so keep a note of it.</small>' : ''}</div>
          <button class="go">${register ? 'Create account' : 'Sign in'}</button>
        </form>${action('switch', register ? 'I already have an account' : 'Create account')}
        ${destination ? action('guest', 'Continue as guest') : ''}
        <p>Guest play is always available. Sign in before joining a room to save your results.</p>`
    } else {
      main.innerHTML = `<div class="row"><button class="profile" data-action="avatar" aria-label="Edit avatar">${picture(state.avatar)}<span>${esc(state.name)}<small>Edit avatar</small></span></button>${action('logout', 'Sign out')}</div>
        <nav>${action('friends', 'Friends' + (state.invites.length ? ' (' + state.invites.length + ')' : ''))}${action('games', 'My games')}${action('avatar', 'Avatar')}${state.admin ? '<a class="go" href="/admin">Admin</a>' : ''}</nav>
        ${tab === 'friends' ? friends() : tab === 'avatar' ? avatars() : games()}`
      $('nav [data-action="' + tab + '"]').setAttribute('aria-pressed', 'true')
    }
    panel.scrollTop = y
  }
  function clearErrors() {
    for (const input of root.querySelectorAll('.auth input')) input.removeAttribute('aria-invalid')
    for (const line of root.querySelectorAll('.auth .error')) line.textContent = ''
  }
  function showError({ message, field }) {
    const input = field && $('.auth input[name="' + field + '"]')
    if (!input) return (notice.textContent = message)
    $('#' + field + '-error').textContent = message
    input.setAttribute('aria-invalid', 'true')
    input.focus()
    input.closest('.field').scrollIntoView({ block: 'nearest' })
  }
  // A background sync must never swallow something the player asked for.
  async function request(action = 'sync', data = {}) {
    if (action === 'sync') {
      if (!acting && !current) await (current = send(action, data).finally(() => (current = null)))
      return
    }
    if (acting) return
    acting = true
    const submit = $('.auth .go')
    if (submit) submit.disabled = true
    try {
      await current
      await send(action, data)
    } finally {
      acting = false
      if (submit) submit.disabled = false
    }
  }
  async function send(action, data) {
    try {
      const response = await fetch('/api/account', {
        method: 'POST',
        headers: { 'X-Ark': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, game, page: path || 'home', view: !viewed, ...data }),
        // Older iPhones have no AbortSignal.timeout.
        signal: AbortSignal.timeout?.(20000),
      }).catch(() => {
        throw Error('Couldn’t reach Game Room. Check your connection and try again.')
      })
      const next = await response.json().catch(() => {
        throw Error('Game Room is unavailable. Try again in a minute.')
      })
      if (!response.ok) throw Object.assign(Error(next.error), { field: next.field })
      viewed = true
      const changed = state.name !== next.name
      const newPortrait = changed || next.avatar?.revision !== state.avatar?.revision
      state = next
      if (newPortrait) {
        window.arkAvatar = state.avatar
        window.dispatchEvent(new Event('ark-avatar'))
      }
      if (changed) {
        window.arkUser = state.name
        window.dispatchEvent(new Event('ark-user'))
      }
      const count =
        state.name && state.invites.length + state.friends.filter((f) => f.incoming && !f.accepted).length
      button.textContent =
        (state.name ? (game ? 'Friends' : state.name) : game ? 'Sign up' : 'Create account') +
        (count ? ' · ' + count : '')
      if (state.avatar) button.insertAdjacentHTML('afterbegin', picture(state.avatar))
      button.classList.toggle('alert', !!count)
      $('.owner').hidden = !state.admin || !!game || path === 'admin'
      if (
        panel.open &&
        (changed ||
          action !== 'sync' ||
          (state.name && tab !== 'avatar' && !root.activeElement?.matches('input,main button,main a')))
      )
        render()
      if (action !== 'sync')
        notice.textContent = action === 'avatar' ? 'Avatar saved for all games.' : action === 'invite' ? 'Invite sent to ' + data.target + '.' : ''
      if (state.name && destination && panel.open) return location.assign(destination)
      if (changed && game && action !== 'sync') location.reload()
    } catch (error) {
      if (action !== 'sync') showError(error)
    }
  }
  let destination = null
  panel.addEventListener('close', () => {
    destination = null
    stopCrop()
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
  window.addEventListener('ark-edit-avatar', () => {
    button.click()
    if (state.name) {
      tab = 'avatar'
      render()
    }
  })
  if (game) {
    const hideDuringPlay = () => {
      button.hidden = document.documentElement.matches('.in-game,.ark-playing')
    }
    hideDuringPlay()
    new MutationObserver(hideDuringPlay).observe(document.documentElement, { attributeFilter: ['class'] })
  }
  panel.onclick = (event) => {
    const { action, target } = event.target.closest('[data-action]')?.dataset ?? {}
    if (!action) return
    notice.textContent = ''
    if (action === 'preset') return request('avatar', { preset: Number(target) })
    if (action === 'upload') return $('input[type=file]').click()
    if (action === 'savePhoto') return savePhoto()
    if (action === 'cancelPhoto') return render()
    if (action === 'close') return panel.close()
    if (action === 'show') {
      const input = $('input[name=password]')
      const hidden = input.type === 'password'
      input.type = hidden ? 'text' : 'password'
      const toggle = $('.show')
      toggle.textContent = hidden ? 'Hide' : 'Show'
      toggle.setAttribute('aria-label', (hidden ? 'Hide' : 'Show') + ' password')
      return
    }
    if (action === 'switch') {
      const typed = Object.fromEntries(new FormData($('.auth')))
      register = !register
      render()
      for (const [key, value] of Object.entries(typed)) $('input[name=' + key + ']').value = value
      return
    }
    if (action === 'guest' && destination) {
      sessionStorage.arkGuest = '1'
      return location.assign(destination)
    }
    if (action === 'friends' || action === 'games' || action === 'avatar') {
      tab = action
      panel.scrollTop = 0
    } else {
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
    notice.textContent = ''
    clearErrors()
    request(
      state.name ? 'request' : register ? 'register' : 'login',
      Object.fromEntries(new FormData(event.target)),
    )
  }
  panel.addEventListener('input', (event) => {
    if (event.target.matches('.auth input') && event.target.hasAttribute('aria-invalid')) clearErrors()
  })
  request()
  setInterval(() => {
    if (!document.hidden) request()
  }, 20000)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) request()
  })
})()
