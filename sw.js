/* Newest copy when online, the last one seen when not. What is stored is still encrypted. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open("longview");
    try { const r = await fetch(u.href, { cache: "no-cache" }); if (r.ok) await c.put(u.pathname, r.clone()); return r; }
    catch (x) { const r = await c.match(u.pathname); if (r) return r; throw x; }
  })());
});
