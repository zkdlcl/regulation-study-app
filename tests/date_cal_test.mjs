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

console.log('date-cal 검사 끝');
