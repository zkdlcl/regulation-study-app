import puppeteer from "puppeteer-core";

/* 뻥뚫 쉬움·보통 빈칸 보충(bt-fill.js): 고른 빈칸 수만큼 채움, 매번 바꾸기/고정, 핵심어 없는 조문도 출제, '약한 것 먼저' 동점 섞기, 세션 안 같은 칸 */
const URL = process.env.TEST_URL || "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(e.message));
await page.setViewport({ width: 390, height: 844 });
await page.goto(URL, { waitUntil: "load" });
await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: "load" });
await new Promise((r) => setTimeout(r, 800));
const r = await page.evaluate(async () => {
  for (const l of ["운영규정", "국제인도법", "재무규정", "인사관리시행규칙", "여비규정"]) if (!lawReady(l)) await loadLaw(l);
  const as = D.articles.filter((a) => a.type === "a" && a.law === "운영규정").slice(10, 16);
  const run = (lv, max, shuf) => { Object.assign(BT, { law: "운영규정", topic: "0", lv, max, shuf }); BT.salts = {}; BT.keeps = {}; BT.only = null; return as.map((a) => [...btBuild(a).querySelectorAll("[data-ans]")].map((x) => x.dataset.ans)); };
  const marked = (lv) => as.map((a) => BTFILL.marked(a, lv));
  const m20 = run(2, 20, 1), m20b = run(2, 20, 1), f1 = run(2, 20, 0), f2 = run(2, 20, 0), e20 = run(1, 20, 1), all = run(1, 0, 1), m5 = run(2, 5, 1);
  /* 핵심어(b1)는 보충해도 모두 들어 있다 */
  const keyIn = as.every((a, k) => { const d = document.createElement("div"); d.innerHTML = a.html; return [...d.querySelectorAll(".b.b1")].every((b) => m20[k].includes(b.textContent)); });
  Object.assign(BT, { lv: 2, max: 20, shuf: 1 }); BT.salts = {}; BT.keeps = {};
  const same = [...btBuild(as[2]).querySelectorAll("[data-ans]")].map((x) => x.dataset.ans).join() === [...btBuild(as[2]).querySelectorAll("[data-ans]")].map((x) => x.dataset.ans).join();
  Object.assign(BT, { law: "국제인도법", topic: "0", lv: 1, max: 20 }); const ih1 = btCands().length;
  Object.assign(BT, { lv: 1, max: 0 }); const ih0 = btCands().length;
  Object.assign(BT, { law: "조직법", topic: "0", lv: 2, max: 20, ord: "weak", cnt: 10 }); if (!lawReady("조직법")) await loadLaw("조직법");
  const weak = [0, 1, 2, 3].map(() => btPick().map((a) => a.no).join());
  const easyNoise = e20.flat().filter((w) => !/\d/.test(w) && !/(장관|회장|총장|기관장|위원장|위원회|총회|이사회|이사|감사|원장|본부장|본부|지사|사무처|의장|국장|부장|팀장|대표|국가|정부|체약국|당사국|당사자|국제적십자위원회|적십자사|적신월사|연맹|재판소|안전보장이사회|유엔|ICRC|IFRC)$/.test(w));
  const noiseWords = new Set(["사항", "내용", "사실", "규정", "다만"]);
  const m20Noise = m20.flat().filter((w) => noiseWords.has(w));
  const org5 = D.articles.find((a) => a.type === "a" && a.law === "조직법" && a.no === "5");
  const czBlanks = (lv) => { const r = document.createElement("div"); r.innerHTML = org5.html; clozeIn(r, lv); return [...r.querySelectorAll(".b")].map((b) => b.textContent); };
  const cz2 = czBlanks(2), cz3 = czBlanks(3);
  Object.assign(BT, { law: "조직법", topic: "0", lv: 2, max: 10, shuf: 1 }); BT.salts = {}; BT.keeps = {}; BT.only = null;
  const org5Bt = [...btBuild(org5).querySelectorAll("[data-ans]")].map((x) => x.dataset.ans);
  const org5Counts = org5Bt.reduce((m, w) => ((m[w] = (m[w] || 0) + 1), m), {});
  const art = (law, no) => D.articles.find((a) => a.type === "a" && a.law === law && a.no === no);
  const lnBlanks = (a, idx, lv) => { const d = document.createElement("div"); d.innerHTML = a.html; clozeIn(d, lv); const ln = d.querySelectorAll(".ln")[idx]; return ln ? [...ln.querySelectorAll(".b")].map((b) => b.textContent) : ["MISSING"]; };
  const btBlanks = (a, lv, idx = null) => {
    Object.assign(BT, { law: a.law, topic: "0", lv, max: 20, shuf: 1 }); BT.salts = {}; BT.keeps = {}; BT.only = null;
    const d = btBuild(a);
    const scope = idx === null ? d : d.querySelectorAll(".ln")[idx];
    return scope ? [...scope.querySelectorAll("[data-ans]")].map((x) => x.dataset.ans) : ["MISSING"];
  };
  const ch42 = art("정관", "42"), op18 = art("운영규정", "18"), fin10 = art("재무규정", "10"), per23 = art("인사관리시행규칙", "23");
  const ch42Cz = [2, 3].map((lv) => lnBlanks(ch42, 1, lv));
  const ch42Bt = [1, 2, 3].map((lv) => ({ ln2: btBlanks(ch42, lv, 1), all: btBlanks(ch42, lv) }));
  const op18Ln = lnBlanks(op18, 1, 3);
  const op18Bt = [1, 2, 3].map((lv) => btBlanks(op18, lv, 1));
  const fin10Idx = (() => { const d = document.createElement("div"); d.innerHTML = fin10.html; return [...d.querySelectorAll(".ln")].findIndex((el) => /본조개정/.test(el.textContent)); })();
  const fin10Cz = lnBlanks(fin10, fin10Idx, 3);
  const fin10Bt = [1, 2, 3].map((lv) => btBlanks(fin10, lv, fin10Idx));
  const per23Idx = (() => { const d = document.createElement("div"); d.innerHTML = per23.html; return [...d.querySelectorAll(".ln")].findIndex((el) => /본조개정/.test(el.textContent)); })();
  const per23Cz = lnBlanks(per23, per23Idx, 3);
  const per23Bt = [1, 2, 3].map((lv) => btBlanks(per23, lv, per23Idx));
  const ch47 = art("정관", "47");
  const ch47Cz = [2, 3].map((lv) => { const d = document.createElement("div"); d.innerHTML = ch47.html; clozeIn(d, lv); return [...d.querySelectorAll(".b")].map((b) => b.textContent); });
  const ch47Bt = [1, 2, 3].map((lv) => btBlanks(ch47, lv));
  const trv1 = art("여비규정", "1");
  const trv1Cz = [2, 3].map((lv) => { const d = document.createElement("div"); d.innerHTML = trv1.html; clozeIn(d, lv); return [...d.querySelectorAll(".b")].map((b) => b.textContent); });
  const trv1Bt = [1, 2, 3].map((lv) => btBlanks(trv1, lv));
  R.law = "정관"; R.topic = "0"; R.mode = "3"; showTab("read"); drawRead();
  const byeolHead = document.getElementById("byeol-정관-1");
  const byeolTw = byeolHead && byeolHead.nextElementSibling;
  const chByeolRead = byeolTw ? byeolTw.querySelectorAll(".b").length : -1;
  openPeek("b|정관:1"); PK.mode = "3"; await renderPeek();
  const chByeolPeek = document.querySelectorAll("#pk-body td .b").length;
  closePeek();
  await loadLaw("보수운영규정");
  const riskCheck = [2, 3].map((lv) => {
    const tmp = document.createElement("div");
    tmp.innerHTML = D.extra["보수운영규정"] || "";
    const td = [...tmp.querySelectorAll("td")].find((x) => x.textContent.includes("혈액수급과 관련, 부득이한 경우는 따로"));
    if (!td) return { lv, found: false, blanks: [] };
    const wrap = document.createElement("div");
    wrap.className = "tw";
    const tb = document.createElement("table");
    const tr0 = document.createElement("tr"); tr0.innerHTML = "<th>구분</th>";
    const tr1 = document.createElement("tr"); tr1.appendChild(td);
    tb.append(tr0, tr1); wrap.appendChild(tb);
    clozeIn(wrap, lv);
    const blanks = [...td.querySelectorAll(".b")].map((b) => b.textContent.trim());
    const bad = blanks.filter((w) => /^(?:의|을|를|은|는|이|가|에|로|도|만|과|와|당)$/.test(w) || /^(?:을|를|의|은|는|이|가|에|로)\s/.test(w));
    return { lv, found: true, blanks, bad, hasBase: blanks.includes("회장") && blanks.includes("승인") };
  });
  return { m20: m20.map((x) => x.length), keyIn, diff: m20.some((x, k) => x.join() !== m20b[k].join()), fixed: f1.every((x, k) => x.join() === f2[k].join()), e20: e20.map((x) => x.length), all: all.map((x) => x.length), mk1: marked(1), m5: m5.map((x) => x.length), same, ih1, ih0, weak, easyNoise: easyNoise.filter((w) => !as.some((a) => a.html.includes(`class="b b1">${w}<`))), refNo: m20.flat().some((w) => /^제\d+조/.test(w) && !as.some((a) => a.html.includes(`>${w}<`))), m20Noise, cz2, cz3, org5Bt, org5MaxDup: Math.max(0, ...Object.values(org5Counts)), ch42Cz, ch42Bt, op18Ln, op18Bt, fin10Cz, fin10Bt, per23Cz, per23Bt, ch47Cz, ch47Bt, trv1Cz, trv1Bt, chByeolRead, chByeolPeek, riskCheck };
});
ok("보통 20개: 핵심어+보충으로 조문마다 최대 20칸(낱말이 모자란 조문만 적게)", r.m20.filter((n) => n === 20).length >= 4 && r.m20.every((n) => n <= 20), JSON.stringify(r.m20));
ok("핵심어는 빠짐없이 가림", r.keyIn);
ok("매번 바꾸기: 세션마다 보충 칸이 달라짐", r.diff);
ok("고정: 늘 같은 칸", r.fixed);
ok("같은 세션 안 다시 그려도 같은 칸", r.same);
ok("5개: 정확히 5칸", r.m5.every((n) => n === 5), JSON.stringify(r.m5));
ok("쉬움 보충은 숫자·기관·직위 낱말만", r.easyNoise.length === 0 && r.e20.every((n, k) => n >= r.mk1[k]), JSON.stringify(r.easyNoise.slice(0, 5)));
ok("'전부'는 보충하지 않음(핵심어만)", r.all.every((n, k) => n === r.mk1[k]), JSON.stringify(r.all));
ok("조문 번호 참조는 보충하지 않음", !r.refNo);
ok("핵심어 없는 조문도 출제(국제인도법 쉬움)", r.ih1 > r.ih0, `${r.ih0}→${r.ih1}`);
ok("'약한 것 먼저' 안 푼 조문끼리 섞임", new Set(r.weak).size > 1, r.weak[0].slice(0, 30));
ok("운영규정 뻥뚫 보통에서 형식어(사항·내용·사실·규정·다만) 제외", r.m20Noise.length === 0, r.m20Noise.join(","));
ok("조직법 제5조 회독 가리기 ②·③: '사항'·'제9조' 미가림 + 핵심 명사 포함", ![...r.cz2, ...r.cz3].some((w) => w === "사항" || w === "제9조") && ["전국대의원총회", "중앙위원회", "운영위원회", "사무소", "소재지", "재산"].some((w) => r.cz3.includes(w)), JSON.stringify({ cz2: r.cz2, cz3: r.cz3 }));
ok("조직법 제5조 뻥뚫 보통(10칸): '사항' 제외 + 같은 낱말 3회 이상 도배 없음", !r.org5Bt.includes("사항") && r.org5MaxDup <= 2 && r.org5Bt.length === 10, JSON.stringify(r.org5Bt));
ok("정관 제42조 ②삭제<2002.12.2> 회독 가리기 ②·③ 및 뻥뚫 1~3단계 빈칸 제외", r.ch42Cz.every((x) => x.length === 0) && r.ch42Bt.every((x) => x.ln2.length === 0 && !x.all.includes("2")), JSON.stringify({ cz: r.ch42Cz, bt: r.ch42Bt }));
ok("운영규정 제18조 [본조개정 1994.1.7] (단서 삭제) 줄 빈칸 제외", r.op18Ln.length === 0 && r.op18Bt.every((x) => x.length === 0), JSON.stringify({ cz: r.op18Ln, bt: r.op18Bt }));
ok("재무규정 제10조 [본조개정 2018.1.1] 줄 빈칸 제외", r.fin10Cz.length === 0 && r.fin10Bt.every((x) => x.length === 0), JSON.stringify({ cz: r.fin10Cz, bt: r.fin10Bt }));
ok("인사관리시행규칙 제23조③ [본조개정 2019.1.1] 이력 토큰 빈칸 제외", ![...r.per23Cz, ...r.per23Bt.flat()].some((w) => w === "본조개정" || w === "2019" || w === "1"), JSON.stringify({ cz: r.per23Cz, bt: r.per23Bt }));
ok("정관 제47조 홈페이지 주소(www.redcross.or.kr) 회독 가리기·뻥뚫 빈칸 제외", ![...r.ch47Cz.flat(), ...r.ch47Bt.flat()].some((w) => /^(?:www|redcross|or|kr)$/i.test(w)), JSON.stringify({ cz: r.ch47Cz, bt: r.ch47Bt }));
ok("여비규정 제1조 따옴표 뒤 조사('이라') 회독 가리기·뻥뚫 빈칸 제외", ![...r.trv1Cz.flat(), ...r.trv1Bt.flat()].includes("이라"), JSON.stringify({ cz: r.trv1Cz, bt: r.trv1Bt }));
ok("정관 [별표] 분사무소 설치 현황 회독·참조 패널 빈칸 제외", r.chByeolRead === 0 && r.chByeolPeek === 0, JSON.stringify({ read: r.chByeolRead, peek: r.chByeolPeek }));
ok("보수운영규정 위험수당지급표 td 가리기 ②·③: 단독 조사('의'·'을') 오탐 없음 + 회장·승인 유지", r.riskCheck.every((x) => x.found && x.hasBase && x.bad.length === 0), JSON.stringify(r.riskCheck));

const z = await page.evaluate(async () => {
  for (const l of LAW_LIST) if (!lawReady(l)) await loadLaw(l);
  const compDel = ["11", "14", "16", "19", "25", "28", "29", "30", "52"];
  const perDel = ["10", "18", "21", "27", "28의2", "35", "52", "53"];
  const delHits = [];
  for (const lv of [1, 2, 3]) {
    Object.assign(BT, { law: "보수운영규정", topic: "0", lv, max: 10, shuf: 0 });
    const cs1 = btCands().map((a) => a.no);
    for (const no of compDel) if (cs1.includes(no)) delHits.push(`보수운영규정:${no}@lv${lv}`);
    Object.assign(BT, { law: "인사관리시행규칙", topic: "0", lv, max: 10, shuf: 0 });
    const cs2 = btCands().map((a) => a.no);
    for (const no of perDel) if (cs2.includes(no)) delHits.push(`인사관리시행규칙:${no}@lv${lv}`);
    Object.assign(BT, { law: "유관법령", topic: "0", lv, max: 10, shuf: 0 });
    const cs3 = btCands().filter((a) => { const d = document.createElement("div"); d.innerHTML = a.html; return !d.textContent.trim(); });
    for (const a of cs3) delHits.push(`유관법령:${a.no}@lv${lv}`);
  }
  const shortTargets = [
    ["보수운영규정", "18"], ["보수운영규정", "32의2"],
    ["인사관리시행규칙", "36"], ["감사운영규정", "3"],
  ];
  const shortBad = [];
  for (const [law, no] of shortTargets) {
    Object.assign(BT, { law, topic: "0", lv: 3, max: 10, shuf: 0, md: "type" });
    const a = D.articles.find((x) => x.type === "a" && x.law === law && x.no === no);
    if (!a || !btCands().includes(a)) { shortBad.push(`${law}:${no}:not-cand`); continue; }
    BT.salts = {}; BT.keeps = {}; BT.only = null;
    if (btBuild(a).querySelectorAll("[data-ans]").length < 1) shortBad.push(`${law}:${no}:shuf0=0`);
    for (let t = 0; t < 10; t++) {
      Object.assign(BT, { law, topic: "0", lv: 3, max: 10, shuf: 1, md: "type" });
      BT.salts = {}; BT.keeps = {}; BT.only = null;
      if (btBuild(a).querySelectorAll("[data-ans]").length < 1) { shortBad.push(`${law}:${no}:shuf1#${t}=0`); break; }
    }
  }
  const lv3Zero = [], lvMonoBad = [];
  for (const l of LAW_LIST) {
    const cnt = {};
    for (const lv of [1, 2, 3]) {
      Object.assign(BT, { law: l, topic: "0", lv, max: 10, shuf: 0, md: "type" });
      const cs = btCands();
      cnt[lv] = cs.length;
      if (lv === 3) {
        for (const a of cs) {
          BT.salts = {}; BT.keeps = {}; BT.only = null;
          if (btBuild(a).querySelectorAll("[data-ans]").length < 1) lv3Zero.push(`${l}:${a.no}`);
        }
      }
    }
    if (!(cnt[1] <= cnt[2] && cnt[2] <= cnt[3])) lvMonoBad.push({ law: l, cnt });
  }
  const oldBt = S.bt ? JSON.parse(JSON.stringify(S.bt)) : undefined;
  S.bt = Object.assign({}, S.bt || {}, { "보수운영규정:30": { n: 1, ok: 0, tot: 0, last: 0, t: Date.now() } });
  Object.assign(BT, { law: "보수운영규정", topic: "0", lv: 3, max: 10, sess: false });
  showTab("bt"); drawBtHome();
  const weakBanner = document.getElementById("p-bt").textContent.includes("정답률 70% 미만 조문");
  let nowqHas30 = false;
  if (typeof NOWQ !== "undefined" && NOWQ && typeof NOWQ.plan === "function") {
    const btStep = NOWQ.plan().steps.find((s) => s.k === "bt");
    nowqHas30 = !!(btStep && btStep.list.some((a) => a.law === "보수운영규정" && a.no === "30"));
  }
  if (oldBt === undefined) delete S.bt; else S.bt = oldBt;
  return { delHits, shortBad, lv3Zero, lvMonoBad, weakBanner, nowqHas30 };
});
ok("삭제 조문·유관법령 빈 본문은 lv 1~3 출제 후보에서 제외", z.delHits.length === 0, z.delHits.slice(0, 5).join(","));
ok("짧은 현행 조문 4종은 lv=3 후보 포함 및 shuf 0/1 모두 빈칸 ≥ 1", z.shortBad.length === 0, z.shortBad.join(","));
ok("전체 법령 lv=3 후보 전원 빈칸 ≥ 1 및 lv1 ≤ lv2 ≤ lv3 성립", z.lv3Zero.length === 0 && z.lvMonoBad.length === 0, JSON.stringify({ lv3Zero: z.lv3Zero.slice(0, 5), lvMonoBad: z.lvMonoBad }));
ok("tot=0 삭제 조문 기록은 NOWQ 및 뻥뚫 약한 조문 안내에서 제외", !z.weakBanner && !z.nowqHas30, JSON.stringify({ weakBanner: z.weakBanner, nowqHas30: z.nowqHas30 }));

const s2 = await page.evaluate(async () => {
  if (!lawReady("보수운영규정")) await loadLaw("보수운영규정");
  const a25 = D.articles.find((x) => x.type === "a" && x.law === "보수운영규정" && x.no === "25");
  const a1 = D.articles.find((x) => x.type === "a" && x.law === "보수운영규정" && x.no === "1");
  const a2 = D.articles.find((x) => x.type === "a" && x.law === "보수운영규정" && x.no === "2");
  // 1) drawBt() 안전망: 강제로 삭제 조문을 넣어도 자동 건너뛰고 다음 유효 조문 표시
  Object.assign(BT, { law: "보수운영규정", topic: "0", lv: 3, max: 10, shuf: 0, md: "type", queue: [a25, a1], i: 0, res: [], sess: true, done: false });
  BT.salts = {}; BT.keeps = {}; BT.only = null;
  showTab("bt"); drawBt();
  const guardNo = document.querySelector("#p-bt .art-h .no")?.textContent?.trim();
  const guardBlanks = document.querySelectorAll("#bt-art [data-ans]").length;

  // 2) SNAP.restore() 세션 복구 필터: 삭제 조문이 맨 앞인 저장 세션을 복원하면 걸러지고 유효 조문만 복원
  BT.sess = false; BT.done = false; BT.queue = [];
  const snapPayload = {
    t: Date.now(),
    bt: {
      ids: ["보수운영규정:25", "보수운영규정:1"],
      laws: ["보수운영규정"],
      i: 0, res: [], salts: {}, keeps: {}, only: null, checked: false,
      lv: 3, md: "type", shuf: 0, max: 10, inputs: [],
    },
  };
  localStorage.setItem("sess-snap", JSON.stringify(snapPayload));
  await SNAP.restore();
  const restIds = (BT.queue || []).map((a) => artId(a));
  const restIdx = BT.i;
  localStorage.removeItem("sess-snap");
  BT.sess = false;

  // 3) 회독 버튼 메뉴의 '뻥뚫 제외' 토글 → S.btSkip 설정 & btCands() 즉시 제외 → 다시 열어 해제
  R.law = "보수운영규정"; R.topic = "0"; R.mode = "0"; showTab("read"); drawRead();
  const rcBtn = document.querySelector('#r-body .art[id="a-보수운영규정:1"] .rc');
  const delRcBtn = document.querySelector('#r-body .art[id="a-보수운영규정:25"] .rc');
  let hasSkOnNormal = false, hasSkOnDel = true, btSkipOn = false, candAfterOn = true, btSkipOff = false, candAfterOff = false;
  if (rcBtn && typeof openRcMenu === "function") {
    openRcMenu(rcBtn);
    const btBtn = document.querySelector('#rc-menu [data-rcm="btskip"]');
    hasSkOnNormal = !!btBtn;
    if (btBtn) {
      btBtn.click();
      btSkipOn = !!(S.btSkip && S.btSkip["보수운영규정:1"]) && rcBtn.classList.contains("is-btskip");
      Object.assign(BT, { law: "보수운영규정", topic: "0", lv: 3, max: 10 });
      candAfterOn = btCands().some((a) => artId(a) === "보수운영규정:1");
      openRcMenu(rcBtn);
      document.querySelector('#rc-menu [data-rcm="btskip"]').click();
      btSkipOff = !(S.btSkip && S.btSkip["보수운영규정:1"]) && !rcBtn.classList.contains("is-btskip");
      candAfterOff = btCands().some((a) => artId(a) === "보수운영규정:1");
    }
  }
  if (delRcBtn && typeof openRcMenu === "function") {
    openRcMenu(delRcBtn);
    hasSkOnDel = !!document.querySelector('#rc-menu [data-rcm="btskip"]');
    closeRcMenu();
  }

  // 4) 회독 제외(S.rskip) 연동
  S.rskip = Object.assign({}, S.rskip || {}, { "보수운영규정:2": 1 });
  Object.assign(BT, { law: "보수운영규정", topic: "0", lv: 3, max: 10 });
  const rskipExcluded = !btCands().some((a) => artId(a) === "보수운영규정:2");
  delete S.rskip["보수운영규정:2"];

  // 5) 뻥뚫 진행 중 #bt-skip-art 클릭 → S.btSkip 저장·다음 조문 진행 → 홈 .bt-skip-card 및 해제
  Object.assign(BT, { law: "보수운영규정", topic: "0", lv: 3, max: 10, shuf: 0, md: "type", queue: [a1, a2], i: 0, res: [], sess: true, done: false });
  showTab("bt"); drawBt();
  const skipNowBtn = document.getElementById("bt-skip-art");
  if (skipNowBtn) skipNowBtn.click();
  const afterSkipNow = {
    marked: !!(S.btSkip && S.btSkip["보수운영규정:1"]),
    curNo: document.querySelector("#p-bt .art-h .no")?.textContent?.trim(),
    qLen: BT.queue.length,
  };
  BT.sess = false; drawBtHome();
  const hasSkipCard = !!document.querySelector("#p-bt .bt-skip-card");
  const unskipBtn = document.querySelector('#p-bt [data-btunskip="보수운영규정:1"]');
  if (unskipBtn) unskipBtn.click();
  const clearedAfterUnskip = !(S.btSkip && S.btSkip["보수운영규정:1"]);
  return { guardNo, guardBlanks, restIds, restIdx, hasSkOnNormal, hasSkOnDel, btSkipOn, candAfterOn, btSkipOff, candAfterOff, rskipExcluded, afterSkipNow, hasSkipCard, clearedAfterUnskip };
});
ok("drawBt() 안전망: 강제 삽입된 삭제 조문(25조) 건너뛰고 다음 유효 조문 표시", s2.guardNo === "제1조" && s2.guardBlanks >= 1, JSON.stringify({ guardNo: s2.guardNo, guardBlanks: s2.guardBlanks }));
ok("SNAP.restore() 세션 복구 시 삭제 조문 필터링 후 유효 조문만 복원", JSON.stringify(s2.restIds) === '["보수운영규정:1"]' && s2.restIdx === 0, JSON.stringify({ restIds: s2.restIds, restIdx: s2.restIdx }));
ok("회독 .bt-sk 버튼: 일반 조문에만 표시되고 삭제 조문엔 미표시 + 클릭 토글로 btCands 연동", s2.hasSkOnNormal && !s2.hasSkOnDel && s2.btSkipOn && !s2.candAfterOn && s2.btSkipOff && s2.candAfterOff, JSON.stringify(s2));
ok("회독 제외(S.rskip) 조문도 btCands()에서 자동 제외", s2.rskipExcluded);
ok("뻥뚫 #bt-skip-art 클릭으로 제외·다음 조문 진행, 홈 .bt-skip-card에서 해제 가능", s2.afterSkipNow.marked && s2.afterSkipNow.curNo === "제2조" && s2.afterSkipNow.qLen === 1 && s2.hasSkipCard && s2.clearedAfterUnskip, JSON.stringify(s2.afterSkipNow));
ok("페이지 오류 없음", errors.length === 0, errors.join(" / "));
console.log(res.join("\n"));
await browser.close();
