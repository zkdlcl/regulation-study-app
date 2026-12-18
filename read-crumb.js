/* 회독 현재 위치: 머리줄 바로 아래 막대에 문서 이름과 장·절(더 깊은 단계가 있으면 포함)을 붙인다.
   스크롤은 프레임당 한 번만 보고, 제목 목록은 본문이 다시 그려질 때만 다시 모은다. */
const CRUMB_STRUCT = /^(제\d+[편장절관]|전문|부칙|서문|머릿글)/;
const CRUMB_KEEP = 3;
let crumbEls = [];

function crumbList(){
  const body = document.getElementById('r-body');
  if (!body) return crumbEls = [];
  if (!crumbEls.length || !crumbEls[0].isConnected) crumbEls = [...body.querySelectorAll('[data-hl], .chap[id^="byeol-"]')];
  return crumbEls;
}
function chapLabel(el){
  const t = el.cloneNode(true);
  t.querySelectorAll('.chap-rc, .rc, .rc-x, .amend, .rev27-chip').forEach(n => n.remove());
  return t.textContent.replace(/\s+/g, ' ').trim();
}
/* 막대 아래를 지나간 제목만 현재 위치다. 유관법령은 장마다 법령이 하나라 문서 이름이 바뀐다. */
function crumbHere(){
  const c = document.getElementById('r-crumb');
  const head = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hh')) || 0;
  const line = Math.max((c && c.getBoundingClientRect().bottom) || 0, head) + 1;
  let doc = (typeof R !== 'undefined' && R.law) || '';
  const stack = [];
  let appendix = '';
  for (const el of crumbList()){
    if (el.getBoundingClientRect().top > line) break;
    if (!el.dataset.hl){ appendix = chapLabel(el); continue; }
    appendix = '';
    const law = el.dataset.law || '';
    const text = el.dataset.t || '';
    const lv = +el.dataset.hl || 1;
    if (law === '유관법령' && !CRUMB_STRUCT.test(text)){ doc = text; stack.length = 0; continue; }
    if (law && law !== doc){ doc = law; stack.length = 0; }
    while (stack.length && stack[stack.length - 1].lv >= lv) stack.pop();
    stack.push({lv, text});
  }
  let parts = appendix ? [appendix] : stack.map(h => h.text);
  if (parts.length > CRUMB_KEEP) parts = ['…'].concat(parts.slice(-CRUMB_KEEP));
  return {doc, parts};
}
function crumbPaint(c, doc, parts){
  const sig = doc + '\n' + parts.join('\n');
  if (c.dataset.sig === sig){ c.hidden = !doc && !parts.length; return; }
  c.dataset.sig = sig;
  c.hidden = !doc && !parts.length;
  c.classList.toggle('has-path', parts.length > 0);
  const full = [doc].concat(parts).filter(Boolean).join(' > ');
  c.title = full;
  c.setAttribute('aria-label', full ? '현재 위치 ' + full : '현재 위치');
  c.innerHTML = `<span class="rc-doc">${esc(doc)}</span>` + (parts.length ? `<span class="rc-path">${parts.map(p => esc(p)).join('<span class="rc-sep">&gt;</span>')}</span>` : '');
}
updCrumb = function(){
  crumbRaf = 0;
  const c = document.getElementById('r-crumb');
  const pane = document.getElementById('p-read');
  if (!c || !pane || !pane.classList.contains('on')) return;
  c.hidden = false;
  const here = crumbHere();
  crumbPaint(c, here.doc, here.parts);
};
addEventListener('resize', () => {
  const pane = document.getElementById('p-read');
  if (!pane || !pane.classList.contains('on') || crumbRaf) return;
  crumbRaf = requestAnimationFrame(updCrumb);
}, {passive: true});
const _drawReadCrumb = drawRead;
drawRead = function(keepScroll){
  crumbEls = [];
  const r = _drawReadCrumb.apply(this, arguments);
  try { updCrumb(); } catch (e) { console.warn(e); }
  return r;
};
