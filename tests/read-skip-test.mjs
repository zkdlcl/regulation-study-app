import puppeteer from "puppeteer-core";

/* 회독 버튼 플로팅 메뉴: 평소에는 회독 버튼 1개만 보이고, 길게 누르기(450ms)·우클릭으로 −1·메모·뻥뚫 제외·회독 제외 메뉴를 연다 */
const URL = "http://localhost:8765/index.html";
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
const LAW = "운영규정", AK = "운영규정:14", AEL = "a-운영규정:14", BK = "보수운영규정:별표2", BEL = "byeol-보수운영규정-2";
const openLaw = async (law) => { await ev((l) => { R.law = l; R.topic = "0"; showTab("read"); drawRead(); }, law); await sleep(900); };
const holdMenu = async (k) => {
  const sel = `#r-body .rc[data-hold="${k}"]`;
  await page.waitForSelector(sel);
  await ev((s) => document.querySelector(s).scrollIntoView({ block: "center" }), sel);
  await sleep(200);
  const b = await page.$(sel);
  const box = await b.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await sleep(550);
  await page.mouse.up();
  await sleep(150);
};
const rightClickMenu = async (k) => {
  const sel = `#r-body .rc[data-hold="${k}"]`;
  await page.waitForSelector(sel);
  await ev((s) => document.querySelector(s).scrollIntoView({ block: "center" }), sel);
  await sleep(150);
  await ev((s) => {
    const el = document.querySelector(s);
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
  }, sel);
  await sleep(150);
};
const clickX = async (k) => {
  const has = await ev((k) => !!document.querySelector(`#r-body [data-rskip="${k}"]`), k);
  if (has) { await ev((k) => document.querySelector(`#r-body [data-rskip="${k}"]`).click(), k); await sleep(150); return; }
  await holdMenu(k);
  await page.click('#rc-menu [data-rcm="rskip"]');
  await sleep(200);
};
const prog = () => ev(() => document.getElementById("r-prog").textContent);
const denom = (s) => +/1회독 이상 \d+\/(\d+)조/.exec(s)[1];

await openLaw(LAW);
ok("일반 조문엔 ✕ 없음", await ev(() => document.querySelectorAll("#r-body .art .rc-x").length === 0));
ok("조문 헤더 보조 버튼(.bt-sk·.memo-btn·.rc.minus) 제거됨", await ev(() => document.querySelectorAll("#r-body .art-h .bt-sk, #r-body .art-h .memo-btn, #r-body .art-h .rc.minus, #r-body .chap-rc .memo-btn, #r-body .chap-rc .rc.minus").length === 0));
ok("회독 버튼에 길게 누르기", await ev((k) => !!document.querySelector(`#r-body .rc[data-hold="${k}"]`), AK));

/* 0회독 우클릭 메뉴: −1 없음, Esc 닫기, 바깥 클릭 닫기 */
await ev((k) => { delete S.reads[k]; save(); drawRead(true); }, AK);
await rightClickMenu(AK);
ok("0회독 우클릭 시 #rc-menu 열림·−1 숨김", await ev(() => {
  const m = document.getElementById("rc-menu");
  return !!m && !m.querySelector('[data-rcm="minus"]') && !!m.querySelector('[data-rcm="memo"]') && !!m.querySelector('[data-rcm="btskip"]') && !!m.querySelector('[data-rcm="rskip"]');
}));
await page.keyboard.press("Escape"); await sleep(100);
ok("Esc로 메뉴 닫힘", await ev(() => !document.getElementById("rc-menu")));

await rightClickMenu(AK);
await ev(() => document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, button: 0 })));
await sleep(100);
ok("바깥 클릭으로 메뉴 닫힘", await ev(() => !document.getElementById("rc-menu")));

/* 짧은 탭 +1, 1회독+ 우클릭 −1 */
{ const sel = `#r-body .rc[data-hold="${AK}"]`; await page.click(sel); await sleep(200); }
ok("짧게 누르면 +1", await ev((k) => S.reads[k] === 1 && !(S.rskip || {})[k], AK));
await rightClickMenu(AK);
ok("1회독+ 메뉴에 −1 표시", await ev(() => !!document.querySelector('#rc-menu [data-rcm="minus"]')));
await page.click('#rc-menu [data-rcm="minus"]'); await sleep(200);
ok("메뉴 −1 클릭 시 0회독", await ev((k) => S.reads[k] === 0, AK));

const n0 = denom(await prog());
await ev((k) => { S.reads[k] = 2; save(); drawRead(true); }, AK);

/* 메뉴 열린 상태 스크린샷 (PC 라이트 / 폰 다크) */
await holdMenu(AK);
ok("롱프레스로 #rc-menu 열림", await ev(() => !!document.getElementById("rc-menu")));
await page.screenshot({ path: "tests/rskip-menu-land-light.png" });
await page.keyboard.press("Escape"); await sleep(100);

await page.setViewport({ width: 390, height: 844 });
await ev(() => { document.documentElement.dataset.theme = "dark"; });
await rightClickMenu(AK);
await page.screenshot({ path: "tests/rskip-menu-phone-dark.png" });
await page.keyboard.press("Escape"); await sleep(100);
await page.setViewport({ width: 1180, height: 820 });
await ev(() => { document.documentElement.dataset.theme = "light"; });

/* 롱프레스 → 회독 제외 */
await clickX(AK);
ok("제외 기록", await ev((k) => S.rskip[k] === 1, AK));
ok("회독 수는 보존", await ev((k) => S.reads[k] === 2, AK));
ok("분모에서 빠짐", denom(await prog()) === n0 - 1, await prog());
ok("진행 줄에 제외 표시", /제외 1/.test(await prog()));
ok("본문 접힘", await ev((id) => [...document.getElementById(id).children].filter((e) => getComputedStyle(e).display !== "none").length === 1, AEL));
ok("회독 버튼 숨김", await ev((id) => !document.getElementById(id).querySelector(".rc"), AEL));
ok("↩ 로 표시", await ev((id) => document.getElementById(id).querySelector(".rc-x").textContent === "↩", AEL));
ok("목차에 ✕", await ev((id) => document.querySelector(`#r-toc [data-tj="${id}"] .ck`).textContent === "✕", AEL));
ok("이어 읽기 후보에서 빠짐", await ev((k) => !candArts().some((a) => artId(a) === k), AK));
ok("안 읽은 조문을 제외하면 다음 회독으로", await ev((k) => {
  const keep = JSON.stringify(S.reads);
  lawArts().forEach((a) => { S.reads[artId(a)] = 1; }); S.reads[k] = 0;
  const r1 = readRound(lawArts()), r2 = readRound(candArts());
  S.reads = JSON.parse(keep);
  return r1 === 1 && r2 === 2;
}, AK));
await page.reload({ waitUntil: "load" }); await sleep(600);
await openLaw(LAW);
ok("새로고침 뒤에도 유지", await ev((id) => document.getElementById(id).classList.contains("skip"), AEL));
await clickX(AK);
ok("해제하면 회독 수 복귀", await ev((k) => !S.rskip[k] && S.reads[k] === 2, AK));
ok("해제하면 분모 복귀", denom(await prog()) === n0, await prog());
ok("해제하면 회독 버튼 복귀", await ev((id) => !!document.getElementById(id).querySelector(".rc.has"), AEL));
ok("해제 뒤 제외 표시 없음", !/제외 \d/.test(await prog()));

await openLaw("보수운영규정");
ok("별표엔 ✕ 없음", await ev(() => document.querySelectorAll("#r-body .chap[id] .rc-x").length) === 0);
ok("별표 회독 버튼에 길게 누르기", await ev(() => document.querySelectorAll("#r-body .chap[id] .rc[data-hold]").length) >= 22);
ok("별표 메뉴엔 뻥뚫 제외 미표시", await (async () => {
  await rightClickMenu(BK);
  const okM = await ev(() => !!document.getElementById("rc-menu") && !document.querySelector('#rc-menu [data-rcm="btskip"]') && !!document.querySelector('#rc-menu [data-rcm="memo"]'));
  await page.keyboard.press("Escape"); await sleep(100);
  return okM;
})());
ok("삭제 조문엔 ✕", await ev(() => document.querySelectorAll("#r-body .art .rc-x").length) === 9);
await clickX(BK);
ok("별표 집계에서 빠짐", /별표 0\/21/.test(await prog()), await prog());
ok("별표 표 접힘", await ev((id) => { let t = document.getElementById(id).nextElementSibling; while (t && !t.matches(".tw")) t = t.nextElementSibling; return !!t && getComputedStyle(t).display === "none"; }, BEL));
ok("다음 별표 본문 보임", await ev(() => { const e = document.getElementById("byeol-보수운영규정-3"); return getComputedStyle(e).display !== "none" && getComputedStyle(e.nextElementSibling).display !== "none"; }));
ok("별표 목차 ✕", await ev((id) => document.querySelector(`#r-toc [data-tj="${id}"] .ck`).textContent === "✕", BEL));
ok("이동 목록 제목에 버튼 글자 없음", await ev(() => ![...document.querySelectorAll("#r-jump option")].some((o) => o.value.startsWith("byeol-") && /[✕↩]/.test(o.textContent))));
ok("제외한 별표만 접힘", await ev(() => { const o = document.querySelectorAll("#r-body .chap.skip").length; return o === 1; }));

await openLaw(LAW);
await clickX(AK);
for (const [w, h, name] of [[1180, 820, "land"], [820, 1180, "port"], [390, 844, "phone"]]) {
  for (const theme of ["light", "dark"]) {
    await page.setViewport({ width: w, height: h });
    await ev((t) => { document.documentElement.dataset.theme = t; }, theme);
    await ev((id) => document.getElementById(id).previousElementSibling.scrollIntoView(), AEL); await sleep(250);
    await page.screenshot({ path: `tests/rskip-${name}-${theme}.png` });
  }
}
await page.setViewport({ width: 1180, height: 820 });
await ev(() => { document.documentElement.dataset.theme = "light"; });
await openLaw("보수운영규정");
await ev((id) => document.getElementById(id).scrollIntoView(), BEL); await sleep(250);
await page.screenshot({ path: "tests/rskip-byeol.png" });
ok("JS 오류 없음", errors.length === 0, errors.join(";"));
console.log(res.join("\n")); await browser.close();
process.exit(res.some((r) => r.startsWith("FAIL")) ? 1 : 0);
