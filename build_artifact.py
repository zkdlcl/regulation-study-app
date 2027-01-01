import re, sys, json, os

SP = os.path.dirname(os.path.abspath(__file__))
F = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'base', 'orgmaster.base.html')
P = lambda name: os.path.join(SP, name)
rd = lambda name: open(P(name), encoding='utf8').read()

s = open(F, encoding='utf8').read()

# 1) 게시 시 자동으로 붙는 외곽 틀(doctype/html/head/body)을 걷어내고 본문만 사용
i = s.index('<body>') + len('<body>')
j = s.rindex('</body>')
body = s[i:j].lstrip('\n')
assert body.startswith('<title>'), body[:60]


def rep(old, new, count=1):
    global body
    assert body.count(old) >= 1, old
    body = body.replace(old, new, count)


# 2) 데이터에 규정 목차(lawIndex)를 넣는다 (규정 본문은 별도 파일에서 필요할 때 불러온다)
m = re.search(r'(<script id="data" type="application/json">)(.*?)(</script>)', body, re.S)
D = json.loads(m.group(2))
# 내장 3종(조직법·정관·운영규정) 주요 부칙(kb/buchik.json) 삽입 — 각 규정 마지막 항목 바로 뒤
_bk_path = P(os.path.join('kb', 'buchik.json'))
if os.path.exists(_bk_path):
    from convert_regs import text_html as _b_text_html
    from blankfix import fix_blanks as _b_fix_blanks, glued_left as _b_glued_left
    _bk_laws = json.load(open(_bk_path, encoding='utf8')).get('laws', {})
    _bk_log = []
    for _law in ('조직법', '정관', '운영규정'):
        _items = _bk_laws.get(_law) or []
        if not _items:
            continue
        _ins = [{'law': _law, 'type': 'h', 'lv': 1, 'text': '부칙 (주요 특례·경과조치)'}]
        for _b in _items:
            _html = _b_fix_blanks(_b_text_html(_b['text']), _bk_log)
            assert not _b_glued_left(_html), (_law, _b['no'], _b_glued_left(_html))
            _ins.append({'law': _law, 'type': 'a', 'no': _b['no'], 'title': _b['title'], 'topics': [], 'html': _html})
        _idx = max(i for i, a in enumerate(D['articles']) if a.get('law') == _law) + 1
        D['articles'][_idx:_idx] = _ins
    print('내장 부칙 반영:', sum(len(_bk_laws.get(l) or []) for l in ('조직법', '정관', '운영규정')), '건')
import study_tables
study_tables.enrich(D)
# 대조·숫자 탭: 규정별 주체 표(원문 대조)·암기 그림·규정별 칩 (study_subject.py)
sys.path.insert(0, P('kb'))
import kb_lib, study_personnel, study_subject
D['tableHtml'] = study_subject.extend(D['tableHtml'], kb_lib.articles(), SP)
D['pDrill'] = study_personnel.drill_payload()
D['lawIndex'] = json.load(open(P(os.path.join('site', 'lawindex.json')), encoding='utf8'))
D['quizIndex'] = json.load(open(P(os.path.join('site', 'quizindex.json')), encoding='utf8'))
# 원문 복원본 2024·2025 기출은 선배 앱 기출(past-07·past-08)과 같은 시험이라 빼고, 기록은 번호 대응표로 옮긴다
D['exam'] = [e for e in D['exam'] if e['grp'] not in ('2024', '2025')]
# 스터디 문제: 공식 답지 기준 정답·해설로 덮어쓰고, 답지로 새로 넣은 문항 추가 (kb/study/답지.json)
sys.path.insert(0, P(os.path.join('kb', 'study')))
import check_study
_serr = check_study.check()
if _serr:
    print('\n'.join('✗ ' + x for x in _serr)); sys.exit(f'빌드 멈춤: 스터디 답지 DB 오류 {len(_serr)}건 (kb/study/check_study.py)')
D['stFix'] = check_study.apply(D['exam'])
# 내 약점 DB(읽기 전용): 주차별 내 답 vs 출제자 답 대조 (tools/build_weakness.py → kb/study/약점DB.json). 앱 '약점' 탭
D['weak'] = json.load(open(P(os.path.join('kb', 'study', '약점DB.json')), encoding='utf8'))
# 함정 훈련(trap-drill.js): 문장 은행·오답 메모. 모바일 세션에서 게시본에 직접 들어갔던 것을 2026-11-29 게시본에서 소스로 복원(kb/drill.json·kb/wrongNote.json)
D['drill'] = json.load(open(P(os.path.join('kb', 'drill.json')), encoding='utf8'))
D['wrongNote'] = json.load(open(P(os.path.join('kb', 'wrongNote.json')), encoding='utf8'))
# 2026.11.25 의결·2027 개정 전·후 비교 내장 데이터 (rev-tab.js 출제 1순위 개정 집중)
D['revBuiltin'] = json.load(open(P(os.path.join('kb', 'rev_builtin.json')), encoding='utf8'))
_ids = {e['id'] for e in D['exam']}
_wbad = [i['id'] for i in D['weak']['items'] if i['id'] not in _ids]
if _wbad: sys.exit(f'빌드 멈춤: 약점 DB 문항이 앱에 없음 {_wbad[:5]} (tools/build_weakness.py 를 다시 돌린다)')
D['exMap'] = json.load(open(P(os.path.join('site', 'exmap.json')), encoding='utf8'))
# 새 규정 복습 카드 (스터디 1회독 차수 단위)
cn = json.load(open(P(os.path.join('site', 'cards_new.json')), encoding='utf8'))
D['cards'] = D['cards'] + cn['cards']
_CARD_AMEND_BR = re.compile(r'\s*\[(?:본조개정|본조신설|본조삭제|전문개정|제목개정|개정|신설|삭제|폐지|종전|이동)\s+\d{4}\.[^\[\]]*\]')
for _c in D['cards']:
    if _c.get('q'):
        _c['q'] = _CARD_AMEND_BR.sub('', _c['q']).strip()
D['topics'].update(cn['topics'])
D['cardUnits'] = cn['units']
# 기출 근거 DB: 검사를 통과해야 빌드한다. 앱에는 필요한 부분만 줄여 넣는다
sys.path.insert(0, P('kb'))
import check_kb
_A, _E = check_kb.articles(), {x['id']: x for x in check_kb.exam_items()}
_recs = check_kb.load()
_errs = check_kb.check(_recs, _A, _E)
if _errs:
    print('\n'.join('✗ ' + x for x in _errs)); sys.exit(f'빌드 멈춤: 기출 근거 DB 오류 {len(_errs)}건 (kb/check_kb.py)')
_kb = check_kb.build(_recs, _A, _E)
_art_traps = {}
for _r in _kb['items'].values():
    _yr = _r.get('year')
    for _p in _r.get('points', []):
        _tr = _p.get('trap')
        _ak = _p.get('art')
        if not _tr or not _ak:
            continue
        _orig = _tr.get('orig', '')
        _alt = _tr.get('alt', '')
        _why = _p.get('why', '')
        _quote = _p.get('quote', '')
        _bucket = _art_traps.setdefault(_ak, {})
        _tk = (_orig, _alt)
        if _tk not in _bucket:
            _bucket[_tk] = [_orig, _alt, _why, [_yr] if _yr else [], _quote]
        else:
            if not _bucket[_tk][2] and _why:
                _bucket[_tk][2] = _why
            if _yr and _yr not in _bucket[_tk][3]:
                _bucket[_tk][3].append(_yr)
            if not _bucket[_tk][4] and _quote:
                _bucket[_tk][4] = _quote
def _kb_trap_ctx(o, q, art_txt):
    if not o or not q or art_txt.count(o) <= 1:
        return ''
    _pos = q.find(o)
    if _pos < 0:
        return ''
    _s = max(0, _pos - 16)
    _e = min(len(q), _pos + len(o) + 16)
    return re.sub(r'\s+', ' ', q[_s:_e]).strip()
def _kb_art_entry(k, v):
    _ent = {'n': v['n'], 'y': v['years']}
    if v.get('focus'):
        _ent['f'] = [fk for fk, _ in sorted(v['focus'].items(), key=lambda x: (-x[1], x[0]))[:4]]
    if k in _art_traps:
        _art_txt = (_A.get(k) or {}).get('text', '')
        _tlist = []
        for o, al, w, ys, q in _art_traps[k].values():
            _ctx = _kb_trap_ctx(o, q, _art_txt)
            _row = [o, al, w, sorted(ys)]
            if _ctx:
                _row.append(_ctx)
            _tlist.append(_row)
        _ent['t'] = sorted(_tlist, key=lambda x: (-(max(x[3]) if x[3] else 0), x[0], x[1]))
    return _ent
D['kb'] = {
    'items': {i: {'f': r['form'], 'lv': r['level'], 'c': bool(r.get('case')), 'st': r['status'], 'a': r.get('arts', []),
                  't': [[p['trap']['orig'], p['trap']['alt'], p.get('why', '')] for p in r.get('points', []) if p.get('trap')],
                  'n': r.get('note', '')} for i, r in _kb['items'].items()},
    'arts': {k: _kb_art_entry(k, v) for k, v in _kb['arts'].items()},
}
print('기출 근거 DB:', len(_kb['items']), '문항,', len(_kb['arts']), '조문')
# 빈칸 경계: 조직법·정관·운영규정(선배 앱 데이터)의 낱말 중간 빈칸 징계[의결] → [징계의결] (blankfix.py)
from blankfix import fix_blanks, glued_left
_flog = []
_AMEND_BR_PAT = r'\[(?:본조개정|본조신설|본조삭제|전문개정|제목개정|개정|신설|삭제|폐지|종전|이동)\s+\d{4}\.[^\[\]]*\]'
_AMEND_BR_LN = re.compile(r'<div class="ln">(' + _AMEND_BR_PAT + r')</div>')
_AMEND_BR_INLINE = re.compile(r'(<span class="amend">.*?</span>)|(' + _AMEND_BR_PAT + r')', re.S)
_HEAD_BR_NEW = re.compile(r'\s*\[본장신설\s+\d{4}\.[^\]]*\]')
for a in D['articles']:
    if a['type'] == 'h' and a.get('text'):
        a['text'] = _HEAD_BR_NEW.sub('', a['text'])
    elif a['type'] == 'a':
        a['html'] = _AMEND_BR_LN.sub(r'<div class="ln ln-amend"><span class="amend">\1</span></div>', a['html'])
        a['html'] = _AMEND_BR_INLINE.sub(lambda m: m.group(1) if m.group(1) else f'<span class="amend">{m.group(2)}</span>', a['html'])
        a['html'] = fix_blanks(a['html'], _flog)
        if glued_left(a['html']): sys.exit(f"빌드 멈춤: 낱말 중간 빈칸 {a['law']} {a['no']} {glued_left(a['html'])}")
print('빈칸 경계 바로잡음', len(_flog), '곳:', ', '.join(sorted(set(_flog))))
# 별표 표 칸에도 숫자·주체·징계 종류 빈칸 (convert_regs 의 표 규칙과 같음) — 이미 빈칸이 있는 칸은 그대로
import html as _H
from convert_regs import blanks as _blanks
def _cell_blanks(m):
    if 'class="b ' in m.group(2): return m.group(0)
    seg = re.split(r'(<[^<>]+>)', m.group(2))
    return m.group(1) + ''.join(x if x.startswith('<') else _blanks(_H.unescape(x), True) for x in seg) + '</td>'
for _k, _v in D['extra'].items():
    D['extra'][_k] = re.sub(r'(<td[^>]*>)(.*?)</td>', _cell_blanks, _v, flags=re.S)
# 게시 도구가 HTML 한 파일만 받으므로, 게시된 data/laws 파일을 바꿀 수 없다. 별표가 바뀐 규정은 페이지에 넣어 파일 내용보다 우선한다
EXTRA_INLINE = ['보수운영규정']
D['extraFix'] = {x['law']: json.load(open(P(os.path.join('site', x['file'])), encoding='utf8'))['extra'] for x in D['lawIndex'] if x['law'] in EXTRA_INLINE}
assert set(D['extraFix']) == set(EXTRA_INLINE), EXTRA_INLINE
# 규정 듣기: tools/tts_build.py 가 만든 음원 목차 (MP3 는 data/tts/ 로 게시)
import glob as _glob
D['tts'] = {}
for _f in sorted(_glob.glob(P(os.path.join('site', 'data', 'tts', '*.json')))):
    _m = json.load(open(_f, encoding='utf8'))
    assert all(os.path.getsize(P(os.path.join('site', _t['file']))) == _t['bytes'] for _t in _m['tracks']), _f
    D['tts'][_m['law']] = _m
# 국제인도법 이해 층(해석·원어·팁·비교·연표): 키가 실제 조문·비교쌍인지 검사
D['ihlStudy'] = json.load(open(P(os.path.join('kb', 'ihl_study.json')), encoding='utf8'))
D['ihlStudy'].pop('_설명', None)
_ihl_nos = {a['no'] for a in json.load(open(P(os.path.join('site', 'data', 'laws', 'ihl.json')), encoding='utf8'))['articles'] if a['type'] == 'a'}
_ihl_bad = [k for k in D['ihlStudy']['arts'] if k not in _ihl_nos] + [p for a in D['ihlStudy']['arts'].values() for p in a.get('pairs', []) if p not in D['ihlStudy']['pairs']] + [s for p in D['ihlStudy']['pairs'].values() for s in p['src'] if s not in _ihl_nos]
if _ihl_bad: sys.exit(f'빌드 멈춤: kb/ihl_study.json 키 오류 {_ihl_bad}')
print('국제인도법 이해 층:', len(D['ihlStudy']['arts']), '절,', len(D['ihlStudy']['pairs']), '비교쌍')
# 국제인도법 원문 그림·박스 연결(kb/ihl_figs.json): 그림 파일은 페이지에 넣고, 절 번호·기준 글자·파일을 검사
import base64 as _b64, re as _re
_figs = json.load(open(P(os.path.join('kb', 'ihl_figs.json')), encoding='utf8'))
_ihl_txt = {a['no']: _re.sub(r'<[^>]+>', '', a['html']) for a in json.load(open(P(os.path.join('site', 'data', 'laws', 'ihl.json')), encoding='utf8'))['articles'] if a['type'] == 'a'}
_fig_bad, _fig_img = [], {}
for _no, _items in _figs['arts'].items():
    if _no not in _ihl_txt: _fig_bad.append(_no); continue
    for _it in _items:
        if _it.get('after') and _it['after'] not in _ihl_txt[_no]: _fig_bad.append(f"{_no}: '{_it['after']}' 없음")
        for _b in _it.get('box', []):
            if _b['no'] not in _ihl_txt or (_b.get('from') and _b['from'] not in _ihl_txt[_b['no']]): _fig_bad.append(f"{_no} → {_b}")
        for _f in _it.get('imgs', []):
            _p = P(os.path.join('kb', 'ihl_figs', _f))
            if not os.path.exists(_p): _fig_bad.append(f'{_no}: {_f} 없음'); continue
            _fig_img[_f] = 'data:image/png;base64,' + _b64.b64encode(open(_p, 'rb').read()).decode()
if _fig_bad: sys.exit(f'빌드 멈춤: kb/ihl_figs.json 오류 {_fig_bad}')
D['ihlFigs'] = {'img': _fig_img, 'arts': _figs['arts']}
print('국제인도법 원문 그림:', len(_fig_img), '개,', len(_figs['arts']), '절')
# 국제인도법 조약·의정서 용어 사전(본문 링크 → 우측 참조 패널). 발췌는 수록본 원문 줄 그대로이므로 줄 번호·요약 문장·표기를 원문과 대조한다
D['ihlTerms'] = json.load(open(P(os.path.join('kb', 'ihl_terms.json')), encoding='utf8'))['terms']
def _ihl_terms_check():
    import html as _h
    arts = [a for a in json.load(open(P(os.path.join('site', 'data', 'laws', 'ihl.json')), encoding='utf8'))['articles'] if a['type'] == 'a']
    plain = lambda h: re.sub(r'\s+', '', _h.unescape(re.sub(r'<[^>]+>', '', h)))
    units = {a['no']: re.findall(r'<div class="ln[^"]*">.*?</div>|<tr>.*?</tr>', a['html'], flags=re.S) for a in arts}
    text = {a['no']: plain(a['html']) for a in arts}
    whole = ''.join(text.values())
    bad, ids = [], set()
    for t in D['ihlTerms']:
        if t['id'] in ids: bad.append(t['id'] + ' 중복')
        ids.add(t['id'])
        for s in t.get('sum', []):
            if re.sub(r'\s+', '', s) not in whole: bad.append(t['id'] + ' 요약이 원문에 없음: ' + s[:30])
        for al in t['al']:
            o = {'a': al} if isinstance(al, str) else al
            k = re.sub(r'\s+', '', o['a'])
            where = o.get('in') or list(text)
            if [n for n in where if n not in text] or not any(k in text[n] for n in where): bad.append(t['id'] + ' 표기가 원문에 없음: ' + o['a'])
        for no, idx in t['refs']:
            if no not in units: bad.append(t['id'] + ' 절 없음: ' + no); continue
            if idx != '*' and [i for i in idx if i >= len(units[no])]: bad.append(t['id'] + ' 줄 번호 범위 밖: ' + no)
    return bad
_it_bad = _ihl_terms_check()
if _it_bad: sys.exit(f'빌드 멈춤: kb/ihl_terms.json 오류 {_it_bad}')
print('국제인도법 용어 사전:', len(D['ihlTerms']), '개')
newdata = json.dumps(D, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
body = body[:m.start(2)] + newdata + body[m.end(2):]

# 3) 기존 선언 중 덮어써야 하는 것만 고친다
rep("const nl = n => '제' + (String(n).includes('의') ? String(n).replace('의','조의') : n + '조');",
    "const nl = n => { const s = String(n); return /^\\d+(의\\d+)?$/.test(s) ? '제' + (s.includes('의') ? s.replace('의','조의') : s + '조') : s; };")
rep("const inTopic = (a, t) =>", "let inTopic = (a, t) =>")
# 회독 카드의 조 제목: 괄호를 벗겨 조 번호 옆 제목으로 강조한다(스타일은 ui7.css .art-h .tt)
rep('<span class="tt">(${esc(a.title)})</span>', '<span class="tt">${esc(a.title)}</span>')
rep("const FS = [", "let FS = [")
rep("const tl = t =>", "let tl = t =>")
rep("if (c._arts) return c._arts;", "if (c._arts) return c._arts; if (c.art) return (c._arts = [c.art]);")
rep("const m = seg.match(/^(조직법|정관|운영규정)/);", "const m = seg.match(new RegExp('^(' + LAW_LIST.join('|') + ')'));")
rep("""`<span class="badge" title="${esc(D.topics[t])}">${tl(t)}</span>`""", """`<span class="badge" title="${esc(tl(t) + ' · ' + D.topics[t])}">${esc(topicShort(t))}</span>`""")
rep(",['2025','2025 기출 (5/23)'],['2024','2024 기출 (5/24)']", "")
rep("const exLabel = e =>", "let exLabel = e =>")
rep('${GROUPS.map(g => `<option value=', '${cardGroups().map(g => `<option value=')
rep("const exAnswers = e => (e.a.match(/[①②③④⑤]/g) || []);", "const exAnswers = e => (e.a.match(/[①②③④⑤⑥]/g) || []);")
rep("bad = X.res.filter(r => !r.ok).map(r => D.exam.find(e => e.id === r.id));", "bad = X.res.filter(r => !r.ok).map(r => exById(r.id));")
rep("X.queue = X.res.filter(r => !r.ok).map(r => D.exam.find(q => q.id === r.id));", "X.queue = X.res.filter(r => !r.ok).map(r => exById(r.id));")

# 동기화 보호: 서버 기록을 받기 전에 시작 코드(기록 이관 등)가 save() 를 부르면 upd 가 서버보다 새것이 되어
# 기록 없는 브라우저의 빈 기록이 서버를 덮었다(2026-10-17 사고). 첫 동기화 전에는 기기에만 저장하고 upd 는 그대로 둔다.
rep("let DBR = null, syncTimer = null, pushing = false, dirty = false;",
    "let DBR = null, syncTimer = null, pushing = false, dirty = false, SYNC_WAIT = !!(window.claude && window.claude.use);")
rep("function save(){\n  S.upd = Date.now();",
    "function save(){\n  if (SYNC_WAIT){ try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e){} return; }\n  S.upd = Date.now();")
rep("const db = await window.claude.use('db'); if (!db) return;", "const db = await window.claude.use('db'); if (!db){ SYNC_WAIT = false; return; }")
rep("setSync('☁ 동기화됨'); applySeeds();", "SYNC_WAIT = false; setSync('☁ 동기화됨'); applySeeds();")
# 서버를 못 읽었으면 이번에는 기기에만 저장한다(upd 를 올리면 다음에 이 기기의 기록이 서버를 덮을 수 있다)
rep("} catch(e){ setSync(''); applySeeds(); }", "} catch(e){ DBR = null; setSync('☁ 서버 연결 안 됨 · 기기에만 저장'); applySeeds(); }")

# ux8: 진행 중인 뻥뚫·기출 화면도 다른 기기 기록이 들어올 때 다시 그리지 않는다 (입력이 날아가지 않게)
rep("if (!(cur === 'quiz' && Q.sess)) { if (renderers[cur]) renderers[cur](); }",
    "if (!((cur === 'quiz' && Q.sess) || (cur === 'bt' && BT.sess) || (cur === 'exam' && X.sess))) { if (renderers[cur]) renderers[cur](); }")
# ux4·rev-read: ✕ 로 회독에서 뺀 조문(S.rskip)과 2025년 이전 숨김 삭제 조문(isOldDelArt)은 이어 읽기·진도 분모에서 제외한다
rep("function candArts(){ const l = lawArts(); return l.filter(a => inTopic(a, R.topic)); }",
    "function rdSkip(k){ return !!(S.rskip && S.rskip[k]); }\nfunction rdOff(a){ return rdSkip(artId(a)) || (typeof isOldDelArt === 'function' && isOldDelArt(a)); }\nfunction candArts(){ const l = lawArts(); return l.filter(a => inTopic(a, R.topic) && !rdOff(a)); }")
rep("const arts = list.filter(a => a.type === 'a');", "const arts = list.filter(a => a.type === 'a' && !rdOff(a));")
# ux8: 회독 진도는 '지금 회독'(범위 최소 회독 + 1) 기준 — 1회독 뒤에도 2·3회독으로 이어진다 (readRound 는 ux8.js)
rep("if (as.length) hInfo[i] = {as, read: as.filter(a => S.reads[artId(a)] > 0).length};",
    "if (as.length){ const on = as.filter(a => !rdOff(a)), rn = readRound(on); hInfo[i] = {as, on, rn, read: on.filter(a => (S.reads[artId(a)] || 0) >= rn).length}; }")
rep("${f.as.length}개 조 · 1회독 ${f.read}/${f.as.length}`", "${f.on.length}개 조 · ${f.rn}회독 ${f.read}/${f.on.length}`")
rep("pct(f.read, f.as.length)", "pct(f.read, f.on.length)")
rep("$('#r-prog').textContent = `1회독 이상 ${read}/${arts.length}조 (${pct(read, arts.length)}%) · ",
    "const ca = candArts(), rr = readRound(ca), rd2 = ca.filter(a => (S.reads[artId(a)] || 0) >= rr).length;\n  $('#r-prog').textContent = `${rr}회독 진행 ${rd2}/${ca.length}조 (${pct(rd2, ca.length)}%) · 1회독 이상 ${read}/${arts.length}조 · ")
rep("lbl = rt ? `▶ 이어 읽기 · ${nl(rt.no)}` : '✅ 1회독 완료';", "lbl = rt ? `▶ ${rr}회독 · ${nl(rt.no)}` : '▶ 이어 읽기';")
rep("$('#fab-resume').textContent = rt ? `▶ ${nl(rt.no)}` : '✅ 완료';", "$('#fab-resume').textContent = rt ? `▶ ${rr}회독 · ${nl(rt.no)}` : '▶';")
# 우측 하단 맨 위로(↑) 버튼: 천천히 올라가는 smooth 대신 즉시 최상단으로 이동
rep("$('#fab-top').onclick = () => window.scrollTo({top:0, behavior:'smooth'});",
    "$('#fab-top').onclick = () => window.scrollTo(0, 0);")

# 4) 새 탭 영역, 탭 목록, CSS, JS 를 덧붙인다 (기존 코드는 가급적 수정하지 않음)
rep('<section class="pane" id="p-exam"></section>', '<section class="pane" id="p-exam"></section>\n<section class="pane" id="p-weak"></section>\n<section class="pane" id="p-rev"></section>')
rep("['exam','🗂 기출·오답'],", "['exam','🗂 기출·오답'],['weak','🧭 약점'],['rev','🆕 개정'],")
rep('<section class="pane" id="p-read"></section>', '<section class="pane" id="p-read"></section>\n<section class="pane" id="p-bt"></section>')
rep("['read','📖 회독'],", "['read','📖 회독'],['bt','🕳 뻥뚫'],")
rep("['cho','🔤 자음퀴즈'],", "")
rep("['ask','💬 Claude 질문']", "['ask','💬 AI 질문']")
rep("'Claude 질문 후'", "'AI 질문 후'")
rep('<h2>Claude와 같이 외우기</h2>', '<h2>AI와 같이 외우기</h2>')
rep('<p class="mute small">아래 문장을 복사해 Claude에 붙여 넣으세요. 저장소가 연결된 Claude Code에서는 원문 MD와 기출 파일을 읽고 답합니다. 폰의 일반 Claude 대화에는 원문이 없으니, 조문 본문을 함께 붙여 넣으세요. <b>빈칸 정답은 원문 글자 그대로</b>여야 합니다.</p>', '<p class="mute small">아래 문장을 복사해 원하는 AI 대화에 붙여 넣으세요. <b>빈칸 정답은 원문 글자 그대로</b>여야 합니다.</p>')
rep("copyText(txt, '복사했습니다. Claude에 붙여 넣으세요.');", "copyText(txt, '복사했습니다. AI 대화에 붙여 넣으세요.');")

css = ''.join(rd(n) for n in ['rev-tab.css', 'ux-polish.css', 'ux2.css', 'ux4.css', 'ui7.css', 'ux8.css', 'search-pro.css', 'op-study.css', 'card-review.css', 'case-bl.css', 'tts.css', 'wage.css', 'fin-study.css', 'byeol-drill.css', 'ihl-study.css', 'ihl-terms.css', 'ask-tab.css', 'weak-db.css', 'trap-drill.css', 'now.css', 'blank-mark.css', 'read-crumb.css', 'art-memo.css', 'card-ref.css', 'rev-read.css', 'print-a4.css', 'games/hr-desk/game/date-cal.css', 'exam-ui.css'])
k = body.index('</style>')
body = body[:k] + css + '\n' + body[k:]
js = ''.join(rd(n) for n in ['lawdata.js', 'rev-tab.js', 'ux-polish.js', 'ux2.js', 'ux3.js', 'plan-gen.js', 'ux4.js', 'ux5.js', 'ux6.js', 'ui7.js', 'kb-ui.js', 'ux8.js', 'search-pro.js', 'op-study.js', 'card-review.js', 'case-bl.js', 'tts.js', 'table-cat.js', 'byeol-drill.js', 'resume.js', 'ihl-terms.js', 'fin-study.js', 'ihl-study.js', 'gen-ctx.js', 'bt-fill.js', 'quiz-tap.js', 'ask-tab.js', 'weak-db.js', 'trap-drill.js', 'rec-io.js', 'cf-sync.js', 'conf.js', 'now-queue.js', 'lab-diag.js', 'exam-ui.js', 'exam-mode.js', 'nav5.js', 'art-memo.js', 'blank-mark.js', 'card-ref.js', 'rev-read.js', 'read-crumb.js', 'print-a4.js', 'games/hr-desk/game/date-cal.js'])
rep('/* 시작 */', js + '\n/* 시작 */')
# ui7 디자인 층: 첫 화면을 그린 뒤 시작 (아이콘·칩·테마 전환)
rep("|| 'today');\n</script>", "|| 'today');\nUI7.start();\n</script>")
# 글꼴: Pretendard 가 있으면 그것, 없으면 같은 계열의 Noto Sans KR. 숫자는 JetBrains Mono
rep('<title>승진고시 마스터</title>', '<title>승진고시 마스터</title>\n<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
    '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&family=Noto+Sans+KR:wght@400..800&display=swap">')

open(P('orgmaster.html'), 'w', encoding='utf8', newline='\n').write(body)
print('body chars', len(body), 'bytes', len(body.encode('utf8')))

# 테스트·Cloudflare 배포용: 외곽 틀(viewport meta + PWA 매니페스트·아이콘·서비스워커)을 붙인 복사본
PWA_HEAD = (
    '<meta name="theme-color" content="#c8102e" media="(prefers-color-scheme: light)">'
    '<meta name="theme-color" content="#1f2125" media="(prefers-color-scheme: dark)">'
    '<meta name="mobile-web-app-capable" content="yes">'
    '<meta name="apple-mobile-web-app-capable" content="yes">'
    '<meta name="apple-mobile-web-app-title" content="승진고시">'
    '<link rel="manifest" href="/manifest.webmanifest" crossorigin="use-credentials">'
    '<link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png">'
    '<link rel="apple-touch-icon" href="/icons/icon-192.png">'
)
PWA_SW = (
    "<script>if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol))"
    "{window.addEventListener('load',()=>{navigator.serviceWorker.register('/sw.js',{scope:'/'}).catch(()=>{});});}</script>"
)
head = s[:i].replace('</head>', PWA_HEAD + '</head>', 1)
assert 'rel="manifest"' in head
wrapped = head + body + '\n' + PWA_SW + '\n</body></html>'
open(P('orgmaster.wrapped.html'), 'w', encoding='utf8', newline='\n').write(wrapped)
# 규정 파일과 같은 폴더 구조로 둔 테스트 사이트 (로컬 서버로 띄워 fetch 까지 점검)
os.makedirs(P('site'), exist_ok=True)
open(P(os.path.join('site', 'index.html')), 'w', encoding='utf8', newline='\n').write(wrapped)
# 통합검색용 경량 퀴즈 인덱스 (공식 기출 past + 선배 스터디 senior 분리)
def _build_quiz_search():
    buckets = {'past': {'g': {}, 'i': []}, 'senior': {'g': {}, 'i': []}}
    for g in D['quizIndex']:
        k = 'past' if g.get('kind') == 'past' else 'senior'
        buckets[k]['g'][g['id']] = g['name']
        qf = P(os.path.join('site', g['file']))
        if not os.path.exists(qf):
            continue
        items = json.load(open(qf, encoding='utf8')).get('items', [])
        for it in items:
            buckets[k]['i'].append([
                it.get('id', ''), it.get('grp', g['id']), it.get('no', ''),
                it.get('kind', ''), it.get('area', ''),
                it.get('q', ''), it.get('a', ''), it.get('ex', '')
            ])
    for k, payload in buckets.items():
        outp = P(os.path.join('site', 'data', f'quiz-{k}-search.json'))
        open(outp, 'w', encoding='utf8', newline='\n').write(json.dumps(payload, ensure_ascii=False, separators=(',', ':')))
    print(f"퀴즈 검색 인덱스: 기출 {len(buckets['past']['i'])}건 · 선배 {len(buckets['senior']['i'])}건")
_build_quiz_search()
# 인사결재 데스크 미니게임(games/hr-desk): cases.py 원문 대조 추출 + site/games/hr-desk/ 정적 동기화
if os.path.exists(P(os.path.join('tools', 'export_hr_desk.py'))) and os.path.exists(P(os.path.join('games', 'hr-desk', 'game', 'index.html'))):
    sys.path.insert(0, P('tools'))
    import export_hr_desk
    _gd = export_hr_desk.extract()
    _nc, _nd, _nl = export_hr_desk.write_outputs(_gd, sync_site=True)
    print(f'인사결재 데스크 동기화: 사례 {_nc}건 · 기안서 {_nd}건 · 조문 {_nl}종 → site/games/hr-desk/')
