/* ───────── 지금 할 것: 흩어진 복습 목록을 한 줄로 (now-queue) ─────────
   오늘 탭 맨 위. 달력(고정 일정)이 아니라 '기억이 사라질 때'와 '다음 시험 범위'로 고른다
   ① ✍ 기출·스터디 문제: 복습 시각이 된 것(CONF.due) — 확신 오답 → 오답 → 찍어서 맞힘 → 애매 → 간격 반복 순, 다음 시험 범위면 앞으로
   ② 🧠 복습 카드: 복습일이 지난 카드(본 적 있는 것만), 약한 상자 먼저
   ③ 🕳 뻥뚫: 정답률 70% 미만 조문(방금 푼 건 하루 뒤, 다음 시험 범위면 바로)
   ④ ⚡ 함정 훈련: 틀린 문장이 남아 있으면 한 세트
   단계를 시작하면 그 탭의 원래 엔진으로 풀고, 끝 화면에서 '이어서 ▶'로 다음 단계로 간다(오늘 한 단계는 ✓)
   예전 '오늘 추천' 카드는 이 카드로 대체한다 */
const NOWQ = (() => {
  const H = 3600e3;
  const st = {active: null, loaded: false};
  const DKEY = 'orgmaster.nowdone';
  const doneGet = () => { try { const o = JSON.parse(sessionStorage.getItem(DKEY) || '{}'); return o.d === todayKey() ? new Set(o.k || []) : new Set(); } catch (e){ return new Set(); } };
  const doneAdd = k => { const s = doneGet(); s.add(k); try { sessionStorage.setItem(DKEY, JSON.stringify({d: todayKey(), k: [...s]})); } catch (e){} };

  /* 다음 스터디 시험과 범위 규정 */
  function scope(){
    try {
      const t = todayKey(), nx = SCHED.find(s => s.n && !s.prep && s.d >= t);
      if (!nx) return {nx: null, laws: [], dd: null};
      return {nx, laws: [...new Set(schedPrep(nx).out.map(o => o.law))], dd: daysTo(nx.d)};
    } catch (e){ return {nx: null, laws: [], dd: null}; }
  }
  const lawOfEx = e => (window.exLawOf ? exLawOf(e) : (e.area || ''));

  function examItems(sc, need, only){
    const now = Date.now(), out = [];
    for (const [id, r] of Object.entries(S.ex || {})){
      const d = CONF.due(r); if (d === null || d > now) continue;
      const e = exById(id);
      if (!e){ const g = (id.match(QID_RX) || [])[1]; if (g) need.add(g); continue; }
      const law = lawOfEx(e), inS = sc.laws.includes(law);
      if (only && !inS) continue;
      out.push({e, r, p: CONF.prio(r) - (inS ? .5 : 0), inS});
    }
    return out.sort((a, b) => a.p - b.p || (a.r.t || 0) - (b.r.t || 0));
  }
  function cardItems(){
    const now = Date.now();
    return D.cards.filter(c => { const s = S.cards[c.id]; return s && s.due <= now; })
      .sort((a, b) => (S.cards[a.id].box || 0) - (S.cards[b.id].box || 0));
  }
  function btItems(sc, needLaw, only){
    const now = Date.now(), out = [];
    for (const [k, r] of Object.entries(S.bt || {})){
      const scv = typeof btScore === 'function' ? btScore(r) : (r && r.last);
      if (!r || !r.tot || typeof scv !== 'number' || scv >= .7) continue;
      const law = k.split(':')[0], inS = sc.laws.includes(law);
      if (only && !inS) continue;
      if (!inS && now - (r.t || 0) < 20 * H) continue;
      if (typeof lawReady === 'function' && !lawReady(law)){ needLaw.add(law); continue; }
      const a = D.articles.find(x => x.type === 'a' && artId(x) === k); if (!a) continue;
      if ((typeof btExcluded === 'function' && btExcluded(a)) || (typeof blankCount === 'function' && blankCount(a, 3) <= 0)) continue;
      out.push({a, r, scv, inS});
    }
    return out.sort((x, y) => (y.inS - x.inS) || (x.scv - y.scv) || ((x.r.t || 0) - (y.r.t || 0)));
  }
  const trapWeak = () => Object.values((S.trap && S.trap.st) || {}).filter(s => (s.w || 0) > (s.c || 0)).length;

  /* 단계 목록 */
  function plan(){
    const sc = scope(), need = new Set(), needLaw = new Set();
    const ex = examItems(sc, need), cards = cardItems(), bt = btItems(sc, needLaw), tw = trapWeak();
    if ((need.size || needLaw.size) && !st.loaded){   /* 선배·과거 기출 문제 파일, 안 불러온 규정은 불러온 뒤 다시 그린다 */
      st.loaded = true;
      Promise.allSettled([need.size ? loadQuizGroups([...need]) : null, ...[...needLaw].map(l => loadLaw(l))])
        .then(() => { const p = document.getElementById('p-today'); if (p && p.classList.contains('on')) renderers.today(); });
    }
    const steps = [];
    if (ex.length){
      const l = ex.slice(0, 15), cw = l.filter(x => x.p < .5 || CONF.prio(x.r) === 0).length, inS = l.filter(x => x.inS).length;
      steps.push({k: 'exam', ic: '✍', label: '기출·스터디 문제', n: l.length, unit: '문제', min: l.length,
        sub: [cw ? `확신 오답 ${cw}` : '', inS ? `시험 범위 ${inS}` : '', ex.length > 15 ? `남은 ${ex.length - 15}` : ''].filter(Boolean).join(' · '), list: l.map(x => x.e)});
    }
    if (cards.length){
      const l = cards.slice(0, 20);
      steps.push({k: 'card', ic: '🧠', label: '복습 카드', n: l.length, unit: '장', min: Math.max(1, Math.round(l.length * .4)),
        sub: cards.length > 20 ? `복습일 지난 ${cards.length}장 중 약한 것부터` : '복습일 지난 카드', list: l});
    }
    if (bt.length){
      const l = bt.slice(0, 3);
      steps.push({k: 'bt', ic: '🕳', label: '뻥뚫 약한 조문', n: l.length, unit: '조', min: l.length * 4,
        sub: l.map(x => `${x.a.law} ${nl(x.a.no)}`).join(', '), list: l.map(x => x.a)});
    }
    if (tw) steps.push({k: 'trap', ic: '⚡', label: '함정 훈련', n: Math.min(tw, 10), unit: '문장', min: 5, sub: `틀린 문장 ${tw}개 남음`, list: []});
    return {sc, steps};
  }

  /* 시작: 각 탭의 원래 엔진으로 */
  function start(k, list){
    st.active = k;
    if (k === 'exam'){
      X.grp = 'now'; X.mock = false; X.queue = list; X.i = 0; X.picked = null; X.shown = false; X.res = []; X.sess = true; X.done = false;
      showTab('exam'); drawX();   /* ux8 은 진행 중 세션 화면을 탭 전환 때 다시 그리지 않으므로 직접 그린다 */
    } else if (k === 'card'){
      Q.study = false; Q.queue = list; Q.i = 0; Q.hist = [];
      Q.sess = {t: Date.now(), tag: '지금 할 것', n: 0, ok: 0, retryOk: 0, retry: 0, ms: 0, study: 0};
      showTab('quiz'); drawCard();
    } else if (k === 'bt'){
      BT.queue = list; BT.i = 0; BT.res = []; BT.sess = true; BT.done = false;
      showTab('bt'); drawBt();
    } else if (k === 'trap'){ doneAdd('trap'); st.active = null; showTab('trap'); }
    window.scrollTo(0, 0);
  }
  function go(k){
    const p = plan(), s = p.steps.find(x => x.k === k);
    if (!s){ toast('지금 할 것이 없습니다.'); return; }
    start(k, s.list);
  }

  /* 단계가 끝나면 그 화면 아래에 '이어서' */
  function endHook(k, pane){
    if (st.active !== k) return;
    st.active = null; doneAdd(k);
    const done = doneGet(), p = plan(), next = p.steps.find(s => !done.has(s.k));
    const box = document.querySelector(pane); if (!box) return;
    box.insertAdjacentHTML('afterbegin', `<div class="card now-next"><b>▶ 지금 할 것</b>
      ${next ? `<span class="grow">다음: ${next.ic} ${esc(next.label)} ${next.n}${next.unit} <small class="mute">약 ${next.min}분</small></span>
        <button class="b-red" data-nowgo="${next.k}">이어서 ▶</button>` : '<span class="grow">오늘 할 복습을 다 했습니다 👏</span>'}
      <button class="b-line" data-nowtoday="1">오늘로</button></div>`);
  }
  const _xEnd = drawXEnd; drawXEnd = function(){ _xEnd.apply(this, arguments); endHook('exam', '#p-exam'); };
  const _qEnd = endSession; endSession = function(){ _qEnd.apply(this, arguments); endHook('card', '#p-quiz'); };
  const _bEnd = drawBtEnd; drawBtEnd = function(){ _bEnd.apply(this, arguments); endHook('bt', '#p-bt'); };

  /* 오늘 탭 카드 */
  function revNew(){
    try { const items = amendItems(), maxY = +items[0].latest.slice(0, 4), seen = S.revSeen || {};
      return items.filter(it => +it.latest.slice(0, 4) >= maxY - 1 && !seen[revKey(it)]).length; } catch (e){ return 0; }
  }
  function revHotLeft(){
    try { const hot = ((D.revBuiltin && D.revBuiltin.changes) || []).filter(c => c.exam !== false), seen = S.revSeen || {};
      return {left: hot.filter(c => !seen[revHotKey(c)]).length, tot: hot.length}; } catch (e){ return {left: 0, tot: 0}; }
  }
  function ttsQuick(){
    if (typeof TTS === 'undefined' || !TTS.laws) return '';
    const ls = TTS.laws(); if (!ls.length) return '';
    const head = '<svg class="ic" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 14v-2a9 9 0 0 1 18 0v2"/><path d="M21 15a2 2 0 0 1-2 2h-1a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1h3zM3 15a2 2 0 0 0 2 2h1a1 1 0 0 0 1-1v-3a1 1 0 0 0-1-1H3z"/></svg>';
    const qic = p => p
      ? '<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true"><rect x="3" y="2.5" width="3.5" height="11" rx="1"/><rect x="9.5" y="2.5" width="3.5" height="11" rx="1"/></svg>'
      : '<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M4 2.5v11l9.5-5.5z"/></svg>';
    return `<div class="now-tts" role="group" aria-label="이동 중 바로 듣기">
      <span class="now-tts-h" title="이동 중 바로 듣기" aria-hidden="true">${head}</span>
      <div class="now-tts-cs">${ls.map(x => {
        const tip = [x.laws ? x.laws.join('·') + ' 통합' : '', x.podcasts ? `팟캐스트 ${x.podcasts}편 포함` : ''].filter(Boolean).join(' · ');
        return `<button type="button" class="now-tts-btn${x.open ? ' is-open' : ''}" data-tts-go="${esc(x.law)}" aria-pressed="${x.playing ? 'true' : 'false'}"${tip ? ` title="${esc(tip)}"` : ''}><span class="tts-q-ic" aria-hidden="true">${qic(x.playing)}</span><span class="tts-q-nm">${esc(x.law)}</span><small class="tts-q-cnt">${x.done}/${x.total}${x.podcasts ? ' 🎙' : ''}</small></button>`;
      }).join('')}</div>
    </div>`;
  }
  function card(){
    const {sc, steps} = plan(), done = doneGet(), next = steps.find(s => !done.has(s.k));
    const tot = steps.filter(s => !done.has(s.k)).reduce((a, s) => a + s.min, 0), rv = revNew(), rh = revHotLeft();
    const scopeTxt = sc.nx ? `다음 시험(${esc(sc.nx.k)}) 범위 먼저` : '';
    return `<div class="card now-card">
      <div class="now-h"><b class="grow">▶ 지금 할 것</b>${tot ? `<span class="mute small">약 ${tot}분</span>` : ''}</div>
      <p class="small mute now-why">기억이 사라질 때가 된 것·확신하고 틀린 것부터${scopeTxt ? ' · ' + scopeTxt : ''}</p>
      ${ttsQuick()}
      ${steps.length ? steps.map(s => `<div class="now-row${done.has(s.k) ? ' done' : ''}">
          <span class="now-ic" aria-hidden="true">${done.has(s.k) ? '✅' : s.ic}</span>
          <span class="now-t"><b>${esc(s.label)} ${s.n}${s.unit}</b>${s.sub ? `<small class="mute">${esc(s.sub)}</small>` : ''}</span>
          <button class="rc" data-nowgo="${s.k}">${done.has(s.k) ? '다시' : '시작'}</button></div>`).join('')
        : '<p class="small now-empty">지금 복습할 것이 없습니다. 다음 시험 범위를 📖 회독하거나 🗂 기출의 안 푼 문제를 풀어 보세요.</p>'}
      ${next ? `<button class="b-red now-start" data-nowgo="${next.k}">▶ ${done.size ? '이어서' : '시작'} · ${next.ic} ${esc(next.label)}</button>` : ''}
      ${rh.left ? `<div class="now-foot"><span class="grow small"><b>🔥 출제 1순위 · 2027 개정 미확인 ${rh.left}/${rh.tot}건</b></span><button class="rc" data-nowrev="hot">바로 보기</button></div>` : ''}
      ${rv ? `<div class="now-foot"><span class="grow small mute">🆕 확인 안 한 최근 개정 ${rv}건</span><button class="rc" data-go="rev">보기</button></div>` : ''}
    </div>`;
  }
  const _rToday = renderers.today;
  renderers.today = function(){
    _rToday.apply(this, arguments);
    try {
      const p = document.getElementById('p-today'); if (!p) return;
      p.querySelectorAll('.rec-card').forEach(c => c.remove());          /* '오늘 추천'은 이 카드로 대체 */
      p.querySelectorAll('.now-card').forEach(c => c.remove());
      const host = p.querySelector('.td-l') || p;
      host.insertAdjacentHTML('afterbegin', card());
    } catch (e){ console.warn(e); }
  };
  document.addEventListener('click', e => {
    const tg = e.target.closest('[data-tts-go]'); if (tg && typeof TTS !== 'undefined'){ TTS.openBar(tg.dataset.ttsGo); return; }
    const g = e.target.closest('[data-nowgo]'); if (g){ go(g.dataset.nowgo); return; }
    const nr = e.target.closest('[data-nowrev]'); if (nr){ RV.sub = nr.dataset.nowrev; RV.law = '전체'; showTab('rev'); return; }
    if (e.target.closest('[data-nowtoday]')) showTab('today');
  });
  return {plan, scope, go, start, examItems, btItems};
})();
