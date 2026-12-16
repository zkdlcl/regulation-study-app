import puppeteer from "puppeteer-core";

/* 탭 5묶음(nav5.js): 묶음 줄 + 세부 칩, 마지막 본 탭 기억, 오늘은 세부 줄 숨김, 다른 코드의 showTab 도 묶음 동기화 */
const URL = "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const [tag, w, h] of [["태블릿", 1280, 800], ["폰", 390, 844]]) {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: w, height: h });
  await page.goto(URL, { waitUntil: "load" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "load" }); await sleep(1500);
  const ev = (f, ...a) => page.evaluate(f, ...a);
  const st = () => ev(() => ({ g: document.querySelector('#gnav .gtab[aria-selected="true"]')?.dataset.g, sub: [...document.querySelectorAll("#tabs > *")].filter((e) => !e.hidden && getComputedStyle(e).display !== "none").map((e) => e.textContent.trim()), subHidden: document.getElementById("tabs").hidden, tab: (TABS.find((t) => document.getElementById("p-" + t[0]).classList.contains("on")) || [])[0] }));
  await ev(() => showTab("today")); await sleep(200);
  let s = await st();
  ok(`${tag} 묶음 5개`, await ev(() => [...document.querySelectorAll("#gnav .gtab")].map((b) => b.textContent.trim()).join(",") === "오늘,읽기,풀기,약점,자료"));
  ok(`${tag} 오늘: 세부 줄 숨김`, s.g === "today" && s.subHidden, JSON.stringify(s));
  await ev(() => document.querySelector('#gnav [data-g="solve"]').click()); await sleep(300);
  s = await st();
  ok(`${tag} 풀기 → 첫 탭 뻥뚫, 세부 5개(결재 포함)`, s.g === "solve" && s.tab === "bt" && s.sub.join(",") === "뻥뚫,복습 카드,기출·오답,함정 훈련,결재", JSON.stringify(s));
  ok(`${tag} 결재 칩은 /games/hr-desk/ 링크`, await ev(() => { const a = document.querySelector("#tabs .game-chip"); return !!a && /games\/hr-desk\/$/.test(a.getAttribute("href") || "") && a.target === "_blank"; }));
  await ev(() => document.querySelector('#tabs [data-id="exam"]').click()); await sleep(300);
  await ev(() => document.querySelector('#gnav [data-g="read"]').click()); await sleep(300);
  s = await st();
  ok(`${tag} 읽기: 회독·구조도·Claude 질문`, s.g === "read" && s.tab === "read" && s.sub.join(",") === "회독,구조도,Claude 질문", JSON.stringify(s));
  await ev(() => document.querySelector('#gnav [data-g="solve"]').click()); await sleep(300);
  ok(`${tag} 풀기로 돌아오면 마지막 본 기출·오답`, (await st()).tab === "exam");
  await ev(() => document.querySelector('#gnav [data-g="weak"]').click()); await sleep(300);
  s = await st();
  ok(`${tag} 약점: 약점·진단·기록`, s.sub.join(",") === "약점,진단·기록", JSON.stringify(s));
  await ev(() => document.querySelector('#gnav [data-g="ref"]').click()); await sleep(300);
  s = await st();
  ok(`${tag} 자료: 개정·대조·숫자(검색은 머리줄)`, s.sub.join(",") === "개정,대조·숫자", JSON.stringify(s));
  await ev(() => showTab("quiz")); await sleep(300);
  ok(`${tag} 다른 코드의 showTab 도 묶음 따라감`, (await st()).g === "solve");
  ok(`${tag} 구조도 칩은 대화상자 열기`, await ev(async () => { showTab("read"); document.querySelector("#tabs .om-global").click(); await new Promise((r) => setTimeout(r, 400)); const d = document.querySelector("dialog[open], .om-shell"); if (d) { const x = d.closest("dialog"); x && x.close && x.close(); } return !!d; }));
  ok(`${tag} 머리줄 높이 반영(--hh)`, await ev(() => Math.abs(parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--hh")) - document.querySelector("header").offsetHeight) <= 1));
  ok(`${tag} 가로 넘침 없음`, await ev(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.close();
}
ok("페이지 오류 없음", errors.length === 0, errors.join(" | "));
console.log(res.join("\n"));
await browser.close();
process.exit(res.some((x) => x.startsWith("FAIL")) ? 1 : 0);
