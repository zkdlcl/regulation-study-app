---
name: podcast-tts
description: 승진고시 어려운 규정 조문·기출 함정·오답을 2인 대화형 팟캐스트 라디오 MP3로 만들어 앱에 붙일 때 쓴다. "2인팟캐스트 스킬로 만들어줘", "이 조문 팟캐스트로", "오답 팟캐스트", "라디오 대본 만들어줘" 요청에 해당하면 반드시 이 스킬을 따른다.
---

# 2인 팟캐스트 라디오 만들기 (`podcast-tts`)

원문 전 조항·기본 Q&A는 빠른 Edge TTS로 돌리고, **헷갈리는 조문·기출 함정·오답 묶음**만 로컬 `Qwen3-TTS-12Hz-1.7B-Base` 한국어 네이티브 남·여 보이스 클로닝(`tools/tts_podcast.py`)으로 자연스러운 2인 라디오로 만들어 앱(`site/data/tts/`)에 붙인다.

## 절차

### 1. 원문·기출 근거 조회 (추측 금지)
- 조문 원문과 기출 함정은 반드시 `kbq.py` 로 조회한다(큰 DB 파일 통독 금지):
  - `python -X utf8 tools/kbq.py art 보수운영규정:15`
  - 오답 묶음이면: `python -X utf8 tools/kbq.py wrong due`
- 숫자·주체·기한·단서·예외는 원문 그대로만 사용한다.

### 2. 2인 대본 작성 (`audio/팟캐스트/<파일명>.md`)
- 메타데이터 헤더(`규정:`, `규정ID:`, `트랙ID:`, `조문:`)를 맨 위에 적는다.
- **`## 소제목`** 3~5개로 구간을 나눈다(앱 플레이어의 이전/다음 구간 `marks` 표지가 됨).
- **`진행:`**(남성 화자, 질문·호응·핵심 복창) / **`해설:`**(여성 화자, 원문 핵심·기출 함정 설명) 번갈아 구성한다.
- **중국어 붕괴(언어 드리프트) 방지 필수 규칙**:
  - **한 턴 50~70자(1~2문장) 이내**.
  - 쉼표로 긴 명사 나열을 한 문장에 몰아넣지 말고 2~3턴으로 나눈다.
  - 숫자·서수는 자연스러운 구어체 유지(`제15조` 등은 스크립트가 `ordinals()`로 자동 한글 변환).
- 총 2~4분 분량(약 14~24턴)을 권장한다.

대본 예시:
```markdown
# 보수운영규정 제15조 가족수당
규정: 보수운영규정
규정ID: compensation
트랙ID: podcast_15_family
조문: 15

## 인원 한도와 자녀 예외
진행: 선배님, 오늘 라디오는 제15조 가족수당이네요. 시험에 자주 나오죠?
해설: 맞아요. 기출에 여덟 번이나 연결됐어요. 먼저 인원 한도부터 볼까요?
```

### 3. 드라이런 점검 (GPU 미사용)
```powershell
python -X utf8 tools/tts_podcast.py audio/팟캐스트/<파일명>.md --dry
```
각 턴의 글자 수, `[분할]` 여부, 정규화 텍스트(숫자·서수 변환 결과)를 눈으로 확인한다.

### 4. 로컬 Qwen3-TTS Base 합성 (D: 격리 환경)
C: 드라이브 여유 공간 보호를 위해 캐시 환경변수를 모두 `D:\tts-qwen\` 아래로 지정한다.

```powershell
$env:HF_HOME = "D:\tts-qwen\hf-cache"
$env:TMP = "D:\tts-qwen\tmp"
$env:TEMP = "D:\tts-qwen\tmp"
$env:TORCH_HOME = "D:\tts-qwen\torch-cache"
$env:HF_HUB_DISABLE_SYMLINKS_WARNING = "1"
D:\tts-qwen\venv\Scripts\python.exe -u -X utf8 tools/tts_podcast.py audio/팟캐스트/<파일명>.md --out audio/.cache/tts-samples/<이름>.mp3
```
- 앱 `site/data/tts/<규정ID>.json` 에 `kind: "podcast"` 트랙으로 바로 연결하려면 `--link` 옵션을 붙인다.
- 기본 참조 음성: `audio/podcast/voices/female_sohee.wav` (여성), `male_hyunsu.wav` (남성). 같은 이름의 `.txt` 전사본을 함께 둔다(`--voice-a` / `--voice-b` 로 교체 가능).
- 길이 이상(언어 드리프트·폭주)이 감지되면 스크립트가 자동으로 최대 3회 재합성 후 필요 시 절반 분할한다.

### 5. 검증 및 앱 반영
- 생성된 `.report.json` 에서 길이·크기·`mean_volume_db`·`max_volume_db`·`anomaly: true` 턴이 없는지 확인한다.
- `--link` 로 앱에 붙였으면:
  1. `python -X utf8 build_artifact.py`
  2. `python -X utf8 tools/rt.py`
  3. 작업 줄 파일·체크포인트 갱신 → 커밋·푸시(Cloudflare Workers 자동 배포).
