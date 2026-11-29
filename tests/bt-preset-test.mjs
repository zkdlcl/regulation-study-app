import puppeteer from "puppeteer-core";

/* 뻥뚫 실전 프리셋 칩(ux2.js)·회독 가리기 힌트(ux-polish.js)·채점 후 힌트(ux8.js): 상태 반영·옵션 칩 동기화·저장·줄바꿈 */
const URL = process.env.TEST_URL || "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const VIEWS = [["태블릿 가로", 1180, 820, "light"], ["태블릿 세로", 820, 1180, "dark"], ["폰 라이트", 390, 844, "light"], ["폰 다크", 390, 844, "dark"]];

for (const [name, w, h, scheme] of VIEWS) {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(`[${name}] ` + e.message));
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: scheme }]);
  await page.setViewport({ width: w, height: h, hasTouch: w < 1000, isMobile: w < 800 });
  await page.goto(URL, { waitUntil: "load" });
  await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: "load" });
  await sleep(700);

  /* ── 뻥뚫 프리셋 ── */
  const r = await page.evaluate(async () => {
    if (!lawReady("운영규정")) await loadLaw("운영규정");
    Object.assign(BT, { law: "운영규정", topic: "0", lv: 3, ord: "num", shuf: 0 }); showTab("bt"); drawBtHome();
    const q = (s) => document.querySelector(s), on = (s) => q(s) && q(s).getAttribute("aria-pressed") === "true";
    const chips = [...document.querySelectorAll("[data-btpre]")].map((b) => b.textContent);
    const none = !document.querySelector("[data-btpre][aria-pressed=true]");
    const out = { chips, none, noSelect: !document.querySelector("#bt-presets select") };
    q('[data-btpre="subj"]').click();
    out.subj = { lv: BT.lv, ord: BT.ord, shuf: BT.shuf, sv: S.btp && [S.btp.lv, S.btp.ord, S.btp.shuf], pre: on('[data-btpre="subj"]'), c: on('[data-lv="2"]') && on('[data-ord="weak"]') && on('[data-shuf="1"]') };
    q('[data-btpre="num"]').click();
    out.num = { lv: BT.lv, ord: BT.ord, shuf: BT.shuf, sv: S.btp && [S.btp.lv, S.btp.ord, S.btp.shuf], pre: on('[data-btpre="num"]'), other: !on('[data-btpre="subj"]'), c: on('[data-lv="1"]') && on('[data-ord="weak"]') && on('[data-shuf="1"]') };
    q('[data-lv="3"]').click();
    out.manual = !document.querySelector("[data-btpre][aria-pressed=true]");
    const box = q("#bt-presets"); const r0 = box.getBoundingClientRect();
    out.fit = r0.right <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1;
    /* 틀린 칸 힌트: 시작 → 빈 칸 그대로 채점 */
    q('[data-btpre="subj"]').click();
    q("#bt-start").click(); await new Promise((r) => setTimeout(r, 300));
    q("#bt-check").click(); await new Promise((r) => setTimeout(r, 300));
    const tip = q("#bt-res .bt-tip");
    out.tip = tip ? tip.textContent : null;
    out.tipFit = tip ? tip.getBoundingClientRect().right <= innerWidth + 1 : false;
    out.tipLines = tip ? Math.round(tip.getBoundingClientRect().height / parseFloat(getComputedStyle(tip).lineHeight)) : 0;
    return out;
  });
  ok(`${name}: 프리셋 칩 2개(드롭다운 없음)`, r.chips.length === 2 && r.noSelect && r.chips[0].includes("주관식 실전") && r.chips[1].includes("숫자·주체"), r.chips.join(","));
  ok(`${name}: 다른 설정이면 프리셋 선택 해제`, r.none);
  ok(`${name}: 주관식 실전 → 보통·약한 것 먼저·매번 바꾸기, 저장·칩 동기화`, r.subj.lv === 2 && r.subj.ord === "weak" && r.subj.shuf === 1 && r.subj.sv.join() === "2,weak,1" && r.subj.pre && r.subj.c, JSON.stringify(r.subj));
  ok(`${name}: 숫자·주체 → 쉬움·약한 것 먼저·매번 바꾸기, 저장·칩 동기화`, r.num.lv === 1 && r.num.ord === "weak" && r.num.shuf === 1 && r.num.sv.join() === "1,weak,1" && r.num.pre && r.num.other && r.num.c, JSON.stringify(r.num));
  ok(`${name}: 난이도 칩을 따로 바꾸면 프리셋 해제`, r.manual);
  ok(`${name}: 가로 넘침 없음`, r.fit);
  ok(`${name}: 채점 후 틀린 칸 힌트`, r.tip === "틀린 칸만 다시 풀기가 암기 효율이 가장 높습니다" && r.tipFit && r.tipLines <= 2, `${r.tipLines}줄`);

  /* ── 회독 가리기 힌트 ── */
  const t = await page.evaluate(async () => {
    showTab("read"); await new Promise((r) => setTimeout(r, 500));
    const el = document.querySelector("#r-chips .r-tip"); if (!el) return null;
    const b = el.getBoundingClientRect(); return { txt: el.textContent, fit: b.right <= innerWidth + 1, lines: Math.round(b.height / parseFloat(getComputedStyle(el).lineHeight)), sw: document.documentElement.scrollWidth <= innerWidth + 1 };
  });
  ok(`${name}: 회독 가리기 힌트 표시`, !!t && t.txt === "눈으로 읽기보다 가리기 1·2단계로 떠올리며 넘기기" && t.fit && t.lines <= 2 && t.sw, t ? `${t.lines}줄` : "없음");
  if (w === 1180) {
    const cv = await page.evaluate(() => {
      const box = document.createElement("div");
      box.innerHTML = `<div class="ln">제5조 2항 b)에 명시된 바와 같이 적십자사로 승인 받기 위해서는 다음의 조건에 부합해야 한다. 1. 육전 있어서의 군대의 부상자와 병자의 상태 개선에 관한 제네바협약이 시행되고 있는 독립된 국가의 영토 안에 설립되어야 한다. 6. 무력충돌 시 법정 임무 수행을 위하여 평시에 준비하는 것을 비롯하여 자체 정관에 규정되어 있는 업무를 다할 수 있도록 조직되어야 한다. 7. 자국 영토 전역에 걸쳐 활동할 수 있어야 한다.</div>`;
      clozeIn(box, 3);
      const blanks = [...box.querySelectorAll(".b")].map((b) => b.textContent);
      const bad = ["명시된", "부합해야", "있어서", "설립되어야", "비롯하여", "다할", "있도록", "있어야"].filter((k) => blanks.includes(k));
      return { blanks, bad };
    });
    ok("회독 가리기·뻥뚫 서술어/연결어미 미가림", cv.bad.length === 0 && cv.blanks.length > 0, `bad=${cv.bad.join(",")} blanks=${cv.blanks.join(",")}`);
  }
  await page.screenshot({ path: `tests/bt-preset-${w}x${h}-${scheme}.png` });
  await page.close();
}
ok("페이지 오류 없음", errors.length === 0, errors.join(" / "));
console.log(res.join("\n"));
await browser.close();
