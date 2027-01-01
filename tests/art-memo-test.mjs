import puppeteer from "puppeteer-core";
import { existsSync } from "fs";

/* 규정 암기팁·메모(art-memo.js / art-memo.css) 종합 검증:
   1) 기본 시드(보수운영규정 제3조 2호 통상임금) 표시·목차 점·모아보기 개수
   2) 가리기 모드 스포일러 방지(접힘 → 클릭 펼침 → 원문 복귀)
   3) 조문 전체·항/호(.lno 클릭)·별표 메모 작성/수정/삭제 + 새로고침 영속성 + 시드 삭제 유지
   4) 참조 패널(#pk) 연동 + Esc 키 충돌 없음 + 패널 가리기 모드 스포일러 방지
   5) 기출(모의고사 제외)·복습카드·뻥뚫 채점 전 숨김 / 채점 후 표시
   6) 통합검색에 암기팁 포함 + 모아보기 필터·원문/패널 이동
   7) RECIO.merge 기기 간 동기화(공존·최신 승리·삭제 tombstone)
   8) 데스크톱(1280×800)·모바일(390×844)·다크모드 가로 넘침 없음 + 콘솔 오류 0 */
const chrome = process.env.CHROME_PATH
  || (existsSync("/opt/google/chrome/chrome") && "/opt/google/chrome/chrome")
  || (existsSync("/usr/bin/google-chrome") && "/usr/bin/google-chrome")
  || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const URL = process.env.TEST_URL || "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: chrome, headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n}${x ? " · " + x : ""}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newCleanPage(w = 1280, h = 800, scheme) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  if (scheme) await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: scheme }]);
  await page.goto(URL, { waitUntil: "load" });
  await sleep(500);
  return { ctx, page };
}

/* ── 1~4, 6, 7: 회독·가리기·CRUD·참조패널·검색·모아보기 ── */
{
  const { ctx, page } = await newCleanPage(1280, 800, "light");
  const ev = (fn, ...a) => page.evaluate(fn, ...a);

  await ev(async () => {
    await loadLaw("보수운영규정");
    R.law = "보수운영규정"; R.topic = "0"; R.mode = "0";
    document.body.dataset.rd = "0";
    showTab("read");
  });
  await sleep(400);

  const s1 = await ev(() => {
    const art = document.getElementById("a-보수운영규정:3");
    const ln2 = art?.querySelector('.ln[data-mln="2."]');
    const note = art?.querySelector('.memo-note[data-mkey="a|보수운영규정:3|2."]');
    const btn = art?.querySelector(".art-h .rc");
    const noMemoBtn = !art?.querySelector(".art-h .memo-btn");
    const tocM = document.querySelector('#r-toc [data-tj="a-보수운영규정:3"] .toc-m');
    const allBtn = document.getElementById("btn-memo-all");
    const ln2R = ln2?.getBoundingClientRect(), noteR = note?.getBoundingClientRect();
    const hR = art?.querySelector(":scope > .art-h")?.getBoundingClientRect();
    const railR = art?.querySelector(":scope > .memo-rail")?.getBoundingClientRect();
    return {
      hasSeed: !!note && note.textContent.includes("봉업 위장 출전 직처직 의상"),
      inRail: !!art?.classList.contains("memo-rail-on") && !!note?.closest(".memo-rail"),
      railBelowHeader: !!(hR && railR && railR.top >= hR.bottom - 1),
      noInlineBreak: !!ln2 && !ln2.nextElementSibling?.classList.contains("memo-note"),
      sideAligned: !!(ln2R && noteR && noteR.left >= ln2R.right - 20 && Math.abs(noteR.top - ln2R.top) < 36),
      lnMark: !!ln2 && ln2.classList.contains("has-memo") && !!ln2.querySelector(".memo-pin"),
      cnt: btn?.dataset?.memoCnt || "",
      btnHas: !!btn && btn.classList.contains("is-has-memo") && noMemoBtn,
      tocM: !!tocM,
      allTxt: allBtn?.textContent || "",
      memosUntouched: S.memos === undefined,
    };
  });
  ok("보수운영규정 제3조 2호 기본 암기팁 및 PC 오른쪽 레일 배치(줄바꿈·머리글 관통 없음)",
    s1.hasSeed && s1.inRail && s1.railBelowHeader && s1.noInlineBreak && s1.sideAligned && s1.lnMark && s1.btnHas && s1.cnt === "1",
    JSON.stringify(s1));
  ok("목차 노란 점·모아보기 개수·초기 S.memos 미오염", s1.tocM && s1.allTxt.includes("2") && s1.memosUntouched, JSON.stringify(s1));

  /* 2) 가리기 모드 스포일러 방지 */
  await ev(() => setMode("1"));
  await sleep(150);
  const hid1 = await ev(() => {
    const note = document.querySelector('#a-보수운영규정\\:3 .memo-note[data-mkey="a|보수운영규정:3|2."]');
    const body = note?.querySelector(".memo-body");
    const lbl = note?.querySelector(".memo-peek-lbl");
    return {
      bodyDisp: body ? getComputedStyle(body).display : "",
      lblDisp: lbl ? getComputedStyle(lbl).display : "",
      lblTxt: lbl?.textContent || "",
    };
  });
  ok("가리기 ①단계에서 암기팁 본문 숨기고 힌트 칩 표시", hid1.bodyDisp === "none" && hid1.lblDisp !== "none" && hid1.lblTxt.includes("암기팁"), JSON.stringify(hid1));

  await ev(() => {
    document.querySelector('#a-보수운영규정\\:3 .memo-note[data-mkey="a|보수운영규정:3|2."]').click();
  });
  await sleep(80);
  const peeked = await ev(() => {
    const note = document.querySelector('#a-보수운영규정\\:3 .memo-note[data-mkey="a|보수운영규정:3|2."]');
    const body = note?.querySelector(".memo-body");
    return { hasPeek: !!note?.classList.contains("peek"), bodyDisp: body ? getComputedStyle(body).display : "" };
  });
  ok("가리기 모드에서 힌트 칩 누르면 펼쳐짐", peeked.hasPeek && peeked.bodyDisp !== "none", JSON.stringify(peeked));

  await ev(() => setMode("0"));
  await sleep(150);

  /* 3) 조문 전체 메모 추가 (회독 버튼 우클릭 메뉴 → 메모) */
  await ev(() => {
    const rc = document.querySelector('#a-보수운영규정\\:3 .art-h .rc');
    rc.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    document.querySelector('#rc-menu [data-rcm="memo"]').click();
  });
  await sleep(100);
  await ev(() => {
    const ta = document.getElementById("memo-ta");
    ta.value = "제3조 용어정의 핵심\n통상임금 vs 지급기준액 vs 평균임금 구분";
    document.getElementById("memo-save").click();
  });
  await sleep(150);
  const addedArt = await ev(() => {
    const art = document.getElementById("a-보수운영규정:3");
    const m = art?.querySelector('.memo-note[data-mkey="a|보수운영규정:3"]');
    const cnt = art?.querySelector(".art-h .rc")?.dataset?.memoCnt || "";
    return { ok: !!m && m.textContent.includes("제3조 용어정의 핵심"), cnt };
  });
  ok("조문 전체 메모 추가 및 배지 카운트 증가(2)", addedArt.ok && addedArt.cnt === "2", JSON.stringify(addedArt));

  /* .lno 클릭으로 10호에 줄 메모 추가 + 다중 메모 비겹침 확인 */
  await ev(() => document.querySelector('#a-보수운영규정\\:3 .ln[data-mln="10."] .lno').click());
  await sleep(100);
  const loc10 = await ev(() => {
    const on = document.querySelector(".memo-loc.on");
    return { val: on?.dataset.mloc || "", prev: document.getElementById("memo-prev")?.textContent || "" };
  });
  ok(".lno 클릭 시 해당 호(10.) 선택 및 원문 미리보기 표시", loc10.val === "10." && loc10.prev.includes("지급기준액"), JSON.stringify(loc10));
  await ev(() => {
    document.getElementById("memo-ta").value = "책의상 빼기 (직책·의사확보·상여월할)";
    document.getElementById("memo-save").click();
  });
  await sleep(200);

  const railStack = await ev(() => {
    const art = document.getElementById("a-보수운영규정:3");
    const artR = art.getBoundingClientRect();
    const notes = [...art.querySelectorAll(".memo-rail .memo-note")].map((n) => ({
      key: n.dataset.mkey,
      top: n.getBoundingClientRect().top,
      bottom: n.getBoundingClientRect().bottom,
    }));
    const noOverlap = notes.length === 3 && notes[0].bottom <= notes[1].top + 0.5 && notes[1].bottom <= notes[2].top + 0.5;
    const insideCard = notes.length === 3 && notes[2].bottom <= artR.bottom + 1;
    return { count: notes.length, noOverlap, insideCard, notes };
  });
  ok("PC 레일 다중 메모 겹침 없음 및 조문 카드 안에 수용", railStack.noOverlap && railStack.insideCard, JSON.stringify(railStack));

  /* 4) 참조 패널(#pk) 연동 + pk-split 인라인 전환 + Esc 충돌 없음 + 패널 스포일러 방지 */
  await ev(() => openPeek("a|보수운영규정:3"));
  await sleep(300);
  const pk1 = await ev(() => {
    const pkBtn = document.querySelector("#pk-tools .pk-memo");
    const notes = [...document.querySelectorAll("#pk-body .memo-note")].map((n) => n.textContent);
    const readArt = document.getElementById("a-보수운영규정:3");
    const readInline = !readArt.classList.contains("memo-rail-on") && !!readArt.querySelector('.ln[data-mln="2."] + .memo-note');
    return {
      open: !document.getElementById("pk").hidden,
      cnt: pkBtn?.querySelector(".memo-cnt")?.textContent || "",
      hasSeed: notes.some((t) => t.includes("봉업 위장 출전 직처직 의상")),
      hasTen: notes.some((t) => t.includes("책의상 빼기")),
      readInline,
    };
  });
  ok("참조 패널에서 암기팁 버튼·조문/줄 메모 표시 및 pk-split 시 회독 인라인 자동 전환",
    pk1.open && pk1.cnt === "3" && pk1.hasSeed && pk1.hasTen && pk1.readInline,
    JSON.stringify(pk1));

  await ev(() => document.querySelector("#pk-tools .pk-memo").click());
  await sleep(100);
  await page.keyboard.press("Escape");
  await sleep(100);
  const escCheck = await ev(() => ({
    ovClosed: !document.querySelector(".memo-ov"),
    pkStillOpen: !document.getElementById("pk").hidden,
  }));
  ok("메모 창 Esc 닫기 시 뒤의 참조 패널은 닫히지 않음", escCheck.ovClosed && escCheck.pkStillOpen, JSON.stringify(escCheck));

  await ev(() => document.querySelector('#pk [data-pkmode="1"]').click());
  await sleep(150);
  const pkHide = await ev(() => {
    const body = document.querySelector("#pk-body .memo-note .memo-body");
    return body ? getComputedStyle(body).display : "";
  });
  ok("참조 패널 가리기 ①단계에서도 암기팁 숨김", pkHide === "none", pkHide);
  await ev(() => closePeek());
  await sleep(180);
  ok("참조 패널 닫기 후 PC 오른쪽 레일 자동 복원", await ev(() => document.getElementById("a-보수운영규정:3").classList.contains("memo-rail-on")));

  /* 별표 메모 추가 + 제목 오염 없음 확인 (별표 회독 버튼 우클릭 메뉴 → 메모) */
  await ev(() => {
    const rc = document.querySelector('#byeol-보수운영규정-1 .rc');
    rc.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
    document.querySelector('#rc-menu [data-rcm="memo"]').click();
  });
  await sleep(100);
  await ev(() => {
    document.getElementById("memo-ta").value = "메모전용키워드_호봉기준";
    document.getElementById("memo-save").click();
  });
  await sleep(150);
  await ev(() => drawRead(true));
  await sleep(150);
  const byeolOk = await ev(() => {
    const chap = document.getElementById("byeol-보수운영규정-1");
    const note = chap?.nextElementSibling;
    const jOpt = [...document.querySelectorAll("#r-jump option")].find((o) => o.value === "byeol-보수운영규정-1");
    const tocTxt = document.querySelector('#r-toc [data-tj="byeol-보수운영규정-1"]')?.textContent.trim() || "";
    return {
      hasNote: !!note && note.classList.contains("memo-byeol") && note.textContent.includes("메모전용키워드_호봉기준"),
      cleanJump: !!jOpt && !/암기팁|메모전용키워드/.test(jOpt.textContent) && !/\b1\s*$/.test(jOpt.textContent.trim()),
      cleanToc: !/메모전용키워드/.test(tocTxt) && !/\b1\s*$/.test(tocTxt),
      jTxt: jOpt?.textContent || "",
    };
  });
  ok("별표 메모 추가 및 별표 목차 제목 깨끗함", byeolOk.hasNote && byeolOk.cleanJump && byeolOk.cleanToc, JSON.stringify(byeolOk));

  /* 6) 통합검색에 암기팁 포함 확인 */
  await ev(() => {
    const gs = document.getElementById("gsearch");
    gs.value = "책의상";
    F.q = "책의상";
    showTab("find");
    findRun();
  });
  await sleep(250);
  const findOk = await ev(() => {
    const out = document.getElementById("f-out");
    return {
      hasBar: !!out?.querySelector(".memo-find-bar"),
      hasHit: /보수운영규정/.test(out?.textContent || "") && /제3조/.test(out?.textContent || "") && /책의상/.test(out?.textContent || ""),
    };
  });
  ok("통합검색에서 메모 내용('책의상') 검색 및 모아보기 막대 표시", findOk.hasBar && findOk.hasHit, JSON.stringify(findOk));

  /* 7) 모아보기 시트 열기 및 필터·패널·이동 */
  await ev(() => document.querySelector(".memo-find-all").click());
  await sleep(150);
  const listOk = await ev(() => {
    const cards = [...document.querySelectorAll(".memo-card")];
    const stat = document.getElementById("memo-list-stat")?.textContent || "";
    return { n: cards.length, stat };
  });
  ok("모아보기 시트에 등록된 암기팁 5개 전부 표시", listOk.n === 5 && listOk.stat.includes("5"), JSON.stringify(listOk));

  await ev(() => document.querySelector('[data-mgo="a|보수운영규정:3|10."]').click());
  await sleep(300);
  const jumpOk = await ev(() => ({
    onRead: document.getElementById("p-read").classList.contains("on"),
    flashed: !!document.querySelector('#a-보수운영규정\\:3 .ln[data-mln="10."].flash'),
  }));
  ok("모아보기 [원문 이동] 시 해당 조문·줄로 이동", jumpOk.onRead && jumpOk.flashed, JSON.stringify(jumpOk));

  /* 새로고침 영속성 & 기본 시드 삭제 영속성 */
  await page.reload({ waitUntil: "load" });
  await sleep(500);
  await ev(async () => { await loadLaw("보수운영규정"); R.law = "보수운영규정"; showTab("read"); });
  await sleep(300);
  const afterReload = await ev(() => ({
    allN: ARTMEMO.all().length,
    has10: !!document.querySelector('#a-보수운영규정\\:3 .memo-note[data-mkey="a|보수운영규정:3|10."]')?.textContent.includes("책의상 빼기"),
    hasByeol: !!document.querySelector("#byeol-보수운영규정-1 + .memo-note")?.textContent.includes("메모전용키워드_호봉기준"),
  }));
  ok("새로고침 후 사용자 메모 유지", afterReload.allN === 5 && afterReload.has10 && afterReload.hasByeol, JSON.stringify(afterReload));

  /* 인사관리시행규칙 별표 제1호 기본 암기팁 표시 확인 */
  await ev(async () => { await loadLaw("인사관리시행규칙"); openPeek("b|인사관리시행규칙:1"); });
  await sleep(350);
  const pkByeol1 = await ev(() => {
    const note = document.querySelector('#pk-body .memo-note[data-mkey="b|인사관리시행규칙:1"]');
    return {
      has: !!note,
      has3: !!note && note.textContent.includes("봉·정·고"),
      has5: !!note && note.textContent.includes("주·신·학·자·경"),
    };
  });
  ok("인사관리시행규칙 별표1 기본 암기팁 참조 패널 표시", pkByeol1.has && pkByeol1.has3 && pkByeol1.has5, JSON.stringify(pkByeol1));
  await ev(() => closePeek());
  await sleep(150);

  /* 시드 삭제 후 새로고침해도 살아나지 않음 */
  await ev(() => {
    document.querySelector('#a-보수운영규정\\:3 .memo-note[data-mkey="a|보수운영규정:3|2."] .memo-edit').click();
  });
  await sleep(100);
  await ev(() => document.getElementById("memo-del").click());
  await sleep(150);
  await page.reload({ waitUntil: "load" });
  await sleep(500);
  await ev(async () => { await loadLaw("보수운영규정"); R.law = "보수운영규정"; showTab("read"); });
  await sleep(300);
  const afterSeedDel = await ev(() => ({
    seedGone: !document.querySelector('#a-보수운영규정\\:3 .memo-note[data-mkey="a|보수운영규정:3|2."]'),
    tombstone: !!(S.memos && S.memos["a|보수운영규정:3|2."] && S.memos["a|보수운영규정:3|2."].del === 1),
    restRemain: ARTMEMO.all().length === 4,
  }));
  ok("기본 시드 삭제 후 새로고침해도 되살아나지 않음", afterSeedDel.seedGone && afterSeedDel.tombstone && afterSeedDel.restRemain, JSON.stringify(afterSeedDel));

  /* ── 8) RECIO.merge 기기 간 동기화 검증 ── */
  const syncOk = await ev(() => {
    const devA = {
      reads: {}, cards: {}, log: [], upd: 2000,
      memos: {
        "a|보수운영규정:3|2.": { text: "A에서 수정한 통상임금", t: 2000000000000 },
        "a|조직법:1": { text: "A만 적은 조직법", t: 1800000000000 },
        "a|보수운영규정:3|6.": { text: "", del: 1, t: 3000000000000 },
      },
    };
    const devB = {
      reads: {}, cards: {}, log: [], upd: 1500,
      memos: {
        "a|보수운영규정:3|2.": { text: "B의 옛날 메모", t: 1500000000000 },
        "a|보수운영규정:3|10.": { text: "B만 적은 지급기준액", t: 1600000000000 },
        "a|보수운영규정:3|6.": { text: "B에서 삭제 전 메모", t: 2500000000000 },
      },
    };
    const m = RECIO.merge(devA, devB).out.memos;
    return {
      bothExist: m["a|조직법:1"]?.text === "A만 적은 조직법" && m["a|보수운영규정:3|10."]?.text === "B만 적은 지급기준액",
      newerWins: m["a|보수운영규정:3|2."]?.text === "A에서 수정한 통상임금",
      delWins: m["a|보수운영규정:3|6."]?.del === 1,
    };
  });
  ok("RECIO.merge 기기 간 메모 공존·최신 승리·삭제 유지", syncOk.bothExist && syncOk.newerWins && syncOk.delWins, JSON.stringify(syncOk));

  await ctx.close();
}

/* ── 5) 기출·모의고사·복습카드·뻥뚫 채점 전 숨김 / 채점 후 표시 ── */
{
  const { ctx, page } = await newCleanPage(1180, 820, "light");
  const ev = (fn, ...a) => page.evaluate(fn, ...a);

  /* 기출(2026-16: 보수운영규정 제3조 근거) */
  await ev(() => {
    const q = D.exam.find((e) => e.id === "2026-16");
    X.grp = "2026"; X.queue = [q]; X.i = 0; X.picked = null; X.shown = false; X.res = []; X.sess = true; X.done = false;
    showTab("exam");
  });
  await sleep(200);
  const exBefore = await ev(() => !!document.querySelector("#p-exam .memo-ctx"));
  ok("기출 채점 전 암기팁 숨김", !exBefore);

  await ev(() => document.querySelector('#p-exam [data-xc="②"]').click());
  await sleep(200);
  const exAfter = await ev(() => {
    const box = document.querySelector("#p-exam .memo-ctx");
    return { has: !!box, txt: box?.textContent || "" };
  });
  ok("기출 채점 후 근거 조문 암기팁 표시", exAfter.has && exAfter.txt.includes("봉업 위장 출전 직처직 의상"), exAfter.txt.slice(0, 80));

  /* 모의고사 풀이 중에는 숨김 */
  await ev(() => {
    const q = D.exam.find((e) => e.id === "2026-16");
    EXAMMODE.startMock([q]);
  });
  await sleep(200);
  await ev(() => document.querySelector('#p-exam [data-xc="②"]').click());
  await sleep(150);
  const mockHide = await ev(() => !!document.querySelector("#p-exam .memo-ctx"));
  ok("모의고사 풀이 중에는 답 선택 후에도 암기팁 숨김", !mockHide);
  await ev(() => { X.mock = null; X.sess = false; });

  /* 복습 카드(보수운영규정 제3조 카드): 일반 풀이 + 익히기 모드 */
  await ev(() => {
    const c = D.cards.find((x) => (x.art || "") === "보수운영규정:3" || (cardArts(x) || []).includes("보수운영규정:3"));
    if (!c) throw new Error("보수운영규정:3 카드 없음");
    showTab("quiz");
    Q.queue = [c]; Q.i = 0; Q.hist = []; Q.shown = false; Q.study = false;
    Q.sess = { t: Date.now(), tag: "t", n: 0, ok: 0, retryOk: 0, retry: 0, ms: 0, study: 0 };
    drawCard();
  });
  await sleep(200);
  const qBefore = await ev(() => !!document.querySelector("#p-quiz .memo-ctx"));
  ok("복습 카드 정답 보기 전 암기팁 숨김", !qBefore);

  await ev(() => reveal());
  await sleep(200);
  const qAfter = await ev(() => {
    const box = document.querySelector("#p-quiz .memo-ctx");
    return { has: !!box, txt: box?.textContent || "" };
  });
  ok("복습 카드 정답 공개 후 암기팁 표시", qAfter.has && qAfter.txt.includes("봉업 위장 출전 직처직 의상"), qAfter.txt.slice(0, 80));

  await ev(() => {
    const c = D.cards.find((x) => (x.art || "") === "보수운영규정:3" || (cardArts(x) || []).includes("보수운영규정:3"));
    Q.study = true; Q.queue = [c]; Q.i = 0; Q.shown = false;
    drawCard();
  });
  await sleep(200);
  const qStudy = await ev(() => {
    const box = document.querySelector("#p-quiz .memo-ctx");
    return { has: !!box, txt: box?.textContent || "" };
  });
  ok("복습 카드 익히기(studyView) 모드에서도 암기팁 표시", qStudy.has && qStudy.txt.includes("봉업 위장 출전 직처직 의상"), qStudy.txt.slice(0, 80));

  /* 뻥뚫(보수운영규정 제3조) */
  await ev(async () => {
    await loadLaw("보수운영규정");
    const a = D.articles.find((x) => x.type === "a" && x.law === "보수운영규정" && x.no === "3");
    showTab("bt");
    BT.law = "보수운영규정"; BT.lv = 2; BT.max = 5; BT.md = "tap";
    BT.queue = [a]; BT.i = 0; BT.res = []; BT.sess = true; BT.done = false;
    drawBt();
  });
  await sleep(200);
  const btBefore = await ev(() => !!document.querySelector("#p-bt .memo-ctx"));
  ok("뻥뚫 채점 전 암기팁 숨김", !btBefore);

  await ev(() => document.getElementById("bt-ok").click());
  await sleep(200);
  const btAfter = await ev(() => {
    const box = document.querySelector("#p-bt .memo-ctx");
    const addBtn = box?.querySelector(".memo-ctx-add");
    const svg = addBtn?.querySelector("svg");
    const bR = addBtn?.getBoundingClientRect(), sR = svg?.getBoundingClientRect();
    return {
      has: !!box, txt: box?.textContent || "",
      btnH: bR ? Math.round(bR.height) : 0,
      svgW: sR ? Math.round(sR.width) : 0,
      svgH: sR ? Math.round(sR.height) : 0,
      svgStroke: svg ? getComputedStyle(svg).stroke : "",
    };
  });
  ok("뻥뚫 채점 후 암기팁 표시 및 추가 칩·SVG 정상 크기",
    btAfter.has && btAfter.txt.includes("봉업 위장 출전 직처직 의상") && btAfter.btnH > 24 && btAfter.btnH <= 44 && btAfter.svgW >= 10 && btAfter.svgW <= 18 && btAfter.svgH >= 10 && btAfter.svgH <= 18 && btAfter.svgStroke !== "none",
    JSON.stringify(btAfter));

  /* 메모 없는 조문(운영규정 제21조) 빈 암기팁 바 컴팩트 1줄 칩 확인 */
  await ev(() => {
    const a = D.articles.find((x) => x.type === "a" && x.law === "운영규정" && x.no === "21");
    BT.law = "운영규정"; BT.queue = [a]; BT.i = 0; BT.res = []; BT.sess = true; BT.done = false;
    drawBt();
    document.getElementById("bt-ok").click();
  });
  await sleep(150);
  const btEmpty = await ev(() => {
    const box = document.querySelector("#p-bt .memo-ctx");
    const btn = box?.querySelector(".memo-ctx-add");
    const bR = box?.getBoundingClientRect(), btnR = btn?.getBoundingClientRect();
    return {
      isEmpty: !!box?.classList.contains("is-empty"),
      boxH: bR ? Math.round(bR.height) : 0,
      btnH: btnR ? Math.round(btnR.height) : 0,
    };
  });
  ok("메모 없는 조문 뻥뚫 빈 암기팁 바 컴팩트 1줄 표시", btEmpty.isEmpty && btEmpty.boxH <= 64 && btEmpty.btnH <= 44, JSON.stringify(btEmpty));

  await ctx.close();
}

/* ── 9) 태블릿 세로(768×1024) 인라인 풀폭(좌측 편향 없음) ── */
{
  const { ctx, page } = await newCleanPage(768, 1024, "dark");
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  await ev(async () => {
    await loadLaw("보수운영규정");
    R.law = "보수운영규정"; R.topic = "0"; R.mode = "0";
    showTab("read");
  });
  await sleep(350);
  const tabRead = await ev(() => {
    const art = document.getElementById("a-보수운영규정:3");
    const note = art?.querySelector('.ln[data-mln="2."] + .memo-note');
    const aR = art?.getBoundingClientRect(), nR = note?.getBoundingClientRect();
    return {
      noRail: !!art && !art.classList.contains("memo-rail-on"),
      inlineFull: !!(aR && nR && nR.width >= aR.width * 0.8),
      noOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
    };
  });
  ok("태블릿 세로(768px) 레일 꺼짐·인라인 풀폭 표시(좌측 편향 없음)", tabRead.noRail && tabRead.inlineFull && tabRead.noOverflow, JSON.stringify(tabRead));
  await ctx.close();
}

/* ── 10) 모바일(390×844) · 다크모드 · 인라인 1줄 요약 · 바텀시트 · 가로 넘침 없음 ── */
{
  const { ctx, page } = await newCleanPage(390, 844, "dark");
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  await ev(async () => {
    await loadLaw("보수운영규정");
    R.law = "보수운영규정"; R.topic = "0"; R.mode = "0";
    showTab("read");
  });
  await sleep(400);
  const mobRead = await ev(() => {
    const art = document.getElementById("a-보수운영규정:3");
    const inlineNote = art?.querySelector('.ln[data-mln="2."] + .memo-note');
    return {
      note: !!inlineNote && inlineNote.textContent.includes("봉업"),
      noRail: !!art && !art.classList.contains("memo-rail-on"),
      noOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
    };
  });
  ok("모바일·다크모드 인라인 메모 표시(레일 꺼짐) 및 가로 넘침 없음", mobRead.note && mobRead.noRail && mobRead.noOverflow, JSON.stringify(mobRead));

  await ev(() => ARTMEMO.openEditor("a", "보수운영규정", "3", "2."));
  await sleep(150);
  const mobDlg = await ev(() => {
    const dlg = document.querySelector(".memo-dlg");
    const r = dlg?.getBoundingClientRect();
    return {
      open: !!document.querySelector(".memo-ov"),
      bottomSheet: !!(r && r.bottom >= window.innerHeight - 2 && r.width >= window.innerWidth - 2),
      noOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
    };
  });
  ok("모바일 편집 모달 하단 바텀시트 및 가로 넘침 없음", mobDlg.open && mobDlg.bottomSheet && mobDlg.noOverflow, JSON.stringify(mobDlg));
  await ev(() => document.getElementById("memo-x").click());
  await ctx.close();
}

ok("브라우저 콘솔/페이지 오류 없음", errors.length === 0, errors.slice(0, 3).join(" | "));
console.log(res.join("\n"));
await browser.close();
process.exit(res.some((x) => x.startsWith("FAIL")) ? 1 : 0);
