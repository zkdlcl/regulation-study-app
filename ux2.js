
/* ═════════ 기출·오답: 묶음 카드 + "풀기", 방식·유형은 칩 ═════════ */
const _drawXHome = drawXHome;
const xCount = grp => { const sv = X.grp; X.grp = grp; const n = xQueue().length; X.grp = sv; return n; };
function xStart(grp){
  X.grp = grp; X.queue = xQueue();
  if (!X.queue.length){ toast('이 조건에 맞는 문제가 없습니다.'); return; }
  X.i = 0; X.picked = null; X.shown = false; X.res = []; X.sess = true; X.done = false; drawX(); window.scrollTo(0, 0);
}
drawXHome = function(){
  _drawXHome();                                           /* 원래 화면을 한 번 그려 안내 문구를 가져온다 */
  const notes = $$('#p-exam > p.small.mute').map(n => n.outerHTML).join('');
  const all = D.exam, done = all.filter(e => exRec(e.id)).length, wr = all.filter(exWrong).length;
  const chip = (a, v, l, on) => `<button ${a}="${v}" aria-pressed="${!!on}">${l}</button>`;
  const card = (grp, title, pool, icon) => {
    const d = pool.filter(e => exRec(e.id)).length, w = pool.filter(exWrong).length, n = xCount(grp);
    return `<div class="pk"><div class="pk-m"><b>${icon || ''}${esc(title)}</b>
      <span class="small mute">${pool.length}문제 · 푼 ${d} · 오답 ${w}</span>
      <div class="bar" style="height:6px"><i style="width:${pct(d, pool.length)}%"></i></div></div>
      <button class="b-red" data-xstart="${grp}" ${n ? '' : 'disabled'}>풀기${n ? ' (' + n + ')' : ''}</button></div>`;
  };
  $('#p-exam').innerHTML = `
  <h2>기출·오답 문제 <span class="mute small">푼 ${done} / ${all.length} · 오답노트 ${wr}</span></h2>
  <div class="cs-box">
    <div class="cs-row"><span class="cs-lab">방식</span><div class="cs">${[['order','번호 순서'],['rand','무작위'],['new','안 푼 문제만']].map(m => chip('data-xmode', m[0], m[1], X.mode === m[0])).join('')}</div></div>
    <div class="cs-row"><span class="cs-lab">유형</span><div class="cs">${[['','전체'],['mc','객관식·OX'],['sa','주관식'],['bl','빈칸']].map(m => chip('data-xkind', m[0], m[1], (X.kind || '') === m[0])).join('')}</div></div>
  </div>
  <p class="small mute" style="margin:8px 0">번호를 누르면 바로 채점되고, 틀린 문제는 오답노트에 쌓입니다. 오답노트에서 다시 맞히면 빠집니다.</p>
  <div class="pk-grid">${card('wrong', '오답노트 · 틀린 문제만', all.filter(exWrong), '📕 ')}
  ${XG.map(([g, l]) => card(g, l.replace(/^📕 /, ''), all.filter(e => e.grp === g))).join('')}
  ${card('all', '전체', all)}</div>
  ${notes}`;
};
$('#p-exam').addEventListener('click', e => {
  const s = e.target.closest('[data-xstart]'); if (s){ xStart(s.dataset.xstart); return; }
  const m = e.target.closest('[data-xmode]'); if (m){ X.mode = m.dataset.xmode; drawXHome(); return; }
  const k = e.target.closest('[data-xkind]'); if (k){ X.kind = k.dataset.xkind; drawXHome(); }
});

/* ═════════ 🕳 뻥뚫: 난이도·빈칸 수를 고르고 조문의 빈칸을 직접 채운다 ═════════ */
const BT = Object.assign({law:'조직법', topic:'0', lv:2, max:10, md:'type', cnt:10, ord:'weak', ch:0, shuf:1}, S.btp || {},
  {sess:false, done:false, queue:[], i:0, res:[], checked:false, salts:{}});
const btRec = id => (S.bt && S.bt[id]) || null;
/* 실전 정답률: 신규 기록은 eff, 레거시 다회 반복 기록은 누적률·최근률 평균 상한으로 과대평가 방지 */
function btScore(r){
  if (!r || !r.tot) return null;
  if (typeof r.eff === 'number') return r.eff;
  const cum = r.ok / r.tot;
  const last = typeof r.last === 'number' ? r.last : cum;
  return r.n > 1 ? Math.min(last, cum * 0.5 + last * 0.5) : last;
}
/* 숙달 판정: 실전 90% 이상 + 신규 기록은 초성 없는 직접 쓰기(clean) 90% 이상 */
function btMastered(r){
  const sc = btScore(r);
  if (sc === null || sc < 0.9) return false;
  if (typeof r.eff === 'number') return typeof r.clean === 'number' && r.clean >= 0.9;
  return true;
}
const btPrefs = () => { S.btp = {law:BT.law, topic:BT.topic, lv:BT.lv, max:BT.max, md:BT.md, cnt:BT.cnt, ord:BT.ord, ch:BT.ch, shuf:BT.shuf}; save(); };
const LVD = {1:['쉬움', '숫자·주체(기관·장관)만 가립니다.'], 2:['보통', '숫자·주체에 승인·의결 같은 동사까지 가립니다.'], 3:['어려움', '조사·접속어만 남기고 낱말을 가립니다.']};
const btNorm = s => String(s).replace(/\s+/g, '');
function btTopics(law){
  const out = [{v:'0', l:'전체 조문'}];
  if (!BASE_LAWS.includes(law)){ const ix = LAW_INDEX.find(x => x.law === law); (ix ? ix.chapters : []).forEach(c => out.push({v:'c' + c.i, l:c.title})); return out; }
  if (law !== '운영규정') Object.keys(D.topics).filter(k => +k < 11).forEach(k => out.push({v:k, l:tl(k) + ' ' + D.topics[k]}));
  else GROUPS.filter(g => g.lawName === law).forEach(g => {
    out.push({v:g.id, l:g.label.replace(/^\S+\s/, '').replace(/\s*\(.*$/, '') + ' 전체', g:1});
    g.topics.forEach(k => out.push({v:String(k), l:tl(k) + ' ' + D.topics[k]}));
  });
  return out;
}
const _lv3Cache = new Map();
function lv3Count(a){
  const k = artId(a);
  if (!_lv3Cache.has(k)){
    const r = document.createElement('div'); r.innerHTML = a.html;
    $$('.b', r).forEach(b => b.replaceWith(document.createTextNode(b.textContent)));
    r.normalize();
    clozeIn(r, 3, true);
    _lv3Cache.set(k, $$('.b', r).length);
  }
  return _lv3Cache.get(k);
}
const _voidCache = new Map();
function btArtVoid(a){
  if (!a || a.type !== 'a') return true;
  const k = artId(a);
  if (!_voidCache.has(k)){
    const r = document.createElement('div'); r.innerHTML = a.html || '';
    $$('.amend', r).forEach(x => x.remove());
    const t = r.textContent.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, '');
    _voidCache.set(k, !t || /^<?삭제>?(?:<[^>]*>)?$/.test(t));
  }
  return _voidCache.get(k);
}
const btSkipped = id => !!(S.btSkip && S.btSkip[id]);
function btExcluded(a){
  if (!a || a.type !== 'a') return true;
  const id = artId(a);
  if (btSkipped(id)) return true;
  if (typeof rdOff === 'function' ? rdOff(a) : (typeof rdSkip === 'function' && rdSkip(id))) return true;
  return btArtVoid(a);
}
const blankCount = (a, lv) => lv === 3 ? lv3Count(a) : (a.html.match(/class="b b1"/g) || []).length + (lv === 2 ? (a.html.match(/class="b b2"/g) || []).length : 0);
function btCands(){ return D.articles.filter(a => a.type === 'a' && a.law === BT.law && inTopic(a, BT.topic) && !btExcluded(a) && blankCount(a, BT.lv) > 0); }
const btShuffle = arr => { const q = arr.slice(); for (let i = q.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; } return q; };
function btPick(){
  let c = btCands();
  if (BT.ord === 'rand') c = btShuffle(c);
  else if (BT.ord === 'weak'){ const k = a => { const s = btScore(btRec(artId(a))); return s === null ? -1 : s; }; c = c.map((a, i) => [a, i]).sort((x, y) => k(x[0]) - k(y[0]) || x[1] - y[1]).map(x => x[0]); }
  return BT.cnt ? c.slice(0, BT.cnt) : c;
}
/* 가리기 ②·③ 공통: 조사·어미는 남기고 낱말을 빈칸으로 만든다.
   ② = 표시된 핵심어 + 숫자 + 나머지 낱말 약 30%   ③ = 숫자 + 나머지 낱말 약 65% (전부 가리지 않음)
   별표 표 칸은 낱말마다 끊지 않고 칸 안의 한 줄('1. ' 같은 번호는 남김)을 한 빈칸으로 가린다. 머리 행은 그대로 둔다.
   어떤 낱말을 가릴지는 글자로 정해지므로 다시 그려도 같은 자리가 가려진다. */
const CK_KEEP = new Set([
  '경우','다음','해당','등','수','때','것','바','위','각호','같은','관한','대한','따른','의한','위한',
  '따라','의하여','위하여','대하여','관하여','정하는','정한','하는','하고','하며','하거나','있는','없는',
  '이러한','그러한','어떠한','그밖에','밖의','그','이','다른','삭제','해당하','비고',
  '위해','위해서','위해서는','대해','대해서','대해서는','관해','관해서','관해서는',
  '인하여','인한','인해','따라서','따르면','따라야','불구하고','불구','불과','비롯','비롯하여',
  '이러','그러','저러','어떠','아니','관련','필요','불필요','가능','불가능','용이','부득이','의거',
  '내지','항상','마찬가지','반면','적어도','라고','해서','하되','크게','같이','없이',
  '모든','각각','기타','따로','어느','하나','이를','이에','이와','그러나','또한','본','동',
  '이상','이하','이내','미만','초과','최대','최소','정도','바와','안에','앞서','심지어',
  '사항','내용','사실','부분','상황','이유','때문','형태','항목','조항','전항','전호','당해','각종','별표','규정',
  '다만','이들','특히','등에','등의','등을','등이','등은','이란','그밖','밖','밖에','외에','이외','그외','서로','매우','가장','이미','다시',
  '사람들','각','및','또는','해당하는','필요한','경우에는','때에는','바에','하기','하게','중인','둔다',
  '자가','자에','자로','자와','것이','것도','것과','것에','때에','때와','때만','수도','수가','수에',
  '내에','전에','후에','후가','중에','위에','위와','앞에','속에','간에','하에','시에','시와','말에','데에','대로','곳에','함에','등과','뿐만','만에','되나',
  '호에','호와','목에','항에','항의','부에','구에','번에','월에','주에','개로','명의','명이','그에','그가','이로','이가','이나','누가','새로','주로','많이','바로',
  '점이','점과','점에','쪽과','쪽에','예가','예로','일이','날이','날로','장이','장과','법에','법과','법이','직에','직과','원에','사에','사의','형이','형과','군에','군과','죄로','죄와','병에','손에','답이'
]);
const CK_JOSA = /^(?:으로서|으로써|으로부터|에게서|이라고|라고|이라는|라는|이라도|라도|이라면|이라서|에서는|에서도|에서의|에서만|으로는|으로도|까지는|부터는|까지의|으로의|로부터의|에게로의|에게는|에서|에게|으로|로서|로써|로부터|까지|부터|보다|마다|조차|이나|이고|이며|이라|이란|에는|에도|에의|와의|과의|에만)$/;
const PA2_EX = /(로서|로써|로부터|으로서|으로써|으로부터|에게서|이라고|라고|에서는|에서도|에서의|에서만|으로는|으로도|까지는|부터는|까지의|으로의|로부터의|에게로의|에게는|에서|에게|으로|까지|부터|보다|마다|조차|이나|이고|이며|이라|에는|에도|에의|와의|과의|에만|이란)$/;
const PA1_EX = /[은는이가을를의에로도만과와나]$/;
const NOUN_END_EX = /((?<!^의)결과|평가|인가|(?<!군|부)대가|단가|협의|합의|(?<!양)심의|논의|보고|신고|통고|공고|고지|정도|제도|한도|강도|미만|차이|사이|나이|없이|같이|휴가|연가|병가|공가|국가|전문가|연도|태도|속도|온도|경로|효과|(?:업무|근무|경영|추진|운영|연구|사업)성과|주의|대표자회의|적십자회의|외교회의|지도)$/;
const NOUN_HAN_HAL = /(제한|기한|권한|연한|시한|상한|하한|관할|분할|역할)$/;
const NOUN_HA2 = /^(이하|지하|각하|저하|인하|부하|산하|관하|낙하|휘하|천하)/;
const NOUN_DANG_STEM = /(?:부당|정당|타당|상당|적당|합당|담당|해당|충당|감당|배당|할당)$/;
const DERIV2 = /^([가-힣]{2,}?)((?:당하|시키|하|되)(?:였|었)(?:으며|으나|으면|으니|으므로|으면서|어서|아서|어야|아야|도록|거나|는지|는데|지만|며|고|면|나|게|지|다|던|을|은)|(?:당하|시키|하|되)(?:여야|아야|어야)(?:한다|된다)?|(?:당하|시키|하|되)(?:으며|으나|으면|으니|으므로|으면서|어서|아서|여서|도록|고자|거나|든지|는지|는데|지만|므로|면서|더라도|하게하지|다고|기|게|고(?:는|도|만)?|나|는|니|다|던|되|면|며|자|지|여|어|아)|(?:한다|된다|시킨다|당한다|한다고|된다고|당한다고|했다|됐다|시켰다|당했다|해서|돼서|시켜서|당해서|해야|돼야|시켜야|당해야|하여|되어|시켜|당하여|시킨|당한|시킬|당할|시킴|당함)|(?:받아야|받도록|받는다|받았다|받으며|받으나|받으면|받았|받아|받은|받는|받을|받고|받지|받게|받음|받기)|(?:이다|있다|없다))$/;
const DERIV_MOD = /^([가-힣]{2,}?)(된|될|한|할)$/;
const DERIV1 = /^[가-힣](?:하|되|시키)(?:였|었)?(?:으며|으나|으면|으니|으므로|으면서|어서|아서|여서|어야|아야|여야|도록|고자|거나|든지|는지|는데|지만|므로|면서|더라도|며|고|면|나|게|지|니|자|야|어|아|여|는|다|던|기|되)$|^[가-힣](?:한다|된다|했다|됐다|해서|돼서|해야|돼야|하여|되어|할|한|된|될)$/;
/* 기출 빈칸과 무관한 순수 용언·서술어·연결어미·보조용언 제외 */
const RAW_VERB = /(?:으며|으나|으면|으니|으므로|으면서|어서|아서|여서|어야|아야|여야|도록|고자|거나|든지|는지|는데|은데|지만|므로|면서|더라도|다고|라고|냐고|자고|(?:어서|아서|여서|하고|되고|하여|되어)(?:의|는|도|만)|있어서의|되어서는|하여서는|아니하고는|하였을|못하였을|하지|받지|되지|않지|있지|없지|갖지|미치지|하고|되고|받고|않고|있고|없고|갖고|하며|되며|않으며|있으며|없으며|누며|하는|되는|받는|않는|있는|없는|한다|된다|있다|없다|이다|않다|같다|해야|여야|받아|받은|받을|지고|지며|지나|지면|지게|지지|지는|진다|졌다|져서|져야|어지|아지|여지|해지|려지|켜지|워지|러지|나누어|걸쳐|얻어|들어|갖추어|담고|띠지|알리고|보여주고|알게|아니고|않은|않을|못한|못할)$|^(?:있|없|않|갖|받|얻|따르|따라|미치|나누|걸치|걸쳐|다하|다할|열리|닫히|쓰이|보이|불리|느끼|살피|지니|내리|올리|바꾸|바뀌|다루|이루|치르|부르|모르|고르|오르|흐르)(?:고|며|면|나|게|지|는|은|을|어|아|여|야|다|던|었|았|였|으|인|일|임|기|자|니)[가-힣]*$/;
const CK_VERB = RAW_VERB;
split3 = function(t){
  if (CK3.has(t) || CK_KEEP.has(t)) return null;
  let m;
  if ((m = t.match(DERIV2))){
    let r = m[1], suf = m[2];
    if (suf[0] === '당' && NOUN_DANG_STEM.test(r + '당')){ r += '당'; suf = suf.slice(1); }
    return (!r || r.length < 2 || CK_KEEP.has(r)) ? null : [r, suf];
  }
  if (!NOUN_HAN_HAL.test(t) && (m = t.match(DERIV_MOD))){
    const r = m[1];
    return (!r || r.length < 2 || CK_KEEP.has(r)) ? null : [r, m[2]];
  }
  if (!NOUN_HA2.test(t) && DERIV1.test(t)) return null;
  if (RAW_VERB.test(t)) return null;
  if ((m = t.match(PA2_EX)) && t.length > m[1].length){
    const r = t.slice(0, -m[1].length);
    return CK_KEEP.has(r) ? null : [r, m[1]];
  }
  if (t.length === 2 && /[의을를은는]$/.test(t) && !TWO_NOUN.has(t)) return [t[0], t[1]];
  if (t.length >= 3 && !NOUN_END_EX.test(t) && PA1_EX.test(t)){
    const r = t.slice(0, -1);
    return CK_KEEP.has(r) ? null : [r, t.slice(-1)];
  }
  return [t, ''];
};
const CZ_RATE = {2: 30, 3: 65};
const CK_REF = /^제\d+(?:조|항|호|장|절|관)/;
const CK_ORG = /(장관|회장|총장|기관장|위원장|위원회|총회|이사회|이사|감사|원장|본부장|본부|지사|사무처|의장|국장|부장|팀장|대표|국가|정부|체약국|당사국|당사자|국제적십자위원회|적십자사|적신월사|연맹|재판소|안전보장이사회|유엔|ICRC|IFRC)$/;
const CK_LOW = new Set([
  '포함','수행','적용','발생','사용','인정','제공','실시','구분','운영','처리','진행','유지','확보','요구',
  '행위','행동','사람','일부','특정','일반','조치','사유','대상','범위','기준','절차','목적','관계'
]);
const CK_SKIP_LINE = /^\s*(?:\[(?:별표|인사서식|비고|(?:본조|제목|전문|일부)?(?:개정|신설|삭제|폐지|종전|이동))|(?:[①-⑳]|\d+(?:-[A-Za-z0-9]+|의\d+)?\.|[가-하]\.)?\s*<?삭제>?(?:\s*(?:<[^>]*>|\[[^\]]*\]|\([^)]*\)))*\s*$)/;
const CK_URL_RE = /^(?:https?:\/\/|www\.)|^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+\.(?:kr|org|com|net|int|edu|gov|ch)$/i;
let CZ_SALT = '';   /* 뻥뚫 🔴: 조문마다 세션 단위로 바뀌는 값 — 비어 있으면 늘 같은 자리 */
function czHash(str){ str += CZ_SALT; let h = 2166136261; for (let i = 0; i < str.length; i++){ h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % 100; }
function czSpan(txt){ const b = document.createElement('span'); b.className = 'b b3'; b.textContent = txt; return b; }
function clozeIn(root, lv, all){
  lv = +lv || 3; const rate = all ? 100 : (CZ_RATE[lv] || 65);
  /* 표 칸: 줄 단위로 가린다 */
  $$('td', root).forEach(td => {
    if (td.closest('[data-nocloze]')) return;
    const tw = td.closest('.tw'), prev = tw && tw.previousElementSibling;
    if (prev && prev.matches('.chap') && /분사무소 설치 현황/.test(prev.textContent)) return;
    const tr = td.parentElement, tb = tr && tr.parentElement;
    if (tb && tb.firstElementChild === tr) return;
    const w = document.createTreeWalker(td, NodeFilter.SHOW_TEXT), nodes = [];
    while (w.nextNode()){ const n = w.currentNode; if (!n.parentElement.closest('.b, .xr, .xr-ext, .amend')) nodes.push(n); }
    const TD_LEAD_JOSA = /^((?:으로서|으로써|으로부터|에게서|이라고|라고|에서는|에서도|에서의|에서만|으로는|으로도|까지는|부터는|까지의|으로의|로부터의|에게로의|에게는|에서|에게|으로|로서|로써|로부터|까지|부터|보다|마다|조차|에는|에도|에의|와의|과의|에만|은|는|이|가|을|를|의|에|로|도|만|과|와|나|당)(?:[\s,.)·•]+|$))/;
    const TD_SKIP_PHRASE = /^(?:인|한|된|할|될|하는|되는|있는|없는)\s*(?:경우|때|것|바|자|사람)$/;
    nodes.forEach((n, k) => {
      let raw = n.nodeValue, lead = '';
      const ps = n.previousSibling;
      if (ps && ps.nodeType === 1 && ps.matches('.b, .xr, .xr-ext')){
        const jm = raw.match(TD_LEAD_JOSA);
        if (jm){ lead = jm[1]; raw = raw.slice(lead.length); }
      }
      const m = raw.match(/^(\s*(?:\d+\.\s*|[가-하]\.\s*|[○●◎※•·\-→]\s*)?)(.*?)(\s*)$/s); if (!m || !/[가-힣0-9]/.test(m[2]) || /^<?삭제>?(?:\s*<[^>]*>)?$/.test(m[2])) return;
      const num = /\d/.test(m[2]);
      if (!num){
        const core = m[2].replace(/^[\s,.)·•:;—\-]+|[\s,.)·•:;—\-]+$/g, '');
        if (core.length < 2 || CK_JOSA.test(core) || CK_KEEP.has(core) || TD_SKIP_PHRASE.test(core)) return;
      }
      if (!all && !(num && lv === 3) && czHash(m[2] + '|' + k) >= (lv === 3 ? 75 : 40)) return;
      const f = document.createDocumentFragment();
      if (lead || m[1]) f.appendChild(document.createTextNode(lead + m[1]));
      f.appendChild(czSpan(m[2])); if (m[3]) f.appendChild(document.createTextNode(m[3]));
      n.parentNode.replaceChild(f, n);
    });
  });
  /* 본문 줄: 낱말 단위 */
  let k = 0;
  const seen = new Map();
  $$('.ln', root).forEach(el => {
    if (el.closest('.chap') || CK_SKIP_LINE.test(el.textContent)) return;
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [];
    while (w.nextNode()){ const n = w.currentNode; if (!n.parentElement.closest('.b, .xr, .xr-ext, .amend, td, .lno')) nodes.push(n); }
    nodes.forEach(n => {
      const t = n.nodeValue, re = /(?:https?:\/\/|www\.)[A-Za-z0-9._~:/?#[\]@!$&*+,;=%-]+|[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+\.(?:kr|org|com|net|int|edu|gov|ch)\b|<(?:(?:본조|제목|전문|일부)?(?:개정|신설|삭제|폐지|종전|이동)[^<>]*|\d{4}\.\s*\d{1,2}[^<>]*)>|\[(?:본조|제목|전문|일부)?(?:개정|신설|삭제|폐지|종전|이동)[^\]]*\]|\d{4}\.\s*\d{1,2}\.\s*\d{1,2}\.?|「[^」]+」|[가-힣A-Za-z0-9]+/g; let m, last = 0, hit = false; const out = document.createDocumentFragment();
      while ((m = re.exec(t))){
        if (m[0][0] === '<' || m[0][0] === '[' || /^\d{4}\.\s*\d{1,2}\./.test(m[0]) || CK_URL_RE.test(m[0])) continue;
        if (m[0][0] === '「'){   /* 법령 이름은 「 」 안 전체가 한 낱말 (직원 운영규정) */
          const nm = m[0].slice(1, -1);
          if (!all && czHash(nm + '|' + (k++)) >= rate) continue;
          out.appendChild(document.createTextNode(t.slice(last, m.index) + '「')); out.appendChild(czSpan(nm)); out.appendChild(document.createTextNode('」'));
          last = re.lastIndex; hit = true; continue;
        }
        if (CK_JOSA.test(m[0])) continue;   /* 에서·으로 같은 조사만 따로 떨어진 것은 가리지 않는다 */
        if (/^\d+$/.test(m[0]) && /^[-.)]/.test(t.slice(re.lastIndex, re.lastIndex + 1))) continue;
        const sp = split3(m[0]); if (!sp || !sp[0] || CK_KEEP.has(sp[0]) || CK_REF.test(sp[0])) continue;
        const wd = sp[0], num = /\d/.test(wd);
        if (!num && (wd.length < 2 || CK_VERB.test(wd))) continue;
        const dup = seen.get(wd) || 0;
        if (!num && dup >= 2) continue;
        const wRate = num ? 100
          : CK_ORG.test(wd) ? (lv === 2 ? 75 : 90)
          : CK_LOW.has(wd) ? (lv === 2 ? 0 : 20)
          : wd.length >= 3 ? (lv === 2 ? 55 : 80)
          : (lv === 2 ? 35 : 65);
        const effRate = num ? 100 : (dup ? Math.round(wRate * 0.4) : wRate);
        if (!all && !num && czHash(wd + '|' + (k++)) >= effRate) continue;
        seen.set(wd, dup + 1);
        out.appendChild(document.createTextNode(t.slice(last, m.index)));
        out.appendChild(czSpan(wd));
        if (sp[1]) out.appendChild(document.createTextNode(sp[1]));
        last = re.lastIndex; hit = true;
      }
      if (hit){ out.appendChild(document.createTextNode(t.slice(last))); n.parentNode.replaceChild(out, n); }
    });
  });
}
function btBuild(a){
  const root = document.createElement('div'); root.innerHTML = a.html;
  $$('.b', root).forEach(b => {
    const t = b.classList.contains('b1') ? 1 : b.classList.contains('b2') ? 2 : 0;
    const keep = BT.lv === 1 ? t === 1 : BT.lv === 2 ? t > 0 : false;
    if (!keep) b.replaceWith(document.createTextNode(b.textContent));
  });
  root.normalize();
  if (BT.lv === 3){ clozeIn(root); if (!$$('.b', root).length) clozeIn(root, 3, true); }
  let bl = $$('.b', root);
  if (BT.max > 0 && bl.length > BT.max){
    const keep = new Set(btShuffle(bl.map((_, i) => i)).slice(0, BT.max));
    bl.forEach((b, i) => { if (!keep.has(i)) b.replaceWith(document.createTextNode(b.textContent)); });
    bl = bl.filter((_, i) => keep.has(i));
  }
  bl.forEach(b => {
    const ans = b.textContent, n = [...ans].length;
    if (BT.md === 'type'){
      const inp = document.createElement('input'); inp.type = 'text'; inp.className = 'bt-in'; inp.dataset.ans = ans;
      inp.style.width = Math.max(3.4, n * 1.05 + 1.6) + 'em'; inp.autocomplete = 'off'; inp.spellcheck = false; inp.setAttribute('aria-label', '빈칸');
      if (BT.ch){ inp.placeholder = czCho(ans); inp.dataset.hinted = '1'; }
      b.replaceWith(inp);
    } else {
      const s = document.createElement('span'); s.className = 'bt-tap'; s.dataset.ans = ans; s.textContent = ans; b.replaceWith(s);
    }
  });
  return root;
}
const BT_PRESETS = [{k:'subj', l:'🎯 주관식 실전', lv:2, ord:'weak', shuf:1}, {k:'num', l:'🔢 숫자·주체', lv:1, ord:'weak', shuf:1}];
function drawBtHome(){
  const topics = btTopics(BT.law);
  if (!topics.some(t => t.v === BT.topic)) BT.topic = '0';
  const cands = btCands();
  const lawArtsAll = D.articles.filter(a => a.type === 'a' && a.law === BT.law && !btExcluded(a) && blankCount(a, 3) > 0);
  let seen = 0, mastered = 0, effSum = 0;
  lawArtsAll.forEach(a => {
    const r = btRec(artId(a)), sc = btScore(r);
    if (r && r.tot > 0){ seen++; effSum += sc || 0; if (btMastered(r)) mastered++; }
  });
  const avgPct = lawArtsAll.length ? Math.round((effSum / lawArtsAll.length) * 100) : 0;
  const chip = (a, v, l, on) => `<button ${a}="${esc(v)}" aria-pressed="${!!on}">${esc(l)}</button>`;
  const weak = D.articles.filter(a => {
    if (a.type !== 'a' || btExcluded(a) || blankCount(a, 3) <= 0) return false;
    const sc = btScore(btRec(artId(a)));
    return sc !== null && sc < 0.7;
  });
  const hintWeak = weak.filter(a => { const r = btRec(artId(a)); return r && r.h === 1 && !btMastered(r); }).length;
  const skippedArts = D.articles.filter(a => a.type === 'a' && a.law === BT.law && btSkipped(artId(a)) && !btArtVoid(a));
  $('#p-bt').innerHTML = `
  <h2>🕳 뻥뚫 <span class="mute small">조문의 빈칸을 직접 채워 외웁니다</span></h2>
  <div class="bt-grid"><div class="bt-l">
  <div class="seg seg-scroll">${LAW_LIST.map(l => `<button data-bl="${l}" aria-pressed="${BT.law === l}">${l}</button>`).join('')}</div>
  <div class="cs-box" style="margin-top:10px">
    <div class="cs-row" id="bt-presets"><span class="cs-lab">실전</span><div class="cs">${BT_PRESETS.map(p => chip('data-btpre', p.k, p.l, BT.lv === p.lv && BT.ord === p.ord && BT.shuf === p.shuf)).join('')}</div></div>
    <div class="cs-row"><span class="cs-lab">범위</span><div class="cs">${topics.map(t => chip('data-btt', t.v, t.l, BT.topic === t.v)).join('')}</div></div>
    <div class="cs-row"><span class="cs-lab">난이도</span><div class="cs">${[1, 2, 3].map(l => chip('data-lv', l, (l === 1 ? '🟢 ' : l === 2 ? '🟡 ' : '🔴 ') + LVD[l][0], BT.lv === l)).join('')}</div></div>
    <div class="cs-row"><span class="cs-lab">빈칸 수</span><div class="cs">${[[5, '조문당 5개'], [10, '10개'], [20, '20개'], [0, '전부']].map(m => chip('data-max', m[0], m[1], BT.max === m[0])).join('')}</div></div>
    <div class="cs-row"><span class="cs-lab">방식</span><div class="cs">${[['type', '✍️ 직접 쓰기'], ['tap', '👆 눌러서 확인']].map(m => chip('data-md', m[0], m[1], BT.md === m[0])).join('')}</div></div>
    <div class="cs-row"><span class="cs-lab">초성</span><div class="cs">${[[0, '숨김'], [1, '처음부터 보이기']].map(m => chip('data-ch', m[0], m[1], BT.ch === m[0])).join('')}</div></div>
    <div class="cs-row"><span class="cs-lab">조문 수</span><div class="cs">${[[5, '5개'], [10, '10개'], [20, '20개'], [0, '전부']].map(m => chip('data-cnt', m[0], m[1], BT.cnt === m[0])).join('')}</div></div>
    <div class="cs-row"><span class="cs-lab">빈칸 자리</span><div class="cs">${[[1, '🔀 매번 바꾸기'], [0, '고정']].map(m => chip('data-shuf', m[0], m[1], BT.shuf === m[0])).join('')}</div></div>
    <div class="cs-row"><span class="cs-lab">순서</span><div class="cs">${[['weak', '약한 것 먼저'], ['num', '번호순'], ['rand', '무작위']].map(m => chip('data-ord', m[0], m[1], BT.ord === m[0])).join('')}</div></div>
  </div>
  </div><div class="bt-r">
  <p class="small mute" style="margin:8px 0"><b>${LVD[BT.lv][0]}</b> · ${LVD[BT.lv][1]} 출제 가능 ${cands.length}개 조문 · 푼 ${seen} · 숙달 ${mastered}${seen ? ` · 실전 ${avgPct}%` : ''}</p>
  <button class="b-red" id="bt-start" ${cands.length ? '' : 'disabled'}>시작 (${Math.min(cands.length, BT.cnt || cands.length)}개 조문)</button>
  ${weak.length ? `<div class="card"><b>⚠️ 실전 정답률 70% 미만 조문 ${weak.length}개</b><p class="small mute" style="margin:4px 0 0">${hintWeak ? `초성 의존 ${hintWeak}개 포함 · ` : ''}초성 힌트(50% 반영)·재도전·당일 반복은 바로 100%가 되지 않습니다. 순서를 '약한 것 먼저'로 두면 이 조문부터 나옵니다.</p></div>` : ''}
  ${skippedArts.length ? `<details class="card bt-skip-card"><summary><b>✓ 뻥뚫 제외 조문 ${skippedArts.length}개</b> <span class="small mute">눌러서 다시 포함</span></summary><div class="cs" style="margin-top:8px">${skippedArts.map(a => `<button type="button" data-btunskip="${esc(artId(a))}">${esc(nl(a.no))}${a.title ? ' ' + esc(a.title.slice(0, 12)) : ''} ↩</button>`).join('')}</div><div class="row" style="margin-top:8px"><button type="button" class="b-line" id="bt-unskip-all">이 법령 모두 다시 포함</button></div></details>` : ''}</div></div>`;
}
function drawBt(){
  if (!BT.sess) return drawBtHome();
  if (BT.done) return drawBtEnd();
  let a = null, root = null, n = 0;
  while (BT.i < BT.queue.length){
    const cand = BT.queue[BT.i];
    if (btExcluded(cand)){ BT.i++; continue; }
    const r = btBuild(cand), cnt = $$('[data-ans]', r).length;
    if (cnt <= 0){ BT.i++; continue; }
    a = cand; root = r; n = cnt; break;
  }
  if (!a){
    if (BT.res.length){ BT.done = true; return drawBtEnd(); }
    BT.sess = false; toast('출제할 조문이 없습니다.'); return drawBtHome();
  }
  BT.checked = false;
  $('#p-bt').innerHTML = `
  <div class="row"><span class="mute small grow">${BT.i + 1} / ${BT.queue.length} · ${LVD[BT.lv][0]} · 빈칸 ${n}개</span><button class="b-line" id="bt-end">끝내기</button></div>
  <div class="bar" style="margin:6px 0"><i style="width:${pct(BT.i, BT.queue.length)}%"></i></div>
  <div class="card">
    <div class="art-h"><span class="badge">${esc(a.law)}</span><span class="no">${esc(nl(a.no))}</span><span class="tt">${esc(a.title || '')}</span><button type="button" class="bt-sk-now" id="bt-skip-art" title="너무 쉬워서 앞으로 뻥뚫에서 제외" aria-label="이 조문 뻥뚫에서 제외">✓ 쉬움·제외</button></div>
    <div class="bt-art" id="bt-art"></div>
    <div id="bt-res"></div>
    <div class="row" id="bt-act">${BT.md === 'type'
      ? '<button class="b-line" id="bt-hint">초성 힌트</button><button class="b-red" id="bt-check">채점</button>'
      : '<span class="small mute grow">빈칸을 눌러 정답을 확인한 뒤 스스로 채점하세요.</span><button class="b-red" id="bt-ok">모두 맞혔다 ✅</button><button class="b-line" id="bt-no">틀렸다 ❌</button>'}</div>
  </div>`;
  $('#bt-art').appendChild(root);
}
function btRecord(ok, tot, meta){
  const a = BT.queue[BT.i], id = artId(a), r = btRec(id) || {n:0, ok:0, tot:0};
  if (tot > 0){
    const m = meta || {};
    const md = m.md || BT.md, lv = m.lv || BT.lv;
    const retry = typeof m.retry === 'boolean' ? m.retry : !!(BT.only && BT.only[id]);
    const hinted = typeof m.hinted === 'number' ? m.hinted : (BT.ch ? tot : 0);
    const hintedOk = typeof m.hintedOk === 'number' ? m.hintedOk : (BT.ch ? ok : 0);
    const cleanOk = Math.max(0, ok - hintedOk);
    const raw = ok / tot;
    const cur = md === 'type' ? (cleanOk + hintedOk * 0.5) / tot : raw * 0.7;
    const prevEff = btScore(r);
    const now = Date.now();
    const sameDay = !!(r && r.t && (now - r.t) < 20 * 3600e3);
    const round3 = v => Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000;
    let eff;
    S.bt = S.bt || {};
    if (retry){
      /* 틀린 칸만 다시: 본 시도 실전 점수를 올리지 않고 재도전 횟수(rn)만 기록 */
      eff = round3(prevEff !== null ? prevEff : Math.min(cur, 0.5));
      S.bt[id] = {
        n: r.n || 0,
        ok: r.ok || 0,
        tot: r.tot || 0,
        last: eff,
        eff: eff,
        raw: typeof r.raw === 'number' ? r.raw : round3(raw),
        h: typeof r.h === 'number' ? r.h : (hinted > 0 ? 1 : 0),
        md: r.md || md,
        lv: r.lv || lv,
        rn: (r.rn || 0) + 1,
        clean: typeof r.clean === 'number' ? r.clean : -1,
        cOk: r.cOk || 0,
        cTot: r.cTot || 0,
        t: now
      };
    } else {
      const isClean = (md === 'type' && hinted === 0);
      if (prevEff === null){
        eff = cur;
      } else if (!isClean){
        if (cur > prevEff){
          eff = Math.min(cur, sameDay ? (prevEff * 0.5 + cur * 0.5) : (prevEff * 0.25 + cur * 0.75));
        } else {
          eff = raw < prevEff ? (prevEff * 0.5 + cur * 0.5) : prevEff;
        }
      } else {
        if (cur < prevEff){
          eff = prevEff * 0.3 + cur * 0.7;
        } else if (sameDay){
          eff = prevEff * 0.5 + cur * 0.5;
        } else {
          eff = (cur === 1 && prevEff >= 0.85) ? 1 : (prevEff * 0.2 + cur * 0.8);
        }
      }
      eff = round3(eff);
      S.bt[id] = {
        n: (r.n || 0) + 1,
        ok: (r.ok || 0) + ok,
        tot: (r.tot || 0) + tot,
        last: eff,
        eff: eff,
        raw: round3(raw),
        h: hinted > 0 ? 1 : 0,
        md: md,
        lv: lv,
        rn: r.rn || 0,
        clean: isClean ? round3(raw) : (typeof r.clean === 'number' ? r.clean : -1),
        cOk: (r.cOk || 0) + (isClean ? ok : 0),
        cTot: (r.cTot || 0) + (isClean ? tot : 0),
        t: now
      };
    }
    BT.res.push({id, ok, tot, raw: round3(raw), cur: round3(cur), eff, prev: prevEff, hinted, hintedOk, retry, sameDay, md});
    save();
  }
  BT.checked = true;
  $('#bt-act').innerHTML = `<button class="b-red" id="bt-next">${BT.i + 1 < BT.queue.length ? '다음 조문 ▶' : '결과 보기'}</button>`;
}
function btCheckNote(rec, ok, tot){
  if (!rec) return '';
  const ep = Math.round(rec.eff * 100);
  if (rec.retry) return ` · 틀린 칸 재도전 (실전 정답률 ${ep}% 유지)`;
  if (rec.hinted > 0) return ` · 초성 ${rec.hinted}칸 사용 → 실전 ${ep}% 반영`;
  if (rec.eff < rec.raw - 0.005) return ` · 실전 ${ep}% (당일 반복 점진 반영 · 다음 날 다시 맞히면 100%)`;
  if (ok === tot && rec.eff >= 0.995) return ` · 실전 100%`;
  return ` · 실전 ${ep}%`;
}
function btCheck(){
  if (BT.checked) return;
  const ins = $$('#bt-art .bt-in'); let ok = 0, hinted = 0, hintedOk = 0;
  ins.forEach(inp => {
    const good = btNorm(inp.value) === btNorm(inp.dataset.ans);
    const h = inp.dataset.hinted === '1';
    if (h) hinted++;
    inp.classList.add(good ? 'ok' : 'no'); inp.disabled = true;
    if (good){ ok++; if (h) hintedOk++; } else { const fx = document.createElement('span'); fx.className = 'bt-fix'; fx.textContent = inp.dataset.ans; (inp.closest('.slot-field') || inp).after(fx); }
  });
  const id = artId(BT.queue[BT.i]);
  btRecord(ok, ins.length, {hinted, hintedOk, retry: !!(BT.only && BT.only[id]), md: 'type', lv: BT.lv});
  const rec = BT.res[BT.res.length - 1];
  const sub = rec && !rec.retry && rec.hinted > 0 ? '<p class="small mute bt-tip" style="margin:6px 0 0">초성 없이 직접 맞혀야 실전 100%·숙달로 인정됩니다.</p>' : '';
  $('#bt-res').innerHTML = `<div class="${ok === ins.length ? 'note' : 'xex'}"><b>${ok} / ${ins.length}</b> ${ok === ins.length ? '모두 맞혔습니다 👏' : '· 틀린 칸의 정답을 초록색으로 표시했습니다.'}${btCheckNote(rec, ok, ins.length)}</div>${sub}`;
}
function drawBtEnd(){
  const tot = BT.res.reduce((s, r) => s + r.tot, 0), ok = BT.res.reduce((s, r) => s + r.ok, 0);
  const bad = BT.res.filter(r => r.ok < r.tot).map(r => D.articles.find(a => a.type === 'a' && artId(a) === r.id)).filter(Boolean);
  const hasRetry = BT.res.some(r => r.retry), hasHint = BT.res.some(r => r.hinted > 0), hasTap = BT.res.some(r => r.md === 'tap');
  const notes = [];
  if (hasHint) notes.push('초성 힌트 칸은 50% 반영');
  if (hasTap) notes.push('눌러서 확인은 최대 70% 반영');
  if (hasRetry) notes.push('틀린 칸 재도전은 실전 정답률에 합산하지 않음');
  $('#p-bt').innerHTML = `<h2>결과 ${ok} / ${tot} <span class="mute small">(${pct(ok, tot)}%) · ${BT.res.length}개 조문</span></h2>
  ${notes.length ? `<p class="small mute" style="margin:-4px 0 10px">${notes.join(' · ')}</p>` : ''}
  ${bad.length ? `<div class="card"><b>다시 볼 조문</b>${bad.map(a => { const r = BT.res.find(x => x.id === artId(a)); return `<div class="exrow"><span class="nm grow">${esc(a.law)} ${esc(nl(a.no))} ${esc(a.title || '')}</span><span class="mute small">${r.ok}/${r.tot}</span><button class="rc" data-goart="${esc(artId(a))}">원문</button></div>`; }).join('')}</div>` : '<div class="note">모두 맞혔습니다! 👏</div>'}
  <div class="row"><button class="b-red" id="bt-home">처음으로</button>${bad.length ? '<button class="b-line" id="bt-retry">틀린 조문만 다시</button>' : ''}</div>`;
}
const _drawBtHome = drawBtHome;
drawBtHome = function(){
  if (!lawReady(BT.law)){ lawLoading('#p-bt', BT.law, () => drawBtHome()); return; }
  _drawBtHome();
};
renderers.bt = function(){ BT.sess ? drawBt() : drawBtHome(); };
$('#p-bt').addEventListener('click', e => {
  const t = e.target, id = t.id, pick = (attr, fn) => { const b = t.closest('[' + attr + ']'); if (b){ fn(b.getAttribute(attr)); btPrefs(); drawBtHome(); return true; } };
  if (pick('data-btpre', v => { const p = BT_PRESETS.find(x => x.k === v); if (p){ BT.lv = p.lv; BT.ord = p.ord; BT.shuf = p.shuf; } })) return;
  if (pick('data-bl', v => { BT.law = v; BT.topic = '0'; })) return;
  if (pick('data-btt', v => { BT.topic = v; })) return;
  if (pick('data-lv', v => { BT.lv = +v; })) return;
  if (pick('data-max', v => { BT.max = +v; })) return;
  if (pick('data-md', v => { BT.md = v; })) return;
  if (pick('data-ch', v => { BT.ch = +v; })) return;
  if (pick('data-cnt', v => { BT.cnt = +v; })) return;
  if (pick('data-ord', v => { BT.ord = v; })) return;
  if (pick('data-shuf', v => { BT.shuf = +v; })) return;
  const unsk = t.closest('[data-btunskip]'); if (unsk){ const k = unsk.dataset.btunskip; if (S.btSkip) delete S.btSkip[k]; save(); drawBtHome(); return; }
  if (id === 'bt-unskip-all'){ if (S.btSkip) Object.keys(S.btSkip).forEach(k => { if (k.startsWith(BT.law + ':')) delete S.btSkip[k]; }); save(); drawBtHome(); return; }
  const ga = t.closest('[data-goart]'); if (ga){ showTab('read'); setTimeout(() => goRef('a|' + ga.dataset.goart), 60); return; }
  const tap = t.closest('.bt-tap'); if (tap){ tap.classList.toggle('rev'); return; }
  if (id === 'bt-skip-art'){
    const a = BT.queue[BT.i]; if (!a) return;
    S.btSkip = S.btSkip || {}; S.btSkip[artId(a)] = 1; save();
    BT.queue.splice(BT.i, 1);
    toast(`${a.law} ${nl(a.no)} 뻥뚫에서 제외했습니다.`);
    if (BT.i < BT.queue.length) drawBt();
    else if (BT.res.length){ BT.done = true; drawBtEnd(); }
    else { BT.sess = false; drawBtHome(); }
    window.scrollTo(0, 0);
    return;
  }
  if (id === 'bt-start'){ const q = btPick(); if (!q.length){ toast('출제할 조문이 없습니다.'); return; } BT.queue = q; BT.i = 0; BT.res = []; BT.sess = true; BT.done = false; drawBt(); window.scrollTo(0, 0); }
  else if (id === 'bt-hint') $$('#bt-art .bt-in:not(:disabled)').forEach(i => { if (!i.value){ i.placeholder = czCho(i.dataset.ans); i.dataset.hinted = '1'; } });
  else if (id === 'bt-check') btCheck();
  else if (id === 'bt-ok' || id === 'bt-no'){
    if (BT.checked) return;
    $$('#bt-art .bt-tap').forEach(s => s.classList.add('rev'));
    const n = $$('#bt-art .bt-tap').length, ok = id === 'bt-ok' ? n : 0, curId = artId(BT.queue[BT.i]);
    btRecord(ok, n, {hinted: 0, hintedOk: 0, retry: !!(BT.only && BT.only[curId]), md: 'tap', lv: BT.lv});
    const rec = BT.res[BT.res.length - 1];
    if (rec && $('#bt-res')){
      const ep = Math.round(rec.eff * 100);
      $('#bt-res').innerHTML = `<div class="${id === 'bt-ok' ? 'note' : 'xex'}"><b>${ok} / ${n}</b> ${id === 'bt-ok' ? `눌러서 확인 · 실전 ${ep}% 반영 (최대 70%)` : `틀렸다 표시 · 실전 ${ep}% 반영`}</div>${id === 'bt-ok' ? '<p class="small mute bt-tip" style="margin:6px 0 0">초성 없이 직접 써서 맞혀야 실전 100%·숙달로 인정됩니다.</p>' : ''}`;
    }
  }
  else if (id === 'bt-next'){ BT.i++; drawBt(); window.scrollTo(0, 0); }
  else if (id === 'bt-end'){ BT.done = true; drawBtEnd(); }
  else if (id === 'bt-home'){ BT.sess = false; drawBtHome(); }
  else if (id === 'bt-retry'){
    const q = BT.res.filter(r => r.ok < r.tot).map(r => D.articles.find(a => a.type === 'a' && artId(a) === r.id)).filter(Boolean);
    BT.queue = q; BT.i = 0; BT.res = []; BT.done = false; drawBt(); window.scrollTo(0, 0);
  }
});
$('#p-bt').addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target.classList.contains('bt-in')) return;
  e.preventDefault();
  const ins = $$('#bt-art .bt-in'), k = ins.indexOf(e.target);
  if (k >= 0 && k < ins.length - 1) ins[k + 1].focus(); else btCheck();
});

/* ═════════ 오늘: 지난 일정 접기 · 밀린 일 모으기 · 약점 기반 추천 ═════════ */
const _rToday = renderers.today;
renderers.today = function(){ _rToday(); try { todayEnhance(); } catch(e){ console.warn(e); } };
function todayEnhance(){
  const p = $('#p-today'), t = todayKey(); S.skip = S.skip || {};
  const idx = D.days.map((_, i) => i), firstUp = D.days.findIndex(d => d.date >= t);
  const pastIdx = idx.filter(i => D.days[i].date < t);
  const gstat = i => ({tot: D.days[i].goals.length, done: D.days[i].goals.filter((g, j) => S.checks[`d${i}.${j}`]).length});
  const late = []; pastIdx.forEach(i => { if (S.skip[i]) return; D.days[i].goals.forEach((g, j) => { if (!S.checks[`d${i}.${j}`]) late.push({i, j, g}); }); });
  const row = $$('.row', p).find(r => r.querySelector('[data-day]')); if (!row) return;
  const show = new Set(firstUp < 0 ? [] : idx.filter(i => i >= firstUp && i < firstUp + 7)); if (dayIdx !== null) show.add(dayIdx);
  row.innerHTML = [...show].sort((a, b) => a - b).map(i => `<button class="chip ${i === dayIdx ? 'on' : ''}" data-day="${i}">${esc(D.days[i].label)}${D.days[i].date === t ? ' · 오늘' : ''}</button>`).join('');
  /* 약점 기반 추천 */
  const wr = exWrongCount(), weakB = Object.values(S.bt || {}).filter(r => { const s = btScore(r); return s !== null && s < 0.7; }).length;
  const items = amendItems(), maxY = +items[0].latest.slice(0, 4), seenR = S.revSeen || {};
  const revNew = items.filter(it => +it.latest.slice(0, 4) >= maxY - 1 && !seenR[revKey(it)]).length;
  const st = cardStats(), weakT = Object.entries(st.byTopic).filter(([, o]) => o.right + o.wrong >= 3).map(([k, o]) => [k, pct(o.right, o.right + o.wrong)]).filter(x => x[1] < 70).sort((a, b) => a[1] - b[1]).slice(0, 2);
  const recs = [];
  if (wr) recs.push(['📕', `오답노트 <b>${wr}</b>문제`, '풀기', 'data-recx="1"']);
  if (weakB) recs.push(['🕳', `뻥뚫 정답률 낮은 조문 <b>${weakB}</b>개`, '뻥뚫', 'data-go="bt"']);
  if (weakT.length) recs.push(['🧠', '약한 주제 ' + weakT.map(([k, v]) => `${esc(D.topics[k])} ${v}%`).join(', '), '복습 카드', 'data-go="quiz"']);
  if (revNew) recs.push(['🆕', `확인 안 한 최근 개정 <b>${revNew}</b>건`, '보기', 'data-go="rev"']);
  const recHtml = `<div class="card rec-card"><b>🎯 오늘 추천</b>${recs.length ? recs.map(r => `<div class="rec"><span>${r[0]}</span><span class="grow">${r[1]}</span><button class="rc" ${r[3]}>${r[2]}</button></div>`).join('')
    : '<p class="small mute" style="margin:6px 0 0">아직 약점 기록이 없습니다. <b>🕳 뻥뚫</b>이나 <b>🗂 기출</b>을 한 번 풀면 여기에 복습할 것이 나타납니다.</p>'}</div>`;
  /* 밀린 일 카드는 걷어냈다(2026-12-01): 고정 일정에서 쌓이는 미완료는 공부 우선순위와 무관하게 수백 개로 불어나 의미가 없었다. 지난 일정은 아래 접힌 목록에서만 본다 */
  const lateHtml = '', _lateOld = false && late.length ? `<div class="card late-card"><div class="row"><b class="grow">⏰ 밀린 일 ${late.length}개</b><button class="rc" data-skipall="1">모두 건너뛰기</button></div>
    ${late.slice(0, 8).map(({i, j, g}) => `<label class="check"><input type="checkbox" data-chk="d${i}.${j}"><span>${g.tag ? `<span class="badge">${esc(g.tag)}</span>` : ''}${g.t} <span class="mute small">· ${esc(D.days[i].label)}</span></span></label>`).join('')}
    ${late.length > 8 ? `<p class="small mute" style="margin:6px 0 0">나머지 ${late.length - 8}개는 아래 '지난 일정'에서 날짜별로 볼 수 있습니다.</p>` : ''}</div>` : '';
  const skipN = pastIdx.filter(i => S.skip[i]).length;
  const pastHtml = pastIdx.length ? `<details class="card past-card"><summary><b>지난 일정 ${pastIdx.length}일</b> <span class="mute small">${skipN ? '건너뜀 ' + skipN + '일' : ''}</span></summary>
    ${pastIdx.map(i => { const s = gstat(i), sk = !!S.skip[i]; return `<div class="exrow past"><span class="dd">${esc(D.days[i].label)}</span><span class="nm grow">${esc(D.days[i].title)}</span><span class="mute small">${s.done}/${s.tot}${sk ? ' · 건너뜀' : ''}</span><button class="rc" data-day="${i}">보기</button><button class="rc" data-skip="${i}">${sk ? '건너뜀 해제' : '건너뛰기'}</button></div>`; }).join('')}</details>` : '';
  row.insertAdjacentHTML('beforebegin', recHtml + lateHtml + pastHtml);
}
$('#p-today').addEventListener('click', e => {
  const s = e.target.closest('[data-skip]'); if (s){ const k = s.dataset.skip; S.skip = S.skip || {}; if (S.skip[k]) delete S.skip[k]; else S.skip[k] = 1; save(); renderers.today(); return; }
  if (e.target.closest('[data-skipall]')){ S.skip = S.skip || {}; const t = todayKey(); D.days.forEach((d, i) => { if (d.date < t) S.skip[i] = 1; }); save(); toast('지난 일정을 모두 건너뜀으로 표시했습니다. (지난 일정에서 해제할 수 있어요)'); renderers.today(); return; }
  if (e.target.closest('[data-recx]')){ showTab('exam'); setTimeout(() => xStart('wrong'), 40); }
});
