/* ───────── A4 PDF 인쇄 버튼 및 제목 관리 (print-a4.js) ─────────
   회독 탭(#p-read)과 개정 집중 탭(#p-rev)에 🖨 아이콘 버튼을 붙이고,
   브라우저 기본 인쇄(PDF로 저장) 시 규정명·모드·날짜 머리글과 파일명을 자동으로 맞춘다. */
(() => {
  const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9V3h12v6"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/></svg>';
  const MODE_TXT = {'0': '원문 회독', '1': '빈칸 1단계(숫자·주체)', '2': '빈칸 2단계(전체)', '3': '핵심만'};

  function ensureHead(pane, title, meta){
    let h = pane.querySelector('.print-head');
    if (!h){
      h = document.createElement('div');
      h.className = 'print-head';
      pane.insertBefore(h, pane.firstChild);
    }
    h.innerHTML = `<span class="ph-title">${esc(title)}</span><span class="ph-meta">${esc(meta)}</span>`;
  }

  function printCurrent(kind){
    const today = (typeof todayKey === 'function' ? todayKey() : new Date().toISOString().slice(0, 10));
    const prevTitle = document.title;
    let pane = null, title = '', meta = '', fname = '승진고시_마스터';
    if (kind === 'read'){
      pane = document.getElementById('p-read');
      const law = (typeof R !== 'undefined' && R.law) || '규정';
      const modeVal = (document.getElementById('r-mode') && document.getElementById('r-mode').value) || '0';
      const topicEl = document.getElementById('r-topic');
      const topicTxt = topicEl && topicEl.value !== '0' && topicEl.selectedOptions[0]
        ? topicEl.selectedOptions[0].textContent.replace(/^[▶\s　]+/, '').trim() : '전체';
      title = `${law}${topicTxt && topicTxt !== '전체' ? ' · ' + topicTxt : ''}`;
      meta = `${MODE_TXT[modeVal] || '회독'} · 개정 이력 제외 · ${today}`;
      fname = `${law}_${MODE_TXT[modeVal] || '회독'}_${today.replace(/-/g, '')}`;
    } else if (kind === 'rev'){
      pane = document.getElementById('p-rev');
      title = (D.revBuiltin && D.revBuiltin.title) || '2027 개정 집중 (출제 1순위)';
      const law = (typeof RV !== 'undefined' && RV.law && RV.law !== '전체') ? RV.law : '시험범위 전체';
      meta = `${law} · ${today}`;
      fname = `2027개정집중_${law}_${today.replace(/-/g, '')}`;
    }
    if (!pane) return;
    ensureHead(pane, title, meta);
    document.title = fname;
    const restore = () => { document.title = prevTitle; window.removeEventListener('afterprint', restore); };
    window.addEventListener('afterprint', restore);
    setTimeout(() => { window.print(); setTimeout(restore, 1500); }, 30);
  }

  function injectReadBtn(){
    const todayBtn = document.getElementById('r-today');
    const host = (todayBtn && todayBtn.parentElement) || (document.getElementById('r-prog') && document.getElementById('r-prog').parentElement);
    if (!host || document.getElementById('btn-print-read')) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.id = 'btn-print-read';
    b.className = 'btn-print';
    b.dataset.printBtn = 'read';
    b.title = '현재 규정 A4 PDF 인쇄 (개정 이력 숨김)';
    b.setAttribute('aria-label', 'A4 PDF 인쇄');
    b.innerHTML = ICON + '<span>A4 PDF</span>';
    host.appendChild(b);
  }

  function injectRevBtn(){
    const ban = document.querySelector('#p-rev .rv-hot-banner .row');
    if (!ban || ban.querySelector('[data-print-btn="rev"]')) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn-print';
    b.dataset.printBtn = 'rev';
    b.title = '2027 개정 요약 A4 PDF 인쇄';
    b.setAttribute('aria-label', 'A4 PDF 인쇄');
    b.innerHTML = ICON + '<span>A4 PDF</span>';
    ban.appendChild(b);
  }

  if (typeof drawRead === 'function'){
    const _dr = drawRead;
    drawRead = function(){
      const r = _dr.apply(this, arguments);
      try { injectReadBtn(); } catch (e) { console.warn(e); }
      return r;
    };
  }
  if (renderers && typeof renderers.rev === 'function'){
    const _rr = renderers.rev;
    renderers.rev = function(){
      const r = _rr.apply(this, arguments);
      try { injectRevBtn(); } catch (e) { console.warn(e); }
      return r;
    };
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-print-btn]');
    if (b) printCurrent(b.dataset.printBtn);
  });
  window.printA4 = printCurrent;
})();
