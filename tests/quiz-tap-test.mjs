import puppeteer from "puppeteer-core";

/* 복습 카드 버튼 무반응 보호(quiz-tap.js): click 이 안 와도 누름(pointerup)으로 채점, 정답이 보이는데 Q.shown 이 거짓이어도 채점, 두 번 채점하지 않음 */
const URL = process.env.TEST_URL || "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(e.message));
await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
await page.goto(URL, { waitUntil: "load" });
await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: "load" }); await sleep(800);
const ev = (f, ...a) => page.evaluate(f, ...a);
await ev(() => { const cs = D.cards.slice(0, 6); cs.forEach((c) => { S.cards[c.id] = { box: 0, right: 0, wrong: 1, due: 0 }; }); Q.queue = cs; Q.i = 0; Q.hist = []; Q.retry = "none"; Q.sess = { t: Date.now(), tag: "t", n: 0, ok: 0, retryOk: 0, retry: 0, ms: 0, study: 0 }; showTab("quiz"); drawCard(); });
await sleep(300);
/* 브라우저가 click 을 보내지 않은 경우: pointerup 만 보낸다 */
const upOnly = (id) => ev((id) => { const b = document.getElementById(id); const r = b.getBoundingClientRect(); b.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerType: "touch", clientX: r.x + 5, clientY: r.y + 5 })); }, id);
await upOnly("q-reveal"); await sleep(700);
ok("click 없는 누름 → 정답 보기", await ev(() => Q.shown && !!document.getElementById("q-right")));
const n0 = await ev(() => S.log.length);
await upOnly("q-right"); await sleep(700);
ok("click 없는 누름 → 알았다 채점(한 번만)", await ev((n) => Q.i === 1 && S.log.length === n + 1 && S.log[S.log.length - 1].ok === true, n0));
/* 정상 탭: click 이 오면 대신 누르지 않는다(두 번 채점 안 함) */
await page.tap("#q-reveal"); await sleep(300);
const n1 = await ev(() => S.log.length);
await page.tap("#q-wrong"); await sleep(800);
ok("정상 탭은 한 번만 채점", await ev((n) => Q.i === 2 && S.log.length === n + 1 && S.log[S.log.length - 1].ok === false, n1));
/* 정답이 보이는데 Q.shown 이 거짓 */
await page.tap("#q-reveal"); await sleep(300);
await ev(() => { Q.shown = false; });
await page.tap("#q-right"); await sleep(500);
ok("Q.shown 이 거짓이어도 채점 버튼으로 채점", await ev(() => Q.i === 3));
/* ③ 정답 보기 버튼은 disabled 로 만들지 않고 흐리게, 포커스는 입력칸에서 채점 버튼으로 */
await page.tap("#q-in"); await page.keyboard.type("abc"); await page.tap("#q-reveal"); await sleep(300);
ok("정답 보기 버튼은 disabled 가 아니라 흐리게", await ev(() => { const b = document.getElementById("q-reveal"); return !b.disabled && b.classList.contains("is-off") && b.getAttribute("aria-disabled") === "true"; }));
const i3 = await ev(() => Q.i); await page.tap("#q-reveal"); await sleep(600);
ok("흐린 정답 보기를 다시 눌러도 아무 일 없음", await ev((i) => Q.i === i && Q.shown, i3));
await page.tap("#q-right"); await sleep(500);
await page.tap("#q-in"); await page.keyboard.type("abc"); await page.keyboard.press("Enter"); await sleep(300);
ok("입력칸에서 Enter 로 정답을 보면 포커스가 알았다 버튼으로", await ev(() => Q.shown && document.activeElement && document.activeElement.id === "q-right"));
await page.tap("#q-right"); await sleep(500);
ok("그다음 알았다 정상", await ev((i) => Q.i === i + 2, i3));
const diag = await ev(() => JSON.parse(localStorage.getItem("diag-log") || "[]").map((e) => e.type));
ok("진단 기록에 tapfix·shownfix", diag.includes("tapfix") && diag.includes("shownfix") && diag.includes("rv") && diag.includes("tp"), diag.slice(-6).join(","));
ok("페이지 오류 없음", errors.length === 0, errors.join(" / "));
console.log(res.join("\n"));
await browser.close();
