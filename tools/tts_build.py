"""규정 듣기 음원 생성: 원문(장·의미 묶음 단위)·Q&A(대본 단위) MP3 와 목차를 만든다.

  python -X utf8 tools/tts_build.py            # 생성 (조각은 캐시, 글이 바뀐 조각만 새로 받음)
  python -X utf8 tools/tts_build.py --dry      # 읽을 글만 audio/.cache/대본.txt 로 뽑고 끝

출력: site/data/tts/<id>/NN.mp3, site/data/tts/<id>.json → 앱에는 build_artifact.py 가 D.tts 로 넣는다.
조각을 MP3 프레임 그대로 이어 붙인다(재인코딩 없음). 24kHz 48kbps 모노, 프레임 144바이트 = 24ms.
규정 원문은 site/data/laws/, Q&A 는 audio/<규정>/NN_*.md 가 기준이다. 별표(표)는 읽지 않는다.
기존 JSON 에 등록된 kind='podcast' 트랙(실제 MP3 존재 시)은 재빌드 후에도 보존된다.
"""
import asyncio, hashlib, html, json, os, re, sys

import edge_tts

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(ROOT, *a)
LAWS = [
    {'law': '보수운영규정', 'id': 'compensation', 'dir': '보수운영규정'},
    {'law': '인사관리시행규칙', 'id': 'personnel', 'dir': '인사관리시행규칙'},
    {'law': '여비규정', 'id': 'travel', 'dir': '여비규정'},
    {'law': '재무규정', 'id': 'finance', 'dir': '재무규정'},
    {'law': '감사운영규정', 'id': 'audit', 'dir': '감사운영규정'},
]
# 긴 장을 4~6분 의미 묶음으로 분할 (None 은 해당 장의 나머지 모든 조문)
CHAPTER_SPLITS = {
    'compensation': {
        '제3장 수당': [
            ('제3장 수당 ① 상여수당', {'11의2', '12', '13'}),
            ('제3장 수당 ② 가족·특수·전산수당', {'15', '17', '18', '20', '21', '22', '23', '24'}),
            ('제3장 수당 ③ 연가보상·직책·처우·기타', None),
        ],
        '제5장 보수지급 등': [
            ('제5장 보수지급 등 ① 지급·계산·감액', {'39', '40', '41', '42', '43', '43의2', '44', '45', '46'}),
            ('제5장 보수지급 등 ② 휴직·퇴직금·재해보상', None),
        ],
    },
    'personnel': {
        '제3장 직원임용': [
            ('제3장 직원임용 ① 채용·시험·임명', {'5', '5의2', '6', '7', '8', '9', '11', '12', '13', '14', '15', '16'}),
            ('제3장 직원임용 ② 전보·임명장·사원증', {'17', '19', '20', '22', '23'}),
            ('제3장 직원임용 ③ 징계양정·집행', {'24', '24의2', '24의3', '24의4', '25'}),
            ('제3장 직원임용 ④ 말소·입후보·정년·공로연수', None),
        ],
    },
    'finance': {
        '제2장 예산': [
            ('제2장 예산 ① 편성·구분·계속비·예비비', {'11', '12', '13', '14', '15', '16'}),
            ('제2장 예산 ② 적립금·준비금·기부금', {'17', '17의2', '17의3', '17의4', '17의5', '17의6', '18', '18의2'}),
            ('제2장 예산 ③ 이월·추경·전용·예산불성립', None),
        ],
    },
    'audit': {
        '제1장 총칙': [
            ('제1장 총칙 ① 정의·대상·목적과 직무', {'1', '2', '3', '4', '5'}),
            ('제1장 총칙 ② 종류·주기·방법·독립성·지원', None),
        ],
    },
}
V_A, V_Q = 'ko-KR-SunHiNeural', 'ko-KR-InJoonNeural'
FRAME, SEC = 144, 0.024
CACHE = P('audio', '.cache')
CIRC = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳'


SINO = '영일이삼사오육칠팔구'


def sino(n):
    """정수 → 한자어 수 글자. TTS 가 '제5호'를 '제어호'로 읽어서(사용자 지적) 서수 숫자는 글자로 준다."""
    n, out = int(n), ''
    for v, u in ((1000, '천'), (100, '백'), (10, '십')):
        q, n = divmod(n, v)
        if q: out += ('' if q == 1 else SINO[q]) + u
    return (out + (SINO[n] if n else '')) or '영'


def ordinals(s):
    """제N조·항·호·장·절·관·목(+의N), 별표 제N호의N 의 숫자를 한글로."""
    def f(m):
        return '제' + sino(m[1]) + m[2] + ('의' + sino(m[3]) if m[3] else '')
    s = re.sub(r'제\s*(\d+)\s*(조|항|호|장|절|관|목|차)(?:의\s*(\d+))?', f, s)
    # '별표 제1호의2, 3' 처럼 이어지는 번호
    return re.sub(r'(제[가-힣]+(?:조|항|호)(?:의[가-힣]+)?), (\d+)(?=[와과 ])', lambda m: m[1] + ', ' + sino(m[2]), s)


def spoken(s):
    """눈으로 읽는 표기를 귀로 듣는 표기로. 내용 낱말은 바꾸지 않는다."""
    s = re.sub(r'[<＜〈]\s*(개정|신설|삭제|전문개정|본조신설)[^>＞〉]*[>＞〉]', '', s)
    s = re.sub(r'\[\s*(개정|신설|삭제|전문개정|전부개정|일부개정|본조신설|본조개정|제목개정)[^\]]*\]', '', s)
    # '[묶음 ①]' 같은 분류 표기 정리
    s = re.sub(r'\[([^\]]+)\]', lambda m: m[1] + ', ', s)
    for i, ch in enumerate(CIRC, 1):
        if f'묶음 {ch}' in s:
            s = s.replace(f'묶음 {ch}', f'묶음 {sino(i)}')
    s = re.sub(r'(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\.?', r'\1년 \2월 \3일', s)
    s = re.sub(r'(\d+)\s*/\s*(\d+)', lambda m: f'{m[2]}분의 {m[1]}', s)
    # 인사관리시행규칙 Q&A 슬래시 구분('파면 / 파면-해임')은 칸 경계가 들리도록 마침표로, 한글-한글 하이픈은 쉼표로 정리
    s = re.sub(r'\s+/\s+', '. ', s)
    s = re.sub(r'([가-힣])-([가-힣])', r'\1, \2', s)
    s = s.replace('%', '퍼센트').replace('~', ' 부터 ').replace('∼', ' 부터 ').replace('･', ', ').replace('·', ', ').replace('‧', ', ')
    s = re.sub(r'[「」『』“”"‘’\'*]', '', s)
    s = ordinals(s)
    s = re.sub(r',\s*,+', ', ', s)
    return re.sub(r'[ \t]+', ' ', s).strip()


def line(s):
    """조문 한 줄: 머리 표지를 말로 바꾼다."""
    s = s.strip()
    if not s: return ''
    if s[0] in CIRC: s = f'제{CIRC.index(s[0]) + 1}항. ' + s[1:]
    else:
        s = re.sub(r'^(\d+)\.\s*', r'제\1호. ', s)
        s = re.sub(r'^([가나다라마바사아자차카타파하])\.\s*', r'\1목. ', s)
    s = spoken(s)
    return s if s[-1:] in '.:?!' else s + '.'


def art_lines(a):
    h = re.sub(r'<span class="amend">.*?</span>', '', a['html'], flags=re.S)
    h = re.sub(r'</div>|<br\s*/?>', '\n', h)
    t = html.unescape(re.sub(r'<[^>]+>', '', h))
    # 삭제된 항·호·목은 읽지 않는다 (사용자 지시)
    gone = lambda x: re.fullmatch(r'(제[가-힣]+(항|호)\. |[가-힣]목\. )?삭제\.?', x)
    return [x for x in (line(l) for l in re.split(r'[\r\n]+', t)) if x and not gone(x)]


def art_no(no):
    m = re.fullmatch(r'(\d+)(?:의(\d+))?', str(no))
    if not m:
        return str(no)
    return f'제{m[1]}조의 {m[2]}' if m[2] else f'제{m[1]}조'


def law_tracks(law):
    d = json.load(open(P('site', 'data', 'laws', law['id'] + '.json'), encoding='utf8'))
    splits = CHAPTER_SPLITS.get(law['id'], {})
    # 장 단위로 유효 조문 수집
    chapters = []
    cur_ch = None
    for a in d['articles']:
        if a['type'] == 'h' and a.get('lv') == 1:
            if a['text'].startswith('부칙'):
                cur_ch = None
                continue
            cur_ch = {'title': a['text'], 'arts': []}
            chapters.append(cur_ch)
        elif a['type'] == 'a' and cur_ch is not None:
            ls = art_lines(a)
            if not ls or re.fullmatch(r'(삭제\.?\s*)+', ' '.join(ls)): continue
            cur_ch['arts'].append((a, ls))

    tracks = []
    for ch in chapters:
        if not ch['arts']: continue
        title = ch['title']
        if title in splits:
            rules = splits[title]
            assigned = set()
            groups = []
            for label, nos in rules:
                if nos is None:
                    picked = [(a, ls) for a, ls in ch['arts'] if str(a['no']) not in assigned]
                else:
                    picked = [(a, ls) for a, ls in ch['arts'] if str(a['no']) in nos]
                for a, _ in picked:
                    assigned.add(str(a['no']))
                if picked:
                    groups.append((label, picked))
            all_nos = {str(a['no']) for a, _ in ch['arts']}
            assert assigned == all_nos, f"분할 누락({law['id']} {title}): {all_nos - assigned}"
        else:
            groups = [(title, ch['arts'])]

        for gtitle, picked in groups:
            tr = {'kind': 'law', 'title': gtitle, 'segs': [(V_A, spoken(gtitle) + '.', 0.8, None)]}
            for a, ls in picked:
                head = f"{spoken(art_no(a['no']))}, {spoken(a.get('title') or '')}.".replace(', .', '.')
                head = re.sub(r'\.\.+', '.', head)
                tr['segs'].append((V_A, head, 0.5, {'no': str(a['no']), 'label': f"{art_no(a['no']).replace('의 ', '의')} {a.get('title') or ''}".strip()}))
                tr['segs'].append((V_A, ' '.join(ls), 1.2, None))
            tracks.append(tr)
    return tracks


def qa_tracks(law):
    tracks, base = [], P('audio', law['dir'])
    for f in sorted(os.listdir(base)):
        m = re.fullmatch(r'0*([1-9]\d*)_(.+)\.md', f)
        if not m: continue
        t = {'kind': 'qa', 'title': m[2].replace('_', ' '), 'segs': []}
        q, a, no = None, [], None

        def flush():
            nonlocal q, a
            if q is None: return
            t['segs'].append((V_Q, q, 3.0, {'no': no, 'label': f'Q{no} {q}'}))
            t['segs'].append((V_A, ' '.join(a), 1.5, None))
            q, a = None, []
        for l in open(os.path.join(base, f), encoding='utf8').read().split('\n'):
            l = l.strip()
            mq = re.match(r'Q(\d+)\.\s*(.+)', l)
            if mq: flush(); no, q = mq[1], spoken(mq[2]); continue
            if q is None or not l or l.startswith(('⏸', '#', '>', '근거', '---')): continue
            l = re.sub(r'^A\.\s*', '', l)
            l = re.sub(r'\*\*', '', l)
            x = line(l)
            if x: a.append(re.sub(r'^제[가-힣]+호\. ', '', x))
        flush()
        if not t['segs']: sys.exit(f'대본 형식 확인 필요: {f}')
        tracks.append(t)
    return tracks


async def fetch(voice, text, path):
    for i in range(6):
        try:
            buf = bytearray()
            async for c in edge_tts.Communicate(text, voice).stream():
                if c['type'] == 'audio': buf += c['data']
            if not buf: raise RuntimeError('빈 음성')
            open(path, 'wb').write(buf)
            await asyncio.sleep(0.25)
            return
        except Exception as e:
            wait = min(20, 2 * (i + 1))
            print('재시도', i + 1, wait, 's', e); await asyncio.sleep(wait)
    sys.exit('음성 생성 실패: ' + text[:40])


def frames(b):
    """MP3 프레임만 남긴다(ID3 등 제외). 고정 비트레이트라 144바이트씩 끊긴다."""
    i = 0
    while b[i:i + 2] != b'\xff\xf3': i += 1
    b = b[i:]; n = len(b) // FRAME; b = b[:n * FRAME]
    if any(b[j:j + 2] != b'\xff\xf3' for j in range(0, len(b), FRAME)): sys.exit('MP3 프레임 경계 어긋남')
    return b


def silence(hdr, sec):
    return (hdr + bytes(FRAME - 4)) * round(sec / SEC)


def add_mark_ends(marks, total_sec):
    for i, m in enumerate(marks):
        m['end'] = marks[i + 1]['t'] if i + 1 < len(marks) else round(total_sec, 2)
    return marks


def load_existing_podcasts(man_path):
    if not os.path.exists(man_path):
        return []
    try:
        old = json.load(open(man_path, encoding='utf8'))
    except Exception:
        return []
    out = []
    for t in old.get('tracks', []):
        if t.get('kind') == 'podcast' and os.path.exists(P('site', t['file'])):
            out.append(t)
    return out


async def build(dry, only=None):
    os.makedirs(CACHE, exist_ok=True)
    script = []
    if only is None:
        targets = LAWS
    else:
        only_set = {x.strip() for x in only.split(',') if x.strip()}
        targets = [l for l in LAWS if l['id'] in only_set]
        if not targets:
            sys.exit(f'알 수 없는 규정 id: {only}')
    for law in targets:
        tracks = law_tracks(law) + qa_tracks(law)
        print(f"=== {law['law']} ({len(tracks)}트랙) ===")
        for n, t in enumerate(tracks, 1):
            marks_cnt = sum(1 for _, _, _, mk in t['segs'] if mk)
            print(f"  {n:02d} [{t['kind']}] {t['title']} ({marks_cnt}표지)")
            script += [f"### {law['law']} | {t['title']}"] + [f"[{v[9:11]}] {x}" for v, x, _, _ in t['segs']]
        if dry: continue
        sem = asyncio.Semaphore(2); jobs = []
        cp = lambda v, x: os.path.join(CACHE, hashlib.sha1(f'{v}|{x}'.encode()).hexdigest()[:16] + '.mp3')

        async def one(v, x, p):
            async with sem: await fetch(v, x, p)
        seen_paths = set()
        for t in tracks:
            for v, x, _, _ in t['segs']:
                p = cp(v, x)
                if not os.path.exists(p) and p not in seen_paths:
                    seen_paths.add(p)
                    jobs.append(one(v, x, p))
        print('새로 받을 조각', len(jobs)); await asyncio.gather(*jobs)
        out = P('site', 'data', 'tts', law['id']); os.makedirs(out, exist_ok=True)
        man_path = P('site', 'data', 'tts', law['id'] + '.json')
        preserved_podcasts = load_existing_podcasts(man_path)
        man = {'law': law['law'], 'tracks': []}
        new_files = set()
        for n, t in enumerate(tracks, 1):
            data, marks = bytearray(), []
            for v, x, gap, mark in t['segs']:
                fr = frames(open(cp(v, x), 'rb').read())
                if mark: marks.append({'t': round(len(data) / FRAME * SEC, 2), **mark})
                data += fr + silence(fr[:4], gap)
            total_sec = round(len(data) / FRAME * SEC)
            add_mark_ends(marks, len(data) / FRAME * SEC)
            name = f'{n:02d}.mp3'
            new_files.add(name)
            open(os.path.join(out, name), 'wb').write(data)
            man['tracks'].append({'kind': t['kind'], 'title': t['title'], 'file': f"data/tts/{law['id']}/{name}",
                                  'sec': total_sec, 'bytes': len(data), 'marks': marks})
            print(name, t['title'], round(total_sec / 60, 1), '분', round(len(data) / 1e6, 1), 'MB', len(marks), '표지')
        # 구버전 미사용 숫자 MP3 정리 (podcast_*.mp3 는 보존)
        for old_name in os.listdir(out):
            if re.fullmatch(r'\d+\.mp3', old_name) and old_name not in new_files:
                os.remove(os.path.join(out, old_name))
                print('구버전 정리:', old_name)
        man['tracks'].extend(preserved_podcasts)
        if preserved_podcasts:
            print('기존 팟캐스트 보존:', [t['file'] for t in preserved_podcasts])
        json.dump(man, open(man_path, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    open(os.path.join(CACHE, '대본.txt'), 'w', encoding='utf8').write('\n'.join(script))


if __name__ == '__main__':
    args = sys.argv[1:]
    dry = '--dry' in args
    only = None
    if '--only' in args:
        i = args.index('--only')
        if i + 1 >= len(args):
            sys.exit('--only 뒤에 규정 id 를 지정하세요')
        only = args[i + 1]
    asyncio.run(build(dry, only))
