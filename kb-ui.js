
/* ═══════════════ 기출 근거 DB 연결 (kb/ → D.kb) ═══════════════
   1) 기출 풀이: 정답 공개 뒤 근거 조문(누르면 원문 패널) · 함정(원문 → 바꾼 말) · 개정 차이
   2) 회독: 기출에 나온 조문 머리에 '기출 N' 배지
   3) 복습 카드: 기출 조문·함정 우선, 배지, 칩
   D.kb 는 build_artifact.py 가 kb/exam_kb.json 에서 줄여 넣는다. */
const KB = D.kb || {items: {}, arts: {}};
const kbArtLabel = k => { const [law, no] = k.split(':'); return law + ' ' + (no.startsWith('별표') ? no.replace('별표', '별표 ') : no.startsWith('인사서식') ? no.replace('인사서식', '인사서식 ') : nl(no)); };
const kbPeekKey = k => { const [law, no] = k.split(':'); return no.startsWith('별표') ? 'b|' + law + ':' + no.replace('별표', '') : no.startsWith('인사서식') ? 'b|' + law + ':서' + no.replace('인사서식', '') : 'a|' + k; };
const KB_ST = {'확인됨': '', '일부확인': '일부 확인', '확인필요': '근거 확인 필요', '개정차이': '지금 원문과 다름'};

const kbTrapHtml = t => !t[0] ? `<span class="kbtag">끼워 넣음</span> <span class="kbalt">${esc(t[1])}</span>`
  : !t[1] ? `<span class="kbtag">빠뜨림</span> <span class="kbo">${esc(t[0])}</span>`
  : `<span class="kbo">${esc(t[0])}</span><span class="kbarrow">→</span><span class="kbalt">${esc(t[1])}</span>`;

function kbExamBox(id){
  const r = KB.items[id]; if (!r) return '';
  const arts = (r.a || []).map(k => `<button class="kbchip" data-kbart="${esc(k)}">${esc(kbArtLabel(k))}</button>`).join('');
  const traps = (r.t || []).map(t => `<li>${kbTrapHtml(t)}<span class="mute small"> ${esc(t[2] || '')}</span></li>`).join('');
  return `<div class="kbx">
    <div class="kbx-h"><span class="kbx-t">기출 근거</span><span class="kbtag">${esc(r.f)}</span><span class="kbtag">난이도 ${r.lv}</span>${r.c ? '<span class="kbtag">사례</span>' : ''}${KB_ST[r.st] ? `<span class="kbtag warn">${esc(KB_ST[r.st])}</span>` : ''}</div>
    ${arts ? `<div class="kbx-row"><span class="kbx-l">근거 조문</span><div class="kbchips">${arts}</div></div>` : ''}
    ${traps ? `<div class="kbx-row"><span class="kbx-l">함정<br><small>원문 → 보기</small></span><ul class="kbtraps">${traps}</ul></div>` : ''}
    ${r.n ? `<p class="kbnote">${esc(r.n)}</p>` : ''}
  </div>`;
}
if (typeof drawX === 'function'){
  const _drawX = drawX;
  drawX = function(){
    _drawX.apply(this, arguments);
    const e = X.queue && X.queue[X.i], ex = $('#p-exam .xex');
    if (e && ex && KB.items[e.id]){
      ex.insertAdjacentHTML('afterend', kbExamBox(e.id));
      if (/자료 해설 오류/.test(KB.items[e.id].n || '')){   // 원문과 다른 자료 해설은 표시만 남기고 경고
        ex.classList.add('kbbad');
        ex.insertAdjacentHTML('afterbegin', '<span class="kbtag warn">이 해설은 원문과 다름 · 아래 기출 근거를 보세요</span><br>');
      }
    }
  };
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-kbart]'); if (!b) return;
  if (typeof openPeek === 'function') openPeek(kbPeekKey(b.dataset.kbart), !!b.closest('#pk'));
});
/* 회독·참조 패널: 기출에 나온 조문 배지(누르면 말바꾸기 함정·출제 초점 펼침) */
function kbKeyFromPeek(ref){
  const m = /^([ab])\|([^:]+):(.+)$/.exec(String(ref || ''));
  if (!m) return '';
  if (m[1] === 'a') return m[2] + ':' + m[3];
  return m[3].startsWith('서') ? m[2] + ':인사서식' + m[3].slice(1) : m[2] + ':별표' + m[3];
}
function makeKbBadge(artKey, a){
  const tag = document.createElement('button');
  tag.type = 'button';
  const tc = (a.t && a.t.length) || 0;
  tag.className = 'kbb' + (tc ? ' has-trap' : '');
  tag.textContent = '기출 ' + a.n;   /* tests/kb-test.mjs 호환: textContent 유지 */
  tag.dataset.kbToggle = artKey;
  tag.setAttribute('aria-expanded', 'false');
  const yr = (a.y || []).join(', ');
  tag.title = `${yr}년 기출` + (tc ? ` · 함정 ${tc}건 (눌러서 보기)` : ' (눌러서 정보 보기)');
  tag.setAttribute('aria-label', `기출 ${a.n}번 출제 (${yr}년)` + (tc ? `, 말바꾸기 함정 ${tc}건` : ''));
  return tag;
}
function isKbHideMode(el){
  if (el && el.closest && el.closest('#pk')){
    const pk = document.getElementById('pk');
    return ((pk && pk.dataset.pkrd) || '0') !== '0';
  }
  return (document.body.dataset.rd || '0') !== '0';
}
function syncKbBadges(scope, artKey, expanded){
  if (!scope) return;
  scope.querySelectorAll('.kbb[data-kb-toggle]').forEach(btn => {
    if (btn.dataset.kbToggle === artKey) btn.setAttribute('aria-expanded', String(!!expanded));
  });
}
function collapseKbBoxes(scope){
  if (!scope) return;
  scope.querySelectorAll('.kb-art-box:not([hidden])').forEach(box => { box.hidden = true; });
  scope.querySelectorAll('.kbb[data-kb-toggle][aria-expanded="true"]').forEach(btn => { btn.setAttribute('aria-expanded', 'false'); });
}
function buildKbArtBox(artKey, a){
  const box = document.createElement('div');
  box.className = 'kb-art-box';
  box.dataset.kbBox = artKey;
  box.hidden = true;
  const focus = (a.f || []).map(f => `<span class="kbtag">${esc(f)}</span>`).join('');
  const yrText = (a.y || []).join('·');
  const trapList = (a.t || []).map(t => {
    const yrs = (t[3] && t[3].length) ? `<span class="kb-yr">${esc(t[3].map(y => String(y).slice(-2)).join('·'))}</span>` : '';
    const why = t[2] ? `<span class="mute small kb-why"> ${esc(t[2])}</span>` : '';
    return `<li>${kbTrapHtml(t)}${yrs}${why}</li>`;
  }).join('');
  const bodyHtml = trapList
    ? `<div class="kbx-row"><span class="kbx-l">말바꾸기<br><small>원문 → 보기</small></span><ul class="kbtraps">${trapList}</ul></div>`
    : '<p class="mute small kb-art-empty">기록된 말바꾸기 함정은 없습니다. (출제 연도·초점 기준으로 원문 빈칸·주관식·정오 출제)</p>';
  box.innerHTML = `<div class="kb-art-h"><span class="kbx-t">기출 ${a.n}회</span>${yrText ? `<span class="kbtag">${esc(yrText)}년</span>` : ''}${focus}<button type="button" class="kb-art-close" data-kb-close="1" aria-label="접기" title="접기">✕</button></div>${bodyHtml}`;
  if (typeof linkifyNodes === 'function'){
    const law = artKey.split(':')[0];
    linkifyNodes(box.querySelectorAll('.kb-why'), () => law, {noExt: true});
  }
  return box;
}
function toggleKbArtBox(triggerEl, artKey){
  const a = KB.arts[artKey];
  if (!a) return;
  if (isKbHideMode(triggerEl)){
    if (typeof toast === 'function') toast('가리기 모드에서는 기출 함정을 숨깁니다. 원문(👁)에서 확인하세요.');
    return;
  }
  const pkBody = triggerEl.closest('#pk') ? document.getElementById('pk-body') : null;
  let scope, findBox, mount;
  if (pkBody){
    scope = document.getElementById('pk');
    findBox = () => [...pkBody.querySelectorAll(':scope > .kb-art-box')].find(el => el.dataset.kbBox === artKey) || null;
    mount = () => { const b = buildKbArtBox(artKey, a); pkBody.insertBefore(b, pkBody.firstChild); return b; };
  } else {
    const art = triggerEl.closest('.art');
    if (!art) return;
    scope = art;
    findBox = () => [...art.querySelectorAll(':scope > .kb-art-box')].find(el => el.dataset.kbBox === artKey) || null;
    mount = () => {
      const b = buildKbArtBox(artKey, a);
      const h = art.querySelector('.art-h');
      if (h) h.insertAdjacentElement('afterend', b);
      else art.insertBefore(b, art.firstChild);
      return b;
    };
  }
  const box = findBox() || mount();
  const open = box.hidden;
  box.hidden = !open;
  syncKbBadges(scope, artKey, open);
}
function kbBadges(root){
  (root.matches && root.matches('.art[id^="a-"]') ? [root] : root.querySelectorAll ? root.querySelectorAll('.art[id^="a-"]') : []).forEach(el => {
    if (el.dataset.kb) return; el.dataset.kb = '1';
    const artKey = el.id.slice(2), a = KB.arts[artKey], h = el.querySelector('.art-h'); if (!a || !h) return;
    const sp = h.querySelector('.sp, .rc');
    const tag = makeKbBadge(artKey, a);
    sp ? h.insertBefore(tag, sp) : h.appendChild(tag);
  });
}
let _kbPkObs = null;
function attachKbPkObserver(){
  if (_kbPkObs) return;
  const pk = document.getElementById('pk');
  if (!pk) return;
  _kbPkObs = new MutationObserver(() => {
    if ((pk.dataset.pkrd || '0') !== '0') collapseKbBoxes(pk);
  });
  _kbPkObs.observe(pk, {attributes: true, attributeFilter: ['data-pkrd']});
}
if (typeof renderPeek === 'function'){
  const _renderPeekKb = renderPeek;
  renderPeek = async function(){
    const peekRef = (typeof PK !== 'undefined' && PK.stack && PK.stack.length) ? PK.stack[PK.stack.length - 1] : '';
    await _renderPeekKb.apply(this, arguments);
    attachKbPkObserver();
    const ti = document.getElementById('pk-ti');
    if (!ti) return;
    ti.querySelectorAll('.kbb').forEach(x => x.remove());
    const artKey = kbKeyFromPeek(peekRef), a = artKey && KB.arts[artKey];
    if (a) ti.appendChild(makeKbBadge(artKey, a));
  };
}
document.addEventListener('click', ev => {
  const tgl = ev.target.closest('[data-kb-toggle]');
  if (tgl){
    ev.preventDefault();
    ev.stopPropagation();
    toggleKbArtBox(tgl, tgl.dataset.kbToggle);
    return;
  }
  const cls = ev.target.closest('[data-kb-close]');
  if (cls){
    const box = cls.closest('.kb-art-box');
    if (box){
      const artKey = box.dataset.kbBox;
      box.hidden = true;
      const scope = box.closest('#pk') || box.closest('.art') || document;
      syncKbBadges(scope, artKey, false);
    }
  }
});
new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.nodeType === 1 && kbBadges(n)))).observe(document.body, {childList: true, subtree: true});
new MutationObserver(() => {
  if ((document.body.dataset.rd || '0') !== '0') collapseKbBoxes(document.getElementById('r-body'));
}).observe(document.body, {attributes: true, attributeFilter: ['data-rd']});

/* ═════ 복습 카드: 기출 조문·함정 우선 (make_cards.py 의 trap·ty, D.kb.arts) ═════
   - 카드에 '기출 N' '함정' 배지, 답을 본 뒤 시험에서 바꿔 낸 말
   - 같은 상자 안에서는 함정 → 기출 조문 → 나머지 순서 ('전체 무작위'는 그대로)
   - 칩으로 기출 조문·함정 카드만 고른다 */
Q.kbf = 'all';
const cardKb = c => {
  const hits = (c.art ? [c.art] : cardArts(c)).map(k => KB.arts[k]).filter(Boolean);
  return hits.length ? {n: Math.max(...hits.map(a => a.n)), y: Math.max(...hits.flatMap(a => a.y))} : null;
};
const cardTier = c => c.trap ? 0 : cardKb(c) ? 1 : 2;
const KBF = {all: () => true, ex: c => cardTier(c) < 2, trap: c => !!c.trap};
const _buildQueue = buildQueue;
buildQueue = function(){
  const lim = Q.limit; Q.limit = 0;
  let cs = _buildQueue().filter(KBF[Q.kbf]);
  Q.limit = lim;
  if (Q.mode !== 'all') cs = cs.map(c => [c, S.cards[c.id]?.box ?? 0, cardTier(c)]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(x => x[0]);
  return lim ? cs.slice(0, lim) : cs;
};
const _drawQuizHome = drawQuizHome;
drawQuizHome = function(){
  _drawQuizHome();
  const scope = $('#q-scope'), lb = scope && scope.closest('label'); if (!lb) return;
  const pool = (Q.scope ? D.cards.filter(inScope) : D.cards).filter(c => inGroup(c));
  const chips = [['all', '전체'], ['ex', '기출 조문'], ['trap', '함정']].map(([k, t]) =>
    `<button class="chip ${Q.kbf === k ? 'on' : ''}" data-kbf="${k}" aria-pressed="${Q.kbf === k}">${t} ${pool.filter(KBF[k]).length}</button>`).join('');
  lb.insertAdjacentHTML('beforebegin', `<div class="row" style="margin:0 0 8px" role="group" aria-label="기출 기준으로 고르기">${chips}</div>`);
};
$('#p-quiz').addEventListener('click', e => {
  const b = e.target.closest('[data-kbf]'); if (!b) return;
  syncQ(); Q.kbf = b.dataset.kbf; drawQuizHome();
});
const kbTrapLine = c => !c.trap ? '' : `<div class="kbcard"><span class="kbx-l">기출 함정${c.ty ? ` ${c.ty.join('·')}` : ''}</span> ${c.trap.map(t =>
  t ? `<span class="kbalt">${esc(t)}</span>` : '<span class="kbtag">빠뜨림</span>').join(' ')}</div>`;
function kbCardMarks(c){
  const card = $('#p-quiz .card'), last = card && [...card.querySelectorAll(':scope > .badge')].pop(), k = cardKb(c);
  if (last && !card.querySelector('.kbcb')) last.insertAdjacentHTML('afterend',
    (k ? `<span class="badge kbcb" title="${k.y}년에도 출제">기출 ${k.n}</span>` : '') + (c.trap ? '<span class="badge kbcb kbct">함정</span>' : ''));
  const ans = card && card.querySelector('.ans');
  if (ans && !card.querySelector('.kbcard')) ans.insertAdjacentHTML('afterend', kbTrapLine(c));
}
const _drawCardKb = drawCard;
drawCard = function(){ _drawCardKb(); const c = Q.sess && Q.queue[Q.i]; if (c) kbCardMarks(c); };
const _revealKb = reveal;
reveal = function(){ _revealKb(); const c = Q.queue[Q.i]; if (c) kbCardMarks(c); };

/* ═════ 스터디 답지 반영 (kb/study/답지.json → D.stFix) ═════
   2주차 내 답은 처음에 Claude 가채점 기준으로 오답노트에 seed 됐다. 답지로 맞음/틀림이 바뀐 문항만 한 번 바로잡는다.
   seed 그대로(n=1, 가채점 기준 결과)인 기록만 고치고, 그 뒤 다시 푼 기록은 건드리지 않는다. */
const ST_FIX = D.stFix || {};
function stFixSeeds(){
  try {
    if (!S.seeds || !S.seeds.st2 || S.seeds.st2fix) return;
    Object.entries(ST_FIX).forEach(([id, [was, now]]) => {
      const r = S.ex && S.ex[id];
      if (r && r.n === 1 && r.last === was) { r.last = now; r.w = now ? 0 : 1; }
    });
    S.seeds.st2fix = 1; save();
  } catch(e){}
}
/* 서버 기록을 받은 뒤(initSync 가 applySeeds 를 부를 때)에만 고친다 — 먼저 저장하면 이 기기의 낡은 기록이 서버를 덮을 수 있다.
   서버 없이 열 때는 initSync 가 원래 applySeeds 를 이미 setTimeout 에 걸어 두었으므로 그 뒤에 따로 부른다. */
const _applySeeds = applySeeds;
applySeeds = function(){ _applySeeds(); stFixSeeds(); };
if (!(window.claude && window.claude.use)) setTimeout(stFixSeeds, 0);
