import puppeteer from "puppeteer-core";

/* 약점 탭: 스터디 종이 답 + 앱 풀이 오답을 출처(스터디·실제 기출)·과목으로 나눠 보고,
   조문·함정 칩 → 참조 패널(태블릿 가로 = 오른쪽, 폰 = 아래)에 원문·함정 줄 강조, 실제 기출은 정답을 가려 둔다 */
const URL = "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const [tag, w, h] of [["태블릿", 1280, 800], ["폰", 390, 844]]) {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: w, height: h });
  await page.goto(URL, { waitUntil: "load" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "load" }); await sleep(1500);
  const ev = (f, ...a) => page.evaluate(f, ...a);
  /* 앱 풀이 기록: 스터디 2·4주 오답, 2026 시험 오답, 과거 기출 오답(파일 묶음), 맞은 것 하나 */
  await ev(() => {
    const T = Date.now();
    S.ex = { "st2-이재길-1": { n: 1, w: 1, last: false, t: T }, "st4-최강락-1": { n: 2, w: 1, last: true, t: T },
      "2026-01": { n: 1, w: 1, last: false, t: T }, "past-03-1": { n: 1, w: 1, last: false, t: T }, "st1-김배성-1": { n: 1, w: 0, last: true, t: T } };
    showTab("weak");
  });
  await sleep(1500);   /* past 묶음 파일 불러온 뒤 다시 그림 */
  const ev2 = await ev(() => ({
    src: [...document.querySelectorAll("#p-weak [data-wksrc]")].map((b) => b.textContent.trim()),
    subj: [...document.querySelectorAll("#p-weak [data-wksubj]")].map((b) => b.dataset.wksubj),
    cards: [...document.querySelectorAll("#p-weak .wk-card")].map((c) => c.querySelector(".badge").textContent),
  }));
  ok(`${tag} 출처 칩(스터디·실제 기출)`, ev2.src.some((t) => /스터디/.test(t)) && ev2.src.some((t) => /실제 기출/.test(t)), ev2.src.join(" | "));
  ok(`${tag} 과목 칩(주차 아님)`, ev2.subj.includes("운영규정") && ev2.subj.includes("보수운영규정") && !ev2.subj.some((s) => /주/.test(s)), ev2.subj.join(","));
  ok(`${tag} 앱 오답 카드(스터디·2026·과거 기출)`, ["2주 스터디", "4주 스터디", "2026 시험", "2020 4급"].every((k) => ev2.cards.some((c) => c.includes(k))), ev2.cards.filter((c) => !/주 ·/.test(c)).join(" | "));
  ok(`${tag} 맞기만 한 문항은 목록에 없음`, !ev2.cards.some((c) => /1주 스터디 · 김배성-1/.test(c)));

  /* 실제 기출만 → 정답 가림, 정답 보기 누르면 표시 */
  await ev(() => document.querySelector('#p-weak [data-wksrc="real"]').click()); await sleep(300);
  const r = await ev(() => { const cs = [...document.querySelectorAll("#p-weak .wk-card")];
    return { n: cs.length, allReal: cs.every((c) => c.classList.contains("real")), hidden: cs.every((c) => !c.querySelector(".wk-o.ok") && c.querySelector("[data-wkrev]")) }; });
  ok(`${tag} 실제 기출만 보기`, r.n >= 2 && r.allReal, JSON.stringify(r));
  ok(`${tag} 실제 기출은 정답 가림`, r.hidden);
  await ev(() => document.querySelector("#p-weak [data-wkrev]").click()); await sleep(300);
  ok(`${tag} 정답 보기 → 표시`, await ev(() => !!document.querySelector("#p-weak .wk-card .wk-o.ok") || /정답 /.test(document.querySelector("#p-weak .wk-card .wk-ans").textContent)));
  /* 2026 시험 오답의 조문 → 패널 */
  const has26 = await ev(() => { const c = [...document.querySelectorAll("#p-weak .wk-card")].find((x) => /2026 시험 1번/.test(x.textContent)); const b = c && c.querySelector(".wk-art"); if (b) b.click(); return !!b; });
  await sleep(900);
  if (has26) {
    const p = await ev(() => ({ open: !document.getElementById("pk").hidden, miss: /찾지 못했습니다/.test(document.getElementById("pk-body").textContent), ti: document.getElementById("pk-ti").textContent }));
    ok(`${tag} 실제 기출 조문 → 패널`, p.open && !p.miss, p.ti);
    await ev(() => closePeek()); await sleep(200);
  } else ok(`${tag} 실제 기출 조문 → 패널`, false, "2026 1번 카드 조문 없음");

  /* 스터디만 + 과목 하나 */
  await ev(() => document.querySelector('#p-weak [data-wksrc="study"]').click()); await sleep(300);
  await ev(() => document.querySelector('#p-weak [data-wksubj="국제적십자규약"]').click()); await sleep(300);
  const r4 = await ev(() => { const cs = [...document.querySelectorAll("#p-weak .wk-card")]; return { n: cs.length, real: cs.some((c) => c.classList.contains("real")), shown: cs.some((c) => c.querySelector(".wk-o.ok")) }; });
  ok(`${tag} 스터디·규약만`, r4.n > 0 && !r4.real && r4.shown, JSON.stringify(r4));

  if (tag === "태블릿") {   /* 종이 답 문항 데이터 점검 */
    const r0 = await ev(() => { const mc = D.weak.items.filter((i) => i.kind === "mc");
      return { noBody: mc.filter((i) => !i.body || i.body.filter((l) => /^[①②③④⑤⑥]/.test(l)).length < 2).map((i) => i.id), cut: D.weak.items.filter((i) => /…$/.test(i.q)).map((i) => i.id) }; });
    ok("객관식 전부 보기 2개 이상", r0.noBody.length === 0, r0.noBody.join(","));
    ok("발문 잘림(…) 없음", r0.cut.length === 0, r0.cut.join(","));
  }

  /* 반복해서 틀린 조문 → 패널·함정 줄 강조 */
  await ev(() => document.querySelector('#p-weak [data-wksubj="all"]').click()); await sleep(300);
  await ev(() => document.querySelector("#p-weak .wk-rep .wk-link").click()); await sleep(900);
  const r1 = await ev(() => ({ open: !document.getElementById("pk").hidden, ti: document.getElementById("pk-ti").textContent,
    hit: document.querySelectorAll("#pk-body .pk-hit").length, split: document.body.classList.contains("pk-split") }));
  ok(`${tag} 반복 조문 → 패널·강조`, r1.open && r1.hit > 0, `${r1.ti} hit=${r1.hit}`);
  if (tag === "태블릿") ok("태블릿 가로는 나란히 보기(오른쪽)", r1.split);
  if (tag === "폰") ok("폰은 아래 패널", !r1.split && (await ev(() => { const p = document.querySelector("#pk .pk-pan").getBoundingClientRect(); return p.bottom >= innerHeight - 2 && p.top > 40; })));
  await ev(() => closePeek()); await sleep(200);
  ok(`${tag} 가로 넘침 없음`, await ev(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.close();
}
ok("페이지 오류 없음", errors.length === 0, errors.join(" | "));
console.log(res.join("\n"));
await browser.close();
process.exit(res.some((x) => x.startsWith("FAIL")) ? 1 : 0);
