/* ═════ 규정 데이터: 앞의 3종(조직법·정관·운영규정)은 페이지에 들어 있고, 나머지는 처음 열 때 파일에서 불러온다 ═════ */
const LAW_INDEX = D.lawIndex || [];
const BASE_LAWS = ['조직법', '정관', '운영규정'];
const LAW_LIST = BASE_LAWS.concat(LAW_INDEX.map(l => l.law));
const LAW_STATE = {};                                   /* 규정 이름 → 'loaded' 또는 불러오는 중인 Promise */
const lawReady = law => BASE_LAWS.includes(law) || LAW_STATE[law] === 'loaded';
const allLawsReady = () => LAW_INDEX.every(l => lawReady(l.law));
function loadLaw(law){
  if (lawReady(law)) return Promise.resolve();
  if (LAW_STATE[law]) return LAW_STATE[law];
  const ix = LAW_INDEX.find(l => l.law === law);
  if (!ix) return Promise.reject(new Error('알 수 없는 규정: ' + law));
  const p = fetch(ix.file).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(j => {
    j.articles.forEach(a => { a.law = law; D.articles.push(a); });
    D.extra = D.extra || {}; if (j.extra) D.extra[law] = (D.extraFix && D.extraFix[law]) || j.extra;
    LAW_STATE[law] = 'loaded';
    try { _amendItems = null; } catch (e) { /* 개정 탭이 아직 정의되기 전 */ }
    try { F.idx = null; } catch (e) { /* 검색이 아직 정의되기 전 */ }
  }).catch(e => { delete LAW_STATE[law]; throw e; });
  LAW_STATE[law] = p;
  return p;
}
let ALL_TRIED = false;                                   /* 전체 불러오기를 한 번 시도했는지 (실패해도 무한 반복하지 않도록) */
const loadAllLaws = () => Promise.allSettled(LAW_INDEX.map(l => loadLaw(l.law))).then(rs => { ALL_TRIED = true; return rs.filter(r => r.status === 'rejected').length; });
const needAllLaws = () => !ALL_TRIED && !allLawsReady();
const lawsMissingNote = () => allLawsReady() ? '' : '<div class="note">⚠️ 일부 규정을 불러오지 못해 지금 불러온 규정만 보입니다. <button class="rc" data-lawsretry="1">다시 불러오기</button></div>';
document.addEventListener('click', e => {
  if (!e.target.closest('[data-lawsretry]')) return;
  ALL_TRIED = false; const cur = TABS.find(t => $('#p-' + t[0]).classList.contains('on')); if (cur && renderers[cur[0]]) renderers[cur[0]]();
});
/* 불러오는 동안 안내 문구, 실패하면 다시 시도 버튼 */
function lawLoading(sel, law, then){
  const el = $(sel); if (!el) return;
  el.innerHTML = `<div class="note">⏳ <b>${esc(law)}</b> 불러오는 중…</div>`;
  loadLaw(law).then(then).catch(err => {
    el.innerHTML = `<div class="note">⚠️ <b>${esc(law)}</b> 자료를 불러오지 못했습니다 (${esc(err.message)}). 인터넷 연결을 확인한 뒤 다시 시도하세요.<br><button class="b-red" data-lawretry="1" style="margin-top:8px">다시 시도</button></div>`;
    el.querySelector('[data-lawretry]').onclick = () => lawLoading(sel, law, then);
  });
}
/* 조직법·정관·운영규정 말고는 주제(순위) 대신 장(章) 단위로 범위를 나눈다: 'c3' = 제3장 */
const _inTopic = inTopic;
inTopic = (a, t) => (typeof t === 'string' && t[0] === 'c') ? a.ch === +t.slice(1) : _inTopic(a, t);
const _topicOpts = topicOpts;
topicOpts = function(law){
  if (BASE_LAWS.includes(law)) return _topicOpts(law);
  const ix = LAW_INDEX.find(l => l.law === law);
  return '<option value="0">전체 조문</option>' + (ix ? ix.chapters.map(c => `<option value="c${c.i}">${esc(c.title)}</option>`).join('') : '');
};
/* 참조 링크 대상: 새 규정의 조문·별표도 눌러서 열 수 있게 */
LAW_INDEX.forEach(l => { l.keys.forEach(k => XA.add(l.law + ':' + k)); l.byeol.forEach(n => XB.add(l.law + ':' + n)); });
const LAW_ALIAS = new Map([['조직법', '조직법'], ['정관', '정관'], ['직원운영규정', '운영규정'], ['운영규정', '운영규정'], ['인사관리시행규칙', '인사관리시행규칙'], ['보수운영규정', '보수운영규정'], ['직원보수운영규정', '보수운영규정'],
  ['재무규정', '재무규정'], ['여비규정', '여비규정'], ['감사운영규정', '감사운영규정'], ['국제인도법', '국제인도법'], ['규약', '국제적십자규약'], ['국제적십자운동규약', '국제적십자규약'], ['적십자운동규약', '국제적십자규약']]);
/* 참조 앞에 법령 이름이 있으면 그 규정으로, 모르는 법령(「민법」 등)이면 null(외부 법령 해석에 맡김), 없으면 현재 규정 */
function lawFromPre(pre, def, fullBefore){
  if (/(?:^|[^가-힣])부칙(?:\s*(?:<[^>]{0,60}>|\([^)]{0,60}\)))?(?:\s*의)?\s*$/.test(pre)) return null;
  let m = pre.match(/[「｢]([^」｣]{1,35})[」｣]\s*\(?\s*$/);
  if (m) return LAW_ALIAS.get(m[1].replace(/^대한적십자사\s*/, '').replace(/\s+/g, '')) || null;
  if (/(?:^|[^가-힣])(?:본|이)\s*(?:운영규정|시행규칙|규정|규약|정관|법)\s*$/.test(pre)) return def;
  if (/(?:^|[^가-힣])(?:같은|동)\s*(?:법|시행령|영|시행규칙|규칙|규정)\s*$/.test(pre)){
    if (fullBefore){
      const all = [...fullBefore.matchAll(/[「｢]([^」｣]{1,35})[」｣]/g)];
      if (all.length){
        const k = all[all.length - 1][1].replace(/^대한적십자사\s*/, '').replace(/\s+/g, '');
        if (LAW_ALIAS.has(k)) return LAW_ALIAS.get(k);
      }
    }
    return null;
  }
  if (def === '정관' && /(?:^|[^가-힣])법\s*$/.test(pre)) return '조직법';
  m = pre.match(/(?:^|[^가-힣])(조직법|정관|직원\s*운영규정|운영규정|직원\s*보수\s*운영규정|인사관리\s*시행규칙|보수\s*운영규정|재무규정|여비규정|감사\s*운영규정|국제인도법|규약)\s*$/);
  if (m) return LAW_ALIAS.get(m[1].replace(/\s+/g, ''));
  if (/[」｣]\s*\(?\s*$/.test(pre)) return null;
  if (/[가-힣·ㆍ․․]+(?:\s*(?:법률|법|시행령|시행규칙|규정|규칙|협약|헌장|행동강령|행위기준))\s*\(?\s*$/.test(pre)) return null;
  return def;
}
/* 유관법령 내부 매칭 + 국가법령정보센터(law.go.kr) 외부 링크 해석 */
const normExtName = s => String(s || '').replace(/^대한적십자사\s*/, '').replace(/[·ㆍ․・\s]+/g, '');
const RELATED_MAP = (() => {
  const mp = new Map();
  const rel = LAW_INDEX.find(l => l.law === '유관법령');
  if (rel && Array.isArray(rel.keys)) rel.keys.forEach(k => mp.set(normExtName(k), k));
  return mp;
})();
const NON_NAT_LAW = new Set(['고용노동부령', '보건복지부령', '행정안전부령', '기획재정부령', '법무부령', '교육부령', '환경부령', '국토교통부령', '대통령령', '총리령', '부령', '법', '법률', '시행령', '시행규칙', '같은법', '이법', '본법', '동법', '일반규정', '운영규정', '제네바협약', '로마규정']);
function isNationalLawName(name){
  const clean = String(name || '').trim().replace(/[ㆍ․・]/g, '·');
  if (!clean || clean.length < 2) return false;
  if (!/(?:법률|법|시행령|시행규칙)$/.test(clean)) return false;
  const compact = normExtName(clean);
  if (NON_NAT_LAW.has(compact)) return false;
  if (/(?:운영규정|행동강령|행위기준|일반규정|제네바협약|로마규정)$/.test(compact)) return false;
  return true;
}
function lawGoKrUrl(name, artNo){
  let clean = String(name || '').trim().replace(/[ㆍ․・]/g, '·').replace(/\s+/g, ' ');
  clean = clean.replace(/([가-힣])법(시행령|시행규칙)$/, '$1법 $2');
  let u = 'https://www.law.go.kr/법령/' + encodeURIComponent(clean);
  if (artNo){
    const s = String(artNo);
    const label = /^제/.test(s) ? s : ('제' + (s.includes('의') ? s.replace('의', '조의') : s + '조'));
    u += '/' + encodeURIComponent(label);
  }
  return u;
}
function resolveExternalLawByName(name, artNo){
  if (!name) return null;
  if (LAW_ALIAS.get(normExtName(name))) return null;
  if (artNo){
    const artLabel = /^제/.test(String(artNo)) ? String(artNo) : ('제' + (String(artNo).includes('의') ? String(artNo).replace('의', '조의') : artNo + '조'));
    const rKey = RELATED_MAP.get(normExtName(name + artLabel));
    if (rKey) return { kind: 'related', key: '유관법령:' + rKey, lawName: name, artNo };
  }
  if (isNationalLawName(name)) return { kind: 'ext', url: lawGoKrUrl(name, artNo), lawName: name, artNo: artNo || '' };
  return null;
}
function resolveExternalLaw(fullText, matchIdx, artNo){
  const pre = fullText.slice(Math.max(0, matchIdx - 60), matchIdx);
  let name = '';
  let m = pre.match(/[「｢]([^」｣]{1,35})[」｣]\s*$/);
  if (m) name = m[1].trim();
  else if (/(?:^|[^가-힣])(?:같은\s*법|동법)\s*$/.test(pre)){
    const before = fullText.slice(0, matchIdx);
    const all = [...before.matchAll(/[「｢]([^」｣]{1,35})[」｣]/g)];
    if (all.length) name = all[all.length - 1][1].trim();
  } else {
    m = pre.match(/(?:^|[^가-힣])([가-힣·ㆍ․․]{2,25}(?:법률|법|시행령|시행규칙))\s*$/);
    if (m) name = m[1].trim();
  }
  return resolveExternalLawByName(name, artNo);
}
/* 화면이 한가할 때 나머지 규정도 미리 받아 둔다 (검색·개정 탭이 바로 열리도록) */
setTimeout(() => { (window.requestIdleCallback || (f => setTimeout(f, 300)))(() => loadAllLaws().catch(() => {})); }, 6000);
