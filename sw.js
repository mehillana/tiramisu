// Guarda la interfície per poder obrir Tiramisú sense connexió. El model el guarda la mateixa llibreria.
const CACHE = 'tiramisu-v4';
const FITXERS = ['./', './index.html', './xat.html', './inici.js', './fonts/fonts.css', './fonts/mona-sans-latin-wght-normal.woff2', './fonts/mona-sans-latin-ext-wght-normal.woff2', './estil.css', './app.js', './patrons.js', './treballador.js', './vendor/web-llm.js', './icon.svg', './icon-32.png', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './manifest.webmanifest'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FITXERS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('tiramisu-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Xarxa primer (per tenir sempre l'última versió) i, si no hi ha connexió, la còpia guardada.
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((r) => { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)); return r; })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./xat.html')))
  );
});
