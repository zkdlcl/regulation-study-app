import puppeteer from "puppeteer-core";

/* 대조·숫자 22번 인사관리시행규칙 별표 압축공식표 + 상황 판정 칩 드릴 + 구조도 바로가기 */
const URL = process.env.TEST_URL || "http://localhost:8765/index.html";
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: "new",
  args: ["--no-sandbox"],
});
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: 1180, height: 820 });
  await page.goto(URL, { waitUntil: "load" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "load" }); await sleep(500);
  const ev = (f, ...a) => page.evaluate(f, ...a);
  const snapshot = await ev(() => JSON.stringify(S));

  // 1) 대조·숫자 탭 → 인사규칙 칩 → 22번 표 + 백지 복원
  await ev(() => showTab("table")); await sleep(200);
  await ev(() => document.querySelector('#p-table .tchips [data-tcat="per"]').click()); await sleep(150);
  const shown = await ev(() => [...document.querySelectorAll("#p-table .tsec:not([hidden]) h3")].map((h) => h.id));
  ok("인사규칙 칩: 22번 + 백지", JSON.stringify(shown) === JSON.stringify(["table-22", "table-14"]), shown.join(","));

  // 2) 징계 6단계 기준 사다리: 기본 무거운 순 → 가벼운 순 전환 + 감경 빈칸 가리기 + 원문 칩 참조 패널 열림
  const heavyNames = await ev(() => [...document.querySelectorAll("#p-table .pd-ladder .pd-step-name")].map((x) => x.textContent));
  ok("사다리 기본(무거운 순) 6단계", JSON.stringify(heavyNames) === JSON.stringify(["파면", "해임", "강등", "정직", "감봉", "견책"]), heavyNames.join(","));
  await ev(() => document.querySelector('#p-table [data-pddir="light"]').click());
  const lightNames = await ev(() => [...document.querySelectorAll("#p-table .pd-ladder .pd-step-name")].map((x) => x.textContent));
  ok("사다리 가벼운 순 전환", JSON.stringify(lightNames) === JSON.stringify(["견책", "감봉", "정직", "강등", "해임", "파면"]), lightNames.join(","));
  await ev(() => document.querySelector('#p-table [data-pddir="heavy"]').click());

  await ev(() => document.querySelector("#p-table #hideall").click());
  const blankCount = await ev(() => document.querySelectorAll("#table-22 ~ .pd [data-pdpane='sheet'] .bk").length);
  const ladderBlanks = await ev(() => document.querySelectorAll("#p-table .pd-ladder .bk").length);
  ok("압축 공식표 빈칸 46칸 이상(사다리 감경 6칸 포함)", blankCount >= 46 && ladderBlanks === 6, `${blankCount}/${ladderBlanks}`);
  await ev(() => document.querySelector("#p-table #hideall").click());

  await ev(() => document.querySelector('#table-22 ~ .pd [data-kbart="인사관리시행규칙:별표5의3"]').click());
  await sleep(450);
  const peekOk = await ev(() => /음주운전 징계양정기준/.test((document.querySelector("#pk") || {}).textContent || ""));
  ok("별표5의3 원문 칩 → 참조 패널 열림", peekOk);
  await page.keyboard.press("Escape"); await sleep(150);

  await ev(() => document.querySelector('#table-22 ~ .pd [data-kbart="인사관리시행규칙:별표1"]').click());
  await sleep(450);
  const peek1Ok = await ev(() => /인사발령을 위한 구비서류/.test((document.querySelector("#pk") || {}).textContent || ""));
  ok("별표1 원문 칩 → 참조 패널 열림", peek1Ok);
  await page.keyboard.press("Escape"); await sleep(150);

  // 3) 상황 판정 드릴 전환: 채점 전 해설 숨김 + 접이식 순서 바 존재 → 채점 후 해설·원문 칩 표시 → 완주·오답 재풀이
  await ev(() => document.querySelector('#p-table .pd [data-pdstep="drill"]').click()); await sleep(150);
  ok("드릴 전환 및 첫 문항 표시(채점 전 해설 숨김·보조 사다리 기본 접힘)", await ev(() => {
    const drillPane = document.querySelector('#p-table .pd [data-pdpane="drill"]');
    const opts = drillPane.querySelectorAll("[data-pdopt]").length;
    const ex = drillPane.querySelector(".pd-ex");
    const mini = drillPane.querySelector(".pd-mini-ladder");
    return !drillPane.hidden && opts >= 4 && !ex && !!mini && !mini.open;
  }));

  await ev(() => document.querySelector('#p-table .pd [data-pdcat="hr"]').click()); await sleep(100);
  const hrInfo = await ev(() => {
    const ids = D.pDrill.items.filter((x) => x.cat === "hr").map((x) => x.id);
    return {
      n: ids.length,
      hasNew: ["pd-r7", "pd-r8", "pd-r9", "pd-r10"].every((id) => ids.includes(id)),
      prog: document.querySelector("#p-table .pd .pd-prog")?.textContent || "",
    };
  });
  ok("구비서류·평정(hr) 10문항 및 pd-r7~pd-r10 포함", hrInfo.n === 10 && hrInfo.hasNew && /1 \/ 10/.test(hrInfo.prog), JSON.stringify(hrInfo));

  // 카테고리 칩(채용비위 7문항)으로 전환 후 전체 완주 (첫 문항 일부러 오답, 나머지 정답)
  await ev(() => document.querySelector('#p-table .pd [data-pdcat="hire"]').click()); await sleep(100);
  const hireCount = await ev(() => D.pDrill.items.filter((x) => x.cat === "hire").length);
  ok("채용비위 7문항", hireCount === 7, String(hireCount));

  for (let i = 0; i < hireCount; i++) {
    const qid = await ev(() => document.querySelector("#p-table .pd .pd-card").dataset.pdQid);
    const ans = await ev((id) => D.pDrill.items.find((x) => x.id === id).a, qid);
    const pick = i === 0 ? (ans + 1) % 4 : ans;
    await ev((p) => document.querySelector(`#p-table .pd [data-pdopt="${p}"]`).click(), pick);
    if (i === 0) {
      ok("오답 채점 후 해설·원문 칩 노출", await ev(() => {
        const ex = document.querySelector("#p-table .pd .pd-ex.ng");
        return !!ex && !!ex.querySelector('[data-kbart="인사관리시행규칙:별표5의4"]');
      }));
    }
    await ev(() => document.querySelector("#p-table .pd [data-pdnext]").click());
  }

  ok("회차 완료 요약 및 틀린 문제 다시 풀기 버튼", await ev(() => {
    const done = document.querySelector("#p-table .pd .pd-done");
    return !!done && /6 \/ 7/.test(done.textContent) && !!done.querySelector('[data-pdretry="wrong"]');
  }));

  await ev(() => document.querySelector('#p-table .pd [data-pdretry="wrong"]').click());
  ok("오답 1문항 재풀이 진입", await ev(() => /1 \/ 1/.test(document.querySelector("#p-table .pd .pd-prog").textContent)));

  // 4) 구조도 별표 묶음 → '⚡ 별표 드릴' 버튼으로 바로 이동
  await ev(() => showTab("today")); await sleep(150);
  await ev(() => OPStudy.launch("인사관리시행규칙"));
  await page.$eval('.om-nav [data-om-view="7"]', (e) => e.click());
  await page.$eval("[data-om-drill]", (e) => e.click()); await sleep(200);
  ok("구조도 별표 묶음 → 별표 드릴 바로 이동", await ev(() =>
    document.getElementById("p-table").classList.contains("on")
    && document.getElementById("p-table").dataset.tview === "per"
    && !document.querySelector('#p-table .pd [data-pdpane="drill"]').hidden
  ));

  // 5) 모바일·태블릿·다크모드 가로 넘침 없음
  for (const [w, h, n] of [[820, 1180, "tablet"], [390, 844, "phone"]]) {
    await page.setViewport({ width: w, height: h }); await sleep(150);
    ok(`${n} 드릴 가로 넘침 없음`, await ev(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await ev(() => document.querySelector('#p-table .pd [data-pdstep="sheet"]').click()); await sleep(100);
    ok(`${n} 압축표 가로 넘침 없음`, await ev(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await ev(() => document.querySelector('#p-table .pd [data-pdstep="drill"]').click());
  }
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]); await sleep(150);
  ok("학습 기록(S) 변경 없음", (await ev(() => JSON.stringify(S))) === snapshot);
  ok("페이지 오류 없음", errors.length === 0, errors.join(" | "));
} finally {
  await browser.close();
}
console.log(res.join("\n"));
if (res.some((r) => r.startsWith("FAIL"))) process.exit(1);
