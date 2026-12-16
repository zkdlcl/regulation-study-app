/* ───────── 탭 12개 → 5묶음 (nav5) ─────────
   위 줄: 🎯 오늘 · 📖 읽기 · ✍ 풀기 · 🧭 약점 · 📚 자료 (묶음)
   아래 줄: 고른 묶음 안의 세부 탭만 칩으로(원래 #tabs 버튼을 그대로 쓰고 다른 묶음 것만 숨긴다 → 기존 코드·테스트 그대로)
   - 읽기 = 회독 · 구조도 · Claude 질문(같이외우기) / 풀기 = 뻥뚫 · 복습 카드 · 기출·오답 · 함정 훈련 · 결재(미니게임) / 약점 = 약점 · 진단·기록 / 자료 = 개정 · 대조·숫자
   - 묶음을 누르면 그 묶음에서 마지막으로 본 탭으로 간다. 세부 탭이 하나뿐인 묶음(오늘)은 아래 줄을 숨긴다
   - 묶음에 없는 새 탭이 생기면 자료에 붙는다 */
const NAV5 = (() => {
  const G = [
    {g: 'today', ic: '🎯', l: '오늘', t: ['today']},
    {g: 'read', ic: '📖', l: '읽기', t: ['read', '@map', 'ask']},
    {g: 'solve', ic: '✍', l: '풀기', t: ['bt', 'quiz', 'exam', 'trap', 'cho', '@game']},
    {g: 'weak', ic: '🧭', l: '약점', t: ['weak', 'lab']},
    {g: 'ref', ic: '📚', l: '자료', t: ['rev', 'table', 'find']},
  ];
  TABS.forEach(([id]) => { if (!G.some(x => x.t.includes(id))) G[4].t.push(id); });
  const has = id => TABS.some(t => t[0] === id);
  const gOf = id => G.find(x => x.t.includes(id)) || G[0];
  const LKEY = 'orgmaster.navlast';
  let last = {}; try { last = JSON.parse(localStorage.getItem(LKEY) || '{}') || {}; } catch (e){}
  const curId = () => (TABS.find(t => { const p = document.getElementById('p-' + t[0]); return p && p.classList.contains('on'); }) || ['today'])[0];
  const subId = el => el.dataset.id || (el.classList.contains('om-global') ? '@map' : (el.classList.contains('game-chip') ? '@game' : ''));

  const tabs = document.getElementById('tabs'); if (!tabs) return {G};
  if (!tabs.querySelector('.game-chip')) {
    const gBtn = document.createElement('a');
    const hosted = /^https?:$/.test(location.protocol) && !/claude(usercontent)?\.(ai|com)$/i.test(location.hostname);
    gBtn.className = 'game-chip';
    gBtn.dataset.id = '@game';
    gBtn.href = hosted ? 'games/hr-desk/' : 'https://regulation-study-app.zkdlcl.workers.dev/games/hr-desk/';
    gBtn.target = '_blank';
    gBtn.rel = 'noopener';
    gBtn.title = '인사결재 데스크 미니게임 새 창으로 열기';
    gBtn.setAttribute('aria-label', '인사결재 데스크 미니게임 열기');
    gBtn.textContent = '🎮 결재';
    tabs.append(gBtn);
  }
  const nav = document.createElement('nav');
  nav.id = 'gnav'; nav.className = 'tabs gnav'; nav.setAttribute('role', 'tablist'); nav.setAttribute('aria-label', '묶음');
  nav.innerHTML = G.map(x => `<button type="button" class="tab gtab" role="tab" data-g="${x.g}" aria-selected="false" title="${x.l}">${x.ic} <span class="gl">${x.l}</span></button>`).join('');
  /* 넓은 화면은 묶음·세부 칩을 한 줄에(머리줄이 본문을 덜 가리게), 좁으면 두 줄로 접힌다 */
  const row = document.createElement('div'); row.className = 'navrow';
  tabs.before(row); row.append(nav, tabs);
  tabs.classList.add('subtabs'); tabs.setAttribute('aria-label', '세부 탭');

  function sync(id){
    const g = gOf(id);
    if (has(id)){ last[g.g] = id; try { localStorage.setItem(LKEY, JSON.stringify(last)); } catch (e){} }
    nav.querySelectorAll('.gtab').forEach(b => b.setAttribute('aria-selected', b.dataset.g === g.g));
    [...tabs.children].forEach(el => { const k = subId(el); el.hidden = !g.t.includes(k) || k === 'find'; });   /* 검색은 머리줄 통합검색(버튼은 늘 숨김) */
    const vis = [...tabs.children].filter(el => !el.hidden && getComputedStyle(el).display !== 'none').length;
    tabs.hidden = vis <= 1;
    try { fixPad(); } catch (e){}
  }
  nav.addEventListener('click', e => {
    const b = e.target.closest('.gtab'); if (!b) return;
    const g = G.find(x => x.g === b.dataset.g), cur = curId();
    if (g.t.includes(cur)){ sync(cur); return; }
    const id = (last[g.g] && has(last[g.g]) && g.t.includes(last[g.g])) ? last[g.g] : g.t.find(has);
    if (id) showTab(id);
  });
  const _showTab = showTab;
  showTab = function(id){ _showTab.apply(this, arguments); try { sync(curId()); } catch (e){ console.warn(e); } };
  addEventListener('resize', () => { try { fixPad(); } catch (e){} });
  return {G, sync, gOf};
})();
