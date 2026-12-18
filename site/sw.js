/* 승진고시 마스터 — PWA 설치 지원 최소 서비스 워커
   Cloudflare Access 리다이렉트, /api/progress D1 동기화, TTS MP3 Range 요청,
   최신 배포 즉시 반영을 방해하지 않도록 fetch 가로채기·캐시를 두지 않는다. */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});
