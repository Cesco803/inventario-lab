// sw.js - Service Worker for offline shell & vendor caching.
const CACHE_NAME = 'inv-lab-v2';

const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './icons/icon.svg',
  './js/app.js',
  './js/api.js',
  './js/store.js',
  './js/search.js',
  './js/units.js',
  './js/ui.js',
  './js/sdsLinks.js',
  './js/daSistemareHelper.js',
  './js/scanner.js',
  './js/labels.js',
  './js/csv-import.js',
  './js/views/home.js',
  './js/views/confezione.js',
  './js/views/sostanza.js',
  './js/views/nuovo.js',
  './js/views/etichette.js',
  './js/views/daSistemare.js',
  './js/views/scan.js',
  './js/views/impostazioni.js',
  './vendor/bwip-js-min.js',
  './vendor/barcode-detector-ponyfill.js',
  './vendor/zxing-exported.js',
  './vendor/zxing_reader.wasm',
  './ghs/GHS01.svg',
  './ghs/GHS02.svg',
  './ghs/GHS03.svg',
  './ghs/GHS04.svg',
  './ghs/GHS05.svg',
  './ghs/GHS06.svg',
  './ghs/GHS07.svg',
  './ghs/GHS08.svg',
  './ghs/GHS09.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      });
    })
  );
});
