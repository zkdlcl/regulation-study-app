# 인사결재 데스크 (HR Desk)

`kb/study/cases.py`와 규정 원문(`kb/kb_lib.py`)을 단일 진실 원천으로 사용하는 승진고시 미니게임입니다.

## 명령어 (저장소 루트 기준)
- 데이터 추출 및 `site/games/hr-desk/` 동기화: `python -X utf8 tools/export_hr_desk.py --sync`
- 로컬 게임 서버 실행: `npm run game:serve`
- 스펙 검사: `npm run game:spec`
- 게임 검증: `npm run game:verify`
