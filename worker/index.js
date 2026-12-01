/* 승진고시 마스터 — Cloudflare Worker
   - 정적 파일(site/)은 assets 가 먼저 응답하고, 그 밖의 경로만 여기로 온다
   - /api/progress : 학습 기록 한 벌을 D1 에 저장·조회(기기 간 동기화). 사람마다(Access 로그인 이메일) 한 줄
   - 인증: Cloudflare Access 가 붙여 주는 JWT(Cf-Access-Jwt-Assertion)를 팀 공개키로 검증한다.
     ACCESS_TEAM(예: myteam.cloudflareaccess.com)·ACCESS_AUD(Access 앱 AUD 태그)·DB(D1) 가 없으면 API 는 503 으로 꺼져 있다
   - 안전장치: 저장할 때마다 이전 기록을 시간당 1벌 progress_hist 에 남긴다(최근 60벌) */

const JSON_HDR = {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'};
const out = (obj, status = 200) => new Response(JSON.stringify(obj), {status, headers: JSON_HDR});
const MAX_BYTES = 4 * 1024 * 1024;

export default {
  async fetch(req, env){
    const url = new URL(req.url);
    if (url.pathname === '/api/progress') return progress(req, env, url);
    if (url.pathname.startsWith('/api/')) return out({error: '없는 API'}, 404);
    return env.ASSETS ? env.ASSETS.fetch(req) : new Response('not found', {status: 404});
  },
};

async function progress(req, env, url){
  if (!env.DB) return out({error: 'D1 연결 전(DB 바인딩 없음)'}, 503);
  const who = await whoami(req, env, url);
  if (!who.email) return out({error: who.why || '인증 실패'}, who.status || 401);
  await ensure(env.DB);
  if (req.method === 'GET'){
    const r = await env.DB.prepare('SELECT upd, json, at FROM progress WHERE email = ?').bind(who.email).first();
    return out(r ? {upd: r.upd, json: r.json, at: r.at} : {upd: 0, json: null, at: 0});
  }
  if (req.method === 'PUT'){
    const body = await req.text();
    if (body.length > MAX_BYTES) return out({error: '기록이 너무 큼'}, 413);
    let o; try { o = JSON.parse(body); } catch (e){ return out({error: 'JSON 아님'}, 400); }
    if (typeof o.json !== 'string' || typeof o.upd !== 'number') return out({error: '{upd, json} 형식 아님'}, 400);
    try { const s = JSON.parse(o.json); if (!s || typeof s !== 'object' || !(s.reads || s.cards || s.log)) throw 0; }
    catch (e){ return out({error: '학습 기록 형식 아님'}, 400); }
    const now = Date.now();
    const prev = await env.DB.prepare('SELECT upd, json, at FROM progress WHERE email = ?').bind(who.email).first();
    /* 다른 기기가 그새 올렸으면 거절 → 앱이 다시 받아 합친 뒤 올린다(덮어쓰기 방지) */
    if (typeof o.base === 'number' && prev && prev.at !== o.base) return out({error: '서버 기록이 바뀜', at: prev.at}, 409);
    const stmts = [];
    if (prev && prev.json){
      const last = await env.DB.prepare('SELECT MAX(at) AS at FROM progress_hist WHERE email = ?').bind(who.email).first();
      if (!last || !last.at || now - last.at > 3600e3){
        stmts.push(env.DB.prepare('INSERT INTO progress_hist (email, upd, json, at) VALUES (?, ?, ?, ?)').bind(who.email, prev.upd, prev.json, now));
        stmts.push(env.DB.prepare('DELETE FROM progress_hist WHERE email = ? AND at NOT IN (SELECT at FROM progress_hist WHERE email = ? ORDER BY at DESC LIMIT 60)').bind(who.email, who.email));
      }
    }
    stmts.push(env.DB.prepare('INSERT INTO progress (email, upd, json, at) VALUES (?, ?, ?, ?) ON CONFLICT(email) DO UPDATE SET upd = excluded.upd, json = excluded.json, at = excluded.at')
      .bind(who.email, o.upd, o.json, now));
    await env.DB.batch(stmts);
    return out({ok: true, upd: o.upd, at: now});
  }
  return out({error: 'GET·PUT 만'}, 405);
}

let ready = false;
async function ensure(db){
  if (ready) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS progress (email TEXT PRIMARY KEY, upd INTEGER NOT NULL, json TEXT NOT NULL, at INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS progress_hist (email TEXT NOT NULL, upd INTEGER, json TEXT NOT NULL, at INTEGER NOT NULL)'),
    db.prepare('CREATE INDEX IF NOT EXISTS progress_hist_email_at ON progress_hist (email, at)'),
  ]);
  ready = true;
}

/* ── Cloudflare Access JWT 검증 ── */
async function whoami(req, env, url){
  /* 로컬 시험 전용: wrangler dev --var DEV_EMAIL:… 로 띄우고 localhost 에서만 */
  if (env.DEV_EMAIL && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')) return {email: env.DEV_EMAIL};
  if (!env.ACCESS_TEAM || !env.ACCESS_AUD) return {why: 'Access 설정 전(ACCESS_TEAM·ACCESS_AUD 없음)', status: 503};
  const token = req.headers.get('cf-access-jwt-assertion') || cookie(req, 'CF_Authorization');
  if (!token) return {why: 'Access 로그인 필요', status: 401};
  try {
    const email = await verifyJwt(token, env);
    return email ? {email: email.toLowerCase()} : {why: '토큰 거부', status: 403};
  } catch (e){ return {why: '토큰 검증 실패', status: 403}; }
}
function cookie(req, name){
  const m = (req.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? m[1] : '';
}
const b64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const dec = s => JSON.parse(new TextDecoder().decode(b64u(s)));
let CERTS = null, CERTS_AT = 0;
async function certs(team){
  if (CERTS && Date.now() - CERTS_AT < 3600e3) return CERTS;
  const r = await fetch(`https://${team}/cdn-cgi/access/certs`);
  if (!r.ok) throw new Error('certs ' + r.status);
  CERTS = (await r.json()).keys || []; CERTS_AT = Date.now();
  return CERTS;
}
async function verifyJwt(token, env){
  const [h, p, s] = token.split('.');
  if (!h || !p || !s) return null;
  const head = dec(h), body = dec(p);
  if (head.alg !== 'RS256') return null;
  const jwk = (await certs(env.ACCESS_TEAM)).find(k => k.kid === head.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', jwk, {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'}, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(s), new TextEncoder().encode(h + '.' + p));
  if (!ok) return null;
  const now = Date.now() / 1000, aud = [].concat(body.aud || []);
  if (!aud.includes(env.ACCESS_AUD)) return null;
  if (body.exp && body.exp < now) return null;
  if (body.iss && body.iss !== `https://${env.ACCESS_TEAM}`) return null;
  return body.email || null;
}
