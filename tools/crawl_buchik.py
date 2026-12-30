"""law.redcross.or.kr 에서 시험범위 8개 규정의 주요 부칙(특례·경과조치·소급적용·적용례)을 선별 크롤링하여 kb/buchik.json 에 저장한다.
단순 시행일·사문화된 구규정·단순 반복 임단협 기본급 소급·장황한 타규정 개정은 제외한다.
실행: python -X utf8 tools/crawl_buchik.py
"""
import datetime
import html as H
import http.cookiejar
import json
import os
import re
import urllib.request

SP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(SP, 'kb', 'buchik.json')
BOOK = 'b52a03fbe60bd985'
BASE = 'https://law.redcross.or.kr'

TARGETS = [
    ('조직법', '대한적십자사 조직법('),
    ('정관', '대한적십자사 정관('),
    ('운영규정', '대한적십자사 직원 운영규정('),
    ('인사관리시행규칙', '대한적십자사 인사관리 시행규칙('),
    ('보수운영규정', '대한적십자사 직원 보수 운영규정('),
    ('재무규정', '대한적십자사 재무 운영규정('),
    ('여비규정', '대한적십자사 여비 운영규정('),
    ('감사운영규정', '대한적십자사 감사 운영규정('),
]

# 규정별 화이트리스트: {날짜키('YYYY.M.D'): 제목}
WHITELIST = {
    '조직법': {
        '2015.12.29': '금치산자 등 경과조치',
        '2025.10.1': '정부조직법 개정 (2026.1.2 시행)',
    },
    '정관': {
        '2016.4.11': '금치산자 등 경과조치',
        '2019.4.1': '재임 중 지사회장 적용례',
    },
    '운영규정': {
        '2015.4.1': '금치산·한정치산 경과규정',
        '2020.1.1': '배우자출산휴가 소급·육아휴직 적용례',
        '2021.4.1': '육아휴직 적용례',
        '2022.1.1': '승진소요 최저연수 시행특례·육아휴직',
        '2022.4.1': '징계감경 제한사유 적용례',
        '2023.1.1': '강등·정직 감액·징계감경·교육직종 경과조치',
        '2023.4.1': '직위해제 산입·무효취소 말소 적용례',
        '2024.1.1': '휴직기간 경과규정',
        '2025.1.1': '당연퇴직 적용례·징계시효 경과조치',
        '2025.4.1': '휴가·휴직 개정규정 소급적용',
        '2026.1.1': '징계부가금 적용례',
    },
    '인사관리시행규칙': {
        '2019.4.1': '직장 내 괴롭힘 시행·적용례',
        '2019.10.1': '음주운전 횟수 산정 경과규정',
        '2022.4.1': '징계감경 제한·징계기준 경과조치',
        '2026.1.1': '징계 감경기준 적용례',
    },
    '보수운영규정': {
        '2010.9.1': '보건수당 지급 경과조치',
        '2011.12.1': '전산업무수당 학력기준 경과규정',
        '2018.1.1': '생리휴가 무급화·연월차보전·학위 경과조치',
        '2018.4.1': '연가발생·보상 적용례',
        '2019.1.1': '교통보조비·퇴직금 평균임금·실적평가급',
        '2022.1.1': '임금피크제 근로시간단축 적용례',
        '2022.4.1': '직위해제 감액지급 적용례',
        '2023.4.1': '직위해제·징계 취소 보수지급 적용례',
        '2025.1.1': '취사원 업무수당 소급적용',
        '2025.4.1': '제37조 소급적용',
        '2026.1.1': '통상임금 소급·초임급 상한 특례',
    },
    '재무규정': {
        '2017.4.1': '구호사업비축적립금 경과규정',
    },
    '여비규정': {
        '2018.7.1': '실비지급제 적용례·근무지 특례',
    },
    '감사운영규정': {},
}

STOP_RX = re.compile(r'^(?:\[?별표|\[?인사서식|표\s*\d+-\d+\s*\[?별표|별지\s*제?\d|<별표|그림\s*\d+-\d+)')
BOUNDARY_RX = re.compile(r'^(?:부\s*칙|제\d+조(?:의\d+)?\s*\(|[①-⑳]|\d+\.(?=\s|[가-힣<「])|[가-힣]\.(?=\s)|<\d+>)')
TRIVIAL_KW_RX = re.compile(
    r'다만|단,|소급|특례|경과|적용례|준용|종전|폐지|다른\s*규정|다른\s*법률|개정한다|'
    r'제2조|②|2\.|부터는|에\s*불구하고|예외|효력|유효|산입|인정|간주'
)


def make_opener():
    cj = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
    op.addheaders = [
        ('User-Agent', 'Mozilla/5.0'),
        ('Referer', f'{BASE}/law'),
        ('X-Requested-With', 'XMLHttpRequest'),
    ]
    op.open(f'{BASE}/law', timeout=20).read()
    return op


def get_json(op, path):
    r = op.open(f'{BASE}{path}', timeout=20)
    raw = r.read().decode('utf8', errors='replace')
    if not raw.strip():
        raise RuntimeError(f'빈 응답: {path} (status={r.status})')
    return json.loads(raw)


def strip_html(s):
    s = re.sub(r'<br\s*/?>', '\n', s)
    s = re.sub(r'<[^>]+>', '', s)
    return H.unescape(s).strip()


def normalize_lines(raw_text):
    """<pre> 하드 줄바꿈을 조·항·호 경계만 유지하고 자연스럽게 이어 붙인다."""
    lines = [re.sub(r'[ \t]+', ' ', ln).strip() for ln in raw_text.splitlines()]
    lines = [ln for ln in lines if ln]
    merged = []
    for ln in lines:
        if not merged or BOUNDARY_RX.match(ln):
            merged.append(ln)
            continue
        prev = merged[-1]
        # 부칙 헤더 줄 다음은 새 줄로 분리
        if re.match(r'^부\s*칙(\s*<[^>]*>|\s*\([^)]*\)|\s*\[[^\]]*\])?$', prev):
            merged.append(ln)
            continue
        # 숫자가 줄 경계에서 쪼개진 경우(예: '20\n26년에는') 공백 없이 붙인다
        if re.search(r'\d$', prev) and re.match(r'^\d', ln):
            merged[-1] = prev + ln
        # '제\n1조' 또는 조사/어미로 시작하는 명백한 단어 절단은 공백 없이 붙이는 경우를 최소화(원문 보존)
        elif re.search(r'제$', prev) and re.match(r'^\d+(?:조|항|호)', ln):
            merged[-1] = prev + ln
        else:
            merged[-1] = prev + ' ' + ln
    return '\n'.join(merged)


def strip_header(norm_text):
    """맨 앞 단독 '부칙' 헤더 줄만 제거(법률번호·개정일 포함된 부칙 헤더는 유지)."""
    lines = norm_text.splitlines()
    if lines and re.fullmatch(r'부\s*칙', lines[0].strip()):
        lines = lines[1:]
    return '\n'.join(lines).strip()


def extract_date_key(law, norm_text):
    """부칙에서 기준 날짜 키('YYYY.M.D')를 뽑는다."""
    first = norm_text.splitlines()[0] if norm_text else ''
    # 조직법 등 헤더: 부칙 <법률 제21065호, 2025.10. 1.>
    m = re.search(r'(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\.?', first)
    if m:
        return f'{int(m.group(1))}.{int(m.group(2))}.{int(m.group(3))}'
    # 일반 사규 본문: '2026년 1월 1일' / '2010년도 9월 1일'
    m = re.search(r'(\d{4})\s*년도?\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일', norm_text)
    if m:
        return f'{int(m.group(1))}.{int(m.group(2))}.{int(m.group(3))}'
    return None


def date_tuple(key):
    if not key:
        return (0, 0, 0)
    parts = key.split('.')
    return (int(parts[0]), int(parts[1]), int(parts[2]))


def is_trivial(norm_text):
    lines = [ln.strip() for ln in norm_text.splitlines() if ln.strip()]
    body_lines = [ln for ln in lines if not re.match(r'^부\s*칙(\s*<[^>]*>|\s*\([^)]*\)|\s*\[[^\]]*\])?$', ln)]
    joined = ' '.join(body_lines)
    return (
        len(body_lines) <= 2
        and bool(re.search(r'시행한다\.?$', joined))
        and not TRIVIAL_KW_RX.search(joined)
    )


def trim_block(law, dkey, text):
    """규정별 특수 트림: 장황한 타규정/타법령 개정 부분을 덜어내고 핵심 조항만 남긴다."""
    if law == '보수운영규정' and dkey == '2010.9.1':
        # ①~③항만 수록 (④항 타 운영규정 개정 제외)
        out = []
        for ln in text.splitlines():
            if re.match(r'^④\s*\(다른\s*운영규정', ln):
                break
            out.append(ln)
        return '\n'.join(out).strip()
    if law == '조직법' and dkey == '2025.10.1':
        # 제1조 본문 및 1호·제7조 <305> 대한적십자사 조직법 개정만 수록
        lines = text.splitlines()
        out = []
        keep = True
        for ln in lines:
            if re.match(r'^2\.\s*생략', ln) or re.match(r'^제2조\s*부터', ln):
                keep = False
                continue
            if re.match(r'^제7조\s*\(다른\s*법률의\s*개정\)', ln):
                out.append(ln)
                keep = False
                continue
            if re.match(r'^<305>', ln):
                out.append(ln)
                keep = True
                continue
            if re.match(r'^<306>', ln) or re.match(r'^제8조\s*생략', ln):
                keep = False
                continue
            if keep:
                out.append(ln)
        return '\n'.join(out).strip()
    return text


def clean_internal_breaks(text):
    """규칙적 조항 표기 정리 및 연속된 공백 정리 (원문 낱말·숫자 변경 금지)."""
    lines = []
    for ln in text.splitlines():
        ln = re.sub(r'[ \t]+', ' ', ln).strip()
        if ln:
            lines.append(ln)
    return '\n'.join(lines)


def main():
    op = make_opener()
    ch_data = get_json(op, f'/r/viewer/chapters/{BOOK}')
    all_chs = [(c['id'], strip_html(c.get('name', ''))) for p in ch_data for c in p.get('chapters', [])]

    result = {
        'source': f'{BASE}/',
        'fetched': datetime.date.today().isoformat(),
        'laws': {},
    }

    total = 0
    for law, prefix in TARGETS:
        found = next(((cid, nm) for cid, nm in all_chs if prefix in nm and '시행령' not in nm), None)
        if not found:
            raise RuntimeError(f'규정을 찾지 못함: {law} ({prefix})')
        cid, title = found
        els = get_json(op, f'/r/viewer/content/{BOOK}/{cid}').get('elements', [])

        in_b, blocks, cur = False, [], []
        for el in els:
            txt = strip_html(el.get('html', ''))
            if not txt:
                continue
            if STOP_RX.match(txt):
                if in_b and cur:
                    blocks.append('\n'.join(cur))
                    cur = []
                in_b = False
                continue
            if re.match(r'^부\s*칙(\s|$|<|\(|\[)', txt):
                if cur:
                    blocks.append('\n'.join(cur))
                cur = [txt]
                in_b = True
            elif in_b:
                cur.append(txt)
        if cur:
            blocks.append('\n'.join(cur))

        wl = WHITELIST[law]
        items = []
        seen_no = set()
        for raw in blocks:
            norm = normalize_lines(raw)
            dkey = extract_date_key(law, norm)
            if not dkey:
                continue
            is_future = date_tuple(dkey) >= (2026, 5, 1) and not is_trivial(norm)
            if dkey not in wl and not is_future:
                continue
            body = strip_header(norm)
            body = trim_block(law, dkey, body)
            body = clean_internal_breaks(body)
            no = f'부칙({dkey})'
            if no in seen_no:
                k = 2
                while f'{no}#{k}' in seen_no:
                    k += 1
                no = f'{no}#{k}'
            seen_no.add(no)
            item_title = wl.get(dkey, '시행·경과조치')
            items.append({'no': no, 'date': dkey, 'title': item_title, 'text': body})

        # 화이트리스트 누락 확인
        got_dates = {it['date'] for it in items}
        missing = sorted(set(wl.keys()) - got_dates, key=date_tuple)
        if missing:
            raise RuntimeError(f'{law}: 화이트리스트 부칙을 사이트에서 찾지 못함: {missing}')

        result['laws'][law] = items
        total += len(items)
        print(f'{law}: 전체 블록 {len(blocks)}개 → 선별 {len(items)}건 ({title})')

    with open(OUT, 'w', encoding='utf8', newline='\n') as fp:
        json.dump(result, fp, ensure_ascii=False, indent=2)
    print(f'\n저장 완료: {OUT} (총 {total}건)')

    # 핵심 항목 샘플 출력
    print('\n=== 핵심 부칙 원문 확인 ===')
    for law, no in [
        ('조직법', '부칙(2025.10.1)'),
        ('보수운영규정', '부칙(2026.1.1)'),
        ('여비규정', '부칙(2018.7.1)'),
        ('인사관리시행규칙', '부칙(2019.10.1)'),
    ]:
        it = next(x for x in result['laws'][law] if x['no'] == no)
        print(f'\n[{law} {it["no"]} — {it["title"]}]')
        print(it['text'])


if __name__ == '__main__':
    main()
