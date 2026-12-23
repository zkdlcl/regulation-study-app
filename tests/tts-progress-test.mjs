import puppeteer from "puppeteer-core";

/* 듣기 기록: 끝까지 들은 편만 횟수 +1, 편마다 멈춘 자리에서 이어 듣기, 기기 저장소가 비워져도 학습 기록(S.tts)에서 복원, 칩·머리 표시 */
const URL = process.env.TEST_URL || "http://localhost:8765/index.html";
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: "new", args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
page.on("pageerror", (e) => errors.push(e.message));
await page.setViewport({ width: 390, height: 844 });
await page.goto(URL, { waitUntil: "load" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "load" }); await sleep(600);
const ev = (f, ...a) => page.evaluate(f, ...a);
const LAW = "국제인도법";
const openLaw = async () => { await ev((l) => { R.law = l; R.topic = "0"; showTab("read"); drawRead(); }, LAW); await sleep(1200); };
/* 테스트 서버는 Range 를 주지 않아 직접 currentTime 을 바꾸면 처음으로 돌아간다 → 탐색 막대로 옮긴다(앱이 통째로 받아 재생) */
const seekTo = async (t) => { await ev((t) => { const s = document.querySelector("#tts-seek"); s.value = t; s.dispatchEvent(new Event("input")); }, t); for (let k = 0; k < 40; k++){ await sleep(250); if (await ev((t) => Math.abs(TTS.A.currentTime - t) < 6 && TTS.A.readyState >= 2, t)) break; } };
const key = (i) => ev((l, i) => D.tts[l].tracks[i].file.split("/").pop().replace(/\.mp3$/, ""), LAW, i);

await openLaw();
ok("처음엔 듣기 기록·머리 표시 없음", await ev(() => !S.tts && !document.querySelector("#r-body .tts-b")));
await page.click("#tts-fab"); await sleep(1500);
const i0 = await ev(() => TTS.st.ti), k0 = await key(i0);
await seekTo(40); await sleep(700);
await ev(() => TTS.A.pause()); await sleep(300);
const r1 = await ev((l, k) => S.tts && S.tts[l] && { cur: S.tts[l].cur, t: (S.tts[l].tr[k] || {}).t, n: (S.tts[l].tr[k] || {}).n }, LAW, k0);
ok("멈추면 자리가 학습 기록에 남음", r1 && r1.cur === k0 && r1.t >= 39 && r1.t <= 45 && !r1.n, JSON.stringify(r1));
ok("저장된 학습 기록에도 들어감", await ev((l) => !!JSON.parse(localStorage.getItem(KEY)).tts[l], LAW));

/* 다른 편으로 갔다가 돌아오면 멈춘 자리부터 */
await page.click('#tts-bar [data-t="list"]'); await sleep(200);
const j = await ev((l, i) => D.tts[l].tracks.findIndex((t, k) => k !== i && t.kind === D.tts[l].tracks[i].kind), LAW, i0);
ok("듣다 만 편에 % 표시", await ev((i) => /\d+%/.test(document.querySelector(`#tts-list [data-tti="${i}"] .tts-p`)?.textContent || ""), i0));
await page.click(`#tts-list [data-tti="${j}"]`); await sleep(1200);
ok("다른 편은 처음부터", await ev((j) => TTS.st.ti === j && TTS.A.currentTime < 5, j));
await page.click(`#tts-list [data-tti="${i0}"]`); await sleep(1500);
ok("돌아오면 멈춘 자리부터 이어 들음", await ev((i) => TTS.st.ti === i && TTS.A.currentTime >= 38, i0), await ev(() => TTS.A.currentTime));
await page.click(`#tts-list [data-tti="${i0}"]`); await sleep(600);
ok("듣던 편을 다시 누르면 처음부터", await ev(() => TTS.A.currentTime < 5));

/* 끝까지 들으면 횟수 +1, 건너뛰기는 세지 않음 */
await seekTo(await ev((l) => Math.floor(D.tts[l].tracks[TTS.st.ti].sec - 3), LAW)); await ev(() => TTS.A.play()); await sleep(6000);
const r2 = await ev((l, k) => S.tts[l].tr[k], LAW, k0);
ok("끝까지 들으면 1회, 자리는 처음으로", r2.n === 1 && r2.t === 0 && r2.d > 0, JSON.stringify(r2));
ok("다음 편으로 넘어감", await ev((i) => TTS.st.ti === i + 1, i0));
ok("칩에 ✓1 · 묶음에 들은 편 수", await ev((i) => document.querySelector(`#tts-list [data-tti="${i}"] .tts-n`)?.textContent === "✓1" && /1\/\d+/.test(document.querySelector(`#tts-list [data-tti="${i}"]`).closest(".tts-g").querySelector("span small").textContent), i0));
ok("플레이어에 이 편 횟수와 다 들은 편 수", /✓\d|\d+\/\d+편/.test(await ev(() => document.querySelector("#tts-time").textContent)) && /1\/\d+편/.test(await ev(() => document.querySelector("#tts-time").textContent)), await ev(() => document.querySelector("#tts-time").textContent));
ok("해설 음원은 조문 머리에 표시를 붙이지 않음", await ev((l) => Object.keys(TTS.heard(l)).length === 0 && !document.querySelector("#r-body .tts-b"), LAW));
const n1 = await ev((l) => Object.values(S.tts[l].tr).reduce((a, r) => a + (r.n || 0), 0), LAW);
await page.click('#tts-bar [data-t="next"]'); await sleep(400);
ok("건너뛰기는 횟수에 넣지 않음", (await ev((l) => Object.values(S.tts[l].tr).reduce((a, r) => a + (r.n || 0), 0), LAW)) === n1);

/* 기기 저장소(이어 듣기 자리)가 비워져도 학습 기록에서 이어 듣는다 */
const kj = await key(j);
await page.click(`#tts-list [data-tti="${j}"]`); await sleep(1200);
await seekTo(25); await sleep(900);
await page.click('#tts-bar [data-t="close"]'); await sleep(400);
const saved = await ev(() => localStorage.getItem(KEY));
await ev(() => localStorage.clear()); await ev((s) => localStorage.setItem(KEY, s), saved);
await page.reload({ waitUntil: "load" }); await sleep(700);
await openLaw();
await page.click("#tts-fab"); await sleep(1800);
ok("저장소가 비워져도 듣던 편·자리에서 이어 들음", await ev((j) => TTS.st.ti === j && TTS.A.currentTime >= 23, j), await ev(() => `${TTS.st.ti} ${TTS.A.currentTime}`) + ` want ${j} ${kj}`);
await ev(() => TTS.A.pause()); await page.click('#tts-bar [data-t="close"]'); await sleep(300);
/* 원문 음원(조문 번호가 있는 규정): 다 들은 편의 조문 머리에 '듣기 1' */
await ev(() => { const t = D.tts["보수운영규정"].tracks[0]; S.tts["보수운영규정"] = { tr: { [t.file.split("/").pop().replace(/\.mp3$/, "")]: { n: 2, t: 0 } } }; R.law = "보수운영규정"; R.topic = "0"; showTab("read"); drawRead(); });
await sleep(1000);
const hb = await ev(() => ({ n: Object.keys(TTS.heard("보수운영규정")).length, b: [...document.querySelectorAll("#r-body .tts-b")].map((e) => e.textContent) }));
ok("원문 음원: 다 들은 편의 조문 머리에 '듣기 2'", hb.n > 0 && hb.b.length === hb.n && hb.b.every((x) => x === "듣기 2"), JSON.stringify(hb).slice(0, 80));
ok("페이지 오류 없음", errors.length === 0, errors.join(" / "));
console.log(res.join("\n"));
await browser.close();
