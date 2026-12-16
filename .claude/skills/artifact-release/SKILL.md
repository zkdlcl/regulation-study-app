---
name: artifact-release
description: 승진고시 마스터 아티팩트를 고친 뒤 빌드·크롬 테스트·화면 확인·게시·학습 기록 백업·커밋까지 할 때 쓴다. "게시해", "반영해", "배포", "백업" 요청.
---

# 빌드 → 테스트 → 커밋·푸시 (아티팩트 게시는 당분간 중단)

> **현재 방침(2026-12-16):** Claude 아티팩트 연결·게시는 당분간 중단하고 Cloudflare Workers(`main` 푸시 자동 배포)만 단독 운용한다. 평소에는 **1~2단계(빌드·테스트) → `dist/orgmaster.html` 복사 → 커밋·푸시**로 완결하며, **3~4단계(아티팩트 게시·백업)는 사용자가 명시적으로 재개를 요청할 때만** 실행한다.

보류 아티팩트: https://claude.ai/artifact/XmAgPN8DtD9eoujJX8naXs (capability `db`, 학습 기록은 `state/progress`)

## 1. 빌드
```
python -X utf8 convert_regs.py     # 규정 원문이 바뀐 경우만
python -X utf8 make_cards.py --progress backup/progress.json   # 카드 규칙·DB가 바뀐 경우
python -X utf8 build_artifact.py   # kb 검사 통과해야 빌드됨 → orgmaster.html, site/index.html
```

## 2. 테스트 — 기본은 변경 범위만 (혼자 쓰는 앱, 문제 생기면 되돌리거나 사용자가 알려 준다)
```
(cd tests && npm install)            # 처음 한 번
python -X utf8 tools/rt.py           # 빌드 + 바뀐 파일과 연결된 테스트 + 공통 스모크, 병렬. 8765 서버가 없으면 띄웠다 끈다
python -X utf8 tools/rt.py --list    # 무엇을 고르는지만 본다
```
- 고르는 법: 같은 이름 테스트(`bt-fill.js` → `bt-fill-test.mjs`), 바뀐 조각이 정의·덮어쓰는 최상위 함수를 쓰는 테스트, `kb/`·`kb/study/`·`ui7.*`·규정 원문 규칙, 바꾼 테스트 자체. 항상 `smoke-test.mjs`(탭 전부 열림·오류 없음·가로 넘침 없음).
- 새 기능을 만들면 `<조각이름>-test.mjs` 로 테스트를 같은 이름으로 두어 자동으로 걸리게 한다.
- **전체 회귀 `rt.py --all`(약 10분)은 사용자가 요청할 때만.** `base/`·`build_artifact.py` 를 크게 바꿨으면 돌릴지 물어본다.
- 동결: TTS(`tts-test`·`tts-progress-test`)는 손볼 일이 없어 자동·`--all` 에서 빠진다. 직접 지정할 때만 돈다(`rt.py tests/tts-test.mjs`).
- FAIL 이 나면 앱 결함인지 테스트 가정인지 구분해 고친다. 내 변경과 무관한 테스트의 실패는 고치지 말고 보고만 한다.
- 화면 캡처 확인은 **CSS·배치를 바꿨을 때만**, 바뀐 화면을 1~2종(보통 폰 390×844 + 태블릿 가로)만 본다. 6종 전수 확인은 하지 않는다.

## 3. 게시
1. 게시 전 확인: `Artifact read` 로 게시본을 받아 `<body>` 안이 `dist/orgmaster.html` 과 같은지 비교(다른 곳에서 바뀐 걸 덮지 않기).
2. Artifact 도구는 작업 폴더·scratchpad 밖 파일을 받지 않으므로 scratchpad 에 `orgmaster.html` 과 바뀐 `data/...` 파일을 복사.
3. `Artifact publish` (url 지정, root = 그 폴더, files = **바뀐** 데이터 파일만). capabilities 는 생략(기존 `db` 유지).
4. U+FFFD(깨진 글자)가 있으면 거부되므로 미리 검사.
5. 도구에 `root`·`files` 입력이 없으면(v62 현재) data 파일은 못 올린다. 별표가 바뀐 규정은 `build_artifact.py` `EXTRA_INLINE` 에 추가해 페이지에 넣는다.

## 4. 학습 기록 백업 (읽기만)
`ArtifactData get` (collection `state`, doc `progress`) → `backup/progress.json` 에 그대로 저장. **절대 set/update 하지 않는다.**

## 5. 마무리 (SVN 식: 묻지 않고 끝까지)
공용 형상관리·병렬 작업 규칙은 `AGENTS.md`를 따른다. 당분간 아티팩트 게시·운영 백업은 수행하지 않고 빌드·검증·`dist/orgmaster.html` 복사·커밋·`main` 푸시(Cloudflare Workers 자동 배포)로 완결한다. 작업 줄 `다음:`에 `"게시 필요"`를 남기지 않는다.

`cp orgmaster.html dist/orgmaster.html`, 커밋·푸시.
