'use strict';
/* Keeps the app working offline, and serves saved photos to the page. Built by build-web.py. */
const CACHE = 'lungebox-__HASH__', FILES = __FILES__;
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('lungebox-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));

let db;
const open = () => db || (db = new Promise((ok, no) => { const r = indexedDB.open('servings', 1); r.onsuccess = () => { r.result.onclose = () => { db = null; }; ok(r.result); }; r.onupgradeneeded = () => r.transaction.abort(); r.onerror = () => { db = null; no(r.error); }; }));
async function photo(id) {
  try {
    const d = await open();
    const blob = await new Promise((ok, no) => { const r = d.transaction('photos').objectStore('photos').get(id); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    if (blob) return new Response(blob, {headers: {'content-type': 'image/jpeg', 'cache-control': 'private, max-age=31536000, immutable'}});
  } catch (e) { /* falls through */ }
  return new Response('', {status: 404});
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), base = new URL(self.registration.scope);
  if (e.request.method !== 'GET' || u.origin !== base.origin || !u.pathname.startsWith(base.pathname)) return;
  const path = u.pathname.slice(base.pathname.length), m = path.match(/^(?:photo|thumb)\/([a-f0-9-]{36})$/);
  if (m) return e.respondWith(photo(m[1]));
  e.respondWith(caches.open(CACHE).then(c => c.match(path || './', {ignoreSearch: true})).then(r => r || fetch(e.request)));
});
