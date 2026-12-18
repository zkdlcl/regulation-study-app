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

/* 모바일 뷰포트 확인 */
await page.setViewport({ width: 390, height: 844 });
await sleep(200);
const mob = await ev(() => ({
  overflow: document.documentElement.scrollWidth > window.innerWidth + 2,
}));
ok("모바일(390px) 가로 넘침 없음", !mob.overflow, JSON.stringify(mob));

ok("페이지 오류 없음", errors.length === 0, errors.join(" | "));
console.log(res.join("\n"));
await browser.close();
process.exit(res.some((x) => x.startsWith("FAIL")) ? 1 : 0);
