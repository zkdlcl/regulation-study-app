import puppeteer from "puppeteer-core";
import { freezeDate } from "./fixed-date.mjs";

/* 시험 직전 모드(exam-mode.js): D-3 안에서만 범위 카드, 범위 문제만 다시, 실제 기출 모의고사(가림·타이머·끝에 채점) */
const URL = "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const open = async (ymd, w = 1280, h = 800) => {
  const p = await browser.newPage(); p.on("pageerror", (e) => errors.push(e.message));
  await p.evaluateOnNewDocument(freezeDate(ymd));
  await p.setViewport({ width: w, height: h }); await p.goto(URL, { waitUntil: "load" });
  await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await p.reload({ waitUntil: "load" }); await sleep(1500);
  return p;
};

/* D-13: 카드 없음 */
let page = await open("2026-11-20");
ok("D-3 밖에서는 시험 직전 카드 없음", await page.evaluate(() => { showTab("today"); return !document.querySelector("#p-today .em-card"); }));
await page.close();

/* D-2 (12/3 국제적십자운동 규약) */
page = await open("2026-12-01", 390, 844);
const ev = (f, ...a) => page.evaluate(f, ...a);
await ev(() => {
  const now = Date.now();
  S.ex = { "st6-구현지-6": { n: 1, w: 1, last: false, t: now - 3600e3 }, "st2-이재길-3": { n: 1, w: 1, last: false, t: now - 3600e3 } };
  save(); showTab("today");
});
await sleep(2500);   /* 실제 기출 파일 불러온 뒤 다시 그림 */
const c = await ev(() => { const em = document.querySelector("#p-today .em-card"); return {
  em: !!em, top: !!em && (document.querySelector("#p-today .td-l") || document.getElementById("p-today")).firstElementChild === em,
  head: em?.querySelector(".now-h")?.textContent.replace(/\s+/g, " ") || "", rows: [...(em?.querySelectorAll(".now-t b") || [])].map((b) => b.textContent), sub3: em?.querySelectorAll(".now-t small")[3]?.textContent || "" }; });
ok("D-2 시험 직전 카드가 맨 위", c.em && c.top && /D-2/.test(c.head) && /국제적십자운동/.test(c.head), c.head);
ok("범위 문제만 1문제(범위 밖 2주차 오답은 제외)", /범위 문제 다시 1문제/.test(c.rows[0] || ""), c.rows.join(" | "));
ok("실제 기출 파일은 누르기 전엔 안 불러옴", !/\d+문제/.test(c.rows[3] || "") && !/남은/.test(c.sub3), c.rows[3] + " / " + c.sub3);
let mockN = 0;
ok("약한 조문 없으면 범위 뻥뚫(약한 것부터)으로", /범위 뻥뚫/.test(c.rows[1] || ""), c.rows[1]);
await ev(() => document.querySelector('#p-today [data-emgo="btall"]').click()); await sleep(400);
ok("범위 뻥뚫 → 뻥뚫 홈이 그 규정·약한 것 먼저", await ev(() => document.getElementById("p-bt").classList.contains("on") && BT.law === "국제적십자규약" && BT.ord === "weak" && !BT.sess));
await ev(() => showTab("today")); await sleep(300);

await ev(() => document.querySelector('#p-today [data-emgo="exam"]').click()); await sleep(300);
ok("범위 문제 다시 → 그 문제만", await ev(() => X.sess && X.queue.length === 1 && X.queue[0].id === "st6-구현지-6"));
await ev(() => { X.sess = false; X.done = false; showTab("today"); }); await sleep(300);

/* 모의고사 */
await ev(() => document.querySelector('#p-today [data-emgo="mock"]').click()); await sleep(1500);
mockN = await ev(() => X.queue.length);
ok("실제 기출 모의고사 1~10문제", mockN >= 1 && mockN <= 10, String(mockN));
const m0 = await ev(() => ({ on: document.getElementById("p-exam").classList.contains("on"), mock: !!X.mock, n: X.queue.length, bar: document.querySelector("#p-exam .em-bar")?.textContent || "", real: X.queue.every((e) => /^2026-|^past-/.test(e.id)) }));
ok("모의고사 시작: 실제 기출만·타이머", m0.on && m0.mock && m0.n === mockN && m0.real && /:\d\d/.test(m0.bar), JSON.stringify(m0));
await ev(() => { const q = X.queue[0]; const c = q.kind === "ox" ? "X" : exChoices(q)[0]; document.querySelector(`#p-exam [data-xc="${c}"]`).click(); });
await sleep(200);
const m1 = await ev(() => ({ res: !!document.querySelector("#p-exam .xres"), ex: !!document.querySelector("#p-exam .xex"), conf: !!document.querySelector("#p-exam .xconf"), okCls: !!document.querySelector("#p-exam .xc.ok, #p-exam .xc.no"), sel: !!document.querySelector("#p-exam .xc.sel"), rec: !!S.ex[X.queue[0].id] }));
ok("푸는 동안 정답·해설·확신도 가림, 고른 답만 표시", !m1.res && !m1.ex && !m1.conf && !m1.okCls && m1.sel, JSON.stringify(m1));
ok("기록은 평소처럼 남음", m1.rec);
await ev(() => { while (!X.done) { const nx = document.getElementById("x-next"); if (nx) { nx.click(); continue; } const q = X.queue[X.i]; document.querySelector(`#p-exam [data-xc="${q.kind === "ox" ? "O" : exChoices(q)[0]}"]`).click(); } });
await sleep(300);
const m2 = await ev(() => ({ res: document.querySelector("#p-exam .em-res")?.textContent.replace(/\s+/g, " ") || "", mock: X.mock }));
ok("끝에 한 번에 채점(모의고사 결과)", /모의고사 결과 \d+ \/ \d+/.test(m2.res) && m2.mock === null, m2.res.slice(0, 80));
await ev(() => { X.sess = false; showTab("today"); }); await sleep(400);
const remain = (t) => +((t || "").match(/남은 실제 기출 (\d+)문제/) || [0, -1])[1];
const after = await ev(() => document.querySelectorAll("#p-today .em-card .now-t small")[3]?.textContent || "");
const before = await ev((n) => `남은 실제 기출 ${EXAMMODE.mockPool(NOWQ.scope().laws).length + n}문제`, mockN);
ok("푼 실제 기출은 30일간 모의고사에서 빠짐(불러온 뒤엔 남은 수 표시)", remain(after) >= 0 && remain(after) === remain(before) - mockN, `${before} → ${after}`);
ok("가로 넘침 없음(폰)", await ev(() => document.documentElement.scrollWidth <= innerWidth + 1));
await page.screenshot({ path: "exam-mode-phone.png" });
ok("페이지 오류 없음", errors.length === 0, errors.join(" | "));
console.log(res.join("\n"));
await browser.close();
process.exit(res.some((x) => x.startsWith("FAIL")) ? 1 : 0);
