# TTS라디오업그레이드
상태: 진행 중
다음: 03_2인팟캐스트_보수15조_v2.mp3 청취 확인 → 바로 2차(앱 라디오 플레이어 5대 기능 + 보수·인사 Edge TTS 전체 세분화·누락 보강 + podcast 트랙 UI 지원) 진행

## 합의된 전략 (2026-12-29 확정: 하이브리드)
- **원문 전 조항 + 기본 Q&A**: 기존 **Edge TTS**로 보수운영규정(긴 제3장 수당·제5장 세분화 + 누락 Q&A 보강) 및 인사관리시행규칙(원문 + 기존 `01~09.md` Q&A)을 빠르게 100% 완성.
- **어려운 조문·기출 함정·오답 묶음**: **`podcast-tts` 스킬**(`.claude/skills/podcast-tts/SKILL.md`) + 로컬 **`Qwen3-TTS-12Hz-1.7B-Base` 한국어 네이티브 남·여 보이스 클로닝**(`tools/tts_podcast.py`)으로 2인 대화형 라디오 제작.
- **오디오 포맷**: 24kHz 모노 CBR 64kbps MP3 (iOS Safari·안드로이드·데스크톱 호환).
- **앱 라디오 플레이어 5대 기능(2차 예정)**: 실시간 조문 하이라이트·자동 스크롤, 조문 반복+10초 이동, 슬립 타이머+연속 재생, Media Session 강화+오늘 탭 카드, 오답·약점 가상 라디오 큐, `kind: "podcast"` 묶음 지원.

## Phase 1 실측 결과 (`CustomVoice` 파일럿)
- 환경: `D:\tts-qwen\venv` (Python 3.12.5, `torch 2.6.0+cu124`, `qwen-tts 0.1.1`, `imageio-ffmpeg` 내장 ffmpeg 9.0.2). C: 여유 13.42GB 유지.
- `CustomVoice` 지원 화자(9): 한국어 네이티브는 `sohee` 1명뿐. 남성 프리셋 `ryan`(영어 네이티브)은 긴 명사 나열 시 마지막 턴(21.6초) 중국어 드리프트 붕괴 확인.
- 샘플 3종 (`audio/.cache/tts-samples/`, Git 제외):
  - `01_원문낭독_보수15조.mp3`: 219.5초, 1715.3KB, -20.6/-1.0 dB, RTF 3.71
  - `02_실전QA함정_보수3조_15조.mp3`: 169.0초, 1320.8KB, -20.5/-1.3 dB, RTF 3.78
  - `03_2인팟캐스트_보수15조.mp3`(v1): 138.0초, 1078.7KB, -19.9/-1.2 dB, RTF 3.46 (말미 중국어 붕괴)

## 1차 실측 결과 (`podcast-tts` 스킬 + `Base` 한국어 남·여 클로닝)
- 신규 파일:
  - `.claude/skills/podcast-tts/SKILL.md` (`.agent/skills`, `.agents/skills` 링크 연결)
  - `tools/tts_podcast.py` (마크다운 대본 파싱, 75자 자동 분할, 길이 이상 감지·재합성 가드, `--link` 앱 연동)
  - `audio/podcast/voices/female_sohee.wav` (11.28s, 528.8KB) + `male_hyunsu.wav` (Edge `HyunsuMultilingualNeural`, 12.60s, 590.7KB) + 각 `.txt`
  - `audio/팟캐스트/bosu_15_가족수당.md` (3섹션 23턴, 전 턴 18~59자)
- `03_2인팟캐스트_보수15조_v2.mp3` 검증:
  - 모델: `Qwen/Qwen3-TTS-12Hz-1.7B-Base` (`dtype=float16`, `attn=sdpa`, 캐시 로드 14.9초, 피크 VRAM 4.48~4.57GB)
  - 결과: **166.4초(2분 46초), 1300.9KB, 평균 -18.1 dB / 최대 -1.1 dB, 이상 턴 0건, 재시도 0건** (1차 실행 시 2.4번 14자 짧은 의문문 0.16s 조기 EOS 감지 → 32자 자연스러운 문장으로 수정 후 캐시 재합성 19.7초 완료)
  - 비교 청취: `audio/.cache/tts-samples/index.html` 맨 위에 v2 카드 추가.
