/* 合议侦探 · 核心规则引擎
 * 纯逻辑、无 DOM 依赖；浏览器挂到 window.CDG，Node 可直接 require。
 * 所有计时都按 opId 去重累加（timeOps），为后续联机合并/重试预留幂等性。
 */
(function (root) {
  'use strict';

  const STATE_VERSION = 1;
  const TIME_GRADE_RATIO = { S: 1, A: 0.8, B: 0.6, C: 0.2 };

  function isObj(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }

  function allRoleIds(cd) {
    return (cd.roles || []).map(function (r) { return r.id; });
  }

  function resolveRoles(cd, opts) {
    if (opts && Array.isArray(opts.roles) && opts.roles.length) return opts.roles;
    return allRoleIds(cd);
  }

  /* ---------- 查询辅助 ---------- */

  function getLocation(cd, id) {
    return (cd.locations || []).find(function (l) { return l.id === id; }) || null;
  }

  function getHotspot(cd, locationId, hotspotId) {
    const loc = getLocation(cd, locationId);
    if (!loc) return null;
    const h = (loc.hotspots || []).find(function (x) { return x.id === hotspotId; });
    return h ? { location: loc, hotspot: h } : null;
  }

  function findHotspot(cd, hotspotId) {
    const locs = cd.locations || [];
    for (let i = 0; i < locs.length; i++) {
      const h = (locs[i].hotspots || []).find(function (x) { return x.id === hotspotId; });
      if (h) return { location: locs[i], hotspot: h };
    }
    return null;
  }

  function getEvidence(cd, id) {
    return (cd.evidences || []).find(function (e) { return e.id === id; }) || null;
  }

  function getSuspect(cd, id) {
    return (cd.suspects || []).find(function (s) { return s.id === id; }) || null;
  }

  function getRole(cd, id) {
    return (cd.roles || []).find(function (r) { return r.id === id; }) || null;
  }

  function roleName(cd, id) {
    const r = getRole(cd, id);
    return r ? r.name : id;
  }

  function getInterrogation(cd, id) {
    return (cd.interrogations || []).find(function (it) { return it.id === id; }) || null;
  }

  function getInference(cd, id) {
    return (cd.inferences || []).find(function (x) { return x.id === id; }) || null;
  }

  /* ---------- 状态与计时 ---------- */

  function createState(cd, opts) {
    const startLoc = (opts && opts.startLocation) || (cd.locations && cd.locations[0] && cd.locations[0].id) || 'study';
    return {
      version: STATE_VERSION,
      caseId: cd.id,
      phase: 'investigate',
      location: startLoc,
      visitedLocations: [startLoc],
      timeOps: {},
      clock: 0,
      searched: {},
      evidences: {},
      interrogations: {},
      inferences: {},
      puzzleFailures: {},
      reportDraft: {},
      result: null
    };
  }

  function sumTimeOps(state) {
    const ops = state && state.timeOps;
    let total = 0;
    if (!isObj(ops)) return 0;
    Object.keys(ops).forEach(function (k) {
      const n = Number(ops[k]);
      if (isFinite(n)) total += n;
    });
    return total;
  }

  function getClock(state) {
    return sumTimeOps(state);
  }

  function addTimeOp(state, opId, cost) {
    if (!isObj(state.timeOps)) state.timeOps = {};
    if (Object.prototype.hasOwnProperty.call(state.timeOps, opId)) {
      state.clock = sumTimeOps(state);
      return 0;
    }
    state.timeOps[opId] = cost;
    state.clock = sumTimeOps(state);
    return cost;
  }

  function normalizeState(raw, cd) {
    if (!isObj(raw) || raw.version !== STATE_VERSION || raw.caseId !== cd.id) return null;
    if (raw.phase !== 'investigate' && raw.phase !== 'closed') return null;
    const base = createState(cd);
    const state = Object.assign({}, base, raw, {
      visitedLocations: Array.isArray(raw.visitedLocations) && raw.visitedLocations.length
        ? raw.visitedLocations.filter(function (id) { return !!getLocation(cd, id); })
        : base.visitedLocations.slice(),
      timeOps: isObj(raw.timeOps) ? raw.timeOps : {},
      searched: isObj(raw.searched) ? raw.searched : {},
      evidences: isObj(raw.evidences) ? raw.evidences : {},
      interrogations: isObj(raw.interrogations) ? raw.interrogations : {},
      inferences: isObj(raw.inferences) ? raw.inferences : {},
      puzzleFailures: isObj(raw.puzzleFailures) ? raw.puzzleFailures : {},
      reportDraft: isObj(raw.reportDraft) ? raw.reportDraft : {}
    });
    if (!getLocation(cd, state.location)) state.location = base.location;
    if (state.visitedLocations.indexOf(state.location) < 0) state.visitedLocations.push(state.location);
    state.clock = sumTimeOps(state);
    if (state.phase === 'closed') {
      if (!isObj(state.result) || typeof state.result.total !== 'number') return null;
    } else {
      state.result = null;
    }
    return state;
  }

  /* ---------- 证据记录 ---------- */

  function hasEvidence(state, evidenceId) {
    return !!(state && state.evidences && state.evidences[evidenceId]);
  }

  function addEvidence(state, cd, evidenceId, by) {
    if (!isObj(state.evidences)) state.evidences = {};
    const evidence = getEvidence(cd, evidenceId);
    if (!evidence) return { evidence: null, added: false };
    if (state.evidences[evidenceId]) return { evidence: evidence, added: false };
    state.evidences[evidenceId] = { by: by || 'any', t: getClock(state) };
    return { evidence: evidence, added: true };
  }

  /* ---------- 移动 / 搜查 / 机关 ---------- */

  function moveTo(state, cd, locationId) {
    if (!state || state.phase !== 'investigate') return { ok: false, error: '调查已结束' };
    const loc = getLocation(cd, locationId);
    if (!loc) return { ok: false, error: '地点不存在' };
    if (state.location === locationId) {
      return { ok: true, moved: false, firstVisit: false, cost: 0, location: loc };
    }
    state.location = locationId;
    if (!Array.isArray(state.visitedLocations)) state.visitedLocations = [];
    let firstVisit = false;
    let cost = 0;
    if (state.visitedLocations.indexOf(locationId) < 0) {
      state.visitedLocations.push(locationId);
      firstVisit = true;
      cost = addTimeOp(state, 'move:' + locationId, cd.clock.costs.move);
    }
    return { ok: true, moved: true, firstVisit: firstVisit, cost: cost, location: loc };
  }

  function searchHotspot(state, cd, locationId, hotspotId, opts) {
    if (!state || state.phase !== 'investigate') return { ok: false, error: '调查已结束' };
    const entry = getHotspot(cd, locationId, hotspotId);
    if (!entry) return { ok: false, error: '检查点不存在' };
    const loc = entry.location;
    const h = entry.hotspot;
    if (state.location !== locationId) return { ok: false, error: '当前不在此地点' };
    if (h.puzzle) return { ok: false, needPuzzle: true, hotspot: h, location: loc };
    const roles = resolveRoles(cd, opts);
    if (h.role && roles.indexOf(h.role) < 0) {
      return { ok: false, error: '需要【' + roleName(cd, h.role) + '】身份才能搜查此处' };
    }
    if (state.searched[h.id]) {
      return {
        ok: true, already: true, cost: 0, hotspot: h, location: loc,
        evidence: h.evidence ? getEvidence(cd, h.evidence) : null,
        added: false
      };
    }
    if (!isObj(state.searched)) state.searched = {};
    state.searched[h.id] = true;
    const cost = addTimeOp(state, 'search:' + h.id, cd.clock.costs.search);
    let evidence = null;
    let added = false;
    if (h.evidence) {
      const r = addEvidence(state, cd, h.evidence, h.role || 'any');
      evidence = r.evidence;
      added = r.added;
    }
    return { ok: true, already: false, cost: cost, hotspot: h, location: loc, evidence: evidence, added: added };
  }

  function solvePuzzle(state, cd, locationId, hotspotId, input, opts) {
    if (!state || state.phase !== 'investigate') return { ok: false, error: '调查已结束' };
    const entry = getHotspot(cd, locationId, hotspotId);
    if (!entry || !entry.hotspot.puzzle) return { ok: false, error: '这里没有需要解开的机关' };
    const loc = entry.location;
    const h = entry.hotspot;
    const pz = h.puzzle;
    if (state.location !== locationId) return { ok: false, error: '当前不在此地点' };
    if (state.searched[h.id]) {
      return {
        ok: true, already: true, cost: 0, hotspot: h, location: loc,
        evidence: pz.reward ? getEvidence(cd, pz.reward) : null,
        added: false
      };
    }
    const value = String(input == null ? '' : input).replace(/\D/g, '');
    if (value === pz.code) {
      if (!isObj(state.searched)) state.searched = {};
      state.searched[h.id] = true;
      const cost = addTimeOp(state, 'search:' + h.id, cd.clock.costs.search);
      let evidence = null;
      let added = false;
      if (pz.reward) {
        const r = addEvidence(state, cd, pz.reward, h.role || 'any');
        evidence = r.evidence;
        added = r.added;
      }
      return { ok: true, already: false, cost: cost, hotspot: h, location: loc, evidence: evidence, added: added };
    }
    if (!isObj(state.puzzleFailures)) state.puzzleFailures = {};
    const next = (Number(state.puzzleFailures[h.id]) || 0) + 1;
    state.puzzleFailures[h.id] = next;
    const actor = opts && opts.actor != null ? String(opts.actor) : '';
    const opId = actor === '' ? ('wrong:' + h.id + ':' + next) : ('wrong:' + h.id + ':s' + actor + ':' + next);
    const cost = addTimeOp(state, opId, cd.clock.costs.wrongCode);
    return {
      ok: false, wrong: true, cost: cost, hotspot: h, location: loc,
      message: pz.failText || '密码不对，锁没有打开。'
    };
  }

  /* ---------- 问话 ---------- */

  function questionRequiresMissing(state, it) {
    const reqs = Array.isArray(it.requires) ? it.requires : [];
    return reqs.filter(function (id) { return !hasEvidence(state, id); });
  }

  function getInterrogationStatus(state, cd, it) {
    if (state && state.interrogations && state.interrogations[it.id]) {
      return { status: 'asked', missing: [] };
    }
    const missing = questionRequiresMissing(state, it);
    if (missing.length) return { status: 'locked', missing: missing };
    return { status: 'available', missing: [] };
  }

  function askQuestion(state, cd, interrogationId, opts) {
    if (!state || state.phase !== 'investigate') return { ok: false, error: '调查已结束' };
    const it = getInterrogation(cd, interrogationId);
    if (!it) return { ok: false, error: '话题不存在' };
    if (state.interrogations && state.interrogations[it.id]) {
      return {
        ok: true, already: true, cost: 0, interrogation: it,
        evidence: it.reveals ? getEvidence(cd, it.reveals) : null,
        added: false
      };
    }
    const missing = questionRequiresMissing(state, it);
    if (missing.length) {
      return {
        ok: false, error: '需要先获得相关证物：' + missing.map(function (id) {
          const e = getEvidence(cd, id);
          return e ? e.name : id;
        }).join('、'),
        missing: missing
      };
    }
    const roles = resolveRoles(cd, opts);
    if (it.role && roles.indexOf(it.role) < 0) {
      return { ok: false, error: '需要【' + roleName(cd, it.role) + '】身份才能问出这个话题' };
    }
    if (!isObj(state.interrogations)) state.interrogations = {};
    state.interrogations[it.id] = true;
    const cost = addTimeOp(state, 'question:' + it.id, cd.clock.costs.question);
    let evidence = null;
    let added = false;
    if (it.reveals) {
      const r = addEvidence(state, cd, it.reveals, 'interview');
      evidence = r.evidence;
      added = r.added;
    }
    return { ok: true, already: false, cost: cost, interrogation: it, evidence: evidence, added: added };
  }

  /* ---------- 证据推理配对 ---------- */

  function makeInference(state, cd, idA, idB) {
    if (!state || state.phase !== 'investigate') return { ok: false, error: '调查已结束' };
    if (!idA || !idB || idA === idB) return { ok: false, error: '请选择两条不同的证物' };
    if (!hasEvidence(state, idA) || !hasEvidence(state, idB)) {
      return { ok: false, error: '只能使用已经获得的证物进行推理' };
    }
    const key = [idA, idB].slice().sort().join('|');
    const inf = (cd.inferences || []).find(function (x) {
      return [x.pair[0], x.pair[1]].slice().sort().join('|') === key;
    }) || null;
    if (!inf) {
      return { ok: false, noMatch: true, message: '这两条证据暂时无法推出有效结论。' };
    }
    if (!isObj(state.inferences)) state.inferences = {};
    const already = !!state.inferences[inf.id];
    if (!already) state.inferences[inf.id] = { pair: [idA, idB], t: getClock(state) };
    return { ok: true, already: already, inference: inf };
  }

  /* ---------- 结案与复盘 ---------- */

  function answerFraction(q, chosen) {
    if (q.type === 'multi') {
      const ans = Array.isArray(q.answer) ? q.answer : [];
      if (!Array.isArray(chosen)) return 0;
      const ansSet = new Set(ans);
      const chosenSet = new Set(chosen);
      let hits = 0;
      let fp = 0;
      chosenSet.forEach(function (k) {
        if (ansSet.has(k)) hits++;
        else fp++;
      });
      return Math.max(0, (hits - fp) / (ans.length || 1));
    }
    return chosen === q.answer ? 1 : 0;
  }

  function validateReportAnswers(cd, answers) {
    const missing = [];
    (cd.solution.questions || []).forEach(function (q) {
      const v = answers ? answers[q.id] : undefined;
      if (q.type === 'multi') {
        if (!Array.isArray(v) || v.length === 0) missing.push(q.id);
      } else if (typeof v !== 'string' || !v) {
        missing.push(q.id);
      }
    });
    return missing;
  }

  function timeGradeOf(state, cd) {
    const t = getClock(state);
    const bands = (cd.clock && cd.clock.bands) || [];
    for (let i = 0; i < bands.length; i++) {
      if (t <= bands[i].max) return bands[i].grade;
    }
    return bands.length ? bands[bands.length - 1].grade : 'C';
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function submitReport(state, cd, answers) {
    if (!state || state.phase !== 'investigate') return { ok: false, error: '已经提交过结案' };
    const missing = validateReportAnswers(cd, answers);
    if (missing.length) return { ok: false, error: '尚有结案题未作答', missing: missing };

    const qs = cd.solution.questions;
    const perQ = qs.map(function (q) {
      const chosen = answers[q.id];
      const fraction = answerFraction(q, chosen);
      let correct;
      if (q.type === 'multi') {
        correct = Array.isArray(chosen) && chosen.length === q.answer.length
          && q.answer.every(function (k) { return chosen.indexOf(k) >= 0; });
      } else {
        correct = chosen === q.answer;
      }
      return {
        id: q.id,
        title: q.title,
        type: q.type,
        chosen: q.type === 'multi' ? (Array.isArray(chosen) ? chosen.slice() : []) : chosen,
        answer: q.type === 'multi' ? q.answer.slice() : q.answer,
        fraction: fraction,
        correct: correct
      };
    });

    const perQScore = cd.scoring.questionScore / qs.length;
    const questionPoints = perQ.reduce(function (sum, x) { return sum + x.fraction * perQScore; }, 0);
    const timeGrade = timeGradeOf(state, cd);
    const ratio = TIME_GRADE_RATIO[timeGrade] !== undefined ? TIME_GRADE_RATIO[timeGrade] : 0.2;
    const timePoints = cd.scoring.timeScore * ratio;
    const keyList = cd.solution.keyEvidence || [];
    const keyFound = keyList.filter(function (id) { return hasEvidence(state, id); }).length;
    const evidencePoints = keyList.length
      ? cd.scoring.evidenceScore * (keyFound / keyList.length)
      : cd.scoring.evidenceScore;

    const total = Math.round(questionPoints + timePoints + evidencePoints);
    let grade = 'C';
    const bands = cd.scoring.gradeBands || [];
    for (let i = 0; i < bands.length; i++) {
      if (total >= bands[i].min) { grade = bands[i].grade; break; }
    }

    const savedAnswers = {};
    qs.forEach(function (q) {
      savedAnswers[q.id] = q.type === 'multi'
        ? (Array.isArray(answers[q.id]) ? answers[q.id].slice() : [])
        : answers[q.id];
    });

    state.phase = 'closed';
    state.reportDraft = savedAnswers;
    state.clock = getClock(state);
    state.result = {
      total: total,
      grade: grade,
      clock: state.clock,
      timeGrade: timeGrade,
      questionPoints: round1(questionPoints),
      timePoints: round1(timePoints),
      evidencePoints: round1(evidencePoints),
      keyEvidenceFound: keyFound,
      keyEvidenceTotal: keyList.length,
      questions: perQ
    };
    return { ok: true, result: state.result };
  }

  function getReplay(state, cd) {
    const evFound = [];
    const evMissed = [];
    (cd.evidences || []).forEach(function (e) {
      (hasEvidence(state, e.id) ? evFound : evMissed).push(e.id);
    });
    const infFound = [];
    const infMissed = [];
    (cd.inferences || []).forEach(function (inf) {
      const hit = state && state.inferences && state.inferences[inf.id];
      (hit ? infFound : infMissed).push(inf.id);
    });
    return {
      result: state ? state.result : null,
      foundEvidence: evFound,
      missedEvidence: evMissed,
      foundInferences: infFound,
      missedInferences: infMissed
    };
  }

  const api = {
    STATE_VERSION: STATE_VERSION,
    allRoleIds: allRoleIds,
    resolveRoles: resolveRoles,
    getLocation: getLocation,
    getHotspot: getHotspot,
    findHotspot: findHotspot,
    getEvidence: getEvidence,
    getSuspect: getSuspect,
    getRole: getRole,
    roleName: roleName,
    getInterrogation: getInterrogation,
    getInference: getInference,
    createState: createState,
    normalizeState: normalizeState,
    sumTimeOps: sumTimeOps,
    getClock: getClock,
    addTimeOp: addTimeOp,
    hasEvidence: hasEvidence,
    addEvidence: addEvidence,
    moveTo: moveTo,
    searchHotspot: searchHotspot,
    solvePuzzle: solvePuzzle,
    questionRequiresMissing: questionRequiresMissing,
    getInterrogationStatus: getInterrogationStatus,
    askQuestion: askQuestion,
    makeInference: makeInference,
    answerFraction: answerFraction,
    validateReportAnswers: validateReportAnswers,
    timeGradeOf: timeGradeOf,
    submitReport: submitReport,
    getReplay: getReplay
  };

  if (root) root.CDG = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
