const banner = document.getElementById('install')
const again = document.getElementById('installAgain')
const add = document.getElementById('add')
const standalone = matchMedia('(display-mode: standalone)')
const installed = () => standalone.matches || navigator.standalone
let promptEvent
function showInstall() {
  again.hidden = installed()
  banner.hidden = installed() || Number(localStorage.installLater) > Date.now()
}
showInstall()
standalone.addEventListener('change', showInstall)
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  promptEvent = e
  add.hidden = false
  add.textContent = 'Install app'
})
window.addEventListener('appinstalled', () => {
  banner.hidden = again.hidden = true
})
document.getElementById('later').onclick = () => {
  banner.hidden = true
  localStorage.installLater = Date.now() + 7 * 86400000
}
again.onclick = () => {
  banner.hidden = false
  banner.scrollIntoView({ block: 'center' })
  add.focus()
}
add.onclick = async () => {
  if (promptEvent) {
    const e = promptEvent
    promptEvent = null
    await e.prompt()
    if ((await e.userChoice).outcome === 'accepted') banner.hidden = true
    return
  }
  const ios =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  document.getElementById('hint').textContent = ios
    ? 'In Safari, tap Share, then Add to Home Screen. Enable Open as Web App and tap Add.'
    : /Android/.test(navigator.userAgent)
      ? 'In Chrome, open ⋮ and choose Add to Home screen, then Install.'
      : 'Open the browser menu and choose Install ARK Game Room or Add to Dock. If unavailable, try Chrome or Edge.'
  add.hidden = true
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
