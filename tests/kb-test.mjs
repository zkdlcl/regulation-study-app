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

// 회독 기출 배지 클릭 → 함정·초점 드로어 펼침/접기 + 가리기 모드 잠금·해금
const artTrap = await page.evaluate(() => Object.keys(D.kb.arts).find((k) => {
  if (!k.startsWith("운영규정:") || k.includes("별표") || !(Array.isArray(D.kb.arts[k].t) && D.kb.arts[k].t.length > 0)) return false;
  const el = document.getElementById("a-" + k);
  return el && el.querySelector(".b.b1");
}));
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
    const yrEl = box ? box.querySelector(".kb-yr") : null;
    return {
      open: !!box && !box.hidden,
      exp: b.getAttribute("aria-expanded"),
      hasOrigOrAlt: (first[0] ? txt.includes(first[0]) : true) && (first[1] ? txt.includes(first[1]) : true),
      liCount: box ? box.querySelectorAll(".kbtraps li").length : 0,
      hasLn: box ? !!box.querySelector(".ln") : false,
      labelOk: txt.includes("원문 → 바꾼 선지"),
      yrOk: !yrEl || /^'\d{2}/.test(yrEl.textContent.trim()),
      hlCount: art.querySelectorAll("mark.kb-hl").length,
      inlCount: art.querySelectorAll(".kb-inline").length,
      inlInBReal: !!art.querySelector(".b-real .kb-inline"),
    };
  }, artTrap);
  ok("원문 모드 배지 클릭 → 함정 드로어·하이라이트·인라인 칩", opened.open && opened.exp === "true" && opened.hasOrigOrAlt && opened.liCount > 0 && !opened.hasLn && opened.labelOk && opened.yrOk && opened.hlCount > 0 && opened.inlCount > 0 && !opened.inlInBReal, JSON.stringify(opened));

  await page.evaluate(() => setMode("1")); await sleep(200);
  const hid1 = await page.evaluate((k) => {
    const art = document.getElementById("a-" + k), b = art.querySelector(".kbb"), box = art.querySelector(".kb-art-box");
    return { exists: !!box, hidden: !box || box.hidden, exp: b.getAttribute("aria-expanded"), rem: art.querySelectorAll("mark.kb-hl, .kb-inline").length };
  }, artTrap);
  ok("가리기 모드 전환 → 함정 드로어·하이라이트 자동 제거", hid1.hidden && hid1.exp === "false" && hid1.rem === 0, JSON.stringify(hid1));

  await page.evaluate((k) => document.getElementById("a-" + k).querySelector(".kbb").click(), artTrap); await sleep(200);
  const hid2 = await page.evaluate((k) => {
    const art = document.getElementById("a-" + k), b = art.querySelector(".kbb"), box = art.querySelector(".kb-art-box");
    return { hidden: !box || box.hidden, exp: b.getAttribute("aria-expanded"), locked: b.classList.contains("is-locked"), rem: art.querySelectorAll("mark.kb-hl, .kb-inline").length };
  }, artTrap);
  ok("가리기 모드 빈칸 남았을 때 잠금 유지·열리지 않음", hid2.hidden && hid2.exp === "false" && hid2.locked && hid2.rem === 0, JSON.stringify(hid2));

  // 가리기 모드에서 해당 조문 빈칸(.b.b1)을 모두 클릭해 뚫으면 배지 해금 → 열림 → 재가림 시 자동 닫힘
  const unl = await page.evaluate((k) => {
    const art = document.getElementById("a-" + k);
    const blks = [...art.querySelectorAll(".b.b1:not(.rev)")].filter((el) => !el.closest(".kb-art-box, .rev27-box, .del-old, .amend, [hidden]") && /\S/.test(el.textContent || ""));
    blks.forEach((el) => el.click());
    return { clicked: blks.length };
  }, artTrap);
  await sleep(150);
  const unlState = await page.evaluate((k) => {
    const art = document.getElementById("a-" + k), b = art.querySelector(".kbb");
    return { locked: b.classList.contains("is-locked") };
  }, artTrap);
  ok("가리기 모드 빈칸 모두 확인 → 배지 잠금 해제", unl.clicked > 0 && !unlState.locked, JSON.stringify({ ...unl, ...unlState }));

  await page.evaluate((k) => document.getElementById("a-" + k).querySelector(".kbb").click(), artTrap); await sleep(200);
  const unlOpen = await page.evaluate((k) => {
    const art = document.getElementById("a-" + k), b = art.querySelector(".kbb"), box = art.querySelector(".kb-art-box");
    return { open: !!box && !box.hidden, exp: b.getAttribute("aria-expanded"), hl: art.querySelectorAll("mark.kb-hl").length, inl: art.querySelectorAll(".kb-inline").length };
  }, artTrap);
  ok("해금 뒤 가리기 모드에서 함정 드로어·하이라이트 열림", unlOpen.open && unlOpen.exp === "true" && unlOpen.hl > 0 && unlOpen.inl > 0, JSON.stringify(unlOpen));

  await page.evaluate((k) => {
    const art = document.getElementById("a-" + k);
    const first = [...art.querySelectorAll(".b.b1.rev")].find((el) => !el.closest(".kb-art-box, .rev27-box, .del-old, .amend, [hidden]") && /\S/.test(el.textContent || ""));
    if (first) first.click();
  }, artTrap);
  await sleep(150);
  const relock = await page.evaluate((k) => {
    const art = document.getElementById("a-" + k), b = art.querySelector(".kbb"), box = art.querySelector(".kb-art-box");
    return { hidden: !box || box.hidden, exp: b.getAttribute("aria-expanded"), locked: b.classList.contains("is-locked"), rem: art.querySelectorAll("mark.kb-hl, .kb-inline").length };
  }, artTrap);
  ok("빈칸 다시 가리기 → 자동 닫힘·하이라이트 제거·재잠금", relock.hidden && relock.exp === "false" && relock.locked && relock.rem === 0, JSON.stringify(relock));

  await page.evaluate(() => setMode("0")); await sleep(150);
  await page.evaluate((k) => document.getElementById("a-" + k).querySelector(".kbb").click(), artTrap); await sleep(150);
  await page.evaluate((k) => document.getElementById("a-" + k).querySelector(".kb-art-close").click(), artTrap); await sleep(150);
  const closed = await page.evaluate((k) => {
    const art = document.getElementById("a-" + k), b = art.querySelector(".kbb"), box = art.querySelector(".kb-art-box");
    return { hidden: !!box && box.hidden, exp: b.getAttribute("aria-expanded"), rem: art.querySelectorAll("mark.kb-hl, .kb-inline").length };
  }, artTrap);
  ok("닫기 버튼으로 함정 드로어·하이라이트 원복", closed.hidden && closed.exp === "false" && closed.rem === 0, JSON.stringify(closed));

  await page.evaluate((k) => openPeek("a|" + k), artTrap); await sleep(500);
  const pkPre = await page.evaluate((k) => {
    const b = document.querySelector("#pk-ti .kbb");
    return b && { txt: b.textContent, exp: b.getAttribute("aria-expanded"), hasTrap: b.classList.contains("has-trap"), expN: D.kb.arts[k].n };
  }, artTrap);
  ok("참조 패널 제목에 기출 배지 표시", pkPre && pkPre.txt === "기출 " + pkPre.expN && pkPre.exp === "false" && pkPre.hasTrap, JSON.stringify(pkPre));
  await page.evaluate(() => document.querySelector("#pk-ti .kbb").click()); await sleep(200);
  const pkOpen = await page.evaluate(() => {
    const box = document.querySelector("#pk-body .kb-art-box"), b = document.querySelector("#pk-ti .kbb");
    return {
      open: !!box && !box.hidden,
      exp: b && b.getAttribute("aria-expanded"),
      n: box ? box.querySelectorAll(".kbtraps li").length : 0,
      hl: document.querySelectorAll("#pk-body mark.kb-hl").length,
      inl: document.querySelectorAll("#pk-body .kb-inline").length,
      inlInBReal: !!document.querySelector("#pk-body .b-real .kb-inline"),
    };
  });
  ok("참조 패널 배지 클릭 → 함정 드로어·하이라이트 펼침", pkOpen.open && pkOpen.exp === "true" && pkOpen.n > 0 && pkOpen.hl > 0 && pkOpen.inl > 0 && !pkOpen.inlInBReal, JSON.stringify(pkOpen));
  await page.evaluate(() => { const m = document.querySelector('#pk [data-pkmode="1"]'); if (m) m.click(); else document.getElementById("pk").dataset.pkrd = "1"; }); await sleep(350);
  const pkHid = await page.evaluate(() => {
    const b = document.querySelector("#pk-ti .kbb");
    return { rem: document.querySelectorAll("#pk-body mark.kb-hl, #pk-body .kb-inline").length, locked: b ? b.classList.contains("is-locked") : false };
  });
  ok("참조 패널 가리기 전환 → 하이라이트 제거·배지 잠금", pkHid.rem === 0 && pkHid.locked, JSON.stringify(pkHid));
  await page.evaluate(() => document.querySelector("#pk-ti .kbb").click()); await sleep(150);
  const pkBlk = await page.evaluate(() => {
    const box = document.querySelector("#pk-body .kb-art-box");
    return { hidden: !box || box.hidden };
  });
  ok("참조 패널 빈칸 남았을 때 열리지 않음", pkBlk.hidden, JSON.stringify(pkBlk));
  const pkUnlCnt = await page.evaluate(() => {
    const blks = [...document.querySelectorAll("#pk-body .b.b1:not(.rev)")].filter((el) => !el.closest(".kb-art-box, .rev27-box, .del-old, .amend, [hidden]") && /\S/.test(el.textContent || ""));
    blks.forEach((el) => el.click());
    return blks.length;
  });
  await sleep(150);
  await page.evaluate(() => document.querySelector("#pk-ti .kbb").click()); await sleep(200);
  const pkUnlOpen = await page.evaluate(() => {
    const box = document.querySelector("#pk-body .kb-art-box"), b = document.querySelector("#pk-ti .kbb");
    return { locked: b.classList.contains("is-locked"), open: !!box && !box.hidden, hl: document.querySelectorAll("#pk-body mark.kb-hl").length, inl: document.querySelectorAll("#pk-body .kb-inline").length };
  });
  ok("참조 패널 빈칸 모두 확인 → 해금·함정 열림", pkUnlCnt > 0 && !pkUnlOpen.locked && pkUnlOpen.open && pkUnlOpen.hl > 0 && pkUnlOpen.inl > 0, JSON.stringify({ pkUnlCnt, ...pkUnlOpen }));
  await page.evaluate(() => { const m = document.querySelector('#pk [data-pkmode="0"]'); if (m) m.click(); else document.getElementById("pk").dataset.pkrd = "0"; }); await sleep(350);
  await page.evaluate(() => document.querySelector("#pk-ti .kbb").click()); await sleep(200);
  await page.evaluate(() => document.querySelector("#pk-body .kb-art-close").click()); await sleep(150);
  const pkClosed = await page.evaluate(() => {
    const box = document.querySelector("#pk-body .kb-art-box"), b = document.querySelector("#pk-ti .kbb");
    return { hidden: !!box && box.hidden, exp: b && b.getAttribute("aria-expanded"), rem: document.querySelectorAll("#pk-body mark.kb-hl, #pk-body .kb-inline").length };
  });
  ok("참조 패널 닫기 버튼으로 접힘·하이라이트 원복", pkClosed.hidden && pkClosed.exp === "false" && pkClosed.rem === 0, JSON.stringify(pkClosed));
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

// 감사운영규정 제2조·제6조(중복 구간 오답 2건) 확인 + 다크 모드 스크린샷
await page.evaluate(async () => {
  document.documentElement.dataset.theme = "dark";
  if (typeof loadLaw === "function") await loadLaw("감사운영규정");
  R.law = "감사운영규정"; R.topic = "0"; showTab("read");
});
await sleep(900);
const aud = await page.evaluate(() => {
  const a2 = document.getElementById("a-감사운영규정:2");
  const a6 = document.getElementById("a-감사운영규정:6");
  if (!a2 || !a6) return { ok: false };
  a2.querySelector(".kbb")?.click();
  a6.querySelector(".kbb")?.click();
  a2.scrollIntoView({ block: "start" });
  return {
    ok: true,
    a2Hl: a2.querySelectorAll("mark.kb-hl").length,
    a2Inl: [...a2.querySelectorAll(".kb-inline")].map(x => x.textContent.trim()),
    a2Loc: [...a2.querySelectorAll(".kb-loc")].map(x => x.textContent.trim()),
    a6Hl: a6.querySelectorAll("mark.kb-hl").length,
    a6Inl: [...a6.querySelectorAll(".kb-inline")].map(x => x.textContent.trim()),
    a6Nested: !!a6.querySelector("mark.kb-hl mark.kb-hl"),
    a6InBReal: !!a6.querySelector(".b-real .kb-inline"),
  };
});
await sleep(300);
ok("감사운영규정 제2조·제6조 하이라이트·위치·중복 병합", aud.ok && aud.a2Hl >= 1 && aud.a2Loc.includes("3호") && aud.a6Hl >= 2 && !aud.a6Nested && !aud.a6InBReal, JSON.stringify(aud));
await page.screenshot({ path: "kb-audit-dark.png" });
await page.evaluate(() => {
  const a6 = document.getElementById("a-감사운영규정:6");
  if (a6) a6.scrollIntoView({ block: "start" });
});
await sleep(200);
await page.screenshot({ path: "kb-audit6-dark.png" });

ok("페이지 오류 없음", errors.length === 0, errors.join(" | "));

console.log(res.join("\n"));
await browser.close();
process.exit(res.some((r) => r.startsWith("FAIL")) ? 1 : 0);
