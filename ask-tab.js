/* ═════ 💬 Claude와 같이 외우기 — 범위 원문·기출 함정을 넣은 프롬프트 ═════
   예전 카드는 고정 문장(조직법 제11·13조 등)이고, 없는 파일 경로(docs/03_규정_마스터/…, 기출문제/…)를 읽으라고 해서
   폰의 일반 Claude 대화에서는 원문 없이 기억으로 채점됐다. 3개 규정만 있었고 확신도·함정 규칙도 없었다 (2026-11 개편).
   이제는 범위(다음 시험 / 규정 / 장·주제)를 고르면 그 조문 원문 + 기출에서 바꿔 낸 함정 낱말 + 채점 규칙을 한 덩어리로 만든다.
   빈칸 외우기는 앱의 뻥뚫·복습 카드가 더 낫기 때문에 빼고, Claude가 잘하는 다섯 가지만 남긴다:
   함정 훈련 · 사례 문제 · 백지 복원 채점 · 오답 원인 짚기 · 헷갈리는 조문 섞어 풀기. */
(() => {
  const P = document.getElementById('p-ask'); if (!P) return;
  const MAX = 16000;                                  /* 붙여 넣기 편한 원문 분량(글자). 넘으면 기출 많은 조문부터 */
  const KINDS = [
    {k: 'trap', ico: '🎯', l: '주체·숫자 함정', d: '누가·무엇을·몇을 바꿔치기한 OX·객관식을 한 문제씩'},
    {k: 'case', ico: '🧩', l: '사례 문제', d: '상황을 주고 어느 조문이 어떻게 적용되는지'},
    {k: 'blank', ico: '📝', l: '백지 복원 채점', d: '내가 외워 적은 것을 원문과 한 글자씩 대조'},
    {k: 'wrong', ico: '🔁', l: '오답 원인 짚기', d: '틀린 카드·문제에서 바뀐 낱말을 먼저 말하게'},
    {k: 'mix', ico: '⚖️', l: '헷갈리는 조문 섞기', d: '숫자·주체가 비슷한 조문끼리 섞어서'},
  ];
  const A = Object.assign({kind: 'trap', law: '', topic: '0', next: 1}, S.askp || {});
  const savePrefs = () => { S.askp = {kind: A.kind, law: A.law, topic: A.topic, next: A.next}; save(); };
  const nextExam = () => SCHED.find(s => s.n && !s.prep && s.d >= todayKey()) || null;
  const scope = () => { const nx = nextExam(); if (A.next && nx) return schedPrep(nx).out.map(o => ({law: o.law, topic: o.topic})); return A.law ? [{law: A.law, topic: A.topic || '0'}] : []; };
  const scopeLabel = () => { const nx = nextExam(); if (A.next && nx) return `${schN(nx)} ${nx.k} (${fmtD(nx.d)})`; const t = A.law ? btTopics(A.law).find(x => x.v === (A.topic || '0')) : null; return A.law ? A.law + (t && t.v !== '0' ? ' · ' + t.l : '') : ''; };

  const plainOf = a => { const d = document.createElement('div'); d.innerHTML = a.html; d.querySelectorAll('.amend').forEach(x => x.remove());
    const ls = [...d.querySelectorAll('.ln, tr')].filter(e => !(e.matches('.ln') && e.closest('tr'))).map(e => e.matches('tr') ? [...e.children].map(c => c.textContent.replace(/\s+/g, ' ').trim()).join(' | ') : e.textContent.replace(/\s+/g, ' ').trim());
    return ls.filter(Boolean).join('\n'); };
  const head = a => `[${a.law} ${nl(a.no)}${a.title ? ' ' + a.title : ''}]`;
  /* 기출 함정: 그 조문이 근거인 기출 문항에서, 원문 낱말을 바꿔 낸 것 (원문에 그 낱말이 실제로 있을 때만) */
  let BYART = null;   /* 조문 → 그 조문이 근거인 기출 문항들 (한 번만 색인) */
  function trapsOf(a, text){
    if (!BYART){ BYART = {}; Object.values(KB.items || {}).forEach(r => (r.a || []).forEach(k => (BYART[k] = BYART[k] || []).push(r))); }
    const k = artId(a), out = [], seen = new Set();
    (BYART[k] || []).forEach(r => {
      (r.t || []).forEach(([o, x]) => { if (!o || !x || !text.includes(o) || seen.has(o + '→' + x)) return; seen.add(o + '→' + x); out.push(`'${o}' → '${x}'`); }); });
    return out.slice(0, 4);
  }
  async function articles(sc){
    for (const o of sc) if (!lawReady(o.law)) await loadLaw(o.law);
    const as = [];
    sc.forEach(o => D.articles.forEach(a => { if (a.type === 'a' && a.law === o.law && inTopic(a, o.topic) && !(typeof rdSkip === 'function' && rdSkip(artId(a)))) as.push(a); }));
    return as.map(a => { const text = plainOf(a); return {a, text, n: ((KB.arts || {})[artId(a)] || {}).n || 0, traps: text ? trapsOf(a, text) : []}; }).filter(x => x.text && !/^삭제/.test(x.text));
  }
  /* 분량이 넘치면 기출 많은 조문부터 넣고, 원래 순서로 되돌린다 */
  function fit(list){
    const tot = list.reduce((s, x) => s + x.text.length, 0); if (tot <= MAX) return {list, cut: 0};
    const ord = list.map((x, i) => [x, i]).sort((p, q) => q[0].n - p[0].n || p[1] - q[1]); let len = 0; const keep = new Set();
    for (const [x, i] of ord){ if (len + x.text.length > MAX && keep.size) continue; keep.add(i); len += x.text.length; }
    return {list: list.filter((_, i) => keep.has(i)), cut: list.length - keep.size};
  }
  /* 오답: 틀린 채로 남은 복습 카드(최근 것부터) — 범위 안의 것, 없으면 전체에서 */
  function wrongCards(sc){
    const laws = new Set(sc.map(o => o.law)), last = {};
    (S.log || []).forEach(l => { last[l.id] = l.t; });
    const all = D.cards.filter(c => S.cards[c.id] && S.cards[c.id].last === false && !S.cards[c.id].cleared).sort((p, q) => (last[q.id] || 0) - (last[p.id] || 0));
    const lawOf = c => c.art ? c.art.split(':')[0] : (/정관/.test(c.src) ? '정관' : /운영규정/.test(c.src) ? '운영규정' : '조직법');
    const inSc = all.filter(c => laws.has(lawOf(c)));
    return {cards: (inSc.length ? inSc : all).slice(0, 8), wide: !inSc.length && all.length > 0};
  }
  const RULES = [
    '규칙:',
    '- 근거는 아래 [원문]뿐이다. 원문에 없는 숫자·주체·기한을 기억이나 추측으로 말하지 않는다. 원문으로 판단할 수 없으면 모른다고 한다.',
    '- 한 번에 한 문제만 내고, 내 답과 확신도(확실·애매·찍음)를 받은 뒤 채점한다. 확신도를 안 적으면 한 번만 묻는다.',
    '- 채점은 원문 글자 기준으로 엄격하게 한다. 동의어, 단위·한정어(이상·이내 등) 누락, 주체를 바꾼 답은 오답이다.',
    '- 틀리면 해설 전에 "원문에서 어느 낱말이 바뀌었는지"를 내가 먼저 말하게 하고, 그다음 해당 항을 원문 그대로 인용한다.',
    '- 확실하다고 하고 틀린 것은 마지막에 한 번 더 낸다.',
    '- 끝나면 점수, 확신 오답 수, 다시 읽을 조문 목록을 한 줄씩 요약한다.',
  ].join('\n');
  const TASK = {
    trap: n => `위 범위에서 시험에 잘 나오는 함정으로 문제 ${n}개를 한 문제씩 내줘. 원문 문장을 그대로 쓰되 낱말 하나만 바꾸는 방식이다: 주체(누가), 행위(의결·심의·승인·인가·인준·동의·보고), 숫자·기한·비율 중 하나. [기출 함정]에 있는 바꿔치기를 먼저 쓰고, OX와 4지선다를 섞어줘.`,
    case: n => `위 범위의 조문을 적용해야 풀리는 사례 문제 ${n}개를 한 문제씩 내줘. 짧은 상황(기관·직위·날짜·인원 같은 사실)을 주고 "누가, 언제까지, 무엇을, 몇 명" 같은 것을 묻는다. 정답과 근거 조문은 내가 답한 뒤에만 원문을 인용해 알려줘. 가~마 중 옳은 것의 개수를 고르는 형식도 하나 섞어줘.`,
    blank: () => `위 범위를 내가 외운 대로 적어서 보낼게. 아직 원문이나 정답을 보여주지 마. 내가 보내면 원문과 한 글자씩 대조해서 틀린 낱말·빠진 낱말·덧붙인 낱말만 표(조문 | 내가 쓴 것 | 원문)로 알려주고, 숫자·주체가 틀린 것은 굵게 표시해줘. 마지막에 다시 외울 항만 원문 그대로 모아줘. 먼저 "어느 조문부터 적을지"만 물어봐.`,
    wrong: () => `아래 [최근 틀린 문제]를 하나씩 다시 내줘. 내가 답하면, 맞았어도 "왜 처음에 틀렸을지(어느 낱말을 헷갈렸는지)"를 내가 먼저 말하게 하고, 원문을 인용해 확인해줘. 각 문제마다 같은 함정을 다른 문장에 적용한 변형 문제를 하나씩 더 내줘.`,
    mix: n => `위 범위에서 숫자·주체·기한이 비슷해서 헷갈리기 쉬운 조문끼리 2~3개씩 묶어 ${n}문제를 섞어서 내줘(같은 묶음을 연달아 내지 말고 섞기). 각 문제는 "이 숫자/주체는 어느 조문 것인가" 또는 "두 조문에서 다른 점 하나" 형식으로. 채점 뒤에는 묶음별로 차이를 한 줄 표로 정리해줘.`,
  };
  let cache = {key: '', txt: '', info: ''};
  async function build(){
    const sc = scope(), key = JSON.stringify([sc, A.kind, (S.log || []).length]);
    if (cache.key === key) return cache;
    if (!sc.length) return (cache = {key, txt: '', info: '범위를 고르세요.'});
    const all = await articles(sc), {list, cut} = fit(all);
    const lines = [`나는 대한적십자사 4급 승진고시를 준비하고 있다. 범위: ${scopeLabel()}.`, ''];
    let info = `조문 ${list.length}개${cut ? ` (분량 때문에 기출 적은 조문 ${cut}개 뺌)` : ''}`;
    if (A.kind === 'wrong'){
      const w = wrongCards(sc);
      if (!w.cards.length) return (cache = {key, txt: '', info: '틀린 채로 남은 복습 카드가 없습니다. 복습 카드를 풀면 여기에 모입니다.'});
      lines.push(TASK.wrong(), '', RULES, '', '[최근 틀린 문제]' + (w.wide ? ' (이 범위에는 없어 전체에서)' : ''));
      w.cards.forEach((c, i) => lines.push(`${i + 1}. ${c.q.replace(/\s+/g, ' ')}  → 정답: ${c.a}  (출처 ${c.src}${c.trap && c.trap.length ? ', 기출 함정: ' + c.trap.filter(Boolean).join('·') : ''})`));
      const arts = new Set(w.cards.map(c => c.art).filter(Boolean)); const rel = [];
      for (const k of arts){ const [law] = k.split(':'); if (!lawReady(law)) await loadLaw(law); const a = D.articles.find(x => x.type === 'a' && artId(x) === k); if (a) rel.push(a); }
      if (rel.length){ lines.push('', '[원문]'); rel.forEach(a => lines.push(head(a), plainOf(a), '')); }
      info = `틀린 카드 ${w.cards.length}장${w.wide ? '(범위 밖 포함)' : ''} · 원문 ${rel.length}개 조문`;
    } else {
      const n = A.kind === 'trap' ? 8 : A.kind === 'case' ? 5 : 6;
      lines.push(TASK[A.kind](n), '', RULES, '', '[원문]');
      list.forEach(x => lines.push(head(x.a), x.text, ''));
      const tr = list.filter(x => x.traps.length);
      if (tr.length && A.kind !== 'blank'){ lines.push('[기출 함정] 시험에서 원문 낱말을 이렇게 바꿔 냈다 (원문 → 바꾼 말):'); tr.forEach(x => lines.push(`- ${head(x.a)} ${x.traps.join(', ')}`)); info += ` · 기출 함정 ${tr.length}개 조문`; }
    }
    return (cache = {key, txt: lines.join('\n').replace(/\n{3,}/g, '\n\n').trim(), info});
  }
  const chip = (attr, v, l, on, extra) => `<button ${attr}="${esc(v)}" aria-pressed="${!!on}"${extra || ''}>${l}</button>`;
  let seq = 0;   /* 늦게 끝난 이전 범위의 결과가 새 결과를 덮지 않게 */
  async function render(){
    const my = ++seq, nx = nextExam(), law = A.next ? '' : A.law;
    P.innerHTML = `<h2>💬 Claude와 같이 외우기</h2>
      <p class="mute small">범위와 공부 방식을 고르면 그 조문의 <b>원문과 기출 함정</b>을 넣은 프롬프트를 만듭니다. 폰의 Claude 대화에 그대로 붙여 넣어도 원문 기준으로 채점합니다. 빈칸 외우기는 🕳 뻥뚫·🧠 복습 카드가 더 빠릅니다.</p>
      <div class="cs-box ask-box">
        <div class="cs-row"><span class="cs-lab">범위</span><div class="cs">${nx ? chip('data-asknext', 1, `📅 다음 시험 ${schN(nx)}`, A.next) : ''}${LAW_LIST.map(l => chip('data-asklaw', l, esc(l), law === l)).join('')}</div></div>
        ${law ? `<div class="cs-row"><span class="cs-lab">장·주제</span><div class="cs">${btTopics(law).filter(t => !t.g || law === '운영규정').map(t => chip('data-asktopic', t.v, esc(t.l), (A.topic || '0') === t.v)).join('')}</div></div>` : ''}
        <div class="cs-row"><span class="cs-lab">방식</span><div class="cs">${KINDS.map(x => chip('data-askkind', x.k, `${x.ico} ${esc(x.l)}`, A.kind === x.k, ` title="${esc(x.d)}"`)).join('')}</div></div>
      </div>
      <div class="card ask-out"><div class="row"><div class="grow"><b>${esc((KINDS.find(x => x.k === A.kind) || {}).l || '')}</b> <span class="mute small" id="ask-info">만드는 중…</span><div class="mute small">${esc((KINDS.find(x => x.k === A.kind) || {}).d || '')}</div></div>
        <button class="b-red" id="ask-copy" disabled>복사</button></div>
        <pre class="pr ask-pre" id="ask-pre"></pre></div>`;
    let r;
    try { r = await build(); } catch (e){ r = {txt: '', info: '조문을 불러오지 못했습니다. 인터넷 연결을 확인하세요.'}; }
    if (my !== seq || !document.getElementById('ask-pre')) return;
    document.getElementById('ask-info').textContent = `· ${scopeLabel()} · ${r.info}${r.txt ? ` · ${r.txt.length.toLocaleString()}자` : ''}`;
    document.getElementById('ask-pre').textContent = r.txt || '';
    document.getElementById('ask-copy').disabled = !r.txt;
  }
  renderers.ask = () => { render(); };
  P.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t || !P.contains(t)) return;
    if (t.dataset.asknext !== undefined){ A.next = 1; }
    else if (t.dataset.asklaw){ A.next = 0; A.law = t.dataset.asklaw; A.topic = '0'; }
    else if (t.dataset.asktopic !== undefined){ A.topic = t.dataset.asktopic; }
    else if (t.dataset.askkind){ A.kind = t.dataset.askkind; }
    else if (t.id === 'ask-copy'){ if (cache.txt) copyText(cache.txt, '복사했습니다. Claude 대화에 붙여 넣으세요.'); return; }
    else return;
    e.stopPropagation(); savePrefs(); render();
  });
  window.ASK = {build, scope, A};
})();
