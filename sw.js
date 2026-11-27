/**
 * ============================================================================
 * SERVICE WORKER: PRESENSI GURU — SMP N 1 MEKARJAYA
 * Mengelola cache aset statis agar ringan, cepat, dan siap offline (PWA)
 * ============================================================================
 */

const CACHE_NAME = "presensi-guru-smpn1-mekarjaya-v1";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./css/style.css",
  "./js/config.js",
  "./js/app.js"
];

const OPTIONAL_ASSETS = [
  "./assets/logo-sekolah.png",
  "./assets/logo-pemkab.png",
  "./assets/app-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      // Simpan aset inti secara wajib
      await cache.addAll(CORE_ASSETS);
      // Simpan aset opsional secara toleran agar tidak gagal jika file gambar belum diunggah
      await Promise.allSettled(
        OPTIONAL_ASSETS.map((url) =>
          fetch(url)
            .then((res) => {
              if (res && res.ok) {
                return cache.put(url, res);
              }
              return null;
            })
            .catch(() => null)
        )
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) {
            return caches.delete(name);
          }
          return null;
        })
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") {
    return;
  }

  const url = new URL(req.url);

  // Jangan pernah men-cache endpoint Google Apps Script atau gambar Google Drive dinamis
  if (
    url.hostname.includes("script.google.com") ||
    url.hostname.includes("script.googleusercontent.com") ||
    url.hostname.includes("drive.google.com") ||
    url.hostname.includes("googleusercontent.com")
  ) {
    return;
  }

  // Strategi Stale-While-Revalidate untuk aset lokal & CDN library
  event.respondWith(
    caches.match(req).then((cachedResponse) => {
      const networkFetch = fetch(req)
        .then((networkResponse) => {
          if (
            networkResponse &&
            (networkResponse.status === 200 || networkResponse.type === "opaque")
          ) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(req, responseClone);
            });
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || networkFetch;
    })
  );
});