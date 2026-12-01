import puppeteer from "puppeteer-core";

/* 약점 탭: 조문 이름·함정 칩을 누르면 참조 패널에 원문이 열리고 함정 원래 낱말 줄이 강조되는지 (태블릿 가로 = 오른쪽 패널, 폰 = 아래 패널) */
const URL = "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const [tag, w, h] of [["태블릿", 1280, 800], ["폰", 390, 844]]) {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: w, height: h });
  await page.goto(URL, { waitUntil: "load" }); await sleep(1500);
  const ev = (f, ...a) => page.evaluate(f, ...a);
  await ev(() => showTab("weak")); await sleep(400);

  if (tag === "태블릿") {   /* 약점 DB 의 모든 조문이 원문에서 찾아지는지 */
    const miss = await ev(async () => {
      const out = [];
      for (const it of D.weak.items) {
        const b = document.createElement("button"); b.dataset.wkart = JSON.stringify([it.law, it.art, []]);
        const [law, no] = JSON.parse(b.dataset.wkart).slice(0, 2);
        const m = String(no).match(/^제(\d+)조(?:의(\d+))?$/), key = m ? m[1] + (m[2] ? "의" + m[2] : "") : no;
        if (!(await artLookup(law, key))) out.push(law + " " + no);
      }
      return [...new Set(out)];
    });
    ok("약점 DB 조문 전부 원문에서 찾음", miss.length === 0, miss.join(", "));
  }

  /* 객관식 카드는 보기까지 보인다(발문만 있어 '가짜 문제'처럼 보이던 것) */
  if (tag === "태블릿") {
    const r0 = await ev(() => { const mc = D.weak.items.filter((i) => i.kind === "mc");
      const noBody = mc.filter((i) => !i.body || i.body.filter((l) => /^[①②③④⑤⑥]/.test(l)).length < 2).map((i) => i.id);
      const cut = D.weak.items.filter((i) => /…$/.test(i.q)).map((i) => i.id);
      const card = [...document.querySelectorAll("#p-weak .wk-card")].find((c) => c.querySelector(".wk-opts"));
      return { n: mc.length, noBody, cut, opts: card ? card.querySelectorAll(".wk-o").length : 0, ok: card ? card.querySelectorAll(".wk-o.ok").length : 0 }; });
    ok("객관식 전부 보기 2개 이상", r0.n > 0 && r0.noBody.length === 0, r0.noBody.join(","));
    ok("발문 잘림(…) 없음", r0.cut.length === 0, r0.cut.join(","));
    ok("카드에 보기·정답 표시", r0.opts >= 2 && r0.ok >= 1, JSON.stringify(r0));
  }
  const n = await ev(() => document.querySelectorAll("#p-weak .wk-rep .wk-link").length);
  ok(`${tag} 반복 조문 링크 있음`, n > 0, String(n));
  await ev(() => document.querySelector("#p-weak .wk-rep .wk-link").click()); await sleep(900);
  const r1 = await ev(() => ({ open: !document.getElementById("pk").hidden, ti: document.getElementById("pk-ti").textContent,
    want: document.querySelector("#p-weak .wk-rep .wk-link b").textContent, hit: document.querySelectorAll("#pk-body .pk-hit").length,
    split: document.body.classList.contains("pk-split"), body: document.querySelector("#pk-body .pk-art")?.textContent.length || 0 }));
  ok(`${tag} 반복 조문 → 패널 열림`, r1.open && r1.body > 20, r1.ti);
  ok(`${tag} 패널 제목이 그 조문`, r1.ti.includes(r1.want.replace(/^\S+ /, "").replace(/제(\d+)조/, "제$1조")), `${r1.want} / ${r1.ti}`);
  ok(`${tag} 함정 원래 낱말 줄 강조`, r1.hit > 0, String(r1.hit));
  if (tag === "태블릿") ok("태블릿 가로는 나란히 보기(오른쪽)", r1.split);
  if (tag === "폰") ok("폰은 아래 패널(나란히 아님)", !r1.split && (await ev(() => { const p = document.querySelector("#pk .pk-pan").getBoundingClientRect(); return p.bottom >= innerHeight - 2 && p.top > 40; })));
  await ev(() => closePeek()); await sleep(200);

  /* 문항 카드의 조문 버튼 (국제인도법 절 포함) */
  const ihl = await ev(() => { const b = [...document.querySelectorAll("#p-weak .wk-card .wk-art")].find((x) => JSON.parse(x.dataset.wkart)[0] === "국제인도법"); if (b) b.click(); return !!b; });
  await sleep(900);
  if (ihl) {
    const r2 = await ev(() => ({ open: !document.getElementById("pk").hidden, ti: document.getElementById("pk-ti").textContent, miss: /찾지 못했습니다/.test(document.getElementById("pk-body").textContent) }));
    ok(`${tag} 카드(국제인도법 절) → 패널`, r2.open && !r2.miss, r2.ti);
    await ev(() => closePeek()); await sleep(200);
  }
  /* 함정 칩 하나 → 그 낱말만 강조 */
  await ev(() => document.querySelector("#p-weak .wk-rep button.wk-trap").click()); await sleep(900);
  const r3 = await ev(() => ({ open: !document.getElementById("pk").hidden, hit: document.querySelectorAll("#pk-body .pk-hit").length }));
  ok(`${tag} 함정 칩 → 패널·강조`, r3.open && r3.hit > 0, String(r3.hit));
  await ev(() => closePeek()); await sleep(200);
  ok(`${tag} 가로 넘침 없음`, await ev(() => document.documentElement.scrollWidth <= innerWidth + 1));
  if (tag === "폰") await page.screenshot({ path: "weak-db-phone.png" });
  await page.close();
}
ok("페이지 오류 없음", errors.length === 0, errors.join(" | "));
console.log(res.join("\n"));
await browser.close();
process.exit(res.some((x) => x.startsWith("FAIL")) ? 1 : 0);
