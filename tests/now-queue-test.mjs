import puppeteer from "puppeteer-core";
import { freezeDate } from "./fixed-date.mjs";

/* 지금 할 것(now-queue.js): 확신도·복습 시각·시험 범위로 고른 단계, 단계 끝 → 이어서, 오늘 탭 ✓ */
const URL = "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const [tag, w, h] of [["태블릿", 1280, 800], ["폰", 390, 844]]) {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(freezeDate("2026-12-01"));
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: w, height: h });
  await page.goto(URL, { waitUntil: "load" });
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.reload({ waitUntil: "load" }); await sleep(1500);
  const ev = (f, ...a) => page.evaluate(f, ...a);
  const seed = await ev(async () => {
    const now = Date.now(), H = 3600e3;
    const st = D.exam.filter((e) => e.grp === "st3" && e.kind === "mc" && exAnswers(e).length === 1);
    const real = D.exam.find((e) => e.grp === "2026" && e.kind === "mc" && exAnswers(e).length === 1);
    S.ex = {
      [st[0].id]: { n: 1, w: 1, last: false, t: now - 5 * H, c: "u" },          /* 그냥 오답 */
      [st[1].id]: { n: 1, w: 1, last: false, t: now - H, c: "s", cw: 1 },        /* 확신 오답 → 맨 앞 */
      [st[2].id]: { n: 1, w: 0, last: true, t: now - H, c: "g", sk: 1 },         /* 찍어서 맞힘 → 다시 */
      [st[3].id]: { n: 1, w: 0, last: true, t: now - H, c: "s", sk: 1 },         /* 확실히 맞힘 1시간 전 → 아직 아님 */
      [real.id]: { n: 1, w: 1, last: false, t: now - 2 * H },
    };
    const cs = D.cards.slice(0, 3);
    S.cards[cs[0].id] = { box: 0, right: 0, wrong: 1, due: now - H };
    S.cards[cs[1].id] = { box: 1, right: 1, wrong: 0, due: now - H };
    S.cards[cs[2].id] = { box: 2, right: 2, wrong: 0, due: now + 48 * H };
    await loadLaw("국제적십자규약");
    S.bt = { "국제적십자규약:3": { n: 1, ok: 1, tot: 3, last: 0.33, t: now } };
    S.trap = Object.assign({}, S.trap, { st: { "past-01-1①": { c: 0, w: 1, t: now } } });
    save(); showTab("today");
    return { cw: st[1].id, notDue: st[3].id };
  });
  await sleep(600);
  const c = await ev(() => ({
    card: !!document.querySelector("#p-today .now-card:not(.em-card)"), rec: !!document.querySelector("#p-today .rec-card"),
    rows: [...document.querySelectorAll("#p-today .now-card:not(.em-card) .now-row")].map((r) => r.querySelector(".now-t b").textContent),
    first: !!document.querySelector("#p-today .now-card") && [...(document.querySelector("#p-today .td-l") || document.getElementById("p-today")).children].find((c) => !c.classList.contains("em-card")).classList.contains("now-card")   /* D-3 안이면 시험 직전 카드가 그 위 */,
  }));
  ok(`${tag} 지금 할 것 카드(맨 위)·오늘 추천 대체`, c.card && c.first && !c.rec, JSON.stringify(c));
  ok(`${tag} 네 단계(기출 4·카드 2·뻥뚫 1·함정)`, c.rows.length === 4 && /기출·스터디 문제 4문제/.test(c.rows[0]) && /복습 카드 2장/.test(c.rows[1]) && /뻥뚫 약한 조문 1조/.test(c.rows[2]) && /함정 훈련/.test(c.rows[3]), c.rows.join(" | "));
  const p = await ev(() => { const s = NOWQ.plan().steps[0]; return { ids: s.list.map((e) => e.id), sub: s.sub }; });
  ok(`${tag} 확신 오답이 맨 앞, 확실히 맞힌 지 1시간은 빠짐`, p.ids[0] === seed.cw && !p.ids.includes(seed.notDue) && /확신 오답 1/.test(p.sub) && /시험 범위/.test(p.sub) === false || (p.ids[0] === seed.cw && !p.ids.includes(seed.notDue)), JSON.stringify(p));

  /* ▶ 시작 → 기출 4문제 → 끝 → 이어서(카드) → 끝 → 이어서(뻥뚫) → 끝 */
  await ev(() => document.querySelector("#p-today .now-start").click()); await sleep(300);
  ok(`${tag} 시작 → 기출 탭 세션`, await ev(() => document.getElementById("p-exam").classList.contains("on") && X.sess && X.queue.length === 4));
  await ev(() => { for (let i = 0; i < 4; i++) { const q = X.queue[X.i]; document.querySelector(`#p-exam [data-xc="${q.kind === "ox" ? q.a : exAnswers(q)[0]}"]`).click(); document.getElementById("x-next").click(); } });
  await sleep(300);
  const n1 = await ev(() => document.querySelector("#p-exam .now-next")?.textContent || "");
  ok(`${tag} 기출 끝 → 다음: 복습 카드`, /복습 카드/.test(n1), n1.replace(/\s+/g, " "));
  await ev(() => document.querySelector('#p-exam [data-nowgo="card"]').click()); await sleep(300);
  ok(`${tag} 이어서 → 카드 2장 세션`, await ev(() => document.getElementById("p-quiz").classList.contains("on") && !!Q.sess && Q.queue.length === 2));
  await ev(() => endSession()); await sleep(200);
  const n2 = await ev(() => document.querySelector("#p-quiz .now-next")?.textContent || "");
  ok(`${tag} 카드 끝 → 다음: 뻥뚫`, /뻥뚫/.test(n2), n2.replace(/\s+/g, " "));
  await ev(() => document.querySelector('#p-quiz [data-nowgo="bt"]').click()); await sleep(400);
  ok(`${tag} 이어서 → 뻥뚫 세션(국제적십자규약 제3조)`, await ev(() => document.getElementById("p-bt").classList.contains("on") && BT.sess && BT.queue.length === 1 && artId(BT.queue[0]) === "국제적십자규약:3"));
  await ev(() => { BT.done = true; drawBtEnd(); }); await sleep(200);
  await ev(() => document.querySelector("#p-bt [data-nowtoday]").click()); await sleep(400);
  const d = await ev(() => ({ done: [...document.querySelectorAll("#p-today .now-card:not(.em-card) .now-row.done")].map((r) => r.querySelector(".now-t b").textContent), rows: [...document.querySelectorAll("#p-today .now-card:not(.em-card) .now-row")].length, start: document.querySelector("#p-today .now-start")?.textContent || "" }));
  /* 기출은 4문제 다 맞혀 복습 시각이 뒤로 밀려 단계에서 빠진다(정상). 카드·뻥뚫은 ✓, 남은 건 함정 */
  ok(`${tag} 오늘 탭: 다 맞힌 기출은 빠지고 카드·뻥뚫 ✓, 남은 건 함정`, d.rows === 3 && d.done.length === 2 && /복습 카드/.test(d.done[0]) && /뻥뚫/.test(d.done[1]) && /함정/.test(d.start), JSON.stringify(d));
  ok(`${tag} 가로 넘침 없음`, await ev(() => document.documentElement.scrollWidth <= innerWidth + 1));
  if (tag === "폰") await page.screenshot({ path: "now-queue-phone.png" });
  await page.close();
}
ok("페이지 오류 없음", errors.length === 0, errors.join(" | "));
console.log(res.join("\n"));
await browser.close();
process.exit(res.some((x) => x.startsWith("FAIL")) ? 1 : 0);
