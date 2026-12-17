"""kb/study/cases.py + 규정 원문(kb_lib.articles) → games/hr-desk 정적 데이터 추출·동기화기.

- 원문 근거 검증(cases.check)을 통과해야만 파일을 쓴다.
- 출력:
  1) games/hr-desk/game/data.js       (순수 정적 번들: window.HR_DESK_DATA)
  2) games/hr-desk/design/cases-snapshot.json (검사·디프용 JSON)
- --sync 옵션을 주거나 build_artifact.py 에서 호출하면 games/hr-desk/game/ 정적 자산을
  site/games/hr-desk/ 로 동기화한다(Cloudflare Workers /games/hr-desk/ 서빙).
"""
import argparse
import json
import os
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'kb'))
sys.path.insert(0, str(ROOT / 'kb' / 'study'))

import kb_lib  # noqa: E402
import cases   # noqa: E402

GAME_DIR = ROOT / 'games' / 'hr-desk'
GAME_WEB = GAME_DIR / 'game'
SITE_WEB = ROOT / 'site' / 'games' / 'hr-desk'

# 4대 규칙 축 (design/knowledge.json K1~K4 와 1:1 대응)
REASONS = [
    {
        'id': 'period',
        'ruleId': 'K1',
        'short': '기산점·기한',
        'label': '기산점·기한·휴일산입 오류',
        'hint': '입사일/임용일·시작일/마지막날·15일/30일·종료일 다음날·30일 미만 휴일 불산입',
    },
    {
        'id': 'authority',
        'ruleId': 'K2',
        'short': '권한·주체',
        'label': '발령권·처분권·직위 오인',
        'hint': '임용권자 vs 정기승급 발령권자(18조의2 6호), 기관장 vs 소속기관장, 파면·해임·강등만 임용권자',
    },
    {
        'id': 'career',
        'ruleId': 'K3',
        'short': '경력·환산',
        'label': '직렬별 경력환산·자격시점 오류',
        'hint': '의무복무 100%, 일반직원·고용원 기타업무 50%, 전문·특정·기술·기능직원 기타업무 불인정(-) 및 자격 취득 후 한정',
    },
    {
        'id': 'discipline',
        'ruleId': 'K4',
        'short': '구분·양정',
        'label': '징계 구분·양정·승진제한 오류',
        'hint': '중징계(파면·해임·강등·정직) vs 경징계(감봉·견책), 별표5 비위정도·과실 칸, 미수료 승진 제한',
    },
]
REASON_BY_ID = {r['id']: r for r in REASONS}

# 사례별 부서·기안자·긴급도 메타 (레트로 공공기관 결재판 연출용)
CASE_META = {
    'case-1': {'dept': '총무인사팀', 'drafter': '박대리님', 'docPrefix': '인사-2026-01', 'shiftTitle': '제1결재함 · 신규·연차·경력'},
    'case-2': {'dept': '의료원인사팀', 'drafter': '최대리님', 'docPrefix': '인사-2026-02', 'shiftTitle': '제2결재함 · 발령권·전문경력'},
    'case-3': {'dept': '복무관리팀', 'drafter': '한대리님', 'docPrefix': '복무-2026-03', 'shiftTitle': '제3결재함 · 경조휴가·수습'},
    'case-4': {'dept': '감사징계팀', 'drafter': '오대리님', 'docPrefix': '징계-2026-04', 'shiftTitle': '제4결재함 · 징계양정·이의·말소'},
}


def classify_stmt(stmt):
    """문항의 근거 조문과 함정 설명에서 4대 규칙 축(period/authority/career/discipline)을 결정론적으로 판별."""
    arts = [q[0] for q in stmt['quotes']]
    blob = ' '.join(arts) + ' ' + stmt.get('trap', '') + ' ' + stmt.get('why', '')
    if any('별표6' in a for a in arts):
        return 'career'
    if any(a in ('운영규정:18', '운영규정:18의2', '운영규정:65') for a in arts):
        return 'authority'
    if any(a in ('인사관리시행규칙:별표5', '운영규정:57', '운영규정:23의3') for a in arts):
        return 'discipline'
    if any(a in ('운영규정:45', '운영규정:47', '운영규정:23의2', '운영규정:66', '인사관리시행규칙:25의2') for a in arts):
        return 'period'
    if re.search(r'환산|경력|직렬|자격증', blob):
        return 'career'
    if re.search(r'발령권|처분권|임용권|소속기관장|관리부원장', blob):
        return 'authority'
    if re.search(r'중징계|경징계|양정|승진', blob):
        return 'discipline'
    return 'period'


def parse_bogi_sections(bogi):
    """[보기] 원문을 서류철 표시용 구조(제목 + 줄 목록)로 분리."""
    sections = []
    cur = None
    for raw in bogi.splitlines():
        line = raw.rstrip()
        if not line.strip():
            continue
        if line.lstrip().startswith('·'):
            title = line.lstrip()[1:].strip()
            if ':' in title and len(title.split(':', 1)[0]) <= 12:
                k, v = title.split(':', 1)
                cur = {'heading': k.strip(), 'lines': [v.strip()]}
            else:
                cur = {'heading': title, 'lines': []}
            sections.append(cur)
        else:
            if cur is None:
                cur = {'heading': '기본 사항', 'lines': []}
                sections.append(cur)
            cur['lines'].append(line.strip())
    return sections


def extract():
    A = kb_lib.articles()
    errs = cases.check(A)
    if errs:
        raise SystemExit('원문 근거 검증 실패:\n' + '\n'.join('✗ ' + e for e in errs))

    cited_keys = []
    out_cases = []
    flat_docs = []

    for ci, c in enumerate(cases.CASES, 1):
        meta = CASE_META.get(c['id'], {
            'dept': '인사관리팀',
            'drafter': f'대리님{ci}',
            'docPrefix': f'인사-2026-{ci:02d}',
            'shiftTitle': f'제{ci}결재함 · {c["theme"]}',
        })
        case_docs = []
        for si, s in enumerate(c['stmts'], 1):
            reason_id = classify_stmt(s)
            reason = REASON_BY_ID[reason_id]
            verdict = 'approve' if s['v'] == 'O' else 'reject'
            correct_action = 'approve' if verdict == 'approve' else f'reject-{reason_id}'
            quotes = []
            for art_key, quote_text, ref in s['quotes']:
                if art_key not in cited_keys:
                    cited_keys.append(art_key)
                law_name = art_key.split(':', 1)[0]
                quotes.append({
                    'artKey': art_key,
                    'law': law_name,
                    'ref': ref,
                    'cite': f'{law_name} {ref}' if ref else art_key,
                    'quote': quote_text,
                })
            doc = {
                'docId': f"{c['id']}-{si}",
                'docNo': f"{meta['docPrefix']}-{si:02d}",
                'caseId': c['id'],
                'caseIndex': ci - 1,
                'caseTitle': c['title'],
                'shiftTitle': meta['shiftTitle'],
                'theme': c['theme'],
                'dept': meta['dept'],
                'drafter': meta['drafter'],
                'marker': s['k'],
                'text': s['text'],
                'verdict': verdict,
                'reasonId': reason_id,
                'ruleId': reason['ruleId'],
                'correctAction': correct_action,
                'quotes': quotes,
                'why': s['why'],
                'calc': s.get('calc', ''),
                'trap': s['trap'],
            }
            case_docs.append(doc)
            flat_docs.append(doc)

        out_cases.append({
            'id': c['id'],
            'index': ci - 1,
            'title': c['title'],
            'shiftTitle': meta['shiftTitle'],
            'head': c.get('head', '직원 운영규정에 관한 사항이다.'),
            'theme': c['theme'],
            'dept': meta['dept'],
            'drafter': meta['drafter'],
            'bogi': c['bogi'],
            'bogiSections': parse_bogi_sections(c['bogi']),
            'docIds': [d['docId'] for d in case_docs],
        })

    # 인용된 모든 조문의 원문 발췌(규정집 빠른 열람 패널용)
    law_refs = {}
    for k in cited_keys:
        a = A[k]
        no = a['no']
        label_no = f"제{no.replace('의', '조의')}" if re.fullmatch(r'\d+의\d+', no) else (f'제{no}조' if no.isdigit() else no)
        text = a['text']
        if len(text) > 1600:
            text = text[:1600].rstrip() + '\n… (이하 원문 생략)'
        law_refs[k] = {
            'key': k,
            'law': a['law'],
            'no': no,
            'label': f"{a['law']} {label_no}",
            'title': a.get('title', ''),
            'text': text,
        }

    return {
        'version': 1,
        'source': 'kb/study/cases.py',
        'reasons': REASONS,
        'cases': out_cases,
        'docs': flat_docs,
        'lawRefs': law_refs,
    }


def write_outputs(payload, sync_site=False):
    GAME_WEB.mkdir(parents=True, exist_ok=True)
    (GAME_DIR / 'design').mkdir(parents=True, exist_ok=True)

    js_body = (
        '// 자동 생성 파일 — 원본: kb/study/cases.py (tools/export_hr_desk.py 로 재생성)\n'
        'window.HR_DESK_DATA = '
        + json.dumps(payload, ensure_ascii=False, separators=(',', ':'))
        + ';\n'
    )
    (GAME_WEB / 'data.js').write_text(js_body, encoding='utf8', newline='\n')

    if sync_site:
        if SITE_WEB.exists():
            shutil.rmtree(SITE_WEB)
        SITE_WEB.parent.mkdir(parents=True, exist_ok=True)
        shutil.copytree(
            GAME_WEB,
            SITE_WEB,
            ignore=shutil.ignore_patterns('.ga-tmp', 'style-flat-vector'),
        )
    return len(payload['cases']), len(payload['docs']), len(payload['lawRefs'])


def write_standalone(target_dir):
    """친구 공유용 게임 단독 정적 사이트 생성 (규정앱 파일·'학습 앱으로' 링크 완전 제거)."""
    out_dir = Path(target_dir)
    if out_dir.exists():
        shutil.rmtree(out_dir)
    out_dir.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(
        GAME_WEB,
        out_dir,
        ignore=shutil.ignore_patterns('.ga-tmp', 'style-flat-vector'),
    )
    idx = out_dir / 'index.html'
    html_text = idx.read_text(encoding='utf8')
    html_text = html_text.replace(
        '<html lang="ko" data-ga-turn="turn" data-ga-flow="off" data-ga-state="ready">',
        '<html lang="ko" data-ga-turn="turn" data-ga-flow="off" data-ga-state="ready" data-standalone="1">',
        1,
    )
    # 규정앱 복귀 링크 완전 제거
    html_text = re.sub(
        r'\s*<a\b[^>]*\bid="btn-back"[^>]*>.*?</a>\s*',
        '\n    ',
        html_text,
        flags=re.S,
    )
    # 공유용 준비 화면에서 내부 소스 경로 표기 정리
    html_text = html_text.replace(' (cases.py 단일 원천)', '')
    if 'btn-back' in html_text or '../../index.html' in html_text:
        raise SystemExit('단독 게임 빌드 오류: 규정앱 복귀 링크가 남아 있습니다.')
    idx.write_text(html_text, encoding='utf8', newline='\n')
    (out_dir / '.nojekyll').write_text('', encoding='utf8', newline='\n')
    return out_dir


def main():
    ap = argparse.ArgumentParser(description='cases.py → games/hr-desk 데이터 추출 및 site 동기화')
    ap.add_argument('--sync', action='store_true', help='site/games/hr-desk/ 정적 배포본도 함께 동기화')
    ap.add_argument('--standalone-dir', help='규정앱 링크를 제거한 게임 단독 정적 사이트 출력 폴더 (예: _pages_hr_desk)')
    args = ap.parse_args()
    payload = extract()
    nc, nd, nl = write_outputs(payload, sync_site=args.sync)
    extra = []
    if args.sync:
        extra.append('site/games/hr-desk 동기화')
    if args.standalone_dir:
        out_dir = write_standalone(args.standalone_dir)
        extra.append(f'게임 단독 빌드 → {out_dir}')
    suffix = f" (+ {', '.join(extra)})" if extra else ''
    print(f'인사결재 데스크 데이터 추출 완료: 사례 {nc}건 · 기안서 {nd}건 · 원문 조문 {nl}종{suffix}')


if __name__ == '__main__':
    main()
