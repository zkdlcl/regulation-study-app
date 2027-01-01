/* ═════════ 규정 암기팁 · 메모 (art-memo.js) ═════════
   조문(a|법령:조)·항/호(a|법령:조|줄키)·별표(b|법령:별표)에 개인 암기팁을 붙여
   회독·참조 패널·통합검색·채점 후 기출/복습카드/뻥뚫에서 바로 보고 편집한다.
   저장소는 S.memos ({text, t, del?}) — 원시값만 갖는 잎 객체라 RECIO.merge · Cloudflare D1 자동 동기화와 호환된다. */
const ARTMEMO = (() => {
  const BUILTIN_MEMOS = {
    'a|보수운영규정:3|2.': {
      text: '봉업 위장 출전 직처직 의상\n봉급·업무 / 위험·장기근속 / 출납·전산 / 직급·처우·직책 / 의사확보·상여월할 (통상임금 11개)',
      t: 1,
    },
    'b|인사관리시행규칙:1': {
      text: '표에 없음: 승진·전보·징계 ❌ (강임≠강등)\n신규(10): 기관3(봉·정·고) + 스펙5(주·신·학·자·경) + 서명2(입·근)\n전직(2): 봉·정 / 강임: 강임동의서 OR 직제개폐·예산감소\n사유증빙(4): 휴복(진·기·입) · 의면(사직서, 진단서X) · 직면(진) · 당퇴(진·판결문)\n연계: 제11조⑤(본사채용 성적표X) · 제14조②(수습 있으면 봉급사정표X)',
      t: 1,
    },
  };

  const SVG = {
    note: '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10l6-6V5a2 2 0 0 0-2-2z"/><path d="M15 21v-6h6"/></svg>',
    plus: '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    pen: '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  };

  const LEAD_RE = /^([①-⑳]|\d+(?:-[a-zA-Z0-9]+|의\d+)?\.(?=\s|[가-힣<「]|$)|[가-힣]\.(?=\s|$)|[a-zA-Z]+\)(?=\s|$)|\d+\)(?=\s|$)|\(\d+\)|[가-힣]\)(?=\s|$)|[-·ㆍ○●▶◦])(\s*)/;

  const escStr = s => (typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])));

  function getMemo(key){
    const u = (typeof S !== 'undefined' && S.memos) ? S.memos[key] : null;
    if (u) return u.del ? null : u;
    return BUILTIN_MEMOS[key] || null;
  }

  function setMemo(key, text){
    if (typeof S === 'undefined') return null;
    const txt = String(text == null ? '' : text).replace(/\r\n/g, '\n').trim();
    S.memos = S.memos || {};
    if (!txt){
      if (S.memos[key] || BUILTIN_MEMOS[key]) S.memos[key] = {text: '', del: 1, t: Date.now()};
    } else {
      S.memos[key] = {text: txt, t: Date.now()};
    }
    try { if (typeof F !== 'undefined') F.idx = null; } catch (e) {}
    if (typeof save === 'function') save();
    return getMemo(key);
  }

  function parseKey(key){
    const parts = String(key || '').split('|');
    const kind = parts[0] === 'b' ? 'b' : 'a';
    const target = parts[1] || '';
    const ci = target.indexOf(':');
    const law = ci >= 0 ? target.slice(0, ci) : target;
    const no = ci >= 0 ? target.slice(ci + 1) : '';
    const line = parts.slice(2).join('|');
    return {key, kind, law, no, line};
  }

  function allKeys(){
    const keys = new Set(Object.keys(BUILTIN_MEMOS));
    if (typeof S !== 'undefined' && S.memos) Object.keys(S.memos).forEach(k => keys.add(k));
    return [...keys];
  }

  function lineOrderScore(line){
    if (!line) return -1;
    const m1 = line.match(/^[①-⑳]/);
    let s = m1 ? ('①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳'.indexOf(m1[0]) + 1) * 10000 : 0;
    const m2 = line.match(/(?:^|-)(\d+)(?:의(\d+))?\./);
    if (m2) s += (+m2[1]) * 100 + (+(m2[2] || 0));
    const m3 = line.match(/^L(\d+)/);
    if (m3) s += 500000 + (+m3[1]);
    return s;
  }

  function artNoOrder(no){
    const m = String(no || '').match(/^(서?)(\d+)(?:의(\d+))?/);
    return m ? (m[1] ? 2000000 : 0) + (+m[2]) * 100 + (+(m[3] || 0)) : 9999999;
  }

  function allMemos(){
    const lawOrder = l => {
      if (typeof LAW_LIST !== 'undefined'){ const i = LAW_LIST.indexOf(l); if (i >= 0) return i; }
      return 999;
    };
    const items = [];
    allKeys().forEach(k => {
      const m = getMemo(k);
      if (!m || !m.text) return;
      const p = parseKey(k);
      items.push(Object.assign(p, {text: m.text, t: m.t || 0}));
    });
    items.sort((p, q) => lawOrder(p.law) - lawOrder(q.law)
      || (p.kind === q.kind ? 0 : p.kind === 'a' ? -1 : 1)
      || artNoOrder(p.no) - artNoOrder(q.no)
      || lineOrderScore(p.line) - lineOrderScore(q.line));
    return items;
  }

  function memosForTarget(kind, law, no){
    const prefix = kind + '|' + law + ':' + no;
    const out = [];
    allKeys().forEach(k => {
      if (k !== prefix && !k.startsWith(prefix + '|')) return;
      const m = getMemo(k);
      if (!m || !m.text) return;
      const p = parseKey(k);
      out.push(Object.assign(p, {text: m.text, t: m.t || 0}));
    });
    out.sort((p, q) => lineOrderScore(p.line) - lineOrderScore(q.line));
    return out;
  }

  /* ── 줄 키 생성: 조문 내부 .ln 중 표 밖의 줄만 순회하며 항·호 계층 키 부여 ── */
  function extractLead(el){
    const lno = el.querySelector(':scope > .lno') || el.querySelector('b > .lno') || el.querySelector('.lno');
    if (lno){
      const raw = (lno.textContent || '').trim();
      if (raw) return raw;
    }
    const m = (el.textContent || '').trimStart().match(LEAD_RE);
    return m ? m[1] : '';
  }

  function assignLineKeys(root){
    if (!root) return [];
    let curPara = '', curHo = '', curMok = '', idx = 0;
    const used = new Map(), list = [];
    root.querySelectorAll('.ln').forEach(el => {
      if (el.closest('td, table, .chap, .ihf-bb')) return;
      const lead = extractLead(el);
      let base = '';
      if (/^[①-⑳]$/.test(lead)){
        curPara = lead; curHo = ''; curMok = ''; base = curPara;
      } else if (/^\d+(?:-[a-zA-Z0-9]+|의\d+)?\.$/.test(lead)){
        curHo = lead; curMok = ''; base = curPara ? curPara + '-' + curHo : curHo;
      } else if (/^[가-힣]\.$/.test(lead)){
        curMok = lead; base = [curPara, curHo, curMok].filter(Boolean).join('-');
      } else if (/^(?:\d+\)|[a-zA-Z]+\)|\(\d+\)|[가-힣]\))$/.test(lead)){
        base = [curPara, curHo, curMok, lead].filter(Boolean).join('-');
      } else {
        base = 'L' + idx;
      }
      idx++;
      const cnt = (used.get(base) || 0) + 1;
      used.set(base, cnt);
      const lk = cnt > 1 ? base + '~' + cnt : base;
      el.dataset.mln = lk;
      list.push({el, key: lk, lead});
    });
    return list;
  }

  const rawCache = new Map();
  function rawLinesOf(law, no){
    const ak = law + ':' + no;
    if (rawCache.has(ak)) return rawCache.get(ak);
    const a = typeof D !== 'undefined' && D.articles ? D.articles.find(x => x.type === 'a' && x.law === law && x.no === no) : null;
    if (!a) return [];
    const tmp = document.createElement('div');
    tmp.innerHTML = a.html || '';
    const assigned = assignLineKeys(tmp);
    const out = assigned.map((item, i) => {
      const cl = item.el.cloneNode(true);
      cl.querySelectorAll('.amend, .ln-madd').forEach(x => x.remove());
      const txt = cl.textContent.replace(/\s+/g, ' ').trim();
      const shortLead = item.lead && !/^[-·ㆍ○●▶◦]$/.test(item.lead) ? item.lead : (i === 0 ? '본문' : `줄 ${i + 1}`);
      const bodyTxt = item.lead && txt.startsWith(item.lead) ? txt.slice(item.lead.length).trim() : txt;
      const chipLabel = shortLead + (bodyTxt ? ' ' + bodyTxt.slice(0, 12) + (bodyTxt.length > 12 ? '…' : '') : '');
      return {key: item.key, lead: item.lead, chipLabel, text: txt};
    });
    rawCache.set(ak, out);
    return out;
  }

  function targetLabel(kind, law, no, line){
    if (kind === 'b'){
      const bl = typeof byeolLabel === 'function' ? byeolLabel(no) : ('별표 ' + no);
      return `${law} ${bl}`;
    }
    const artNo = typeof nl === 'function' ? nl(no) : ('제' + no + '조');
    if (!line) return `${law} ${artNo}`;
    const prettyLine = line.replace(/~\d+$/, '').replace(/^L(\d+)$/, (_, n) => `${+n + 1}번째 줄`).replace(/-/g, ' ');
    return `${law} ${artNo} ${prettyLine}`;
  }

  function lineShortBadge(kind, line){
    if (kind === 'b') return '별표';
    if (!line) return '조문';
    return line.replace(/~\d+$/, '').replace(/^L(\d+)$/, (_, n) => `${+n + 1}줄`).replace(/-/g, ' ');
  }

  /* ── 노란 포스트잇 메모 카드 생성 ── */
  function makeNoteEl(key, m, opts){
    const o = opts || {};
    const parsed = parseKey(key);
    const lines = String(m.text || '').split('\n');
    const head = lines[0] || '';
    const sub = lines.slice(1).join('\n').trim();
    const locTxt = lineShortBadge(parsed.kind, parsed.line);
    const div = document.createElement('div');
    div.className = 'memo-note' + (o.cls ? ' ' + o.cls : '');
    div.dataset.mkey = key;
    div.dataset.mtarget = parsed.line || '';
    div.innerHTML = `
      <span class="memo-ic" aria-hidden="true">${SVG.note}</span>
      <span class="memo-peek-lbl">${escStr(locTxt)} · 암기팁 보기</span>
      <div class="memo-body"><span class="memo-loc-tag">${escStr(locTxt)}</span><div class="memo-head">${escStr(head)}</div>${sub ? `<div class="memo-sub">${escStr(sub)}</div>` : ''}</div>
      <button type="button" class="memo-edit" data-medit="${escStr(key)}" title="암기팁 수정" aria-label="암기팁 수정">${SVG.pen}</button>`;
    return div;
  }

  function makeLineAddBtn(key){
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ln-madd';
    b.dataset.medit = key;
    b.title = '이 줄에 암기팁 달기';
    b.setAttribute('aria-label', '이 줄에 암기팁 달기');
    b.innerHTML = SVG.plus;
    return b;
  }

  function makeLinePin(key){
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'memo-pin';
    b.dataset.mpin = key;
    b.title = '암기팁 보기/수정';
    b.setAttribute('aria-label', '암기팁 보기/수정');
    b.innerHTML = SVG.note;
    return b;
  }

  function makeHeaderBtn(kind, law, no, count){
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'memo-btn' + (count ? ' has' : '');
    b.dataset.meditTarget = `${kind}|${law}:${no}`;
    b.title = count ? `암기팁 ${count}개 · 눌러서 보기/수정` : '암기팁 달기';
    b.setAttribute('aria-label', b.title);
    b.innerHTML = SVG.note + (count ? `<span class="memo-cnt">${count}</span>` : '');
    return b;
  }

  function parseArtIdKey(artKey){
    const i = artKey.indexOf(':');
    return i >= 0 ? [artKey.slice(0, i), artKey.slice(i + 1)] : [artKey, ''];
  }

  function parseByeolId(domId){
    const m = String(domId || '').match(/^byeol-([^-]+)-(.+)$/);
    return m ? [m[1], m[2]] : null;
  }

  /* ── 회독 본문(#r-body) 및 참조 패널(#pk) 메모 렌더 + PC 레일 배치 ── */
  function placeNoteInline(art, note){
    note.style.top = '';
    const target = note.dataset.mtarget || '';
    if (target){
      const ln = [...art.querySelectorAll('.ln[data-mln]')].find(x => x.dataset.mln === target);
      if (ln){ ln.after(note); return; }
    }
    const ihx = art.querySelector(':scope > .ihx');
    const h = art.querySelector(':scope > .art-h');
    if (ihx) ihx.after(note);
    else if (h) h.after(note);
    else art.prepend(note);
  }

  function canUseRail(art){
    if (!art || !art.isConnected || art.classList.contains('skip')) return false;
    if (!art.closest('#r-body')) return false;
    if (document.body.classList.contains('pk-split')) return false;
    if (window.innerWidth < 1120 || art.clientWidth < 820) return false;
    return !!art.querySelector('.memo-note');
  }

  function layoutMemoRail(art){
    if (!art) return;
    if (!canUseRail(art)){
      const rail = art.querySelector(':scope > .memo-rail');
      art.classList.remove('memo-rail-on');
      art.style.minHeight = '';
      if (rail){
        [...rail.querySelectorAll('.memo-note')].forEach(n => placeNoteInline(art, n));
        rail.remove();
      }
      return;
    }
    art.classList.add('memo-rail-on');
    let rail = art.querySelector(':scope > .memo-rail');
    if (!rail){
      rail = document.createElement('div');
      rail.className = 'memo-rail';
      art.appendChild(rail);
    }
    const notes = [...art.querySelectorAll('.memo-note')].sort((a, b) => {
      const ta = a.dataset.mtarget || '', tb = b.dataset.mtarget || '';
      if (!ta && tb) return -1;
      if (ta && !tb) return 1;
      return lineOrderScore(ta) - lineOrderScore(tb);
    });
    notes.forEach(n => { if (n.parentElement !== rail) rail.appendChild(n); });

    const h = art.querySelector(':scope > .art-h');
    const minTop = h ? (h.offsetTop + h.offsetHeight + 6) : 12;
    rail.style.top = minTop + 'px';
    let prevBottom = -8;
    const lns = [...art.querySelectorAll('.ln[data-mln]')];
    notes.forEach(n => {
      const target = n.dataset.mtarget || '';
      let anchorTop = minTop;
      if (target){
        const ln = lns.find(x => x.dataset.mln === target);
        if (ln) anchorTop = Math.max(minTop, ln.offsetTop);
      }
      const y = Math.max(anchorTop - minTop, prevBottom + 8);
      n.style.top = y + 'px';
      prevBottom = y + n.offsetHeight;
    });
    art.style.minHeight = Math.ceil(minTop + prevBottom + 14) + 'px';
  }

  function layoutAllRails(){
    const body = document.getElementById('r-body');
    if (!body) return;
    body.querySelectorAll('.art[id^="a-"]').forEach(layoutMemoRail);
  }

  let railRaf = 0;
  function scheduleRailLayout(){
    if (railRaf) return;
    railRaf = requestAnimationFrame(() => {
      railRaf = 0;
      try { layoutAllRails(); } catch (e) { console.warn(e); }
    });
  }

  function paintArticleMemos(container, law, no){
    container.classList.remove('memo-rail-on');
    container.style.minHeight = '';
    container.querySelectorAll('.memo-rail, .memo-note, .ln-madd, .memo-pin').forEach(n => n.remove());
    container.querySelectorAll('.ln.has-memo, .ln.memo-hl').forEach(n => n.classList.remove('has-memo', 'memo-hl'));
    const list = memosForTarget('a', law, no);
    const byLine = new Map();
    let artMemo = null;
    list.forEach(m => { if (!m.line) artMemo = m; else byLine.set(m.line, m); });
    const skip = container.classList.contains('skip');

    if (artMemo){
      const note = makeNoteEl(`a|${law}:${no}`, artMemo, {cls: 'memo-art'});
      placeNoteInline(container, note);
    }

    if (!skip){
      const lines = assignLineKeys(container);
      lines.forEach(({el, key}) => {
        const fullKey = `a|${law}:${no}|${key}`;
        const lm = byLine.get(key);
        if (lm){
          el.classList.add('has-memo');
          el.appendChild(makeLinePin(fullKey));
          el.after(makeNoteEl(fullKey, lm, {cls: 'memo-line'}));
        } else if (!el.classList.contains('ln-amend')){
          el.appendChild(makeLineAddBtn(fullKey));
        }
      });
    }
    return list.length;
  }

  function updateReadAllBtn(){
    const pane = document.getElementById('p-read');
    if (!pane || !pane.dataset.init) return;
    const n = allMemos().length;
    let btn = document.getElementById('btn-memo-all');
    if (!btn){
      const printBtn = document.getElementById('btn-print-read');
      const host = (printBtn && printBtn.parentElement) || (document.getElementById('r-prog') && document.getElementById('r-prog').parentElement) || pane.querySelector('.toolbar');
      if (!host) return;
      btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'btn-memo-all';
      btn.className = 'memo-all-btn';
      btn.title = '내 암기팁 모아보기';
      btn.setAttribute('aria-label', '내 암기팁 모아보기');
      if (printBtn) printBtn.before(btn);
      else host.appendChild(btn);
    }
    btn.innerHTML = `${SVG.note}<span>내 암기팁 ${n}</span>`;
  }

  function paintReadMemos(){
    const body = document.getElementById('r-body');
    if (!body) return;
    body.querySelectorAll('.memo-btn, .memo-rail, .memo-note, .ln-madd, .memo-pin').forEach(n => n.remove());
    body.querySelectorAll('.ln.has-memo, .ln.memo-hl').forEach(n => n.classList.remove('has-memo', 'memo-hl'));

    body.querySelectorAll('.art[id^="a-"]').forEach(art => {
      const [law, no] = parseArtIdKey(art.id.slice(2));
      if (!law || !no) return;
      const cnt = paintArticleMemos(art, law, no);
      const rc = art.querySelector(':scope > .art-h .rc');
      if (rc){
        rc.classList.toggle('is-has-memo', cnt > 0);
        if (cnt) rc.dataset.memoCnt = String(cnt);
        else delete rc.dataset.memoCnt;
      }
      layoutMemoRail(art);
    });

    body.querySelectorAll('.chap[id^="byeol-"]').forEach(chap => {
      const parsed = parseByeolId(chap.id);
      if (!parsed) return;
      const [law, no] = parsed;
      const bKey = `b|${law}:${no}`;
      const m = getMemo(bKey);
      const rc = chap.querySelector('.chap-rc .rc');
      if (rc){
        rc.classList.toggle('is-has-memo', !!m);
        if (m) rc.dataset.memoCnt = '1';
        else delete rc.dataset.memoCnt;
      }
      if (m && !chap.classList.contains('skip')){
        chap.after(makeNoteEl(bKey, m, {cls: 'memo-byeol'}));
      }
    });

    updateReadAllBtn();
    scheduleRailLayout();
  }

  function paintTocMemos(){
    const toc = document.getElementById('r-toc');
    if (!toc) return;
    toc.querySelectorAll('.toc-a').forEach(b => {
      b.querySelectorAll('.toc-m').forEach(x => x.remove());
      const tj = b.dataset.tj || '';
      let has = false;
      if (tj.startsWith('a-')){
        const [law, no] = parseArtIdKey(tj.slice(2));
        has = memosForTarget('a', law, no).length > 0;
      } else if (tj.startsWith('byeol-')){
        const parsed = parseByeolId(tj);
        if (parsed) has = !!getMemo(`b|${parsed[0]}:${parsed[1]}`);
      }
      if (has){
        const dot = document.createElement('span');
        dot.className = 'toc-m';
        dot.title = '암기팁 있음';
        dot.setAttribute('aria-label', '암기팁 있음');
        b.appendChild(dot);
      }
    });
  }

  /* ── 참조 패널(#pk) 메모 렌더 ── */
  function paintPeekMemos(){
    const pk = document.getElementById('pk');
    if (!pk || pk.hidden || typeof PK === 'undefined' || !PK.stack || !PK.stack.length) return;
    const x = PK.stack[PK.stack.length - 1] || '';
    const [kind, key] = x.split('|');
    const bar = document.querySelector('#pk-tools .pk-bar');
    if (bar) bar.querySelectorAll('.pk-memo').forEach(n => n.remove());
    if (kind !== 'a' && kind !== 'b') return;
    const [law, no] = parseArtIdKey(key || '');
    if (!law || !no) return;

    const pkArt = document.querySelector('#pk-body .pk-art');
    if (!pkArt) return;
    let cnt = 0;
    if (kind === 'a'){
      cnt = paintArticleMemos(pkArt, law, no);
    } else {
      pkArt.querySelectorAll('.memo-note').forEach(n => n.remove());
      const bKey = `b|${law}:${no}`;
      const m = getMemo(bKey);
      if (m){ cnt = 1; pkArt.prepend(makeNoteEl(bKey, m, {cls: 'memo-byeol'})); }
    }

    if (bar){
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pk-ib pk-memo' + (cnt ? ' has' : '');
      b.dataset.meditTarget = `${kind}|${law}:${no}`;
      b.title = cnt ? `암기팁 ${cnt}개 · 눌러서 보기/수정` : '암기팁 달기';
      b.setAttribute('aria-label', b.title);
      b.innerHTML = SVG.note + (cnt ? `<span class="memo-cnt">${cnt}</span>` : '');
      const sp = bar.querySelector('.pk-sp');
      if (sp) sp.after(b);
      else bar.appendChild(b);
    }
  }

  /* ── 기출·복습 카드·뻥뚫 채점 후 관련 암기팁 상자 ── */
  function parseRefStrings(texts, fallbackLaw){
    const seen = new Set(), out = [];
    const addTarget = (kind, law, no) => {
      if (!law || !no) return;
      const k = `${kind}|${law}:${no}`;
      if (seen.has(k)) return;
      seen.add(k);
      out.push({kind, law, no});
    };
    const rx = /(?:「([^」]{1,25})」\s*)?(?:(인사서식|별표)\s*(?:제\s*)?(\d+)(?:\s*호?\s*의\s*(\d+))?|제\s*(\d+)\s*조(?:\s*의\s*(\d+))?)/g;
    texts.forEach(txt => {
      if (!txt) return;
      let m; rx.lastIndex = 0;
      while ((m = rx.exec(txt))){
        let law = fallbackLaw || '';
        if (m[1]){
          const clean = m[1].replace(/^대한적십자사\s*/, '').replace(/\s+/g, '');
          law = (typeof LAW_ALIAS !== 'undefined' && LAW_ALIAS.get(clean)) || clean;
        }
        if (!law) continue;
        if (m[2]){
          const no = (m[2] === '인사서식' ? '서' : '') + m[3] + (m[4] ? '의' + m[4] : '');
          addTarget('b', law, no);
        } else if (m[5]){
          const no = m[5] + (m[6] ? '의' + m[6] : '');
          addTarget('a', law, no);
        }
      }
    });
    return out;
  }

  function targetsFromKeys(keys){
    const seen = new Set(), out = [];
    (keys || []).forEach(k => {
      const [law, rawNo] = parseArtIdKey(k);
      if (!law || !rawNo) return;
      let kind = 'a', no = rawNo;
      if (rawNo.startsWith('별표')){ kind = 'b'; no = rawNo.slice(2); }
      else if (rawNo.startsWith('인사서식')){ kind = 'b'; no = '서' + rawNo.slice(4); }
      const id = `${kind}|${law}:${no}`;
      if (seen.has(id)) return;
      seen.add(id);
      out.push({kind, law, no});
    });
    return out;
  }

  function buildContextBox(targets){
    if (!targets || !targets.length) return null;
    const memos = [];
    targets.forEach(t => memosForTarget(t.kind, t.law, t.no).forEach(m => memos.push(m)));
    const box = document.createElement('div');
    box.className = 'memo-ctx' + (memos.length ? '' : ' is-empty');
    let html = `<div class="memo-ctx-h"><span class="memo-ctx-t">${SVG.note}<span>내 암기팁${memos.length ? ` (${memos.length})` : ''}</span></span></div>`;
    if (memos.length){
      html += '<div class="memo-ctx-list">' + memos.map(m => {
        const lines = m.text.split('\n');
        const head = lines[0] || '', sub = lines.slice(1).join('\n').trim();
        return `<div class="memo-ctx-item">
          <div class="memo-body">
            <div class="memo-ctx-loc">${escStr(targetLabel(m.kind, m.law, m.no, m.line))}</div>
            <div class="memo-head">${escStr(head)}</div>
            ${sub ? `<div class="memo-sub">${escStr(sub)}</div>` : ''}
          </div>
          <button type="button" class="memo-edit" data-medit="${escStr(m.key)}" title="암기팁 수정" aria-label="암기팁 수정">${SVG.pen}</button>
        </div>`;
      }).join('') + '</div>';
    }
    const adds = targets.slice(0, 4).map(t => {
      const lbl = t.kind === 'b' ? (typeof byeolLabel === 'function' ? byeolLabel(t.no) : '별표 ' + t.no) : (typeof nl === 'function' ? nl(t.no) : '제' + t.no + '조');
      return `<button type="button" class="memo-ctx-add" data-medit-target="${escStr(`${t.kind}|${t.law}:${t.no}`)}">${SVG.plus}<span>${escStr(t.law + ' ' + lbl)} 암기팁</span></button>`;
    }).join('');
    html += `<div class="memo-ctx-adds">${adds}</div>`;
    box.innerHTML = html;
    return box;
  }

  function examTargets(e){
    if (!e) return [];
    const kb = (typeof KB !== 'undefined' && KB.items && KB.items[e.id]) ? KB.items[e.id] : null;
    if (kb && kb.a && kb.a.length) return targetsFromKeys(kb.a);
    const rawArea = (typeof exLawOf === 'function' ? exLawOf(e) : (e.area || '')) || '';
    const fbLaw = (typeof LAW_ALIAS !== 'undefined' && LAW_ALIAS.get(rawArea.replace(/\s+/g, ''))) || rawArea;
    return parseRefStrings([e.ref || '', e.ex || '', e.clause || ''], fbLaw);
  }

  function paintExamMemo(){
    const pane = document.getElementById('p-exam');
    if (!pane) return;
    pane.querySelectorAll('.memo-ctx').forEach(n => n.remove());
    if (typeof X === 'undefined' || !X.sess || X.done) return;
    if (X.mock && !X.done) return;
    const exEl = pane.querySelector('.xex');
    if (!exEl) return;
    const e = X.queue && X.queue[X.i];
    const box = buildContextBox(examTargets(e));
    if (!box) return;
    const kbx = pane.querySelector('.kbx');
    (kbx || exEl).after(box);
  }

  function quizTargets(c){
    if (!c) return [];
    const keys = c.art ? [c.art] : (typeof cardArts === 'function' ? cardArts(c) : []);
    if (keys.length) return targetsFromKeys(keys);
    if (typeof srcArts === 'function') return srcArts(c.src).map(x => ({kind: 'a', law: x.law, no: x.no}));
    return parseRefStrings([c.src || ''], '');
  }

  function paintQuizMemo(){
    const pane = document.getElementById('p-quiz');
    if (!pane) return;
    pane.querySelectorAll('.memo-ctx').forEach(n => n.remove());
    if (typeof Q === 'undefined' || !Q.sess || (!Q.shown && !Q.studyView)) return;
    const card = pane.querySelector('.card'), ans = card && card.querySelector('.ans');
    if (!ans) return;
    const c = Q.queue && Q.queue[Q.i];
    const box = buildContextBox(quizTargets(c));
    if (!box) return;
    const kbcard = card.querySelector('.kbcard');
    (kbcard || ans).after(box);
  }

  function paintBtMemo(){
    const pane = document.getElementById('p-bt');
    if (!pane) return;
    pane.querySelectorAll('.memo-ctx').forEach(n => n.remove());
    if (typeof BT === 'undefined' || !BT.sess || BT.done || !BT.checked) return;
    const resEl = pane.querySelector('#bt-res');
    if (!resEl) return;
    const a = BT.queue && BT.queue[BT.i];
    if (!a) return;
    const box = buildContextBox([{kind: 'a', law: a.law, no: a.no}]);
    if (box) resEl.after(box);
  }

  /* ── 편집 · 모아보기 모달 ── */
  let curOverlay = null;
  function closeOverlay(){
    if (curOverlay){ curOverlay.remove(); curOverlay = null; }
  }

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && curOverlay){
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      closeOverlay();
    }
  }, true);

  async function openMemoEditor(kind, law, no, lineKey){
    kind = kind === 'b' ? 'b' : 'a';
    lineKey = lineKey || '';
    if (kind === 'a' && typeof lawReady === 'function' && !lawReady(law) && typeof loadLaw === 'function'){
      try { await loadLaw(law); } catch (e) {}
    }
    const lines = kind === 'a' ? rawLinesOf(law, no) : [];
    const locs = kind === 'a'
      ? [{line: '', chipLabel: '조문 전체', text: lines.slice(0, 2).map(x => x.text).join(' / ') || '조문 전체에 달리는 암기팁입니다.'}]
          .concat(lines.map(x => ({line: x.key, chipLabel: x.chipLabel, text: x.text})))
      : [{line: '', chipLabel: '별표 전체', text: `${law} ${typeof byeolLabel === 'function' ? byeolLabel(no) : '별표 ' + no}`}];

    if (lineKey && !locs.some(l => l.line === lineKey)){
      locs.push({line: lineKey, chipLabel: lineKey, text: targetLabel(kind, law, no, lineKey)});
    }
    let curLine = locs.some(l => l.line === lineKey) ? lineKey : '';
    const keyOf = ln => kind === 'b' ? `b|${law}:${no}` : (ln ? `a|${law}:${no}|${ln}` : `a|${law}:${no}`);

    closeOverlay();
    const ov = document.createElement('div');
    ov.className = 'memo-ov';
    ov.innerHTML = `<div class="memo-dlg" role="dialog" aria-modal="true" aria-labelledby="memo-dlg-t">
      <div class="memo-dh">
        <b id="memo-dlg-t">${escStr(targetLabel(kind, law, no, ''))} 암기팁</b>
        <button type="button" class="memo-x" id="memo-x" title="닫기 (Esc)" aria-label="닫기">✕</button>
      </div>
      <div class="memo-db">
        ${kind === 'a' ? '<div class="memo-locs" id="memo-locs" role="group" aria-label="위치 선택"></div>' : ''}
        <div class="memo-prev" id="memo-prev"></div>
        <textarea class="memo-ta" id="memo-ta" placeholder="첫 줄에 핵심 암기팁 (예: 봉업 위장 출전 직처직 의상)&#10;둘째 줄부터 풀어쓰기나 주의점을 적으세요."></textarea>
      </div>
      <div class="memo-df">
        <button type="button" class="memo-del" id="memo-del" hidden>삭제</button>
        <span class="grow small mute">Ctrl/⌘+Enter 저장</span>
        <button type="button" class="b-line" id="memo-cancel">닫기</button>
        <button type="button" class="b-red" id="memo-save">저장</button>
      </div>
    </div>`;
    document.body.appendChild(ov);
    curOverlay = ov;

    const locsBox = ov.querySelector('#memo-locs');
    const prevEl = ov.querySelector('#memo-prev');
    const ta = ov.querySelector('#memo-ta');
    const delBtn = ov.querySelector('#memo-del');
    let origVal = '';

    function renderLocs(){
      if (!locsBox) return;
      locsBox.innerHTML = locs.map(l => {
        const m = getMemo(keyOf(l.line));
        return `<button type="button" class="memo-loc${l.line === curLine ? ' on' : ''}" data-mloc="${escStr(l.line)}" title="${escStr(l.text)}">${m ? '<span class="mdot"></span>' : ''}<span>${escStr(l.chipLabel)}</span></button>`;
      }).join('');
      const onBtn = locsBox.querySelector('.memo-loc.on');
      if (onBtn && onBtn.scrollIntoView) onBtn.scrollIntoView({inline: 'nearest', block: 'nearest'});
    }

    function loadLoc(ln){
      curLine = ln;
      const loc = locs.find(l => l.line === ln) || locs[0];
      const m = getMemo(keyOf(ln));
      origVal = m ? m.text : '';
      prevEl.textContent = loc ? loc.text : '';
      ta.value = origVal;
      delBtn.hidden = !m;
      renderLocs();
    }

    function persistCurrent(){
      const val = ta.value.replace(/\r\n/g, '\n').trim();
      if (val !== origVal && val){
        setMemo(keyOf(curLine), val);
        origVal = val;
        refreshAll();
      }
    }

    loadLoc(curLine);
    setTimeout(() => ta.focus(), 0);

    ov.addEventListener('click', e => {
      if (e.target === ov || e.target.closest('#memo-x') || e.target.closest('#memo-cancel')){
        closeOverlay();
        return;
      }
      const locBtn = e.target.closest('[data-mloc]');
      if (locBtn){
        const nextLine = locBtn.dataset.mloc;
        if (nextLine !== curLine){
          persistCurrent();
          loadLoc(nextLine);
          ta.focus();
        }
        return;
      }
      if (e.target.closest('#memo-save')){
        const val = ta.value.replace(/\r\n/g, '\n').trim();
        if (!val && !getMemo(keyOf(curLine))){
          closeOverlay();
          return;
        }
        setMemo(keyOf(curLine), val);
        closeOverlay();
        refreshAll();
        if (typeof toast === 'function') toast(val ? '암기팁을 저장했습니다.' : '암기팁을 삭제했습니다.');
        return;
      }
      if (e.target.closest('#memo-del')){
        setMemo(keyOf(curLine), '');
        closeOverlay();
        refreshAll();
        if (typeof toast === 'function') toast('암기팁을 삭제했습니다.');
      }
    });

    ta.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter'){
        e.preventDefault();
        ov.querySelector('#memo-save').click();
      }
    });
  }

  async function jumpToMemo(item){
    closeOverlay();
    if (typeof showTab === 'function') showTab('read');
    if (typeof loadLaw === 'function'){
      try { await loadLaw(item.law); } catch (e) { if (typeof toast === 'function') toast('규정을 불러오지 못했습니다.'); return; }
    }
    const ref = `${item.kind}|${item.law}:${item.no}`;
    if (typeof goRef === 'function') await goRef(ref);
    if (item.kind === 'a' && item.line){
      setTimeout(() => {
        const artEl = document.getElementById(`a-${item.law}:${item.no}`);
        const lnEl = artEl && [...artEl.querySelectorAll('.ln[data-mln]')].find(el => el.dataset.mln === item.line);
        if (lnEl){
          lnEl.scrollIntoView({behavior: 'smooth', block: 'center'});
          lnEl.classList.remove('flash'); void lnEl.offsetWidth; lnEl.classList.add('flash');
        }
      }, 120);
    }
  }

  function openMemoList(initLaw){
    let filterLaw = initLaw || '전체', q = '';
    closeOverlay();
    const ov = document.createElement('div');
    ov.className = 'memo-ov';
    ov.innerHTML = `<div class="memo-dlg" role="dialog" aria-modal="true" aria-labelledby="memo-list-t">
      <div class="memo-dh">
        <b id="memo-list-t">내 암기팁 모아보기</b>
        <button type="button" class="memo-x" id="memo-x" title="닫기 (Esc)" aria-label="닫기">✕</button>
      </div>
      <div class="memo-db">
        <input type="search" class="memo-search" id="memo-list-q" placeholder="암기팁이나 조문 검색…" aria-label="암기팁 검색">
        <div class="memo-filters" id="memo-list-f" role="group" aria-label="법령 필터"></div>
        <div class="memo-cards" id="memo-list-cards"></div>
      </div>
      <div class="memo-df">
        <span class="grow small mute" id="memo-list-stat"></span>
        <button type="button" class="b-line" id="memo-cancel">닫기</button>
      </div>
    </div>`;
    document.body.appendChild(ov);
    curOverlay = ov;

    const qInp = ov.querySelector('#memo-list-q');
    const fBox = ov.querySelector('#memo-list-f');
    const cBox = ov.querySelector('#memo-list-cards');
    const stEl = ov.querySelector('#memo-list-stat');

    function drawList(){
      const all = allMemos();
      const laws = ['전체', ...new Set(all.map(x => x.law))];
      if (!laws.includes(filterLaw)) filterLaw = '전체';
      fBox.innerHTML = laws.map(l => {
        const cnt = l === '전체' ? all.length : all.filter(x => x.law === l).length;
        return `<button type="button" class="chip${filterLaw === l ? ' on' : ''}" data-mfl="${escStr(l)}" aria-pressed="${filterLaw === l}">${escStr(l)} (${cnt})</button>`;
      }).join('');
      const term = q.trim().toLowerCase();
      const shown = all.filter(x => (filterLaw === '전체' || x.law === filterLaw)
        && (!term || x.text.toLowerCase().includes(term) || targetLabel(x.kind, x.law, x.no, x.line).toLowerCase().includes(term)));
      stEl.textContent = `총 ${shown.length}개`;
      cBox.innerHTML = shown.length ? shown.map(x => `<div class="memo-card">
        <div class="memo-card-h">
          <span class="badge">${escStr(x.law)}</span>
          <span class="memo-card-loc">${escStr(targetLabel(x.kind, x.law, x.no, x.line).slice(x.law.length + 1))}</span>
        </div>
        <div class="memo-card-txt">${escStr(x.text)}</div>
        <div class="memo-card-acts">
          <button type="button" class="rc" data-mgo="${escStr(x.key)}">원문 이동</button>
          <button type="button" class="rc" data-mpeek="${escStr(x.key)}">패널 보기</button>
          <button type="button" class="rc" data-medit="${escStr(x.key)}">수정</button>
        </div>
      </div>`).join('') : '<p class="small mute" style="text-align:center;margin:16px 0">등록된 암기팁이 없습니다. 회독 화면에서 회독 버튼을 길게 누르거나(우클릭) 항·호 번호를 눌러 추가해 보세요.</p>';
    }

    drawList();

    qInp.addEventListener('input', () => { q = qInp.value; drawList(); });
    ov.addEventListener('click', e => {
      if (e.target === ov || e.target.closest('#memo-x') || e.target.closest('#memo-cancel')){ closeOverlay(); return; }
      const fl = e.target.closest('[data-mfl]');
      if (fl){ filterLaw = fl.dataset.mfl; drawList(); return; }
      const goBtn = e.target.closest('[data-mgo]');
      if (goBtn){
        const it = allMemos().find(x => x.key === goBtn.dataset.mgo);
        if (it) jumpToMemo(it);
        return;
      }
      const pkBtn = e.target.closest('[data-mpeek]');
      if (pkBtn){
        const p = parseKey(pkBtn.dataset.mpeek);
        closeOverlay();
        if (typeof openPeek === 'function') openPeek(`${p.kind}|${p.law}:${p.no}`);
        return;
      }
      const edBtn = e.target.closest('[data-medit]');
      if (edBtn){
        const p = parseKey(edBtn.dataset.medit);
        openMemoEditor(p.kind, p.law, p.no, p.line);
      }
    });
  }

  /* ── 전역 클릭 처리 ── */
  document.addEventListener('click', e => {
    const t = e.target;
    if (!t || !t.closest) return;

    const allBtn = t.closest('#btn-memo-all, .memo-find-all');
    if (allBtn){ openMemoList(); return; }

    const editBtn = t.closest('[data-medit]');
    if (editBtn && !editBtn.closest('.memo-ov')){
      e.preventDefault(); e.stopPropagation();
      const p = parseKey(editBtn.dataset.medit);
      openMemoEditor(p.kind, p.law, p.no, p.line);
      return;
    }

    const pinBtn = t.closest('[data-mpin]');
    if (pinBtn){
      e.preventDefault(); e.stopPropagation();
      const p = parseKey(pinBtn.dataset.mpin);
      const art = pinBtn.closest('.art');
      const masked = art && art.closest('#r-body') && ['1', '2', '3'].includes(document.body.dataset.rd || '');
      const note = art && [...art.querySelectorAll('.memo-note')].find(n => n.dataset.mkey === pinBtn.dataset.mpin);
      if (masked && note && !note.classList.contains('peek')){
        note.classList.add('peek');
        layoutMemoRail(art);
        return;
      }
      openMemoEditor(p.kind, p.law, p.no, p.line);
      return;
    }

    const tgtBtn = t.closest('[data-medit-target]');
    if (tgtBtn){
      e.preventDefault(); e.stopPropagation();
      const [kind, rest] = tgtBtn.dataset.meditTarget.split('|');
      const [law, no] = parseArtIdKey(rest || '');
      openMemoEditor(kind, law, no, '');
      return;
    }

    /* 가리기 모드 접힘 펼치기 / 모바일 1줄 요약 펼치기 */
    const noteEl = t.closest('.memo-note');
    if (noteEl && !t.closest('.memo-edit')){
      const inRead = !!noteEl.closest('#r-body') && ['1', '2', '3'].includes(document.body.dataset.rd || '');
      const pk = document.getElementById('pk');
      const inPk = !!noteEl.closest('#pk-body') && pk && ['1', '2', '3'].includes(pk.dataset.pkrd || '');
      if (inRead || inPk){
        noteEl.classList.toggle('peek');
        const art = noteEl.closest('.art');
        if (art) layoutMemoRail(art);
        return;
      }
      if (typeof matchMedia === 'function' && matchMedia('(max-width:640px)').matches && noteEl.querySelector('.memo-sub')){
        noteEl.classList.toggle('mob-open');
        return;
      }
    }

    /* 줄 앞 번호(.lno) 클릭 → 해당 줄 암기팁 편집 (드래그 선택 중일 때는 무시) */
    const lno = t.closest('.lno');
    if (lno && !t.closest('.b, .xr')){
      const sel = typeof getSelection === 'function' ? getSelection() : null;
      if (sel && String(sel).trim()) return;
      const ln = lno.closest('.ln[data-mln]');
      if (!ln) return;
      const art = ln.closest('#r-body .art[id^="a-"]');
      if (art && !art.classList.contains('skip')){
        const [law, no] = parseArtIdKey(art.id.slice(2));
        openMemoEditor('a', law, no, ln.dataset.mln);
        return;
      }
      const pkArt = ln.closest('#pk-body .pk-art');
      if (pkArt && typeof PK !== 'undefined' && PK.stack && PK.stack.length){
        const x = PK.stack[PK.stack.length - 1] || '';
        if (x.startsWith('a|')){
          const [law, no] = parseArtIdKey(x.slice(2));
          openMemoEditor('a', law, no, ln.dataset.mln);
        }
      }
    }
  });

  /* ── PC 레일 메모 ↔ 원문 줄 상호 하이라이트 ── */
  function setPairHover(el, on){
    if (!el || !el.closest) return;
    const note = el.closest('.memo-rail .memo-note');
    if (note){
      note.classList.toggle('memo-hl', on);
      const art = note.closest('.art'), trg = note.dataset.mtarget || '';
      if (art && trg){
        const ln = [...art.querySelectorAll('.ln[data-mln]')].find(x => x.dataset.mln === trg);
        if (ln) ln.classList.toggle('memo-hl', on);
      }
      return;
    }
    const ln = el.closest('.art.memo-rail-on .ln.has-memo[data-mln]');
    if (ln){
      ln.classList.toggle('memo-hl', on);
      const art = ln.closest('.art'), k = ln.dataset.mln;
      const pair = art && [...art.querySelectorAll('.memo-rail .memo-note')].find(x => x.dataset.mtarget === k);
      if (pair) pair.classList.toggle('memo-hl', on);
    }
  }
  document.addEventListener('mouseover', e => setPairHover(e.target, true));
  document.addEventListener('mouseout', e => setPairHover(e.target, false));

  /* ── 폭·분할·가리기 모드 변화에 따라 PC 레일 ↔ 인라인 자동 전환 ── */
  let observedBody = null, ro = null;
  function ensureReadObserver(){
    const body = document.getElementById('r-body');
    if (!body || body === observedBody || typeof ResizeObserver === 'undefined') return;
    observedBody = body;
    if (!ro) ro = new ResizeObserver(() => scheduleRailLayout());
    ro.disconnect();
    ro.observe(body);
  }
  window.addEventListener('resize', scheduleRailLayout, {passive: true});
  if (typeof MutationObserver !== 'undefined'){
    new MutationObserver(() => scheduleRailLayout()).observe(document.body, {attributes: true, attributeFilter: ['class', 'data-rd']});
  }

  function refreshAll(){
    try { paintReadMemos(); } catch (e) { console.warn(e); }
    try { paintTocMemos(); } catch (e) { console.warn(e); }
    try { paintPeekMemos(); } catch (e) { console.warn(e); }
    try { paintExamMemo(); } catch (e) { console.warn(e); }
    try { paintQuizMemo(); } catch (e) { console.warn(e); }
    try { paintBtMemo(); } catch (e) { console.warn(e); }
  }

  /* ── 기존 렌더 함수 연결 ── */
  if (typeof drawRead === 'function'){
    const _drawRead = drawRead;
    drawRead = function(){
      const r = _drawRead.apply(this, arguments);
      try { ensureReadObserver(); paintReadMemos(); } catch (e) { console.warn(e); }
      try { paintTocMemos(); } catch (e) { console.warn(e); }
      return r;
    };
  }
  if (typeof setMode === 'function'){
    const _setMode = setMode;
    setMode = function(){
      const r = _setMode.apply(this, arguments);
      scheduleRailLayout();
      return r;
    };
  }
  if (typeof syncToc === 'function'){
    const _syncToc = syncToc;
    syncToc = function(){
      const r = _syncToc.apply(this, arguments);
      try { paintTocMemos(); } catch (e) { console.warn(e); }
      return r;
    };
  }
  if (typeof renderPeek === 'function'){
    const _renderPeek = renderPeek;
    renderPeek = async function(){
      await _renderPeek.apply(this, arguments);
      try { paintPeekMemos(); } catch (e) { console.warn(e); }
    };
  }
  if (typeof drawX === 'function'){
    const _drawX = drawX;
    drawX = function(){
      const r = _drawX.apply(this, arguments);
      try { paintExamMemo(); } catch (e) { console.warn(e); }
      return r;
    };
  }
  if (typeof drawCard === 'function'){
    const _drawCard = drawCard;
    drawCard = function(){
      const r = _drawCard.apply(this, arguments);
      try { if (typeof Q !== 'undefined' && Q.sess && Q.studyView) paintQuizMemo(); } catch (e) { console.warn(e); }
      return r;
    };
  }
  if (typeof reveal === 'function'){
    const _reveal = reveal;
    reveal = function(){
      const r = _reveal.apply(this, arguments);
      try { paintQuizMemo(); } catch (e) { console.warn(e); }
      return r;
    };
  }
  if (typeof btRecord === 'function'){
    const _btRecord = btRecord;
    btRecord = function(){
      const r = _btRecord.apply(this, arguments);
      try { paintBtMemo(); } catch (e) { console.warn(e); }
      return r;
    };
  }
  if (typeof findIndex === 'function'){
    const _findIndex = findIndex;
    let lastUpd = null;
    findIndex = function(){
      const curUpd = (typeof S !== 'undefined' && S.upd) || 0;
      if (lastUpd !== null && curUpd !== lastUpd && typeof F !== 'undefined') F.idx = null;
      lastUpd = curUpd;
      const res = _findIndex.apply(this, arguments);
      if (Array.isArray(res)){
        res.forEach(d => {
          if (d.k !== 'law' || d._memoPatched) return;
          d._memoPatched = 1;
          if (d.ref && d.ref.startsWith('b|')){
            const m = getMemo(d.ref);
            if (m && m.text) d.x += '\n[암기팁] ' + m.text;
          } else if (d.a && d.a.law && d.a.no){
            const ms = memosForTarget('a', d.a.law, d.a.no);
            if (ms.length) d.x += '\n' + ms.map(m => '[암기팁] ' + m.text).join('\n');
          }
        });
      }
      return res;
    };
  }
  if (typeof findRun === 'function'){
    const _findRun = findRun;
    findRun = function(){
      const r = _findRun.apply(this, arguments);
      try {
        const out = document.getElementById('f-out');
        if (out && !out.querySelector('.memo-find-bar')){
          const n = allMemos().length;
          const bar = document.createElement('div');
          bar.className = 'memo-find-bar';
          bar.innerHTML = `<span class="small mute">조문·항·별표에 적은 암기팁도 함께 검색됩니다.</span>
            <button type="button" class="memo-all-btn memo-find-all">${SVG.note}<span>내 암기팁 ${n}개 모아보기</span></button>`;
          out.prepend(bar);
        }
      } catch (e) { console.warn(e); }
      return r;
    };
  }

  /* 원격 동기화로 기록이 갱신되면 화면의 메모도 함께 반영 */
  if (typeof applyRemote === 'function'){
    const _applyRemote = applyRemote;
    applyRemote = function(){
      const r = _applyRemote.apply(this, arguments);
      try { if (typeof F !== 'undefined') F.idx = null; } catch (e) {}
      setTimeout(refreshAll, 0);
      return r;
    };
  }

  return {
    get: getMemo,
    set: setMemo,
    all: allMemos,
    forTarget: memosForTarget,
    openEditor: openMemoEditor,
    openList: openMemoList,
    refresh: refreshAll,
    layoutRails: layoutAllRails,
    assignLineKeys,
    rawLinesOf,
  };
})();
