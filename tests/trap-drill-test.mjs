import puppeteer from "puppeteer-core";

/* ⚡ 함정 훈련(trap-drill.js): 탭, 4지선다 구성(O3+X1 / O1+X3, 같은 조문 O·X 동시 금지), 발문 먼저 고르기 전 잠김,
   네 보기 표시 후 확신도 제출, 선지별 함정 해설, 오답 → 쌍둥이 재출제, 기록 저장, 오답 노트 */
const URL = process.env.TEST_URL || "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(e.message));
await page.setViewport({ width: 1180, height: 820 });
await page.goto(URL, { waitUntil: "load" });
await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: "load" }); await sleep(800);
const ev = (f, ...a) => page.evaluate(f, ...a);

ok("탭 버튼(기출·오답 다음)", await ev(() => { const b = document.querySelector('#tabs [data-id="trap"]'); return !!b && b.previousElementSibling && b.previousElementSibling.dataset.id === "exam"; }));
ok("문장 은행 O·X 와 Claude 출제", await ev(() => TD.BANK.some((r) => r.o === 1) && TD.BANK.some((r) => r.o === 0 && r.t && r.q) && TD.BANK.some((r) => r.y === "Claude")));
/* 구성 규칙 200회 */
const bad = await ev(() => {
  const errs = [];
  for (let i = 0; i < 200; i++) {
    const q = TD.makeQ(); if (!q) { errs.push("null"); continue; }
    const xs = q.opts.filter((r) => r.o === 0).length, law = new Set(q.opts.map((r) => r.a.split(":")[0]));
    if (q.stemX ? xs !== 1 : xs !== 3) errs.push("개수 " + xs);
    if (q.stemX ? q.opts[q.ans].o !== 0 : q.opts[q.ans].o !== 1) errs.push("정답");
    if (law.size !== 1) errs.push("규정 섞임");
    q.opts.forEach((r, j) => q.opts.forEach((s, k) => { if (j < k && r.a === s.a && !(r.o && s.o)) errs.push("같은 조문 O·X " + r.a); }));
  }
  return errs;
});
ok("4지선다 구성 규칙(200회)", bad.length === 0, bad.slice(0, 5).join(" | "));

await ev(() => showTab("trap")); await sleep(300);
ok("홈: 범위·함정·시간 칩", await ev(() => document.querySelectorAll("[data-tdlaw]").length > 3 && document.querySelectorAll("[data-tdkind]").length === 5 && document.querySelectorAll("[data-tdsec]").length === 4));
ok("Claude 오답 노트", await ev(() => /오답 노트/.test(document.querySelector(".td-note summary").textContent)));
/* 채팅 오답 큐 연결: 📥 오답 조문 먼저 → 큐에 있는 조문 문장만 정답 문장으로 */
ok("📥 오답 조문 칩", await ev(() => !!document.querySelector('[data-tdlaw="@wrong"]')));
ok("오답 조문 범위 출제", await ev(() => {
  const arts = new Set(D.wrongNote.filter((n) => n.due !== "졸업").map((n) => n.art)); S.trap.p.law = "@wrong";
  const qs = Array.from({ length: 20 }, () => TD.makeQ()).filter(Boolean); S.trap.p.law = "";
  return qs.length > 0 && qs.every((q) => arts.has(q.opts[q.ans].a));
}));
await page.click('[data-tdlaw="국제인도법"]'); await sleep(100);
await page.click("[data-tdgo]"); await sleep(300);
ok("체크 루틴 리마인더", await ev(() => /① 발문 끝 O\/X 표시/.test(document.querySelector(".td-routine").textContent)));
ok("발문 고르기 전 보기 잠김", await ev(() => document.querySelector(".td-opts").classList.contains("locked") && document.querySelector("[data-tdm]").disabled));
ok("범위: 국제인도법만", await ev(() => TD.X.qs.every((q) => q.law === "국제인도법")));
/* 발문을 반대로 고르면 기록 */
await ev(() => { const q = TD.X.qs[0]; document.querySelector(`[data-tdstem="${q.stemX ? "o" : "x"}"]`).click(); });
await ev(() => { const q = TD.X.qs[0]; document.querySelector(`[data-tdstem="${q.stemX ? "x" : "o"}"]`).click(); }); await sleep(100);
ok("발문 맞게 고르면 열림", await ev(() => !document.querySelector(".td-opts").classList.contains("locked")));
ok("표시 전 제출 막힘", await ev(() => document.querySelector('[data-tdc="확실"]').disabled));
/* 일부러 틀리게: 정답 보기와 다른 보기 하나의 표시를 서로 바꿈 */
await ev(() => {
  const q = TD.X.qs[0], tr = (r) => (r.o ? "o" : "x");
  const other = q.ans === 0 ? 1 : 0;
  q.opts.forEach((r, i) => { let v = tr(r); if (i === q.ans) v = v === "o" ? "x" : "o"; if (i === other) v = v === "o" ? "x" : "o"; document.querySelector(`[data-tdm="${i}:${v}"]`).click(); });
});
await sleep(100);
ok("답이 하나로 남으면 제출 가능", await ev(() => !document.querySelector('[data-tdc="확실"]').disabled));
const n0 = await ev(() => TD.X.qs.length);
await page.click('[data-tdc="확실"]'); await sleep(200);
ok("오답 판정·정답 표시", await ev(() => /오답/.test(document.querySelector(".td-res").textContent) && !!document.querySelector(".td-opt.ans")));
ok("발문 반대 기록", await ev(() => /발문을 반대로/.test(document.querySelector(".td-res").textContent) && S.trap.mis["발문 반대"] >= 1));
ok("틀린 보기 원문·함정 낱말 해설", await ev(() => !!document.querySelector(".td-orig mark") && /→/.test(document.querySelector(".td-chg").textContent)));
ok("시선 팁", await ev(() => !!document.querySelector(".td-tip")));
ok("쌍둥이 추가", await ev((n0) => TD.X.qs.length > n0 && TD.X.qs.slice(n0).every((q) => q.twin), n0));
await page.click('[data-tdmis="어미"]'); await sleep(100);
ok("실수 태그 저장", await ev(() => S.trap.mis["어미"] === 1));
ok("문장별·갈래별 기록", await ev(() => Object.keys(S.trap.st).length === 4 && Object.keys(S.trap.kd).length >= 1 && S.trap.log.length === 1));
/* 나머지는 모두 맞게 풀어 끝까지 */
for (let k = 0; k < 20; k++) {
  const done = await ev(() => TD.X.i >= TD.X.qs.length); if (done) break;
  await ev(() => document.querySelector("[data-tdnext]") && document.querySelector("[data-tdnext]").click()); await sleep(80);
  const fin = await ev(() => TD.X.i >= TD.X.qs.length); if (fin) break;
  await ev(() => { const q = TD.X.qs[TD.X.i]; document.querySelector(`[data-tdstem="${q.stemX ? "x" : "o"}"]`).click(); q.opts.forEach((r, i) => document.querySelector(`[data-tdm="${i}:${r.o ? "o" : "x"}"]`).click()); });
  await sleep(50); await page.click('[data-tdc="확실"]'); await sleep(80);
}
ok("회차 끝 요약(첫 시도·쌍둥이)", await ev(() => /회차 끝/.test(document.querySelector("#p-trap h2").textContent) && /쌍둥이/.test(document.querySelector("#p-trap h2").textContent)), await ev(() => document.querySelector("#p-trap h2").textContent));
ok("결과 복사 문구", await ev(() => /\[함정 훈련 결과\]/.test(TD.X.summary) && /원문/.test(TD.X.summary)));
await page.setViewport({ width: 390, height: 844 }); await page.click("[data-tdgo]"); await sleep(300);
await page.screenshot({ path: "tests/trap-drill-phone.png", fullPage: true });
ok("폰 폭 가로 넘침 없음", await ev(() => document.documentElement.scrollWidth <= innerWidth + 1));
ok("페이지 오류 없음", errors.length === 0, errors.join(" | "));
console.log(res.join("\n"));
await browser.close();
