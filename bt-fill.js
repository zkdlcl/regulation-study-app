/* ═════ 뻥뚫 🟢쉬움·🟡보통 빈칸 보충 + '약한 것 먼저' 동점 섞기 ═════
   쉬움·보통은 원문에 미리 표시된 핵심어(b1·b2)만 가렸다. 핵심어가 조문당 2~3개뿐이라 '빈칸 20개'를 골라도
   2~3칸만 나오고, 같은 조문은 늘 같은 자리가 비었으며, 핵심어가 없는 조문은 아예 출제되지 않았다 (2026-11 사용자 제보).
   ① 핵심어는 그대로 다 가리고, 고른 빈칸 수에 모자라면 나머지 낱말에서 더 가린다.
      쉬움 = 숫자·기관·직위 같은 낱말만, 보통 = 숫자·기관·직위를 먼저, 그다음 일반 낱말.
      '🔀 매번 바꾸기'면 보충 칸이 세션마다 바뀌고(같은 세션 안에서는 그대로), '고정'이면 늘 같은 칸.
      '전부'(빈칸 수 0)는 보충하지 않는다(핵심어 전부).
   ② 핵심어가 없어도 보충할 낱말이 있는 조문은 출제한다.
   ③ '약한 것 먼저': 점수가 같은 조문(특히 안 푼 조문)끼리는 무작위 — 예전에는 번호순이라 늘 같은 조문부터 나왔다.
   구현: 원문 html 에 보충 칸을 핵심어 표시(b b1)로 덧붙인 사본을 원래 btBuild 에 넘긴다 → 고르기·틀린 칸 다시·입력 칸 만들기는 기존 그대로. */
(() => {
  if (typeof btBuild !== 'function' || typeof btPick !== 'function') return;
  const ORG = typeof CK_ORG !== 'undefined' ? CK_ORG : /(장관|회장|총장|기관장|위원장|위원회|총회|이사회|이사|감사|원장|본부장|본부|지사|사무처|의장|국장|부장|팀장|대표|국가|정부|체약국|당사국|당사자|국제적십자위원회|적십자사|적신월사|연맹|재판소|안전보장이사회|유엔|ICRC|IFRC)$/;
  const LOW = typeof CK_LOW !== 'undefined' ? CK_LOW : new Set();
  const NUM = /\d/;
  /* 외울 거리가 아닌 낱말: 조문 번호 참조('제56조'), 형식어·기능어·부사, 활용 어미로 끝나는 서술어 */
  const REFNO = typeof CK_REF !== 'undefined' ? CK_REF : /^제\d+(조|항|호|장|절|관)/;
  const STOP = new Set([
    '등에','등의','등을','등이','등은','하나','어느','따로','이상','이하','이내','미만','초과','기타','모든','각각','또는','및','그밖','밖','밖에','외에','이외','그외',
    '필요한','다른','같이','다만','각','해당하는','관련','경우에는','때에는','바에','이를','그러나','또한','이와','본','동',
    '사항','내용','사실','부분','상황','규정','별표','조항','항목','전항','전호','당해','각종','이유','때문','형태','이들','특히','이란','사람들','하기','하게','중인','둔다'
  ]);
  const VERB_END = typeof CK_VERB !== 'undefined' ? CK_VERB : /(할|한|된|될|하지|받지|되지|아야|어야|으며|이며|하는|되는|있는|없는|하여|되어|하고|되고|하면|되면|한다|된다|있다|없다|이다|할수|해야|여야|받아|받은|받는)$/;
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  /* 0 숫자 · 1 기관·직위 · 2 3자 이상 핵심명사 · 3 2자 구체명사 · 4 범용 일반어 */
  const cls = w => NUM.test(w) ? 0 : ORG.test(w) ? 1 : LOW.has(w) ? 4 : (w.length >= 3 ? 2 : 3);
  /* 보충할 수 있는 낱말 자리: [텍스트 노드, 시작, 낱말, 부류] — 표 칸·별표 머리·이미 가린 칸·참조 링크·개정 표시는 뺀다 */
  function spots(root, lv){
    const out = [];
    root.querySelectorAll('.ln').forEach(el => {
      if (el.closest('.chap, td') || (typeof CK_SKIP_LINE !== 'undefined' ? CK_SKIP_LINE : /^\s*\[(별표|인사서식|비고)/).test(el.textContent)) return;
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [];
      while (w.nextNode()){ const n = w.currentNode; if (!n.parentElement.closest('.b, .xr, .xr-ext, .amend, td, .lno')) nodes.push(n); }
      nodes.forEach(n => {
        const t = n.nodeValue, re = /(?:https?:\/\/|www\.)[A-Za-z0-9._~:/?#[\]@!$&*+,;=%-]+|[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+\.(?:kr|org|com|net|int|edu|gov|ch)\b|<(?:(?:본조|제목|전문|일부)?(?:개정|신설|삭제|폐지|종전|이동)[^<>]*|\d{4}\.\s*\d{1,2}[^<>]*)>|\[(?:본조|제목|전문|일부)?(?:개정|신설|삭제|폐지|종전|이동)[^\]]*\]|\d{4}\.\s*\d{1,2}\.\s*\d{1,2}\.?|[가-힣A-Za-z0-9]+/g; let m;
        while ((m = re.exec(t))){
          if (m[0][0] === '<' || m[0][0] === '[' || /^\d{4}\.\s*\d{1,2}\./.test(m[0]) || (typeof CK_URL_RE !== 'undefined' && CK_URL_RE.test(m[0]))) continue;
          if (CK_JOSA.test(m[0])) continue;
          if (/^\d+$/.test(m[0]) && /^[-.)]/.test(t.slice(re.lastIndex, re.lastIndex + 1))) continue;   /* '1.'·'2)'·'2-a.' 같은 번호 */
          if (/^\d+$/.test(m[0]) && /제\s*$/.test(t.slice(Math.max(0, m.index - 2), m.index))) continue;   /* '제3조'의 3 */
          const sp = split3(m[0]); if (!sp || !sp[0] || CK_KEEP.has(sp[0])) continue;
          const c = cls(sp[0]); if (lv === 1 && c >= 2) continue;
          if (REFNO.test(sp[0])) continue;
          if (c >= 2 && (sp[0].length < 2 || STOP.has(sp[0]) || VERB_END.test(sp[0]))) continue;
          out.push([n, m.index, sp[0], c]);
        }
      });
    });
    return out;
  }
  /* 원문 사본에 보충 칸을 더한 html. 기존 핵심어와 겹치지 않는 서로 다른 핵심 낱말부터 부류 순(숫자 → 기관·직위 → 3자+ → 2자 → 범용)으로 고른다 */
  function fill(a, lv, need, salt){
    const root = document.createElement('div'); root.innerHTML = a.html;
    const sp = spots(root, lv); if (!sp.length) return null;
    const seen = new Set([...root.querySelectorAll('.b')].map(b => b.textContent.trim()).filter(Boolean));
    const scored = sp.map((x, k) => ({x, c: x[3], h: hash(x[2] + '|' + k + '|' + salt)})).sort((p, q) => p.c - q.c || p.h - q.h);
    scored.forEach(o => { const w = o.x[2]; o.dup = seen.has(w) ? 1 : 0; seen.add(w); });
    const pick = scored.sort((p, q) => p.dup - q.dup || p.c - q.c || p.h - q.h).slice(0, need).map(p => p.x);
    /* 같은 텍스트 노드 안에서는 뒤에서부터 잘라야 앞 위치가 어긋나지 않는다 */
    const byNode = new Map(); pick.forEach(p => { if (!byNode.has(p[0])) byNode.set(p[0], []); byNode.get(p[0]).push(p); });
    byNode.forEach((ps, n) => {
      ps.sort((p, q) => q[1] - p[1]).forEach(([, i, w]) => {
        const tail = n.splitText(i), b = document.createElement('span');   /* n 은 앞부분으로 남아 다음(더 앞) 자리를 자른다 */
        tail.splitText(w.length); b.className = 'b b1 bf'; b.textContent = w; tail.replaceWith(b);
      });
    });
    return root.innerHTML;
  }
  const marked = (a, lv) => (a.html.match(/class="b b1"/g) || []).length + (lv === 2 ? (a.html.match(/class="b b2"/g) || []).length : 0);
  const fillable = new Map();   /* 조문·난이도별: 보충할 낱말이 있나 */
  const canFill = (a, lv) => { const k = artId(a) + '|' + lv; if (!fillable.has(k)){ const r = document.createElement('div'); r.innerHTML = a.html; fillable.set(k, spots(r, lv).length > 0); } return fillable.get(k); };

  const _build = btBuild;
  btBuild = function(a){
    const lv = BT.lv;
    if (lv === 3 || !(BT.max > 0)) return _build.apply(this, arguments);
    const have = marked(a, lv), need = BT.max - have;
    if (need <= 0) return _build.apply(this, arguments);
    const id = artId(a);
    const salt = BT.shuf ? (BT.salts = BT.salts || {}, BT.salts[id] = BT.salts[id] || Math.random().toString(36).slice(2, 7)) : '';
    const h = fill(a, lv, need, salt);
    if (!h) return _build.apply(this, arguments);
    /* '틀린 칸만 다시'·다시 그리기도 같은 salt 라 같은 칸·같은 순번 */
    return _build.call(this, Object.assign({}, a, {html: h}));
  };
  const _cands = btCands;
  btCands = function(){
    if (BT.lv === 3 || !(BT.max > 0)) return _cands.apply(this, arguments);
    return D.articles.filter(a => a.type === 'a' && a.law === BT.law && inTopic(a, BT.topic) && !(typeof btExcluded === 'function' && btExcluded(a)) && (marked(a, BT.lv) > 0 || canFill(a, BT.lv)));
  };
  const _pick = btPick;
  btPick = function(){
    if (BT.ord !== 'weak') return _pick.apply(this, arguments);
    const k = a => { const s = btScore(btRec(artId(a))); return s === null ? -1 : s; };
    const c = btShuffle(btCands()).sort((x, y) => k(x) - k(y));   /* 안정 정렬: 점수가 같으면 섞인 순서 그대로 */
    return BT.cnt ? c.slice(0, BT.cnt) : c;
  };
  if (typeof LVD === 'object'){
    LVD[1][1] = '숫자·주체(기관·장관)를 가립니다. 고른 빈칸 수에 모자라면 숫자·기관·직위 낱말을 더 가립니다.';
    LVD[2][1] = '숫자·주체·승인·의결 같은 핵심어를 가리고, 모자라면 다른 낱말도 더 가립니다.';
  }
  window.BTFILL = {spots, fill, marked};
})();
