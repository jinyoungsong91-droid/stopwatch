/* 알토스 영어 페이지 오프라인 캐시 — 항상 네트워크 먼저, 끊겼을 때만 캐시 */
const CACHE = 'altos-v12';
const AUDIO = 'altosaudio-2'; /* 음성 파일은 내용이 바뀌면 이름이 바뀌므로 따로 오래 보관 */
const PRE = ['altos.html', 'altos.webmanifest', 'altos-icon-192.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => (k.startsWith('altos-') && k !== CACHE) || (k.startsWith('altosaudio-') && k !== AUDIO)).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const font = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (font) {
    e.respondWith(caches.open(CACHE).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req, { cache: 'no-cache' }).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  if (url.origin !== location.origin) return;
  if (url.pathname.includes('/altos-audio/')) {
    e.respondWith(caches.open(AUDIO).then(async c => {
      const hit = await c.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok && r.status === 200) c.put(req, r.clone());
      return r;
    }));
    return;
  }
  /* 네트워크 먼저. 단, 신호가 약해 4초 넘게 걸리면 저장본을 먼저 보여 줍니다 */
  e.respondWith(new Promise(resolve => {
    let done = false;
    const cached = () => caches.match(req, { ignoreSearch: true });
    const net = fetch(req, { cache: 'no-cache' }).then(r => {
      if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); }
      return r;
    });
    net.then(r => { if (!done) { done = true; resolve(r); } })
       .catch(() => cached().then(hit => { if (!done) { done = true; resolve(hit || Response.error()); } }));
    setTimeout(() => cached().then(hit => { if (hit && !done) { done = true; resolve(hit); } }), 4000);
  }));
});
