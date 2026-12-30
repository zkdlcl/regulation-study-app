import puppeteer from 'puppeteer-core';

/* 6주차 국제적십자운동 규약 57문항과 '약점' 탭(내 답 vs 출제자 답 DB)을 검증한다. 학습 기록은 건드리지 않는다. */
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage(), errors = [], failures = [];
page.on('pageerror', e => errors.push(e.message));
const ok = (name, value) => { console.log(`${value ? 'PASS' : 'FAIL'}  ${name}`); if (!value) failures.push(name); };
try {
  await page.goto('http://localhost:8765/index.html', { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 700));
  const data = await page.evaluate(() => {
    const es = D.exam.filter(e => e.grp === 'st6');
    const by = Object.groupBy(es, e => e.area);
    return {
      count: es.length, ids: new Set(es.map(e => e.id)).size,
      authors: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.length])),
      clean: es.every(e => !/\(\s*[OX]\s*\)|정답\s*:|\[image/.test(e.q)),
      choices: es.filter(e => e.kind === 'mc').every(e => /①/.test(e.q) && /④/.test(e.q)),
      answers: ['st6-김배성-7', 'st6-최강락-7', 'st6-박준규-6', 'st6-전권능-8', 'st6-하영진-4'].map(id => es.find(e => e.id === id).a).join('|'),
      records: Object.keys(S.ex).filter(id => id.startsWith('st6-')).length,
      img: es.filter(e => /<img/.test(e.ex)).map(e => e.id).join(','),
      order: XG.map(g => g[0]).join(','),
      weak: { items: D.weak.items.length, weeks: D.weak.weeks.map(w => `${w.week}:${w.scored}/${w.wrong}`).join(',') },
    };
  });
  ok('57개 고유 문항', data.count === 57 && data.ids === 57);
  ok('출제자별 7문항(전권능 보너스 포함 8)', Object.entries(data.authors).every(([k, n]) => n === (k === '전권능' ? 8 : 7)) && Object.keys(data.authors).length === 8);
  ok('지문에 풀이 표기·정답 노출 없음', data.clean);
  ok('객관식 보기 누락 없음', data.choices);
  ok('출제자 정답·복수정답 전사', data.answers === '①|②,③|③|②|X');
  ok('내 답은 학습 기록에 seed 하지 않음', data.records === 0);
  ok('제10조 원문 그림은 전권능 4번 해설에만', data.img === 'st6-전권능-4');
  ok('묶음 순서 st5 → st6 → st7', /st5,st6,st7/.test(data.order));
  ok('약점 DB 5주차 56/17·6주차 43/20·7주차 45/19·10주차 44/21·11주차 43/24', data.weak.weeks === '5:56/17,6:43/20,7:45/19,10:44/21,11:43/24' && data.weak.items === 264);

  // 약점 탭
  await page.evaluate(() => { S.ex = {}; showTab('weak'); });   /* v120부터 앱 풀이 오답도 들어오므로, 종이 답만 보도록 비운다 */
  await new Promise(r => setTimeout(r, 300));
  const w1 = await page.evaluate(() => ({
    big: document.querySelector('#p-weak .wk-big b')?.textContent,
    rows: document.querySelectorAll('#p-weak .wk-row').length,
    cards: document.querySelectorAll('#p-weak .wk-card').length,
    chips: [...document.querySelectorAll('#p-weak [data-wkpt]')].map(b => b.textContent.trim()).join('|'),
    tab: document.querySelector('[role=tab][aria-selected=true], .tab[aria-selected=true]')?.textContent.trim(),
  }));
  ok('약점 탭: 전체 틀린 문항 101', w1.big === '101' && w1.cards === 101);
  ok('약점 지도 막대와 틀리는 방식 칩', w1.rows >= 8 && /기관 바꿔치기 \d+/.test(w1.chips));
  await page.click('[data-wksubj="국제적십자규약"]');   /* v120: 주차 칩 → 과목 칩 */
  const w2 = await page.evaluate(() => ({ big: document.querySelector('#p-weak .wk-big b')?.textContent, cards: document.querySelectorAll('#p-weak .wk-card').length }));
  ok('국제적십자규약 칩: 틀린 문항 20', w2.big === '20' && w2.cards === 20);
  await page.click('[data-wkpt="P1"]');
  const w3 = await page.evaluate(() => ({ cards: document.querySelectorAll('#p-weak .wk-card').length, on: !!document.querySelector('#p-weak [data-wkpt="P1"].on') }));
  ok('틀리는 방식 칩으로 문항 좁힘', w3.on && w3.cards === 8);
  await page.click('[data-wkclear]');
  await page.click('[data-wkall]');
  ok('맞은 것도 보기(43문항)', await page.evaluate(() => document.querySelectorAll('#p-weak .wk-card').length === 43));
  ok('학습 기록(S.ex)은 약점 탭이 바꾸지 않음', await page.evaluate(() => Object.keys(S.ex || {}).filter(id => id.startsWith('st6-')).length === 0));
  for (const [w, h] of [[1180, 820], [820, 1180], [390, 844]]) {
    for (const dark of [false, true]) {
      await page.setViewport({ width: w, height: h });
      await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }]);
      await new Promise(r => setTimeout(r, 120));
      await page.screenshot({ path: `tests/st6-weak-${w}-${dark ? 'dark' : 'light'}.png`, fullPage: true });
      ok(`약점 탭 가로 넘침 없음 ${w} ${dark ? '다크' : '라이트'}`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
  }
  // 문항 풀이 화면에서 복수 정답·내 답 표시(기존 기출 흐름)
  await page.evaluate(() => { showTab('exam'); X.sess = true; X.done = false; X.queue = [D.exam.find(e => e.id === 'st6-최강락-7')]; X.i = 0; X.picked = null; X.shown = false; drawX(); });
  await page.click('[data-xc="②"]');
  await page.click('[data-xc="③"]');
  await page.click('#x-multi');
  ok('②·③ 복수 선택 채점', await page.evaluate(() => S.ex['st6-최강락-7']?.last === true));
  ok('브라우저 오류 없음', errors.length === 0);
} finally {
  await browser.close();
}
if (failures.length) process.exitCode = 1;
