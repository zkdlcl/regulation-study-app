import puppeteer from "puppeteer-core";
import { existsSync } from "fs";

/* 회독 현재 위치 막대: 문서 이름 + 장·절 빵부스러기, 스크롤에 따라 갱신, 다른 화면에는 안 보임 */
const chrome = process.env.CHROME_PATH
  || (existsSync("/opt/google/chrome/chrome") && "/opt/google/chrome/chrome")
  || (existsSync("/usr/bin/google-chrome") && "/usr/bin/google-chrome")
  || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const URL = "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: chrome, headless: "new", args: ["--no-sandbox"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const frames = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(w, h, scheme) {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  if (scheme) await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: scheme }]);
  await page.goto(URL, { waitUntil: "load" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "load" });
  await sleep(400);
  return page;
}
/* 제목이 막대 바로 위를 지나게 두 번 맞춘다(한 번은 막대가 붙기 전 위치) */
async function park(page, text) {
  for (let i = 0; i < 2; i++) {
    await page.evaluate((text) => {
      const el = [...document.querySelectorAll("#r-body [data-hl]")].find((h) => (h.dataset.t || "").includes(text));
      const bar = document.getElementById("r-crumb").getBoundingClientRect().bottom;
      window.scrollBy(0, el.getBoundingClientRect().top - bar + 12);
    }, text);
    await frames(page);
  }
  await sleep(80);
}
const crumb = (page) => page.evaluate(() => {
  const c = document.getElementById("r-crumb");
  const cs = getComputedStyle(c);
  const path = c.querySelector(".rc-path");
  const head = document.querySelector("header").getBoundingClientRect().bottom;
  const r = c.getBoundingClientRect();
  return {
    on: document.getElementById("p-read").classList.contains("on"),
    shown: c.getClientRects().length > 0,
    doc: (c.querySelector(".rc-doc") || {}).textContent || "",
    path: path ? path.textContent : "",
    text: c.textContent.replace(/\s+/g, " ").trim(),
    sticky: cs.position,
    ellipsis: path ? getComputedStyle(path).textOverflow : cs.textOverflow,
    nowrap: cs.whiteSpace,
    top: r.top, head, h: r.height,
    pageWide: document.documentElement.scrollWidth <= window.innerWidth + 1,
    bg: cs.backgroundColor,
  };
});

let page = await open(1280, 800, "light");
await page.evaluate(() => { R.law = "정관"; R.topic = "0"; R.mode = "0"; showTab("read"); });
await sleep(500);
await page.evaluate(() => window.scrollTo(0, 0));
await frames(page);
let c = await crumb(page);
ok("맨 위는 문서 이름만", c.shown && c.doc === "정관" && c.path === "", c.text);
ok("막대가 붙어 있다", c.sticky === "sticky" && c.h > 0 && c.h < 56, String(c.h));

await park(page, "제1절 전국대의원총회");
c = await crumb(page);
ok("장 > 절", c.doc === "정관" && /제2장 의결기관\s*>\s*제1절 전국대의원총회/.test(c.path), c.text);
ok("스크롤 중에도 머리줄 바로 아래", Math.abs(c.top - c.head) < 8, `top ${c.top} head ${c.head}`);

await park(page, "제2절 중앙위원회");
c = await crumb(page);
ok("다음 절로 바뀜", c.doc === "정관" && /제2장 의결기관\s*>\s*제2절 중앙위원회/.test(c.path) && !/전국대의원총회/.test(c.path), c.text);

await page.evaluate(() => { R.law = "조직법"; R.topic = "0"; drawRead(); window.scrollTo(0, 0); });
await frames(page); await sleep(200);
c = await crumb(page);
ok("다른 문서로 바꾸면 이름만", c.doc === "조직법" && c.path === "", c.text);
await park(page, "제3장 집행기관");
c = await crumb(page);
ok("절이 없는 장은 장만", c.doc === "조직법" && c.path === "제3장 집행기관", c.text);

await page.evaluate(() => showTab("today"));
await frames(page);
const hidden = await page.evaluate(() => document.getElementById("r-crumb").getClientRects().length === 0);
ok("다른 화면에서는 막대가 안 보임", hidden);
await page.evaluate(() => showTab("exam"));
await sleep(200);
ok("기출 화면에도 막대가 안 보임", await page.evaluate(() => document.getElementById("r-crumb").getClientRects().length === 0 && document.getElementById("p-exam").classList.contains("on")));

await page.close();

page = await open(390, 844, "light");
await page.evaluate(() => { R.law = "국제인도법"; R.topic = "0"; showTab("read"); });
await sleep(1200);
await park(page, "제2장 개전법과 교전법");
c = await crumb(page);
ok("폰에서 문서 이름과 장", c.doc === "국제인도법" && /제2장/.test(c.path), c.text);
ok("폰에서 말줄임·가로 넘침 없음", c.ellipsis === "ellipsis" && c.nowrap === "nowrap" && c.pageWide, JSON.stringify({ ellipsis: c.ellipsis, nowrap: c.nowrap, pageWide: c.pageWide }));
ok("폰에서도 머리줄 아래", Math.abs(c.top - c.head) < 8, `top ${c.top} head ${c.head}`);
await page.evaluate(() => showTab("bt"));
await sleep(200);
ok("폰 뻥뚫 화면에는 막대 없음", await page.evaluate(() => document.getElementById("r-crumb").getClientRects().length === 0));
await page.close();

page = await open(1180, 820, "dark");
await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; R.law = "정관"; R.topic = "0"; showTab("read"); });
await sleep(400);
await park(page, "제1절 전국대의원총회");
c = await crumb(page);
const ch = (c.bg.match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/) || c.bg.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/) || []).slice(1, 4).map(Number);
const darkBg = ch.length === 3 && ch.every((n) => (n <= 1 ? n : n / 255) < 0.35);
ok("어두운 화면에서도 장·절", c.doc === "정관" && /제1절 전국대의원총회/.test(c.path), c.text);
ok("어두운 화면 배경", darkBg, c.bg);
await page.close();

page = await open(1100, 800, "light");
await page.evaluate(() => { R.law = "유관법령"; R.topic = "0"; showTab("read"); });
await sleep(1500);
await page.evaluate(() => window.scrollTo(0, 0));
await frames(page);
c = await crumb(page);
ok("유관법령 맨 위는 묶음 이름", c.doc === "유관법령" && c.path === "", c.text);
await park(page, "개인정보 보호법");
c = await crumb(page);
ok("유관법령은 스크롤하면 그 법령 이름", c.doc === "개인정보 보호법" && c.path === "", c.text);
await page.close();

ok("브라우저 오류 없음", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(res.join("\n"));
process.exit(res.some((x) => x.startsWith("FAIL")) ? 1 : 0);
