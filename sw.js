// RCMS 정산 시뮬레이터 — 오프라인 실행용 서비스 워커
// 앱을 고친 뒤 배포할 때는 아래 VERSION 숫자만 올리면 사용자에게 새 버전이 반영됩니다.
const VERSION = 'v1.2.0';
const CACHE = 'rcms-sim-' + VERSION;
const LOCAL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];
const CDN = [
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js'
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(LOCAL);
    // 외부 도구는 실패해도 설치를 막지 않음 (처음 사용할 때 다시 받음)
    await Promise.all(CDN.map(u => fetch(u, { mode: 'cors' }).then(r => r.ok && c.put(u, r)).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('rcms-sim-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  if (sameOrigin) {
    // 앱 파일: 인터넷이 되면 최신 파일, 안 되면 저장된 파일
    e.respondWith((async () => {
      try {
        const r = await fetch(req);
        if (r.ok) (await caches.open(CACHE)).put(req, r.clone());
        return r;
      } catch (_) {
        return (await caches.match(req)) || (await caches.match('./index.html'));
      }
    })());
  } else if (/cdnjs\.cloudflare\.com|fonts\.(googleapis|gstatic)\.com/.test(url.host)) {
    // 외부 도구·글꼴: 저장된 것 우선 (버전이 고정되어 있어 바뀌지 않음)
    e.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      try {
        const r = await fetch(req);
        if (r.ok || r.type === 'opaque') (await caches.open(CACHE)).put(req, r.clone());
        return r;
      } catch (_) { return hit || Response.error(); }
    })());
  }
});
