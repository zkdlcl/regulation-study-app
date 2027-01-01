"""대조·숫자 25번 표: 재무규정 예산 5구조·권한 주체·변경 한눈에.

빌드 때 인용 핵심 문구를 kb 원문(kb_lib.articles)과 대조하고, 어긋나면 ValueError 로 빌드를 멈춘다.
"""
import html
import re

LAW = '재무규정'

CHECKS = (
    ('3', '차입금 이외의 세입'),
    ('3', '중앙위원회의 의결을 얻은 금액범위에서 차입금으로 충당'),
    ('5', '중앙위원회의 승인을 거쳐 시행하여야 한다'),
    ('5', '5백만원 이하의 채권'),
    ('5', '대손충당금 범위내에서의 대손금'),
    ('12', '지사상임위원회의 심의를 거쳐 본사에 제출'),
    ('12', '매년도 10월 31일까지 편성'),
    ('12', '매년도 11월 30일까지 운영위원회의 심의와 중앙위원회의 의결을 거쳐 전국대의원 총회의 승인'),
    ('14', '장, 관, 항, 목, 세목'),
    ('14', '예산과목은 회장이 따로 정한다'),
    ('15', '중앙위원회의 결의를 얻은 범위내에서'),
    ('15', '5년 이내로 한다'),
    ('16', '예산액의 100분의 1 이상 100분의 3 이하'),
    ('17의3', '본사 운영위원회의 사전 승인'),
    ('17의3', '구호사업비축적립금과 3억원 미만의 시설개량적립금'),
    ('17의3', '본사의 승인을 받아 우선 사용하고 매년도 결산 시 운영위원회에 보고'),
    ('17의4', '고유목적사업준비금을 설정'),
    ('17의4', '해당 기관장의 승인을 받아 사용할 수 있다'),
    ('17의5', '회장은 기관의 재정상태를 평가하여 기관 상호간에 일정기간 자금을 이용할 수 있다'),
    ('17의6', '적십자회비에 의존하는 이외의 사업'),
    ('17의6', '해당 기관장의 승인을 받아 사용할 수 있다'),
    ('18', '지사운영위원회에 이를 보고 하는 것으로 갈음한다'),
    ('18의2', '관련 사업비 예산을 기관장이 조정 집행하고 결산 시 운영위원회에 보고'),
    ('19', '중앙위원회의 승인을 얻어 다음 연도에 이월'),
    ('19', '지출원인행위를 하지 아니한 그 부대경비'),
    ('19', '사업완성 연도까지 순차로 이월'),
    ('20', '운영위원회의 심의와 중앙위원회의 의결 및 전국대의원총회의 승인'),
    ('20', '추가경정예산의 의결로 본다'),
    ('21', '각 기관간·각 장은 상호 이용할 수 없다'),
    ('21', '중앙위원회의 의결을 얻었을 때에는 이용할 수 있다'),
    ('22', '각 항 및 정책사업의 금액을 본사의 승인을 얻어 전용'),
    ('22', '각 목 및 단위사업의 금액을 전용'),
    ('22', '해당 기관장에게 보고'),
    ('23', '해당 기관장의 승인을 얻어야 한다'),
    ('28', '회장은 수입에 관한 사무를 총괄 감독한다'),
    ('30', '회장은 지출에 관한 사무를 총괄 감독한다'),
    ('34', '현년도 세출예산에서 지출'),
    ('34', '매 항 금액 중 불용으로 된 금액을 초과하지 못한다'),
    ('40', '감독의 직무와 제1항의 규정에 의한 검사의 직무는 겸할 수 없다'),
    ('40', '회장이 정하는 경우'),
    ('51', '해당 기관장의 승인을 얻어야 한다'),
    ('52', '회장은 본사, 지사 및 관하 각 기관의 재무사무'),
    ('58', '중앙위원회의 승인을 얻어 특별기금을 설치'),
    ('58', '기금의 50%를 초과할 수 없고'),
    ('58', '차기 운영위원회에 보고'),
)


def _norm(v):
    return re.sub(r'\s+', '', v)


def _chip(no, label=None):
    lbl = label or f'제{no}조'
    return f'<button type="button" class="kbchip" data-kbart="{LAW}:{html.escape(no, quote=False)}">{html.escape(lbl, quote=False)}</button>'


def section(arts):
    for no, quote in CHECKS:
        a = arts.get(f'{LAW}:{no}')
        if not a or _norm(quote) not in _norm(a['text']):
            raise ValueError(f'재무규정 예산·권한표 원문 불일치: {LAW} 제{no}조 / {quote}')

    tree = (
        '<div class="fb-tree" role="list" aria-label="예산 5단계 구조">'
        '<div class="fb-node is-high" role="listitem">'
        '<div class="fb-n-top"><b>장(章)</b><span class="fb-lv">최상위</span></div>'
        '<div class="fb-n-act"><b>이용(큰 칸 이동)</b><br><small>기관 간·각 장</small></div>'
        '<div class="fb-n-who">원칙 금지 → 예외 [[중앙위원회 의결]]</div>'
        f'<div class="fb-n-ref">{_chip("21")}</div>'
        '</div>'
        '<div class="fb-node" role="listitem">'
        '<div class="fb-n-top"><b>관(款)</b><span class="fb-lv">구분 단계</span></div>'
        '<div class="fb-n-act">별도 이동 규정 없음</div>'
        '<div class="fb-n-who"><small class="mute">제21조 이용은 장만 언급</small></div>'
        f'<div class="fb-n-ref">{_chip("14")}</div>'
        '</div>'
        '<div class="fb-node is-mid" role="listitem">'
        '<div class="fb-n-top"><b>항(項)</b><span class="fb-lv">≒ 정책사업</span></div>'
        '<div class="fb-n-act"><b>전용(돌려쓰기) 상위</b><br><small>+ 과년도지출 한도</small></div>'
        '<div class="fb-n-who">[[본사 승인]]<br><small>매 항 [[불용]]액 한도</small></div>'
        f'<div class="fb-n-ref">{_chip("22", "제22조①")} {_chip("34")}</div>'
        '</div>'
        '<div class="fb-node is-low" role="listitem">'
        '<div class="fb-n-top"><b>목(目)</b><span class="fb-lv">≒ 단위사업</span></div>'
        '<div class="fb-n-act"><b>전용(돌려쓰기) 하위</b></div>'
        '<div class="fb-n-who">[[기관장·소속기관장]] 자체<br><small>소속기관장은 사후 보고</small></div>'
        f'<div class="fb-n-ref">{_chip("22", "제22조②")}</div>'
        '</div>'
        '<div class="fb-node" role="listitem">'
        '<div class="fb-n-top"><b>세목(細目)</b><span class="fb-lv">최하위</span></div>'
        '<div class="fb-n-act">세출: 사업별·성질별</div>'
        '<div class="fb-n-who"><small class="mute">회계별·기관별 구분</small></div>'
        f'<div class="fb-n-ref">{_chip("14")}</div>'
        '</div>'
        '</div>'
        '<p class="fb-foot mute small">※ 이 5단계 예산과목 자체를 정하는 주체 = [[회장]] '
        f'{_chip("14", "제14조③")}</p>'
    )

    terms = (
        '<div class="fb-terms" role="list" aria-label="헷갈리는 용어 4종 쉬운 뜻 대비">'
        '<div class="fb-tcard" role="listitem">'
        '<div class="fb-t-h"><b>이용</b> <span class="fb-han">큰 칸 이동</span>'
        f' {_chip("21")}</div>'
        '<p>일상어 “사용/활용”이 아닙니다. <b>기관 간·각 장 간 큰 칸 밖으로 옮겨 쓰기</b>. 원칙 금지 → 예외 [[중앙위원회 의결]].</p>'
        '</div>'
        '<div class="fb-tcard" role="listitem">'
        '<div class="fb-t-h"><b>자금의 이용</b> <span class="fb-han">자금 융통·활용</span>'
        f' {_chip("17의5")}</div>'
        '<p>제21조 이용(큰 칸 이동)과 다른 말! <b>[[회장]]</b>이 기관 재정상태를 평가해 적립금·보유자금을 기관 상호 간 일정기간 <b>융통·활용</b>.</p>'
        '</div>'
        '<div class="fb-tcard" role="listitem">'
        '<div class="fb-t-h"><b>전용</b> <span class="fb-han">돌려쓰기</span>'
        f' {_chip("22")} {_chip("58")}</div>'
        '<p>같은 장 안에서 돌려 쓰기. 항·정책사업([[본사 승인]]) / 목·단위사업([[기관장·소속기관장]]) / 특별기금([[회장]], [[50%]] 한도).</p>'
        '</div>'
        '<div class="fb-tcard" role="listitem">'
        '<div class="fb-t-h"><b>불용</b> <span class="fb-han">남은 예산</span>'
        f' {_chip("34")}</div>'
        '<p>못 쓰고 남아 마감·소멸된 예산액. 과년도지출은 소속년도 <b>[[매 항]] 불용액</b>을 초과하지 못함.</p>'
        '</div>'
        '</div>'
    )

    rows = (
        ('1단계<br><small>최고</small>', '[[운영위 심의 → 중앙위 의결 → 전국대의원총회 승인]]',
         '• <b>본예산 확정</b><br>• <b>추가경정예산(추경)</b>',
         '확정 [[11월 30일]]까지 <small class="mute">(편성 10월 31일)</small><br>지사 예산안은 [[지사상임위원회]] 심의 거쳐 본사 제출',
         f'{_chip("12", "제12조⑥")} {_chip("20", "제20조①")}'),
        ('2단계', '[[중앙위원회]]<br><small>의결·결의·승인</small>',
         '• <b>예산 이용(큰 칸 이동)</b> (목적외·기관 간·각 장)<br>• <b>세출예산 명시이월</b><br>• <b>계속비</b> 총액·연부액<br>• <b>특별기금 설치</b><br>• 차입금 충당 / 채권 면제·효력변경',
         '계속비 [[5년 이내]]<br><small class="mute">함정: 명시이월·계속비·기금설치를 회장·운영위로 바꿈</small>',
         f'{_chip("21")} {_chip("19", "제19조①")} {_chip("15")} {_chip("58", "제58조①")} {_chip("3")} {_chip("5")}'),
        ('3단계', '[[본사 운영위원회]]<br><small>사전승인·사후보고</small>',
         '• <b>적립금 사용</b> (원칙 사전승인)<br>• <b>결산 시 사후보고</b>: 지정기부금품, 국고보조사업 지원금, 우선사용 적립금<br>• <b>차기 보고</b>: 특별기금 전용',
         '지사 지정기부금품은 [[지사운영위원회]] 보고 <small class="mute">(지사상임위 X)</small><br>지정기부금·국고보조 승인은 추경 의결 간주',
         f'{_chip("17의3")} {_chip("18")} {_chip("18의2")} {_chip("20", "제20조②")} {_chip("58", "제58조②")}'),
        ('4단계', '[[본사 승인]]',
         '• <b>예산 전용(돌려쓰기)</b> — 각 항·정책사업<br>• <b>적립금 우선사용</b> — 구호사업비축적립금 + [[3억원 미만]] 시설개량적립금',
         '우선사용 후 매년도 결산 시 [[운영위원회]] 보고',
         f'{_chip("22", "제22조①")} {_chip("17의3")}'),
        ('5단계<br><small>집행부 탑</small>', '[[회장]]',
         '• <b>예산과목</b> 따로 정함 / <b>편성시기 조정</b> (11.30 내)<br>• <b>특별기금 전용</b> (지정기부금 제외)<br>• <b>기관 간 자금 이용(융통)</b><br>• 수입·지출 총괄 감독 / 재무감사 / 감독·검사 겸직 예외',
         '특별기금 전용 한도 [[50% 이하]] → 차기 [[운영위원회]] 보고',
         f'{_chip("14")} {_chip("12", "제12조⑤")} {_chip("58", "제58조②")} {_chip("17의5")} {_chip("28")} {_chip("30")} {_chip("40")} {_chip("52")}'),
        ('6단계', '[[해당 기관장]]',
         '• <b>예비비 사용</b> (명세서 작성 승인)<br>• <b>고유목적·사업발전준비금</b> (부득이 시 승인)<br>• <b>예산 전용(돌려쓰기)</b> — 각 목·단위사업<br>• <b>지정기부금품·국고보조금</b> 조정 집행<br>• <b>수입대체경비</b> 초과지출 승인<br>• 채권 예외 (판결 5백만원 이하·대손충당금 내)',
         '예비비 계상 [[1~3%]]<br><small class="mute">함정: 국고보조 조정은 기관장 (회장 X)</small>',
         f'{_chip("16")} {_chip("23")} {_chip("17의4")} {_chip("17의6")} {_chip("22", "제22조②")} {_chip("18")} {_chip("18의2")} {_chip("51")} {_chip("5")}'),
        ('7단계', '[[소속기관장]]',
         '• <b>예산 전용(돌려쓰기)</b> — 각 목·단위사업',
         '집행 후 사유·실정 명시해 [[해당 기관장]]에게 보고',
         f'{_chip("22", "제22조②")}'),
        ('별도 승인<br>없음', '<span class="mute">한도 통제</span>',
         '• <b>과년도지출</b><br>• <b>사고이월 / 계속비 이월</b>',
         '과년도지출: 현년도 세출예산, 소속년도 [[매 항]] [[불용]]액 한도<br>사고이월: 연도내 지출원인행위 + 부대경비',
         f'{_chip("34")} {_chip("19", "제19조②③")}'),
    )
    trs = ''.join(
        f'<tr><td class="fb-rank">{rk}</td><td class="fb-who">{who}</td><td>{items}</td><td>{trap}</td><td class="fb-refs">{refs}</td></tr>'
        for rk, who, items, trap, refs in rows
    )

    memo = (
        '<div class="fb-memo" aria-label="초압축 암기 공식 4줄">'
        '<div class="fb-memo-h">초압축 암기 공식 4줄</div>'
        '<ol>'
        '<li><b>3단 콤보(운영위→중앙위→총회)</b>: 본예산 확정([[11.30]]), 추경 딱 두 개</li>'
        '<li><b>중앙위 단골 4형제</b>: 이용(기관·장) · 명시이월 · 계속비([[5년]]) · 특별기금 설치 <small class="mute">(+ 차입금·채권면제)</small></li>'
        '<li><b>본사 승인 딱 2개</b>: 항·정책사업 전용, 구호비축·[[3억 미만]] 시설개량적립금 우선사용</li>'
        '<li><b>기관장 자체 4형제</b>: 목·단위사업 전용 · 예비비([[1~3%]]) · 준비금(부득이 시) · 지정기부금/국고보조 집행</li>'
        '</ol>'
        '</div>'
    )

    return (
        '<h3>25. 재무규정 예산 5구조·권한 주체·변경 한눈에</h3>\n'
        '<div class="fb">\n'
        '<p class="mute small">재무규정에서 최고 결정선은 회장이 아니라 의결기구(전국대의원총회 → 중앙위원회 → 운영위원회)입니다. 조문 칩을 누르면 원문이 열립니다.</p>\n'
        '<h4 class="fb-h">① 예산 5단계 구조 &amp; 이동 규칙</h4>\n'
        + tree + '\n'
        '<h4 class="fb-h">② 헷갈리는 용어 4종 쉬운 뜻 대비</h4>\n'
        + terms + '\n'
        '<h4 class="fb-h">③ 권한 등급별 총정리</h4>\n'
        '<div class="tw blankable"><table class="fb-tbl">\n'
        '<tr><th>등급</th><th>주체</th><th>담당 항목 (원문 기준)</th><th>핵심 숫자·함정</th><th>조문</th></tr>\n'
        + trs + '\n</table></div>\n'
        '<h4 class="fb-h">④ 암기 공식</h4>\n'
        + memo + '\n</div>\n'
    )
