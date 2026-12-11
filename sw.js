/* THU's Poultry app: keeps the site working on a weak or missing network.
   Pages and prices always come fresh from the network when it is there;
   the saved copy is only used when the phone is offline. */
const CACHE = "thus-poultry-v1";
const CORE = ["/", "/index.html", "/catalog.json", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* Network first; on success keep a copy, on failure use the last copy. */
function fresh(req, key) {
  return fetch(req).then(res => {
    if (res && (res.ok || res.type === "opaque")) {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(key || req, copy));
    }
    return res;
  }).catch(() => caches.match(key || req).then(hit => hit || Promise.reject(new Error("offline"))));
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Opening the app or the site: always the newest page, saved page when offline.
  if (req.mode === "navigate") {
    e.respondWith(fresh(req, "/index.html"));
    return;
  }
  // Prices and products from the Google Sheet: newest when online, last seen when offline.
  if (url.hostname === "docs.google.com" && url.pathname.includes("/gviz/")) {
    e.respondWith(fresh(req));
    return;
  }
  // Fonts: keep them once downloaded.
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(caches.match(req).then(hit => hit || fresh(req)));
    return;
  }
  // The site's own files (icons, photos, catalog): newest when online.
  if (url.origin === self.location.origin) {
    e.respondWith(fresh(req));
  }
});
