import puppeteer from "puppeteer-core";
import { existsSync } from "fs";

/* 복습 카드·뻥뚫 타 조문 참조 자동 표시(card-ref.js / card-ref.css) 검증:
   1) 스크린샷 카드 tb46b08ac(운영규정 제52조의3 적격심사) — 익히기 & 일반 풀이 모두에서
      '본 운영규정 제18조제2호' 링크화 + .q-ref-box 에 제18조제2호 원문 자동 표시 + 자기 조문(제52조의3) 미스포일
   2) 제18조제2호 링크 클릭 → 참조 패널(#pk) 열림
   3) 반각 낫표(｢직원 운영규정｣ 제28조) 및 별표(별표 제5호의 6) 타 조문 자동 로드·표시
   4) 자기 조문만 언급한 카드(882cd2be, a6847bab)에서는 채점 전 .q-ref-box / 자기 조문 .xr 없음
   5) 뻥뚫(#p-bt) 운영규정:52의3 에서 #bt-art 아래 .q-ref-box 표시 + 빈칸 정답 미스포일
   6) 모바일(390×844) + 태블릿(1180×820) + 다크모드 가로 넘침 0 + pageerror 0 */
const chrome = process.env.CHROME_PATH
  || (existsSync("/opt/google/chrome/chrome") && "/opt/google/chrome/chrome")
  || (existsSync("/usr/bin/google-chrome") && "/usr/bin/google-chrome")
  || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const URL = process.env.TEST_URL || "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: chrome, headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n}${x ? " · " + x : ""}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function openClean(w = 1180, h = 820, scheme = "light") {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  if (scheme) await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: scheme }]);
  await page.goto(URL, { waitUntil: "load" });
  await sleep(500);
  return { ctx, page };
}

/* ── 1~4: 데스크톱/태블릿(1180×820) ── */
{
  const { ctx, page } = await openClean(1180, 820, "light");
  const ev = (fn, ...a) => page.evaluate(fn, ...a);

  /* 1) 스크린샷 카드 tb46b08ac: 익히기(studyView) 모드 */
  await ev(() => {
    const c = D.cards.find((x) => x.id === "tb46b08ac");
    if (!c) throw new Error("tb46b08ac 카드 없음");
    showTab("quiz");
    Q.queue = [c]; Q.i = 0; Q.hist = []; Q.shown = false; Q.study = true;
    Q.sess = { t: Date.now(), tag: "t", n: 0, ok: 0, retryOk: 0, retry: 0, ms: 0, study: 0 };
    drawCard();
  });
  await sleep(350);

  const studyRes = await ev(() => {
    const q = document.querySelector("#p-quiz .card .q");
    const xrs = [...(q?.querySelectorAll(".xr") || [])].map((x) => ({ t: x.textContent, x: x.dataset.x, sub: x.dataset.sub }));
    const box = document.querySelector("#p-quiz .q-ref-box");
    const memoCtx = document.querySelector("#p-quiz .memo-ctx");
    return {
      xrs,
      hasBlank: !!q?.querySelector(".q-blank"),
      hasRefBox: !!box,
      refText: box?.textContent.replace(/\s+/g, " ").trim() || "",
      hasMemoCtx: !!memoCtx && /운영규정 제52조의3 암기팁/.test(memoCtx.textContent),
      noSelfLink: !xrs.some((x) => x.x === "a|운영규정:52의3"),
    };
  });
  ok("tb46b08ac 익히기: 제18조제2호 링크화 및 자기 조문(제52조의3) 제외",
    studyRes.hasBlank && studyRes.noSelfLink && studyRes.xrs.some((x) => x.x === "a|운영규정:18" && x.sub === "제2호"),
    JSON.stringify(studyRes.xrs));
  ok("tb46b08ac 익히기: .q-ref-box 에 제18조제2호 원문 표시 + 암기팁 상자 표시",
    studyRes.hasRefBox && studyRes.refText.includes("임용권자") && studyRes.refText.includes("본사 부서장") && studyRes.hasMemoCtx,
    studyRes.refText.slice(0, 120));

  /* 2) 제18조제2호 클릭 → #pk 참조 패널 열림 */
  await ev(() => document.querySelector("#p-quiz .card .q .xr").click());
  await sleep(300);
  const pkCheck = await ev(() => ({
    open: !document.getElementById("pk")?.hidden,
    title: document.getElementById("pk-ti")?.textContent.replace(/\s+/g, " ").trim() || "",
    hit: document.querySelector("#pk-body .pk-hit")?.textContent.slice(0, 40) || "",
  }));
  ok("카드 본문 타 조문 클릭 시 #pk 참조 패널 2호로 열림", pkCheck.open && pkCheck.title.includes("제18조") && pkCheck.hit.startsWith("2."), JSON.stringify(pkCheck));
  await ev(() => closePeek());
  await sleep(100);

  /* 일반 풀이 모드에서 스포일러 방지(정답 마스킹) */
  await ev(() => {
    const c = D.cards.find((x) => x.id === "tb46b08ac");
    Q.study = false; Q.queue = [c]; Q.i = 0; Q.shown = false;
    drawCard();
  });
  await sleep(300);
  const quizNormal = await ev(() => {
    const box = document.querySelector("#p-quiz .q-ref-box");
    const memoBefore = document.querySelector("#p-quiz .memo-ctx");
    return {
      hasBox: !!box && box.textContent.includes("본사 부서장"),
      noAnsLeak: !!box && !box.textContent.includes("심사할 수 있다"),
      noMemoBeforeReveal: !memoBefore,
    };
  });
  ok("tb46b08ac 일반 풀이: 참고 조문 표시 + 정답·암기팁 스포일러 차단", quizNormal.hasBox && quizNormal.noAnsLeak && quizNormal.noMemoBeforeReveal, JSON.stringify(quizNormal));

  /* 3) 반각 낫표 ｢직원 운영규정｣ 제28조 + 별표 제5호의 6 카드 */
  await ev(() => {
    const c1 = D.cards.find((x) => x.id === "ndbeef89c");
    Q.study = false; Q.queue = [c1]; Q.i = 0; Q.shown = false;
    drawCard();
  });
  await sleep(450);
  const halfQuote = await ev(() => ({
    xr: [...document.querySelectorAll("#p-quiz .card .q .xr")].map((x) => x.dataset.x),
    txt: document.querySelector("#p-quiz .q-ref-box")?.textContent.replace(/\s+/g, " ").trim() || "",
  }));
  ok("반각 낫표 ｢직원 운영규정｣ 제28조 자동 추출 및 발췌",
    halfQuote.xr.includes("a|운영규정:28") && halfQuote.txt.includes("제28조") && halfQuote.txt.includes("포상제도"),
    JSON.stringify(halfQuote.xr) + " | " + halfQuote.txt.slice(0, 90));

  await ev(() => {
    const c2 = D.cards.find((x) => x.id === "n3ca260c4");
    Q.study = false; Q.queue = [c2]; Q.i = 0; Q.shown = false;
    drawCard();
  });
  await sleep(600);
  const byeolCard = await ev(() => ({
    xr: [...document.querySelectorAll("#p-quiz .card .q .xr")].map((x) => x.dataset.x),
    txt: document.querySelector("#p-quiz .q-ref-box")?.textContent.replace(/\s+/g, " ").trim() || "",
  }));
  ok("별표 인용(별표 제5호의 6) 자동 로드 및 .q-ref-box 표시",
    byeolCard.xr.includes("b|인사관리시행규칙:5의6") && byeolCard.txt.includes("별표 제5호의6"),
    JSON.stringify(byeolCard.xr) + " | " + byeolCard.txt.slice(0, 90));

  /* 4) 자기 조문만 언급한 기존 카드: .q-ref-box 와 자기 조문 .xr 모두 없음 */
  for (const cid of ["882cd2be", "a6847bab"]) {
    await ev((id) => {
      const c = D.cards.find((x) => x.id === id);
      Q.study = false; Q.queue = [c]; Q.i = 0; Q.shown = false;
      drawCard();
    }, cid);
    await sleep(250);
    const selfOnly = await ev(() => ({
      xrs: document.querySelectorAll("#p-quiz .card .q .xr").length,
      box: !!document.querySelector("#p-quiz .q-ref-box"),
    }));
    ok(`자기 조문만 언급한 카드(${cid})에서 참고 상자·링크 없음`, selfOnly.xrs === 0 && !selfOnly.box, JSON.stringify(selfOnly));
  }

  /* 5) 뻥뚫(#p-bt) 운영규정:52의3 에서 #bt-art 아래 .q-ref-box 표시 + 빈칸 정답 미스포일 */
  await ev(() => {
    const a = D.articles.find((x) => x.type === "a" && x.law === "운영규정" && x.no === "52의3");
    showTab("bt");
    BT.law = "운영규정"; BT.lv = 2; BT.max = 5; BT.md = "type";
    BT.queue = [a]; BT.i = 0; BT.res = []; BT.sess = true; BT.done = false;
    drawBt();
  });
  await sleep(350);
  const btRes = await ev(() => {
    const xrs = [...document.querySelectorAll("#bt-art .xr")].map((x) => ({ x: x.dataset.x, sub: x.dataset.sub }));
    const box = document.querySelector("#p-bt .q-ref-box");
    const ansList = [...document.querySelectorAll("#bt-art [data-ans]")].map((x) => x.dataset.ans);
    const txt = box?.textContent.replace(/\s+/g, " ").trim() || "";
    const bodyTxt = box?.querySelector(".q-ref-t")?.textContent.replace(/\s+/g, " ").trim() || "";
    return {
      xrs,
      hasBox: !!box,
      txt,
      bodyTxt,
      ansList,
      noLeak: !ansList.some((ans) => ans.length >= 2 && !/^\d+$/.test(ans) && txt.includes(ans)),
    };
  });
  ok("뻥뚫(운영규정 제52조의3): #bt-art 아래 제18조제2호 원문 표시 및 빈칸 정답 미스포일",
    btRes.hasBox && btRes.xrs.some((x) => x.x === "a|운영규정:18") && btRes.bodyTxt.includes("본사 부서장") && btRes.noLeak,
    btRes.txt.slice(0, 100));

  await ctx.close();
}

/* ── 6) 모바일(390×844) · 다크모드 · 가로 넘침 없음 ── */
{
  const { ctx, page } = await openClean(390, 844, "dark");
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  await ev(() => {
    const c = D.cards.find((x) => x.id === "tb46b08ac");
    showTab("quiz");
    Q.queue = [c]; Q.i = 0; Q.hist = []; Q.shown = false; Q.study = true;
    Q.sess = { t: Date.now(), tag: "t", n: 0, ok: 0, retryOk: 0, retry: 0, ms: 0, study: 0 };
    drawCard();
  });
  await sleep(350);
  const mob = await ev(() => ({
    hasBox: !!document.querySelector("#p-quiz .q-ref-box"),
    noOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
  }));
  ok("모바일·다크모드 타 조문 참고 상자 표시 및 가로 넘침 없음", mob.hasBox && mob.noOverflow, JSON.stringify(mob));
  await ctx.close();
}

ok("브라우저 콘솔/페이지 오류 없음", errors.length === 0, errors.slice(0, 3).join(" | "));
console.log(res.join("\n"));
await browser.close();
process.exit(res.some((x) => x.startsWith("FAIL")) ? 1 : 0);
