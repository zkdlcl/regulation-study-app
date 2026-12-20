/* ═════════ 회독·참조 패널 2027 개정 출제예상 배지 + 2026~2027 개정 삭제 표시 / 2025년 이전 삭제 숨김 ═════════ */
(() => {
  'use strict';

  const RECENT_DEL_MIN_YEAR = 2026;
  const DEL_LINE_RE = /^(?:[①-⑳]|\d+(?:-[A-Za-z0-9]+|의\d+)?\.|[가-하]\.|\(\d+\)|[가-하]\))?\s*<?삭제>?\s*$/;

  /* 2027 개정 출제 1순위 항목을 참조 키(a|규정:조, b|규정:별표번호)별로 묶는다 */
  const REV_HOT_MAP = new Map();
  ((typeof D !== 'undefined' && D.revBuiltin && D.revBuiltin.changes) || []).forEach(c => {
    if (c.exam === false || !c.ref) return;
    const list = REV_HOT_MAP.get(c.ref) || [];
    list.push(c);
    REV_HOT_MAP.set(c.ref, list);
  });

  function parseDelLineInfo(ln){
    if (!ln || ln.closest('td')) return null;
    const cl = ln.cloneNode(true);
    cl.querySelectorAll('.del-rev-badge, .ln-madd, .memo-note').forEach(x => x.remove());
    const raw = cl.textContent || '';
    let year = 0, dateStr = '';
    const dateRe = /(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\.?/g;
    let m;
    while ((m = dateRe.exec(raw))){
      const y = +m[1];
      if (y > year){
        year = y;
        dateStr = `${y}.${+m[2]}.${+m[3]}`;
      }
    }
    cl.querySelectorAll('.amend').forEach(x => x.remove());
    const clean = cl.textContent.replace(/<[^>]*>|\[[^\]]*\]/g, '').trim();
    if (!DEL_LINE_RE.test(clean)) return null;
    return { year, dateStr };
  }

  const OLD_ART_CACHE = new WeakMap();
  function isOldDelArt(a){
    if (!a || a.type !== 'a') return false;
    if (OLD_ART_CACHE.has(a)) return OLD_ART_CACHE.get(a);
    const tmp = document.createElement('div');
    tmp.innerHTML = a.html || '';
    const lns = $$('.ln', tmp).filter(ln => !ln.closest('td, .rev27-box'));
    let realCount = 0;
    const delInfos = [];
    lns.forEach(ln => {
      const info = parseDelLineInfo(ln);
      if (info){
        delInfos.push({ ln, info });
        return;
      }
      const cl = ln.cloneNode(true);
      cl.querySelectorAll('.amend, .ln-madd, .memo-note').forEach(x => x.remove());
      if (cl.textContent.replace(/<[^>]*>|\[[^\]]*\]/g, '').trim()) realCount++;
    });
    let res = false;
    if (realCount === 0){
      if (delInfos.length > 0){
        const maxYear = delInfos.reduce((mx, d) => Math.max(mx, d.info.year), 0);
        res = maxYear < RECENT_DEL_MIN_YEAR;
      } else {
        const tt = String(a.title || '');
        const t = (tmp.textContent || '').replace(/<[^>]*>|\[[^\]]*\]/g, '').replace(/\s+/g, '');
        res = /삭제/.test(tt) || !t || /^삭제/.test(t);
      }
    }
    OLD_ART_CACHE.set(a, res);
    return res;
  }
  window.isOldDelArt = isOldDelArt;

  function makeRev27Chip(ref){
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'rev27-chip';
    b.dataset.rev27Toggle = ref;
    b.setAttribute('aria-expanded', 'false');
    b.title = '2027 개정 전·후 비교 및 출제 포인트 펼치기';
    b.textContent = '🔥 27개정·출제예상';
    return b;
  }

  function makeDelBadge(ref, info, isHot27){
    if (isHot27){
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'del-rev-badge is-27';
      b.dataset.rev27Jump = ref;
      b.title = '삭제 전 원문·출제 포인트 보기';
      b.textContent = `🔥 ${info.dateStr || '2027.1.1'} 개정 삭제 · 27년 출제예상`;
      return b;
    }
    const sp = document.createElement('span');
    sp.className = 'del-rev-badge is-26';
    sp.textContent = `${info.dateStr || String(info.year)} 개정 삭제`;
    return sp;
  }

  function buildRev27Box(ref, items){
    const box = document.createElement('div');
    box.className = 'rev27-box';
    box.dataset.rev27Box = ref;
    box.hidden = true;
    const entriesHtml = items.map(c => {
      const d = typeof rvBody === 'function'
        ? rvBody(c)
        : { b: esc(c.before || ''), a: esc(c.after || '') };
      const title = `${esc(c.title || nl(c.no || ''))}`;
      const meta = `${esc(c.type || '개정')}${c.effective ? ' · ' + esc(c.effective) : ''}`;
      return `<div class="rev27-entry">
        <div class="rev27-head">
          <span class="rv-p1">27 출제예상</span>
          <b>${title}</b>
          <span class="rv-date">${meta}</span>
        </div>
        <div class="rv-cmp">
          <div class="rv-col"><h4>개정 전</h4>${d.b}</div>
          <div class="rv-col"><h4>개정 후</h4>${d.a}</div>
        </div>
        ${c.note ? `<div class="note rv-point" style="margin:8px 0 0">${esc(c.note)}</div>` : ''}
      </div>`;
    }).join('');
    box.innerHTML = `${entriesHtml}
      <div class="rev27-foot">
        <button type="button" class="b-line sm" data-rev27-tab="1">🆕 개정 탭에서 전체 보기</button>
        <button type="button" class="b-line sm" data-rev27-close="1">접기</button>
      </div>`;
    return box;
  }

  function findRevContext(triggerEl, ref){
    const pkBody = triggerEl.closest('#pk') ? $('#pk-body') : null;
    if (pkBody){
      return {
        scope: $('#pk'),
        mount: () => {
          const box = buildRev27Box(ref, REV_HOT_MAP.get(ref) || []);
          pkBody.insertBefore(box, pkBody.firstChild);
          return box;
        },
        findBox: () => pkBody.querySelector(`.rev27-box[data-rev27-box="${ref}"]`),
      };
    }
    const art = triggerEl.closest('.art');
    if (art){
      return {
        scope: art,
        mount: () => {
          const box = buildRev27Box(ref, REV_HOT_MAP.get(ref) || []);
          const h = art.querySelector('.art-h');
          if (h) h.insertAdjacentElement('afterend', box);
          else art.insertBefore(box, art.firstChild);
          return box;
        },
        findBox: () => art.querySelector(`:scope > .rev27-box[data-rev27-box="${ref}"]`),
      };
    }
    const chap = triggerEl.closest('.chap');
    if (chap){
      return {
        scope: chap.parentElement || document,
        mount: () => {
          const box = buildRev27Box(ref, REV_HOT_MAP.get(ref) || []);
          chap.insertAdjacentElement('afterend', box);
          return box;
        },
        findBox: () => {
          const nx = chap.nextElementSibling;
          return nx && nx.matches('.rev27-box') && nx.dataset.rev27Box === ref ? nx : null;
        },
      };
    }
    return null;
  }

  function syncChipsState(scope, ref, expanded){
    if (!scope) return;
    $$( `.rev27-chip[data-rev27-toggle="${ref}"]`, scope ).forEach(btn => {
      btn.setAttribute('aria-expanded', String(!!expanded));
    });
  }

  function toggleRev27Box(triggerEl, ref, forceOpen){
    if (!REV_HOT_MAP.has(ref)) return;
    const ctx = findRevContext(triggerEl, ref);
    if (!ctx) return;
    let box = ctx.findBox();
    if (!box) box = ctx.mount();
    const open = forceOpen !== undefined ? !!forceOpen : box.hidden;
    box.hidden = !open;
    syncChipsState(ctx.scope, ref, open);
    if (open && forceOpen){
      box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  function annotateLines(container, ref, allowWholeArtHide){
    const lns = $$('.ln', container).filter(ln => !ln.closest('td, .rev27-box'));
    let realCount = 0;
    const delInfos = [];
    lns.forEach(ln => {
      const info = parseDelLineInfo(ln);
      if (info){
        delInfos.push({ ln, info });
        return;
      }
      const cl = ln.cloneNode(true);
      cl.querySelectorAll('.amend, .ln-madd, .memo-note').forEach(x => x.remove());
      if (cl.textContent.replace(/<[^>]*>|\[[^\]]*\]/g, '').trim()) realCount++;
    });

    /* 조문 전체가 2025년 이전 삭제인 경우: 회독 본문/목차에서는 통째로 숨김 */
    if (allowWholeArtHide && realCount === 0){
      const maxYear = delInfos.reduce((mx, d) => Math.max(mx, d.info.year), 0);
      const isOldWhole = delInfos.length > 0
        ? maxYear < RECENT_DEL_MIN_YEAR
        : (typeof artVoid === 'function' && artVoid(container, container.querySelector('.art-h')));
      if (isOldWhole){
        container.classList.add('del-old');
        const tocBtn = $(`#r-toc .toc-a[data-tj="${container.id}"]`);
        if (tocBtn) tocBtn.classList.add('del-old-toc');
        return;
      }
    }

    const isHot27 = REV_HOT_MAP.has(ref);
    delInfos.forEach(({ ln, info }) => {
      if (info.year >= RECENT_DEL_MIN_YEAR){
        ln.classList.add('del-recent');
        const hotLine = isHot27 && info.year >= 2027;
        if (hotLine) ln.classList.add('del-rev27');
        if (!ln.querySelector('.del-rev-badge')){
          ln.appendChild(document.createTextNode(' '));
          ln.appendChild(makeDelBadge(ref, info, hotLine));
        }
      } else if (!(allowWholeArtHide === false && realCount === 0)){
        /* 참조 패널로 단독 삭제 조문을 직접 연 경우는 본문이 아예 비지 않도록 유지 */
        ln.classList.add('del-old');
      }
    });
  }

  function annotateRevAndDel(root, opts){
    if (!root) return;
    const isPeek = !!(opts && opts.isPeek);
    if (isPeek){
      const ref = (opts && opts.peekRef) || '';
      const ti = $('#pk-ti');
      if (ti){
        $$('.rev27-chip', ti).forEach(x => x.remove());
        if (ref && REV_HOT_MAP.has(ref)){
          ti.appendChild(makeRev27Chip(ref));
        }
      }
      annotateLines(root, ref, false);
      return;
    }

    /* 회독 본문 조문 */
    $$('.art[id^="a-"]', root).forEach(el => {
      const ref = 'a|' + el.id.slice(2);
      const h = el.querySelector('.art-h');
      if (REV_HOT_MAP.has(ref)){
        el.classList.add('art-rev27');
        if (h && !h.querySelector('.rev27-chip')){
          const chip = makeRev27Chip(ref);
          const anchor = h.querySelector('.sp, .rc, .rc-x');
          if (anchor) h.insertBefore(chip, anchor);
          else h.appendChild(chip);
        }
      }
      annotateLines(el, ref, true);
    });

    /* 회독 본문 별표 */
    $$('.chap[id^="byeol-"]', root).forEach(chap => {
      const rest = chap.id.slice(6);
      const idx = rest.indexOf('-');
      if (idx < 0) return;
      const ref = 'b|' + rest.slice(0, idx) + ':' + rest.slice(idx + 1);
      if (!REV_HOT_MAP.has(ref)) return;
      chap.classList.add('chap-rev27');
      if (!chap.querySelector('.rev27-chip')){
        const chip = makeRev27Chip(ref);
        const rcWrap = chap.querySelector('.chap-rc');
        if (rcWrap) rcWrap.insertBefore(chip, rcWrap.firstChild);
        else chap.appendChild(chip);
      }
    });
  }

  /* ── 기존 함수 래핑 ── */
  if (typeof drawRead === 'function'){
    const _drawReadRev = drawRead;
    drawRead = function(){
      const res = _drawReadRev.apply(this, arguments);
      annotateRevAndDel($('#r-body'), { isPeek: false });
      return res;
    };
  }

  if (typeof renderPeek === 'function'){
    const _renderPeekRev = renderPeek;
    renderPeek = async function(){
      const peekRef = (typeof PK !== 'undefined' && PK.stack && PK.stack.length)
        ? PK.stack[PK.stack.length - 1]
        : '';
      await _renderPeekRev.apply(this, arguments);
      annotateRevAndDel($('#pk-body'), { isPeek: true, peekRef });
    };
  }

  if (typeof goRef === 'function'){
    const _goRefRev = goRef;
    goRef = async function(x){
      await _goRefRev.apply(this, arguments);
      const [kind, key] = String(x || '').split('|');
      if (kind !== 'b' && key){
        const el = document.getElementById('a-' + key);
        if (el && el.classList.contains('del-old')){
          el.classList.add('del-old-reveal');
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    };
  }

  if (typeof resumeRead === 'function'){
    const _resumeReadRev = resumeRead;
    resumeRead = function(smooth){
      const t = typeof resumeTarget === 'function' ? resumeTarget() : null;
      if (t){
        const el = document.getElementById('a-' + artId(t));
        if (el && el.classList.contains('del-old') && getComputedStyle(el).display === 'none'){
          el.classList.add('del-old-reveal');
        }
      }
      return _resumeReadRev.apply(this, arguments);
    };
  }

  if (typeof setAmend === 'function'){
    const _setAmendRev = setAmend;
    setAmend = function(){
      const res = _setAmendRev.apply(this, arguments);
      if ($('#p-read') && $('#p-read').classList.contains('on')){
        try {
          if (typeof tocSpy === 'function') tocSpy();
          if (typeof chipSpy === 'function') chipSpy(true);
        } catch (e) { /* 무시 */ }
      }
      return res;
    };
  }

  /* ── 클릭 이벤트 위임 ── */
  document.addEventListener('click', e => {
    const tgl = e.target.closest('[data-rev27-toggle]');
    if (tgl){
      e.preventDefault();
      e.stopPropagation();
      toggleRev27Box(tgl, tgl.dataset.rev27Toggle, undefined);
      return;
    }

    const jmp = e.target.closest('[data-rev27-jump]');
    if (jmp){
      e.preventDefault();
      e.stopPropagation();
      toggleRev27Box(jmp, jmp.dataset.rev27Jump, true);
      return;
    }

    const cls = e.target.closest('[data-rev27-close]');
    if (cls){
      const box = cls.closest('.rev27-box');
      if (box){
        const ref = box.dataset.rev27Box;
        box.hidden = true;
        const scope = box.closest('#pk') || box.closest('.art') || box.parentElement || document;
        syncChipsState(scope, ref, false);
      }
      return;
    }

    const goTab = e.target.closest('[data-rev27-tab]');
    if (goTab){
      if (typeof RV !== 'undefined'){
        RV.sub = 'hot';
        RV.law = '전체';
        RV.showRef = false;
      }
      if (typeof closePeek === 'function' && $('#pk') && !$('#pk').hidden){
        closePeek();
      }
      if (typeof showTab === 'function') showTab('rev');
    }
  });
})();
