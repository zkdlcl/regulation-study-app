# 승진고시 마스터 — 공용 작업 안내 (모든 AI 도구의 규칙 원본)

Claude Code·Codex·Antigravity(Gemini)·Cursor(클라우드 에이전트 포함)가 **같은 폴더에서 동시에** 일한다. 규칙은 이 파일 하나가 원본이다.
`CLAUDE.md`·`GEMINI.md` 는 `@AGENTS.md` 로 가져오고 도구 전용만 덧붙인다. Cursor 는 `.cursor/rules/공용규칙.mdc`(alwaysApply)가 이 파일을 가리킨다. 규칙을 바꿀 때는 여기만 고친다. 다른 파일에 규칙 복사본을 두지 않는다.

사용자는 7년차 개발자이고 혼자 운영한다(기술 용어 그대로, 간결하게). UI 취향: 태블릿 우선·아이콘만·칩 방식(드롭다운 싫어함).

## 도구 공통 시작·점검
- 새 클론·새 세션은 `python -X utf8 tools/ai_harness.py start`: 스킬·규칙 링크 확인, 원격(`origin/main`) 최신 여부 확인(뒤처졌으면 작업 전 `git pull --rebase origin main`), 작업 줄 인계, Git 상태를 함께 본다.
- 도구 설정·하네스 수정 후 `python -X utf8 tools/ai_harness.py verify`. 앱 변경은 별도로 `artifact-release`의 빌드·브라우저 검증을 따른다.
- 종료 전 `python -X utf8 tools/ai_harness.py status`. 훅이 없는 도구도 같은 명령으로 인계·미푸시를 확인한다.
- 훅 실행·사용률 계측 지원은 도구마다 다르다. 신뢰·실행을 확인하지 않은 훅을 작동 중이라고 단정하지 않는다.

## 꼭 지킬 것
- **모든 출력은 한국어**: 답변·커밋 메시지·코드 주석·체크포인트·진행 메모·하위 작업자 지시문까지. 영어 문서·도구 출력을 읽은 뒤에도 한국어. 기술 용어·식별자만 원어.
- **학습 기록**(아티팩트 DB `state/progress`)은 읽기만 한다. 지우거나 덮어쓰지 않는다. 백업은 `backup/progress.json`.
- **TTS는 무료만 사용**한다. 기존 Edge TTS를 기본으로 하고 CLOVA 유료 API·체험 크레딧·유료 가입을 진행하지 않는다. 이 방침은 모든 작업에 상시 적용하며 프롬프트마다 반복할 필요가 없다. 유료 구현은 제외했으며 `tools/tts_clova.py`는 실행을 거부하는 안내만 남긴다. Git 이력의 유료 구현을 복구하거나 다른 유료 제공자를 추가하지 않는다.
- **규정·문제 판단은 원문과 기출 근거 DB로만** 한다(`exam-kb` 스킬). 기억이나 추측으로 숫자·주체·기한을 말하지 않는다.
- **형상관리는 SVN 식, 바로 푸시.** 기능 브랜치·PR을 만들지 않는다. main 에서 고친다. 한 단위 작업이 통과하면 묻지 말고 `git add -A` → 커밋 → `git pull --rebase origin main` → `git push origin HEAD:main` 까지 한다. 게시를 기다리지 않는다(게시는 아래). 테스트 캡처 png 는 `.gitignore` 가 거른다. 이미 다른 브랜치에 커밋이 있으면 fast-forward 로 `HEAD:main` 만 올리고 PR은 열지 않는다.
- **푸시는 main 까지.** main 푸시 = Cloudflare 자동 배포. 주 사이트는 Workers(`https://regulation-study-app.zkdlcl.workers.dev`, `wrangler.jsonc` 자산 `./site`). Pages 로 붙인 경우도 같다. 빌드 `python3 -X utf8 build_artifact.py`, 출력 `site/`(설명 `docs/클라우드플레어-배포.md`). `site/index.html` 은 gitignore 라 원격이 다시 빌드한다. 무료 빌드 월 500회, 실측 월 100회 안팎(2026-10·11)이라 푸시를 아끼지 않는다. main 이 앞서 있으면 rebase 뒤 푸시, 강제 푸시 금지. 빌드가 깨지면 사이트 갱신이 멈추므로 main 에는 `build_artifact.py` 가 통과한 상태만 올린다.
- **푸시 전 명령** (저장소 루트. 한글이 깨지면 `-X utf8`. `-I` 는 인코딩을 무시한다):
  - 규정 원문·`convert_regs.py` 를 고쳤으면 `python -X utf8 convert_regs.py` → `site/data/laws/`.
  - 카드 규칙·기출 함정 카드를 고쳤으면 `python -X utf8 make_cards.py --progress backup/progress.json`.
  - 앱 소스(`*.js`·`*.css`·`base/`·`build_artifact.py`·`kb/` 데이터·`site/data/`)를 고쳤으면 `python -X utf8 build_artifact.py`. 산출 `orgmaster.html` 은 gitignore. 그 결과를 `dist/orgmaster.html` 에 복사해 같이 커밋한다(`cp orgmaster.html dist/orgmaster.html`). 이미 커밋된 dist 가 소스 빌드와 다르고 그 차이가 게시본에만 있는 변경이면 통째로 덮지 말고 `artifact-release` 의 비교를 따른다.
  - 앱 변경 테스트: `python -X utf8 tools/rt.py` — 빌드 + 바뀐 파일과 연결된 `tests/*-test.mjs` + 항상 `tests/smoke-test.mjs`. 8765 서버가 없으면 띄웠다 끈다. 목록만 `python -X utf8 tools/rt.py --list`. 전체 회귀 `python -X utf8 tools/rt.py --all` 은 요청이 있을 때만(약 10분). `tts-test.mjs`·`tts-progress-test.mjs` 는 동결이라 자동·`--all` 에서 빠지고, 직접 지정할 때만 돈다.
  - 문서·하네스만 고쳤으면 `python -X utf8 tools/ai_harness.py verify`. `rt.py` 는 앱 소스가 아니면 브라우저 테스트를 생략하고 0 으로 끝난다.
- 커밋 메시지는 한국어. 앞에 작업 줄을 붙인다: `[오답공부] …`, `[인도법해설] …` — 병렬 세션 커밋을 구분하기 위해.
- 먼저 물을 것: 저장소 공개 여부 변경, 배포 설정 변경, 강제 push·이력 삭제처럼 되돌리기 어려운 일.

## 게시 (Claude 아티팩트) — Artifact 도구가 있는 세션만
Cloudflare 배포와 별개다. 학습 기록 DB(capability `db`, 문서 `state/progress`)가 붙은 claude.ai 아티팩트다. URL·절차는 `.claude/skills/artifact-release/SKILL.md`.
- **필요할 때:** 사용자가 "게시해·반영해·배포(아티팩트)" 라고 했거나, 아티팩트 화면을 소스와 맞출 때. main 푸시만으로 아티팩트는 바뀌지 않는다. Cloudflare 사이트는 푸시만으로 바뀐다.
- Artifact 도구가 있는 Claude 세션: 스킬 순서(게시본과 `dist/orgmaster.html` diff → 게시 → 학습 기록은 읽어서 `backup/progress.json` 에만 백업 → dist 갱신 → 커밋·푸시). 깨진 글자(U+FFFD)가 있으면 게시가 거부된다. 데이터 파일은 **바뀐 것만** 올린다.
- 그 도구가 없는 세션(Cursor·Codex·Antigravity 등)은 빌드·테스트·`dist/orgmaster.html` 복사·커밋·**푸시까지** 하고, 자기 작업 줄 파일 `다음:` 에 "게시 필요"만 남긴다. 기다리지 않는다. 다음에 게시하는 Claude 세션이 몰아서 올린다.

## 병렬 세션 (여러 터미널·에이전트 동시 작업)
- 진행 상황은 `kb/진행/` 에 **작업 줄별 파일**로 나뉜다(설명 `kb/진행/README.md`). 각 파일 맨 위 `상태:`·`다음:` 두 줄이 인계의 핵심.
- 자기 줄 파일만 고친다. 새 일이면 새 줄 파일을 만든다. 끝나면 `상태: 완료`(지우지 않는다).
- 메모는 덧붙이기만: `python -X utf8 tools/kbq.py checkpoint --줄 <줄> "<한 일·다음 한 줄>"` → `kb/진행/메모.log`.
- 공용 진행 파일(`kb/진행상황.md`, `kb/진행/*`)은 **통째 덮어쓰기 금지**(Claude 는 훅이 막는다). 부분 수정만.
- 다른 세션이 고치는 중인 파일(빌드 산출물 포함)을 되돌리거나 지우지 않는다. `git status` 에 내가 모르는 변경이 있으면 다른 세션 작업으로 보고 그대로 둔다(같이 커밋되는 것은 괜찮다).
- commit·pull·push는 같은 폴더에서 한 세션씩 실행한다. 커밋 직후 새 변경이 생겨 rebase가 거부되면 다른 세션 작업을 stash·삭제하지 말고 상태를 다시 확인한다. 충돌 시 force push하지 않는다.

## 컨텍스트 아끼기
- `kb/exam_kb.json`, `kb/annot/*.json`, `regs.json`, `quiz/dump.json`, `site/data/**`, `orgmaster*.html`, `dist/`, `base/*.html` 은 **통째로 읽지 않는다**(`tools/ctx_guard.py` 훅이 막는다).
- 조회는 `python -X utf8 tools/kbq.py digest <규정> | item <id> | art <규정:조문> | find <규정> <낱말> | err | ans <id>`. 출력 약 5000자, 더 필요하면 `--offset`.
- 5문항(조문 묶음) 단위로 일하고 끝날 때마다 checkpoint. 컨텍스트 알림(실측 70%·85%)이 오면 묶음을 마치고 새 세션을 권한다. 새 세션은 SessionStart 훅이 `kb/진행/` 요약을 넣어 준다.
- 단원별 스킬은 만들지 않는다(데이터가 규정 단위로 이미 나뉘어 있고 스킬은 절차만 담는다).

## 압축(요약) 지침
요약은 **한국어**로 쓰고 반드시 남긴다: 작업 줄 이름, 지금 하던 묶음(규정·조문·문항 번호), 사용자에게 낸 문제와 **답 대기 중인 정답표**, 미커밋·미푸시·게시 필요 상태, 다음 할 일. 규정 숫자·주체·기한은 요약에 다시 쓰지 말고 조문 번호만(재조회는 `kbq.py`).

## 공부 코칭 원칙 (검증된 학습법)
- **인출 먼저**: 설명보다 문제를 먼저 낸다. 해설은 사용자가 답한 뒤.
- **확신도**: 답과 함께 `확실·애매·찍음`을 받는다. 확신하고 틀린 것이 가장 먼저 다시 나온다(hypercorrection effect).
- **간격 반복**: 틀린 문항은 `kbq.py wrong add` 로 오답 큐에 넣고, 공부를 시작할 때 `kbq.py wrong due` 부터 낸다. 맞으면 `wrong hit <id> 맞음`(간격 1→3→7→14→30일), 틀리면 상자 0.
- **함정 낱말 짚기**: 틀린 보기는 "원문에서 어느 낱말이 바뀌었나"를 사용자가 먼저 말하게 한다(정교화 질문). 출제 방식(원문 낱말 하나 바꾸기)과 맞다.
- **섞어 풀기**: 헷갈리는 조문끼리, 규정끼리 섞어 낸다(interleaving).

## 스킬 (원본 `.claude/skills/<이름>/SKILL.md` — 해당 작업이면 먼저 읽는다)
Codex 는 `.agents/skills`, Antigravity 는 `.agent/skills` 링크로 같은 원본을 본다(`python -X utf8 tools/agents_link.py` 로 만든다).

| 스킬 | 언제 |
|---|---|
| `exam-kb` | 카드 만들기, 문제 내기, 답·해설 검수, 규정 해석 질문 |
| `kb-annotate` | 기출 문항을 근거 DB 에 기록·수정 |
| `case-gen` | 사례형(가~마)·원문 빈칸 문제를 새로 만들어 넣기 |
| `artifact-release` | 빌드·테스트·게시·백업·커밋 (게시 단계는 Claude 만) |
| `artifact-restore` | 아티팩트가 사라졌을 때 저장소에서 복원 |

## 앱 지도 (코드 기준)
기준 페이지 `base/orgmaster.base.html` 위에 기능 조각이 순서대로 덮인다. 순서는 `build_artifact.py` 의 `js`·`css` 배열이고, **뒤 파일이 앞 함수를 다시 대입한다.** 디자인 층은 `ui7.*`, 기출 근거 표시는 `kb-ui.js`. 새 조각은 그 배열에 넣고 `tests/<조각이름>-test.mjs` 를 같은 이름으로 둔다(`tools/rt.py` 가 고른다).

### 탭
위 5묶음·아래 세부 칩은 `nav5.js`. 세부 id 는 `build_artifact.py` 가 `base` 의 `TABS` 를 고친 뒤 조각이 더한다.

| 묶음 | 세부 |
|---|---|
| 🎯 오늘 `today` | 지금 할 것 `now-queue.js`, 시험 직전 `exam-mode.js` |
| 📖 읽기 | 회독 `read`, 구조도(탭 버튼 `op-study.js` 의 `.om-global`, 묶음 키 `@map`), 💬 Claude 질문 `ask` (`ask-tab.js`) |
| ✍ 풀기 | 🕳 뻥뚫 `bt`, 🧠 복습 카드 `quiz`, 🗂 기출·오답 `exam`, ⚡ 함정 훈련 `trap` (`trap-drill.js` 가 기출 다음에 끼움) |
| 🧭 약점 | 약점 `weak`, 🔬 진단·기록 `lab` (`lab-diag.js` 가 실험실 이름을 바꿈) |
| 📚 자료 | 🆕 개정 `rev`, 📊 대조·숫자 `table`. 🔍 검색 `find` 버튼은 숨기고 머리줄 통합검색을 쓴다 |

사례형·원문 빈칸은 별도 탭이 아니다. 기출·오답 묶음 `case`(「사례형·빈칸 · 직원운영규정」, `case-bl.js`). `base` 의 자음퀴즈 `cho` 는 빌드가 탭 목록에서 뺀다. 검색으로 안 쓰는 탭이 생기면 `nav5.js` 가 자료 묶음에 붙인다.

### 데이터
| 무엇 | 어디 |
|---|---|
| 규정 원본 | `regs.json`(통독 금지). 조직법·정관·운영규정은 페이지에 들어 있다. 나머지 8종은 `convert_regs.py` 의 `LAWS` → `site/data/laws/<id>.json`, 목차 `site/lawindex.json`. 앱은 `lawdata.js` `loadLaw` 로 처음 열 때 `fetch` |
| 기출·선배 문제 | `quiz/dump.json`(통독 금지) → `quiz/convert_quiz.py` → `site/data/quiz/*.json`, 목차 `site/quizindex.json`. 묶음은 `ux5.js` `loadQuizGroup` 이 누를 때 불러온다. id `past-*`·`sen-*` |
| 스터디 답·사례 | `kb/study/답지.json` → 빌드가 `D.stFix` 로 덮어씀(`kb/study/check_study.py`). 사례 원문 구절은 `kb/study/cases.py` 의 `CASES`(기존 id `case-N`·`case-N-bK` 는 학습 기록과 연결됨. 바꾸지 말고 뒤에 추가) |
| 기출 근거 | `kb/annot/*.json` → `kb/check_kb.py` → `kb/exam_kb.json`. 빌드가 통과한 뒤 앱에는 줄인 `D.kb` 만 넣는다. 설명 `kb/README.md` |
| 함정 훈련 문장 | `kb/drill.json`·`kb/wrongNote.json` → `D.drill`·`D.wrongNote` |
| 복습 카드 | `make_cards.py` → `site/cards_new.json`. 카드 id 는 (파일, 조문, 줄, 빈칸)이라 함부로 바꾸면 학습 기록이 끊긴다 |
| 학습 기록 | 아티팩트 DB `state/progress`, 브라우저 localStorage, Cloudflare D1 `worker/index.js` `/api/progress`(`cf-sync.js`). 저장소 백업 `backup/progress.json` 은 읽기만 |

조직: 지사는 여러 곳이지만 각각 혈액관리본부·의료원과 같은 단계의 '기관'이고 지사회장이 기관장이다. 혈액원·병원은 소속기관이다(`kb/조직구조.md`).

### 조문 링크 `.xr` 와 참조 패널
`ux4.js` `linkifyNodes`(회독 원형은 `base` 의 `linkRefs`)가 본문 '제N조'·'별표'·'인사서식' 을 `<span class="xr" data-x="…">` 로 만든다. `data-x` 는 `a|규정:조번호`(조문) 또는 `b|규정:별표번호`(별표·인사서식. 인사서식은 `서` 접두). 항·호 꼬리는 `data-sub`.
클릭(캡처 단계)은 화면을 바꾸지 않고 `openPeek` → `#pk` 참조 패널. 폭 1024px 이상은 오른쪽 나란히(`pk-split`), 좁으면 아래를 덮는다. Esc·✕ 로 닫고, 패널 안 링크는 스택. 패널을 연 직후 가리기 모드는 원문(`0`). 회독 탭으로 스크롤하는 `goRef` 는 그대로 있고, 아직 안 불러온 규정은 `loadLaw` 뒤에 이동한다. 국제인도법 용어는 `ihl-terms.js` 가 `t|id`·`a|국제인도법:절` 로 같은 패널을 연다. 근거 칩은 `kb-ui.js` `kbPeekKey`. 함정 훈련은 채점 해설·회차 끝에만 조문·별표·절을 `.xr` 로 만들고, 채점 전 보기에는 넣지 않는다(`trap-drill.js`).

### □ 한 칸 = 한 글자
`blank-mark.js` `blankMark`: 공백이 아닌 글자마다 한 칸, 공백은 칸 사이 간격이다(□□ □□□). 답 글자는 DOM 에 남기고(채점·검색·다시 그리기) 화면에는 칸 수만 보여 준다. 회독·참조 패널·개정·대조표의 `.b`, 뻥뚫 눌러 확인 `.bt-tap`, 직접 쓰기(`.bt-in`·사례 `.bl-in`)는 칸마다 테두리 상자(`.slot-box`)만 그린다. □ 글자를 같이 그리지 않는다(모바일에서 자리표시·`::after` 가 빨간 칸과 어긋난다). 카드 `( ? )`(`paintCardBlank`)와 검색·약점 `[[정답]]`(`paintBracketBlanks`)만 글자 □ 다. 초성 placeholder 는 바꾸지 않는다(그때는 상자를 숨긴다).
사례 빈칸(`case-bl.js`)의 `pat()` 도 같은 `blankMark` 를 쓴다. 채점은 공백만 무시하고 원문 낱말과 같아야 한다(동의어 오답). 틀리면 그 항·호·목 원문(`e.clause`)을 보여 준다.
`convert_regs.py` `blanks()` 가 숫자·주체·기관을 `<span class="b b1">`, 동사류를 `b2` 로 고르는 규칙(어떤 낱말을 가릴지)은 그대로다. □ 는 그 낱말의 글자 수를 보여 주는 표시다.
기출·스터디 발문에 사람이 적어 둔 □ 도 한 칸이 한 글자다.

### 빌드·테스트 파일
```
python -X utf8 convert_regs.py
python -X utf8 make_cards.py --progress backup/progress.json
python -X utf8 build_artifact.py    # kb·스터디 답지 검사가 실패하면 파일을 쓰지 않고 멈춘다
```
브라우저 테스트는 `tests/*-test.mjs`(Puppeteer, `http://localhost:8765/index.html`). 대부분 Chrome 경로가 `C:/Program Files/Google/Chrome/Application/chrome.exe` 로 고정이고, 일부만 `CHROME_PATH` 를 본다. 파이썬 검사는 `tests/*_test.py`(하네스는 `ctx_guard_test.py`·`agents_link_test.py`·`harness_test.py`). 구조도 전용 브라우저는 `python -X utf8 tools/study_harness.py validate`.

## 고칠 때 자주 깨지는 것
- **채점 전에 정답을 보여 주지 않는다.** 대화로 문제를 낼 때는 사용자가 답하기 전에 해설·정답·근거를 말하지 않는다(`exam-kb`). 앱에서도 카드는 `reveal` 다음, 사례 빈칸은 채점 다음, 기출 근거 상자(`.kbx`)는 정답 공개 뒤(`kb-ui.js`)다. 시험 직전 모의고사(`exam-mode.js`)는 제출 전까지 `.xres`·`.xex`·`.kbx`·`.xconf` 를 지운다. 함정 훈련은 발문 O/X 를 고르기 전에는 보기가 잠기고, 해설 링크도 채점 뒤에만 붙는다. `blank-mark.js` 는 채점용으로 답 글자를 DOM 에 남기고(투명 `.b-real`, `data-ans`) 화면에는 □ 또는 테두리 상자만 그린다. 그 글자를 지우면 채점이 깨지고, □ 문자열에 답을 넣으면 채점 전에 답이 보인다.
- 학습 기록(`state/progress`, `backup/progress.json`)은 읽기만. 빈 기록이 서버를 덮지 않게 첫 동기화 전 `save()` 는 `SYNC_WAIT` 로 `upd` 를 올리지 않는다(`build_artifact.py`).
- 큰 DB(`kb/exam_kb.json`, `kb/annot/*.json`, `regs.json`, `quiz/dump.json`, `site/data/**`, `orgmaster*.html`, `dist/`, `base/*.html`)는 통째로 읽지 않는다.
- 카드 id·사례 id·조문 줄 위치를 바꾸면 기존 학습 기록과 어긋난다.
- UI 는 태블릿 우선, 아이콘·칩. 드롭다운을 새로 넣지 않는다.
- TTS 는 Edge TTS 만. `tools/tts_clova.py` 는 실행을 거부하는 안내만 있다.
