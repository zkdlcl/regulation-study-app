import puppeteer from "puppeteer-core";

/* 통합검색이 별표·인사서식 안의 글도 찾는지(여비규정 국외여비 등급표 '수도'), '원문 보기'로 그 별표·그 줄로 가는지 */
const URL = "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(e.message));
await page.setViewport({ width: 1280, height: 800 });
await page.goto(URL, { waitUntil: "load" }); await sleep(1500);
const ev = (f, ...a) => page.evaluate(f, ...a);

await page.click("#gsearch"); await page.keyboard.type("수도"); await sleep(3500);   /* 모든 규정 불러오기 */
const r = await ev(() => ({
  chip: [...document.querySelectorAll("#f-sc button")].map((b) => b.textContent.trim()).find((t) => /^여비규정/.test(t)),
  hits: [...document.querySelectorAll("#p-find .fr2")].filter((c) => /여비규정/.test(c.querySelector(".badge").textContent)).map((c) => c.querySelector(".fr2-m").textContent),
}));
ok("여비규정 건수가 0이 아님", r.chip && !/\(0\)/.test(r.chip), r.chip);
ok("여비규정 별표 결과", r.hits.some((t) => /별표/.test(t)), r.hits.join(" | "));
const nIdx = await ev(() => findIndex().filter((d) => d.ref).length);
ok("별표 색인 여러 개(모든 규정)", nIdx >= 10, String(nIdx));

await ev(() => [...document.querySelectorAll("#p-find .fr2")].find((c) => /여비규정/.test(c.querySelector(".badge").textContent) && /별표/.test(c.textContent)).querySelector("[data-fref]").click());
await sleep(1500);
const g = await ev(() => { const f = [...document.querySelectorAll("#p-read .flash")].find((x) => /수도/.test(x.textContent)); const r2 = f && f.getBoundingClientRect();
  return { tab: document.getElementById("p-read").classList.contains("on"), law: R.law, flash: f ? f.textContent.slice(0, 60) : "", inView: !!r2 && r2.top >= 0 && r2.bottom <= innerHeight }; });
ok("회독 탭 여비규정으로 이동", g.tab && g.law === "여비규정", g.law);
ok("'수도' 줄로 스크롤·깜빡임", /수도/.test(g.flash) && g.inView, g.flash);

/* 조문 결과는 예전대로(data-fgo) */
await ev(() => { showTab("find"); const i = document.getElementById("gsearch"); i.value = "서면의결"; i.dispatchEvent(new Event("input", { bubbles: true })); }); await sleep(800);
ok("조문 결과는 기존 원문 보기 유지", await ev(() => !!document.querySelector("#p-find [data-fgo]")));
ok("페이지 오류 없음", errors.length === 0, errors.join(" | "));
console.log(res.join("\n"));
await browser.close();
process.exit(res.some((x) => x.startsWith("FAIL")) ? 1 : 0);
