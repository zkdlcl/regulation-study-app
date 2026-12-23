import puppeteer from "puppeteer-core";

/* 현행 원문 문제 보완(gen-ctx.js): 앞 문장을 가리키는 말이 든 국제인도법 문장에는 원문 앞 문장이 붙고, OX 마다 물음 안내가 있다.
   현행 원문 문제 기능이 없는 빌드에서는 아무 일도 하지 않는다(그때는 건너뜀 한 줄만). */
const URL = process.env.TEST_URL || "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(e.message));
await page.setViewport({ width: 390, height: 844 });
await page.goto(URL, { waitUntil: "load" });
await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: "load" });
await new Promise((r) => setTimeout(r, 800));
const has = await page.evaluate(() => typeof genFacts === "function" && typeof genOx === "function");
if (!has) ok("현행 원문 문제 기능 없는 빌드: 건너뜀", await page.evaluate(() => !!window.GENCTX));
else {
  const r = await page.evaluate(async () => {
    const sq = (s) => s.replace(/\s+/g, "");
    for (const l of ["국제인도법", "운영규정"]) if (!lawReady(l)) await loadLaw(l);
    const fs = genFacts("국제인도법"), i = fs.findIndex((f) => /1929년 조약은 이러한/.test(f.s));
    const src = Object.fromEntries(D.articles.filter((a) => a.type === "a" && a.law === "국제인도법").map((a) => [a.no, sq(Object.assign(document.createElement("div"), { innerHTML: a.html }).textContent)]));
    const need = fs.filter((f) => f.need);
    const before = { n: fs.length, ids: fs.slice(0, 5).map((f) => f.s) };
    X.sess = false; await startGen([{ law: "국제인도법", topic: "0" }], 5, 5);
    const after = genFacts("국제인도법");
    return { i, q: i >= 0 ? genOx("국제인도법", i, false).q : "", qt: i >= 0 ? genOx("국제인도법", i, true).q : "",
      need: need.length, noctx: need.filter((f) => !f.ctx).length, ctxOk: need.every((f) => !f.ctx || src[f.no].includes(sq(f.ctx.replace(/^…/, "")))),
      reg: genFacts("운영규정").filter((f) => f.need).length, plain: genOx("국제인도법", fs.findIndex((f) => !f.need), true).q,
      stable: after.length === before.n && after.slice(0, 5).every((f, k) => f && f.s === before.ids[k]), sess: X.custom.length, byId: !!genById(`g:국제인도법:${i}:t`) };
  });
  ok("제보 문장에 앞 문장이 붙음", r.i >= 0 && /앞 문장: 제1차 세계대전\(1914-1918\).*포로로 잡혔다\.\n\n▶ /s.test(r.q), r.q.slice(0, 60).replace(/\n/g, " "));
  ok("원문 그대로(O) 문제의 ▶ 문장은 원문", /▶ 1925년과 1929년 조약은 이러한 상황 전개에 따라 채택되었다\./.test(r.qt));
  ok("물음 안내가 있음", /원문 그대로면 O, 낱말 하나가 바뀌었으면 X/.test(r.q) && /원문 그대로면 O/.test(r.plain) && !/앞 문장/.test(r.plain));
  ok("앞 문장은 수록본 원문 그대로", r.ctxOk && r.need >= 10, `need=${r.need} noctx=${r.noctx}`);
  ok("조문형 규정에는 붙이지 않음", r.reg === 0);
  ok("문제 순번이 바뀌지 않음(학습 기록 유지) · 묶음 시작 · 번호로 다시 열기", r.stable && r.sess >= 5 && r.byId, `sess=${r.sess}`);
}
ok("페이지 오류 없음", errors.length === 0, errors.join(" / "));
console.log(res.join("\n"));
await browser.close();
