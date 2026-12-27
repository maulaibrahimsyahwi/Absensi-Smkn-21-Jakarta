// ====================================================================
// Service Worker - Sistem Absensi & Presensi SMKN 21 Jakarta
// Memberikan kemampuan PWA Offline-Aware, Cache Cepat, & Background Sync
// ====================================================================

const CACHE_NAME = "smkn21-absensi-cache-v10";

// Aset statis inti yang dicache saat instalasi service worker
const CORE_ASSETS = [
  "/",
  "/index.html",
  "/manifest.json",
  "/favicon.png",
  "/favicon-32x32.png",
  "/favicon.ico",
  "/apple-touch-icon.png",
  "/icon-192.png",
  "/icon-512.png",
];

// 1. Install Event: Pra-cache aset inti (satu aset 404 tidak menggagalkan seluruh SW)
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => Promise.all(CORE_ASSETS.map((a) => cache.add(a).catch(() => {}))))
      .then(() => self.skipWaiting()),
  );
});

// 2. Activate Event: Bersihkan cache versi lama (termasuk unggahan lama di v2)
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames.map((name) => {
            if (name !== CACHE_NAME) {
              return caches.delete(name);
            }
          }),
        );
      })
      .then(() => self.clients.claim()),
  );
});

// 3. Fetch Event: Strategi caching cerdas
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Jangan cache request non-GET atau request WebSocket/Chrome Extension
  if (request.method !== "GET" || url.protocol.startsWith("chrome-extension")) {
    return;
  }

  // Lewati semua request internal Vite / HMR / Dev modules agar tidak mengganggu hot reload
  if (
    url.pathname.startsWith("/@") ||
    url.pathname.startsWith("/node_modules/") ||
    url.pathname.startsWith("/src/")
  ) {
    return;
  }

  // JANGAN CACHE API (Supabase & Backend Flask) maupun berkas privat unggahan / signed URL (UU PDP / AUD-06)
  // Biarkan request API & dokumen sensitif selalu langsung ke server (Network-Only)
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/rest/v1/") ||
    url.pathname.startsWith("/auth/v1/") ||
    url.hostname.includes("supabase.co") ||
    url.pathname.startsWith("/static/uploads/") ||
    url.pathname.includes("/lampiran") ||
    url.pathname.includes("/dokumen/") ||
    url.searchParams.has("sig") ||
    request.headers.has("Authorization")
  ) {
    return;
  }

  // Stale-While-Revalidate untuk gambar profil avatar dan aset statis yang sering diakses
  if (
    request.destination === "image" ||
    url.pathname.startsWith("/static/") ||
    url.pathname.endsWith(".png") ||
    url.pathname.endsWith(".jpg") ||
    url.pathname.endsWith(".jpeg") ||
    url.pathname.endsWith(".svg")
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) => {
        return cache.match(request).then((cachedResponse) => {
          const fetchPromise = fetch(request)
            .then((networkResponse) => {
              if (networkResponse && networkResponse.status === 200) {
                void cache.put(request, networkResponse.clone()).catch(() => {});
              }
              return networkResponse;
            })
            .catch(() => cachedResponse);

          return cachedResponse || fetchPromise;
        });
      }),
    );
    return;
  }

  // Network-First untuk Navigasi Halaman (HTML)
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseToCache = networkResponse.clone();
            void caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, responseToCache))
              .catch(() => {});
          }
          return networkResponse;
        })
        .catch(() => {
          return caches.match(request).then((cachedResponse) => {
            return cachedResponse || caches.match("/index.html");
          });
        }),
    );
    return;
  }

  // Cache-First untuk Aset Statis Lainnya (JS, CSS, Fonts)
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const fetchPromise = fetch(request)
        .then((networkResponse) => {
          if (
            networkResponse &&
            networkResponse.status === 200 &&
            networkResponse.type === "basic"
          ) {
            const responseToCache = networkResponse.clone();
            void caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, responseToCache))
              .catch(() => {});
          }
          return networkResponse;
        })
        .catch(() => {
          return cachedResponse;
        });

      return cachedResponse || fetchPromise;
    }),
  );
});

// ====================================================================
// 4. PWA Background Sync: Membangunkan Tab Aplikasi untuk Sinkronisasi
// ====================================================================
// Pengiriman payload dilakukan oleh thread utama aplikasi karena token autentikasi
// tersimpan di sesi aman/localStorage yang tidak dapat diakses secara langsung oleh Service Worker.
self.addEventListener("sync", (event) => {
  if (event.tag !== "sync-attendance-queue") return;
  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      if (clients.length === 0) {
        throw new Error("Tidak ada tab aktif untuk sinkronisasi antrean");
      }
      clients.forEach((client) => {
        client.postMessage({ type: "OFFLINE_SYNC_REQUEST" });
      });
    })(),
  );
});

// ====================================================================
// 4b. Pembersihan Cache Berkas Privat Saat Logout (UU PDP / AUD-06)
// ====================================================================
self.addEventListener("message", (event) => {
  if (event.origin !== self.location.origin) {
    return;
  }
  if (event.data?.type === "PURGE_SENSITIVE_CACHE") {
    event.waitUntil(
      caches.keys().then((names) =>
        Promise.all(
          names.map((name) =>
            caches.open(name).then((cache) =>
              cache.keys().then((reqs) =>
                Promise.all(
                  reqs
                    .filter((req) => {
                      const u = new URL(req.url);
                      return (
                        u.pathname.startsWith("/static/uploads/") ||
                        u.searchParams.has("sig") ||
                        u.pathname.includes("/lampiran") ||
                        u.pathname.includes("/dokumen/")
                      );
                    })
                    .map((req) => cache.delete(req)),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
});

// ====================================================================
// 5. PWA Web Push Notification (W3C Push API & RFC 8292)
// Menampilkan notifikasi sistem / lockscreen saat aplikasi ditutup
// ====================================================================
self.addEventListener("push", (event) => {
  let data = {
    title: "SMKN 21 Jakarta",
    body: "Pemberitahuan baru dari sistem absensi sekolah.",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    url: "/portal-siswa",
    tag: "smkn21-notif",
  };

  if (event.data) {
    try {
      const payload = event.data.json();
      data = { ...data, ...payload };
    } catch (e) {
      data.body = event.data.text() || data.body;
    }
  }

  const options = {
    body: data.body,
    icon: data.icon || "/icon-192.png",
    badge: data.badge || "/icon-192.png",
    tag: data.tag || "smkn21-notif",
    vibrate: [200, 100, 200],
    data: {
      url: data.url || "/portal-siswa",
      ...data.data,
    },
    actions: [
      { action: "open", title: "Buka Aplikasi" },
      { action: "close", title: "Tutup" },
    ],
  };

  event.waitUntil(self.registration.showNotification(data.title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  if (event.action === "close") return;

  const targetUrl = event.notification.data?.url || "/portal-siswa";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url && "focus" in client) {
            client.navigate(targetUrl);
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      }),
  );
});
