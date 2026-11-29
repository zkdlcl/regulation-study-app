/* ═════ 약점 탭: 내 답 vs 출제자 답 대조 결과(kb/study/약점DB.json → D.weak, 읽기 전용) ═════
   - 주차 칩 → 약점 묶음 막대 → 틀리는 방식 칩 → 반복해서 틀린 조문 → 틀린 문항 카드
   - 묶음·방식 칩을 누르면 아래 문항 목록이 그 조건으로 좁혀지고, 같은 칩을 다시 누르면 풀린다
   - 학습 기록(state/progress)은 읽지도 쓰지도 않는다. 값은 빌드 때 들어온 정적 데이터뿐이다 */
(() => {
  const W = D.weak; if (!W) return;
  const st = {week: 'all', cl: null, pt: null, all: false};
  const scored = it => it.ok !== null && it.ok !== undefined;
  const rate = (a, b) => b ? Math.round(100 * a / b) : 0;
  const key = it => it.week + '|' + it.clName;

  function inScope(){ return W.items.filter(it => st.week === 'all' || it.week === +st.week); }

  function hero(items){
    const sc = items.filter(scored), bad = sc.filter(i => !i.ok), skip = items.length - sc.length;
    const weeks = W.weeks.filter(w => st.week === 'all' || w.week === +st.week);
    const chips = [['all', '전체']].concat(W.weeks.map(w => [String(w.week), w.week + '주차'])).map(([k, t]) =>
      `<button class="chip${st.week === k ? ' on' : ''}" data-wkweek="${k}" aria-pressed="${st.week === k}">${t}</button>`).join('');
    const bars = weeks.map(w => {
      const r = rate(w.scored - w.wrong, w.scored);
      return `<div class="wk-wrow"><span class="wk-wl">${w.week}주차 <small>${esc(w.label)}</small></span>
        <span class="wk-bar" role="img" aria-label="정답률 ${r}%"><i class="ok" style="width:${r}%"></i></span>
        <b class="wk-wn">${r}%</b><span class="mute small">${w.scored - w.wrong}/${w.scored}</span></div>`;
    }).join('');
    return `<div class="card wk-hero">
      <div class="row" style="gap:6px;flex-wrap:wrap">${chips}</div>
      <div class="wk-big"><b>${bad.length}</b><span>틀린 문항<small> / 표기한 ${sc.length}문항 · 정답률 ${rate(sc.length - bad.length, sc.length)}%</small></span></div>
      ${bars}
      ${skip ? `<p class="small mute wk-note">내 답 표기가 없는 ${skip}문항은 제외했습니다.</p>` : ''}
    </div>`;
  }

  function clusterMap(items){
    const m = new Map();
    items.filter(scored).forEach(it => {
      const k = key(it); if (!m.has(k)) m.set(k, {k, name: it.clName, week: it.week, right: 0, wrong: 0, n: 0});
      const o = m.get(k); o.n++; it.ok ? o.right++ : o.wrong++;
    });
    return [...m.values()].filter(o => o.wrong).sort((a, b) => (b.wrong / b.n) - (a.wrong / a.n) || b.wrong - a.wrong || a.name.localeCompare(b.name));
  }

  function clusters(items){
    const list = clusterMap(items);
    if (!list.length) return '';
    const rows = list.slice(0, 12).map(o => {
      const hot = o.n >= 3 && o.wrong / o.n >= .5;
      return `<button class="wk-row${st.cl === o.k ? ' on' : ''}" data-wkcl="${esc(o.k)}" aria-pressed="${st.cl === o.k}">
        <span class="wk-nm">${hot ? '<i class="wk-hot" aria-label="집중 보강"></i>' : ''}<span class="wk-wk">${o.week}주</span>${esc(o.name)}</span>
        <span class="wk-bar"><i class="bad" style="width:${rate(o.wrong, o.n)}%"></i></span>
        <b class="wk-cnt">${o.wrong}<small>/${o.n}</small></b></button>`;
    }).join('');
    return `<div class="card"><h3 class="wk-h">약점 지도<small>오답 비율 순 · 눌러서 문항 보기</small></h3><div class="wk-rows">${rows}</div>
      ${list.length > 12 ? `<p class="small mute wk-note">상위 12개만 표시합니다.</p>` : ''}</div>`;
  }

  function patterns(items){
    const m = new Map();
    items.filter(i => i.ok === false && i.ptName).forEach(i => { if (!m.has(i.pt)) m.set(i.pt, {pt: i.pt, name: i.ptName, n: 0}); m.get(i.pt).n++; });
    const list = [...m.values()].sort((a, b) => b.n - a.n);
    if (!list.length) return '';
    return `<div class="card"><h3 class="wk-h">틀리는 방식<small>주로 이렇게 틀립니다</small></h3><div class="row wk-chips">
      ${list.map(o => `<button class="chip${st.pt === o.pt ? ' on' : ''}" data-wkpt="${o.pt}" aria-pressed="${st.pt === o.pt}">${esc(o.name)} <b class="wk-n">${o.n}</b></button>`).join('')}</div></div>`;
  }

  function repeats(items){
    const m = new Map();
    items.filter(i => i.ok === false).forEach(i => { const k = i.law + ' ' + i.art; if (!m.has(k)) m.set(k, []); m.get(k).push(i); });
    const list = [...m.entries()].filter(([, l]) => l.length >= 2).sort((a, b) => b[1].length - a[1].length).slice(0, 6);
    if (!list.length) return '';
    return `<div class="card"><h3 class="wk-h">반복해서 틀린 조문<small>같은 조문을 2번 이상</small></h3>
      ${list.map(([k, l]) => `<div class="wk-rep"><div class="wk-rk"><b>${esc(k)}</b><span class="wk-n">${l.length}번</span></div>
        <div class="wk-tr">${l.filter(i => i.trap).map(i => trapChip(i.trap)).join('') || '<span class="mute small">함정 낱말 기록 없음</span>'}</div></div>`).join('')}</div>`;
  }

  const trapChip = t => `<span class="wk-trap"><span class="o">${esc(t[0])}</span><i aria-hidden="true">→</i><span class="a">${esc(t[1])}</span></span>`;

  function card(it){
    const my = it.my === null ? '표기 없음' : it.my;
    return `<article class="wk-card ${it.ok === false ? 'bad' : 'good'}">
      <div class="wk-top"><span class="badge">${it.week}주 · ${esc(it.author)}-${it.no}</span><span class="wk-art">${esc(it.law === '국제적십자규약' ? '규약 ' : '')}${esc(it.art)}</span>
        ${it.ptName ? `<span class="wk-pt">${esc(it.ptName)}</span>` : ''}</div>
      <p class="wk-q">${esc(it.q)}</p>
      <div class="wk-ans"><span class="wk-a ${it.ok === false ? 'no' : 'ok'}">내 답 ${esc(my)}${it.inferred ? ' <small>(추정)</small>' : ''}</span><i aria-hidden="true">→</i><span class="wk-a ok">정답 ${esc(it.official)}</span></div>
      ${it.trap ? `<div class="wk-tr">${trapChip(it.trap)}</div>` : ''}
      ${it.why ? `<p class="wk-why">${esc(it.why)}</p>` : ''}</article>`;
  }

  function list(items){
    let l = items.filter(scored);
    if (st.cl) l = l.filter(i => key(i) === st.cl);
    if (st.pt) l = l.filter(i => i.pt === st.pt);
    const bad = l.filter(i => !i.ok);
    const shown = st.all ? l : bad;
    const filt = (st.cl || st.pt) ? `<button class="chip" data-wkclear="1">필터 풀기 ✕</button>` : '';
    return `<div class="card"><div class="row wk-lh"><h3 class="wk-h grow">${st.all ? '푼 문항' : '틀린 문항'} <b class="wk-n">${shown.length}</b></h3>${filt}
      <button class="chip${st.all ? ' on' : ''}" data-wkall="1" aria-pressed="${st.all}">맞은 것도</button></div>
      <div class="wk-cards">${shown.length ? shown.map(card).join('') : '<p class="mute small">조건에 맞는 문항이 없습니다.</p>'}</div></div>`;
  }

  renderers.weak = function(){
    const p = $('#p-weak'); if (!p) return;
    const items = inScope();
    p.innerHTML = `<div class="wk">${hero(items)}${clusters(items)}${patterns(items)}${repeats(items)}${list(items)}
      <p class="small mute wk-note">기준: 출제자 답지 · 내 답은 스터디 원본에 적은 표기 · 확신도는 기록이 없어 아직 쓰지 않습니다.</p></div>`;
  };

  const host = $('#p-weak');
  if (host) host.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.wkweek){ st.week = b.dataset.wkweek; st.cl = st.pt = null; }
    else if (b.dataset.wkcl){ st.cl = st.cl === b.dataset.wkcl ? null : b.dataset.wkcl; }
    else if (b.dataset.wkpt){ st.pt = st.pt === b.dataset.wkpt ? null : b.dataset.wkpt; }
    else if (b.dataset.wkclear){ st.cl = st.pt = null; }
    else if (b.dataset.wkall){ st.all = !st.all; }
    else return;
    const y = window.scrollY; renderers.weak(); window.scrollTo(0, y);
  });
})();

/* ═════ 약점 탭 끝 (weak-db.js) ═════ */
