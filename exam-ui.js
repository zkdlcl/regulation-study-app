/* 기출·스터디 풀이 화면 UI/UX 강화: 지문·보기 상자·파이프 표·선택 카드 분리 */
(function(){
  const CIRC_LINE_RE = /^([①②③④⑤⑥])(?:\s+(.*)|(.*))$/;
  const ITEM_RE = /^(가|나|다|라|마|바|사|아|자|차|ㄱ|ㄴ|ㄷ|ㄹ|ㅁ|ㅂ|[A-F]|\d{1,2})\.\s+(.+)$/;
  const CIRC_ITEM_RE = /^([㉮-㉻]|[①-⑳])\s+(.+)$/;
  const BUL_RE = /^[·•\-]\s+(.+)$/;
  const BOX_HEAD_RE = /^\s*(?:【보기】|\[보기\]|<보기>)\s*(.*)$/;
  const KV_HEAD_RE = /^(지급내역|구분|항목|계급|경력구분|발령일자)$/;

  /* 객관식 문제 본문 끝의 선지(①~⑥)를 떼어 내어 카드 버튼에 배치할 수 있도록 분리한다 */
  function splitExamChoices(q, choices){
    const raw = String(q || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const lines = raw.split('\n');
    if (!choices || choices.length < 2) return null;

    // Case A: 줄 시작 선지 (마지막 ① 줄부터 끝까지 순서대로 choices 기호 1회씩)
    let startIdx = -1;
    for (let i = lines.length - 1; i >= 0; i--){
      if (/^\s*①(?:\s|$|[^0-9])/.test(lines[i])){ startIdx = i; break; }
    }
    if (startIdx > 0){
      const items = [];
      let expected = 0;
      let valid = true;
      for (let i = startIdx; i < lines.length; i++){
        const t = lines[i].trim();
        if (!t) continue;
        const m = CIRC_LINE_RE.exec(t);
        if (m && expected < choices.length && m[1] === choices[expected]){
          items.push({ mark: m[1], text: (m[2] || m[3] || '').trim() });
          expected++;
        } else if (items.length > 0){
          items[items.length - 1].text = (items[items.length - 1].text + ' ' + t).trim();
        } else {
          valid = false;
          break;
        }
      }
      const stem = lines.slice(0, startIdx).join('\n').trim();
      if (valid && stem && items.length === choices.length && items.every(x => x.text)){
        return { stem, items };
      }
    }

    // Case B: 한 줄 인라인 선지 (마지막 비어 있지 않은 줄이 ①로 시작하고 모든 choices 기호 포함)
    let lastIdx = -1;
    for (let i = lines.length - 1; i >= 0; i--){
      if (lines[i].trim()){ lastIdx = i; break; }
    }
    if (lastIdx > 0){
      const lastLine = lines[lastIdx].trim();
      if (lastLine.startsWith(choices[0])){
        const pos = [];
        let cursor = 0;
        let ok = true;
        for (const c of choices){
          const idx = lastLine.indexOf(c, cursor);
          if (idx < 0){ ok = false; break; }
          pos.push(idx);
          cursor = idx + c.length;
        }
        const stem = lines.slice(0, lastIdx).join('\n').trim();
        if (ok && stem && pos[0] === 0){
          const items = pos.map((p, k) => {
            const end = k + 1 < pos.length ? pos[k + 1] : lastLine.length;
            return { mark: choices[k], text: lastLine.slice(p + choices[k].length, end).trim() };
          });
          if (items.every(x => x.text)) return { stem, items };
        }
      }
    }
    return null;
  }

  /* 연속된 파이프(|) 구분 줄을 HTML 표로 변환한다 */
  function renderPipeTable(block){
    const rows = block.map(l => l.split('|').map(c => c.trim()));
    const cols = Math.max(...rows.map(r => r.length));
    if (cols < 2) return block.map(l => `<p class="xq-p">${esc(l)}</p>`).join('');

    const isKv = cols === 2 && rows.length >= 2 && !KV_HEAD_RE.test(rows[0][0]);
    if (isKv){
      const trs = rows.map(r => `<tr><th>${esc(r[0] || '')}</th><td>${esc(r[1] || '')}</td></tr>`).join('');
      return `<div class="tw"><table class="xq-tbl xq-tbl-kv"><tbody>${trs}</tbody></table></div>`;
    }

    const hRow = rows[0];
    let hCells = '';
    if (hRow.length === cols - 1 && cols >= 3 && /^(재직기간|기간|내용|대상|금액)$/.test(hRow[1] || '')){
      hCells = hRow.map((c, idx) => `<th${idx === 1 ? ' colspan="2"' : ''}>${esc(c)}</th>`).join('');
    } else if (hRow.length < cols){
      hCells = hRow.map((c, idx) => `<th${idx === hRow.length - 1 ? ` colspan="${cols - hRow.length + 1}"` : ''}>${esc(c)}</th>`).join('');
    } else {
      hCells = hRow.map(c => `<th>${esc(c)}</th>`).join('');
    }

    const bodyRows = rows.slice(1).map(r => {
      const padded = r.slice();
      while (padded.length < cols) padded.push('');
      return '<tr>' + padded.slice(0, cols).map(c => `<td>${esc(c)}</td>`).join('') + '</tr>';
    }).join('');

    return `<div class="tw"><table class="xq-tbl"><thead><tr>${hCells}</tr></thead><tbody>${bodyRows}</tbody></table></div>`;
  }

  /* 본문/보기 내부 줄 목록을 단락·소제목·표·항목 리스트·각주로 구조화한다 */
  function renderExamLines(lines){
    const out = [];
    let i = 0;
    while (i < lines.length){
      const t = lines[i].trim();
      if (!t){ i++; continue; }

      if (t.includes('|')){
        let j = i;
        const block = [];
        while (j < lines.length && lines[j].trim().includes('|')){
          block.push(lines[j].trim());
          j++;
        }
        if (block.length >= 2){
          out.push(renderPipeTable(block));
          i = j;
          continue;
        }
      }

      const nextNonEmpty = (() => {
        for (let k = i + 1; k < lines.length; k++){
          const nt = lines[k].trim();
          if (nt) return nt;
        }
        return '';
      })();

      if (t.startsWith('※')){
        out.push(`<p class="xq-note">${esc(t)}</p>`);
      } else if (ITEM_RE.test(t)){
        const m = ITEM_RE.exec(t);
        out.push(`<div class="xq-li"><span class="xq-lk">${esc(m[1])}.</span><span class="xq-lt">${esc(m[2])}</span></div>`);
      } else if (CIRC_ITEM_RE.test(t)){
        const m = CIRC_ITEM_RE.exec(t);
        out.push(`<div class="xq-li"><span class="xq-lk">${esc(m[1])}</span><span class="xq-lt">${esc(m[2])}</span></div>`);
      } else if (BUL_RE.test(t)){
        const m = BUL_RE.exec(t);
        out.push(`<div class="xq-bul"><span class="xq-lk" aria-hidden="true">·</span><span class="xq-lt">${esc(m[1])}</span></div>`);
      } else if (nextNonEmpty && nextNonEmpty.includes('|') && t.length <= 28 && !/[.?!]$/.test(t)){
        out.push(`<div class="xq-sub">${esc(t)}</div>`);
      } else {
        out.push(`<p class="xq-p">${esc(t)}</p>`);
      }
      i++;
    }
    return out.join('');
  }

  /* 발문과 【보기】 상자를 분리해 HTML 문자열로 반환한다 */
  function renderExamStem(stemText){
    const lines = String(stemText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const boxIdx = lines.findIndex(l => BOX_HEAD_RE.test(l));

    if (boxIdx >= 0){
      const headLines = lines.slice(0, boxIdx).map(l => l.trim()).filter(Boolean);
      const mHead = BOX_HEAD_RE.exec(lines[boxIdx]);
      const boxLines = [];
      if (mHead && mHead[1].trim()) boxLines.push(mHead[1].trim());
      boxLines.push(...lines.slice(boxIdx + 1));

      const stemHtml = headLines.map(l =>
        l.startsWith('※') ? `<p class="xq-note">${esc(l)}</p>` : `<p class="xq-stem">${esc(l)}</p>`
      ).join('');
      const boxInner = renderExamLines(boxLines);
      return `${stemHtml}${boxInner ? `<div class="xq-box"><div class="xq-box-h">보기</div>${boxInner}</div>` : ''}`;
    }

    const firstIdx = lines.findIndex(l => l.trim());
    if (firstIdx < 0) return '';
    const firstLine = lines[firstIdx].trim();
    const rest = lines.slice(firstIdx + 1);
    const hasRest = rest.some(l => l.trim());

    if (!/^제\s*\d+\s*조/.test(firstLine)){
      return `<p class="xq-stem">${esc(firstLine)}</p>${hasRest ? renderExamLines(rest) : ''}`;
    }
    return renderExamLines(lines);
  }

  function enhanceExamView(){
    if (typeof X === 'undefined' || X.done) return;
    const e = X.queue && X.queue[X.i];
    if (!e || e.kind === 'bl') return;
    const qEl = document.querySelector('#p-exam .xq');
    const xcsEl = document.querySelector('#p-exam .xcs');
    if (!qEl) return;

    let stemText = e.q;
    if (e.kind === 'mc' && xcsEl){
      const choices = typeof exChoices === 'function' ? exChoices(e) : [];
      const split = splitExamChoices(e.q, choices);
      if (split){
        stemText = split.stem;
        const btns = xcsEl.querySelectorAll('[data-xc]');
        split.items.forEach((item, idx) => {
          const btn = btns[idx];
          if (!btn) return;
          btn.classList.add('xc-rich');
          btn.innerHTML = `<span class="xc-no">${esc(item.mark)}</span><span class="xc-tx">${esc(item.text)}</span>`;
        });
        const maxLen = Math.max(...split.items.map(x => x.text.length));
        xcsEl.classList.add(maxLen <= 14 && split.items.length <= 4 ? 'xcs-grid' : 'xcs-list');
      } else {
        xcsEl.classList.add('xcs-even');
      }
    } else if (e.kind === 'ox' && xcsEl){
      xcsEl.classList.add('xcs-ox');
    }

    qEl.classList.add('xq-rich');
    qEl.innerHTML = renderExamStem(stemText);
  }

  if (typeof drawX === 'function'){
    const _drawXUi = drawX;
    drawX = function(){
      _drawXUi.apply(this, arguments);
      enhanceExamView();
    };
  }
})();
