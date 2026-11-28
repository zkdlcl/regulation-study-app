"""함정 훈련 문장 은행 (trap-drill.js 가 읽는 D.drill).

기출 근거 DB(kb/annot)의 선지 판정 기록에서
- 옳은 문장(O): 원문과 같다고 확인된 기출 선지
- 틀린 문장(X): 원문 낱말을 바꿔 낸 기출 선지(함정 orig→alt 기록이 있는 것만)
을 뽑는다. 앱은 이 문장들을 섞어 '옳은 것 / 옳지 않은 것' 4지선다를 새로 만든다.
선지 글자는 시험지 그대로(kb/check_kb.exam_items 의 q), 틀린 문장의 해설은 원문 인용(quote)과 함정 낱말.
사례형·개정차이·확인필요 문항, 판정 기록이 없는 선지는 넣지 않는다(원문으로 판정할 수 없는 문장 배제).
"""
import re

FORMS = {'정오-틀린것', '정오-옳은것', '개수'}
OK_STATUS = {'확인됨', '일부확인'}
KEY_RX = re.compile(r'^\s*([①②③④⑤]|[가나다라마](?=[.)．])|[㉮㉯㉰㉱㉲])[.)．]?\s*(.+?)\s*$')


def options(q, form):
    """시험지 본문에서 선지 글자 → 문장. 개수형은 ①~④가 개수라서 가~마·㉮~㉲만."""
    out = {}
    for ln in q.split('\n'):
        m = KEY_RX.match(ln)
        if not m:
            continue
        k, s = m.group(1), m.group(2)
        if form == '개수' and k in '①②③④⑤':
            continue
        out.setdefault(k, s)
    return out


def kind(orig, alt):
    """함정 갈래: 단서(한정·예외 끼워 넣기/빠뜨림) · 숫자 · 어미 · 주체(기관·직책·대상 바꿔치기)."""
    both = orig + ' ' + alt
    if not orig.strip() or alt.startswith('(') or re.search(r'만$|에만|한하여|한한다|제외|다만|포함|모두|관계없이|상관없이|비례하여', both):
        return '단서'
    if re.search(r'\d|분의|과반|이상|이하|이내|초과|미만|[일월년]간', both):
        return '숫자'
    if re.search(r'수 ?있|수 ?없|하여야|해야|한다|않는다|아니한다|없다|된다|받아야|못한다|금지', both):
        return '어미'
    return '주체·낱말'


def build(recs, exam):
    bank, seen = [], set()
    for r in recs:
        if r.get('form') not in FORMS or r.get('case') or r.get('status') not in OK_STATUS:
            continue
        e = exam.get(r['id'])
        if not e:
            continue
        opts = options(e.get('q', ''), r['form'])
        for p in r.get('points', []):
            k, art = p.get('k'), p.get('art')
            s = opts.get(k)
            if not s or not art or len(s) < 12 or p.get('ok') is None:
                continue
            if p['ok'] is True:
                row = {'s': s, 'o': 1}
            elif p['ok'] is False and p.get('trap') and p['trap'].get('alt'):
                t = p['trap']
                row = {'s': s, 'o': 0, 'q': p.get('quote', ''), 't': [t['orig'], t['alt']], 'k': kind(t['orig'], t['alt'])}
                if p.get('why'):
                    row['w'] = p['why']
            else:
                continue
            key = re.sub(r'\s+', '', s)
            if key in seen:
                continue
            seen.add(key)
            row.update({'id': f"{r['id']}{k}", 'a': art, 'y': str(e.get('year', ''))})
            bank.append(row)
    return bank


def extra(path, arts):
    """Claude 가 만든 문장(kb/drill_extra.json). 원문 인용 q 가 그 조문 원문에 실제로 있어야 한다(공백 무시)."""
    import json
    norm = lambda x: re.sub(r'\s+', '', x)
    rows, bad = [], []
    for x in json.load(open(path, encoding='utf-8'))['items']:
        a = arts.get(x['a'])
        if not a or norm(x['q']) not in norm(a['text']) or (x['o'] == 0 and x['t'][0] and not x['t'][0].startswith('(') and norm(x['t'][0]) not in norm(x['q'])):
            bad.append(x['id']); continue
        row = {'s': x['s'], 'o': x['o'], 'id': x['id'], 'a': x['a'], 'y': 'Claude'}
        if x['o'] == 0:
            row.update({'q': x['q'], 't': x['t'], 'k': kind(*x['t'])})
        rows.append(row)
    return rows, bad


def check(bank):
    """빌드 멈춤 조건: 틀린 문장의 원문 인용에 원래 낱말이 있어야 하고, 규정마다 4지선다를 만들 만큼 있어야 한다."""
    bad = [b['id'] for b in bank if b['o'] == 0 and b['y'] != 'Claude' and b['t'][0] and b['t'][0] not in b['q']]
    return bad
