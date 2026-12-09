
const cacheName = "what-to-eat-web-v6";
const shell = [
  "./index.html", "./styles.css?v=6", "./app.js?v=6", "./recipes.js", "./manifest.webmanifest",
  "./ingredients.js", "./chat.js?v=6", "./chat-logic.js?v=5", "./place-search.js", "./chat-config.js",
  "./assets/icon-180.png", "./assets/icon-192.png", "./assets/icon-512.png",
  "./assets/nasi-lemak.webp", "./assets/char-kway-teow.webp", "./assets/rendang.webp",
  "./assets/nasi-kandar.webp", "./assets/laksa-sarawak.webp", "./assets/cendol.webp",
  "./assets/roti-canai.webp", "./assets/satay-ayam.webp", "./assets/ayam-masak-merah.webp",
  "./assets/ayam-buttermilk.webp", "./assets/ayam-masak-lemak.webp", "./assets/hokkien-mee.webp",
  "./assets/assam-laksa.webp", "./assets/chicken-rice.webp", "./assets/gulai-ikan-patin.webp",
  "./assets/bubur-lambuk.webp"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(shell)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith("what-to-eat-web-") && key !== cacheName).map((key) => caches.delete(key))
  )).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (!url.href.startsWith(self.registration.scope)) return;

  const resource = "./" + url.pathname.slice(new URL(self.registration.scope).pathname.length) + url.search;
  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).catch(() =>
      caches.open(cacheName).then((cache) => cache.match("./index.html"))
    ));
  } else if (shell.includes(resource)) {
    event.respondWith(caches.open(cacheName).then((cache) =>
      cache.match(event.request).then((response) => response || fetch(event.request))
    ));
  }
});
