/* 빈칸 칸 수: 가려진 글자는 한 글자당 □ 하나. 공백은 칸 사이 간격으로 남긴다(□□ □□□).
   답 글자는 그대로 두고(채점·다시 그리기·검색), 보이는 것만 □ 로 바꾼다.
   회독·참조 패널·개정·대조표·뻥뚫(눌러 확인/직접 쓰기)·사례 빈칸·카드 ( ? )·임금 가리고 풀기. */
function blankMark(s){
  return [...String(s == null ? '' : s)].map(ch => /\s/u.test(ch) ? ' ' : '□').join('');
}
function blankSlots(s){ return (blankMark(s).match(/□/g) || []).length; }
/* innerHTML 은 줄바꿈 없는 공백을 &nbsp; 로 돌려준다 */
function cardQMarkRe(){ return /\(\u00a0\?\u00a0\)|\(&nbsp;\?&nbsp;\)|\(\s*\?\s*\)/g; }

/* 카드 질문의 ( ? ) 한 곳을 정답 글자 수만큼 □ 로. 표식이 하나가 아니면 손대지 않는다. */
function paintCardBlank(html, ans){
  const src = String(html == null ? '' : html);
  const n = (src.match(cardQMarkRe()) || []).length;
  if (n !== 1 || ans == null || ans === '') return src;
  const mark = blankMark(ans), slots = (mark.match(/□/g) || []).length;
  if (!slots) return src;
  return src.replace(cardQMarkRe(), `<span class="q-blank" aria-label="${slots}칸">${mark}</span>`);
}
/* 검색·약점에 그대로 나오는 [[정답]] 은 답을 드러낸다. □ 로만 보여 준다. */
function paintBracketBlanks(html){
  return String(html == null ? '' : html).replace(/\[\[([^[\]]*)\]\]/g, (_, w) => {
    const text = w.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
    const mark = blankMark(text), slots = (mark.match(/□/g) || []).length;
    if (!slots) return _;
    return `<span class="q-blank" aria-label="${slots}칸">${mark}</span>`;
  });
}

function armTextBlank(el){
  if (el.dataset.blank && el.querySelector(':scope > .slot-guide')) return;
  const real0 = el.querySelector(':scope > .b-real');
  const t = real0 ? real0.textContent : el.textContent;
  if (!t || !/\S/.test(t)) return;
  const mark = blankMark(t);
  el.dataset.blank = mark;
  el.classList.add('slot-field');
  if (!real0){
    const real = document.createElement('span');
    real.className = 'b-real';
    while (el.firstChild) real.appendChild(el.firstChild);
    el.appendChild(real);
  }
  if (!el.querySelector(':scope > .slot-guide')) el.appendChild(slotGuide(mark));
}
/* 모바일 크롬 다크 모드에서는 입력칸 자리표시(□)가 안 그려진다.
   칸 수는 테두리 상자로 항상 보여 주고, 자리표시 문자열은 채점·테스트용으로만 둔다. */
function slotGuide(mark){
  const g = document.createElement('span');
  g.className = 'slot-guide';
  g.setAttribute('aria-hidden', 'true');
  for (const ch of mark){
    const s = document.createElement('span');
    s.className = ch === ' ' ? 'slot-sp' : 'slot-box';
    g.appendChild(s);
  }
  return g;
}
function armSlotInput(inp){
  if (inp.dataset.slotArm === '1' || (inp.parentElement && inp.parentElement.classList.contains('slot-field'))) return;
  const ans = inp.dataset.ans || '';
  const ph = inp.placeholder || '';
  const isCho = !!(ph && !/^[□\s]*$/.test(ph));
  let mark = '';
  if (ans){
    mark = blankMark(ans);
    if (!isCho) inp.placeholder = mark;
  } else if (/^[□\s]+$/.test(ph) && ph.includes('□')){
    mark = ph;
  } else return;
  if (!mark.includes('□')) return;
  inp.dataset.slotArm = '1';
  const slots = (mark.match(/□/g) || []).length;
  if (inp.classList.contains('bl-in')){
    inp.size = Math.max(inp.size || 0, [...mark].length + 1);
    const m = (inp.getAttribute('aria-label') || '').match(/^빈칸 (\d+)$/);
    inp.setAttribute('aria-label', (m ? '빈칸 ' + m[1] + ', ' : '빈칸 ') + slots + '칸');
  } else {
    const cur = inp.getAttribute('aria-label') || '';
    if (!cur || cur === '빈칸') inp.setAttribute('aria-label', '빈칸 ' + slots + '칸');
  }
  const wrap = document.createElement('span');
  wrap.className = 'slot-field' + (isCho ? ' slot-cho' : '');
  inp.parentNode.insertBefore(wrap, inp);
  wrap.appendChild(slotGuide(mark));
  wrap.appendChild(inp);
}
/* 초성 힌트는 상자 대신 초성 자리표시를 보여 준다 */
document.addEventListener('click', e => {
  const b = e.target && e.target.closest && e.target.closest('#bt-hint');
  if (!b) return;
  setTimeout(() => {
    document.querySelectorAll('#bt-art .slot-field').forEach(field => {
      const inp = field.querySelector('.bt-in');
      if (inp && inp.placeholder && !/^[□\s]*$/.test(inp.placeholder)) field.classList.add('slot-cho');
    });
  }, 0);
}, true);
function armWage(btn){
  if (btn.dataset.blank) return;
  const t = (btn.querySelector('.wg-a') || btn).textContent;
  const mark = blankMark(t);
  if (!mark.includes('□')) return;
  btn.dataset.blank = mark;
  btn.style.setProperty('--slot-ch', String((mark.match(/□/g) || []).length));
}
const BLANK_SEL = '.b, .bk, .bt-tap, .rv-add, .wg-ans, .bt-in, .bl-in';
function armBlank(el){
  if (el.matches('.bt-in, .bl-in')) armSlotInput(el);
  else if (el.matches('.wg-ans')) armWage(el);
  else if (el.matches('.b, .bk, .bt-tap, .rv-add')) armTextBlank(el);
}
function stampBlanks(node){
  if (!node || node.nodeType !== 1) return;
  const list = [];
  if (node.matches && node.matches(BLANK_SEL)) list.push(node);
  if (node.querySelectorAll) node.querySelectorAll(BLANK_SEL).forEach(el => list.push(el));
  list.forEach(armBlank);
}
new MutationObserver(recs => {
  for (const rec of recs) for (const n of rec.addedNodes) stampBlanks(n);
}).observe(document.body, {childList: true, subtree: true});
stampBlanks(document.body);

/* 가리기 단계를 바꾸면 빈칸이 칸 상자로 바뀌며 문서가 길어진다.
   그리기 직후의 scrollY 복원은 그 전이라, 같은 픽셀이 다른 조문을 가리킨다.
   상자까지 붙인 뒤에, 화면 맨 위 조문의 자리를 다시 맞춘다. */
function viewAnchor(){
  const head = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  for (const a of document.querySelectorAll('#r-body .art[id], #r-body .chap[id]')){
    const r = a.getBoundingClientRect();
    if (r.bottom > head + 1) return {id: a.id, top: r.top};
  }
  return null;
}
function pinAnchor(anchor){
  if (!anchor || !anchor.id) return;
  const el = document.getElementById(anchor.id);
  if (!el) return;
  const d = el.getBoundingClientRect().top - anchor.top;
  if (Math.abs(d) > 1) window.scrollBy(0, d);
}
/* data-rd 가 먼저 바뀌면 칸 상자가 펼쳐져 앵커가 다른 조문이 된다. 모드를 바꾸기 전에 잡아 둔다. */
const _setModeSlots = setMode;
setMode = function(){
  const anchor = viewAnchor();
  const ret = _setModeSlots.apply(this, arguments);
  const body = document.getElementById('r-body');
  if (body) stampBlanks(body);
  pinAnchor(anchor);
  if (anchor) requestAnimationFrame(() => pinAnchor(anchor));
  return ret;
};
const _drawReadSlots = drawRead;
drawRead = function(keepScroll){
  const anchor = keepScroll ? viewAnchor() : null;
  const ret = _drawReadSlots.apply(this, arguments);
  const body = document.getElementById('r-body');
  if (body) stampBlanks(body);
  pinAnchor(anchor);
  if (anchor) requestAnimationFrame(() => pinAnchor(anchor));
  return ret;
};

const _drawCardSlots = drawCard;
drawCard = function(){
  const r = _drawCardSlots.apply(this, arguments);
  try {
    const c = Q.queue && Q.queue[Q.i], q = document.querySelector('#p-quiz .card .q');
    if (c && q && c.a) q.innerHTML = paintCardBlank(q.innerHTML, c.a);
  } catch (e) { console.warn(e); }
  return r;
};
