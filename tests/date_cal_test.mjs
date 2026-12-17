/* 날짜 달력: 문장에서 날짜를 읽고, 주말·공휴일 개수만 센다. node tests/date_cal_test.mjs */
import fs from 'fs';
import vm from 'vm';
import { fileURLToPath } from 'url';
import path from 'path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const code = fs.readFileSync(path.join(root, 'games/hr-desk/game/date-cal.js'), 'utf8');
const sandbox = { window: {}, document: { getElementById: () => null } };
sandbox.window = sandbox;
vm.runInNewContext(code, sandbox);
const DateCal = sandbox.DateCal;

function assert(cond, msg) {
  if (!cond) { console.error('실패', msg); process.exit(1); }
  console.log('통과', msg);
}

const sample = '배우자 출산휴가 20일을 27. 3. 15.부터 연속 사용하면 마지막 날은 27. 4. 9.이다.';
const dates = DateCal.parseDates(sample).map(d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate());
assert(dates.join(',') === '2027-3-15,2027-4-9', '기안서 날짜 두 개 ' + dates.join(','));
const sum = DateCal.summaryOf(sample);
assert(sum === '3/15(월)~4/9(금): 총 26일 · 주말 6일 · 공휴일 0일 · 평일 20일', '3/15~4/9 집계 ' + sum);

const one = DateCal.summaryOf('26. 11. 11.부터 연속 사용');
assert(one.startsWith('기준 11/11(수)'), '날짜 하나면 그 달과 다음 달 ' + one);
assert(!/정답|마지막 날/.test(one), '요약에 정답 문구 없음');

const none = DateCal.parseDates('결재함 3/4 · 기안 14/20 · 제45조 제8호');
assert(none.length === 0, '조문 번호와 점수는 날짜가 아님');

const hol = DateCal.summaryOf('26. 9. 24.부터 26. 9. 28.까지');
assert(hol.includes('공휴일'), hol);
assert(/공휴일 [1-9]/.test(hol), '추석 연휴 평일 공휴일이 센다 ' + hol);

const amend = DateCal.parseDates('① 총재는 수료하지 아니한 자를 임용하지 아니할 수 있다. <개정 2004. 1. 15., 2025. 4. 1.>');
assert(amend.length === 0, '조문 개정 이력 날짜는 무시한다');

const koDates = DateCal.parseDates('④ 2026년 5월 22일 혼인신고를 한 직원이 5월 24일 결혼식을 한 경우, 6월 22일부터 6월 26일까지 경조휴가');
assert(
  koDates.map(d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate()).join(',') === '2026-5-22,2026-5-24,2026-6-22,2026-6-26',
  '한글 연월일 파싱'
);

const cCase3 = DateCal.examCandidates([
  '입사일(수습 시작일) 24. 3. 4. / 임용일 24. 6. 4.',
  '- 본인 결혼 : 결혼식일 26. 11. 7.(토), 혼인신고일 26. 11. 2.(월)',
  '- 결혼휴가 : 26. 11. 11.(수)부터 연속 사용',
  '가. 결혼휴가 5일을 26. 11. 11.부터 연속 사용하면 마지막 날은 26. 11. 17.이다.',
  '나. 결혼휴가는 결혼식일(26. 11. 7.)로부터 30일 이내인 26. 12. 7.에 시작하기만 하면 되고, 마지막 날이 12. 7.을 넘어도 된다.',
  '라. 배우자 출산휴가 20일을 27. 3. 15.부터 연속 사용하면 마지막 날은 27. 4. 9.이다.'
]);
assert(
  cCase3.map(c => c.key).join(',') === '2026-11-11~2026-11-17,2026-11-07~2026-12-07,2027-03-15~2027-04-09',
  '사례 3 날짜 계산 구간 3개만 추출: ' + cCase3.map(c => c.key).join(',')
);
assert(cCase3.map(c => c.label).join('') === '가나라', '사례 3 항목 라벨 추출');

const c2026_11 = DateCal.examCandidates([
  '④ 2026년 5월 22일 혼인신고를 한 직원이 5월 24일 결혼식을 한 경우, 6월 22일부터 6월 26일까지 신혼여행을 위해 5일간 경조휴가를 신청한다면 이를 허가할 수 있다.'
]);
assert(c2026_11.length === 1 && c2026_11[0].key === '2026-05-22~2026-06-26' && c2026_11[0].label === '④', '2026-11 경조휴가 구간 추출');

assert(DateCal.examCandidates(['① 총재는 수료하지 아니한 자 <개정 2004. 1. 15., 2025. 4. 1.>']).length === 0, '조문 본문+개정 이력 제외');
assert(DateCal.examCandidates(['① 2023. 1. 1.부터 2024. 3. 31.까지 감봉 승진제한기간이다.']).length === 0, '90일 초과 장기 기간 제외');
assert(DateCal.examCandidates(['2025년 4월 1일 입사 후 오늘 5월 20일은 실적평가급 지급일입니다.']).length === 0, '일반 안내문 제외');

console.log('date-cal 검사 끝');
