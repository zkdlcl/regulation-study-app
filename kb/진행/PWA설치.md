# PWA 앱 설치 지원

상태: 완료
다음: 없음

## 변경 내용 (2026-12-18)
- `site/manifest.webmanifest` 추가: `display: "standalone"`, `start_url: "/"`, `scope: "/"`, `launch_handler.client_mode: "focus-existing"`, 아이콘 3종(192·512·maskable 512).
- `site/icons/icon-192.png`, `site/icons/icon-512.png`, `site/icons/icon-maskable-512.png` 생성.
- `site/sw.js` 추가: Cloudflare Access 리다이렉트·`/api/progress` D1 동기화·TTS MP3 `Range` 요청을 방해하지 않는 최소 서비스 워커(`install`/`activate`만).
- `build_artifact.py`: `site/index.html`(`wrapped`) `<head>`에 `<link rel="manifest" href="/manifest.webmanifest" crossorigin="use-credentials">`, 라이트/다크 `theme-color`, 아이콘 메타 태그 및 `/sw.js` 등록 스크립트 주입.
- `tests/pwa-test.mjs` 추가 및 `smoke-test.mjs` 함께 통과 확인.
