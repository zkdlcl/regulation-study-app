import puppeteer from "puppeteer-core";

/* 공통 스모크: 페이지가 뜨고, 모든 탭 패널이 열리고, 스크립트 오류가 없다. tools/rt.py 가 항상 함께 돌린다(약 5초) */
const URL = "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(e.message));
for (const [w, h] of [[1180, 820], [390, 844]]){
  await page.setViewport({ width: w, height: h });
  await page.goto(URL, { waitUntil: "load" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "load" });
  await new Promise((r) => setTimeout(r, 400));
  const ids = await page.evaluate(() => [...document.querySelectorAll("#tabs .tab")].map((t) => t.dataset.id));
  ok(`${w}px 탭 목록`, ids.length >= 5, ids.join(","));
  const bad = await page.evaluate((ids) => ids.filter((id) => { try { showTab(id); } catch (e) { return true; } const p = document.getElementById("p-" + id); return p && !p.classList.contains("on"); }), ids);
  ok(`${w}px 모든 탭 패널 열림`, bad.length === 0, bad.join(","));
  ok(`${w}px 가로 넘침 없음`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
}
ok("브라우저 오류 없음", errors.length === 0, errors.slice(0, 3).join(" | "));
await browser.close();
console.log(res.join("\n"));
