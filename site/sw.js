// Keeps the page itself (never a photo), so it opens without a connection
// and can say what's wrong.
const SHELL = "life-on-shuffle-v5";
const FILES = ["./", "styles.css", "app.js", "mixes.js", "onedrive.js", "icloud.js", "places.js", "sound.js", "weather.js", "zen-sound.js", "data/towns.txt", "data/map.json", "data/timezones.js", "config.js", "felt.webp", "icon.svg", "icon-180.png", "manifest.webmanifest"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("life-on-shuffle-") && k !== SHELL).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // The newest from the network first. An address with a ?… (coming back from
  // signing in) is never kept.
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok && !url.search) { const copy = r.clone(); caches.open(SHELL).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) ?? Response.error()));
});
