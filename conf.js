/* ───────── 확신도 · 기출 간격 반복 (conf) ─────────
   🗂 기출·오답에서 채점한 직후 '확실·애매·찍음'을 한 번 누른다(안 눌러도 된다)
   - 확신하고 틀림(hypercorrection) → 가장 먼저 다시. 찍어서 맞힘 → 아직 모르는 것으로 보고 바로 다시
   - 애매하게 맞힘 → 1일 뒤, 확실히 맞힘(또는 표시 없음) → 연속 정답 수만큼 1→3→7→14→30일 뒤
   - 풀이 기록 S.ex[id] 에 c(확신도: s·u·g), sk(연속 정답), cw(확신 오답 횟수)를 덧붙인다. 기존 n·w·last·t 는 그대로
   - 지금 할 것(now-queue.js)·약점 탭(weak-db.js)이 CONF.due·CONF.prio 로 순서를 정한다 */
const CONF = (() => {
  const L = {s: '확실', u: '애매', g: '찍음'};
  const DAY = 864e5, IV = [1, 3, 7, 14, 30];
  /* 다음 복습 시각(ms). 기록이 없으면 null */
  function due(r){
    if (!r || !r.n) return null;
    const t = r.t || 0;
    if (!r.last || r.c === 'g') return t;
    if (r.c === 'u') return t + DAY;
    const sk = Math.max(1, r.sk || 1);
    return t + IV[Math.min(sk, IV.length) - 1] * DAY;
  }
  /* 다시 낼 순서(낮을수록 먼저): 확신 오답 → 오답 → 찍어서 맞힘 → 애매 → 간격 반복 */
  function prio(r){
    if (!r.last && (r.c === 's' || r.cw)) return 0;
    if (!r.last) return 1;
    if (r.c === 'g') return 2;
    if (r.c === 'u') return 3;
    return 4;
  }
  const known = r => !!(r && r.n && r.last && r.c !== 'g');   /* 알고 맞힌 것(찍어서 맞힌 건 제외) */

  /* 채점: 원래 기록(n·w·last·t)을 만든 뒤 연속 정답·확신 오답 횟수를 이어 붙인다 */
  const _xGrade = xGrade;
  xGrade = function(ok, pick){
    const e = X.queue[X.i];
    if (!e || X.picked !== null) return _xGrade.apply(this, arguments);
    const prev = Object.assign({}, exRec(e.id) || {});
    _xGrade.apply(this, arguments);
    const r = S.ex && S.ex[e.id]; if (!r) return;
    const streak = prev.n ? (prev.last ? (prev.sk || 1) : 0) : 0;
    r.sk = ok ? streak + 1 : 0;
    if (prev.cw) r.cw = prev.cw;
    X.cf = {id: e.id, v: null};
    save();
  };
  function setConf(v){
    const e = X.queue[X.i], r = e && S.ex && S.ex[e.id]; if (!r) return;
    const was = X.cf && X.cf.id === e.id ? X.cf.v : r.c || null;
    if (was === v) return;
    if (!r.last){ if (was === 's') r.cw = Math.max(0, (r.cw || 1) - 1); if (v === 's') r.cw = (r.cw || 0) + 1; if (!r.cw) delete r.cw; }
    r.c = v; X.cf = {id: e.id, v};
    save(); drawX();
  }
  const HINT = (r, c) => !c ? '' : (!r.last && c === 's') ? '확신하고 틀린 문제는 가장 먼저 다시 나옵니다.'
    : (r.last && c === 'g') ? '찍어서 맞힌 문제는 아직 모르는 것으로 보고 다시 냅니다.'
    : (r.last && c === 'u') ? '애매하게 맞힌 문제는 내일 다시 나옵니다.'
    : r.last ? '확실히 맞힌 문제는 점점 간격을 늘려 다시 나옵니다.' : '틀린 문제는 다시 나옵니다.';
  const _drawX = drawX;
  drawX = function(){
    _drawX.apply(this, arguments);
    if (X.done || X.picked === null || X.mock) return;
    const e = X.queue[X.i], r = e && exRec(e.id), nx = document.getElementById('x-next');
    if (!r || !nx || document.querySelector('#p-exam .xconf')) return;
    const c = r.c || null;
    nx.insertAdjacentHTML('beforebegin', `<div class="xconf" role="group" aria-label="확신도">
      <span class="xconf-l">얼마나 확신했나요?</span>
      ${['s', 'u', 'g'].map(k => `<button type="button" class="chip${c === k ? ' on' : ''}" data-xconf="${k}" aria-pressed="${c === k}">${L[k]}</button>`).join('')}
      ${c ? `<p class="small mute xconf-h">${HINT(r, c)}</p>` : ''}</div>`);
  };
  document.getElementById('p-exam').addEventListener('click', e => {
    const b = e.target.closest('[data-xconf]'); if (b) setConf(b.dataset.xconf);
  });
  /* 채점 뒤 단축키: Q 확실 · W 애매 · E 찍음 */
  document.addEventListener('keydown', e => {
    if (!document.getElementById('p-exam').classList.contains('on') || !X.sess || X.done || X.picked === null || X.mock) return;
    if (e.target.closest('input,select,textarea') || e.ctrlKey || e.metaKey || e.altKey) return;
    const v = {q: 's', w: 'u', e: 'g'}[e.key.toLowerCase()]; if (v){ e.preventDefault(); setConf(v); }
  });
  return {L, due, prio, known};
})();
