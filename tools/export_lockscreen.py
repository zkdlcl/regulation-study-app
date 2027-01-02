"""잠금화면 퀴즈 앱용 JSON.

  python -X utf8 tools/export_lockscreen.py

site/data/quiz 의 기출(past-*)·문제지(sen-*)를 읽는다.
- site/data/export/lockscreen-quiz.json : 2024~2026 기출 + 2026 스터디
- site/data/export/lockscreen-quiz-all.json : 연도 제한 없는 같은 변환
연도는 quizindex 이름에서 뽑는다. 각 파일을 쓰기 전에 그 파일의 sourceId→id 를 읽는다.
이미 있는 문항은 id 를 그대로 두고, 새 문항만 그 파일의 최대 id 다음(없으면 1000)부터 매긴다.
빠진 문항은 빠지기만 하고 남은 문항의 id 는 밀지 않는다. 두 파일의 번호는 서로 잇지 않는다.

포함
- 객관식이고 정답 기호가 하나(①~⑥)
- OX (options 는 O, X)

제외
- 단답·빈칸(kind 가 sa). 보기를 만들지 않는다
- 정답 기호가 둘 이상이거나, 보기와 연결되지 않는 정답
- 개정 연도·공포일·시행일만 묻는 문항(규정 메타 일자. 본문에 연도가 있는 내용 문제는 남긴다)
- 지문·표·그림·사례가 빠져 단독으로 풀 수 없는 문항. 원본 문항 필드에 지문·보기 칸이 없고 q 안에만 있다.
  q 안에 【보기】·가.·㉠ 문장이 있으면 본문으로 남긴다.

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
OUT_ALL_PATH = ROOT / 'site' / 'data' / 'export' / 'lockscreen-quiz-all.json'
RECENT_YEARS = (2024, 2025, 2026, 2027)
RECENT_STUDY_YEARS = (2026, 2027)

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
YEAR_RE = re.compile(r'(20\d\d)')
CIRCLES = '㉠㉡㉢㉣㉤㉥㉦㉧㉨㉩㉮㉯㉰㉱㉲㉳㉴㉵㉶㉷㉸㉹'
HANGUL_ITEMS = '가나다라마바사아자차'
RANGE_CIRC = re.compile(r'([㉠-㉹])\s*[~∼～\-]\s*([㉠-㉹])')
RANGE_LATIN = re.compile(r'([A-D])\s*[~∼～]\s*([A-D])')
RANGE_HANGUL = re.compile(r'가\s*[~∼～]\s*([나다라마바사아자차])')
POINTER = re.compile(r'(다음|아래|위|위의)\s*(표(?!장)|그림|사례|글|지문)')
LABEL_LINE = re.compile(r'^(?:[가나다라마바사아자차ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊ][\.．\)]|㉠|【보기】|【별표|\[[가-하]\])')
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


def group_year(name):
    m = YEAR_RE.search(name or '')
    return int(m.group(1)) if m else None


def in_scope(group, scope):
    """scope 'all' 은 기출·스터디 전부, 'recent' 는 2024~2027 기출과 2026~2027 스터디."""
    gid = group['id']
    if not (gid.startswith('past-') or gid.startswith('sen-')):
        return False
    if scope == 'all':
        return True
    year = group_year(group.get('name') or '')
    if group.get('kind') == 'past':
        return year in RECENT_YEARS
    return year in RECENT_STUDY_YEARS


def category_of(group):
    return '기출' if group.get('kind') == 'past' else '스터디'


def _stem_lines(q):
    lines = []
    for raw in (q or '').replace('\r\n', '\n').replace('\r', '\n').split('\n'):
        s = raw.strip()
        if not s or CHOICE_LINE.match(s):
            continue
        lines.append(s)
    return lines


def _defined_letters(stem, letters):
    for ch in letters:
        if re.search(rf'{ch}\s*[:：는(]', stem) or re.search(rf'(?m)^{ch}\s+\S{{2,}}', stem):
            return True
    return False


def missing_material(q):
    """지문·표·그림이 빠져 혼자 풀 수 없으면 사유, 아니면 None.
    q 안에 이미 있는 【보기】·가.·㉠ 문장·사례 본문은 빠진 것으로 보지 않는다.
    """
    lines = _stem_lines(q)
    stem = '\n'.join(lines)
    if not stem:
        return None
    m = RANGE_CIRC.search(stem)
    if m and m.group(1) in CIRCLES and m.group(2) in CIRCLES:
        a, b = CIRCLES.index(m.group(1)), CIRCLES.index(m.group(2))
        if a <= b:
            rest = stem.replace(m.group(0), ' ', 1)
            for ch in CIRCLES[a:b + 1]:
                if not re.search(re.escape(ch) + r'\s*\S{2,}', rest):
                    return '단독 풀이 불가'
    m = RANGE_LATIN.search(stem)
    if m:
        letters = [chr(c) for c in range(ord(m.group(1)), ord(m.group(2)) + 1)]
        if not _defined_letters(stem, letters):
            return '단독 풀이 불가'
    m = RANGE_HANGUL.search(stem)
    if m and m.group(1) in HANGUL_ITEMS:
        need = HANGUL_ITEMS[:HANGUL_ITEMS.index(m.group(1)) + 1]
        labeled = all(re.search(rf'(?m)^{ch}[\.．\)]', stem) for ch in need)
        body = '\n'.join(lines[1:]).strip()
        if not labeled and len(body) < 40:
            return '단독 풀이 불가'
    ptr = POINTER.search(stem)
    if ptr:
        kind = ptr.group(2)
        if kind.startswith('표'):
            if '|' not in stem and '【별표' not in stem and '기준표' not in stem:
                return '단독 풀이 불가'
        elif kind == '그림':
            return '단독 풀이 불가'
        elif not any(LABEL_LINE.match(ln) for ln in lines) and len(stem) < 180:
            return '단독 풀이 불가'
    box = re.search(r'<\s*보기\s*>|【\s*보기\s*】|[\[［]\s*보기\s*[\]］]|〈\s*보기\s*〉', stem)
    if box:
        same = stem[box.end():].split('\n', 1)[0].strip()
        # 「【보기】내용 중」「[보기]의 징계」처럼 같은 줄 뒷부분은 질문 꼬리다.
        if re.match(r'^(내용|의|에|중|에서|를|을)', same):
            same = ''
        rest = [ln for ln in stem[box.end():].split('\n')[1:] if ln.strip()]
        if len(same) < 15 and len('\n'.join(rest).strip()) < 20:
            return '단독 풀이 불가'
    return None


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
        question = (item.get('q') or '').strip()
        if is_meta_date(question):
            return None, '개정 연도·공포일'
        if missing_material(question):
            return None, '단독 풀이 불가'
        return {
            'options': ['O', 'X'],
            'answer': 0 if a == 'O' else 1,
            'question': question,
        }, None
    if kind != 'mc':
        return None, '정답 불명'
    marks = re.findall(rf'[{MARKS}]', item.get('a') or '')
    if len(marks) > 1:
        return None, '복수정답'
    if len(marks) != 1:
        return None, '정답 불명'
    raw_q = item.get('q') or ''
    question, choices = split_question(raw_q)
    if is_meta_date(question):
        return None, '개정 연도·공포일'
    if missing_material(raw_q):
        return None, '단독 풀이 불가'
    if len(choices) < 2 or marks[0] not in {m for m, _ in choices}:
        return None, '정답 불명'
    options = [text for _, text in choices]
    answer = next(i for i, (m, _) in enumerate(choices) if m == marks[0])
    return {'options': options, 'answer': answer, 'question': question}, None


def load_existing_ids(path):
    """기존 내보내기 파일의 sourceId → id. 파일이 없으면 빈 맵."""
    if not path.is_file():
        return {}
    data = json.loads(path.read_text(encoding='utf-8'))
    if not isinstance(data, list):
        raise ValueError(f'{path.name} 는 문항 배열이어야 합니다')
    mapping = {}
    for row in data:
        if not isinstance(row, dict):
            continue
        sid = row.get('sourceId')
        iid = row.get('id')
        if not isinstance(sid, str) or sid in mapping:
            continue
        if isinstance(iid, bool) or not isinstance(iid, int):
            continue
        mapping[sid] = iid
    return mapping


def stamp_ids(rows, existing):
    """있는 sourceId 는 기존 id 를 유지하고, 새 문항은 최대 id 다음 빈 번호를 받는다."""
    used = set(existing.values())
    nxt = (max(used) if used else 999) + 1
    stamped = []
    for row in rows:
        sid = row['sourceId']
        if sid in existing:
            iid = existing[sid]
        else:
            while nxt in used:
                nxt += 1
            iid = nxt
            used.add(iid)
            nxt += 1
        stamped.append({
            'id': iid,
            'sourceId': sid,
            'question': row['question'],
            'options': row['options'],
            'answer': row['answer'],
            'explanation': row['explanation'],
            'subject': row['subject'],
            'source': row['source'],
            'category': row['category'],
            'core': row['core'],
        })
    return stamped


def collect(scope='recent', existing=None):
    index = json.loads(INDEX_PATH.read_text(encoding='utf-8'))
    freq = load_freq()
    rows, skipped = [], {}
    for g in index:
        if not in_scope(g, scope):
            continue
        gid = g['id']
        name = g.get('name') or gid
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
                'source': name,
                'category': category_of(g),
                'core': is_core(area, made['question'], ex, freq),
            })
    rows.sort(key=lambda r: source_key(r['sourceId']))
    return stamp_ids(rows, existing or {}), skipped


def _dump(path, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def main():
    for scope, path in (('recent', OUT_PATH), ('all', OUT_ALL_PATH)):
        rows, skipped = collect(scope, load_existing_ids(path))
        _dump(path, rows)
        core_n = sum(1 for r in rows if r['core'])
        by_cat = {}
        for r in rows:
            by_cat[r['category']] = by_cat.get(r['category'], 0) + 1
        names = []
        for r in rows:
            if r['source'] not in names:
                names.append(r['source'])
        print('  묶음 ' + ' | '.join(names))
        print(f'[{scope}] 포함 {len(rows)} · 기출 {by_cat.get("기출", 0)} · 스터디 {by_cat.get("스터디", 0)} · core {core_n} · 제외 {sum(skipped.values())}')
        for k, v in sorted(skipped.items()):
            print(f'  제외 {k}: {v}')
        print(f'씀 {path.relative_to(ROOT)}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
