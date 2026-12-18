/* ───────── 시험 직전 모드 (exam-mode) ─────────
   다음 스터디 시험 D-3 ~ 당일: 오늘 탭 맨 위에 그 범위만 모은 카드
   ① ✍ 범위 문제 다시(복습 시각 된 것) ② 🕳 범위 약한 조문 ③ ⚡ 범위 함정 훈련 ④ 🏛 실제 기출 모의고사
   실제 기출은 아끼는 문제: 모의고사로만 낸다 — 최근 30일 안에 푼 문제는 빼고 최대 10문제, 1문제 1분 타이머,
   푸는 동안 정답·해설·근거를 가리고 끝에 한 번에 채점(기록은 평소처럼 S.ex 에 남는다) */
const EXAMMODE = (() => {
  const DAY = 864e5, MOCK_MAX = 10, SAVE_DAYS = 30;
  const isReal = id => /^2026-|^past-/.test(id);
  const lawOfEx = e => (window.exLawOf ? exLawOf(e) : (e.area || ''));
  const pastIds = () => (typeof QINDEX !== 'undefined' ? QINDEX.filter(g => g.kind === 'past').map(g => g.id) : []);

  /* 실제 기출 중 범위에 들고, 최근 30일 안에 안 푼 객관식·OX */
  function mockPool(laws){
    const now = Date.now(), all = D.exam.filter(e => e.grp === '2026').concat(...pastIds().map(id => QLOADED[id] || []));
    return all.filter(e => (e.kind === 'mc' || e.kind === 'ox') && (e.a || '').trim() && laws.includes(lawOfEx(e)))
      .filter(e => { const r = exRec(e.id); return !r || now - (r.t || 0) > SAVE_DAYS * DAY; });
  }
  let poolCache = null;
  function card(){
    const sc = NOWQ.scope(); if (!sc.nx || sc.dd === null || sc.dd > 3 || !sc.laws.length) return '';
    const need = new Set(), needLaw = new Set();
    const ex = NOWQ.examItems(sc, need, true), bt = NOWQ.btItems(sc, needLaw, true);
    const loaded = pastIds().every(id => QLOADED[id]);
    const pool = loaded ? mockPool(sc.laws) : null; poolCache = pool;
    const ddTxt = sc.dd === 0 ? '오늘' : 'D-' + sc.dd;
    const row = (ic, t, sub, btn, attr, dis) => `<div class="now-row"><span class="now-ic" aria-hidden="true">${ic}</span>
      <span class="now-t"><b>${t}</b>${sub ? `<small class="mute">${sub}</small>` : ''}</span><button class="rc" ${attr} ${dis ? 'disabled' : ''}>${btn}</button></div>`;
    return `<div class="card now-card em-card">
      <div class="now-h"><b class="grow">🎯 시험 직전 · ${ddTxt}</b><span class="mute small">${esc(sc.nx.k)} · ${fmtD(sc.nx.d)}</span></div>
      <p class="small mute now-why">이 범위(${sc.laws.map(esc).join(', ')})만 모았습니다. 실제 기출은 아껴 두었다가 모의고사로 한 번에 풉니다.</p>
      ${row('✍', `범위 문제 다시 ${ex.length}문제`, ex.length ? '틀린 것·확신 없던 것' : '복습할 범위 문제가 없습니다', '시작', 'data-emgo="exam"', !ex.length)}
      ${bt.length ? row('🕳', `범위 약한 조문 ${bt.length}조`, bt.slice(0, 3).map(x => nl(x.a.no)).join(', ') + (bt.length > 3 ? ' …' : ''), '뻥뚫', 'data-emgo="bt"')
        : row('🕳', '범위 뻥뚫', '약한 조문 기록 없음 · 범위 전체에서 약한 것부터', '뻥뚫', 'data-emgo="btall"')}
      ${row('⚡', '범위 함정 훈련', '원문 낱말 하나 바뀐 문장 고르기', '훈련', 'data-emgo="trap"')}
      ${row('🏛', `실제 기출 모의고사 ${pool ? Math.min(MOCK_MAX, pool.length) + '문제' : ''}`, pool ? `남은 실제 기출 ${pool.length}문제 · 1문제 1분 · 끝나고 채점` : '최근 30일 안 푼 것만 · 1문제 1분 · 끝나고 채점', '모의고사', 'data-emgo="mock"', pool && !pool.length)}
    </div>`;
  }
  async function go(k){
    const sc = NOWQ.scope();
    if (k === 'exam'){ const l = NOWQ.examItems(sc, new Set(), true).slice(0, 20).map(x => x.e); if (l.length) NOWQ.start('exam', l); }
    else if (k === 'bt'){ const l = NOWQ.btItems(sc, new Set(), true).slice(0, 5).map(x => x.a); if (l.length) NOWQ.start('bt', l); }
    else if (k === 'btall'){ BT.law = sc.laws[0]; BT.topic = '0'; BT.ord = 'weak'; BT.sess = false; try { btPrefs(); } catch (e){} showTab('bt'); drawBtHome(); }
    else if (k === 'trap'){ S.trap = S.trap || {}; S.trap.p = Object.assign({law: '', kind: '', sec: 60}, S.trap.p || {}, {law: sc.laws[0]}); save(); showTab('trap'); }
    else if (k === 'mock'){
      await withLoadingToast(loadQuizGroups(pastIds()), '실제 기출 불러오는 중…').catch(() => {});
      const pool = mockPool(sc.laws);
      if (!pool.length){ toast('범위에 남은 실제 기출이 없습니다.'); renderers.today(); return; }
      startMock(btShuffle ? btShuffle(pool).slice(0, MOCK_MAX) : pool.slice(0, MOCK_MAX));
    }
  }

  /* ── 모의고사: 기출 엔진에 가리기·타이머만 덧씌운다 ── */
  let tick = 0;
  function startMock(list){
    X.grp = 'mock'; X.queue = list; X.i = 0; X.picked = null; X.shown = false; X.res = []; X.sess = true; X.done = false;
    X.mock = {t0: Date.now(), end: Date.now() + list.length * 60e3, n: list.length};
    clearInterval(tick); tick = setInterval(mockTick, 1000);
    showTab('exam'); drawX(); window.scrollTo(0, 0);   /* ux8 이 진행 중 세션 화면을 남겨 두므로 직접 그린다 */
  }
  const mmss = ms => { const s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function mockTick(){
    if (!X.mock || X.done){ clearInterval(tick); return; }
    const left = X.mock.end - Date.now(), el = document.getElementById('em-time');
    if (el) el.textContent = mmss(left);
    if (left <= 0){ clearInterval(tick); toast('시간이 끝났습니다. 채점합니다.'); X.done = true; drawXEnd(); }
  }
  const _drawX = drawX;
  drawX = function(){
    _drawX.apply(this, arguments);
    if (!X.mock || X.done) return;
    const p = document.getElementById('p-exam');
    p.querySelectorAll('.xres, .xex, .kbx, .xconf').forEach(el => el.remove());   /* 정답·해설·근거 가림 */
    p.querySelectorAll('.xc').forEach(b => { const picked = X.picked !== null && String(X.picked).includes(b.dataset.xc); b.classList.remove('ok', 'no'); if (picked) b.classList.add('sel'); });
    p.insertAdjacentHTML('afterbegin', `<div class="em-bar"><b>🏛 실제 기출 모의고사</b><span class="grow"></span>⏱ <b id="em-time">${mmss(X.mock.end - Date.now())}</b></div>`);
    const nx = document.getElementById('x-next'); if (nx && X.i + 1 >= X.queue.length) nx.textContent = '제출하고 채점';
  };
  const _xEnd = drawXEnd;
  drawXEnd = function(){
    const m = X.mock; X.mock = null; clearInterval(tick);
    _xEnd.apply(this, arguments);
    if (!m) return;
    const p = document.getElementById('p-exam'), n = X.res.length, ok = X.res.filter(r => r.ok).length, skipped = m.n - n;
    const secs = Math.round((Date.now() - m.t0) / 1000);
    const list = X.queue.map(e => { const r = X.res.find(x => x.id === e.id);
      return `<div class="exrow"><span class="dd">${r ? (r.ok ? '✅' : '❌') : '－'}</span><span class="nm grow">${esc(exLabel(e))}</span><span class="mute small">정답 ${esc(e.a)}</span></div>`; }).join('');
    p.insertAdjacentHTML('afterbegin', `<div class="card em-res"><b>🏛 모의고사 결과 ${ok} / ${m.n}</b>
      <p class="small mute" style="margin:4px 0 8px">걸린 시간 ${Math.floor(secs / 60)}분 ${secs % 60}초${skipped ? ` · 못 푼 ${skipped}문제` : ''} · 틀린 문제는 오답노트·지금 할 것에 들어갔습니다.</p>${list}</div>`);
  };
  /* 모의고사 중 다른 탭으로 가면 타이머는 계속(실제 시험처럼). 끝내기는 기존 '끝내기' 버튼 */

  const _rToday = renderers.today;
  renderers.today = function(){
    _rToday.apply(this, arguments);
    try {
      const p = document.getElementById('p-today'); if (!p) return;
      p.querySelectorAll('.em-card').forEach(c => c.remove());
      const html = card(); if (!html) return;
      const host = p.querySelector('.td-l') || p;
      host.insertAdjacentHTML('afterbegin', html);
      /* 실제 기출 파일은 '모의고사'를 누를 때만 불러온다(열 때마다 12개를 미리 받지 않는다). 한 번 불러온 뒤에는 남은 수를 보여 준다 */
    } catch (e){ console.warn(e); }
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-emgo]'); if (b && !b.disabled) go(b.dataset.emgo); });
  return {card, go, startMock, mockPool};
})();
