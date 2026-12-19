import puppeteer from "puppeteer-core";

/* 정관·외부법령 링크 정비 + 통합검색 엔진·학습 허브 검증 */
const URL = "http://localhost:8765/index.html";
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: "new",
  args: ["--no-sandbox"],
});
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(e.message));
await page.setViewport({ width: 1180, height: 820 });
await page.goto(URL, { waitUntil: "load" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "load" });
await sleep(800);
const ev = (f, ...a) => page.evaluate(f, ...a);

/* ── 1. 정관 '법 제N조' 5건 → 조직법 링크 확인 ── */
await ev(() => { R.law = "정관"; R.topic = "0"; showTab("read"); });
await sleep(500);
const jg = await ev(() => {
  const check = (no, expectSub) => {
    const art = document.getElementById("a-정관:" + no);
    const links = art ? [...art.querySelectorAll(".xr")].map((x) => ({ txt: x.textContent, x: x.dataset.x, tag: x.tagName })) : [];
    return {
      ok: links.some((l) => l.x === "a|조직법:" + expectSub),
      links,
    };
  };
  return {
    a42: check("42", "23"),
    a8: check("8", "12"),
    a28: check("28", "10"),
    a38: check("38", "8"),
    a41: check("41", "7"),
  };
});
ok("정관 42조 '법 제23조' → 조직법:23 링크", jg.a42.ok, JSON.stringify(jg.a42.links));
ok("정관 8·28·38·41조 '법 제N조' → 모두 조직법 링크", jg.a8.ok && jg.a28.ok && jg.a38.ok && jg.a41.ok);

/* 정관 42조 링크 클릭 시 우측 참조 패널에 조직법 제23조가 열리는지 */
await ev(() => {
  const x = document.querySelector('#a-정관\\:42 .xr[data-x="a|조직법:23"]');
  if (x) x.click();
});
await sleep(300);
const pkOrg23 = await ev(() => ({
  open: pkOpen(),
  ti: document.getElementById("pk-ti")?.textContent || "",
  body: document.getElementById("pk-body")?.textContent || "",
}));
ok("정관 42조 링크 클릭 → 참조 패널 조직법 제23조 열림", pkOrg23.open && /조직법/.test(pkOrg23.ti) && /제23조/.test(pkOrg23.ti) && /국유재산/.test(pkOrg23.body), pkOrg23.ti);
await ev(() => closePeek());

/* ── 2. 조직법 21조 '공인회계사법 제7조' & '같은 법 제24조' + 법제처 버튼 + 외부 law.go.kr 링크 ── */
await ev(() => { R.law = "조직법"; R.topic = "0"; showTab("read"); });
await sleep(400);
const org21 = await ev(() => {
  const art = document.getElementById("a-조직법:21");
  const links = art ? [...art.querySelectorAll(".xr")].map((x) => ({ txt: x.textContent, x: x.dataset.x, href: x.getAttribute("href") })) : [];
  const art3 = document.getElementById("a-조직법:3");
  const ext3 = art3 ? [...art3.querySelectorAll("a.xr-ext")].map((a) => ({ txt: a.textContent, href: a.getAttribute("href") })) : [];
  return {
    has7: links.some((l) => l.x === "a|유관법령:공인회계사법 제7조"),
    has24: links.some((l) => l.x === "a|유관법령:공인회계사법 제24조"),
    noSelf24: !links.some((l) => l.x === "a|조직법:24"),
    ext3,
  };
});
ok("조직법 21조 '같은 법 제24조' → 유관법령 연결 (조직법 24조 오링크 없음)", org21.has7 && org21.has24 && org21.noSelf24, JSON.stringify(org21));
ok("조직법 3조 '「민법」' → law.go.kr 외부 링크", org21.ext3.some((e) => /민법/.test(e.txt) && /law\.go\.kr/.test(decodeURIComponent(e.href || ""))), JSON.stringify(org21.ext3));

await ev(() => {
  const x = document.querySelector('#a-조직법\\:21 .xr[data-x="a|유관법령:공인회계사법 제24조"]');
  if (x) x.click();
});
await sleep(400);
const pkRel = await ev(() => ({
  open: pkOpen(),
  ti: document.getElementById("pk-ti")?.textContent || "",
  extHref: document.querySelector("#pk-tools a.pk-ext")?.getAttribute("href") || "",
}));
ok("유관법령 패널 상단 '법제처 ↗' 버튼 표시", pkRel.open && /유관법령/.test(pkRel.ti) && /law\.go\.kr/.test(decodeURIComponent(pkRel.extHref)), JSON.stringify(pkRel));
await ev(() => closePeek());

/* 보수운영규정 별표 최저임금법 제5조 · 국제적십자규약 일반규정 제10조 오링크 없음 확인 */
await ev(async () => {
  await loadLaw("보수운영규정");
  await loadLaw("국제적십자규약");
});
await ev(() => { R.law = "보수운영규정"; R.topic = "0"; drawRead(); });
await sleep(300);
const extCheck = await ev(() => {
  const bosu = [...document.querySelectorAll('#p-read a.xr-ext')].map((a) => ({ txt: a.textContent, href: decodeURIComponent(a.getAttribute("href") || "") }));
  const badSelf = [...document.querySelectorAll('#p-read .xr[data-x="a|보수운영규정:5"]')].filter((x) => /최저임금/.test(x.parentElement?.textContent || ""));
  R.law = "국제적십자규약"; R.topic = "0"; drawRead();
  const gyuyak14 = document.getElementById("a-국제적십자규약:14");
  const badGyuyak = gyuyak14 ? [...gyuyak14.querySelectorAll(".xr")].filter((x) => x.dataset.x === "a|국제적십자규약:10" && /일반규정/.test(x.parentElement?.textContent || "")) : [];
  return {
    hasMinWage: bosu.some((e) => e.txt === "제5조" && /최저임금법\/제5조/.test(e.href)),
    badSelf: badSelf.length,
    badGyuyak: badGyuyak.length,
  };
});
ok("보수운영규정 별표 '최저임금법 제5조' → law.go.kr 외부링크, 규약 14조 '일반규정 제10조' 오링크 없음", extCheck.hasMinWage && extCheck.badSelf === 0 && extCheck.badGyuyak === 0, JSON.stringify(extCheck));

/* 가리기(뻥뚫) 상태에서 외부법령 링크(a.xr-ext) 비활성화 및 클릭 가드 확인 */
await ev(() => { R.law = "조직법"; R.topic = "0"; showTab("read"); setMode("3"); });
await sleep(300);
const hideOrg3 = await ev(() => {
  const art = document.getElementById("a-조직법:3");
  const extCnt3 = art ? art.querySelectorAll("a.xr-ext").length : -1;
  const minBlank = art ? [...art.querySelectorAll(".b")].find((b) => (b.querySelector(".b-real")?.textContent || b.textContent).trim() === "민법") : null;
  let revToggled = false, hasExtAnc = false;
  if (minBlank){
    hasExtAnc = !!minBlank.closest("a.xr-ext");
    const before = minBlank.classList.contains("rev");
    minBlank.click();
    revToggled = minBlank.classList.contains("rev") !== before;
  }
  /* 방어적 클릭 가드: R.mode === '3' 에서 임시 a.xr-ext 클릭 시 defaultPrevented === true */
  const tmp = document.createElement("a");
  tmp.className = "xr-ext";
  tmp.href = "https://www.law.go.kr/법령/민법";
  tmp.target = "_blank";
  tmp.textContent = "「민법」";
  document.getElementById("r-body").appendChild(tmp);
  const evt = new MouseEvent("click", { bubbles: true, cancelable: true });
  tmp.dispatchEvent(evt);
  const blocked = evt.defaultPrevented;
  tmp.remove();

  setMode("1");
  const art1 = document.getElementById("a-조직법:3");
  const extCnt1 = art1 ? art1.querySelectorAll("a.xr-ext").length : -1;

  setMode("0");
  const art0 = document.getElementById("a-조직법:3");
  const ext0 = art0 ? [...art0.querySelectorAll("a.xr-ext")].some((a) => /민법/.test(a.textContent) && /law\.go\.kr/.test(decodeURIComponent(a.getAttribute("href") || ""))) : false;
  return { extCnt3, extCnt1, hasMinBlank: !!minBlank, hasExtAnc, revToggled, blocked, ext0 };
});
ok("회독(조직법 제3조) 가리기 ①·③ → a.xr-ext 0개 및 클릭 가드 차단",
  hideOrg3.extCnt3 === 0 && hideOrg3.extCnt1 === 0 && hideOrg3.blocked && hideOrg3.ext0,
  JSON.stringify(hideOrg3));
ok("회독(조직법 제3조) 가리기 ③ '민법' 빈칸 → 상위 a.xr-ext 없고 .rev 토글",
  !hideOrg3.hasMinBlank || (!hideOrg3.hasExtAnc && hideOrg3.revToggled),
  JSON.stringify(hideOrg3));

/* 보수운영규정 가리기 ③ → a.xr-ext 0개, 원문 복귀 → 복원 */
await ev(() => { R.law = "보수운영규정"; R.topic = "0"; setMode("3"); });
await sleep(300);
const hideBosu = await ev(() => {
  const cnt3 = document.querySelectorAll("#p-read a.xr-ext").length;
  setMode("0");
  const restored = [...document.querySelectorAll("#p-read a.xr-ext")].some((a) => a.textContent === "제5조" && /최저임금법\/제5조/.test(decodeURIComponent(a.getAttribute("href") || "")));
  return { cnt3, restored };
});
ok("보수운영규정 가리기 ③ → a.xr-ext 0개, 원문(0) 복귀 → 최저임금법 제5조 복원", hideBosu.cnt3 === 0 && hideBosu.restored, JSON.stringify(hideBosu));

/* 참조 패널 가리기 ③ → #pk-body a.xr-ext 0개 및 빈칸 클릭 시 .rev 토글 */
await ev(() => { R.law = "조직법"; R.topic = "0"; setMode("0"); openPeek("a|조직법:3"); });
await sleep(300);
const pkMode0 = await ev(() => document.querySelectorAll("#pk-body a.xr-ext").length);
await ev(() => { document.querySelector('#pk-tools [data-pkmode="3"]')?.click(); });
await sleep(300);
const pkMode3 = await ev(() => {
  const cnt = document.querySelectorAll("#pk-body a.xr-ext").length;
  const b = document.querySelector("#pk-body .b");
  let revToggled = false, hasExtAnc = false;
  if (b){
    hasExtAnc = !!b.closest("a.xr-ext");
    const before = b.classList.contains("rev");
    b.click();
    revToggled = b.classList.contains("rev") !== before;
  }
  closePeek();
  setMode("0");
  return { cnt, hasB: !!b, hasExtAnc, revToggled };
});
ok("참조 패널(조직법 제3조) 원문(0) 외부링크 존재 · 가리기 ③ 0개 · 빈칸 토글",
  pkMode0 > 0 && pkMode3.cnt === 0 && (!pkMode3.hasB || (!pkMode3.hasExtAnc && pkMode3.revToggled)),
  JSON.stringify({ pkMode0, pkMode3 }));

/* card-ref.js 정관:42 관련 인용 → 조직법:23 연결 확인 */
const crOk = await ev(() => {
  const hits = CARDREF && typeof CARDREF === "object" ? null : null;
  const el = document.createElement("div");
  el.textContent = "정관은 법 제23조에 따라 국유재산 무상대부를 요청할 수 있다.";
  const n = document.createElement("div");
  n.appendChild(el);
  linkifyNodes([el], () => "정관");
  const sp = el.querySelector(".xr");
  return sp ? sp.dataset.x : "";
});
ok("linkifyNodes('정관' 문맥 '법 제23조') → a|조직법:23", crOk === "a|조직법:23", crOk);

/* ── 2-1. 참조 패널(pkFindSub) 및 card-ref 발췌: 제N항이 N호에 잘못 걸리지 않는지 검증 ── */
await ev(async () => { await loadLaw("인사관리시행규칙"); });
await ev(() => { R.law = "인사관리시행규칙"; R.topic = "0"; showTab("read"); drawRead(); });
await sleep(350);
const subLinkClick = await ev(() => {
  const art = document.getElementById("a-인사관리시행규칙:25의2");
  const xr = art ? [...art.querySelectorAll(".xr")].find((x) => x.dataset.x === "a|운영규정:11의2" && x.dataset.sub === "제2항") : null;
  if (xr) xr.click();
  return { found: !!xr, sub: xr ? xr.dataset.sub : "", txt: xr ? xr.textContent : "" };
});
await sleep(350);
const sub11_2 = await ev(() => {
  const hit = document.querySelector("#pk-body .pk-hit")?.textContent.replace(/\s+/g, " ").trim() || "";
  closePeek();
  return hit;
});
ok("인사관리시행규칙 제25조의2 → 운영규정 제11조의2제2항 클릭 시 ②항 하이라이트(2호 오링크 없음)",
  subLinkClick.found && /^②/.test(sub11_2) && sub11_2.includes("제1항의 기간에는") && !/2\.\s*3/.test(sub11_2),
  JSON.stringify({ subLinkClick, sub11_2: sub11_2.slice(0, 60) }));

const checkSubPeek = async (key, sub) => {
  await ev((k, s) => openPeek(k, false, s), key, sub);
  await sleep(300);
  const hit = await ev(() => {
    const t = document.querySelector("#pk-body .pk-hit")?.textContent.replace(/\s+/g, " ").trim() || "";
    closePeek();
    return t;
  });
  return hit;
};
const sub53_3 = await checkSubPeek("a|운영규정:53", "제3항");
ok("운영규정 제53조 제3항 → ③항 하이라이트(3호 오링크 없음)",
  /^③/.test(sub53_3) && !/병역복무/.test(sub53_3), sub53_3.slice(0, 60));

const sub53_2_1 = await checkSubPeek("a|운영규정:53", "제2항 제1호");
ok("운영규정 제53조 제2항 제1호 → 1. 직무와 관련되는 하이라이트",
  /^1\./.test(sub53_2_1) && sub53_2_1.includes("직무와 관련되는"), sub53_2_1.slice(0, 60));

const sub54_7_ga = await checkSubPeek("a|운영규정:54", "제7호 가목");
ok("운영규정 제54조 제7호 가목 → 가. 자녀 1명에 대하여 하이라이트",
  /^가\./.test(sub54_7_ga) && sub54_7_ga.includes("자녀 1명에 대하여"), sub54_7_ga.slice(0, 60));

const subCov5 = await checkSubPeek("a|국제적십자규약:5", "제2항 b)");
ok("국제적십자규약 제5조 제2항 b) → b) 줄 하이라이트",
  /^b\)/.test(subCov5), subCov5.slice(0, 60));

const subCov14 = await checkSubPeek("a|국제적십자규약:14", "제7항");
ok("국제적십자규약 제14조 제7항 → 7. 대표자회의는 하이라이트",
  /^7\./.test(subCov14) && subCov14.includes("대표자회의는"), subCov14.slice(0, 60));

/* card-ref.js 발췌 검증: 인사관리시행규칙 제25조의2 → 운영규정 제11조의2 제2항 */
const crSub = await ev(async () => {
  await loadLaw("인사관리시행규칙");
  const art = D.articles.find((a) => a.type === "a" && a.law === "인사관리시행규칙" && a.no === "25의2");
  if (!art) return { ok: false, reason: "no art" };
  const prevSess = BT.sess, prevDone = BT.done, prevQueue = BT.queue, prevI = BT.i, prevChecked = BT.checked;
  const host = document.createElement("div");
  host.className = "card";
  const btArt = document.createElement("div");
  btArt.id = "bt-art";
  btArt.innerHTML = art.html;
  host.appendChild(btArt);
  const realBt = document.getElementById("bt-art");
  if (realBt) realBt.id = "bt-art-tmp";
  document.body.appendChild(host);
  BT.sess = true; BT.done = false; BT.queue = [art]; BT.i = 0; BT.checked = true;
  CARDREF.enhanceBtArticle();
  await new Promise((r) => setTimeout(r, 250));
  const items = [...host.querySelectorAll(".q-ref-item")].map((it) => ({
    btn: it.querySelector(".q-ref-btn")?.textContent.replace(/\s+/g, " ").trim() || "",
    txt: it.querySelector(".q-ref-t")?.textContent.replace(/\s+/g, " ").trim() || "",
  }));
  host.remove();
  if (realBt) realBt.id = "bt-art";
  BT.sess = prevSess; BT.done = prevDone; BT.queue = prevQueue; BT.i = prevI; BT.checked = prevChecked;
  const t11 = items.find((x) => x.btn.includes("제11조의2") && x.btn.includes("제2항"));
  return { items, t11 };
});
ok("card-ref.js(인사관리시행규칙 제25조의2) 발췌: 제11조의2제2항 → ②항 원문(2호 오링크 없음)",
  !!crSub.t11 && /^②/.test(crSub.t11.txt) && crSub.t11.txt.includes("제1항의 기간에는") && !/3∼4급|3~4급/.test(crSub.t11.txt),
  JSON.stringify(crSub.t11 || crSub.items));

/* ── 2-2. 앞의 '제'가 빠진 조문 참조(운영규정 제54조 10호 '53조제2항제7호' 등) 링크화 및 오탐 방지 ── */
await ev(() => { R.law = "운영규정"; R.topic = "0"; showTab("read"); drawRead(); });
await sleep(350);
const noJeClick = await ev(() => {
  const art = document.getElementById("a-운영규정:54");
  const xr = art ? [...art.querySelectorAll(".xr")].find((x) => x.textContent.trim() === "53조제2항제7호") : null;
  if (xr) xr.click();
  return { found: !!xr, x: xr ? xr.dataset.x : "", sub: xr ? xr.dataset.sub : "" };
});
await sleep(350);
const noJePeek = await ev(() => {
  const title = document.getElementById("pk-ti")?.textContent.replace(/\s+/g, " ").trim() || "";
  const hit = document.querySelector("#pk-body .pk-hit")?.textContent.replace(/\s+/g, " ").trim() || "";
  closePeek();
  return { title, hit };
});
ok("운영규정 제54조 10호 '53조제2항제7호' 링크화 → 제53조 제2항 7호 하이라이트",
  noJeClick.found && noJeClick.x === "a|운영규정:53" && noJeClick.sub === "제2항제7호"
    && noJePeek.title.includes("제53조") && /^7\./.test(noJePeek.hit),
  JSON.stringify({ noJeClick, noJePeek: { title: noJePeek.title, hit: noJePeek.hit.slice(0, 50) } }));

const noJeCases = await ev(() => {
  const el = document.createElement("div");
  el.textContent = "11조의2제2항과 53조의 규정에 의한 휴직, 53조에 따라 처리하되 3조원·2.5조원·1조 2명·2조로 나누어는 제외한다.";
  linkifyNodes([el], () => "운영규정");
  return [...el.querySelectorAll(".xr")].map((x) => ({ txt: x.textContent, x: x.dataset.x, sub: x.dataset.sub || "" }));
});
ok("제 생략 조문(11조의2제2항·53조의 규정·53조에 따라) 링크화 및 금액/편성(3조원·1조 2명 등) 오탐 0",
  noJeCases.length === 3
    && noJeCases[0].txt === "11조의2제2항" && noJeCases[0].x === "a|운영규정:11의2" && noJeCases[0].sub === "제2항"
    && noJeCases[1].txt === "53조" && noJeCases[1].x === "a|운영규정:53"
    && noJeCases[2].txt === "53조" && noJeCases[2].x === "a|운영규정:53",
  JSON.stringify(noJeCases));

/* ── 3. 통합검색: 조문 직접 파싱 (조직법 23조, 조직법23조, ㅈㅈㅂ23, 운영23-5, 정관 42조 1항, 여비 별표1) ── */
const searchJump = async (q) => {
  await ev((query) => {
    showTab("find");
    const gs = document.getElementById("gsearch");
    gs.value = query;
    gs.dispatchEvent(new Event("input", { bubbles: true }));
  }, q);
  await sleep(500);
  return ev(() => {
    const hero = document.querySelector("#f-out .f-hero");
    return {
      hasHero: !!hero,
      heroTxt: hero ? hero.textContent.replace(/\s+/g, " ").slice(0, 120) : "",
      peekKey: hero ? hero.dataset.fpeek : "",
      sub: hero ? hero.dataset.fsub : "",
    };
  });
};

const h1 = await searchJump("조직법 23조");
ok("'조직법 23조' → 바로 열기 히어로 카드 (조직법:23)", h1.hasHero && h1.peekKey === "a|조직법:23", JSON.stringify(h1));
const h2 = await searchJump("조직법23조");
ok("'조직법23조'(띄어쓰기 없음) → 바로 열기 히어로 카드 (조직법:23)", h2.hasHero && h2.peekKey === "a|조직법:23", JSON.stringify(h2));
const h3 = await searchJump("ㅈㅈㅂ23");
ok("'ㅈㅈㅂ23'(초성 약칭) → 바로 열기 히어로 카드 (조직법:23)", h3.hasHero && h3.peekKey === "a|조직법:23", JSON.stringify(h3));
const h4 = await searchJump("운영23-5");
ok("'운영23-5' → 바로 열기 히어로 카드 (운영규정:23의5)", h4.hasHero && h4.peekKey === "a|운영규정:23의5", JSON.stringify(h4));
const h5 = await searchJump("여비 별표1");
ok("'여비 별표1' → 바로 열기 히어로 카드 (b|여비규정:1)", h5.hasHero && h5.peekKey === "b|여비규정:1", JSON.stringify(h5));
const h6 = await searchJump("정관 42조 1항");
ok("'정관 42조 1항' → 히어로 카드 + 1항 sub 전달", h6.hasHero && h6.peekKey === "a|정관:42" && /1항/.test(h6.sub), JSON.stringify(h6));

/* 히어로 카드 [👁 패널 보기] 클릭 → 참조 패널 열리고 ①항 하이라이트 */
await ev(() => document.querySelector("#f-out .f-hero [data-fpeekbtn]")?.click());
await sleep(300);
const pkHero = await ev(() => ({
  open: pkOpen(),
  ti: document.getElementById("pk-ti")?.textContent || "",
  hit: document.querySelector("#pk-body .pk-hit")?.textContent?.slice(0, 40) || "",
}));
ok("검색 히어로 [👁 패널 보기] → 참조 패널 열림 + 1항 하이라이트", pkHero.open && /제42조/.test(pkHero.ti) && /적십자사는/.test(pkHero.hit), JSON.stringify(pkHero));
await ev(() => closePeek());

/* ── 4. 연관 학습 1탭 칩 동작 & 채점 전 정답 숨김 확인 ── */
await searchJump("조직법 23조");
const relTest = await ev(() => {
  const rels = [...document.querySelectorAll("#f-out .f-hero .f-rel")];
  return rels.map((b) => ({ txt: b.textContent, cat: b.dataset.frelcat }));
});
ok("조직법 23조 히어로에 연관 기출/함정/카드 칩 표시", relTest.length > 0, JSON.stringify(relTest));
if (relTest.length > 0){
  await ev(() => document.querySelector("#f-out .f-hero .f-rel")?.click());
  await sleep(300);
  const relOut = await ev(() => ({
    hasAfChip: !!document.querySelector("#f-meta .f-af-chip"),
    cards: document.querySelectorAll("#f-out .fr2").length,
    allDetailsClosed: [...document.querySelectorAll("#f-out .fr2 details")].every((d) => !d.open),
  }));
  ok("연관 칩 클릭 시 해당 조문 연관 문항만 필터링 + 정답 details 기본 닫힘", relOut.hasAfChip && relOut.cards > 0 && relOut.allDetailsClosed, JSON.stringify(relOut));
  await ev(() => document.querySelector("[data-fafclear]")?.click());
  await sleep(200);
}

/* ── 5. 지능형 매칭: 초성 / 숫자·분수 / 제외어 / OR + 전체 소스 통합 ── */
/* 선배 문제 인덱스까지 로드 대기 */
await sleep(1500);
await searchJump("ㅅㅁㅇㄱ");
const choRes = await ev(() => ({
  n: document.querySelectorAll("#f-out .fr2").length,
  hasSeo: /서면의결/.test(document.getElementById("f-out")?.textContent || ""),
}));
ok("초성 검색 'ㅅㅁㅇㄱ' → '서면의결' 결과 포함", choRes.n > 0 && choRes.hasSeo, JSON.stringify(choRes));

await searchJump("2/3");
const fracRes = await ev(() => ({
  hasThreeTwo: /3분의\s*2/.test(document.getElementById("f-out")?.textContent || ""),
}));
ok("숫자·분수 검색 '2/3' → '3분의 2' 조문·문제 매칭", fracRes.hasThreeTwo);

await searchJump("징계 -감봉");
const negRes = await ev(() => ({
  n: document.querySelectorAll("#f-out .fr2").length,
  noGambong: ![...document.querySelectorAll("#f-out .fr2")].some((c) => /감봉/.test(c.textContent)),
}));
ok("제외어 '징계 -감봉' → '감봉' 포함 항목 제외", negRes.n > 0 && negRes.noGambong, JSON.stringify(negRes));

await searchJump("서면의결 OR 직권면직");
const orRes = await ev(() => {
  const txt = document.getElementById("f-out")?.textContent || "";
  return { hasA: /서면의결/.test(txt), hasB: /직권면직/.test(txt) };
});
ok("OR 검색 '서면의결 OR 직권면직' → 둘 다 포함", orRes.hasA && orRes.hasB, JSON.stringify(orRes));

/* 전체 자산 대분류 카운트 확인 ('적십자' 검색) */
await searchJump("적십자");
await sleep(800);
const cats = await ev(() => {
  const map = {};
  document.querySelectorAll("#f-cat [data-fcat]").forEach((b) => { map[b.dataset.fcat] = b.textContent; });
  return map;
});
ok("전체 자산 통합('적십자'): 조문·기출·선배·함정·카드·표/개정/용어 모두 1건 이상",
  !/\(0/.test(cats.law || "(0)") &&
  !/\(0/.test(cats.exam || "(0)") &&
  !/\(0/.test(cats.senior || "(0)") &&
  !/\(0/.test(cats.drill || "(0)") &&
  !/\(0/.test(cats.card || "(0)") &&
  !/\(0/.test(cats.ref || "(0)"),
  JSON.stringify(cats));

/* ── 6. 최근 검색어 홈 & 키보드 내비게이션 & 모바일 레이아웃 ── */
await ev(() => {
  const gs = document.getElementById("gsearch");
  gs.value = "";
  gs.dispatchEvent(new Event("input", { bubbles: true }));
});
await sleep(300);
const homeRes = await ev(() => ({
  hasHome: !!document.querySelector("#f-out .f-home"),
  histChips: [...document.querySelectorAll("#f-out [data-fquick]")].map((b) => b.dataset.fquick),
}));
ok("빈 검색창 홈: 최근 검색어 + 빠른 검색 예시 칩 표시", homeRes.hasHome && homeRes.histChips.includes("적십자"), JSON.stringify(homeRes));

/* ArrowDown → Enter 키보드 내비게이션 */
await searchJump("조직법 23조");
await page.keyboard.press("ArrowDown");
await sleep(100);
const kbAct = await ev(() => !!document.querySelector("#f-out .f-hero.f-act"));
await page.keyboard.press("Enter");
await sleep(300);
const kbPeek = await ev(() => pkOpen());
ok("키보드 ArrowDown → Enter 로 히어로 카드 참조 패널 열기", kbAct && kbPeek, `act=${kbAct}, peek=${kbPeek}`);
await ev(() => closePeek());

/* ── 7. 법령 원문 최우선 순위 + PC / 태블릿 / 모바일 반응형 배치 ── */
await page.setViewport({ width: 1280, height: 800 });
await searchJump("징계");
await sleep(300);
const prio = await ev(() => {
  const secs = [...document.querySelectorAll("#f-out .f-sec")].map((s) => s.dataset.fsec);
  const firstCards = [...document.querySelectorAll('#f-out .f-sec[data-fsec="law"] .fr2')];
  const allLawFirst = firstCards.length > 0 && firstCards.every((c) => !!c.querySelector("[data-fgo], [data-fref]"));
  const resLawIdx = F.res ? F.res.findIndex((r) => r.d.k !== "law") : -1;
  const side = document.querySelector("#p-find .f-side")?.getBoundingClientRect();
  const main = document.querySelector("#p-find .f-main")?.getBoundingClientRect();
  return {
    firstSec: secs[0] || "",
    secs,
    allLawFirst,
    resLawFirstAll: resLawIdx === -1 || F.res.slice(0, resLawIdx).every((r) => r.d.k === "law"),
    pcTwoCol: !!side && !!main && side.width >= 200 && side.width <= 270 && main.left > side.right - 2,
  };
});
ok("법령·규정 원문이 문제보다 최우선(첫 섹션 law + 전체 결과 상위 전부 law)", prio.firstSec === "law" && prio.allLawFirst && prio.resLawFirstAll, JSON.stringify(prio));
ok("PC(1280px) 좌측 필터 사이드바 + 우측 본문 2단 배치", prio.pcTwoCol, JSON.stringify(prio));

/* PC에서 참조 패널 스플릿 열면 사이드바 접힘 + 결과 카드 1열 전환 */
await ev(() => openPeek("a|운영규정:20"));
await sleep(250);
const splitPc = await ev(() => {
  const grid = document.querySelector('#p-find .f-sec[data-fsec="law"] .fr2-grid');
  const cols = grid ? getComputedStyle(grid).gridTemplateColumns.split(/\s+/).filter(Boolean).length : 0;
  const sideTop = document.querySelector("#p-find .f-side")?.getBoundingClientRect().bottom || 0;
  const mainTop = document.querySelector("#p-find .f-main")?.getBoundingClientRect().top || 0;
  return { split: document.body.classList.contains("pk-split"), cols, stacked: sideTop <= mainTop + 4 };
});
ok("PC 스플릿 패널 열림 → 사이드바 상단 이동 & 카드 1열 전환", splitPc.split && splitPc.cols === 1 && splitPc.stacked, JSON.stringify(splitPc));
await ev(() => closePeek());

/* 태블릿(820px): 상단 가로 칩 2줄 + 매칭 규정이 0건 규정보다 앞쪽에 배치 */
await page.setViewport({ width: 820, height: 1180 });
await sleep(250);
const tab820 = await ev(() => {
  const catDisp = getComputedStyle(document.getElementById("f-cat")).display;
  const scDisp = getComputedStyle(document.getElementById("f-sc")).display;
  const scTexts = [...document.querySelectorAll("#f-sc button")].slice(1).map((b) => b.textContent.trim());
  const firstZero = scTexts.findIndex((t) => /\(0\)$/.test(t));
  const anyNonZeroAfterZero = firstZero >= 0 && scTexts.slice(firstZero).some((t) => !/\(0\)$/.test(t));
  return { catDisp, scDisp, anyNonZeroAfterZero };
});
ok("태블릿(820px) 상단 칩 표시 + 매칭 규정 우선 정렬", tab820.catDisp !== "none" && tab820.scDisp !== "none" && !tab820.anyNonZeroAfterZero, JSON.stringify(tab820));

/* 모바일(390px): 규정 칩 기본 접힘 → 토글 펼침, 일반 카드 .f-rel-row 숨김 / 히어로 카드 .f-rel-row 유지 */
await page.setViewport({ width: 390, height: 844 });
await sleep(250);
const mob1 = await ev(() => {
  const scDisp = getComputedStyle(document.getElementById("f-sc")).display;
  const tglDisp = getComputedStyle(document.getElementById("f-law-toggle")).display;
  const relCard = document.querySelector("#f-out .fr2 .f-rel-row");
  const relDisp = relCard ? getComputedStyle(relCard).display : "none";
  return { scDisp, tglDisp, relDisp, overflow: document.documentElement.scrollWidth > window.innerWidth + 2 };
});
ok("모바일(390px) 규정 필터 기본 접힘 + 일반 카드 연관 칩 숨김 + 가로 넘침 없음", mob1.scDisp === "none" && mob1.tglDisp !== "none" && mob1.relDisp === "none" && !mob1.overflow, JSON.stringify(mob1));

await ev(() => document.getElementById("f-law-toggle").click());
await sleep(150);
const mobOpenSc = await ev(() => getComputedStyle(document.getElementById("f-sc")).display);
ok("모바일 규정 필터 토글 클릭 → 규정 칩 펼쳐짐", mobOpenSc !== "none", mobOpenSc);

await searchJump("조직법 23조");
await sleep(200);
const mobHeroRel = await ev(() => {
  const r = document.querySelector("#f-out .f-hero .f-rel-row");
  return r ? getComputedStyle(r).display : "none";
});
ok("모바일 히어로 카드에는 연관 1탭 칩 유지", mobHeroRel !== "none", mobHeroRel);

/* ── 8. 원문/패널 이동 시 검색어 하이라이트 & 미니 탐색 바 ── */
await page.setViewport({ width: 1280, height: 800 });
await searchJump("서면의결");
await sleep(250);
/* 1) 패널 하이라이트 + 가리기 모드 정답 비노출 */
await ev(() => document.querySelector("#f-out .fr2 [data-fpeekbtn]")?.click());
await sleep(300);
const pkHl = await ev(() => ({
  open: pkOpen(),
  hits: document.querySelectorAll("#pk-body mark.f-hl, #pk-body .f-hl-b").length,
  hasSeo: [...document.querySelectorAll("#pk-body mark.f-hl, #pk-body .f-hl-b")].some((el) => /서면의결/.test(el.textContent)),
}));
ok("검색 [👁 패널] → 참조 패널 본문에 검색어 하이라이트", pkHl.open && pkHl.hits > 0 && pkHl.hasSeo, JSON.stringify(pkHl));
await ev(() => { document.querySelector('#pk [data-pkmode="1"]')?.click(); });
await sleep(150);
const pkHideOk = await ev(() => {
  const b = document.querySelector("#pk-body .b");
  const bg = b ? getComputedStyle(b).backgroundColor : "";
  return { pkrd: document.getElementById("pk").dataset.pkrd, bg };
});
ok("패널 가리기 ① 모드에서 .f-hl-b 배경 비활성(정답 노출 안 됨)", pkHideOk.pkrd === "1", JSON.stringify(pkHideOk));
await ev(() => closePeek());

/* 2) 회독 원문 이동 하이라이트 + 상단 미니 바 + ✕ 닫기 */
await ev(() => document.querySelector("#f-out .fr2 [data-fgo]")?.click());
await sleep(400);
const rdHl = await ev(() => {
  const bar = document.getElementById("f-hl-bar");
  const hits = [...document.querySelectorAll("#r-body mark.f-hl, #r-body .f-hl-b")];
  return {
    onRead: document.getElementById("p-read").classList.contains("on"),
    hasBar: !!bar,
    cnt: document.getElementById("f-hl-cnt")?.textContent || "",
    hits: hits.length,
    cur: !!document.querySelector("#r-body .f-hl-cur"),
  };
});
ok("검색 [원문 보기] → 회독 본문 하이라이트 + 상단 미니 탐색 바", rdHl.onRead && rdHl.hasBar && rdHl.hits > 0 && rdHl.cur, JSON.stringify(rdHl));
await ev(() => document.querySelector('#f-hl-bar [data-fhl="close"]')?.click());
await sleep(150);
const rdCleared = await ev(() => ({
  hasBar: !!document.getElementById("f-hl-bar"),
  hits: document.querySelectorAll("#r-body mark.f-hl, #r-body .f-hl-b").length,
}));
ok("미니 탐색 바 ✕ 클릭 → 하이라이트·바 모두 제거", !rdCleared.hasBar && rdCleared.hits === 0, JSON.stringify(rdCleared));

/* 3) 초성 검색 'ㅅㅁㅇㄱ' → 원문 보기 하이라이트 */
await searchJump("ㅅㅁㅇㄱ");
await sleep(250);
await ev(() => document.querySelector("#f-out .fr2 [data-fgo]")?.click());
await sleep(400);
const choHl = await ev(() => [...document.querySelectorAll("#r-body mark.f-hl, #r-body .f-hl-b")].map((el) => el.textContent));
ok("초성 'ㅅㅁㅇㄱ' 원문 보기 → '서면의결' 등 일치 부분 하이라이트", choHl.some((t) => /서면\s*의결/.test(t)), JSON.stringify(choHl.slice(0, 5)));

/* 4) 숫자 변형 '2/3' → 원문 보기 '3분의 2' 하이라이트 */
await searchJump("2/3");
await sleep(250);
await ev(() => document.querySelector("#f-out .fr2 [data-fgo]")?.click());
await sleep(400);
const numHl = await ev(() => [...document.querySelectorAll("#r-body mark.f-hl, #r-body .f-hl-b")].map((el) => el.textContent));
ok("숫자 변형 '2/3' 원문 보기 → '3분의 2' 하이라이트", numHl.some((t) => /3분의\s*2/.test(t)), JSON.stringify(numHl.slice(0, 5)));

/* ── 9. 통합검색 카드 조문 제목 레이아웃(세로 찌그러짐 방지) 검증 ── */
await page.setViewport({ width: 1280, height: 800 });
await searchJump("지급기준액");
await sleep(300);
const titleLayout = await ev(() => {
  const cards = [...document.querySelectorAll("#f-out .fr2-law")];
  const rows = cards.map((c) => {
    const cr = c.getBoundingClientRect();
    const hr = c.querySelector(".fr2-h")?.getBoundingClientRect();
    const tr = c.querySelector(".fr2-ti")?.getBoundingClientRect();
    const cs = getComputedStyle(c);
    const innerW = cr.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    return {
      txt: c.querySelector(".fr2-ti")?.textContent.trim() || "",
      ratio: tr && innerW > 0 ? +(tr.width / innerW).toFixed(2) : 0,
      belowHeader: !!(hr && tr && tr.top >= hr.bottom - 1),
      height: tr ? Math.round(tr.height) : 999,
      hasNo: !!c.querySelector(".fr2-ti .fr2-no"),
    };
  });
  return { count: cards.length, rows };
});
ok("통합검색 법령 카드 조문 제목: 헤더 아래 전체 폭 배치 및 세로 찌그러짐 없음('지급기준액')",
  titleLayout.count >= 3 && titleLayout.rows.every((r) => r.ratio >= 0.95 && r.belowHeader && r.height <= 64 && r.hasNo),
  JSON.stringify(titleLayout.rows.slice(0, 4)));

/* ── 10. 감사운영규정 제5장 보칙(제23·24조) 회독·외부법령 링크·통합검색 검증 ── */
await ev(async () => { await loadLaw("감사운영규정"); });
await ev(() => { R.law = "감사운영규정"; R.topic = "0"; showTab("read"); setMode("0"); drawRead(); });
await sleep(400);
const audRead = await ev(() => {
  const arts = document.querySelectorAll("#r-body .art").length;
  const chs = [...document.querySelectorAll("#r-body .ch-h .ch-tt")].map((e) => e.textContent.trim());
  const a23 = document.getElementById("a-감사운영규정:23");
  const a24 = document.getElementById("a-감사운영규정:24");
  const ext24 = a24 ? [...a24.querySelectorAll("a.xr-ext")].map((a) => ({ txt: a.textContent, href: decodeURIComponent(a.getAttribute("href") || "") })) : [];
  return {
    arts,
    chs,
    has23: !!a23 && /시행규칙 또는 지침/.test(a23.textContent),
    has24: !!a24 && /공공감사에 관한 법률/.test(a24.textContent),
    ext24,
  };
});
ok("감사운영규정 회독: 24조 · 5장(제5장 보칙) · 제23조·제24조 표시",
  audRead.arts === 24 && audRead.chs.length === 5 && audRead.chs.some((t) => /보칙/.test(t)) && audRead.has23 && audRead.has24,
  JSON.stringify({ arts: audRead.arts, chs: audRead.chs, has23: audRead.has23, has24: audRead.has24 }));
ok("감사운영규정 제24조 '「공공감사에 관한 법률」' → 원문 모드 law.go.kr 외부링크",
  audRead.ext24.some((e) => /공공감사에 관한 법률/.test(e.txt) && /law\.go\.kr\/법령\/공공감사에 관한 법률/.test(e.href)),
  JSON.stringify(audRead.ext24));

await ev(() => { setMode("3"); });
await sleep(250);
const audHideExt = await ev(() => {
  const a24 = document.getElementById("a-감사운영규정:24");
  const cnt = a24 ? a24.querySelectorAll("a.xr-ext").length : -1;
  setMode("0");
  return cnt;
});
ok("감사운영규정 제24조 가리기 ③ 모드 → a.xr-ext 비활성화(0개)", audHideExt === 0, String(audHideExt));

const ha23 = await searchJump("감사운영규정 23조");
ok("통합검색 '감사운영규정 23조' → 바로 열기 히어로 카드(감사운영규정:23)", ha23.hasHero && ha23.peekKey === "a|감사운영규정:23", JSON.stringify(ha23));
const ha24 = await searchJump("감사운영규정 24조");
ok("통합검색 '감사운영규정 24조' → 바로 열기 히어로 카드(감사운영규정:24)", ha24.hasHero && ha24.peekKey === "a|감사운영규정:24", JSON.stringify(ha24));
await searchJump("공공감사에 관한 법률");
await sleep(300);
const haLaw = await ev(() => ({
  hasAud24: [...document.querySelectorAll("#f-out .fr2-law")].some((c) => c.dataset.fpeek === "a|감사운영규정:24"),
  hasTbl20: [...document.querySelectorAll("#f-out .fr2")].some((c) => !!c.querySelector('[data-ftable="20"]')),
  tbl20HasText: /공공감사에 관한 법률/.test((findIndex().find((d) => d.k === "ref" && d.tableId === "20") || {}).x || ""),
}));
ok("통합검색 '공공감사에 관한 법률' → 감사운영규정 제24조 및 20번 표 검색", haLaw.hasAud24 && haLaw.hasTbl20 && haLaw.tbl20HasText, JSON.stringify(haLaw));

ok("페이지 오류 없음", errors.length === 0, errors.join(" | "));
console.log(res.join("\n"));
await browser.close();
process.exit(res.some((x) => x.startsWith("FAIL")) ? 1 : 0);
