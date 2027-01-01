// Each GitHub Pages project has its own scope, even on a shared origin.
const prefix = 'stromneo-shell-' + self.registration.scope + '-';
const version = prefix + 'VERSION_HASH';
const shell = [/* FILES */];
const url = path => new URL(path, self.registration.scope).href;
self.addEventListener('install', event => {
  // Leave the previous version running until the writer closes all windows.
  event.waitUntil(caches.open(version).then(cache =>
    cache.addAll(shell.map(file => new Request(url(file), { cache: 'reload' })))));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith(prefix) && key !== version)
    .map(key => caches.delete(key)))));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const path = new URL(request.url).pathname.slice(new URL(self.registration.scope).pathname.length);
  const key = path || 'index.html';
  if (!shell.includes(key) && !key.startsWith('dictation/runtime/') && !key.startsWith('dict/')) return;
  event.respondWith((async () => {
    const cache = await caches.open(version);
    const cached = await cache.match(url(key));
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok && response.status === 200) {
      try { await cache.put(url(key), response.clone()); } catch { /* low space */ }
    }
    return response;
  })());
});
