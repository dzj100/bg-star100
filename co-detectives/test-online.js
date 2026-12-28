#!/usr/bin/env node
'use strict';

require('./case-001-rainy-study.js');
const CD = globalThis.CD_CASES['rainy-study'];
const G = require('./game.js');
const OS = require('./online-state.js');

let passed = 0;
let failed = 0;
const failures = [];

function ok(cond, msg) {
  if (cond) passed++;
  else {
    failed++;
    failures.push(msg);
    console.log('  ✗ ' + msg);
  }
}
function eq(actual, expected, msg) {
  ok(actual === expected, msg + '（期望 ' + JSON.stringify(expected) + '，实际 ' + JSON.stringify(actual) + '）');
}
function clone(v) { return JSON.parse(JSON.stringify(v)); }
function section(name) { console.log('\n' + name); }

function makeState(seats) {
  return OS.createOnlineState(CD, G, seats, function () { return 0; });
}
function twoSeats() {
  return [
    { seatIndex: 0, name: '甲' },
    { seatIndex: 1, name: '乙' },
  ];
}
function sortedKeys(obj) {
  return Object.keys(obj || {}).sort();
}
function visitedSet(st) {
  return st.visitedLocations.slice().sort();
}

function allReportAnswers(overrides) {
  const ans = {};
  CD.solution.questions.forEach(function (q) {
    ans[q.id] = q.type === 'multi' ? q.answer.slice() : q.answer;
  });
  return Object.assign(ans, overrides || {});
}

/* ============================================================ */
section('1. 身份分配与阵容');
{
  const names = CD.roles.map(function (r) { return r.id; });
  for (let n = 1; n <= 4; n++) {
    const sets = OS.rolesForCount(n);
    eq(sets.length, n, n + ' 人应有 ' + n + ' 组身份');
    const flat = [].concat.apply([], sets);
    eq(flat.length, 4, n + ' 人身份并集应覆盖 4 种身份');
    names.forEach(function (r) {
      eq(flat.filter(function (x) { return x === r; }).length, 1, n + ' 人时 ' + r + ' 恰好出现一次');
    });
    sets.forEach(function (set, i) {
      ok(set.length >= 1, n + ' 人第 ' + i + ' 位至少持有 1 个身份');
    });
  }
  eq(OS.rolesForCount(9).length, 4, '超过 4 人按 4 人处理');
  eq(OS.rolesForCount(0).length, 1, '人数下限按 1 人处理');

  const identityRng = function () { return 0; };
  const roster = OS.rosterFromSeats([
    { seatIndex: 2, name: '丙' },
    { seatIndex: 0, name: '甲' },
    { seatIndex: 1, name: '乙' },
  ], identityRng);
  eq(roster['0'].roles.join(','), 'inspector', '固定随机数下座位 0 拿到第一组身份');
  eq(roster['1'].roles.join(','), 'forensic,reporter', '固定随机数下座位 1 拿到第二组身份');
  eq(roster['2'].roles.join(','), 'expert', '固定随机数下座位 2 拿到第三组身份');
  eq(roster['0'].name, '甲', '座位姓名按座位号映射');

  const swapped = OS.rosterFromSeats(twoSeats(), function () { return 0.99; });
  eq(swapped['0'].roles.join(','), 'expert,reporter', '随机数变化时 2 人身份组会交换到座位 0');
  eq(swapped['1'].roles.join(','), 'inspector,forensic', '随机数变化时 2 人身份组会交换到座位 1');

  const emptyRoster = OS.rosterFromSeats([]);
  eq(emptyRoster['0'].roles.join(','), names.join(','), '空座位表兜底为全身份');

  function rosterSig(map) {
    return ['0', '1'].map(function (k) { return map[k].roles.join('+'); }).join('|');
  }
  const seenTwo = {};
  const seenFour = {};
  for (let i = 0; i < 60; i++) {
    seenTwo[rosterSig(OS.rosterFromSeats(twoSeats()))] = true;
    const four = OS.rosterFromSeats([
      { seatIndex: 0, name: '甲' },
      { seatIndex: 1, name: '乙' },
      { seatIndex: 2, name: '丙' },
      { seatIndex: 3, name: '丁' },
    ]);
    const flat = ['0', '1', '2', '3'].reduce(function (all, k) { return all.concat(four[k].roles); }, []);
    ok(flat.length === 4 && names.every(function (r) { return flat.filter(function (x) { return x === r; }).length === 1; }),
      '4 人随机分配仍恰好覆盖 4 种身份');
    seenFour[['0', '1', '2', '3'].map(function (k) { return four[k].roles.join('+'); }).join('|')] = true;
  }
  ok(Object.keys(seenTwo).length === 2, '2 人随机分配会覆盖两种排列');
  ok(Object.keys(seenFour).length > 1, '4 人随机分配会产生不同排列');

  const st = makeState(twoSeats());
  eq(OS.activeSeatIndexes(st).join(','), '0,1', '初始活跃座位为 0,1');
  eq(OS.rolesForSeat(st, 0).join(','), 'inspector,forensic', '2 人时座位 0 身份正确');
  eq(OS.rolesForSeat(st, 1).join(','), 'expert,reporter', '2 人时座位 1 身份正确');
  eq(OS.seatName(st, 0), '甲', 'seatName 返回座位名');
}

/* ============================================================ */
section('2. 离席身份接管与配置兜底');
{
  const st = makeState(twoSeats());
  const r = OS.markDeparted(st, CD, 1, '乙', 5000, G);
  ok(r.changed, '首次标记离席应生效');
  eq(st.online.departed['1'], true, '离席标记写入');
  eq(OS.activeSeatIndexes(st).join(','), '0', '离席后仅剩座位 0 活跃');
  eq(OS.rolesForSeat(st, 0).join(','), 'inspector,forensic,expert,reporter', '座位 0 接管离席者身份');
  ok(st.online.feed.some(function (f) { return f.id === 'left:1'; }), '离席写入共享动态');
  ok(OS.mergeState(st, st, {}, CD, G).online.feed.some(function (f) { return f.id === 'left:1'; }), '离席状态合并后仍保留');

  const again = OS.markDeparted(st, CD, 1, '乙', 6000, G);
  eq(again.changed, false, '重复离席不重复生效');
  eq(st.online.feed.filter(function (f) { return f.id === 'left:1'; }).length, 1, '离席动态不重复');

  eq(OS.seatName(st, 9), '成员 10', '缺失座位的名称兜底');

  const bare = G.createState(CD);
  const o = OS.ensureOnline(bare);
  ok(o && typeof o.proposals === 'object' && Array.isArray(o.feed), 'ensureOnline 补齐缺失的 online 结构');
  eq(OS.activeSeatIndexes(bare).length, 0, '无阵容时没有活跃座位');
}

/* ============================================================ */
section('3. 换场共识：单人自动通过 / 多人需全员确认');
{
  const solo = makeState([{ seatIndex: 0, name: '独行' }]);
  const r1 = OS.proposeMove(solo, CD, { seat: 0, name: '独行', at: 1000 }, 'corridor', G);
  ok(r1.ok && r1.committed, '单人提议应立即生效');
  eq(solo.location, 'corridor', '单人换场进入走廊');
  eq(solo.online.moveSeq, 1, '单人换场 moveSeq 递增');
  eq(solo.timeOps['move:corridor'], 3, '首次进入走廊计时 3 分钟');
  eq(solo.clock, 3, '单人换场时钟为 3');
  ok(solo.online.feed.some(function (f) { return f.kind === 'propose' && f.id === r1.proposal.id; }), '提议写入动态');
  ok(solo.online.feed.some(function (f) { return f.kind === 'moved' && f.id === 'move-done:' + r1.proposal.id; }), '成行写入动态');
  const r1b = OS.proposeMove(solo, CD, { seat: 0, name: '独行', at: 1100 }, 'study', G);
  ok(r1b.ok && r1b.committed, '单人返回书房应生效');
  eq(solo.timeOps['move:study'], undefined, '返回已访问地点不重复计时');
  eq(solo.online.moveSeq, 2, '再次换场 moveSeq 为 2');
  eq(solo.clock, 3, '反复换场时钟仍为 3');

  const st = makeState(twoSeats());
  const p = OS.proposeMove(st, CD, { seat: 0, name: '甲', at: 2000 }, 'corridor', G);
  ok(p.ok && !p.committed, '双人提议后不能立即换场');
  eq(st.location, 'study', '确认前仍在书房');
  const prop = OS.activeProposal(st);
  ok(prop && prop.by === 0 && prop.to === 'corridor', '存在待确认提议');
  eq(OS.proposalConfirmCount(st, prop).confirmed, 1, '提议者自动确认 1/2');
  eq(OS.proposalConfirmCount(st, prop).total, 2, '待确认总人数 2');
  eq(OS.allConfirmed(st, prop), false, '尚差 1 人确认');
  eq(st.timeOps['move:corridor'], undefined, '未全员确认前不计时');

  const dup = OS.confirmMove(st, CD, { seat: 0, name: '甲', at: 2050 }, G);
  ok(dup.ok && dup.already && !dup.committed, '提议者重复确认不生效');
  eq(st.online.feed.filter(function (f) { return f.kind === 'confirm'; }).length, 0, '重复确认不写动态');

  const c1 = OS.confirmMove(st, CD, { seat: 1, name: '乙', at: 2100 }, G);
  ok(c1.ok && c1.committed, '最后一名成员确认后换场生效');
  eq(st.location, 'corridor', '全员确认后进入走廊');
  eq(st.online.moveSeq, 1, '全员确认后 moveSeq 为 1');
  eq(st.timeOps['move:corridor'], 3, '首次进入走廊计时一次');
  eq(st.clock, 3, '时钟为 3');
  ok(c1.transition && c1.transition.from === 'study' && c1.transition.to === 'corridor', '返回换场过渡信息');
  eq(OS.activeProposal(st), null, '成行后无待确认提议');
  ok(st.online.feed.some(function (f) { return f.kind === 'confirm' && f.id === 'confirm:' + prop.id + ':1'; }), '确认写入动态');

  const pClose = OS.proposeMove(st, CD, { seat: 1, name: '乙', at: 2200 }, 'study', G);
  ok(pClose.ok && !pClose.committed, '新提议需要重新确认');
  ok(!!OS.confirmMove(st, CD, { seat: 0, name: '甲', at: 2300 }, G).committed, '另一成员确认后返回书房');
  eq(st.timeOps['move:study'], undefined, '已访问地点不再计时');
  eq(st.clock, 3, '时钟保持 3');
}

/* ============================================================ */
section('4. 提议撤销与校验');
{
  const st = makeState(twoSeats());
  eq(OS.proposeMove(st, CD, { seat: 0, name: '甲', at: 1000 }, 'study', G).ok, false, '不能提议前往当前地点');
  eq(OS.proposeMove(st, CD, { seat: 0, name: '甲', at: 1000 }, 'nowhere', G).ok, false, '不能提议前往不存在地点');

  const p = OS.proposeMove(st, CD, { seat: 0, name: '甲', at: 1000 }, 'parlor', G);
  ok(p.ok, '可以先提议去客厅');
  const conflict = OS.proposeMove(st, CD, { seat: 1, name: '乙', at: 1100 }, 'corridor', G);
  eq(conflict.ok, false, '已有待确认提议时不能再另起提议');
  ok(conflict.error.indexOf('客厅') >= 0, '冲突提示包含当前提议目的地');

  const notMine = OS.cancelMove(st, CD, { seat: 1, name: '乙', at: 1200 }, G);
  eq(notMine.ok, false, '非提议者不能撤销');
  eq(OS.activeProposal(st).id, p.proposal.id, '撤销失败后提议仍在');

  const mine = OS.cancelMove(st, CD, { seat: 0, name: '甲', at: 1300 }, G);
  ok(mine.ok, '提议者可以撤销');
  eq(OS.activeProposal(st), null, '撤销后无待确认提议');
  ok(st.online.feed.some(function (f) { return f.kind === 'cancel' && f.id === 'cancel:' + p.proposal.id; }), '撤销写入动态');
  eq(OS.confirmMove(st, CD, { seat: 1, name: '乙', at: 1400 }, G).ok, false, '撤销后不能再确认');

  const next = OS.proposeMove(st, CD, { seat: 1, name: '乙', at: 1500 }, 'parlor', G);
  ok(next.ok && !next.committed, '撤销后可以重新提议');

  const closed = makeState(twoSeats());
  closed.phase = 'closed';
  closed.result = { total: 80, grade: 'A' };
  eq(OS.proposeMove(closed, CD, { seat: 0, name: '甲', at: 1000 }, 'parlor', G).ok, false, '结案后不能换场');
  eq(OS.confirmMove(closed, CD, { seat: 0, name: '甲', at: 1000 }, G).ok, false, '结案后不能确认提议');
  eq(OS.cancelMove(closed, CD, { seat: 0, name: '甲', at: 1000 }, G).ok, false, '结案后不能撤销提议');
}

/* ============================================================ */
section('5. 离席补足确认');
{
  const st = makeState(twoSeats());
  OS.proposeMove(st, CD, { seat: 0, name: '甲', at: 1000 }, 'guestroom', G);
  eq(OS.activeSeatIndexes(st).join(','), '0,1', '离席前有两人');
  const dep = OS.markDeparted(st, CD, 1, '乙', 1500, G);
  ok(dep.changed && dep.committed, '另一人离席后，剩余成员确认自动满足');
  eq(st.location, 'guestroom', '离席后进入客房');
  ok(dep.transition && dep.transition.to === 'guestroom', '离席触发的换场带过渡信息');
  eq(st.online.moveSeq, 1, '离席触发换场 moveSeq 为 1');
}

/* ============================================================ */
section('6. 并发采集：搜查/证物/计时合并');
{
  const base = makeState(twoSeats());
  const a = clone(base);
  const b = clone(base);
  const ra = G.searchHotspot(a, CD, 'study', 'study-body', { roles: ['inspector', 'forensic'] });
  ok(ra.ok && !ra.already && ra.evidence.id === 'E01', '甲（法医）搜到 E01');
  a.evidences.E01.seat = 0;
  a.evidences.E01.at = 100;
  OS.appendFeed(a, { id: 'ev-a', at: 100, seat: 0, name: '甲', kind: 'evidence', text: '搜查了「尸体」' });
  const rb = G.searchHotspot(b, CD, 'study', 'study-desk', { roles: ['expert', 'reporter'] });
  ok(rb.ok && rb.evidence.id === 'E06', '乙（鉴证）搜到 E06');
  b.evidences.E06.seat = 1;
  b.evidences.E06.at = 120;
  OS.appendFeed(b, { id: 'ev-b', at: 120, seat: 1, name: '乙', kind: 'evidence', text: '搜查了「书桌」' });

  const ab = OS.mergeState(a, b, {}, CD, G);
  eq(sortedKeys(ab.searched).join(','), 'study-body,study-desk', '并发搜查合并两边热点');
  eq(sortedKeys(ab.evidences).join(','), 'E01,E06', '并发采集合并证物');
  eq(ab.evidences.E01.by, 'forensic', 'E01 记录来源身份');
  eq(ab.evidences.E01.seat, 0, 'E01 记录采集座位');
  eq(ab.evidences.E06.seat, 1, 'E06 记录采集座位');
  eq(ab.clock, 6, '并发采集时钟正确相加（3+3）');
  eq(sortedKeys(ab.timeOps).join(','), 'search:study-body,search:study-desk', '计时操作合并');
  ok(ab.online.feed.some(function (f) { return f.id === 'ev-a'; }) && ab.online.feed.some(function (f) { return f.id === 'ev-b'; }), '共享动态合并两边记录');

  const ba = OS.mergeState(b, a, {}, CD, G);
  eq(ba.clock, ab.clock, '合并结果与左右顺序无关（时钟）');
  eq(sortedKeys(ba.searched).join(','), sortedKeys(ab.searched).join(','), '合并结果与左右顺序无关（搜查）');
  eq(sortedKeys(ba.evidences).join(','), sortedKeys(ab.evidences).join(','), '合并结果与左右顺序无关（证物）');
  eq(ba.online.feed.length, ab.online.feed.length, '合并结果与左右顺序无关（动态数）');

  // 同热点并发搜查：只计一次
  const c = clone(base);
  const d = clone(base);
  G.searchHotspot(c, CD, 'study', 'study-books');
  G.searchHotspot(d, CD, 'study', 'study-books');
  const cd1 = OS.mergeState(c, d, {}, CD, G);
  eq(cd1.clock, 3, '同一热点并发搜查只计一次耗时');
  eq(sortedKeys(cd1.searched).join(','), 'study-books', '同一热点只记录一次');
  const cd2 = OS.mergeState(d, c, {}, CD, G);
  eq(cd2.clock, 3, '同一热点并发搜查反向合并仍只计一次');

  // 同一证物不同记录冲突：更早 t 优先，再按座位号
  const e1 = clone(base);
  const e2 = clone(base);
  e1.evidences.E01 = { by: 'forensic', t: 9, seat: 0, at: 100 };
  e2.evidences.E01 = { by: 'forensic', t: 9, seat: 1, at: 100 };
  const em1 = OS.mergeState(e1, e2, {}, CD, G);
  const em2 = OS.mergeState(e2, e1, {}, CD, G);
  eq(em1.evidences.E01.seat, 0, '同时间证物记录取较小座位号');
  eq(em2.evidences.E01.seat, 0, '证物冲突结果与顺序无关');
  e2.evidences.E01 = { by: 'forensic', t: 8, seat: 1, at: 100 };
  const em3 = OS.mergeState(e1, e2, {}, CD, G);
  eq(em3.evidences.E01.t, 8, '更早获得的证物记录优先');

  // 并发错密码：各自计时，互不覆盖
  const w1 = clone(base);
  const w2 = clone(base);
  const wr1 = G.solvePuzzle(w1, CD, 'study', 'study-drawer', '111', { actor: 0 });
  const wr2 = G.solvePuzzle(w2, CD, 'study', 'study-drawer', '222', { actor: 1 });
  ok(wr1.wrong && wr2.wrong, '两边都输入错误密码');
  const wm = OS.mergeState(w1, w2, {}, CD, G);
  eq(wm.clock, 4, '两人并发输错密码各自计时（2+2）');
  eq(wm.puzzleFailures['study-drawer'], 1, '机关失败次数合并取最大');
  const wm2 = OS.mergeState(w2, w1, {}, CD, G);
  eq(wm2.clock, 4, '错密码合并与顺序无关');
  eq(sortedKeys(wm.timeOps).join(','), 'wrong:study-drawer:s0:1,wrong:study-drawer:s1:1', '错密码计时按成员区分');

  // 正确解谜与错误尝试并发
  const p1 = clone(w1);
  const p2 = clone(base);
  G.solvePuzzle(p1, CD, 'study', 'study-drawer', '815', { actor: 0 });
  const pm = OS.mergeState(p1, p2, {}, CD, G);
  eq(pm.searched['study-drawer'], true, '并发下正确密码打开机关');
  eq(pm.clock, 5, '错一次（2）加正确开锁（3）共 5 分钟');
  eq(pm.puzzleFailures['study-drawer'], 1, '机关失败次数不回退');
}

/* ============================================================ */
section('7. 并发问话 / 推理合并');
{
  const base = makeState(twoSeats());
  const a = clone(base);
  const b = clone(base);
  eq(G.askQuestion(a, CD, 'zhou-night').ok, true, '甲可问基础话题');
  eq(G.askQuestion(b, CD, 'zhou-see', { roles: ['expert', 'reporter'] }).ok, true, '乙（走访）可问专属话题');
  const ab = OS.mergeState(a, b, {}, CD, G);
  eq(sortedKeys(ab.interrogations).join(','), 'zhou-night,zhou-see', '并发问话合并');
  eq(ab.clock, 4, '两次问话合并计时 4 分钟');
  eq(ab.timeOps['question:zhou-night'], 2, '问话计时按 opId 保存');
  eq(OS.mergeState(b, a, {}, CD, G).clock, 4, '问话合并与顺序无关');

  const c = clone(a);
  const d = clone(a);
  G.askQuestion(c, CD, 'zhou-night');
  G.askQuestion(d, CD, 'zhou-night');
  eq(OS.mergeState(c, d, {}, CD, G).clock, 2, '同一话题并发询问只计一次');

  const x = clone(base);
  const y = clone(base);
  x.evidences.E01 = { by: 'forensic', t: 0 };
  x.evidences.E07 = { by: 'expert', t: 0 };
  y.evidences.E02 = { by: 'forensic', t: 0 };
  y.evidences.E08 = { by: 'expert', t: 0 };
  eq(G.makeInference(x, CD, 'E01', 'E07').ok, true, '甲推出时间线推理');
  eq(G.makeInference(y, CD, 'E02', 'E08').ok, true, '乙推出动机推理');
  const xy = OS.mergeState(x, y, {}, CD, G);
  eq(sortedKeys(xy.inferences).join(','), 'inf-motive,inf-time', '并发推理合并');
  eq(sortedKeys(xy.evidences).join(','), 'E01,E02,E07,E08', '推理前证物合并');
  const yx = OS.mergeState(y, x, {}, CD, G);
  eq(sortedKeys(yx.inferences).join(','), sortedKeys(xy.inferences).join(','), '推理合并与顺序无关');
}

/* ============================================================ */
section('8. 并发换场提议与提交');
{
  // 两人各自独立提议不同目的地，合并后按时间/座位决定唯一活跃提议
  const base = makeState(twoSeats());
  const a = clone(base);
  const b = clone(base);
  const pa = OS.proposeMove(a, CD, { seat: 0, name: '甲', at: 1000 }, 'parlor', G);
  const pb = OS.proposeMove(b, CD, { seat: 1, name: '乙', at: 1005 }, 'corridor', G);
  ok(pa.ok && !pa.committed && pb.ok && !pb.committed, '两边分别发起提议');
  a.online.proposals['p-a'] = Object.assign({}, a.online.proposals[pa.proposal.id], { id: 'p-a' });
  delete a.online.proposals[pa.proposal.id];
  b.online.proposals['p-b'] = Object.assign({}, b.online.proposals[pb.proposal.id], { id: 'p-b' });
  delete b.online.proposals[pb.proposal.id];
  a.online.feed = a.online.feed.map(function (f) { return f.id === pa.proposal.id ? Object.assign({}, f, { id: 'p-a' }) : f; });
  b.online.feed = b.online.feed.map(function (f) { return f.id === pb.proposal.id ? Object.assign({}, f, { id: 'p-b' }) : f; });

  const ab = OS.mergeState(a, b, {}, CD, G);
  eq(sortedKeys(ab.online.proposals).join(','), 'p-a,p-b', '并发提议都保留在状态中');
  const active = OS.activeProposal(ab);
  eq(active.id, 'p-a', '更早的提议成为当前活跃提议');

  // 乙确认甲的提议后成行；另一条同地点提议被作废
  const conf = OS.confirmMove(ab, CD, { seat: 1, name: '乙', at: 1100 }, G);
  ok(conf.ok && conf.committed, '合并后确认最早提议应成行');
  eq(ab.location, 'parlor', '全员确认后进入客厅');
  eq(ab.online.proposals['p-a'].done, true, '成行提议标记 done');
  ok(ab.online.proposals['p-b'].cancelled, '同地点其他提议被作废');
  eq(OS.activeProposal(ab), null, '成行后没有残留待确认提议');
  eq(ab.online.moveSeq, 1, '并发合并后 moveSeq 为 1');
  eq(ab.clock, 3, '并发提议只产生一次换场耗时');

  // 两边都看到同样合并结果，各自确认同一条提议，不会重复换场
  const ab2 = OS.mergeState(b, a, {}, CD, G);
  eq(OS.activeProposal(ab2).id, 'p-a', '反向合并得到同一活跃提议');
  const c1 = OS.confirmMove(ab2, CD, { seat: 1, name: '乙', at: 1100 }, G);
  ok(c1.ok && c1.committed, '另一边确认同一提议也成行');
  const both = OS.mergeState(ab, ab2, {}, CD, G);
  eq(both.location, 'parlor', '重复合并仍在客厅');
  eq(both.online.moveSeq, 1, '同一换场不会重复增加 moveSeq');
  eq(both.timeOps['move:parlor'], 3, '同一换场不会重复计时');
  eq(both.clock, 3, '同一换场合并后时钟仍为 3');

  // 提议与确认并发：合并状态时发现已全员确认，自动完成换场
  const e = clone(base);
  OS.proposeMove(e, CD, { seat: 0, name: '甲', at: 2000 }, 'courtyard', G);
  // 强制使用同 id 提议，模拟两边对同一条提议的视图
  const ePropId = Object.keys(e.online.proposals)[0];
  e.online.proposals['p-shared'] = Object.assign({}, e.online.proposals[ePropId], { id: 'p-shared' });
  delete e.online.proposals[ePropId];
  e.online.feed = e.online.feed.map(function (f) { return f.id === ePropId ? Object.assign({}, f, { id: 'p-shared' }) : f; });
  const f = clone(e);
  f.online.proposals['p-shared'].confirms['1'] = true;
  const ef = OS.mergeState(e, f, {}, CD, G);
  eq(ef.location, 'courtyard', '合并时发现已全员确认，自动完成换场');
  eq(ef.online.proposals['p-shared'].done, true, '自动完成的提议标记 done');

  // moveSeq 高的一方决定地点
  const g1 = clone(base);
  const g2 = clone(base);
  g1.location = 'study';
  g1.online.moveSeq = 1;
  g2.location = 'parlor';
  g2.online.moveSeq = 2;
  g2.visitedLocations = ['study', 'parlor'];
  const gm1 = OS.mergeState(g1, g2, {}, CD, G);
  const gm2 = OS.mergeState(g2, g1, {}, CD, G);
  eq(gm1.location, 'parlor', 'moveSeq 高的一方决定地点');
  eq(gm2.location, 'parlor', '地点裁决与顺序无关');
  eq(gm1.online.moveSeq, 2, '合并后 moveSeq 取最大');
  eq(visitedSet(gm1).join(','), 'parlor,study', '已访问地点取并集');
}

/* ============================================================ */
section('9. 结案草稿与提交合并');
{
  const base = makeState(twoSeats());
  const a = clone(base);
  const b = clone(base);
  OS.setReportAnswer(a, 'culprit', 'gu', 0, 1000);
  OS.setReportAnswer(b, 'culprit', 'zhou', 1, 2000);
  const ab = OS.mergeState(a, b, {}, CD, G);
  eq(ab.reportDraft.culprit, 'zhou', '结案草稿取时间较新的填写');
  eq(ab.online.reportMeta.culprit.seat, 1, '草稿元信息随最新填写');
  const ba = OS.mergeState(b, a, {}, CD, G);
  eq(ba.reportDraft.culprit, 'zhou', '草稿合并与顺序无关');

  const c = clone(base);
  const d = clone(base);
  OS.setReportAnswer(c, 'culprit', 'gu', 0, 3000);
  OS.setReportAnswer(d, 'culprit', 'zhou', 1, 3000);
  const cd1 = OS.mergeState(c, d, {}, CD, G);
  const cd2 = OS.mergeState(d, c, {}, CD, G);
  eq(cd1.reportDraft.culprit, 'gu', '同一时间填写取较小座位号');
  eq(cd2.reportDraft.culprit, 'gu', '同时间草稿冲突与顺序无关');

  const e = clone(base);
  const f = clone(base);
  OS.setReportAnswer(e, 'culprit', 'gu', 0, 4000);
  OS.setReportAnswer(f, 'weapon', 'paperweight', 1, 4100);
  const ef = OS.mergeState(e, f, {}, CD, G);
  eq(ef.reportDraft.culprit, 'gu', '不同题目的草稿合并保留');
  eq(ef.reportDraft.weapon, 'paperweight', '不同题目的草稿合并保留 2');
  eq(sortedKeys(ef.online.reportMeta).join(','), 'culprit,weapon', '草稿元信息一并合并');

  // 结案：先提交者冻结结果
  const full = allReportAnswers();
  const s1 = clone(base);
  G.submitReport(s1, CD, full);
  s1.online.closedAt = 5000;
  s1.online.closedBy = 0;
  OS.appendFeed(s1, { id: 'report:0', at: 5000, seat: 0, name: '甲', kind: 'report', text: '提交了结案表' });

  const s2 = clone(base);
  G.searchHotspot(s2, CD, 'study', 'study-books');
  s2.location = 'parlor';
  s2.online.moveSeq = 1;
  G.submitReport(s2, CD, allReportAnswers({ culprit: 'zhou' }));
  s2.online.closedAt = 4500;
  s2.online.closedBy = 1;

  const m1 = OS.mergeState(s1, s2, {}, CD, G);
  const m2 = OS.mergeState(s2, s1, {}, CD, G);
  eq(m1.phase, 'closed', '任意一方结案则合并后结案');
  eq(m2.phase, 'closed', '反向合并也结案');
  eq(m1.online.closedAt, 4500, '更早提交的结案时间胜出');
  eq(m1.online.closedBy, 1, '结案人随更早提交记录');
  eq(m1.result.questions[0].chosen, 'zhou', '结案结果整体采用胜出方');
  eq(m2.result.questions[0].chosen, 'zhou', '反向合并结果一致');
  eq(m1.location, m2.location, '结案后地点合并一致');
  eq(m1.searched['study-books'], true, '结案合并仍保留已收集进度');
  ok(m1.online.feed.some(function (x) { return x.id === 'report:0'; }), '结案动态保留');

  const inv = clone(base);
  const m3 = OS.mergeState(inv, s1, {}, CD, G);
  eq(m3.phase, 'closed', '结案与调查中合并后以结案为准');
  eq(OS.mergeState(s1, inv, {}, CD, G).phase, 'closed', '结案合并不受顺序影响');

  // 已结案后不再合并草稿或移动
  const m4 = OS.mergeState(s1, s2, {}, CD, G);
  eq(m4.phase, 'closed', '结案状态稳定');
  eq(m4.online.moveSeq, 1, '结案合并后 moveSeq 仍取最大');
}

/* ============================================================ */
section('10. 共享动态：去重、裁剪与合并');
{
  const st = makeState(twoSeats());
  const r1 = OS.appendFeed(st, { id: 'f1', at: 100, seat: 0, name: '甲', kind: 'evidence', text: '发现 E01', clock: 3 });
  ok(r1 && r1.id === 'f1', 'appendFeed 返回新记录');
  const dup = OS.appendFeed(st, { id: 'f1', at: 100, seat: 0, name: '甲', kind: 'evidence', text: '发现 E01', clock: 3 });
  eq(dup, null, '同 id 动态不重复写入');
  eq(st.online.feed.length, 1, '重复动态只保留一条');

  for (let i = 0; i < 80; i++) {
    OS.appendFeed(st, { id: 'g' + String(i).padStart(3, '0'), at: 1000 + i, seat: i % 2, name: i % 2 ? '乙' : '甲', kind: 'info', text: '第' + i });
  }
  ok(st.online.feed.length <= 40, '大量动态会裁剪到上限 40');
  const ids = st.online.feed.map(function (f) { return f.id; });
  ok(ids.indexOf('g079') >= 0, '裁剪后保留最新动态');
  ok(ids.indexOf('f1') < 0, '裁剪后移除最旧动态');

  const a = makeState(twoSeats());
  const b = makeState(twoSeats());
  for (let i = 0; i < 30; i++) {
    OS.appendFeed(a, { id: 'a' + String(i).padStart(2, '0'), at: 2000 + i * 2, seat: 0, name: '甲', kind: 'info', text: 'A' + i });
    OS.appendFeed(b, { id: 'b' + String(i).padStart(2, '0'), at: 2001 + i * 2, seat: 1, name: '乙', kind: 'info', text: 'B' + i });
  }
  const ab = OS.mergeState(a, b, {}, CD, G);
  const ba = OS.mergeState(b, a, {}, CD, G);
  eq(ab.online.feed.length, 40, '双向动态合并后最多保留 40 条');
  eq(ab.online.feed.map(function (f) { return f.id; }).join(','), ba.online.feed.map(function (f) { return f.id; }).join(','), '动态合并顺序稳定');
  const first = ab.online.feed[0];
  ok(first.at >= 2000, '合并保留最新 40 条（时间靠后）');
  const last = ab.online.feed[ab.online.feed.length - 1];
  ok(last.id === 'b29' || last.id === 'a29', '合并后最新动态位于末尾');
}

/* ============================================================ */
section('11. 合并幂等性、元数据与兜底');
{
  const base = makeState(twoSeats());
  const a = clone(base);
  const b = clone(base);
  G.searchHotspot(a, CD, 'study', 'study-books');
  G.searchHotspot(b, CD, 'study', 'study-desk', { roles: ['expert', 'reporter'] });
  a.rev = 5; a._ts = 1000; a._pushId = 'L5';
  b.rev = 7; b._ts = 2000; b._pushId = 'R7';
  const ab = OS.mergeState(a, b, {}, CD, G);
  eq(ab.rev, 7, '合并保留更高 rev 的元数据');
  eq(ab._ts, 2000, '合并保留更高 rev 的时间戳');
  eq(ab._pushId, 'R7', '合并保留更高 rev 的 pushId');
  const ba = OS.mergeState(b, a, {}, CD, G);
  eq(ba.rev, 7, '反向合并 rev 仍为较高值');

  const abab = OS.mergeState(ab, b, {}, CD, G);
  eq(abab.clock, ab.clock, '重复合并幂等（时钟）');
  eq(sortedKeys(abab.searched).join(','), sortedKeys(ab.searched).join(','), '重复合并幂等（热点）');
  eq(abab.online.feed.length, ab.online.feed.length, '重复合并幂等（动态）');

  const localOnly = OS.mergeState(null, a, {}, CD, G);
  eq(localOnly.location, a.location, '缺少本地状态时回退远端');
  const remoteOnly = OS.mergeState(a, null, {}, CD, G);
  eq(remoteOnly.location, a.location, '缺少远端状态时返回本地副本');
  ok(remoteOnly !== a, '返回副本而非原对象');

  eq(OS.checkHostDrift(), false, 'checkHostDrift 默认返回 false');
  eq(OS.checkOwnMismatch(), false, 'checkOwnMismatch 默认返回 false');
  eq(OS.SCHEMA, 1, 'schema 版本为 1');
}

/* ============================================================ */
section('12. 4 人完整流程');
{
  const seats = [
    { seatIndex: 0, name: '甲' },
    { seatIndex: 1, name: '乙' },
    { seatIndex: 2, name: '丙' },
    { seatIndex: 3, name: '丁' },
  ];
  const st = makeState(seats);
  eq(OS.rolesForSeat(st, 0).join(','), 'inspector', '4 人：座位 0 仅警探');
  eq(OS.rolesForSeat(st, 1).join(','), 'forensic', '4 人：座位 1 仅法医');
  eq(OS.rolesForSeat(st, 2).join(','), 'expert', '4 人：座位 2 仅鉴证');
  eq(OS.rolesForSeat(st, 3).join(','), 'reporter', '4 人：座位 3 仅走访');

  const p = OS.proposeMove(st, CD, { seat: 0, name: '甲', at: 100 }, 'corridor', G);
  ok(p.ok && !p.committed, '4 人提议未全员确认不换场');
  OS.confirmMove(st, CD, { seat: 1, name: '乙', at: 110 }, G);
  eq(st.location, 'study', '仅 2/4 确认仍不换场');
  OS.confirmMove(st, CD, { seat: 2, name: '丙', at: 120 }, G);
  eq(st.location, 'study', '3/4 确认仍不换场');
  const fin = OS.confirmMove(st, CD, { seat: 3, name: '丁', at: 130 }, G);
  ok(fin.committed, '4/4 确认后换场');
  eq(st.location, 'corridor', '4 人全员进入走廊');
  eq(st.clock, 3, '4 人换场只计一次耗时');

  // 角色门禁在引擎侧生效
  const badSearch = G.searchHotspot(st, CD, 'corridor', 'corridor-photo', { roles: OS.rolesForSeat(st, 0) });
  eq(badSearch.ok, true, '走廊热点无身份限制');
  st.location = 'study';
  const needForensic = G.searchHotspot(st, CD, 'study', 'study-body', { roles: OS.rolesForSeat(st, 0) });
  eq(needForensic.ok, false, '警探不能越权搜查法医热点');
  ok(needForensic.error.indexOf('法医') >= 0, '越权提示说明所需身份');
  const forensicOk = G.searchHotspot(st, CD, 'study', 'study-body', { roles: OS.rolesForSeat(st, 1) });
  ok(forensicOk.ok && forensicOk.evidence.id === 'E01', '法医可搜查法医热点');

  // 4 人身份接管
  const fresh = makeState(seats);
  fresh.location = 'study';
  const onlyForensic = clone(fresh);
  onlyForensic.online.departed = { '0': true, '1': true, '3': true };
  ok(OS.rolesForSeat(onlyForensic, 2).indexOf('forensic') >= 0, '离席成员身份由剩余成员接管');
  ok(OS.rolesForSeat(onlyForensic, 2).indexOf('reporter') >= 0, '离席成员身份由剩余成员接管 2');
  eq(OS.rolesForSeat(onlyForensic, 2).length, 4, '剩余成员持有全部身份');
}

console.log('\n' + '='.repeat(48));
if (failed) {
  console.log('联机状态测试失败：' + passed + ' 项通过，' + failed + ' 项失败');
  failures.forEach(function (f) { console.log('  - ' + f); });
  process.exit(1);
} else {
  console.log('联机状态测试通过：' + passed + ' 项断言，0 失败。');
}
