/* ═════ 약점 탭: 내가 틀린 문항을 출처(스터디·실제 기출)와 과목으로 모아 본다 ═════
   - 문항 두 갈래
     ① 스터디 종이 답(kb/study/약점DB.json → D.weak): 5·6주차처럼 '스터디 때 쓴 내 답'이 정리된 주차. 함정·약점 묶음까지 있다
     ② 앱 풀이(S.ex, 읽기만): 🗂 기출·오답 탭에서 푼 결과. 한 번이라도 틀리면 오답. ①과 같은 문항은 ①을 쓴다
   - 출처 칩: 📕 스터디(내 스터디 st1~6·선배 스터디 sen·사례형 case) / 🏛 실제 기출(2026 시험·2018~2025 기출 past)
     실제 기출은 아끼는 문제라 카드에서 정답·정답 보기를 가려 두고 '정답 보기'를 눌러야 보인다
   - 과목 칩: 주차는 스터디마다 달라 엉키므로 규정(과목)으로 나눈다
   - 묶음·방식 칩 → 아래 목록 좁히기(다시 누르면 풀림). 조문·함정 칩 → 참조 패널(태블릿 오른쪽·폰 아래)에 원문, 함정 원래 낱말 줄 강조
   - 학습 기록은 읽기만 한다(쓰지 않음) */
(() => {
  const W = D.weak || {items: [], weeks: []};
  const st = {src: 'all', subj: 'all', cl: null, pt: null, all: false, rev: new Set()};
  const scored = it => it.ok !== null && it.ok !== undefined;
  const rate = (a, b) => b ? Math.round(100 * a / b) : 0;
  const key = it => it.subj + '|' + it.clName;
  const enc = v => esc(JSON.stringify(v));
  const isReal = id => /^2026-|^past-/.test(id);
  const strip = h => String(h || '').replace(/<[^>]+>/g, ' ');

  /* ── 조문 키: 'law:no' → 화면 표기·참조 패널 키 ── */
  const artLabel = (law, no) => /^\d+(의\d+)?$/.test(no) ? '제' + no.replace('의', '조의') + (no.includes('의') ? '' : '조') : no;
  const pkOf = k => (typeof kbPeekKey === 'function') ? kbPeekKey(k) : 'a|' + k;
  /* 종이 답 문항: '제3조' → 국제적십자규약:3, 국제인도법 절은 그대로 */
  const paperKey = (law, art) => { const m = String(art).match(/^제(\d+)조(?:의(\d+))?$/); return law + ':' + (m ? m[1] + (m[2] ? '의' + m[2] : '') : art); };
  const PAPER_ART = Object.fromEntries((W.items || []).map(i => [i.id, i.artKey]));
  const ST_LAW = {st2: '운영규정', st3: '운영규정', st4: '보수운영규정', case: '운영규정'};
  /* 앱 문항의 근거 조문: 기출 근거 DB → 종이 답 DB → 해설의 '제N조'(과목은 묶음으로) */
  function artKeyOf(e){
    const kb = (typeof KB !== 'undefined' && KB.items[e.id]) || null;
    if (kb && kb.a && kb.a.length) return kb.a[0];
    if (PAPER_ART[e.id]) return PAPER_ART[e.id];
    const law = lawOf(e), m = strip(e.ex).match(/제(\d+)조(?:의(\d+))?/);
    return law && m ? law + ':' + m[1] + (m[2] ? '의' + m[2] : '') : null;
  }
  function lawOf(e){
    if (e.grp === 'st1' || e.grp === 'st10') return /정관/.test(strip(e.ex) + e.q) ? '정관' : '조직법';
    if (e.grp === 'st11') return /보수운영규정|직원\s*보수/.test(strip(e.ex) + e.q) ? '보수운영규정' : '운영규정';
    if (ST_LAW[e.grp]) return ST_LAW[e.grp];
    if (e.area && (typeof LAW_LIST === 'undefined' || LAW_LIST.includes(e.area) || /규정|법|정관|규약/.test(e.area))) return e.area;
    return '';
  }
  function srcLabel(e){
    if (/^st\d/.test(e.grp)) return `${e.grp.slice(2)}주 스터디 · ${e.area}-${e.no}`;
    if (e.grp === 'case') return '사례형 ' + e.no;
    if (e.grp === '2026') return `2026 시험 ${e.no}번`;
    if (typeof QNAME !== 'undefined' && QNAME[e.grp]) return `${QNAME[e.grp].replace('년 ', ' ')} ${e.no}번`;
    return e.grp + ' ' + e.no;
  }

  /* ── ① 종이 답 문항 ── */
  const paper = (W.items || []).map(i => Object.assign({}, i, {
    src: 'paper', real: false, subj: i.law, badge: `${i.week}주 · ${i.author}-${i.no}`, mark: i.week + '주',
    k: i.artKey || paperKey(i.law, i.art),
    artL: i.law === '국제적십자규약' ? '규약 ' + i.art : i.law === '국제인도법' ? i.art : i.law.replace(/운영규정$|규정$/, '') + ' ' + i.art,
  }));
  const PAPER_IDS = new Set(paper.filter(scored).map(i => i.id));   /* 종이 답이 있는 문항만 우선. 표기 없는 문항은 앱 풀이가 있으면 그걸 쓴다 */

  /* ── ② 앱 풀이 문항 (기출·오답 탭) ── */
  function appItems(){
    const out = [], need = new Set();
    for (const [id, r] of Object.entries(S.ex || {})){
      if (!r || !r.n || PAPER_IDS.has(id)) continue;
      const e = (typeof exById === 'function') ? exById(id) : D.exam.find(x => x.id === id);
      if (!e){ const g = (typeof QID_RX !== 'undefined') && (id.match(QID_RX) || [])[1]; if (g) need.add(g); continue; }
      const k = artKeyOf(e), law = k ? k.split(':')[0] : lawOf(e), kb = (typeof KB !== 'undefined' && KB.items[id]) || {};
      const tr = (kb.t || []).find(t => t[0] && t[1]);
      const lines = String(e.q || '').split('\n'), real = isReal(id);
      out.push({
        id, src: 'app', real, subj: law || '기타', kind: e.kind, q: lines[0].trim(), body: lines.slice(1).map(l => l.trim()).filter(Boolean),
        my: null, official: e.a, ok: r.w === 0 && !(r.last && r.c === 'g'), appN: r.n, appW: r.w, appLast: r.last, appC: r.c || null, appCW: r.cw || 0,
        badge: srcLabel(e), mark: real ? '기출' : '스터디', k, artL: k ? artLabel(law, k.split(':').slice(1).join(':')) : '',
        clName: k ? `${law} ${artLabel(law, k.split(':').slice(1).join(':'))}` : (law || '기타'),
        trap: tr ? [tr[0], tr[1]] : null, why: '',
        pt: r.cw ? 'cw' : (r.last && r.c === 'g') ? 'guess' : null, ptName: r.cw ? '확신하고 틀림' : (r.last && r.c === 'g') ? '찍어서 맞힘' : null,
      });
    }
    return {out, need: [...need]};
  }

  let loading = false;
  function allItems(){
    const a = appItems();
    if (a.need.length && !loading && typeof loadQuizGroups === 'function'){   /* 선배 묶음·과거 기출 문제는 파일로 불러온 뒤 다시 그린다 */
      loading = true;
      loadQuizGroups(a.need).catch(() => {}).then(() => { loading = false; if (curTabIsWeak()) renderers.weak(); });
    }
    const appIds = new Set(a.out.map(i => i.id));
    return paper.filter(i => !appIds.has(i.id)).concat(a.out);
  }
  const curTabIsWeak = () => { const p = document.getElementById('p-weak'); return p && p.classList.contains('on'); };
  const inSrc = it => st.src === 'all' || (st.src === 'real') === it.real;
  const inScope = items => items.filter(it => inSrc(it) && (st.subj === 'all' || it.subj === st.subj));

  /* ── 참조 패널 ── */
  function markTraps(words, tries){
    const body = document.getElementById('pk-body'), root = body && body.querySelector('.pk-art');
    if (!root || !root.textContent.trim()){ if ((tries || 0) < 30) setTimeout(() => markTraps(words, (tries || 0) + 1), 60); return; }
    const norm = t => t.replace(/\s+/g, '');
    const ws = words.map(norm).filter(w => w.length >= 2);
    let first = null;
    root.querySelectorAll('.ln, td').forEach(el => { const t = norm(el.textContent); if (ws.some(w => t.includes(w))){ el.classList.add('pk-hit'); first = first || el; } });
    if (first) first.scrollIntoView({block: 'center'});
  }
  function peek(k, words){
    if (typeof openPeek !== 'function' || !k) return;
    const old = document.getElementById('pk-body'); if (old) old.innerHTML = '';   /* 이전 조문 내용에 강조가 붙지 않게 */
    openPeek(pkOf(k));
    if (words && words.length) setTimeout(() => markTraps(words), 0);
  }
  const pk = (it, ws) => it.k ? `data-wkart="${enc([it.k, ws || []])}"` : 'disabled';
  /* 함정 칩: 문항(it)을 알면 누를 때 그 조문을 열고 원래 낱말(t[0]) 줄을 강조 */
  const trapChip = (t, it) => it && it.k
    ? `<button class="wk-trap" ${pk(it, t[0] ? [t[0]] : [])} title="원문에서 보기"><span class="o">${esc(t[0])}</span><i aria-hidden="true">→</i><span class="a">${esc(t[1])}</span></button>`
    : `<span class="wk-trap"><span class="o">${esc(t[0])}</span><i aria-hidden="true">→</i><span class="a">${esc(t[1])}</span></span>`;

  /* ── 위: 출처·과목 칩 + 과목별 정답률 ── */
  function hero(items){
    const srcItems = items.filter(inSrc);
    const subjs = [...new Set(srcItems.filter(scored).map(i => i.subj))].sort((a, b) => a.localeCompare(b, 'ko'));
    if (st.subj !== 'all' && !subjs.includes(st.subj)) st.subj = 'all';
    const sc = inScope(items).filter(scored), bad = sc.filter(i => !i.ok);
    const chip = (attr, k, cur, t) => `<button class="chip${cur === k ? ' on' : ''}" ${attr}="${esc(k)}" aria-pressed="${cur === k}">${t}</button>`;
    const nReal = items.filter(i => i.real && i.ok === false).length, nStudy = items.filter(i => !i.real && i.ok === false).length;
    const srcChips = chip('data-wksrc', 'all', st.src, '전체') + chip('data-wksrc', 'study', st.src, `📕 스터디 <b class="wk-n">${nStudy}</b>`)
      + chip('data-wksrc', 'real', st.src, `🏛 실제 기출 <b class="wk-n">${nReal}</b>`);
    const subjChips = chip('data-wksubj', 'all', st.subj, '모든 과목') + subjs.map(s => chip('data-wksubj', s, st.subj, esc(s))).join('');
    const bars = (st.subj === 'all' ? subjs : [st.subj]).map(s => {
      const l = srcItems.filter(i => i.subj === s && scored(i)), w = l.filter(i => !i.ok).length, r = rate(l.length - w, l.length);
      return `<div class="wk-wrow"><span class="wk-wl">${esc(s)}</span>
        <span class="wk-bar" role="img" aria-label="정답률 ${r}%"><i class="ok" style="width:${r}%"></i></span>
        <b class="wk-wn">${r}%</b><span class="mute small">${l.length - w}/${l.length}</span></div>`;
    }).join('');
    const skip = srcItems.filter(i => i.src === 'paper' && !scored(i)).length;
    const wkTxt = W.weeks && W.weeks.length ? W.weeks.map(w => w.week).join('·') : '5·6';
    return `<div class="card wk-hero">
      <div class="row wk-chips">${srcChips}</div>
      <div class="row wk-chips wk-subj">${subjChips}</div>
      <div class="wk-big"><b>${bad.length}</b><span>틀린 문항<small> / 푼 ${sc.length}문항 · 정답률 ${rate(sc.length - bad.length, sc.length)}%</small></span></div>
      ${bars}
      <p class="small mute wk-note">스터디 ${wkTxt}주차는 스터디 때 쓴 답, 나머지는 🗂 기출·오답 탭에서 푼 결과(한 번이라도 틀리면 오답)입니다.${skip ? ` 내 답 표기가 없는 ${skip}문항은 제외.` : ''}</p>
    </div>`;
  }

  function clusterMap(items){
    const m = new Map();
    items.filter(scored).forEach(it => {
      const k = key(it); if (!m.has(k)) m.set(k, {k, name: it.clName, mark: it.mark, right: 0, wrong: 0, n: 0});
      const o = m.get(k); o.n++; it.ok ? o.right++ : o.wrong++;
    });
    return [...m.values()].filter(o => o.wrong).sort((a, b) => b.wrong - a.wrong || (b.wrong / b.n) - (a.wrong / a.n) || a.name.localeCompare(b.name));
  }
  function clusters(items){
    const list = clusterMap(items);
    if (!list.length) return '';
    const rows = list.slice(0, 12).map(o => {
      const hot = o.n >= 3 && o.wrong / o.n >= .5;
      return `<button class="wk-row${st.cl === o.k ? ' on' : ''}" data-wkcl="${esc(o.k)}" aria-pressed="${st.cl === o.k}">
        <span class="wk-nm">${hot ? '<i class="wk-hot" aria-label="집중 보강"></i>' : ''}<span class="wk-wk">${esc(o.mark)}</span>${esc(o.name)}</span>
        <span class="wk-bar"><i class="bad" style="width:${rate(o.wrong, o.n)}%"></i></span>
        <b class="wk-cnt">${o.wrong}<small>/${o.n}</small></b></button>`;
    }).join('');
    return `<div class="card"><h3 class="wk-h">약점 지도<small>오답 많은 순 · 눌러서 문항 보기</small></h3><div class="wk-rows">${rows}</div>
      ${list.length > 12 ? `<p class="small mute wk-note">상위 12개만 표시합니다.</p>` : ''}</div>`;
  }

  function patterns(items){
    const m = new Map();
    items.filter(i => i.ok === false && i.ptName).forEach(i => { if (!m.has(i.pt)) m.set(i.pt, {pt: i.pt, name: i.ptName, n: 0}); m.get(i.pt).n++; });
    const list = [...m.values()].sort((a, b) => b.n - a.n);
    if (!list.length) return '';
    return `<div class="card"><h3 class="wk-h">틀리는 방식<small>주로 이렇게 틀립니다</small></h3><div class="row wk-chips">
      ${list.map(o => `<button class="chip${st.pt === o.pt ? ' on' : ''}" data-wkpt="${o.pt}" aria-pressed="${st.pt === o.pt}">${esc(o.name)} <b class="wk-n">${o.n}</b></button>`).join('')}</div></div>`;
  }

  function repeats(items){
    const m = new Map();
    items.filter(i => i.ok === false && i.k).forEach(i => { if (!m.has(i.k)) m.set(i.k, []); m.get(i.k).push(i); });
    const list = [...m.entries()].filter(([, l]) => l.length >= 2).sort((a, b) => b[1].length - a[1].length).slice(0, 8);
    if (!list.length) return '';
    return `<div class="card"><h3 class="wk-h">반복해서 틀린 조문<small>같은 조문을 2번 이상</small></h3>
      ${list.map(([k, l]) => { const i0 = l[0], ws = l.filter(i => i.trap && i.trap[0]).map(i => i.trap[0]), nm = `${i0.subj} ${i0.art || i0.artL.replace(/^규약 /, '')}`;
        return `<div class="wk-rep"><div class="wk-rk"><button class="wk-link" ${pk(i0, ws)} title="원문 보기" aria-label="${esc(nm)} 원문 보기"><b>${esc(nm)}</b><span class="wk-go" aria-hidden="true">↗</span></button><span class="wk-n">${l.length}번</span></div>
        <div class="wk-tr">${l.filter(i => i.trap).map(i => trapChip(i.trap, i)).join('') || '<span class="mute small">함정 낱말 기록 없음</span>'}</div></div>`; }).join('')}</div>`;
  }

  /* 보기 줄: 정답 기호는 초록, 틀리게 고른 내 답은 빨강(종이 답만 내 답이 있다). 실제 기출은 '정답 보기' 전까지 표시 안 함 */
  const marks = v => (String(v || '').match(/[①②③④⑤⑥]/g) || []);
  function opts(it, show){
    if (!it.body || !it.body.length) return '';
    const my = marks(it.my), off = show ? marks(it.official) : [];
    return `<ol class="wk-opts">${it.body.map(l => { const c = (l.match(/^[①②③④⑤⑥]/) || [''])[0];
      const cls = c && off.includes(c) ? ' ok' : c && show && my.includes(c) && it.ok === false ? ' no' : '';
      return `<li class="wk-o${cls}">${esc(l)}</li>`; }).join('')}</ol>`;
  }
  function card(it){
    const show = !it.real || st.rev.has(it.id);
    const ans = it.src === 'paper'
      ? `<span class="wk-a ${it.ok === false ? 'no' : 'ok'}">내 답 ${esc(it.my === null ? '표기 없음' : it.my)}${it.inferred ? ' <small>(추정)</small>' : ''}</span>`
      : `<span class="wk-a ${it.ok === false ? 'no' : 'ok'}">${it.ok === false ? (it.appW ? `앱 풀이 ${it.appN}번 중 ${it.appW}번 틀림${it.appLast ? ' · 최근 맞음' : ''}` : '찍어서 맞힘') : `앱 풀이 ${it.appN}번 모두 맞음`}${it.appCW ? ` · 확신 오답 ${it.appCW}번` : ''}</span>`;
    const off = show ? `<span class="wk-a ok">정답 ${esc(it.official)}</span>` : `<button class="chip wk-rev" data-wkrev="${esc(it.id)}">정답 보기</button>`;
    return `<article class="wk-card ${it.ok === false ? 'bad' : 'good'}${it.real ? ' real' : ''}">
      <div class="wk-top"><span class="badge${it.real ? ' wk-real' : ''}">${it.real ? '🏛 ' : ''}${esc(it.badge)}</span>${it.k ? `<button class="wk-art wk-link" ${pk(it, it.trap && it.trap[0] ? [it.trap[0]] : [])} title="원문 보기">${esc(it.artL)}<span class="wk-go" aria-hidden="true">↗</span></button>` : ''}
        ${it.ptName ? `<span class="wk-pt">${esc(it.ptName)}</span>` : ''}</div>
      <p class="wk-q">${paintBracketBlanks(esc(it.q))}</p>${opts(it, show)}
      <div class="wk-ans">${ans}<i aria-hidden="true">→</i>${off}</div>
      ${show && it.trap ? `<div class="wk-tr">${trapChip(it.trap, it)}</div>` : ''}
      ${show && it.why ? `<p class="wk-why">${esc(it.why)}</p>` : ''}</article>`;
  }

  function list(items){
    let l = items.filter(scored);
    if (st.cl) l = l.filter(i => key(i) === st.cl);
    if (st.pt) l = l.filter(i => i.pt === st.pt);
    const bad = l.filter(i => !i.ok);
    const shown = (st.all ? l : bad).slice().sort((a, b) => (b.pt === 'cw') - (a.pt === 'cw'));   /* 확신하고 틀린 것 먼저 */
    const filt = (st.cl || st.pt) ? `<button class="chip" data-wkclear="1">필터 풀기 ✕</button>` : '';
    return `<div class="card"><div class="row wk-lh"><h3 class="wk-h grow">${st.all ? '푼 문항' : '틀린 문항'} <b class="wk-n">${shown.length}</b></h3>${filt}
      <button class="chip${st.all ? ' on' : ''}" data-wkall="1" aria-pressed="${st.all}">맞은 것도</button></div>
      <div class="wk-cards">${shown.length ? shown.slice(0, 120).map(card).join('') : '<p class="mute small">조건에 맞는 문항이 없습니다.</p>'}</div>
      ${shown.length > 120 ? '<p class="small mute wk-note">120개까지만 보입니다. 과목·묶음 칩으로 좁혀 보세요.</p>' : ''}</div>`;
  }

  /* 지금 할 것(now-queue.js)이 기출 문항의 과목을 같은 규칙으로 쓴다 */
  window.exLawOf = e => { const k = artKeyOf(e); return k ? k.split(':')[0] : (lawOf(e) || ''); };

  renderers.weak = function(){
    const p = $('#p-weak'); if (!p) return;
    const all = allItems(), h = hero(all), items = inScope(all);
    p.innerHTML = `<div class="wk">${h}${clusters(items)}${patterns(items)}${repeats(items)}${list(items)}
      <p class="small mute wk-note">기준: 출제자 답지 · 확신도는 기록이 없어 아직 쓰지 않습니다.</p></div>`;
  };

  const host = $('#p-weak');
  if (host) host.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.wkart){ try { const [k, ws] = JSON.parse(b.dataset.wkart); peek(k, ws); } catch(err){} return; }
    if (b.dataset.wkrev){ st.rev.add(b.dataset.wkrev); }
    else if (b.dataset.wksrc){ st.src = b.dataset.wksrc; st.cl = st.pt = null; }
    else if (b.dataset.wksubj){ st.subj = b.dataset.wksubj; st.cl = st.pt = null; }
    else if (b.dataset.wkcl){ st.cl = st.cl === b.dataset.wkcl ? null : b.dataset.wkcl; }
    else if (b.dataset.wkpt){ st.pt = st.pt === b.dataset.wkpt ? null : b.dataset.wkpt; }
    else if (b.dataset.wkclear){ st.cl = st.pt = null; }
    else if (b.dataset.wkall){ st.all = !st.all; }
    else return;
    const y = window.scrollY; renderers.weak(); window.scrollTo(0, y);
  });
})();

/* ═════ 약점 탭 끝 (weak-db.js) ═════ */
