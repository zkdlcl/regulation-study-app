import puppeteer from "puppeteer-core";

/* PWA 설치 요건 검증: 매니페스트(standalone·focus-existing·use-credentials), 아이콘 3종, 최소 sw.js 등록 */
const URL = process.env.TEST_URL || "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);

try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });

  await page.goto(URL, { waitUntil: "networkidle0" });
  const cdp = await page.createCDPSession();
  const mf = await cdp.send("Page.getAppManifest");
  ok("CDP 매니페스트 로드·오류 없음", Boolean(mf.url) && (!mf.errors || mf.errors.length === 0), JSON.stringify(mf.errors || []));

  const info = await page.evaluate(async () => {
    const link = document.querySelector('link[rel="manifest"]');
    const mRes = await fetch("/manifest.webmanifest");
    const m = await mRes.json();
    const icons = [];
    for (const ic of m.icons || []) {
      const r = await fetch(ic.src);
      const blob = await r.blob();
      const bmp = await createImageBitmap(blob);
      icons.push({ src: ic.src, ok: r.ok, w: bmp.width, h: bmp.height, purpose: ic.purpose });
      bmp.close();
    }
    let sw = null;
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.ready;
      sw = { scope: reg.scope, state: reg.active ? reg.active.state : null };
    }
    return {
      href: link?.getAttribute("href"),
      crossOrigin: link?.crossOrigin,
      display: m.display,
      startUrl: m.start_url,
      scope: m.scope,
      clientMode: m.launch_handler?.client_mode,
      icons,
      sw,
    };
  });

  ok("manifest 링크 crossorigin=use-credentials", info.href === "/manifest.webmanifest" && info.crossOrigin === "use-credentials", JSON.stringify({ href: info.href, crossOrigin: info.crossOrigin }));
  ok("standalone + focus-existing 설정", info.display === "standalone" && info.startUrl === "/" && info.scope === "/" && info.clientMode === "focus-existing", JSON.stringify(info));
  ok("아이콘 3종(192·512·maskable 512) 로드 및 해상도 일치", info.icons.length === 3 && info.icons[0].ok && info.icons[0].w === 192 && info.icons[1].ok && info.icons[1].w === 512 && info.icons[2].ok && info.icons[2].w === 512 && info.icons[2].purpose === "maskable", JSON.stringify(info.icons));
  ok("서비스 워커(/sw.js) 활성화", Boolean(info.sw && info.sw.state === "activated" && info.sw.scope.endsWith("/")), JSON.stringify(info.sw));
  const real = errors.filter((e) => !/favicon/.test(e));
  ok("브라우저 오류 없음", real.length === 0, real.join(" | "));
} finally {
  await browser.close();
}

console.log(res.join("\n"));
process.exit(res.some((r) => r.startsWith("FAIL")) ? 1 : 0);
