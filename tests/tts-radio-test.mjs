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

  // 1. 매니페스트 구조 검증 (보수 18, 인사 18, 여비 10, 재무 20, 감사 12, end 필드, 팟캐스트)
  const meta = await page.evaluate(() => {
    const info = (law) => {
      const m = D.tts[law];
      return {
        len: m?.tracks.length || 0,
        law: m?.tracks.filter((t) => t.kind === "law").length || 0,
        qa: m?.tracks.filter((t) => t.kind === "qa").length || 0,
        pod: m?.tracks.filter((t) => t.kind === "podcast").length || 0,
        hasEnd: m?.tracks.every((t) => t.marks.every((k) => typeof k.end === "number" && k.end >= k.t)) || false,
      };
    };
    return {
      comp: info("보수운영규정"),
      pers: info("인사관리시행규칙"),
      trav: info("여비규정"),
      fin: info("재무규정"),
      aud: info("감사운영규정"),
    };
  });
  ok("보수운영규정 18트랙(원문9+Q&A8+팟캐스트1) + end 필드", meta.comp.len === 18 && meta.comp.law === 9 && meta.comp.qa === 8 && meta.comp.pod === 1 && meta.comp.hasEnd, JSON.stringify(meta.comp));
  ok("인사관리시행규칙 18트랙(원문9+Q&A9) + end 필드", meta.pers.len === 18 && meta.pers.law === 9 && meta.pers.qa === 9 && meta.pers.hasEnd, JSON.stringify(meta.pers));
  ok("여비규정 10트랙(원문5+Q&A5) + end 필드", meta.trav.len === 10 && meta.trav.law === 5 && meta.trav.qa === 5 && meta.trav.hasEnd, JSON.stringify(meta.trav));
  ok("재무규정 20트랙(원문12+Q&A7+팟캐스트1) + end 필드", meta.fin.len === 20 && meta.fin.law === 12 && meta.fin.qa === 7 && meta.fin.pod === 1 && meta.fin.hasEnd, JSON.stringify(meta.fin));
  ok("감사운영규정 12트랙(원문6+Q&A5+팟캐스트1) + end 필드", meta.aud.len === 12 && meta.aud.law === 6 && meta.aud.qa === 5 && meta.aud.pod === 1 && meta.aud.hasEnd, JSON.stringify(meta.aud));

  // 2. 오늘 탭에 4개 묶음(국제인도법·재무·여비·감사 세트·보수·인사) 노출 + 팟캐스트 🎙 표식
  const quick = await page.evaluate(() => {
    const btns = [...document.querySelectorAll("#p-today .now-tts [data-tts-go]")];
    const hasMic = (law) => {
      const b = btns.find((x) => x.dataset.ttsGo === law);
      return !!b && b.textContent.includes("🎙");
    };
    const setBtn = btns.find((x) => x.dataset.ttsGo === "재무·여비·감사");
    return {
      laws: btns.map((b) => b.dataset.ttsGo),
      setText: setBtn ? setBtn.textContent.trim() : "",
      compMic: hasMic("보수운영규정"),
      setMic: hasMic("재무·여비·감사"),
    };
  });
  ok("오늘 탭 재무·여비·감사 통합 세트(42편 🎙) 노출 + 개별 3종 분리 없음",
    ["국제인도법", "재무·여비·감사", "보수운영규정", "인사관리시행규칙"].every((l) => quick.laws.includes(l)) &&
    !quick.laws.includes("재무규정") && !quick.laws.includes("여비규정") && !quick.laws.includes("감사운영규정") &&
    quick.setText.includes("0/42") && quick.compMic && quick.setMic,
    JSON.stringify(quick));

  // 2-b. 오늘 탭에서 '재무·여비·감사' 1탭 재생 → '따라가기' 클릭 시 회독 화면으로 자동 전환·하이라이트
  await page.click('#p-today [data-tts-go="재무·여비·감사"]');
  await waitPlay(page);
  await sleep(300);
  const beforeFollow = await page.evaluate(() => ({
    tabToday: document.getElementById("p-today").classList.contains("on"),
    group: TTS.st.group,
    law: TTS.st.law,
    followPressed: document.querySelector('#tts-bar [data-t="follow"]')?.getAttribute("aria-pressed"),
  }));
  ok("오늘 탭 재무·여비·감사 재생 시 오늘 탭 유지·따라가기 비활성 표시",
    beforeFollow.tabToday && beforeFollow.group === "재무·여비·감사" && beforeFollow.law === "재무규정" && beforeFollow.followPressed === "false",
    JSON.stringify(beforeFollow));

  await page.click('#tts-bar [data-t="follow"]');
  await sleep(900);
  const afterFollow = await page.evaluate(() => ({
    tabRead: document.getElementById("p-read").classList.contains("on"),
    rLaw: R.law,
    cur: document.querySelector("#r-body .art.tts-cur")?.id || "",
    followPressed: document.querySelector('#tts-bar [data-t="follow"]')?.getAttribute("aria-pressed"),
  }));
  ok("따라가기 클릭 → 회독 화면(재무규정) 자동 전환 + 조문 하이라이트 + 활성 표시",
    afterFollow.tabRead && afterFollow.rLaw === "재무규정" && afterFollow.cur.startsWith("a-재무규정:") && afterFollow.followPressed === "true",
    JSON.stringify(afterFollow));

  // 2-c. 세트 목록 필터(전체·재무·여비·감사) + 여비규정 트랙 선택 시 회독 자동 전환
  await page.click('#tts-bar [data-t="list"]');
  await sleep(150);
  const setList = await page.evaluate(() => ({
    filters: [...document.querySelectorAll("#tts-list [data-tlf]")].map((b) => b.dataset.tlf),
    totalChips: document.querySelectorAll("#tts-list .tts-chip").length,
  }));
  await page.click('#tts-list [data-tlf="여비규정"]');
  await sleep(100);
  const travChips = await page.evaluate(() => document.querySelectorAll("#tts-list .tts-chip").length);
  await page.click("#tts-list .tts-chip");
  await waitPlay(page);
  await sleep(900);
  const autoSwitched = await page.evaluate(() => ({
    group: TTS.st.group,
    law: TTS.st.law,
    rLaw: R.law,
    cur: document.querySelector("#r-body .art.tts-cur")?.id || "",
    now: document.querySelector("#tts-now")?.textContent || "",
  }));
  ok("세트 규정 필터(전체42·여비10) + 여비 트랙 선택 시 회독 자동 전환·하이라이트",
    setList.filters.join() === "all,재무규정,여비규정,감사운영규정" && setList.totalChips === 42 && travChips === 10 &&
    autoSwitched.group === "재무·여비·감사" && autoSwitched.law === "여비규정" && autoSwitched.rLaw === "여비규정" &&
    autoSwitched.cur.startsWith("a-여비규정:") && autoSwitched.now.startsWith("[여비]"),
    JSON.stringify({ setList, travChips, autoSwitched }));

  // 2-d. 회독 중 다른 규정(조직법)으로 수동 이동하면 강제 이탈 없음, 따라가기 재클릭 시 복귀
  await page.evaluate(() => { R.law = "조직법"; R.topic = "0"; drawRead(); });
  await sleep(300);
  const manualOther = await page.evaluate(() => ({
    rLaw: R.law,
    followPressed: document.querySelector('#tts-bar [data-t="follow"]')?.getAttribute("aria-pressed"),
  }));
  await page.click('#tts-bar [data-t="follow"]');
  await sleep(700);
  const backToTrav = await page.evaluate(() => ({
    rLaw: R.law,
    cur: document.querySelector("#r-body .art.tts-cur")?.id || "",
    followPressed: document.querySelector('#tts-bar [data-t="follow"]')?.getAttribute("aria-pressed"),
  }));
  ok("다른 규정 수동 탐색 후 따라가기 클릭 → 재생 중 조문(여비규정) 복귀",
    manualOther.rLaw === "조직법" && manualOther.followPressed === "false" &&
    backToTrav.rLaw === "여비규정" && backToTrav.cur.startsWith("a-여비규정:") && backToTrav.followPressed === "true",
    JSON.stringify({ manualOther, backToTrav }));
  await page.click('#tts-bar [data-t="close"]');
  await page.evaluate(() => localStorage.removeItem("tts-pos"));
  await sleep(150);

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
  await page.click('#tts-bar [data-t="follow"]'); // ON 복구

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

  // 9. 여비규정 회독 전환 → 세트 진입·여비 시작 + 실시간 하이라이트 + 세트 기출 빈출 가상 큐
  await page.click('#tts-bar [data-t="close"]');
  await page.evaluate(() => { localStorage.removeItem("tts-pos"); R.law = "여비규정"; R.topic = "0"; showTab("read"); drawRead(); });
  await sleep(500);
  await page.click("#tts-fab");
  await waitPlay(page);
  await sleep(400);
  const trav = await page.evaluate(() => ({
    group: TTS.st.group,
    law: TTS.st.law,
    playing: !TTS.A.paused && TTS.A.currentTime > 0,
    cur: document.querySelector("#r-body .art.tts-cur")?.id || "",
    now: document.querySelector("#tts-now")?.textContent || "",
  }));
  ok("여비규정 회독에서 듣기 → 재무·여비·감사 세트(여비 시작) + 하이라이트", trav.group === "재무·여비·감사" && trav.law === "여비규정" && trav.playing && trav.cur.startsWith("a-여비규정:") && trav.now.length > 0, JSON.stringify(trav));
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
  ok("재무·여비·감사 통합 기출 빈출 가상 라디오 큐 진입", travVq.mode === "hot" && travVq.idx === 0 && /^\[기출 1\//.test(travVq.now), JSON.stringify(travVq));

  // 10. 재무규정 회독 전환 → 재생 + 하이라이트 + 팟캐스트 전환(세트 내)
  await page.click('#tts-bar [data-t="close"]');
  await page.evaluate(() => { localStorage.removeItem("tts-pos"); R.law = "재무규정"; R.topic = "0"; showTab("read"); drawRead(); });
  await sleep(500);
  await page.click("#tts-fab");
  await waitPlay(page);
  await sleep(400);
  const fin = await page.evaluate(() => ({
    group: TTS.st.group,
    law: TTS.st.law,
    playing: !TTS.A.paused && TTS.A.currentTime > 0,
    cur: document.querySelector("#r-body .art.tts-cur")?.id || "",
  }));
  ok("재무규정 라디오 재생(세트) + 실시간 하이라이트", fin.group === "재무·여비·감사" && fin.law === "재무규정" && fin.playing && fin.cur.startsWith("a-재무규정:"), JSON.stringify(fin));
  await page.evaluate(() => { if (!TTS.st.list) TTS.act("list"); });
  await sleep(150);
  await page.click('#tts-list [data-tlf="재무규정"]');
  await sleep(100);
  const finPodBtn = await page.evaluate(() => {
    const btn = [...document.querySelectorAll("#tts-list .tts-chip")].find((b) => b.textContent.includes("재무규정 핵심 함정"));
    return btn ? btn.dataset.tti : null;
  });
  await page.click(`#tts-list [data-tti="${finPodBtn}"]`);
  await waitPlay(page);
  const finPod = await page.evaluate(() => ({
    playing: !TTS.A.paused && TTS.A.currentTime > 0,
    src: TTS.A.src,
    cur: document.querySelector("#r-body .art.tts-cur")?.id || "",
  }));
  ok("재무규정 팟캐스트 트랙 재생 + 해당 조문 하이라이트", finPod.playing && finPod.src.includes("podcast_finance_core.mp3") && finPod.cur === "a-재무규정:17의6", JSON.stringify(finPod));

  // 11. 감사운영규정 회독 전환 → 재생 + 하이라이트 + 팟캐스트 전환(세트 내)
  await page.click('#tts-bar [data-t="close"]');
  await page.evaluate(() => { localStorage.removeItem("tts-pos"); R.law = "감사운영규정"; R.topic = "0"; showTab("read"); drawRead(); });
  await sleep(500);
  await page.click("#tts-fab");
  await waitPlay(page);
  await sleep(400);
  const aud = await page.evaluate(() => ({
    group: TTS.st.group,
    law: TTS.st.law,
    playing: !TTS.A.paused && TTS.A.currentTime > 0,
    cur: document.querySelector("#r-body .art.tts-cur")?.id || "",
  }));
  ok("감사운영규정 라디오 재생(세트) + 실시간 하이라이트", aud.group === "재무·여비·감사" && aud.law === "감사운영규정" && aud.playing && aud.cur.startsWith("a-감사운영규정:"), JSON.stringify(aud));
  await page.evaluate(() => { if (!TTS.st.list) TTS.act("list"); });
  await sleep(150);
  await page.click('#tts-list [data-tlf="감사운영규정"]');
  await sleep(100);
  const audPodBtn = await page.evaluate(() => {
    const btn = [...document.querySelectorAll("#tts-list .tts-chip")].find((b) => b.textContent.includes("감사운영규정 핵심 함정"));
    return btn ? btn.dataset.tti : null;
  });
  await page.click(`#tts-list [data-tti="${audPodBtn}"]`);
  await waitPlay(page);
  const audPod = await page.evaluate(() => ({
    playing: !TTS.A.paused && TTS.A.currentTime > 0,
    src: TTS.A.src,
    cur: document.querySelector("#r-body .art.tts-cur")?.id || "",
  }));
  ok("감사운영규정 팟캐스트 트랙 재생 + 해당 조문 하이라이트", audPod.playing && audPod.src.includes("podcast_audit_core.mp3") && audPod.cur === "a-감사운영규정:6", JSON.stringify(audPod));

  // 12. 안정성 검증: DOM 장착 <audio playsinline preload="auto">, 트랙 전환 시 배속 유지, 일시 오류 자동 복구
  await page.click('#tts-bar [data-t="rate"]'); // 1.25x
  await sleep(100);
  await page.click('#tts-bar [data-t="prev"]');
  await waitPlay(page);
  await sleep(300);
  const stable1 = await page.evaluate(() => ({
    inDom: document.body.contains(TTS.A),
    playsInline: !!TTS.A.playsInline,
    preload: TTS.A.preload,
    rate: TTS.A.playbackRate,
    stRate: TTS.st.rate,
  }));
  ok("DOM 장착 <audio playsinline preload=auto> 및 트랙 전환 시 1.25x 배속 유지",
    stable1.inDom && stable1.playsInline && stable1.preload === "auto" && stable1.rate === 1.25 && stable1.stRate === 1.25,
    JSON.stringify(stable1));

  await page.evaluate(() => { TTS.A.dispatchEvent(new Event("error")); });
  await sleep(1500);
  await waitPlay(page);
  const recovered = await page.evaluate(() => ({
    playing: !TTS.A.paused,
    err: TTS.st.err,
    blob: !!TTS.st.blob,
  }));
  ok("재생 중 일시 오류(error) 발생 시 자동 복구·재개", recovered.playing && recovered.err === "" && recovered.blob, JSON.stringify(recovered));

  ok("페이지 오류(pageerror) 0건", errors.length === 0, errors.join(" | "));
} finally {
  await browser.close();
}

console.log(res.join("\n"));
process.exit(res.some((r) => r.startsWith("FAIL")) ? 1 : 0);
