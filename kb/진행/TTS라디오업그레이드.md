# TTS라디오업그레이드
상태: 완료
다음: 없음 — 추가 조문·오답 2인 팟캐스트는 `podcast-tts` 스킬로 수시 생성해 `--link` → 빌드·푸시

## 최종 구조 (2026-12-29 확정: 하이브리드)
- **원문 전 조항 + 기본 Q&A**: Edge TTS (`tools/tts_build.py`) — 보수운영규정·인사관리시행규칙 긴 장 세분화, 누락 Q&A 보강, `end` 마크, 기존 `podcast` 트랙 보존.
- **어려운 조문·기출 함정·오답 묶음**: `podcast-tts` 스킬(`.claude/skills/podcast-tts/SKILL.md`) + 로컬 `Qwen3-TTS-12Hz-1.7B-Base` 한국어 네이티브 남·여 보이스 클로닝(`tools/tts_podcast.py`, `D:\tts-qwen\`).
- **앱 라디오 플레이어(`tts.js`, `tts.css`, `now-queue.js`) 5대 기능**:
  1. 실시간 읽는 조문 하이라이트(`.tts-cur`) & 자동 스크롤 따라가기(`Follow` 토글)
  2. `-10s` / `+10s` 점프 & 한 조문·구간 무한반복(`Loop`)
  3. 슬립 타이머(`15m → 30m → 60m → 편 끝 → 꺼짐`) & 연속 라디오 재생
  4. Media Session 강화(`seekbackward`/`seekforward`/`setPositionState`) & 오늘 탭 팟캐스트 `🎙` 표식
  5. 오답·약점 / 기출 빈출 맞춤 가상 라디오 큐(별도 MP3 없이 원문 타임스탬프 구간 연속 재생) 및 `podcast` 묶음 칩

## 2차 실측 결과 (2026-12-29)
- **보수운영규정 (`site/data/tts/compensation.json`)**: **18트랙 / 23.69MB / 64.8분**
  - 원문 9트랙(제3장 수당 3분할, 제5장 보수지급 등 2분할)
  - Q&A 8트랙(기존 5편 + 신규 `06_봉급과_초임급.md`, `07_연가보상비와_각종수당.md`, `08_보수계산_퇴직금_임금피크제.md`)
  - 팟캐스트 1트랙(`podcast_15_family.mp3`, 2분 46초, `Qwen3-TTS Base` 한국어 클로닝, 이상 턴 0건)
- **인사관리시행규칙 (`site/data/tts/personnel.json`)**: **18트랙 / 26.66MB / 74.1분**
  - 원문 9트랙(제3장 직원임용 4분할)
  - Q&A 9트랙(기존 `audio/인사관리시행규칙/01~09.md` 전체 합성, 슬래시·하이픈 발음 정교화)
- **전체 배포 용량**: `site/` 150.4MB (`site/data/tts/` 135.5MB, 79파일).
- **검증**: `build_artifact.py` 통과 + `dist/orgmaster.html` 동기화 + 브라우저 테스트 5종(`smoke-test`, `exam-mode-test`, `now-queue-test`, `tts-quick-test`, `tts-radio-test`) 전부 PASS, 태블릿(1180×820)·폰(390×844) 캡처 확인.

## 여비규정 TTS 추가 (2027-01-01)
- **여비규정 (`site/data/tts/travel.json`)**: **10트랙 / 11.36MB / 31.6분**
  - 원문 5트랙(제1~5장, 부칙 장 제외 및 `art_no` 비숫자 방어로 보수·인사 트랙 번호 보존)
  - Q&A 5트랙(`audio/여비규정/01~05.md`, 총 34문항 — 기출 빈출 조문·별표 제1~5호 핵심 수치 및 비고·오답 `w017` 반영)
  - `tools/tts_build.py --only travel` 옵션 추가 (무료 Edge TTS 사용)
- **전체 배포 용량**: `site/` 161.5MB (`site/data/tts/` 146.4MB, 90파일).
- **검증**: `build_artifact.py` 통과 + `dist/orgmaster.html` 동기화 + 브라우저 테스트 4종(`smoke-test`, `now-queue-test`, `tts-quick-test`, `tts-radio-test`) 전부 PASS.

## 재무규정·감사운영규정 하이브리드 TTS 추가 (2027-01-01)
- **재무규정 (`site/data/tts/finance.json`)**: **20트랙 / 23.58MB / 64.4분**
  - 원문 12트랙(제2장 예산 3분할, 67조 전 조문, `[본조개정]`·`[제목개정]` 제거 보강)
  - Q&A 7트랙(`audio/재무규정/01~07.md`, 48문항 — 별표 제1호 전 기관·기출 빈출 함정 반영)
  - 팟캐스트 1트랙(`podcast_finance_core.mp3`, 188.9s / 1476.2KB, `Qwen3-TTS Base` 29턴, 재시도 0회, 이상 턴 0건, VRAM 4.53GB, `-18.0/-1.2dB`)
- **감사운영규정 (`site/data/tts/audit.json`)**: **12트랙 / 12.09MB / 32.6분**
  - 원문 6트랙(제1장 총칙 2분할, 24조 전 조문)
  - Q&A 5트랙(`audio/감사운영규정/01~05.md`, 28문항 — 감사 4종류·주기·통보/명령서·처분요구·이의신청·면책 반영)
  - 팟캐스트 1트랙(`podcast_audit_core.mp3`, 174.8s / 1366.0KB, `Qwen3-TTS Base` 28턴, 재시도 0회, 이상 턴 0건, VRAM 4.45GB, `-18.4/-1.2dB`, 단문 1턴 보정 재합성)
- `tools/tts_build.py`: `--only` 복수 id 쉼표 지원, 개정이력 정규식 보강, 429 안정화(`Semaphore(2)`, 재시도 6회·지수 백오프).
- **전체 배포 용량**: `site/` 195.5MB (284파일), `site/data/tts/` 180.4MB (124파일).
- **검증**: `build_artifact.py` 통과 + `dist/orgmaster.html` 동기화 + 브라우저 테스트 4종(`smoke-test`, `now-queue-test`, `tts-quick-test`, `tts-radio-test`) 전부 PASS.
