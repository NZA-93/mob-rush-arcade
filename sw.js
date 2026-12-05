const CACHE = "mob-rush-v1";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./favicon.svg",
  "./css/style.css",
  "./js/audio.js",
  "./js/buffs.js",
  "./js/constants.js",
  "./js/level.js",
  "./js/main.js",
  "./js/quality.js",
  "./js/records.js",
  "./js/render3d.js",
  "./js/rng.js",
  "./js/seeds.js",
  "./js/settings.js",
  "./js/sim.js",
  "./js/sim/buffs.js",
  "./js/sim/cards.js",
  "./js/sim/fx.js",
  "./js/sim/gates.js",
  "./js/sim/runners.js",
  "./js/vendor/three.slim.min.js",
  "./js/zones.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const fresh = fetch(event.request)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || fresh;
    })
  );
});
