/* ───────── 실험실 → 진단·기록 (lab-diag) ─────────
   쓰지 않던 카드(추천 기본 루틴·가설 실험 아이디어)는 빼고, 보고 나서 할 행동이 있는 것만 남긴다
   - 📈 암기력 추적: 오늘 탭에서 옮겨 옴(처음 정답률 → 최근 정답률, 약한 주제)
   - 🎯 확신도 진단(새로): 확실·애매·찍음별 정답률. '확실'인데 틀리는 비율이 높으면 과신 → 확신 오답부터 다시
   - 남김: 학습법별 정답률, 최근 푼 카드 채점 뒤집기(접힘), 백지 복원 점수, 학습 기록 옮기기(rec-io) */
(() => {
  const LABEL = '🔬 진단·기록';
  const t = TABS.find(x => x[0] === 'lab'); if (t) t[1] = LABEL;
  const tb = document.querySelector('#tabs [data-id="lab"]'); if (tb) tb.textContent = LABEL;

  function memoryCard(){
    const st = cardStats();
    const weak = Object.entries(st.byTopic).filter(([, o]) => o.right + o.wrong >= 3)
      .map(([k, o]) => [k, pct(o.right, o.right + o.wrong)]).sort((a, b) => a[1] - b[1]).slice(0, 3);
    return `<div class="card dg-mem"><b>📈 암기력 추적</b>
      <p class="small mute" style="margin:4px 0 0">복습 카드를 처음 풀었을 때 정답률 → 가장 최근 정답률. 격차가 클수록 복습이 효과를 내고 있습니다.</p>
      <div class="row" style="margin-top:8px"><span>처음 <b>${pct(st.firstOk, st.first)}%</b> (${st.firstOk}/${st.first})</span> →
        <span>최근 <b>${pct(st.lastOk, st.seen)}%</b> (${st.lastOk}/${st.seen})</span></div>
      ${weak.length ? `<p style="margin:10px 0 0">⚠️ 약한 주제: ${weak.map(([k, p]) => `<span class="badge t">${esc(D.topics[k] || k)} ${p}%</span>`).join(' ')}</p>`
        : '<p class="mute small" style="margin:10px 0 0">카드를 3개 이상 푼 주제부터 약한 주제가 표시됩니다.</p>'}</div>`;
  }
  /* 확신도별 정답률(마지막 풀이 기준). 확실 90% 미만이면 과신 경고 */
  function confCard(){
    const by = {s: [0, 0], u: [0, 0], g: [0, 0]};
    Object.values(S.ex || {}).forEach(r => { if (r && r.c && by[r.c]){ by[r.c][1]++; if (r.last) by[r.c][0]++; } });
    const n = by.s[1] + by.u[1] + by.g[1];
    const cw = Object.values(S.ex || {}).filter(r => r && !r.last && (r.c === 's' || r.cw)).length;
    const row = (k, l, hint) => { const [o, a] = by[k], p = pct(o, a);
      return `<div class="wk-wrow"><span class="wk-wl">${l} <small>${a}문제</small></span>
        <span class="wk-bar" role="img" aria-label="정답률 ${p}%"><i class="ok" style="width:${p}%"></i></span><b class="wk-wn">${a ? p + '%' : '-'}</b><span class="mute small">${hint}</span></div>`; };
    const over = by.s[1] >= 5 && pct(by.s[0], by.s[1]) < 90;
    return `<div class="card dg-conf"><b>🎯 확신도 진단</b>
      <p class="small mute" style="margin:4px 0 8px">🗂 기출·오답에서 채점 뒤 고른 확실·애매·찍음별 정답률(마지막 풀이 기준). 확실은 90% 이상이어야 안전합니다.</p>
      ${n ? row('s', '확실', '') + row('u', '애매', '') + row('g', '찍음', '') : '<p class="mute small">아직 기록이 없습니다. 기출을 풀고 채점 뒤 확신도를 누르면 여기에 쌓입니다.</p>'}
      ${over ? `<p class="note" style="margin:10px 0 0">확실하다고 한 문제의 ${100 - pct(by.s[0], by.s[1])}%를 틀렸습니다. 원문 낱말 하나 바뀐 함정에 걸리는 신호입니다. 확신 오답부터 다시 보세요.</p>` : ''}
      ${cw ? `<div class="row" style="margin-top:10px"><span class="grow small">지금 다시 볼 확신 오답 <b>${cw}</b>문제</span><button class="rc" data-nowgo="exam">지금 할 것으로</button></div>` : ''}</div>`;
  }
  const _rLab = renderers.lab;
  renderers.lab = function(){
    _rLab.apply(this, arguments);
    const p = document.getElementById('p-lab'); if (!p) return;
    const h = p.querySelector('h2'); if (h) h.textContent = '진단·기록';
    p.querySelectorAll(':scope > .card').forEach(c => {
      const b = (c.querySelector('b') || {}).textContent || '';
      if (/추천 기본 루틴|실험 아이디어/.test(b)) c.remove();
      else if (/최근 푼 카드 기록 수정/.test(b) && !c.closest('details')){   /* 잘못 누른 채점 뒤집기는 가끔만 쓰니 접어 둔다 */
        const d = document.createElement('details'); d.className = 'card dg-fix';
        d.innerHTML = '<summary><b>✏️ 최근 푼 카드 채점 뒤집기</b> <span class="mute small">잘못 누른 채점 고치기</span></summary>';
        c.classList.remove('card'); c.replaceWith(d); d.appendChild(c);
        const b2 = c.querySelector('b'); if (b2) b2.remove();
      }
    });
    if (h) h.insertAdjacentHTML('afterend', memoryCard() + confCard());
  };
  /* 오늘 탭에서는 암기력 추적을 뺀다(진단·기록으로 옮김) */
  const _rToday = renderers.today;
  renderers.today = function(){
    _rToday.apply(this, arguments);
    document.querySelectorAll('#p-today .card').forEach(c => { if (/암기력 추적/.test((c.querySelector('b') || {}).textContent || '')) c.remove(); });
  };
})();
