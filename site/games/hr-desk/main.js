// 인사결재 데스크 UI·오디오·도장 연출·규정집 열람 컨트롤러
(async function () {
  const t = await window.GAI18n;
  const DATA = window.HR_DESK_DATA;
  const RULES = window.GAME_RULES;
  const K = window.GAKernel(RULES);
  const params = new URLSearchParams(location.search);
  const FAST = params.has('fast');
  const root = document.documentElement;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  const $ = (id) => document.getElementById(id);
  const el = {
    goal: $('goal'),
    shiftChip: $('shift-chip'),
    shieldMeter: $('shield-meter'),
    shieldIcons: $('shield-icons'),
    shieldCount: $('shield-count'),
    scoreVal: $('score-val'),
    comboVal: $('combo-val'),
    speedVal: $('speed-val'),
    btnLawbook: $('btn-lawbook'),
    btnSound: $('btn-sound'),
    btnPause: $('pause'),
    folderTab: $('folder-tab'),
    btnToggleFolder: $('btn-toggle-folder'),
    btnCloseFolder: $('btn-close-folder'),
    manilaFolder: $('manila-folder'),
    folderHead: $('folder-head'),
    folderTheme: $('folder-theme'),
    caseDots: $('case-dots'),
    dossierBody: $('dossier-body'),
    folderLawChips: $('folder-law-chips'),
    officerBar: $('officer-bar'),
    officerPortrait: $('officer-portrait'),
    officerName: $('officer-name'),
    officerLine: $('officer-line'),
    binderFrame: $('binder-frame'),
    docNo: $('doc-no'),
    auditModePill: $('audit-mode-pill'),
    auditModeText: $('audit-mode-text'),
    docMarker: $('doc-marker'),
    docStep: $('doc-step'),
    docDrafter: $('doc-drafter'),
    docSealSlot: $('doc-seal-slot'),
    docText: $('doc-text'),
    stampFx: $('stamp-fx'),
    stampDeck: $('stamp-deck'),
    feedbackSlip: $('feedback-slip'),
    endingCard: $('ending-card'),
    endingBanner: $('ending-banner'),
    endingSeal: $('ending-seal'),
    result: $('result'),
    endingCause: $('ending-cause'),
    endingStats: $('ending-stats'),
    btnWrongToggle: $('btn-wrong-toggle'),
    wrongDrawer: $('wrong-drawer'),
    readyOverlay: $('ready-overlay'),
    pauseOverlay: $('pause-overlay'),
    btnStart: $('btn-start'),
    btnResume: $('btn-resume'),
    btnReset: $('btn-reset'),
    endReset: $('end-reset'),
    readyCaseChips: $('ready-case-chips'),
    endingCaseChips: $('ending-case-chips'),
    lawModal: $('law-modal'),
    lawModalClose: $('law-modal-close'),
    lawModalChips: $('law-modal-chips'),
    lawModalBody: $('law-modal-body'),
    ceremony: $('ceremony'),
  };

  // 별도 localStorage 키로 최고 기록/속도 보너스 관리 (state/progress 미접촉)
  const STORE_KEY = 'orgmaster.game.hrdesk.v1';
  let soundOn = false;
  let audioCtx = null;
  let docShownAt = performance.now();
  let speedBonusTotal = 0;
  let runState = 'ready'; // ready | playing | paused | ended
  let toastTimer = null;

  const reasonLabel = (id) => DATA.reasons.find((r) => r.id === id)?.short || id;

  function loadStats() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; }
    catch { return {}; }
  }
  function saveRunStat(S, outcome) {
    try {
      const prev = loadStats();
      const totalScore = S.score + speedBonusTotal;
      const runs = Array.isArray(prev.runs) ? prev.runs : [];
      runs.unshift({
        at: Date.now(),
        outcome,
        correct: S.correctCount,
        total: S.totalDocs,
        score: totalScore,
        caseFilter: S.caseFilter || 'all',
      });
      localStorage.setItem(STORE_KEY, JSON.stringify({
        bestScore: Math.max(prev.bestScore || 0, totalScore),
        runs: runs.slice(0, 10),
      }));
    } catch { /* storage unavailable */ }
  }

  // ── Web Audio API 합성 효과음 (도장 쾅 / 감사 버저 / 통과 차임) ──
  function ensureAudio() {
    if (!audioCtx && typeof AudioContext !== 'undefined') {
      audioCtx = new AudioContext();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }
  function playSfx(kind) {
    if (!soundOn || FAST) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    if (kind === 'approve' || kind === 'reject') {
      // 묵직한 고무도장 THUD + 밝은 확인음
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.09);
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.start(now);
      osc.stop(now + 0.12);

      const chime = ctx.createOscillator();
      const cg = ctx.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(kind === 'approve' ? 660 : 520, now + 0.05);
      chime.frequency.setValueAtTime(kind === 'approve' ? 880 : 740, now + 0.11);
      cg.gain.setValueAtTime(0.11, now + 0.05);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      chime.connect(cg); cg.connect(ctx.destination);
      chime.start(now + 0.05); chime.stop(now + 0.25);
    } else if (kind === 'audit') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(195, now);
      osc.frequency.linearRampToValueAtTime(130, now + 0.22);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.26);
    }
  }

  // ── 볼드 코믹 오피스 주무관 / 감사관 SVG 초상화 ──
  function portraitSvg(mood) {
    if (mood === 'bad' || mood === 'lost') {
      // 날카로운 감사관 (뿔테 안경 번쩍)
      return `<svg viewBox="0 0 64 64" width="54" height="54" aria-hidden="true">
        <rect x="14" y="42" width="36" height="22" rx="6" fill="#991b1b" stroke="#18181b" stroke-width="3"/>
        <path d="M27 42l5 12 5-12" fill="#fffaf0" stroke="#18181b" stroke-width="2.5"/>
        <circle cx="32" cy="27" r="16" fill="#fed7aa" stroke="#18181b" stroke-width="3"/>
        <path d="M16 24c1-11 31-11 32 0-4-4-28-4-32 0z" fill="#18181b"/>
        <rect x="20" y="23" width="10" height="7" rx="1.5" fill="#fff" stroke="#18181b" stroke-width="2.5"/>
        <rect x="34" y="23" width="10" height="7" rx="1.5" fill="#fff" stroke="#18181b" stroke-width="2.5"/>
        <line x1="30" y1="26" x2="34" y2="26" stroke="#18181b" stroke-width="2.5"/>
        <path d="M20 20l9 2M44 20l-9 2" stroke="#18181b" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M26 36c3-3 9-3 12 0" fill="none" stroke="#18181b" stroke-width="2.5" stroke-linecap="round"/>
      </svg>`;
    }
    const happy = mood === 'combo' || mood === 'won';
    return `<svg viewBox="0 0 64 64" width="54" height="54" aria-hidden="true">
      <rect x="14" y="42" width="36" height="22" rx="6" fill="#1d4ed8" stroke="#18181b" stroke-width="3"/>
      <path d="M27 42l5 11 5-11" fill="#fffaf0" stroke="#18181b" stroke-width="2.5"/>
      <line x1="32" y1="47" x2="32" y2="62" stroke="#c82829" stroke-width="3.5"/>
      <circle cx="32" cy="27" r="16" fill="#ffedd5" stroke="#18181b" stroke-width="3"/>
      <path d="M16 25c0-12 32-12 32 0-3-5-10-8-16-8s-13 3-16 8z" fill="#18181b"/>
      <circle cx="26" cy="27" r="2.2" fill="#18181b"/>
      <circle cx="38" cy="27" r="2.2" fill="#18181b"/>
      ${happy
        ? '<path d="M24 33c3 5 13 5 16 0" fill="#fff" stroke="#18181b" stroke-width="2.5" stroke-linecap="round"/>'
        : '<path d="M26 34c3 2.5 9 2.5 12 0" fill="none" stroke="#18181b" stroke-width="2.5" stroke-linecap="round"/>'}
    </svg>`;
  }

  function showCeremony(text) {
    if (FAST) return;
    el.ceremony.textContent = text;
    el.ceremony.classList.add('go');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.ceremony.classList.remove('go'), 1500);
  }

  function triggerStampFx(kind, label) {
    el.stampFx.className = `stamp-fx fx-${kind}`;
    el.stampFx.textContent = label;
    void el.stampFx.offsetWidth;
    el.stampFx.classList.add('show');
  }

  function setRunState(next) {
    runState = next;
    root.dataset.gaState = next;
    el.readyOverlay.hidden = next !== 'ready';
    el.pauseOverlay.hidden = next !== 'paused';
    el.btnPause.hidden = next !== 'playing';
    if (next === 'playing') {
      docShownAt = performance.now();
    } else if (next === 'paused') {
      el.btnResume.focus({ preventScroll: true });
    } else if (next === 'ready') {
      el.btnStart.focus({ preventScroll: true });
    }
    window.dispatchEvent(new Event('ga:run-state'));
  }

  // ── 사례 선택 필터 칩 (전체 20건 또는 사례 1~4 단독 연습) ──
  function applyCaseFilter(caseId) {
    const url = new URL(location.href);
    if (caseId) url.searchParams.set('case', caseId);
    else url.searchParams.delete('case');
    history.replaceState(null, '', url);
    speedBonusTotal = 0;
    K.api.reset(Number(params.get('seed')) || 1);
    renderCaseChips();
    setRunState('playing');
  }

  function renderCaseChips() {
    const active = K.S?.caseFilter || '';
    const chips = [
      { id: '', label: `전체 ${DATA.docs.length}건` },
      ...DATA.cases.map((c) => ({ id: c.id, label: `${c.title} (${c.docIds.length}건)` })),
    ];
    for (const host of [el.readyCaseChips, el.endingCaseChips]) {
      host.innerHTML = '';
      for (const ch of chips) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'filter-chip' + (active === ch.id ? ' active' : '');
        b.textContent = ch.label;
        b.addEventListener('click', () => applyCaseFilter(ch.id));
        host.append(b);
      }
    }
  }

  // ── 규정집 빠른 열람 모달 ──
  function openLawModal(initialKey) {
    const refs = Object.values(DATA.lawRefs);
    const activeKey = initialKey && DATA.lawRefs[initialKey] ? initialKey : refs[0]?.key;
    el.lawModalChips.innerHTML = '';
    for (const ref of refs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'filter-chip' + (ref.key === activeKey ? ' active' : '');
      b.textContent = ref.label;
      b.addEventListener('click', () => showLawRef(ref.key));
      el.lawModalChips.append(b);
    }
    showLawRef(activeKey);
    if (!el.lawModal.open) el.lawModal.showModal();
  }

  function showLawRef(key) {
    const ref = DATA.lawRefs[key];
    if (!ref) return;
    for (const btn of el.lawModalChips.children) {
      btn.classList.toggle('active', btn.textContent === ref.label);
    }
    el.lawModalBody.innerHTML = '';
    const h = document.createElement('h4');
    h.textContent = ref.title ? `${ref.label} (${ref.title})` : ref.label;
    const p = document.createElement('div');
    p.textContent = ref.text;
    el.lawModalBody.append(h, p);
  }

  function renderFeedback(res) {
    if (!res) {
      el.feedbackSlip.hidden = true;
      return;
    }
    el.feedbackSlip.hidden = false;
    el.feedbackSlip.className = 'feedback-slip ' + (res.ok ? 'slip-ok' : 'slip-bad');
    const titleMsg = t(`feedback.${res.kind}`, { reason: reasonLabel(res.reasonId) });
    const badgeText = res.ok
      ? `${res.docNo} · +${res.pointsGained}점`
      : (res.shieldDelta > 0 ? `${res.docNo} · 감사 지적 (-${res.shieldDelta})` : `${res.docNo} · 시정 권고 (지도 차감 면제)`);

    el.feedbackSlip.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'slip-head';
    const badge = document.createElement('span');
    badge.className = 'slip-badge';
    badge.textContent = badgeText;
    const title = document.createElement('span');
    title.className = 'slip-title';
    title.textContent = titleMsg;
    head.append(badge, title);
    el.feedbackSlip.append(head);

    if (res.quotes && res.quotes.length) {
      const q = res.quotes[0];
      const qp = document.createElement('p');
      qp.className = 'slip-quote';
      const strong = document.createElement('strong');
      strong.textContent = `${q.cite} `;
      qp.append(strong, document.createTextNode(`「${q.quote}」`));
      el.feedbackSlip.append(qp);
    }
    if (res.calc) {
      const cp = document.createElement('p');
      cp.className = 'slip-calc';
      cp.textContent = `계산: ${res.calc}`;
      el.feedbackSlip.append(cp);
    }
    if (!res.ok) {
      const tp = document.createElement('p');
      tp.className = 'slip-trap';
      tp.textContent = `함정 주의: ${res.trap}`;
      el.feedbackSlip.append(tp);
      const wp = document.createElement('p');
      wp.className = 'slip-why';
      wp.textContent = `해설: ${res.why}`;
      el.feedbackSlip.append(wp);
    }
  }

  function renderWrongDrawer(S) {
    el.wrongDrawer.innerHTML = '';
    for (const w of S.wrongDocs) {
      const box = document.createElement('div');
      box.className = 'wrong-item';
      const h = document.createElement('h4');
      h.textContent = `${w.caseTitle} [${w.marker}] ${w.docNo} — 정답: ${w.verdict === 'approve' ? '결재 승인' : `반려 (${reasonLabel(w.reasonId)})`}`;
      const p1 = document.createElement('p');
      p1.textContent = w.text;
      const p2 = document.createElement('p');
      p2.innerHTML = '';
      p2.textContent = w.quotes.map((q) => `${q.cite} 「${q.quote}」`).join(' / ');
      const p3 = document.createElement('p');
      p3.textContent = (w.calc ? `계산: ${w.calc} · ` : '') + `함정: ${w.trap}`;
      box.append(h, p1, p2, p3);
      el.wrongDrawer.append(box);
    }
  }

  // ── 메인 렌더러 (상태에서 모든 DOM 갱신) ──
  function render() {
    const S = K.S;
    const status = K.api.status();
    const docs = RULES.getDocs(S.caseFilter);
    const activeDoc = docs[Math.min(S.docIndex, docs.length - 1)];
    const activeCase = DATA.cases.find((c) => c.id === activeDoc.caseId) || DATA.cases[0];

    // 상단 HUD
    const shownIndex = Math.min(S.docIndex + 1, S.totalDocs);
    const caseTotal = S.caseFilter ? 1 : DATA.cases.length;
    const caseNo = S.caseFilter ? 1 : activeCase.index + 1;
    el.shiftChip.textContent = `${t('hud.shift', { caseNo, caseTotal })} · ${t('hud.doc', { done: shownIndex, total: S.totalDocs })}`;
    el.scoreVal.textContent = String(S.score + speedBonusTotal);
    el.comboVal.hidden = S.combo < 2;
    el.comboVal.textContent = `${S.combo}연속`;
    el.speedVal.hidden = speedBonusTotal <= 0;
    el.speedVal.textContent = `속도 +${speedBonusTotal}`;

    el.shieldMeter.dataset.gaLevel = S.shields <= 1 ? 'danger' : 'ok';
    el.shieldCount.textContent = `${S.shields}/${S.maxShields}`;
    el.shieldIcons.innerHTML = '';
    const SHIELD_OK_SVG = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.5 13.5 3.5v4.2c0 3.3-2.3 5.7-5.5 6.8C4.8 13.4 2.5 11 2.5 7.7V3.5L8 1.5z"/><path d="m5.5 8 1.7 1.7 3.3-3.5"/></svg>';
    const SHIELD_BAD_SVG = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M4.5 4.5 11.5 11.5M11.5 4.5 4.5 11.5"/></svg>';
    for (let i = 0; i < S.maxShields; i++) {
      const pip = document.createElement('span');
      const intact = i < S.shields;
      pip.className = 'shield-pip' + (intact ? '' : ' broken');
      pip.innerHTML = intact ? SHIELD_OK_SVG : SHIELD_BAD_SVG;
      pip.title = intact ? '감사 신뢰도 유지' : '감사 지적 차감';
      el.shieldIcons.append(pip);
    }

    el.goal.hidden = status !== 'playing';
    el.goal.textContent = t(S.turn ? 'goal.next' : 'goal');

    // 좌측 마닐라 서류철
    el.folderTab.textContent = `${activeCase.shiftTitle} · ${activeCase.dept}`;
    el.folderHead.textContent = activeCase.head;
    el.folderTheme.textContent = activeCase.theme;

    const caseDocs = docs.filter((d) => d.caseId === activeCase.id);
    const histMap = new Map(S.history.map((h) => [h.docId, h.ok]));
    el.caseDots.innerHTML = '';
    for (const d of caseDocs) {
      const dot = document.createElement('span');
      const done = histMap.has(d.docId);
      const isCur = status === 'playing' && activeDoc.docId === d.docId;
      dot.className = 'c-dot' + (done ? (histMap.get(d.docId) ? ' ok' : ' bad') : (isCur ? ' cur' : ''));
      dot.textContent = d.marker;
      el.caseDots.append(dot);
    }

    el.dossierBody.innerHTML = '';
    for (const sec of activeCase.bogiSections) {
      const card = document.createElement('div');
      card.className = 'dossier-card';
      const h = document.createElement('h3');
      h.textContent = sec.heading;
      card.append(h);
      if (sec.lines.length) {
        const ul = document.createElement('ul');
        for (const line of sec.lines) {
          const li = document.createElement('li');
          li.textContent = line;
          ul.append(li);
        }
        card.append(ul);
      }
      el.dossierBody.append(card);
    }

    // 현재 사례 관련 조문 원문 칩
    const caseLawKeys = [];
    for (const d of caseDocs) {
      for (const q of d.quotes) {
        if (!caseLawKeys.includes(q.artKey)) caseLawKeys.push(q.artKey);
      }
    }
    el.folderLawChips.innerHTML = '';
    for (const key of caseLawKeys) {
      const ref = DATA.lawRefs[key];
      if (!ref) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'law-chip';
      b.textContent = ref.label;
      b.addEventListener('click', () => openLawModal(key));
      el.folderLawChips.append(b);
    }

    // 우측 캐릭터 리액션
    el.officerBar.className = `officer-bar mood-${S.officerMood}`;
    el.officerPortrait.innerHTML = portraitSvg(S.officerMood);
    el.officerName.textContent = (S.officerMood === 'bad' || S.officerMood === 'lost')
      ? '김팀장 · 감사실'
      : `${activeCase.drafter} · ${activeCase.dept}`;
    el.officerLine.textContent = t(`officer.${S.officerMood}`, { combo: S.combo });
    if (S.lastAction) el.officerLine.dataset.gaConfirmed = S.lastAction;
    else delete el.officerLine.dataset.gaConfirmed;

    // 결재 중 vs 종료 화면
    const playing = status === 'playing';
    el.binderFrame.hidden = !playing;
    el.endingCard.hidden = playing;

    if (playing) {
      el.docNo.textContent = activeDoc.docNo;
      const pen = RULES.auditPenalty(activeDoc.caseIndex, S.caseFilter);
      el.auditModeText.textContent = RULES.auditModeLabel(activeDoc.caseIndex, S.caseFilter);
      el.auditModePill.classList.toggle('strict', pen >= 2);
      el.docMarker.textContent = `기안 [${activeDoc.marker}]`;
      el.docStep.textContent = `${S.docIndex + 1} / ${S.totalDocs}`;
      el.docDrafter.textContent = activeDoc.drafter;
      el.docSealSlot.textContent = '결재 대기';
      el.docText.textContent = activeDoc.text;
      const calAnchor = el.docText.closest('.doc-text-wrap') || el.docText;
      if (window.DateCal) DateCal.mount(calAnchor, activeDoc.text);
      // 액션 버튼 aria-pressed 초기화
      for (const btn of el.stampDeck.querySelectorAll('[data-ga-action]')) {
        btn.setAttribute('aria-pressed', 'false');
      }
    } else {
      const won = status === 'won';
      el.endingBanner.className = 'ending-banner' + (won ? '' : ' lost');
      el.endingSeal.textContent = won ? '전 건 통과' : '결재 정지';
      el.result.textContent = t(`ending.${status}`);
      if (!won) {
        const causeKey = S.lossCause || 'audit';
        el.endingCause.hidden = false;
        el.endingCause.dataset.gaCause = causeKey;
        el.endingCause.textContent = t(`cause.${causeKey}`);
      } else {
        el.endingCause.hidden = true;
        delete el.endingCause.dataset.gaCause;
      }
      const totalScore = S.score + speedBonusTotal;
      const best = Math.max(loadStats().bestScore || 0, totalScore);
      el.endingStats.innerHTML = [
        ['정답 건수', `${S.correctCount}/${S.totalDocs}`],
        ['총점', `${totalScore}점`],
        ['최대 연속', `${S.maxCombo}회`],
        ['최고 기록', `${best}점`],
      ].map(([k, v]) => `<div class="stat-box"><span>${k}</span><strong>${v}</strong></div>`).join('');

      const hasWrong = S.wrongDocs.length > 0;
      el.btnWrongToggle.hidden = !hasWrong;
      el.btnWrongToggle.textContent = `오답 서류함 보기 (${S.wrongDocs.length}건)`;
      el.wrongDrawer.hidden = true;
      if (hasWrong) renderWrongDrawer(S);
    }

    renderFeedback(playing ? S.lastResult : null);
  }

  // ── 사용자 입력 연결 (playing 상태에서만 처리 — ready/paused 중 터치 관통 차단) ──
  function handleAction(actionId) {
    if (runState !== 'playing') return;
    if (K.api.status() !== 'playing') return;

    const elapsedSec = (performance.now() - docShownAt) / 1000;
    const ok = K.api.step(actionId);
    if (!ok) return;

    const res = K.S.lastResult;
    if (res) {
      if (res.ok) {
        // 시간 압박은 없되 25초 이내 정확한 결재 시 속도 보너스 지급
        if (elapsedSec <= 25 && !FAST) {
          const bonus = elapsedSec <= 10 ? 30 : 15;
          speedBonusTotal += bonus;
        }
        const fxKind = res.chosen === 'approve' ? 'approve' : 'reject';
        triggerStampFx(fxKind, res.chosen === 'approve' ? t('stamp.approved') : t('stamp.rejected'));
        playSfx(fxKind);
        if (K.S.combo >= 3) showCeremony(`${K.S.combo}연속 무결점 결재!`);
      } else {
        triggerStampFx('audit', res.chosen === 'defer' ? t('stamp.deferred') : t('stamp.audit'));
        playSfx('audit');
      }
    }
    docShownAt = performance.now();
    render();
  }

  document.body.addEventListener('pointerdown', (e) => {
    const actBtn = e.target.closest('[data-ga-action]');
    if (actBtn) actBtn.setAttribute('aria-pressed', 'true');
  });

  document.body.addEventListener('click', (e) => {
    const startBtn = e.target.closest('[data-ga-ui="start"]');
    if (startBtn) {
      setRunState('playing');
      return;
    }
    const pauseBtn = e.target.closest('[data-ga-ui="pause"]');
    if (pauseBtn) {
      if (runState === 'playing') setRunState('paused');
      return;
    }
    const resumeBtn = e.target.closest('[data-ga-ui="resume"]');
    if (resumeBtn) {
      if (runState === 'paused') setRunState('playing');
      return;
    }
    const resetBtn = e.target.closest('[data-ga-ui="reset"]');
    if (resetBtn) {
      speedBonusTotal = 0;
      K.api.reset(Number(params.get('seed')) || 1);
      setRunState('ready');
      return;
    }
    const restartBtn = e.target.closest('[data-ga-restart]');
    if (restartBtn) {
      speedBonusTotal = 0;
      K.api.reset(Number(params.get('seed')) || 1);
      setRunState('playing');
      return;
    }
    const actBtn = e.target.closest('[data-ga-action]');
    if (actBtn) {
      handleAction(actBtn.getAttribute('data-ga-action'));
    }
  });

  // 키보드 단축키 (1 승인, 2~5 반려사유, 0 보류, L 규정집, Esc 일시정지, Enter 시작)
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (el.lawModal.open) {
      if (e.key === 'Escape') el.lawModal.close();
      return;
    }
    if (runState === 'ready') {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setRunState('playing');
      }
      return;
    }
    if (runState === 'paused') {
      if (e.key === 'Escape') {
        e.preventDefault();
        setRunState('playing');
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        speedBonusTotal = 0;
        K.api.reset(Number(params.get('seed')) || 1);
        setRunState('ready');
      }
      return;
    }
    if (runState === 'ended') {
      if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        speedBonusTotal = 0;
        K.api.reset(Number(params.get('seed')) || 1);
        setRunState('playing');
      }
      return;
    }
    if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
      e.preventDefault();
      setRunState('paused');
      return;
    }
    if (e.key.toLowerCase() === 'l') {
      e.preventDefault();
      openLawModal();
      return;
    }
    const keyMap = {
      '1': 'approve',
      '2': 'reject-period',
      '3': 'reject-authority',
      '4': 'reject-career',
      '5': 'reject-discipline',
      '0': 'defer',
    };
    if (keyMap[e.key]) {
      e.preventDefault();
      handleAction(keyMap[e.key]);
    }
  });

  el.btnLawbook.addEventListener('click', () => openLawModal());
  el.lawModalClose.addEventListener('click', () => el.lawModal.close());
  el.lawModal.addEventListener('click', (e) => { if (e.target === el.lawModal) el.lawModal.close(); });

  el.btnSound.addEventListener('click', () => {
    soundOn = !soundOn;
    el.btnSound.setAttribute('aria-pressed', String(soundOn));
    el.btnSound.textContent = t(soundOn ? 'hud.soundOn' : 'hud.soundOff');
    if (soundOn) playSfx('approve');
  });

  function setMobileFolderOpen(open) {
    el.manilaFolder.classList.toggle('collapsed', !open);
    el.btnToggleFolder.setAttribute('aria-expanded', String(open));
    el.btnToggleFolder.textContent = open ? '서류철 접기' : '서류철 보기';
  }

  el.btnToggleFolder.addEventListener('click', () => {
    setMobileFolderOpen(el.manilaFolder.classList.contains('collapsed'));
  });
  el.btnCloseFolder.addEventListener('click', () => setMobileFolderOpen(false));

  el.btnWrongToggle.addEventListener('click', () => {
    el.wrongDrawer.hidden = !el.wrongDrawer.hidden;
  });

  // ── 커널 이벤트 구독 (자동화/에이전트 step 호출 시에도 상태 동기화) ──
  K.on((ev) => {
    if (ev === 'step') {
      if (runState === 'ready') setRunState('playing');
      const st = K.api.status();
      if (st !== 'playing') {
        saveRunStat(K.S, st);
        setRunState('ended');
      }
    } else if (ev === 'reset') {
      speedBonusTotal = 0;
      el.stampFx.className = 'stamp-fx';
      if (runState === 'ended') setRunState('playing');
    } else if (ev === 'restore') {
      const st = K.api.status();
      setRunState(st === 'playing' ? 'playing' : 'ended');
    }
    render();
  });

  // 좁은 화면(폰 390×844)에서는 서류철을 기본 접힘 상태로 두고 '서류철 보기' 탭 시 전체 시트로 펼침
  function syncMobileFolder() {
    const narrow = window.innerWidth <= 860;
    setMobileFolderOpen(!narrow);
  }
  syncMobileFolder();
  window.addEventListener('resize', syncMobileFolder);

  // 초기 기동
  K.api.structureParameters = () => RULES.structureParameters();
  K.api.setStructureParameter = (slot, key, value) => RULES.setStructureParameter(slot, key, value);
  K.api.reset(Number(params.get('seed')) || 1);
  window.__GA__ = K.api;
  renderCaseChips();
  render();
  setRunState('ready');
})();
