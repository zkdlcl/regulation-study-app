import puppeteer from "puppeteer-core";

/* ux8 (docs/개선요청-2026-10-18.md): 탭 상태 유지, 뻥뚫 Enter/Tab/틀린 칸만, 뻥뚫→회독, 다회독 진도, 오늘 목표, 헤더 검색, 카드 머리·조문 링크, 빈칸 경계 */
const URL = process.env.TEST_URL || "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(e.message));
await page.setViewport({ width: 1180, height: 820 });
await page.goto(URL, { waitUntil: "load" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "load" }); await sleep(600);
const ev = (f, ...a) => page.evaluate(f, ...a);

// ── 빈칸 경계
const bl = await ev(() => {
  const h = D.articles.filter((a) => a.law === "운영규정").map((a) => a.html).join("");
  return { glued: (h.match(/[가-힣]<span class="b b\d">/g) || []).length, jisa: h.includes('<span class="b b1">지사부회장</span>'), myun: h.includes('<span class="b b2">면허</span>가') };
});
ok("빈칸 경계: 낱말 중간 빈칸 없음(위원 과반수 1곳 예외)", bl.glued <= 1, bl.glued);
ok("빈칸 경계: [지사부회장], [면허]가", bl.jisa && bl.myun);

// ── 헤더 검색
ok("탭 목록에 검색 없음", await ev(() => getComputedStyle(document.querySelector('.tab[data-id="find"]')).display === "none"));
ok("검색 힌트 Ctrl K", await ev(() => { const k = document.querySelector(".gs-k"); const s = k && getComputedStyle(k); return k && k.textContent === "Ctrl K" && s.display !== "none"; }));
await page.screenshot({ path: "tests/ux8-search-hint.png" });
await ev(() => showTab("today"));
const keys = await ev(() => {
  const fire = (key, extra) => { const e = new KeyboardEvent("keydown", Object.assign({ key, bubbles: true, cancelable: true }, extra)); document.dispatchEvent(e); return e.defaultPrevented; };
  const k = fire("k", { ctrlKey: true });
  const onFind = document.getElementById("p-find").classList.contains("on") && document.activeElement === document.getElementById("gsearch");
  document.getElementById("gsearch").value = "기존";
  fire("k", { metaKey: true });
  const sel = document.activeElement === document.getElementById("gsearch") && document.getElementById("gsearch").selectionStart === 0 && document.getElementById("gsearch").selectionEnd === 2;
  const f = fire("f", { ctrlKey: true });
  document.getElementById("gsearch").blur();
  showTab("read");
  const slash = fire("/");
  const slashOk = document.getElementById("p-find").classList.contains("on") && document.activeElement === document.getElementById("gsearch");
  const box = document.createElement("input"); document.body.appendChild(box); box.focus();
  const slashIn = fire("/");
  box.remove();
  return { k, onFind, sel, f, slash, slashOk, slashIn };
});
ok("Ctrl+K·Cmd+K 는 통합검색, Ctrl+F 는 그대로", keys.k && keys.onFind && keys.sel && keys.f === false, JSON.stringify(keys));
ok("/ 는 입력칸 밖에서만 검색", keys.slash && keys.slashOk && keys.slashIn === false, JSON.stringify(keys));
await page.keyboard.press("Escape");
ok("검색창 Esc 는 포커스만 푼다", await ev(() => document.activeElement !== document.getElementById("gsearch") && document.getElementById("p-find").classList.contains("on")));
await page.setViewport({ width: 390, height: 844 });
ok("좁은 화면에서는 Ctrl K 힌트를 숨김", await ev(() => getComputedStyle(document.querySelector(".gs-k")).display === "none"));
await page.setViewport({ width: 1180, height: 820 });
await ev(() => { const i = document.getElementById("gsearch"); i.value = ""; i.dispatchEvent(new Event("input", { bubbles: true })); i.blur(); showTab("today"); });
await page.click(".gs"); await page.keyboard.type("서면의결"); await sleep(500);
ok("헤더 검색 → 결과", await ev(() => document.getElementById("p-find").classList.contains("on") && document.querySelectorAll("#f-out .fr, #f-out .fr2").length > 0));
await page.screenshot({ path: "ux8-search.png" });

// ── 뻥뚫: 차수 박스 + select
await ev(() => showTab("bt")); await sleep(400);
ok("차수 박스 8개", (await ev(() => document.querySelectorAll(".bt-u").length)) === 8);
await ev(() => document.querySelector('[data-btu="2"]').click()); await sleep(300);
const sel = await ev(() => { const s = document.getElementById("bt-sel"); return s && { n: s.options.length, v: s.value, chip: !!s.dataset.csel && !s.classList.contains("csel-src") }; });
ok("2차 → 운영규정 1~5장 select (칩 변환 안 됨)", sel && sel.v === "g2" && sel.n === 7 && sel.chip, JSON.stringify(sel));
await page.select("#bt-sel", "12"); await sleep(300);
ok("select 로 세부 범위", await ev(() => BT.topic === "12" && BT.law === "운영규정"));
await page.screenshot({ path: "ux8-bt-home.png" });
await ev(() => { BT.lv = 1; BT.max = 0; BT.md = "type"; BT.cnt = 2; BT.ord = "num"; drawBtHome(); document.getElementById("bt-start").click(); }); await sleep(300);
ok("화면 키보드 숨김 기본 (inputmode=none)", await ev(() => [...document.querySelectorAll(".bt-in")].every((i) => i.inputMode === "none")));
// Tab → 첫 빈칸
await ev(() => document.activeElement && document.activeElement.blur());
await page.keyboard.press("Tab");
ok("Tab → 첫 빈칸", await ev(() => document.activeElement === document.querySelector(".bt-in")));
// 첫 칸만 맞히고 입력 중 탭 이동
await page.keyboard.type(await ev(() => document.querySelector(".bt-in").dataset.ans));
const nIn = await ev(() => document.querySelectorAll(".bt-in").length);
await ev(() => showTab("quiz")); await sleep(200); await ev(() => showTab("bt")); await sleep(200);
ok("탭 갔다 와도 입력 유지", await ev(() => document.querySelector(".bt-in").value === document.querySelector(".bt-in").dataset.ans && document.querySelectorAll(".bt-in").length));
const id0 = await ev(() => artId(BT.queue[0])), r0 = await ev((id) => S.reads[id] || 0, id0);
// 마지막 칸에서 Enter → 채점
await ev(() => { const ins = document.querySelectorAll(".bt-in"); ins[ins.length - 1].focus(); });
await page.keyboard.press("Enter"); await sleep(200);
const ck = await ev(() => ({ checked: BT.checked, sel: String(getSelection()), focus: document.activeElement && document.activeElement.id }));
ok("Enter 채점, 선택 영역 없음, 다음 버튼 포커스", ck.checked && ck.sel === "" && ck.focus === "bt-next", JSON.stringify(ck));
ok("뻥뚫 채점 → 회독 +1", (await ev((id) => S.reads[id] || 0, id0)) === r0 + 1);
await page.screenshot({ path: "ux8-bt-checked.png" });
await page.keyboard.press("Enter"); await sleep(200);
ok("Enter → 다음 조문", await ev(() => BT.i === 1));
// 두 번째 조문은 전부 틀림 → 결과 → 틀린 칸만 다시
await ev(() => btCheck()); await sleep(100);
await ev(() => document.getElementById("bt-next").click()); await sleep(200);
const miss0 = await ev(() => BT.res.filter((r) => r.ok < r.tot).reduce((s, r) => s + r.miss.length, 0));
await ev(() => document.getElementById("bt-retry").click()); await sleep(200);
let seen = 0;
for (let i = 0; i < 4 && (await ev(() => BT.sess && !BT.done && BT.i < BT.queue.length)); i++) {
  seen += await ev(() => document.querySelectorAll(".bt-in").length);
  await ev(() => { btCheck(); document.getElementById("bt-next").click(); }); await sleep(150);
}
ok("틀린 조문만 다시 = 틀린 칸만", seen === miss0 && miss0 > 0, `${seen} / ${miss0} (첫 조문 빈칸 ${nIn}개 중 1개 맞힘)`);
ok("같은 날 다시 풀어도 회독 +1 한 번", (await ev((id) => S.reads[id] || 0, id0)) === r0 + 1);

// ── 회독: 2회독 진도
await ev(() => { R.law = "정관"; R.topic = "0"; candArts().forEach((a) => { S.reads[artId(a)] = 1; }); S.reads[artId(candArts()[3])] = 2; showTab("read"); }); await sleep(400);
const rd = await ev(() => ({ prog: document.getElementById("r-prog").textContent, fab: document.getElementById("fab-resume").textContent, rs: document.getElementById("r-resume").textContent }));
ok("2회독 진도 문구", /^2회독 진행 1\//.test(rd.prog), rd.prog.slice(0, 40));
ok("우하단 완료 표시 대신 2회독 이어 읽기", /2회독/.test(rd.fab) && !/완료/.test(rd.fab + rd.rs), rd.fab + " | " + rd.rs);

// ── 복습 카드: 머리표시·출처 링크·탭 상태 유지
await ev(() => { Q.queue = [D.cards.find((c) => c.q.startsWith("직권면직 시 동의"))]; Q.i = 0; Q.hist = []; Q.study = false; Q.sess = { t: Date.now(), tag: "", n: 0, ok: 0, retryOk: 0, retry: 0, ms: 0, study: 0 }; showTab("quiz"); drawCard(); }); await sleep(200);
const ctx = await ev(() => document.querySelector(".q-ctx") && document.querySelector(".q-ctx").textContent);
ok("카드 머리: 운영규정 제52조(직권면직)", ctx === "운영규정 제52조(직권면직)", ctx);
await ev(() => reveal()); await sleep(100);
ok("답 출처 조문 링크", await ev(() => !!document.querySelector('.ans .src .xr[data-x="a|운영규정:52"]')));
await ev(() => document.querySelector(".ans .src .xr").click()); await sleep(400);
ok("출처 누르면 원문 패널", await ev(() => pkOpen()));
await page.screenshot({ path: "ux8-card.png" });
await ev(() => document.querySelector("[data-pkgo]").click()); await sleep(400);
await ev(() => showTab("quiz")); await sleep(200);
ok("원문으로 갔다 돌아와도 정답 공개 상태 유지", await ev(() => Q.shown && !!document.querySelector("#q-out .ans")));
const leak = await ev(() => D.cards.filter((c) => { const h = cardCtx(c); return h && [c.a].concat(c.alt || []).map(norm).filter((k) => k.length >= 2).some((k) => norm(h).includes(k)); }).map((c) => c.q.slice(0, 20)));
ok("카드 머리에 답이 보이지 않음", leak.length === 0, leak.length + " " + leak.slice(0, 5).join(" / "));
await ev(() => { Q.sess = null; });

// ── 오늘: 글자 = 이동, 체크박스 = 체크
await ev(() => { dayIdx = 1; showTab("today"); renderers.today(); }); await sleep(300);
const k = await ev(() => document.querySelector("[data-goal]").dataset.goal);
await ev(() => document.querySelector("[data-goal]").click()); await sleep(400);
ok("목표 글자 누르면 이동, 체크 안 됨", await ev((k) => !document.getElementById("p-today").classList.contains("on") && !S.checks[k], k));
await ev(() => showTab("today")); await sleep(200);
await ev(() => document.querySelector(".goal-ck input").click()); await sleep(200);
ok("체크박스로 체크", await ev((k) => !!S.checks[k], k));
await page.screenshot({ path: "ux8-today.png" });

// ── 뻥뚫 실전 정답률 & 차수 2단 그래프
const btEffTest = await ev(() => {
  const prevBt = S.bt ? JSON.parse(JSON.stringify(S.bt)) : undefined;
  const pick = D.articles.filter((a) => a.type === "a" && a.law === "정관" && !btExcluded(a) && blankCount(a, 2) >= 2).slice(0, 3);
  const res = {};
  try {
    S.bt = {};
    // 1) 초성 켜고 전부 맞혀도 eff <= 0.5 & 숙달 false
    BT.law = "정관"; BT.topic = "0"; BT.lv = 2; BT.max = 5; BT.md = "type"; BT.ch = 1; BT.shuf = 0; BT.only = null;
    BT.queue = [pick[0]]; BT.i = 0; BT.res = []; BT.sess = true; BT.done = false; drawBt();
    document.querySelectorAll("#bt-art .bt-in").forEach((inp) => { inp.value = inp.dataset.ans; });
    btCheck();
    const rHint = S.bt[artId(pick[0])];
    res.hintAll = { eff: rHint.eff, mast: btMastered(rHint), h: rHint.h, msg: document.getElementById("bt-res").textContent };

    // 2) 1회차 오답 → #bt-retry 전부 정답 → eff 유지 & rn >= 1
    BT.ch = 0; BT.queue = [pick[1]]; BT.i = 0; BT.res = []; BT.only = null; drawBt();
    btCheck(); // 0/N 오답
    const rFirst = Object.assign({}, S.bt[artId(pick[1])]);
    document.getElementById("bt-next").click();
    document.getElementById("bt-retry").click();
    document.querySelectorAll("#bt-art .bt-in").forEach((inp) => { inp.value = inp.dataset.ans; });
    btCheck();
    const rRetry = S.bt[artId(pick[1])];
    res.retry = { firstEff: rFirst.eff, retryEff: rRetry.eff, rn: rRetry.rn, nSame: rRetry.n === rFirst.n, mast: btMastered(rRetry) };

    // 3) 당일 반복 무힌트 만점(점진 상승) → 20시간 전 타임스탬프 후 다시 만점(100%·숙달)
    const id2 = artId(pick[2]);
    BT.ch = 0; BT.only = null; BT.queue = [pick[2]]; BT.i = 0; BT.res = []; drawBt();
    btCheck(); // 0점
    BT.i = 0; BT.res = []; drawBt();
    document.querySelectorAll("#bt-art .bt-in").forEach((inp) => { inp.value = inp.dataset.ans; });
    btCheck();
    const rSame = Object.assign({}, S.bt[id2]);
    S.bt[id2].t = Date.now() - 25 * 3600e3;
    S.bt[id2].eff = 0.86; S.bt[id2].last = 0.86;
    BT.i = 0; BT.res = []; drawBt();
    document.querySelectorAll("#bt-art .bt-in").forEach((inp) => { inp.value = inp.dataset.ans; });
    btCheck();
    const rNext = S.bt[id2];
    res.repeat = { sameEff: rSame.eff, nextEff: rNext.eff, nextMast: btMastered(rNext) };

    // 4) 레거시 다회 반복 기록(last=1.0, ok/tot=0.4, eff 없음) + 차수 카드 2단 막대 확인
    S.bt = {};
    const legArts = D.articles.filter((a) => a.type === "a" && a.law === "정관" && !btExcluded(a) && blankCount(a, 3) > 0);
    legArts.forEach((a) => { S.bt[artId(a)] = { n: 4, ok: 12, tot: 30, last: 1.0, t: Date.now() }; });
    res.legacyScore = btScore(S.bt[artId(legArts[0])]);
    BT.sess = false; BT.done = false; BT.only = null; showTab("bt"); drawBtHome();
    const u1 = document.querySelector('.bt-u[data-btu="1"]');
    const seenEl = u1 && u1.querySelector(".bt-bar-seen");
    const effEl = u1 && u1.querySelector(".bt-bar-eff");
    res.bar = u1 ? { seenW: parseFloat(seenEl.style.width), effW: parseFloat(effEl.style.width), txt: u1.querySelector(".bt-u-pct").textContent } : null;
  } finally {
    if (prevBt === undefined) delete S.bt; else S.bt = prevBt;
    BT.sess = false; BT.done = false; BT.only = null; BT.ch = 0;
  }
  return res;
});
ok("초성 전부 맞혀도 실전 50%·숙달 false", btEffTest.hintAll.eff === 0.5 && btEffTest.hintAll.mast === false && btEffTest.hintAll.h === 1 && /초성/.test(btEffTest.hintAll.msg), JSON.stringify(btEffTest.hintAll));
ok("틀린 칸 재도전은 실전 점수 유지·rn 증가", btEffTest.retry.retryEff === btEffTest.retry.firstEff && btEffTest.retry.retryEff < 1 && btEffTest.retry.rn === 1 && btEffTest.retry.nSame && !btEffTest.retry.mast, JSON.stringify(btEffTest.retry));
ok("당일 반복은 점진 상승, 다음 날 만점은 100%·숙달", btEffTest.repeat.sameEff < 1 && btEffTest.repeat.nextEff === 1 && btEffTest.repeat.nextMast === true, JSON.stringify(btEffTest.repeat));
ok("레거시 다회 반복 기록은 100%로 부풀리지 않음", btEffTest.legacyScore < 0.75, String(btEffTest.legacyScore));
ok("차수 카드 2단 막대: 시도 비율 > 실전 % 분리", btEffTest.bar && btEffTest.bar.effW < btEffTest.bar.seenW && btEffTest.bar.effW < 100, JSON.stringify(btEffTest.bar));

for (const [w, h, nm] of [[820, 1180, "port"], [390, 844, "phone"]]) {
  await page.setViewport({ width: w, height: h }); await ev(() => showTab("bt")); await sleep(300);
  await page.screenshot({ path: `ux8-${nm}-bt.png` });
  ok(`${nm}: 가로 스크롤 없음`, await ev(() => document.documentElement.scrollWidth <= innerWidth));
}
ok("페이지 오류 없음", errors.length === 0, errors.join(" | "));
console.log(res.join("\n"));
await browser.close();
