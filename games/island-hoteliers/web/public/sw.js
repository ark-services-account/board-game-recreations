// Only immutable assets are cached. Live matches and HTML always come from the server.
const cacheName = "island-static-v3";
self.addEventListener("install", (e) => e.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  const req = event.request,
    url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(
        () =>
          new Response(
            '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Island Hoteliers</title><body style="background:#073841;color:white;font:18px system-ui;text-align:center;padding:20vh 8vw"><h1>Island Hoteliers</h1><p>Reconnect to the internet to return to your table.</p><button style="background:#ffce46;border-radius:15px;border:none;font:bold 18px system-ui;padding:16px 30px" onclick="location.reload()">Try again</button></body>',
            { headers: { "Content-Type": "text/html; charset=utf-8" } },
          ),
      ),
    );
    return;
  }
  if (!url.pathname.startsWith(new URL("assets/", self.registration.scope).pathname)) return;
  event.respondWith(
    caches.open(cacheName).then(async (cache) => {
      const hit = await cache.match(req);
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok) await cache.put(req, r.clone()).catch(() => {});
      return r;
    }),
  );
});
