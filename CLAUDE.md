# 승진고시 마스터 — Claude Code 안내

공용 규칙은 AGENTS.md 가 원본이다(모든 AI 도구 공통). 여기는 Claude 전용만 둔다.

@AGENTS.md

## Claude 전용
- 스킬은 Skill 도구로 부른다. **당분간 Claude 아티팩트 게시·연결은 중단**(Cloudflare Workers `main` 자동 배포 단독 운용)한다. 별도 요청이 없는 한 아티팩트 게시를 진행하지 않고, 사용자가 명시적으로 재개를 요청할 때만 `artifact-release` 게시 절차를 쓴다.
- 훅(`.claude/settings.json` → `tools/ctx_guard.py`): 큰 DB 통독 차단, 공용 진행 파일 Write 차단, 실측 컨텍스트 알림(70%·85%), 세션 시작 인계, 턴 끝 미커밋·미푸시 알림. 응답 언어는 `language: korean`.
- 이 폴더에서는 claude.ai 동기화 플러그인·커넥터를 끈다(`.claude/settings.local.json`).
