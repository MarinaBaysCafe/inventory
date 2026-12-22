/* Always fetch the newest app files, so a reload is all it takes to update. The saved copy is only for offline use. */
const CACHE = "inventory-app";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/__/")) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request.url, { cache: "no-cache" });
      if (res.ok) await cache.put(e.request, res.clone());
      return res;
    } catch (err) {
      const saved = await cache.match(e.request);
      if (saved) return saved;
      throw err;
    }
  })());
});
