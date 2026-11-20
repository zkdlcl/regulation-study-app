import puppeteer from "puppeteer-core";

/* 뻥뚫 쉬움·보통 빈칸 보충(bt-fill.js): 고른 빈칸 수만큼 채움, 매번 바꾸기/고정, 핵심어 없는 조문도 출제, '약한 것 먼저' 동점 섞기, 세션 안 같은 칸 */
const URL = process.env.TEST_URL || "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(e.message));
await page.setViewport({ width: 390, height: 844 });
await page.goto(URL, { waitUntil: "load" });
await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: "load" });
await new Promise((r) => setTimeout(r, 800));
const r = await page.evaluate(async () => {
  for (const l of ["운영규정", "국제인도법"]) if (!lawReady(l)) await loadLaw(l);
  const as = D.articles.filter((a) => a.type === "a" && a.law === "운영규정").slice(10, 16);
  const run = (lv, max, shuf) => { Object.assign(BT, { law: "운영규정", topic: "0", lv, max, shuf }); BT.salts = {}; BT.keeps = {}; BT.only = null; return as.map((a) => [...btBuild(a).querySelectorAll("[data-ans]")].map((x) => x.dataset.ans)); };
  const marked = (lv) => as.map((a) => BTFILL.marked(a, lv));
  const m20 = run(2, 20, 1), m20b = run(2, 20, 1), f1 = run(2, 20, 0), f2 = run(2, 20, 0), e20 = run(1, 20, 1), all = run(1, 0, 1), m5 = run(2, 5, 1);
  /* 핵심어(b1)는 보충해도 모두 들어 있다 */
  const keyIn = as.every((a, k) => { const d = document.createElement("div"); d.innerHTML = a.html; return [...d.querySelectorAll(".b.b1")].every((b) => m20[k].includes(b.textContent)); });
  Object.assign(BT, { lv: 2, max: 20, shuf: 1 }); BT.salts = {}; BT.keeps = {};
  const same = [...btBuild(as[2]).querySelectorAll("[data-ans]")].map((x) => x.dataset.ans).join() === [...btBuild(as[2]).querySelectorAll("[data-ans]")].map((x) => x.dataset.ans).join();
  Object.assign(BT, { law: "국제인도법", topic: "0", lv: 1, max: 20 }); const ih1 = btCands().length;
  Object.assign(BT, { lv: 1, max: 0 }); const ih0 = btCands().length;
  Object.assign(BT, { law: "조직법", topic: "0", lv: 2, max: 20, ord: "weak", cnt: 10 }); if (!lawReady("조직법")) await loadLaw("조직법");
  const weak = [0, 1, 2, 3].map(() => btPick().map((a) => a.no).join());
  const easyNoise = e20.flat().filter((w) => !/\d/.test(w) && !/(장관|회장|총장|기관장|위원장|위원회|총회|이사회|이사|감사|원장|본부장|본부|지사|사무처|의장|국장|부장|팀장|대표|국가|정부|체약국|당사국|당사자|국제적십자위원회|적십자사|적신월사|연맹|재판소|안전보장이사회|유엔|ICRC|IFRC)$/.test(w));
  return { m20: m20.map((x) => x.length), keyIn, diff: m20.some((x, k) => x.join() !== m20b[k].join()), fixed: f1.every((x, k) => x.join() === f2[k].join()), e20: e20.map((x) => x.length), all: all.map((x) => x.length), mk1: marked(1), m5: m5.map((x) => x.length), same, ih1, ih0, weak, easyNoise: easyNoise.filter((w) => !as.some((a) => a.html.includes(`class="b b1">${w}<`))), refNo: m20.flat().some((w) => /^제\d+조/.test(w) && !as.some((a) => a.html.includes(`>${w}<`))) };
});
ok("보통 20개: 핵심어+보충으로 조문마다 최대 20칸(낱말이 모자란 조문만 적게)", r.m20.filter((n) => n === 20).length >= 4 && r.m20.every((n) => n <= 20), JSON.stringify(r.m20));
ok("핵심어는 빠짐없이 가림", r.keyIn);
ok("매번 바꾸기: 세션마다 보충 칸이 달라짐", r.diff);
ok("고정: 늘 같은 칸", r.fixed);
ok("같은 세션 안 다시 그려도 같은 칸", r.same);
ok("5개: 정확히 5칸", r.m5.every((n) => n === 5), JSON.stringify(r.m5));
ok("쉬움 보충은 숫자·기관·직위 낱말만", r.easyNoise.length === 0 && r.e20.every((n, k) => n >= r.mk1[k]), JSON.stringify(r.easyNoise.slice(0, 5)));
ok("'전부'는 보충하지 않음(핵심어만)", r.all.every((n, k) => n === r.mk1[k]), JSON.stringify(r.all));
ok("조문 번호 참조는 보충하지 않음", !r.refNo);
ok("핵심어 없는 조문도 출제(국제인도법 쉬움)", r.ih1 > r.ih0, `${r.ih0}→${r.ih1}`);
ok("'약한 것 먼저' 안 푼 조문끼리 섞임", new Set(r.weak).size > 1, r.weak[0].slice(0, 30));
ok("페이지 오류 없음", errors.length === 0, errors.join(" / "));
console.log(res.join("\n"));
await browser.close();
