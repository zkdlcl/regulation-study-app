import puppeteer from "puppeteer-core";

/* 확신도(conf.js): 기출 채점 뒤 확실·애매·찍음 칩, 확신 오답 횟수, 다음 복습 시각, 약점 탭 반영 */
const URL = "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(e.message));
await page.setViewport({ width: 390, height: 844 });
await page.goto(URL, { waitUntil: "load" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "load" }); await sleep(1500);
const ev = (f, ...a) => page.evaluate(f, ...a);

/* 한 정답 객관식 2문제로 세션 */
const ids = await ev(() => {
  const qs = D.exam.filter((e) => e.kind === "mc" && exAnswers(e).length === 1 && e.grp === "st1").slice(0, 2);
  S.ex = {}; showTab("exam"); X.queue = qs; X.i = 0; X.picked = null; X.shown = false; X.res = []; X.sess = true; X.done = false; drawX();
  return qs.map((q) => q.id);
});
ok("채점 전에는 확신도 칩 없음", await ev(() => !document.querySelector("#p-exam .xconf")));
/* 1번: 일부러 틀림 */
await ev(() => { const q = X.queue[0], a = exAnswers(q)[0]; const wrong = exChoices(q).find((c) => c !== a); document.querySelector(`#p-exam [data-xc="${wrong}"]`).click(); });
await sleep(150);
ok("채점 뒤 확신도 칩 3개", await ev(() => document.querySelectorAll("#p-exam .xconf [data-xconf]").length === 3));
await ev(() => document.querySelector('#p-exam [data-xconf="s"]').click()); await sleep(100);
let r = await ev((id) => Object.assign({}, S.ex[id], { due: CONF.due(S.ex[id]) <= Date.now(), prio: CONF.prio(S.ex[id]), hint: document.querySelector("#p-exam .xconf-h")?.textContent || "" }), ids[0]);
ok("확실 + 틀림 → c=s, 확신 오답 1", r.c === "s" && r.cw === 1 && r.sk === 0, JSON.stringify(r));
ok("확신 오답은 바로 다시·가장 먼저", r.due && r.prio === 0 && /가장 먼저/.test(r.hint), r.hint);
await ev(() => document.querySelector('#p-exam [data-xconf="u"]').click()); await sleep(100);
r = await ev((id) => Object.assign({}, S.ex[id]), ids[0]);
ok("애매로 바꾸면 확신 오답 횟수 되돌림", r.c === "u" && !r.cw, JSON.stringify(r));
await ev(() => document.querySelector('#p-exam [data-xconf="s"]').click()); await sleep(100);
/* 2번: 맞히고 E(찍음) 단축키 */
await ev(() => document.getElementById("x-next").click()); await sleep(150);
await ev(() => { const q = X.queue[1], a = exAnswers(q)[0]; document.querySelector(`#p-exam [data-xc="${a}"]`).click(); }); await sleep(150);
await page.keyboard.press("e"); await sleep(150);
r = await ev((id) => Object.assign({}, S.ex[id], { due: CONF.due(S.ex[id]) <= Date.now(), prio: CONF.prio(S.ex[id]), known: CONF.known(S.ex[id]) }), ids[1]);
ok("맞힘 + 찍음(E) → 바로 다시, 아는 것 아님", r.c === "g" && r.last && r.due && r.prio === 2 && !r.known, JSON.stringify(r));
await page.keyboard.press("q"); await sleep(100);
r = await ev((id) => ({ c: S.ex[id].c, dueDays: Math.round((CONF.due(S.ex[id]) - S.ex[id].t) / 864e5), known: CONF.known(S.ex[id]) }), ids[1]);
ok("확실(Q)로 바꾸면 1일 뒤·아는 것", r.c === "s" && r.dueDays === 1 && r.known, JSON.stringify(r));
/* 연속 정답 간격: 같은 문제를 또 확실히 맞히면 3일 */
await ev((id) => { const q = D.exam.find((e) => e.id === id); X.queue = [q]; X.i = 0; X.picked = null; X.shown = false; X.done = false; drawX(); document.querySelector(`#p-exam [data-xc="${exAnswers(q)[0]}"]`).click(); document.querySelector('#p-exam [data-xconf="s"]').click(); }, ids[1]);
r = await ev((id) => ({ sk: S.ex[id].sk, dueDays: Math.round((CONF.due(S.ex[id]) - S.ex[id].t) / 864e5) }), ids[1]);
ok("두 번 연속 확실히 맞힘 → 3일 뒤", r.sk === 2 && r.dueDays === 3, JSON.stringify(r));
/* 약점 탭: 확신하고 틀림 칩·카드가 맨 앞 */
await ev(() => { X.sess = false; showTab("weak"); }); await sleep(800);
const w = await ev(() => ({ pt: [...document.querySelectorAll("#p-weak [data-wkpt]")].map((b) => b.textContent.trim()), first: document.querySelector("#p-weak .wk-card .wk-pt")?.textContent || "", ans: document.querySelector("#p-weak .wk-card .wk-ans")?.textContent || "" }));
ok("약점 탭 '확신하고 틀림' 방식 칩", w.pt.some((t) => /확신하고 틀림/.test(t)), w.pt.join(" | "));
ok("확신 오답 카드가 맨 앞", /확신하고 틀림/.test(w.first) && /확신 오답 1번/.test(w.ans), `${w.first} / ${w.ans}`);
ok("가로 넘침 없음", await ev(() => document.documentElement.scrollWidth <= innerWidth + 1));
ok("페이지 오류 없음", errors.length === 0, errors.join(" | "));
console.log(res.join("\n"));
await browser.close();
process.exit(res.some((x) => x.startsWith("FAIL")) ? 1 : 0);
