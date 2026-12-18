import puppeteer from "puppeteer-core";

/* 기출 UI/UX 강화(exam-ui.js/css) 및 2027.1.1 개정 현행 정답 전환 검증 */
const URL = "http://localhost:8765/index.html";
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: "new",
  args: ["--no-sandbox"]
});
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(e.message));

async function freshOpen(w, h){
  await page.setViewport({ width: w, height: h });
  await page.goto(URL, { waitUntil: "load" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "load" });
  await sleep(500);
}

async function openLocalExam(grp, id){
  await page.evaluate(() => { X.sess = false; X.done = false; showTab("exam"); });
  await sleep(200);
  await page.evaluate((g) => document.querySelector(`[data-xstart="${g}"]`).click(), grp);
  for (let i = 0; i < 30 && !(await page.evaluate(() => X.sess && X.queue.length)); i++) await sleep(150);
  await page.evaluate((qid) => {
    X.i = X.queue.findIndex((e) => e.id === qid);
    X.picked = null;
    X.shown = false;
    drawX();
  }, id);
  await sleep(150);
}

for (const [w, h] of [[1180, 820], [390, 844]]){
  await freshOpen(w, h);

  // 1. 2026 기출 짧은 선지(2026-18) + 2027.1.1 현행 정답 ③ 채점
  await openLocalExam("2026", "2026-18");
  const m18 = await page.evaluate(() => {
    const xq = document.querySelector("#p-exam .xq");
    const xcs = document.querySelector("#p-exam .xcs");
    const btns = xcs ? [...xcs.querySelectorAll(".xc")] : [];
    const qText = xq ? xq.textContent : "";
    return {
      rich: !!(xq && xq.classList.contains("xq-rich")),
      hasBox: !!(xq && xq.querySelector(".xq-box")),
      dupChoice: /[①②③④]/.test(qText),
      grid: !!(xcs && xcs.classList.contains("xcs-grid")),
      marks: btns.map((b) => b.dataset.xc),
      richBtns: btns.every((b) => b.classList.contains("xc-rich") && b.querySelector(".xc-no") && b.querySelector(".xc-tx")),
      overflow: document.documentElement.scrollWidth > innerWidth + 1
    };
  });
  ok(`${w}px 2026-18 구조화·그리드·중복선지 제거`, m18.rich && m18.hasBox && !m18.dupChoice && m18.grid && m18.marks.join("") === "①②③④" && m18.richBtns && !m18.overflow, JSON.stringify(m18));

  await page.evaluate(() => document.querySelector('#p-exam .xc[data-xc="③"]').click());
  await sleep(250);
  const g18 = await page.evaluate(() => ({
    xres: document.querySelector("#p-exam .xres")?.textContent || "",
    okMark: document.querySelector("#p-exam .xc.ok")?.dataset.xc || "",
    xex: document.querySelector("#p-exam .xex")?.textContent.replace(/\s+/g, " ") || "",
    kbx: !!document.querySelector("#p-exam .kbx")
  }));
  ok(`${w}px 2026-18 현행 정답 ③ 채점 및 당시 답 ④ 주석`, /정답입니다/.test(g18.xres) && g18.okMark === "③" && /2027\.1\.1 개정/.test(g18.xex) && /출제 당시\(2026\.5\.22\) 기준 정답: ④/.test(g18.xex) && g18.kbx, JSON.stringify(g18).slice(0, 160));

  // 2. 2026 기출 긴 문장형 선지(2026-04) 풀-폭 리스트 카드
  await openLocalExam("2026", "2026-04");
  const m04 = await page.evaluate(() => {
    const xcs = document.querySelector("#p-exam .xcs");
    const btns = xcs ? [...xcs.querySelectorAll(".xc")] : [];
    const pw = xcs ? xcs.getBoundingClientRect().width : 0;
    const ratios = btns.map((b) => pw ? b.getBoundingClientRect().width / pw : 0);
    return {
      list: !!(xcs && xcs.classList.contains("xcs-list")),
      count: btns.length,
      fullWidth: ratios.length === 4 && ratios.every((r) => r >= 0.95),
      overflow: document.documentElement.scrollWidth > innerWidth + 1
    };
  });
  ok(`${w}px 2026-04 풀-폭 선택 카드(>=95%)`, m04.list && m04.count === 4 && m04.fullWidth && !m04.overflow, JSON.stringify(m04));

  // 3. 2026 기출 파이프 표 문항(2026-07, 2026-08, 2026-15, 2026-17)
  for (const tid of ["2026-07", "2026-08", "2026-15", "2026-17"]){
    await openLocalExam("2026", tid);
    const mt = await page.evaluate(() => ({
      tbl: document.querySelectorAll("#p-exam .xq-box table.xq-tbl").length,
      overflow: document.documentElement.scrollWidth > innerWidth + 1
    }));
    ok(`${w}px ${tid} 보기 상자 내 HTML 표 + 넘침 없음`, mt.tbl >= 1 && !mt.overflow, JSON.stringify(mt));
  }

  // 4. 복수정답 2027.1.1 현행 전환(past-08-20: ①④)
  await openLocalExam("past-08", "past-08-20");
  await page.evaluate(() => {
    document.querySelector('#p-exam .xc[data-xc="①"]').click();
    document.querySelector('#p-exam .xc[data-xc="④"]').click();
  });
  await sleep(150);
  await page.evaluate(() => document.getElementById("x-multi").click());
  await sleep(250);
  const gp8 = await page.evaluate(() => ({
    xres: document.querySelector("#p-exam .xres")?.textContent || "",
    oks: [...document.querySelectorAll("#p-exam .xc.ok")].map((b) => b.dataset.xc).join(""),
    xex: document.querySelector("#p-exam .xex")?.textContent.replace(/\s+/g, " ") || ""
  }));
  ok(`${w}px past-08-20 복수정답 ①④ 채점 및 당시 답 ① 주석`, /정답입니다/.test(gp8.xres) && gp8.oks === "①④" && /출제 당시\(2025년\) 기준 정답: ①/.test(gp8.xex), JSON.stringify(gp8).slice(0, 160));

  // 5. 스터디 2027.1.1 현행 전환(st3-전권능-4, st7-신희훈-1, st7-신승현-1)
  await openLocalExam("st3", "st3-전권능-4");
  const ms3 = await page.evaluate(() => ({
    richBtns: document.querySelectorAll("#p-exam .xc.xc-rich").length,
    dup: /[①②③④]/.test(document.querySelector("#p-exam .xq")?.textContent || "")
  }));
  await page.evaluate(() => document.querySelector('#p-exam .xc[data-xc="④"]').click());
  await sleep(250);
  const gs3 = await page.evaluate(() => ({
    xres: document.querySelector("#p-exam .xres")?.textContent || "",
    xex: document.querySelector("#p-exam .xex")?.textContent.replace(/\s+/g, " ") || ""
  }));
  ok(`${w}px st3-전권능-4 인라인 선지 분리 + 현행 정답 ④`, ms3.richBtns === 4 && !ms3.dup && /정답입니다/.test(gs3.xres) && /출제 당시 기준 정답: ③/.test(gs3.xex), JSON.stringify(gs3).slice(0, 140));

  for (const sid of ["st7-신희훈-1", "st7-신승현-1"]){
    await openLocalExam("st7", sid);
    const oxPre = await page.evaluate(() => !!document.querySelector("#p-exam .xcs.xcs-ox"));
    await page.evaluate(() => document.querySelector('#p-exam .xc[data-xc="X"]').click());
    await sleep(250);
    const oxPost = await page.evaluate(() => ({
      xres: document.querySelector("#p-exam .xres")?.textContent || "",
      xex: document.querySelector("#p-exam .xex")?.textContent.replace(/\s+/g, " ") || ""
    }));
    ok(`${w}px ${sid} OX 2등분 + 현행 정답 X`, oxPre && /정답입니다/.test(oxPost.xres) && /출제 당시\(2026\.12\) 기준 정답: O/.test(oxPost.xex), JSON.stringify(oxPost).slice(0, 140));
  }
}

// 6. 그림 문항 회귀 확인(st5-전권능-5)
await freshOpen(1180, 820);
await page.evaluate(() => {
  showTab("exam");
  X.queue = [D.exam.find((e) => e.id === "st5-전권능-5")];
  X.i = 0; X.picked = null; X.shown = false; X.sess = true; X.done = false;
  drawX();
});
await sleep(400);
ok("st5-전권능-5 그림(.xq + img) 유지", await page.evaluate(() => {
  const img = document.querySelector("#p-exam .xq + img");
  return !!(img && img.naturalWidth > 0);
}));
// 7. 해설 정정 UI: 명시적 del/ins, 부정 괄호 자동 취소선, 괄호 화살표 정정, 조건 화살표 비오탐
await page.setViewport({ width: 390, height: 844 });
await page.evaluate(async () => {
  await Promise.all([loadQuizGroup("sen-006"), loadQuizGroup("sen-007"), loadQuizGroup("sen-002"), loadQuizGroup("past-07")]);
});
await page.evaluate(() => {
  showTab("exam");
  X.queue = [exById("sen-006-1"), exById("sen-007-33"), exById("sen-002-18"), exById("past-07-8")];
  X.i = 0; X.picked = null; X.shown = false; X.sess = true; X.done = false;
  drawX();
});
await sleep(200);
ok("sen-006-1 채점 전 해설(.xex) 비노출", await page.evaluate(() => !document.querySelector("#p-exam .xex")));
await page.evaluate(() => document.querySelector('#p-exam .xc[data-xc="④"]').click());
await sleep(250);
const ex1 = await page.evaluate(() => {
  const xex = document.querySelector("#p-exam .xex");
  const del = xex?.querySelector("del"), ins = xex?.querySelector("ins");
  return {
    del: del?.textContent || "",
    delLine: del ? getComputedStyle(del).textDecorationLine : "",
    ins: ins?.textContent || "",
    ox: !!xex?.querySelector(".ex-ox-x"),
    xr: !!xex?.querySelector(".xr"),
    overflow: document.documentElement.scrollWidth > innerWidth + 1
  };
});
ok("sen-006-1 틀린말 가로줄(별정직원) → 정답 강조(특정직원) + 조문링크 유지", ex1.del === "별정직원" && ex1.delLine.includes("line-through") && ex1.ins === "특정직원" && ex1.ox && ex1.xr && !ex1.overflow, JSON.stringify(ex1));
await page.screenshot({ path: "tests/exam-ui-ex-mobile.png" });

const exAuto = await page.evaluate(() => {
  const check = (idx) => {
    X.i = idx; X.picked = X.queue[idx].a; X.shown = true; drawX();
    const xex = document.querySelector("#p-exam .xex");
    return {
      dels: [...(xex?.querySelectorAll("del") || [])].map((e) => e.textContent),
      inss: [...(xex?.querySelectorAll("ins") || [])].map((e) => e.textContent)
    };
  };
  return { negParen: check(1), parenArr: check(2), condGuard: check(3) };
});
ok("부정 괄호 (15일 X) → 자동 취소선 변환", exAuto.negParen.dels.includes("15일"), JSON.stringify(exAuto.negParen));
ok("괄호 화살표 (국제적십자회의→대표자회의) → del/ins 자동 변환", exAuto.parenArr.dels.includes("국제적십자회의") && exAuto.parenArr.inss.includes("대표자회의"), JSON.stringify(exAuto.parenArr));
ok("조건→결과 화살표(0.08 미만 → 정직) 오탐 없음", !exAuto.condGuard.dels.some((t) => /0\.08/.test(t)), JSON.stringify(exAuto.condGuard));

ok("페이지 오류(pageerror) 0건", errors.length === 0, errors.join(" | "));

console.log(res.join("\n"));
await browser.close();
if (res.some((r) => r.startsWith("FAIL"))) process.exit(1);
