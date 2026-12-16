/* 날짜가 적힌 문장 아래에 작은 달력. 주말·공휴일 개수만 세고, 맞는 마지막 날은 계산하지 않는다.
   공휴일은 2024~2028 관공서 공휴일(설·추석·대체공휴일, 2026년부터 노동절·제헌절). 네트워크는 쓰지 않는다. */
(function () {
  const WD = '일월화수목금토';
  /* iso → 이름. 주말과 겹쳐도 표에 넣는다. 신정·현충일은 대체공휴일이 없다. */
  const HOLIDAYS = {
    '2024-01-01': '신정',
    '2024-02-09': '설 연휴', '2024-02-10': '설날', '2024-02-11': '설 연휴', '2024-02-12': '설 대체',
    '2024-03-01': '삼일절', '2024-04-10': '국회의원 선거',
    '2024-05-05': '어린이날', '2024-05-06': '어린이날 대체', '2024-05-15': '부처님오신날',
    '2024-06-06': '현충일', '2024-08-15': '광복절',
    '2024-09-16': '추석 연휴', '2024-09-17': '추석', '2024-09-18': '추석 연휴',
    '2024-10-01': '임시공휴일', '2024-10-03': '개천절', '2024-10-09': '한글날', '2024-12-25': '성탄절',
    '2025-01-01': '신정',
    '2025-01-28': '설 연휴', '2025-01-29': '설날', '2025-01-30': '설 연휴',
    '2025-03-01': '삼일절', '2025-03-03': '삼일절 대체',
    '2025-05-05': '어린이날·부처님오신날', '2025-05-06': '대체공휴일',
    '2025-06-06': '현충일', '2025-08-15': '광복절', '2025-10-03': '개천절',
    '2025-10-05': '추석 연휴', '2025-10-06': '추석', '2025-10-07': '추석 연휴', '2025-10-08': '추석 대체',
    '2025-10-09': '한글날', '2025-12-25': '성탄절',
    '2026-01-01': '신정',
    '2026-02-16': '설 연휴', '2026-02-17': '설날', '2026-02-18': '설 연휴',
    '2026-03-01': '삼일절', '2026-03-02': '삼일절 대체',
    '2026-05-01': '노동절', '2026-05-05': '어린이날',
    '2026-05-24': '부처님오신날', '2026-05-25': '부처님오신날 대체',
    '2026-06-03': '지방선거', '2026-06-06': '현충일', '2026-07-17': '제헌절',
    '2026-08-15': '광복절', '2026-08-17': '광복절 대체',
    '2026-09-24': '추석 연휴', '2026-09-25': '추석', '2026-09-26': '추석 연휴',
    '2026-10-03': '개천절', '2026-10-05': '개천절 대체', '2026-10-09': '한글날', '2026-12-25': '성탄절',
    '2027-01-01': '신정',
    '2027-02-06': '설 연휴', '2027-02-07': '설날', '2027-02-08': '설 연휴', '2027-02-09': '설 대체',
    '2027-03-01': '삼일절',
    '2027-05-01': '노동절', '2027-05-03': '노동절 대체', '2027-05-05': '어린이날', '2027-05-13': '부처님오신날',
    '2027-06-06': '현충일', '2027-07-17': '제헌절', '2027-07-19': '제헌절 대체',
    '2027-08-15': '광복절', '2027-08-16': '광복절 대체',
    '2027-09-14': '추석 연휴', '2027-09-15': '추석', '2027-09-16': '추석 연휴',
    '2027-10-03': '개천절', '2027-10-04': '개천절 대체',
    '2027-10-09': '한글날', '2027-10-11': '한글날 대체',
    '2027-12-25': '성탄절', '2027-12-27': '성탄절 대체',
    '2028-01-01': '신정',
    '2028-01-26': '설 연휴', '2028-01-27': '설날', '2028-01-28': '설 연휴',
    '2028-03-01': '삼일절', '2028-04-12': '국회의원 선거',
    '2028-05-01': '노동절', '2028-05-02': '부처님오신날', '2028-05-05': '어린이날',
    '2028-06-06': '현충일', '2028-07-17': '제헌절', '2028-08-15': '광복절',
    '2028-10-02': '추석 연휴', '2028-10-03': '추석·개천절', '2028-10-04': '추석 연휴', '2028-10-05': '추석 대체',
    '2028-10-09': '한글날', '2028-12-25': '성탄절'
  };

  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function at(y, m, day) { return new Date(y, m - 1, day); }
  function valid(y, m, day) {
    if (m < 1 || m > 12 || day < 1 || day > 31) return null;
    const d = at(y, m, day);
    if (d.getFullYear() !== y || d.getMonth() !== m - 1 || d.getDate() !== day) return null;
    return d;
  }
  function yearOf(raw) {
    const n = +raw;
    if (raw.length === 4) return n;
    return n >= 70 ? 1900 + n : 2000 + n;
  }

  function parseDates(text) {
    const src = String(text || '');
    const found = [];
    const re = /(\d{4}|\d{2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\.?|(\d{1,2})\s*월\s*(\d{1,2})\s*일/g;
    let m;
    while ((m = re.exec(src))) {
      if (m[1]) {
        const d = valid(yearOf(m[1]), +m[2], +m[3]);
        if (d) found.push(d);
      } else {
        found.push({ month: +m[4], day: +m[5], index: m.index });
      }
    }
    const years = found.filter(d => d instanceof Date).map(d => d.getFullYear());
    const fallback = years.length ? years[0] : null;
    const dates = [];
    found.forEach(d => {
      if (d instanceof Date) { dates.push(d); return; }
      if (!fallback) return;
      const real = valid(fallback, d.month, d.day);
      if (real) dates.push(real);
    });
    dates.sort((a, b) => a - b);
    const uniq = [];
    dates.forEach(d => { if (!uniq.length || iso(uniq[uniq.length - 1]) !== iso(d)) uniq.push(d); });
    return uniq;
  }

  function spanOf(dates) {
    const start = dates[0];
    const end = dates[dates.length - 1];
    const one = iso(start) === iso(end);
    if (one) {
      const a = at(start.getFullYear(), start.getMonth() + 1, 1);
      const b = at(start.getFullYear(), start.getMonth() + 3, 0);
      return { start: a, end: b, mentioned: dates, open: true };
    }
    return { start, end, mentioned: dates, open: false };
  }

  function tally(start, end) {
    let total = 0, weekend = 0, holiday = 0;
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      total++;
      const we = d.getDay() === 0 || d.getDay() === 6;
      const hol = !!HOLIDAYS[iso(d)];
      if (we) weekend++;
      else if (hol) holiday++;
    }
    return { total, weekend, holiday, plain: total - weekend - holiday };
  }

  function fmt(d) { return (d.getMonth() + 1) + '/' + d.getDate() + '(' + WD[d.getDay()] + ')'; }

  function summary(span) {
    const t = tally(span.start, span.end);
    const head = span.open
      ? ('기준 ' + fmt(span.mentioned[0]) + ' · ' + fmt(span.start) + '~' + fmt(span.end))
      : (fmt(span.start) + '~' + fmt(span.end));
    return head + ': 총 ' + t.total + '일 · 주말 ' + t.weekend + '일 · 공휴일 ' + t.holiday + '일 · 평일 ' + t.plain + '일';
  }

  function monthsBetween(start, end) {
    const out = [];
    let y = start.getFullYear(), m = start.getMonth();
    const last = end.getFullYear() * 12 + end.getMonth();
    while (y * 12 + m <= last && out.length < 18) {
      out.push({ y, m });
      m++;
      if (m > 11) { m = 0; y++; }
    }
    return out;
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function monthGrid(y, m, span) {
    const box = el('div', 'date-cal-month');
    box.append(el('div', 'date-cal-mh', y + '년 ' + (m + 1) + '월'));
    const dow = el('div', 'date-cal-dow');
    for (const ch of WD) dow.append(el('span', '', ch));
    box.append(dow);
    const grid = el('div', 'date-cal-grid');
    const first = new Date(y, m, 1);
    for (let i = 0; i < first.getDay(); i++) grid.append(el('span', 'date-cal-cell pad', ''));
    const lastDay = new Date(y, m + 1, 0).getDate();
    const startIso = iso(span.start), endIso = iso(span.end);
    const mentioned = {};
    span.mentioned.forEach(d => { mentioned[iso(d)] = 1; });
    for (let day = 1; day <= lastDay; day++) {
      const d = new Date(y, m, day);
      const key = iso(d);
      const hol = HOLIDAYS[key];
      const we = d.getDay() === 0 || d.getDay() === 6;
      const inRange = key >= startIso && key <= endIso;
      let cls = 'date-cal-cell';
      if (hol) cls += ' hol';
      else if (we) cls += ' we';
      if (inRange) cls += ' in';
      if (mentioned[key]) cls += ' mark';
      const cell = el('span', cls, String(day));
      if (hol) cell.title = hol;
      grid.append(cell);
    }
    box.append(grid);
    return box;
  }

  function render(text) {
    const dates = parseDates(text);
    if (!dates.length) return null;
    if (typeof document === 'undefined') return null;
    const span = spanOf(dates);
    const details = el('details', 'date-cal');
    details.open = true;
    const sum = el('summary', '', '날짜 달력');
    details.append(sum);
    details.append(el('p', 'date-cal-sum', summary(span)));
    const months = monthsBetween(span.start, span.end);
    let show = months;
    if (months.length > 3) show = [months[0], months[months.length - 1]];
    const wrap = el('div', 'date-cal-months');
    show.forEach(mm => wrap.append(monthGrid(mm.y, mm.m, span)));
    details.append(wrap);
    if (months.length > 3) details.append(el('p', 'date-cal-note', '사이가 길어 처음 달과 마지막 달만 펼쳤습니다. 일수는 전체 구간입니다.'));
    details.append(el('p', 'date-cal-note', '주말·공휴일 개수만 세었습니다. 맞는 마지막 날은 알려 주지 않습니다.'));
    return details;
  }

  function mount(anchor, text) {
    if (!anchor || !anchor.parentNode) return null;
    const src = text != null ? String(text) : anchor.textContent || '';
    let box = anchor.nextElementSibling;
    if (box && box.classList && box.classList.contains('date-cal')) {
      if (box.dataset.src === src) return box;
      box.remove();
      box = null;
    }
    const node = render(src);
    if (!node) return null;
    node.dataset.src = src;
    anchor.insertAdjacentElement('afterend', node);
    return node;
  }

  function plainOf(node) {
    const clone = node.cloneNode(true);
    clone.querySelectorAll('.date-cal').forEach(n => n.remove());
    return clone.textContent || '';
  }

  function consider(node) {
    if (!node || node.nodeType !== 1) return;
    const text = plainOf(node);
    if (node.dataset.dateCalKey === text) return;
    node.dataset.dateCalKey = text;
    node.querySelectorAll(':scope > .date-cal').forEach(n => n.remove());
    const calc = /(부터|까지|마지막|연속|이내)/.test(text);
    const dates = parseDates(text);
    if (!dates.length) return;
    if (node.id === 'bt-art' && !calc) return;
    if (dates.length < 2 && !calc) return;
    const box = render(text);
    if (box) node.append(box);
  }

  const api = { parseDates, summaryOf: function (text) { const d = parseDates(text); return d.length ? summary(spanOf(d)) : ''; }, mount, consider, HOLIDAYS };
  if (typeof window !== 'undefined') window.DateCal = api;

  if (typeof document !== 'undefined' && document.getElementById && (document.getElementById('p-bt') || document.getElementById('p-quiz') || document.getElementById('p-exam'))) {
    const sel = '.bl-q, .td-q, #p-quiz .card .q, #bt-art';
    const run = () => document.querySelectorAll(sel).forEach(consider);
    const obs = new MutationObserver(() => run());
    obs.observe(document.body, { childList: true, subtree: true });
    run();
  }
})();
