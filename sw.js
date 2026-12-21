const CACHE_NAME = "estre-2027-shell-v3";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./css/styles.css",
  "./js/app.js",
  "./js/circuits.js",
  "./js/logos.js",
  "./js/calendar-sync.js",
  "./assets/ke-logo-dark.png",
  "./assets/ke-monogram-dark.png",
  "./assets/race-logos/bahrain-2027.svg",
  "./assets/race-logos/barcelona-gtwc-2027.png",
  "./assets/race-logos/bathurst-2027.png",
  "./assets/race-logos/cota-wec-2027.svg",
  "./assets/race-logos/daytona-2027.png",
  "./assets/race-logos/detroit-2027.png",
  "./assets/race-logos/fuji-2027.svg",
  "./assets/race-logos/imola-wec-2027.png",
  "./assets/race-logos/indy-2027.svg",
  "./assets/race-logos/lagunaseca-2027.svg",
  "./assets/race-logos/lemans-2027.svg",
  "./assets/race-logos/longbeach-2027.svg",
  "./assets/race-logos/macao-2027.png",
  "./assets/race-logos/nurburgring-24h-2027.svg",
  "./assets/race-logos/nurburgring-gtwc-2027.svg",
  "./assets/race-logos/petitlemans-2027.svg",
  "./assets/race-logos/qatar-2027.svg",
  "./assets/race-logos/roadamerica-2027.svg",
  "./assets/race-logos/saopaulo-2027.png",
  "./assets/race-logos/sebring-2027.svg",
  "./assets/race-logos/series-gtwc.svg",
  "./assets/race-logos/series-igtc.png",
  "./assets/race-logos/series-imsa.svg",
  "./assets/race-logos/series-wec.png",
  "./assets/race-logos/silverstone-2027.png",
  "./assets/race-logos/spa-wec-2027.svg",
  "./assets/race-logos/spa24-2027.svg",
  "./assets/race-logos/suzuka-icon.png",
  "./assets/race-logos/watkinsglen-2027.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  if (url.pathname.endsWith("races.json")) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
          return res;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const networkFetch = fetch(event.request)
          .then((res) => {
            if (res && res.status === 200) {
              const clone = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      if (list.length > 0) return list[0].focus();
      return clients.openWindow("./index.html");
    })
  );
});
