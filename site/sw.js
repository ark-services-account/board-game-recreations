// Multiplayer state and accounts must always come from the server.
self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate' || event.request.method !== 'GET') return
  const game = new URL(event.request.url).pathname.split('/')[1]
  const title = game === 'racing' ? 'Really Nasty Horse Racing Game'
    : game === 'destination-london' ? 'Destination London' : 'ARK Game Room'
  event.respondWith(
    fetch(event.request).catch(
      () =>
        new Response(
          `<!doctype html><meta name="viewport" content="width=device-width"><title>${title}</title><body style="background:#07182f;color:white;font:18px system-ui;text-align:center;padding:18vh 6vw"><h1>${title}</h1>Reconnect to the internet to play.<p><a style="color:#ffdb71" href="">Try again</a>`,
          { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } },
        ),
    ),
  )
})
