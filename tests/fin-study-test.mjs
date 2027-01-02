import puppeteer from "puppeteer-core";

/* 재무규정 예산 5구조·권한표(25번) + 회독 참조 연결 + 한자어 용어 툴팁 검증 */
const URL = process.env.TEST_URL || "http://localhost:8765/index.html";
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: "new",
  args: ["--no-sandbox"]
});
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let page;
try {
  page = await browser.newPage();
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  await page.setViewport({ width: 1180, height: 820 });
  await page.goto(URL, { waitUntil: "load" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "load" });
  await sleep(600);

  const snapshot = await page.evaluate(() => JSON.stringify(S));

  // 1. 대조·숫자 탭 재무 칩 → 25번 표 노출·구조·가리기 동작
  await page.evaluate(() => showTab("table"));
  await sleep(250);
  await page.click('#p-table .tchips [data-tcat="fin"]');
  await sleep(200);
  const t25 = await page.evaluate(() => {
    const sec = document.getElementById("table-25")?.closest(".tsec");
    if (!sec) return null;
    const nodes = [...sec.querySelectorAll(".fb-tree .fb-node")].map((n) => n.querySelector("b")?.textContent);
    const terms = sec.querySelectorAll(".fb-terms .fb-tcard").length;
    const rows = sec.querySelectorAll(".fb-tbl tbody tr").length;
    const memos = sec.querySelectorAll(".fb-memo li").length;
    return { hidden: sec.hidden, nodes, terms, rows, memos, text: sec.textContent };
  });
  ok("25번 표 구조(5단계·용어4·권한8행·공식4줄)", !!t25 && !t25.hidden && t25.nodes.length === 5 && t25.terms === 4 && t25.rows >= 8 && t25.memos === 4 && t25.text.includes("큰 칸 이동") && t25.text.includes("자금 융통"), JSON.stringify(t25 && { hidden: t25.hidden, nodes: t25.nodes, terms: t25.terms, rows: t25.rows, memos: t25.memos }));

  await page.click("#p-table #hideall");
  const bkHidden = await page.evaluate(() => {
    const sec = document.getElementById("table-25").closest(".tsec");
    return document.querySelector("#p-table").classList.contains("hideall") && sec.querySelectorAll(".bk").length >= 10;
  });
  ok("25번 표 가리기 모드 → 빈칸 가려짐", bkHidden);
  await page.click("#p-table #hideall");

  // 2. 재무규정 회독 이동 → 제21조 칩 + 이용(移用), 제17조의5 이용(利用), textContent 불변
  await page.evaluate(async () => {
    await loadLaw("재무규정");
    R.law = "재무규정";
    R.topic = "0";
    showTab("read");
    drawRead();
  });
  await sleep(600);
  const readInfo = await page.evaluate(() => {
    const a21 = document.getElementById("a-재무규정:21");
    const a175 = document.getElementById("a-재무규정:17의5");
    const a33 = document.getElementById("a-재무규정:33");
    const tip21 = a21?.querySelector('.fin-tip[data-fin-tip="iyong21"]');
    const tip175 = a175?.querySelector('.fin-tip[data-fin-tip="iyong17"]');
    const tip33 = a33?.querySelector('.fin-tip[data-fin-tip="gaesan"]');
    return {
      hasBtn21: !!a21?.querySelector('.fin-tbl-btn[data-fin-tbl="25"]'),
      hasBtn175: !!a175?.querySelector('.fin-tbl-btn[data-fin-tbl="25"]'),
      h21: tip21?.dataset.hanja || "",
      txt21: tip21?.textContent || "",
      h175: tip175?.dataset.hanja || "",
      txt175: tip175?.textContent || "",
      h33: tip33?.dataset.hanja || "",
      noHanjaInText21: !/(큰칸이동|자금융통|돌려쓰기)/.test(a21?.querySelector(".ln")?.textContent || ""),
    };
  });
  ok("회독 칩·용어 툴팁(제21조 큰칸이동 vs 제17조의5 자금융통, 원문 textContent 불변)",
    readInfo.hasBtn21 && readInfo.hasBtn175 && readInfo.h21 === "큰칸이동" && readInfo.txt21 === "이용" &&
    readInfo.h175 === "자금융통" && readInfo.txt175 === "이용" && readInfo.h33 === "어림선불" && readInfo.noHanjaInText21,
    JSON.stringify(readInfo));

  // 3. 제21조 '이용' 마우스오버 → 팝오버 오픈 + '예산·권한표 보기' → #pk 에 25번 표 오픈
  await page.evaluate(() => document.getElementById("a-재무규정:21")?.scrollIntoView({ block: "center", behavior: "instant" }));
  await sleep(150);
  await page.hover('#a-재무규정\\:21 .fin-tip[data-fin-tip="iyong21"]');
  await sleep(250);
  const pop1 = await page.evaluate(() => {
    const p = document.querySelector(".fin-tip-pop");
    return { open: !!p && !p.hidden, text: p?.textContent || "", hasBtn: !!p?.querySelector('[data-fin-tbl="25"]') };
  });
  ok("마우스오버 팝오버 오픈(큰 칸 이동 설명 + 표 보기 버튼)", pop1.open && pop1.text.includes("큰 칸 이동") && pop1.hasBtn, JSON.stringify(pop1));

  await page.click('.fin-tip-pop [data-fin-tbl="25"]');
  await sleep(300);
  const pkTbl = await page.evaluate(() => ({
    open: !document.getElementById("pk").hidden,
    hasFb: !!document.querySelector("#pk-body .pk-tbl .fb-tree"),
    ti: document.getElementById("pk-ti")?.textContent || "",
  }));
  ok("팝오버 버튼 → 참조 패널(#pk)에 25번 표 오픈", pkTbl.open && pkTbl.hasFb && pkTbl.ti.includes("예산 5구조"), JSON.stringify(pkTbl));

  // 4. 패널 내 25번 표 조문 칩 클릭 → 스택 쌓여 제22조 원문 → 뒤로가기 → 25번 표 복귀
  await page.click('#pk-body .pk-tbl [data-kbart="재무규정:22"]');
  await sleep(350);
  const pkStack = await page.evaluate(() => ({
    stackLen: PK.stack.length,
    ti: document.getElementById("pk-ti")?.textContent || "",
    hasTip: !!document.querySelector('#pk-body .fin-tip[data-fin-tip="jeonyong22"]'),
    backTxt: document.getElementById("pk-back")?.textContent || "",
  }));
  ok("패널 표 조문 칩 → 제22조 스택 오픈 + 전용(轉用) 툴팁", pkStack.stackLen === 2 && pkStack.ti.includes("22") && pkStack.hasTip && pkStack.backTxt.includes("1"), JSON.stringify(pkStack));

  await page.click("#pk-back");
  await sleep(250);
  const pkBack = await page.evaluate(() => ({
    stackLen: PK.stack.length,
    hasFb: !!document.querySelector("#pk-body .pk-tbl .fb-tree"),
  }));
  ok("뒤로가기 → 25번 표로 복귀", pkBack.stackLen === 1 && pkBack.hasFb, JSON.stringify(pkBack));
  await page.keyboard.press("Escape");
  await sleep(150);

  // 5. 가리기 모드 전환 → 한자 ::after 숨김 & 클릭해도 팝오버 열리지 않음
  await page.evaluate(() => setMode("1"));
  await sleep(250);
  await page.click('#a-재무규정\\:21 .fin-tip[data-fin-tip="iyong21"]');
  await sleep(150);
  const hideCheck = await page.evaluate(() => {
    const tip = document.querySelector('#a-재무규정\\:21 .fin-tip[data-fin-tip="iyong21"]');
    const p = document.querySelector(".fin-tip-pop");
    const after = tip ? getComputedStyle(tip, "::after").content : "";
    return { rd: document.body.dataset.rd, after, popHidden: !p || p.hidden };
  });
  ok("가리기 모드 → 한자 숨김 & 툴팁 차단", hideCheck.rd === "1" && (hideCheck.after === "none" || hideCheck.after === '""') && hideCheck.popHidden, JSON.stringify(hideCheck));
  await page.evaluate(() => setMode("0"));

  // 6. 모바일(390px) · 다크모드 가로 넘침 0 확인
  await page.setViewport({ width: 390, height: 844 });
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]);
  await page.evaluate(() => { showTab("table"); tcatSet("fin"); });
  await sleep(250);
  const mobTable = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth > innerWidth + 1,
  }));
  ok("폰(390px) 다크모드 25번 표 가로 넘침 없음", !mobTable.overflow, JSON.stringify(mobTable));

  await page.evaluate(() => { showTab("read"); document.getElementById("a-재무규정:21")?.scrollIntoView({ block: "center", behavior: "instant" }); });
  await sleep(250);
  await page.click('#a-재무규정\\:21 .fin-tip[data-fin-tip="iyong21"]');
  await sleep(200);
  const mobPop = await page.evaluate(() => {
    const p = document.querySelector(".fin-tip-pop");
    const r = p && !p.hidden ? p.getBoundingClientRect() : null;
    return { open: !!r, inView: !!r && r.left >= 0 && r.right <= innerWidth + 1, docOverflow: document.documentElement.scrollWidth > innerWidth + 1 };
  });
  ok("폰(390px) 탭 팝오버 뷰포트 안쪽·넘침 없음", mobPop.open && mobPop.inView && !mobPop.docOverflow, JSON.stringify(mobPop));

  // 7. ICRC vs IFRC 26번 표 · 국제적십자규약 제5·6조 접이식 팁 · 참조 패널 열기 · 가리기 모드 숨김
  await page.setViewport({ width: 1180, height: 820 });
  await page.evaluate(async () => { await loadLaw("국제적십자규약"); R.law = "국제적십자규약"; R.topic = "0"; showTab("read"); drawRead(); });
  await sleep(400);
  const rcBefore = await page.evaluate(() => {
    const a5 = document.getElementById("a-국제적십자규약:5");
    const a6 = document.getElementById("a-국제적십자규약:6");
    return {
      chip5: !!a5?.querySelector('.fin-tbl-btn[data-fin-tbl="26"]'),
      chip6: !!a6?.querySelector('.fin-tbl-btn[data-fin-tbl="26"]'),
      tip5Closed: !!a5?.querySelector(".rc-tip-pane")?.hidden,
    };
  });
  ok("규약 제5·6조 ICRC·IFRC 칩 부착 및 팁 기본 접힘", rcBefore.chip5 && rcBefore.chip6 && rcBefore.tip5Closed, JSON.stringify(rcBefore));

  await page.click('#a-국제적십자규약\\:5 .rc-tip-btn');
  await sleep(150);
  const rcTipOpen = await page.evaluate(() => {
    const p = document.querySelector('#a-국제적십자규약\\:5 .rc-tip-pane');
    return !!p && !p.hidden && p.textContent.includes("대학 교과목");
  });
  ok("규약 제5조 회독 팁 펼침(대학 교과목 포함)", rcTipOpen);

  await page.click('#a-국제적십자규약\\:5 .art-h .fin-tbl-btn[data-fin-tbl="26"]');
  await sleep(250);
  const pk26 = await page.evaluate(() => {
    const pk = document.getElementById("pk");
    const ti = document.getElementById("pk-ti")?.textContent || "";
    const body = document.getElementById("pk-body")?.textContent || "";
    return { open: !pk.hidden, ti, hasUniv: body.includes("대학 교과목"), hasChar: body.includes("헌장") && body.includes("정관") };
  });
  ok("참조 패널 26번 ICRC vs IFRC 대조표 열림", pk26.open && pk26.ti.includes("ICRC vs IFRC") && pk26.hasUniv && pk26.hasChar, JSON.stringify(pk26));
  await page.keyboard.press("Escape");
  await sleep(150);

  await page.evaluate(() => setMode("1"));
  await sleep(150);
  const rcTipHiddenInHide = await page.evaluate(() => {
    const w = document.querySelector('#a-국제적십자규약\\:5 .rc-tip');
    return !!w && getComputedStyle(w).display === "none";
  });
  ok("가리기 모드에서 규약 회독 팁 자동 숨김", rcTipHiddenInHide);
  await page.evaluate(() => setMode("0"));

  await page.evaluate(async () => { await loadLaw("국제인도법"); R.law = "국제인도법"; R.topic = "0"; showTab("read"); drawRead(); });
  await sleep(400);
  const ihl206 = await page.evaluate(() => {
    const a = document.getElementById("a-국제인도법:제20장 6)");
    const a194 = document.getElementById("a-국제인도법:제19장 4)");
    const a195 = document.getElementById("a-국제인도법:제19장 5)");
    return {
      chip: !!a?.querySelector('.fin-tbl-btn[data-fin-tbl="26"]'),
      ihx: !!a?.querySelector(".ihx"),
      p19: a194?.querySelectorAll('.fin-tip[data-fin-tip="ihlProtect19"]').length || 0,
      e19: a194?.querySelectorAll('.fin-tip[data-fin-tip="ihlEnquiry19"]').length || 0,
      r19: a195?.querySelectorAll('.fin-tip[data-fin-tip="ihlRepress19"]').length || 0,
      l19: a195?.querySelectorAll('.fin-tip[data-fin-tip="ihlLiable19"]').length || 0,
    };
  });
  ok("국제인도법 제20장 6) 칩 + 제19장 4)·5) 원문 옆 위첨자(1회씩)", ihl206.chip && ihl206.ihx && ihl206.p19 === 1 && ihl206.e19 === 1 && ihl206.r19 === 1 && ihl206.l19 === 1, JSON.stringify(ihl206));
  await page.evaluate(() => document.getElementById("a-국제인도법:제19장 5)")?.scrollIntoView({ block: "center", behavior: "instant" }));
  await sleep(150);
  await page.click('[id="a-국제인도법:제19장 5)"] .fin-tip[data-fin-tip="ihlRepress19"]');
  await sleep(150);
  const ihlPop = await page.evaluate(() => {
    const p = document.querySelector(".fin-tip-pop");
    return { open: !!p && !p.hidden, text: p?.textContent || "" };
  });
  ok("국제인도법 제19장 5) 상급자 책임 직역 주의 팝오버 열림", ihlPop.open && ihlPop.text.includes("방치·묵인"), JSON.stringify(ihlPop));

  const sDiff = await page.evaluate((before) => {
    const a = JSON.parse(before);
    const keys = [...new Set([...Object.keys(a), ...Object.keys(S)])];
    return keys.filter((k) => JSON.stringify(a[k]) !== JSON.stringify(S[k]));
  }, snapshot);
  ok("학습 기록(S) 핵심 데이터 불변", sDiff.every((k) => k === "rd" || k === "upd" || k === "law"), sDiff.join(","));
  ok("페이지 오류(pageerror) 0건", errors.length === 0, errors.join(" | "));
} finally {
  await browser.close();
}

console.log(res.join("\n"));
process.exit(res.some((r) => r.startsWith("FAIL")) ? 1 : 0);
