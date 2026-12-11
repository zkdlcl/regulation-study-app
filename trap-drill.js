/* ═════ ⚡ 함정 훈련 — 시험장 독해·판별 루틴을 손에 익히는 4지선다 (2026-11 함정훈련 줄) ═════
   사용자 실수 패턴: ① 익숙한 낱말만 보고 끝까지 안 읽음 ② 발문 '옳은/옳지 않은'을 반대로 읽음
   ③ 주어·어미('하여야 한다'↔'할 수 있다')·단서 변형에 낚임 ④ 비슷한 개념 착각.
   문장 은행 D.drill(drill_bank.py): 기출 선지 중 원문과 같은 문장(O)과 원문 낱말을 바꿔 낸 문장(X, 함정 orig→alt) + Claude 출제(kb/drill_extra.json).
   한 문항 = 같은 규정에서 O 3 + X 1(옳지 않은 것) 또는 O 1 + X 3(옳은 것). 같은 조문의 O·X 는 한 문항에 같이 넣지 않는다(답이 드러남).
   루틴을 강제한다: ① 발문 끝 O/X 를 먼저 고르기 전에는 보기가 잠김 ② 네 보기 모두 ◯/✕ 표시 ③ 답이 하나로 남아야 확신도(확실·애매·찍음)로 제출.
   틀리거나 찍은 문장은 쌍둥이 문항(같은 문장 + 새 보기·발문)으로 회차 끝에 다시 나와, 회차는 모두 맞혀야 끝난다.
   기록 S.trap = {p: 고른 설정, st: {문장 id: {c, w, t}}, kd: {갈래: {c, w}}, mis: {실수 태그: 횟수}, log: [{t, ok, f}]} */
(() => {
  const BANK = D.drill || []; if (!BANK.length) return;
  const NOTE = D.wrongNote || [];
  /* 채팅 오답 큐(kb/study/오답.jsonl)와 연결: 아직 졸업 안 한 오답의 조문 → 그 조문 문장을 먼저·자주 낸다.
     앱에서 틀린 문장(S.trap.st)은 학습 기록 백업 뒤 Claude 세션이 `kbq.py wrong app` 으로 읽어 채팅 출제에 쓴다. */
  const WART = new Set(NOTE.filter(n => n.due !== '졸업').map(n => n.art));
  const isWrong = r => WART.has(r.a) || (T_st(r.id) && T_st(r.id).w > T_st(r.id).c);
  function T_st(id){ return (S.trap && S.trap.st || {})[id]; }
  /* 탭: 기출·오답 다음 자리 */
  const sec = document.createElement('section'); sec.className = 'pane'; sec.id = 'p-trap';
  (document.getElementById('p-exam') || document.querySelector('.pane:last-of-type')).after(sec);
  TABS.splice(TABS.findIndex(t => t[0] === 'exam') + 1, 0, ['trap', '⚡ 함정 훈련']);
  const tb = document.createElement('button'); tb.className = 'tab'; tb.setAttribute('role', 'tab'); tb.dataset.id = 'trap'; tb.textContent = '⚡ 함정 훈련';
  const ex = document.querySelector('#tabs [data-id="exam"]'); ex ? ex.after(tb) : document.getElementById('tabs').append(tb);
  const P = sec;

  const ROUTINE = '체크 루틴: ① 발문 끝 O/X 표시 → ② 선지 맨 앞 주어·맨 끝 어미 밑줄 → ③ 4개 선지 모두 O/X 소거 후 확정';
  const KINDS = ['주체·낱말', '어미', '단서', '숫자'];
  const TIP = {
    '주체·낱말': '선지 맨 앞 주어(기관·직책·대상)에 밑줄. 의결·심의·승인·보고는 주체와 짝으로 외운다. 익숙한 낱말이 보여도 그 자리에 원래 그 낱말이 있었는지 확인.',
    '어미': '문장 끝 어미를 +/− 부호로 적는다. 원문 \'할 수 있다\'(재량)↔\'하여야 한다\'(의무), \'않는다\'↔\'한다\'. 부정 어미 뒤집기가 가장 흔하다.',
    '단서': '\'만·한하여·모두·제외·관계없이\'에 동그라미. 한정어는 원문에 원래 있는 경우도 많다 — 한정어가 있다는 것만으로 X 로 판정하지 않는다.',
    '숫자': '숫자 앞뒤 한정어(이상·이내·해당 계급에)와 단위(연간·월·임신기간 중)까지 대조. 원칙 숫자만 맞고 연장·예외가 빠져도 X.',
    'O': '원문 그대로인 문장을 의심했다. 함정 신호(한정어·부정어)가 보여도 원문 기억과 맞으면 O. 4개 모두 대조한 뒤 확정.',
  };
  const MIS = ['발문 반대', '끝까지 안 읽음', '주어·대상', '어미', '단서·한정어', '숫자', '개념 몰랐음'];
  const T = S.trap = Object.assign({p: {law: '', kind: '', sec: 60}, st: {}, kd: {}, mis: {}, log: []}, S.trap || {});
  ['st', 'kd', 'mis'].forEach(k => { T[k] = T[k] || {}; }); T.log = T.log || []; T.p = Object.assign({law: '', kind: '', sec: 60}, T.p || {});

  const lawOf = r => r.a.split(':')[0];
  const grp = r => { const [l, n] = r.a.split(':'); const m = /^(제\d+장)/.exec(n); return l + ':' + (m ? m[1] : n); };
  const LAWS = Object.entries(BANK.reduce((m, r) => (m[lawOf(r)] = (m[lawOf(r)] || 0) + 1, m), {})).sort((p, q) => q[1] - p[1]).map(x => x[0]);
  const rnd = n => Math.floor(Math.random() * n);
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--){ const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  /* 약한 것 먼저: 틀린 횟수가 맞힌 횟수보다 많을수록, 처음 보는 문장, 정답률 낮은 갈래 */
  const kdRate = k => { const x = T.kd[k]; return x && x.c + x.w >= 3 ? x.w / (x.c + x.w) : 0.3; };
  const weight = r => { const s = T.st[r.id]; return 1 + (s ? Math.max(0, s.w - s.c) * 4 : 1.5) + (r.o ? kdRate('O') : kdRate(r.k)) * 3 + (WART.has(r.a) ? 3 : 0) + (r.rev ? 3 : 0); };
  function pickW(list){ let tot = 0; const w = list.map(r => (tot += weight(r))); const x = Math.random() * tot; return list[w.findIndex(v => v >= x)] || list[0]; }

  function compose(target, stemX){
    const law = lawOf(target), need = stemX ? 1 : 0;   /* 동반 보기: 옳지 않은 것 → O 3개, 옳은 것 → X 3개 */
    const pool = BANK.filter(r => r.o === need && r.id !== target.id);
    const ok = (r, chosen) => chosen.every(c => !(c.a === r.a && !(c.o && r.o)) && c.s !== r.s);
    const chosen = [target], take = (list, cap = 4) => { list.map(r => [r, weight(r) * Math.random()]).sort((p, q) => q[1] - p[1]).forEach(([r]) => { if (chosen.length < cap && ok(r, chosen)) chosen.push(r); }); };
    const kindOk = r => !T.p.kind || stemX || r.k === T.p.kind;
    take(pool.filter(r => lawOf(r) === law && grp(r) === grp(target) && kindOk(r)), 1 + 1 + rnd(2));   /* 같은 장·조에서 1~2개 */
    take(pool.filter(r => lawOf(r) === law && kindOk(r)));
    take(pool.filter(r => lawOf(r) === law));
    if (chosen.length < 4) return null;
    const opts = shuffle(chosen.slice());
    return {law, stemX, opts, ans: opts.indexOf(target), marks: [null, null, null, null], stem: null, stemMiss: 0, done: false};
  }
  function makeQ(target){
    for (let k = 0; k < 30; k++){
      let law = T.p.law, stemX = Math.random() < 0.5, t = target;
      if (t) stemX = !t.o;
      else {
        let cand = BANK.filter(r => (!law || (law === '@wrong' ? isWrong(r) : law === '@rev' ? !!r.rev : lawOf(r) === law)) && r.o === (stemX ? 0 : 1) && (!T.p.kind || !stemX || r.k === T.p.kind));
        if (!stemX && T.p.kind) cand = cand.filter(r => BANK.some(x => x.o === 0 && x.k === T.p.kind && lawOf(x) === lawOf(r)));
        if (!cand.length) continue;
        t = pickW(cand);
      }
      const q = compose(t, stemX); if (q) return q;
      if (target){ const q2 = compose(t, stemX); if (q2) return q2; }
    }
    return null;
  }

  let X = null;   /* 회차: {qs, i, first: 첫 시도 맞힌 수, n: 처음 문항 수, t0, twins} */
  function start(){
    const qs = []; const used = new Set();
    for (let k = 0; qs.length < 5 && k < 40; k++){ const q = makeQ(); if (q && !used.has(q.opts[q.ans].id)){ used.add(q.opts[q.ans].id); qs.push(q); } }
    if (!qs.length){ toast('이 범위에는 문항을 만들 문장이 부족합니다.'); return; }
    X = {qs, i: 0, first: 0, n: qs.length, t0: Date.now(), twins: 0, wrongIds: []};
    draw();
  }
  const cur = () => X && X.qs[X.i];
  const derived = q => { const want = q.stemX ? 'x' : 'o', hit = q.marks.map((m, i) => m === want ? i : -1).filter(i => i >= 0); return q.marks.every(Boolean) && hit.length === 1 ? hit[0] : -1; };
  const truth = r => r.o ? 'o' : 'x';
  const ref = r => { const [l, n] = r.a.split(':'); return `${l} ${/^\d/.test(n) ? nl(n) : n}`; };
  /* 해설의 '규정 제N조'·별표·인도법 절: 회독과 같은 참조 링크(.xr → 패널). 키를 못 찾으면 평문 */
  function refSpec(r){
    const [l, n] = String(r.a || '').split(':');
    if (!l || n == null || n === '') return '';
    const law = (typeof LAW_ALIAS !== 'undefined' && LAW_ALIAS.get(l.replace(/\s+/g, ''))) || l;
    const art = law + ':' + n;
    if (typeof XA !== 'undefined' && XA.has(art)) return 'a|' + art;
    const bm = /^(별표|인사서식)(\d+(?:의\d+)?)$/.exec(n);
    if (bm && typeof XB !== 'undefined'){
      const bk = law + ':' + (bm[1] === '인사서식' ? '서' : '') + bm[2];
      if (XB.has(bk)) return 'b|' + bk;
    }
    return '';
  }
  function refHtml(r){
    const label = ref(r), spec = refSpec(r);
    if (!spec) return esc(label);
    return `<span class="xr" data-x="${esc(spec)}" title="누르면 팝업으로 열기">${esc(label)}</span>`;
  }
  /* '운영규정 제N조'는 회독 링크 규칙(lawFromPre)이 직원·보수·감사 운영규정만 가른다.
     해설에 짧은 이름만 있으면 여기서 운영규정으로 고정하고, 나머지는 linkifyNodes 에 맡긴다. */
  function linkOpName(el){
    if (typeof XRE2 === 'undefined' || typeof XA === 'undefined') return;
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [];
    while (w.nextNode()){ const n = w.currentNode; if (n.parentElement && !n.parentElement.closest('.xr, .b')) nodes.push(n); }
    nodes.forEach(n => {
      const t = n.nodeValue, re = /(?:^|[^가-힣])운영규정\s+/g;
      let hit, last = 0, out = null;
      while ((hit = re.exec(t))){
        const pre = t.slice(Math.max(0, hit.index - 8), hit.index + hit[0].length);
        if (/(?:직원|보수|감사)\s*운영규정\s+$/.test(pre)) continue;
        const at = hit.index + hit[0].length;
        XRE2.lastIndex = at;
        const m = XRE2.exec(t);
        if (!m || m.index !== at || !m[4]) continue;
        const key = '운영규정:' + m[4] + (m[5] ? '의' + m[5] : '');
        if (!XA.has(key)) continue;
        if (!out) out = document.createDocumentFragment();
        out.appendChild(document.createTextNode(t.slice(last, m.index)));
        const sp = document.createElement('span');
        sp.className = 'xr'; sp.dataset.x = 'a|' + key; sp.title = '누르면 팝업으로 열기'; sp.textContent = m[0];
        const tail = m[0].replace(/^제\s*\d+\s*조(?:\s*의\s*\d+)?\s*/, '');
        if (tail) sp.dataset.sub = tail;
        out.appendChild(sp); last = m.index + m[0].length; re.lastIndex = last;
      }
      if (out){ out.appendChild(document.createTextNode(t.slice(last))); n.parentNode.replaceChild(out, n); }
    });
  }
  function linkTrapEx(){
    const roots = [...P.querySelectorAll('.td-fb, .td-wl li')];
    roots.forEach(linkOpName);
    if (typeof linkifyNodes === 'function' && roots.length) linkifyNodes(roots, el => el.dataset.law || '');
  }
  const hl = (s, w) => { const e = esc(s); if (!w) return e; const ew = esc(w), i = e.indexOf(ew); return i < 0 ? e : e.slice(0, i) + `<mark>${ew}</mark>` + e.slice(i + ew.length); };

  function submit(conf){
    const q = cur(), pick = derived(q); if (pick < 0) return;
    q.done = true; q.conf = conf; q.pick = pick; q.ok = pick === q.ans;
    const firstTry = !q.twin;
    if (q.ok && firstTry) X.first++;
    q.opts.forEach((r, i) => {   /* 문장마다 내 ◯/✕ 판정이 맞았는지 기록 */
      const good = q.marks[i] === truth(r), s = T.st[r.id] = T.st[r.id] || {c: 0, w: 0};
      good ? s.c++ : s.w++; s.t = Date.now();
      const kd = r.o ? 'O' : r.k, k = T.kd[kd] = T.kd[kd] || {c: 0, w: 0}; good ? k.c++ : k.w++;
    });
    T.log.push({t: Date.now(), ok: q.ok ? 1 : 0, f: firstTry ? 1 : 0, c: conf}); if (T.log.length > 400) T.log = T.log.slice(-400);
    if (q.stemMiss){ T.mis['발문 반대'] = (T.mis['발문 반대'] || 0) + 1; }
    /* 쌍둥이: 판정을 틀린 문장(찍음이면 정답 문장도)을 새 보기·발문으로 회차 끝에 다시 */
    const again = q.opts.filter((r, i) => q.marks[i] !== truth(r));
    if (conf === '찍음' && !again.includes(q.opts[q.ans])) again.push(q.opts[q.ans]);
    if (!q.ok || conf === '찍음') again.slice(0, 2).forEach(r => { const t = makeQ(r); if (t){ t.twin = 1; X.qs.push(t); X.twins++; } X.wrongIds.push(r.id); });
    save(); draw();
  }

  const fmtT = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  let tick = null;
  function timer(){
    clearInterval(tick); const el = document.getElementById('td-time'); if (!el || !X || !T.p.sec) return;
    const lim = T.p.sec * X.n;
    const f = () => { const e = document.getElementById('td-time'); if (!e){ clearInterval(tick); return; } const left = lim - Math.round((Date.now() - X.t0) / 1000); e.textContent = (left < 0 ? '+' : '') + fmtT(Math.abs(left)); e.classList.toggle('over', left < 0); };
    f(); tick = setInterval(f, 1000);
  }

  function drawQ(){
    const q = cur(), law = q.law, open = q.stem === (q.stemX ? 'x' : 'o');
    const tail = q.stemX ? '옳지 않은 것은?' : '옳은 것은?', pick = derived(q);
    const cset = [...new Set(q.opts.map(r => r.c || ''))], oneCtx = cset.length === 1 ? cset[0] : '';   /* 보기마다 원래 문제의 주제(어느 기관·어느 조 얘기인지) */
    const markBtn = (i, v, l) => `<button type="button" class="td-m td-${v}" data-tdm="${i}:${v}" aria-pressed="${q.marks[i] === v}" ${open && !q.done ? '' : 'disabled'} aria-label="${i + 1}번 ${v === 'o' ? '옳음' : '틀림'}">${l}</button>`;
    const optRow = (r, i) => {
      let fb = '';
      if (q.done){
        const good = q.marks[i] === truth(r);
        fb = `<div class="td-fb ${good ? 'good' : 'bad'}" data-law="${esc(lawOf(r))}"><b>${r.o ? '◯ 원문 그대로' : '✕ 원문 낱말 바꿈'}</b> · 내 표시 ${q.marks[i] === 'o' ? '◯' : '✕'} ${good ? '맞음' : '<b>틀림</b>'} <span class="mute">· ${refHtml(r)}${r.y === 'Claude' ? ' · Claude 출제' : r.y ? ' · ' + esc(r.y) + ' 기출' : ''}</span>`
          + (r.o ? '' : `<div class="td-orig">원문: ${hl(r.q, r.t[0])}</div><div class="td-chg"><span class="td-k">${esc(r.k)}</span> '${esc(r.t[0] || '—')}' → '${esc(r.t[1])}'${r.w ? ` · ${esc(r.w)}` : ''}</div>`)
          + (!good ? `<div class="td-tip">💡 ${esc(TIP[r.o ? 'O' : r.k] || '')}</div>` : '') + '</div>';
      }
      return `<li class="td-opt${q.done && i === q.ans ? ' ans' : ''}${q.done && i === q.pick && !q.ok ? ' miss' : ''}"><div class="td-row"><span class="td-n">${'①②③④'[i]}</span><div class="td-s">${!oneCtx && r.c ? `<span class="td-ctx">${esc(r.c)}</span>` : ''}${esc(r.s)}</div><div class="td-ms">${markBtn(i, 'o', '◯')}${markBtn(i, 'x', '✕')}</div></div>${fb}</li>`;
    };
    const left = X.qs.length - X.i - 1;
    let foot = '';
    if (!q.done){
      const all = q.marks.every(Boolean);
      foot = `<div class="td-foot">${all && pick < 0 ? `<p class="td-warn">발문(${q.stemX ? '옳지 않은 것 → ✕ 하나' : '옳은 것 → ◯ 하나'}) 기준으로 답이 하나만 남도록 표시를 고치세요.</p>` : ''}
        <div class="td-conf"><span class="mute small">${pick >= 0 ? `답 ${'①②③④'[pick]} · 확신도로 제출` : '네 보기를 모두 표시하면 제출'}</span>${['확실', '애매', '찍음'].map(c => `<button type="button" data-tdc="${c}" ${pick >= 0 ? '' : 'disabled'}>${c}</button>`).join('')}</div></div>`;
    } else {
      const wrongMarks = q.opts.filter((r, i) => q.marks[i] !== truth(r)).length;
      foot = `<div class="td-res ${q.ok ? 'good' : 'bad'}"><b>${q.ok ? '정답' : '오답'}</b> — 정답 ${'①②③④'[q.ans]}${q.ok && wrongMarks ? ` · 답은 맞았지만 소거 표시 ${wrongMarks}개가 틀림` : ''}${q.conf === '찍음' && q.ok ? ' · 찍어서 맞힘 → 쌍둥이로 다시' : ''}${q.stemMiss ? ' · <b>발문을 반대로 표시했음</b>' : ''}</div>
        ${!q.ok || q.conf !== '확실' || wrongMarks ? `<div class="td-misb"><span class="mute small">왜 흔들렸나 (여러 개)</span><div class="cs">${MIS.filter(m => m !== '발문 반대').map(m => `<button type="button" data-tdmis="${esc(m)}" aria-pressed="${!!(q.mis || []).includes(m)}">${esc(m)}</button>`).join('')}</div></div>` : ''}
        <div class="td-next"><button type="button" class="b-red" data-tdnext>${left > 0 ? `다음 (${left}문항 남음${X.twins ? ` · 쌍둥이 포함` : ''})` : '결과 보기'}</button></div>`;
    }
    P.innerHTML = `<div class="td-top"><span class="td-prog">${X.i + 1} / ${X.qs.length}${q.twin ? ' · <b>쌍둥이</b>' : ''}</span>${T.p.sec ? `<span class="td-time" id="td-time"></span>` : ''}<button type="button" class="td-quit" data-tdquit aria-label="그만하기">✕</button></div>
      <p class="td-routine">${ROUTINE}</p>
      <div class="card td-q"><p class="td-stem">${esc(law)}에 관한 사항이다. <span class="td-tail">${tail}</span></p>${oneCtx ? `<p class="td-ctx">주제: ${esc(oneCtx)}</p>` : ''}
        <div class="td-step"><span class="mute small">① 발문 끝은?</span><div class="cs">${[['o', '◯ 옳은 것 찾기'], ['x', '✕ 옳지 않은 것 찾기']].map(([v, l]) => `<button type="button" data-tdstem="${v}" aria-pressed="${q.stem === v}" ${q.done ? 'disabled' : ''}>${l}</button>`).join('')}</div></div>
        <ol class="td-opts${open ? '' : ' locked'}">${q.opts.map(optRow).join('')}</ol>${foot}</div>`;
    if (q.done) linkTrapEx();
    timer();
  }

  function drawEnd(){
    clearInterval(tick);
    const secs = Math.round((Date.now() - X.t0) / 1000), lim = T.p.sec * X.n;
    const wrong = [...new Set(X.wrongIds)].map(id => BANK.find(r => r.id === id)).filter(Boolean);
    const mis = X.qs.flatMap(q => q.mis || []).concat(X.qs.filter(q => q.stemMiss).map(() => '발문 반대'));
    const misC = mis.reduce((m, x) => (m[x] = (m[x] || 0) + 1, m), {});
    P.innerHTML = `<h2>⚡ 회차 끝 — 첫 시도 ${X.first} / ${X.n}${X.twins ? ` · 쌍둥이 ${X.twins}문항까지 모두 맞힘` : ' · 만점'}</h2>
      <div class="card"><p>걸린 시간 ${fmtT(secs)}${lim ? ` (목표 ${fmtT(lim)}${secs > lim ? ', <b>넘음</b>' : ''})` : ''}</p>
      ${Object.keys(misC).length ? `<p>흔들린 이유: ${Object.entries(misC).map(([k, v]) => `<b>${esc(k)}</b> ${v}`).join(' · ')}</p>` : ''}
      ${wrong.length ? `<p class="mute small">다시 볼 문장 (다음 회차에 먼저 나옵니다)</p><ul class="td-wl">${wrong.map(r => `<li data-law="${esc(lawOf(r))}">${r.o ? '◯' : '✕'} ${esc(r.s)}<br><span class="mute small">${refHtml(r)}${r.o ? '' : ` · '${esc(r.t[0] || '—')}' → '${esc(r.t[1])}'`}</span></li>`).join('')}</ul>` : ''}
      <div class="td-next"><button type="button" class="b-red" data-tdgo>다음 5문제</button> <button type="button" data-tdcopy>결과 복사 (Claude에게)</button> <button type="button" data-tdhome>처음으로</button></div></div>`;
    X.summary = [`[함정 훈련 결과] 첫 시도 ${X.first}/${X.n}, 쌍둥이 ${X.twins}문항, ${fmtT(secs)}${lim ? `(목표 ${fmtT(lim)})` : ''}`,
      Object.keys(misC).length ? '흔들린 이유: ' + Object.entries(misC).map(([k, v]) => `${k} ${v}`).join(', ') : '',
      ...wrong.map(r => `- ${r.o ? 'O' : 'X'} ${r.s} (${ref(r)}${r.o ? '' : `, 원문 '${r.t[0]}' → '${r.t[1]}'`})`),
      '위 문장들의 함정 패턴으로 쌍둥이 문제를 내 주고, 왜 낚였는지 짚어 줘. 근거는 원문만.'].filter(Boolean).join('\n');
    linkTrapEx();
  }

  function drawHome(){
    clearInterval(tick);
    const last = T.log.slice(-50), rate = last.length ? Math.round(last.filter(x => x.ok).length * 100 / last.length) : null;
    const today = T.log.filter(x => dayKey(x.t) === todayKey()).length;
    const kd = ['O'].concat(KINDS).map(k => { const x = T.kd[k]; return x && x.c + x.w ? {k, n: x.c + x.w, r: Math.round(x.c * 100 / (x.c + x.w))} : null; }).filter(Boolean);
    const weak = Object.values(T.st).filter(s => s.w > s.c).length;
    const misTop = Object.entries(T.mis).sort((p, q) => q[1] - p[1]).slice(0, 4);
    const due = NOTE.filter(n => !n.due || n.due <= todayKey());
    const chip = (attr, v, l, on) => `<button type="button" ${attr}="${esc(v)}" aria-pressed="${!!on}">${l}</button>`;
    const nLaw = l => BANK.filter(r => !l || (l === '@wrong' ? isWrong(r) : l === '@rev' ? !!r.rev : lawOf(r) === l)).length, nW = nLaw('@wrong'), nR = nLaw('@rev');
    P.innerHTML = `<h2>⚡ 함정 훈련</h2>
      <p class="mute small">기출 선지(원문 그대로 ◯ / 원문 낱말을 바꾼 ✕)를 섞어 <b>옳은 것·옳지 않은 것</b> 4지선다를 새로 만듭니다. 발문 끝을 먼저 고르고, 네 보기를 모두 ◯/✕ 로 표시해야 제출됩니다. 틀린 문장은 쌍둥이로 다시 나와 만점이 될 때까지 이어집니다.</p>
      <div class="cs-box">
        <div class="cs-row"><span class="cs-lab">범위</span><div class="cs">${nR ? chip('data-tdlaw', '@rev', `🔥 2027 개정 집중 ${nR}`, T.p.law === '@rev') : ''}${nW ? chip('data-tdlaw', '@wrong', `📥 오답 조문 먼저 ${nW}`, T.p.law === '@wrong') : ''}${chip('data-tdlaw', '', `전체 ${nLaw('')}`, !T.p.law)}${LAWS.map(l => chip('data-tdlaw', l, `${esc(l)} ${nLaw(l)}`, T.p.law === l)).join('')}</div></div>
        <div class="cs-row"><span class="cs-lab">함정</span><div class="cs">${chip('data-tdkind', '', '섞기', !T.p.kind)}${KINDS.map(k => chip('data-tdkind', k, esc(k), T.p.kind === k)).join('')}</div></div>
        <div class="cs-row"><span class="cs-lab">시간</span><div class="cs">${[[0, '끔'], [40, '문항당 40초'], [60, '60초'], [90, '90초']].map(([v, l]) => chip('data-tdsec', v, l, T.p.sec === v)).join('')}</div></div>
      </div>
      <div class="td-next"><button type="button" class="b-red" data-tdgo>▶ 5문제 시작</button></div>
      <div class="card td-stat">
        <p><b>기록</b> · 오늘 ${today}문항${rate !== null ? ` · 최근 ${last.length}문항 정답률 ${rate}%` : ''} · 다시 나올 문장 ${weak}개</p>
        ${kd.length ? `<p class="small">갈래별 판정 정확도: ${kd.map(x => `<span class="td-k">${x.k === 'O' ? '원문 그대로(◯)' : esc(x.k)}</span> ${x.r}% <span class="mute">(${x.n})</span>`).join(' ')}</p>` : '<p class="mute small">문제를 풀면 함정 갈래별(주체·어미·단서·숫자, 원문 그대로를 의심) 정확도가 쌓이고, 약한 갈래부터 나옵니다.</p>'}
        ${misTop.length ? `<p class="small">자주 흔들린 이유: ${misTop.map(([k, v]) => `<b>${esc(k)}</b> ${v}`).join(' · ')}</p>` : ''}
      </div>
      ${NOTE.length ? `<details class="card td-note"><summary>📋 Claude 채팅 오답 노트 ${NOTE.length}개${due.length ? ` · 오늘 차례 ${due.length}` : ''}</summary>
        <p class="mute small">Claude 대화에서 틀린 것(kb/study/오답.jsonl, 게시 때 갱신). 이 조문들의 문장은 함정 훈련에서 더 자주 나오고, 📥 범위로 모아 풀 수 있습니다. 여기서 틀린 문장은 학습 기록 백업 뒤 Claude 가 이어서 냅니다.</p>
        <ul>${NOTE.slice().sort((p, q) => (p.due || '').localeCompare(q.due || '')).map(n => `<li><span class="mute small">${esc(n.art)}${BANK.some(r => r.a === n.art) ? ` · 문장 ${BANK.filter(r => r.a === n.art).length}` : ''} · 상자 ${n.box}${n.due ? ' · ' + esc(n.due) : ''}</span><br>${esc(n.stmt)}<br><span class="small">정답 <b>${esc(n.ans)}</b> · 함정 ${esc(n.trap)}</span></li>`).join('')}</ul></details>` : ''}`;
  }

  function draw(){ if (!X) return drawHome(); if (X.i >= X.qs.length) return drawEnd(); drawQ(); }
  renderers.trap = draw;

  P.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !P.contains(b) || b.disabled) return;
    const q = cur(), d = b.dataset;
    if (d.tdlaw !== undefined){ T.p.law = d.tdlaw; }
    else if (d.tdkind !== undefined){ T.p.kind = d.tdkind; }
    else if (d.tdsec !== undefined){ T.p.sec = +d.tdsec; }
    else if (d.tdgo !== undefined){ save(); return start(); }
    else if (d.tdhome !== undefined || d.tdquit !== undefined){ X = null; }
    else if (d.tdcopy !== undefined){ if (X && X.summary) copyText(X.summary, '복사했습니다. Claude 대화에 붙여 넣으세요.'); return; }
    else if (d.tdstem && q && !q.done){
      const want = q.stemX ? 'x' : 'o';
      if (d.tdstem !== want){ q.stemMiss++; toast('발문 끝을 다시 읽으세요: ' + (q.stemX ? '옳지 않은 것' : '옳은 것')); }
      q.stem = d.tdstem;
    }
    else if (d.tdm && q && !q.done){ const [i, v] = d.tdm.split(':'); q.marks[+i] = q.marks[+i] === v ? null : v; }
    else if (d.tdc && q && !q.done){ return submit(d.tdc); }
    else if (d.tdmis && q && q.done){
      q.mis = q.mis || []; const m = d.tdmis, on = q.mis.includes(m);
      q.mis = on ? q.mis.filter(x => x !== m) : q.mis.concat(m); T.mis[m] = Math.max(0, (T.mis[m] || 0) + (on ? -1 : 1));
    }
    else if (d.tdnext !== undefined && X){ X.i++; window.scrollTo(0, 0); }
    else return;
    e.stopPropagation(); save(); draw();
  });
  function showSolved(q){
    q.done = true; q.conf = '확실'; q.pick = q.ans; q.ok = true; q.stem = q.stemX ? 'x' : 'o';
    q.marks = q.opts.map(r => r.o ? 'o' : 'x');
    X = {qs: [q], i: 0, first: 1, n: 1, t0: Date.now(), twins: 0, wrongIds: []};
    draw();
  }
  window.TD = {BANK, makeQ, compose, get X(){ return X; }, start, submit, showSolved, refSpec};
})();

/* ═════ 함정 훈련 끝 (trap-drill.js) ═════ */
