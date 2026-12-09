"""잠금화면 퀴즈 앱용 JSON.

  python -X utf8 tools/export_lockscreen.py

site/data/quiz 의 기출(past-*)·문제지(sen-*)만 읽고
site/data/export/lockscreen-quiz.json 에 쓴다. 다시 실행해도 같은 문항은 같은 id 다.

포함
- 객관식이고 정답 기호가 하나(①~⑥)
- OX (options 는 O, X)

제외
- 단답·빈칸(kind 가 sa). 보기를 만들지 않는다
- 정답 기호가 둘 이상이거나, 보기와 연결되지 않는 정답
- 개정 연도·공포일·시행일만 묻는 문항(규정 메타 일자. 본문에 연도가 있는 내용 문제는 남긴다)

core
- 문제·해설에 나온 「제N조(의M)」가 그 과목(area)의 기출 근거에서 5회 이상이면 true
- 근거는 kb/exam_kb.json 의 조문 빈도. 5회는 조문 433개 중 상위 약 18%(80개)
"""
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
QUIZ_DIR = ROOT / 'site' / 'data' / 'quiz'
INDEX_PATH = ROOT / 'site' / 'quizindex.json'
KB_PATH = ROOT / 'kb' / 'exam_kb.json'
OUT_PATH = ROOT / 'site' / 'data' / 'export' / 'lockscreen-quiz.json'

MARKS = '①②③④⑤⑥'
CHOICE_LINE = re.compile(rf'^([{MARKS}])\s*(.*)$')
ARTICLE = re.compile(r'제\s*(\d+)\s*조(?:\s*의\s*(\d+))?')
META_DATE = re.compile(
    r'(?:개정|공포|시행|제정)\s*(?:된\s*)?(?:연도|일자|날짜)'
    r'|언제\s*(?:개정|공포|시행|제정)'
    r'|몇\s*년(?:도)?에\s*(?:개정|공포|시행|제정)'
    r'|연도가\s*다른|공포일|개정\s*연도|시행일자'
)
ID_RE = re.compile(r'^(past|sen)-(\d+)-(\d+)$')
CORE_MIN = 5
BR = re.compile(r'<br\s*/?>', re.I)
TAG = re.compile(r'<[^>]+>')


def source_key(item_id):
    m = ID_RE.match(item_id)
    if not m:
        return ('', 0, 0, item_id)
    return (m.group(1), int(m.group(2)), int(m.group(3)), item_id)


def plain_ex(text):
    s = BR.sub('\n', text or '')
    s = TAG.sub('', s)
    return html.unescape(s).replace('\r\n', '\n').replace('\r', '\n').strip()


def split_question(q):
    """본문과 (기호, 보기 글) 목록. 줄 맨 앞의 ①~⑥만 보기다."""
    stem, choices, cur = [], [], None
    for raw in (q or '').replace('\r\n', '\n').replace('\r', '\n').split('\n'):
        line = raw.strip()
        m = CHOICE_LINE.match(line) if line else None
        if m:
            if cur:
                choices.append(cur)
            cur = [m.group(1), m.group(2).strip()]
        elif cur is not None:
            if line:
                cur[1] = (cur[1] + ' ' + line).strip()
        else:
            stem.append(raw.rstrip())
    if cur:
        choices.append(cur)
    question = '\n'.join(stem).strip()
    return question, [(mark, text) for mark, text in choices]


def is_meta_date(stem):
    return bool(META_DATE.search(stem or ''))


def cited_numbers(text):
    out = []
    for m in ARTICLE.finditer(text or ''):
        no = m.group(1) + (('의' + m.group(2)) if m.group(2) else '')
        out.append(no)
    return out


def is_core(area, question, explanation, freq):
    for no in cited_numbers(question + '\n' + (explanation or '')):
        if freq.get(f'{area}:{no}', 0) >= CORE_MIN:
            return True
    return False


def load_freq():
    kb = json.loads(KB_PATH.read_text(encoding='utf-8'))
    return {k: v.get('n', 0) for k, v in kb.get('arts', {}).items()}


def classify(item):
    """(record or None, reason or None). reason 은 제외 사유."""
    kind = item.get('kind')
    if kind == 'sa':
        return None, '단답·빈칸'
    if kind == 'ox':
        a = (item.get('a') or '').strip()
        if a not in ('O', 'X'):
            return None, '정답 불명'
        return {
            'options': ['O', 'X'],
            'answer': 0 if a == 'O' else 1,
            'question': (item.get('q') or '').strip(),
        }, None
    if kind != 'mc':
        return None, '정답 불명'
    marks = re.findall(rf'[{MARKS}]', item.get('a') or '')
    if len(marks) > 1:
        return None, '복수정답'
    if len(marks) != 1:
        return None, '정답 불명'
    question, choices = split_question(item.get('q') or '')
    if is_meta_date(question):
        return None, '개정 연도·공포일'
    if len(choices) < 2 or marks[0] not in {m for m, _ in choices}:
        return None, '정답 불명'
    options = [text for _, text in choices]
    answer = next(i for i, (m, _) in enumerate(choices) if m == marks[0])
    return {'options': options, 'answer': answer, 'question': question}, None


def collect():
    index = json.loads(INDEX_PATH.read_text(encoding='utf-8'))
    names = {g['id']: g.get('name') or g['id'] for g in index}
    freq = load_freq()
    rows, skipped = [], {}
    for g in index:
        gid = g['id']
        if not (gid.startswith('past-') or gid.startswith('sen-')):
            continue
        data = json.loads((QUIZ_DIR / f'{gid}.json').read_text(encoding='utf-8'))
        for item in data.get('items', []):
            made, reason = classify(item)
            if reason:
                skipped[reason] = skipped.get(reason, 0) + 1
                continue
            ex = plain_ex(item.get('ex') or '')
            area = item.get('area') or ''
            rows.append({
                'sourceId': item['id'],
                'question': made['question'],
                'options': made['options'],
                'answer': made['answer'],
                'explanation': ex,
                'subject': area,
                'source': names.get(gid, gid),
                'core': is_core(area, made['question'], ex, freq),
            })
    rows.sort(key=lambda r: source_key(r['sourceId']))
    for i, row in enumerate(rows):
        row['id'] = 1000 + i
        # 키 순서를 고정한다
        rows[i] = {
            'id': row['id'],
            'sourceId': row['sourceId'],
            'question': row['question'],
            'options': row['options'],
            'answer': row['answer'],
            'explanation': row['explanation'],
            'subject': row['subject'],
            'source': row['source'],
            'core': row['core'],
        }
    return rows, skipped


def main():
    rows, skipped = collect()
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    core_n = sum(1 for r in rows if r['core'])
    print(f'포함 {len(rows)} · core {core_n} · 제외 {sum(skipped.values())}')
    for k, v in sorted(skipped.items()):
        print(f'  제외 {k}: {v}')
    print(f'씀 {OUT_PATH.relative_to(ROOT)}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
