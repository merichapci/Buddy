const CACHE = "buddy-ai-v26";
const ASSETS = ["./", "./index.html", "./css/styles.css", "./manifest.webmanifest", "./icon.svg",
  "./js/app.js", "./js/auth.js", "./js/brain.js", "./js/context.js", "./js/evolution.js",
  "./js/memory.js", "./js/personality.js", "./js/voice.js"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(fetch(e.request).then(res => {
    const copy = res.clone();
    caches.open(CACHE).then(c => c.put(e.request, copy));
    return res;
  }).catch(() => caches.match(e.request)));
});
