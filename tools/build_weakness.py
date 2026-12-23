"""내 약점 DB 생성: 주차별 스터디의 '내 답'을 출제자 답과 대조해 kb/study/약점DB.json·약점DB.md 를 만든다.

  python -X utf8 tools/build_weakness.py

- 입력: kb/study/*주차*/내답.json(내 답·출제자 답) + 문항.json(조문·함정·약점 태그)
- 5주차(국제인도법)는 조문의 장 단위로만 묶고, 6주차(국제적십자규약)부터 약점 묶음·틀리는 방식·함정 낱말을 함께 기록한다.
- 운영 학습 기록(state/progress)·오답 큐는 읽지도 쓰지도 않는다. 확신도는 원본에 없어 null 로 두고, 생기면 같은 칸에 넣는다.
- 앱은 이 파일을 읽기 전용으로 빌드 때 넣는다(build_artifact.py → D.weak, 탭 '약점').
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STUDY = ROOT / 'kb/study'


def same(my, official, kind=None):
    if my is None:
        return None
    if kind == 'sa':
        return [re.sub(r'\s+', '', t) for t in my.split(',')] == [re.sub(r'\s+', '', t) for t in official.split(',')]
    return set(my.replace(' ', '').split(',')) == set(official.replace(' ', '').split(','))


def art_label(art):
    law, _, key = art.partition(':')
    if law == '국제인도법':
        m = re.match(r'제\d+장', key)
        return law, key, f'{law} {m.group(0)}' if m else f'{law} 총론·표장·수단과 방법'
    if key == '전문':
        label = '전문'
    elif key.startswith('별표'):
        label = f'별표 {key[2:]}'
    elif (m := re.fullmatch(r'(\d+)의(\d+)', key)):
        label = f'제{m.group(1)}조의{m.group(2)}'
    elif re.fullmatch(r'\d+', key):
        label = f'제{key}조'
    else:
        label = key
    return law, label, law


def head(q):
    s = q.split('\n')[0].strip()
    return s   # 자르지 않는다(카드가 줄바꿈한다). 예전 72자 자르기는 O/X 지문 끝 낱말(함정 자리)을 가렸다


def body(q):
    """첫 줄(발문) 뒤의 보기·<보기> 줄. 약점 탭 카드가 발문만 보여 '보기 없는 문제'처럼 보이던 것을 막는다"""
    return [l.strip() for l in q.split('\n')[1:] if l.strip()]


def collect():
    weeks, items = [], []
    for d in sorted(STUDY.glob('*주차_*'), key=lambda p: int(re.match(r'(\d+)주차', p.name).group(1))):
        mine = json.loads((d / '내답.json').read_text(encoding='utf-8'))
        qs = {q['id']: q for q in json.loads((d / '문항.json').read_text(encoding='utf-8'))}
        n = 0
        for r in mine['responses']:
            q = qs[r['id']]
            ok = same(r['my'], r['official'], q['kind'])
            law, art, cl = art_label(q['art'])
            w = q.get('weak') or {}
            tr = q.get('trap') or {}
            items.append(dict(
                id=r['id'], week=mine['week'], author=q['area'], no=q['no'], kind=q['kind'], q=head(q['q']), body=body(q['q']),
                my=r['my'], official=r['official'], ok=ok, conf=r.get('confidence'),
                law=law, art=art, artKey=q['art'],
                cl=w.get('cl') or cl, clName=w.get('clName') or cl,
                pt=w.get('pt'), ptName=w.get('ptName'),
                trap=[tr['orig'], tr['alt']] if tr else None,
                why=w.get('why') or '',
                inferred=bool(r.get('inferred')),
            ))
            n += ok is not None
        scored = [i for i in items if i['week'] == mine['week'] and i['ok'] is not None]
        wrong = sum(1 for i in scored if not i['ok'])
        weeks.append(dict(week=mine['week'], date=mine['date'], label=mine.get('label') or ('국제인도법' if mine['week'] == 5 else ''),
                          law=mine.get('law') or (scored[0]['law'] if scored else ''), total=len(mine['responses']), scored=len(scored), wrong=wrong))
    return weeks, items


def markdown(weeks, items):
    out = ['# 내 약점 DB', '', '`python -X utf8 tools/build_weakness.py` 가 만든다. 직접 고치지 않는다(주차 폴더의 내답.json·문항.json 이 원본).', '']
    for w in weeks:
        rate = round(100 * (w['scored'] - w['wrong']) / w['scored']) if w['scored'] else 0
        out.append(f"- {w['week']}주차 {w['label']} ({w['date']}): 표기한 {w['scored']}문항 중 오답 {w['wrong']} (정답률 {rate}%)")
    wrong = [i for i in items if i['ok'] is False]
    out += ['', '## 약점 묶음 (오답 수 순)', '', '| 묶음 | 오답/푼 문항 | 오답 문항 |', '|---|---|---|']
    groups = {}
    for i in items:
        if i['ok'] is None:
            continue
        groups.setdefault((i['week'], i['clName']), []).append(i)
    for (wk, name), lst in sorted(groups.items(), key=lambda kv: (-sum(1 for i in kv[1] if not i['ok']), kv[0])):
        bad = [i for i in lst if not i['ok']]
        if bad:
            out.append(f"| {wk}주차 · {name} | {len(bad)}/{len(lst)} | " + ', '.join(f"{i['author']}-{i['no']}" for i in bad) + ' |')
    pts = {}
    for i in wrong:
        if i['ptName']:
            pts.setdefault(i['ptName'], []).append(i)
    out += ['', '## 틀리는 방식', '']
    for name, lst in sorted(pts.items(), key=lambda kv: -len(kv[1])):
        out.append(f"- **{name}** {len(lst)}건: " + ', '.join(f"{i['author']}-{i['no']}" for i in lst))
    arts = {}
    for i in wrong:
        arts.setdefault((i['law'], i['art']), []).append(i)
    out += ['', '## 반복해서 틀린 조문 (2건 이상)', '']
    for (law, art), lst in sorted(arts.items(), key=lambda kv: -len(kv[1])):
        if len(lst) >= 2:
            tr = ' · '.join(f"「{i['trap'][0]}」→「{i['trap'][1]}」" for i in lst if i['trap'])
            out.append(f"- {law} {art}: {len(lst)}건 {tr}")
    out.append('')
    return '\n'.join(out)


if __name__ == '__main__':
    weeks, items = collect()
    db = dict(about='스터디 문항의 내 답과 출제자 답 대조 결과(읽기 전용 약점 DB). 확신도는 원본에 없어 null.', weeks=weeks, items=items)
    (STUDY / '약점DB.json').write_text(json.dumps(db, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    (STUDY / '약점DB.md').write_text(markdown(weeks, items), encoding='utf-8')
    for w in weeks:
        print(w)
    print('오답', sum(1 for i in items if i['ok'] is False), '/', sum(1 for i in items if i['ok'] is not None))
