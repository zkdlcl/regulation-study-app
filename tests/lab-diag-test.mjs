import puppeteer from "puppeteer-core";

/* 진단·기록(lab-diag.js): 안 쓰던 카드 제거, 암기력 추적 이동, 확신도 진단, 채점 뒤집기 접힘, 기록 옮기기 유지 */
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
await ev(() => {
  const now = Date.now(), ids = D.exam.slice(0, 12).map((e) => e.id);
  S.ex = {};
  ids.forEach((id, i) => { S.ex[id] = { n: 1, w: i < 3 ? 1 : 0, last: i >= 3, t: now, c: i < 8 ? "s" : i < 10 ? "u" : "g" }; if (i < 3) S.ex[id].cw = 1; });
  S.log = [{ t: now, id: D.cards[0].id, ok: true, tag: "x" }];
  save(); showTab("today");
});
await sleep(300);
ok("오늘 탭에서 암기력 추적 빠짐", await ev(() => !/암기력 추적/.test(document.getElementById("p-today").textContent)));
await ev(() => showTab("lab")); await sleep(300);
const l = await ev(() => { const p = document.getElementById("p-lab"); return {
  h: p.querySelector("h2").textContent, txt: p.textContent.replace(/\s+/g, " "), tab: document.querySelector('#tabs [data-id="lab"]').textContent,
  conf: [...p.querySelectorAll(".dg-conf .wk-wrow")].map((r) => r.textContent.replace(/\s+/g, " ").trim()),
  fix: !!p.querySelector("details.dg-fix") && !p.querySelector("details.dg-fix").open, chips: ["rio-save", "rio-open", "rio-paste"].every((id) => !!document.getElementById(id)) }; });
ok("탭 이름·제목 진단·기록", /진단·기록/.test(l.tab) && l.h === "진단·기록", `${l.tab} / ${l.h}`);
ok("추천 루틴·실험 아이디어 카드 없음", !/추천 기본 루틴|실험 아이디어|가설 A/.test(l.txt));
ok("암기력 추적이 진단으로", /암기력 추적/.test(l.txt));
ok("확신도 진단: 확실 8문제 63%·애매·찍음", l.conf.length === 3 && /확실 8문제 63%/.test(l.conf[0]) && /애매 2문제 100%/.test(l.conf[1]) && /찍음 2문제 100%/.test(l.conf[2]), l.conf.join(" | "));
ok("과신 경고·확신 오답 3문제", /틀렸습니다/.test(l.txt) && /확신 오답 3문제/.test(l.txt));
ok("채점 뒤집기는 접혀 있음", l.fix);
ok("학습 기록 옮기기 유지", l.chips && /학습 기록 옮기기/.test(l.txt));
await ev(() => document.querySelector('#p-lab [data-nowgo="exam"]').click()); await sleep(300);
ok("확신 오답 → 지금 할 것 기출(확신 오답 3개가 맨 앞, 찍음 2개 뒤)", await ev(() => document.getElementById("p-exam").classList.contains("on") && X.sess && X.queue.length === 5 && X.queue.slice(0, 3).every((e) => S.ex[e.id].cw === 1)));
ok("가로 넘침 없음", await ev(() => document.documentElement.scrollWidth <= innerWidth + 1));
ok("페이지 오류 없음", errors.length === 0, errors.join(" | "));
console.log(res.join("\n"));
await browser.close();
process.exit(res.some((x) => x.startsWith("FAIL")) ? 1 : 0);
