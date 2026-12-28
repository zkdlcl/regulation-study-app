import puppeteer from "puppeteer-core";
import { readFileSync } from "fs";

/* 기출 근거 DB 연결: 기출 풀이 후 근거 상자, 근거 조문 패널, 회독 배지 */
const KB = JSON.parse(readFileSync(new globalThis.URL("../kb/exam_kb.json", import.meta.url), "utf8"));
const URL = "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(e.message));
await page.setViewport({ width: 1180, height: 820 });
await page.goto(URL, { waitUntil: "load" }); await sleep(600);

const n = await page.evaluate(() => ({ items: Object.keys(D.kb.items).length, arts: Object.keys(D.kb.arts).length }));
ok("앱 데이터에 근거 DB가 들어감", n.items === Object.keys(KB.items).length && n.arts === Object.keys(KB.arts).length, JSON.stringify(n));

// 기록이 있는 2018년 기출 문항 하나를 풀어 본다
const id = Object.keys(KB.items).find((k) => k.startsWith("past-01-") && KB.items[k].kind === "mc");
const grp = id.split("-").slice(0, 2).join("-"), no = +id.split("-")[2];
await page.evaluate(() => showTab("exam")); await sleep(300);
await page.evaluate((g) => document.querySelector(`[data-xstart="${g}"]`).click(), grp);
for (let i = 0; i < 30 && !(await page.evaluate(() => X.sess && X.queue.length)); i++) await sleep(200);
await page.evaluate((id) => { X.i = X.queue.findIndex((e) => e.id === id); X.picked = null; X.shown = false; drawX(); }, id); await sleep(200);
ok("풀기 전에는 근거 상자 없음", await page.evaluate(() => !document.querySelector(".kbx")));
await page.evaluate(() => document.querySelector(".xc").click()); await sleep(300);
const box = await page.evaluate(() => { const b = document.querySelector(".kbx"); return b && { chips: [...b.querySelectorAll("[data-kbart]")].map((x) => x.dataset.kbart), text: b.textContent.replace(/\s+/g, " ").slice(0, 120) }; });
ok(`정답 공개 뒤 근거 상자 (${id})`, box && box.chips.length === KB.items[id].arts.length, JSON.stringify(box));
await page.evaluate(() => document.querySelector("[data-kbart]").click()); await sleep(800);
const pk = await page.evaluate(() => ({ open: !document.getElementById("pk").hidden, ti: document.getElementById("pk-ti").textContent.replace(/\s+/g, " ").trim() }));
ok("근거 조문을 누르면 원문 패널", pk.open && pk.ti.length > 0, JSON.stringify(pk));
await page.evaluate(() => closePeek()); await page.screenshot({ path: "kb-exam.png" });

// 복습 카드: 함정 카드·기출 배지·우선순서
await page.evaluate(() => { X.sess = null; showTab("quiz"); Q.sess = null; Q.group = "g2"; drawQuizHome(); }); await sleep(300);
const fc = await page.evaluate(() => [...document.querySelectorAll("[data-kbf]")].map((b) => b.textContent.trim()));
ok("카드 고르기 칩 3개", fc.length === 3 && /^함정 \d+/.test(fc[2]), fc.join(" | "));
await page.evaluate(() => document.querySelector('[data-kbf="trap"]').click()); await sleep(200);
const tq = await page.evaluate(() => { Q.mode = "all"; Q.limit = 0; Q.scope = false; const q = buildQueue(); return { n: q.length, all: q.every((c) => c.trap), on: document.querySelector('[data-kbf="trap"]').classList.contains("on") }; });
ok("함정 칩: 함정 카드만", tq.n > 0 && tq.all && tq.on, JSON.stringify(tq));
await page.evaluate(() => { Q.mode = "new"; Q.kbf = "all"; Q.limit = 0; }); 
const ord = await page.evaluate(() => { const q = buildQueue().filter((c) => !S.cards[c.id]).map(cardTier); return q.every((t, i) => !i || q[i - 1] <= t); });
ok("같은 상자 안에서 함정 → 기출 → 나머지 순서", ord);
const lim = await page.evaluate(() => { Q.limit = 10; const n = buildQueue().length; Q.limit = 0; return n; });
ok("장수 제한 유지", lim === 10, String(lim));
await page.evaluate(() => { const c = D.cards.find((c) => c.trap && c.trap[0] && !S.cards[c.id]); Q.mode = "due"; Q.study = false; Q.queue = [c]; Q.i = 0; Q.hist = []; Q.sess = { t: Date.now(), tag: "", n: 0, ok: 0, retryOk: 0, retry: 0, ms: 0, study: 0 }; drawCard(); }); await sleep(200);
const b1 = await page.evaluate(() => ({ b: [...document.querySelectorAll(".kbcb")].map((x) => x.textContent), line: !!document.querySelector(".kbcard"), a: Q.queue[0].a, q: document.querySelector(".card .q").textContent }));
ok("함정 배지, 정답 전에는 함정 낱말 숨김", b1.b.includes("함정") && !b1.line, JSON.stringify(b1.b));
ok("질문에 정답이 안 보임", !b1.q.includes(b1.a), b1.q.slice(0, 80));
await page.evaluate(() => reveal()); await sleep(200);
const line = await page.evaluate(() => document.querySelector(".kbcard")?.textContent || "");
ok("정답 뒤 시험에서 바꿔 낸 말", /기출 함정/.test(line) && line.includes(await page.evaluate(() => Q.queue[0].trap[0])), line);
await page.setViewport({ width: 390, height: 780 }); await page.screenshot({ path: "kb-card-phone.png" }); await page.setViewport({ width: 1180, height: 820 }); await page.screenshot({ path: "kb-card.png" });
await page.evaluate(() => { Q.sess = null; Q.study = true; Q.queue = [D.cards.find((c) => c.trap && !S.cards[c.id])]; Q.i = 0; Q.hist = []; Q.sess = { t: Date.now(), tag: "", n: 0, ok: 0, retryOk: 0, retry: 0, ms: 0, study: 0 }; drawCard(); }); await sleep(200);
ok("익히기 화면에도 함정 표시", await page.evaluate(() => !!document.querySelector(".kbcard") && !!document.querySelector(".kbct")));
await page.evaluate(() => { Q.sess = null; Q.kbf = "all"; });

// 회독: 기출에 나온 조문 배지
const art = Object.keys(KB.arts).find((k) => k.startsWith("운영규정:") && !k.includes("별표"));
await page.evaluate(() => { X.sess = null; R.law = "운영규정"; R.topic = "0"; showTab("read"); }); await sleep(1200);
const badge = await page.evaluate((k) => { const el = document.getElementById("a-" + k); const b = el && el.querySelector(".kbb"); return b && b.textContent; }, art);
ok(`회독 조문에 기출 배지 (${art})`, badge === "기출 " + KB.arts[art].n, String(badge));
const noBadge = await page.evaluate(() => [...document.querySelectorAll('.art[id^="a-운영규정:"]')].filter((el) => !D.kb.arts[el.id.slice(2)] && el.querySelector(".kbb")).length);
ok("기출에 안 나온 조문엔 배지 없음", noBadge === 0, String(noBadge));

// 회독 기출 배지 클릭 → 함정·초점 드로어 펼침/접기 + 가리기 모드 차단
const artTrap = await page.evaluate(() => Object.keys(D.kb.arts).find((k) => k.startsWith("운영규정:") && !k.includes("별표") && Array.isArray(D.kb.arts[k].t) && D.kb.arts[k].t.length > 0 && document.getElementById("a-" + k)));
const artEmpty = await page.evaluate(() => Object.keys(D.kb.arts).find((k) => k.startsWith("운영규정:") && !k.includes("별표") && !(D.kb.arts[k].t && D.kb.arts[k].t.length) && document.getElementById("a-" + k)));
const artMeta = await page.evaluate(() => ({
  hasTrap: Object.values(D.kb.arts).filter((a) => Array.isArray(a.t) && a.t.length > 0).length,
  hasFocus: Object.values(D.kb.arts).filter((a) => Array.isArray(a.f) && a.f.length > 0).length,
}));
ok("D.kb.arts 에 함정·초점 집계됨", artMeta.hasTrap > 0 && artMeta.hasFocus > 0, JSON.stringify(artMeta));

if (artTrap) {
  await page.evaluate(() => setMode("0")); await sleep(150);
  const pre = await page.evaluate((k) => {
    const b = document.getElementById("a-" + k)?.querySelector(".kbb");
    return b && { tag: b.tagName, hasTrap: b.classList.contains("has-trap"), exp: b.getAttribute("aria-expanded"), txt: b.textContent, expN: D.kb.arts[k].n };
  }, artTrap);
  ok(`함정 있는 조문 배지 버튼 (${artTrap})`, pre && pre.tag === "BUTTON" && pre.hasTrap && pre.exp === "false" && pre.txt === "기출 " + pre.expN, JSON.stringify(pre));

  await page.evaluate((k) => document.getElementById("a-" + k).querySelector(".kbb").click(), artTrap); await sleep(200);
  const opened = await page.evaluate((k) => {
    const art = document.getElementById("a-" + k), b = art.querySelector(".kbb"), box = art.querySelector(".kb-art-box");
    const first = D.kb.arts[k].t[0];
    const txt = box ? box.textContent : "";
    return {
      open: !!box && !box.hidden,
      exp: b.getAttribute("aria-expanded"),
      hasOrigOrAlt: (first[0] ? txt.includes(first[0]) : true) && (first[1] ? txt.includes(first[1]) : true),
      liCount: box ? box.querySelectorAll(".kbtraps li").length : 0,
      hasLn: box ? !!box.querySelector(".ln") : false,
    };
  }, artTrap);
  ok("원문 모드 배지 클릭 → 함정 드로어 펼침", opened.open && opened.exp === "true" && opened.hasOrigOrAlt && opened.liCount > 0 && !opened.hasLn, JSON.stringify(opened));

  await page.evaluate(() => setMode("1")); await sleep(200);
  const hid1 = await page.evaluate((k) => {
    const art = document.getElementById("a-" + k), b = art.querySelector(".kbb"), box = art.querySelector(".kb-art-box");
    return { exists: !!box, hidden: !box || box.hidden, exp: b.getAttribute("aria-expanded") };
  }, artTrap);
  ok("가리기 모드 전환 → 함정 드로어 자동 닫힘", hid1.hidden && hid1.exp === "false", JSON.stringify(hid1));

  await page.evaluate((k) => document.getElementById("a-" + k).querySelector(".kbb").click(), artTrap); await sleep(200);
  const hid2 = await page.evaluate((k) => {
    const art = document.getElementById("a-" + k), b = art.querySelector(".kbb"), box = art.querySelector(".kb-art-box");
    return { hidden: !box || box.hidden, exp: b.getAttribute("aria-expanded") };
  }, artTrap);
  ok("가리기 모드에서 배지 클릭 → 열리지 않음", hid2.hidden && hid2.exp === "false", JSON.stringify(hid2));

  await page.evaluate(() => setMode("0")); await sleep(150);
  await page.evaluate((k) => document.getElementById("a-" + k).querySelector(".kbb").click(), artTrap); await sleep(150);
  await page.evaluate((k) => document.getElementById("a-" + k).querySelector(".kb-art-close").click(), artTrap); await sleep(150);
  const closed = await page.evaluate((k) => {
    const art = document.getElementById("a-" + k), b = art.querySelector(".kbb"), box = art.querySelector(".kb-art-box");
    return { hidden: !!box && box.hidden, exp: b.getAttribute("aria-expanded") };
  }, artTrap);
  ok("닫기 버튼으로 함정 드로어 접힘", closed.hidden && closed.exp === "false", JSON.stringify(closed));

  await page.evaluate((k) => openPeek("a|" + k), artTrap); await sleep(500);
  const pkPre = await page.evaluate((k) => {
    const b = document.querySelector("#pk-ti .kbb");
    return b && { txt: b.textContent, exp: b.getAttribute("aria-expanded"), hasTrap: b.classList.contains("has-trap"), expN: D.kb.arts[k].n };
  }, artTrap);
  ok("참조 패널 제목에 기출 배지 표시", pkPre && pkPre.txt === "기출 " + pkPre.expN && pkPre.exp === "false" && pkPre.hasTrap, JSON.stringify(pkPre));
  await page.evaluate(() => document.querySelector("#pk-ti .kbb").click()); await sleep(200);
  const pkOpen = await page.evaluate(() => {
    const box = document.querySelector("#pk-body .kb-art-box"), b = document.querySelector("#pk-ti .kbb");
    return { open: !!box && !box.hidden, exp: b && b.getAttribute("aria-expanded"), n: box ? box.querySelectorAll(".kbtraps li").length : 0 };
  });
  ok("참조 패널 배지 클릭 → 함정 드로어 펼침", pkOpen.open && pkOpen.exp === "true" && pkOpen.n > 0, JSON.stringify(pkOpen));
  await page.evaluate(() => document.querySelector("#pk-body .kb-art-close").click()); await sleep(150);
  const pkClosed = await page.evaluate(() => {
    const box = document.querySelector("#pk-body .kb-art-box"), b = document.querySelector("#pk-ti .kbb");
    return { hidden: !!box && box.hidden, exp: b && b.getAttribute("aria-expanded") };
  });
  ok("참조 패널 닫기 버튼으로 접힘", pkClosed.hidden && pkClosed.exp === "false", JSON.stringify(pkClosed));
  await page.evaluate(() => closePeek());
}

if (artEmpty) {
  await page.evaluate((k) => document.getElementById("a-" + k).querySelector(".kbb").click(), artEmpty); await sleep(150);
  const emp = await page.evaluate((k) => {
    const box = document.getElementById("a-" + k).querySelector(".kb-art-box");
    return { open: !!box && !box.hidden, hasEmpty: !!box && !!box.querySelector(".kb-art-empty") };
  }, artEmpty);
  ok(`함정 없는 기출 조문 빈 안내 표시 (${artEmpty})`, emp.open && emp.hasEmpty, JSON.stringify(emp));
} else {
  ok("함정 없는 운영규정 기출 조문 없음(생략)", true);
}

ok("페이지 오류 없음", errors.length === 0, errors.join(" | "));

console.log(res.join("\n"));
await browser.close();
process.exit(res.some((r) => r.startsWith("FAIL")) ? 1 : 0);
