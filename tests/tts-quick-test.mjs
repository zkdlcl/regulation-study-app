import puppeteer from "puppeteer-core";

/* 오늘 탭 1탭 바로 듣기(now-tts) + 규정 전환 + PWA 숏컷(?tts=...) 검증 */
const URL = process.env.TEST_URL || "http://localhost:8765/index.html";
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: "new",
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"]
});
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clickVis = async (sel) => {
  await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: "center", behavior: "instant" }), sel);
  await sleep(100);
  await page.click(sel);
};
const waitPlay = async (ms = 3000) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await page.evaluate(() => !TTS.A.paused && TTS.A.currentTime > 0)) return true;
    await sleep(150);
  }
  return false;
};

let page;
try {
  page = await browser.newPage();
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  await page.setViewport({ width: 390, height: 844 });
  await page.goto(URL, { waitUntil: "load" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "load" });
  await sleep(600);

  const init = await page.evaluate(() => {
    const btns = [...document.querySelectorAll("#p-today .now-tts [data-tts-go]")];
    return {
      laws: btns.map((b) => b.dataset.ttsGo),
      texts: btns.map((b) => b.textContent.trim()),
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
      fabHidden: document.getElementById("tts-fab")?.hidden !== false,
    };
  });
  ok("오늘 탭 바로 듣기 칩(국제인도법 우선) + 넘침 없음", init.laws[0] === "국제인도법" && init.laws.includes("보수운영규정") && !init.overflow && init.fabHidden, JSON.stringify(init));

  // 1탭: 국제인도법 즉시 재생 (오늘 탭 유지)
  await clickVis('#p-today [data-tts-go="국제인도법"]');
  await waitPlay();
  const s1 = await page.evaluate(() => ({
    tab: document.getElementById("p-today").classList.contains("on"),
    open: !document.getElementById("tts-bar").hidden,
    law: TTS.st.law,
    playing: !TTS.A.paused && TTS.A.currentTime > 0,
    src: TTS.A.src,
    file: (((D.tts || {})[TTS.st.law] || {}).tracks || [])[TTS.st.ti]?.file || "",
    pressed: document.querySelector('#p-today [data-tts-go="국제인도법"]')?.getAttribute("aria-pressed"),
  }));
  ok("국제인도법 1탭 즉시 재생(오늘 탭 유지·플레이어 오픈)", s1.tab && s1.open && s1.law === "국제인도법" && s1.playing && (s1.src.includes("/ihl/") || (s1.src.startsWith("blob:") && s1.file.includes("ihl/"))) && s1.pressed === "true", JSON.stringify(s1));
  await page.screenshot({ path: "tests/tts-quick-mobile.png" });

  // 재클릭: 일시정지 토글
  await clickVis('#p-today [data-tts-go="국제인도법"]');
  await sleep(250);
  const s2 = await page.evaluate(() => ({
    paused: TTS.A.paused,
    pressed: document.querySelector('#p-today [data-tts-go="국제인도법"]')?.getAttribute("aria-pressed"),
  }));
  ok("같은 칩 재클릭 → 일시정지 토글", s2.paused && s2.pressed === "false", JSON.stringify(s2));

  // 다른 규정 1탭 전환: 보수운영규정
  await clickVis('#p-today [data-tts-go="보수운영규정"]');
  await waitPlay();
  const s3 = await page.evaluate(() => ({
    law: TTS.st.law,
    playing: !TTS.A.paused && TTS.A.currentTime > 0,
    src: TTS.A.src,
    file: (((D.tts || {})[TTS.st.law] || {}).tracks || [])[TTS.st.ti]?.file || "",
    pressed: document.querySelector('#p-today [data-tts-go="보수운영규정"]')?.getAttribute("aria-pressed"),
  }));
  ok("보수운영규정 칩 클릭 → 즉시 음원 전환·재생", s3.law === "보수운영규정" && s3.playing && (s3.src.includes("/compensation/") || (s3.src.startsWith("blob:") && s3.file.includes("compensation/"))) && s3.pressed === "true", JSON.stringify(s3));

  // 닫고 다시 국제인도법 전환 시 st.ti 초기화 확인
  await page.click('#tts-bar [data-t="close"]');
  await sleep(200);
  await clickVis('#p-today [data-tts-go="국제인도법"]');
  await waitPlay();
  const s4 = await page.evaluate(() => ({
    law: TTS.st.law,
    src: TTS.A.src,
    file: (((D.tts || {})[TTS.st.law] || {}).tracks || [])[TTS.st.ti]?.file || "",
    playing: !TTS.A.paused,
  }));
  ok("닫은 뒤 다른 규정 칩 전환 시 음원 혼선 없음", s4.law === "국제인도법" && s4.playing && (s4.src.includes("/ihl/") || (s4.src.startsWith("blob:") && s4.file.includes("ihl/"))), JSON.stringify(s4));

  // PWA 숏컷 쿼리(?tts=국제인도법) 진입 확인
  await page.goto(URL + "?tts=" + encodeURIComponent("국제인도법"), { waitUntil: "load" });
  await sleep(1400);
  const s5 = await page.evaluate(() => ({
    open: !document.getElementById("tts-bar").hidden,
    law: TTS.st.law,
    search: location.search,
  }));
  ok("PWA 숏컷(?tts=국제인도법) 진입 → 플레이어 자동 오픈·쿼리 정리", s5.open && s5.law === "국제인도법" && s5.search === "", JSON.stringify(s5));

  ok("페이지 오류(pageerror) 0건", errors.length === 0, errors.join(" | "));
} finally {
  await browser.close();
}

console.log(res.join("\n"));
process.exit(res.some((r) => r.startsWith("FAIL")) ? 1 : 0);
