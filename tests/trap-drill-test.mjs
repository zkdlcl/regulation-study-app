import puppeteer from "puppeteer-core";

/* 함정 훈련 해설의 규정·조문·별표를 회독과 같은 참조 링크(.xr)로 연다. 못 찾는 표기는 평문. */
const URL = "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(e.message));
await page.setViewport({ width: 1180, height: 820 });
await page.goto(URL, { waitUntil: "load" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "load" }); await sleep(500);
const ev = (f, ...a) => page.evaluate(f, ...a);

await ev(() => document.querySelector('#gnav [data-g="solve"]').click());
await ev(() => document.querySelector('#tabs [data-id="trap"]').click());
await sleep(200);
ok("풀기 → 함정 훈련", await ev(() => document.getElementById("p-trap").classList.contains("on") && /함정 훈련/.test(document.getElementById("p-trap").textContent)));

const fresh = await ev(() => {
  const t = TD.BANK.find((r) => r.id === "past-07-20④");
  const q = TD.compose(t, !t.o);
  q.done = false; q.stem = null; q.marks = [null, null, null, null];
  TD.showSolved(q);
  TD.X.qs[0].done = false;
  TD.X.qs[0].stem = null;
  TD.X.qs[0].marks = [null, null, null, null];
  renderers.trap();
  return { xr: document.querySelectorAll("#p-trap .xr").length, stem: document.querySelectorAll("#p-trap .td-s").length };
});
ok("채점 전에는 보기에 조문 링크 없음", fresh.xr === 0 && fresh.stem === 4, JSON.stringify(fresh));

const solved = await ev(() => {
  const t = TD.BANK.find((r) => r.id === "past-07-20④");
  TD.showSolved(TD.compose(t, !t.o));
  const box = [...document.querySelectorAll("#p-trap .td-fb")].find((el) => el.textContent.includes("제8조제2항"));
  const xr = [...box.querySelectorAll(".xr")].map((e) => ({ t: e.textContent, x: e.dataset.x, sub: e.dataset.sub || "" }));
  return { xr, optPlain: [...document.querySelectorAll("#p-trap .td-s .xr")].length };
});
ok("보기 본문은 링크가 아니고 해설만 링크", solved.optPlain === 0, JSON.stringify(solved));
ok("근거 조문 링크(감사운영규정 제7조)", solved.xr.some((e) => e.x === "a|감사운영규정:7" && e.t.includes("제7조")));
ok("원문 속 제8조제2항 링크", solved.xr.some((e) => e.x === "a|감사운영규정:8" && e.sub === "제2항" && e.t === "제8조제2항"), JSON.stringify(solved.xr));
await page.screenshot({ path: "tests/trap-drill-link.png" });

await ev(() => [...document.querySelectorAll("#p-trap .xr")].find((e) => e.dataset.x === "a|감사운영규정:8").click());
await sleep(600);
const pan8 = await ev(() => ({ open: pkOpen(), tab: document.getElementById("p-trap").classList.contains("on"), ti: document.getElementById("pk-ti").textContent, hit: !!document.querySelector("#pk-body .pk-hit") }));
ok("제8조제2항 → 참조 패널 제8조, 함정 화면 유지", pan8.open && pan8.tab && /감사운영규정/.test(pan8.ti) && /제8조/.test(pan8.ti) && pan8.hit, JSON.stringify(pan8));
await page.screenshot({ path: "tests/trap-drill-link.png" });

await ev(() => closePeek());
await ev(() => [...document.querySelectorAll("#p-trap .xr")].find((e) => e.dataset.x === "a|감사운영규정:7").click());
await sleep(400);
ok("근거 표기 → 제7조 패널", await ev(() => /제7조/.test(document.getElementById("pk-ti").textContent) && !/제8조/.test(document.getElementById("pk-ti").textContent)));
await ev(() => closePeek());

const cross = await ev(() => {
  const t = TD.BANK.find((r) => r.id === "past-10-14②");
  TD.showSolved(TD.compose(t, !t.o));
  const box = [...document.querySelectorAll("#p-trap .td-fb")].find((el) => (el.textContent || "").includes("제55조"));
  const xr = box ? [...box.querySelectorAll(".xr")].map((e) => e.textContent + "→" + e.dataset.x + (e.dataset.sub ? "#" + e.dataset.sub : "")) : [];
  return { xr, law: t.a };
});
ok("다른 규정 해설의 운영규정 제55조의2 링크", cross.xr.some((s) => s.includes("→a|운영규정:55의2")), JSON.stringify(cross));

const plain = await ev(() => {
  const t = TD.BANK.find((r) => r.a === "국제인도법:제15장 2)" && (r.w || "").includes("제1협약 제9조"));
  TD.showSolved(TD.compose(t, !t.o));
  const box = [...document.querySelectorAll("#p-trap .td-fb")].find((el) => (el.textContent || "").includes("제1협약"));
  const cite = [...box.querySelectorAll(".xr")].find((e) => e.dataset.x === "a|국제인도법:제15장 2)");
  const bad = [...box.querySelectorAll(".xr")].filter((e) => /제9조|제1협약/.test(e.textContent) && e.dataset.x !== "a|국제인도법:제15장 2)");
  return { cite: cite && cite.textContent, bad: bad.map((e) => e.textContent + "→" + e.dataset.x), has9: box.textContent.includes("제9조") };
});
ok("인도법 절 표기는 링크", plain.cite && plain.cite.includes("제15장"), JSON.stringify(plain));
ok("교재에 없는 제1협약 제9조는 평문", plain.has9 && plain.bad.length === 0, JSON.stringify(plain));

await ev(() => [...document.querySelectorAll("#p-trap .xr")].find((e) => e.dataset.x === "a|국제인도법:제15장 2)").click());
await sleep(700);
ok("인도법 절 링크 → 그 절 패널", await ev(() => pkOpen() && /국제인도법/.test(document.getElementById("pk-ti").textContent)));
await ev(() => closePeek());

const byeol = await ev(() => {
  const t = TD.BANK.find((r) => r.a === "여비규정:별표2");
  const spec = TD.refSpec(t);
  TD.showSolved(TD.compose(t, !t.o));
  const hit = [...document.querySelectorAll("#p-trap .td-fb .xr")].find((e) => e.textContent.includes("별표"));
  return { spec, t: hit && hit.textContent, x: hit && hit.dataset.x };
});
ok("별표 근거는 별표 패널 키", byeol.spec === "b|여비규정:2" && byeol.x === "b|여비규정:2", JSON.stringify(byeol));
await ev(() => [...document.querySelectorAll("#p-trap .xr")].find((e) => e.dataset.x === "b|여비규정:2").click());
await sleep(700);
ok("별표 링크 → 별표 패널", await ev(() => pkOpen() && /별표/.test(document.getElementById("pk-ti").textContent) && /여비규정/.test(document.getElementById("pk-ti").textContent)));
await page.screenshot({ path: "tests/trap-drill-byeol.png" });
await ev(() => closePeek());

const flow = await ev(() => {
  document.querySelector("[data-tdquit]").click();
  document.querySelector('[data-tdlaw="감사운영규정"]').click();
  document.querySelector("[data-tdgo]").click();
  const q = TD.X.qs[0];
  document.querySelector(`[data-tdstem="${q.stemX ? "x" : "o"}"]`).click();
  q.opts.forEach((r, i) => document.querySelector(`[data-tdm="${i}:${r.o ? "o" : "x"}"]`).click());
  document.querySelector('[data-tdc="확실"]').click();
  const cites = [...document.querySelectorAll("#p-trap .td-fb .mute .xr")].map((e) => e.dataset.x);
  return { n: document.querySelectorAll("#p-trap .td-fb").length, cites, opts: document.querySelectorAll("#p-trap .td-s .xr").length };
});
ok("칩으로 풀어 채점하면 해설 조문 링크", flow.n === 4 && flow.opts === 0 && flow.cites.length >= 1 && flow.cites.every((x) => x.startsWith("a|감사운영규정:")), JSON.stringify(flow));

await page.setViewport({ width: 390, height: 844 });
await ev(() => [...document.querySelectorAll("#p-trap .td-fb .xr")][0].click());
await sleep(500);
ok("폰에서도 패널이 열림", await ev(() => pkOpen() && document.getElementById("p-trap").classList.contains("on")));
await page.screenshot({ path: "tests/trap-drill-phone.png" });

ok("브라우저 오류 없음", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(res.join("\n"));
process.exit(res.some((r) => r.startsWith("FAIL")) ? 1 : 0);
