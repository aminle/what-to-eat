
const cacheName = "what-to-eat-web-v1";
const shell = [
  "./index.html", "./styles.css", "./app.js", "./recipes.js", "./manifest.webmanifest",
  "./assets/icon-180.png", "./assets/icon-192.png", "./assets/icon-512.png",
  "./assets/nasi-lemak.webp", "./assets/char-kway-teow.webp", "./assets/rendang.webp",
  "./assets/nasi-kandar.webp", "./assets/laksa-sarawak.webp", "./assets/cendol.webp",
  "./assets/roti-canai.webp", "./assets/satay-ayam.webp", "./assets/ayam-masak-merah.webp",
  "./assets/ayam-buttermilk.webp", "./assets/ayam-masak-lemak.webp", "./assets/hokkien-mee.webp",
  "./assets/assam-laksa.webp", "./assets/chicken-rice.webp", "./assets/gulai-ikan-patin.webp",
  "./assets/bubur-lambuk.webp"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(shell)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith("what-to-eat-web-") && key !== cacheName).map((key) => caches.delete(key))
  )));
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (!url.href.startsWith(self.registration.scope)) return;

  const resource = "./" + url.pathname.slice(new URL(self.registration.scope).pathname.length);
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
