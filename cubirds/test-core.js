'use strict';
/* 《方鸟》CuBirds 规则引擎单元测试（Node，无依赖）
   运行：node cubirds/test-core.js */

const CB = require('./game.js');
const AI = require('./ai.js');

let pass = 0;
const fails = [];

function ok(cond, msg) {
  if (!cond) throw new Error(msg || '断言失败');
}
function eq(a, b, msg) {
  if (a !== b) throw new Error((msg ? msg + '：' : '') + '期望 ' + JSON.stringify(b) + '，实际 ' + JSON.stringify(a));
}
function deepEq(a, b, msg) {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  if (sa !== sb) throw new Error((msg ? msg + '：' : '') + '期望 ' + sb + '，实际 ' + sa);
}
function throws(fn, msg) {
  let threw = false;
  try { fn(); } catch (e) { threw = true; }
  ok(threw, msg || '应当抛错');
}
function test(name, fn) {
  try { fn(); pass++; } catch (e) { fails.push(name + ' → ' + (e && e.message ? e.message : e)); }
}

/* ---------- 手工状态构造 ---------- */
let nextId = 5000;
function C(s) { return { id: nextId++, s: s }; }
function cards(list) { return list.map(function (s) { return typeof s === 'number' ? C(s) : s; }); }

function mk(o) {
  o = o || {};
  const hands = (o.hands || [[], []]).map(cards);
  const cols = (o.collections || hands.map(function () { return []; })).map(cards);
  return {
    v: 1, seed: 12345, rngN: 0, rev: 1, seq: 0, round: 1,
    cur: o.cur || 0,
    phase: o.phase || 'play',
    over: null,
    finalAt: o.finalAt === undefined ? null : o.finalAt,
    turn: Object.assign({ played: false, species: null, row: -1, side: null, collected: 0, flockDone: false }, o.turn),
    log: [],
    players: hands.map(function (h, i) {
      return {
        seat: i, name: 'P' + i, ai: i > 0, hand: h, collection: cols[i] || [],
        turns: (o.turns && o.turns[i]) || 0
      };
    }),
    rows: (o.rows || [[], [], [], []]).map(cards),
    draw: cards(o.draw || []),
    discard: cards(o.discard || [])
  };
}

/* 全卡不变量：id 唯一、总数 110（默认牌组） */
function assertConserved(S, label) {
  const all = [];
  S.players.forEach(function (p) { all.push.apply(all, p.hand); all.push.apply(all, p.collection); });
  S.rows.forEach(function (r) { all.push.apply(all, r); });
  all.push.apply(all, S.draw);
  all.push.apply(all, S.discard);
  if (label) {
    // 手工状态不校验总数，只校验 id 唯一
  } else {
    eq(all.length, CB.TOTAL, '牌总数');
  }
  const seen = {};
  all.forEach(function (c) {
    ok(!seen[c.id], '重复卡牌 id ' + c.id);
    seen[c.id] = 1;
  });
}

/* ============================================================ */

test('牌组数据：8 种、合计 110、阈值合法', function () {
  eq(CB.SPECIES.length, 8);
  eq(CB.TOTAL, 110);
  CB.SPECIES.forEach(function (sp) {
    ok(sp.small >= 2 && sp.small < sp.big, sp.name + ' 阈值');
    ok(sp.count >= sp.big, sp.name + ' 张数不少于大群阈值');
  });
});

test('开局：行内 3 种不重复 / 手牌 8 / 收藏 1 / 总量守恒（2–5 人）', function () {
  [2, 3, 4, 5].forEach(function (n) {
    const names = [], ai = [];
    for (let i = 0; i < n; i++) { names.push('P' + i); ai.push(i > 0); }
    const S = CB.newGame({ names: names, ai: ai, seed: 42 + n });
    eq(S.rows.length, 4);
    S.rows.forEach(function (r) {
      eq(r.length, 3);
      eq(new Set(r.map(function (c) { return c.s; })).size, 3, '行内 3 种不同');
    });
    S.players.forEach(function (p) {
      eq(p.hand.length, 8);
      eq(p.collection.length, 1);
    });
    eq(S.draw.length, 110 - 12 - 8 * n - n, '牌库数量');
    assertConserved(S);
    eq(S.cur, 0);
    eq(S.phase, 'play');
  });
});

test('牌组构成：每种鸟张数与 SPECIES 一致', function () {
  const S = CB.newGame({ names: ['A', 'B'], seed: 7 });
  const deck = [];
  S.players.forEach(function (p) { deck.push.apply(deck, p.hand); deck.push.apply(deck, p.collection); });
  S.rows.forEach(function (r) { deck.push.apply(deck, r); });
  deck.push.apply(deck, S.draw);
  deck.push.apply(deck, S.discard);
  const cnt = {};
  deck.forEach(function (c) { cnt[c.s] = (cnt[c.s] || 0) + 1; });
  CB.SPECIES.forEach(function (sp, i) { eq(cnt[i], sp.count, sp.name); });
});

test('确定性：同种子同状态', function () {
  const a = CB.newGame({ names: ['A', 'B', 'C'], seed: 99 });
  const b = CB.newGame({ names: ['A', 'B', 'C'], seed: 99 });
  deepEq(a, b);
});

test('左端夹牌：收中间牌、保留匹配牌、行滑拢', function () {
  const S = mk({ rows: [[1, 2, 0, 3], [], [], []], hands: [[0, 9], []] });
  CB.applyAction(S, { type: 'PLAY_SPECIES', species: 0, row: 0, side: 'L' });
  deepEq(S.rows[0].map(function (c) { return c.s; }), [0, 0, 3], '行残留');
  deepEq(S.players[0].hand.map(function (c) { return c.s; }), [9, 1, 2], '夹牌入手');
  eq(S.phase, 'flock');
  eq(S.turn.collected, 2);
});

test('右端夹牌：镜像正确', function () {
  const S = mk({ rows: [[3, 0, 2, 1], [], [], []], hands: [[0], []] });
  CB.applyAction(S, { type: 'PLAY_SPECIES', species: 0, row: 0, side: 'R' });
  deepEq(S.rows[0].map(function (c) { return c.s; }), [3, 0, 0], '行残留');
  deepEq(S.players[0].hand.map(function (c) { return c.s; }), [2, 1], '夹牌入手');
});

test('相邻零张：视为未收集，可选抽 2', function () {
  const S = mk({ rows: [[0, 1, 2], [], [], []], hands: [[0], []], draw: [7, 6] });
  CB.applyAction(S, { type: 'PLAY_SPECIES', species: 0, row: 0, side: 'L' });
  eq(S.phase, 'awaitDraw');
  eq(S.turn.collected, 0);
  deepEq(S.rows[0].map(function (c) { return c.s; }), [0, 0, 1, 2]);
  CB.applyAction(S, { type: 'DRAW_TWO' });
  eq(S.players[0].hand.length, 2);
  eq(S.phase, 'flock');
  eq(S.draw.length, 0);
});

test('行内无此鸟：不收集，可抽 2 或跳过', function () {
  const S = mk({ rows: [[1, 2, 3], [], [], []], hands: [[0, 0], []], draw: [4, 5, 6] });
  CB.applyAction(S, { type: 'PLAY_SPECIES', species: 0, row: 0, side: 'R' });
  eq(S.phase, 'awaitDraw');
  eq(S.players[0].hand.length, 0, '全部该种已打出');
  CB.applyAction(S, { type: 'SKIP_DRAW' });
  eq(S.players[0].hand.length, 0);
  eq(S.draw.length, 3);
  eq(S.phase, 'flock');
});

test('补牌：单一种鸟按选定端补到 2 种即停', function () {
  const S = mk({
    rows: [[2, 1, 1, 1], [], [], []],
    hands: [[1, 1], []],
    draw: [3, 1, 1] // pop 顺序：1, 1, 3
  });
  CB.applyAction(S, { type: 'PLAY_SPECIES', species: 1, row: 0, side: 'L' });
  eq(S.phase, 'refill');
  deepEq(S.rows[0].map(function (c) { return c.s; }), [1, 1, 1, 1, 1], '收 2 后同种');
  CB.applyAction(S, { type: 'REFILL', side: 'L' });
  deepEq(S.rows[0].slice(0, 3).map(function (c) { return c.s; }), [3, 1, 1], '补牌顺序');
  eq(S.draw.length, 0);
  eq(S.phase, 'flock');
  eq(new Set(S.rows[0].map(function (c) { return c.s; })).size, 2);
});

test('补牌：牌库空时洗弃牌堆', function () {
  const S = mk({
    rows: [[2, 1, 1, 1], [], [], []],
    hands: [[1, 1], []],
    draw: [],
    discard: [3]
  });
  CB.applyAction(S, { type: 'PLAY_SPECIES', species: 1, row: 0, side: 'L' });
  CB.applyAction(S, { type: 'REFILL', side: 'R' });
  eq(S.phase, 'flock');
  eq(new Set(S.rows[0].map(function (c) { return c.s; })).size, 2, '洗弃牌后补齐');
  eq(S.discard.length, 0);
});

test('补牌：无牌可补时直接进入鸟群阶段', function () {
  const S = mk({ rows: [[2, 1, 1, 1], [], [], []], hands: [[1, 1], []], draw: [], discard: [] });
  CB.applyAction(S, { type: 'PLAY_SPECIES', species: 1, row: 0, side: 'L' });
  eq(S.phase, 'refill');
  CB.applyAction(S, { type: 'REFILL', side: 'L' });
  eq(S.phase, 'flock');
  eq(S.rows[0].length, 5);
});

test('小鸟群：留 1 进收藏、其余进弃牌', function () {
  const S = mk({ phase: 'flock', hands: [[0, 0, 0, 9], []], rows: [[1, 2, 3], [], [], []] });
  CB.applyAction(S, { type: 'COMPLETE_FLOCK', species: 0, size: 'small' });
  eq(S.players[0].collection.length, 1);
  eq(S.players[0].collection[0].s, 0);
  eq(S.discard.length, 2);
  deepEq(S.players[0].hand.map(function (c) { return c.s; }), [9]);
  ok(S.turn.flockDone);
});

test('大鸟群：留 2 进收藏；张数不足则拒绝', function () {
  const S = mk({ phase: 'flock', hands: [[3, 3, 3, 3], []] , rows: [[0, 2, 1], [], [], []] });
  throws(function () { CB.applyAction(S, { type: 'COMPLETE_FLOCK', species: 3, size: 'big' }); }, '鹦鹉 4 张不足以大群');
  const S2 = mk({ phase: 'flock', hands: [[3, 3, 3, 3, 3, 3], []], rows: [[0, 2, 1], [], [], []] });
  CB.applyAction(S2, { type: 'COMPLETE_FLOCK', species: 3, size: 'big' });
  eq(S2.players[0].collection.length, 2);
  eq(S2.discard.length, 4);
});

test('每回合最多完成一个鸟群', function () {
  const S = mk({
    phase: 'flock',
    hands: [[0, 0, 0, 1, 1, 1, 1], []],
    rows: [[2, 3, 4], [], [], []]
  });
  CB.applyAction(S, { type: 'COMPLETE_FLOCK', species: 0, size: 'small' });
  throws(function () { CB.applyAction(S, { type: 'COMPLETE_FLOCK', species: 1, size: 'small' }); });
  CB.applyAction(S, { type: 'END_TURN' });
});

test('本回合收集的牌可立即完成鸟群', function () {
  const S = mk({
    rows: [[2, 1, 1, 3], [], [], []],
    hands: [[3], []],
    draw: [5]
  });
  CB.applyAction(S, { type: 'PLAY_SPECIES', species: 3, row: 0, side: 'L' });
  deepEq(S.players[0].hand.map(function (c) { return c.s; }).sort(), [1, 1, 2]);
  eq(S.phase, 'refill');
  CB.applyAction(S, { type: 'REFILL', side: 'R' });
  eq(S.phase, 'flock');
  CB.applyAction(S, { type: 'COMPLETE_FLOCK', species: 1, size: 'small' });
  eq(S.players[0].collection.length, 1);
  eq(S.players[0].collection[0].s, 1);
});

test('胜利：集齐 7 种 → 宣告终局轮，行动次数持平后结算', function () {
  const S = mk({
    phase: 'flock', turns: [1, 2],
    hands: [[1, 1], []],
    collections: [[0, 2, 3, 4, 5, 6], []],
    rows: [[7, 0, 1], [], [], []]
  });
  CB.applyAction(S, { type: 'COMPLETE_FLOCK', species: 1, size: 'small' });
  eq(S.phase, 'flock', '宣告后不立即结束');
  eq(S.finalAt, 2, '终局轮目标 = 宣告者行动次数');
  CB.applyAction(S, { type: 'END_TURN' });
  eq(S.phase, 'over');
  eq(S.over.reason, 'win');
  deepEq(S.over.seats, [0]);
  eq(S.over.reasons[0], 'seven-species');
  throws(function () { CB.applyAction(S, { type: 'END_TURN' }); }, '结束后禁止动作');
});

test('胜利：两种鸟各 3 张 → 同样走终局轮', function () {
  const S = mk({
    phase: 'flock', turns: [1, 2],
    hands: [[0, 0, 0], []],
    collections: [[0, 0, 1, 1, 1], []],
    rows: [[2, 3, 4], [], [], []]
  });
  eq(CB.winReason(S.players[0].collection), null);
  CB.applyAction(S, { type: 'COMPLETE_FLOCK', species: 0, size: 'small' });
  eq(S.phase, 'flock', '宣告后不立即结束');
  eq(S.finalAt, 2);
  CB.applyAction(S, { type: 'END_TURN' });
  eq(S.phase, 'over');
  eq(S.over.reason, 'win');
  deepEq(S.over.seats, [0]);
});

test('公平轮：其余玩家各得最后一回合，可多人共胜', function () {
  const S = mk({
    phase: 'flock', turns: [0, 0],
    hands: [[1, 1, 7], [0, 0, 0, 2]],
    collections: [[0, 2, 3, 4, 5, 6], [0, 0, 1, 1, 1]],
    rows: [[7, 0, 1], [3, 4, 5], [], []]
  });
  CB.applyAction(S, { type: 'COMPLETE_FLOCK', species: 1, size: 'small' });
  eq(S.phase, 'flock', '宣告后照常结束自己回合');
  eq(S.finalAt, 1);
  CB.applyAction(S, { type: 'END_TURN' });
  eq(S.cur, 1, '轮到下一家继续终局轮');
  eq(S.phase, 'play');
  /* 后手在最后一回合也达成两种鸟各 3 张 */
  CB.applyAction(S, { type: 'PLAY_SPECIES', species: 2, row: 1, side: 'R' });
  eq(S.phase, 'awaitDraw');
  CB.applyAction(S, { type: 'SKIP_DRAW' });
  eq(S.phase, 'flock');
  CB.applyAction(S, { type: 'COMPLETE_FLOCK', species: 0, size: 'small' });
  eq(S.phase, 'flock', '后手宣告也不立即结束');
  CB.applyAction(S, { type: 'END_TURN' });
  eq(S.phase, 'over');
  eq(S.over.reason, 'win');
  deepEq(S.over.seats, [0, 1], '多位获胜玩家');
  eq(S.over.reasons[0], 'seven-species');
  eq(S.over.reasons[1], 'two-flocks');
});

test('终局轮：目标锁定，后手在终局轮内再宣告不延长', function () {
  const S = mk({
    phase: 'flock', cur: 1, turns: [2, 1, 1, 1, 1],
    hands: [[], [1, 1, 3], [], [3], [3]],
    collections: [[], [0, 2, 3, 4, 5, 6], [], [], []],
    rows: [[7, 0, 1], [], [], []]
  });
  CB.applyAction(S, { type: 'COMPLETE_FLOCK', species: 1, size: 'small' });
  eq(S.finalAt, 2, '首次宣告锁定目标');
  CB.applyAction(S, { type: 'END_TURN' });
  eq(S.cur, 2, '轮到 C');
  /* 模拟重发造成行动次数错位：C 已经走满一回合，此刻再宣告不应抬高目标 */
  S.players[2].turns = 2;
  S.players[2].hand = cards([1, 1, 3]);
  S.players[2].collection = cards([0, 2, 3, 4, 5, 6]);
  S.phase = 'flock';
  CB.applyAction(S, { type: 'COMPLETE_FLOCK', species: 1, size: 'small' });
  eq(S.finalAt, 2, '终局轮内再宣告不延长目标');
  CB.applyAction(S, { type: 'END_TURN' });
  eq(S.phase, 'play');
  S.phase = 'flock'; CB.applyAction(S, { type: 'END_TURN' });
  eq(S.phase, 'play', 'D 走完还不够');
  S.phase = 'flock'; CB.applyAction(S, { type: 'END_TURN' });
  eq(S.phase, 'over', 'C/D/E 各走一回合后结算');
  deepEq(S.over.seats, [1, 2]);
});

test('回合结束：手牌打空 → 全员弃牌、重发、原玩家起手', function () {
  const S = mk({
    rows: [[0, 1, 2], [], [], []],
    hands: [[0], [3, 4, 5]],
    draw: new Array(40).fill(7)
  });
  CB.applyAction(S, { type: 'PLAY_SPECIES', species: 0, row: 0, side: 'L' });
  eq(S.phase, 'awaitDraw');
  CB.applyAction(S, { type: 'SKIP_DRAW' });
  CB.applyAction(S, { type: 'END_TURN' });
  eq(S.round, 2);
  eq(S.cur, 0, '原玩家起手');
  eq(S.phase, 'play');
  S.players.forEach(function (p) { eq(p.hand.length, 8); });
  eq(S.discard.length, 3, '旧手牌进弃牌堆');
});

test('牌库不足重发 → 立即结束，收藏最多者胜（可并列）', function () {
  const S = mk({
    rows: [[0, 1, 2], [], [], []],
    hands: [[0], [3, 4, 5, 6]],
    collections: [[], []],
    draw: [], discard: []
  });
  CB.applyAction(S, { type: 'PLAY_SPECIES', species: 0, row: 0, side: 'L' });
  CB.applyAction(S, { type: 'SKIP_DRAW' });
  CB.applyAction(S, { type: 'END_TURN' });
  eq(S.phase, 'over');
  eq(S.over.reason, 'deck');
  deepEq(S.over.seats, [0, 1], '并列共胜');
});

test('非法动作抛错：阶段/鸟种/行/端', function () {
  const S = mk({ rows: [[1, 2, 3], [], [], []], hands: [[0, 0], []] });
  throws(function () { CB.applyAction(S, { type: 'END_TURN' }); }, '未出牌不能结束回合');
  throws(function () { CB.applyAction(S, { type: 'PLAY_SPECIES', species: 5, row: 0, side: 'L' }); }, '手上没有');
  throws(function () { CB.applyAction(S, { type: 'PLAY_SPECIES', species: 0, row: 4, side: 'L' }); }, '非法行');
  throws(function () { CB.applyAction(S, { type: 'PLAY_SPECIES', species: 0, row: 0, side: 'X' }); }, '非法端');
  throws(function () { CB.applyAction(S, { type: 'DRAW_TWO' }); }, '出牌前不能抽牌');
});

test('legalActions：按阶段给出合法动作', function () {
  const S = mk({ rows: [[1, 2, 3], [], [], []], hands: [[0, 0, 4], []] });
  const plays = CB.legalActions(S).filter(function (a) { return a.type === 'PLAY_SPECIES'; });
  eq(plays.length, 16, '2 种鸟 × 4 行 × 2 端');
  const S2 = mk({ phase: 'awaitDraw', hands: [[], []], rows: [[0, 1, 2], [], [], []] });
  const types = CB.legalActions(S2).map(function (a) { return a.type; }).sort();
  deepEq(types, ['DRAW_TWO', 'SKIP_DRAW']);
  const S3 = mk({ phase: 'flock', hands: [[0, 0, 0, 0, 0], []], rows: [[1, 2, 3], [], [], []] });
  const acts = CB.legalActions(S3);
  ok(acts.some(function (a) { return a.type === 'COMPLETE_FLOCK' && a.size === 'small'; }));
  ok(acts.some(function (a) { return a.type === 'COMPLETE_FLOCK' && a.size === 'big'; }));
  ok(acts.some(function (a) { return a.type === 'END_TURN'; }));
});

test('viewFor：隐藏其他玩家手牌、保留张数', function () {
  const S = mk({ hands: [[0, 1], [2, 3, 4]], rows: [[0, 1, 2], [], [], []] });
  const v = CB.viewFor(S, 1);
  eq(v.players[0].hand.length, 0);
  eq(v.players[0].handCount, 2);
  eq(v.players[1].hand.length, 3);
});

/* ---------- 随机策略自对弈：守恒 + 结束 ---------- */
function selfPlay(n, seed) {
  const names = [], ai = [];
  for (let i = 0; i < n; i++) { names.push('P' + i); ai.push(i > 0); }
  const S = CB.newGame({ names: names, ai: ai, seed: seed });
  let x = seed >>> 0 || 1;
  const rand = function () { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; };
  for (let step = 0; step < 30000; step++) {
    if (S.phase === 'over') break;
    assertConserved(S);
    eq(S.draw.length + S.discard.length >= 0, true);
    const acts = CB.legalActions(S);
    ok(acts.length > 0, '无合法动作 phase=' + S.phase);
    let a;
    if (S.phase === 'flock') {
      const flocks = acts.filter(function (x) { return x.type === 'COMPLETE_FLOCK'; });
      a = (flocks.length && rand() < 0.75) ? flocks[Math.floor(rand() * flocks.length)] : { type: 'END_TURN' };
    } else if (S.phase === 'awaitDraw') {
      a = rand() < 0.7 ? { type: 'DRAW_TWO' } : { type: 'SKIP_DRAW' };
    } else {
      a = acts[Math.floor(rand() * acts.length)];
    }
    CB.applyAction(S, a);
    if (S.phase !== 'refill') {
      S.rows.forEach(function (r) {
        ok(r.length > 0, '行不应为空');
        if (S.draw.length + S.discard.length > 0) ok(new Set(r.map(function (c) { return c.s; })).size >= 2, '行应至少 2 种');
      });
    }
  }
  eq(S.phase, 'over', n + ' 人自对弈应结束');
  assertConserved(S);
  ok(S.over && S.over.seats.length >= 1, '有胜者');
  return S;
}

test('自对弈：2–5 人全程守恒并正常结束', function () {
  [2, 3, 4, 5].forEach(function (n) {
    for (let k = 0; k < 3; k++) selfPlay(n, 1000 + n * 17 + k);
  });
});

test('AI 自对弈：动作合法、可正常结束（2–5 人）', function () {
  [2, 3, 4, 5].forEach(function (n) {
    const names = [], ai = [];
    for (let i = 0; i < n; i++) { names.push('P' + i); ai.push(true); }
    const S = CB.newGame({ names: names, ai: ai, seed: 4000 + n });
    let steps = 0;
    while (S.phase !== 'over' && steps++ < 5000) {
      const a = AI.chooseAction(S, S.cur);
      ok(a, 'AI 应返回动作 phase=' + S.phase);
      const legal = CB.legalActions(S).some(function (b) { return JSON.stringify(a) === JSON.stringify(b); });
      ok(legal, 'AI 动作应合法：' + JSON.stringify(a));
      CB.applyAction(S, a);
      assertConserved(S);
    }
    eq(S.phase, 'over', n + ' 人 AI 对局应结束');
    ok(S.over && S.over.seats.length >= 1);
  });
});

/* ---------- 汇总 ---------- */
console.log('PASS ' + pass + ' / FAIL ' + fails.length);
if (fails.length) {
  fails.forEach(function (f) { console.error('✗ ' + f); });
  process.exit(1);
}
