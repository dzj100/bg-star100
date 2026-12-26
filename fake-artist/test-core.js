/* test-core.js — 冒牌艺术家纯规则单测：node fake-artist/test-core.js */
'use strict';

const path = require('path');
const FA_WORDS = require(path.join(__dirname, 'words.js'));
const G = require(path.join(__dirname, 'game.js'));

let pass = 0;
let fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; return; }
  fail++;
  console.error('  ✗ ' + msg);
}
function eq(actual, expected, msg) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  ok(a === e, msg + ' — expected ' + e + ', got ' + a);
}
function section(name) { console.log('· ' + name); }
function seeded(seed) {
  let s = (seed + 0x6D2B79F5) >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeGame(n, extra) {
  const seats = [];
  const names = ['房主', '玩家B', '玩家C', '玩家D', '玩家E', '玩家F', '玩家G', '玩家H', '玩家I', '玩家J'];
  for (let i = 0; i < n; i++) seats.push({ seatIndex: i, name: names[i] });
  var S = G.createGame(Object.assign({
    seats,
    gameNo: 1,
    category: 'animal',
    bank: FA_WORDS,
    rng: seeded(42)
  }, extra || {}));
  // 既有回合用例默认从 order[0] 开始；随机先手在专门用例中覆盖
  if (S && !(extra && extra.randomStart)) S.startSeat = S.order[0];
  return S;
}
function ctx(seed) {
  return { bank: FA_WORDS, rng: seeded(seed || 7), now: 1730000000000 };
}
function hostAct(S, seat, type, payload, at) {
  const act = G.makeAct(seat, type, payload, at || 1730000000000);
  return G.applyAct(S, act, ctx(at || 7));
}
function makeStroke(S, opts) {
  opts = opts || {};
  const seat = G.currentSeat(S);
  return {
    id: 's' + S.gameNo + '-' + S.turn,
    seat,
    turn: S.turn,
    color: opts.color || G.seatColor(S, seat),
    width: opts.width || 8,
    points: opts.points || [[10, 10], [100, 120], [200, 300]]
  };
}
function drawAll(S, skipTurns) {
  skipTurns = skipTurns || [];
  let guard = 0;
  while (S.phase === 'draw' && guard++ < 40) {
    const seat = G.currentSeat(S);
    if (skipTurns.indexOf(S.turn) >= 0) hostAct(S, seat, 'skip', {});
    else hostAct(S, seat, 'stroke', { stroke: makeStroke(S) });
  }
}
function finishDrawAndVote(S, votes) {
  drawAll(S);
  hostAct(S, 0, 'startVote', {});
  Object.keys(votes).forEach(function (v) {
    hostAct(S, Number(v), 'vote', { target: votes[v] });
  });
}
function actData(S, seat, type, payload, at) {
  const r = G.submitAct(S, seat, type, payload, at || 1730000000123);
  ok(r.ok, 'submitAct ' + type + ' seat ' + seat + ' ok: ' + (r.error || ''));
  return r.act;
}

/* 1. 词库 */
section('1. 词库');
eq(FA_WORDS.categories.map(c => c.id), G.CATEGORY_IDS, '主题 id 与引擎一致');
ok(FA_WORDS.defaultCategory === 'animal', '默认主题 animal');
{
  const seen = new Map();
  let dup = null;
  FA_WORDS.categories.forEach(function (c) {
    ok(c.words.length >= 24, c.id + ' 至少 24 词');
    ok(c.words.every(w => typeof w === 'string' && w.length > 0), c.id + ' 词条非空');
    c.words.forEach(function (w) {
      if (seen.has(w)) dup = w + ':' + seen.get(w) + '/' + c.id;
      seen.set(w, c.id);
    });
  });
  ok(dup === null, '全局词条唯一' + (dup ? ' 重复: ' + dup : ''));
  G.CATEGORY_IDS.forEach(function (id) {
    ok(FA_WORDS.categoryById(id) && FA_WORDS.categoryById(id).words.length >= 24, id + ' categoryById 可读');
  });
}

/* 2. 等候态与主题 */
section('2. 等候态与主题');
{
  const w = G.createWaitingState({});
  eq(w, { schema: 1, phase: 'waiting', gameNo: 0, pending: { category: 'animal' } }, '默认等候态');
  eq(G.createWaitingState({ gameNo: 3, category: 'food' }).pending, { category: 'food' }, '指定主题');
  eq(G.createWaitingState({ gameNo: 5, category: 'nope' }).pending, { category: 'animal' }, '非法主题回退');
  eq(G.normalizePending({ category: 'place' }), { category: 'place' }, 'normalizePending 合法');
  eq(G.normalizePending({ category: 'random' }), { category: 'animal' }, 'normalizePending 非法');
  eq(G.normalizePending(null), { category: 'animal' }, 'normalizePending 空');
  eq(G.normalizePending({ category: 'object' }).category, 'object', 'normalizePending 合法2');
  // 换主题保留 gameNo（等待态/结算回到等候室）
  const S = makeGame(3, { category: 'food', gameNo: 4 });
  const w2 = G.toWaiting(S, { category: 'place' });
  eq(w2, { schema: 1, phase: 'waiting', gameNo: 4, pending: { category: 'place' } }, 'toWaiting 保留 gameNo 与主题');
  const w3 = G.toWaiting(S);
  eq(w3.pending, { category: 'food' }, 'toWaiting 默认沿用上一局主题');
}

/* 3. 开局校验 */
section('3. 开局校验');
{
  ok(G.canStart(3) && G.canStart(10) && !G.canStart(2) && !G.canStart(11), 'canStart 人数边界');
  ok(!G.canStart([{ seatIndex: 0, name: 'A' }, { seatIndex: 1, name: 'B' }]), 'canStart 对象座位不足');
  ok(G.canStart([{ seatIndex: 0, name: 'A' }, { seatIndex: 2, name: 'B' }, { seatIndex: 5, name: 'C' }]), 'canStart 间隔座位');
  ok(!G.canStart([{ seatIndex: 0, name: 'A' }, { seatIndex: 0, name: 'B' }, { seatIndex: 2, name: 'C' }]), 'canStart 重复座位');
  ok(makeGame(3) && makeGame(10), '3 与 10 人可开局');
  ok(makeGame(2) === null, '2 人不可开局');
  ok(makeGame(11) === null, '11 人不可开局');
  const dup = G.createGame({
    seats: [{ seatIndex: 0, name: 'A' }, { seatIndex: 0, name: 'B' }, { seatIndex: 1, name: 'C' }],
    gameNo: 1, category: 'animal', bank: FA_WORDS, rng: seeded(1)
  });
  ok(dup === null, '重复座位被拒');
  ok(makeGame(3, { category: 'random' }) === null, '非法主题被拒');
  ok(makeGame(3, { category: '' }) === null, '空主题被拒');
  ok(makeGame(3, { bank: null }) === null, '缺词库被拒');
  const S = makeGame(3);
  eq(S.order, [0, 1, 2], 'order 升序');
  ok(S.order.indexOf(S.startSeat) >= 0, '初始玩家 startSeat 在 order 内');
  eq(S.phase, 'draw', '开局直接 draw');
  ok(!('categoryVote' in S) && !('themeVote' in S) && !('pending' in S), '无主题投票字段');
  eq(S.schema, 1, 'schema=1');
  eq(S.rounds, 2, 'rounds=2');
  eq(S.turn, 0, 'turn=0');
  eq(S.strokes, [], 'strokes 空');
  eq(S.acts, {}, 'acts 空');
  eq(S.votes, {}, 'votes 空');
  // 间隔座位 order 与颜色固定
  const Sgap = G.createGame({
    seats: [{ seatIndex: 5, name: 'E' }, { seatIndex: 1, name: 'B' }, { seatIndex: 3, name: 'D' }],
    gameNo: 2, category: 'food', bank: FA_WORDS, rng: seeded(9)
  });
  eq(Sgap.order, [1, 3, 5], '间隔座位 order 升序');
  eq(Sgap.names, { '1': 'B', '3': 'D', '5': 'E' }, 'names 映射');
  eq(G.seatColor(Sgap, 1), G.COLORS[0], '颜色按 order 位置');
  eq(G.seatColor(Sgap, 3), G.COLORS[1], '颜色按 order 位置2');
  eq(G.seatColor(Sgap, 5), G.COLORS[2], '颜色按 order 位置3');
  // seatNames 数组（带空位）
  const Sarr = G.createGame({ seatNames: ['甲', '', '乙', '丙'], gameNo: 1, category: 'place', bank: FA_WORDS, rng: seeded(3) });
  ok(Sarr && JSON.stringify(Sarr.order) === '[0,2,3]', 'seatNames 数组空位跳过');
  // gameNo 递增
  const w = G.toWaiting(S, {});
  const next = G.createGame({ seats: [{ seatIndex: 0, name: 'A' }, { seatIndex: 1, name: 'B' }, { seatIndex: 2, name: 'C' }], gameNo: w.gameNo + 1, category: 'place', bank: FA_WORDS, rng: seeded(5) });
  eq(next.gameNo, S.gameNo + 1, 'gameNo 递增');
  eq(next.category, 'place', '新局可换主题');
  eq(next.turn, 0, '新局回合重置');
  eq(next.fakeSeat !== undefined && next.order.indexOf(next.fakeSeat) >= 0, true, '新局伪画家在 order 内');
  ok(next.order.indexOf(next.startSeat) >= 0, '新局初始玩家在 order 内');
}

/* 4. 题目与伪画家 */
section('4. 题目与伪画家');
{
  G.CATEGORY_IDS.forEach(function (cat) {
    const S = makeGame(4, { category: cat });
    const words = FA_WORDS.categoryById(cat).words;
    ok(words.indexOf(S.word) >= 0, cat + ' 题目来自所选主题词库');
    ok(S.order.indexOf(S.fakeSeat) >= 0, cat + ' 伪画家在 order 内');
    eq(S.category, cat, cat + ' 主题落库');
  });
  const seenFake = new Set();
  const seenWord = new Set();
  for (let i = 0; i < 30; i++) {
    const S = makeGame(3, { rng: seeded(100 + i) });
    seenFake.add(S.fakeSeat);
    seenWord.add(S.word);
  }
  ok(seenFake.size >= 2, '伪画家随 rng 变化');
  ok(seenWord.size >= 5, '题目随 rng 变化');
  const seenStart = new Set();
  for (let i = 0; i < 30; i++) {
    const S = makeGame(4, { rng: seeded(300 + i), randomStart: true });
    seenStart.add(S.startSeat);
  }
  eq(Array.from(seenStart).sort(), [0, 1, 2, 3], '初始玩家随机覆盖所有座位');
}

/* 5. 笔画校验 */
section('5. 笔画校验');
{
  const S = makeGame(3);
  const cur = G.currentSeat(S);
  const base = makeStroke(S);
  const good = G.validateStroke(base, S);
  ok(good.ok, '合法笔画通过: ' + (good.error || ''));
  eq(good.stroke.id, 's1-0', '规范化 id');
  eq(good.stroke.points, base.points, '点列保持');
  // createStroke 规范化： clamp + 取整 + 去连续重复
  const cs = G.createStroke({ seat: 0, turn: 0, color: G.COLORS[0], width: 8, points: [[-10, 9999], [-10, 9999], [1024, 1024], [1024, 1024], [0, 0]] });
  ok(cs.ok, 'createStroke 合法');
  eq(cs.stroke.points, [[0, 1024], [1024, 1024], [0, 0]], '坐标 clamp + 去连续重复');
  const bads = [
    ['座位非法', Object.assign({}, base, { seat: 9 })],
    ['颜色非法', Object.assign({}, base, { color: '#ffffff' })],
    ['颜色不属于该座位', Object.assign({}, base, { color: G.COLORS[1] })],
    ['线宽非法', Object.assign({}, base, { width: 12 })],
    ['坐标 NaN', Object.assign({}, base, { points: [[0, 0], [NaN, 4]] })],
    ['坐标字符串', Object.assign({}, base, { points: [[0, 0], ['4', 4]] })],
    ['非整数坐标', Object.assign({}, base, { points: [[0, 0], [4.5, 4]] })],
    ['点数不足', Object.assign({}, base, { points: [[1, 1]] })],
    ['去重后不足', Object.assign({}, base, { points: [[1, 1], [1, 1]] })],
    ['超过 400 点', Object.assign({}, base, { points: Array.from({ length: 401 }, (_, i) => [i, i]) })],
    ['非当前座位', Object.assign({}, base, { seat: S.order[1], color: G.seatColor(S, S.order[1]) })],
    ['错误回合', Object.assign({}, base, { turn: 5 })]
  ];
  bads.forEach(function (pair) {
    const r = G.validateStroke(pair[1], S);
    ok(!r.ok, '拒绝: ' + pair[0]);
  });
  // 总点数上限
  const many = [];
  for (let i = 0; i < 100; i++) many.push([i, i]);
  // 120 笔 * 100 点通过 state 上限（但笔画数上限 6 for 3 players）；直接构造 6 笔各 400 点仍 < 12000，可测上限
  // 构造 6 笔共 2400 点，再加检查总上限通过 create 手工状态
  const Sbig = makeGame(10); // 20 回合上限
  Sbig.turn = 0;
  Sbig.order.forEach(function (seat, idx) {
    // 每座位 2 笔，每笔 400 点 = 800*10 = 8000
    for (let r = 0; r < 2; r++) {
      Sbig.strokes.push({ id: 'x' + idx + '-' + r, seat: seat, turn: r, color: G.seatColor(Sbig, seat), width: 8, points: Array.from({ length: 400 }, (_, i) => [i, i]) });
    }
  });
  Sbig.turn = 0; // 当前轮到 order[0]
  const over = G.validateStroke({ id: 'over', seat: Sbig.order[0], turn: 0, color: G.seatColor(Sbig, Sbig.order[0]), width: 8, points: Array.from({ length: 400 }, (_, i) => [i, 2]) }, Sbig);
  ok(!over.ok, '笔画数达到 2N 上限被拒');
  Sbig.strokes.pop();
  const over2 = G.validateStroke({ id: 'over2', seat: Sbig.order[0], turn: 0, color: G.seatColor(Sbig, Sbig.order[0]), width: 8, points: Array.from({ length: 400 }, (_, i) => [i, 2]) }, Sbig);
  ok(over2.ok, '未满笔画数时通过');
  const Spts = makeGame(10);
  Spts.turn = 0;
  // 注入 30 笔不会通过上限；直接改已有笔画点数为 11800（结构合法用于上限测试）
  Spts.strokes = Array.from({ length: 20 }, (_, i) => ({ id: 'p' + i, seat: 0, turn: i, color: G.COLORS[0], width: 8, points: Array.from({ length: 300 }, (_, j) => [j, j]) }));
  Spts.strokes[0].points = Array.from({ length: 400 }, (_, j) => [j, j]);
  Spts.turn = 0;
  // 已有 20 笔，先减少为 19 笔（5700+...）；凑 11800 点：19 笔 * 400 = 7600 => 余 4400，加 300 点不超；
  // 为超限测试：19 笔各 400 点 = 7600，再让一笔... max 19*400=7600 <12000 无法通过结构合法的 400 点/笔 达到 12000！
  // 说明 MAX_TOTAL_POINTS 在 20*400=8000 的结构下不可达；保留上限常量即可。直接验证 19 笔时通过。
  Spts.strokes = Spts.strokes.slice(0, 19);
  const under = G.validateStroke({ id: 'u', seat: Spts.order[0], turn: 0, color: G.seatColor(Spts, Spts.order[0]), width: 8, points: Array.from({ length: 400 }, (_, i) => [i, 2]) }, Spts);
  ok(under.ok, '19 笔后追加第 20 笔通过');
  // 抽稀后的典型点列合法
  const simplified = [];
  for (let i = 0; i < 250; i++) simplified.push([Math.round(i * 3.2), Math.round(200 + Math.sin(i / 10) * 80)]);
  ok(G.validateStroke(Object.assign({}, base, { points: simplified }), S).ok, '250 点抽稀点列通过');
}

/* 6. 回合推进 */
section('6. 回合推进');
{
  const S = makeGame(3);
  eq(S.order.length * S.rounds, 6, '3 人共 6 回合');
  eq(G.roundInfo(S), { round: 1, inRound: 1, totalRounds: 2, totalTurns: 6, totalStrokes: 0 }, 'roundInfo 初始');
  eq(G.roundTurnOrder(S), [0, 1, 2, 0, 1, 2], 'roundTurnOrder');
  // 非当前座位被拒
  let bad = hostAct(S, 1, 'stroke', { stroke: makeStroke(S) });
  ok(!bad.accepted, '非当前玩家提交被拒');
  eq(S.turn, 0, '被拒不推进');
  // 正常提交
  const s0 = makeStroke(S);
  let r = hostAct(S, 0, 'stroke', { stroke: s0 });
  ok(r.accepted, '当前玩家提交接受');
  eq(S.strokes.length, 1, 'strokes 追加');
  eq(S.strokes[0].id, 's1-0', '笔画 id');
  eq(S.turn, 1, 'turn+1');
  eq(G.currentSeat(S), 1, '下一座位');
  // 重复提交旧 turn 幂等丢弃
  bad = hostAct(S, 1, 'stroke', { stroke: Object.assign({}, s0, { seat: 1, color: G.seatColor(S, 1) }) });
  ok(!bad.accepted, '旧回合笔画被拒');
  eq(S.turn, 1, '旧回合不推进');
  // 第二圈 roundInfo
  hostAct(S, 1, 'skip', {});
  hostAct(S, 2, 'skip', {});
  eq(G.roundInfo(S).round, 2, '进入第 2 圈');
  eq(G.roundInfo(S).inRound, 1, '第 2 圈第 1 笔');
  hostAct(S, 0, 'skip', {});
  hostAct(S, 1, 'skip', {});
  eq(S.phase, 'draw', '最后一笔前仍 draw');
  hostAct(S, 2, 'skip', {});
  eq(S.turn, 6, 'turn 到 2N');
  eq(S.phase, 'discuss', '全部回合后进入 discuss');
  eq(S.strokes.length, 1, '跳过不产生笔画');
  eq(G.currentSeat(S), null, 'discuss 无当前作画者');
  // 重复提交同一 turn/id
  const S2 = makeGame(3);
  const st = makeStroke(S2);
  ok(hostAct(S2, 0, 'stroke', { stroke: st }).accepted, '正常提交1');
  const dupSameId = hostAct(S2, 1, 'stroke', { stroke: { id: st.id, seat: 1, turn: S2.turn, color: G.seatColor(S2, 1), width: 8, points: st.points } });
  ok(!dupSameId.accepted, '重复 id/旧 turn 被拒');
  eq(S2.strokes.length, 1, '不重复加笔');

  // 随机初始玩家：order/座位/颜色不变，仅回合起点轮转
  const R = makeGame(3);
  R.startSeat = 2;
  eq(R.order, [0, 1, 2], '随机先手不改变 order 座位顺序');
  eq(G.seatColor(R, 0), G.COLORS[0], '随机先手不改变座位 0 颜色');
  eq(G.seatColor(R, 2), G.COLORS[2], '随机先手不改变座位 2 颜色');
  eq(G.seatAtTurn(R, 0), 2, '先手座位');
  eq(G.seatAtTurn(R, 1), 0, '第二位座位');
  eq(G.seatAtTurn(R, 2), 1, '第三位座位');
  eq(G.seatAtTurn(R, 3), 2, '第二圈先手座位');
  eq(G.currentSeat(R), 2, '随机先手当前作画座位');
  eq(G.roundTurnOrder(R), [2, 0, 1, 2, 0, 1], 'roundTurnOrder 按先手轮转');
  eq(G.roundInfo(R), { round: 1, inRound: 1, totalRounds: 2, totalTurns: 6, totalStrokes: 0 }, '随机先手 roundInfo 初始');
  ok(!hostAct(R, 0, 'stroke', { stroke: makeStroke(R) }).accepted, '非先手座位被拒');
  ok(hostAct(R, 2, 'stroke', { stroke: makeStroke(R) }).accepted, '先手座位提交接受');
  eq(R.turn, 1, '先手提交后 turn+1');
  eq(G.currentSeat(R), 0, '轮到轮转后的下一位');
  eq(G.roundInfo(R).inRound, 2, '第 1 圈第 2 笔');
  hostAct(R, 0, 'skip', {});
  hostAct(R, 1, 'skip', {});
  eq(G.roundInfo(R).round, 2, '轮转后满 N 笔进第 2 圈');
  eq(G.currentSeat(R), 2, '第 2 圈回到先手');

  // 旧状态缺失/非法 startSeat 回退 order[0]
  const legacy = makeGame(3);
  delete legacy.startSeat;
  eq(G.seatAtTurn(legacy, 0), 0, '缺失 startSeat 回退 order[0]');
  eq(G.roundTurnOrder(legacy), [0, 1, 2, 0, 1, 2], '缺失 startSeat 顺序回退');
  const badStart = makeGame(3);
  badStart.startSeat = 9;
  eq(G.currentSeat(badStart), 0, '非法 startSeat 回退 order[0]');

  // 随机先手离席：当前先手离席自动跳至下一位
  const L = makeGame(4);
  L.startSeat = 2;
  G.markDeparted(L, 2, ctx());
  eq(L.turn, 1, '随机先手离席自动跳过 turn 0');
  eq(G.currentSeat(L), 3, '离席后轮到轮转下一位');
  eq(G.roundTurnOrder(L), [3, 0, 1, 3, 0, 1], '离席后 roundTurnOrder 保持轮转');
}

/* 7. 讨论与投票 */
section('7. 讨论与投票');
{
  const S = makeGame(3);
  S.fakeSeat = 1;
  const early = hostAct(S, 0, 'startVote', {});
  ok(!early.accepted, 'draw 阶段不能开始投票');
  drawAll(S);
  eq(S.phase, 'discuss', '完成作画进入 discuss');
  ok(G.canStartVote(S), 'discuss 可开始投票');
  const nonHost = hostAct(S, 1, 'startVote', {});
  ok(!nonHost.accepted && nonHost.reason === 'NOT_HOST', '非房主不能开始投票');
  eq(S.phase, 'discuss', '被拒不改变阶段');
  ok(hostAct(S, 0, 'startVote', {}).accepted, '房主开始投票');
  eq(S.phase, 'vote', '进入 vote');
  // 不能投自己
  let r = hostAct(S, 0, 'vote', { target: 0 });
  ok(!r.accepted && r.reason === 'INVALID_TARGET', '不能投自己');
  // 不能投离席者 / 不存在
  r = hostAct(S, 0, 'vote', { target: 9 });
  ok(!r.accepted, '不能投不存在座位');
  r = hostAct(S, 0, 'vote', { target: 1 });
  ok(r.accepted, '投票 0→1');
  eq(S.phase, 'vote', '未全员投完不结算');
  r = hostAct(S, 0, 'vote', { target: 2 });
  ok(!r.accepted && r.reason === 'ALREADY_VOTED', '重复投被拒');
  // submitAct 权限
  ok(!G.submitAct(S, 1, 'vote', { target: 1 }).ok, 'submitAct 不能投自己');
  ok(G.submitAct(S, 1, 'vote', { target: 0 }).ok, 'submitAct 合法投票');
  ok(!G.submitAct(S, 1, 'vote', { target: 2 }).ok, '同座位已有待处理动作不能再提交');
  ok(!G.submitAct(S, 2, 'stroke', { stroke: {} }).ok, '非 draw 阶段 submit stroke 被拒');
  eq(S.phase, 'vote', '待处理 act 未结算');
  delete S.acts['1'];
  hostAct(S, 1, 'vote', { target: 0 });
  eq(S.phase, 'vote', '2/3 票未结算');
  hostAct(S, 2, 'vote', { target: 1 });
  eq(S.phase, 'observe', '全员投完且伪画家最高票进入 observe');
  eq(S.winner, null, 'observe 尚未产生胜负');
  eq(S.voteResult.counts['1'], 2, '伪画家 2 票');
  eq(S.voteResult.fakeCaught, true, '抓到伪画家');
}
section('7b. 投票计票分支');
{
  function voteCase(fakeSeat, votes) {
    const S = makeGame(3);
    S.fakeSeat = fakeSeat;
    drawAll(S);
    hostAct(S, 0, 'startVote', {});
    Object.keys(votes).forEach(function (v) {
      const res = hostAct(S, Number(v), 'vote', { target: votes[v] });
      ok(res.accepted, '投票 ' + v + '→' + votes[v]);
    });
    return S;
  }
  // 伪画家最高票 (seat 1): 0→1, 1→0, 2→1
  const A = voteCase(1, { 0: 1, 1: 0, 2: 1 });
  eq(A.phase, 'observe', '伪画家最高票进入 observe');
  eq(A.voteResult.counts, { '0': 1, '1': 2, '2': 0 }, 'counts');
  eq(A.voteResult.topSeats, [1], 'topSeats');
  eq(A.voteResult.topSeat, 1, 'topSeat');
  eq(A.voteResult.fakeCaught, true, 'fakeCaught true');

  // 投错人 (fakeSeat 2, seat 1 highest): 0→1, 1→0, 2→1
  const B = voteCase(2, { 0: 1, 1: 0, 2: 1 });
  eq(B.phase, 'result', '抓错直接 result');
  eq(B.winner, 'fake', '抓错伪画家胜');
  eq(B.endReason, 'not-caught', 'endReason not-caught');
  eq(B.voteResult.topSeat, 1, 'topSeat 1');
  eq(B.voteResult.fakeCaught, false, 'fakeCaught false');

  // 平票 (4 人 2-2): fakeSeat 3; 0→1,1→0,2→3,3→2
  const S4 = makeGame(4);
  S4.fakeSeat = 3;
  drawAll(S4);
  hostAct(S4, 0, 'startVote', {});
  hostAct(S4, 0, 'vote', { target: 1 });
  hostAct(S4, 1, 'vote', { target: 0 });
  hostAct(S4, 2, 'vote', { target: 3 });
  hostAct(S4, 3, 'vote', { target: 2 });
  eq(S4.phase, 'result', '平票直接 result');
  eq(S4.winner, 'fake', '平票伪画家胜');
  eq(S4.endReason, 'tie', '平票 endReason tie');
  eq(S4.voteResult.topSeats, [0, 1, 2, 3], '平票 topSeats');
  eq(S4.voteResult.topSeat, null, '平票 topSeat null');
  eq(S4.voteResult.fakeCaught, false, '平票 fakeCaught false');

  // 3 人循环票 (每人1票) -> 平票
  const C = voteCase(1, { 0: 1, 1: 2, 2: 0 });
  eq(C.phase, 'result', '3 人循环平票 result');
  eq(C.endReason, 'tie', '3 人循环 tie');
  eq(C.voteResult.topSeats, [0, 1, 2], '3 人循环 topSeats 全员');
}

/* 8/9. 猜题（自由输入） */
section('8/9. 猜题（自由输入）');
{
  eq(G.MAX_GUESS_LENGTH, 12, '猜题最大长度 12');
  eq(G.normalizeGuessAnswer('  火锅  '), '火锅', '归一化去首尾空白');
  eq(G.normalizeGuessAnswer('a   b'), 'a b', '归一化合并内部空白');
  eq(G.normalizeGuessAnswer('   '), '', '纯空白视为无效');
  eq(G.normalizeGuessAnswer(''), '', '空串视为无效');
  eq(G.normalizeGuessAnswer('一二三四五六七八九十十一'), '一二三四五六七八九十十一', '12 字边界允许');
  eq(G.normalizeGuessAnswer('一二三四五六七八九十十一二'), '', '13 字超长视为无效');
  eq(G.normalizeGuessAnswer(null), '', '非字符串视为无效');
  eq(G.normalizeGuessAnswer(123), '', '数字视为无效');

  const S = makeGame(3);
  S.fakeSeat = 1;
  S.word = '长颈鹿';
  S.category = 'animal';
  drawAll(S);
  hostAct(S, 0, 'startVote', {});
  hostAct(S, 0, 'vote', { target: 1 });
  hostAct(S, 1, 'vote', { target: 0 });
  hostAct(S, 2, 'vote', { target: 1 });
  eq(S.phase, 'observe', '进入 observe');
  ok(!('options' in S), '不再生成候选词 options');
  // 仅伪画家可 beginGuess
  ok(!G.submitAct(S, 0, 'beginGuess', {}).ok, '真画家不能 beginGuess');
  ok(!hostAct(S, 0, 'beginGuess', {}).accepted, '真画家 beginGuess 被拒');
  eq(S.phase, 'observe', '阶段不变');
  ok(hostAct(S, 1, 'beginGuess', {}).accepted, '伪画家 beginGuess 接受');
  eq(S.phase, 'guess', '进入 guess');
  eq(S.guess, null, 'guess 初始为空');
  ok(!G.submitAct(S, 0, 'guess', { answer: S.word }).ok, '真画家不能猜题');
  ok(!hostAct(S, 0, 'guess', { answer: S.word }).accepted, '真画家 guess 被拒');
  ok(!G.submitAct(S, 1, 'guess', { answer: '' }).ok, '空输入被拒');
  ok(!G.submitAct(S, 1, 'guess', { answer: '   ' }).ok, '纯空白被拒');
  ok(!G.submitAct(S, 1, 'guess', { answer: '一二三四五六七八九十十一二' }).ok, '超过 12 字被拒');
  ok(!G.submitAct(S, 1, 'guess', { answer: 123 }).ok, '非字符串答案被拒');
  ok(!hostAct(S, 1, 'guess', { answer: '   ' }).accepted, '非法答案不推进');
  eq(S.phase, 'guess', '无效答案不推进');
  // 猜错：任意非空词都接受（可不在词库、可带首尾空白），只允许一次
  const wrong = '一二三四五六七八九十十一';
  const rw = hostAct(S, 1, 'guess', { answer: '  ' + wrong + '  ' });
  ok(rw.accepted, '伪画家猜错接受');
  eq(S.phase, 'result', '猜题后 result');
  eq(S.guess, wrong, 'guess 记录归一化后的答案');
  eq(S.guessCorrect, false, 'guessCorrect false');
  eq(S.winner, 'artists', '猜错真画家胜');
  eq(S.endReason, 'caught-wrong', 'endReason caught-wrong');
  // 重复/改猜被拒
  ok(!hostAct(S, 1, 'guess', { answer: S.word }).accepted, '结算后猜题被拒');
  eq(S.guess, wrong, '答案不可改');

  // 猜中（首尾空白被归一化）
  const S2 = makeGame(3);
  S2.fakeSeat = 2;
  drawAll(S2);
  hostAct(S2, 0, 'startVote', {});
  hostAct(S2, 0, 'vote', { target: 2 });
  hostAct(S2, 1, 'vote', { target: 2 });
  hostAct(S2, 2, 'vote', { target: 0 });
  eq(S2.phase, 'observe', 'S2 observe');
  hostAct(S2, 2, 'beginGuess', {});
  eq(S2.phase, 'guess', 'S2 guess');
  const r = hostAct(S2, 2, 'guess', { answer: '  ' + S2.word + '  ' });
  ok(r.accepted, '猜中接受');
  eq(S2.guess, S2.word, 'guess 记录归一化后的题目');
  eq(S2.guessCorrect, true, 'guessCorrect true');
  eq(S2.winner, 'fake', '猜中伪画家胜');
  eq(S2.endReason, 'caught-guessed', 'endReason caught-guessed');
  eq(S2.phase, 'result', '猜中 result');
}

/* 10. 离席 */
section('10. 离席');
{
  // draw 当前作画者离席自动跳过
  const S = makeGame(4);
  S.fakeSeat = 0;
  hostAct(S, 0, 'stroke', { stroke: makeStroke(S) });
  eq(S.turn, 1, 'turn 1');
  G.markDeparted(S, 1, ctx());
  eq(S.departed, [1], 'departed 记录');
  eq(S.turn, 2, '跳过离席者回合');
  eq(G.currentSeat(S), 2, '下一位作画');
  eq(G.activeSeats(S), [0, 2, 3], 'activeSeats');
  eq(G.roundTurnOrder(S), [2, 3, 0, 2, 3], 'roundTurnOrder 跳过离席（从 turn=2 起）');

  // 离席者已有待处理动作与投票被删除；投给离席者的票计票作废
  const V = makeGame(4);
  V.fakeSeat = 2;
  drawAll(V);
  hostAct(V, 0, 'startVote', {});
  hostAct(V, 0, 'vote', { target: 1 }); // 投给之后离席的 1
  hostAct(V, 1, 'vote', { target: 2 }); // 1 投伪画家，离席后作废
  G.markDeparted(V, 1, ctx());
  eq(V.phase, 'vote', '剩余未全投，继续');
  ok(!(('1') in V.votes), '离席者票删除');
  eq(V.votes['0'], 1, '投给离席者的票保留但计票作废');
  // 2 投 0, 3 投 0 -> 0 得 2 票，1 得票作废
  hostAct(V, 2, 'vote', { target: 0 });
  eq(V.phase, 'vote', '还差 3');
  hostAct(V, 3, 'vote', { target: 0 });
  eq(V.phase, 'result', '剩余玩家投完自动计票');
  eq(V.winner, 'fake', '抓错伪画家胜');
  eq(V.endReason, 'not-caught', 'not-caught');
  eq(V.voteResult.topSeat, 0, 'topSeat 0');
  eq(V.voteResult.counts, { '0': 2, '2': 0, '3': 0 }, 'counts 仅统计在座有效票');
  eq(V.voteResult.fakeCaught, false, 'fakeCaught');

  // 离席后剩余在座已全投 -> 立即结算：4 人局 fake=2，0→1, 1→2, 2→0（各 1 票），3 未投即离席
  const V2 = makeGame(4);
  V2.fakeSeat = 2;
  drawAll(V2);
  hostAct(V2, 0, 'startVote', {});
  hostAct(V2, 0, 'vote', { target: 1 });
  hostAct(V2, 1, 'vote', { target: 2 });
  hostAct(V2, 2, 'vote', { target: 0 });
  eq(V2.phase, 'vote', '差 3');
  G.markDeparted(V2, 3, ctx());
  eq(V2.phase, 'result', '剩余在座已全投立即计票');
  eq(V2.endReason, 'tie', '三人各 1 票平票');
  eq(V2.winner, 'fake', '平票伪画家胜');
  eq(V2.voteResult.topSeats, [0, 1, 2], 'topSeats 剩余三人');

  // 投票期间离席后被投导致平票/唯一最高
  // 伪画家离席 -> artists fake-left（draw 阶段）
  const F = makeGame(3);
  F.fakeSeat = 1;
  hostAct(F, 0, 'skip', {});
  // 现在轮到 1（伪画家）离席
  G.markDeparted(F, 1, ctx());
  eq(F.phase, 'result', '伪画家 draw 离席直接 result');
  eq(F.winner, 'artists', 'artists 胜');
  eq(F.endReason, 'fake-left', 'fake-left');
  // 伪画家在 observe/guess 离席
  const F2 = makeGame(3);
  F2.fakeSeat = 1;
  drawAll(F2);
  hostAct(F2, 0, 'startVote', {});
  hostAct(F2, 0, 'vote', { target: 1 });
  hostAct(F2, 1, 'vote', { target: 0 });
  hostAct(F2, 2, 'vote', { target: 1 });
  eq(F2.phase, 'observe', 'observe');
  G.markDeparted(F2, 1, ctx());
  eq(F2.phase, 'result', 'observe 伪画家离席 result');
  eq(F2.endReason, 'fake-left', 'fake-left 2');
  eq(F2.winner, 'artists', 'artists 胜 2');
  const F3 = makeGame(3);
  F3.fakeSeat = 1;
  drawAll(F3);
  hostAct(F3, 0, 'startVote', {});
  hostAct(F3, 0, 'vote', { target: 1 });
  hostAct(F3, 1, 'vote', { target: 0 });
  hostAct(F3, 2, 'vote', { target: 1 });
  hostAct(F3, 1, 'beginGuess', {});
  eq(F3.phase, 'guess', 'guess');
  G.markDeparted(F3, 1, ctx());
  eq(F3.phase, 'result', 'guess 伪画家离席 result');
  eq(F3.endReason, 'fake-left', 'fake-left 3');
  eq(F3.winner, 'artists', 'artists 胜 3');

  // 在座 2 人可继续：3 人局 1 真画家离席，剩 fake+artist
  const T = makeGame(3);
  T.fakeSeat = 2;
  G.markDeparted(T, 0, ctx());
  eq(G.activeSeats(T), [1, 2], '剩 2 人');
  ok(!G.shouldAbort(T), '2 人可继续');
  eq(T.phase, 'draw', '仍 draw');
  // 此时 turn=0 对应离席的 0 -> 自动跳过到 1
  eq(T.turn, 1, '当前离席者回合跳过');
  eq(G.currentSeat(T), 1, '轮到 1');
  let guard = 0;
  while (T.phase === 'draw' && guard++ < 20) hostAct(T, G.currentSeat(T), 'skip', {});
  eq(T.phase, 'discuss', '2 人也可完成作画');
}
section('10b. 在座 <2 与 2 人继续（房主仍在）');
{
  const T = makeGame(3);
  T.fakeSeat = 2;
  G.markDeparted(T, 1, ctx()); // 离席真画家 1，剩 0(房主真) 与 2(伪画家)
  eq(G.activeSeats(T), [0, 2], '剩 0 与 2');
  eq(T.turn, 0, '当前 turn=0 仍是房主');
  eq(G.currentSeat(T), 0, '轮到 0');
  let guard = 0;
  while (T.phase === 'draw' && guard++ < 20) hostAct(T, G.currentSeat(T), 'skip', {});
  eq(T.phase, 'discuss', '2 人完成作画进入 discuss');
  eq(T.strokes.length, 0, '全跳过无笔画');
  ok(hostAct(T, 0, 'startVote', {}).accepted, '房主开始投票');
  hostAct(T, 0, 'vote', { target: 2 });
  eq(T.phase, 'vote', '差 2');
  hostAct(T, 2, 'vote', { target: 0 });
  eq(T.phase, 'result', '2 人互投平票');
  eq(T.endReason, 'tie', '平票');
  eq(T.winner, 'fake', '伪画家胜');

  // 只剩伪画家（另一真画家离席）
  const A = makeGame(3);
  A.fakeSeat = 1;
  G.markDeparted(A, 0, ctx()); // 房主离席其实房间解散，这里测试引擎状态
  // 剩 [1,2]；再离席 2
  G.markDeparted(A, 2, ctx());
  ok(G.shouldAbort(A), '在座 <2 需要房主置回等候室');
  eq(A.phase, 'draw', '引擎不自行置 waiting');
  eq(G.activeSeats(A), [1], '仅剩 1 人');

  // 重复离席幂等
  const D = makeGame(3);
  G.markDeparted(D, 1, ctx());
  const turn = D.turn;
  G.markDeparted(D, 1, ctx());
  eq(D.turn, turn, '重复离席幂等');
  eq(D.departed, [1], 'departed 不重复');
}

/* 11. 结束本局 / 再来一局 */
section('11. 结束本局 / 再来一局');
{
  const S = makeGame(3, { category: 'activity', gameNo: 3 });
  S.fakeSeat = 1;
  drawAll(S);
  const w = G.toWaiting(S, { category: S.category });
  eq(w, { schema: 1, phase: 'waiting', gameNo: 3, pending: { category: 'activity' } }, 'toWaiting');
  ok(!('winner' in w) && !('endReason' in w), '结束本局不产生胜负');
  eq(S.phase, 'discuss', 'toWaiting 不修改原状态');
  const next = G.createGame({
    seats: [{ seatIndex: 0, name: 'A' }, { seatIndex: 1, name: 'B' }, { seatIndex: 2, name: 'C' }],
    gameNo: w.gameNo + 1,
    category: 'role',
    bank: FA_WORDS,
    rng: seeded(11)
  });
  eq(next.gameNo, 4, '下一局 gameNo+1');
  eq(next.category, 'role', '下一局新主题');
  eq(next.word, FA_WORDS.categoryById('role').words.find(w0 => w0 === next.word), '新题目来自新主题');
  eq(next.phase, 'draw', '新局直接 draw');
  eq(next.turn, 0, '新局 turn 0');
  eq(next.strokes, [], '新局 strokes 空');
  eq(next.votes, {}, '新局 votes 空');
  eq(next.voteResult, null, '新局 voteResult null');
  ok(next.winner === null && next.endReason === null && next.guess === null && next.guessCorrect === null, '新局结算字段重置');
  ok(!('options' in next), '新局不含 options 字段');
  // 结算态 toWaiting
  const S2 = makeGame(3);
  S2.phase = 'result'; S2.winner = 'fake'; S2.endReason = 'tie';
  eq(G.toWaiting(S2, { category: 'place' }), { schema: 1, phase: 'waiting', gameNo: 1, pending: { category: 'place' } }, '结算后 toWaiting');
}

/* 12. mergeState */
section('12. mergeState');
{
  // 同局（vote 阶段多座位合法 act）：房主字段以房主为准，合并 acts 按 at/id
  const host = makeGame(3, { gameNo: 2 });
  host.fakeSeat = 1;
  host.phase = 'vote';
  host.turn = 2;
  host.strokes = [{ id: 's2-0', seat: 0, turn: 0, color: G.seatColor(host, 0), width: 8, points: [[0, 0], [10, 10]] }];
  host.votes = {};
  host.acts = {
    '1': { id: '1-100-a', seat: 1, type: 'vote', payload: { target: 2 }, at: 100 },
    '2': { id: '2-90-a', seat: 2, type: 'vote', payload: { target: 0 }, at: 90 }
  };
  const remote = G.clone(host);
  remote.phase = 'draw';
  remote.turn = 0;
  remote.strokes = [];
  remote.votes = {};
  remote.acts = {
    '1': { id: '1-100-b', seat: 1, type: 'vote', payload: { target: 2 }, at: 100 }, // 同 at，id 大者胜
    '2': { id: '2-80-a', seat: 2, type: 'vote', payload: { target: 0 }, at: 80 },  // 旧
    '0': { id: '0-1-a', seat: 0, type: 'vote', payload: { target: 1 }, at: 1 }
  };
  const mh = G.mergeState(host, remote, { isHost: true, seat: 0 });
  eq(mh.phase, 'vote', '房主字段以房主为准');
  eq(mh.turn, 2, '房主 turn 保留');
  eq(mh.strokes.length, 1, '房主 strokes 保留');
  eq(mh.acts['1'].id, '1-100-b', '同 at 取 id 字典序较大者');
  eq(mh.acts['2'].id, '2-90-a', '取 at 较新者');
  eq(mh.acts['0'].id, '0-1-a', '远端新座位 act 合并');
  eq(mh.fakeSeat, 1, 'fakeSeat 房主为准');
  // 房主合并过滤已处理/过期 act（本地已推进，远端残留旧 act）
  const hostAdv = G.clone(host);
  hostAdv.phase = 'draw';
  hostAdv.turn = 1; // 已处理完 seat 0 的回合
  hostAdv.strokes.push({ id: 's2-0', seat: 0, turn: 0, color: G.seatColor(hostAdv, 0), width: 8, points: [[0, 0], [10, 10]] });
  hostAdv.acts = {};
  const remoteOld = G.clone(host);
  remoteOld.phase = 'draw';
  remoteOld.turn = 0;
  remoteOld.acts = { '0': { id: 'skip-0', seat: 0, type: 'skip', payload: {}, at: 10 } };
  const mf = G.mergeState(hostAdv, remoteOld, { isHost: true, seat: 0 });
  eq(mf.turn, 1, '房主推进后保留 turn');
  ok(!mf.acts['0'], '房主合并过滤已处理的远端旧 act');
  // 当前作画座位的新 act 仍被保留
  const remoteCur = G.clone(remoteOld);
  remoteCur.phase = 'draw';
  remoteCur.turn = 1;
  remoteCur.acts = { '1': { id: 'skip-1', seat: 1, type: 'skip', payload: {}, at: 20 } };
  const mc = G.mergeState(hostAdv, remoteCur, { isHost: true, seat: 0 });
  eq(mc.acts['1'].id, 'skip-1', '房主合并保留当前有效 act');
  // 成员：采用远端房主字段；本地未确认自己的 act 保留
  const remoteM = G.clone(host);
  remoteM.phase = 'draw';
  remoteM.votes = {};
  remoteM.turn = 1; // 当前轮到 seat 1
  remoteM.strokes = [];
  remoteM.acts = {}; // 远端还没收到自己的 act，但轮次相同
  const localM = G.clone(remoteM);
  localM.turn = 1;
  localM.acts = { '1': { id: '1-200-x', seat: 1, type: 'skip', payload: {}, at: 200 } };
  const mm = G.mergeState(localM, remoteM, { isHost: false, seat: 1 });
  eq(mm.turn, 1, '成员采用远端房主字段');
  eq(mm.acts['1'].id, '1-200-x', '成员未确认 act 保留');
  // 状态推进使其过期 -> 丢弃
  const remoteAdv = G.clone(remoteM);
  remoteAdv.turn = 2;
  remoteAdv.strokes.push({ id: 's2-1', seat: 1, turn: 1, color: G.seatColor(remoteAdv, 1), width: 8, points: [[0, 0], [5, 5]] });
  const mm2 = G.mergeState(localM, remoteAdv, { isHost: false, seat: 1 });
  eq(mm2.turn, 2, '远端推进');
  ok(!mm2.acts['1'], '状态推进后过期 act 丢弃');
  // 远端出现相同 act
  const remoteAck = G.clone(remoteM);
  remoteAck.acts = { '1': { id: '1-200-x', seat: 1, type: 'skip', payload: {}, at: 200 } };
  const mm3 = G.mergeState(localM, remoteAck, { isHost: false, seat: 1 });
  eq(mm3.acts['1'].id, '1-200-x', '远端确认同 id 保留');
  // 其他玩家当前有效 act：本地较新时按 at 保留
  const remoteM2 = G.clone(remoteM);
  remoteM2.turn = 2; // 当前轮到 seat 2
  remoteM2.acts = { '2': { id: '2-500-a', seat: 2, type: 'skip', payload: {}, at: 500 } };
  const localOther = G.clone(remoteM2);
  localOther.acts = { '2': { id: '2-999-z', seat: 2, type: 'skip', payload: {}, at: 999 } };
  const mo = G.mergeState(localOther, remoteM2, { isHost: false, seat: 1 });
  eq(mo.acts['2'].id, '2-999-z', '其他玩家当前有效 act 按 at 合并（本地较新）');
  // 轮次推进后，成员本地残留的其他玩家旧 act 必须丢弃（防止下轮复活重放）
  const remoteNextTurn = G.clone(remoteM2);
  remoteNextTurn.turn = 3;
  remoteNextTurn.acts = {};
  const moStale = G.mergeState(localOther, remoteNextTurn, { isHost: false, seat: 1 });
  ok(!moStale.acts['2'], '成员合并丢弃过期的其他玩家旧 act');
  // 同轮次但已不是该玩家回合的 act 也不保留
  const remoteSameTurn = G.clone(remoteM);
  remoteSameTurn.acts = {};
  const localOldTurn = G.clone(remoteM);
  localOldTurn.acts = { '2': { id: '2-800-b', seat: 2, type: 'skip', payload: {}, at: 800 } };
  const moOld = G.mergeState(localOldTurn, remoteSameTurn, { isHost: false, seat: 1 });
  ok(!moOld.acts['2'], '成员合并不保留非当前回合的旧 act');
  // rev 元信息来自 remote
  remote.rev = 7; remote._ts = 111; remote._pushId = 'p';
  const meta = G.mergeState(host, remote, { isHost: true, seat: 0 });
  eq(meta.rev, 7, 'rev 来自 remote');
  eq(meta._ts, 111, '_ts 来自 remote');
  eq(meta._pushId, 'p', '_pushId 来自 remote');

  // 跨局 gameNo 不同：大者为准，旧局 acts 丢弃
  const oldL = makeGame(3, { gameNo: 1 });
  oldL.acts = { '1': { id: 'old', seat: 1, type: 'skip', payload: {}, at: 1 } };
  const newR = makeGame(3, { gameNo: 2, category: 'food' });
  newR.rev = 12;
  const cross = G.mergeState(oldL, newR, { isHost: false, seat: 1 });
  eq(cross.gameNo, 2, '跨局取 gameNo 大者');
  eq(cross.category, 'food', '跨局取新局主题');
  eq(cross.acts, {}, '跨局丢弃旧局 acts');
  eq(cross.rev, 12, '跨局 rev 来自 remote');
  const crossHost = G.mergeState(newR, oldL, { isHost: true, seat: 0 });
  eq(crossHost.gameNo, 2, '房主本地较新保留');
  eq(crossHost.acts, {}, '房主旧远端 acts 丢弃');

  // departed 并集（房主）
  const hd = G.clone(host); hd.departed = [1];
  const rd = G.clone(remote); rd.departed = [2];
  const dm = G.mergeState(hd, rd, { isHost: true, seat: 0 });
  eq(dm.departed, [1, 2], '房主合并 departed 并集');

  // waiting 合并
  const wHost = G.createWaitingState({ gameNo: 4, category: 'food' });
  const wRemote = G.createWaitingState({ gameNo: 4, category: 'place' });
  eq(G.mergeState(wHost, wRemote, { isHost: true, seat: 0 }).pending, { category: 'food' }, '等待态 pending 以房主为准');
  eq(G.mergeState(wHost, wRemote, { isHost: false, seat: 1 }).pending, { category: 'place' }, '等待态成员以远端为准');
  eq(G.mergeState(wHost, wRemote, { isHost: false, seat: 1 }).gameNo, 4, '等待态保留 gameNo');
  // 房主本地 waiting + 远端已开局 -> 采用远端对局（防覆盖）
  const gameR = makeGame(3, { gameNo: 5, category: 'role' });
  const guardM = G.mergeState(G.createWaitingState({ gameNo: 4, category: 'food' }), gameR, { isHost: true, seat: 0 });
  eq(guardM.phase, 'draw', '等待态不覆盖远端已开局');
  eq(guardM.gameNo, 5, '采用远端新局');
  // 房主本地对局 + 远端旧等待 -> 保留本地对局
  const keepG = G.mergeState(gameR, G.createWaitingState({ gameNo: 4, category: 'food' }), { isHost: true, seat: 0 });
  eq(keepG.phase, 'draw', '房主本地对局不被旧等待覆盖');
  // 成员本地旧对局 + 远端 waiting -> 以房主等待态为准
  const mw = G.mergeState(gameR, G.createWaitingState({ gameNo: 5, category: 'role' }), { isHost: false, seat: 1 });
  eq(mw.phase, 'waiting', '成员收到等待态采用等待态');
  eq(mw.gameNo, 5, '成员等待态 gameNo');
}

/* 13. 文案 */
section('13. 文案与标签');
{
  eq(G.PHASE_LABELS, {
    waiting: '等候室', draw: '共同创作', discuss: '讨论时间', vote: '找出伪画家',
    observe: '最后一次观察', guess: '猜出这幅画', result: '本局结束'
  }, '阶段标签');
  const S = makeGame(3);
  S.names = { '0': '房主', '1': '玩家B', '2': '玩家C' };
  eq(G.verdictText({ endReason: 'tie', winner: 'fake', names: S.names }), '最高票打平，无人被投出。伪画家没有被大家识破，成功蒙混过关。', 'tie 文案');
  eq(G.verdictText({ endReason: 'not-caught', winner: 'fake', voteResult: { topSeat: 0 }, names: S.names }), '大家投出了 房主，但伪画家另有其人。伪画家没有被大家识破，成功蒙混过关。', 'not-caught 文案');
  eq(G.verdictText({ endReason: 'caught-guessed', winner: 'fake', word: '长颈鹿' }), '被抓到了，却猜中了题目「长颈鹿」，完美翻盘！', 'caught-guessed 文案');
  eq(G.verdictText({ endReason: 'caught-wrong', winner: 'artists', guess: '大象' }), '被识破，还猜错了题目（猜的是「大象」）。', 'caught-wrong 文案');
  eq(G.verdictText({ endReason: 'fake-left', winner: 'artists' }), '伪画家中途离席，真画家直接获胜。', 'fake-left 文案');
  eq(G.resultTitle({ winner: 'fake' }), '伪画家胜利', 'fake 标题');
  eq(G.resultTitle({ winner: 'artists' }), '真画家胜利', 'artists 标题');
  eq(G.resultBadge({ winner: 'fake' }), 'FAKE ARTIST WINS', 'fake 英文');
  eq(G.resultBadge({ winner: 'artists' }), 'REAL ARTISTS WIN', 'artists 英文');
  eq(G.resultSubtitle({ winner: 'fake' }), '伪画家，成功蒙混过关！', 'fake 副标');
  eq(G.resultSubtitle({ winner: 'artists' }), '真画家，识破了伪装！', 'artists 副标');
  // 横幅
  const D = makeGame(3);
  eq(G.bannerText(D, G.currentSeat(D)), { label: '共同创作', title: '轮到你了 · 一笔完成创作，确认后提交', sub: '轮到你了！请用一笔完成创作。' }, 'draw 本人横幅');
  const other = D.order.find(s => s !== G.currentSeat(D));
  eq(G.bannerText(D, other), { label: '共同创作', title: '正在观看 ' + G.nameOf(D, G.currentSeat(D)) + ' 作画', sub: '你们之中有一个不知道题目的伪画家。' }, 'draw 他人横幅');
  D.phase = 'discuss';
  eq(G.bannerText(D, 0), { label: '讨论时间', title: '谁在假装知道？', sub: '仔细看看每一笔，谁在假装知道？' }, 'discuss 横幅');
  D.phase = 'vote';
  eq(G.bannerText(D, 0), { label: '找出伪画家', title: '投票 · 找出伪画家', sub: '谁的画笔露出了破绽？' }, 'vote 横幅');
  D.phase = 'observe'; D.fakeSeat = 1;
  eq(G.bannerText(D, 1), { label: '最后一次观察', title: '你被抓到了 · 还有翻盘机会：猜中题目', sub: '最后一次机会，记住这幅画。' }, 'observe 伪画家横幅');
  ok(G.bannerText(D, 0).title.indexOf('抓到了') === 0, 'observe 真画家横幅');
  D.phase = 'guess';
  eq(G.bannerText(D, 1), { label: '猜出这幅画', title: '伪画家的最后翻盘机会', sub: '猜中题目即可翻盘，猜错则真画家获胜。' }, 'guess 横幅');
  D.phase = 'result'; D.winner = 'fake';
  eq(G.bannerText(D, 0), { label: '本局结束', title: '伪画家，成功蒙混过关！', sub: '伪画家胜利' }, 'result 横幅 fake');
  D.winner = 'artists';
  eq(G.bannerText(D, 0), { label: '本局结束', title: '真画家，识破了伪装！', sub: '真画家胜利' }, 'result 横幅 artists');
  // 题牌/身份 helper
  eq(G.myRole(D, 1), 'fake', 'myRole fake');
  eq(G.myRole(D, 0), 'artist', 'myRole artist');
  eq(G.errorText('NOT_YOUR_TURN'), '还没轮到你行动', '错误文案');
  ok(G.validateName('  小 明  ').name === '小 明', '昵称规整');
  ok(!G.validateName('').ok && !G.validateName('一二三四五六七八九十十一十二').ok, '昵称长度校验');
  ok(G.validateName('一二三四五六七八九十十一').ok, '12 字昵称通过');
}

/* 额外：submitAct + hostTick 流程、幂等与 hostAdvance */
section('14. acts / hostTick / hostAdvance');
{
  const S = makeGame(3);
  const seat = G.currentSeat(S);
  const stroke = makeStroke(S);
  const r = G.submitAct(S, seat, 'stroke', { stroke }, 1000);
  ok(r.ok && S.acts[String(seat)].id === r.act.id, '提交写入 acts');
  ok(!G.submitAct(S, seat, 'skip', {}, 1001).ok, '同座位待处理时拒绝第二份');
  const a1 = Object.assign({}, S.acts[String(seat)], { id: 'newer-id', at: 2000 });
  S.acts[String(seat)] = a1;
  const stale = G.applyAct(S, r.act, ctx());
  ok(!stale.accepted, '过期 act 被拒');
  ok(S.acts[String(seat)] && S.acts[String(seat)].id === 'newer-id', '不删除更新 act');
  eq(S.turn, 0, '过期 act 不推进');
  // hostTick 处理当前 act（skip）
  S.acts[String(seat)] = { id: 'skip-1', seat: seat, type: 'skip', payload: {}, at: 3000 };
  const changed = G.hostTick(S, ctx());
  ok(changed, 'hostTick 处理并推进');
  eq(S.turn, 1, 'turn 1');
  eq(S.acts, {}, '处理完删除 act');
  ok(!G.hostTick(S, ctx()), '无动作时 hostTick 不变化');
  // 自动推进：draw 全部结束但状态还停在 draw（模拟离席/hostAdvance）
  const A = makeGame(3);
  A.turn = 6; // 人为停在 draw 末尾
  G.hostAdvance(A, ctx());
  eq(A.phase, 'discuss', 'hostAdvance 补推进到 discuss');
  // vote 全员已投但未结算 -> hostAdvance
  const V = makeGame(3);
  V.fakeSeat = 1;
  drawAll(V);
  hostAct(V, 0, 'startVote', {});
  V.votes = { '0': 1, '1': 0, '2': 1 };
  G.hostAdvance(V, ctx());
  eq(V.phase, 'observe', 'hostAdvance 补计票');
  // applyAct 拒绝时要删除 act（单条直接 apply）
  const R = makeGame(3);
  const wrongSeat = R.order[1];
  R.acts[String(wrongSeat)] = { id: 'bad-1', seat: wrongSeat, type: 'skip', payload: {}, at: 5 };
  const badRes = G.applyAct(R, R.acts[String(wrongSeat)], ctx());
  ok(!badRes.accepted && !R.acts[String(wrongSeat)], '非法 act 被清除');
}

/* 15. 多轮模拟：4 人整局（含随机 rng 与所有阶段） */
section('15. 4 人整局流程');
{
  const S = makeGame(4, { category: 'object', rng: seeded(2026) });
  const fake = S.fakeSeat;
  let guard = 0;
  while (S.phase === 'draw' && guard++ < 50) {
    const seat = G.currentSeat(S);
    if (S.turn % 3 === 0) hostAct(S, seat, 'skip', {});
    else hostAct(S, seat, 'stroke', { stroke: makeStroke(S, { points: [[10, 10], [10 + S.turn * 20, 200], [500, 300 + S.turn * 3]] }) });
  }
  eq(S.phase, 'discuss', '4 人 8 回合后 discuss');
  eq(S.strokes.length, 5, '5 笔实际提交（3 次跳过）');
  eq(S.strokes.length <= 8, true, '笔画数不超过 2N');
  ok(S.strokes.every(s => s.points.length >= 2), '笔画点列合法');
  hostAct(S, 0, 'startVote', {});
  // 全员投伪画家
  S.order.forEach(function (seat) {
    if (seat === fake) hostAct(S, seat, 'vote', { target: S.order.find(x => x !== fake) });
    else hostAct(S, seat, 'vote', { target: fake });
  });
  eq(S.phase, 'observe', '4 人抓出伪画家');
  eq(S.voteResult.counts[String(fake)], 3, '伪画家 3 票');
  hostAct(S, fake, 'beginGuess', {});
  eq(S.phase, 'guess', '进入 guess');
  const wrong = '一个不在词库里的猜测';
  ok(hostAct(S, fake, 'guess', { answer: wrong }).accepted, '4 人猜错接受');
  eq(S.phase, 'result', '完成 result');
  eq(S.endReason, 'caught-wrong', '猜错真画家胜');
  eq(G.verdictText(S), '被识破，还猜错了题目（猜的是「' + wrong + '」）。', '结算文案正确');
  const w = G.toWaiting(S, { category: S.category });
  eq(w.gameNo, 1, '回等候室保留 gameNo');
  eq(w.pending.category, 'object', '默认沿用主题');
}

console.log('\n' + (fail === 0 ? 'ALL PASS' : 'FAILED') + ': ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail === 0 ? 0 : 1);
