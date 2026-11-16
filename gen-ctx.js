/* ═════ 현행 원문 문제 보완: 앞 문맥 + 물음 안내 ═════
   현행 원문 문제(genFacts·genOx)는 원문 문장 하나만 떼어 낱말 하나를 바꾼다. 그래서
   "1925년과 1928년 조약은 이러한 상황 전개에 따라 채택되었다." 처럼 앞 문장을 가리키는 말(이러한·이들·이는…)이 든
   문장은 그것만 보고는 무엇을 묻는지 알 수 없었다 (2026-11 사용자 제보).
   ① 가리키는 말이 든 문장에는 바로 앞 문장(원문 그대로)을 '앞 문장'으로 붙인다.
   ② 앞 문장을 찾지 못한 문장은 새 묶음을 만들 때 내지 않는다(이미 오답노트에 든 문제는 그대로 열린다).
   ③ OX 문제마다 무엇을 판단하는지 한 줄로 알린다.
   문제 번호(g:규정:순번)는 genFacts 의 순번이므로 목록을 줄이거나 순서를 바꾸지 않는다 — 학습 기록이 다른 문제를 가리키게 된다.
   현행 원문 문제 기능이 없는 빌드에서는 아무 일도 하지 않는다. */
(() => {
  /* 낱말 첫머리에 올 때만 가리키는 말로 본다 ('차이는'·'지위의' 는 아님) */
  const REF = /(^|[^가-힣])(이러한|이와 같은|이 같은|그러한|이들|이는|이를|이로써|이로 인해|이때|이 문구|위의|위에서|동 조항|동 협약|여기에|그 후|해당 의정서|본 위원회|이 의정서|이 목록|이 두 가지|그 구분)/;
  /* 조문형 규정의 '이를 따로 정한다'는 같은 문장 안을 가리키므로 해설서(줄글)만 본다 */
  const PROSE = new Set(['국제인도법']);
  const HINT = '※ 원문 그대로면 O, 낱말 하나가 바뀌었으면 X';
  const one = s => s.replace(/\s+/g, ' ').trim();
  const split = t => { t = one(t); const out = [], re = /[.?!]["”’)]?\s+/g; let last = 0, m;
    while ((m = re.exec(t))){ out.push(t.slice(last, m.index + m[0].length).trim()); last = m.index + m[0].length; }
    if (last < t.length) out.push(t.slice(last).trim());
    return out.filter(s => s.replace(/[^가-힣A-Za-z0-9]/g, '').length >= 6); };   /* '①'·'1.' 같은 번호만 남은 조각은 버린다 */
  const lines = new Map();
  const linesOf = a => { if (!lines.has(a)){ const d = document.createElement('div'); d.innerHTML = a.html; d.querySelectorAll('.amend').forEach(x => x.remove());
    lines.set(a, [...d.querySelectorAll('.ln')].filter(l => !l.closest('td, table, .chap')).map(l => one(l.textContent))); } return lines.get(a); };
  function ctxOf(f){
    const L = linesOf(f.a), li = L.findIndex(t => t.includes(f.s)); if (li < 0) return '';
    let prev = split(L[li].slice(0, L[li].indexOf(f.s)));
    if (!prev.length && li > 0) prev = split(L[li - 1]);
    if (!prev.length) return '';
    let c = prev.slice(-2).join(' ');
    if (c.length > 260) c = prev[prev.length - 1];
    return c.length > 260 ? '…' + c.slice(-250) : c;
  }
  const mark = fs => { if (!fs._ctx){ fs.forEach(f => { f.need = PROSE.has(f.law) && REF.test(f.s); f.ctx = f.need ? ctxOf(f) : ''; }); fs._ctx = 1; } return fs; };
  function init(){
    if (typeof genFacts !== 'function' || typeof genOx !== 'function' || typeof startGen !== 'function' || genFacts._ctx) return;
    let picking = false;
    const _facts = genFacts, _ox = genOx, _start = startGen;
    /* 새 묶음을 고르는 동안에는 문맥을 못 찾은 문장을 빈 자리로 둔다(순번은 그대로, forEach 가 건너뛴다) */
    genFacts = function(law){ const fs = mark(_facts(law)); if (!picking) return fs; const sp = fs.slice(); fs.forEach((f, i) => { if (f.need && !f.ctx) delete sp[i]; }); return sp; };
    genFacts._ctx = 1;
    genOx = function(law, i, truth){
      const e = _ox(law, i, truth); if (!e) return e;
      const f = mark(_facts(law))[i], k = e.q.indexOf('\n'), head = e.q.slice(0, k), body = e.q.slice(k + 1);
      e.q = head + '\n' + (f && f.ctx ? '앞 문장: ' + f.ctx + '\n\n▶ ' + body + '\n\n' + HINT.replace('원문', '▶ 문장이 원문') + ' (앞 문장은 원문 그대로)' : body + '\n\n' + HINT);
      return e;
    };
    startGen = async function(){ picking = true; try { return await _start.apply(this, arguments); } finally { picking = false; } };
  }
  init(); setTimeout(init, 0);
  window.GENCTX = {REF, ctxOf, split};
})();
