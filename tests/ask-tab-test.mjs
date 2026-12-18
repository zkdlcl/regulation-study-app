import puppeteer from "puppeteer-core";

/* 💬 AI와 같이 외우기(ask-tab.js): 범위 원문·기출 함정·채점 규칙이 든 프롬프트, 다섯 방식, 없는 파일 경로 없음, 복사 */
const URL = process.env.TEST_URL || "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(e.message));
await page.setViewport({ width: 390, height: 844 });
await page.goto(URL, { waitUntil: "load" });
await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: "load" }); await sleep(800);
const ev = (f, ...a) => page.evaluate(f, ...a);
const txt = () => ev(() => document.getElementById("ask-pre").textContent);
await ev(() => showTab("ask")); await sleep(1500);
ok("AI 질문 화면에 Claude 문구 없음", await ev(() => !/claude|클로드/i.test(document.getElementById("p-ask").textContent) && /AI와 같이 외우기/.test(document.getElementById("p-ask").textContent)));
ok("방식 칩 5개", (await ev(() => document.querySelectorAll("[data-askkind]").length)) === 5);
await page.click('[data-asklaw="조직법"]'); await sleep(1000);
let t = await txt();
ok("조직법 함정: 원문 조문이 들어감", /\[조직법 제11조 중앙위원회\]/.test(t) && /회장을 포함한 28명의 위원으로 구성하며/.test(t));
ok("채점 규칙(확신도·동의어 오답·바뀐 낱말 먼저)", /확신도/.test(t) && /동의어/.test(t) && /어느 낱말이 바뀌었는지/.test(t));
ok("기출 함정 목록", /\[기출 함정\]/.test(t) && /'회장을 포함한' → /.test(t), (t.match(/\[기출 함정\][^\n]*\n- [^\n]*/) || [""])[0].slice(0, 80));
ok("없는 파일 경로를 가리키지 않음", !/docs\/03_|기출문제\//.test(t));
ok("복사 버튼 켜짐", await ev(() => !document.getElementById("ask-copy").disabled));
await page.click('[data-askkind="blank"]'); await sleep(800); t = await txt();
ok("백지 복원: 정답 먼저 보여주지 않기 · 함정 목록 없음", /원문이나 정답을 보여주지 마/.test(t) && !/\[기출 함정\]/.test(t));
await page.click('[data-asklaw="운영규정"]'); await sleep(150);   /* 빨리 바꿔도 마지막 범위 결과가 남아야 한다 */
const tops = await ev(() => [...document.querySelectorAll("[data-asktopic]")].map((b) => b.dataset.asktopic));
const tv = tops.find((v) => /^\d+$/.test(v) && v !== "0"); await ev((v) => document.querySelector(`[data-asktopic="${v}"]`).scrollIntoView({ block: "center", inline: "center" }), tv); await page.click(`[data-asktopic="${tv}"]`); await sleep(1500); t = await txt();
ok("운영규정 주제 범위로 좁히면 그 범위 조문만", /\[운영규정 제/.test(t) && !/분량 때문에/.test(await ev(() => document.getElementById("ask-info").textContent)), JSON.stringify(await ev(() => [ASK.A, document.getElementById("ask-info").textContent])) + " tops=" + tops.slice(0,4));
await page.click('[data-asklaw="국제인도법"]'); await sleep(1500); await page.click('[data-askkind="case"]'); await sleep(800); t = await txt();
ok("국제인도법 사례 문제(지연 로딩 규정)", /\[국제인도법 /.test(t) && /사례 문제/.test(t));
ok("분량 상한 안", t.length < 22000, t.length);
/* 오답: 틀린 카드가 있으면 그 카드와 원문 */
await ev(() => { const c = D.cards.find((x) => x.art && x.art.startsWith("정관:")); S.cards[c.id] = { box: 0, right: 0, wrong: 1, due: 0, last: false }; S.log.push({ t: Date.now(), id: c.id, ok: false }); window._wc = c; });
await page.click('[data-asklaw="정관"]'); await sleep(800); await page.click('[data-askkind="wrong"]'); await sleep(1000); t = await txt();
ok("오답 원인: 틀린 카드와 원문", await ev((t) => t.includes("[최근 틀린 문제]") && t.includes("정답: " + window._wc.a) && t.includes("[" + window._wc.art.replace(":", " 제") + "조"), t));
await page.click("[data-asknext]"); await sleep(1200);
ok("다음 시험 범위", /차 /.test(await ev(() => document.getElementById("ask-info").textContent)));
ok("고른 설정 기억", await ev(() => S.askp && S.askp.kind === "wrong" && S.askp.next === 1));
ok("페이지 오류 없음", errors.length === 0, errors.join(" / "));
console.log(res.join("\n"));
await browser.close();
