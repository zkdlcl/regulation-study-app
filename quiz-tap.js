/* ═════ 복습 카드 버튼 무반응 보호 + 진단 ═════
   폰(안드로이드 브라우저)에서 카드를 풀다가 앱을 잠시 벗어났다 돌아오면(다시 로드 없이) '정답 보기 뒤 알았다·몰랐다가 안 눌린다'는
   제보가 있었다(2026-11-20). 그 구간에 오류·멈춤 기록은 없고 채점도 저장되지 않았다. 다시 로드한 뒤에는 정상.
   가능한 원인 두 가지를 스스로 복구하고, 어느 쪽이었는지 진단 기록(diag/<기기>)에 남긴다.
   ① 누름(pointerup)은 왔는데 click 이 오지 않음 → 0.45초 안에 click 이 없고 화면 상태도 그대로면 그 버튼을 대신 누른다 ('tapfix')
   ② 채점 버튼이 보이는데(=정답을 이미 봄) 내부 상태 Q.shown 이 거짓 → 채점이 무시된다 → 바로잡고 채점한다 ('shownfix')
   ③ (가장 유력한 원인) 누르는 중인 '정답 보기' 버튼을 바로 disabled 로 만들지 않는다 — 아래 설명
   두 번 채점되지 않는다: 채점하면 다음 카드로 넘어가 Q.i 가 바뀌고, 이미 넘어갔으면 대신 누르지 않는다. */
(() => {
  const P = document.getElementById('p-quiz'); if (!P) return;
  const IDS = new Set(['q-reveal', 'q-right', 'q-wrong', 'q-clear', 'q-next']);
  const GRADE = new Set(['q-right', 'q-wrong', 'q-clear']);
  const log = (k, o) => { try { DIAG.add(k, o); } catch (e) {} };
  const btnOf = e => { const b = e.target && e.target.closest ? e.target.closest('button') : null; return b && IDS.has(b.id) && P.contains(b) ? b : null; };
  let pend = 0, clicked = false;
  /* ② 채점 클릭이 기본 처리에 닿기 전에 상태를 바로잡는다 */
  P.addEventListener('click', e => {
    const b = btnOf(e); if (!b) return;
    clicked = true;
    if (GRADE.has(b.id) && Q.sess && Q.queue[Q.i] && !Q.shown){ log('shownfix', {id: b.id, i: Q.i}); Q.shown = true; }
  }, true);
  /* ① click 이 오지 않은 누름 */
  P.addEventListener('pointerup', e => {
    if (e.pointerType === 'mouse' && e.button > 0) return;
    const b = btnOf(e); if (!b || b.disabled) return;
    const id = b.id, i = Q.i, shown = Q.shown;
    clicked = false; clearTimeout(pend);
    pend = setTimeout(() => {
      if (clicked || !document.body.contains(b) || b.disabled || Q.i !== i || Q.shown !== shown || !Q.sess) return;
      log('tapfix', {id, i, shown});
      b.click();
    }, 450);
  }, true);
  /* ③ '정답 보기'를 누르는 바로 그 순간 그 버튼을 disabled 로 만들면, 안드로이드 크롬 계열은 손가락을 뗀 신호를 잃고
     터치 상태가 꼬여 이후 누름이 페이지에 오지 않는다(창을 내렸다 올리면 풀림 — 2026-11-20 제보와 진단 기록이 일치).
     그래서 disabled 대신 흐리게만 보이게 하고(다시 눌러도 reveal 은 이미 본 카드면 아무것도 안 함), 입력칸이 잡고 있던 포커스는 채점 버튼으로 옮긴다. */
  const _reveal = reveal;
  reveal = function(){
    const hadFocus = document.activeElement && document.activeElement.id === 'q-in';
    const r = _reveal.apply(this, arguments);
    const b = document.getElementById('q-reveal');
    if (b && b.disabled){ b.disabled = false; b.setAttribute('aria-disabled', 'true'); b.classList.add('is-off'); }
    if (Q.shown){ watch(hadFocus); if (hadFocus){ const g = document.getElementById('q-right'); if (g) try { g.focus({preventScroll: true}); } catch (e) {} } }
    return r;
  };
  /* 정답을 본 뒤 15초 동안 누름이 페이지에 실제로 오는지 기록한다(최대 8건) — 다음에 또 멈추면 원인을 가를 수 있게 */
  let wUntil = 0, wN = 0;
  function watch(kb){ wUntil = Date.now() + 15000; wN = 0; log('rv', {i: Q.i, kb: kb ? 1 : 0}); }
  ['pointerdown', 'pointerup', 'pointercancel', 'click'].forEach(t => document.addEventListener(t, e => {
    if (Date.now() > wUntil || wN >= 8) return; wN++;
    const el = e.target && e.target.closest ? (e.target.closest('[id]') || e.target) : null;
    log('tp', {e: t[0] + (t === 'pointercancel' ? 'c' : t === 'pointerup' ? 'u' : ''), id: el ? (el.id || el.tagName) : '', y: Math.round(e.clientY || 0)});
  }, true));
  /* 오래 숨겨졌다가 돌아올 때 카드 상태를 남긴다(다음 제보 때 원인 구분용) */
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden'){ hiddenAt = Date.now(); return; }
    if (!hiddenAt || Date.now() - hiddenAt < 30000 || !Q.sess) return;
    log('back', {gap: Math.round((Date.now() - hiddenAt) / 1000), i: Q.i, shown: Q.shown, btn: !!document.getElementById('q-right'), reveal: !!document.getElementById('q-reveal')});
  });
})();
