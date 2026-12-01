/* ───────── Cloudflare 동기화 (cf-sync) ─────────
   아티팩트 밖(Cloudflare Workers 주소)에서 폰·태블릿·PC 학습 기록을 D1 한 벌로 맞춘다. 서버는 worker/index.js 의 /api/progress
   - 열 때·화면으로 돌아올 때·1분마다: 서버 기록을 받아 지금 기록과 '합치기'(rec-io 규칙: 새 기록·큰 횟수·로그 합집합)
   - 공부하는 동안: 저장(save)될 때마다 15초 모아서 올린다. 화면을 떠날 때는 바로 올린다
   - 올릴 때 마지막으로 본 서버 시각(base)을 같이 보내 다른 기기가 그새 올렸으면 서버가 409 로 거절 → 다시 받아 합친 뒤 올린다(덮어쓰기 없음)
   - API 가 없거나 꺼져 있으면(아티팩트·로컬 파일·D1 연결 전) 아무것도 하지 않는다. 그때는 💾·📂 파일로 옮긴다 */
const CFSYNC = (() => {
  const st = {on: false, base: 0, timer: 0, busy: false, again: false, dirty: false};
  if (window.claude && window.claude.use) return st;            /* 아티팩트는 자체 db 동기화 */
  if (!/^https?:$/.test(location.protocol)) return st;
  /* 로컬 정적 서버(localhost:8765 테스트)에는 API 가 없어 404 가 콘솔 오류로 남는다 → 시도하지 않는다. 로컬 워커 시험은 127.0.0.1 로 연다 */
  if (location.hostname === 'localhost'){ let f = null; try { f = localStorage.getItem('orgmaster.cfsync'); } catch (e){} if (f !== '1') return st; }
  const API = '/api/progress';

  async function getRemote(){
    const r = await fetch(API, {credentials: 'same-origin', cache: 'no-store', redirect: 'manual'});
    if (r.type === 'opaqueredirect' || r.status === 401 || r.status === 403) throw {code: 'login'};
    if (!r.ok) throw {code: r.status === 503 || r.status === 404 ? 'off' : 'net'};
    const ct = r.headers.get('content-type') || '';
    if (!ct.includes('json')) throw {code: 'off'};
    return r.json();
  }
  async function putRemote(keep){
    const body = JSON.stringify({upd: S.upd || Date.now(), json: JSON.stringify(S), base: st.base});
    const r = await fetch(API, {method: 'PUT', headers: {'content-type': 'application/json'}, body, credentials: 'same-origin', keepalive: !!keep && body.length < 60000});
    if (r.status === 409) throw {code: 'conflict'};
    if (!r.ok) throw {code: 'net'};
    const j = await r.json(); st.base = j.at; st.dirty = false; return j;
  }
  const curTab = () => (TABS.find(t => { const p = document.getElementById('p-' + t[0]); return p && p.classList.contains('on'); }) || ['today'])[0];
  function rerender(){
    try {
      if (S.theme) document.documentElement.dataset.theme = S.theme;
      const cur = curTab();
      const busy = (cur === 'quiz' && Q.sess) || (cur === 'bt' && typeof BT !== 'undefined' && BT.sess) || (cur === 'exam' && X.sess);
      if (!busy && renderers[cur]) renderers[cur]();
    } catch (e){}
  }
  async function sync(){
    if (st.busy){ st.again = true; return; }
    st.busy = true;
    try {
      for (let tries = 0; tries < 3; tries++){
        const rem = await getRemote();
        st.base = rem.at || 0;
        let inc = null;
        if (rem.json){ try { inc = RECIO.parse(JSON.stringify({upd: rem.upd, json: rem.json})); } catch (e){ inc = null; } }
        if (inc){
          const r = RECIO.merge(S, inc);
          if (r.n){ S = r.out; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e){} rerender(); }
        }
        /* 서버에 없는 것이 이 기기에 있으면 올린다 */
        const need = !inc || st.dirty || RECIO.merge(JSON.parse(JSON.stringify(inc)), S).n > 0;
        if (!need) break;
        try { await putRemote(false); break; } catch (e){ if (e && e.code === 'conflict') continue; throw e; }
      }
      if (!st.on){ st.on = true; window.CFSYNC_ON = true; try { RECIO.bkBadge(); } catch (e){} }
      setSync('☁ 동기화됨');
    } catch (e){
      const code = e && e.code;
      if (code === 'off'){ if (st.on) setSync('☁ 서버 동기화 꺼짐 · 기기에만 저장'); }
      else if (code === 'login') setSync('☁ 로그인 만료 · 새로고침');
      else if (st.on) setSync('☁ 서버 연결 안 됨 · 기기에만 저장');
    }
    st.busy = false;
    if (st.again){ st.again = false; sync(); }
  }
  /* 저장될 때마다 15초 모아서 올리기 */
  const _save = save;
  save = function(){
    _save.apply(this, arguments);
    st.dirty = true;
    if (!st.on) return;
    clearTimeout(st.timer); setSync('☁ 저장 대기…');
    st.timer = setTimeout(sync, 15000);
  };
  /* 화면을 떠날 때 바로 올린다(다른 기기가 그새 올렸으면 서버가 거절 → 다음에 열 때 합쳐서 올림) */
  document.addEventListener('visibilitychange', () => {
    if (!st.on) return;
    if (document.visibilityState === 'hidden'){ if (st.dirty){ clearTimeout(st.timer); putRemote(true).catch(() => {}); } }
    else sync();
  });
  setInterval(() => { if (st.on && document.visibilityState === 'visible' && !st.busy) sync(); }, 60000);
  setTimeout(sync, 800);
  st.sync = sync;
  return st;
})();
