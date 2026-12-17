import puppeteer from "puppeteer-core";
import { existsSync } from "fs";

/* 날짜 달력 노출 범위: 결재 게임(/games/hr-desk/)과 날짜 계산 기출(#p-exam)에만 나오고 회독·뻥뚫·카드·함정훈련·빈칸에는 나오지 않는다 */
const chrome = process.env.CHROME_PATH
  || (existsSync("/opt/google/chrome/chrome") && "/opt/google/chrome/chrome")
  || (existsSync("/usr/bin/google-chrome") && "/usr/bin/google-chrome")
  || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const URL = process.env.TEST_URL || "http://localhost:8765/index.html";
const GAME_URL = URL.replace(/\/index\.html$/, "/games/hr-desk/");
const browser = await puppeteer.launch({ executablePath: chrome, headless: "new", args: ["--no-sandbox"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const page = await browser.newPage();
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
page.on("response", (r) => {
  if (r.status() >= 400 && !r.url().endsWith("/favicon.ico")) errors.push(`http ${r.status()}: ${r.url()}`);
});
page.on("console", (m) => {
  if (m.type() === "error" && !/Failed to load resource: the server responded with a status of 404/.test(m.text())) {
    errors.push("console: " + m.text());
  }
});

await page.setViewport({ width: 390, height: 844 });
await page.goto(URL, { waitUntil: "load" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "load" });
await sleep(600);

// 1. 뻥뚫(#p-bt): 운영규정 제23조의3(개정일 다수 포함) 시작 시 달력 0개
await page.evaluate(async () => {
  if (!lawReady("운영규정")) await loadLaw("운영규정");
  const art = D.articles.find((a) => a.type === "a" && a.law === "운영규정" && a.no === "23의3");
  BT.law = "운영규정"; BT.topic = "0"; BT.lv = 3; BT.max = 20;
  BT.queue = [art]; BT.i = 0; BT.res = []; BT.sess = true; BT.done = false;
  showTab("bt");
  drawBt();
});
await sleep(250);
const btInfo = await page.evaluate(() => ({
  paneOn: document.getElementById("p-bt").classList.contains("on"),
  artLen: (document.getElementById("bt-art")?.textContent || "").length,
  cals: document.querySelectorAll("#p-bt .date-cal, #bt-art .date-cal").length
}));
ok("뻥뚫(#p-bt) 운영규정 제23조의3 달력 0개", btInfo.paneOn && btInfo.artLen > 30 && btInfo.cals === 0, JSON.stringify(btInfo));

// 2. 회독(#p-read): 운영규정 열람 시 달력 0개
await page.evaluate(() => {
  R.law = "운영규정"; R.topic = "0";
  showTab("read");
  drawRead();
});
await sleep(250);
ok("회독(#p-read) 운영규정 달력 0개", await page.evaluate(() => document.getElementById("p-read").classList.contains("on") && document.querySelectorAll("#p-read .date-cal").length === 0));

// 3. 복습 카드(#p-quiz): 개정일 표기 카드 포함 세션에서 달력 0개
await page.evaluate(() => {
  const c = D.cards.find((x) => /20\d\d|본조개정/.test(x.q)) || D.cards[0];
  Q.study = false; Q.queue = [c]; Q.i = 0; Q.hist = [];
  Q.sess = { t: Date.now(), tag: "test", n: 0, ok: 0, retryOk: 0, retry: 0, ms: 0, study: 0 };
  showTab("quiz");
  drawCard();
});
await sleep(250);
const qzInfo = await page.evaluate(() => ({
  on: document.getElementById("p-quiz").classList.contains("on"),
  qLen: (document.querySelector("#p-quiz .card .q")?.textContent || "").length,
  cals: document.querySelectorAll("#p-quiz .date-cal").length
}));
ok("복습 카드(#p-quiz) 달력 0개", qzInfo.on && qzInfo.qLen > 10 && qzInfo.cals === 0, JSON.stringify(qzInfo));

// 4. 함정 훈련(#p-trap): 문제 풀기 화면에서 달력 0개
await page.evaluate(() => {
  showTab("trap");
  const t = TD.BANK.find((r) => /20\d\d/.test(r.s)) || TD.BANK[0];
  TD.showSolved(TD.compose(t, !t.o));
});
await sleep(250);
ok("함정 훈련(#p-trap) 달력 0개", await page.evaluate(() => document.getElementById("p-trap").classList.contains("on") && document.querySelectorAll("#p-trap .date-cal").length === 0));

// 5. 사례형 원문 빈칸(#p-exam, kind='bl'): 달력 0개
await page.evaluate(() => {
  X.grp = "case"; X.kind = "bl"; X.mode = "order";
  X.queue = xQueue(); X.i = 0; X.picked = null; X.shown = false; X.res = []; X.sess = true; X.done = false;
  showTab("exam");
  drawX();
});
await sleep(250);
ok("사례형 원문 빈칸(#p-exam .bl-q) 달력 0개", await page.evaluate(() => !!document.querySelector("#p-exam .bl-q") && document.querySelectorAll("#p-exam .date-cal").length === 0));

// 6. 기출·오답(#p-exam): 2026-15(정년/임금피크제) -> 0개, 2026-11(경조휴가) -> 1개 기본 접힘 & 선지 분리, case-3 -> 3개(<=90일)
await page.evaluate(() => {
  X.grp = "2026"; X.kind = ""; X.mode = "order";
  X.queue = D.exam.filter((e) => e.grp === "2026");
  X.i = X.queue.findIndex((e) => e.id === "2026-15");
  X.picked = null; X.shown = false; X.res = []; X.sess = true; X.done = false;
  drawX();
});
await sleep(250);
ok("일반 연도 기출(2026-15) 달력 0개", await page.evaluate(() => document.querySelectorAll("#p-exam .date-cal").length === 0));

await page.evaluate(() => {
  X.i = X.queue.findIndex((e) => e.id === "2026-11");
  X.picked = null; X.shown = false;
  drawX();
});
await sleep(250);
const ex11 = await page.evaluate(() => {
  const cals = [...document.querySelectorAll("#p-exam .date-cal")];
  return {
    n: cals.length,
    open: cals.map((c) => c.open),
    insideXc: cals.some((c) => !!c.closest(".xc")),
    sum: cals[0]?.querySelector("summary")?.textContent || "",
    overflow: document.documentElement.scrollWidth > innerWidth + 1
  };
});
ok("날짜 계산 기출(2026-11) 달력 1개·기본 접힘·선지 바깥·390px 넘침 없음", ex11.n === 1 && ex11.open[0] === false && !ex11.insideXc && !ex11.overflow && !/공휴일|주말|정답/.test(ex11.sum), JSON.stringify(ex11));

await page.click("#p-exam .date-cal summary");
await sleep(150);
const ex11After = await page.evaluate(() => ({
  open: document.querySelector("#p-exam .date-cal")?.open,
  picked: X.picked
}));
ok("2026-11 달력 summary 클릭 시 펼쳐지고 선지 채점 안 됨", ex11After.open === true && ex11After.picked === null, JSON.stringify(ex11After));

await page.evaluate(() => {
  X.grp = "case"; X.kind = "mc"; X.mode = "order";
  X.queue = xQueue();
  X.i = X.queue.findIndex((e) => e.id === "case-3");
  X.picked = null; X.shown = false; X.res = []; X.sess = true; X.done = false;
  drawX();
});
await sleep(250);
const c3 = await page.evaluate(() => {
  const cals = [...document.querySelectorAll("#p-exam .date-cal")];
  const sums = cals.map((c) => c.querySelector(".date-cal-sum")?.textContent || "");
  const totals = sums.map((s) => { const m = s.match(/총\s*(\d+)일/); return m ? +m[1] : 9999; });
  return {
    n: cals.length,
    allClosed: cals.every((c) => c.open === false),
    totals,
    titles: cals.map((c) => c.querySelector("summary")?.textContent || ""),
    overflow: document.documentElement.scrollWidth > innerWidth + 1
  };
});
ok("사례 3(case-3) 달력 3개(가·나·라)·기본 접힘·90일 이하·넘침 없음", c3.n === 3 && c3.allClosed && c3.totals.every((d) => d >= 1 && d <= 90) && !c3.overflow, JSON.stringify(c3));

// 7. 인사결재 게임(/games/hr-desk/): 사례 3 기안서에 달력 기본 펼침 유지 + 390px 넘침 없음
await page.goto(GAME_URL, { waitUntil: "load" });
await sleep(400);
await page.evaluate(() => {
  const chip = [...document.querySelectorAll("#ready-case-chips .filter-chip")].find((b) => /사례 3/.test(b.textContent));
  if (chip) chip.click();
});
await sleep(300);
const gm = await page.evaluate(() => {
  const cals = [...document.querySelectorAll(".doc-paper .date-cal")];
  return {
    readyHidden: !!document.getElementById("ready-overlay")?.hidden,
    n: cals.length,
    open: cals.map((c) => c.open),
    overflow: document.documentElement.scrollWidth > innerWidth + 1
  };
});
ok("인사결재 게임 사례 3 달력 표시·기본 펼침·390px 넘침 없음", gm.readyHidden && gm.n >= 1 && gm.open[0] === true && !gm.overflow, JSON.stringify(gm));

ok("콘솔·페이지 오류 없음", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(res.join("\n"));
process.exit(res.some((x) => x.startsWith("FAIL")) ? 1 : 0);
