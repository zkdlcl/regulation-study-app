import puppeteer from "puppeteer-core";
import { spawn } from "node:child_process";

/* Cloudflare 동기화(worker/index.js + cf-sync.js): 로컬 wrangler dev(가상 D1)로 폰·태블릿 두 기기를 흉내 내
   ① API 형식 검사·충돌 거절(409) ② 한쪽에서 푼 기록이 다른 쪽에 나타남 ③ 양쪽에서 따로 공부해도 둘 다 남음 ④ 백업 배지 숨김 */
const PORT = 8788, BASE = `http://127.0.0.1:${PORT}`;
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const up = async () => { try { const r = await fetch(BASE + "/api/progress"); return r.status === 200; } catch (e) { return false; } };

let dev = null;
if (!(await up())) {   /* 없으면 띄운다(테스트 끝나면 끈다) */
  dev = spawn("npx", ["-y", "wrangler@4", "dev", "-c", "wrangler.test.jsonc", "--ip", "127.0.0.1", "--port", String(PORT), "--var", "DEV_EMAIL:me@test.local", "--persist-to", ".wrangler/cf-sync-test"], { stdio: "ignore", detached: true });
  for (let i = 0; i < 60 && !(await up()); i++) await sleep(2000);
}

/* ① API */
const put = (body) => fetch(BASE + "/api/progress", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
ok("형식 아닌 것 거절", (await put({ hello: 1 })).status === 400);
ok("기록 아닌 JSON 거절", (await put({ upd: 1, json: JSON.stringify({ a: 1 }) })).status === 400);
const g0 = await (await fetch(BASE + "/api/progress")).json();
const p1 = await put({ upd: 1, json: JSON.stringify({ reads: {}, cards: {}, log: [] }), base: g0.at || 0 });
const j1 = await p1.json();
ok("저장", p1.status === 200 && j1.ok, JSON.stringify(j1));
ok("옛 base 로 올리면 409", (await put({ upd: 2, json: JSON.stringify({ reads: {}, cards: {}, log: [] }), base: 12345 })).status === 409);
ok("없는 API 404", (await fetch(BASE + "/api/nope")).status === 404);

/* ② ③ 두 기기 */
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
const open = async (w, h) => {
  const ctx = await browser.createBrowserContext();   /* 기기마다 localStorage 따로 */
  const p = await ctx.newPage(); p.on("pageerror", (e) => errors.push(e.message));
  await p.setViewport({ width: w, height: h }); await p.goto(BASE + "/", { waitUntil: "load" }); await sleep(2500);
  return p;
};
const phone = await open(390, 844), tab = await open(1280, 800);
const st = (p) => p.evaluate(() => ({ on: CFSYNC.on, sync: (document.getElementById("sync") || {}).textContent || "", reads: Object.assign({}, S.reads), bk: !!document.getElementById("rio-bk") }));
let a = await st(phone), b = await st(tab);
ok("두 기기 모두 동기화 켜짐", a.on && b.on, `${a.sync} / ${b.sync}`);

await phone.evaluate(() => { S.reads["조직법:1"] = 3; save(); return CFSYNC.sync(); }); await sleep(800);
await tab.evaluate(() => CFSYNC.sync()); await sleep(800);
b = await st(tab);
ok("폰 회독 → 태블릿에 나타남", b.reads["조직법:1"] === 3, JSON.stringify(b.reads));

/* 서로 모르게 따로 공부(각자 저장만 하고 아직 안 올림) → 둘 다 올리면 둘 다 남는지 */
await phone.evaluate(() => { S.reads["정관:2"] = 1; S.ex = Object.assign({}, S.ex, { "st1-김배성-1": { n: 1, w: 1, last: false, t: Date.now() } }); save(); });
await tab.evaluate(() => { S.reads["운영규정:5"] = 2; S.reads["조직법:1"] = 4; save(); });
await phone.evaluate(() => CFSYNC.sync()); await sleep(500);
await tab.evaluate(() => CFSYNC.sync()); await sleep(500);
await phone.evaluate(() => CFSYNC.sync()); await sleep(500);
a = await st(phone); b = await st(tab);
const want = (r) => r["정관:2"] === 1 && r["운영규정:5"] === 2 && r["조직법:1"] === 4;
ok("따로 공부해도 폰에 둘 다", want(a.reads), JSON.stringify(a.reads));
ok("따로 공부해도 태블릿에 둘 다", want(b.reads), JSON.stringify(b.reads));
ok("앱 풀이 기록도 넘어감", await tab.evaluate(() => !!(S.ex && S.ex["st1-김배성-1"])));
const srv = await (await fetch(BASE + "/api/progress")).json();
ok("서버 기록도 합쳐진 것", want(JSON.parse(srv.json).reads));

/* ④ 동기화 중에는 백업 배지 안 뜸, 실험실 문구 */
await tab.evaluate(() => { localStorage.removeItem("orgmaster.bk"); RECIO.bkBadge(); showTab("lab"); }); await sleep(300);
ok("동기화 중 백업 배지 없음", !(await st(tab)).bk);
ok("실험실에 자동 동기화 안내", await tab.evaluate(() => /자동 동기화/.test(document.getElementById("p-lab").textContent)));
/* 새로 연 기기도 바로 받음 */
const pc = await open(1440, 900);
ok("새 기기도 열자마자 받음", want((await st(pc)).reads));

ok("페이지 오류 없음", errors.length === 0, errors.join(" | "));
console.log(res.join("\n"));
await browser.close();
if (dev) { try { process.kill(-dev.pid); } catch (e) {} }
process.exit(res.some((x) => x.startsWith("FAIL")) ? 1 : 0);
