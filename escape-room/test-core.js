#!/usr/bin/env node
'use strict';

/**
 * test-core.js — 密室逃脱·纸新娘 核心逻辑单测（纯 Node，不依赖 DOM）
 * 覆盖：章节静态校验、状态机 reducer、条件 DSL、提示/计分、谜题答案一致性、存档字段。
 */

const path = require('path');
const assert = require('assert');

const chapter = require(path.join(__dirname, 'chapter-001-paper-bride.js'));
const ESState = require(path.join(__dirname, 'state.js'));
const { checkChapter, checkLights } = require(path.join(__dirname, 'check-chapter.js'));

let passed = 0;
let failed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  ✓ ' + name);
  } catch (err) {
    failed++;
    failures.push({ name: name, err: err });
    console.log('  ✗ ' + name + ' — ' + (err && err.message ? err.message : err));
  }
}

function section(title) { console.log('\n== ' + title + ' =='); }

function fresh() {
  const s = ESState.newState(chapter, { startedAt: 1700000000000 });
  s.flags['visited_' + chapter.startRoom] = true;
  return s;
}
function r1DoorOpen() {
  const s = fresh();
  s.flags.r1_door_open = true;
  return s;
}
function apply(s, action) {
  return ESState.reduce(s, action, chapter);
}
function must(s, action) {
  const r = apply(s, action);
  assert.strictEqual(r.ok, true, '期望成功：' + JSON.stringify(action) + ' -> ' + JSON.stringify(r.events));
  return r.state;
}
function flags(r) {
  return r.events.map(function (e) { return e.type; });
}

/* ---------------------------------------------------------------- */
section('1. 章节静态校验与可解性推演');

let checkResult = null;
test('checkChapter 全部通过（无错误）', function () {
  checkResult = checkChapter(chapter, ESState);
  assert.strictEqual(checkResult.ok, true, (checkResult.errors || []).join('\n  '));
});
test('灯谜 p4_2 最短解为 [1, 4]', function () {
  assert.ok(checkResult);
  const l = checkResult.lightsSolutions.find(function (x) { return x.id === 'p4_2'; });
  assert.ok(l, '缺少 p4_2 灯谜解');
  assert.deepStrictEqual(l.presses, [1, 4]);
});
test('全章节推演到达结局并产出评分', function () {
  assert.ok(checkResult);
  const st = checkResult.finalState;
  assert.ok(st);
  assert.strictEqual(st.phase, 'ended');
  assert.ok(st.result && st.result.grade, '缺少 result.grade');
  assert.ok(checkResult.steps.length >= 15, '步骤数异常：' + checkResult.steps.length);
});
test('每个谜题均有标题/说明/3 条以上提示', function () {
  Object.keys(chapter.puzzles).forEach(function (pid) {
    const p = chapter.puzzles[pid];
    assert.ok(p.title || p.name, pid + ' 缺标题');
    assert.ok(Array.isArray(p.hints) && p.hints.length >= 3, pid + ' 提示不足 3 条');
  });
});
test('房间：r1-r5 + solo 场景 r3_passage 均存在且有出口定义', function () {
  ['r1', 'r2', 'r3', 'r3_passage', 'r4', 'r5'].forEach(function (rid) {
    assert.ok(chapter.rooms[rid], '缺少房间 ' + rid);
  });
  ['r1', 'r2', 'r3', 'r4'].forEach(function (rid) {
    assert.ok(chapter.rooms[rid].exit && chapter.rooms[rid].exit.to, rid + ' 缺出口');
  });
  assert.strictEqual(chapter.rooms.r5.exit, null);
});

/* ---------------------------------------------------------------- */
section('2. 状态机基础：newState / 拾取 / 不可变');

test('newState 初始只持有喜帖，房间为 r1，phase=playing', function () {
  const s = ESState.newState(chapter, { startedAt: 1700000000000 });
  assert.strictEqual(s.chapterId, 'paper-bride');
  assert.strictEqual(s.room, 'r1');
  assert.strictEqual(s.phase, 'playing');
  assert.deepStrictEqual(s.inventory, ['xitie']);
  assert.strictEqual(s.stats.startedAt, 1700000000000);
});
test('拾取洋火：获得道具、taken 标记、不可重复拾取', function () {
  let s = fresh();
  const r = apply(s, { type: 'interact', id: 'o_r1_matches' });
  assert.strictEqual(r.ok, true);
  assert.ok(r.state.inventory.includes('yanghuo'));
  assert.strictEqual(r.state.taken.o_r1_matches, true);
  assert.ok(flags(r).includes('pickup'));
  assert.ok(flags(r).includes('gain'));
  const again = apply(r.state, { type: 'interact', id: 'o_r1_matches' });
  assert.strictEqual(again.ok, false);
});
test('reduce 不修改入参 state', function () {
  const s = fresh();
  const snap = JSON.stringify(s);
  apply(s, { type: 'interact', id: 'o_r1_matches' });
  assert.strictEqual(JSON.stringify(s), snap);
});
test('查看线索返回 clue 事件，不改变物品与 taken', function () {
  const s = fresh();
  const r = apply(s, { type: 'interact', id: 'o_r1_painting' });
  assert.strictEqual(r.ok, true);
  const ev = r.events.find(function (e) { return e.type === 'clue'; });
  assert.ok(ev && ev.text && ev.text.length > 0, '线索文本为空');
  assert.deepStrictEqual(r.state.inventory, s.inventory);
});

/* ---------------------------------------------------------------- */
section('3. R1：道具配方 / 条件机关 / 数字锁 / 出口');

test('未点烛前礼箱被锁（clue 提示而非 openPuzzle）', function () {
  const s = fresh();
  const r = apply(s, { type: 'interact', id: 'o_r1_box' });
  assert.strictEqual(r.ok, true);
  assert.ok(!flags(r).includes('openPuzzle'), '未点烛不应打开数字锁');
  assert.ok(flags(r).includes('clue'));
});
test('用洋火点红烛：解 p1_1，旗标 r1_candle_lit，触发过场', function () {
  let s = fresh();
  s = must(s, { type: 'interact', id: 'o_r1_matches' });
  const r = apply(s, { type: 'useItem', item: 'yanghuo', target: 'o_r1_candle' });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.state.solved.p1_1, true);
  assert.strictEqual(r.state.flags.r1_candle_lit, true);
  assert.ok(flags(r).includes('solved'));
  assert.ok(flags(r).includes('cutscene'));
});
test('对错误目标使用道具失败', function () {
  let s = fresh();
  s = must(s, { type: 'interact', id: 'o_r1_matches' });
  const r = apply(s, { type: 'useItem', item: 'yanghuo', target: 'o_r1_painting' });
  assert.strictEqual(r.ok, false);
});
test('使用未持有的道具失败', function () {
  const s = fresh();
  const r = apply(s, { type: 'useItem', item: 'tongyaoshi', target: 'o_r1_door' });
  assert.strictEqual(r.ok, false);
});
test('点烛后礼箱打开数字锁，解答后得铜钥匙与婚书残页·上', function () {
  let s = fresh();
  s.flags.r1_candle_lit = true;
  const open = apply(s, { type: 'interact', id: 'o_r1_box' });
  assert.strictEqual(open.ok, true);
  const ev = open.events.find(function (e) { return e.type === 'openPuzzle'; });
  assert.strictEqual(ev && ev.puzzleId, 'p1_2');
  s = must(open.state, { type: 'solvePuzzle', puzzle: 'p1_2' });
  assert.strictEqual(s.solved.p1_2, true);
  assert.ok(s.inventory.includes('tongyaoshi'));
  assert.ok(s.inventory.includes('hunyue_shang'));
  assert.strictEqual(s.flags.r1_box_open, true);
});
test('铜钥匙开东厢门：消耗钥匙并置 r1_door_open', function () {
  let s = fresh();
  s.inventory.push('tongyaoshi');
  s = must(s, { type: 'useItem', item: 'tongyaoshi', target: 'o_r1_door' });
  assert.strictEqual(s.flags.r1_door_open, true);
  assert.ok(!s.inventory.includes('tongyaoshi'));
});
test('出口锁定校验与进入 r2', function () {
  let s = fresh();
  const locked = apply(s, { type: 'enterRoom', room: 'r2', viaExit: true });
  assert.strictEqual(locked.ok, false);
  s.flags.r1_door_open = true;
  const r = apply(s, { type: 'enterRoom', room: 'r2', viaExit: true });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.state.room, 'r2');
  assert.strictEqual(r.state.flags.visited_r2, true);
});
test('不允许跳过出口直接去非相邻房间', function () {
  const s = fresh();
  const r = apply(s, { type: 'enterRoom', room: 'r3', viaExit: true });
  assert.strictEqual(r.ok, false);
});

/* ---------------------------------------------------------------- */
section('4. R2 / R3 / R4 代表机关推演');

test('R2 四季绣屏：顺序解 p2_1 得银剪刀', function () {
  let s = fresh();
  s.room = 'r2';
  s = must(s, { type: 'solvePuzzle', puzzle: 'p2_1' });
  assert.ok(s.inventory.includes('yinjiandao'));
  assert.strictEqual(s.solved.p2_1, true);
});
test('R2 妆奁 p2_2 得银簪 / 婚书残页·下 / 绝书', function () {
  let s = fresh();
  s.room = 'r2';
  s = must(s, { type: 'solvePuzzle', puzzle: 'p2_2' });
  ['yinzai', 'hunyue_xia', 'jueshu'].forEach(function (it) { assert.ok(s.inventory.includes(it), '缺少 ' + it); });
});
test('R2 银剪刀剪红线：解 p2_3，得绣鞋，r2_door_open', function () {
  let s = fresh();
  s.room = 'r2';
  s.inventory.push('yinjiandao');
  const r = apply(s, { type: 'useItem', item: 'yinjiandao', target: 'o_r2_chest' });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.state.solved.p2_3, true);
  assert.strictEqual(r.state.flags.r2_door_open, true);
  assert.ok(r.state.inventory.includes('xiuxie'));
});
test('R3 纸扎工序 p3_1 得朱砂与手记一', function () {
  let s = fresh();
  s.room = 'r3';
  s = must(s, { type: 'solvePuzzle', puzzle: 'p3_1' });
  assert.ok(s.inventory.includes('zhusha'));
  assert.ok(s.inventory.includes('shouji1'));
});
test('R3 朱砂点把门纸人：r3_guard_moved，单人通道解锁', function () {
  let s = fresh();
  s.room = 'r3';
  s.inventory.push('zhusha');
  // 纸人未移开前单人通道对象不可见/不可进
  const passageObj = ESState.findObject(chapter, 'r3', 'o_r3_passage');
  assert.ok(passageObj, '缺少 o_r3_passage 对象');
  assert.strictEqual(ESState.objectVisible(passageObj, s), false, '未移开纸人前夹道入口应隐藏');
  // 朱砂点纸人
  const moved = apply(s, { type: 'useItem', item: 'zhusha', target: 'o_r3_guard' });
  assert.strictEqual(moved.ok, true);
  assert.strictEqual(moved.state.flags.r3_guard_moved, true);
  assert.strictEqual(ESState.objectVisible(passageObj, moved.state), true, '移开纸人后夹道入口应可见');
  // 进入单人通道
  const enter = apply(moved.state, { type: 'interact', id: 'o_r3_passage' });
  assert.strictEqual(enter.ok, true);
  assert.deepStrictEqual(enter.state.solo, { scene: 'r3_passage', by: 'local' });
  assert.strictEqual(ESState.viewerScene(enter.state, 'local'), 'r3_passage');
  assert.strictEqual(ESState.viewerScene(enter.state, 'other'), 'r3');
});
test('单人通道同时只能进一人，离开后可再进', function () {
  let s = fresh();
  s.room = 'r3';
  s.flags.r3_guard_moved = true;
  s = must(s, { type: 'enterSolo', scene: 'r3_passage', actor: 'p1' });
  const again = apply(s, { type: 'enterSolo', scene: 'r3_passage', actor: 'p2' });
  assert.strictEqual(again.ok, false);
  const otherLeave = apply(s, { type: 'leaveSolo', actor: 'p2' });
  assert.strictEqual(otherLeave.ok, false, '非进入者不能离开');
  const leave = apply(s, { type: 'leaveSolo', actor: 'p1' });
  assert.strictEqual(leave.ok, true);
  assert.strictEqual(leave.state.solo, null);
});
test('单人夹道内用银簪撬匣：解 p3_3，得长命锁与手记二，返回 r3', function () {
  let s = fresh();
  s.room = 'r3';
  s.flags.r3_guard_moved = true;
  s.inventory.push('yinzai');
  s = must(s, { type: 'enterSolo', scene: 'r3_passage', actor: 'local' });
  const r = apply(s, { type: 'useItem', item: 'yinzai', target: 'o_r3p_box' });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.state.flags.r3_passage_done, true);
  assert.ok(r.state.inventory.includes('changmingsuo'));
  assert.ok(r.state.inventory.includes('shouji2'));
  const back = apply(r.state, { type: 'leaveSolo', actor: 'local' });
  assert.strictEqual(back.ok, true);
  assert.strictEqual(ESState.viewerScene(back.state, 'local'), 'r3');
});
test('R3 出口需 r3_passage_done', function () {
  let s = fresh();
  s.room = 'r3';
  assert.strictEqual(apply(s, { type: 'enterRoom', room: 'r4', viaExit: true }).ok, false);
  s.flags.r3_passage_done = true;
  assert.strictEqual(apply(s, { type: 'enterRoom', room: 'r4', viaExit: true }).ok, true);
});
test('R4 牌位归位 p4_1 得火折子', function () {
  let s = fresh();
  s.room = 'r4';
  s = must(s, { type: 'solvePuzzle', puzzle: 'p4_1' });
  assert.ok(s.inventory.includes('huozhezi'));
});
test('R4 七盏灯 p4_2 得婚书（主）与定时符', function () {
  let s = fresh();
  s.room = 'r4';
  s = must(s, { type: 'solvePuzzle', puzzle: 'p4_2' });
  assert.ok(s.inventory.includes('hunyue'));
  assert.ok(s.inventory.includes('timingfu'));
  assert.strictEqual(s.flags.r4_lamps_done, true);
});
test('R4 出口需解开 p4_2', function () {
  let s = fresh();
  s.room = 'r4';
  assert.strictEqual(apply(s, { type: 'enterRoom', room: 'r5', viaExit: true }).ok, false);
  s.solved.p4_2 = true;
  assert.strictEqual(apply(s, { type: 'enterRoom', room: 'r5', viaExit: true }).ok, true);
});

/* ---------------------------------------------------------------- */
section('4b. 返回上一间（back 出口）');

test('R2 可返回 R1，再凭 r1_door_open 回到 R2', function () {
  let s = r1DoorOpen();
  s = must(s, { type: 'enterRoom', room: 'r2', viaExit: true });
  const back = apply(s, { type: 'enterRoom', room: 'r1', viaExit: true });
  assert.strictEqual(back.ok, true);
  assert.strictEqual(back.state.room, 'r1');
  const fwd = apply(back.state, { type: 'enterRoom', room: 'r2', viaExit: true });
  assert.strictEqual(fwd.ok, true);
  assert.strictEqual(fwd.state.room, 'r2');
});
test('R5 可返回 R4 补拿火折子，再回 R5', function () {
  let s = fresh();
  s.room = 'r5';
  s.solved.p4_2 = true;
  const back = must(s, { type: 'enterRoom', room: 'r4', viaExit: true });
  assert.strictEqual(back.room, 'r4');
  assert.ok(!back.inventory.includes('huozhezi'));
  const solved = must(back, { type: 'solvePuzzle', puzzle: 'p4_1' });
  assert.ok(solved.inventory.includes('huozhezi'));
  const fwd = must(solved, { type: 'enterRoom', room: 'r5', viaExit: true });
  assert.strictEqual(fwd.room, 'r5');
});
test('不能借返回出口跳到别的房间', function () {
  let s = fresh();
  s.room = 'r5';
  assert.strictEqual(apply(s, { type: 'enterRoom', room: 'r3', viaExit: true }).ok, false);
  assert.strictEqual(apply(s, { type: 'enterRoom', room: 'r4', viaExit: false }).ok, true);
  s.room = 'r3';
  assert.strictEqual(apply(s, { type: 'enterRoom', room: 'r1', viaExit: true }).ok, false);
  assert.strictEqual(apply(s, { type: 'enterRoom', room: 'r2', viaExit: true }).ok, true);
});
test('夹道占用（solo）时不能走返回出口换房', function () {
  let s = fresh();
  s.room = 'r3';
  s.solo = { scene: 'r3_passage', by: 'local' };
  const r = apply(s, { type: 'enterRoom', room: 'r2', viaExit: true });
  assert.strictEqual(r.ok, false);
});

/* ---------------------------------------------------------------- */
section('5. R5 终局链：四角纸替 → 涂名 → 焚书');

function stateAtR5() {
  let s = fresh();
  s.room = 'r5';
  s.flags.r4_lamps_done = true;
  ['zhusha', 'huozhezi', 'hunyue'].forEach(function (it) { s.inventory.push(it); });
  return s;
}
test('R5 四角纸替 p5_1：r5_corners_done，婚书显露', function () {
  let s = stateAtR5();
  const r = apply(s, { type: 'solvePuzzle', puzzle: 'p5_1' });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.state.flags.r5_corners_done, true);
  const wb = ESState.findObject(chapter, 'r5', 'o_r5_weddingbook');
  assert.ok(wb && wb.visibleIf, '婚书应有 visibleIf');
  assert.strictEqual(ESState.objectVisible(wb, s), false, '四角未归位时婚书应隐藏');
  assert.strictEqual(ESState.objectVisible(wb, r.state), true, '四角归位后婚书应可见');
});
test('R5 朱砂涂名需先完成四角；完成后 r5_name_erased', function () {
  let s = stateAtR5();
  const early = apply(s, { type: 'useItem', item: 'zhusha', target: 'o_r5_weddingbook' });
  assert.strictEqual(early.ok, false, '四角未归位不应允许涂名');
  s.flags.r5_corners_done = true;
  const r = apply(s, { type: 'useItem', item: 'zhusha', target: 'o_r5_weddingbook' });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.state.flags.r5_name_erased, true);
  assert.strictEqual(r.state.solved.p5_2, true);
});
test('R5 火折子焚书：需涂名 + 持有婚书，结束游戏并给出评分', function () {
  let s = stateAtR5();
  s.flags.r5_corners_done = true;
  const early = apply(s, { type: 'useItem', item: 'huozhezi', target: 'o_r5_brazier' });
  assert.strictEqual(early.ok, false, '未涂名不应可焚书');
  s.flags.r5_name_erased = true;
  const r = apply(s, { type: 'useItem', item: 'huozhezi', target: 'o_r5_brazier' });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.state.solved.p5_3, true);
  assert.strictEqual(r.state.flags.r5_burned, true);
  assert.strictEqual(r.state.phase, 'ended');
  assert.ok(flags(r).includes('ending'));
  const endEv = r.events.find(function (e) { return e.type === 'ending'; });
  assert.ok(endEv && endEv.result && typeof endEv.result.score === 'number');
  assert.ok(['S', 'A', 'B', 'C'].includes(endEv.result.grade));
});
test('结局后不可再交互', function () {
  let s = stateAtR5();
  s.flags.r5_corners_done = true;
  s.flags.r5_name_erased = true;
  s = must(s, { type: 'useItem', item: 'huozhezi', target: 'o_r5_brazier' });
  // reducer 本身不强制拦截已结束状态的操作，但 UI/App 会拦截；这里验证重复触发不会改写 endedAt
  const endedAt = s.stats.endedAt;
  const r = apply(s, { type: 'interact', id: 'o_r5_bride' });
  assert.ok(r.ok === false || r.state.phase === 'ended');
  assert.strictEqual(r.ok ? r.state.stats.endedAt : endedAt, endedAt);
});

/* ---------------------------------------------------------------- */
section('6. 条件 DSL / 线索文本 / 提示与计分');

test('cond：flag / notFlag / solved / notSolved / has / notHas / taken / all / any', function () {
  const s = fresh();
  s.flags.a = true;
  s.solved.p1_1 = true;
  s.taken.o_r1_matches = true;
  assert.strictEqual(ESState.cond('a', s), true);
  assert.strictEqual(ESState.cond('b', s), false);
  assert.strictEqual(ESState.cond({ flag: 'a' }, s), true);
  assert.strictEqual(ESState.cond({ notFlag: 'a' }, s), false);
  assert.strictEqual(ESState.cond({ solved: 'p1_1' }, s), true);
  assert.strictEqual(ESState.cond({ notSolved: 'p1_1' }, s), false);
  assert.strictEqual(ESState.cond({ has: 'xitie' }, s), true);
  assert.strictEqual(ESState.cond({ notHas: 'yanghuo' }, s), true);
  assert.strictEqual(ESState.cond({ taken: 'o_r1_matches' }, s), true);
  assert.strictEqual(ESState.cond({ all: [{ flag: 'a' }, { has: 'xitie' }] }, s), true);
  assert.strictEqual(ESState.cond({ all: [{ flag: 'a' }, { flag: 'b' }] }, s), false);
  assert.strictEqual(ESState.cond({ any: [{ flag: 'b' }, { solved: 'p1_1' }] }, s), true);
  assert.strictEqual(ESState.cond({ any: [{ flag: 'b' }, { solved: 'p1_2' }] }, s), false);
  assert.strictEqual(ESState.cond(null, s), true);
});
test('objectVisible：道具拿走后隐藏；visibleIf 生效', function () {
  const s = fresh();
  const obj = { id: 'o_test', kind: 'item' };
  assert.strictEqual(ESState.objectVisible(obj, s), true);
  s.taken.o_test = true;
  assert.strictEqual(ESState.objectVisible(obj, s), false);
  assert.strictEqual(ESState.objectVisible({ id: 'x', visibleIf: { flag: 'nope' } }, s), false);
});
test('clueText：按条件返回不同文本', function () {
  const obj = { texts: [{ if: { flag: 'f' }, text: 'B' }, { text: 'A' }] };
  const s = fresh();
  assert.strictEqual(ESState.clueText(obj, s), 'A');
  s.flags.f = true;
  assert.strictEqual(ESState.clueText(obj, s), 'B');
});
test('puzzleReachable：只认已到达房间且当前可见的机关，未到达的不能请求提示', function () {
  let s = fresh();
  assert.strictEqual(ESState.puzzleReachable(chapter, s, 'p1_1'), true, '起始房间机关应可提示');
  assert.strictEqual(ESState.puzzleReachable(chapter, s, 'p1_2'), true, '起始房间可见机关应可提示');
  assert.strictEqual(ESState.puzzleReachable(chapter, s, 'p2_1'), false, '未到达房间机关不应可提示');
  assert.strictEqual(ESState.puzzleReachable(chapter, s, 'p5_2'), false, '未到达且隐藏机关不应可提示');
  const r = apply(s, { type: 'hint', puzzle: 'p2_1' });
  assert.strictEqual(r.ok, false, '未到达机关请求提示应被拒绝');
  assert.strictEqual(ESState.hintLevel(s, 'p2_1'), 0);
  s.flags['visited_r2'] = true;
  s.room = 'r2';
  assert.strictEqual(ESState.puzzleReachable(chapter, s, 'p2_1'), true, '已到达房间机关应可提示');
  const r2 = apply(s, { type: 'hint', puzzle: 'p2_1' });
  assert.strictEqual(r2.ok, true);
  assert.strictEqual(ESState.hintLevel(r2.state, 'p2_1'), 1);
  s = fresh();
  s.flags['visited_r5'] = true;
  s.room = 'r5';
  assert.strictEqual(ESState.puzzleReachable(chapter, s, 'p5_2'), false, '隐藏机关条件未满足时不应可提示');
  s.flags.r5_corners_done = true;
  assert.strictEqual(ESState.puzzleReachable(chapter, s, 'p5_2'), true, '隐藏机关出现后应可提示');
});
test('puzzleReachable：夹道内只有进入者能看夹道机关提示', function () {
  const s = fresh();
  s.flags['visited_r3'] = true;
  s.room = 'r3';
  s.solo = { scene: 'r3_passage', by: 's1' };
  assert.strictEqual(ESState.puzzleReachable(chapter, s, 'p3_3', 's1'), true, '夹道内进入者可提示');
  assert.strictEqual(ESState.puzzleReachable(chapter, s, 'p3_3', 's2'), false, '夹道外玩家不可提示');
});
test('提示：逐级升级，每级扣分 30/60/100，全部用完后不再增加', function () {
  let s = fresh();
  assert.strictEqual(ESState.hintCost(s, chapter), 0);
  s = must(s, { type: 'hint', puzzle: 'p1_1' });
  assert.strictEqual(ESState.hintLevel(s, 'p1_1'), 1);
  assert.strictEqual(ESState.hintCost(s, chapter), 30);
  s = must(s, { type: 'hint', puzzle: 'p1_1' });
  assert.strictEqual(ESState.hintLevel(s, 'p1_1'), 2);
  assert.strictEqual(ESState.hintCost(s, chapter), 90);
  s = must(s, { type: 'hint', puzzle: 'p1_1' });
  assert.strictEqual(ESState.hintLevel(s, 'p1_1'), 3);
  assert.strictEqual(ESState.hintCost(s, chapter), 190);
  const r = apply(s, { type: 'hint', puzzle: 'p1_1' });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(ESState.hintLevel(r.state, 'p1_1'), 3, '超出条数不应继续升级');
  assert.ok(flags(r).includes('toast'));
  const ev = r.events.find(function (e) { return e.type === 'hint'; });
  assert.ok(!ev, '用尽后不应再发 hint 事件');
});
test('hint 事件包含对应等级的提示文本', function () {
  const p = chapter.puzzles.p1_1;
  let s = fresh();
  for (let i = 0; i < 3; i++) {
    const r = apply(s, { type: 'hint', puzzle: p.id });
    const ev = r.events.find(function (e) { return e.type === 'hint'; });
    assert.ok(ev && ev.text === p.hints[i], '第 ' + (i + 1) + ' 级提示不匹配');
    s = r.state;
  }
});
test('puzzleFail 累计 wrongCodes 并发出 wrong 事件', function () {
  let s = fresh();
  const r = apply(s, { type: 'puzzleFail', puzzle: 'p1_2' });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.state.stats.wrongCodes, 1);
  assert.ok(flags(r).includes('wrong'));
  const r2 = apply(r.state, { type: 'puzzleFail', puzzle: 'p1_2' });
  assert.strictEqual(r2.state.stats.wrongCodes, 2);
});
test('计分：基础 1000，每满 1 分钟 -5，提示/错误另扣，含评级边界', function () {
  const s = fresh();
  s.stats.startedAt = 1700000000000;
  // 0 分钟
  let res = ESState.computeScore(s, chapter, 1700000000000 + 59000);
  assert.strictEqual(res.score, 1000);
  assert.strictEqual(res.grade, 'S');
  assert.strictEqual(res.timePenalty, 0);
  // 3 分 30 秒 → 3 分钟 → -15
  res = ESState.computeScore(s, chapter, 1700000000000 + 210000);
  assert.strictEqual(res.timePenalty, 15);
  assert.strictEqual(res.score, 985);
  // 错误一次 -10
  s.stats.wrongCodes = 1;
  res = ESState.computeScore(s, chapter, 1700000000000 + 210000);
  assert.strictEqual(res.wrongPenalty, 10);
  assert.strictEqual(res.score, 975);
  // 提示 1 级 + 2 级 = 30 + 60 = 90
  s.stats.hints = { p1_1: 2 };
  res = ESState.computeScore(s, chapter, 1700000000000 + 210000);
  assert.strictEqual(res.hintsPenalty, 90);
  assert.strictEqual(res.score, 1000 - 15 - 10 - 90);
  assert.strictEqual(res.hintsUsed, 2);
  // 评级边界
  assert.strictEqual(ESState.computeScore({ stats: { startedAt: 1000, wrongCodes: 0, hints: {} } }, chapter, 1000).grade, 'S');
  const mk = function (startAt, endAt, wrong) {
    return ESState.computeScore({ stats: { startedAt: startAt, endedAt: endAt, wrongCodes: wrong || 0, hints: {} } }, chapter, endAt);
  };
  // 1000 - 750 = 250 → 需要 50 分钟 -250 或错误 25 次
  assert.strictEqual(mk(1000, 1000 + 50 * 60000, 0).score, 750);
  assert.strictEqual(mk(1000, 1000 + 50 * 60000, 0).grade, 'A');
  assert.strictEqual(mk(1000, 1000, 25).score, 750);
  assert.strictEqual(mk(1000, 1000, 25).grade, 'A');
  assert.strictEqual(mk(1000, 1000, 40).score, 600);
  assert.strictEqual(mk(1000, 1000, 40).grade, 'B');
  assert.strictEqual(mk(1000, 1000, 41).grade, 'C');
  assert.strictEqual(mk(1000, 1000, 200).score, 0);
});
test('endedAt 存在时用绝对时间而非 nowMs', function () {
  const s = fresh();
  s.stats.startedAt = 1000000;
  s.stats.endedAt = 1000000 + 120000; // 2 分钟
  const res = ESState.computeScore(s, chapter);
  assert.strictEqual(res.elapsedMs, 120000);
  assert.strictEqual(res.timePenalty, 10);
});

/* ---------------------------------------------------------------- */
section('7. 谜题答案一致性');

function seqSolve(p, orderFn) {
  return checkResult && p.kind === 'sequence' && orderFn(p.order, (p.options || []).map(function (o) { return o.id; }));
}
test('数字锁：p1_2=1023（4 位），p2_2=0707（4 位）', function () {
  assert.strictEqual(chapter.puzzles.p1_2.kind, 'code');
  assert.strictEqual(String(chapter.puzzles.p1_2.code), '1023');
  assert.strictEqual(chapter.puzzles.p1_2.length, 4);
  assert.strictEqual(chapter.puzzles.p2_2.kind, 'code');
  assert.strictEqual(String(chapter.puzzles.p2_2.code), '0707');
  assert.strictEqual(chapter.puzzles.p2_2.length, 4);
});
test('数字锁提示 3 均包含真实密码', function () {
  ['p1_2', 'p2_2'].forEach(function (pid) {
    const p = chapter.puzzles[pid];
    assert.ok(p.hints[2].indexOf(String(p.code)) >= 0, pid + ' 提示 3 未给出密码');
  });
});
test('顺序谜题：options 覆盖 order 全部且无重复', function () {
  Object.keys(chapter.puzzles).forEach(function (pid) {
    const p = chapter.puzzles[pid];
    if (p.kind !== 'sequence') return;
    const ids = (p.options || []).map(function (o) { return o.id; });
    assert.strictEqual(new Set(p.order).size, p.order.length, pid + ' order 重复');
    p.order.forEach(function (id) { assert.ok(ids.includes(id), pid + ' order 含未知选项 ' + id); });
    assert.ok(p.order.length >= 2, pid + ' order 过短');
  });
});
test('p2_1 四季顺序 = 春夏秋冬', function () {
  assert.deepStrictEqual(chapter.puzzles.p2_1.order, ['chun', 'xia', 'qiu', 'dong']);
});
test('p3_1 纸扎工序顺序 = 选纸→扎骨→糊纸→彩绘→点睛', function () {
  assert.deepStrictEqual(chapter.puzzles.p3_1.order, ['xuanzhi', 'zhagu', 'huzhi', 'caihui', 'dianjing']);
});
test('R5 四角纸替映射与持有道具一致', function () {
  const p = chapter.puzzles.p5_1;
  assert.deepStrictEqual(p.mapping, {
    paper_man: 'xitie',
    paper_horse: 'xiuxie',
    paper_sedan: 'timingfu',
    paper_girl: 'changmingsuo'
  });
  const chipItems = p.chips.map(function (c) { return c.item; }).sort();
  const expect = ['changmingsuo', 'timingfu', 'xiuxie', 'xitie'].sort();
  assert.deepStrictEqual(chipItems, expect);
});
test('R4 牌位归位映射：五块牌位与五个槽位一一对应', function () {
  const p = chapter.puzzles.p4_1;
  assert.strictEqual(p.kind, 'place');
  const slotIds = p.slots.map(function (s) { return s.id; });
  const chipIds = p.chips.map(function (c) { return c.id; });
  assert.strictEqual(slotIds.length, 5);
  assert.strictEqual(chipIds.length, 5);
  const vals = Object.values(p.mapping);
  assert.strictEqual(new Set(vals).size, 5, '映射不是一一对应');
  slotIds.forEach(function (s) { assert.ok(chipIds.includes(p.mapping[s]), s + ' 映射无效'); });
  chipIds.forEach(function (c) { assert.ok(vals.includes(c), '芯片 ' + c + ' 未映射到槽位'); });
});
test('灯谜 p4_2：初态按最短解 [1,4] 拨动可达目标态', function () {
  const p = chapter.puzzles.p4_2;
  const arr = p.initial.slice();
  [1, 4].forEach(function (i) {
    for (let j = i - 1; j <= i + 1; j++) if (j >= 0 && j < arr.length) arr[j] = arr[j] ? 0 : 1;
  });
  assert.deepStrictEqual(arr, p.target);
  assert.deepStrictEqual(checkLights(p), []);
});
test('R1 初始线索喜帖可读且不进入背包重复', function () {
  const s = fresh();
  const r = apply(s, { type: 'interact', id: 'o_r1_xitie' });
  if (r.ok) {
    assert.ok(!flags(r).includes('pickup'), '线索不应被拾取');
  }
  assert.ok(s.inventory.includes('xitie'), '初始喜帖应在背包');
});

/* ---------------------------------------------------------------- */
section('8. 存读档字段（与 app.js loadSave 校验规则一致）');

test('newState 产出的 playing 状态可通过存档校验', function () {
  const s = fresh();
  assert.strictEqual(s.chapterId, chapter.id);
  assert.strictEqual(s.phase, 'playing');
  assert.ok(chapter.rooms[s.room], '当前房间必须存在于 chapter.rooms');
  assert.ok(s.stats && typeof s.stats.startedAt === 'number' && s.stats.startedAt > 0);
  assert.ok(JSON.parse(JSON.stringify(s)), '状态必须可 JSON 序列化');
});
test('状态 JSON 往返后仍可继续归约', function () {
  let s = fresh();
  s = must(s, { type: 'interact', id: 'o_r1_matches' });
  const round = JSON.parse(JSON.stringify(s));
  assert.deepStrictEqual(round, s);
  const r = apply(round, { type: 'useItem', item: 'yanghuo', target: 'o_r1_candle' });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.state.solved.p1_1, true);
});

/* ---------------------------------------------------------------- */
section('9. 联机人数上限与文案人数适配');

test('章节玩家上限均为 1~6', function () {
  const ch2 = require(path.join(__dirname, 'chapter-002-midnight-upload.js'));
  assert.strictEqual(chapter.players.min, 1);
  assert.strictEqual(chapter.players.max, 6);
  assert.strictEqual(ch2.players.min, 1);
  assert.strictEqual(ch2.players.max, 6);
});
test('localizeText：3/5/6 人展示三/五/六，其余展示 4', function () {
  assert.strictEqual(ESState.localizeText('你们四人，正是纸人。', 3), '你们三人，正是纸人。');
  assert.strictEqual(ESState.localizeText('你们四人，正是纸人。', 5), '你们五人，正是纸人。');
  assert.strictEqual(ESState.localizeText('你们四人，正是纸人。', 6), '你们六人，正是纸人。');
  [1, 2, 4, 0, undefined].forEach(function (n) {
    assert.strictEqual(ESState.localizeText('你们四人，正是纸人。', n), '你们4人，正是纸人。', 'count=' + n);
  });
});
test('localizeText：四个人/四个人影/四位客人均按人数适配', function () {
  assert.strictEqual(ESState.localizeText('倒映出你们四个人影——看起来，却少了一个。', 3), '倒映出你们三个人影——看起来，却少了一个。');
  assert.strictEqual(ESState.localizeText('倒映出你们四个人影——看起来，却少了一个。', 5), '倒映出你们五个人影——看起来，却少了一个。');
  assert.strictEqual(ESState.localizeText('倒映出你们四个人影——看起来，却少了一个。', 6), '倒映出你们六个人影——看起来，却少了一个。');
  assert.strictEqual(ESState.localizeText('来赴宴的四位客人', 3), '来赴宴的三位客人');
  assert.strictEqual(ESState.localizeText('来赴宴的四位客人', 5), '来赴宴的五位客人');
  assert.strictEqual(ESState.localizeText('来赴宴的四位客人', 6), '来赴宴的六位客人');
  assert.strictEqual(ESState.localizeText('来赴宴的四位客人', 1), '来赴宴的4位客人');
});
test('固定剧情事实（四只纸人/四个备份舱）不被改写', function () {
  assert.strictEqual(ESState.localizeText('四只纸人引魂镇宅', 6), '四只纸人引魂镇宅');
  assert.strictEqual(ESState.localizeText('四个备份舱', 3), '四个备份舱');
});

/* ---------------------------------------------------------------- */
console.log('\n———————————————');
console.log('通过 ' + passed + ' 项，失败 ' + failed + ' 项');
if (failed) {
  failures.forEach(function (f) { console.log('\n[FAIL] ' + f.name + '\n' + (f.err && f.err.stack ? f.err.stack : f.err)); });
  process.exit(1);
}
console.log('全部通过 ✓');
