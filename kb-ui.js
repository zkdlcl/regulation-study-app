
/* ═══════════════ 기출 근거 DB 연결 (kb/ → D.kb) ═══════════════
   1) 기출 풀이: 정답 공개 뒤 근거 조문(누르면 원문 패널) · 함정(원문 → 바꾼 말) · 개정 차이
   2) 회독: 기출에 나온 조문 머리에 '기출 N' 배지
   3) 복습 카드: 기출 조문·함정 우선, 배지, 칩
   D.kb 는 build_artifact.py 가 kb/exam_kb.json 에서 줄여 넣는다. */
const KB = D.kb || {items: {}, arts: {}};
const kbArtLabel = k => { const [law, no] = k.split(':'); return law + ' ' + (no.startsWith('별표') ? no.replace('별표', '별표 ') : no.startsWith('인사서식') ? no.replace('인사서식', '인사서식 ') : nl(no)); };
const kbPeekKey = k => { const [law, no] = k.split(':'); return no.startsWith('별표') ? 'b|' + law + ':' + no.replace('별표', '') : no.startsWith('인사서식') ? 'b|' + law + ':서' + no.replace('인사서식', '') : 'a|' + k; };
const KB_ST = {'확인됨': '', '일부확인': '일부 확인', '확인필요': '근거 확인 필요', '개정차이': '지금 원문과 다름'};

const kbAltHtml = s => `<span class="kbalt"><span class="kb-x" aria-hidden="true">×</span><span class="kb-alt-t">${esc(s)}</span></span>`;
const kbTrapHtml = t => !t[0] ? `<span class="kbtag">끼워 넣음</span> ${kbAltHtml(t[1])}`
  : !t[1] ? `<span class="kbtag">빠뜨림</span> <span class="kbo">${esc(t[0])}</span>`
  : `<span class="kbo">${esc(t[0])}</span><span class="kbarrow">→</span>${kbAltHtml(t[1])}`;

function kbExamBox(id){
  const r = KB.items[id]; if (!r) return '';
  const arts = (r.a || []).map(k => `<button class="kbchip" data-kbart="${esc(k)}">${esc(kbArtLabel(k))}</button>`).join('');
  const traps = (r.t || []).map(t => `<li>${kbTrapHtml(t)}<span class="mute small"> ${esc(t[2] || '')}</span></li>`).join('');
  return `<div class="kbx">
    <div class="kbx-h"><span class="kbx-t">기출 근거</span><span class="kbtag">${esc(r.f)}</span><span class="kbtag">난이도 ${r.lv}</span>${r.c ? '<span class="kbtag">사례</span>' : ''}${KB_ST[r.st] ? `<span class="kbtag warn">${esc(KB_ST[r.st])}</span>` : ''}</div>
    ${arts ? `<div class="kbx-row"><span class="kbx-l">근거 조문</span><div class="kbchips">${arts}</div></div>` : ''}
    ${traps ? `<div class="kbx-row"><span class="kbx-l">함정<br><small>원문 → 바꾼 선지</small></span><ul class="kbtraps">${traps}</ul></div>` : ''}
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
  tag.dataset.kbTitle = tag.title;
  tag.setAttribute('aria-label', `기출 ${a.n}번 출제 (${yr}년)` + (tc ? `, 말바꾸기 함정 ${tc}건` : ''));
  return tag;
}
function kbHideModeOf(el){
  if (el && (el.id === 'pk' || (el.closest && el.closest('#pk')))){
    const pk = document.getElementById('pk');
    return (pk && pk.dataset.pkrd) || '0';
  }
  return document.body.dataset.rd || '0';
}
function kbUnrevealedCount(scope){
  if (!scope) return 0;
  const mode = kbHideModeOf(scope);
  if (mode === '0') return 0;
  const bodyScope = kbArtBodyScope(scope);
  if (!bodyScope || !bodyScope.querySelectorAll) return 0;
  const sel = mode === '1' ? '.b.b1:not(.rev)' : '.b:not(.rev)';
  let cnt = 0;
  bodyScope.querySelectorAll(sel).forEach(el => {
    if (el.closest('.kb-art-box, .rev27-box, .del-old, .amend, [hidden]')) return;
    if (!/\S/.test(el.textContent || '')) return;
    cnt++;
  });
  return cnt;
}
function syncKbLockState(scope){
  if (!scope || !scope.querySelectorAll) return;
  const isSingle = scope.id === 'pk' || (scope.matches && scope.matches('.art[id^="a-"]'));
  const targets = isSingle ? [scope] : [...scope.querySelectorAll('.art[id^="a-"]')];
  targets.forEach(targetScope => {
    const btn = targetScope.id === 'pk'
      ? targetScope.querySelector('#pk-ti .kbb[data-kb-toggle]')
      : targetScope.querySelector('.art-h .kbb[data-kb-toggle]');
    if (!btn) return;
    const mode = kbHideModeOf(targetScope);
    const rem = kbUnrevealedCount(targetScope);
    const locked = rem > 0;
    const wasLocked = btn.classList.contains('is-locked');
    btn.classList.toggle('is-locked', locked);
    const baseTitle = btn.dataset.kbTitle || btn.title || '';
    btn.title = locked ? `남은 빈칸 ${rem}개를 다 확인하면 열 수 있어요` : baseTitle;
    if (locked){
      const artKey = btn.dataset.kbToggle;
      const openBox = targetScope.querySelector('.kb-art-box:not([hidden])');
      if (openBox){
        openBox.hidden = true;
        clearKbHighlights(kbArtBodyScope(targetScope));
        syncKbBadges(targetScope, artKey, false);
      }
    } else if (wasLocked && mode !== '0'){
      btn.classList.remove('is-unlocked');
      void btn.offsetWidth;
      btn.classList.add('is-unlocked');
      setTimeout(() => btn.classList.remove('is-unlocked'), 700);
    }
  });
}
function syncKbBadges(scope, artKey, expanded){
  if (!scope) return;
  scope.querySelectorAll('.kbb[data-kb-toggle]').forEach(btn => {
    if (btn.dataset.kbToggle === artKey) btn.setAttribute('aria-expanded', String(!!expanded));
  });
}
const KB_SKIP_SEL = '.slot-guide, .kb-inline, .kb-inline-grp, .amend, .del-rev-badge, .ln-madd, .memo-pin, .kb-art-box';
const KB_UNIT_SKIP_SEL = 'td, th, .kb-art-box, .memo-rail, .memo-note, .rev27-box, .ihf-box';
function kbArtBodyScope(scope){
  if (!scope) return null;
  if (scope.id === 'pk') return scope.querySelector('#pk-body .pk-art') || scope.querySelector('#pk-body');
  if (scope.classList && scope.classList.contains('pk-body')) return scope.querySelector('.pk-art') || scope;
  return scope;
}
function clearKbHighlights(scope){
  if (!scope || !scope.querySelectorAll) return;
  scope.querySelectorAll('.kb-inline-grp, .kb-inline').forEach(el => el.remove());
  scope.querySelectorAll('mark.kb-hl').forEach(m => {
    const p = m.parentNode;
    if (!p) return;
    while (m.firstChild) p.insertBefore(m.firstChild, m);
    p.removeChild(m);
    p.normalize();
  });
}
function kbCollectUnits(bodyScope){
  if (!bodyScope || !bodyScope.querySelectorAll) return [];
  const units = [];
  bodyScope.querySelectorAll('.ln, td, th').forEach(el => {
    if (el.matches('.ln')){
      if (!el.closest(KB_UNIT_SKIP_SEL)) units.push(el);
    } else if (!el.closest('.kb-art-box')){
      units.push(el);
    }
  });
  return units;
}
function kbUnitLocMap(bodyScope){
  const map = new Map();
  let curPara = '', curHo = '', curMok = '';
  bodyScope.querySelectorAll('.ln, td, th').forEach(el => {
    if (!el.matches('.ln')){
      if (!el.closest('.kb-art-box')) map.set(el, '표');
      return;
    }
    if (el.closest(KB_UNIT_SKIP_SEL)) return;
    const raw = (el.querySelector(':scope > .lno, b > .lno')?.textContent || el.textContent || '').trimStart();
    const mPara = raw.match(/^([①-⑳])/);
    const mHo = !mPara && raw.match(/^(\d+(?:의\d+)?)\.(?!\d)/);
    const mMok = !mPara && !mHo && raw.match(/^([가-힣])\./);
    if (mPara){ curPara = mPara[1]; curHo = ''; curMok = ''; }
    else if (mHo){ curHo = mHo[1] + '호'; curMok = ''; }
    else if (mMok){ curMok = mMok[1] + '목'; }
    let loc = '';
    if (curMok) loc = curHo ? `${curHo} ${curMok}` : curMok;
    else if (curPara && curHo) loc = `${curPara}-${curHo}`;
    else if (curHo) loc = curHo;
    else if (curPara) loc = `${curPara}항`;
    map.set(el, loc);
  });
  return map;
}
function kbUnitTextNodes(unit){
  const nodes = [];
  const walker = document.createTreeWalker(unit, NodeFilter.SHOW_TEXT, {
    acceptNode(node){
      if (!node.nodeValue) return NodeFilter.FILTER_REJECT;
      const p = node.parentElement;
      if (p && p.closest(KB_SKIP_SEL)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  let n;
  while ((n = walker.nextNode())) nodes.push(n);
  return nodes;
}
function kbNormWithMap(str){
  let out = '';
  const starts = [], ends = [];
  let inWs = false;
  for (let i = 0; i < str.length; i++){
    const ch = str[i];
    if (/\s/.test(ch)){
      if (out.length && !inWs){
        out += ' '; starts.push(i); ends.push(i + 1);
      } else if (out.length && inWs){
        ends[ends.length - 1] = i + 1;
      }
      inWs = true;
    } else {
      out += /[·ㆍ・]/.test(ch) ? '·' : ch;
      starts.push(i); ends.push(i + 1);
      inWs = false;
    }
  }
  if (out.endsWith(' ')){ out = out.slice(0, -1); starts.pop(); ends.pop(); }
  return {norm: out, starts, ends};
}
function kbNormSimple(str){
  return String(str || '').replace(/\s+/g, ' ').replace(/[·ㆍ・]/g, '·').trim();
}
function kbFindSpan(text, needle, fromIdx){
  if (!needle) return null;
  const f = fromIdx || 0;
  let pos = text.indexOf(needle, f);
  if (pos >= 0) return {start: pos, end: pos + needle.length};
  const nt = kbNormWithMap(text);
  const nn = kbNormSimple(needle);
  if (!nn) return null;
  let nFrom = 0;
  if (f > 0){
    const idx = nt.ends.findIndex(e => e > f);
    nFrom = idx >= 0 ? idx : nt.norm.length;
  }
  const nPos = nt.norm.indexOf(nn, nFrom);
  if (nPos < 0) return null;
  const endIdx = nPos + nn.length - 1;
  return {start: nt.starts[nPos], end: nt.ends[endIdx]};
}
function kbBuildInlineGrp(items){
  const grp = document.createElement('span');
  grp.className = 'kb-inline-grp';
  const show = items.slice(0, 2);
  show.forEach(it => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'kb-inline';
    btn.dataset.kbTi = String(it.ti);
    btn.title = '기출 오답 · 눌러서 위 설명 보기';
    if (!it.alt){
      btn.textContent = '− 빠뜨림';
    } else {
      btn.innerHTML = `<span class="kb-x" aria-hidden="true">×</span><span class="kb-alt-t">${esc(it.alt)}</span>`;
    }
    grp.appendChild(btn);
  });
  if (items.length > 2){
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'kb-inline kb-inline-more';
    more.dataset.kbTi = String(items[0].ti);
    more.title = `외 ${items.length - 2}건 더 · 눌러서 위 설명 보기`;
    more.textContent = `+${items.length - 2}`;
    grp.appendChild(more);
  }
  return grp;
}
function kbWrapUnitGroup(unit, nodes, meta, grp){
  const tisStr = grp.items.map(x => x.ti).join(',');
  let lastMark = null;
  const touches = [];
  for (let i = 0; i < nodes.length; i++){
    const m = meta[i];
    if (m.end <= grp.start || m.start >= grp.end) continue;
    touches.push({node: nodes[i], s: Math.max(grp.start, m.start) - m.start, e: Math.min(grp.end, m.end) - m.start});
  }
  // 뒤쪽 노드부터 분할해 앞쪽 인덱스가 깨지지 않게 처리
  for (let i = touches.length - 1; i >= 0; i--){
    const {node, s, e} = touches[i];
    const target = s > 0 ? node.splitText(s) : node;
    const len = e - s;
    if (len < target.nodeValue.length) target.splitText(len);
    const mark = document.createElement('mark');
    mark.className = 'kb-hl';
    mark.dataset.kbTis = tisStr;
    target.parentNode.insertBefore(mark, target);
    mark.appendChild(target);
    if (i === touches.length - 1) lastMark = mark;
  }
  if (lastMark){
    const host = lastMark.closest('.b, .xr, .fin-tip');
    const anchor = host && unit.contains(host) ? host : lastMark;
    anchor.after(kbBuildInlineGrp(grp.items));
  }
}
function applyKbHighlights(bodyScope, artKey, a, box){
  if (!bodyScope || !a || !a.t || !a.t.length) return;
  const units = kbCollectUnits(bodyScope);
  if (!units.length) return;
  const locMap = kbUnitLocMap(bodyScope);
  const unitData = units.map(unit => {
    const nodes = kbUnitTextNodes(unit);
    const meta = [];
    let text = '';
    for (const n of nodes){
      const start = text.length;
      text += n.nodeValue;
      meta.push({start, end: text.length});
    }
    return {unit, nodes, meta, text, loc: locMap.get(unit) || ''};
  });
  const byUnit = new Map();
  const matchedLoc = new Map();
  a.t.forEach((t, ti) => {
    const orig = String(t[0] || '').trim();
    if (!orig) return;
    const ctx = String(t[4] || '').trim();
    let found = null;
    if (ctx){
      for (let ui = 0; ui < unitData.length; ui++){
        const cs = kbFindSpan(unitData[ui].text, ctx, 0);
        if (!cs) continue;
        const os = kbFindSpan(unitData[ui].text, orig, cs.start);
        if (os && os.start < cs.end){ found = {ui, start: os.start, end: os.end}; break; }
      }
    }
    if (!found){
      for (let ui = 0; ui < unitData.length; ui++){
        const os = kbFindSpan(unitData[ui].text, orig, 0);
        if (os){ found = {ui, start: os.start, end: os.end}; break; }
      }
    }
    if (!found) return;
    if (!byUnit.has(found.ui)) byUnit.set(found.ui, []);
    byUnit.get(found.ui).push({start: found.start, end: found.end, ti, alt: String(t[1] || '').trim()});
    matchedLoc.set(ti, unitData[found.ui].loc);
  });
  byUnit.forEach((ranges, ui) => {
    const ud = unitData[ui];
    ranges.sort((x, y) => x.start - y.start || x.end - y.end);
    const groups = [];
    ranges.forEach(r => {
      const prev = groups[groups.length - 1];
      if (prev && r.start < prev.end){
        prev.end = Math.max(prev.end, r.end);
        prev.items.push({ti: r.ti, alt: r.alt});
      } else {
        groups.push({start: r.start, end: r.end, items: [{ti: r.ti, alt: r.alt}]});
      }
    });
    // 뒤에서 앞으로 적용해 앞 그룹 오프셋 유지 (TextNode 재수집으로 안전 처리)
    groups.sort((x, y) => y.start - x.start).forEach(grp => {
      const nodes = kbUnitTextNodes(ud.unit);
      const meta = [];
      let off = 0;
      for (const n of nodes){
        meta.push({start: off, end: off + n.nodeValue.length});
        off += n.nodeValue.length;
      }
      kbWrapUnitGroup(ud.unit, nodes, meta, grp);
    });
  });
  if (box){
    matchedLoc.forEach((loc, ti) => {
      const li = box.querySelector(`.kb-trap-item[data-kb-ti="${ti}"]`);
      if (!li) return;
      li.classList.add('is-linked');
      li.tabIndex = 0;
      li.title = '눌러서 본문 위치로 이동';
      if (loc && !li.querySelector('.kb-loc')){
        const sp = document.createElement('span');
        sp.className = 'kb-loc';
        sp.textContent = loc;
        li.insertBefore(sp, li.firstChild);
      }
    });
  }
}
function pulseKbEl(el){
  if (!el) return;
  el.classList.remove('is-pulse');
  void el.offsetWidth;
  el.classList.add('is-pulse');
  setTimeout(() => el.classList.remove('is-pulse'), 1200);
}
function collapseKbBoxes(scope){
  if (!scope) return;
  scope.querySelectorAll('.kb-art-box:not([hidden])').forEach(box => { box.hidden = true; });
  scope.querySelectorAll('.kbb[data-kb-toggle][aria-expanded="true"]').forEach(btn => { btn.setAttribute('aria-expanded', 'false'); });
  clearKbHighlights(scope);
}
function buildKbArtBox(artKey, a){
  const box = document.createElement('div');
  box.className = 'kb-art-box';
  box.dataset.kbBox = artKey;
  box.hidden = true;
  const focus = (a.f || []).map(f => `<span class="kbtag">${esc(f)}</span>`).join('');
  const yrText = (a.y || []).join('·');
  const trapList = (a.t || []).map((t, idx) => {
    const yrs = (t[3] && t[3].length) ? `<span class="kb-yr" title="${esc(t[3].join('·'))}년 기출">${esc(t[3].map(y => "'" + String(y).slice(-2)).join('·'))}</span>` : '';
    const why = t[2] ? `<span class="mute small kb-why"> ${esc(t[2])}</span>` : '';
    return `<li class="kb-trap-item" data-kb-ti="${idx}">${kbTrapHtml(t)}${yrs}${why}</li>`;
  }).join('');
  const bodyHtml = trapList
    ? `<div class="kbx-row"><span class="kbx-l">기출 오답<br><small>원문 → 바꾼 선지</small></span><ul class="kbtraps">${trapList}</ul></div>`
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
  const lockScope = triggerEl.closest('#pk') || triggerEl.closest('.art');
  const rem = kbUnrevealedCount(lockScope);
  if (rem > 0){
    syncKbLockState(lockScope);
    if (typeof toast === 'function') toast(`남은 빈칸 ${rem}개를 다 확인하면 기출 함정을 볼 수 있어요.`);
    return;
  }
  const pkBody = triggerEl.closest('#pk') ? document.getElementById('pk-body') : null;
  let scope, bodyScope, findBox, mount;
  if (pkBody){
    scope = document.getElementById('pk');
    bodyScope = kbArtBodyScope(pkBody);
    findBox = () => [...pkBody.querySelectorAll(':scope > .kb-art-box')].find(el => el.dataset.kbBox === artKey) || null;
    mount = () => { const b = buildKbArtBox(artKey, a); pkBody.insertBefore(b, pkBody.firstChild); return b; };
  } else {
    const art = triggerEl.closest('.art');
    if (!art) return;
    scope = art;
    bodyScope = art;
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
  clearKbHighlights(bodyScope);
  if (open) applyKbHighlights(bodyScope, artKey, a, box);
  syncKbBadges(scope, artKey, open);
}
function kbBadges(root){
  (root.matches && root.matches('.art[id^="a-"]') ? [root] : root.querySelectorAll ? root.querySelectorAll('.art[id^="a-"]') : []).forEach(el => {
    if (el.dataset.kb) return; el.dataset.kb = '1';
    const artKey = el.id.slice(2), a = KB.arts[artKey], h = el.querySelector('.art-h'); if (!a || !h) return;
    const sp = h.querySelector('.sp, .rc');
    const tag = makeKbBadge(artKey, a);
    sp ? h.insertBefore(tag, sp) : h.appendChild(tag);
    queueMicrotask(() => syncKbLockState(el));
  });
}
let _kbPkObs = null;
function attachKbPkObserver(){
  if (_kbPkObs) return;
  const pk = document.getElementById('pk');
  if (!pk) return;
  _kbPkObs = new MutationObserver(() => {
    if ((pk.dataset.pkrd || '0') !== '0') collapseKbBoxes(pk);
    queueMicrotask(() => syncKbLockState(pk));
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
    syncKbLockState(document.getElementById('pk'));
  };
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('.b');
  if (b && b.closest('#r-body, #pk')){
    const lockScope = b.closest('#pk') || b.closest('.art');
    if (lockScope) queueMicrotask(() => syncKbLockState(lockScope));
  }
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
      clearKbHighlights(scope);
      syncKbBadges(scope, artKey, false);
    }
    return;
  }
  const inl = ev.target.closest('.kb-inline');
  if (inl){
    ev.stopPropagation();
    const ti = inl.dataset.kbTi;
    const scope = inl.closest('#pk') || inl.closest('.art');
    const box = scope && scope.querySelector('.kb-art-box:not([hidden])');
    const li = box && box.querySelector(`.kb-trap-item[data-kb-ti="${ti}"]`);
    if (li){
      li.scrollIntoView({block: 'nearest', behavior: 'smooth'});
      pulseKbEl(li);
    }
    return;
  }
  const trapLi = ev.target.closest('.kb-trap-item.is-linked');
  if (trapLi && !ev.target.closest('.xr, a, button')){
    const ti = trapLi.dataset.kbTi;
    const scope = trapLi.closest('#pk') || trapLi.closest('.art');
    const bodyScope = kbArtBodyScope(scope);
    const mark = bodyScope && [...bodyScope.querySelectorAll('mark.kb-hl')].find(m => (m.dataset.kbTis || '').split(',').includes(ti));
    if (mark){
      mark.scrollIntoView({block: 'center', behavior: 'smooth'});
      pulseKbEl(mark);
    }
  }
});
document.addEventListener('keydown', ev => {
  if (ev.key !== 'Enter' && ev.key !== ' ') return;
  const trapLi = ev.target.closest && ev.target.closest('.kb-trap-item.is-linked');
  if (!trapLi || ev.target.closest('.xr, a, button')) return;
  ev.preventDefault();
  trapLi.click();
});
new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.nodeType === 1 && kbBadges(n)))).observe(document.body, {childList: true, subtree: true});
new MutationObserver(() => {
  const rBody = document.getElementById('r-body');
  if ((document.body.dataset.rd || '0') !== '0') collapseKbBoxes(rBody);
  queueMicrotask(() => syncKbLockState(rBody));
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
  t ? kbAltHtml(t) : '<span class="kbtag">빠뜨림</span>').join(' ')}</div>`;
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
