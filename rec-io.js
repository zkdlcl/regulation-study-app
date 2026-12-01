/* ───────── 학습 기록 파일 저장·합치기 (rec-io) ─────────
   아티팩트 밖(파일로 열기·다른 호스팅)에서 폰↔태블릿을 서버 동기화 없이 양방향으로 옮기기 위한 것.
   - 💾 파일 저장: {upd, json} 형식(아티팩트 DB state/progress, backup/progress.json 과 같은 모양)
   - 📂 파일 합치기: 덮어쓰지 않고 항목별로 합친다. 기록마다 시각(t·at·d·day)이 있으면 새것, 횟수는 큰 값, 목록은 합집합
   - 실험실 탭 '데이터 백업' 카드의 버튼을 칩으로 바꾼다. 붙여넣기 복원도 합치기가 기본, 덮어쓰기는 따로
   - 아티팩트 밖: 머리줄에 '💾 N일' 배지(백업 7일 경과·미백업), navigator.storage.persist() 요청
   한계: 지운 것(✕ 회독 제외 해제 등)은 합치면 다시 살아난다(삭제 표시를 따로 두지 않음). */
const RECIO = (() => {
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  const MS = 1e12;                                   /* 이보다 큰 숫자만 시각(ms)으로 본다. tts 의 t(초 위치) 같은 값은 제외 */
  /* 잎 기록(값이 모두 원시값)의 시각. 없으면 null */
  function stamp(o){
    if (typeof o.t === 'number' && o.t > MS) return o.t;
    if (typeof o.at === 'number' && o.at > MS) return o.at;
    if (typeof o.d === 'number' && o.d > MS) return o.d;
    if (typeof o.day === 'string') return Date.parse(o.day) || null;
    if ('right' in o || 'wrong' in o) return (o.right || 0) + (o.wrong || 0);   /* 복습 카드: 푼 횟수가 많은 쪽 */
    return null;
  }
  const leaf = o => Object.values(o).every(v => v === null || typeof v !== 'object');
  const ak = x => isObj(x) && ('t' in x) ? x.t + '|' + (x.id || x.tag || '') + '|' + JSON.stringify(x) : JSON.stringify(x);

  /* a = 지금 기기, b = 들여오는 쪽, bNew = 같은 자리 원시값이 다를 때 b 를 고를지 */
  function merge(a, b, bNew, st){
    if (b === undefined) return a;
    if (a === undefined){ st.n++; return b; }
    if (Array.isArray(a) && Array.isArray(b)){
      const seen = new Set(a.map(ak)), out = a.slice();
      b.forEach(x => { const k = ak(x); if (!seen.has(k)){ seen.add(k); out.push(x); st.n++; } });
      if (out.every(x => isObj(x) && typeof x.t === 'number')) out.sort((x, y) => x.t - y.t);
      return out;
    }
    if (isObj(a) && isObj(b)){
      if (leaf(a) && leaf(b)){
        const sa = stamp(a), sb = stamp(b);
        if (sa !== null && sb !== null && sa !== sb){ if (sb > sa){ st.n++; return Object.assign({}, b); } return a; }
        if (sa === null && sb !== null){ st.n++; return Object.assign({}, b); }
        if (sb === null && sa !== null) return a;
      }
      /* 시각을 가진 묶음(tts 편별 기록 등)은 그 시각으로 원시값 자리의 승자를 정한다 */
      const sa = stamp(a), sb = stamp(b), nb = (sa !== null && sb !== null && sa !== sb) ? sb > sa : bNew;
      const out = Object.assign({}, a);
      Object.keys(b).forEach(k => { out[k] = merge(a[k], b[k], nb, st); });
      return out;
    }
    if (typeof a === 'number' && typeof b === 'number'){ if (b > a){ st.n++; return b; } return a; }   /* 회독 횟수·플래그: 큰 값 */
    if (a !== b && bNew){ st.n++; return b; }
    return a;
  }
  /* 파일·붙여넣기 내용 → 기록 객체. {upd, json} · {json: 객체} · 기록 그대로 셋 다 받는다 */
  function parse(txt){
    let o = JSON.parse(txt);
    if (isObj(o) && typeof o.json === 'string'){ const u = o.upd; o = JSON.parse(o.json); if (u && !o.upd) o.upd = u; }
    else if (isObj(o) && isObj(o.json)) o = o.json;
    if (!isObj(o) || !(o.reads || o.cards || o.log || o.checks)) throw new Error('학습 기록 형식이 아닙니다');
    return o;
  }
  function mergeInto(cur, inc){
    const st = {n: 0}, bNew = (inc.upd || 0) > (cur.upd || 0);
    const out = merge(cur, inc, bNew, st);
    out.upd = Math.max(cur.upd || 0, inc.upd || 0);
    return {out, n: st.n};
  }
  const dev = () => (Math.min(screen.width, screen.height) >= 600 ? '태블릿' : '폰');
  const stampName = () => { const d = new Date(), p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; };
  const payload = () => JSON.stringify({upd: S.upd || Date.now(), json: JSON.stringify(S)});

  /* ── 기기별 백업 시각·보관 고정 (아티팩트 밖에서만 의미: 거기선 서버 동기화가 있다) ── */
  const BK = 'orgmaster.bk', BK_DAYS = 7, inArt = () => !!(window.claude && window.claude.use) || !!window.CFSYNC_ON;   /* 서버 동기화가 있는 곳(아티팩트·Cloudflare D1) */
  const lsGet = k => { try { return localStorage.getItem(k); } catch(e){ return null; } };
  const bkAge = () => { const t = +lsGet(BK) || 0; return t ? Math.floor((Date.now() - t) / 864e5) : null; };
  const hasRec = () => Object.keys(S.reads || {}).length + Object.keys(S.cards || {}).length + (S.log || []).length > 0;
  function markBk(){ try { localStorage.setItem(BK, String(Date.now())); } catch(e){} bkBadge(); }
  /* 머리줄 ☁ 표시 옆: 백업한 지 7일이 넘었거나 한 번도 안 했으면 💾 배지(누르면 바로 저장) */
  function bkBadge(){
    let b = document.getElementById('rio-bk');
    const age = bkAge(), need = !inArt() && hasRec() && (age === null || age >= BK_DAYS);
    if (!need){ if (b){ b.remove(); const dd = document.getElementById('dday'); if (dd) dd.style.maxWidth = ''; } return; }
    if (!b){
      const sync = document.getElementById('sync'); if (!sync) return;
      b = document.createElement('button'); b.id = 'rio-bk'; b.type = 'button';
      b.style.cssText = 'flex:none;font:inherit;font-size:.74rem;font-weight:700;min-height:32px;padding:2px 10px;border-radius:999px;border:1px solid var(--warn);background:var(--warn-bg);color:var(--warn);cursor:pointer;white-space:nowrap';
      b.addEventListener('click', exportFile);
      sync.insertAdjacentElement('afterend', b);
    }
    const narrow = matchMedia('(max-width:640px)').matches;   /* 폰: 머리줄이 꽉 차므로 아이콘+숫자만 */
    b.textContent = age === null ? (narrow ? '💾!' : '💾 백업') : (narrow ? `💾${age}` : `💾 ${age}일`);
    b.style.padding = narrow ? '2px 7px' : '2px 10px';
    /* 머리줄이 넘치면 D-day 칸을 그만큼 줄인다(D-day 폭은 다른 조각이 화면 폭 비율로 정함) */
    requestAnimationFrame(() => { const hd = b.parentElement, dd = document.getElementById('dday');
      if (!hd || !dd) return; const over = hd.scrollWidth - hd.clientWidth;
      if (over > 0) dd.style.maxWidth = Math.max(40, dd.getBoundingClientRect().width - over - 2) + 'px'; });
    b.title = age === null ? '아직 백업 안 함 · 눌러서 파일로 저장' : `마지막 백업 ${age}일 전 · 눌러서 파일로 저장`;
    b.setAttribute('aria-label', b.title);
  }
  /* 브라우저가 저장 공간이 부족할 때 이 사이트 기록을 지우지 않도록 요청(크롬은 홈 화면 추가·자주 방문 시 허용) */
  let persisted = null;
  async function askPersist(){
    try { if (navigator.storage && navigator.storage.persist){ persisted = await navigator.storage.persisted() || await navigator.storage.persist(); } } catch(e){}
  }

  async function exportFile(){
    const txt = payload(), name = `orgmaster-기록-${stampName()}-${dev()}.json`;
    if (window.claude && window.claude.use){   /* 아티팩트 뷰어는 페이지 직접 다운로드를 막는다 → downloads 기능(확인 창 뒤 저장) */
      const dl = await window.claude.use('downloads').catch(() => null);
      if (dl){
        try { await dl.save({filename: name, data: txt}); markBk(); toast('파일로 저장했습니다.'); }
        catch(e){ if (!e || e.code !== 'declined') copyText(txt, '파일 저장이 안 되어 JSON을 복사했습니다.'); }
        return;
      }
    }
    try {   /* 폰·태블릿: 공유 시트(카카오톡 나에게·드라이브·파일 앱)가 되면 그쪽이 옮기기 편하다 */
      const f = new File([txt], name, {type: 'application/json'});
      if (navigator.canShare && navigator.canShare({files: [f]})){ await navigator.share({files: [f], title: name}); markBk(); return; }
    } catch(e){ if (e && e.name === 'AbortError') return; }
    try {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], {type: 'application/json'}));
      a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('파일로 저장했습니다: ' + name); markBk();
    } catch(e){ copyText(txt, '파일 저장이 막혀 JSON을 복사했습니다.'); markBk(); }
  }
  function apply(o, mode){
    if (mode === 'replace'){ S = Object.assign({checks:{}, reads:{}, cards:{}, log:[], sessions:[], papers:[], theme:''}, o); save(); toast('덮어써서 복원했습니다.'); }
    else { const r = mergeInto(S, o); S = r.out; save(); toast(r.n ? `합쳤습니다 · 바뀐 항목 ${r.n}개` : '새로 들어온 기록이 없습니다.'); }
    setTimeout(() => location.reload(), 900);
  }
  function importFile(){
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json,text/plain';
    inp.onchange = () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      f.text().then(t => apply(parse(t), 'merge')).catch(err => toast('합치지 못했습니다: ' + (err.message || '형식 오류')));
    };
    inp.click();
  }
  function pasteDlg(){
    dlg({title:'붙여넣어 합치기', text:'내보낸 JSON을 붙여 넣으세요. 지금 기록과 <b>합칩니다</b>(새 기록·큰 횟수 우선).', area:'', okText:'합치기', onOk: v => {
      try { apply(parse(v), 'merge'); } catch(err){ toast('형식이 올바르지 않습니다.'); return false; }
    }});
  }
  function replaceDlg(){
    dlg({title:'덮어써서 복원', text:'지금 기록을 버리고 붙여 넣은 기록으로 바꿉니다. 되돌릴 수 없습니다.', area:'', okText:'덮어쓰기', onOk: v => {
      try { apply(parse(v), 'replace'); } catch(err){ toast('형식이 올바르지 않습니다.'); return false; }
    }});
  }
  /* 실험실 '데이터 백업' 카드를 칩으로 바꾼다 */
  const prev = renderers.lab;
  renderers.lab = function(){
    prev.apply(this, arguments);
    const exp = document.getElementById('lab-exp'); if (!exp) return;
    const card = exp.closest('.card'); if (!card) return;
    card.classList.add('rio');
    card.innerHTML = `<b>학습 기록 옮기기</b>
      ${inArt() ? '' : `<p class="small mute" style="margin:4px 0">기록 보관: <b>${persisted ? '고정됨' : persisted === false ? '고정 안 됨(홈 화면에 추가하면 고정될 수 있음)' : '확인 중'}</b> · 마지막 백업: <b>${bkAge() === null ? '없음' : bkAge() + '일 전'}</b></p>`}
      <p class="small mute" style="margin:4px 0">${inArt() ? '여기는 기기 간 자동 동기화됩니다. 파일은 백업·다른 곳으로 옮길 때 씁니다.' : '이 브라우저에만 저장됩니다. 다른 기기로는 파일로 옮기고, 받은 쪽에서 <b>합치기</b>를 누르세요. 양쪽에서 공부해도 합치면 둘 다 남습니다.'}</p>
      <div class="rio-chips" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">
        <button class="chip" id="rio-save" aria-label="파일로 저장" title="파일로 저장">💾 저장</button>
        <button class="chip" id="rio-open" aria-label="파일 합치기" title="파일 합치기">📂 합치기</button>
        <button class="chip" id="lab-exp" aria-label="JSON 복사" title="JSON 복사">📋 복사</button>
        <button class="chip" id="rio-paste" aria-label="붙여넣어 합치기" title="붙여넣어 합치기">📥 붙여넣기</button>
        <button class="chip" id="rio-replace" aria-label="덮어써서 복원" title="덮어써서 복원">♻ 덮어쓰기</button>
        <button class="chip" id="lab-rst" aria-label="전부 초기화" title="전부 초기화">🗑 초기화</button>
      </div>`;
  };
  document.getElementById('p-lab').addEventListener('click', e => {
    const id = e.target.closest('button') && e.target.closest('button').id;
    if (id === 'rio-save') exportFile();
    else if (id === 'rio-open') importFile();
    else if (id === 'rio-paste') pasteDlg();
    else if (id === 'rio-replace') replaceDlg();
    else if (id === 'lab-exp') markBk();
  });
  addEventListener('resize', () => { if (document.getElementById('rio-bk')) bkBadge(); });
  setTimeout(() => { bkBadge(); if (!inArt()) askPersist(); }, 1500);   /* 아티팩트 여부(window.claude)가 정해진 뒤 */
  return {merge: mergeInto, parse, payload, exportFile, importFile, bkBadge, markBk};
})();
