import puppeteer from "puppeteer-core";

/* 빈칸은 답 글자 수만큼 □. 공백은 간격. 답 글자 자체는 빈칸에 보이지 않는다. */
const URL = process.env.TEST_URL || "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(e.message));
await page.setViewport({ width: 900, height: 900 });
await page.goto(URL, { waitUntil: "load" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "load" });
await sleep(600);

const unit = await page.evaluate(() => ({
  a: blankMark("회장"),
  b: blankMark("각 기관장"),
  c: blankMark("80퍼센트"),
  d: blankMark("1일부터 말일까지"),
  e: blankMark("강등-정직"),
  f: blankMark("15일 이전"),
  n: blankSlots("각 기관장"),
}));
ok("□ 는 한 글자, 공백은 간격, 기호는 가림", unit.a === "□□" && unit.b === "□ □□□" && unit.c === "□□□□□" && unit.d === "□□□□ □□□□" && unit.e === "□□□□□" && unit.f === "□□□ □□" && unit.n === 4, JSON.stringify(unit));

await page.evaluate(() => { showTab("read"); R.law = "조직법"; R.topic = "0"; R.mode = "1"; document.body.dataset.rd = "1"; drawRead(true); });
await sleep(400);
const read = await page.evaluate(() => {
  const b = document.querySelector('#r-body .b.b1:not(.rev)');
  if (!b) return null;
  const ans = b.textContent, mark = b.dataset.blank;
  const boxes = b.querySelectorAll(".slot-box").length;
  const gaps = b.querySelectorAll(".slot-sp").length;
  const after = getComputedStyle(b, "::after").content;
  const guide = (b.querySelector(".slot-guide") || {}).textContent || "";
  return { ans, mark, boxes, gaps, after, guide, same: mark === blankMark(ans), slots: blankSlots(ans), real: !!b.querySelector(".b-real") };
});
ok("회독 ①: 상자만 N개, □ 글자는 없음", !!read && read.same && read.boxes === read.slots && read.gaps === (read.mark.match(/ /g) || []).length && (read.after === "none" || read.after === "normal") && !/[□가-힣]/.test(read.guide) && read.real, JSON.stringify(read));
await page.evaluate(() => { const b = document.querySelector("#r-body .b.b1"); b.click(); });
await sleep(100);
const opened = await page.evaluate(() => {
  const b = document.querySelector("#r-body .b.b1.rev");
  if (!b) return null;
  const guide = getComputedStyle(b.querySelector(".slot-guide")).display;
  const color = getComputedStyle(b.querySelector(".b-real")).color;
  return { guide, hidden: color === "rgba(0, 0, 0, 0)" || color === "transparent", text: b.textContent.slice(0, 12) };
});
ok("빈칸을 누르면 상자 대신 원문", !!opened && opened.guide === "none" && !opened.hidden && /[가-힣]/.test(opened.text), JSON.stringify(opened));
await page.screenshot({ path: "/opt/cursor/artifacts/blank-read.png" }).catch(() => {});

await page.evaluate(() => { showTab("bt"); BT.law = "조직법"; BT.topic = "0"; BT.lv = 2; BT.max = 5; BT.md = "type"; BT.cnt = 1; BT.ord = "num"; BT.ch = 0; BT.shuf = 0; const q = btPick(); BT.queue = q; BT.i = 0; BT.res = []; BT.sess = true; BT.done = false; drawBt(); });
await sleep(300);
const typed = await page.evaluate(() => {
  document.documentElement.dataset.theme = "dark";
  const ins = [...document.querySelectorAll("#bt-art .bt-in")];
  return ins.slice(0, 8).map((i) => {
    const ans = i.dataset.ans, ph = i.placeholder;
    const boxes = [...i.parentElement.querySelectorAll(".slot-box")];
    const gaps = i.parentElement.querySelectorAll(".slot-sp").length;
    const border = boxes[0] ? getComputedStyle(boxes[0]).borderTopColor : "";
    const shown = boxes[0] ? getComputedStyle(boxes[0]).display !== "none" : false;
    const light = border.startsWith("rgb(250") || border === "rgb(255, 255, 255)";
    return { ans, ph, n: boxes.length, gaps, border, ok: ph === blankMark(ans) && boxes.length === blankSlots(ans) && shown && light && gaps === (blankMark(ans).match(/ /g) || []).length && i.getAttribute("aria-label").includes(blankSlots(ans) + "칸") };
  });
});
ok("뻥뚫 직접 쓰기: 다크에서도 칸 수만큼 흰 상자", typed.length > 0 && typed.every((x) => x.ok), JSON.stringify(typed.slice(0, 3)));
const btGuideH = await page.evaluate(() => {
  const g = document.querySelector("#bt-art .slot-field:has(.bt-in) > .slot-guide");
  return g ? Math.round(g.getBoundingClientRect().height) : 0;
});
ok("뻥뚫 직접 쓰기 입력칸 높이(>=38px) 유지", btGuideH >= 38, String(btGuideH));
const spaced = await page.evaluate(() => {
  const root = document.createElement("div");
  const inp = document.createElement("input");
  inp.className = "bt-in"; inp.dataset.ans = "각 기관장";
  root.appendChild(inp); document.body.appendChild(root);
  stampBlanks(root);
  const boxes = inp.parentElement.querySelectorAll(".slot-box").length;
  const gaps = inp.parentElement.querySelectorAll(".slot-sp").length;
  root.remove();
  return { ph: inp.placeholder, boxes, gaps };
});
ok("띄어쓰기 있는 답은 상자 사이에 간격", spaced.ph === "□ □□□" && spaced.boxes === 4 && spaced.gaps === 1, JSON.stringify(spaced));
await page.screenshot({ path: "/opt/cursor/artifacts/blank-bt.png" }).catch(() => {});

await page.evaluate(() => { showTab("quiz"); const c = D.cards.find((x) => /\(\s*\?\s*\)|\(\u00a0\?\u00a0\)/.test(x.q) && x.a); Q.queue = [c]; Q.i = 0; Q.hist = []; Q.sess = { t: Date.now(), tag: "t", n: 0, ok: 0, retryOk: 0, retry: 0, ms: 0, study: 0 }; Q.study = false; drawCard(); });
await sleep(200);
const card = await page.evaluate(() => {
  const el = document.querySelector("#p-quiz .q-blank");
  const c = Q.queue[0];
  return { t: el && el.textContent, label: el && el.getAttribute("aria-label"), a: c.a, mark: blankMark(c.a), leak: el && el.textContent.includes(c.a.replace(/\s/g, "")[0] === undefined) };
});
ok("복습 카드 ( ? ) 가 정답 칸 수의 □", !!card.t && card.t === card.mark && card.label === ((card.mark.match(/□/g) || []).length + "칸") && !/[가-힣0-9]/.test(card.t), JSON.stringify(card));
await page.screenshot({ path: "/opt/cursor/artifacts/blank-card.png" }).catch(() => {});

await page.evaluate(() => { showTab("table"); document.getElementById("p-table").classList.add("hideall"); });
await sleep(200);
const bk = await page.evaluate(() => {
  const all = [...document.querySelectorAll("#p-table .bk")];
  const sp = all.find((b) => /\s/.test(b.textContent) && b.textContent.trim().length > 3);
  const one = all[0];
  const vis = (b) => ({ ans: b.textContent, mark: b.dataset.blank, boxes: b.querySelectorAll(".slot-box").length, gaps: b.querySelectorAll(".slot-sp").length, same: b.dataset.blank === blankMark(b.textContent) });
  return { one: one && vis(one), sp: sp && vis(sp) };
});
ok("대조표 가리기: 상자 수와 공백 간격, 본문 글자는 유지", !!bk.one && bk.one.same && bk.one.boxes === (bk.one.mark.match(/□/g) || []).length && !!bk.sp && bk.sp.same && bk.sp.mark.includes(" ") && bk.sp.boxes === (bk.sp.mark.match(/□/g) || []).length && bk.sp.gaps === (bk.sp.mark.match(/ /g) || []).length, JSON.stringify(bk));

/* 회독 가리기 모드(body[data-rd])가 참조 패널(#pk)의 원문 모드(data-pkrd="0") 및 ① 모드에 누수되지 않는지 확인 */
await page.setViewport({ width: 1280, height: 900 });
await page.evaluate(() => {
  showTab("read");
  R.law = "조직법";
  R.topic = "0";
  setMode("2");
  openPeek("a|조직법:19");
});
await sleep(300);
const peekA = await page.evaluate(() => {
  const pk = document.getElementById("pk");
  const mode0Btn = pk.querySelector('[data-pkmode="0"]');
  const pkBs = [...pk.querySelectorAll("#pk-body .b")];
  const pkVisible = pkBs.map((b) => {
    const g = b.querySelector(".slot-guide");
    const r = b.querySelector(".b-real");
    return {
      txt: b.textContent,
      guideDisp: g ? getComputedStyle(g).display : "none",
      clip: r ? getComputedStyle(r).clipPath : "none",
      w: r ? r.getBoundingClientRect().width : b.getBoundingClientRect().width,
      color: getComputedStyle(b).color,
    };
  });
  const readB = document.querySelector("#r-body .b:not(.rev)");
  const readGuide = readB && readB.querySelector(".slot-guide");
  return {
    rd: document.body.dataset.rd,
    pkrd: pk.dataset.pkrd,
    m0Pressed: mode0Btn && mode0Btn.getAttribute("aria-pressed"),
    pkCount: pkBs.length,
    pkAllShown: pkBs.length > 0 && pkVisible.every((x) => x.guideDisp === "none" && x.clip === "none" && x.w > 2 && x.color !== "rgba(0, 0, 0, 0)" && x.color !== "transparent"),
    pkSample: pkVisible.slice(0, 2),
    readHidden: !!(readGuide && getComputedStyle(readGuide).display !== "none"),
  };
});
ok("참조 패널 독립 가리기 A: body[data-rd=2] + #pk[data-pkrd=0] 원문 노출", peekA.rd === "2" && peekA.pkrd === "0" && peekA.m0Pressed === "true" && peekA.pkAllShown && peekA.readHidden, JSON.stringify(peekA));

await page.evaluate(() => {
  const hasBoth = D.articles.find((a) => a.type === "a" && a.law === "조직법" && a.html.includes('class="b b1"') && a.html.includes('class="b b2"'));
  if (hasBoth) openPeek("a|" + artId(hasBoth));
});
await sleep(250);
await page.evaluate(() => document.querySelector('#pk [data-pkmode="1"]').click());
await sleep(250);
const peekB = await page.evaluate(() => {
  const pk = document.getElementById("pk");
  const b1s = [...pk.querySelectorAll("#pk-body .b.b1:not(.rev)")];
  const b2s = [...pk.querySelectorAll("#pk-body .b.b2:not(.rev)")];
  const isHidden = (b) => { const g = b.querySelector(".slot-guide"); return !!g && getComputedStyle(g).display !== "none"; };
  const isShown = (b) => { const g = b.querySelector(".slot-guide"); const r = b.querySelector(".b-real"); return (!g || getComputedStyle(g).display === "none") && (!r || (getComputedStyle(r).clipPath === "none" && r.getBoundingClientRect().width > 2)); };
  return {
    pkrd: pk.dataset.pkrd,
    b1Count: b1s.length,
    b2Count: b2s.length,
    b1AllHidden: b1s.length > 0 && b1s.every(isHidden),
    b2AllShown: b2s.every(isShown),
  };
});
ok("참조 패널 독립 가리기 B: body[data-rd=2] + #pk[data-pkrd=1] b1만 가림·b2 노출", peekB.pkrd === "1" && peekB.b1AllHidden && peekB.b2AllShown, JSON.stringify(peekB));

await page.evaluate(() => { document.querySelector('#pk [data-pkmode="0"]').click(); });
await sleep(200);
await page.evaluate(() => { setMode("3"); });
await sleep(250);
const peekC = await page.evaluate(() => {
  const pk = document.getElementById("pk");
  const pkBs = [...pk.querySelectorAll("#pk-body .b")];
  return {
    rd: document.body.dataset.rd,
    pkrd: pk.dataset.pkrd,
    pkAllShown: pkBs.length > 0 && pkBs.every((b) => { const g = b.querySelector(".slot-guide"); return !g || getComputedStyle(g).display === "none"; }),
  };
});
ok("참조 패널 독립 가리기 C: setMode(3) 후에도 #pk[data-pkrd=0] 유지·노출", peekC.rd === "3" && peekC.pkrd === "0" && peekC.pkAllShown, JSON.stringify(peekC));

await page.evaluate(() => { setMode("0"); document.querySelector('#pk [data-pkmode="2"]').click(); });
await sleep(250);
const peekD = await page.evaluate(() => {
  const pk = document.getElementById("pk");
  const pkB = pk.querySelector("#pk-body .b:not(.rev)");
  const readB = document.querySelector("#r-body .b:not(.rev)");
  const pkG = pkB && pkB.querySelector(".slot-guide");
  const readG = readB && readB.querySelector(".slot-guide");
  return {
    rd: document.body.dataset.rd,
    pkrd: pk.dataset.pkrd,
    pkHidden: !!(pkG && getComputedStyle(pkG).display !== "none"),
    readShown: !!readB && (!readG || getComputedStyle(readG).display === "none"),
  };
});
ok("참조 패널 독립 가리기 D: body[data-rd=0] + #pk[data-pkrd=2] 패널만 가림", peekD.rd === "0" && peekD.pkrd === "2" && peekD.pkHidden && peekD.readShown, JSON.stringify(peekD));
await page.evaluate(() => closePeek());

// 눌러 확인 빈칸 슬림화 검증 + 감사운영규정 제9조 다크 모드 스크린샷
await page.evaluate(async () => {
  document.documentElement.dataset.theme = "dark";
  if (typeof loadLaw === "function") await loadLaw("감사운영규정");
  R.law = "감사운영규정"; R.topic = "0"; setMode("2"); showTab("read");
});
await sleep(700);
const slim = await page.evaluate(() => {
  const a9 = document.getElementById("a-감사운영규정:9");
  if (!a9) return { ok: false };
  a9.scrollIntoView({ block: "center" });
  const lns = [...a9.querySelectorAll(".ln")];
  const ln1 = lns[0], ln2 = lns[1], ln3 = lns[2];
  // 1·2항은 열어 두고 3항만 가려진 상태로 비교(사용자 첨부 화면과 동일)
  if (ln1) ln1.querySelectorAll(".b:not(.rev)").forEach((b) => b.click());
  if (ln2) ln2.querySelectorAll(".b:not(.rev)").forEach((b) => b.click());
  const targetLn = ln3 || lns.find((ln) => ln.querySelector(".b:not(.rev)"));
  if (!targetLn) return { ok: false };
  const sampleB = targetLn.querySelector(".b:not(.rev)");
  const bH = Math.round(sampleB.getBoundingClientRect().height);
  const hBefore = Math.round(targetLn.getBoundingClientRect().height);
  return { ok: true, bH, hBefore };
});
await page.screenshot({ path: "blank-slim-dark.png" });
const slimAfter = await page.evaluate(() => {
  const a9 = document.getElementById("a-감사운영규정:9");
  const ln3 = a9 && a9.querySelectorAll(".ln")[2];
  if (!ln3) return { ok: false };
  ln3.querySelectorAll(".b:not(.rev)").forEach((b) => b.click());
  return { ok: true, hAfter: Math.round(ln3.getBoundingClientRect().height) };
});
const diffH = slim.ok && slimAfter.ok ? Math.abs(slimAfter.hAfter - slim.hBefore) : 999;
ok("회독 가려진 빈칸 높이 슬림화(<=28px) 및 열기 전/후 줄 높이 튐(<=6px)", slim.ok && slimAfter.ok && slim.bH <= 28 && diffH <= 6, JSON.stringify({ ...slim, ...slimAfter, diffH }));

ok("브라우저 오류 없음", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(res.join("\n"));
process.exit(res.some((r) => r.startsWith("FAIL")) || errors.length ? 1 : 0);
