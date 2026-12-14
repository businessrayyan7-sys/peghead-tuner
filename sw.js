/* Offline cache. Bump VERSION when any app file changes. */
const VERSION = "peghead-v11";
const FILES = ["./", "index.html", "css/app.css?v=11", "js/pitch.js?v=11", "js/instruments.js?v=11", "js/core.js?v=11", "js/tuner.js?v=11",
  "js/metronome.js?v=11", "js/chords.js?v=11", "js/ear.js?v=11", "js/shell.js?v=11",
  "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png",
  "icons/apple-touch-icon.png", "icons/favicon-32.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Network first for app files so updates arrive; cache as fallback (and for fonts).
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    fetch(e.request).then(res => {
      if (res.ok && (new URL(e.request.url).origin === location.origin || e.request.url.includes("fonts.g"))) {
        const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(e.request).then(r => r || caches.match("index.html")))
  );
});
