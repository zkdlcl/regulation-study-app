import puppeteer from 'puppeteer-core';

/* 10주차(12/23) 조직법·정관 49문항(st10)과 '약점' 탭·주관식(sa)·객관식 풀이 화면을 검증한다. 학습 기록은 건드리지 않는다. */
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: 'new',
  args: ['--no-sandbox'],
});
const page = await browser.newPage(), errors = [], failures = [];
page.on('pageerror', e => errors.push(e.message));
const ok = (name, value, extra = '') => {
  console.log(`${value ? 'PASS' : 'FAIL'}  ${name}${extra ? ' ' + extra : ''}`);
  if (!value) failures.push(name);
};

try {
  await page.goto('http://localhost:8765/index.html', { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 700));

  const data = await page.evaluate(() => {
    const es = D.exam.filter(e => e.grp === 'st10');
    const by = Object.groupBy(es, e => e.area);
    const kinds = Object.groupBy(es, e => e.kind);
    const find = id => es.find(e => e.id === id) || {};
    return {
      count: es.length,
      ids: new Set(es.map(e => e.id)).size,
      authors: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.length])),
      kinds: Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, v.length])),
      clean: es.every(e => !/\(\s*[OX]\s*\)|\(\s*O\s*\/\s*X\s*\)|정답\s*:|해설\s*:/.test(e.q)),
      choices: es.filter(e => e.kind === 'mc').every(e => /①/.test(e.q) && /②/.test(e.q) && /③/.test(e.q) && /④/.test(e.q)),
      saBlank: es.filter(e => e.kind === 'sa').every(e => /□/.test(e.q)),
      answers: [
        find('st10-신승현-4').a,
        find('st10-최강락-4').a,
        find('st10-구현지-5').a,
        find('st10-박준규-5').a,
        find('st10-전권능-6').a,
      ].join('|'),
      shinMemo: /세종특별자치/.test(find('st10-신승현-4').ex || '') && /출제오류/.test(find('st10-신승현-4').ex || ''),
      choiMemo: /답 : ③/.test(find('st10-최강락-4').ex || '') && /오기/.test(find('st10-최강락-4').ex || ''),
      records: Object.keys(S.ex).filter(id => id.startsWith('st10-')).length,
      order: XG.map(g => g[0]).join(','),
      weak: {
        items: D.weak.items.length,
        weeks: D.weak.weeks.map(w => `${w.week}:${w.scored}/${w.wrong}`).join(','),
      },
    };
  });

  ok('49개 고유 문항', data.count === 49 && data.ids === 49, String(data.count));
  ok(
    '출제자 8명(하영진 7, 나머지 7명 각 6)',
    Object.keys(data.authors).length === 8 && Object.entries(data.authors).every(([k, n]) => n === (k === '하영진' ? 7 : 6)),
    JSON.stringify(data.authors),
  );
  ok('유형 분포 ox 19 · mc 16 · sa 14', data.kinds.ox === 19 && data.kinds.mc === 16 && data.kinds.sa === 14, JSON.stringify(data.kinds));
  ok('지문에 풀이 표기·정답 노출·(O / X) 없음', data.clean);
  ok('객관식 보기 ①~④ 누락 없음', data.choices);
  ok('주관식 빈칸 □ 존재', data.saBlank);
  ok(
    '주요 정답 확정(신승현-4 ③·최강락-4 ②·구현지-5·박준규-5·전권능-6)',
    data.answers === '③|②|위촉, 추천, 지사 조직|비상재해, 이동진료소, 산악안전|집행, 관장, 담당, 집행',
    data.answers,
  );
  ok('신승현-4 출제오류 메모 포함', data.shinMemo);
  ok('최강락-4 답지 오기 메모 포함', data.choiMemo);
  ok('내 답은 학습 기록에 seed 하지 않음', data.records === 0);
  ok('묶음 순서 st7 → st10 → st11 → case', /st7,st10,st11,case/.test(data.order), data.order);
  ok('약점 DB 10주차 44/21·11주차 43/24 포함(전체 264건)', data.weak.weeks === '5:56/17,6:43/20,7:45/19,10:44/21,11:43/24' && data.weak.items === 264, data.weak.weeks);

  // 기출 탭 묶음 카드 확인
  await page.evaluate(() => showTab('exam'));
  await new Promise(r => setTimeout(r, 300));
  ok(
    '기출 탭에 10주차 49문항 표시',
    await page.evaluate(() => [...document.querySelectorAll('#p-exam .pk')].some(el => /10주차/.test(el.textContent) && /49/.test(el.textContent))),
  );

  // 주관식(sa) 풀이 흐름: 정답 보기 전 .xex 비공개 → 클릭 후 공개 및 자체 채점 버튼 표시
  await page.evaluate(() => {
    X.sess = true; X.done = false; X.grp = 'st10';
    X.queue = [D.exam.find(e => e.id === 'st10-구현지-5')];
    X.i = 0; X.picked = null; X.shown = false; X.res = []; drawX();
  });
  await new Promise(r => setTimeout(r, 150));
  ok('주관식(sa) 정답 보기 전 해설 비공개', await page.evaluate(() => !document.querySelector('#p-exam .xex') && !!document.getElementById('x-show')));
  await page.click('#x-show');
  await new Promise(r => setTimeout(r, 150));
  ok(
    '주관식(sa) 정답 보기 후 해설·자체 채점 버튼 표시',
    await page.evaluate(() => {
      const ex = document.querySelector('#p-exam .xex')?.textContent || '';
      return /위촉, 추천, 지사 조직/.test(ex) && !!document.getElementById('x-ok') && !!document.getElementById('x-no');
    }),
  );

  // 객관식(st10-신승현-4) 선지 분리 및 채점 후 해설 표시
  await page.evaluate(() => {
    X.queue = [D.exam.find(e => e.id === 'st10-신승현-4')];
    X.i = 0; X.picked = null; X.shown = false; X.res = []; drawX();
  });
  await new Promise(r => setTimeout(r, 150));
  ok('신승현-4 선지 분리(.xc-rich 4개)', await page.evaluate(() => document.querySelectorAll('#p-exam .xc.xc-rich').length === 4));
  await page.click('#p-exam .xc[data-xc="③"]');
  await new Promise(r => setTimeout(r, 150));
  ok(
    '신승현-4 ③ 채점 정답 + 해설 표시',
    await page.evaluate(() => S.ex['st10-신승현-4']?.last === true && /출제오류/.test(document.querySelector('#p-exam .xex')?.textContent || '')),
  );

  // 약점 탭: 조직법 4 · 정관 17 · 참조 패널 열기(정관:24)
  await page.evaluate(() => { S.ex = {}; showTab('weak'); });
  await new Promise(r => setTimeout(r, 300));
  const wAll = await page.evaluate(() => ({
    big: document.querySelector('#p-weak .wk-big b')?.textContent,
    cards: document.querySelectorAll('#p-weak .wk-card').length,
    subjs: [...document.querySelectorAll('#p-weak [data-wksubj]')].map(b => b.dataset.wksubj),
  }));
  ok('약점 탭: 전체 틀린 문항 101', wAll.big === '101' && wAll.cards === 101, String(wAll.big));
  ok('과목 칩에 조직법·정관 포함', ['조직법', '정관'].every(s => wAll.subjs.includes(s)), wAll.subjs.join(','));

  for (const [subj, want] of [['조직법', 4], ['정관', 17]]) {
    await page.click(`#p-weak [data-wksubj="${subj}"]`);
    const cnt = await page.evaluate(() => ({
      big: document.querySelector('#p-weak .wk-big b')?.textContent,
      cards: document.querySelectorAll('#p-weak .wk-card').length,
    }));
    ok(`${subj} 칩 필터링 오답 ${want}`, cnt.big === String(want) && cnt.cards === want, JSON.stringify(cnt));
  }

  // 참조 패널 열기 (정관:24 - 전권능-6 또는 신승현-1)
  await page.click('#p-weak [data-wksubj="정관"]');
  const clickedArt = await page.evaluate(() => {
    const c = [...document.querySelectorAll('#p-weak .wk-card')].find(x => /10주 · 신승현-1/.test(x.textContent));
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
  ok('10주차 정관 제24조 참조 패널 열기', clickedArt && pk.open && !/찾지 못했습니다/.test(pk.body) && /사무처/.test(pk.body), pk.ti);
  await page.evaluate(() => closePeek());
  await page.click('#p-weak [data-wksubj="all"]');

  for (const [w, h] of [[1180, 820], [390, 844]]) {
    for (const dark of [false, true]) {
      await page.setViewport({ width: w, height: h });
      await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }]);
      await new Promise(r => setTimeout(r, 120));
      ok(`약점 탭 가로 넘침 없음 ${w} ${dark ? '다크' : '라이트'}`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
  }
  ok('브라우저 오류 없음', errors.length === 0, errors.join(' | '));
} finally {
  await browser.close();
}
if (failures.length) process.exitCode = 1;
