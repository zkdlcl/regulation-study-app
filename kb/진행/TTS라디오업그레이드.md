# TTS라디오업그레이드
상태: 진행 중
다음: Phase 1 Qwen3-TTS 3종 샘플(audio/.cache/tts-samples/index.html) 사용자 청취 피드백 대기 → 확정 후 Phase 2(앱 라디오 플레이어 5대 기능)·Phase 3(보수·인사 전체 음원 본 제작)

## 합의된 설계 (2026-12-29 인터뷰 확정)
- **대상 범위**: 보수운영규정(6장·62조) + 인사관리시행규칙(6장·69조 + 기존 `audio/인사관리시행규칙/01~09.md` Q&A 대본) — 전 규정 확장 가능한 구조.
- **TTS 엔진**: 로컬 RTX 2070 (8GB VRAM, 드라이버 610.74) + D: 드라이브 격리 환경(`D:\tts-qwen\`)의 무료 오픈소스 **Qwen3-TTS (`Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice`, FP16, `attn=sdpa`)** + 기존 Edge TTS 폴백 어댑터. (C: 여유 13GB라 venv·HF 캐시·pip 캐시·임시파일 모두 D:에 배치.)
- **원문·별표 규칙**: 원문은 긴 장(제3장 수당 등)을 4~6분 의미 묶음으로 세분화, 삭제 조문·항은 생략, 별표는 Q&A/라디오 트랙에서 기출 핵심만 정리.
- **오디오 포맷**: 24kHz 모노 CBR 64kbps MP3 (iOS Safari·안드로이드·데스크톱 호환).
- **단계 로드맵**:
  1. **Phase 1 (완료)**: D: Qwen3-TTS 환경 구축 + `tools/tts_qwen_sample.py` + 보수운영규정 3종 샘플 생성 → 사용자 청취 피드백 대기.
  2. **Phase 2 (대기)**: 앱 TTS 라디오 플레이어 5대 기능 업그레이드(`tts.js`, `tts.css`, `now-queue.js` — 실시간 조문 하이라이트·자동 스크롤, 조문 반복+10초 이동, 슬립 타이머+연속 재생, Media Session 강화+오늘 탭 카드, 오답·약점 가상 라디오 큐).
  3. **Phase 3 (대기)**: 확정된 화자/톤/포맷으로 보수운영규정 전 조항 세분화 + Q&A 누락 조항 보강 + 인사관리시행규칙(원문+기존 9편 Q&A) 본 제작·검증·배포.

## Phase 1 실측 결과 (2026-12-29)
- 환경: Python 3.12.5, `torch 2.6.0+cu124`, `qwen-tts 0.1.1`, `imageio-ffmpeg` (내장 ffmpeg 9.0.2). C: 여유 13.42GB 유지, D: 약 12GB 사용(가중치 ~4.3GB 포함).
- 로드: `model=Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice`, `dtype=float16`, `attn=sdpa`, 로드 15.4초(캐시 후), 피크 VRAM **4.65 GB**.
- 지원 화자(9): `aiden`, `dylan`, `eric`, `ono_anna`, `ryan`, `serena`, `sohee`, `uncle_fu`, `vivian`.
- 선택 화자: A(해설)=`sohee`, B(질문)=`ryan`. `instruct` 지원=True.
- 샘플 3종 (`audio/.cache/tts-samples/`, Git 제외):
  - `01_원문낭독_보수15조.mp3`: 219.5초(3분 40초), 1715.3KB, 평균 -20.6 dB / 최대 -1.0 dB, 합성 783.6초(RTF 3.71)
  - `02_실전QA함정_보수3조_15조.mp3`: 169.0초(2분 49초), 1320.8KB, 평균 -20.5 dB / 최대 -1.3 dB, 합성 557.6초(RTF 3.78)
  - `03_2인팟캐스트_보수15조.mp3`: 138.0초(2분 18초), 1078.7KB, 평균 -19.9 dB / 최대 -1.2 dB, 합성 457.4초(RTF 3.46)
- 전체 제작 참고치: 1.7B 기준 RTF ≈ 3.6 (10분 분량 생성에 약 36분 소요, 야간 배치 가능). 속도가 부담되면 `0.6B` 폴백 또는 Q&A·팟캐스트만 Qwen3-TTS / 원문은 Edge TTS 혼합도 선택 가능.
