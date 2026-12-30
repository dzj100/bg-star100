#!/usr/bin/env node
'use strict';

require('./case-001-rainy-study.js');
require('./case-002-zero-shelter.js');
require('./case-003-xiuchun-dao.js');
// 旧用例聚焦联机合并语义，使用关闭线性房间顺序的夹具；线性房间与动态线索见末尾绣春刀专节。
const CD = Object.assign({}, globalThis.CD_CASES['rainy-study'], { roomFlow: null });
const CD2 = Object.assign({}, globalThis.CD_CASES['zero-shelter'], { roomFlow: null });
const CD3 = globalThis.CD_CASES['xiuchun-dao'];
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
function makeState2(seats) {
  return OS.createOnlineState(CD2, G, seats, function () { return 0; });
}
function canon(v) {
  if (Array.isArray(v)) return v.map(canon);
  if (v && typeof v === 'object') {
    const o = {};
    Object.keys(v).sort().forEach(function (k) { o[k] = canon(v[k]); });
    return o;
  }
  return v;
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
  b.evidences.E02 = { by: 'forensic', t: 0 };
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

/* ============================================================ */
section('13. 零号避难所：共享道具、标记与计时合并');
{
  const base = makeState2(twoSeats());
  eq(base.caseId, 'zero-shelter', '联机状态绑定零号避难所案卷');
  eq(base.location, 'control', '零号避难所起点为中央控制室');
  eq(G.hasItem(base, 'crowbar'), false, '初始不持有短撬棍');

  // 同一道具并发拾取：只保留一份、只计一次耗时
  const a = clone(base);
  const b = clone(base);
  const ra = G.searchHotspot(a, CD2, 'control', 'control-toolbox');
  const rb = G.searchHotspot(b, CD2, 'control', 'control-toolbox');
  ok(ra.ok && ra.itemAdded && ra.item && ra.item.id === 'crowbar', '甲在应急工具箱取得短撬棍');
  ok(rb.ok && rb.itemAdded && rb.item && rb.item.id === 'crowbar', '乙并发取得同一把短撬棍');
  const ab = OS.mergeState(a, b, {}, CD2, G);
  const ba = OS.mergeState(b, a, {}, CD2, G);
  eq(sortedKeys(ab.inventory).join(','), 'crowbar', '同一道具并发拾取合并为一份');
  eq(ab.inventory.crowbar.t, 3, '道具记录获得时的时间');
  eq(ab.clock, 3, '同一热点并发搜查只计一次耗时');
  eq(JSON.stringify(canon(ab.inventory)), JSON.stringify(canon(ba.inventory)), '道具合并与左右顺序无关');

  // 不同地点并发取得不同道具
  const c = clone(base);
  const d = clone(base);
  G.searchHotspot(c, CD2, 'control', 'control-toolbox');
  const mvD = G.moveTo(d, CD2, 'quarters');
  ok(mvD.ok && mvD.firstVisit, '成员首次前往生活舱计时');
  const rd = G.searchHotspot(d, CD2, 'quarters', 'quarters-powerbox');
  ok(rd.ok && rd.itemAdded && rd.item && rd.item.id === 'fuse', '成员在生活舱取得备用保险丝');
  const cd1 = OS.mergeState(c, d, {}, CD2, G);
  const dc1 = OS.mergeState(d, c, {}, CD2, G);
  eq(sortedKeys(cd1.inventory).join(','), 'crowbar,fuse', '并发道具合并取并集');
  eq(cd1.clock, 9, '并发道具与首次移动耗时相加（3+3+3）');
  eq(dc1.clock, 9, '道具耗时合并与顺序无关');
  eq(sortedKeys(cd1.timeOps).join(','), 'move:quarters,search:control-toolbox,search:quarters-powerbox', '道具相关计时操作合并');
  eq(JSON.stringify(canon(cd1.inventory)), JSON.stringify(canon(dc1.inventory)), '双道具合并记录顺序稳定');

  // 更早获得记录优先，同时间冲突顺序稳定
  const e1 = clone(base);
  const e2 = clone(base);
  e1.inventory.crowbar = { by: 'seat0', t: 5 };
  e2.inventory.crowbar = { by: 'seat1', t: 2 };
  eq(OS.mergeState(e1, e2, {}, CD2, G).inventory.crowbar.by, 'seat1', '更早获得的道具记录优先');
  eq(OS.mergeState(e2, e1, {}, CD2, G).inventory.crowbar.by, 'seat1', '道具记录冲突与顺序无关');
  const f1 = clone(base);
  const f2 = clone(base);
  f1.inventory.fuse = { by: 'x', t: 4 };
  f2.inventory.fuse = { by: 'y', t: 4 };
  const f12 = OS.mergeState(f1, f2, {}, CD2, G);
  const f21 = OS.mergeState(f2, f1, {}, CD2, G);
  eq(JSON.stringify(canon(f12.inventory)), JSON.stringify(canon(f21.inventory)), '同时间道具记录冲突与顺序无关');
}

/* ============================================================ */
section('14. 零号避难所：B2 门禁步骤、保险丝消耗与失败合并');
{
  function collectDoorKit() {
    const s = clone(makeState2(twoSeats()));
    G.moveTo(s, CD2, 'quarters');
    G.searchHotspot(s, CD2, 'quarters', 'quarters-powerbox');
    G.moveTo(s, CD2, 'depot');
    G.searchHotspot(s, CD2, 'depot', 'depot-belt');
    G.searchHotspot(s, CD2, 'depot', 'depot-parts');
    return s;
  }
  const a = collectDoorKit();
  const b = collectDoorKit();
  eq(sortedKeys(a.inventory).join(','), 'card-b2,fuse,valve-handle', '门禁套件道具齐备');
  eq(a.clock, 15, '收集门禁道具合计 15 分钟');

  const af = G.applyDoorItem(a, CD2, 'b2-door', 'fuse', { actor: 0 });
  ok(af.ok && !af.already && af.step && af.step.flag === 'fuse', '甲为 B2 门禁装入保险丝');
  ok(!G.hasItem(a, 'fuse'), '保险丝使用后立即消耗');
  eq(a.doors['b2-door'].steps.fuse.by, '0', '门禁步骤记录操作者座位');

  const bWrong = G.applyDoorItem(b, CD2, 'b2-door', 'card-b2', { actor: 1 });
  ok(!bWrong.ok && bWrong.wrongItem, '门禁步骤顺序受保护：未通电不能刷卡');
  const bf = G.applyDoorItem(b, CD2, 'b2-door', 'fuse', { actor: 1 });
  const bc = G.applyDoorItem(b, CD2, 'b2-door', 'card-b2', { actor: 1 });
  ok(bf.ok && bc.ok && !!b.doors['b2-door'].steps.card, '乙完成通电与刷卡步骤');
  const ac = G.applyDoorItem(a, CD2, 'b2-door', 'card-b2', { actor: 0 });
  ok(ac.ok && !ac.already, '甲刷 B2 门禁卡');

  const wrongA = G.solveDoorCode(a, CD2, 'b2-door', '1234', { actor: 0 });
  ok(wrongA.wrong && wrongA.cost === 4, '甲输错权限码耗时 4 分钟');
  const wrongB1 = G.solveDoorCode(b, CD2, 'b2-door', '1111', { actor: 1 });
  const wrongB2 = G.solveDoorCode(b, CD2, 'b2-door', '2222', { actor: 1 });
  ok(wrongB1.wrong && wrongB2.wrong, '乙连续输错两次权限码');
  eq(b.doors['b2-door'].failures, 2, '乙本地门禁失败次数为 2');
  const openA = G.solveDoorCode(a, CD2, 'b2-door', '0400', { actor: 0 });
  ok(openA.ok && openA.open, '甲输入正确权限码 0400 解锁门禁');
  eq(a.clock, 19, '甲：套件 15 + 错码 4 = 19 分钟');
  eq(b.clock, 23, '乙：套件 15 + 两次错码 8 = 23 分钟');

  a.location = 'control';
  b.location = 'control';
  const ab = OS.mergeState(a, b, {}, CD2, G);
  const ba = OS.mergeState(b, a, {}, CD2, G);
  eq(ab.clock, 27, '门禁失败计时合并（15 + 4 + 4 + 4）');
  eq(ba.clock, 27, '门禁合并时钟与顺序无关');
  eq(ab.doors['b2-door'].failures, 2, '门禁失败次数合并取最大值');
  eq(sortedKeys(ab.doors['b2-door'].steps).join(','), 'card,fuse', '门禁步骤合并取并集');
  ok(!!ab.doors['b2-door'].open, '门禁解锁状态合并保留');
  eq(ab.doors['b2-door'].open.by, '0', '门禁解锁记录操作者座位');
  ok(!('fuse' in ab.inventory), '已消耗的保险丝不会被远端旧快照复活');
  ok('card-b2' in ab.inventory && 'valve-handle' in ab.inventory, '非消耗门禁卡与其它道具保留');
  eq(JSON.stringify(canon(ab.doors)), JSON.stringify(canon(ba.doors)), '门禁状态合并与顺序无关');
  eq(sortedKeys(ab.timeOps).join(','), 'move:depot,move:quarters,search:depot-belt,search:depot-parts,search:quarters-powerbox,wrong:door:b2-door:s0:1,wrong:door:b2-door:s1:1,wrong:door:b2-door:s1:2', '门禁相关计时操作合并');
  ok(G.doorStatus(ab, CD2, 'b2-door').open, '合并后 B2 门禁已解锁');
  const moveAb = G.moveTo(ab, CD2, 'abandoned');
  ok(moveAb.ok && ab.location === 'abandoned', '门禁解锁后可以进入废弃区');
  eq(ab.clock, 30, '首次进入废弃区加 3 分钟');

  const ab2 = OS.mergeState(ab, b, {}, CD2, G);
  eq(ab2.clock, 30, '重复合并幂等（时钟）');
  ok(!('fuse' in ab2.inventory), '重复合并仍保持保险丝已消耗');
  ok(!!ab2.doors['b2-door'].open, '重复合并保持门禁解锁');

  const p = collectDoorKit();
  const q = collectDoorKit();
  G.applyDoorItem(p, CD2, 'b2-door', 'fuse', { actor: 0 });
  G.applyDoorItem(q, CD2, 'b2-door', 'fuse', { actor: 1 });
  G.applyDoorItem(q, CD2, 'b2-door', 'card-b2', { actor: 1 });
  const pq = OS.mergeState(p, q, {}, CD2, G);
  eq(sortedKeys(pq.doors['b2-door'].steps).join(','), 'card,fuse', '部分步骤合并补齐');
  ok(!G.doorStatus(pq, CD2, 'b2-door').open, '未输入权限码前门禁仍锁定');
  ok(!G.hasItem(pq, 'fuse'), '部分步骤合并也清理已消耗保险丝');
  ok(G.hasItem(pq, 'card-b2'), '刷卡不消耗门禁卡');

  pq.location = 'control';
  const blocked = G.moveTo(pq, CD2, 'abandoned');
  ok(!blocked.ok && blocked.locked && blocked.doorId === 'b2-door', '门禁未解锁时引擎拒绝进入废弃区');
}

/* ============================================================ */
section('15. 零号避难所：供氧标记、超时一致性与角色话题');
{
  const base = makeState2(twoSeats());
  const seed = clone(base);
  seed.location = 'abandoned';
  seed.visitedLocations = ['control', 'abandoned'];
  seed.inventory['valve-handle'] = { by: 'expert', t: 0 };
  const a = clone(seed);
  const b = clone(seed);
  const va = G.searchHotspot(a, CD2, 'abandoned', 'abandoned-valve', { roles: ['expert'] });
  ok(va.ok && va.flagAdded && va.flag === 'oxygen-restored', '专家使用阀轮手柄关闭总阀并恢复供氧');
  ok(G.hasFlag(a, 'oxygen-restored'), '恢复供氧写入共享标记');
  eq(a.clock, 3, '关闭总阀搜查耗时 3 分钟');
  const rb = G.searchHotspot(b, CD2, 'abandoned', 'abandoned-cryo');
  ok(rb.ok && rb.evidence && rb.evidence.id === 'E09', '成员搜查休眠舱获得 E09');

  const ab = OS.mergeState(a, b, {}, CD2, G);
  const ba = OS.mergeState(b, a, {}, CD2, G);
  ok(G.hasFlag(ab, 'oxygen-restored') && G.hasFlag(ba, 'oxygen-restored'), '供氧恢复标记合并保留');
  ok(G.hasItem(ab, 'valve-handle'), '阀轮手柄不因关闭总阀被消耗');
  eq(ab.clock, 6, '总阀与休眠舱并发搜查耗时相加（3+3）');
  eq(sortedKeys(ab.evidences).join(','), 'E09,E11', '并发证物合并');
  eq(sortedKeys(ab.flags).join(','), 'oxygen-restored', '共享标记取并集');
  eq(sortedKeys(ba.flags).join(','), 'oxygen-restored', '标记合并与顺序无关');
  eq(JSON.stringify(canon(ab.inventory)), JSON.stringify(canon(ba.inventory)), '带标记合并道具记录与顺序无关');

  const f1 = clone(base);
  const f2 = clone(base);
  f1.flags['oxygen-restored'] = { by: 'seat0', t: 10 };
  f2.flags['oxygen-restored'] = { by: 'seat1', t: 7 };
  eq(OS.mergeState(f1, f2, {}, CD2, G).flags['oxygen-restored'].by, 'seat1', '更早写入的共享标记记录优先');
  eq(OS.mergeState(f2, f1, {}, CD2, G).flags['oxygen-restored'].by, 'seat1', '标记记录冲突与顺序无关');

  const c = clone(seed);
  const d = clone(seed);
  G.searchHotspot(c, CD2, 'abandoned', 'abandoned-valve', { roles: ['expert'] });
  G.searchHotspot(d, CD2, 'abandoned', 'abandoned-valve', { roles: ['expert'] });
  const cdm = OS.mergeState(c, d, {}, CD2, G);
  eq(cdm.clock, 3, '同一总阀并发搜查只计一次耗时');
  eq(sortedKeys(cdm.evidences).join(','), 'E11', '同一证物只保留一份');
  ok(G.hasFlag(cdm, 'oxygen-restored'), '并发关闭总阀仍保留恢复供氧标记');

  // 角色话题：需 E09 + 走访身份
  const noEv = clone(seed);
  const noEvRes = G.askQuestion(noEv, CD2, 'zhou-zero', { roles: OS.rolesForSeat(noEv, 1) });
  ok(!noEvRes.ok && Array.isArray(noEvRes.missing) && noEvRes.missing.indexOf('E09') >= 0, '未获得 E09 时无法询问零号计划话题');
  const wrongRole = G.askQuestion(clone(ab), CD2, 'zhou-zero', { roles: OS.rolesForSeat(ab, 0) });
  ok(!wrongRole.ok && wrongRole.error.indexOf(G.roleName(CD2, 'reporter')) >= 0, '非记录员身份无法询问专属话题');
  const asked = clone(ab);
  const reporterAsk = G.askQuestion(asked, CD2, 'zhou-zero', { roles: OS.rolesForSeat(asked, 1) });
  ok(reporterAsk.ok && reporterAsk.interrogation && reporterAsk.interrogation.id === 'zhou-zero', '走访身份在 E09 共享后可询问零号计划话题');
  eq(asked.clock, 8, '询问专属话题加 2 分钟');
  const mergedAsk = OS.mergeState(asked, ab, {}, CD2, G);
  eq(mergedAsk.interrogations['zhou-zero'], true, '共享问话记录合并保留');
  eq(mergedAsk.clock, 8, '问话计时合并后为 8 分钟');

  // 超时：由共享 timeOps 与 flags 本地推导，不写入结案结果
  const t1 = clone(base);
  const t2 = clone(base);
  t1.timeOps = { delayA: 80 };
  t1.clock = 80;
  t2.timeOps = { delayB: 50 };
  t2.clock = 50;
  const t12 = OS.mergeState(t1, t2, {}, CD2, G);
  const t21 = OS.mergeState(t2, t1, {}, CD2, G);
  eq(t12.clock, 130, '超时边界合并时钟为 130');
  eq(t21.clock, 130, '超时合并时钟与顺序无关');
  ok(G.isTimedOut(t12, CD2) && G.isTimedOut(t21, CD2), '达到 130 分钟且未恢复供氧时双端均判定超时');
  eq(t12.phase, 'investigate', '超时只影响本地判定，不写入结案态');
  eq(t12.result, null, '超时不会写入结果字段');
  eq(t21.result, null, '反向合并超时同样不写入结果字段');
  const tProp = OS.proposeMove(t12, CD2, { seat: 0, name: '甲', at: 500 }, 'quarters', G);
  ok(!tProp.ok && tProp.timeout, '超时状态下拒绝发起换场提议');
  eq(OS.activeProposal(t12), null, '超时拒绝提议后不产生待确认提议');
  eq(t12.location, 'control', '超时拒绝提议后地点不变');

  const t1r = clone(t1);
  t1r.flags['oxygen-restored'] = { by: 'expert', t: 0 };
  const t12r = OS.mergeState(t1r, t2, {}, CD2, G);
  const t21r = OS.mergeState(t2, t1r, {}, CD2, G);
  ok(!G.isTimedOut(t12r, CD2) && !G.isTimedOut(t21r, CD2), '存在恢复供氧标记时即使达到 130 分钟也不判失败');
  eq(t12r.clock, 130, '恢复供氧后时钟仍为 130');
  const okProp = OS.proposeMove(t12r, CD2, { seat: 0, name: '甲', at: 600 }, 'quarters', G);
  ok(okProp.ok && !okProp.committed, '恢复供氧后可以正常发起换场提议');
  const okConf = OS.confirmMove(t12r, CD2, { seat: 1, name: '乙', at: 700 }, G);
  ok(okConf.ok && okConf.committed && t12r.location === 'quarters', '全员确认后进入生活舱');
  eq(t12r.clock, 133, '恢复供氧后首次进入生活舱加 3 分钟');
}

/* ============================================================ */
section('16. 零号避难所：门禁拦截提议与漂移检测');
{
  const base = makeState2(twoSeats());
  const st = clone(base);
  const locked = OS.proposeMove(st, CD2, { seat: 0, name: '甲', at: 1000 }, 'abandoned', G);
  ok(!locked.ok && locked.locked && locked.doorId === 'b2-door', 'B2 门未解锁时拒绝换场提议');
  ok(locked.message.indexOf('B2') >= 0, '门禁拦截提示包含 B2 门信息');
  eq(OS.activeProposal(st), null, '门禁拦截不产生待确认提议');
  eq(st.location, 'control', '门禁拦截后仍留在控制室');
  eq(st.online.feed.length, 0, '门禁拦截不写入共享动态');
  ok(!st.timeOps['move:abandoned'], '门禁拦截不计时');

  const st2 = clone(base);
  st2.inventory.fuse = { by: 'any', t: 0 };
  st2.inventory['card-b2'] = { by: 'any', t: 0 };
  const locked2 = OS.proposeMove(st2, CD2, { seat: 0, name: '甲', at: 1000 }, 'abandoned', G);
  ok(!locked2.ok && locked2.locked, '仅持有道具但门未解锁仍拒绝提议');

  const openSt = clone(base);
  openSt.inventory.fuse = { by: 'any', t: 0 };
  openSt.inventory['card-b2'] = { by: 'any', t: 0 };
  G.applyDoorItem(openSt, CD2, 'b2-door', 'fuse', { actor: 0 });
  G.applyDoorItem(openSt, CD2, 'b2-door', 'card-b2', { actor: 0 });
  G.solveDoorCode(openSt, CD2, 'b2-door', '0400', { actor: 0 });
  const openProp = OS.proposeMove(openSt, CD2, { seat: 0, name: '甲', at: 1000 }, 'abandoned', G);
  ok(openProp.ok && !openProp.committed, '门禁解锁后允许发起前往废弃区提议');
  const openConf = OS.confirmMove(openSt, CD2, { seat: 1, name: '乙', at: 1100 }, G);
  ok(openConf.ok && openConf.committed && openSt.location === 'abandoned', '全员确认后进入废弃区');
  eq(openSt.timeOps['move:abandoned'], 3, '门禁解锁换场计入首次移动耗时');

  const h = clone(base);
  const r = clone(base);
  eq(OS.checkHostDrift(h, r, CD2, G), false, '相同共享状态不触发房主补推');
  const hItem = clone(base);
  G.searchHotspot(hItem, CD2, 'control', 'control-toolbox');
  eq(OS.checkHostDrift(hItem, r, CD2, G), true, '房主本地新增道具触发漂移补推');
  eq(OS.checkHostDrift(r, hItem, CD2, G), false, '房主仅缺少远端已有道具时吸收远端即可，不补推');
  const hFlag = clone(base);
  hFlag.flags['oxygen-restored'] = { by: 'expert', t: 4 };
  eq(OS.checkHostDrift(hFlag, r, CD2, G), true, '房主本地新增共享标记触发漂移补推');
  const hDoor = clone(base);
  hDoor.doors['b2-door'] = { steps: { fuse: { by: '0', t: 0 } }, failures: 1 };
  eq(OS.checkHostDrift(hDoor, r, CD2, G), true, '房主本地门禁步骤触发漂移补推');
  const hTime = clone(base);
  hTime.timeOps = { delay: 5 };
  eq(OS.checkHostDrift(hTime, r, CD2, G), true, '房主本地新增计时触发漂移补推');

  const merged = OS.mergeState(hItem, r, {}, CD2, G);
  eq(OS.checkOwnMismatch(merged, r, 1, CD2, G), true, '成员本地合并结果领先远端时触发补推');
  const synced = clone(merged);
  eq(OS.checkOwnMismatch(merged, synced, 1, CD2, G), false, '成员共享状态一致时不补推');
  eq(OS.checkOwnMismatch(merged, r, null, CD2, G), false, '缺少座位信息时成员漂移检测返回 false');

  const c1 = clone(base);
  const c2 = clone(base);
  c1.camera = { yaw: 120, pitch: 5 };
  c1.panoNode = 'center';
  c1.localOnly = 'x';
  c2.camera = { yaw: -40, pitch: 0 };
  c2.panoNode = 'entry';
  c2.localOnly = 'y';
  const cm = OS.mergeState(c1, c2, {}, CD2, G);
  const cm2 = OS.mergeState(c2, c1, {}, CD2, G);
  ok(!('camera' in cm) && !('panoNode' in cm) && !('localOnly' in cm), '相机/全景等本地字段不进入合并共享状态');
  ok(!('camera' in cm2) && !('panoNode' in cm2), '反向合并也不携带本机视角字段');
  eq(OS.checkHostDrift(c1, c2, CD2, G), false, '仅本机视角字段不同不触发漂移补推');
  eq(OS.checkHostDrift(c2, c1, CD2, G), false, '反向仅本机视角字段不同也不触发漂移补推');
}

/* ---------- 19. 绣春刀：联机走门、顺序解锁与动态线索 ---------- */
section('19. 绣春刀：联机走门、顺序解锁与动态线索');
{
  const st = OS.createOnlineState(CD3, G, twoSeats(), function () { return 0; });
  eq(G.visibleLetters(st, CD3).map(function (l) { return l.id; }).join(','), 'letter-order', '联机开局共享第一封密信');
  const gateVis = G.visibleHotspots(st, CD3, G.getLocation(CD3, 'gate')).map(function (h) { return h.id; });
  ok(gateVis.length === 5 && gateVis.indexOf('gate-west-wall') >= 0 && gateVis.indexOf('gate-well-bundle') < 0 && gateVis.indexOf('gate-drain-grate') < 0, '联机状态动态过滤隐藏热点');
  const blocked = OS.proposeMove(st, CD3, { seat: 0, name: '甲', at: 1000 }, 'hall', G);
  ok(!blocked.ok && blocked.locked && blocked.door && blocked.door.id === 'hall-door', '未开正门前不能提议前往万剑厅');
  ok(!blocked.roomLock, '门禁锁优先于顺序锁提示');
  ['gate-east-lantern', 'gate-south-well', 'gate-west-rack', 'gate-north-screen'].forEach(function (hid) {
    const h = G.getHotspot(CD3, 'gate', hid).hotspot;
    const r = G.searchHotspot(st, CD3, 'gate', hid, h.role ? { roles: [h.role] } : undefined);
    ok(r.ok, '联机搜查 ' + hid);
  });
  ok(G.solveDoorCode(st, CD3, 'hall-door', '7395', { actor: 0 }).ok, '联机解开前院正门');
  const p = OS.proposeMove(st, CD3, { seat: 0, name: '甲', at: 2000 }, 'hall', G);
  ok(p.ok && !p.committed, '打开正门后发起前往仍需队友确认');
  const c = OS.confirmMove(st, CD3, { seat: 1, name: '乙', at: 2100 }, G);
  ok(c.ok && c.committed && st.location === 'hall', '全员确认后进入万剑厅');
  ok(G.visibleLetters(st, CD3).some(function (l) { return l.id === 'letter-gate'; }), '共享状态推进后密信可见性自动更新');
  eq(G.visibleLetters(st, CD3).length, 2, '联机不需要新增共享字段即可派生密信');

  const back = OS.proposeMove(st, CD3, { seat: 1, name: '乙', at: 2200 }, 'gate', G);
  ok(back.ok, '已访问的前院可自由回访');
  ok(OS.confirmMove(st, CD3, { seat: 0, name: '甲', at: 2300 }, G).committed && st.location === 'gate', '联机回访前院生效');

  const merged = OS.mergeState(st, st, {}, CD3, G);
  ok(!!merged.doors['hall-door'].open && merged.doors['hall-door'].open.by === '0', '合并保留门禁开启状态');
  ok(merged.flags && typeof merged.flags === 'object', '合并保留 flags 字段');
  eq(merged.caseId, CD3.id, '合并后联机状态保留绣春刀案件 id');
}

console.log('\n' + '='.repeat(48));
if (failed) {
  console.log('联机状态测试失败：' + passed + ' 项通过，' + failed + ' 项失败');
  failures.forEach(function (f) { console.log('  - ' + f); });
  process.exit(1);
} else {
  console.log('联机状态测试通过：' + passed + ' 项断言，0 失败。');
}
