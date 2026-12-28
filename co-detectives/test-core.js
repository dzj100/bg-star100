#!/usr/bin/env node
'use strict';

require('./case-001-rainy-study.js');
const CD = globalThis.CD_CASES['rainy-study'];
const G = require('./game.js');

let passed = 0;
let failed = 0;
const failures = [];

function ok(cond, msg) {
  if (cond) {
    passed++;
  } else {
    failed++;
    failures.push(msg);
    console.log('  ✗ ' + msg);
  }
}
function eq(actual, expected, msg) {
  ok(actual === expected, msg + '（期望 ' + JSON.stringify(expected) + '，实际 ' + JSON.stringify(actual) + '）');
}
function section(name) {
  console.log('\n' + name);
}

function exploreHotspots(state) {
  CD.locations.forEach(function (loc) {
    G.moveTo(state, CD, loc.id);
    loc.hotspots.forEach(function (h) {
      if (h.puzzle) {
        const r = G.solvePuzzle(state, CD, loc.id, h.id, h.puzzle.code);
        ok(r.ok, '机关应能用正确密码解开: ' + h.id);
      } else {
        const r = G.searchHotspot(state, CD, loc.id, h.id);
        ok(r.ok, '热点应可搜查: ' + h.id);
      }
    });
  });
}

function perfectAnswers() {
  const ans = {};
  CD.solution.questions.forEach(function (q) {
    ans[q.id] = q.type === 'multi' ? q.answer.slice() : q.answer;
  });
  return ans;
}

/* ---------- 1. 初始状态 ---------- */
section('1. 初始状态');
{
  const s = G.createState(CD);
  eq(s.version, G.STATE_VERSION, '版本号正确');
  eq(s.caseId, 'rainy-study', '案件 id 正确');
  eq(s.phase, 'investigate', '初始阶段为调查');
  eq(s.location, 'study', '默认从书房开始');
  eq(s.clock, 0, '初始用时 0');
  eq(G.getClock(s), 0, 'getClock 为 0');
  ok(G.getEvidence(CD, 'E01') !== null, '可查询证物 E01');
  ok(G.getSuspect(CD, 'gu') !== null, '可查询嫌疑人 gu');
  ok(G.getRole(CD, 'forensic') !== null, '可查询身份 forensic');
  eq(G.timeGradeOf(s, CD), 'S', '0 分钟为 S 档');
}

/* ---------- 2. 地点移动与用时 ---------- */
section('2. 地点移动与用时');
{
  const s = G.createState(CD);
  ok(!G.moveTo(s, CD, 'nowhere').ok, '不存在的地点应失败');
  const r1 = G.moveTo(s, CD, 'corridor');
  ok(r1.ok && r1.moved && r1.firstVisit, '首次前往走廊成功');
  eq(r1.cost, CD.clock.costs.move, '首次移动消耗 move 成本');
  eq(G.getClock(s), CD.clock.costs.move, '时钟增加');
  const r2 = G.moveTo(s, CD, 'study');
  ok(r2.ok && r2.moved && !r2.firstVisit, '返回书房成功');
  eq(r2.cost, 0, '返回已访问地点免费');
  eq(G.getClock(s), CD.clock.costs.move, '返回不增加用时');
  const r3 = G.moveTo(s, CD, 'corridor');
  eq(r3.cost, 0, '再次前往走廊免费');
  eq(G.getClock(s), CD.clock.costs.move, '重复移动不叠加');
  eq(G.timeGradeOf(s, CD), 'S', '小额度用时仍为 S');
}

/* ---------- 3. 热点搜查与身份门禁 ---------- */
section('3. 热点搜查与身份门禁');
{
  const s = G.createState(CD);
  const locked = G.searchHotspot(s, CD, 'study', 'study-body', { roles: ['inspector'] });
  ok(!locked.ok, '仅警探身份不能搜查法医热点');
  eq(G.getClock(s), 0, '失败的搜证不消耗时间');
  const puzzleGuard = G.searchHotspot(s, CD, 'study', 'study-drawer');
  ok(!puzzleGuard.ok && puzzleGuard.needPuzzle, '密码热点不能直接搜查，需走机关流程');

  const okRes = G.searchHotspot(s, CD, 'study', 'study-body', { roles: ['forensic'] });
  ok(okRes.ok && !okRes.already && okRes.added, '法医身份搜查尸体成功');
  eq(okRes.evidence.id, 'E01', '获得尸检报告');
  eq(G.getClock(s), CD.clock.costs.search, '搜查消耗 search 成本');
  ok(G.hasEvidence(s, 'E01'), '证物进入共享板');

  const again = G.searchHotspot(s, CD, 'study', 'study-body');
  ok(again.ok && again.already && !again.added, '重复搜查返回已查');
  eq(again.cost, 0, '重复搜查不扣时间');
  eq(G.getClock(s), CD.clock.costs.search, '用时不变');

  const wrongLoc = G.searchHotspot(s, CD, 'parlor', 'parlor-cardtable');
  ok(!wrongLoc.ok, '不在该地点不能搜查');

  const soloAll = G.searchHotspot(s, CD, 'study', 'study-hand');
  ok(soloAll.ok && soloAll.evidence.id === 'E02', '默认全身份可搜查所有身份热点');
  eq(Object.keys(s.evidences).length, 2, '证物不重复');
}

/* ---------- 4. 密码机关 ---------- */
section('4. 密码机关');
{
  const s = G.createState(CD);
  const a = G.solvePuzzle(s, CD, 'study', 'study-drawer', '111');
  ok(!a.ok && a.wrong, '错误密码被拒绝');
  eq(a.cost, CD.clock.costs.wrongCode, '错误密码扣 wrongCode');
  eq(s.puzzleFailures['study-drawer'], 1, '记录失败次数');
  const b = G.solvePuzzle(s, CD, 'study', 'study-drawer', '000');
  ok(!b.ok && b.wrong, '第二次错误被拒绝');
  eq(G.getClock(s), CD.clock.costs.wrongCode * 2, '连续输错累计扣时');
  eq(s.puzzleFailures['study-drawer'], 2, '失败次数累加');
  ok(!G.hasEvidence(s, 'E08'), '未开锁前没有奖励证物');

  const c = G.solvePuzzle(s, CD, 'study', 'study-drawer', '815');
  ok(c.ok && !c.already && c.added, '正确密码 815 开锁');
  eq(c.evidence.id, 'E08', '开锁获得控告草稿');
  eq(G.getClock(s), CD.clock.costs.wrongCode * 2 + CD.clock.costs.search, '开锁再扣 search 成本');
  ok(s.searched['study-drawer'], '热点标记为已搜查');
  const d = G.solvePuzzle(s, CD, 'study', 'study-drawer', '815');
  ok(d.ok && d.already, '重复开锁幂等');
  eq(G.getClock(s), CD.clock.costs.wrongCode * 2 + CD.clock.costs.search, '重复开锁不扣时间');
}

/* ---------- 5. 完整调查流程（搜证 / 问话 / 推理 / 结案） ---------- */
section('5. 完整单人流程');
{
  const s = G.createState(CD);
  exploreHotspots(s);
  ok(s.visitedLocations.length === CD.locations.length, '所有地点均已访问');
  eq(G.getClock(s), CD.clock.costs.search * 23 + CD.clock.costs.move * 4, '搜证与移动用时正确');
  let hotspotEvidenceCount = 0;
  CD.locations.forEach(function (loc) {
    loc.hotspots.forEach(function (h) {
      ok(!!s.searched[h.id], '热点已搜查: ' + h.id);
      const evId = h.evidence || (h.puzzle && h.puzzle.reward);
      if (evId) hotspotEvidenceCount++;
    });
  });
  eq(hotspotEvidenceCount, 14, '现场共 14 件证物');
  eq(Object.keys(s.evidences).length, 14, '现场搜完获得 14 件证物');
  ok(!G.hasEvidence(s, 'T01'), '尚未问话时没有证词');

  // 前置证物门禁
  const failAdmit = G.askQuestion(s, CD, 'gu-admit');
  ok(!failAdmit.ok && failAdmit.missing && failAdmit.missing.indexOf('T01') >= 0, '缺少 T01 时无法问出 gu-admit');
  const failKnock = G.askQuestion(s, CD, 'qiu-knock');
  ok(failKnock.ok && failKnock.evidence.id === 'T04', '已有 E03 可问出 qiu-knock → T04');

  // 角色专属话题门禁
  const roleFail = G.askQuestion(s, CD, 'zhou-see', { roles: ['inspector'] });
  ok(!roleFail.ok, '非走访身份不能问 zhou-see');
  const roleOk = G.askQuestion(s, CD, 'zhou-see', { roles: ['reporter'] });
  ok(roleOk.ok && roleOk.evidence.id === 'T01', '走访身份问出 zhou-see → T01');

  // 继续问完其余话题（可能需要多轮解锁）
  let guard = 0;
  let pending = CD.interrogations.filter(function (it) { return !s.interrogations[it.id]; });
  while (pending.length && guard < 10) {
    guard++;
    pending.forEach(function (it) {
      if (s.interrogations[it.id]) return;
      const res = G.askQuestion(s, CD, it.id);
      if (res.ok) ok(true, '问话成功: ' + it.id);
    });
    pending = CD.interrogations.filter(function (it) { return !s.interrogations[it.id]; });
  }
  eq(pending.length, 0, '所有问话最终均可完成');
  eq(Object.keys(s.evidences).length, 20, '搜证 + 问话共获得 20 件证物');
  CD.interrogations.forEach(function (it) {
    if (it.reveals) ok(G.hasEvidence(s, it.reveals), '揭示证物已记录: ' + it.reveals);
  });
  const clockBeforeReask = G.getClock(s);
  const reask = G.askQuestion(s, CD, 'zhou-fire');
  ok(reask.ok && reask.already, '重复问话幂等');
  eq(G.getClock(s), clockBeforeReask, '重复问话不扣时间');

  const clockBeforeReSearch = G.getClock(s);
  G.moveTo(s, CD, 'study');
  const reSearch = G.searchHotspot(s, CD, 'study', 'study-books');
  ok(reSearch.ok && reSearch.already, '重复搜查幂等');
  eq(G.getClock(s), clockBeforeReSearch, '重复搜查不扣时间');

  // 推理配对
  const beforeInf = G.getClock(s);
  const bad = G.makeInference(s, CD, 'E01', 'E08');
  ok(!bad.ok && bad.noMatch, '无关证物配对返回无结果');
  eq(G.getClock(s), beforeInf, '推理不消耗时间');
  const inf1 = G.makeInference(s, CD, 'E07', 'E01');
  ok(inf1.ok && !inf1.already && inf1.inference.id === 'inf-time', '无序配对成功: E01+E07');
  const inf1Again = G.makeInference(s, CD, 'E01', 'E07');
  ok(inf1Again.ok && inf1Again.already, '重复推理返回已推定');
  CD.inferences.forEach(function (inf) {
    const r = G.makeInference(s, CD, inf.pair[0], inf.pair[1]);
    ok(r.ok && r.inference.id === inf.id, '推理配对可成立: ' + inf.id);
  });
  eq(Object.keys(s.inferences).length, CD.inferences.length, '全部 14 条推理链');
  ok(!G.makeInference(s, CD, 'E01', 'E01').ok, '同一证物不能配对');
  const fakeState = G.createState(CD);
  ok(!G.makeInference(fakeState, CD, 'E01', 'E07').ok, '未获得的证物不能用于推理');

  // 结案校验
  const missing = G.validateReportAnswers(CD, {});
  eq(missing.length, 6, '空答案缺 6 题');
  ok(!G.submitReport(s, CD, {}).ok, '未答完不能提交');

  // 全部问完后的用时与档位
  const expectedClock = CD.clock.costs.search * 23 + CD.clock.costs.move * 4 + CD.clock.costs.question * 19;
  eq(G.getClock(s), expectedClock, '全流程用时 = 搜证69 + 移动12 + 问话38 = 119');
  eq(G.timeGradeOf(s, CD), 'B', '119 分钟为 B 档');
  const submits = G.submitReport(s, CD, perfectAnswers());
  ok(submits.ok, '完美答案提交成功');
  const res = submits.result;
  eq(res.questionPoints, 80, '结案题满分 80');
  eq(res.timePoints, 6, 'B 档用时得分 6');
  eq(res.evidencePoints, 10, '关键证据满分 10');
  eq(res.total, 96, '总分 96');
  eq(res.grade, 'S', '评级 S');
  eq(s.phase, 'closed', '状态变为已结案');
  ok(!G.submitReport(s, CD, perfectAnswers()).ok, '不能重复提交');
  ok(!G.searchHotspot(s, CD, 'study', 'study-desk').ok, '结案后不能继续搜证');
  ok(!G.moveTo(s, CD, 'parlor').ok, '结案后不能移动');
  ok(!G.askQuestion(s, CD, 'zhou-night').ok, '结案后不能问话');

  const replay = G.getReplay(s, CD);
  eq(replay.foundEvidence.length, 20, '复盘：找到 20 件证物');
  eq(replay.missedEvidence.length, 0, '复盘：无遗漏证物');
  eq(replay.foundInferences.length, 14, '复盘：找到 14 条推理');
  eq(replay.missedInferences.length, 0, '复盘：无遗漏推理');
  ok(replay.result && replay.result.grade === 'S', '复盘包含结果');
}

/* ---------- 6. 部分正确与评级边界 ---------- */
section('6. 部分正确与评级边界');
{
  // 6a. 全错（无关键证据、用时 0）→ C
  const s1 = G.createState(CD);
  const wrongAns = {};
  CD.solution.questions.forEach(function (q) {
    if (q.type === 'multi') {
      const wrongKey = q.options.find(function (o) { return q.answer.indexOf(o.key) < 0; }).key;
      wrongAns[q.id] = [wrongKey];
    } else {
      wrongAns[q.id] = q.options.find(function (o) { return o.key !== q.answer; }).key;
    }
  });
  const r1 = G.submitReport(s1, CD, wrongAns);
  ok(r1.ok, '全错答案可提交');
  eq(r1.result.questionPoints, 0, '全错结案题 0 分');
  eq(r1.result.timePoints, 10, '0 分钟用时满分 10');
  eq(r1.result.evidencePoints, 0, '无关键证据 0 分');
  eq(r1.result.total, 10, '全错总分 10');
  eq(r1.result.grade, 'C', '全错评级 C');

  // 6b. 多选部分正确
  const q = CD.solution.questions.find(function (x) { return x.type === 'multi'; });
  eq(G.answerFraction(q, ['E06', 'E09']), 2 / 6, '多选命中 2 项得 2/6');
  eq(G.answerFraction(q, q.answer.concat(['E14'])), 5 / 6, '多选多选 1 项惩罚 1/6');
  eq(G.answerFraction(q, ['E14', 'E13']), 0, '多选全错为 0 不为负');
  eq(G.answerFraction(q, []), 0, '多选空选为 0');

  // 6c. 部分正确 + 关键证据齐全 → 71 分 B 档
  const s2 = G.createState(CD);
  CD.solution.keyEvidence.forEach(function (id) { G.addEvidence(s2, CD, id, 'test'); });
  const ans2 = {
    culprit: 'bo',            // 错
    weapon: 'paperweight',    // 对
    lockedRoom: 'victim',     // 对
    motive: 'embezzle',       // 对
    timeTrick: 'poison',      // 错
    keyEvidence: ['E06', 'E09', 'E10', 'E11', 'T01', 'T02', 'E14'] // 多选1项，5/6
  };
  const r2 = G.submitReport(s2, CD, ans2);
  ok(r2.ok, '部分正确可提交');
  eq(r2.result.timePoints, 10, '用时 0 得 10');
  eq(r2.result.evidencePoints, 10, '关键证据齐全得 10');
  // 3 题单选正确 = 40；多选 5/6 * 80/6 = 11.111；合计 51.111
  eq(r2.result.questionPoints, 51.1, '结案题得分 51.1');
  eq(r2.result.total, 71, '总分 71');
  eq(r2.result.grade, 'B', '评级 B');
  const wrongFull = r2.result.questions.filter(function (x) { return x.correct; }).length;
  eq(wrongFull, 3, '完全正确题数 3');
  const partialQ = r2.result.questions.find(function (x) { return x.id === 'keyEvidence'; });
  ok(partialQ && !partialQ.correct && Math.abs(partialQ.fraction - 5 / 6) < 1e-9, '多选标记为部分正确');

  // 6d. 用时档位
  const s3 = G.createState(CD);
  [86, 100, 120, 121].forEach(function (t, i) {
    G.addTimeOp(s3, 'test:' + i, i === 0 ? 86 : [14, 20, 1][i - 1]);
    const expect = ['A', 'A', 'B', 'C'][i];
    eq(G.timeGradeOf(s3, CD), expect, '用时 ' + G.getClock(s3) + ' 分钟档位为 ' + expect);
  });
}

/* ---------- 7. 状态序列化与恢复 ---------- */
section('7. 状态序列化与恢复');
{
  const s = G.createState(CD);
  G.searchHotspot(s, CD, 'study', 'study-body');
  G.moveTo(s, CD, 'parlor');
  const raw = JSON.parse(JSON.stringify(s));
  const loaded = G.normalizeState(raw, CD);
  ok(loaded !== null, '合法存档可恢复');
  eq(G.getClock(loaded), 6, '恢复后用时一致');
  eq(loaded.location, 'parlor', '恢复后地点一致');
  ok(G.hasEvidence(loaded, 'E01'), '恢复后证物一致');
  ok(G.normalizeState({ version: 999, caseId: 'rainy-study' }, CD) === null, '错误版本被拒绝');
  ok(G.normalizeState({ version: 1, caseId: 'other' }, CD) === null, '错误案件被拒绝');
  ok(G.normalizeState({ version: 1, caseId: 'rainy-study', phase: 'closed' }, CD) === null, '已结案但无结果被拒绝');
  ok(G.normalizeState(null, CD) === null, '空存档被拒绝');

  // 结案存档可恢复
  const closed = G.createState(CD);
  G.submitReport(closed, CD, perfectAnswers());
  const restored = G.normalizeState(JSON.parse(JSON.stringify(closed)), CD);
  ok(restored && restored.phase === 'closed' && restored.result && restored.result.total === 90, '结案存档恢复后保留结果（90 分）');
  // 0 分钟 S 档 + 全对 80 + 无关键证据 0 = 90 → S
  eq(closed.result.total, 90, '无关键证据时完美答题为 90 分');
  eq(closed.result.grade, 'S', '90 分仍为 S');
}

/* ---------- 8. 数据引用完整性（引擎视角） ---------- */
section('8. 引擎辅助查询');
{
  eq(G.allRoleIds(CD).length, 4, '共 4 个身份');
  eq(G.resolveRoles(CD, { roles: ['inspector'] }).length, 1, '显式传入身份子集生效');
  eq(G.resolveRoles(CD).length, 4, '默认全身份');
  eq(G.roleName(CD, 'forensic'), '法医', '身份名称正确');
  const h = G.getHotspot(CD, 'study', 'study-drawer');
  ok(h && h.hotspot.puzzle.code === '815', '可查询机关数据');
  ok(!G.getHotspot(CD, 'study', 'nope'), '不存在热点返回 null');
  const s = G.createState(CD);
  const lockedList = CD.interrogations.filter(function (it) { return G.getInterrogationStatus(s, CD, it).status === 'locked'; }).length;
  ok(lockedList > 0, '初始有需要前置证物的锁定话题');
  eq(G.getInterrogationStatus(s, CD, G.getInterrogation(CD, 'zhou-night')).status, 'available', '普通话题初始可问');
}

/* ---------- 汇总 ---------- */
console.log('');
if (failed > 0) {
  console.log('测试失败：' + failed + ' 项未通过（共 ' + (passed + failed) + ' 项）');
  failures.forEach(function (f, i) { console.log('  ' + (i + 1) + '. ' + f); });
  process.exit(1);
}
console.log('引擎测试通过：' + passed + ' 项断言，0 失败。');
