/* ═══════════════ 대조·숫자 22번: 인사관리시행규칙 별표 압축표 + 상황 판정 칩 드릴 ═══════════════
   학습 기록(S)은 건드리지 않는다. 채점 전에는 정답·해설·근거 별표 칩을 노출하지 않는다. */
const ByeolDrill = (() => {
  const data = () => (typeof D !== 'undefined' && D.pDrill) || {cats: [], items: []};
  let cat = 'all', queue = [], idx = 0, picked = null, wrong = [], rightCount = 0;

  function shuffle(arr){
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--){
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function start(newCat, customList){
    if (newCat) cat = newCat;
    const all = data().items || [];
    if (customList){
      queue = shuffle(customList);
    } else if (cat === 'all'){
      queue = shuffle(all).slice(0, 10);
    } else {
      queue = shuffle(all.filter(x => x.cat === cat));
    }
    idx = 0; picked = null; wrong = []; rightCount = 0;
    render();
  }

  function artLabel(k){
    return typeof kbArtLabel === 'function' ? kbArtLabel(k) : k;
  }

  function render(){
    const box = document.querySelector('#p-table [data-pddrill]');
    if (!box) return;
    const cats = data().cats || [];
    const catBar = `<div class="row pd-cats" role="group" aria-label="별표 드릴 범위">${cats.map(([k, lb]) =>
      `<button type="button" class="chip${cat === k ? ' on' : ''}" data-pdcat="${esc(k)}" aria-pressed="${cat === k}">${esc(lb)}</button>`
    ).join('')}</div>`;

    const miniLadder = `<details class="pd-mini-ladder"><summary>🪜 징계 6단계 순서 확인 (중징계 4 · 경징계 2)</summary><div class="pd-mini-bar"><span class="is-heavy"><b>중징계</b> 파면 → 해임 → 강등 → 정직</span><span class="is-light"><b>경징계</b> 감봉 → 견책</span></div></details>`;

    if (!queue.length){
      box.innerHTML = catBar + miniLadder + '<div class="pd-card"><p class="mute">문항이 없습니다.</p></div>';
      return;
    }

    if (idx >= queue.length){
      const total = queue.length, pct = Math.round((rightCount / total) * 100);
      const wrongHtml = wrong.length
        ? `<div class="pd-wrong-list"><h5>틀린 문항 복습 (${wrong.length}개)</h5><ul>${wrong.map(it =>
            `<li><div class="pd-wq">${esc(it.q)}</div><div class="pd-wa">정답: <b>${esc(it.opts[it.a])}</b></div><div class="pd-wt">${esc(it.tip)}</div><button type="button" class="kbchip" data-kbart="${esc(it.art)}">${esc(artLabel(it.art))} 원문 ↗</button></li>`
          ).join('')}</ul></div>`
        : '<p class="pd-perfect">전부 맞혔습니다! 다른 별표 범위도 눌러서 확인해 보세요.</p>';
      box.innerHTML = catBar + miniLadder + `<div class="pd-card pd-done">
        <div class="pd-score-row"><span class="pd-badge">회차 완료</span><strong>${rightCount} / ${total} 정답 (${pct}%)</strong></div>
        ${wrongHtml}
        <div class="pd-actions">
          ${wrong.length ? '<button type="button" class="b-red" data-pdretry="wrong">틀린 문제만 다시 풀기</button>' : ''}
          <button type="button" class="${wrong.length ? 'b-line' : 'b-red'}" data-pdretry="new">${cat === 'all' ? '새 랜덤 10문항' : '다시 섞어 풀기'}</button>
        </div>
      </div>`;
      return;
    }

    const it = queue[idx], answered = picked !== null, isRight = answered && picked === it.a;
    const optsHtml = it.opts.map((opt, i) => {
      let cls = 'pd-opt';
      if (answered){
        if (i === it.a) cls += ' is-ans';
        if (i === picked) cls += isRight ? ' is-ok' : ' is-ng';
      }
      return `<button type="button" class="${cls}" data-pdopt="${i}" ${answered ? 'disabled' : ''}>${esc(opt)}</button>`;
    }).join('');

    const exHtml = answered
      ? `<div class="pd-ex ${isRight ? 'ok' : 'ng'}">
          <div class="pd-ex-h"><strong>${isRight ? '✅ 맞음' : '❌ 오답 · 정답: ' + esc(it.opts[it.a])}</strong>
            <button type="button" class="kbchip" data-kbart="${esc(it.art)}">${esc(artLabel(it.art))} 원문 ↗</button>
          </div>
          <p class="pd-tip">${esc(it.tip)}</p>
          <div class="pd-next-row"><button type="button" class="b-red" data-pdnext>${idx + 1 < queue.length ? '다음 문제 →' : '결과 보기'}</button></div>
        </div>`
      : '';

    box.innerHTML = catBar + miniLadder + `<div class="pd-card" data-pd-qid="${esc(it.id)}">
      <div class="pd-meta">
        <span class="pd-badge">${esc(it.tag)}</span>
        <span class="pd-prog">${idx + 1} / ${queue.length} · 맞음 ${rightCount}</span>
      </div>
      <p class="pd-q">${esc(it.q)}</p>
      <div class="pd-opts" role="group" aria-label="정답 선택">${optsHtml}</div>
      ${exHtml}
    </div>`;
  }

  function setStep(step){
    const root = document.querySelector('#p-table .pd'); if (!root) return;
    root.querySelectorAll('.pd-chips [data-pdstep]').forEach(b => {
      const on = b.dataset.pdstep === step;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    root.querySelectorAll('[data-pdpane]').forEach(p => { p.hidden = p.dataset.pdpane !== step; });
    if (step === 'drill'){
      if (!queue.length) start('all');
      else render();
    }
  }

  function setLadderDir(dir){
    const box = document.querySelector('#p-table [data-pdladder]'); if (!box) return;
    const d = dir === 'light' ? 'light' : 'heavy';
    box.dataset.dir = d;
    box.querySelectorAll('[data-pddir]').forEach(b => {
      const on = b.dataset.pddir === d;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    const grid = box.querySelector('.pd-ladder'); if (!grid) return;
    const cards = [...grid.querySelectorAll('.pd-step')];
    cards.sort((a, b) => d === 'light' ? (+b.dataset.rank - +a.dataset.rank) : (+a.dataset.rank - +b.dataset.rank));
    cards.forEach(c => grid.appendChild(c));
  }

  function open(step){
    showTab('table');
    if (typeof tcatSet === 'function') tcatSet('per');
    setStep(step || 'drill');
    const h = document.getElementById('table-22');
    if (h) h.scrollIntoView({behavior: 'smooth', block: 'start'});
  }

  document.addEventListener('click', e => {
    const pd = e.target.closest('#p-table .pd');
    if (!pd || e.target.closest('[data-kbart]')) return;

    const dir = e.target.closest('[data-pddir]');
    if (dir){ setLadderDir(dir.dataset.pddir); return; }

    const st = e.target.closest('[data-pdstep]');
    if (st){
      setStep(st.dataset.pdstep);
      if (st.closest('.pd-cta')){
        const h = document.getElementById('table-22');
        if (h) h.scrollIntoView({behavior: 'smooth', block: 'start'});
      }
      return;
    }
    const c = e.target.closest('[data-pdcat]');
    if (c){ start(c.dataset.pdcat); return; }

    const o = e.target.closest('[data-pdopt]');
    if (o && picked === null && idx < queue.length){
      picked = +o.dataset.pdopt;
      const it = queue[idx];
      if (picked === it.a) rightCount++;
      else wrong.push(it);
      render();
      return;
    }
    if (e.target.closest('[data-pdnext]')){
      idx++; picked = null; render(); return;
    }
    const rt = e.target.closest('[data-pdretry]');
    if (rt){
      if (rt.dataset.pdretry === 'wrong' && wrong.length) start(null, wrong.slice());
      else start(cat);
    }
  });

  return {start, setStep, setLadderDir, open};
})();
