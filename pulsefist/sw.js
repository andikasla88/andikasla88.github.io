/* sw.js — lets the installed app open without the internet.
   Game files: network first (so an updated folder shows up straight away), falling back to the saved copy.
   Libraries, fonts and the pose model from their CDNs: saved the first time they load, then served from the saved copy.
   Music is streamed with range requests, so it always comes from the local server. */
'use strict';
const VERSION = 'pulsefist-v51';
const CORE = ['./', 'index.html', 'jelly.html', 'manifest.json', 'moves.html', 'beatfinder.js', 'coach.js', 'clipcoach.js', 'moves_yuki.js', 'cast.js', 'boxer_hana.js', 'GLTFLoader.js', 'environments.js', 'exercises.js', 'camp.js', 'gym.js', 'holder.js', 'mitts.js', 'bag.js', 'yourmove.js', 'music.js', 'post.js', 'punches.js', 'targets.js', 'tracks.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-192.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'];
const CDN = ['cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'storage.googleapis.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'unpkg.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(CORE.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => null)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('pulsefist-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (/\.(mp3|m4a|ogg|wav)$/i.test(url.pathname)) return;
    e.respondWith(fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return res; })
      .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
  } else if (CDN.includes(url.hostname)) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => { if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return res; })));
  }
});
