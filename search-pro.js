/* ═════════ 통합검색 엔진 & 학습 허브 (search-pro.js) ═════════
   - 전체 자산 통합: 조문·별표·암기팁 + 공식 기출(past) + 선배 스터디(sen) + 함정훈련/오답메모 + 복습카드 + 대조표·개정·인도법 용어/이해층
   - 풀 지능형 파서: 조문/약칭/초성 직접 파싱(조직법 23조, 조직법23조, ㅈㅈㅂ23, 운영23-5, 여비 별표1) + 초성 검색 + 숫자·항 정규화 + -제외어/"구문"/OR
   - 학습 허브 UI: 최상단 바로 열기 히어로 카드, 대분류/규정/정렬 칩, 연관 기출/함정/카드 1탭 필터, 최근 검색어, 키보드 이동(↑/↓/Enter)
   ══════════════════════════════════════════════════════════════════ */
(() => {
  /* ── 1. 규정 약칭·초성 매핑 & 한글 초성 유틸 ── */
  const LAW_ALIAS_SEARCH = [
    ['조직법', ['조직법', '대한적십자사조직법', '적십자조직법', '조', 'ㅈㅈㅂ']],
    ['정관', ['정관', '대한적십자사정관', '적십자정관', '정', 'ㅈㄱ']],
    ['운영규정', ['운영규정', '직원운영규정', '운영', '직운', '운', 'ㅇㅇㄱㅈ', 'ㅈㅇㅇㅇㄱㅈ', 'ㅇㅇ', 'ㅈㅇ']],
    ['인사관리시행규칙', ['인사관리시행규칙', '인사시행규칙', '인사규칙', '시행규칙', '인사', 'ㅇㅅㄱㄹㅅㅎㄱㅊ', 'ㅇㅅㄱㄹ', 'ㅇㅅ']],
    ['보수운영규정', ['보수운영규정', '직원보수운영규정', '보수규정', '보수', 'ㅂㅅㅇㅇㄱㅈ', 'ㅂㅅㅇㅇ', 'ㅂㅅ']],
    ['재무규정', ['재무규정', '재무', 'ㅈㅁㄱㅈ', 'ㅈㅁ']],
    ['여비규정', ['여비규정', '여비', 'ㅇㅂㄱㅈ', 'ㅇㅂ']],
    ['감사운영규정', ['감사운영규정', '감사규정', '감사', 'ㄱㅅㅇㅇㄱㅈ', 'ㄱㅅ']],
    ['유관법령', ['유관법령', '유관', 'ㅇㄱㅂㄹ', 'ㅇㄱ']],
    ['국제인도법', ['국제인도법', '인도법', 'ㄱㅈㅇㄷㅂ', 'ㅇㄷㅂ']],
    ['국제적십자규약', ['국제적십자규약', '국제적십자운동규약', '적십자운동규약', '규약', 'ㄱㅇ', 'ㄱㅈㅈㅅㅈㄱㅇ']]
  ];
  const LAW_SHORT_MAP = new Map();
  const LAW_ALIASES_OF = new Map();
  LAW_ALIAS_SEARCH.forEach(([law, list]) => {
    LAW_ALIASES_OF.set(law, list);
    list.forEach(a => LAW_SHORT_MAP.set(a.replace(/\s+/g, '').toLowerCase(), law));
  });
  const LAW_KEYS_SORTED = [...LAW_SHORT_MAP.keys()].sort((a, b) => b.length - a.length);

  const CHO_LIST = ['ㄱ','ㄲ','ㄴ','ㄷ','ㄸ','ㄹ','ㅁ','ㅂ','ㅃ','ㅅ','ㅆ','ㅇ','ㅈ','ㅉ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];
  const toChoseong = str => {
    let out = '';
    for (let i = 0; i < str.length; i++){
      const c = str.charCodeAt(i);
      if (c >= 0xAC00 && c <= 0xD7A3) out += CHO_LIST[Math.floor((c - 0xAC00) / 588)];
      else if (!/\s/.test(str[i])) out += str[i].toLowerCase();
    }
    return out;
  };
  const isChoseongToken = t => /^[ㄱ-ㅎ]{2,}$/.test(t);
  const compactStr = s => String(s || '').replace(/\s+/g, '').toLowerCase();

  /* ── 2. 비동기 퀴즈 검색 인덱스 지연 로드 (past 418 + senior 4,217) ── */
  const QSEARCH = {
    past: { state: 'idle', items: [], names: {}, p: null },
    senior: { state: 'idle', items: [], names: {}, p: null }
  };
  function buildQuizItems(raw, cat){
    const g = raw && raw.g || {};
    const list = raw && raw.i || [];
    const out = [];
    for (let k = 0; k < list.length; k++){
      const [id, grp, no, kind, area, q, a, ex] = list[k];
      const grpName = g[grp] || grp;
      const e = { id, grp, no, kind, area, q, a, ex };
      const kbIt = D.kb && D.kb.items && D.kb.items[id];
      const arts = kbIt ? (kbIt.a || []) : [];
      const traps = kbIt ? (kbIt.t || []) : [];
      out.push({
        k: cat, sc: cat, cat, e, grpName, arts, traps,
        t: grpName + ' ' + no + '번' + (area ? ' · ' + area : ''),
        h: area || '',
        searchHead: grpName + ' ' + no + '번 ' + (area || '') + ' ' + arts.join(' '),
        x: (q || '') + '\n정답 ' + (a || '') + '\n' + plain(ex || '')
      });
    }
    return out;
  }
  function loadQuizSearchBucket(kind){
    const b = QSEARCH[kind];
    if (b.state === 'loaded') return Promise.resolve();
    if (b.p) return b.p;
    b.state = 'loading';
    b.p = fetch(`data/quiz-${kind}-search.json`)
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(j => {
        b.names = j.g || {};
        b.items = buildQuizItems(j, kind === 'past' ? 'exam' : 'senior');
        b.state = 'loaded';
        F.idx = null;
      })
      .catch(() => { b.state = 'error'; })
      .finally(() => { b.p = null; });
    return b.p;
  }
  function ensureQuizSearchLoaded(){
    const needPast = QSEARCH.past.state === 'idle';
    const needSen = QSEARCH.senior.state === 'idle';
    if (!needPast && !needSen) return;
    if (needPast){
      loadQuizSearchBucket('past').then(() => { if ($('#p-find')?.classList.contains('on')) findRun(); });
    }
    if (needSen){
      loadQuizSearchBucket('senior').then(() => { if ($('#p-find')?.classList.contains('on')) findRun(); });
    }
  }

  /* ── 3. 최근 검색어 (localStorage) ── */
  const HIST_KEY = 'om-search-hist';
  const MAX_HIST = 10;
  function getSearchHist(){
    try { const a = JSON.parse(localStorage.getItem(HIST_KEY) || '[]'); return Array.isArray(a) ? a.slice(0, MAX_HIST) : []; } catch (e) { return []; }
  }
  function pushSearchHist(q){
    const s = String(q || '').trim();
    if (s.length < 2) return;
    const prev = getSearchHist().filter(x => x !== s);
    prev.unshift(s);
    try { localStorage.setItem(HIST_KEY, JSON.stringify(prev.slice(0, MAX_HIST))); } catch (e) {}
  }
  function removeSearchHist(q){
    const next = getSearchHist().filter(x => x !== q);
    try { localStorage.setItem(HIST_KEY, JSON.stringify(next)); } catch (e) {}
  }
  function clearSearchHist(){
    try { localStorage.removeItem(HIST_KEY); } catch (e) {}
  }

  /* ── 4. 연관 조문 추출 도우미 ── */
  function extractCardArts(c){
    if (c.art) return [c.art];
    const out = [];
    if (typeof srcArts === 'function'){
      srcArts(c.src).forEach(({ law, no }) => out.push(law + ':' + no));
    }
    return [...new Set(out)];
  }

  function extractTables(){
    if (!D.tableHtml) return [];
    const d = document.createElement('div');
    d.innerHTML = D.tableHtml;
    const out = [];
    d.querySelectorAll('.tsec').forEach(sec => {
      const h = sec.querySelector('h3[id^="table-"]');
      if (!h) return;
      const tid = h.id.replace(/^table-/, '');
      const title = h.textContent.trim();
      const bodyEl = sec.cloneNode(true);
      const hh = bodyEl.querySelector('h3[id^="table-"]'); if (hh) hh.remove();
      const txt = plain(bodyEl.innerHTML);
      out.push({
        k: 'ref', subKind: 'table', sc: 'ref', cat: 'ref',
        tableId: tid,
        t: title,
        h: title,
        searchHead: '대조표 숫자표 ' + title,
        x: txt
      });
    });
    return out;
  }

  function extractRevs(){
    const ch = (D.revBuiltin && D.revBuiltin.changes) || [];
    return ch.map(c => ({
      k: 'ref', subKind: 'rev', sc: 'ref', cat: 'ref',
      rev: c, law: c.law, no: c.no, ref: c.ref,
      arts: c.law && c.no ? [c.law + ':' + c.no] : [],
      t: `[2027 개정] ${c.law} ${nl(c.no)}${c.title ? ' (' + c.title + ')' : ''}`,
      h: c.title || '',
      searchHead: `개정 2027 ${c.law} ${nl(c.no)} ${c.no}조 ${c.title || ''}`,
      x: [c.before || '', c.after || '', c.note || ''].filter(Boolean).join('\n')
    }));
  }

  function extractIhlTerms(){
    const terms = D.ihlTerms || [];
    return terms.map(t => ({
      k: 'ref', subKind: 'ihl-term', sc: 'ref', cat: 'ref',
      term: t, ref: 't|' + t.id,
      t: `[인도법 용어] ${t.name}${t.yr ? ' (' + t.yr + ')' : ''}`,
      h: t.name,
      searchHead: '국제인도법 용어 조약 의정서 ' + t.name + ' ' + (t.al || []).map(a => typeof a === 'string' ? a : a.a).join(' '),
      x: (t.sum || []).join('\n')
    }));
  }

  function extractIhlStudy(){
    const st = D.ihlStudy;
    if (!st) return [];
    const out = [];
    Object.entries(st.arts || {}).forEach(([no, v]) => {
      out.push({
        k: 'ref', subKind: 'ihl-study', sc: 'ref', cat: 'ref',
        law: '국제인도법', no, ref: 'a|국제인도법:' + no,
        arts: ['국제인도법:' + no],
        t: `[인도법 이해] ${no}`,
        h: no,
        searchHead: '국제인도법 이해 쉬운설명 암기팁 ' + no,
        x: [v.easy || '', v.en || '', v.tip || ''].filter(Boolean).join('\n')
      });
    });
    Object.entries(st.pairs || {}).forEach(([pid, p]) => {
      const no = (p.src && p.src[0]) || '';
      out.push({
        k: 'ref', subKind: 'ihl-pair', sc: 'ref', cat: 'ref',
        law: '국제인도법', no, ref: no ? 'a|국제인도법:' + no : '',
        arts: (p.src || []).map(s => '국제인도법:' + s),
        t: `[인도법 비교] ${p.title || pid}`,
        h: p.title || '',
        searchHead: '국제인도법 비교 ' + (p.title || '') + ' ' + (p.src || []).join(' '),
        x: [p.a || '', p.b || ''].filter(Boolean).join('\n')
      });
    });
    return out;
  }

  /* ── 5. 통합 findIndex() 재정의 ── */
  const _baseFindByeols = typeof findByeols === 'function' ? findByeols : () => [];
  findIndex = function(){
    if (F.idx) return F.idx;
    const kbArts = (D.kb && D.kb.arts) || {};
    const kbItems = (D.kb && D.kb.items) || {};

    const arts = D.articles.filter(a => a.type === 'a').map(a => {
      const key = a.law + ':' + a.no;
      const aliases = (LAW_ALIASES_OF.get(a.law) || []).join(' ');
      const noVar = String(a.no || '').replace('의', '-');
      return {
        k: 'law', sc: a.law, cat: 'law', a,
        law: a.law, no: a.no, key,
        kb: kbArts[key] || null,
        t: nl(a.no) + (a.title ? '(' + a.title + ')' : ''),
        h: a.title || '',
        searchHead: `${a.law} ${aliases} ${nl(a.no)} ${a.no}조 ${noVar} ${a.title || ''}`,
        x: plain(stripAmend(a.html))
      };
    });

    const byeols = _baseFindByeols().map(b => {
      const law = b.a.law;
      const aliases = (LAW_ALIASES_OF.get(law) || []).join(' ');
      const bn = (b.ref || '').split(':')[1] || '';
      const bnVar = bn.replace('의', '-').replace(/^서/, '인사서식 ');
      b.cat = 'law';
      b.law = law;
      b.no = b.a.no;
      b.byeolNo = bn;
      b.searchHead = `${law} ${aliases} ${b.t} ${bn} ${bnVar}`;
      return b;
    });

    const localExam = (D.exam || []).map(e => {
      const kbIt = kbItems[e.id];
      return {
        k: 'exam', sc: 'exam', cat: 'exam', e,
        grpName: exLabel(e),
        arts: kbIt ? (kbIt.a || []) : [],
        traps: kbIt ? (kbIt.t || []) : [],
        t: exLabel(e),
        h: e.area || '',
        searchHead: exLabel(e) + ' ' + (e.area || '') + ' ' + (kbIt ? (kbIt.a || []).join(' ') : ''),
        x: (e.q || '') + '\n정답 ' + (e.a || '') + '\n' + plain(e.ex || '')
      };
    });

    const pastExam = QSEARCH.past.items || [];
    const senExam = QSEARCH.senior.items || [];

    const drills = (D.drill || []).map((r, idx) => ({
      k: 'drill', sc: 'drill', cat: 'drill', r, idx,
      arts: r.a ? [r.a] : [],
      t: [r.c || '', r.y ? r.y + '기출' : '', r.k || ''].filter(Boolean).join(' · '),
      h: r.c || '',
      searchHead: `함정 ${r.c || ''} ${r.y || ''} ${r.k || ''} ${r.a || ''}`,
      x: (r.q || '') + '\n' + (r.s || '') + '\n' + (r.t || []).join(' ')
    }));

    const wrongs = (D.wrongNote || []).map(w => ({
      k: 'drill', isWrong: true, sc: 'drill', cat: 'drill', w,
      arts: w.art ? [w.art] : [],
      t: `오답메모 · ${w.art || ''}`,
      h: w.art || '',
      searchHead: `오답메모 함정 ${w.art || ''} ${w.trap || ''}`,
      x: (w.stmt || '') + '\n' + (w.trap || '')
    }));

    const cards = (D.cards || []).map(c => {
      const arts2 = extractCardArts(c);
      return {
        k: 'card', sc: 'card', cat: 'card', c, arts: arts2,
        t: c.q, h: c.q,
        searchHead: (D.topics[c.t] || '') + ' ' + (c.src || '') + ' ' + arts2.join(' '),
        x: (c.a || '') + ' ' + (c.src || '') + ' ' + (c.alt || []).join(' ')
      };
    });

    const refs = [].concat(extractTables(), extractRevs(), extractIhlTerms(), extractIhlStudy());

    F.idx = [].concat(arts, byeols, localExam, pastExam, senExam, drills, wrongs, cards, refs);
    return F.idx;
  };

  /* ── 6. 직접 조문·별표·항 파싱 (조직법 23조, 조직법23조, ㅈㅈㅂ23, 운영23-5, 여비 별표1 등) ── */
  function parseDirectRef(raw){
    let s = String(raw || '').trim();
    if (!s) return null;
    // 인용 부호/단독 연산자 포함 시 직접 조문 파싱은 건너뜀
    if (/["|]|(?:^|\s)OR(?:\s|$)|\s-\S/.test(s)) return null;

    let law = null;
    // 1) 앞쪽 규정명/약칭/초성약칭 매칭
    const low = s.toLowerCase();
    for (const k of LAW_KEYS_SORTED){
      if (low.startsWith(k)){
        const rest = s.slice(k.length);
        if (!rest || /^[\s제\d별서인]/.test(rest)){
          // '정관' 뒤가 일반 단어('정관 변경')면 제외, 숫자/제/별표/서식이면 규정 지정
          if (!rest) return null;
          const restTrim = rest.trim();
          if (/^(?:제?\s*\d|별표|인사서식|서식)/.test(restTrim)){
            law = LAW_SHORT_MAP.get(k);
            s = restTrim;
            break;
          }
        }
      }
    }
    // 공백으로 분리된 첫 토큰 확인 (띄어쓴 경우)
    if (!law){
      const sp = s.match(/^([가-힣ㄱ-ㅎ]{1,12})\s+(.+)$/);
      if (sp){
        const cand = LAW_SHORT_MAP.get(sp[1].toLowerCase());
        if (cand && /^(?:제?\s*\d|별표|인사서식|서식)/.test(sp[2].trim())){
          law = cand;
          s = sp[2].trim();
        }
      }
    }

    // 2) 별표 / 인사서식 패턴
    const bm = s.match(/^(별표|인사서식|서식)\s*(?:제\s*)?(\d+)?(?:\s*호)?(?:\s*(?:의|-)\s*(\d+))?$/);
    if (bm){
      if (!law && bm[1] !== '인사서식' && bm[1] !== '서식' && !bm[2]) return null;
      const pfx = (bm[1] === '인사서식' || bm[1] === '서식') ? '서' : '';
      const num = bm[2] || '1';
      const no = pfx + num + (bm[3] ? '의' + bm[3] : '');
      return { law, kind: 'b', no, sub: '' };
    }

    // 3) 조문 패턴: (제)?N(조)?(의M|-M)?(조)? + 항/호 꼬리
    const am = s.match(/^(?:제\s*)?(\d+)\s*(?:조)?(?:\s*(?:조\s*의|의|-)\s*(\d+)\s*(?:조)?)?(?:\s+(.+)|\s*([①-⑳].*)|(?:제\s*\d+\s*항.*))?$/);
    if (!am) return null;
    // 규정명 없이 숫자만('23') 친 경우는 일반 숫자 검색일 수 있으므로 '조'/'의'/'-' 또는 항 꼬리가 있거나 규정이 명시된 경우만 직접 조문으로 취급
    const hasArtWord = /조|의|-/.test(s.slice(0, am[0].length - (am[3] || am[4] || '').length));
    if (!law && !hasArtWord) return null;
    const no = am[1] + (am[2] ? '의' + am[2] : '');
    let sub = '';
    const tail = (am[3] || am[4] || (am[0].match(/제\s*\d+\s*항.*$/) || [])[0] || '').trim();
    if (tail){
      if (/^(?:제?\s*\d+\s*항|[①-⑳]|제?\s*\d+\s*호|[a-zA-Z]+\)|[가-힣]목)/.test(tail)) sub = tail;
      else return null; // 뒤에 일반 검색어가 붙은 경우(예: '23조 무상대부')는 일반 검색으로 처리
    }
    return { law, kind: 'a', no, sub };
  }

  /* ── 7. 고급 쿼리 파서: "정확구문", -제외어, OR, 초성, 숫자/항 변형 ── */
  const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
  function expandTokenPatterns(tok){
    const pats = [];
    // 기본 띄어쓰기 무시 패턴
    pats.push(new RegExp([...tok].map(rxEsc).join('\\s*'), 'i'));
    // 분수: 2/3 <-> 3분의 2
    const fm = tok.match(/^(\d+)\/(\d+)$/);
    if (fm) pats.push(new RegExp(fm[2] + '\\s*분\\s*의\\s*' + fm[1], 'i'));
    const fm2 = tok.match(/^(\d+)분의(\d+)$/);
    if (fm2) pats.push(new RegExp(fm2[1] + '\\s*/\\s*' + fm2[2], 'i'));
    // 개월 <-> 월
    const gm = tok.match(/^(\d+)개월$/);
    if (gm) pats.push(new RegExp('(?:^|[^0-9])' + gm[1] + '\\s*월(?![일])', 'i'));
    const gm2 = tok.match(/^(\d+)월$/);
    if (gm2) pats.push(new RegExp('(?:^|[^0-9])' + gm2[1] + '\\s*개\\s*월', 'i'));
    // 원숫자 <-> 제N항
    if (tok.length === 1 && CIRCLED.includes(tok)){
      const n = CIRCLED.indexOf(tok) + 1;
      pats.push(new RegExp('제?\\s*' + n + '\\s*항'));
    }
    const hm = tok.match(/^제?(\d+)항$/);
    if (hm){
      const n = +hm[1];
      if (n >= 1 && n <= 20) pats.push(new RegExp(CIRCLED[n - 1]));
    }
    // 23-5 <-> 23조의5
    const dm = tok.match(/^(\d+)-(\d+)$/);
    if (dm) pats.push(new RegExp('제?\\s*' + dm[1] + '\\s*(?:조\\s*)?의\\s*' + dm[2], 'i'));
    return pats;
  }

  function makeMatcher(tok, isPhrase){
    if (isPhrase){
      const rx = new RegExp(rxEsc(tok).replace(/\s+/g, '\\s+'), 'i');
      return {
        raw: tok, isCho: false,
        test: s => rx.test(s),
        exec: s => rx.exec(s),
        hlRx: new RegExp(rxEsc(esc(tok)).replace(/\s+/g, '(?:\\s|&nbsp;)+'), 'gi')
      };
    }
    if (isChoseongToken(tok)){
      const sub = tok;
      return {
        raw: tok, isCho: true, cho: sub,
        test: (_s, choStr) => choStr.includes(sub),
        exec: () => null,
        hlRx: null
      };
    }
    const pats = expandTokenPatterns(tok);
    return {
      raw: tok, isCho: false,
      test: s => pats.some(rx => rx.test(s)),
      exec: s => { for (const rx of pats){ const m = rx.exec(s); if (m) return m; } return null; },
      hlRx: new RegExp([...esc(tok)].map(rxEsc).join('(?:\\s|&nbsp;)*'), 'gi')
    };
  }

  function parseQuery(raw){
    const s = String(raw || '').trim();
    if (!s) return { groups: [], negs: [], hlMatchers: [] };
    // 토큰화: "구문", -단어, OR, |, 일반단어
    const rawToks = [];
    const re = /"([^"]+)"|(\S+)/g;
    let m;
    while ((m = re.exec(s))){
      if (m[1]) rawToks.push({ val: m[1].trim(), phrase: true });
      else rawToks.push({ val: m[2], phrase: false });
    }
    const negs = [];
    const groups = [[]];
    const hlMatchers = [];
    rawToks.forEach(tk => {
      if (!tk.phrase && (tk.val === 'OR' || tk.val === '|')){
        if (groups[groups.length - 1].length) groups.push([]);
        return;
      }
      if (!tk.phrase && tk.val.startsWith('-') && tk.val.length > 1){
        negs.push(makeMatcher(tk.val.slice(1), false));
        return;
      }
      const mt = makeMatcher(tk.val, tk.phrase);
      groups[groups.length - 1].push(mt);
      if (!mt.isCho && mt.hlRx) hlMatchers.push(mt);
    });
    const cleanGroups = groups.filter(g => g.length > 0);
    return { groups: cleanGroups, negs, hlMatchers };
  }

  /* ── 8. 항목 텍스트 정규화/초성 캐시 (art-memo.js 동적 메모 변경 대응) ── */
  function ensureCache(d, needCho){
    if (d._cachedX !== d.x){
      d._cachedX = d.x;
      d._head = d.searchHead || d.t || '';
      d._title = d.t || '';
      d._choHead = null;
      d._choX = null;
    }
    if (needCho && d._choHead === null){
      d._choHead = toChoseong(d._head);
      d._choX = toChoseong(d.x || '');
    }
  }

  /* ── 9. 연관 기출/함정/카드 찾기 ── */
  function relatedCounts(law, no){
    const key = law + ':' + no;
    const all = findIndex();
    let examN = 0, drillN = 0, cardN = 0, seniorN = 0;
    for (let i = 0; i < all.length; i++){
      const d = all[i];
      if (!d.arts || !d.arts.includes(key)) continue;
      if (d.cat === 'exam') examN++;
      else if (d.cat === 'senior') seniorN++;
      else if (d.cat === 'drill') drillN++;
      else if (d.cat === 'card') cardN++;
    }
    return { key, examN, seniorN, drillN, cardN };
  }

  /* ── 10. UI 상태 & DOM 헬퍼 ── */
  F.cat = F.cat || 'all';       // all | law | exam | senior | drill | card | ref | memo
  F.sort = F.sort || 'rel';      // rel | freq | art
  F.artFilter = F.artFilter || null; // { key, cat } | null
  F.mobLawOpen = !!F.mobLawOpen;
  let activeCardIdx = -1;
  let histTimer = 0;
  let lastRawQ = '';

  const CATS = [
    ['all', '전체', '전체'],
    ['law', '📜 조문·별표', '📜 법령'],
    ['exam', '🗂 기출·스터디', '🗂 기출'],
    ['senior', '🧑‍🤝‍🧑 선배문제', '🧑‍🤝‍🧑 선배'],
    ['drill', '⚡ 함정', '⚡ 함정'],
    ['card', '🧠 카드', '🧠 카드'],
    ['ref', '📊 표·개정·용어', '📊 자료'],
    ['memo', '📝 암기팁', '📝 팁']
  ];

  /* 검색 최우선 순위 티어: 직접 조문(0) → 법령 조문(1) → 별표·서식(2) → 개정·대조표·용어(3) → 기출·함정·카드(4) → 선배문제(5) */
  function sourceTier(d, isDirect){
    if (isDirect) return 0;
    if (d.k === 'law') return d.ref ? 2 : 1;
    if (d.k === 'ref') return 3;
    if (d.k === 'senior') return 5;
    return 4;
  }

  function hasMemo(d){
    return d.k === 'law' && /\[암기팁\]/.test(d.x || '');
  }

  function artOrderScore(d){
    const li = LAW_LIST.indexOf(d.law || d.sc);
    const lawRank = li >= 0 ? li : 99;
    const m = String(d.no || '').match(/^(\d+)(?:의(\d+))?/);
    const n1 = m ? +m[1] : 9999;
    const n2 = m && m[2] ? +m[2] : 0;
    return lawRank * 100000 + n1 * 100 + n2;
  }

  function countMatches(str, rx){
    if (!rx || !str) return 0;
    const g = new RegExp(rx.source, rx.flags.includes('g') ? rx.flags : rx.flags + 'g');
    let n = 0;
    while (g.exec(str) && n < 8) n++;
    return n;
  }

  function ensureFindShell(){
    const p = $('#p-find');
    if (!p) return null;
    let shell = $('.f-shell', p);
    if (shell) return shell;
    shell = document.createElement('div');
    shell.className = 'f-shell';
    const side = document.createElement('aside');
    side.className = 'f-side';
    side.setAttribute('aria-label', '검색 필터');
    const main = document.createElement('div');
    main.className = 'f-main';

    let catEl = $('#f-cat', p);
    if (!catEl){ catEl = document.createElement('div'); catEl.id = 'f-cat'; }
    catEl.className = 'cs f-cat';

    const sc = $('#f-sc', p);
    const out = $('#f-out', p);
    let metaEl = $('#f-meta', p);
    if (!metaEl){ metaEl = document.createElement('div'); metaEl.id = 'f-meta'; }
    metaEl.className = 'f-meta';

    const hdCat = document.createElement('div');
    hdCat.className = 'f-side-hd';
    hdCat.textContent = '분류';

    const mobBar = document.createElement('div');
    mobBar.className = 'f-mob-lawbar';
    mobBar.innerHTML = '<button type="button" id="f-law-toggle" class="f-law-toggle" data-flawtoggle="1" aria-expanded="false"></button>';

    const hdLaw = document.createElement('div');
    hdLaw.className = 'f-side-hd f-side-lawhd';
    hdLaw.textContent = '법령·규정별';

    side.append(hdCat, catEl, mobBar, hdLaw);
    if (sc) side.appendChild(sc);
    main.append(metaEl);
    if (out) main.appendChild(out);
    shell.append(side, main);
    p.appendChild(shell);
    return shell;
  }

  function renderChipsAndMeta(counts, lawCounts, totalShown, directHits){
    const shell = ensureFindShell();
    if (!shell) return;
    const qTrim = F.q.trim();
    const isHome = !qTrim && !F.artFilter;
    shell.classList.toggle('is-home', isHome);

    const side = $('.f-side', shell);
    const catEl = $('#f-cat', shell);
    const senLoading = QSEARCH.senior.state === 'loading';
    const pastLoading = QSEARCH.past.state === 'loading';
    if (catEl){
      catEl.innerHTML = CATS.map(([id, longLab, shortLab]) => {
        const n = counts[id] || 0;
        const extra = (id === 'senior' && senLoading) || (id === 'exam' && pastLoading) ? ' …' : '';
        return `<button type="button" data-fcat="${id}" aria-pressed="${F.cat === id}" class="${n === 0 && id !== 'all' ? 'fsc-zero' : ''}"><span class="f-lbl-long">${longLab}</span><span class="f-lbl-short">${shortLab}</span> <span class="f-cnt">(${n}${extra})</span></button>`;
      }).join('');
    }

    const sc = $('#f-sc', shell);
    const mobBar = $('.f-mob-lawbar', shell);
    const hdLaw = $('.f-side-lawhd', shell);
    const showLaw = !isHome && (F.cat === 'all' || F.cat === 'law') && !F.artFilter;
    if (hdLaw) hdLaw.hidden = !showLaw;
    if (mobBar) mobBar.hidden = !showLaw;

    if (sc){
      sc.hidden = !showLaw;
      sc.className = 'cs f-sc-list';
      if (showLaw){
        const allLawN = LAW_LIST.reduce((s, l) => s + (lawCounts[l] || 0), 0);
        const nonZero = LAW_LIST.filter(l => (lawCounts[l] || 0) > 0);
        const zero = LAW_LIST.filter(l => !(lawCounts[l] || 0));
        const ordered = nonZero.concat(zero);
        sc.innerHTML = [['all', '전체', allLawN]].concat(ordered.map(l => [l, l, lawCounts[l] || 0]))
          .map(([k, lab, n]) => `<button type="button" data-fsc="${esc(k)}" aria-pressed="${F.scope === k}" class="${n === 0 && k !== 'all' ? 'fsc-zero' : ''}">${esc(lab)} (${n})</button>`)
          .join('');
        const open = F.mobLawOpen || F.scope !== 'all';
        if (side) side.classList.toggle('mob-law-open', open);
        const tgl = $('#f-law-toggle', shell);
        if (tgl){
          tgl.setAttribute('aria-expanded', open);
          tgl.innerHTML = `<span>📚 규정 필터${F.scope !== 'all' ? `: <b>${esc(F.scope)}</b>` : ` (${nonZero.length}종 매칭)`}</span><span>${open ? '▴ 접기' : '▾ 펼치기'}</span>`;
        }
      } else if (side){
        side.classList.remove('mob-law-open');
      }
    }

    const metaEl = $('#f-meta', shell);
    if (!metaEl) return;
    if (isHome){
      metaEl.hidden = true;
      metaEl.innerHTML = '';
      return;
    }
    metaEl.hidden = false;
    const sorts = [['rel', '원문우선'], ['freq', '기출빈출순'], ['art', '조문순']];
    const afBadge = F.artFilter
      ? `<span class="f-af-chip">🔗 ${esc(F.artFilter.key)} 연관 보기 <button type="button" data-fafclear="1" aria-label="연관 필터 해제">✕</button></span>`
      : '';
    const loadNote = (senLoading || pastLoading) ? '<span class="mute small f-mob-hide"> · 기출·선배 문제 불러오는 중…</span>' : '';
    metaEl.innerHTML = `
      <div class="f-meta-l">${afBadge}<span><b>${totalShown}</b>건${directHits && directHits.length ? ` · 바로 열기 ${directHits.length}건` : ''}</span>${loadNote}</div>
      <div class="cs f-sort">${sorts.map(([id, lab]) => `<button type="button" data-fsort="${id}" aria-pressed="${F.sort === id}">${lab}</button>`).join('')}</div>
    `;
  }

  function renderEmptyHome(out){
    const hist = getSearchHist();
    const examples = ['조직법 23조', '정관 42조', '운영23-5', '여비 별표1', 'ㅅㅁㅇㄱ', '2/3', '징계 -감봉'];
    const tipsOpen = (typeof window !== 'undefined' && window.innerWidth > 640) ? ' open' : '';
    out.innerHTML = `
      <div class="f-home">
        ${hist.length ? `
          <div class="f-home-sec">
            <div class="f-home-h"><b>최근 검색어</b><button type="button" class="b-line sm" data-fhclear="1">전체 삭제</button></div>
            <div class="f-chips">${hist.map(q => `<span class="f-chip-wrap"><button type="button" class="f-qchip" data-fquick="${esc(q)}">${esc(q)}</button><button type="button" class="f-chip-x" data-fhdel="${esc(q)}" aria-label="${esc(q)} 삭제">✕</button></span>`).join('')}</div>
          </div>` : ''}
        <div class="f-home-sec">
          <div class="f-home-h"><b>빠른 검색 예시</b></div>
          <div class="f-chips">${examples.map(q => `<button type="button" class="f-qchip" data-fquick="${esc(q)}">${esc(q)}</button>`).join('')}</div>
        </div>
        <details class="f-tips-det"${tipsOpen}><summary>💡 검색 팁</summary><p class="small mute f-tips">띄어쓰기 무시 · 규정 약칭(<code>ㅈㅈㅂ23</code>, <code>운영23-5</code>, <code>여비 별표1</code>) · 초성(<code>ㅅㅁㅇㄱ</code>) · 숫자 변형(<code>2/3</code>↔<code>3분의 2</code>, <code>①</code>↔<code>1항</code>) · <code>-제외어</code> · <code>"정확 구문"</code> · <code>OR</code></p></details>
      </div>`;
  }

  function renderLawTitle(d, fmt){
    if (!d.ref && d.a && d.a.no){
      const noHtml = `<span class="fr2-no">${fmt(nl(d.a.no))}</span>`;
      const ttHtml = d.a.title ? `<span class="fr2-tt">${fmt(d.a.title)}</span>` : '';
      return ttHtml ? `${noHtml} ${ttHtml}` : noHtml;
    }
    return `<span class="fr2-tt">${fmt(d.t)}</span>`;
  }

  function renderHeroCard(d, direct){
    const law = d.law || (d.a && d.a.law) || '';
    const no = d.byeolNo || (d.a && d.a.no) || d.no || '';
    const isByeol = !!d.ref;
    const ref = d.ref || ('a|' + law + ':' + no);
    const rdCnt = isByeol ? (S.reads[law + ':' + (no.startsWith('서') ? '인사서식' + no.slice(1) : '별표' + no)] || 0) : (S.reads[law + ':' + no] || 0);
    const kbN = d.kb ? d.kb.n : 0;
    const rel = !isByeol ? relatedCounts(law, no) : { key: '', examN: 0, seniorN: 0, drillN: 0, cardN: 0 };
    const sub = direct && direct.sub ? direct.sub : '';
    const preview = d.x.split(/\n+/).slice(0, 4).join('\n');
    const memoBadge = hasMemo(d) ? '<span class="badge f-b-memo f-mob-hide">📝 암기팁</span>' : '';
    const kbBadge = kbN ? `<span class="badge f-b-kb">기출 ${kbN}회</span>` : '';
    const rdBadge = rdCnt ? `<span class="badge f-b-rd f-mob-hide">✓${rdCnt}</span>` : '';
    const subBadge = sub ? `<span class="badge f-b-sub">${esc(sub)}</span>` : '';

    return `<div class="f-hero" data-fcard="1" data-fpeek="${esc(ref)}" data-fsub="${esc(sub)}">
      <div class="f-hero-top">
        <div class="fr2-tags">
          <span class="badge">🎯 바로 열기</span>
          <span class="badge">${esc(law)}</span>
          ${subBadge}${kbBadge}${rdBadge}${memoBadge}
        </div>
        <div class="f-hero-act">
          <button type="button" class="b-red sm" data-fpeekbtn="${esc(ref)}" data-fsub="${esc(sub)}">👁 패널 보기</button>
          <button type="button" class="b-line sm" ${isByeol ? `data-fref="${esc(ref)}"` : `data-fgo="${esc(law + ':' + no)}"`}>↗ 회독 이동</button>
        </div>
      </div>
      <div class="fr2-m fr2-ti f-hero-ti">${renderLawTitle(d, esc)}</div>
      <div class="f-hero-body">${esc(preview)}</div>
      ${!isByeol && (rel.examN || rel.seniorN || rel.drillN || rel.cardN) ? `
        <div class="f-rel-row">
          ${rel.examN ? `<button type="button" class="f-rel" data-frel="${esc(rel.key)}" data-frelcat="exam">🗂 기출 ${rel.examN}</button>` : ''}
          ${rel.seniorN ? `<button type="button" class="f-rel" data-frel="${esc(rel.key)}" data-frelcat="senior">🧑‍🤝‍🧑 선배 ${rel.seniorN}</button>` : ''}
          ${rel.drillN ? `<button type="button" class="f-rel" data-frel="${esc(rel.key)}" data-frelcat="drill">⚡ 함정 ${rel.drillN}</button>` : ''}
          ${rel.cardN ? `<button type="button" class="f-rel" data-frel="${esc(rel.key)}" data-frelcat="card">🧠 카드 ${rel.cardN}</button>` : ''}
        </div>` : ''}
    </div>`;
  }

  function renderResultCard(r, hl){
    const d = r.d;
    if (d.k === 'law'){
      const law = d.a.law, no = d.a.no;
      const ref = d.ref || ('a|' + law + ':' + no);
      const st = Math.max(0, r.first - 45);
      const snip = r.first < 0 ? d.x.slice(0, 150) : (st > 0 ? '…' : '') + d.x.slice(st, st + 170) + (st + 170 < d.x.length ? '…' : '');
      const kbBadge = d.kb ? `<span class="badge f-b-kb">기출 ${d.kb.n}회</span>` : '';
      const rdCnt = !d.ref ? (S.reads[law + ':' + no] || 0) : 0;
      const rdBadge = rdCnt ? `<span class="badge f-b-rd f-mob-hide">✓${rdCnt}</span>` : '';
      const memoBadge = hasMemo(d) ? '<span class="badge f-b-memo f-mob-hide">📝 암기팁</span>' : '';
      const rel = !d.ref ? relatedCounts(law, no) : { key: '', examN: 0, seniorN: 0, drillN: 0, cardN: 0 };
      return `<div class="fr2 fr2-law" data-fcard="1" data-fpeek="${esc(ref)}">
        <div class="fr2-h">
          <div class="fr2-tags">
            <span class="badge">${esc(law)}</span>
            ${kbBadge}${rdBadge}${memoBadge}
          </div>
          <div class="fr2-acts">
            <button type="button" class="b-line sm" data-fpeekbtn="${esc(ref)}">👁 패널</button>
            <button type="button" class="b-red sm" ${d.ref ? `data-fref="${esc(d.ref)}"` : `data-fgo="${esc(law + ':' + no)}"`}>원문 보기</button>
          </div>
        </div>
        <div class="fr2-m fr2-ti">${renderLawTitle(d, hl)}</div>
        <div class="fr2-b">${hl(snip)}</div>
        ${!d.ref && (rel.examN || rel.seniorN || rel.drillN || rel.cardN) ? `
          <div class="f-rel-row">
            ${rel.examN ? `<button type="button" class="f-rel" data-frel="${esc(rel.key)}" data-frelcat="exam">🗂 기출 ${rel.examN}</button>` : ''}
            ${rel.seniorN ? `<button type="button" class="f-rel" data-frel="${esc(rel.key)}" data-frelcat="senior">🧑‍🤝‍🧑 선배 ${rel.seniorN}</button>` : ''}
            ${rel.drillN ? `<button type="button" class="f-rel" data-frel="${esc(rel.key)}" data-frelcat="drill">⚡ 함정 ${rel.drillN}</button>` : ''}
            ${rel.cardN ? `<button type="button" class="f-rel" data-frel="${esc(rel.key)}" data-frelcat="card">🧠 카드 ${rel.cardN}</button>` : ''}
          </div>` : ''}
      </div>`;
    }

    if (d.k === 'exam' || d.k === 'senior'){
      const e = d.e;
      const badgeText = d.k === 'senior' ? '선배' : (/^st/.test(e.grp) ? '스터디' : '기출');
      const trapsHtml = (d.traps || []).length
        ? `<div class="f-traps">${d.traps.map(tr => `<div>⚠ <b>함정</b> ${esc(tr[1])} ← <span class="ok-txt">${esc(tr[0])}</span>${tr[2] ? ' <span class="mute small">(' + esc(tr[2]) + ')</span>' : ''}</div>`).join('')}</div>`
        : '';
      const artsHtml = (d.arts || []).length
        ? `<div class="f-arts-ref mute small">근거: ${d.arts.map(k => `<span class="xr" data-x="a|${esc(k)}">${esc(k.replace(':', ' 제') + '조')}</span>`).join(' · ')}</div>`
        : '';
      return `<div class="fr2" data-fcard="1" data-flaw="${esc(e.area || '')}">
        <div class="fr2-h"><span class="badge ${d.k === 'senior' ? 'f-b-sen' : 't'}">${badgeText}</span><span class="fr2-m">${hl(d.t)}</span></div>
        <div class="fr2-q">${paintBracketBlanks(hl(e.q))}</div>
        <details><summary>정답·해설 보기</summary><div class="fr2-a" data-law="${esc(e.area || '')}"><b>정답</b> ${esc(e.a || '(미등록)')}${e.ex ? '<div style="margin-top:6px">' + e.ex + '</div>' : ''}${trapsHtml}${artsHtml}</div></details>
      </div>`;
    }

    if (d.k === 'drill'){
      if (d.isWrong){
        const w = d.w;
        return `<div class="fr2" data-fcard="1">
          <div class="fr2-h">
            <div class="fr2-tags"><span class="badge f-b-wrong">📕 오답메모</span></div>
            ${w.art ? `<div class="fr2-acts"><button type="button" class="b-line sm" data-fpeekbtn="a|${esc(w.art)}">👁 원문</button></div>` : ''}
          </div>
          <div class="fr2-m fr2-ti">${hl(d.t)}</div>
          <div class="fr2-q">${hl(w.stmt || '')}</div>
          <details><summary>정답(O/X) · 함정 보기</summary><div class="fr2-a"><b>정답</b> ${esc(w.ans || '')}${w.trap ? `<div style="margin-top:6px">⚠ <b>함정</b> ${esc(w.trap)}</div>` : ''}${w.art ? `<div class="f-arts-ref mute small">근거: <span class="xr" data-x="a|${esc(w.art)}">${esc(w.art)}</span></div>` : ''}</div></details>
        </div>`;
      }
      const x = d.r;
      const ox = x.o ? 'O (맞음)' : 'X (함정)';
      return `<div class="fr2" data-fcard="1">
        <div class="fr2-h">
          <div class="fr2-tags"><span class="badge f-b-drill">⚡ 함정</span></div>
          ${x.a ? `<div class="fr2-acts"><button type="button" class="b-line sm" data-fpeekbtn="a|${esc(x.a)}">👁 원문</button></div>` : ''}
        </div>
        <div class="fr2-m fr2-ti">${hl(d.t)}</div>
        <div class="fr2-q">${hl(x.q || '')}</div>
        <details><summary>정답(O/X) · 원문 비교 보기</summary><div class="fr2-a"><b>정답: ${ox}</b>${x.t && x.t.length >= 2 ? `<div style="margin-top:6px">⚠ <b>바꾼 말</b>: ${esc(x.t[0])} → <b class="ok-txt">${esc(x.t[1])}</b></div>` : ''}<div style="margin-top:6px"><b>원문</b>: ${esc(x.s || '')}</div>${x.a ? `<div class="f-arts-ref mute small">근거: <span class="xr" data-x="a|${esc(x.a)}">${esc(x.a)}</span></div>` : ''}</div></details>
      </div>`;
    }

    if (d.k === 'card'){
      const c = d.c;
      return `<div class="fr2" data-fcard="1">
        <div class="fr2-h"><span class="badge t">카드</span><span class="fr2-m">${esc(D.topics[c.t] || '')}</span></div>
        <div class="fr2-q">${paintCardBlank(hl(c.q), c.a)}</div>
        <details><summary>정답 보기</summary><div class="fr2-a" data-law="${esc(typeof srcLaw === 'function' ? (srcLaw(c.src) || '') : '')}"><b>정답</b> ${esc(c.a)}<span class="mute small"> ${esc(c.src || '')}</span></div></details>
      </div>`;
    }

    // k === 'ref' (대조표 · 2027 개정 · 국제인도법 용어 · 이해층)
    let badge = '📊 대조표', actBtn = '';
    if (d.subKind === 'table') actBtn = `<button type="button" class="b-line sm" data-ftable="${esc(d.tableId)}">표에서 보기 ↗</button>`;
    else if (d.subKind === 'rev'){ badge = '🆕 2027 개정'; actBtn = `${d.ref ? `<button type="button" class="b-line sm" data-fpeekbtn="${esc(d.ref)}">👁 조문</button>` : ''}<button type="button" class="b-line sm" data-frev="1">개정 탭 ↗</button>`; }
    else if (d.subKind === 'ihl-term'){ badge = '🌐 인도법 용어'; actBtn = `<button type="button" class="b-red sm" data-fpeekbtn="${esc(d.ref)}">👁 용어 원문</button>`; }
    else if (d.subKind === 'ihl-study' || d.subKind === 'ihl-pair'){ badge = d.subKind === 'ihl-pair' ? '⚖ 인도법 비교' : '💡 인도법 이해'; actBtn = d.ref ? `<button type="button" class="b-line sm" data-fpeekbtn="${esc(d.ref)}">👁 절 열기</button>` : ''; }
    const st = Math.max(0, r.first - 45);
    const snip = r.first < 0 ? d.x.slice(0, 150) : (st > 0 ? '…' : '') + d.x.slice(st, st + 170) + (st + 170 < d.x.length ? '…' : '');
    return `<div class="fr2" data-fcard="1" ${d.ref ? `data-fpeek="${esc(d.ref)}"` : ''}>
      <div class="fr2-h">
        <div class="fr2-tags"><span class="badge f-b-ref">${badge}</span></div>
        ${actBtn ? `<div class="fr2-acts">${actBtn}</div>` : ''}
      </div>
      <div class="fr2-m fr2-ti">${hl(d.t)}</div>
      <div class="fr2-b">${hl(snip)}</div>
    </div>`;
  }

  /* ── 11. findRun() 통합검색 실행 함수 ── */
  F.limit = 30;
  F.key = '';
  FS = [['all', '전체']].concat(LAW_LIST.map(l => [l, l]));

  findRun = function(){
    const out = $('#f-out');
    if (!out) return;
    ensureQuizSearchLoaded();

    const rawQ = String(F.q || '').trim();
    if (rawQ !== lastRawQ){
      lastRawQ = rawQ;
      if (F.artFilter){ F.artFilter = null; F.cat = 'all'; }
    }
    if ((rawQ || F.artFilter) && needAllLaws()){
      out.innerHTML = '<div class="note">⏳ 모든 규정을 불러오는 중…</div>';
      loadAllLaws().then(() => { F.idx = null; findRun(); });
      return;
    }

    if (!rawQ && !F.artFilter){
      renderChipsAndMeta({}, {}, 0, []);
      renderEmptyHome(out);
      activeCardIdx = -1;
      return;
    }

    clearTimeout(histTimer);
    if (rawQ.length >= 2) histTimer = setTimeout(() => pushSearchHist(rawQ), 1200);

    const idx = findIndex();
    const direct = !F.artFilter ? parseDirectRef(rawQ) : null;
    const directHits = [];
    const directKeys = new Set();

    if (direct){
      idx.forEach(d => {
        if (d.k !== 'law') return;
        if (direct.law && d.law !== direct.law) return;
        const match = direct.kind === 'b'
          ? (!!d.ref && d.byeolNo === direct.no)
          : (!d.ref && d.no === direct.no);
        if (match){
          directHits.push(d);
          directKeys.add(d.ref || (d.law + ':' + d.no));
        }
      });
    }

    const pq = parseQuery(rawQ);
    const needCho = pq.groups.some(g => g.some(m => m.isCho)) || pq.negs.some(m => m.isCho);
    const allMatched = [];

    for (let i = 0; i < idx.length; i++){
      const d = idx[i];
      if (F.artFilter){
        const okArt = (d.arts && d.arts.includes(F.artFilter.key)) || (d.k === 'law' && (d.law + ':' + d.no) === F.artFilter.key);
        if (!okArt) continue;
        allMatched.push({ d, score: d.k === 'law' ? 200 : 50, first: 0 });
        continue;
      }

      const dKey = d.k === 'law' ? (d.ref || (d.law + ':' + d.no)) : '';
      if (direct && dKey && directKeys.has(dKey)){
        allMatched.push({ d, score: 1500 + (d.kb ? Math.min(20, d.kb.n * 2) : 0), first: 0 });
        continue;
      }

      ensureCache(d, needCho);
      const head = d._head, title = d._title, body = d.x || '';
      const choAll = needCho ? (d._choHead + ' ' + d._choX) : '';

      // 제외어(-단어) 확인
      let blocked = false;
      for (let j = 0; j < pq.negs.length; j++){
        const nm = pq.negs[j];
        if (nm.isCho ? nm.test('', choAll) : (nm.test(head) || nm.test(body))){
          blocked = true; break;
        }
      }
      if (blocked) continue;

      if (!pq.groups.length){
        allMatched.push({ d, score: 1, first: -1 });
        continue;
      }

      let bestGroupScore = -1, bestFirst = -1;
      for (let g = 0; g < pq.groups.length; g++){
        const grp = pq.groups[g];
        let ok = true, gScore = 0, gFirst = -1, hitCount = 0;
        for (let t = 0; t < grp.length; t++){
          const mt = grp[t];
          if (mt.isCho){
            const inH = mt.test('', d._choHead);
            const inB = mt.test('', d._choX);
            if (!inH && !inB){ ok = false; break; }
            gScore += (inH ? 60 : 0) + (inB ? 15 : 0);
          } else {
            const inExactTitle = compactStr(title) === compactStr(mt.raw);
            const inH = mt.test(head);
            const m = mt.exec(body);
            if (!inH && !m){ ok = false; break; }
            hitCount++;
            const freq = m ? countMatches(body, mt.hlRx) : 0;
            gScore += (inExactTitle ? 120 : 0) + (inH ? 65 : 0) + (d.h && mt.test(d.h) ? 35 : 0) + Math.min(5, freq) * 6;
            if (m && (gFirst < 0 || m.index < gFirst)) gFirst = m.index;
          }
        }
        if (!ok) continue;
        // 다중 토큰 근접도 + 기출 빈도 + 공식 소스 보너스
        if (hitCount > 1 && gFirst >= 0) gScore += 15;
        if (d.kb && d.kb.n) gScore += Math.min(25, d.kb.n * 3);
        if (d.k !== 'senior') gScore += 12;
        if (d.k === 'law') gScore += 10;
        if (gScore > bestGroupScore){ bestGroupScore = gScore; bestFirst = gFirst; }
      }
      if (bestGroupScore >= 0) allMatched.push({ d, score: bestGroupScore, first: bestFirst });
    }

    // 건수 집계 (대분류별 & 규정별)
    const counts = { all: allMatched.length, law: 0, exam: 0, senior: 0, drill: 0, card: 0, ref: 0, memo: 0 };
    const lawCounts = {};
    allMatched.forEach(r => {
      const c = r.d.cat;
      if (counts[c] !== undefined) counts[c]++;
      if (hasMemo(r.d)) counts.memo++;
      if (c === 'law') lawCounts[r.d.sc] = (lawCounts[r.d.sc] || 0) + 1;
    });

    // 필터 적용
    const filtered = allMatched.filter(r => {
      const d = r.d;
      if (F.cat === 'memo') return hasMemo(d);
      if (F.cat !== 'all' && d.cat !== F.cat) return false;
      if ((F.cat === 'all' || F.cat === 'law') && !F.artFilter && F.scope !== 'all'){
        if (d.cat !== 'law' || d.sc !== F.scope) return false;
      }
      return true;
    });

    // 정렬 (법령·규정 원문 최우선 티어 보장)
    filtered.sort((a, b) => {
      const ta = sourceTier(a.d, !!(direct && a.d.k === 'law' && directKeys.has(a.d.ref || (a.d.law + ':' + a.d.no))));
      const tb = sourceTier(b.d, !!(direct && b.d.k === 'law' && directKeys.has(b.d.ref || (b.d.law + ':' + b.d.no))));
      if (F.sort === 'freq'){
        const fa = (a.d.kb && a.d.kb.n) || 0, fb = (b.d.kb && b.d.kb.n) || 0;
        if (fb !== fa) return fb - fa;
        if (ta !== tb) return ta - tb;
      } else if (F.sort === 'art'){
        const ca = a.d.k === 'law' ? 0 : 1, cb = b.d.k === 'law' ? 0 : 1;
        if (ca !== cb) return ca - cb;
        if (ca === 0) return artOrderScore(a.d) - artOrderScore(b.d);
      } else {
        if (ta !== tb) return ta - tb;
      }
      return b.score - a.score;
    });

    const key = rawQ + '|' + F.cat + '|' + F.scope + '|' + F.sort + '|' + (F.artFilter ? F.artFilter.key : '');
    if (key !== F.key){ F.key = key; F.limit = 30; activeCardIdx = -1; }

    renderChipsAndMeta(counts, lawCounts, filtered.length, directHits);

    const hl = s => {
      let h = esc(s);
      pq.hlMatchers.forEach(mt => {
        if (mt.hlRx) h = h.replace(mt.hlRx, m => '<mark>' + m + '</mark>');
      });
      return h;
    };

    const showHero = directHits.length > 0 && !F.artFilter && (F.cat === 'all' || F.cat === 'law') && (F.scope === 'all' || directHits.some(d => d.law === F.scope));
    const heroHtml = showHero ? `<div class="f-hero-wrap">${directHits.slice(0, 4).map(d => renderHeroCard(d, direct)).join('')}</div>` : '';

    // 히어로에 올라간 항목은 일반 목록에서 중복 생략 (단, 4건 이하일 때)
    const heroKeys = showHero ? new Set(directHits.slice(0, 4).map(d => d.ref || (d.law + ':' + d.no))) : new Set();
    const listFiltered = heroKeys.size ? filtered.filter(r => !(r.d.k === 'law' && heroKeys.has(r.d.ref || (r.d.law + ':' + r.d.no)))) : filtered;

    let bodyHtml = '';
    const useSections = !F.artFilter && F.cat === 'all' && F.scope === 'all' && F.sort !== 'freq';
    if (useSections){
      const lawItems = listFiltered.filter(r => r.d.k === 'law');
      const refItems = listFiltered.filter(r => r.d.k === 'ref');
      const quizItems = listFiltered.filter(r => r.d.k !== 'law' && r.d.k !== 'ref');

      const renderSec = (secKey, title, items, maxShow, moreBtn) => {
        if (!items.length) return '';
        const slice = items.slice(0, maxShow);
        const rem = items.length - slice.length;
        return `<section class="f-sec" data-fsec="${secKey}">
          <div class="f-sec-h"><span>${title} <b>${items.length}</b></span>${rem > 0 && moreBtn ? moreBtn(rem, items.length) : ''}</div>
          <div class="fr2-grid">${slice.map(r => renderResultCard(r, hl)).join('')}</div>
          ${rem > 0 && secKey === 'quiz' ? `<div style="text-align:center;margin:10px 0"><button type="button" class="b-line" data-fmore="1">더 보기 (${rem}건 남음)</button></div>` : ''}
        </section>`;
      };
      bodyHtml =
        renderSec('law', '📜 법령·규정 원문', lawItems, 18, (_r, tot) => `<button type="button" class="b-line sm" data-fcat="law">원문 ${tot}건 모두 보기 →</button>`) +
        renderSec('ref', '📊 개정·대조표·인도법 용어', refItems, 6, (_r, tot) => `<button type="button" class="b-line sm" data-fcat="ref">자료 ${tot}건 모두 보기 →</button>`) +
        renderSec('quiz', '📝 기출·함정·카드·선배문제', quizItems, F.limit, null);
      if (!bodyHtml && !showHero) bodyHtml = '<p class="mute small" style="text-align:center;margin:20px 0">일치하는 결과가 없습니다. 띄어쓰기나 다른 검색어(초성, 약칭, <code>OR</code>)로 찾아보세요.</p>';
    } else {
      const shown = listFiltered.slice(0, F.limit);
      bodyHtml = (shown.length
        ? '<div class="fr2-grid">' + shown.map(r => renderResultCard(r, hl)).join('') + '</div>'
        : (!showHero ? '<p class="mute small" style="text-align:center;margin:20px 0">일치하는 결과가 없습니다. 띄어쓰기나 다른 검색어(초성, 약칭, <code>OR</code>)로 찾아보세요.</p>' : '')) +
        (listFiltered.length > shown.length ? `<div style="text-align:center;margin:10px 0"><button type="button" class="b-line" data-fmore="1">더 보기 (${listFiltered.length - shown.length}건 남음)</button></div>` : '');
    }

    out.innerHTML = heroHtml + bodyHtml;

    // 해설·오답메모 안의 조문 근거 링크화 (지문 자체는 건드리지 않음)
    if (typeof linkifyNodes === 'function'){
      linkifyNodes($$('#f-out .fr2-a, #f-out .f-arts-ref'), el => el.dataset.law || '');
    }

    F.res = filtered;
    { const w = lawsMissingNote(); if (w) out.insertAdjacentHTML('afterbegin', w); }
  };

  /* ── 12. 검색 화면 클릭 이벤트 위임 ── */
  const pFind = $('#p-find');
  if (pFind){
    pFind.addEventListener('click', e => {
      const cat = e.target.closest('[data-fcat]');
      if (cat){
        F.cat = cat.dataset.fcat;
        if (F.cat !== 'all' && F.cat !== 'law') F.scope = 'all';
        findRun();
        return;
      }
      const ltg = e.target.closest('[data-flawtoggle]');
      if (ltg){
        F.mobLawOpen = !F.mobLawOpen;
        const side = $('.f-side', pFind);
        if (side) side.classList.toggle('mob-law-open', F.mobLawOpen || F.scope !== 'all');
        ltg.setAttribute('aria-expanded', F.mobLawOpen || F.scope !== 'all');
        return;
      }
      const srt = e.target.closest('[data-fsort]');
      if (srt){ F.sort = srt.dataset.fsort; findRun(); return; }

      const afc = e.target.closest('[data-fafclear]');
      if (afc){ F.artFilter = null; F.cat = 'all'; findRun(); return; }

      const rel = e.target.closest('[data-frel]');
      if (rel){
        F.artFilter = { key: rel.dataset.frel };
        F.cat = rel.dataset.frelcat || 'all';
        F.scope = 'all';
        findRun();
        return;
      }

      const qk = e.target.closest('[data-fquick]');
      if (qk){
        const q = qk.dataset.fquick;
        F.q = q;
        F.artFilter = null;
        const gs = $('#gsearch'); if (gs) gs.value = q;
        const fq = $('#f-q'); if (fq) fq.value = q;
        pushSearchHist(q);
        findRun();
        return;
      }

      const hd = e.target.closest('[data-fhdel]');
      if (hd){ removeSearchHist(hd.dataset.fhdel); findRun(); return; }

      const hc = e.target.closest('[data-fhclear]');
      if (hc){ clearSearchHist(); findRun(); return; }

      const pk = e.target.closest('[data-fpeekbtn]');
      if (pk){
        if (F.q.trim().length >= 2) pushSearchHist(F.q.trim());
        const pats = buildHlPatterns(F.q);
        pendingPeekHl = pats.length ? { query: F.q.trim(), pats } : null;
        if (typeof openPeek === 'function') openPeek(pk.dataset.fpeekbtn, false, pk.dataset.fsub || '');
        return;
      }

      const tb = e.target.closest('[data-ftable]');
      if (tb){
        const tid = tb.dataset.ftable;
        const pats = buildHlPatterns(F.q), qStr = F.q.trim();
        showTab('table');
        requestAnimationFrame(() => {
          if (typeof tcatReveal === 'function') tcatReveal(tid);
          const target = document.getElementById('table-' + tid);
          if (!target) return;
          $$('#p-table .table-target').forEach(el => el.classList.remove('table-target'));
          target.classList.add('table-target');
          target.focus({ preventScroll: true });
          const sec = target.closest('.tsec') || target;
          clearDomHighlights($('#p-table'));
          const hits = pats.length ? applyDomHighlights([sec], pats) : [];
          if (hits.length){
            showHlBar(qStr, hits, $('#p-table'), true);
          } else {
            target.scrollIntoView({ block: 'start' });
          }
        });
        return;
      }

      const rv = e.target.closest('[data-frev]');
      if (rv){ showTab('rev'); return; }
    });

    /* [원문 보기] / [↗ 회독 이동] 클릭 시 이동 후 검색어 하이라이트 예약 (캡처 단계에서 기존 핸들러보다 먼저 설정) */
    pFind.addEventListener('click', e => {
      const goBtn = e.target.closest('[data-fgo], [data-fref]');
      if (!goBtn) return;
      const pats = buildHlPatterns(F.q);
      if (!pats.length){ pendingReadHl = null; return; }
      const qStr = F.q.trim();
      if (qStr.length >= 2) pushSearchHist(qStr);
      if (goBtn.dataset.fref && /^b\|인사관리시행규칙:서/.test(goBtn.dataset.fref)){
        pendingPeekHl = { query: qStr, pats };
      } else {
        pendingReadHl = { query: qStr, pats };
      }
    }, true);
  }

  /* ── 12-B. 원문 이동 / 참조 패널 하이라이트 엔진 & 상단 미니 탐색 바 ── */
  let pendingReadHl = null;
  let pendingPeekHl = null;
  let activeHlState = null; // { hits, idx, scope }
  let inGoRef = false;

  function buildHlPatterns(rawQ){
    const s = String(rawQ || '').trim();
    if (!s || parseDirectRef(s)) return [];
    const pq = parseQuery(s);
    const pats = [];
    const seen = new Set();
    pq.groups.forEach(grp => grp.forEach(mt => {
      if (seen.has(mt.raw)) return;
      seen.add(mt.raw);
      if (mt.isCho){
        pats.push({ isCho: true, cho: mt.cho });
      } else if (mt.raw.includes(' ')){
        pats.push({ isCho: false, rxs: [new RegExp(rxEsc(mt.raw).replace(/\s+/g, '\\s+'), 'gi')] });
      } else {
        const rxs = expandTokenPatterns(mt.raw).map(rx => new RegExp(rx.source, rx.flags.includes('g') ? rx.flags : rx.flags + 'g'));
        pats.push({ isCho: false, rxs });
      }
    }));
    return pats;
  }

  function findChoRanges(text, cho){
    const map = [];
    let choStr = '';
    for (let i = 0; i < text.length; i++){
      const ch = text[i];
      if (/\s/.test(ch)) continue;
      const code = ch.charCodeAt(0);
      map.push(i);
      if (code >= 0xAC00 && code <= 0xD7A3) choStr += CHO_LIST[Math.floor((code - 0xAC00) / 588)];
      else choStr += ch.toLowerCase();
    }
    const ranges = [];
    let pos = 0;
    while ((pos = choStr.indexOf(cho, pos)) >= 0){
      const s = map[pos];
      const e = map[pos + cho.length - 1] + 1;
      ranges.push([s, e]);
      pos += cho.length;
    }
    return ranges;
  }

  function matchTextRanges(text, pats){
    const ranges = [];
    pats.forEach(p => {
      if (p.isCho){
        findChoRanges(text, p.cho).forEach(r => ranges.push(r));
      } else {
        p.rxs.forEach(rx => {
          rx.lastIndex = 0;
          let m;
          while ((m = rx.exec(text))){
            if (!m[0]){ rx.lastIndex++; continue; }
            ranges.push([m.index, m.index + m[0].length]);
          }
        });
      }
    });
    if (!ranges.length) return [];
    ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    const merged = [ranges[0]];
    for (let i = 1; i < ranges.length; i++){
      const prev = merged[merged.length - 1], cur = ranges[i];
      if (cur[0] <= prev[1]) prev[1] = Math.max(prev[1], cur[1]);
      else merged.push(cur);
    }
    return merged;
  }

  function textMatchesAny(text, pats){
    for (let i = 0; i < pats.length; i++){
      const p = pats[i];
      if (p.isCho){
        if (findChoRanges(text, p.cho).length) return true;
      } else {
        for (let j = 0; j < p.rxs.length; j++){
          p.rxs[j].lastIndex = 0;
          if (p.rxs[j].test(text)) return true;
        }
      }
    }
    return false;
  }

  function removeHlBar(){
    const bar = $('#f-hl-bar');
    if (bar) bar.remove();
    activeHlState = null;
  }

  function clearDomHighlights(root){
    if (!root) return;
    $$('mark.f-hl', root).forEach(m => {
      const parent = m.parentNode;
      if (!parent) return;
      parent.replaceChild(document.createTextNode(m.textContent), m);
      parent.normalize();
    });
    $$('.f-hl-b', root).forEach(b => b.classList.remove('f-hl-b', 'f-hl-cur'));
    $$('.f-hl-ln', root).forEach(l => l.classList.remove('f-hl-ln'));
    $$('.f-hl-cur', root).forEach(c => c.classList.remove('f-hl-cur'));
  }

  function applyDomHighlights(roots, pats){
    if (!roots || !roots.length || !pats || !pats.length) return [];
    const hits = [];
    const markLn = el => {
      const ln = el.closest && el.closest('.ln, td, th, li, p');
      if (ln) ln.classList.add('f-hl-ln');
    };
    roots.forEach(root => {
      if (!root) return;
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const tNodes = [];
      while (w.nextNode()){
        const n = w.currentNode;
        const pe = n.parentElement;
        if (!pe || pe.closest('.b, .amend, .memo-note, .f-hl, .rev27-box, .rev27-chip, .del-rev-badge, .kb-art-box, .kbb, script, style, button')) continue;
        if (n.nodeValue && /\S/.test(n.nodeValue)) tNodes.push(n);
      }
      tNodes.forEach(n => {
        const t = n.nodeValue;
        const ranges = matchTextRanges(t, pats);
        if (!ranges.length) return;
        const frag = document.createDocumentFragment();
        let last = 0;
        ranges.forEach(([s, e]) => {
          if (s > last) frag.appendChild(document.createTextNode(t.slice(last, s)));
          const mk = document.createElement('mark');
          mk.className = 'f-hl';
          mk.textContent = t.slice(s, e);
          frag.appendChild(mk);
          last = e;
        });
        if (last < t.length) frag.appendChild(document.createTextNode(t.slice(last)));
        n.parentNode.replaceChild(frag, n);
      });

      $$('.b', root).forEach(b => {
        const real = b.querySelector(':scope > .b-real');
        const txt = real ? real.textContent : b.textContent;
        if (txt && textMatchesAny(txt, pats)){
          b.classList.add('f-hl-b');
          markLn(b);
        }
      });

      $$('mark.f-hl, .f-hl-b', root).forEach(el => {
        markLn(el);
        hits.push(el);
      });
    });
    return [...new Set(hits)];
  }

  function focusHlHit(idx, smooth){
    if (!activeHlState || !activeHlState.hits.length) return;
    const hits = activeHlState.hits;
    const n = hits.length;
    activeHlState.idx = ((idx % n) + n) % n;
    hits.forEach(h => h.classList.remove('f-hl-cur'));
    const cur = hits[activeHlState.idx];
    if (cur){
      cur.classList.add('f-hl-cur');
      cur.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'center' });
    }
    const cntEl = $('#f-hl-cnt');
    if (cntEl) cntEl.textContent = `${activeHlState.idx + 1} / ${n}`;
  }

  function showHlBar(query, hits, scope, scrollNow){
    removeHlBar();
    if (!hits || !hits.length) return;
    activeHlState = { hits, idx: 0, scope };
    const bar = document.createElement('div');
    bar.id = 'f-hl-bar';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', '검색어 하이라이트 이동');
    bar.innerHTML = `<span class="f-hl-q">🔍 ${esc(query)}</span><span id="f-hl-cnt" class="f-hl-cnt">1 / ${hits.length}</span>` +
      `<button type="button" class="f-hl-btn" data-fhl="prev" aria-label="이전 일치">◀</button>` +
      `<button type="button" class="f-hl-btn" data-fhl="next" aria-label="다음 일치">▶</button>` +
      `<button type="button" class="f-hl-btn f-hl-x" data-fhl="close" aria-label="하이라이트 닫기">✕</button>`;
    document.body.appendChild(bar);
    bar.addEventListener('click', e => {
      const b = e.target.closest('[data-fhl]');
      if (!b) return;
      const act = b.dataset.fhl;
      if (act === 'close'){ clearDomHighlights(scope); removeHlBar(); }
      else if (act === 'prev') focusHlHit(activeHlState.idx - 1, true);
      else if (act === 'next') focusHlHit(activeHlState.idx + 1, true);
    });
    if (scrollNow) focusHlHit(0, false);
    else {
      hits[0].classList.add('f-hl-cur');
    }
  }

  function byeolNodes(head){
    const list = [head];
    for (let x = head.nextElementSibling; x && !x.matches('.chap, .art, .ch-h, .sc-h'); x = x.nextElementSibling){
      list.push(x);
    }
    return list;
  }

  function applyReadHighlight(x, hl){
    const [kind, key] = String(x || '').split('|');
    const [law, no] = (key || '').split(':');
    clearDomHighlights($('#p-read'));
    removeHlBar();
    let roots = [];
    if (kind === 'b'){
      const head = document.getElementById('byeol-' + law + '-' + no);
      if (head) roots = byeolNodes(head);
    } else {
      const art = document.getElementById('a-' + key);
      if (art) roots = [art];
    }
    if (!roots.length) roots = [$('#r-body')];
    const hits = applyDomHighlights(roots, hl.pats);
    if (!hits.length) return;
    if (kind === 'b'){
      showHlBar(hl.query, hits, $('#p-read'), false);
      setTimeout(() => { if (activeHlState && activeHlState.hits === hits) focusHlHit(0, true); }, 420);
    } else {
      showHlBar(hl.query, hits, $('#p-read'), true);
    }
  }

  if (typeof goRef === 'function'){
    const _goRefPro = goRef;
    goRef = async function(x){
      const hl = pendingReadHl;
      pendingReadHl = null;
      inGoRef = true;
      try {
        await _goRefPro.apply(this, arguments);
      } finally {
        inGoRef = false;
      }
      if (hl && hl.pats.length) applyReadHighlight(x, hl);
    };
  }

  if (typeof renderPeek === 'function'){
    const _renderPeekPro = renderPeek;
    renderPeek = async function(){
      const hl = pendingPeekHl;
      pendingPeekHl = null;
      await _renderPeekPro.apply(this, arguments);
      if (hl && hl.pats.length){
        const body = $('#pk-body');
        const hits = applyDomHighlights([body], hl.pats);
        if (hits.length){
          hits[0].classList.add('f-hl-cur');
          if (!body.querySelector('.pk-hit')) hits[0].scrollIntoView({ block: 'center' });
        }
      }
    };
  }

  if (typeof closePeek === 'function'){
    const _closePeekPro = closePeek;
    closePeek = function(){
      pendingPeekHl = null;
      return _closePeekPro.apply(this, arguments);
    };
  }

  if (typeof drawRead === 'function'){
    const _drawReadPro = drawRead;
    drawRead = function(){
      if (!inGoRef) removeHlBar();
      return _drawReadPro.apply(this, arguments);
    };
  }

  if (typeof showTab === 'function'){
    const _showTabPro = showTab;
    showTab = function(id){
      if (id !== 'read' && id !== 'table') removeHlBar();
      return _showTabPro.apply(this, arguments);
    };
  }

  /* ── 13. 키보드 내비게이션 (↑ / ↓ / Enter / Shift+Enter) ── */
  function moveActiveCard(dir){
    const cards = $$('#f-out [data-fcard]');
    if (!cards.length) return;
    cards.forEach(c => c.classList.remove('f-act'));
    if (dir > 0) activeCardIdx = activeCardIdx + 1 >= cards.length ? 0 : activeCardIdx + 1;
    else activeCardIdx = activeCardIdx - 1 < 0 ? cards.length - 1 : activeCardIdx - 1;
    const cur = cards[activeCardIdx];
    if (cur){ cur.classList.add('f-act'); cur.scrollIntoView({ block: 'nearest' }); }
  }
  document.addEventListener('keydown', e => {
    if (e.isComposing) return;
    const onFind = $('#p-find')?.classList.contains('on');
    if (!onFind) return;
    if (e.key === 'ArrowDown'){
      const cards = $$('#f-out [data-fcard]');
      if (!cards.length) return;
      e.preventDefault(); moveActiveCard(1); return;
    }
    if (e.key === 'ArrowUp'){
      const cards = $$('#f-out [data-fcard]');
      if (!cards.length) return;
      e.preventDefault(); moveActiveCard(-1); return;
    }
    if (e.key === 'Enter' && activeCardIdx >= 0){
      const cards = $$('#f-out [data-fcard]');
      const cur = cards[activeCardIdx];
      if (!cur) return;
      if (e.shiftKey){
        const go = cur.querySelector('[data-fgo], [data-fref]');
        if (go){ e.preventDefault(); e.stopImmediatePropagation(); go.click(); }
      } else {
        const pk = cur.querySelector('[data-fpeekbtn]');
        const det = cur.querySelector('details');
        if (pk){ e.preventDefault(); e.stopImmediatePropagation(); pk.click(); }
        else if (det){ e.preventDefault(); e.stopImmediatePropagation(); det.open = !det.open; }
      }
    }
  }, true);

  /* 전역 노출(테스트·디버그용) */
  window.SEARCH_PRO = { parseDirectRef, parseQuery, toChoseong, loadQuizSearchBucket };
})();
