/* ═════════ 복습 카드·뻥뚫 타 조문 참조 자동 표시 (card-ref.js) ═════════
   문제 본문 안에 다른 조문·별표(예: '본 운영규정 제18조제2호', '「직원 운영규정」 제28조')가 인용되면
   1) 자기 조문을 제외한 타 조문 참조를 클릭 링크(.xr → #pk 참조 패널)로 바꾸고
   2) 질문(또는 뻥뚫 지문) 바로 아래에 해당 조문·항·호의 원문을 발췌해 보여 준다(정답 스포일러는 □ 마스킹). */
const CARDREF = (() => {
  const ICON_BOOK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/></svg>';

  const escStr = s => (typeof esc === 'function' ? esc(s) : String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])));
  const rxEscStr = s => (typeof rxEsc === 'function' ? rxEsc(s) : String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

  function refLawFromPre(pre, def, fullBefore){
    if (/(?:^|[^가-힣])부칙(?:\s*(?:<[^>]{0,60}>|\([^)]{0,60}\)))?(?:\s*의)?\s*$/.test(pre)) return null;
    let m = pre.match(/[「｢]([^」｣]{1,35})[」｣]\s*\(?\s*$/);
    if (m){
      const key = m[1].replace(/^대한적십자사\s*/, '').replace(/\s+/g, '');
      return (typeof LAW_ALIAS !== 'undefined' && LAW_ALIAS.get(key)) || null;
    }
    if (/(?:^|[^가-힣])(?:본|이)\s*(?:운영규정|시행규칙|규정|규약|정관|법)\s*$/.test(pre)) return def || null;
    if (/(?:^|[^가-힣])(?:같은|동)\s*(?:법|시행령|영|시행규칙|규칙|규정)\s*$/.test(pre)){
      if (fullBefore && typeof LAW_ALIAS !== 'undefined'){
        const all = [...fullBefore.matchAll(/[「｢]([^」｣]{1,35})[」｣]/g)];
        if (all.length){
          const k = all[all.length - 1][1].replace(/^대한적십자사\s*/, '').replace(/\s+/g, '');
          if (LAW_ALIAS.has(k)) return LAW_ALIAS.get(k);
        }
      }
      return null;
    }
    if (def === '정관' && /(?:^|[^가-힣])법\s*$/.test(pre)) return '조직법';
    m = pre.match(/(?:^|[^가-힣])(조직법|정관|직원\s*운영규정|직원\s*보수\s*운영규정|운영규정|인사관리\s*시행규칙|보수\s*운영규정|재무규정|여비규정|감사\s*운영규정|국제인도법|규약)\s*$/);
    if (m){
      const clean = m[1].replace(/\s+/g, '');
      if (clean === '운영규정' && def && def !== '운영규정') return null;
      return (typeof LAW_ALIAS !== 'undefined' && LAW_ALIAS.get(clean)) || null;
    }
    if (/[」｣]\s*\(?\s*$/.test(pre)) return null;
    if (/[가-힣·ㆍ․․]+(?:\s*(?:법률|법|시행령|시행규칙|규정|규칙|협약|헌장|행동강령|행위기준))\s*\(?\s*$/.test(pre)) return null;
    return def || null;
  }

  function makeMatcher(){
    return new RegExp(typeof XRE2 !== 'undefined' ? XRE2.source : '(인사서식|별표)(?:\\s*(?:제\\s*)?(\\d+)\\s*호?(?:\\s*의\\s*(\\d+)(?=[에와과의을를이가는은도로,.)\\s]|$))?)?|(?:제\\s*|(?<![\\d.가-힣])(?=\\d+\\s*조(?:\\s*의\\s*\\d+|\\s*(?:제\\s*)?\\d+\\s*(?:항|호)|\\s*[①-⑳]|\\s*(?:의\\s*규정|에\\s*(?:따|의|서\\s*정)))))(\\d+)\\s*조(?:\\s*의\\s*(\\d+))?(?:\\s*(?:제\\s*)?\\d+\\s*항(?:\\s*(?:제\\s*)?\\d+\\s*호(?:\\s*의\\s*\\d+)?(?:\\s*[가-힣]목)?|\\s*[a-zA-Z]+\\)|\\s*[가-힣]목)?|\\s*(?:제\\s*)?\\d+\\s*호(?:\\s*의\\s*\\d+)?(?:\\s*[가-힣]목)?|\\s*[①-⑳](?:\\s*(?:제\\s*)?\\d+\\s*호)?)?|제\\s*(\\d+)\\s*호(?:\\s*의\\s*(\\d+)(?=[에와과의을를이가는은도로,.)\\s]|$))?', 'g');
  }

  const CHAIN_RE = /^\s*(?:까지)?\s*(?:및|또는|내지|부터|~|∼|,|·)\s*$/;
  function parseMatchesInText(t, defLaw, selfSet, startOffset){
    const re = makeMatcher();
    re.lastIndex = startOffset || 0;
    const hits = [];
    let m, prev = null, prevArt = null;
    while ((m = re.exec(t))){
      let key = '', kind = '', law = '';
      if (m[6]){
        prevArt = null;
        if (!prev || !/^\s*(?:내지|~|∼|및|,)\s*$/.test(t.slice(prev.end, m.index))) continue;
        law = prev.law; kind = 'b';
        key = law + ':' + (prev.pfx === '인사서식' ? '서' : '') + m[6] + (m[7] ? '의' + m[7] : '');
        if (typeof XB === 'undefined' || !XB.has(key)) continue;
      } else {
        const chained = !!(m[4] && prevArt && CHAIN_RE.test(t.slice(prevArt.end, m.index)));
        if (chained){
          law = prevArt.law;
          prevArt = { end: m.index + m[0].length, law };
        } else {
          law = refLawFromPre(t.slice(Math.max(0, m.index - 60), m.index), defLaw, t.slice(0, m.index));
          prevArt = m[4] ? { end: m.index + m[0].length, law } : null;
        }
        if (!law){ prev = null; continue; }
        if (m[1]){
          prevArt = null;
          if (m[1] === '인사서식' && !m[2]){ prev = null; continue; }
          if (m[1] === '별표' && !m[2] && typeof XB !== 'undefined' && XB.has(law + ':2')){ prev = null; continue; }
          kind = 'b';
          key = law + ':' + (m[1] === '인사서식' ? '서' : '') + (m[2] || 1) + (m[3] ? '의' + m[3] : '');
          if (typeof XB !== 'undefined' && !XB.has(key)){
            const al = typeof XB_ALIAS !== 'undefined' ? XB_ALIAS.get(key) : null;
            if (!al || !XB.has(al)){ prev = null; continue; }
            key = al;
          }
        } else {
          key = law + ':' + m[4] + (m[5] ? '의' + m[5] : '');
          kind = 'a';
          if (typeof XA !== 'undefined' && !XA.has(key)){ prev = null; continue; }
        }
      }
      if (kind === 'a' && selfSet && selfSet.has(key)){
        prev = null;
        continue;
      }
      const sub = m[4] ? m[0].replace(/^(?:제\s*)?\d+\s*조(?:\s*의\s*\d+)?\s*/, '').trim() : '';
      const [, no] = key.split(':');
      hits.push({
        start: m.index,
        end: m.index + m[0].length,
        raw: m[0],
        kind, key, law, no, sub,
        x: kind + '|' + key,
      });
      prev = kind === 'b' ? {end: m.index + m[0].length, law, pfx: m[1] || (prev && prev.pfx)} : null;
    }
    return hits;
  }

  function linkifyContainer(el, defLaw, selfSet, skipHead){
    if (!el) return [];
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (w.nextNode()){
      const n = w.currentNode;
      if (!n.parentElement || n.parentElement.closest('.b, .xr, .q-blank, .bt-in, .bt-tap, .slot-field, .amend, .memo-note, .q-ref-box')) continue;
      nodes.push(n);
    }
    const collected = [];
    let isFirst = true;
    nodes.forEach(n => {
      const t = n.nodeValue;
      let startOffset = 0;
      if (isFirst && skipHead){
        const hm = t.match(/^【[^】]+】\s*/);
        if (hm) startOffset = hm[0].length;
      }
      isFirst = false;
      const hits = parseMatchesInText(t, defLaw, selfSet, startOffset);
      if (!hits.length) return;
      const frag = document.createDocumentFragment();
      let last = 0;
      hits.forEach(h => {
        frag.appendChild(document.createTextNode(t.slice(last, h.start)));
        const sp = document.createElement('span');
        sp.className = 'xr';
        sp.dataset.x = h.x;
        if (h.sub) sp.dataset.sub = h.sub;
        sp.title = '누르면 참조 조문 열기';
        sp.textContent = h.raw;
        frag.appendChild(sp);
        last = h.end;
        collected.push(h);
      });
      frag.appendChild(document.createTextNode(t.slice(last)));
      n.parentNode.replaceChild(frag, n);
    });
    return dedupeRefs(collected);
  }

  function dedupeRefs(refs){
    const seen = new Set(), out = [];
    refs.forEach(r => {
      const sig = `${r.x}|${r.sub || ''}`;
      if (seen.has(sig)) return;
      seen.add(sig);
      out.push(r);
    });
    return out;
  }

  /* ── 발췌 원문 추출 ── */
  function cleanLineText(el){
    const cl = el.cloneNode(true);
    cl.querySelectorAll('.amend, .ln-madd').forEach(x => x.remove());
    return cl.textContent.replace(/\s+/g, ' ').trim();
  }

  function extractSubFromArticle(a, sub){
    const tmp = document.createElement('div');
    tmp.innerHTML = a.html || '';
    const lns = [...tmp.querySelectorAll('.ln')];
    if (!lns.length) return '';

    if (sub){
      const mh = sub.match(/(?:제\s*)?(\d+)\s*항/);
      const mp = sub.match(/[①-⑳]/);
      const ma = sub.match(/([a-zA-Z]+\))(?:\s|$)/);
      const mho = sub.match(/(?:제\s*)?(\d+)\s*호(?:\s*의\s*(\d+))?/);
      const mmok = sub.match(/([가-힣])\s*목/);
      const hasCir = lns.some(el => /^\s*[①-⑳]/.test(el.textContent));
      const hasNumPara = !hasCir && /^\s*1\.(?!\d)/.test(lns[0].textContent);
      let i0 = 0, hitIdx = -1, hoIdx = -1;
      if (mh || mp){
        const cir = mh ? '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳'[+mh[1] - 1] : mp[0];
        let idx = cir ? lns.findIndex(el => new RegExp('^\\s*' + cir).test(el.textContent)) : -1;
        if (idx < 0 && hasNumPara && mh) idx = lns.findIndex(el => new RegExp('^\\s*' + mh[1] + '\\.(?!\\d)').test(el.textContent));
        if (idx >= 0){ i0 = idx; if (!ma && !mho && !mmok) hitIdx = idx; }
      }
      if (hitIdx < 0 && ma){
        const reA = new RegExp('(?:^|\\s)' + ma[1].replace(')', '\\)') + '(?=\\s)');
        const reStop = hasNumPara ? /^\s*(?:\d+\.(?!\d)|[①-⑳])/ : /^\s*[①-⑳]/;
        for (let i = i0; i < lns.length; i++){
          if (i > i0 && (mh || mp) && reStop.test(lns[i].textContent)) break;
          if (reA.test(lns[i].textContent)){ hitIdx = i; break; }
        }
      }
      if (hitIdx < 0 && mho){
        const hoNo = mho[1] + (mho[2] ? '의' + mho[2] : '');
        const reHo = new RegExp('^\\s*' + hoNo + '\\.(?!\\d)');
        for (let i = i0; i < lns.length; i++){
          if (i > i0 && (mh || mp) && /^\s*[①-⑳]/.test(lns[i].textContent)) break;
          if (reHo.test(lns[i].textContent)){
            hoIdx = i;
            if (!mmok) hitIdx = i;
            break;
          }
        }
      }
      if (hitIdx < 0 && mmok){
        const start = hoIdx >= 0 ? hoIdx + 1 : i0;
        const reM = new RegExp('^\\s*' + mmok[1] + '\\.');
        for (let i = start; i < lns.length; i++){
          if (hoIdx >= 0 && /^\s*(?:\d+(?:의\d+)?\.|[①-⑳])/.test(lns[i].textContent)) break;
          if (hoIdx < 0 && i > i0 && (mh || mp) && /^\s*[①-⑳]/.test(lns[i].textContent)) break;
          if (reM.test(lns[i].textContent)){ hitIdx = i; break; }
        }
        if (hitIdx < 0 && hoIdx >= 0) hitIdx = hoIdx;
      }
      if (hitIdx >= 0){
        const parts = [cleanLineText(lns[hitIdx])];
        /* 호/항 바로 아래 딸린 목이나 세목이 짧으면 1~2줄 덧붙임 */
        for (let j = hitIdx + 1; j < lns.length && parts.join(' ').length < 180; j++){
          const nx = cleanLineText(lns[j]);
          if (/^(?:[①-⑳]|\d+\.)/.test(nx)) break;
          if (/^(?:[가-힣]\.|[a-zA-Z]+\)|\d+\)|[-·])/.test(nx)) parts.push(nx);
          else break;
        }
        return parts.join(' ');
      }
    }

    return lns.slice(0, 3).map(cleanLineText).filter(Boolean).join(' ');
  }

  function censorText(txt, answers){
    let out = String(txt || '');
    (answers || []).forEach(ans => {
      const a = String(ans || '').replace(/\s+/g, ' ').trim();
      const compact = a.replace(/\s+/g, '');
      if (compact.length < 2 || /^\d+$/.test(compact)) return;
      const mask = typeof blankMark === 'function' ? blankMark(a) : '□'.repeat([...compact].length);
      const pattern = [...a].map(ch => /\s/.test(ch) ? '\\s*' : rxEscStr(ch)).join('\\s*');
      try {
        out = out.replace(new RegExp(pattern, 'g'), mask);
      } catch (e) {}
    });
    return out;
  }

  async function resolveRefSnippet(r, answers){
    if (r.kind === 'b'){
      try { if (typeof loadLaw === 'function') await loadLaw(r.law); } catch (e) {}
      const bLbl = typeof byeolLabel === 'function' ? byeolLabel(r.no) : ('별표 ' + r.no);
      let summary = '';
      if (typeof byeolHtml === 'function'){
        const bh = byeolHtml(r.law, r.no);
        if (bh){
          const d = document.createElement('div');
          d.innerHTML = bh;
          const chap = d.querySelector('.chap');
          if (chap){
            chap.querySelectorAll('.amend, .chap-rc').forEach(x => x.remove());
            summary = chap.textContent.replace(/\s+/g, ' ').trim();
          }
          const ln = [...d.querySelectorAll('.ln')].find(el => !el.closest('td'));
          if (ln){
            const t = cleanLineText(ln);
            if (t) summary = summary ? summary + ' — ' + t : t;
          }
        }
      }
      return {
        label: censorText(`${r.law} ${bLbl}`, answers),
        text: censorText(summary || '별표 원문을 눌러 확인하세요.', answers),
        ref: r,
      };
    }

    const a = typeof artLookup === 'function' ? await artLookup(r.law, r.no) : null;
    const artNo = typeof nl === 'function' ? nl(r.no) : ('제' + r.no + '조');
    const title = a && a.title ? `(${a.title})` : '';
    const subTxt = r.sub ? ' ' + r.sub : '';
    const label = `${r.law} ${artNo}${title}${subTxt}`;
    const snippet = a ? extractSubFromArticle(a, r.sub) : '';
    return {
      label: censorText(label, answers),
      text: censorText(snippet || '눌러서 조문 원문을 확인하세요.', answers),
      ref: r,
    };
  }

  function renderRefBox(anchorEl, refs, answers, isAlive){
    if (!anchorEl || !refs.length) return;
    Promise.all(refs.slice(0, 4).map(r => resolveRefSnippet(r, answers))).then(items => {
      if (!anchorEl.isConnected || (isAlive && !isAlive())) return;
      const host = anchorEl.parentElement;
      if (host) host.querySelectorAll('.q-ref-box').forEach(n => n.remove());
      const box = document.createElement('div');
      box.className = 'q-ref-box';
      box.innerHTML = `
        <div class="q-ref-top">
          <span class="q-ref-lab">${ICON_BOOK}<span>참고 조문 (원문에서 보기)</span></span>
        </div>
        <div class="q-ref-list">${items.map((it, idx) => {
          const long = it.text.length > 170;
          return `<div class="q-ref-item">
            <div class="q-ref-h">
              <button type="button" class="q-ref-btn xr" data-x="${escStr(it.ref.x)}"${it.ref.sub ? ` data-sub="${escStr(it.ref.sub)}"` : ''}>${escStr(it.label)} ↗</button>
            </div>
            <div class="q-ref-t${long ? ' clamp' : ''}" data-qreft="${idx}">${escStr(it.text)}</div>
            ${long ? `<button type="button" class="q-ref-more" data-qrefmore="${idx}">더 보기</button>` : ''}
          </div>`;
        }).join('')}</div>`;
      anchorEl.after(box);
    }).catch(e => console.warn(e));
  }

  /* ── 복습 카드(#p-quiz) 연동 ── */
  function cardSelfSet(c){
    const set = new Set();
    if (!c) return set;
    if (c.art) set.add(c.art);
    if (typeof cardArts === 'function') (cardArts(c) || []).forEach(k => set.add(k));
    if (typeof srcArts === 'function') (srcArts(c.src) || []).forEach(x => set.add(x.law + ':' + x.no));
    return set;
  }

  function cardDefLaw(c){
    if (!c) return '';
    if (c.art) return c.art.split(':')[0];
    const m = String(c.q || '').match(/^【([^\s】]+)/);
    if (m){
      const k = m[1].replace(/\s+/g, '');
      if (typeof LAW_ALIAS !== 'undefined' && LAW_ALIAS.has(k)) return LAW_ALIAS.get(k);
    }
    if (typeof srcLaw === 'function'){
      const sl = srcLaw(c.src);
      if (sl) return sl;
    }
    return '';
  }

  function enhanceQuizCard(){
    if (typeof Q === 'undefined' || !Q.sess) return;
    const c = Q.queue && Q.queue[Q.i];
    const qEl = document.querySelector('#p-quiz .card .q');
    if (!c || !qEl) return;
    const card = qEl.closest('.card');
    if (card) card.querySelectorAll('.q-ref-box').forEach(n => n.remove());

    const selfSet = cardSelfSet(c);
    const defLaw = cardDefLaw(c);
    const refs = linkifyContainer(qEl, defLaw, selfSet, true);
    if (!refs.length) return;

    const answers = (!Q.shown && !Q.studyView) ? [c.a].concat(c.alt || []) : [];
    const expectIdx = Q.i, expectId = c.id;
    renderRefBox(qEl, refs, answers, () => Q.sess && Q.i === expectIdx && Q.queue[Q.i] && Q.queue[Q.i].id === expectId);
  }

  /* ── 뻥뚫(#p-bt) 연동 ── */
  function enhanceBtArticle(){
    if (typeof BT === 'undefined' || !BT.sess || BT.done) return;
    const a = BT.queue && BT.queue[BT.i];
    const btArt = document.getElementById('bt-art');
    if (!a || !btArt) return;
    const card = btArt.closest('.card');
    if (card) card.querySelectorAll('.q-ref-box').forEach(n => n.remove());

    const selfSet = new Set([typeof artId === 'function' ? artId(a) : (a.law + ':' + a.no)]);
    const refs = linkifyContainer(btArt, a.law, selfSet, false);
    if (!refs.length) return;

    const answers = !BT.checked ? [...btArt.querySelectorAll('[data-ans]')].map(el => el.dataset.ans) : [];
    const expectIdx = BT.i, expectKey = a.law + ':' + a.no;
    renderRefBox(btArt, refs, answers, () => BT.sess && !BT.done && BT.i === expectIdx && BT.queue[BT.i] && (BT.queue[BT.i].law + ':' + BT.queue[BT.i].no) === expectKey);
  }

  /* ── 더 보기 토글 ── */
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-qrefmore]');
    if (!b) return;
    const box = b.closest('.q-ref-item');
    const txt = box && box.querySelector('.q-ref-t');
    if (!txt) return;
    const open = !txt.classList.toggle('clamp');
    b.textContent = open ? '접기' : '더 보기';
  });

  /* ── drawCard / drawBt 래핑 ── */
  if (typeof drawCard === 'function'){
    const _drawCard = drawCard;
    drawCard = function(){
      const r = _drawCard.apply(this, arguments);
      try { enhanceQuizCard(); } catch (e) { console.warn(e); }
      return r;
    };
  }
  if (typeof drawBt === 'function'){
    const _drawBt = drawBt;
    drawBt = function(){
      const r = _drawBt.apply(this, arguments);
      try { enhanceBtArticle(); } catch (e) { console.warn(e); }
      return r;
    };
  }

  return {enhanceQuizCard, enhanceBtArticle, parseMatchesInText, censorText};
})();
