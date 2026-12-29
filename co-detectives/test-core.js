#!/usr/bin/env node
'use strict';

require('./case-001-rainy-study.js');
require('./case-002-zero-shelter.js');
const CD = globalThis.CD_CASES['rainy-study'];
const CD2 = globalThis.CD_CASES['zero-shelter'];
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
  return answersOf(CD);
}

function answersOf(cd) {
  const ans = {};
  cd.solution.questions.forEach(function (q) {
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

/* ---------- 9. 零号避难所：初始状态与道具 ---------- */
section('9. 零号避难所：初始状态与道具');
{
  const s = G.createState(CD2);
  eq(s.version, G.STATE_VERSION, '版本号保持 1');
  eq(s.caseId, 'zero-shelter', '案件 id 正确');
  eq(s.location, 'control', '默认从中央控制室开始');
  eq(JSON.stringify(s.inventory), '{}', '初始 inventory 为空');
  eq(JSON.stringify(s.flags), '{}', '初始 flags 为空');
  eq(JSON.stringify(s.doors), '{}', '初始 doors 为空');
  ok(!G.isTimedOut(s, CD2), '初始未超时');
  ok(!G.hasItem(s, 'crowbar'), '初始未持有撬棍');

  const door = G.getDoor(CD2, 'b2-door');
  ok(door && door.name === 'B2 应急梯门', '可查询 B2 门禁');
  ok(!G.getDoor(CD2, 'nope'), '不存在的门禁返回 null');
  const st0 = G.doorStatus(s, CD2, 'b2-door');
  ok(st0.locked && !st0.open, 'B2 门初始锁定');
  ok(st0.nextStep && st0.nextStep.flag === 'fuse', '首步需要保险丝');
  eq(st0.missingItems.length, 1, '缺少 1 件道具');
  eq(st0.missingItems[0], 'fuse', '缺少保险丝');

  const pick = G.searchHotspot(s, CD2, 'control', 'control-toolbox');
  ok(pick.ok && pick.item && pick.item.id === 'crowbar' && pick.itemAdded === true, '搜查工具箱获得撬棍');
  eq(G.getClock(s), CD2.clock.costs.search, '拾取道具同样消耗一次搜查时间');
  ok(G.hasItem(s, 'crowbar'), '撬棍进入共享库存');
  const again = G.searchHotspot(s, CD2, 'control', 'control-toolbox');
  ok(again.ok && again.already && again.itemAdded === false && again.cost === 0, '重复拾取幂等不扣时');
  eq(G.getClock(s), CD2.clock.costs.search, '重复拾取用时不变');

  const s2 = G.createState(CD2);
  const add1 = G.addItem(s2, CD2, 'fuse', 'test');
  const add2 = G.addItem(s2, CD2, 'fuse', 'test');
  ok(add1.added && !add2.added, 'addItem 幂等');
  ok(!G.addItem(s2, CD2, 'no-such-item', 'test').added, '未知道具不发放');
}

/* ---------- 10. 零号避难所：requiresItem 门槛 ---------- */
section('10. 零号避难所：requiresItem 门槛');
{
  const s = G.createState(CD2);
  const mv = G.moveTo(s, CD2, 'depot');
  ok(mv.ok && mv.firstVisit, '首次进入物资库');
  const before = G.getClock(s);
  const deny = G.searchHotspot(s, CD2, 'depot', 'depot-hatch', { roles: ['expert'] });
  ok(!deny.ok && deny.needItem === 'crowbar', '没有撬棍无法搜查检修盖板');
  ok(typeof deny.message === 'string' && deny.message.length > 0, '拒绝时给出 lockedText 提示');
  ok(!s.searched['depot-hatch'], '拒绝时不标记 searched');
  eq(G.getClock(s), before, '拒绝时不扣时间');

  G.moveTo(s, CD2, 'control');
  G.searchHotspot(s, CD2, 'control', 'control-toolbox');
  G.moveTo(s, CD2, 'depot');
  const hatch = G.searchHotspot(s, CD2, 'depot', 'depot-hatch', { roles: ['expert'] });
  ok(hatch.ok && hatch.evidence && hatch.evidence.id === 'E03', '持有撬棍后可搜查并产出 E03');
  ok(s.searched['depot-hatch'], '成功后标记 searched');
}

/* ---------- 11. 零号避难所：B2 门禁链 ---------- */
section('11. 零号避难所：B2 门禁链');
{
  const s = G.createState(CD2);
  const lockedMove = G.moveTo(s, CD2, 'abandoned');
  ok(!lockedMove.ok && lockedMove.locked === true, '未开门禁时不能进入废弃区');
  ok(lockedMove.door && lockedMove.door.id === 'b2-door', '返回被阻挡的门禁信息');
  ok(typeof lockedMove.message === 'string' && lockedMove.message.length > 0, '返回锁定提示');
  eq(G.getClock(s), 0, '门禁拒绝不扣移动时间');
  eq(s.location, 'control', '门禁拒绝不改变位置');

  G.moveTo(s, CD2, 'quarters');
  const pickFuse = G.searchHotspot(s, CD2, 'quarters', 'quarters-powerbox');
  ok(pickFuse.ok && pickFuse.item && pickFuse.item.id === 'fuse' && G.hasItem(s, 'fuse'), '获得备用保险丝');

  const wrongStep = G.applyDoorItem(s, CD2, 'b2-door', 'card-b2');
  ok(!wrongStep.ok && wrongStep.needItem === 'fuse', '未到步骤时使用门禁卡被拒绝');

  const clockBeforeFuse = G.getClock(s);
  const r1 = G.applyDoorItem(s, CD2, 'b2-door', 'fuse');
  ok(r1.ok && !r1.already && r1.nextStep && r1.nextStep.flag === 'card', '装入保险丝推进到刷卡步骤');
  ok(!G.hasItem(s, 'fuse'), '保险丝被消耗');
  ok(s.doors['b2-door'].steps.fuse && s.doors['b2-door'].steps.fuse.t === clockBeforeFuse, '记录 fuse 步骤');
  eq(G.getClock(s), clockBeforeFuse, '使用道具不额外扣时');
  const r1again = G.applyDoorItem(s, CD2, 'b2-door', 'fuse');
  ok(r1again.ok && r1again.already, '重复装入保险丝幂等');
  eq(G.getClock(s), clockBeforeFuse, '重复使用不扣时');
  const st1 = G.doorStatus(s, CD2, 'b2-door');
  ok(st1.locked && st1.nextStep.flag === 'card' && st1.missingItems.indexOf('card-b2') >= 0, '下一步需要门禁卡');

  const earlyCode = G.solveDoorCode(s, CD2, 'b2-door', '0400');
  ok(!earlyCode.ok && earlyCode.nextStep && earlyCode.nextStep.flag === 'card', '前序步骤未完成不能输入权限码');
  eq(G.doorStatus(s, CD2, 'b2-door').failures, 0, '前序拒绝不计密码失败');

  G.moveTo(s, CD2, 'control');
  G.moveTo(s, CD2, 'depot');
  const pickCard = G.searchHotspot(s, CD2, 'depot', 'depot-belt');
  ok(pickCard.ok && pickCard.item && pickCard.item.id === 'card-b2', '从死者腰带获得 B2 门禁卡');

  const r2 = G.applyDoorItem(s, CD2, 'b2-door', 'card-b2');
  ok(r2.ok && !r2.already && r2.nextStep && r2.nextStep.type === 'code', '刷卡推进到密码步骤');
  ok(G.hasItem(s, 'card-b2'), '门禁卡不消耗');
  const r2again = G.applyDoorItem(s, CD2, 'b2-door', 'card-b2');
  ok(r2again.ok && r2again.already, '重复刷卡幂等');
  const st2 = G.doorStatus(s, CD2, 'b2-door');
  ok(st2.locked && st2.nextStep.type === 'code' && st2.missingItems.length === 0, '门禁等待输入 4 位权限码');

  const clockBeforeWrong = G.getClock(s);
  const badLen = G.solveDoorCode(s, CD2, 'b2-door', '123');
  ok(!badLen.ok && badLen.invalid === true, '长度不符的权限码被拒绝');
  const badDigit = G.solveDoorCode(s, CD2, 'b2-door', '12a4');
  ok(!badDigit.ok && badDigit.invalid === true, '非数字权限码被拒绝');
  eq(G.getClock(s), clockBeforeWrong, '格式错误不扣时间');
  eq(G.doorStatus(s, CD2, 'b2-door').failures, 0, '格式错误不计失败次数');

  const w1 = G.solveDoorCode(s, CD2, 'b2-door', '1234');
  ok(!w1.ok && w1.wrong === true && w1.cost === CD2.clock.costs.wrongCode, '错误权限码扣 wrongCode');
  eq(w1.failures, 1, '失败次数累加为 1');
  eq(G.getClock(s), clockBeforeWrong + CD2.clock.costs.wrongCode, '用时增加');
  ok(s.timeOps['wrong:door:b2-door:1'] === CD2.clock.costs.wrongCode, '失败扣时按约定 opId 记录');
  ok(G.doorStatus(s, CD2, 'b2-door').locked, '输错后门禁仍锁定');

  const w2 = G.solveDoorCode(s, CD2, 'b2-door', '9999', { actor: 2 });
  ok(!w2.ok && w2.failures === 2, '带座位号的错误密码累加失败');
  ok(s.timeOps['wrong:door:b2-door:s2:2'] === CD2.clock.costs.wrongCode, '带座位号 opId 记录扣时');
  eq(G.getClock(s), clockBeforeWrong + CD2.clock.costs.wrongCode * 2, '两次错误累计扣时');

  const clockBeforeOpen = G.getClock(s);
  const open = G.solveDoorCode(s, CD2, 'b2-door', '0400');
  ok(open.ok && !open.already && open.open === true, '正确权限码 0400 解锁');
  eq(G.getClock(s), clockBeforeOpen, '正确解锁不额外扣时');
  ok(!!s.doors['b2-door'].open, '写入 door.open');
  const st3 = G.doorStatus(s, CD2, 'b2-door');
  ok(!st3.locked && st3.open === true && st3.nextStep === null && st3.missingItems.length === 0, '解锁后门禁状态正确');
  const openAgain = G.solveDoorCode(s, CD2, 'b2-door', '0400');
  ok(openAgain.ok && openAgain.already, '重复输入正确密码幂等');
  eq(G.getClock(s), clockBeforeOpen, '重复解锁不扣时');

  G.moveTo(s, CD2, 'control');
  const clockBeforeAb = G.getClock(s);
  const ab = G.moveTo(s, CD2, 'abandoned');
  ok(ab.ok && ab.moved && ab.firstVisit, '解锁后可进入废弃区');
  eq(ab.cost, CD2.clock.costs.move, '解锁后首次进入正常扣 move 成本');
  eq(G.getClock(s), clockBeforeAb + CD2.clock.costs.move, '移动用时正确');
}

/* ---------- 12. 零号避难所：恢复供氧与结案前置 ---------- */
section('12. 零号避难所：恢复供氧与结案前置');
{
  const s = G.createState(CD2);
  G.searchHotspot(s, CD2, 'control', 'control-toolbox');
  G.moveTo(s, CD2, 'quarters');
  G.searchHotspot(s, CD2, 'quarters', 'quarters-powerbox');
  G.applyDoorItem(s, CD2, 'b2-door', 'fuse');
  G.moveTo(s, CD2, 'control');
  G.moveTo(s, CD2, 'depot');
  G.searchHotspot(s, CD2, 'depot', 'depot-belt');
  const parts = G.searchHotspot(s, CD2, 'depot', 'depot-parts');
  ok(parts.ok && parts.item && parts.item.id === 'valve-handle' && G.hasItem(s, 'valve-handle'), '获得阀轮手柄');
  G.applyDoorItem(s, CD2, 'b2-door', 'card-b2');
  G.solveDoorCode(s, CD2, 'b2-door', '0400');
  ok(G.moveTo(s, CD2, 'abandoned').ok, '进入废弃区');

  const ans = answersOf(CD2);
  const pre = G.submitReport(s, CD2, ans);
  ok(!pre.ok, '未恢复供氧时不能提交结案');
  ok(Array.isArray(pre.missingFlags) && pre.missingFlags.indexOf('oxygen-restored') >= 0, '返回缺少 oxygen-restored');
  ok(typeof pre.error === 'string' && pre.error.indexOf('恢复供氧') >= 0, '给出恢复供氧提示');
  eq(s.phase, 'investigate', '拒绝后仍处于调查阶段');

  const noRole = G.searchHotspot(s, CD2, 'abandoned', 'abandoned-valve', { roles: ['inspector'] });
  ok(!noRole.ok, '非专家身份不能操作通风总阀');

  const clockBeforeValve = G.getClock(s);
  const valve = G.searchHotspot(s, CD2, 'abandoned', 'abandoned-valve', { roles: ['expert'] });
  ok(valve.ok && valve.evidence && valve.evidence.id === 'E11', '专家操作总阀获得 E11');
  eq(valve.flag, 'oxygen-restored', '搜查结果带 flag');
  ok(valve.flagAdded === true && G.hasFlag(s, 'oxygen-restored'), '写入 oxygen-restored 标记');
  ok(s.flags['oxygen-restored'].by === 'expert', 'flag 记录执行身份');
  eq(s.flags['oxygen-restored'].t, G.getClock(s), 'flag 记录写入时间');
  eq(G.getClock(s), clockBeforeValve + CD2.clock.costs.search, '操作总阀消耗一次搜查时间');

  const valveAgain = G.searchHotspot(s, CD2, 'abandoned', 'abandoned-valve', { roles: ['expert'] });
  ok(valveAgain.ok && valveAgain.already && valveAgain.flagAdded === false && valveAgain.cost === 0, '重复搜查总阀幂等');

  const clockBeforeSubmit = G.getClock(s);
  const sub = G.submitReport(s, CD2, ans);
  ok(sub.ok && s.phase === 'closed', '恢复供氧后可提交结案');
  eq(G.getClock(s), clockBeforeSubmit, '提交结案不扣时间');
  ok(sub.result && sub.result.questions.length === CD2.solution.questions.length, '结案结果包含全部题目');
  ok(sub.result && typeof sub.result.total === 'number', '结案结果包含总分');
  const replay = G.getReplay(s, CD2);
  ok(replay && replay.foundEvidence.indexOf('E11') >= 0, '复盘包含 E11');
}

/* ---------- 13. 零号避难所：超时判定与动作拒绝 ---------- */
section('13. 零号避难所：超时判定与动作拒绝');
{
  const s = G.createState(CD2);
  G.addTimeOp(s, 'test:to1', 129);
  ok(!G.isTimedOut(s, CD2), '129 分钟未超时');
  G.addTimeOp(s, 'test:to2', 1);
  eq(G.getClock(s), 130, '达到 deadline 130');
  ok(G.isTimedOut(s, CD2), '达到 deadline 且未恢复供氧判定超时');

  const checks = [
    ['moveTo', G.moveTo(s, CD2, 'quarters')],
    ['searchHotspot', G.searchHotspot(s, CD2, 'control', 'control-toolbox')],
    ['solvePuzzle', G.solvePuzzle(s, CD2, 'control', 'control-desk', '400')],
    ['askQuestion', G.askQuestion(s, CD2, CD2.interrogations[0].id)],
    ['makeInference', G.makeInference(s, CD2, 'E01', 'E02')],
    ['applyDoorItem', G.applyDoorItem(s, CD2, 'b2-door', 'fuse')],
    ['solveDoorCode', G.solveDoorCode(s, CD2, 'b2-door', '0400')],
    ['submitReport', G.submitReport(s, CD2, answersOf(CD2))]
  ];
  checks.forEach(function (pair) {
    const r = pair[1];
    ok(!r.ok && r.timeout === true && r.error === '供氧耗尽', pair[0] + ' 在超时后被拒绝');
  });
  eq(s.location, 'control', '超时拒绝后位置不变');
  eq(G.getClock(s), 130, '超时拒绝不额外扣时');
  eq(s.phase, 'investigate', '超时是衍生状态，不改写 phase');
}

/* ---------- 14. 零号避难所：临界恢复供氧后不超时 ---------- */
section('14. 零号避难所：临界恢复供氧后不超时');
{
  const s = G.createState(CD2);
  s.location = 'abandoned';
  if (s.visitedLocations.indexOf('abandoned') < 0) s.visitedLocations.push('abandoned');
  G.addItem(s, CD2, 'valve-handle', 'test');
  G.addTimeOp(s, 'test:pre', 129);
  ok(!G.isTimedOut(s, CD2), '129 分钟可行动');
  const r = G.searchHotspot(s, CD2, 'abandoned', 'abandoned-valve', { roles: ['expert'] });
  ok(r.ok && r.flagAdded === true, '临界时刻搜查总阀成功');
  eq(G.getClock(s), 132, '搜查后用时 132 超过 deadline');
  ok(G.hasFlag(s, 'oxygen-restored'), '恢复供氧 flag 已写入');
  ok(!G.isTimedOut(s, CD2), '恢复供氧后不再判定超时');
  const nextSearch = G.searchHotspot(s, CD2, 'abandoned', 'abandoned-cryo');
  ok(nextSearch.ok, '恢复供氧后可继续搜证');
  const sub = G.submitReport(s, CD2, answersOf(CD2));
  ok(sub.ok, '恢复供氧后可正常结案');
}

/* ---------- 15. 零号避难所：存档兼容与字段保留 ---------- */
section('15. 零号避难所：存档兼容与字段保留');
{
  const legacyRaw = {
    version: 1, caseId: 'rainy-study', phase: 'investigate', location: 'study',
    visitedLocations: ['study'], timeOps: {}, clock: 0, searched: {},
    evidences: { E01: { by: 'forensic', t: 0 } }, interrogations: {}, inferences: {},
    puzzleFailures: {}, reportDraft: {}, result: null
  };
  const legacy = G.normalizeState(legacyRaw, CD);
  ok(legacy !== null, 'case1 旧档缺少新字段仍可读取');
  eq(JSON.stringify(legacy.inventory), '{}', '旧档补全 inventory');
  eq(JSON.stringify(legacy.flags), '{}', '旧档补全 flags');
  eq(JSON.stringify(legacy.doors), '{}', '旧档补全 doors');
  ok(G.hasEvidence(legacy, 'E01'), '旧档原有证物保留');

  const s = G.createState(CD2);
  G.searchHotspot(s, CD2, 'control', 'control-toolbox');
  s.doors['b2-door'] = { steps: { fuse: { by: '2', t: 3 } }, failures: 1 };
  s.flags['oxygen-restored'] = { by: 'expert', t: 5 };
  const loaded = G.normalizeState(JSON.parse(JSON.stringify(s)), CD2);
  ok(loaded !== null, 'case2 存档可恢复');
  ok(G.hasItem(loaded, 'crowbar'), '恢复后道具保留');
  ok(G.hasFlag(loaded, 'oxygen-restored'), '恢复后 flag 保留');
  ok(loaded.doors['b2-door'] && loaded.doors['b2-door'].steps.fuse, '恢复后门禁步骤保留');
  eq(loaded.doors['b2-door'].failures, 1, '恢复后门禁失败次数保留');
  const st = G.doorStatus(loaded, CD2, 'b2-door');
  ok(st.locked && st.nextStep && st.nextStep.flag === 'card', '恢复后门禁状态正确');

  const junk = G.normalizeState(Object.assign({}, JSON.parse(JSON.stringify(s)), {
    doors: { nope: { steps: {}, failures: 1 } }
  }), CD2);
  ok(junk !== null && JSON.stringify(junk.doors) === '{}', '过滤掉案件中不存在的门禁');
  eq(G.getClock(junk), G.getClock(s), '恢复后用时一致');
}

/* ---------- 汇总 ---------- */
console.log('');
if (failed > 0) {
  console.log('测试失败：' + failed + ' 项未通过（共 ' + (passed + failed) + ' 项）');
  failures.forEach(function (f, i) { console.log('  ' + (i + 1) + '. ' + f); });
  process.exit(1);
}
console.log('引擎测试通过：' + passed + ' 项断言，0 失败。');
