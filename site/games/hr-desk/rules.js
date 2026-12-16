// 순수 결정론적 게임 규칙 (DOM·Math.random·Date 미사용, window.HR_DESK_DATA 단일 원천)
(() => {
  const MAX_SHIELDS = 5;
  const DEFAULT_RULE_PARAMS = {
    K1: { basis: 'appointment' },
    K2: { issuer: 'hospital-director' },
    K3: { generalOtherRate: 50 },
    K4: { suspensionClass: 'heavy' },
  };
  let liveRuleParams = JSON.parse(JSON.stringify(DEFAULT_RULE_PARAMS));

  function effectiveCorrectAction(doc) {
    if (doc.docId === 'case-1-4' && liveRuleParams.K1.basis === 'hire') return 'approve';
    if (doc.docId === 'case-2-2' && liveRuleParams.K2.issuer === 'medical-center-director') return 'approve';
    if (doc.docId === 'case-1-3' && liveRuleParams.K3.generalOtherRate === 0) return 'approve';
    if (doc.docId === 'case-4-4' && liveRuleParams.K4.suspensionClass === 'light') return 'approve';
    return doc.correctAction;
  }
  const ACTIONS = [
    { id: 'approve', type: 'approve' },
    { id: 'reject-period', type: 'reject-period' },
    { id: 'reject-authority', type: 'reject-authority' },
    { id: 'reject-career', type: 'reject-career' },
    { id: 'reject-discipline', type: 'reject-discipline' },
    { id: 'defer', type: 'defer', idle: true },
  ];

  // 단계별 감사 강도: 제1결재함(수습 지도 점검 0) → 제2·3결재함(일반·정밀 감사 1) → 제4결재함(징계 특별감사 2)
  function auditPenalty(caseIndex, caseFilter) {
    if (caseFilter) return 1;
    if (caseIndex === 0) return 0;
    if (caseIndex >= 3) return 2;
    return 1;
  }

  function auditModeLabel(caseIndex, caseFilter) {
    if (caseFilter) return '집중 점검 (-1)';
    if (caseIndex === 0) return '수습 지도 (차감 면제)';
    if (caseIndex === 1) return '일반 감사 (-1)';
    if (caseIndex === 2) return '정밀 감사 (-1)';
    return '징계 특별감사 (-2)';
  }

  function getDocs(caseFilter) {
    const data = window.HR_DESK_DATA;
    if (!data || !Array.isArray(data.docs) || !data.docs.length) {
      throw new Error('HR_DESK_DATA가 로드되지 않았습니다.');
    }
    if (caseFilter && data.cases.some((c) => c.id === caseFilter)) {
      return data.docs.filter((d) => d.caseId === caseFilter);
    }
    return data.docs;
  }

  function currentDoc(S) {
    const docs = getDocs(S.caseFilter);
    return docs[S.docIndex] || null;
  }

  window.GAME_RULES = {
    MAX_SHIELDS,
    auditPenalty,
    auditModeLabel,
    getDocs,
    currentDoc,
    structureParameters() {
      return JSON.parse(JSON.stringify(liveRuleParams));
    },
    setStructureParameter(slot, key, value) {
      if (!liveRuleParams[slot] || !Object.hasOwn(liveRuleParams[slot], key)) return false;
      liveRuleParams[slot][key] = value;
      return true;
    },
    init(seed, t) {
      liveRuleParams = JSON.parse(JSON.stringify(DEFAULT_RULE_PARAMS));
      const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
      const rawFilter = params ? params.get('case') : null;
      const data = window.HR_DESK_DATA;
      const caseFilter = rawFilter && data?.cases?.some((c) => c.id === rawFilter) ? rawFilter : null;
      const docs = getDocs(caseFilter);
      const first = docs[0];
      const ruleTotals = {};
      const ruleCorrect = {};
      for (const d of docs) {
        ruleTotals[d.ruleId] = (ruleTotals[d.ruleId] || 0) + 1;
        ruleCorrect[d.ruleId] = 0;
      }
      return {
        caseFilter,
        docIndex: 0,
        totalDocs: docs.length,
        caseIndex: first ? first.caseIndex : 0,
        shields: MAX_SHIELDS,
        maxShields: MAX_SHIELDS,
        score: 0,
        good: 0,
        target: docs.length,
        correctCount: 0,
        combo: 0,
        maxCombo: 0,
        ruleTotals,
        ruleCorrect,
        failedRules: [],
        lossCause: null,
        lastAction: null,
        lastAcceptedDoc: null,
        lastResult: null,
        officerMood: 'ready',
        history: [],
        wrongDocs: [],
        events: [],
      };
    },
    actions(S) {
      if (this.status(S) !== 'playing') return [];
      return ACTIONS.map((a) => ({ ...a }));
    },
    apply(S, a) {
      S.events = [];
      S.lastAction = a.id;
      const docs = getDocs(S.caseFilter);
      const doc = docs[S.docIndex];
      if (!doc) return;

      const penalty = auditPenalty(doc.caseIndex, S.caseFilter);
      const expectedAction = effectiveCorrectAction(doc);
      let ok = false;
      let kind = '';
      let pointsGained = 0;
      let shieldDelta = 0;

      if (a.id === 'defer') {
        ok = false;
        kind = 'deferred';
        shieldDelta = penalty;
        S.shields = Math.max(0, S.shields - penalty);
        S.combo = 0;
      } else if (a.id === expectedAction) {
        ok = true;
        S.correctCount += 1;
        S.good = S.correctCount;
        if (S.ruleCorrect && Object.hasOwn(S.ruleCorrect, doc.ruleId)) {
          S.ruleCorrect[doc.ruleId] += 1;
        }
        S.combo += 1;
        if (S.combo > S.maxCombo) S.maxCombo = S.combo;
        pointsGained = 100 + Math.min(S.combo - 1, 5) * 20;
        S.score += pointsGained;
        kind = a.id === 'approve' ? 'okApprove' : 'okReject';
      } else {
        ok = false;
        shieldDelta = penalty;
        S.shields = Math.max(0, S.shields - penalty);
        S.combo = 0;
        if (doc.verdict === 'approve') {
          kind = 'badShouldApprove';
        } else if (a.id === 'approve') {
          kind = 'badShouldReject';
        } else {
          kind = 'badWrongReason';
        }
      }

      const result = {
        docId: doc.docId,
        docNo: doc.docNo,
        caseId: doc.caseId,
        caseTitle: doc.caseTitle,
        marker: doc.marker,
        text: doc.text,
        ok,
        kind,
        chosen: a.id,
        expected: a.id === 'defer' ? null : expectedAction,
        verdict: doc.verdict,
        reasonId: doc.reasonId,
        ruleId: doc.ruleId,
        pointsGained,
        shieldDelta,
        quotes: doc.quotes,
        why: doc.why,
        calc: doc.calc,
        trap: doc.trap,
      };
      S.lastResult = result;
      S.lastAcceptedDoc = ok ? doc.docId : null;
      S.history.push({ docId: doc.docId, caseId: doc.caseId, ok });
      if (!ok) {
        S.wrongDocs.push(result);
        S.events.push({ kind: 'audit', docId: doc.docId, penalty: shieldDelta });
      } else {
        S.events.push({ kind: a.id === 'approve' ? 'approve' : 'reject', docId: doc.docId });
      }

      S.docIndex += 1;
      const next = docs[S.docIndex];
      if (next) S.caseIndex = next.caseIndex;

      if (S.shields <= 0) {
        S.lossCause = 'audit';
        S.officerMood = 'lost';
      } else if (S.docIndex >= S.totalDocs) {
        const failed = Object.keys(S.ruleTotals || {}).filter((k) => S.ruleTotals[k] > 0 && (S.ruleCorrect?.[k] || 0) === 0);
        S.failedRules = failed;
        if (failed.length) {
          S.lossCause = 'subject-fail';
          S.officerMood = 'lost';
        } else {
          S.officerMood = 'won';
        }
      } else if (!ok) {
        S.officerMood = 'bad';
      } else if (S.combo >= 3) {
        S.officerMood = 'combo';
      } else {
        S.officerMood = 'ok';
      }
    },
    status(S) {
      if (S.shields <= 0) return 'lost';
      if (S.docIndex >= S.totalDocs) {
        const failed = Object.keys(S.ruleTotals || {}).filter((k) => S.ruleTotals[k] > 0 && (S.ruleCorrect?.[k] || 0) === 0);
        return failed.length ? 'lost' : 'won';
      }
      return 'playing';
    },
    phase(S) {
      const docs = getDocs(S.caseFilter);
      const doc = docs[Math.min(S.docIndex, docs.length - 1)];
      return doc ? doc.caseId : 'case-1';
    },
    progress(S) {
      return S.totalDocs ? S.correctCount / S.totalDocs : 0;
    },
    tags(S, a) {
      const doc = currentDoc(S);
      if (!doc) return [];
      const tag = a.id === effectiveCorrectAction(doc) ? `${doc.ruleId}:follow` : `${doc.ruleId}:violate`;
      return [tag, `content:${doc.caseId}`];
    },
  };
})();
