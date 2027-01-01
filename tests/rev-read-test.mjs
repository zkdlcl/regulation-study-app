import puppeteer from "puppeteer-core";

/* 회독·참조 패널 2027 개정 출제예상 배지 + 2026~2027 개정 삭제 표시 / 2025년 이전 삭제 숨김 검증 */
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
await page.setViewport({ width: 1280, height: 860 });
await page.goto(URL, { waitUntil: "load" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "load" });
await sleep(700);
const ev = (f, ...a) => page.evaluate(f, ...a);

/* ── 1. 운영규정 제54조의2 (개정표시 OFF 기본 상태) ── */
await ev(() => { R.law = "운영규정"; R.topic = "0"; showTab("read"); });
await sleep(450);

const s54 = await ev(() => {
  const art = document.getElementById("a-운영규정:54의2");
  if (!art) return { found: false };
  const chip = art.querySelector(".art-h .rev27-chip");
  const lns = [...art.querySelectorAll(".ln")];
  const del3 = lns.find((el) => /3\.\s*삭제/.test(el.textContent));
  const badge = del3 ? del3.querySelector(".del-rev-badge.is-27") : null;
  return {
    found: true,
    hasArtRev: art.classList.contains("art-rev27"),
    chipText: chip ? chip.textContent.trim() : "",
    delVisible: !!del3 && getComputedStyle(del3).display !== "none" && del3.offsetParent !== null,
    delRecent: !!del3 && del3.classList.contains("del-recent"),
    badgeText: badge ? badge.textContent.trim() : "",
  };
});
ok("운영규정 54조의2 .art-rev27 + 27개정·출제예상 칩 표시", s54.found && s54.hasArtRev && /27개정·출제예상/.test(s54.chipText), JSON.stringify(s54));
ok("운영규정 54조의2 '3. 삭제' 기본 표시 + 2027.1.1 개정 삭제 배지", s54.delVisible && s54.delRecent && /2027\.1\.1\s*개정\s*삭제/.test(s54.badgeText), JSON.stringify(s54));

await ev(() => document.querySelector("#a-운영규정\\:54의2 .rev27-chip")?.click());
await sleep(150);
const box1 = await ev(() => {
  const box = document.querySelector("#a-운영규정\\:54의2 .rev27-box");
  const txt = box ? box.textContent : "";
  return {
    exists: !!box,
    visible: !!box && !box.hidden && getComputedStyle(box).display !== "none",
    hasBefore: /14일 이상 대체인력/.test(txt),
    hasAfter: /3\.\s*삭제/.test(txt),
    hasNote: /가족돌봄휴직/.test(txt),
  };
});
ok("54조의2 칩 클릭 → 비교 박스 펼침 (전/후/출제포인트)", box1.exists && box1.visible && box1.hasBefore && box1.hasAfter && box1.hasNote, JSON.stringify(box1));

await ev(() => document.querySelector("#a-운영규정\\:54의2 .rev27-box [data-rev27-close]")?.click());
await sleep(100);
const boxClosed = await ev(() => {
  const box = document.querySelector("#a-운영규정\\:54의2 .rev27-box");
  return !!box && box.hidden;
});
await ev(() => document.querySelector("#a-운영규정\\:54의2 .del-rev-badge.is-27")?.click());
await sleep(150);
const boxReopened = await ev(() => {
  const box = document.querySelector("#a-운영규정\\:54의2 .rev27-box");
  return !!box && !box.hidden;
});
ok("접기 후 3. 삭제 배지 클릭 → 비교 박스 다시 펼침", boxClosed && boxReopened, `closed=${boxClosed}, reopened=${boxReopened}`);

/* ── 2. 과거 삭제 항·호 기본 숨김 & 개정표시 ON 복원 ── */
const oldOp = await ev(() => {
  const a25 = document.getElementById("a-운영규정:25");
  const ln25 = a25 ? [...a25.querySelectorAll(".ln")].find((el) => /①\s*삭제/.test(el.textContent)) : null;
  const a45 = document.getElementById("a-운영규정:45");
  const ln45_1 = a45 ? [...a45.querySelectorAll(".ln")].find((el) => /\(1\)\s*삭제/.test(el.textContent)) : null;
  const ln45_ma = a45 ? [...a45.querySelectorAll(".ln")].find((el) => /마\.\s*삭제/.test(el.textContent)) : null;
  const a18 = document.getElementById("a-운영규정:18");
  const ln18 = a18 ? [...a18.querySelectorAll(".ln")].find((el) => /단서 삭제/.test(el.textContent)) : null;
  return {
    d25: ln25 ? getComputedStyle(ln25).display : "missing",
    d45_1: ln45_1 ? getComputedStyle(ln45_1).display : "missing",
    d45_ma: ln45_ma ? getComputedStyle(ln45_ma).display : "missing",
    d18: ln18 ? getComputedStyle(ln18).display : "missing",
  };
});
ok("운영규정 과거 삭제(25조①·45조(1)·마) 기본 숨김 + 18조 '(단서 삭제)' 정상 표시",
  oldOp.d25 === "none" && oldOp.d45_1 === "none" && oldOp.d45_ma === "none" && oldOp.d18 !== "none",
  JSON.stringify(oldOp));

await ev(() => { R.law = "정관"; R.topic = "0"; drawRead(); });
await sleep(350);
const oldJg = await ev(() => {
  const a42 = document.getElementById("a-정관:42");
  const ln = a42 ? [...a42.querySelectorAll(".ln")].find((el) => /②\s*삭제/.test(el.textContent)) : null;
  return ln ? getComputedStyle(ln).display : "missing";
});
ok("정관 42조 ②삭제<2002.12.2> 기본 숨김", oldJg === "none", oldJg);

await ev(() => setAmend(true));
await sleep(150);
const jgOn = await ev(() => {
  const a42 = document.getElementById("a-정관:42");
  const ln = a42 ? [...a42.querySelectorAll(".ln")].find((el) => /②\s*삭제/.test(el.textContent)) : null;
  return ln ? getComputedStyle(ln).display : "missing";
});
await ev(() => setAmend(false));
await sleep(150);
const jgOffAgain = await ev(() => {
  const a42 = document.getElementById("a-정관:42");
  const ln = a42 ? [...a42.querySelectorAll(".ln")].find((el) => /②\s*삭제/.test(el.textContent)) : null;
  return ln ? getComputedStyle(ln).display : "missing";
});
ok("개정표시 ON 시 과거 삭제 복원 · OFF 시 다시 숨김", jgOn !== "none" && jgOffAgain === "none", `on=${jgOn}, off=${jgOffAgain}`);

/* ── 3. 보수운영규정: 2026 삭제 유지 + 오래된 삭제 조문/항호 숨김 + 별표 27개정 배지 ── */
await ev(async () => {
  await loadLaw("보수운영규정");
  R.law = "보수운영규정"; R.topic = "0"; drawRead();
});
await sleep(400);
const bosu = await ev(() => {
  const a27 = document.getElementById("a-보수운영규정:27");
  const lns27 = a27 ? [...a27.querySelectorAll(".ln")] : [];
  const ho1 = lns27.find((el) => /^1\./.test(el.textContent.trim()));
  const ho3 = lns27.find((el) => /^3\./.test(el.textContent.trim()));
  const a11 = document.getElementById("a-보수운영규정:11");
  const toc11 = document.querySelector('#r-toc .toc-a[data-tj="a-보수운영규정:11"]');
  const b2_3 = document.getElementById("byeol-보수운영규정-2의3");
  const b12 = document.getElementById("byeol-보수운영규정-12");
  return {
    ho1Vis: !!ho1 && getComputedStyle(ho1).display !== "none",
    ho1Badge: ho1?.querySelector(".del-rev-badge.is-26")?.textContent.trim() || "",
    ho3Disp: ho3 ? getComputedStyle(ho3).display : "missing",
    a11Disp: a11 ? getComputedStyle(a11).display : "missing",
    toc11Disp: toc11 ? getComputedStyle(toc11).display : "missing",
    b2_3Chip: !!b2_3?.querySelector(".rev27-chip") && b2_3.classList.contains("chap-rev27"),
    b12Chip: !!b12?.querySelector(".rev27-chip") && b12.classList.contains("chap-rev27"),
  };
});
ok("보수 27조 2026 삭제(1호) 표시+배지 · 2018 삭제(3호) 숨김",
  bosu.ho1Vis && /2026\.1\.1\s*개정\s*삭제/.test(bosu.ho1Badge) && bosu.ho3Disp === "none",
  JSON.stringify(bosu));
ok("보수 11조(2019 삭제 조문) 본문 및 좌측 목차 기본 숨김", bosu.a11Disp === "none" && bosu.toc11Disp === "none", JSON.stringify(bosu));
ok("보수 별표2의3 · 별표12 27개정 칩 표시", bosu.b2_3Chip && bosu.b12Chip, JSON.stringify(bosu));

await ev(() => document.querySelector("#byeol-보수운영규정-2의3 .rev27-chip")?.click());
await sleep(150);
const bBoxOpen = await ev(() => {
  const b = document.getElementById("byeol-보수운영규정-2의3");
  const nx = b?.nextElementSibling;
  return !!nx && nx.classList.contains("rev27-box") && !nx.hidden && /80,000/.test(nx.textContent);
});
ok("보수 별표2의3 칩 클릭 → 비교 박스 펼침", bBoxOpen);

await ev(() => setAmend(true));
await sleep(150);
const bosuOn = await ev(() => ({
  a11: getComputedStyle(document.getElementById("a-보수운영규정:11")).display,
  toc11: getComputedStyle(document.querySelector('#r-toc .toc-a[data-tj="a-보수운영규정:11"]')).display,
}));
await ev(() => setAmend(false));
await sleep(150);
ok("개정표시 ON 시 보수 11조 본문·목차 복원", bosuOn.a11 !== "none" && bosuOn.toc11 !== "none", JSON.stringify(bosuOn));

/* ── 4. 재무규정 제7조 (27개정 삭제 2건 + 제13조 과거 삭제) ── */
await ev(async () => {
  await loadLaw("재무규정");
  R.law = "재무규정"; R.topic = "0"; drawRead();
});
await sleep(350);
const fin = await ev(() => {
  const a7 = document.getElementById("a-재무규정:7");
  const badges7 = a7 ? [...a7.querySelectorAll(".del-rev-badge.is-27")] : [];
  const a13 = document.getElementById("a-재무규정:13");
  const h13_3 = a13 ? [...a13.querySelectorAll(".ln")].find((el) => /^3\./.test(el.textContent.trim())) : null;
  const h13_7 = a13 ? [...a13.querySelectorAll(".ln")].find((el) => /^7\./.test(el.textContent.trim())) : null;
  return {
    chip7: !!a7?.querySelector(".rev27-chip"),
    badges7: badges7.length,
    badgesVis: badges7.every((b) => b.offsetParent !== null),
    h13_3: h13_3 ? getComputedStyle(h13_3).display : "missing",
    h13_7: h13_7 ? getComputedStyle(h13_7).display : "missing",
  };
});
ok("재무규정 7조 27개정 칩 + ②1호·③5호 삭제 배지 2건 기본 표시", fin.chip7 && fin.badges7 === 2 && fin.badgesVis, JSON.stringify(fin));
ok("재무규정 13조 3호(2018)·7호(1995) 과거 삭제 기본 숨김", fin.h13_3 === "none" && fin.h13_7 === "none", JSON.stringify(fin));

/* ── 5. 인사관리시행규칙: 10조(2003 삭제) · 43조 6호(날짜 없는 삭제) 기본 숨김 ── */
await ev(async () => {
  await loadLaw("인사관리시행규칙");
  R.law = "인사관리시행규칙"; R.topic = "0"; drawRead();
});
await sleep(400);
const insa = await ev(() => {
  const a10 = document.getElementById("a-인사관리시행규칙:10");
  const a43 = document.getElementById("a-인사관리시행규칙:43");
  const h43_6 = a43 ? [...a43.querySelectorAll(".ln")].find((el) => /^6\./.test(el.textContent.trim())) : null;
  return {
    a10: a10 ? getComputedStyle(a10).display : "missing",
    h43_6: h43_6 ? getComputedStyle(h43_6).display : "missing",
  };
});
ok("인사관리시행규칙 10조(2003 삭제) · 43조 6호(날짜 없는 삭제) 기본 숨김", insa.a10 === "none" && insa.h43_6 === "none", JSON.stringify(insa));

/* ── 6. 참조 패널(#pk) 검증 ── */
await ev(() => openPeek("a|운영규정:54의2"));
await sleep(300);
const pk54 = await ev(() => {
  const tiChip = document.querySelector("#pk-ti .rev27-chip");
  const delBadge = document.querySelector("#pk-body .del-rev-badge.is-27");
  return { hasChip: !!tiChip, hasBadge: !!delBadge };
});
await ev(() => document.querySelector("#pk-ti .rev27-chip")?.click());
await sleep(150);
const pkBox = await ev(() => {
  const b = document.querySelector("#pk-body .rev27-box");
  return !!b && !b.hidden && /대체인력/.test(b.textContent);
});
ok("참조 패널 운영규정 54조의2 → 27개정 칩·삭제 배지·비교 박스 동작", pk54.hasChip && pk54.hasBadge && pkBox, JSON.stringify({ pk54, pkBox }));

await ev(() => openPeek("a|정관:42"));
await sleep(250);
const pkJg42 = await ev(() => {
  const ln = [...document.querySelectorAll("#pk-body .ln")].find((el) => /②\s*삭제/.test(el.textContent));
  return ln ? getComputedStyle(ln).display : "missing";
});
ok("참조 패널 정관 42조 → ②삭제 기본 숨김", pkJg42 === "none", pkJg42);

await ev(() => openPeek("a|보수운영규정:11"));
await sleep(250);
const pkB11 = await ev(() => {
  const ln = document.querySelector("#pk-body .ln");
  return ln ? { disp: getComputedStyle(ln).display, txt: ln.textContent.trim() } : null;
});
ok("참조 패널 단독 삭제 조문(보수 11조) 직접 열기 시 내용 표시 유지", !!pkB11 && pkB11.disp !== "none" && /삭제/.test(pkB11.txt), JSON.stringify(pkB11));
await ev(() => closePeek());

/* ── 7. 현재 위치 막대(#r-crumb)에 27개정 문자열 비오염 확인 ── */
await ev(() => { R.law = "운영규정"; R.topic = "0"; drawRead(); });
await sleep(350);
await ev(() => {
  const b4 = document.getElementById("byeol-운영규정-4");
  if (b4) window.scrollTo(0, b4.getBoundingClientRect().top + window.scrollY - 60);
  if (typeof updCrumb === "function") updCrumb();
});
await sleep(200);
const crumbTxt = await ev(() => document.getElementById("r-crumb")?.textContent || "");
ok("운영규정 별표4 스크롤 시 #r-crumb에 '27개정' 문자열 비오염", !/27개정/.test(crumbTxt), crumbTxt);

/* ── 8. 숨김 처리된 과거 삭제 조문(인사관리시행규칙 10·18·27, 보수 11)의 회독 후보 제외 및 #fab-resume 이동 확인 ── */
await ev(async () => {
  await loadLaw("인사관리시행규칙");
  R.law = "인사관리시행규칙"; R.topic = "0"; drawRead();
});
await sleep(400);
const skipCheck = await ev(() => {
  const ids = candArts().map((a) => artId(a));
  return {
    has10: ids.includes("인사관리시행규칙:10"),
    has18: ids.includes("인사관리시행규칙:18"),
    has27: ids.includes("인사관리시행규칙:27"),
  };
});
ok("인사관리시행규칙 candArts에서 숨김 삭제 조문(10·18·27) 제외",
  !skipCheck.has10 && !skipCheck.has18 && !skipCheck.has27,
  JSON.stringify(skipCheck));

const resumeCheck = await ev(() => {
  S.reads = {};
  S.reads["인사관리시행규칙:18"] = 2;
  candArts().forEach((a) => { S.reads[artId(a)] = 3; });
  S.reads["인사관리시행규칙:19"] = 2;
  drawRead();
  const t = resumeTarget();
  return {
    targetId: t ? artId(t) : null,
    fabText: document.getElementById("fab-resume")?.textContent.trim() || "",
  };
});
ok("숨겨진 18조 대신 보이는 19조를 3회독 이어 읽기 대상으로 지정",
  resumeCheck.targetId === "인사관리시행규칙:19" && /3회독\s*·\s*제19조/.test(resumeCheck.fabText),
  JSON.stringify(resumeCheck));

await ev(() => {
  window.scrollTo(0, 0);
  document.getElementById("fab-resume")?.click();
});
await sleep(1500);
const scrollCheck = await ev(() => {
  const el = document.getElementById("a-인사관리시행규칙:19");
  return {
    scrollY: window.scrollY,
    top: el ? Math.round(el.getBoundingClientRect().top) : null,
  };
});
ok("#fab-resume 클릭 시 제19조 위치로 실제 스크롤 이동",
  scrollCheck.scrollY > 100 && scrollCheck.top !== null && scrollCheck.top >= -50 && scrollCheck.top <= 400,
  JSON.stringify(scrollCheck));

await ev(async () => {
  await loadLaw("보수운영규정");
  R.law = "보수운영규정"; R.topic = "0"; drawRead();
});
await sleep(350);
const bosuSkip = await ev(() => candArts().map((a) => artId(a)).includes("보수운영규정:11"));
ok("보수운영규정 candArts에서 숨김 삭제 조문(11조) 제외", !bosuSkip, String(bosuSkip));

/* ── 재무규정 제7조 개정 삭제 줄(.ln.it.del-recent.del-rev27) 번호 돌출·겹침 회귀 방지 ── */
await ev(async () => {
  await loadLaw("재무규정");
  R.law = "재무규정"; R.topic = "0"; drawRead();
});
await sleep(350);
const finDel = await ev(() => {
  const a7 = document.getElementById("a-재무규정:7");
  if (!a7) return { found: false, rows: [] };
  const rows = [...a7.querySelectorAll(".ln.it.del-recent.del-rev27")].map((ln) => {
    const lno = ln.querySelector(".lno");
    const badge = ln.querySelector(".del-rev-badge");
    const rLn = ln.getBoundingClientRect();
    const rNo = lno ? lno.getBoundingClientRect() : null;
    const rBd = badge ? badge.getBoundingClientRect() : null;
    return {
      txt: (lno ? lno.textContent.trim() : ""),
      indent: getComputedStyle(ln).textIndent,
      insideLeft: !!rNo && rNo.left >= rLn.left + 6,
      noOverlap: !!rNo && !!rBd && rNo.right <= rBd.left,
      gap: rNo ? Math.round(rNo.left - rLn.left) : null,
      noRight: rNo ? Math.round(rNo.right) : null,
      badgeLeft: rBd ? Math.round(rBd.left) : null,
    };
  });
  return { found: true, rows };
});
ok("재무규정 제7조 개정 삭제 줄(1·5호) text-indent 0 및 번호 안쪽·겹침 없음",
  finDel.found && finDel.rows.length === 2 && finDel.rows.every((r) => r.indent === "0px" && r.insideLeft && r.noOverlap),
  JSON.stringify(finDel));

ok("페이지 오류 없음", errors.length === 0, errors.join(" | "));
console.log(res.join("\n"));
await browser.close();
process.exit(res.some((x) => x.startsWith("FAIL")) ? 1 : 0);
