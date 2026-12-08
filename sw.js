/* Service Worker for 2ndHeart PWA */
const CACHE_NAME = 'secondheart-v141';

const STATIC_ASSETS = [
  './',
  'index.html',
  'landing.css',
  'landing-scene.js',
  'configurator.html',
  'style.css',
  'app.js',
  'bitfield.js',
  'manifest.webmanifest',
  'fonts/GeistPixel-Square.woff2',
  'fonts/GeistMono-Variable.woff2',
  'vendor/three/three.module.min.js',
  'vendor/three/addons/controls/OrbitControls.js',
  'vendor/three/addons/environments/RoomEnvironment.js',
  'vendor/three/addons/exporters/GLTFExporter.js',
  'vendor/lenis/lenis.mjs',
  'icons/logo.png',
  'icons/logo-dark.png',
  'icons/product-logo.png',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-192.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'icons/apps/nextcloud.svg',
  'icons/apps/immich.svg',
  'icons/apps/jellyfin.svg',
  'icons/apps/home-assistant.svg',
  'icons/apps/pi-hole.svg',
  'icons/apps/vaultwarden.svg',
  'media/hero-poster.webp',
  'media/os-poster.webp',
  'media/vorteil-datenschutz.webp',
  'media/vorteil-basteln.webp',
  'media/vorteil-hardware.webp',
  'media/vorteil-recycling.webp',
  'media/render-01.webp',
  'media/render-02.webp',
  'media/render-03.webp',
  'media/render-04.webp',
  'media/kit-case.webp'
];

// External assets that can be safely cached on first load / prefetch
const CDN_ORIGINS = [
  'cdn.jsdelivr.net',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Only handle GET requests
  if (req.method !== 'GET') return;

  // Handle HTML navigation (Network First, fallback to cache)
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return networkResponse;
        })
        .catch(() => {
          return caches.match(req).then((cached) => cached || caches.match('./') || caches.match('index.html'));
        })
    );
    return;
  }

  // Handle CDN dependencies (Three.js, Geist fonts, etc.) - Stale-While-Revalidate
  const isCdn = CDN_ORIGINS.some((origin) => url.hostname.includes(origin));
  const isSameOrigin = url.origin === self.location.origin;

  if (isCdn || isSameOrigin) {
    event.respondWith(
      caches.match(req).then((cachedResponse) => {
        const fetchPromise = fetch(req)
          .then((networkResponse) => {
            if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque')) {
              const clone = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
            }
            return networkResponse;
          })
          .catch(() => {
            // Network failure: cachedResponse (if present) will be used
            return cachedResponse;
          });

        return cachedResponse || fetchPromise;
      })
    );
  }
});
