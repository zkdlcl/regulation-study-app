import puppeteer from 'puppeteer-core';

/* 7주차 재무·여비·감사 운영규정 54문항과 '약점' 탭(과목 칩·별표 참조 패널)을 검증한다. 학습 기록은 건드리지 않는다. */
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage(), errors = [], failures = [];
page.on('pageerror', e => errors.push(e.message));
const ok = (name, value, extra = '') => { console.log(`${value ? 'PASS' : 'FAIL'}  ${name}${extra ? ' ' + extra : ''}`); if (!value) failures.push(name); };
try {
  await page.goto('http://localhost:8765/index.html', { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 700));
  const data = await page.evaluate(() => {
    const es = D.exam.filter(e => e.grp === 'st7');
    const by = Object.groupBy(es, e => e.area);
    return {
      count: es.length, ids: new Set(es.map(e => e.id)).size,
      authors: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.length])),
      clean: es.every(e => !/\(\s*[OX]\s*\)|정답\s*:|해설\s*:/.test(e.q)),
      choices: es.filter(e => e.kind === 'mc').every(e => /①/.test(e.q) && /②/.test(e.q) && /③/.test(e.q) && /④/.test(e.q)),
      answers: ['st7-전권능-3', 'st7-신승현-7', 'st7-박준규-7', 'st7-구현지-6', 'st7-김배성-7'].map(id => es.find(e => e.id === id).a).join('|'),
      records: Object.keys(S.ex).filter(id => id.startsWith('st7-')).length,
      order: XG.map(g => g[0]).join(','),
      weak: { items: D.weak.items.length, weeks: D.weak.weeks.map(w => `${w.week}:${w.scored}/${w.wrong}`).join(',') },
    };
  });
  ok('54개 고유 문항', data.count === 54 && data.ids === 54, String(data.count));
  ok('출제자 8명(하영진 5, 나머지 7명 각 7)', Object.entries(data.authors).every(([k, n]) => n === (k === '하영진' ? 5 : 7)) && Object.keys(data.authors).length === 8, JSON.stringify(data.authors));
  ok('지문에 풀이 표기·정답 노출 없음', data.clean);
  ok('객관식 보기 누락 없음', data.choices);
  ok('주요 정답 전사', data.answers === 'O|④|②|④|②', data.answers);
  ok('내 답은 학습 기록에 seed 하지 않음', data.records === 0);
  ok('묶음 순서 st6 → st7 → st10 → st11 → case', /st6,st7,st10,st11,case/.test(data.order), data.order);
  ok('약점 DB 7주차 45/19 포함', data.weak.weeks.includes('7:45/19') && data.weak.items === 264, data.weak.weeks);

  // 기출 탭 묶음 카드 확인
  await page.evaluate(() => showTab('exam'));
  await new Promise(r => setTimeout(r, 300));
  ok('기출 탭에 7주차 54문항 표시', await page.evaluate(() => [...document.querySelectorAll('#p-exam .pk')].some(el => /7주차/.test(el.textContent) && /54/.test(el.textContent))));

  // 약점 탭: 과목 칩·별표 참조 패널
  await page.evaluate(() => { S.ex = {}; showTab('weak'); });
  await new Promise(r => setTimeout(r, 300));
  const wAll = await page.evaluate(() => ({
    big: document.querySelector('#p-weak .wk-big b')?.textContent,
    cards: document.querySelectorAll('#p-weak .wk-card').length,
    subjs: [...document.querySelectorAll('#p-weak [data-wksubj]')].map(b => b.dataset.wksubj),
  }));
  ok('약점 탭: 전체 틀린 문항 101', wAll.big === '101' && wAll.cards === 101, String(wAll.big));
  ok('과목 칩에 재무규정·여비규정·감사운영규정 포함', ['재무규정', '여비규정', '감사운영규정'].every(s => wAll.subjs.includes(s)), wAll.subjs.join(','));

  for (const [subj, want] of [['재무규정', 12], ['여비규정', 4], ['감사운영규정', 3]]) {
    await page.click(`#p-weak [data-wksubj="${subj}"]`);
    const cnt = await page.evaluate(() => ({
      big: document.querySelector('#p-weak .wk-big b')?.textContent,
      cards: document.querySelectorAll('#p-weak .wk-card').length,
    }));
    ok(`${subj} 칩 필터링 오답 ${want}`, cnt.big === String(want) && cnt.cards === want, JSON.stringify(cnt));
  }

  // 별표 참조 패널 열기 (재무규정:별표1)
  await page.click('#p-weak [data-wksubj="재무규정"]');
  await page.click('#p-weak [data-wkall]');   /* 김배성-1(맞은 문항) 포함해 별표 1 버튼 확인 */
  const clickedByeol = await page.evaluate(() => {
    const c = [...document.querySelectorAll('#p-weak .wk-card')].find(x => /7주 · 김배성-1/.test(x.textContent));
    const b = c && c.querySelector('.wk-art');
    if (b) b.click();
    return !!b;
  });
  await new Promise(r => setTimeout(r, 900));
  const pk = await page.evaluate(() => ({
    open: !document.getElementById('pk')?.hidden,
    ti: document.getElementById('pk-ti')?.textContent.trim(),
    body: document.getElementById('pk-body')?.textContent || '',
  }));
  ok('7주차 별표 참조 패널(재무규정 별표 1)', clickedByeol && pk.open && !/찾지 못했습니다/.test(pk.body) && /별표\s*제1호/.test(pk.body), pk.ti);
  await page.evaluate(() => closePeek());
  await page.click('#p-weak [data-wkall]');
  await page.click('#p-weak [data-wksubj="all"]');

  for (const [w, h] of [[1180, 820], [390, 844]]) {
    for (const dark of [false, true]) {
      await page.setViewport({ width: w, height: h });
      await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }]);
      await new Promise(r => setTimeout(r, 120));
      await page.screenshot({ path: `tests/st7-weak-${w}-${dark ? 'dark' : 'light'}.png`, fullPage: true });
      ok(`약점 탭 가로 넘침 없음 ${w} ${dark ? '다크' : '라이트'}`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
  }
  ok('브라우저 오류 없음', errors.length === 0, errors.join(' | '));
} finally {
  await browser.close();
}
if (failures.length) process.exitCode = 1;
