import puppeteer from "puppeteer-core";

/* TTS 라디오 5대 기능 + 보수·인사 세분화 + podcast 트랙 검증 */
const URL = process.env.TEST_URL || "http://localhost:8765/index.html";
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: "new",
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"]
});
const res = [], errors = [];
const ok = (n, c, x = "") => res.push(`${c ? "PASS" : "FAIL"}  ${n} ${x}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const waitPlay = async (page, ms = 3500) => {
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
  await page.setViewport({ width: 1180, height: 820 });
  await page.goto(URL, { waitUntil: "load" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "load" });
  await sleep(600);

  // 1. 매니페스트 구조 검증 (보수 18트랙, 인사 18트랙, 여비 10트랙, end 필드, 팟캐스트)
  const meta = await page.evaluate(() => {
    const comp = D.tts["보수운영규정"];
    const pers = D.tts["인사관리시행규칙"];
    const trav = D.tts["여비규정"];
    return {
      compLen: comp?.tracks.length || 0,
      compLaw: comp?.tracks.filter((t) => t.kind === "law").length || 0,
      compQa: comp?.tracks.filter((t) => t.kind === "qa").length || 0,
      compPod: comp?.tracks.filter((t) => t.kind === "podcast").length || 0,
      compHasEnd: comp?.tracks.every((t) => t.marks.every((m) => typeof m.end === "number" && m.end >= m.t)) || false,
      persLen: pers?.tracks.length || 0,
      persLaw: pers?.tracks.filter((t) => t.kind === "law").length || 0,
      persQa: pers?.tracks.filter((t) => t.kind === "qa").length || 0,
      persHasEnd: pers?.tracks.every((t) => t.marks.every((m) => typeof m.end === "number" && m.end >= m.t)) || false,
      travLen: trav?.tracks.length || 0,
      travLaw: trav?.tracks.filter((t) => t.kind === "law").length || 0,
      travQa: trav?.tracks.filter((t) => t.kind === "qa").length || 0,
      travHasEnd: trav?.tracks.every((t) => t.marks.every((m) => typeof m.end === "number" && m.end >= m.t)) || false,
    };
  });
  ok("보수운영규정 18트랙(원문9+Q&A8+팟캐스트1) + end 필드", meta.compLen === 18 && meta.compLaw === 9 && meta.compQa === 8 && meta.compPod === 1 && meta.compHasEnd, JSON.stringify(meta));
  ok("인사관리시행규칙 18트랙(원문9+Q&A9) + end 필드", meta.persLen === 18 && meta.persLaw === 9 && meta.persQa === 9 && meta.persHasEnd, JSON.stringify(meta));
  ok("여비규정 10트랙(원문5+Q&A5) + end 필드", meta.travLen === 10 && meta.travLaw === 5 && meta.travQa === 5 && meta.travHasEnd, JSON.stringify(meta));

  // 2. 오늘 탭에 4개 규정(국제인도법·보수운영규정·인사관리시행규칙·여비규정) + 팟캐스트 표식
  const quick = await page.evaluate(() => {
    const btns = [...document.querySelectorAll("#p-today .now-tts [data-tts-go]")];
    const compBtn = btns.find((b) => b.dataset.ttsGo === "보수운영규정");
    return {
      laws: btns.map((b) => b.dataset.ttsGo),
      compHasMic: !!compBtn && compBtn.textContent.includes("🎙"),
    };
  });
  ok("오늘 탭 4개 규정 노출 + 보수 팟캐스트 🎙 표식", quick.laws.includes("보수운영규정") && quick.laws.includes("인사관리시행규칙") && quick.laws.includes("여비규정") && quick.compHasMic, JSON.stringify(quick));

  // 3. 보수운영규정 회독 열기 + 듣기 시작 + 실시간 하이라이트(.tts-cur)
  await page.evaluate(() => { R.law = "보수운영규정"; R.topic = "0"; showTab("read"); drawRead(); });
  await sleep(700);
  await page.click("#tts-fab");
  await waitPlay(page);
  await sleep(500);
  const hl1 = await page.evaluate(() => ({
    cur: document.querySelector("#r-body .art.tts-cur")?.id || "",
    followPressed: document.querySelector('#tts-bar [data-t="follow"]')?.getAttribute("aria-pressed"),
  }));
  ok("회독 실시간 조문 하이라이트(.tts-cur) + Follow 기본 ON", hl1.cur.startsWith("a-보수운영규정:") && hl1.followPressed === "true", JSON.stringify(hl1));

  // 4. Follow 토글, Loop 토글, Sleep 타이머 순환
  await page.click('#tts-bar [data-t="follow"]');
  await page.click('#tts-bar [data-t="loop"]');
  await page.click('#tts-bar [data-t="sleep"]');
  await sleep(100);
  const s1 = await page.evaluate(() => ({
    follow: TTS.st.follow,
    loop: TTS.st.loop,
    sleepMode: TTS.st.sleep.mode,
    sleepTxt: document.querySelector("#tts-sleep-t")?.textContent,
  }));
  ok("Follow·Loop·Sleep(15m) 토글 동작", s1.follow === false && s1.loop === true && s1.sleepMode === 15 && s1.sleepTxt === "15m", JSON.stringify(s1));
  await page.click('#tts-bar [data-t="sleep"]'); // 30
  await page.click('#tts-bar [data-t="sleep"]'); // 60
  await page.click('#tts-bar [data-t="sleep"]'); // -1 (편 끝)
  const sEnd = await page.evaluate(() => ({ mode: TTS.st.sleep.mode, txt: document.querySelector("#tts-sleep-t")?.textContent }));
  ok("슬립 타이머 편 끝(-1) 순환", sEnd.mode === -1 && sEnd.txt === "끝", JSON.stringify(sEnd));
  await page.click('#tts-bar [data-t="sleep"]'); // 0 (꺼짐)
  await page.click('#tts-bar [data-t="loop"]');  // OFF

  // 5. +10s / -10s 점프
  const beforeJump = await page.evaluate(() => TTS.A.currentTime);
  await page.click('#tts-bar [data-t="fwd10"]');
  await sleep(500);
  const afterFwd = await page.evaluate(() => TTS.A.currentTime);
  await page.click('#tts-bar [data-t="back10"]');
  await sleep(500);
  const afterBack = await page.evaluate(() => TTS.A.currentTime);
  ok("+10s / -10s 점프 동작", afterFwd > beforeJump + 5 && afterBack < afterFwd - 5, `${beforeJump.toFixed(1)} -> ${afterFwd.toFixed(1)} -> ${afterBack.toFixed(1)}`);

  // 6. 목록 열기 → 기출 빈출 가상 라디오 큐 진입·이동
  await page.click('#tts-bar [data-t="list"]');
  await sleep(150);
  const listInfo = await page.evaluate(() => ({
    groups: [...document.querySelectorAll("#tts-list .tts-g > span")].map((e) => e.firstChild.textContent),
    hotBtn: document.querySelector('#tts-list [data-vq="hot"]')?.textContent.trim(),
    weakBtn: document.querySelector('#tts-list [data-vq="weak"]')?.textContent.trim(),
  }));
  ok("목록 3묶음(원문·Q&A·팟캐스트) + 맞춤 라디오 칩", listInfo.groups.join() === "원문,Q&A,팟캐스트" && /기출 빈출/.test(listInfo.hotBtn || ""), JSON.stringify(listInfo));
  await page.click('#tts-list [data-vq="hot"]');
  await waitPlay(page);
  await sleep(400);
  const vq1 = await page.evaluate(() => ({ mode: TTS.st.vq?.mode, idx: TTS.st.vq?.idx, now: document.querySelector("#tts-now")?.textContent }));
  await page.click('#tts-bar [data-t="next"]');
  await waitPlay(page);
  await sleep(400);
  const vq2 = await page.evaluate(() => ({ idx: TTS.st.vq?.idx, now: document.querySelector("#tts-now")?.textContent }));
  ok("기출 빈출 가상 라디오 큐 진입·다음 이동", vq1.mode === "hot" && vq1.idx === 0 && /^\[기출 1\//.test(vq1.now || "") && vq2.idx === 1 && /^\[기출 2\//.test(vq2.now || ""), JSON.stringify({ vq1, vq2 }));

  // 7. 팟캐스트 트랙 선택 → 가상 큐 해제 & 재생
  await page.evaluate(() => { if (!TTS.st.list) TTS.act("list"); });
  await sleep(150);
  const podIdx = await page.evaluate(() => D.tts["보수운영규정"].tracks.findIndex((t) => t.kind === "podcast"));
  await page.click(`#tts-list [data-tti="${podIdx}"]`);
  await waitPlay(page);
  const podState = await page.evaluate(() => ({
    vqCleared: TTS.st.vq === null,
    playing: !TTS.A.paused && TTS.A.currentTime > 0,
    file: D.tts["보수운영규정"].tracks[TTS.st.ti]?.file || "",
    now: document.querySelector("#tts-now")?.textContent || "",
  }));
  ok("팟캐스트 트랙 전환·재생 + 가상 큐 해제", podState.vqCleared && podState.playing && podState.file.includes("podcast_15_family.mp3"), JSON.stringify(podState));
  await page.screenshot({ path: "tests/tts-radio-tablet.png" });

  // 8. 모바일(390px) 가로 넘침 0 검증 + 인사관리시행규칙 전환
  await page.setViewport({ width: 390, height: 844 });
  await sleep(250);
  const mob = await page.evaluate(() => ({
    barOverflow: document.querySelector("#tts-bar").scrollWidth > innerWidth + 1,
    docOverflow: document.documentElement.scrollWidth > innerWidth + 1,
  }));
  ok("폰 너비(390px) 플레이어·문서 가로 넘침 없음", !mob.barOverflow && !mob.docOverflow, JSON.stringify(mob));
  await page.screenshot({ path: "tests/tts-radio-phone.png" });

  await page.click('#tts-bar [data-t="close"]');
  await page.evaluate(() => { R.law = "인사관리시행규칙"; R.topic = "0"; showTab("read"); drawRead(); });
  await sleep(500);
  await page.click("#tts-fab");
  await waitPlay(page);
  const pers = await page.evaluate(() => ({
    law: TTS.st.law,
    playing: !TTS.A.paused && TTS.A.currentTime > 0,
    now: document.querySelector("#tts-now")?.textContent || "",
  }));
  ok("인사관리시행규칙 라디오 재생", pers.law === "인사관리시행규칙" && pers.playing && pers.now.length > 0, JSON.stringify(pers));

  // 9. 여비규정 회독 전환 → 재생 + 실시간 하이라이트 + 기출 빈출 가상 라디오 큐 진입
  await page.click('#tts-bar [data-t="close"]');
  await page.evaluate(() => { R.law = "여비규정"; R.topic = "0"; showTab("read"); drawRead(); });
  await sleep(500);
  await page.click("#tts-fab");
  await waitPlay(page);
  await sleep(400);
  const trav = await page.evaluate(() => ({
    law: TTS.st.law,
    playing: !TTS.A.paused && TTS.A.currentTime > 0,
    cur: document.querySelector("#r-body .art.tts-cur")?.id || "",
    now: document.querySelector("#tts-now")?.textContent || "",
  }));
  ok("여비규정 라디오 재생 + 실시간 하이라이트", trav.law === "여비규정" && trav.playing && trav.cur.startsWith("a-여비규정:") && trav.now.length > 0, JSON.stringify(trav));
  await page.click('#tts-bar [data-t="list"]');
  await sleep(150);
  await page.click('#tts-list [data-vq="hot"]');
  await waitPlay(page);
  await sleep(400);
  const travVq = await page.evaluate(() => ({
    mode: TTS.st.vq?.mode,
    idx: TTS.st.vq?.idx,
    now: document.querySelector("#tts-now")?.textContent || "",
  }));
  ok("여비규정 기출 빈출 가상 라디오 큐 진입", travVq.mode === "hot" && travVq.idx === 0 && /^\[기출 1\//.test(travVq.now), JSON.stringify(travVq));

  ok("페이지 오류(pageerror) 0건", errors.length === 0, errors.join(" | "));
} finally {
  await browser.close();
}

console.log(res.join("\n"));
process.exit(res.some((r) => r.startsWith("FAIL")) ? 1 : 0);
