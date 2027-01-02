/* ═════ 재무규정 예산 5구조·권한표 참조 연결 + 한자어 용어 툴팁 (fin-study.js) ═════
   1) 참조 패널 대조표 뷰: openPeek('tbl|25', fromPanel) 로 화면 이동 없이 25번 표를 #pk 에 연다.
   2) 재무규정 관련 19개 조문 회독·패널에 '📊 예산·권한표' 칩을 붙여 한 탭으로 표 참조.
   3) 조문별 한자가 다른 용어(이용 移用 vs 利用, 전용 轉用, 불용 不用, 부서 副署 등)에
      마우스오버·키보드 포커스·태블릿 탭 겸용 툴팁 연결.
   안전 원칙: textContent 원문 불변(한자는 CSS ::after 로만 표시), .b/.xr/.ihx/.amend 내부 미침범,
              가리기 모드(data-rd!="0" / data-pkrd!="0")에서는 한자·툴팁 모두 숨김 및 차단. */
(() => {
  const LAW = '재무규정';
  const FIN_BUDGET_ARTS = new Set([
    '3', '5', '12', '14', '15', '16',
    '17의3', '17의4', '17의5', '17의6',
    '18', '18의2', '19', '20', '21', '22', '23', '34', '58',
  ]);
  const FIN_TERMS = {
    iyong21: {
      arts: ['21'], match: '이용', hanja: '큰칸이동',
      title: '이용 · 큰 칸 이동(기관·장 간)',
      desc: "일상어 '사용/활용'이 아닙니다. 예산을 큰 칸(기관 간·각 장 간) 밖으로 옮겨 쓰는 것. 원칙 금지, 예외 중앙위원회 의결.",
      table: '25',
    },
    iyong17: {
      arts: ['17의5'], match: '이용', hanja: '자금융통',
      title: '자금의 이용 · 자금 융통·활용',
      desc: '제21조 예산 이용(큰 칸 이동)과 다른 말! 회장이 기관 재정상태를 평가해 적립금·보유자금을 기관 상호 간 일정기간 융통·활용하는 것.',
      table: '25',
    },
    jeonyong22: {
      arts: ['22'], match: '전용', hanja: '돌려쓰기',
      title: '전용 · 같은 장 안 돌려쓰기',
      desc: '같은 장 안에서 예산을 돌려 쓰는 것. 각 항·정책사업은 본사 승인, 각 목·단위사업은 기관장·소속기관장 자체(소속기관장은 사후 보고).',
      table: '25',
    },
    jeonyong58: {
      arts: ['58'], match: '전용', hanja: '기금돌려쓰기',
      title: '기금 전용 · 특별기금 돌려쓰기',
      desc: '회장이 재정운영상 필요 시 각 특별기금을 돌려 쓰는 것. 지정기부금 조성액 제외, 50% 초과 불가, 차기 운영위원회 보고.',
      table: '25',
    },
    buryong: {
      arts: ['26', '34'], match: '불용', hanja: '남은예산',
      title: '불용 · 못 쓰고 남은 예산',
      desc: "해당 회계연도에 다 쓰지 못하고 남아 마감·소멸된 예산 금액(불용액). 제34조 과년도지출의 '매 항' 상한선 기준.",
      table: '25',
    },
    yeoip: {
      arts: ['29'], match: '여입', hanja: '다시넣기',
      title: '여입 · 반납금 원래 과목에 다시 넣기',
      desc: '지출했던 돈이 반납되어 돌아올 때 원래 썼던 세출 과목으로 다시 돌려넣는 것. 결산 이후 반납금은 반납 연도 수입금 처리.',
    },
    jeondo: {
      arts: ['33'], match: '자금전도', hanja: '현금선보냄',
      title: '자금전도 · 현장 현금 먼저 보내기',
      desc: '계좌이체가 곤란한 현장(외국·선박·주부식·직영공사 등)에 현금을 미리 담당자에게 넘겨 직접 쓰게 하는 것.',
    },
    jeondo2: {
      arts: ['33'], match: '전도', hanja: '현금선보냄',
      title: '자금전도 · 현장 현금 먼저 보내기',
      desc: '현금을 미리 현장 담당자에게 넘겨주어 직접 지급하게 하는 것(①항 5가지 경우 한정).',
    },
    seongeup: {
      arts: ['33'], match: '선급금', hanja: '확정선불',
      title: '선급금 · 확정 금액 먼저 주기',
      desc: '금액은 확정됐으나 이행·검사 완료 전에 상대방에게 미리 지급하는 돈(선불).',
    },
    gaesan: {
      arts: ['33'], match: '개산급', hanja: '어림선불',
      title: '개산급 · 어림잡아 먼저 주고 사후 정산',
      desc: '최종 금액이 아직 미확정이라 어림잡아 먼저 주고 사후 정산하는 돈(여비·운임·용선료 등).',
    },
    gwanyeondo: {
      arts: ['34'], match: '과년도지출', hanja: '작년빚지급',
      title: '과년도지출 · 작년 미지급 빚 올해 예산 지급',
      desc: '작년(마감된 연도)에 확정된 미지급 채무를 올해(현년도) 세출예산에서 대신 지급하는 것. 소속년도 매 항 불용액 한도 내.',
      table: '25',
    },
    buseo53: {
      arts: ['53'], match: '부서', hanja: '확인서명',
      title: '부서 · 검사 후 함께 확인 서명',
      desc: "조직의 '부서(팀)'가 아닙니다! 재정감독이 결산서·재정보고서를 검사한 뒤 책임 확인 뜻으로 함께 서명하는 것.",
    },
  };

  /* 조문별 용어 후보 (긴 단어 우선 매칭) */
  const BY_ART = {};
  Object.entries(FIN_TERMS).forEach(([id, t]) => {
    t.arts.forEach(no => {
      (BY_ART[no] = BY_ART[no] || []).push({id, ...t});
    });
  });
  Object.values(BY_ART).forEach(list => list.sort((a, b) => b.match.length - a.match.length));

  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const isHideMode = el => {
    if (el && el.closest && el.closest('#pk')){
      const pk = document.getElementById('pk');
      return ((pk && pk.dataset.pkrd) || '0') !== '0';
    }
    return (document.body.dataset.rd || '0') !== '0';
  };

  /* 원문 textContent 를 오염시키지 않고 .b/.xr/.ihx/.amend 밖의 용어만 .fin-tip 으로 감싼다 */
  function tagTerms(scope, artNo){
    const list = BY_ART[String(artNo || '')];
    if (!scope || !list || !list.length) return;
    const re = new RegExp(list.map(t => escRe(t.match)).join('|'), 'g');
    const byWord = {};
    list.forEach(t => { if (!byWord[t.match]) byWord[t.match] = t; });
    const els = scope.matches && scope.matches('.ln, .art-t') ? [scope] : [...scope.querySelectorAll('.ln, .art-t')];
    els.forEach(el => {
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (w.nextNode()){
        const n = w.currentNode;
        if (!n.nodeValue || !re.test(n.nodeValue)) { re.lastIndex = 0; continue; }
        re.lastIndex = 0;
        if (n.parentElement && n.parentElement.closest('.b, .xr, .ihx, .fin-tip, .amend, button')) continue;
        nodes.push(n);
      }
      nodes.forEach(n => {
        const txt = n.nodeValue;
        re.lastIndex = 0;
        let last = 0, m, changed = false;
        const frag = document.createDocumentFragment();
        while ((m = re.exec(txt))){
          const term = byWord[m[0]];
          if (!term) continue;
          if (m.index > last) frag.appendChild(document.createTextNode(txt.slice(last, m.index)));
          const sp = document.createElement('span');
          sp.className = 'fin-tip';
          sp.tabIndex = 0;
          sp.dataset.finTip = term.id;
          sp.dataset.hanja = term.hanja;
          sp.title = `${term.title} — ${term.desc}`;
          sp.textContent = m[0];
          frag.appendChild(sp);
          last = m.index + m[0].length;
          changed = true;
        }
        if (!changed) return;
        if (last < txt.length) frag.appendChild(document.createTextNode(txt.slice(last)));
        n.parentNode.replaceChild(frag, n);
      });
    });
  }

  /* ── 플로팅 팝오버 툴팁 (마우스오버 + 포커스 + 태블릿 탭) ── */
  let pop = null, curAnchor = null, openedBy = '', openedAt = 0, hideTimer = null, showTimer = null;
  function ensurePop(){
    if (pop) return pop;
    pop = document.createElement('div');
    pop.className = 'fin-tip-pop';
    pop.setAttribute('role', 'tooltip');
    pop.hidden = true;
    pop.addEventListener('pointerenter', e => {
      if (e.pointerType === 'mouse' && hideTimer){ clearTimeout(hideTimer); hideTimer = null; }
    });
    pop.addEventListener('pointerleave', e => {
      if (e.pointerType === 'mouse') scheduleHide();
    });
    pop.addEventListener('click', e => {
      const btn = e.target.closest('[data-fin-tbl]');
      if (btn){
        const inPk = !!(curAnchor && curAnchor.closest('#pk'));
        hidePop();
        if (typeof openPeek === 'function') openPeek('tbl|' + btn.dataset.finTbl, inPk);
      }
    });
    document.body.appendChild(pop);
    return pop;
  }
  function positionPop(anchor){
    const p = ensurePop();
    const r = anchor.getBoundingClientRect();
    p.style.left = '12px';
    p.style.top = '12px';
    const pw = p.offsetWidth || 280;
    const ph = p.offsetHeight || 110;
    const vw = window.innerWidth, vh = window.innerHeight;
    let left = r.left + r.width / 2 - pw / 2;
    left = Math.max(12, Math.min(left, vw - pw - 12));
    let top = r.top - ph - 8;
    if (top < 12) top = r.bottom + 8;
    if (top + ph > vh - 12) top = Math.max(12, vh - ph - 12);
    p.style.left = Math.round(left) + 'px';
    p.style.top = Math.round(top) + 'px';
  }
  function showPop(anchor, by){
    if (!anchor || isHideMode(anchor)) { hidePop(); return; }
    const term = FIN_TERMS[anchor.dataset.finTip];
    if (!term) return;
    if (hideTimer){ clearTimeout(hideTimer); hideTimer = null; }
    const p = ensurePop();
    curAnchor = anchor;
    openedBy = by || 'hover';
    openedAt = Date.now();
    const tblBtn = term.table
      ? `<div class="fin-tip-act"><button type="button" class="fin-tbl-btn" data-fin-tbl="${esc(term.table)}">📊 예산·권한표 보기</button></div>`
      : '';
    p.innerHTML = `<div class="fin-tip-t">${esc(term.title)}</div><p class="fin-tip-d">${esc(term.desc)}</p>${tblBtn}`;
    p.hidden = false;
    positionPop(anchor);
  }
  function hidePop(){
    if (showTimer){ clearTimeout(showTimer); showTimer = null; }
    if (hideTimer){ clearTimeout(hideTimer); hideTimer = null; }
    if (pop) pop.hidden = true;
    curAnchor = null;
    openedBy = '';
  }
  function scheduleHide(){
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(hidePop, 180);
  }

  document.addEventListener('pointerenter', e => {
    if (e.pointerType !== 'mouse') return;
    const t = e.target.closest && e.target.closest('.fin-tip');
    if (!t || isHideMode(t)) return;
    if (showTimer) clearTimeout(showTimer);
    if (hideTimer){ clearTimeout(hideTimer); hideTimer = null; }
    showTimer = setTimeout(() => showPop(t, 'hover'), 60);
  }, true);
  document.addEventListener('pointerleave', e => {
    if (e.pointerType !== 'mouse') return;
    const t = e.target.closest && e.target.closest('.fin-tip');
    if (t && t === curAnchor && openedBy !== 'click') scheduleHide();
  }, true);
  document.addEventListener('focusin', e => {
    const t = e.target.closest && e.target.closest('.fin-tip');
    if (!t || isHideMode(t)) return;
    showPop(t, openedBy === 'click' && curAnchor === t ? 'click' : 'focus');
  });
  document.addEventListener('focusout', e => {
    if (e.target.closest && e.target.closest('.fin-tip') && openedBy !== 'click') scheduleHide();
  });
  document.addEventListener('click', e => {
    const tblBtn = e.target.closest('[data-fin-tbl]');
    if (tblBtn && !tblBtn.closest('.fin-tip-pop')){
      e.preventDefault(); e.stopPropagation();
      if (typeof openPeek === 'function') openPeek('tbl|' + tblBtn.dataset.finTbl, !!tblBtn.closest('#pk'));
      return;
    }
    const hideBtn = e.target.closest('[data-fintbl-hide]');
    if (hideBtn){
      const wrap = document.querySelector('#pk-body .pk-tbl');
      if (!wrap) return;
      const on = wrap.classList.toggle('hideall');
      wrap.querySelectorAll('.bk.rev').forEach(x => x.classList.remove('rev'));
      hideBtn.textContent = on ? '👁' : '🙈';
      hideBtn.title = on ? '정답 보기' : '정답 가리기';
      hideBtn.setAttribute('aria-pressed', String(on));
      return;
    }
    const goBtn = e.target.closest('[data-fintbl-go]');
    if (goBtn){
      const n = goBtn.dataset.fintblGo;
      if (typeof closePeek === 'function') closePeek();
      showTab('table');
      if (typeof tcatReveal === 'function') tcatReveal(n);
      const h = document.getElementById('table-' + n);
      if (h) setTimeout(() => { h.scrollIntoView({block: 'start'}); h.focus({preventScroll: true}); }, 60);
      return;
    }
    const pkBk = e.target.closest('#pk-body .pk-tbl .bk');
    if (pkBk){ pkBk.classList.toggle('rev'); return; }
    const tipBtn = e.target.closest('.rc-tip-btn');
    if (tipBtn){
      const wrap = tipBtn.closest('.rc-tip');
      const pane = wrap && wrap.querySelector('.rc-tip-pane');
      if (!pane) return;
      const open = pane.hidden;
      pane.hidden = !open;
      tipBtn.classList.toggle('on', open);
      tipBtn.setAttribute('aria-expanded', String(open));
      return;
    }
    const tip = e.target.closest('.fin-tip');
    if (tip){
      if (isHideMode(tip)) return;
      e.preventDefault();
      if (pop && !pop.hidden && curAnchor === tip){
        if (openedBy === 'click') hidePop();
        else openedBy = 'click';
      } else showPop(tip, 'click');
      return;
    }
    if (pop && !pop.hidden && !e.target.closest('.fin-tip-pop')) hidePop();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && pop && !pop.hidden) hidePop();
  });
  window.addEventListener('scroll', () => {
    if (!pop || pop.hidden) return;
    if (Date.now() - openedAt < 250 && curAnchor) positionPop(curAnchor);
    else hidePop();
  }, {passive: true});
  window.addEventListener('resize', () => { if (pop && !pop.hidden) hidePop(); });

  /* ── 참조 패널 대조표 뷰 ('tbl|<번호>') ── */
  function renderTablePeek(n){
    const box = $('#pk-body'), ti = $('#pk-ti'), tools = $('#pk-tools');
    $('#pk-back').textContent = PK.stack.length > 1 ? `← ${PK.stack.length - 1}` : '←';
    const tmp = document.createElement('div');
    tmp.innerHTML = D.tableHtml || '';
    const h = tmp.querySelector(`#table-${n}`);
    const sec = h && h.closest('.tsec');
    const root = document.createElement('div');
    root.className = 'pk-tbl';
    if (!sec){
      ti.innerHTML = `<span class="badge">대조·숫자</span> <b>표 ${esc(n)}</b>`;
      tools.innerHTML = '';
      root.innerHTML = '<p class="mute">표를 찾지 못했습니다.</p>';
      box.innerHTML = ''; box.appendChild(root);
      return;
    }
    const title = h.textContent.replace(/^\d+\.\s*/, '').trim();
    ti.innerHTML = `<span class="badge">대조·숫자</span> <b>${esc(title)}</b>`;
    tools.innerHTML = '<div class="pk-bar">'
      + '<button type="button" class="pk-ib" data-fintbl-hide="1" title="정답 가리기" aria-label="정답 가리기" aria-pressed="false">🙈</button>'
      + '<span class="pk-sp"></span>'
      + `<button type="button" class="pk-ib" data-fintbl-go="${esc(n)}" title="대조·숫자 탭에서 보기" aria-label="대조·숫자 탭에서 보기">↗</button>`
      + '</div>';
    root.innerHTML = sec.innerHTML;
    const hCopy = root.querySelector('h3');
    if (hCopy) hCopy.remove();
    root.querySelectorAll('.blankable').forEach(el => {
      el.innerHTML = el.innerHTML.replace(/\[\[(.+?)\]\]/g, '<span class="bk">$1</span>');
    });
    if (typeof stampBlanks === 'function') stampBlanks(root);
    $('#pk').dataset.pkrd = '0';
    box.innerHTML = ''; box.appendChild(root); box.scrollTop = 0;
  }

  /* ── ICRC vs IFRC (26번 표) 연동 대상 및 규약 회독 팁 ── */
  const RC_CMP_MAP = {
    '국제적십자규약': new Set(['3', '5', '6', '11']),
    '국제인도법': new Set(['제20장 6)', '제8장 10)', '제5장 8)']),
  };
  const RC_TIPS = {
    '3': {
      label: '💡 IFRC 의무 vs ICRC 자발',
      body: '각국 적십자사는 <b>IFRC 헌장</b>에 따라 IFRC를 지원할 <b>의무</b>가 있고, ICRC 활동은 가능하면 언제나 <b>자발적</b>으로 지원합니다(제5항). 국내 조정 역할은 ICRC 또는 IFRC의 <b>동의를 전제</b>로 합니다(제3항 d).',
    },
    '5': {
      label: '💡 ICRC 경계 팁 (대학·소요·정관)',
      body: '<b>ICRC = 전쟁·국내 소요 · 국제인도법 · 적십자사 승인</b>. 스위스 민법상 단일 민간 법인이라 <b>정관</b>을 쓰며(법인격 조항은 IFRC 제6조①), <b>대학 교과목·군사훈련</b> 포함 장려와 국내이행 자문도 ICRC 역할입니다(인도법 제20장 6) · 단 법적 확산 의무는 <b>국가</b>).',
    },
    '6': {
      label: '💡 IFRC 경계 팁 (헌장·구호·청소년)',
      body: '<b>IFRC = 자연재난·국제구호 조직·조정·지도 · 각국 적십자사 연합체</b>. 연합체라 <b>헌장</b>을 쓰고 <b>법인격을 지닌 법인</b>으로 명시됩니다(제1항). 교육은 <b>아동·청소년</b> 인도주의 교육·회원 이념교육 지원(제4항 g·h)이며, 무력충돌·인도법 보급은 <b>ICRC와 협정·지원</b> 단서가 붙습니다.',
    },
  };

  function addTblChip(h, tblNo, label, title){
    if (!h || h.querySelector(`.fin-tbl-btn[data-fin-tbl="${tblNo}"]`)) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fin-tbl-btn';
    btn.dataset.finTbl = String(tblNo);
    btn.title = title;
    btn.textContent = label;
    const sp = h.querySelector('.sp, .rc');
    sp ? h.insertBefore(btn, sp) : h.appendChild(btn);
  }

  /* ── 회독 본문 연동: 칩 버튼 + 한자 용어 툴팁 + 규약 회독 팁 ── */
  function enhanceRead(){
    if (R.law === LAW){
      document.querySelectorAll('#r-body .art[id^="a-재무규정:"]').forEach(el => {
        const no = el.id.slice(LAW.length + 3);
        if (FIN_BUDGET_ARTS.has(no)){
          addTblChip(el.querySelector('.art-h'), '25', '📊 예산·권한표', '재무규정 예산 5구조·권한 주체 표 열기');
        }
        if (BY_ART[no]) tagTerms(el, no);
      });
      return;
    }
    const rcSet = RC_CMP_MAP[R.law];
    if (!rcSet) return;
    const prefix = 'a-' + R.law + ':';
    document.querySelectorAll('#r-body .art[id]').forEach(el => {
      if (!el.id.startsWith(prefix)) return;
      const no = el.id.slice(prefix.length);
      if (!rcSet.has(no)) return;
      const h = el.querySelector('.art-h');
      addTblChip(h, '26', '⚖ ICRC·IFRC', 'ICRC vs IFRC 한눈에 대조표 열기');
      if (R.law === '국제적십자규약' && RC_TIPS[no] && h && !el.querySelector('.rc-tip')){
        const t = RC_TIPS[no];
        const wrap = document.createElement('div');
        wrap.className = 'rc-tip';
        wrap.innerHTML = `<button type="button" class="rc-tip-btn" aria-expanded="false">${t.label}</button>`
          + `<div class="rc-tip-pane" hidden><p>${t.body}</p>`
          + '<div class="rc-tip-act"><button type="button" class="fin-tbl-btn" data-fin-tbl="26">⚖ ICRC·IFRC 대조표 열기</button></div></div>';
        h.after(wrap);
      }
    });
  }

  /* ── 참조 패널 래핑: tbl|N 렌더링 + 조문 칩/툴팁 ── */
  if (typeof renderPeek === 'function'){
    const _renderPeekFin = renderPeek;
    renderPeek = async function(){
      hidePop();
      const x = PK.stack[PK.stack.length - 1];
      if (x && x.startsWith('tbl|')) return renderTablePeek(x.slice(4));
      await _renderPeekFin.apply(this, arguments);
      if (!x || PK.stack[PK.stack.length - 1] !== x) return;
      if (x.startsWith('a|' + LAW + ':')){
        const no = x.slice(LAW.length + 3);
        if (FIN_BUDGET_ARTS.has(no)){
          const bar = document.querySelector('#pk-tools .pk-bar');
          if (bar && !bar.querySelector('[data-fin-tbl="25"]')){
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'pk-ib';
            btn.dataset.finTbl = '25';
            btn.title = '예산 5구조·권한표 열기';
            btn.setAttribute('aria-label', '예산 5구조·권한표 열기');
            btn.textContent = '📊';
            const sp = bar.querySelector('.pk-sp');
            sp && sp.nextSibling ? bar.insertBefore(btn, sp.nextSibling) : bar.appendChild(btn);
          }
        }
        if (BY_ART[no]) tagTerms(document.getElementById('pk-body'), no);
      } else if (x.startsWith('a|')){
        const rest = x.slice(2), ci = rest.indexOf(':');
        const lw = ci > 0 ? rest.slice(0, ci) : '', no = ci > 0 ? rest.slice(ci + 1) : '';
        if (RC_CMP_MAP[lw] && RC_CMP_MAP[lw].has(no)){
          const bar = document.querySelector('#pk-tools .pk-bar');
          if (bar && !bar.querySelector('[data-fin-tbl="26"]')){
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'pk-ib';
            btn.dataset.finTbl = '26';
            btn.title = 'ICRC vs IFRC 대조표 열기';
            btn.setAttribute('aria-label', 'ICRC vs IFRC 대조표 열기');
            btn.textContent = '⚖';
            const sp = bar.querySelector('.pk-sp');
            sp && sp.nextSibling ? bar.insertBefore(btn, sp.nextSibling) : bar.appendChild(btn);
          }
        }
      }
    };
  }
  if (typeof drawRead === 'function'){
    const _drawReadFin = drawRead;
    drawRead = function(){
      hidePop();
      const r = _drawReadFin.apply(this, arguments);
      try { enhanceRead(); } catch (e) { /* 툴팁 실패가 회독 렌더를 막지 않게 */ }
      return r;
    };
  }
  if (typeof setMode === 'function'){
    const _setModeFin = setMode;
    setMode = function(){
      hidePop();
      return _setModeFin.apply(this, arguments);
    };
  }

  window.FIN_STUDY = {
    terms: FIN_TERMS,
    arts: [...FIN_BUDGET_ARTS],
    rcMap: Object.fromEntries(Object.entries(RC_CMP_MAP).map(([k, v]) => [k, [...v]])),
    openTable: n => { if (typeof openPeek === 'function') openPeek('tbl|' + (n || 25)); },
  };
})();
