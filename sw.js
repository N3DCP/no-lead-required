// --- Offline support ---
// Saves the site and its libraries in the browser so it opens without internet.
// Only works over https (such as GitHub Pages) or localhost, not from a double-clicked file.
const CACHE = 'no-lead-v2';
const CDN = 'https://cdn.jsdelivr.net/npm/';
const FILES = [
  './', 'index.html', 'styles.css', 'script.js', 'pdf-worksheet.js', 'shortcuts.js', 'manifest.json', 'icon-192.png', 'icon-512.png',
  CDN + 'mathlive@0.105.3/mathlive.min.js',
  CDN + 'pdfjs-dist@4.10.38/build/pdf.min.mjs',
  CDN + 'pdfjs-dist@4.10.38/build/pdf.worker.min.mjs'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const url = e.request.url;
  const own = url.startsWith(self.registration.scope);
  if (e.request.method !== 'GET' || !(own || url.startsWith(CDN))) return;

  const download = () => fetch(e.request).then(res => {
    if (res.ok) {
      const copy = res.clone();
      e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy)));
    }
    return res;
  });
  const saved = () => caches.match(e.request);
  // your own files: newest when online. Libraries are pinned, so the saved copy is fine.
  e.respondWith(own
    ? download().catch(saved)
    : saved().then(hit => hit || download()));
});
