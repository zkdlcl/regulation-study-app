import puppeteer from 'puppeteer-core';

/* 11주차(12/30) 운영규정·보수운영규정 48문항(st11)과 '약점' 탭·복수정답·주관식(sa)·별표 참조 패널을 검증한다. 학습 기록은 건드리지 않는다. */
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
  await page.goto(process.env.TEST_URL || 'http://localhost:8765/index.html', { waitUntil: 'load' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 700));

  const data = await page.evaluate(() => {
    const es = D.exam.filter(e => e.grp === 'st11');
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
      noImage: es.every(e => !e.image),
      answers: [
        find('st11-전권능-3').a,
        find('st11-박준규-4').a,
        find('st11-신승현-6').a,
        find('st11-구현지-4').a,
        find('st11-최강락-3').a,
      ].join('|'),
      records: Object.keys(S.ex).filter(id => id.startsWith('st11-')).length,
      order: XG.map(g => g[0]).join(','),
      weak: {
        items: D.weak.items.length,
        weeks: D.weak.weeks.map(w => `${w.week}:${w.scored}/${w.wrong}`).join(','),
      },
    };
  });

  ok('48개 고유 문항', data.count === 48 && data.ids === 48, String(data.count));
  ok(
    '출제자 8명 각 6문항',
    Object.keys(data.authors).length === 8 && Object.values(data.authors).every(n => n === 6),
    JSON.stringify(data.authors),
  );
  ok('유형 분포 ox 16 · mc 16 · sa 16', data.kinds.ox === 16 && data.kinds.mc === 16 && data.kinds.sa === 16, JSON.stringify(data.kinds));
  ok('지문에 풀이 표기·정답 노출 없음', data.clean);
  ok('객관식 보기 ①~④ 누락 없음', data.choices);
  ok('주관식 빈칸 □ 존재', data.saBlank);
  ok('정답 노출 방지(전권능-3 image1 미포함)', data.noImage);
  ok(
    '주요 확정 답(전권능-3·박준규-4·신승현-6·구현지-4·최강락-3)',
    data.answers === '①,③,④|⑤|직종, 직렬, 직무|①|④',
    data.answers,
  );
  ok('내 답은 학습 기록에 seed 하지 않음', data.records === 0);
  ok('묶음 순서 st10 → st11 → case', /st10,st11,case/.test(data.order), data.order);
  ok('약점 DB 11주차 43/24 포함(전체 264건)', data.weak.weeks === '5:56/17,6:43/20,7:45/19,10:44/21,11:43/24' && data.weak.items === 264, data.weak.weeks);

  // 기출 탭 묶음 카드 확인
  await page.evaluate(() => showTab('exam'));
  await new Promise(r => setTimeout(r, 300));
  ok(
    '기출 탭에 11주차 48문항 표시',
    await page.evaluate(() => [...document.querySelectorAll('#p-exam .pk')].some(el => /11주차/.test(el.textContent) && /48/.test(el.textContent))),
  );

  // 복수정답(st11-전권능-3): ①,③,④ 선택 제출 → 정답 + 부칙 해설 표시
  await page.evaluate(() => {
    X.sess = true; X.done = false; X.grp = 'st11';
    X.queue = [D.exam.find(e => e.id === 'st11-전권능-3')];
    X.i = 0; X.picked = null; X.shown = false; X.res = []; drawX();
  });
  await new Promise(r => setTimeout(r, 150));
  ok('전권능-3 채점 전 해설 비공개', await page.evaluate(() => !document.querySelector('#p-exam .xex')));
  await page.click('#p-exam .xc[data-xc="①"]');
  await page.click('#p-exam .xc[data-xc="③"]');
  await page.click('#p-exam .xc[data-xc="④"]');
  await page.click('#x-multi');
  await new Promise(r => setTimeout(r, 150));
  ok(
    '전권능-3 ①·③·④ 복수 선택 채점 정답 + 부칙 해설',
    await page.evaluate(() => S.ex['st11-전권능-3']?.last === true && /부칙/.test(document.querySelector('#p-exam .xex')?.textContent || '')),
  );

  // 주관식(st11-신승현-6): 정답 보기 전 .xex 비공개 → 클릭 후 공개 및 자체 채점 버튼 표시
  await page.evaluate(() => {
    X.queue = [D.exam.find(e => e.id === 'st11-신승현-6')];
    X.i = 0; X.picked = null; X.shown = false; X.res = []; drawX();
  });
  await new Promise(r => setTimeout(r, 150));
  ok('주관식(sa) 정답 보기 전 해설 비공개', await page.evaluate(() => !document.querySelector('#p-exam .xex') && !!document.getElementById('x-show')));
  await page.click('#x-show');
  await new Promise(r => setTimeout(r, 150));
  ok(
    '주관식(sa) 정답 보기 후 확정 답·해설·자체 채점 버튼 표시',
    await page.evaluate(() => {
      const ex = document.querySelector('#p-exam .xex')?.textContent || '';
      return /직종, 직렬, 직무/.test(ex) && !!document.getElementById('x-ok') && !!document.getElementById('x-no');
    }),
  );

  // 약점 탭: 전체 101건 · 운영규정 16 · 보수운영규정 8 · 별표 참조 패널
  await page.evaluate(() => { S.ex = {}; showTab('weak'); });
  await new Promise(r => setTimeout(r, 300));
  const wAll = await page.evaluate(() => ({
    big: document.querySelector('#p-weak .wk-big b')?.textContent,
    cards: document.querySelectorAll('#p-weak .wk-card').length,
    subjs: [...document.querySelectorAll('#p-weak [data-wksubj]')].map(b => b.dataset.wksubj),
  }));
  ok('약점 탭: 전체 틀린 문항 101', wAll.big === '101' && wAll.cards === 101, String(wAll.big));
  ok('과목 칩에 운영규정·보수운영규정 포함', ['운영규정', '보수운영규정'].every(s => wAll.subjs.includes(s)), wAll.subjs.join(','));

  for (const [subj, want] of [['운영규정', 16], ['보수운영규정', 8]]) {
    await page.click(`#p-weak [data-wksubj="${subj}"]`);
    const cnt = await page.evaluate(() => ({
      big: document.querySelector('#p-weak .wk-big b')?.textContent,
      cards: document.querySelectorAll('#p-weak .wk-card').length,
    }));
    ok(`${subj} 칩 필터링 오답 ${want}`, cnt.big === String(want) && cnt.cards === want, JSON.stringify(cnt));
  }

  // 별표 참조 패널 열기 (보수운영규정:별표2의3 - 11주 · 박준규-4)
  await page.click('#p-weak [data-wksubj="보수운영규정"]');
  const clickedArt = await page.evaluate(() => {
    const c = [...document.querySelectorAll('#p-weak .wk-card')].find(x => /11주 · 박준규-4/.test(x.textContent));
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
  ok('11주차 보수운영규정 별표2의3 참조 패널 열기', clickedArt && pk.open && !/찾지 못했습니다/.test(pk.body) && /전산업무수당/.test(pk.body), pk.ti);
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
