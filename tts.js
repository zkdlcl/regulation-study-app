/* ═══════════════ 규정 듣기 · 라디오 플레이어 (음원은 tools/tts_build.py / tools/tts_podcast.py, 목차는 D.tts) ═══════════════
   화면이 꺼져도 이어지도록 <audio> + Media Session 을 쓴다. 배속은 기기별 편의라 localStorage 에 둔다.
   듣기 기록은 학습 기록에 둔다(기기 간 동기화, 브라우저 저장소가 비워져도 남는다):
     S.tts[규정] = {cur: 마지막으로 듣던 편, at: 그 시각, tr: {편: {n: 끝까지 들은 횟수, t: 멈춘 자리(초), d: 마지막으로 다 들은 시각}}}
   끝까지 재생된 편만 1회로 센다(건너뛰기는 세지 않는다). 편을 고르면 멈춘 자리에서 이어 듣는다.
   라디오 5대 기능: ① 실시간 조문 하이라이트·자동 따라가기(Follow) ② -10/+10초 점프·한 구간 반복(Loop)
   ③ 슬립 타이머(15·30·60분·편 끝)·연속 라디오 재생 ④ Media Session 강화·오늘 탭 카드
   ⑤ 오답·약점 / 기출 빈출 맞춤 가상 라디오 큐 (별도 MP3 없이 원문 타임스탬프 구간 연속 재생) */
const TTS = (() => {
  const svg = p => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const I = {
    head: svg('<path d="M3 14v-2a9 9 0 0 1 18 0v2"/><path d="M21 15a2 2 0 0 1-2 2h-1a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1h3zM3 15a2 2 0 0 0 2 2h1a1 1 0 0 0 1-1v-3a1 1 0 0 0-1-1H3z"/>'),
    play: svg('<path d="M7 4v16l13-8z" fill="currentColor"/>'),
    pause: svg('<path d="M8 5v14M16 5v14" stroke-width="3"/>'),
    prev: svg('<path d="M19 5v14L8 12zM5 5v14"/>'),
    next: svg('<path d="M5 5v14l11-7zM19 5v14"/>'),
    back10: svg('<path d="M11 17l-5-5 5-5"/><path d="M18 17l-5-5 5-5"/>'),
    fwd10: svg('<path d="M13 7l5 5-5 5"/><path d="M6 7l5 5-5 5"/>'),
    loop: svg('<path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>'),
    follow: svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>'),
    moon: svg('<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>'),
    here: svg('<circle cx="12" cy="12" r="7"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="1.5"/>'),
    list: svg('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'),
    x: svg('<path d="M18 6 6 18M6 6l12 12"/>'),
  };
  const RATES = [1, 1.25, 1.5, 0.85];
  const SLEEP_MODES = [0, 15, 30, 60, -1]; /* 0: 꺼짐, 양수: 분, -1: 현재 편 끝 */
  const SETS = [
    {id: '재무·여비·감사', laws: ['재무규정', '여비규정', '감사운영규정'], short: {'재무규정': '재무', '여비규정': '여비', '감사운영규정': '감사'}},
  ];
  const KIND_ORDER = ['law', 'qa', 'podcast', 'narration'];
  const A = document.createElement('audio');
  A.id = 'tts-audio'; A.preload = 'auto'; A.playsInline = true; A.setAttribute('playsinline', ''); A.hidden = true;
  const mountAudio = () => { if (!A.parentNode && document.body) document.body.appendChild(A); };
  const st = {
    group: null, law: null, ti: -1, open: false, list: false, listFilter: 'all', blob: null, blobBusy: false,
    wantT: 0, wantPlay: false, rate: 1, err: '', retry: 0,
    follow: true, loop: false, cont: true,
    sleep: {mode: 0, until: 0},
    vq: null, vqBusy: false,
  };
  let sleepTimer = null, stallTimer = null, seekVerifyTimer = null, retryTimer = null, wakeLock = null;
  let lastCurNo = '', lastCurLaw = '', followSeq = 0, loadGen = 0, lastPosSync = 0;
  const diagLog = (ev, info) => { try { if (typeof DIAG !== 'undefined' && DIAG.add) DIAG.add('tts-' + ev, Object.assign({law: st.law || '', ti: st.ti}, info || {})); } catch(e){} };
  const setCache = {};
  const activeSetLaws = set => set.laws.filter(l => (D.tts || {})[l]);
  const findSet = key => {
    if (!key) return null;
    for (const s of SETS){
      if ((s.id === key || s.laws.includes(key)) && activeSetLaws(s).length >= 2) return s;
    }
    return null;
  };
  const groupLaws = key => {
    const s = SETS.find(x => x.id === key);
    if (s) return activeSetLaws(s);
    return (D.tts || {})[key] ? [key] : [];
  };
  const buildSetMan = set => {
    const ls = activeSetLaws(set);
    const sig = ls.map(l => l + ':' + ((D.tts[l] && D.tts[l].tracks.length) || 0)).join('|');
    if (setCache[set.id] && setCache[set.id].sig === sig) return setCache[set.id].man;
    const tracks = [];
    KIND_ORDER.forEach(kind => {
      ls.forEach(l => {
        (D.tts[l].tracks || []).forEach(tr => {
          if (tr.kind === kind) tracks.push(Object.assign({}, tr, {law: l, short: (set.short && set.short[l]) || l}));
        });
      });
    });
    /* 알 수 없는 kind 가 있으면 뒤에 붙인다 */
    ls.forEach(l => {
      (D.tts[l].tracks || []).forEach(tr => {
        if (!KIND_ORDER.includes(tr.kind)) tracks.push(Object.assign({}, tr, {law: l, short: (set.short && set.short[l]) || l}));
      });
    });
    const m = {law: set.id, set, laws: ls, tracks};
    setCache[set.id] = {sig, man: m};
    return m;
  };
  const man = key => {
    const k = key || st.group || st.law;
    if (!k) return null;
    const s = SETS.find(x => x.id === k);
    if (s && activeSetLaws(s).length >= 2) return buildSetMan(s);
    return (D.tts || {})[k] || null;
  };
  const trk = () => { const m = man(); return m ? m.tracks[st.ti] : null; };
  const trackLaw = t => (t && t.law) || st.group || st.law;
  const store = () => { try { return JSON.parse(localStorage.getItem('tts-pos') || '{}'); } catch(e){ return {}; } };
  const tkey = t => t.file.split('/').pop().replace(/\.mp3$/, '');
  const lrec = law => (S.tts || {})[law] || {tr: {}};
  const trec = t => lrec(trackLaw(t)).tr[tkey(t)] || {n: 0, t: 0};                          /* 읽기 전용 */
  const wrec = t => { const law = trackLaw(t), r = (S.tts = S.tts || {}), l = r[law] = r[law] || {tr: {}}; return l.tr[tkey(t)] = l.tr[tkey(t)] || {n: 0, t: 0}; };
  const resumeAt = t => { const x = trec(t).t || 0; return x > 5 && x < t.sec - 5 ? x : 0; };   /* 거의 처음·거의 끝이면 처음부터 */
  let lastSync = 0;
  /* 자리 저장: 기기에는 자주, 서버 동기화(save)는 멈춤·편 끝·닫기와 1분마다만 (듣는 내내 서버에 쓰지 않게) */
  const keep = full => { try {
    const s = store(); s.rate = st.rate || A.playbackRate || 1;
    const m = man();
    if (m && st.ti >= 0 && m.tracks[st.ti]){
      const t = m.tracks[st.ti], law = trackLaw(t), x = Math.floor(A.currentTime), now = Date.now();
      const raw = (D.tts || {})[law];
      const rawTi = raw ? raw.tracks.findIndex(r => r.file === t.file) : st.ti;
      s[law] = {ti: rawTi >= 0 ? rawTi : st.ti, f: t.file, t: x, at: now};
      if (st.group && st.group !== law) s[st.group] = {ti: st.ti, f: t.file, law, t: x, at: now};
      if (x > 0 && !A.ended){ wrec(t).t = x; S.tts[law].cur = tkey(t); S.tts[law].at = now; }
      if (full === true || now - lastSync > 6e4){ lastSync = now; save(); } else localStorage.setItem(KEY, JSON.stringify(S));
    }
    localStorage.setItem('tts-pos', JSON.stringify(s));
  } catch(e){} };
  const clock = s => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const markAt = (t, x) => { let m = null; for (const k of t.marks){ if (k.t <= x + .05) m = k; else break; } return m; };
  const markEnd = (t, m) => {
    if (!t || !m) return t ? t.sec : 0;
    if (typeof m.end === 'number' && m.end > m.t) return m.end;
    const i = t.marks.indexOf(m);
    return (i >= 0 && i + 1 < t.marks.length) ? t.marks[i + 1].t : t.sec;
  };
  const activeMark = () => {
    if (st.vq && st.vq.items[st.vq.idx]) return st.vq.items[st.vq.idx];
    const t = trk(); if (!t) return null;
    const curSec = st.wantT > 0 ? st.wantT : A.currentTime;
    return markAt(t, curSec) || (t.marks && t.marks[0]) || null;
  };
  const activeTarget = () => {
    const t = trk();
    const vqItem = st.vq && st.vq.items[st.vq.idx];
    const law = (vqItem && vqItem.law) || trackLaw(t) || '';
    const isArtMark = !!(vqItem || (t && (t.kind === 'law' || t.kind === 'podcast')));
    const m = isArtMark ? activeMark() : null;
    const no = m && m.no ? String(m.no) : '';
    return {law, no, t, m};
  };
  const isReadMatching = target => {
    if (!target || !target.law) return false;
    if (typeof curTab !== 'function' || curTab() !== 'read') return false;
    if (R.law !== target.law) return false;
    if (target.no && !document.getElementById(`a-${target.law}:${target.no}`)) return false;
    return true;
  };
  const shortTag = law => {
    const m = man();
    if (!m || !m.set) return '';
    return (m.set.short && m.set.short[law]) || law;
  };
  const nowLabel = () => {
    if (st.vq && st.vq.items[st.vq.idx]){
      const it = st.vq.items[st.vq.idx];
      const tag = shortTag(it.law);
      return `[${st.vq.label} ${st.vq.idx + 1}/${st.vq.items.length}${tag ? ' · ' + tag : ''}] ${it.label}`;
    }
    const t = trk(); if (!t) return '';
    const m = markAt(t, st.wantT > 0 ? st.wantT : A.currentTime);
    const base = m ? m.label : t.title;
    const tag = shortTag(trackLaw(t));
    return tag ? `[${tag}] ${base}` : base;
  };

  /* ── 실시간 조문 하이라이트 & 회독 화면 자동 전환·스크롤 따라가기 ── */
  function clearHighlight(){
    document.querySelectorAll('#r-body .art.tts-cur').forEach(el => el.classList.remove('tts-cur'));
    lastCurNo = ''; lastCurLaw = '';
  }
  function scrollArt(el){
    const block = el.offsetHeight > window.innerHeight * 0.55 ? 'start' : 'center';
    try { el.scrollIntoView({behavior: 'smooth', block}); } catch(e){ el.scrollIntoView(); }
  }
  function highlightCurrent(forceScroll){
    const body = document.getElementById('r-body');
    const target = activeTarget();
    if (!body || !st.open || typeof curTab !== 'function' || curTab() !== 'read' || !target.law || target.law !== R.law){
      if (lastCurNo) clearHighlight();
      return;
    }
    const no = target.no;
    if (!no){ if (lastCurNo) clearHighlight(); return; }
    const el = document.getElementById(`a-${R.law}:${no}`);
    if (!el){
      if (lastCurNo) clearHighlight();
      if (forceScroll && st.follow && R.topic !== '0') goFollowRead(target, true);
      return;
    }
    if (lastCurLaw === R.law && lastCurNo === no && el.classList.contains('tts-cur') && !forceScroll) return;
    document.querySelectorAll('#r-body .art.tts-cur').forEach(x => { if (x !== el) x.classList.remove('tts-cur'); });
    el.classList.add('tts-cur');
    const changed = (lastCurLaw !== R.law || lastCurNo !== no);
    lastCurLaw = R.law; lastCurNo = no;
    if ((changed || forceScroll) && st.follow) scrollArt(el);
  }
  async function goFollowRead(target, forceScroll){
    const law = target && target.law;
    if (!law) return;
    const seq = ++followSeq;
    try {
      if (typeof loadLaw === 'function' && !lawReady(law)) await loadLaw(law);
    } catch(e){
      if (typeof toast === 'function') toast(`${law} 원문을 불러오지 못했습니다.`);
      return;
    }
    if (seq !== followSeq || !st.open) return;
    const onRead = typeof curTab === 'function' && curTab() === 'read';
    const needLaw = R.law !== law;
    const needTopic = needLaw || (target.no && R.topic !== '0' && (!onRead || !document.getElementById(`a-${law}:${target.no}`)));
    if (needLaw) R.law = law;
    if (needTopic) R.topic = '0';
    if (needLaw || needTopic){
      try { if (typeof saveRd === 'function') saveRd(); } catch(e){}
    }
    if (!onRead && typeof showTab === 'function') showTab('read');
    else if (needLaw || needTopic) drawRead(false);
    requestAnimationFrame(() => {
      if (seq !== followSeq || !st.open) return;
      const latest = activeTarget();
      if (latest.law === law && (R.law !== law || (latest.no && !document.getElementById(`a-${law}:${latest.no}`)))){
        R.law = law; R.topic = '0';
        try { drawRead(false); } catch(e){}
      }
      highlightCurrent(!!forceScroll);
      if (!latest.no && forceScroll) window.scrollTo({top: 0, behavior: 'smooth'});
      paint();
    });
  }

  /* ── 슬립 타이머 ── */
  function clearSleep(){
    st.sleep = {mode: 0, until: 0};
    if (sleepTimer){ clearInterval(sleepTimer); sleepTimer = null; }
  }
  function cycleSleep(){
    const idx = SLEEP_MODES.indexOf(st.sleep.mode);
    const next = SLEEP_MODES[(idx + 1) % SLEEP_MODES.length];
    if (sleepTimer){ clearInterval(sleepTimer); sleepTimer = null; }
    st.sleep.mode = next;
    if (next > 0){
      st.sleep.until = Date.now() + next * 60000;
      sleepTimer = setInterval(() => {
        if (st.sleep.mode > 0 && Date.now() >= st.sleep.until){
          pauseNow(); keep(true); clearSleep(); paint();
        } else {
          paint();
        }
      }, 10000);
    } else {
      st.sleep.until = 0;
    }
    paint();
  }
  function sleepLabel(){
    if (!st.sleep.mode) return '';
    if (st.sleep.mode < 0) return '끝';
    const rem = Math.max(1, Math.ceil((st.sleep.until - Date.now()) / 60000));
    return `${rem}m`;
  }

  /* ── 오답·약점 / 기출 빈출 가상 라디오 큐 ── */
  function extractNo(law, rawKey){
    if (!rawKey) return null;
    const s = String(rawKey).trim();
    const prefix = law + ':';
    if (s.startsWith(prefix)) return s.slice(prefix.length).trim();
    const m = s.match(/^제(\d+)조(?:의(\d+))?$/);
    if (m) return m[1] + (m[2] ? '의' + m[2] : '');
    return null;
  }
  function lawMarkMap(groupOrLaw){
    const m = man(groupOrLaw), map = {};
    if (!m) return map;
    m.tracks.forEach((tr, ti) => {
      if (tr.kind !== 'law') return;
      const law = tr.law || m.law;
      tr.marks.forEach(mk => {
        const key = law + ':' + mk.no;
        if (mk.no && !map[key]){
          map[key] = {ti, t: mk.t, end: markEnd(tr, mk), no: String(mk.no), label: mk.label, law};
        }
      });
    });
    return map;
  }
  function buildVirtualQueue(groupOrLaw, mode){
    const ls = groupLaws(groupOrLaw);
    if (!ls.length) return [];
    const map = lawMarkMap(groupOrLaw);
    if (!Object.keys(map).length) return [];
    if (mode === 'weak'){
      const out = [];
      const kbItems = (typeof KB !== 'undefined' && KB.items) || {};
      ls.forEach(law => {
        const nos = new Set();
        ((D.weak && D.weak.items) || []).forEach(i => {
          if (i.law === law && i.ok === false){
            const no = extractNo(law, i.artKey) || extractNo(law, i.art);
            if (no && map[law + ':' + no]) nos.add(no);
          }
        });
        Object.entries(S.ex || {}).forEach(([id, r]) => {
          if (r && r.w > 0 && kbItems[id] && Array.isArray(kbItems[id].a)){
            kbItems[id].a.forEach(k => {
              const no = extractNo(law, k);
              if (no && map[law + ':' + no]) nos.add(no);
            });
          }
        });
        (D.wrongNote || []).forEach(w => {
          const cand = (typeof w === 'string') ? w : (w && (w.artKey || w.art || w.k || w.ref));
          const no = extractNo(law, cand);
          if (no && map[law + ':' + no]) nos.add(no);
          if (w && w.law === law && w.no && map[law + ':' + String(w.no)]) nos.add(String(w.no));
        });
        const keys = (D.lawIndex.find(x => x.law === law) || {keys: []}).keys;
        [...nos].sort((a, b) => {
          const ia = keys.indexOf(a), ib = keys.indexOf(b);
          return (ia < 0 ? 9999 : ia) - (ib < 0 ? 9999 : ib);
        }).forEach(no => out.push(map[law + ':' + no]));
      });
      return out;
    }
    if (mode === 'hot'){
      const kbArts = (typeof KB !== 'undefined' && KB.arts) || {};
      const entries = [];
      Object.entries(kbArts).forEach(([k, v]) => {
        for (const law of ls){
          const no = extractNo(law, k);
          if (!no || !map[law + ':' + no]) continue;
          const cnt = typeof v === 'number' ? v : ((v && (v.n || v.cnt || (v.ids && v.ids.length))) || 0);
          if (cnt > 0) entries.push({key: law + ':' + no, cnt});
          break;
        }
      });
      const hot2 = entries.filter(e => e.cnt >= 2);
      const picked = (hot2.length ? hot2 : entries).sort((a, b) => b.cnt - a.cnt);
      return picked.map(e => map[e.key]);
    }
    return [];
  }
  function startVirtualQueue(mode){
    const items = buildVirtualQueue(st.group || st.law, mode);
    if (!items.length){ st.err = mode === 'weak' ? '이 규정의 오답·약점 조문이 없습니다' : '기출 빈출 조문이 없습니다'; paint(); return; }
    st.vq = {mode, label: mode === 'weak' ? '약점' : '기출', items, idx: 0};
    st.err = '';
    vqJump(0, true);
    drawList(); paint();
  }
  function vqJump(idx, play){
    if (!st.vq || !st.vq.items[idx]) return;
    st.vq.idx = idx;
    const it = st.vq.items[idx];
    st.vqBusy = true;
    load(it.ti, it.t, play);
    setTimeout(() => { st.vqBusy = false; }, 1200);
    if (st.follow && typeof curTab === 'function' && curTab() === 'read' && it.law && R.law === it.law) highlightCurrent(true);
    paint();
  }
  function vqStep(delta){
    if (!st.vq) return false;
    const next = st.vq.idx + delta;
    if (next < 0){ vqJump(0, true); return true; }
    if (next >= st.vq.items.length){ pauseNow(); paint(); return true; }
    vqJump(next, true);
    return true;
  }

  let fab = null;
  function bar(){
    let b = document.getElementById('tts-bar'); if (b) return b;
    b = document.createElement('div'); b.id = 'tts-bar'; b.hidden = true;
    b.innerHTML = `<div class="tts-top"><b id="tts-now"></b><span id="tts-time" class="mute"></span><button class="tts-ic" data-t="close" aria-label="닫기" title="닫기">${I.x}</button></div>
      <input id="tts-seek" type="range" min="0" max="100" step="1" value="0" aria-label="재생 위치">
      <div class="tts-ctl">
        <button class="tts-ic" data-t="here" aria-label="보고 있는 조문부터" title="보고 있는 조문부터">${I.here}</button>
        <button class="tts-ic" data-t="prev" aria-label="이전 조문" title="이전 조문">${I.prev}</button>
        <button class="tts-ic tts-skip" data-t="back10" aria-label="10초 뒤로" title="10초 뒤로">${I.back10}<small>10</small></button>
        <button class="tts-ic tts-main" data-t="toggle" aria-label="재생" title="재생">${I.play}</button>
        <button class="tts-ic tts-skip" data-t="fwd10" aria-label="10초 앞으로" title="10초 앞으로">${I.fwd10}<small>10</small></button>
        <button class="tts-ic" data-t="next" aria-label="다음 조문" title="다음 조문">${I.next}</button>
      </div>
      <div class="tts-sub">
        <button class="tts-pill" data-t="rate" aria-label="재생 속도" title="재생 속도"></button>
        <button class="tts-pill" data-t="loop" aria-label="구간 반복" title="현재 조문·구간 반복" aria-pressed="false">${I.loop}<span>반복</span></button>
        <button class="tts-pill" data-t="follow" aria-label="회독 따라가기" title="회독 화면으로 이동해 따라가기" aria-pressed="false">${I.follow}<span>따라가기</span></button>
        <button class="tts-pill" data-t="sleep" aria-label="슬립 타이머" title="슬립 타이머" aria-pressed="false">${I.moon}<span id="tts-sleep-t">취침</span></button>
        <button class="tts-pill" data-t="list" aria-label="트랙 목록" title="트랙 목록" aria-pressed="false">${I.list}<span>목록</span></button>
      </div>
      <div id="tts-list" hidden></div>`;
    document.body.appendChild(b);
    b.addEventListener('click', e => {
      const lf = e.target.closest('[data-tlf]'); if (lf){ st.listFilter = lf.dataset.tlf; drawList(); return; }
      const vq = e.target.closest('[data-vq]'); if (vq){ if (!vq.disabled) startVirtualQueue(vq.dataset.vq); return; }
      const c = e.target.closest('[data-tti]'); if (c){ st.vq = null; const i = +c.dataset.tti; if (i !== st.ti) keep(); load(i, i === st.ti ? 0 : resumeAt(man().tracks[i]), true); return; }   /* 다른 편은 멈춘 자리부터, 듣던 편을 다시 누르면 처음부터 */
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
  function goHere(play, onlyLaw){
    const m = man(), no = hereNo(); if (!m) return false;
    const targetLaw = onlyLaw || R.law;
    const keys = (D.lawIndex.find(x => x.law === targetLaw) || {keys: []}).keys, i0 = no ? keys.indexOf(no) : 0;
    for (const k of keys.slice(Math.max(i0, 0))){   /* 삭제된 조는 음원에 없으니 다음 조문부터 */
      for (let i = 0; i < m.tracks.length; i++){
        if (m.tracks[i].kind !== 'law') continue;
        if (trackLaw(m.tracks[i]) !== targetLaw) continue;
        const a = m.tracks[i].marks.find(x => x.no === k);
        if (a){ st.vq = null; load(i, a.t, play); return true; }
      }
    }
    return false;
  }
  function bestSavedPos(m, keys, laws){
    const stStore = store();
    let best = null;
    const consider = (cand, at) => {
      if (!cand || !cand.f) return;
      const idx = m.tracks.findIndex(x => x.file === cand.f);
      if (idx < 0) return;
      const ts = at || 0;
      if (!best || ts > best.at) best = {ti: idx, f: cand.f, t: cand.t || 0, at: ts};
    };
    keys.forEach(k => { const p = stStore[k]; if (p && p.f) consider(p, p.at || 0); });
    laws.forEach(law => {
      const L = lrec(law), ct = L.cur && m.tracks.find(x => trackLaw(x) === law && tkey(x) === L.cur);
      if (ct) consider({f: ct.file, t: resumeAt(ct)}, L.at || 0);
    });
    return best;
  }
  function clearTimers(){
    if (stallTimer){ clearTimeout(stallTimer); stallTimer = null; }
    if (seekVerifyTimer){ clearTimeout(seekVerifyTimer); seekVerifyTimer = null; }
    if (retryTimer){ clearTimeout(retryTimer); retryTimer = null; }
  }
  async function syncWakeLock(){
    try {
      const need = !!(st.open && !A.paused && st.follow && typeof curTab === 'function' && curTab() === 'read' && document.visibilityState === 'visible');
      if (need && !wakeLock && navigator.wakeLock && navigator.wakeLock.request){
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
      } else if (!need && wakeLock){
        const w = wakeLock; wakeLock = null;
        await w.release();
      }
    } catch(e){}
  }
  function syncMediaPos(force){
    if (!('mediaSession' in navigator)) return;
    try { navigator.mediaSession.playbackState = !st.open ? 'none' : (A.paused ? 'paused' : 'playing'); } catch(e){}
    const t = trk(); if (!t || !st.open) return;
    const now = Date.now();
    if (!force && now - lastPosSync < 8000) return;
    const rawDur = (isFinite(A.duration) && A.duration > 0) ? A.duration : (t.sec || 0);
    if (typeof navigator.mediaSession.setPositionState === 'function' && rawDur > 0){
      lastPosSync = now;
      const pos = Math.min(rawDur, Math.max(0, A.currentTime || 0));
      try { navigator.mediaSession.setPositionState({duration: rawDur, playbackRate: st.rate || A.playbackRate || 1, position: pos}); } catch(e){}
    }
  }
  function safePlay(){
    mountAudio();
    if (st.rate && A.playbackRate !== st.rate) A.playbackRate = st.rate;
    const p = A.play();
    if (p && typeof p.catch === 'function'){
      p.catch(e => {
        if (e && e.name === 'AbortError') return;
        diagLog('play-err', {name: e && e.name, msg: String((e && e.message) || e).slice(0, 80)});
        if (e && e.name === 'NotAllowedError'){ paint(); return; }
        if (st.open && st.wantPlay) recover(A.currentTime || st.wantT || 0);
      });
    }
  }
  function pauseNow(){
    st.wantPlay = false;
    clearTimers();
    A.pause();
    syncMediaPos(true);
    syncWakeLock();
  }
  function openBar(law){
    const raw = typeof law === 'string' && law ? law : R.law;
    const set = findSet(raw);
    const group = set ? set.id : raw;
    const m = man(group);
    if (!m) return;
    const prefLaw = set && set.laws.includes(raw) ? raw : null;
    mountAudio();
    bar();
    /* 이미 같은 규정·세트로 열려 있으면 재생/일시정지 토글 (세트 내 다른 규정을 명시했으면 해당 규정으로 이동) */
    if (st.open && st.group === group && st.ti >= 0){
      if (!prefLaw || st.law === prefLaw){
        if (A.paused){ st.wantPlay = true; st.err = ''; safePlay(); }
        else pauseNow();
        sync(); return;
      }
      keep(true); st.vq = null;
      const onReadPref = typeof curTab === 'function' && curTab() === 'read' && R.law === prefLaw;
      const p = bestSavedPos(m, [prefLaw], [prefLaw]);
      const firstIdx = m.tracks.findIndex(x => trackLaw(x) === prefLaw);
      if (p) load(p.ti, p.t, true);
      else if (!(onReadPref && goHere(true, prefLaw))) load(firstIdx >= 0 ? firstIdx : 0, 0, true);
      drawList(); sync(); return;
    }
    if (st.group && st.group !== group){ if (st.open) keep(true); st.ti = -1; st.law = null; st.vq = null; clearHighlight(); }
    st.open = true; st.group = group; st.listFilter = 'all';
    const r = store().rate;
    st.rate = r || st.rate || 1;
    A.playbackRate = st.rate;
    const glaws = groupLaws(group);
    const p = prefLaw
      ? bestSavedPos(m, [prefLaw], [prefLaw])
      : bestSavedPos(m, [group, ...glaws], glaws);
    const onRead = typeof curTab === 'function' && curTab() === 'read';
    const onReadMatch = onRead && (prefLaw ? R.law === prefLaw : glaws.includes(R.law));
    if (p) load(p.ti, p.t, true);
    else if (!(onReadMatch && goHere(true, R.law))){
      const firstIdx = prefLaw ? m.tracks.findIndex(x => trackLaw(x) === prefLaw) : 0;
      load(firstIdx >= 0 ? firstIdx : 0, 0, true);
    }
    drawList(); sync();
  }
  function summary(key){
    const s = SETS.find(x => x.id === key);
    if (s){
      const ls = activeSetLaws(s);
      if (ls.length < 2) return ls[0] ? summary(ls[0]) : null;
      const subs = ls.map(l => summary(l)).filter(Boolean);
      const p = store()[s.id];
      return {
        law: s.id,
        laws: ls,
        done: subs.reduce((a, x) => a + x.done, 0),
        total: subs.reduce((a, x) => a + x.total, 0),
        at: Math.max((p && p.at) || 0, ...subs.map(x => x.at || 0)),
        podcasts: subs.reduce((a, x) => a + x.podcasts, 0),
        open: st.open && st.group === s.id,
        playing: st.open && st.group === s.id && !A.paused,
      };
    }
    const m = (D.tts || {})[key]; if (!m) return null;
    const L = lrec(key), ts = m.tracks;
    const done = ts.filter(t => (L.tr[tkey(t)] || {}).n > 0).length;
    const p = store()[key];
    const at = Math.max(L.at || 0, (p && p.at) || 0);
    const podcasts = ts.filter(t => t.kind === 'podcast').length;
    return {law: key, done, total: ts.length, at, podcasts, open: st.open && st.law === key, playing: st.open && st.law === key && !A.paused};
  }
  function laws(){
    const seen = new Set(), keys = [];
    Object.keys(D.tts || {}).forEach(law => {
      const s = findSet(law);
      const k = s ? s.id : law;
      if (!seen.has(k)){ seen.add(k); keys.push(k); }
    });
    const list = keys.map(summary).filter(Boolean);
    return list.sort((a, b) => (b.playing - a.playing) || (b.at - a.at) || ((b.law === '국제인도법') - (a.law === '국제인도법')) || (b.total - a.total));
  }
  function load(ti, t, play){
    const m = man(); if (!m || !m.tracks[ti]) return;
    mountAudio();
    clearTimers();
    const prevLaw = st.law;
    const tr = m.tracks[ti];
    const nextLaw = trackLaw(tr);
    st.law = nextLaw;
    st.wantPlay = !!play;
    st.retry = 0;
    const autoSwitch = !!(st.open && st.follow && prevLaw && nextLaw && nextLaw !== prevLaw && typeof curTab === 'function' && curTab() === 'read' && R.law === prevLaw);
    if (ti === st.ti && !st.err && A.src){
      seek(t); if (play) safePlay(); paint();
      if (autoSwitch) goFollowRead(activeTarget(), true);
      else highlightCurrent(true);
      return;
    }
    loadGen++;
    if (st.blob){ URL.revokeObjectURL(st.blob); st.blob = null; }
    st.blobBusy = false;
    st.ti = ti; st.wantT = t || 0; st.err = '';
    A.src = tr.file;
    if (st.rate) A.playbackRate = st.rate;
    if (play) safePlay();
    drawList(); paint();
    if (autoSwitch) goFollowRead(activeTarget(), true);
    else highlightCurrent(false);
  }
  /* Range 미지원 서버나 일시 스트리밍 오류 시에만 통째로 받아 재생한다 (동시 호출 방지·현재 위치 보존) */
  async function viaBlob(resumeT){
    const targetT = typeof resumeT === 'number' ? resumeT : (st.wantT || A.currentTime || 0);
    if (st.blobBusy){ if (targetT > 0) st.wantT = targetT; return; }
    if (st.blob) return;
    const gen = loadGen, ti = st.ti, t = trk();
    if (!t) return;
    st.blobBusy = true;
    st.wantT = targetT;
    try {
      const r = await fetch(t.file, {credentials: 'same-origin'});
      const ct = r.headers.get('content-type') || '';
      if (!r.ok || ct.includes('text/html')) throw new Error('HTTP ' + r.status);
      const blob = await r.blob();
      if (gen !== loadGen || ti !== st.ti || !st.open){ st.blobBusy = false; return; }
      const u = URL.createObjectURL(blob);
      st.blob = u; st.blobBusy = false; st.err = ''; st.retry = 0;
      A.src = u;
      if (st.rate) A.playbackRate = st.rate;
      if (st.wantPlay) safePlay();
    } catch(e){
      st.blobBusy = false;
      diagLog('blob-err', {msg: String((e && e.message) || e).slice(0, 80)});
      if (gen === loadGen) fail();
    }
  }
  function recover(resumeT){
    if (!st.open || st.ti < 0 || !trk() || st.blobBusy) return;
    clearTimers();
    const curT = Math.max(0, typeof resumeT === 'number' ? resumeT : (st.wantT || A.currentTime || 0));
    if (!st.blob && st.retry === 0){
      st.retry = 1;
      diagLog('recover-blob', {t: Math.floor(curT)});
      viaBlob(curT);
      return;
    }
    if (st.retry < 3){
      st.retry++;
      const delay = st.retry * 1500, gen = loadGen, tr = trk();
      diagLog('recover-retry', {n: st.retry, t: Math.floor(curT)});
      st.err = '재연결 중…'; paint();
      retryTimer = setTimeout(() => {
        retryTimer = null;
        if (gen !== loadGen || !st.open || !tr) return;
        st.wantT = curT; st.err = '';
        if (st.blob){ URL.revokeObjectURL(st.blob); st.blob = null; }
        A.src = tr.file;
        if (st.rate) A.playbackRate = st.rate;
        if (st.wantPlay) safePlay();
        paint();
      }, delay);
      return;
    }
    fail();
  }
  function scheduleSeekVerify(t){
    if (seekVerifyTimer){ clearTimeout(seekVerifyTimer); seekVerifyTimer = null; }
    if (st.blob || t <= 2) return;
    const gen = loadGen;
    seekVerifyTimer = setTimeout(() => {
      seekVerifyTimer = null;
      if (gen !== loadGen || !st.open || st.blob || st.blobBusy) return;
      if (Math.abs(A.currentTime - t) > 3 && A.currentTime < 2) viaBlob(t);
    }, 450);
  }
  function seek(t){
    const dur = (isFinite(A.duration) && A.duration > 0 ? A.duration : 0) || (trk() && trk().sec) || 0;
    t = Math.max(0, dur ? Math.min(dur, t) : t);
    const r = A.seekable; let okay = t === 0 || !!st.blob;
    for (let i = 0; i < r.length; i++) if (t >= r.start(i) && t <= r.end(i)) okay = true;
    if (okay){
      try { A.currentTime = t; } catch(e){}
      syncMediaPos(true);
      return;
    }
    const nonRange = !st.blob && r.length > 0 && r.end(r.length - 1) <= 0.1 && t > 1;
    if (nonRange){
      st.wantT = t; st.wantPlay = st.wantPlay || !A.paused;
      viaBlob(t);
      return;
    }
    try { A.currentTime = t; } catch(e){}
    st.wantPlay = st.wantPlay || !A.paused;
    scheduleSeekVerify(t);
    syncMediaPos(true);
  }
  function fail(e){ if (e && e.name === 'NotAllowedError') return paint(); st.err = '재생할 수 없습니다'; paint(); }
  A.addEventListener('error', () => {
    if (!st.open || !A.src || st.ti < 0) return;
    diagLog('audio-err', {code: A.error ? A.error.code : 0, t: Math.floor(A.currentTime || 0)});
    recover(st.wantT || A.currentTime || 0);
  });
  A.addEventListener('loadedmetadata', () => {
    if (st.rate && A.playbackRate !== st.rate) A.playbackRate = st.rate;
    syncMediaPos(true);
    const t = st.wantT;
    if (!t){
      st.vqBusy = false;
      if (st.open && st.wantPlay && A.paused && !st.blobBusy) safePlay();
      return;
    }
    const seekableEnd = A.seekable.length ? A.seekable.end(A.seekable.length - 1) : -1;
    const nonRange = !st.blob && A.seekable.length > 0 && seekableEnd <= 0.1 && t > 1;
    if (nonRange){ viaBlob(t); return; }
    st.wantT = 0;
    try { A.currentTime = t; } catch(e){}
    st.vqBusy = false;
    if (!st.blob && seekableEnd < t) scheduleSeekVerify(t);
    if (st.open && st.wantPlay && A.paused && !st.blobBusy) safePlay();
  });
  ['canplay', 'loadeddata'].forEach(ev => A.addEventListener(ev, () => {
    if (st.rate && A.playbackRate !== st.rate) A.playbackRate = st.rate;
    if (st.open && st.wantPlay && A.paused && !A.ended && !st.err && !st.blobBusy) safePlay();
  }));
  A.addEventListener('playing', () => {
    clearTimers();
    st.retry = 0; st.err = '';
    if (st.rate && A.playbackRate !== st.rate) A.playbackRate = st.rate;
    paint(); paintQuick(); syncMediaPos(true); syncWakeLock();
  });
  ['stalled', 'waiting'].forEach(ev => A.addEventListener(ev, () => {
    if (!st.open || !st.wantPlay || A.paused || st.blobBusy || stallTimer) return;
    const stuckAt = A.currentTime, gen = loadGen;
    stallTimer = setTimeout(() => {
      stallTimer = null;
      if (gen !== loadGen || !st.open || !st.wantPlay || A.paused || A.ended || st.blobBusy) return;
      if (Math.abs(A.currentTime - stuckAt) < 0.2){
        diagLog(ev, {t: Math.floor(stuckAt)});
        recover(stuckAt);
      }
    }, 7000);
  }));
  window.addEventListener('online', () => {
    if (st.open && st.wantPlay && (A.paused || st.err)){
      st.retry = 0;
      recover(A.currentTime || st.wantT || 0);
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncWakeLock();
  });
  function act(k){
    const t = trk();
    if (k === 'close'){ pauseNow(); keep(true); loadGen++; st.open = false; st.list = false; st.vq = null; st.ti = -1; st.group = null; st.law = null; st.blobBusy = false; st.err = ''; followSeq++; clearSleep(); clearHighlight(); drawList(); sync(); return; }
    if (k === 'toggle'){ if (A.paused){ st.wantPlay = true; st.err = ''; safePlay(); } else pauseNow(); return; }
    if (k === 'here'){ groupLaws(st.group || st.law).includes(R.law) && goHere(true, R.law); return; }
    if (k === 'rate'){ const i = RATES.indexOf(st.rate || A.playbackRate); st.rate = RATES[(i + 1) % RATES.length]; A.playbackRate = st.rate; keep(); syncMediaPos(true); paint(); return; }
    if (k === 'list'){ st.list = !st.list; if (st.list) keep(); drawList(); return; }
    if (k === 'loop'){ st.loop = !st.loop; paint(); return; }
    if (k === 'follow'){
      const target = activeTarget();
      if (!isReadMatching(target)){
        st.follow = true;
        if (st.list){ st.list = false; drawList(); }
        goFollowRead(target, true);
        paint();
        syncWakeLock();
        return;
      }
      st.follow = !st.follow;
      if (st.follow) highlightCurrent(true);
      paint();
      syncWakeLock();
      return;
    }
    if (k === 'sleep'){ cycleSleep(); return; }
    if (k === 'back10'){ seek(A.currentTime - 10); paint(); return; }
    if (k === 'fwd10'){ seek(A.currentTime + 10); paint(); return; }
    if (!t) return;
    if (st.vq){
      if (k === 'next'){ vqStep(+1); return; }
      if (k === 'prev'){
        const it = st.vq.items[st.vq.idx];
        if (it && A.currentTime - it.t > 2.5) seek(it.t); else vqStep(-1);
        paint(); return;
      }
    }
    const x = A.currentTime, ms = t.marks;
    if (k === 'next'){ const n = ms.find(m => m.t > x + .05); n ? seek(n.t) : nextTrack(); paint(); }
    if (k === 'prev'){
      const b = ms.filter(m => m.t < x - 2).pop();
      if (b) seek(b.t);
      else if (st.ti > 0 && x < 3 && (st.cont || man().tracks[st.ti - 1].kind === t.kind)){
        const p = man().tracks[st.ti - 1];
        load(st.ti - 1, (p.marks[p.marks.length - 1] || {t: 0}).t, true);
      } else seek(0);
      paint();
    }
  }
  function nextTrack(){
    const m = man(), n = m && m.tracks[st.ti + 1];
    if (st.sleep.mode < 0){ pauseNow(); clearSleep(); paint(); return; }
    if (n && (st.cont || n.kind === m.tracks[st.ti].kind)) load(st.ti + 1, 0, true);
    else { pauseNow(); paint(); }
  }
  /* 끝까지 들은 편: 횟수 +1, 멈춘 자리는 처음으로 */
  A.addEventListener('ended', () => {
    clearTimers();
    if (st.vq){ vqStep(+1); return; }
    const t = trk();
    if (t){ const r = wrec(t); r.n = (r.n || 0) + 1; r.t = 0; r.d = Date.now(); lastSync = Date.now(); try { save(); } catch(e){} badges(); }
    nextTrack(); drawList();
  });
  /* 회독 화면의 조문 머리에 '듣기 N'(원문·Q&A 만. 해설·팟캐스트는 순번/요약이라 중복 방지) */
  const heard = law => { const m = (D.tts || {})[law], L = lrec(law), out = {}; if (!m) return out;
    m.tracks.forEach(t => { const n = (t.kind === 'narration' || t.kind === 'podcast') ? 0 : (L.tr[tkey(t)] || {}).n || 0; if (n) new Set(t.marks.map(k => k.no).filter(Boolean)).forEach(no => { out[no] = (out[no] || 0) + n; }); }); return out; };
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
    const box = document.getElementById('tts-list'), m = man(); if (!box) return;
    const show = !!(st.list && m);
    box.hidden = !show; document.body.classList.toggle('tts-list', show);
    const lb = document.querySelector('#tts-bar [data-t="list"]'); if (lb) lb.setAttribute('aria-pressed', show);
    if (!m) return;
    /* 맞춤 라디오 칩 줄: 오답·약점 / 기출 빈출 (원문 타임스탬프가 있을 때만 표시) */
    const weakQ = buildVirtualQueue(st.group || st.law, 'weak'), hotQ = buildVirtualQueue(st.group || st.law, 'hot');
    const radioRow = (weakQ.length || hotQ.length || m.tracks.some(t => t.kind === 'law'))
      ? `<div class="tts-radio-row" role="group" aria-label="맞춤 라디오">
          <button type="button" class="tts-rchip${st.vq && st.vq.mode === 'weak' ? ' on' : ''}" data-vq="weak"${weakQ.length ? '' : ' disabled'}>🎯 오답·약점 <small>${weakQ.length}</small></button>
          <button type="button" class="tts-rchip${st.vq && st.vq.mode === 'hot' ? ' on' : ''}" data-vq="hot"${hotQ.length ? '' : ' disabled'}>🔥 기출 빈출 <small>${hotQ.length}</small></button>
        </div>`
      : '';
    /* 세트(재무·여비·감사 등)는 규정별 필터 칩 줄을 함께 보여 준다 */
    let setRow = '';
    const lf = m.set ? st.listFilter : 'all';
    if (m.set){
      const allDone = m.tracks.filter(t => trec(t).n).length;
      const fchip = (val, label, done, tot) => `<button type="button" class="tts-fchip" data-tlf="${esc(val)}" aria-pressed="${lf === val ? 'true' : 'false'}">${esc(label)} <small>${done}/${tot}</small></button>`;
      setRow = `<div class="tts-set-row" role="group" aria-label="세트 규정 필터">${fchip('all', '전체', allDone, m.tracks.length)}${m.laws.map(l => {
        const sub = m.tracks.filter(t => t.law === l);
        return fchip(l, (m.set.short && m.set.short[l]) || l, sub.filter(t => trec(t).n).length, sub.length);
      }).join('')}</div>`;
    }
    /* 편마다 들은 횟수(✓N)나 듣다 만 자리(%)를 보여 준다. 묶음 이름 옆에는 한 번이라도 다 들은 편 수 */
    const tag = (t, i) => { const r = trec(t), x = i === st.ti ? Math.floor(A.currentTime) : (r.t || 0), pc = t.sec ? Math.min(99, Math.round(x / t.sec * 100)) : 0;
      return (r.n ? `<small class="tts-n" title="끝까지 들은 횟수">✓${r.n}</small>` : '') + (x > 5 && pc > 0 ? `<small class="tts-p" title="듣다 멈춘 자리">${pc}%</small>` : ''); };
    const g = (k, n) => {
      const ts = m.tracks.filter(t => t.kind === k && (lf === 'all' || t.law === lf));
      if (!ts.length) return '';
      return `<div class="tts-g"><span class="mute">${n}<small>${ts.filter(t => trec(t).n).length}/${ts.length}</small></span>${m.tracks.map((t, i) => (t.kind !== k || (lf !== 'all' && t.law !== lf)) ? '' : `<button class="tts-chip${trec(t).n ? ' done' : ''}" data-tti="${i}" aria-pressed="${!st.vq && i === st.ti}">${m.set && lf === 'all' ? `<em class="tts-law-tag">${esc(t.short)}</em>` : ''}${esc(t.title.replace(/^제\d+장 /, ''))}${tag(t, i)}</button>`).join('')}</div>`;
    };
    box.innerHTML = radioRow + setRow + g('law', '원문') + g('qa', 'Q&A') + g('podcast', '팟캐스트') + g('narration', '해설');   /* 트랙이 없는 묶음은 감춘다 */
  }
  let lastLabel = '';
  function paint(){
    const b = document.getElementById('tts-bar'); if (!b || !st.open) return;
    const t = trk(), m = man(), l = st.err || nowLabel(), p = b.querySelector('[data-t="toggle"]'), s = b.querySelector('#tts-seek');
    b.querySelector('#tts-now').textContent = l;
    const dur = (isFinite(A.duration) && A.duration > 0 ? A.duration : 0) || (t ? t.sec : 0);
    const extra = st.vq
      ? ` · ${st.vq.label} ${st.vq.idx + 1}/${st.vq.items.length}`
      : (t && trec(t).n ? ` · ✓${trec(t).n}` : '') + (t ? (ts => ` · ${ts.filter(x => trec(x).n).length}/${ts.length}편`)(m.tracks.filter(x => x.kind === t.kind)) : '');
    b.querySelector('#tts-time').textContent = `${clock(A.currentTime)} / ${clock(dur)}${extra}`;
    s.max = dur; if (document.activeElement !== s) s.value = A.currentTime;
    b.querySelector('[data-t="rate"]').textContent = `${st.rate || A.playbackRate}×`;
    b.querySelector('[data-t="loop"]').setAttribute('aria-pressed', st.loop ? 'true' : 'false');
    const followBtn = b.querySelector('[data-t="follow"]');
    const followOn = !!(st.follow && isReadMatching(activeTarget()));
    followBtn.setAttribute('aria-pressed', followOn ? 'true' : 'false');
    followBtn.title = followOn ? '읽는 조문 따라가기 켜짐 (누르면 해제)' : '회독 화면으로 이동해 따라가기';
    const slBtn = b.querySelector('[data-t="sleep"]'), slTxt = b.querySelector('#tts-sleep-t');
    slBtn.setAttribute('aria-pressed', st.sleep.mode !== 0 ? 'true' : 'false');
    if (slTxt) slTxt.textContent = st.sleep.mode ? sleepLabel() : '취침';
    p.innerHTML = A.paused ? I.play : I.pause; p.setAttribute('aria-label', A.paused ? '재생' : '일시정지'); p.title = p.getAttribute('aria-label');
    if ('mediaSession' in navigator && t){
      if (l !== lastLabel){
        lastLabel = l;
        const artist = m && m.set ? `${m.law} · ${st.law}` : st.law;
        try { navigator.mediaSession.metadata = new MediaMetadata({title: l, artist, album: t.title}); } catch(e){}
      }
      syncMediaPos(false);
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
      if (cnt) cnt.textContent = `${info.done}/${info.total}` + (info.podcasts ? ' 🎙' : '');
    });
  }
  function sync(){
    bar();
    const b = document.getElementById('tts-bar'), f = fab, fs = document.getElementById('fabs');
    if (fs && f.parentNode !== fs) fs.prepend(f);    /* #fabs 는 회독 화면에서 나중에 생기고 다시 그려진다 */
    const tab = typeof curTab === 'function' ? curTab() : '';
    b.hidden = !st.open; f.hidden = st.open || !(tab === 'read' && (D.tts || {})[R.law]);
    document.body.classList.toggle('tts-open', st.open); paint(); paintQuick(); highlightCurrent(false); syncWakeLock();
  }
  ['play', 'pause', 'ratechange', 'durationchange', 'seeked'].forEach(e => A.addEventListener(e, () => {
    if (e === 'play' && st.open) st.wantPlay = true;
    paint(); paintQuick(); highlightCurrent(false); syncMediaPos(true);
  }));
  A.addEventListener('pause', () => {
    clearTimers();
    if (!A.ended && !st.blobBusy && st.open) keep(true);
    syncWakeLock();
  });
  let tick = 0;
  A.addEventListener('timeupdate', () => {
    if (stallTimer){ clearTimeout(stallTimer); stallTimer = null; }
    if (st.vq && !st.vqBusy && !st.wantT && !A.paused){
      const it = st.vq.items[st.vq.idx];
      if (it && A.currentTime >= it.end - 0.18){
        if (st.loop) seek(it.t);
        else vqStep(+1);
        return;
      }
    } else if (st.loop && !st.wantT && !A.paused){
      const t = trk(), m = t && markAt(t, A.currentTime);
      const end = m ? markEnd(t, m) : 0;
      if (m && end > m.t + 0.5 && A.currentTime >= end - 0.18 && A.currentTime < end + 2){
        seek(m.t); return;
      }
    }
    paint(); highlightCurrent(false);
    if (++tick % 20 === 0) keep();
  });
  if ('mediaSession' in navigator){
    const ms = navigator.mediaSession, on = (k, f) => { try { ms.setActionHandler(k, f); } catch(e){} };
    on('play', () => { st.wantPlay = true; st.err = ''; safePlay(); });
    on('pause', () => pauseNow());
    on('previoustrack', () => act('prev')); on('nexttrack', () => act('next'));
    on('seekbackward', d => { seek(A.currentTime - ((d && d.seekOffset) || 10)); paint(); });
    on('seekforward', d => { seek(A.currentTime + ((d && d.seekOffset) || 10)); paint(); });
    on('seekto', d => seek(d.seekTime));
  }
  /* PWA 숏컷(?tts=국제인도법, ?tts=재무·여비·감사 등)으로 진입하면 플레이어를 바로 열어 둔다 */
  window.addEventListener('load', () => {
    try {
      const q = new URLSearchParams(location.search).get('tts');
      if (q && (man(q) || findSet(q))){
        openBar(q);
        if (history.replaceState){ const u = new URL(location.href); u.searchParams.delete('tts'); history.replaceState(null, '', u.pathname + u.search + u.hash); }
      }
    } catch(e){}
  });
  return {sync, A, st, openBar, act, badges, heard, summary, laws, paintQuick, buildVirtualQueue, startVirtualQueue, highlightCurrent, goFollowRead, activeTarget, SETS};
})();
{ const _s = showTab; showTab = function(id){ _s(id); try { TTS.sync(); } catch(e){ console.warn(e); } };
  const _c = syncChips; syncChips = function(){ _c(); try { TTS.sync(); } catch(e){ console.warn(e); } };
  const _d = drawRead; drawRead = function(){ const r = _d.apply(this, arguments); try { TTS.badges(); TTS.highlightCurrent(false); } catch(e){ console.warn(e); } return r; }; }
