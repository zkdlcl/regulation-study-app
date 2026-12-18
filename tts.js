
/* ═══════════════ 규정 듣기: 미리 만든 MP3 재생 (음원은 tools/tts_build.py, 목차는 D.tts) ═══════════════
   화면이 꺼져도 이어지도록 <audio> + Media Session 을 쓴다. 배속은 기기별 편의라 localStorage 에 둔다.
   듣기 기록은 학습 기록에 둔다(기기 간 동기화, 브라우저 저장소가 비워져도 남는다):
     S.tts[규정] = {cur: 마지막으로 듣던 편, at: 그 시각, tr: {편: {n: 끝까지 들은 횟수, t: 멈춘 자리(초), d: 마지막으로 다 들은 시각}}}
   끝까지 재생된 편만 1회로 센다(건너뛰기는 세지 않는다). 편을 고르면 멈춘 자리에서 이어 듣는다. */
const TTS = (() => {
  const svg = p => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const I = {
    head: svg('<path d="M3 14v-2a9 9 0 0 1 18 0v2"/><path d="M21 15a2 2 0 0 1-2 2h-1a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1h3zM3 15a2 2 0 0 0 2 2h1a1 1 0 0 0 1-1v-3a1 1 0 0 0-1-1H3z"/>'),
    play: svg('<path d="M7 4v16l13-8z" fill="currentColor"/>'), pause: svg('<path d="M8 5v14M16 5v14" stroke-width="3"/>'),
    prev: svg('<path d="M19 5v14L8 12zM5 5v14"/>'), next: svg('<path d="M5 5v14l11-7zM19 5v14"/>'),
    here: svg('<circle cx="12" cy="12" r="7"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="1.5"/>'),
    list: svg('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'), x: svg('<path d="M18 6 6 18M6 6l12 12"/>'),
  };
  const RATES = [1, 1.25, 1.5, 0.85];
  const A = new Audio(); A.preload = 'metadata';
  const st = {law: null, ti: -1, open: false, list: false, blob: null, wantT: 0, wantPlay: false, err: ''};
  const man = () => (D.tts || {})[st.law];
  const trk = () => { const m = man(); return m ? m.tracks[st.ti] : null; };
  const store = () => { try { return JSON.parse(localStorage.getItem('tts-pos') || '{}'); } catch(e){ return {}; } };
  const tkey = t => t.file.split('/').pop().replace(/\.mp3$/, '');
  const lrec = law => (S.tts || {})[law] || {tr: {}};
  const trec = t => lrec(st.law).tr[tkey(t)] || {n: 0, t: 0};                          /* 읽기 전용 */
  const wrec = t => { const r = (S.tts = S.tts || {}), l = r[st.law] = r[st.law] || {tr: {}}; return l.tr[tkey(t)] = l.tr[tkey(t)] || {n: 0, t: 0}; };
  const resumeAt = t => { const x = trec(t).t || 0; return x > 5 && x < t.sec - 5 ? x : 0; };   /* 거의 처음·거의 끝이면 처음부터 */
  let lastSync = 0;
  /* 자리 저장: 기기에는 자주, 서버 동기화(save)는 멈춤·편 끝·닫기와 1분마다만 (듣는 내내 서버에 쓰지 않게) */
  const keep = full => { try {
    const s = store(); s.rate = A.playbackRate;
    if (st.law && st.ti >= 0){
      const t = man().tracks[st.ti], x = Math.floor(A.currentTime), now = Date.now();
      s[st.law] = {ti: st.ti, f: t.file, t: x, at: now};
      if (x > 0 && !A.ended){ wrec(t).t = x; S.tts[st.law].cur = tkey(t); S.tts[st.law].at = now; }
      if (full === true || now - lastSync > 6e4){ lastSync = now; save(); } else localStorage.setItem(KEY, JSON.stringify(S));
    }
    localStorage.setItem('tts-pos', JSON.stringify(s));
  } catch(e){} };
  const clock = s => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const markAt = (t, x) => { let m = null; for (const k of t.marks){ if (k.t <= x + .05) m = k; else break; } return m; };
  const nowLabel = () => { const t = trk(); if (!t) return ''; const m = markAt(t, A.currentTime); return m ? m.label : t.title; };

  let fab = null;
  function bar(){
    let b = document.getElementById('tts-bar'); if (b) return b;
    b = document.createElement('div'); b.id = 'tts-bar'; b.hidden = true;
    b.innerHTML = `<div class="tts-top"><b id="tts-now"></b><span id="tts-time" class="mute"></span><button class="tts-ic" data-t="close" aria-label="닫기" title="닫기">${I.x}</button></div>
      <input id="tts-seek" type="range" min="0" max="100" step="1" value="0" aria-label="재생 위치">
      <div class="tts-ctl"><button class="tts-ic" data-t="here" aria-label="보고 있는 조문부터" title="보고 있는 조문부터">${I.here}</button>
      <button class="tts-ic" data-t="prev" aria-label="이전 조문" title="이전 조문">${I.prev}</button>
      <button class="tts-ic tts-main" data-t="toggle" aria-label="재생" title="재생">${I.play}</button>
      <button class="tts-ic" data-t="next" aria-label="다음 조문" title="다음 조문">${I.next}</button>
      <button class="tts-rate" data-t="rate" aria-label="재생 속도" title="재생 속도"></button>
      <button class="tts-ic" data-t="list" aria-label="트랙 목록" title="트랙 목록" aria-pressed="false">${I.list}</button></div>
      <div id="tts-list" hidden></div>`;
    document.body.appendChild(b);
    b.addEventListener('click', e => {
      const c = e.target.closest('[data-tti]'); if (c){ const i = +c.dataset.tti; if (i !== st.ti) keep(); load(i, i === st.ti ? 0 : resumeAt(man().tracks[i]), true); return; }   /* 다른 편은 멈춘 자리부터, 듣던 편을 다시 누르면 처음부터 */
      const t = e.target.closest('[data-t]'); if (t) act(t.dataset.t);
    });
    const s = b.querySelector('#tts-seek');
    s.addEventListener('input', () => { seek(+s.value); paint(); });
    const f = document.createElement('button'); f.id = 'tts-fab'; f.hidden = true; f.innerHTML = I.head; f.setAttribute('aria-label', '규정 듣기'); f.title = '규정 듣기';
    f.addEventListener('click', () => openBar()); fab = f;
    return b;
  }
  const hereNo = () => {
    const top = (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 100) + 40; let c = null;
    for (const a of document.querySelectorAll('#r-body .art[id^="a-"]')){ if (a.getBoundingClientRect().top > top) break; c = a; }
    return c ? c.id.slice(c.id.lastIndexOf(':') + 1) : null;
  };
  function goHere(play){
    const m = man(), no = hereNo(); if (!m) return false;
    const keys = (D.lawIndex.find(x => x.law === st.law) || {keys: []}).keys, i0 = no ? keys.indexOf(no) : 0;
    for (const k of keys.slice(Math.max(i0, 0))){   /* 삭제된 조는 음원에 없으니 다음 조문부터 */
      for (let i = 0; i < m.tracks.length; i++){
        if (m.tracks[i].kind !== 'law') continue;
        const a = m.tracks[i].marks.find(x => x.no === k);
        if (a){ load(i, a.t, play); return true; }
      }
    }
    return false;
  }
  function openBar(law){
    const target = typeof law === 'string' && law ? law : R.law;
    if (!(D.tts || {})[target]) return;
    bar();
    /* 이미 같은 규정으로 열려 있으면 재생/일시정지 토글 */
    if (st.open && st.law === target && st.ti >= 0){
      A.paused ? A.play().catch(fail) : A.pause();
      sync(); return;
    }
    if (st.law && st.law !== target){ if (st.open) keep(true); st.ti = -1; }
    st.open = true; st.law = target; let p = store()[st.law]; const r = store().rate;
    if (r) A.playbackRate = r;
    /* 다른 기기에서 더 나중에 들었거나 이 기기 저장소가 비워졌으면 학습 기록의 자리에서 잇는다 */
    const L = lrec(st.law), ct = L.cur && man().tracks.find(x => tkey(x) === L.cur);
    if (ct && (!p || (L.at || 0) > (p.at || 0))) p = {f: ct.file, t: resumeAt(ct)};
    if (p && p.f){ const i = man().tracks.findIndex(x => x.file === p.f); if (i >= 0) p.ti = i; else p = null; }   /* 트랙 순서가 바뀌어도 같은 파일에서 이어 듣는다 */
    const onReadSame = typeof curTab === 'function' && curTab() === 'read' && st.law === R.law;
    if (p && man().tracks[p.ti]) load(p.ti, p.t, true); else if (!(onReadSame && goHere(true))) load(0, 0, true);
    drawList(); sync();
  }
  function summary(law){
    const m = (D.tts || {})[law]; if (!m) return null;
    const L = lrec(law), ts = m.tracks;
    const done = ts.filter(t => (L.tr[tkey(t)] || {}).n > 0).length;
    const p = store()[law];
    const at = Math.max(L.at || 0, (p && p.at) || 0);
    return {law, done, total: ts.length, at, open: st.open && st.law === law, playing: st.open && st.law === law && !A.paused};
  }
  function laws(){
    const list = Object.keys(D.tts || {}).map(summary).filter(Boolean);
    return list.sort((a, b) => (b.playing - a.playing) || (b.at - a.at) || ((b.law === '국제인도법') - (a.law === '국제인도법')) || (b.total - a.total));
  }
  function load(ti, t, play){
    const m = man(); if (!m || !m.tracks[ti]) return;
    if (ti === st.ti && !st.err){ seek(t); if (play) A.play().catch(fail); paint(); return; }
    if (st.blob){ URL.revokeObjectURL(st.blob); st.blob = null; }
    st.ti = ti; st.wantT = t; st.wantPlay = play; st.err = ''; A.src = m.tracks[ti].file; A.load();
    if (play) A.play().catch(() => {});    /* 사용자 제스처 안에서 부른다. 실패는 error 이벤트로 처리 */
    drawList(); paint();
  }
  /* 서버가 Range 를 안 주면 탐색이 안 되고, 정책에 따라 직접 src 가 막힐 수 있어 통째로 받아 재생한다 */
  async function viaBlob(){
    if (st.blob) return fail();
    const ti = st.ti, t = trk();
    try {
      const r = await fetch(t.file); if (!r.ok) throw new Error('HTTP ' + r.status);
      const u = URL.createObjectURL(await r.blob()); if (ti !== st.ti){ URL.revokeObjectURL(u); return; }
      st.blob = u; A.src = u; A.load(); if (st.wantPlay) A.play().catch(() => {});
    } catch(e){ fail(); }
  }
  function seek(t){
    const r = A.seekable; let okay = t === 0;
    for (let i = 0; i < r.length; i++) if (t >= r.start(i) && t <= r.end(i)) okay = true;
    if (okay || st.blob){ A.currentTime = t; return; }
    st.wantT = t; st.wantPlay = !A.paused; viaBlob();
  }
  function fail(e){ if (e && e.name === 'NotAllowedError') return paint(); st.err = '재생할 수 없습니다'; paint(); }
  A.addEventListener('error', () => { if (A.src) viaBlob(); });
  A.addEventListener('loadedmetadata', () => {
    const t = st.wantT; if (!t) return;
    const seekable = A.seekable.length && A.seekable.end(A.seekable.length - 1) >= t;
    if (!seekable && !st.blob){ viaBlob(); return; }
    st.wantT = 0; A.currentTime = t;
  });
  function act(k){
    const t = trk();
    if (k === 'close'){ A.pause(); keep(true); st.open = false; st.list = false; drawList(); sync(); return; }
    if (k === 'toggle'){ A.paused ? A.play().catch(fail) : A.pause(); return; }
    if (k === 'here'){ st.law === R.law && goHere(true); return; }
    if (k === 'rate'){ const i = RATES.indexOf(A.playbackRate); A.playbackRate = RATES[(i + 1) % RATES.length]; keep(); paint(); return; }
    if (k === 'list'){ st.list = !st.list; if (st.list) keep(); drawList(); return; }
    if (!t) return;
    const x = A.currentTime, ms = t.marks;
    if (k === 'next'){ const n = ms.find(m => m.t > x + .05); n ? seek(n.t) : nextTrack(); paint(); }
    if (k === 'prev'){
      const b = ms.filter(m => m.t < x - 2).pop();
      if (b) seek(b.t); else if (st.ti > 0 && x < 3 && man().tracks[st.ti - 1].kind === t.kind){ const p = man().tracks[st.ti - 1]; load(st.ti - 1, (p.marks[p.marks.length - 1] || {t: 0}).t, true); } else seek(0);
      paint();
    }
  }
  function nextTrack(){ const m = man(), n = m.tracks[st.ti + 1]; if (n && n.kind === m.tracks[st.ti].kind) load(st.ti + 1, 0, true); else { A.pause(); paint(); } }
  /* 끝까지 들은 편: 횟수 +1, 멈춘 자리는 처음으로 */
  A.addEventListener('ended', () => {
    const t = trk();
    if (t){ const r = wrec(t); r.n = (r.n || 0) + 1; r.t = 0; r.d = Date.now(); lastSync = Date.now(); try { save(); } catch(e){} badges(); }
    nextTrack(); drawList();
  });
  /* 회독 화면의 조문 머리에 '듣기 N'(그 조문이 든 편을 끝까지 들은 횟수). 해설 음원은 조문 번호와 이어져 있지 않아(순번만 있음) 붙이지 않는다 */
  const heard = law => { const m = (D.tts || {})[law], L = lrec(law), out = {}; if (!m) return out;
    m.tracks.forEach(t => { const n = t.kind === 'narration' ? 0 : (L.tr[tkey(t)] || {}).n || 0; if (n) new Set(t.marks.map(k => k.no).filter(Boolean)).forEach(no => { out[no] = (out[no] || 0) + n; }); }); return out; };
  function badges(){
    const law = R.law; if (!(D.tts || {})[law] || !document.getElementById('r-body')) return;
    const h = heard(law);
    document.querySelectorAll('#r-body .art[id^="a-"]').forEach(el => {
      const n = h[el.id.slice(law.length + 3)], hd = el.querySelector('.art-h'); if (!hd) return;
      let b = hd.querySelector('.tts-b');
      if (!n){ if (b) b.remove(); return; }
      if (!b){ b = document.createElement('span'); b.className = 'kbb tts-b'; const sp = hd.querySelector('.sp, .rc'); sp ? hd.insertBefore(b, sp) : hd.appendChild(b); }
      b.textContent = '듣기 ' + n; b.title = `이 부분이 든 음원을 끝까지 들은 횟수 ${n}`;
    });
  }
  function drawList(){
    const box = document.getElementById('tts-list'), m = man(); if (!box || !m) return;
    box.hidden = !st.list; document.body.classList.toggle('tts-list', st.list); document.querySelector('#tts-bar [data-t="list"]').setAttribute('aria-pressed', st.list);
    /* 편마다 들은 횟수(✓N)나 듣다 만 자리(%)를 보여 준다. 묶음 이름 옆에는 한 번이라도 다 들은 편 수 */
    const tag = (t, i) => { const r = trec(t), x = i === st.ti ? Math.floor(A.currentTime) : (r.t || 0), pc = t.sec ? Math.min(99, Math.round(x / t.sec * 100)) : 0;
      return (r.n ? `<small class="tts-n" title="끝까지 들은 횟수">✓${r.n}</small>` : '') + (x > 5 && pc > 0 ? `<small class="tts-p" title="듣다 멈춘 자리">${pc}%</small>` : ''); };
    const g = (k, n) => { const ts = m.tracks.filter(t => t.kind === k); if (!ts.length) return '';
      return `<div class="tts-g"><span class="mute">${n}<small>${ts.filter(t => trec(t).n).length}/${ts.length}</small></span>${m.tracks.map((t, i) => t.kind !== k ? '' : `<button class="tts-chip${trec(t).n ? ' done' : ''}" data-tti="${i}" aria-pressed="${i === st.ti}">${esc(t.title.replace(/^제\d+장 /, ''))}${tag(t, i)}</button>`).join('')}</div>`; };
    box.innerHTML = g('law', '원문') + g('qa', 'Q&A') + g('narration', '해설');   /* 트랙이 없는 묶음은 감춘다 */
  }
  let lastLabel = '';
  function paint(){
    const b = document.getElementById('tts-bar'); if (!b || !st.open) return;
    const t = trk(), l = st.err || nowLabel(), p = b.querySelector('[data-t="toggle"]'), s = b.querySelector('#tts-seek');
    b.querySelector('#tts-now').textContent = l;
    const dur = t ? t.sec : 0;
    b.querySelector('#tts-time').textContent = `${clock(A.currentTime)} / ${clock(dur)}` + (t && trec(t).n ? ` · ✓${trec(t).n}` : '') + (t ? (ts => ` · ${ts.filter(x => trec(x).n).length}/${ts.length}편`)(man().tracks.filter(x => x.kind === t.kind)) : '');   /* 이 편을 들은 횟수 · 다 들은 편 수 */
    s.max = dur; if (document.activeElement !== s) s.value = A.currentTime;
    b.querySelector('.tts-rate').textContent = `${A.playbackRate}×`;
    p.innerHTML = A.paused ? I.play : I.pause; p.setAttribute('aria-label', A.paused ? '재생' : '일시정지'); p.title = p.getAttribute('aria-label');
    if ('mediaSession' in navigator && l !== lastLabel && t){
      lastLabel = l;
      try { navigator.mediaSession.metadata = new MediaMetadata({title: l, artist: st.law, album: t.title}); } catch(e){}
    }
  }
  const qsvg = play => play
    ? '<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true"><rect x="3" y="2.5" width="3.5" height="11" rx="1"/><rect x="9.5" y="2.5" width="3.5" height="11" rx="1"/></svg>'
    : '<svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M4 2.5v11l9.5-5.5z"/></svg>';
  function paintQuick(){
    document.querySelectorAll('[data-tts-go]').forEach(btn => {
      const info = summary(btn.dataset.ttsGo); if (!info) return;
      btn.setAttribute('aria-pressed', info.playing ? 'true' : 'false');
      btn.classList.toggle('is-open', info.open);
      const ic = btn.querySelector('.tts-q-ic'), cnt = btn.querySelector('.tts-q-cnt');
      if (ic) ic.innerHTML = qsvg(info.playing);
      if (cnt) cnt.textContent = `${info.done}/${info.total}`;
    });
  }
  function sync(){
    bar();
    const b = document.getElementById('tts-bar'), f = fab, fs = document.getElementById('fabs');
    if (fs && f.parentNode !== fs) fs.prepend(f);    /* #fabs 는 회독 화면에서 나중에 생기고 다시 그려진다 */
    const tab = typeof curTab === 'function' ? curTab() : '';
    b.hidden = !st.open; f.hidden = st.open || !(tab === 'read' && (D.tts || {})[R.law]);
    document.body.classList.toggle('tts-open', st.open); paint(); paintQuick();
  }
  ['play', 'pause', 'ratechange', 'durationchange', 'seeked'].forEach(e => A.addEventListener(e, () => { paint(); paintQuick(); }));
  A.addEventListener('pause', () => keep(true));
  let tick = 0;
  A.addEventListener('timeupdate', () => { paint(); if (++tick % 20 === 0) keep(); });
  if ('mediaSession' in navigator){
    const ms = navigator.mediaSession, on = (k, f) => { try { ms.setActionHandler(k, f); } catch(e){} };
    on('play', () => A.play()); on('pause', () => A.pause());
    on('previoustrack', () => act('prev')); on('nexttrack', () => act('next'));
    on('seekto', d => seek(d.seekTime));
  }
  /* PWA 숏컷(?tts=국제인도법 등)으로 진입하면 플레이어를 바로 열어 둔다 */
  window.addEventListener('load', () => {
    try {
      const q = new URLSearchParams(location.search).get('tts');
      if (q && (D.tts || {})[q]){
        openBar(q);
        if (history.replaceState){ const u = new URL(location.href); u.searchParams.delete('tts'); history.replaceState(null, '', u.pathname + u.search + u.hash); }
      }
    } catch(e){}
  });
  return {sync, A, st, openBar, act, badges, heard, summary, laws, paintQuick};
})();
{ const _s = showTab; showTab = function(id){ _s(id); try { TTS.sync(); } catch(e){ console.warn(e); } };
  const _c = syncChips; syncChips = function(){ _c(); try { TTS.sync(); } catch(e){ console.warn(e); } };
  const _d = drawRead; drawRead = function(){ const r = _d.apply(this, arguments); try { TTS.badges(); } catch(e){ console.warn(e); } return r; }; }
