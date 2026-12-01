import puppeteer from "puppeteer-core";

/* 학습 기록 파일 저장·합치기(rec-io.js): 폰↔태블릿을 서버 없이 양방향으로 옮길 때 둘 다 남는지 */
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

/* 1) 합치기 규칙: 폰(A)과 태블릿(B)이 각자 공부한 기록 */
const r = await ev(() => {
  const T = 1795000000000;
  const A = { upd: T + 50, theme: "dark", checks: { x: true }, reads: { "조직법:1": 3, "정관:2": 1 },
    cards: { c1: { box: 2, right: 3, wrong: 1, due: T + 9 }, c2: { box: 0, right: 0, wrong: 0, due: T } },
    log: [{ t: T + 1, id: "a", ok: true, tag: "읽고" }, { t: T + 3, id: "b", ok: false, tag: "읽고" }],
    sessions: [{ t: T + 1, tag: "읽고", n: 2, ok: 1 }], papers: [],
    ex: { e1: { n: 1, w: 0, last: true, t: T + 5 } }, rskip: { "보수:별표8": 1 },
    tts: { 국제인도법: { tr: { "01": { n: 1, t: 0, d: T + 2 } }, cur: "01", at: T + 2 } }, btp: { law: "정관" } };
  const B = { upd: T + 90, theme: "light", checks: { x: false, y: true }, reads: { "조직법:1": 2, "운영규정:5": 1 },
    cards: { c1: { box: 1, right: 2, wrong: 1, due: T + 1 }, c2: { box: 1, right: 1, wrong: 0, due: T + 7 } },
    log: [{ t: T + 1, id: "a", ok: true, tag: "읽고" }, { t: T + 2, id: "c", ok: true, tag: "카드" }],
    sessions: [{ t: T + 2, tag: "카드", n: 1, ok: 1 }], papers: [],
    ex: { e1: { n: 2, w: 1, last: false, t: T + 8 }, e2: { n: 1, w: 0, last: true, t: T + 8 } },
    tts: { 국제인도법: { tr: { "02": { n: 1, t: 0, d: T + 9 } }, cur: "02", at: T + 9 } }, btp: { law: "운영규정" } };
  const ab = RECIO.merge(JSON.parse(JSON.stringify(A)), JSON.parse(JSON.stringify(B))).out;
  const ba = RECIO.merge(JSON.parse(JSON.stringify(B)), JSON.parse(JSON.stringify(A))).out;
  const srt = (o) => JSON.stringify(o, (k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((x) => [x, v[x]])) : v));
  return { ab, same: srt(ab) === srt(ba) };
});
const m = r.ab;
ok("회독 횟수는 큰 값·양쪽 조문 모두", m.reads["조직법:1"] === 3 && m.reads["정관:2"] === 1 && m.reads["운영규정:5"] === 1, JSON.stringify(m.reads));
ok("카드는 많이 푼 쪽", m.cards.c1.right === 3 && m.cards.c2.right === 1, JSON.stringify(m.cards));
ok("풀이 로그 합집합·중복 없음·시간순", m.log.length === 3 && m.log.map((x) => x.id).join("") === "acb", JSON.stringify(m.log.map((x) => x.id)));
ok("세션 합집합", m.sessions.length === 2);
ok("기출 오답은 새 시각 쪽 + 새 문항", m.ex.e1.n === 2 && !!m.ex.e2);
ok("한쪽에만 있는 항목 유지", m.rskip["보수:별표8"] === 1 && m.checks.y === true);
ok("듣기 편별 기록 둘 다, 현재 편은 최근 쪽", !!m.tts.국제인도법.tr["01"] && !!m.tts.국제인도법.tr["02"] && m.tts.국제인도법.cur === "02");
ok("설정값은 최근 기기 쪽", m.theme === "light" && m.btp.law === "운영규정" && m.checks.x === false);
ok("합치는 방향과 무관(A+B = B+A)", r.same);

/* 2) 형식: 아티팩트 DB·backup 모양 {upd, json} 과 기록 그대로 둘 다 받기, 엉뚱한 것은 거부 */
const p = await ev(() => {
  const s = { reads: { k: 1 }, upd: 5 };
  const a = RECIO.parse(JSON.stringify({ upd: 7, json: JSON.stringify({ reads: { k: 1 } }) }));
  const b = RECIO.parse(JSON.stringify(s));
  let bad = false; try { RECIO.parse('{"hello":1}'); } catch (e) { bad = true; }
  const back = RECIO.parse(RECIO.payload());
  return { a: a.reads.k === 1 && a.upd === 7, b: b.reads.k === 1, bad, back: !!back.reads };
});
ok("{upd,json} 형식 읽기", p.a); ok("기록 그대로 읽기", p.b); ok("기록 아닌 JSON 거부", p.bad); ok("저장 형식 왕복", p.back);

/* 3) 실험실 탭 칩과 붙여넣기 합치기 */
await ev(() => { S.reads = { "조직법:1": 1 }; save(); showTab("lab"); }); await sleep(400);
const chips = await ev(() => ["rio-save", "rio-open", "lab-exp", "rio-paste", "rio-replace", "lab-rst"].every((id) => !!document.getElementById(id)));
ok("백업 칩 6개", chips);
await ev(() => document.getElementById("rio-paste").click()); await sleep(200);
await ev((t) => { document.getElementById("dlg-ta").value = t; document.getElementById("dlg-ok").click(); },
  JSON.stringify({ upd: 1, json: JSON.stringify({ reads: { "정관:9": 2 }, cards: {}, log: [] }) }));
await sleep(2200);
const after = await ev(() => JSON.parse(localStorage.getItem("orgmaster.v1")).reads);
ok("붙여넣기는 덮지 않고 합침(새로고침 뒤)", after["조직법:1"] === 1 && after["정관:9"] === 2, JSON.stringify(after));
const wide = await ev(() => document.documentElement.scrollWidth <= innerWidth + 1);
ok("가로 넘침 없음", wide);
/* 4) 백업 배지(아티팩트 밖): 기록 있고 백업 없음 → 표시, 저장하면 사라짐, 8일 지나면 다시 */
await ev(() => { localStorage.removeItem("orgmaster.bk"); RECIO.bkBadge(); }); await sleep(100);
const b1 = await ev(() => { const b = document.getElementById("rio-bk"); return b ? b.textContent : null; });
ok("미백업 배지(폰은 💾!)", b1 === "💾!", String(b1));
const wide2 = await ev(() => document.documentElement.scrollWidth <= innerWidth + 1);
ok("배지 있어도 가로 넘침 없음(폰)", wide2);
await ev(() => RECIO.markBk()); await sleep(100);
ok("백업하면 배지 사라짐", await ev(() => !document.getElementById("rio-bk")));
await ev(() => { localStorage.setItem("orgmaster.bk", String(Date.now() - 8 * 864e5)); RECIO.bkBadge(); }); await sleep(100);
const b2 = await ev(() => { const b = document.getElementById("rio-bk"); return b ? b.textContent : null; });
ok("8일 지나면 배지 다시", b2 === "💾8", String(b2));
await ev(() => showTab("lab")); await sleep(300);
ok("실험실에 보관·백업 상태 표시", await ev(() => /마지막 백업: 8일 전/.test(document.getElementById("p-lab").textContent)));
ok("페이지 오류 없음", errors.length === 0, errors.join(" | "));

console.log(res.join("\n"));
await browser.close();
process.exit(res.some((x) => x.startsWith("FAIL")) ? 1 : 0);
