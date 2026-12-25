/* 贴我头上 · 纯逻辑单测（无第三方依赖）
 * 运行：node test-core.js */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sandbox = { window: {}, console: console };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, 'game.js'), 'utf8'), sandbox, { filename: 'game.js' });
vm.runInContext(fs.readFileSync(path.join(__dirname, 'words.js'), 'utf8'), sandbox, { filename: 'words.js' });
vm.runInContext(fs.readFileSync(path.join(__dirname, 'outbox.js'), 'utf8'), sandbox, { filename: 'outbox.js' });
const SOM = sandbox.window.SOM;
const SOM_WORDS = sandbox.window.SOM_WORDS;
const SOM_OUTBOX = sandbox.window.SOM_OUTBOX;

/* ---------- 迷你测试框架 ---------- */

let passed = 0;
const failures = [];
let group = '';

function section(name) {
  group = name;
}

function test(name, fn) {
  try {
    fn();
    passed++;
  } catch (err) {
    const msg = err && err.stack ? err.stack.split('\n').slice(0, 4).join('\n    ') : String(err);
    failures.push(`[${group}] ${name}\n    ${msg}`);
  }
}

function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => deepEqual(a[k], b[k]));
}

function show(v) {
  try {
    return JSON.stringify(v);
  } catch (e) {
    return String(v);
  }
}

function eq(actual, expected, msg) {
  if (!deepEqual(actual, expected)) {
    throw new Error(`${msg || 'eq'} → expected ${show(expected)}, got ${show(actual)}`);
  }
}

function ok(v, msg) {
  if (!v) throw new Error(`${msg || 'ok'} → expected truthy, got ${show(v)}`);
}

function notOk(v, msg) {
  if (v) throw new Error(`${msg || 'notOk'} → expected falsy, got ${show(v)}`);
}

/* ---------- 工具 ---------- */

const T0 = 1700000000000;

function seedRng(seed) {
  let s = (seed >>> 0) || 1;
  return function () {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function mk(opts) {
  opts = opts || {};
  const settings = Object.assign(
    { packId: 'animals', rounds: 3, turnTime: 60, lifeMode: false, lifeCount: 3, askMode: 'text' },
    opts.settings || {}
  );
  return SOM.createState({
    settings,
    seatNames: opts.seatNames || ['阿山', '小海'],
    pool: opts.pool,
    now: opts.now == null ? T0 : opts.now,
    rng: opts.rng || seedRng(opts.seed || 7),
  });
}

function enterAnswer(S, now, text) {
  const seat = S.turn.seat;
  const r = SOM.ask(S, seat, text || '我是动物吗？', now);
  eq(r.ok, true, 'ask ok');
  eq(SOM.hostTick(S, now), true, 'tick ask→answer');
  eq(S.turn.step, 'answer', 'step=answer');
  return seat;
}

function wrongWord(S, seat) {
  return S.racks[seat].find((w) => w !== S.cards[seat]);
}

function guessAndTick(S, seat, word, now) {
  eq(SOM.guess(S, seat, word, now), { ok: true }, 'guess ok');
  return SOM.hostTick(S, now);
}

function solveTurn(S, now) {
  const seat = enterAnswer(S, now);
  eq(guessAndTick(S, seat, S.cards[seat], now), true, 'tick guess');
  return seat;
}

/* ========== 1. 常量 / 校验 ========== */

section('常量与导出');

test('常量契约', () => {
  eq(SOM.SEAT_COLORS, ['#D9534F', '#3E7C59', '#4E8FA8', '#E9B949', '#9B6BB0', '#D98A4E', '#5B8C7A', '#8A6E52']);
  eq(SOM.ROUND_OPTIONS, [3, 5, 8]);
  eq(SOM.TURN_OPTIONS, [45, 60, 90]);
  eq(SOM.ANSWER_VALUES, ['yes', 'no', 'sorta', 'idk']);
  eq(SOM.ANSWER_LABELS, { yes: '是', no: '不是', sorta: '算吧', idk: '不知道' });
  eq(SOM.LIMITS, { NAME: 12, QUESTION: 40, RACK: 24, SEATS_MIN: 2, SEATS_MAX: 8 });
  eq(SOM.DEFAULT_SETTINGS, { packId: 'mixed', rounds: 5, turnTime: 60, lifeMode: false, lifeCount: 3, askMode: 'voice' });
  eq(SOM.SCORE, { HIT: 1, FIRST_BONUS: 1 });
});

test('API 完整导出', () => {
  const fns = ['validateName', 'validateQuestion', 'normalizeSettings', 'isVoiceMode', 'poolWords', 'dealRound',
    'createState', 'startNextRound', 'restartGame', 'setNextPack', 'ask', 'answer', 'passTurn', 'guess', 'setReady',
    'markDeparted', 'activeSeats', 'activeSolvers', 'canAnswer', 'hostNextRound', 'hostFinishMatch',
    'finish', 'hostTick', 'mergeState'];
  fns.forEach((k) => ok(typeof SOM[k] === 'function', k));
});

section('validateName');

test('昵称通过并去首尾空白', () => eq(SOM.validateName(' 阿山 '), { ok: true, name: '阿山' }));
test('昵称 12 码点通过', () => eq(SOM.validateName('一二三四五六七八九十一二').ok, true));
test('昵称 13 码点 TOO_LONG', () => eq(SOM.validateName('一二三四五六七八九十一二三'), { ok: false, error: 'TOO_LONG' }));
test('昵称 emoji 按码点计', () => {
  eq(SOM.validateName('😀'.repeat(12)).ok, true);
  eq(SOM.validateName('😀'.repeat(13)).error, 'TOO_LONG');
});
test('昵称空/纯空白/null EMPTY', () => {
  eq(SOM.validateName(''), { ok: false, error: 'EMPTY' });
  eq(SOM.validateName('   '), { ok: false, error: 'EMPTY' });
  eq(SOM.validateName(null), { ok: false, error: 'EMPTY' });
});

section('validateQuestion');

test('问题去首尾空白', () => eq(SOM.validateQuestion('  我是动物吗？  '), { ok: true, text: '我是动物吗？' }));
test('问题 40 码点通过', () => eq(SOM.validateQuestion('问'.repeat(40)).ok, true));
test('问题 41 码点 TOO_LONG', () => eq(SOM.validateQuestion('问'.repeat(41)), { ok: false, error: 'TOO_LONG' }));
test('问题 emoji 按码点计', () => {
  eq(SOM.validateQuestion('😀'.repeat(40)).ok, true);
  eq(SOM.validateQuestion('😀'.repeat(41)).error, 'TOO_LONG');
});
test('问题空/纯空白/null EMPTY', () => {
  eq(SOM.validateQuestion('   '), { ok: false, error: 'EMPTY' });
  eq(SOM.validateQuestion(null), { ok: false, error: 'EMPTY' });
});

section('normalizeSettings');

test('无参/空对象补默认值', () => {
  const def = { packId: 'mixed', rounds: 5, turnTime: 60, lifeMode: false, lifeCount: 3, askMode: 'voice' };
  eq(SOM.normalizeSettings(), def);
  eq(SOM.normalizeSettings({}), def);
});

test('合法值保留', () => {
  eq(SOM.normalizeSettings({ packId: 'fruits', rounds: 8, turnTime: 90, lifeMode: true, lifeCount: 4, askMode: 'voice' }),
    { packId: 'fruits', rounds: 8, turnTime: 90, lifeMode: true, lifeCount: 4, askMode: 'voice' });
  eq(SOM.normalizeSettings({ askMode: 'text' }).askMode, 'text');
});

test('非法值回落到默认', () => {
  eq(SOM.normalizeSettings({ packId: 'nope', rounds: 4, turnTime: 30, lifeMode: false, lifeCount: 0 }),
    { packId: 'mixed', rounds: 5, turnTime: 60, lifeMode: false, lifeCount: 3, askMode: 'voice' });
  eq(SOM.normalizeSettings({ rounds: '5', turnTime: '90' }),
    { packId: 'mixed', rounds: 5, turnTime: 90, lifeMode: false, lifeCount: 3, askMode: 'voice' });
  eq(SOM.normalizeSettings({ askMode: 'offline' }).askMode, 'voice');
});

test('每个词包 id 都被认可', () => {
  SOM_WORDS.packs.forEach((p) => {
    eq(SOM.normalizeSettings({ packId: p.id }).packId, p.id, p.id);
  });
});

test('不修改入参', () => {
  const patch = { packId: 'animals', rounds: 5 };
  SOM.normalizeSettings(patch);
  eq(patch, { packId: 'animals', rounds: 5 });
});

/* ========== 2. 词库 ========== */

section('poolWords / SOM_WORDS');

test('已知包去重词条非空', () => {
  const words = SOM.poolWords('animals');
  ok(Array.isArray(words));
  ok(words.length >= 24);
  eq(new Set(words).size, words.length);
  ok(words.indexOf('大象') >= 0);
  words.forEach((w) => ok(typeof w === 'string' && w.trim() === w && w.length > 0));
});

test('未知包返回 []', () => eq(SOM.poolWords('nope'), []));

test('mixed = 合并全部主题包去重', () => {
  const mixed = SOM.poolWords('mixed');
  const expected = [];
  const seen = new Set();
  SOM_WORDS.packs.forEach((p) => {
    if (p.id === 'mixed') return;
    p.words.forEach((w) => {
      if (!seen.has(w)) { seen.add(w); expected.push(w); }
    });
  });
  eq(mixed, expected);
  ok(mixed.length >= 100);
  eq(new Set(mixed).size, mixed.length);
});

test('poolWords 缺省视为 mixed', () => eq(SOM.poolWords(undefined), SOM.poolWords('mixed')));

test('词包顺序、数量与去重', () => {
  const ids = ['animals', 'kitchen', 'jobs', 'home', 'fruits', 'vehicles', 'school', 'sports', 'legends', 'toys', 'nature', 'mixed'];
  eq(SOM_WORDS.packs.map((p) => p.id), ids);
  const all = new Map();
  SOM_WORDS.packs.forEach((p) => {
    ok(p.name && p.icon && p.desc, p.id + ' meta');
    if (p.id === 'mixed') {
      eq(p.words, []);
      return;
    }
    ok(p.words.length >= 24 && p.words.length <= 40, p.id + ' count ' + p.words.length);
    eq(new Set(p.words).size, p.words.length, p.id + ' dup');
    p.words.forEach((w) => {
      const len = Array.from(w).length;
      ok(len >= 1 && len <= 4, p.id + ' len ' + w);
      notOk(all.has(w), p.id + ' 与 ' + all.get(w) + ' 重复：' + w);
      all.set(w, p.id);
    });
  });
  eq(ids[ids.length - 1], SOM_WORDS.packs[SOM_WORDS.packs.length - 1].id);
});

test('每包至少 24 词，mixed 合并 ≥100', () => {
  SOM_WORDS.packs.forEach((p) => {
    if (p.id === 'mixed') return;
    ok(SOM.poolWords(p.id).length >= 24, p.id);
  });
  ok(SOM.poolWords('mixed').length >= 100);
});

test('chips：通用 + 主题、≤40 字、返回新数组', () => {
  SOM_WORDS.packs.forEach((p) => {
    const c = SOM_WORDS.chips(p.id);
    ok(Array.isArray(c));
    ok(c.length >= 8, p.id + ' chips');
    if (p.id !== 'mixed') ok(c.length >= 11, p.id + ' theme chips');
    c.forEach((s) => {
      ok(typeof s === 'string' && s.length > 0);
      ok(Array.from(s).length <= 40);
    });
  });
  const g = SOM_WORDS.chips('nope');
  eq(g.length, 8);
  const a = SOM_WORDS.chips('animals');
  a.push('污染');
  ok(SOM_WORDS.chips('animals').indexOf('污染') < 0);
});

/* ========== 3. 发牌 / 开局 ========== */

section('createState / dealRound');

test('createState 初始字段', () => {
  const S = mk({ seatNames: ['阿山', '小海', '橙子'] });
  eq(S.schema, 1);
  eq(S.settings, { packId: 'animals', rounds: 3, turnTime: 60, lifeMode: false, lifeCount: 3, askMode: 'text' });
  eq(S.seatNames, ['阿山', '小海', '橙子']);
  eq(S.phase, 'playing');
  eq(S.gameNo, 1);
  eq(S.round, 1);
  eq(S.rev, 1);
  eq(S.scores, { 0: 0, 1: 0, 2: 0 });
  eq(S.history, []);
  eq(S.departed, []);
  eq(S.asks, {});
  eq(S.answers, {});
  eq(S.acts, {});
  eq(S.ready, {});
  eq(S.qCount, { 0: 0, 1: 0, 2: 0 });
  eq(S.solved, {});
  eq(S.out, {});
  eq(S.lives, { 0: 3, 1: 3, 2: 3 });
  eq(S.lastReveal, null);
  eq(S.roundResult, null);
  eq(S.result, null);
  eq(S.resultBy, null);
  eq(S.turn, { n: 1, seat: 0, step: 'ask', lastChance: false, question: '' });
  eq(S.deadline, T0 + 60000);
  eq(S.hostNow, T0);
  eq(S._ts, T0);
  eq(S._pushId, '0-' + T0 + '-1');
});

test('settings 经 normalizeSettings（非法回退）', () => {
  const S = mk({ settings: { packId: 'nope', rounds: 7, turnTime: 10 } });
  eq(S.settings, { packId: 'mixed', rounds: 5, turnTime: 60, lifeMode: false, lifeCount: 3, askMode: 'text' });
  eq(S.deadline, T0 + 60000);
});

test('turnTime 使用 settings', () => {
  const S = mk({ settings: { turnTime: 45 } });
  eq(S.deadline, T0 + 45000);
});

test('生命模式 lives 初始化为 lifeCount', () => {
  const S = mk({ settings: { lifeMode: true, lifeCount: 4 } });
  eq(S.lives, { 0: 4, 1: 4 });
});

test('发牌：牌互异、牌架 24 张互异且含自己牌、独立生成', () => {
  [2, 3, 5, 8].forEach((n) => {
    for (let seed = 1; seed <= 6; seed++) {
      const names = Array.from({ length: n }, (_, i) => '玩家' + i);
      const S = mk({ seatNames: names, seed });
      const pool = SOM.poolWords('animals');
      const poolSet = new Set(pool);
      const cardList = [];
      for (let i = 0; i < n; i++) {
        const c = S.cards[i];
        ok(poolSet.has(c), 'card in pool');
        cardList.push(c);
        eq(S.racks[i].length, 24);
        eq(new Set(S.racks[i]).size, 24);
        ok(S.racks[i].indexOf(c) >= 0, 'rack contains own card');
        S.racks[i].forEach((w) => ok(poolSet.has(w)));
      }
      eq(new Set(cardList).size, n);
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) ok(S.racks[i] !== S.racks[j], 'rack ref distinct');
      }
    }
  });
});

test('词池 < 24 时牌架张数 = 去重词池数，仍含自己牌且互异', () => {
  const pool = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  const S = mk({ seatNames: ['a', 'b', 'c'], pool });
  for (let i = 0; i < 3; i++) {
    eq(S.racks[i].length, 10);
    eq(new Set(S.racks[i]).size, 10);
    ok(S.racks[i].indexOf(S.cards[i]) >= 0);
    S.racks[i].forEach((w) => ok(pool.indexOf(w) >= 0));
  }
  eq(new Set([S.cards[0], S.cards[1], S.cards[2]]).size, 3);
});

test('词池先去重再分配', () => {
  const S = mk({ seatNames: ['a', 'b'], pool: ['甲', '乙', '甲', '丙', '丁', '乙', ' '] });
  eq(S.racks[0].length, 4);
  eq(S.racks[1].length, 4);
  eq(new Set(S.racks[0]).size, 4);
});

test('词池不足座位数抛错', () => {
  let threw = false;
  try { mk({ seatNames: ['a', 'b', 'c'], pool: ['甲', '乙'] }); } catch (e) { threw = true; }
  ok(threw);
});

test('座位数边界 2..8', () => {
  let threw1 = false;
  try { mk({ seatNames: ['a'] }); } catch (e) { threw1 = true; }
  ok(threw1, '1 seat throws');
  let threw2 = false;
  try { mk({ seatNames: ['1', '2', '3', '4', '5', '6', '7', '8', '9'] }); } catch (e) { threw2 = true; }
  ok(threw2, '9 seats throws');
  const S = mk({ seatNames: ['1', '2', '3', '4', '5', '6', '7', '8'], seed: 3 });
  eq(S.seatNames.length, 8);
  eq(S.racks[7].length, 24);
});

test('同种子确定性', () => {
  const a = mk({ seed: 42 });
  const b = mk({ seed: 42 });
  eq(a.cards, b.cards);
  eq(a.racks, b.racks);
  const c = mk({ seed: 43 });
  ok(JSON.stringify(a.cards) !== JSON.stringify(c.cards) || JSON.stringify(a.racks) !== JSON.stringify(c.racks));
});

test('dealRound 返回 S 并重置本局字段（保留累计/离席过滤）', () => {
  const S = mk({ seed: 5 });
  S.asks = { 0: { n: 1, text: 'q', at: 1 } };
  S.answers = { 1: { n: 1, value: 'yes', at: 1 } };
  S.acts = { 0: { n: 1, type: 'pass', at: 1 } };
  S.ready = { 0: { on: true, at: 1 } };
  S.qCount = { 0: 3, 1: 2 };
  S.solved = { 0: { word: 'x', order: 1 } };
  S.out = { 1: { at: 1 } };
  S.lives = { 0: 1, 1: 2 };
  S.lastReveal = { n: 1, seat: 0, type: 'correct', word: 'x', at: 1 };
  S.roundResult = { round: 1 };
  S.phase = 'roundend';
  S.scores = { 0: 2, 1: 1 };
  S.history = [{ round: 1 }];
  S.departed = [1, 99, 1];
  S.gameNo = 2;
  S.round = 4;
  const ret = SOM.dealRound(S, SOM.poolWords('animals'), T0 + 1000, seedRng(11));
  eq(ret, S);
  eq(S.asks, {});
  eq(S.answers, {});
  eq(S.acts, {});
  eq(S.ready, {});
  eq(S.qCount, { 0: 0, 1: 0 });
  eq(S.solved, {});
  eq(S.out, {});
  eq(S.lives, { 0: 3, 1: 3 });
  eq(S.lastReveal, null);
  eq(S.roundResult, null);
  eq(S.phase, 'playing');
  eq(S.departed, [1]);
  eq(S.gameNo, 2);
  eq(S.round, 4);
  eq(S.scores, { 0: 2, 1: 1 });
  eq(S.history, [{ round: 1 }]);
  eq(S.turn, { n: 1, seat: 0, step: 'ask', lastChance: false, question: '' });
  eq(S.deadline, T0 + 1000 + 60000);
  eq(S.hostNow, T0 + 1000);
  eq(new Set([S.racks[0][0], S.racks[1][0]]).size <= 2, true);
  ok(S.racks[0].indexOf(S.cards[0]) >= 0);
  ok(S.racks[1].indexOf(S.cards[1]) >= 0);
});

/* ========== 4. ask / answer / passTurn / guess 校验 ========== */

section('ask');

test('ask 非行动者被拒', () => {
  const S = mk();
  eq(SOM.ask(S, 1, '问题', T0 + 1), { ok: false, error: 'NOT_YOUR_TURN' });
  eq(S.asks, {});
});

test('ask 空/纯空白/超长被拒', () => {
  const S = mk();
  eq(SOM.ask(S, 0, '   ', T0 + 1), { ok: false, error: 'EMPTY' });
  eq(SOM.ask(S, 0, '问'.repeat(41), T0 + 1), { ok: false, error: 'TOO_LONG' });
  eq(S.asks, {});
});

test('ask 通过：去首尾空白，写 asks，不直接改阶段', () => {
  const S = mk();
  const text = '问'.repeat(40);
  eq(SOM.ask(S, 0, '  ' + text + '  ', T0 + 5), { ok: true, text });
  eq(S.asks[0], { n: 1, text, at: T0 + 5 });
  eq(S.turn.step, 'ask');
  eq(S.qCount[0], 0);
});

test('ask → hostTick 进入 answer：qCount++、question 落库、deadline 重置、hostNow 更新', () => {
  const S = mk();
  SOM.ask(S, 0, '我是动物吗？', T0 + 1000);
  eq(SOM.hostTick(S, T0 + 2000), true);
  eq(S.turn.step, 'answer');
  eq(S.turn.question, '我是动物吗？');
  eq(S.qCount[0], 1);
  eq(S.deadline, T0 + 2000 + 60000);
  eq(S.hostNow, T0 + 2000);
  eq(SOM.hostTick(S, T0 + 2000), false, '重复 tick');
  eq(S.qCount[0], 1, 'qCount 不重复递增');
});

test('answer 阶段不可再 ask', () => {
  const S = mk();
  enterAnswer(S, T0);
  eq(SOM.ask(S, 0, '再问', T0 + 1), { ok: false, error: 'WRONG_STEP' });
});

test('ask 非 playing 被拒', () => {
  const S = mk();
  SOM.finish(S, 'giveup', 0, T0 + 1);
  eq(SOM.ask(S, 0, '问', T0 + 2), { ok: false, error: 'NOT_PLAYING' });
});

test('ask 离席被拒', () => {
  const S = mk();
  SOM.markDeparted(S, 0, T0 + 1);
  eq(SOM.ask(S, 0, '问', T0 + 2), { ok: false, error: 'DEPARTED' });
});

section('answer');

test('ask 阶段 answer 被拒 WRONG_STEP', () => {
  const S = mk();
  eq(SOM.answer(S, 1, 'yes', T0 + 1), { ok: false, error: 'WRONG_STEP' });
});

test('行动者不能 answer', () => {
  const S = mk();
  enterAnswer(S, T0);
  eq(SOM.answer(S, 0, 'yes', T0 + 1), { ok: false, error: 'NOT_ANSWERER' });
});

test('非法 answer 值被拒', () => {
  const S = mk();
  enterAnswer(S, T0);
  eq(SOM.answer(S, 1, 'maybe', T0 + 1), { ok: false, error: 'BAD_VALUE' });
  eq(S.answers[1], undefined);
});

test('answer 合法并可改选（覆盖写）', () => {
  const S = mk();
  enterAnswer(S, T0);
  eq(SOM.answer(S, 1, 'yes', T0 + 10), { ok: true });
  eq(S.answers[1], { n: 1, value: 'yes', at: T0 + 10 });
  eq(SOM.answer(S, 1, 'no', T0 + 20), { ok: true });
  eq(S.answers[1], { n: 1, value: 'no', at: T0 + 20 });
  eq(SOM.answer(S, 1, 'sorta', T0 + 30).ok, true);
  eq(S.answers[1].value, 'sorta');
  eq(SOM.answer(S, 1, 'idk', T0 + 40).ok, true);
  eq(S.answers[1].value, 'idk');
});

test('answer 离席被拒', () => {
  const S = mk();
  enterAnswer(S, T0);
  SOM.markDeparted(S, 1, T0 + 5);
  eq(S.answers[1], undefined);
  eq(SOM.answer(S, 1, 'yes', T0 + 6), { ok: false, error: 'DEPARTED' });
});

test('2 人局：仅 1 人可回答', () => {
  const S = mk();
  enterAnswer(S, T0);
  eq(SOM.canAnswer(S, 1), true);
  eq(SOM.canAnswer(S, 0), false);
  eq(SOM.answer(S, 1, 'yes', T0 + 1).ok, true);
});

test('8 人局：7 人可回答，未答齐不阻塞行动者', () => {
  const S = mk({ seatNames: ['1', '2', '3', '4', '5', '6', '7', '8'] });
  enterAnswer(S, T0);
  for (let i = 1; i < 8; i++) {
    eq(SOM.canAnswer(S, i), true);
    eq(SOM.answer(S, i, 'yes', T0 + i).ok, true);
  }
  eq(SOM.canAnswer(S, 0), false);
  eq(SOM.passTurn(S, 0, T0 + 100), { ok: true });
  eq(SOM.hostTick(S, T0 + 100), true);
  eq(S.turn, { n: 2, seat: 1, step: 'ask', lastChance: false, question: '' });
});

test('canAnswer：ask 阶段 false；solved/out 仍可回答；departed false', () => {
  const S = mk({ seatNames: ['a', 'b', 'c'] });
  eq(SOM.canAnswer(S, 1), false);
  solveTurn(S, T0); // seat0 solved → turn seat1
  enterAnswer(S, T0 + 100); // seat1 正在提问
  eq(SOM.canAnswer(S, 0), true, 'solved 仍可回答');
  eq(SOM.answer(S, 0, 'yes', T0 + 110).ok, true);
  eq(SOM.canAnswer(S, 1), false, '行动者不可答');
  eq(SOM.canAnswer(S, 2), true);
  SOM.markDeparted(S, 2, T0 + 120);
  eq(SOM.canAnswer(S, 2), false);
  eq(SOM.canAnswer(S, 9), false);
});

section('passTurn / guess 校验');

test('passTurn 非行动者被拒', () => {
  const S = mk();
  eq(SOM.passTurn(S, 1, T0 + 1), { ok: false, error: 'NOT_YOUR_TURN' });
  eq(S.acts, {});
});

test('passTurn ask 阶段写入并推进下一位', () => {
  const S = mk();
  eq(SOM.passTurn(S, 0, T0 + 5), { ok: true });
  eq(S.acts[0], { n: 1, type: 'pass', at: T0 + 5 });
  eq(S.turn.step, 'ask');
  eq(SOM.hostTick(S, T0 + 10), true);
  eq(S.turn, { n: 2, seat: 1, step: 'ask', lastChance: false, question: '' });
  eq(S.deadline, T0 + 10 + 60000);
  eq(S.hostNow, T0 + 10);
});

test('passTurn answer 阶段推进下一位', () => {
  const S = mk();
  enterAnswer(S, T0);
  eq(SOM.passTurn(S, 0, T0 + 100), { ok: true });
  eq(S.acts[0], { n: 1, type: 'pass', at: T0 + 100 });
  eq(SOM.hostTick(S, T0 + 100), true);
  eq(S.turn, { n: 2, seat: 1, step: 'ask', lastChance: false, question: '' });
});

test('passTurn 离席被拒', () => {
  const S = mk();
  SOM.markDeparted(S, 0, T0 + 1);
  eq(SOM.passTurn(S, 0, T0 + 2), { ok: false, error: 'DEPARTED' });
});

test('未提问可直接猜（ask 阶段），questions 记为 0', () => {
  const S = mk();
  eq(SOM.guess(S, 0, S.cards[0], T0 + 1), { ok: true });
  eq(S.acts[0], { n: 1, type: 'guess', word: S.cards[0], at: T0 + 1 });
  eq(S.turn.step, 'ask');
  eq(S.solved, {});
  eq(SOM.hostTick(S, T0 + 1), true);
  eq(S.solved[0].word, S.cards[0]);
  eq(S.solved[0].questions, 0);
  eq(SOM.activeSolvers(S), [1]);
});

test('未提问直接猜错（ask 阶段）也正常判定并轮转', () => {
  const S = mk();
  const wrong = wrongWord(S, 0);
  eq(SOM.guess(S, 0, wrong, T0 + 1), { ok: true });
  eq(SOM.hostTick(S, T0 + 1), true);
  ok(S.out[0], '应出局');
  eq(S.lastReveal.type, 'wrong');
  eq(S.lastReveal.guess, wrong);
  eq(S.turn.seat, 1);
});

test('非行动者猜被拒 NOT_YOUR_TURN', () => {
  const S = mk();
  enterAnswer(S, T0);
  eq(SOM.guess(S, 1, S.cards[0], T0 + 2), { ok: false, error: 'NOT_YOUR_TURN' });
});

test('猜不在牌架的词被拒 NOT_IN_RACK', () => {
  const S = mk();
  enterAnswer(S, T0);
  const notIn = SOM.poolWords('animals').find((w) => S.racks[0].indexOf(w) < 0);
  ok(notIn, '存在不在牌架的词');
  eq(SOM.guess(S, 0, notIn, T0 + 2), { ok: false, error: 'NOT_IN_RACK' });
  eq(S.acts, {});
});

test('guess 离席被拒 DEPARTED', () => {
  const S = mk();
  SOM.markDeparted(S, 0, T0 + 1);
  eq(SOM.guess(S, 0, S.cards[0], T0 + 2), { ok: false, error: 'DEPARTED' });
});

test('合法 guess 只写 acts 不直接推进', () => {
  const S = mk();
  enterAnswer(S, T0);
  const card = S.cards[0];
  eq(SOM.guess(S, 0, card, T0 + 50), { ok: true });
  eq(S.acts[0], { n: 1, type: 'guess', word: card, at: T0 + 50 });
  eq(S.turn.step, 'answer');
  eq(S.solved, {});
  eq(S.out, {});
  eq(S.lastReveal, null);
});

/* ========== 5. 判定 / 计分 ========== */

section('猜中 / 猜错 / 轮转');

test('猜中（标准）：solved 字段、lastReveal、轮转与 lastChance', () => {
  const S = mk();
  const seat = enterAnswer(S, T0);
  const card = S.cards[seat];
  eq(guessAndTick(S, seat, card, T0 + 100), true);
  eq(S.solved[0], { word: card, turnN: 1, questions: 1, order: 1, at: T0 + 100 });
  eq(S.lastReveal, { n: 1, seat: 0, type: 'correct', word: card, at: T0 + 100 });
  eq(S.out, {});
  eq(SOM.activeSolvers(S), [1]);
  eq(S.turn, { n: 2, seat: 1, step: 'ask', lastChance: true, question: '' });
  eq(S.deadline, T0 + 100 + 60000);
  eq(S.hostNow, T0 + 100);
  eq(SOM.hostTick(S, T0 + 100), false, '重复 tick 幂等');
  eq(S.solved[0].order, 1);
  eq(S.turn.n, 2);
});

test('猜错（标准模式）：out、lastReveal、轮转', () => {
  const S = mk();
  const seat = enterAnswer(S, T0);
  const wrong = wrongWord(S, seat);
  eq(guessAndTick(S, seat, wrong, T0 + 200), true);
  eq(S.out[0], { at: T0 + 200 });
  eq(S.solved, {});
  eq(S.lastReveal, { n: 1, seat: 0, type: 'wrong', guess: wrong, answer: S.cards[0], at: T0 + 200 });
  eq(SOM.activeSolvers(S), [1]);
  eq(S.turn, { n: 2, seat: 1, step: 'ask', lastChance: true, question: '' });
});

test('标准模式出局者不再获得回合但仍可回答', () => {
  const S = mk({ seatNames: ['a', 'b', 'c'] });
  enterAnswer(S, T0);
  guessAndTick(S, 0, wrongWord(S, 0), T0 + 100);
  eq(S.turn, { n: 2, seat: 1, step: 'ask', lastChance: false, question: '' });
  enterAnswer(S, T0 + 200);
  eq(SOM.canAnswer(S, 0), true);
  eq(SOM.answer(S, 0, 'yes', T0 + 300).ok, true);
  eq(SOM.passTurn(S, 1, T0 + 400).ok, true);
  eq(SOM.hostTick(S, T0 + 400), true);
  eq(S.turn, { n: 3, seat: 2, step: 'ask', lastChance: false, question: '' });
});

test('非法猜测词（不在牌架）：忽略并等待，超时后代 pass', () => {
  const S = mk();
  enterAnswer(S, T0); // deadline T0+60000
  S.acts[0] = { n: 1, type: 'guess', word: '不存在的词', at: T0 + 10 };
  eq(SOM.hostTick(S, T0 + 20), false);
  eq(S.turn.step, 'answer');
  eq(S.turn.n, 1);
  eq(S.lastReveal, null);
  eq(S.out, {});
  eq(S.solved, {});
  eq(SOM.hostTick(S, T0 + 59999), false);
  eq(SOM.hostTick(S, T0 + 60000), true);
  eq(S.turn, { n: 2, seat: 1, step: 'ask', lastChance: false, question: '' });
});

test('生命模式：猜错扣气球 3→2→1→0 才出局', () => {
  const S = mk({ settings: { lifeMode: true } });
  eq(S.lives, { 0: 3, 1: 3 });
  const w0 = wrongWord(S, 0);

  // 第 1 次猜错：3 → 2
  enterAnswer(S, T0);
  guessAndTick(S, 0, w0, T0 + 100);
  eq(S.lives[0], 2);
  eq(S.out, {});
  eq(S.solved, {});
  eq(S.lastReveal, { n: 1, seat: 0, type: 'wrong', guess: w0, answer: S.cards[0], at: T0 + 100 });
  eq(SOM.activeSolvers(S), [0, 1]);
  eq(S.turn, { n: 2, seat: 1, step: 'ask', lastChance: false, question: '' });

  // seat1 跳过，回到 seat0（仍有生命，可再获回合）
  SOM.passTurn(S, 1, T0 + 200);
  SOM.hostTick(S, T0 + 200);
  eq(S.turn, { n: 3, seat: 0, step: 'ask', lastChance: false, question: '' });

  // 第 2 次猜错：2 → 1
  enterAnswer(S, T0 + 300);
  guessAndTick(S, 0, w0, T0 + 400);
  eq(S.lives[0], 1);
  eq(S.out, {});
  eq(SOM.activeSolvers(S), [0, 1]);
  eq(S.qCount[0], 2);
  eq(S.turn.seat, 1);

  SOM.passTurn(S, 1, T0 + 500);
  SOM.hostTick(S, T0 + 500);
  eq(S.turn, { n: 5, seat: 0, step: 'ask', lastChance: false, question: '' });

  // 第 3 次猜错：1 → 0，出局
  enterAnswer(S, T0 + 600);
  guessAndTick(S, 0, w0, T0 + 700);
  eq(S.lives[0], 0);
  eq(S.out[0], { at: T0 + 700 });
  eq(S.lives[1], 3);
  eq(SOM.activeSolvers(S), [1]);
  eq(S.turn, { n: 6, seat: 1, step: 'ask', lastChance: true, question: '' });

  // seat1 猜中 → 全员结束 clear
  enterAnswer(S, T0 + 800);
  guessAndTick(S, 1, S.cards[1], T0 + 900);
  eq(S.phase, 'roundend');
  eq(S.roundResult.reason, 'clear');
  eq(S.roundResult.rows, [
    { seat: 0, word: S.cards[0], status: 'out', questions: 3, pts: 0 },
    { seat: 1, word: S.cards[1], status: 'solved', questions: 1, pts: 2 },
  ]);
  eq(S.scores, { 0: 0, 1: 2 });
  eq(S.roundResult.crown, 1);
  eq(S.roundResult.awards, { fastest: 1, fewest: [1] });
});

test('生命模式：猜错后仍可猜中', () => {
  const S = mk({ settings: { lifeMode: true } });
  enterAnswer(S, T0);
  guessAndTick(S, 0, wrongWord(S, 0), T0 + 50);
  eq(S.lives[0], 2);
  SOM.passTurn(S, 1, T0 + 60);
  SOM.hostTick(S, T0 + 60);
  eq(S.turn.seat, 0);
  enterAnswer(S, T0 + 70);
  guessAndTick(S, 0, S.cards[0], T0 + 80);
  eq(S.solved[0].order, 1);
  eq(S.solved[0].questions, 2);
});

section('最后机会 / 结算条件');

test('单求解者时 lastChance=true；pass 结束原因 lastChancePass', () => {
  const S = mk();
  solveTurn(S, T0);
  eq(S.turn, { n: 2, seat: 1, step: 'ask', lastChance: true, question: '' });
  eq(SOM.passTurn(S, 1, T0 + 200), { ok: true });
  eq(SOM.hostTick(S, T0 + 200), true);
  eq(S.phase, 'roundend');
  eq(S.turn, null);
  eq(S.deadline, null);
  eq(S.ready, {});
  eq(S.roundResult.round, 1);
  eq(S.roundResult.endedAt, T0 + 200);
  eq(S.roundResult.reason, 'lastChancePass');
  eq(S.roundResult.rows, [
    { seat: 0, word: S.cards[0], status: 'solved', questions: 1, pts: 2 },
    { seat: 1, word: S.cards[1], status: 'unsolved', questions: 0, pts: 0 },
  ]);
  eq(S.roundResult.awards, { fastest: 0, fewest: [0] });
  eq(S.roundResult.crown, 0);
  eq(S.scores, { 0: 2, 1: 0 });
  eq(S.history.length, 1);
  eq(S.history[0], S.roundResult);
});

test('最后机会：超时同样 lastChancePass', () => {
  const S = mk();
  solveTurn(S, T0);
  const dl = S.deadline;
  eq(SOM.hostTick(S, dl - 1), false);
  eq(SOM.hostTick(S, dl), true);
  eq(S.phase, 'roundend');
  eq(S.roundResult.reason, 'lastChancePass');
});

test('最后机会：猜错标准出局 -> clear 结算', () => {
  const S = mk();
  solveTurn(S, T0);
  enterAnswer(S, T0 + 50);
  guessAndTick(S, 1, wrongWord(S, 1), T0 + 100);
  eq(S.phase, 'roundend');
  eq(S.roundResult.reason, 'clear');
  eq(S.roundResult.rows, [
    { seat: 0, word: S.cards[0], status: 'solved', questions: 1, pts: 2 },
    { seat: 1, word: S.cards[1], status: 'out', questions: 1, pts: 0 },
  ]);
  eq(S.scores, { 0: 2, 1: 0 });
  eq(S.roundResult.crown, 0);
});

test('最后机会：生命模式猜错仍有生命 -> 同一人新回合仍 lastChance', () => {
  const S = mk({ settings: { lifeMode: true } });
  solveTurn(S, T0);
  eq(S.turn.lastChance, true);
  enterAnswer(S, T0 + 50);
  guessAndTick(S, 1, wrongWord(S, 1), T0 + 100);
  eq(S.lives[1], 2);
  eq(S.out, {});
  eq(SOM.activeSolvers(S), [1]);
  eq(S.turn, { n: 3, seat: 1, step: 'ask', lastChance: true, question: '' });
  eq(SOM.passTurn(S, 1, T0 + 150).ok, true);
  eq(SOM.hostTick(S, T0 + 150), true);
  eq(S.phase, 'roundend');
  eq(S.roundResult.reason, 'lastChancePass');
});

test('所有求解者猜中后 clear 结算', () => {
  const S = mk();
  solveTurn(S, T0);
  enterAnswer(S, T0 + 100);
  guessAndTick(S, 1, S.cards[1], T0 + 200);
  eq(S.phase, 'roundend');
  eq(S.roundResult.reason, 'clear');
  eq(S.roundResult.rows, [
    { seat: 0, word: S.cards[0], status: 'solved', questions: 1, pts: 2 },
    { seat: 1, word: S.cards[1], status: 'solved', questions: 1, pts: 1 },
  ]);
  eq(S.roundResult.awards, { fastest: 0, fewest: [0, 1] });
  eq(S.roundResult.crown, 0);
  eq(S.scores, { 0: 2, 1: 1 });
});

test('3 人：首个+2 其他+1 未猜中 0；fewest 并列；crown=首个猜中者', () => {
  const S = mk({ seatNames: ['a', 'b', 'c'] });
  solveTurn(S, T0);
  eq(S.turn, { n: 2, seat: 1, step: 'ask', lastChance: false, question: '' });
  solveTurn(S, T0 + 100);
  eq(S.turn, { n: 3, seat: 2, step: 'ask', lastChance: true, question: '' });
  eq(S.solved[0].order, 1);
  eq(S.solved[1].order, 2);
  eq(SOM.passTurn(S, 2, T0 + 200).ok, true);
  eq(SOM.hostTick(S, T0 + 200), true);
  eq(S.phase, 'roundend');
  eq(S.roundResult.reason, 'lastChancePass');
  eq(S.roundResult.rows, [
    { seat: 0, word: S.cards[0], status: 'solved', questions: 1, pts: 2 },
    { seat: 1, word: S.cards[1], status: 'solved', questions: 1, pts: 1 },
    { seat: 2, word: S.cards[2], status: 'unsolved', questions: 0, pts: 0 },
  ]);
  eq(S.roundResult.awards, { fastest: 0, fewest: [0, 1] });
  eq(S.roundResult.crown, 0);
  eq(S.scores, { 0: 2, 1: 1, 2: 0 });
});

test('fewest 只列提问最少的猜中者', () => {
  const S = mk({ seatNames: ['a', 'b', 'c'] });
  solveTurn(S, T0); // seat0 solved (q1, order1), turn seat1 n2
  SOM.passTurn(S, 1, T0 + 10); SOM.hostTick(S, T0 + 10); // seat2 n3
  SOM.passTurn(S, 2, T0 + 20); SOM.hostTick(S, T0 + 20); // seat1 n4
  enterAnswer(S, T0 + 30); // seat1 q1
  SOM.passTurn(S, 1, T0 + 40); SOM.hostTick(S, T0 + 40); // seat2 n5
  SOM.passTurn(S, 2, T0 + 50); SOM.hostTick(S, T0 + 50); // seat1 n6
  enterAnswer(S, T0 + 60); // seat1 q2
  guessAndTick(S, 1, S.cards[1], T0 + 70); // seat1 solved order2, seat2 lastChance
  eq(S.turn, { n: 7, seat: 2, step: 'ask', lastChance: true, question: '' });
  SOM.passTurn(S, 2, T0 + 80); SOM.hostTick(S, T0 + 80);
  eq(S.phase, 'roundend');
  eq(S.qCount[1], 2);
  eq(S.roundResult.rows[1].questions, 2);
  eq(S.roundResult.awards, { fastest: 0, fewest: [0] });
  eq(S.roundResult.crown, 0);
});

test('无人猜中：全员 0 分、无奖项、crown null', () => {
  const S = mk();
  enterAnswer(S, T0);
  guessAndTick(S, 0, wrongWord(S, 0), T0 + 100);
  enterAnswer(S, T0 + 200);
  guessAndTick(S, 1, wrongWord(S, 1), T0 + 300);
  eq(S.phase, 'roundend');
  eq(S.roundResult.reason, 'clear');
  eq(S.roundResult.rows, [
    { seat: 0, word: S.cards[0], status: 'out', questions: 1, pts: 0 },
    { seat: 1, word: S.cards[1], status: 'out', questions: 1, pts: 0 },
  ]);
  eq(S.roundResult.awards, { fastest: null, fewest: [] });
  eq(S.roundResult.crown, null);
  eq(S.scores, { 0: 0, 1: 0 });
});

test('无人猜中且最后机会 pass：0 分无奖项', () => {
  const S = mk({ seatNames: ['a', 'b', 'c'] });
  SOM.passTurn(S, 0, T0 + 1); SOM.hostTick(S, T0 + 1); // seat1 n2
  SOM.passTurn(S, 1, T0 + 2); SOM.hostTick(S, T0 + 2); // seat2 n3 lastChance false
  eq(S.turn.lastChance, false);
  SOM.passTurn(S, 2, T0 + 3); SOM.hostTick(S, T0 + 3); // seat0 n4 (3 solvers → false)
  eq(S.turn.seat, 0);
  eq(S.turn.lastChance, false);
  // 直接让 seat0 猜错出局 → 剩下 1,2；再依次 pass 循环；改为：seat0 猜错 -> 2 solvers
  enterAnswer(S, T0 + 10);
  guessAndTick(S, 0, wrongWord(S, 0), T0 + 20); // seat0 out → turn seat1 n5 lastChance false
  eq(S.turn.seat, 1);
  SOM.passTurn(S, 1, T0 + 30); SOM.hostTick(S, T0 + 30); // seat2 n6
  enterAnswer(S, T0 + 40);
  guessAndTick(S, 2, wrongWord(S, 2), T0 + 50); // seat2 out → activeSolvers [1] -> seat1 n7 lastChance true
  eq(S.turn, { n: 7, seat: 1, step: 'ask', lastChance: true, question: '' });
  SOM.passTurn(S, 1, T0 + 60); SOM.hostTick(S, T0 + 60);
  eq(S.phase, 'roundend');
  eq(S.roundResult.reason, 'lastChancePass');
  eq(S.roundResult.crown, null);
  eq(S.roundResult.awards, { fastest: null, fewest: [] });
  eq(S.scores, { 0: 0, 1: 0, 2: 0 });
  eq(S.roundResult.rows.map((r) => r.status), ['out', 'unsolved', 'out']);
});

section('下一求解者轮转');

test('跳过 solved / departed，找到下一位活跃求解者', () => {
  const S = mk({ seatNames: ['a', 'b', 'c', 'd'] });
  SOM.markDeparted(S, 1, T0 + 1);
  enterAnswer(S, T0 + 5);
  guessAndTick(S, 0, wrongWord(S, 0), T0 + 10); // 0 out，跳过离席 1 -> seat2 n2
  eq(S.turn, { n: 2, seat: 2, step: 'ask', lastChance: false, question: '' });
  enterAnswer(S, T0 + 20);
  guessAndTick(S, 2, S.cards[2], T0 + 30); // seat2 solved，剩 seat3 -> 跳过 solved 0 / departed 1
  eq(S.turn, { n: 3, seat: 3, step: 'ask', lastChance: true, question: '' });
  SOM.passTurn(S, 3, T0 + 40);
  SOM.hostTick(S, T0 + 40);
  eq(S.phase, 'roundend');
  eq(S.roundResult.reason, 'lastChancePass');
  eq(S.roundResult.rows.map((r) => r.seat), [0, 2, 3]);
  eq(S.roundResult.crown, 2);
  eq(S.scores, { 0: 0, 1: 0, 2: 2, 3: 0 });
});

test('循环轮转跳过出局者', () => {
  const S = mk({ seatNames: ['a', 'b', 'c'] });
  enterAnswer(S, T0);
  guessAndTick(S, 0, wrongWord(S, 0), T0 + 10); // 0 out -> seat1 n2
  eq(S.turn.seat, 1);
  eq(S.turn.lastChance, false);
  SOM.passTurn(S, 1, T0 + 20); SOM.hostTick(S, T0 + 20); // seat2 n3
  eq(S.turn.seat, 2);
  SOM.passTurn(S, 2, T0 + 30); SOM.hostTick(S, T0 + 30); // wrap 跳过 out 0 -> seat1 n4
  eq(S.turn, { n: 4, seat: 1, step: 'ask', lastChance: false, question: '' });
});

test('循环轮转跳过 solved（行动者离席后推进）', () => {
  const S = mk({ seatNames: ['a', 'b', 'c'] });
  solveTurn(S, T0); // 0 solved -> seat1 n2
  SOM.passTurn(S, 1, T0 + 10); SOM.hostTick(S, T0 + 10); // seat2 n3
  eq(S.turn.seat, 2);
  SOM.markDeparted(S, 2, T0 + 20); // 当前行动者离席
  eq(SOM.hostTick(S, T0 + 30), true); // 从 2 循环：跳过 solved 0 -> seat1 n4
  eq(S.turn, { n: 4, seat: 1, step: 'ask', lastChance: true, question: '' });
});

/* ========== 6. 阶段迁移 / 多局 / 终局 ========== */

section('setReady / 多局 / 终局');

test('setReady 仅 roundend/finished 可调用，且校验在座', () => {
  const S = mk({ seatNames: ['a', 'b', 'c'] });
  eq(SOM.setReady(S, 0, true, T0 + 1), { ok: false, error: 'WRONG_PHASE' });
  solveTurn(S, T0); // 0 solved -> seat1
  solveTurn(S, T0 + 10); // 1 solved -> seat2 lastChance
  SOM.passTurn(S, 2, T0 + 20);
  SOM.hostTick(S, T0 + 20);
  eq(S.phase, 'roundend');
  eq(SOM.setReady(S, 0, true, T0 + 200), { ok: true, on: true });
  eq(S.ready[0], { on: true, at: T0 + 200 });
  eq(SOM.setReady(S, 1, false, T0 + 210), { ok: true, on: false });
  eq(S.ready[1], { on: false, at: T0 + 210 });
  eq(SOM.setReady(S, 5, true, T0 + 220), { ok: false, error: 'NOT_ACTIVE' });
  SOM.markDeparted(S, 2, T0 + 230);
  eq(SOM.setReady(S, 2, true, T0 + 240), { ok: false, error: 'NOT_ACTIVE' });
  eq(SOM.hostTick(S, T0 + 250), false, '未全员 ready');
  eq(S.phase, 'roundend');
  // 离席的 2 不再需要 ready；0 已 ready、1 也 ready 后进入下一局
  eq(SOM.setReady(S, 1, true, T0 + 260), { ok: true, on: true });
  eq(SOM.hostTick(S, T0 + 270), true);
  eq(S.phase, 'playing');
  eq(S.round, 2);
  eq(S.departed, [2]);
  eq(S.ready, {});
});

test('全员 ready 自动下一局：round++、重新发牌、清 per-round、scores 累计保留', () => {
  const S = mk({ settings: { rounds: 3 } });
  solveTurn(S, T0);
  SOM.passTurn(S, 1, T0 + 100);
  SOM.hostTick(S, T0 + 100);
  eq(S.phase, 'roundend');
  eq(S.scores, { 0: 2, 1: 0 });
  eq(S.history.length, 1);

  SOM.setReady(S, 0, true, T0 + 200);
  eq(SOM.hostTick(S, T0 + 200), false);
  SOM.setReady(S, 1, true, T0 + 210);
  eq(SOM.hostTick(S, T0 + 210), true);

  eq(S.phase, 'playing');
  eq(S.round, 2);
  eq(S.gameNo, 1);
  eq(S.turn, { n: 1, seat: 0, step: 'ask', lastChance: false, question: '' });
  eq(S.ready, {});
  eq(S.asks, {});
  eq(S.answers, {});
  eq(S.acts, {});
  eq(S.qCount, { 0: 0, 1: 0 });
  eq(S.solved, {});
  eq(S.out, {});
  eq(S.lives, { 0: 3, 1: 3 });
  eq(S.lastReveal, null);
  eq(S.roundResult, null);
  eq(S.scores, { 0: 2, 1: 0 });
  eq(S.history.length, 1);
  eq(SOM.activeSolvers(S), [0, 1]);
  ok(S.cards[0] !== undefined && S.cards[1] !== undefined && S.cards[0] !== S.cards[1]);
  for (let i = 0; i < 2; i++) {
    eq(S.racks[i].length, 24);
    eq(new Set(S.racks[i]).size, 24);
    ok(S.racks[i].indexOf(S.cards[i]) >= 0);
  }
  eq(S.deadline, T0 + 210 + 60000);
  eq(S.hostNow, T0 + 210);
  eq(SOM.hostTick(S, T0 + 220), false);
});

test('多局累计；最后一局全员 ready -> finished(done)', () => {
  const S = mk({ settings: { rounds: 3 } });

  // 第 1 局：seat0 猜中 +2，seat1 最后机会跳过
  solveTurn(S, T0);
  SOM.passTurn(S, 1, T0 + 1);
  SOM.hostTick(S, T0 + 1);
  eq(S.roundResult.round, 1);
  eq(S.scores, { 0: 2, 1: 0 });
  SOM.setReady(S, 0, true, T0 + 2);
  SOM.setReady(S, 1, true, T0 + 2);
  eq(SOM.hostTick(S, T0 + 2), true);
  eq(S.round, 2);
  eq(S.phase, 'playing');

  // 第 2 局
  solveTurn(S, T0 + 10);
  SOM.passTurn(S, 1, T0 + 11);
  SOM.hostTick(S, T0 + 11);
  eq(S.roundResult.round, 2);
  eq(S.history.length, 2);
  eq(S.scores, { 0: 4, 1: 0 });
  SOM.setReady(S, 0, true, T0 + 12);
  SOM.setReady(S, 1, true, T0 + 12);
  eq(SOM.hostTick(S, T0 + 12), true);
  eq(S.round, 3);
  eq(S.phase, 'playing');

  // 第 3 局
  solveTurn(S, T0 + 20);
  SOM.passTurn(S, 1, T0 + 21);
  SOM.hostTick(S, T0 + 21);
  eq(S.roundResult.round, 3);
  eq(S.history.length, 3);
  eq(S.scores, { 0: 6, 1: 0 });
  SOM.setReady(S, 0, true, T0 + 22);
  SOM.setReady(S, 1, true, T0 + 22);
  eq(SOM.hostTick(S, T0 + 22), true);

  eq(S.phase, 'finished');
  eq(S.result, 'done');
  eq(S.resultBy, 0);
  eq(S.turn, null);
  eq(S.deadline, null);
  eq(S.ready, {});
  eq(S.scores, { 0: 6, 1: 0 });
  eq(S.history.length, 3);
  eq(S.history.map((h) => h.round), [1, 2, 3]);
  eq(SOM.hostTick(S, T0 + 23), false);
});

test('hostNextRound：roundend 强制下一局或 done；非 roundend 返回 false', () => {
  const S = mk({ settings: { rounds: 3 } });
  eq(SOM.hostNextRound(S, T0), false, 'playing 不可');
  solveTurn(S, T0);
  SOM.passTurn(S, 1, T0 + 1);
  SOM.hostTick(S, T0 + 1);
  eq(S.phase, 'roundend');
  eq(SOM.hostNextRound(S, T0 + 5, seedRng(3)), true);
  eq(S.phase, 'playing');
  eq(S.round, 2);
  eq(S.ready, {});
  eq(S.scores, { 0: 2, 1: 0 });
  eq(S.history.length, 1);

  solveTurn(S, T0 + 10);
  SOM.passTurn(S, 1, T0 + 11);
  SOM.hostTick(S, T0 + 11);
  eq(SOM.hostNextRound(S, T0 + 15), true);
  eq(S.round, 3);
  eq(S.phase, 'playing');

  solveTurn(S, T0 + 20);
  SOM.passTurn(S, 1, T0 + 21);
  SOM.hostTick(S, T0 + 21);
  eq(S.phase, 'roundend');
  eq(S.scores, { 0: 6, 1: 0 });
  eq(SOM.hostNextRound(S, T0 + 25), true);
  eq(S.phase, 'finished');
  eq(S.result, 'done');
  eq(S.resultBy, 0);
  eq(SOM.hostNextRound(S, T0 + 26), false);
});

test('setNextPack：局间切换下一局词库，下一局按新词库发牌', () => {
  const S = mk({ settings: { rounds: 3, packId: 'animals' } });
  eq(SOM.setNextPack(S, 'nope'), { ok: false, error: 'BAD_PACK' });
  eq(SOM.setNextPack(S, null), { ok: false, error: 'BAD_PACK' });
  eq(S.settings.packId, 'animals');

  solveTurn(S, T0);
  SOM.passTurn(S, 1, T0 + 1);
  SOM.hostTick(S, T0 + 1);
  eq(S.phase, 'roundend');
  const beforeCards = JSON.stringify(S.cards);
  eq(SOM.setNextPack(S, 'fruits'), { ok: true, changed: true });
  eq(S.settings.packId, 'fruits');
  eq(JSON.stringify(S.cards), beforeCards, '本局已发牌不应改变');
  eq(SOM.setNextPack(S, 'fruits'), { ok: true, changed: false });

  eq(SOM.hostNextRound(S, T0 + 5, seedRng(4)), true);
  eq(S.round, 2);
  const pool = SOM.poolWords('fruits');
  ok(pool.indexOf(S.cards[0]) >= 0 && pool.indexOf(S.cards[1]) >= 0, '第 2 局应按 fruits 词库发牌');
  ok(S.racks[0].every((w) => pool.indexOf(w) >= 0) && S.racks[1].every((w) => pool.indexOf(w) >= 0), '卡架应只含新词库词条');

  // 全员 ready 自动进入下一局时同样使用新词库
  solveTurn(S, T0 + 10);
  SOM.passTurn(S, 1, T0 + 11);
  SOM.hostTick(S, T0 + 11);
  eq(S.phase, 'roundend');
  eq(SOM.setNextPack(S, 'vehicles'), { ok: true, changed: true });
  SOM.setReady(S, 0, true, T0 + 12);
  SOM.setReady(S, 1, true, T0 + 12);
  eq(SOM.hostTick(S, T0 + 12), true);
  eq(S.round, 3);
  const vpool = SOM.poolWords('vehicles');
  ok(vpool.indexOf(S.cards[0]) >= 0 && vpool.indexOf(S.cards[1]) >= 0, '自动下一局也应按新词库发牌');
});

test('hostFinishMatch：任意阶段 -> finished giveup，保留已产生分数', () => {
  const S = mk();
  enterAnswer(S, T0);
  guessAndTick(S, 0, S.cards[0], T0 + 100); // seat0 已猜中但本局未结算
  eq(SOM.hostFinishMatch(S, T0 + 200), true);
  eq(S.phase, 'finished');
  eq(S.result, 'giveup');
  eq(S.resultBy, 0);
  eq(S.turn, null);
  eq(S.deadline, null);
  eq(S.ready, {});
  eq(SOM.hostFinishMatch(S, T0 + 300), false);

  const S2 = mk();
  eq(S2.resultBy, null);
  eq(SOM.hostFinishMatch(S2, T0 + 1), true);
  eq(S2.phase, 'finished');
  eq(S2.result, 'giveup');

  const S3 = mk();
  solveTurn(S3, T0);
  SOM.passTurn(S3, 1, T0 + 1);
  SOM.hostTick(S3, T0 + 1); // roundend
  eq(SOM.hostFinishMatch(S3, T0 + 2), true);
  eq(S3.phase, 'finished');
  eq(S3.scores, { 0: 2, 1: 0 });
  eq(S3.history.length, 1);
});

test('finish：置字段，已 finished 返回 false', () => {
  const S = mk();
  eq(SOM.finish(S, 'giveup', 1, T0 + 50), true);
  eq(S.phase, 'finished');
  eq(S.result, 'giveup');
  eq(S.resultBy, 1);
  eq(S.turn, null);
  eq(S.deadline, null);
  eq(S.ready, {});
  eq(S.hostNow, T0 + 50);
  eq(SOM.finish(S, 'done', 0, T0 + 60), false);
  eq(S.result, 'giveup');
  eq(S.resultBy, 1);

  const S2 = mk();
  eq(SOM.finish(S2, null, null, T0 + 70), true);
  eq(S2.result, 'giveup');
  eq(S2.resultBy, null);
});

test('终局全员 ready -> restartGame：gameNo++、round=1、清累计、重新发牌', () => {
  const S = mk({ settings: { rounds: 3 } });
  solveTurn(S, T0); SOM.passTurn(S, 1, T0 + 1); SOM.hostTick(S, T0 + 1);
  SOM.setReady(S, 0, true, T0 + 2); SOM.setReady(S, 1, true, T0 + 2); SOM.hostTick(S, T0 + 2);
  solveTurn(S, T0 + 10); SOM.passTurn(S, 1, T0 + 11); SOM.hostTick(S, T0 + 11);
  SOM.setReady(S, 0, true, T0 + 12); SOM.setReady(S, 1, true, T0 + 12); SOM.hostTick(S, T0 + 12);
  solveTurn(S, T0 + 20); SOM.passTurn(S, 1, T0 + 21); SOM.hostTick(S, T0 + 21);
  SOM.setReady(S, 0, true, T0 + 22); SOM.setReady(S, 1, true, T0 + 22); SOM.hostTick(S, T0 + 22);
  eq(S.phase, 'finished');
  eq(S.result, 'done');
  eq(S.scores, { 0: 6, 1: 0 });
  eq(S.history.length, 3);

  SOM.setReady(S, 0, true, T0 + 30);
  eq(SOM.hostTick(S, T0 + 30), false, '仅 1 人 ready 不重开');
  eq(S.phase, 'finished');
  SOM.setReady(S, 1, true, T0 + 31);
  eq(SOM.hostTick(S, T0 + 31), true);

  eq(S.phase, 'playing');
  eq(S.gameNo, 2);
  eq(S.round, 1);
  eq(S.scores, { 0: 0, 1: 0 });
  eq(S.history, []);
  eq(S.roundResult, null);
  eq(S.result, null);
  eq(S.resultBy, null);
  eq(S.lastReveal, null);
  eq(S.ready, {});
  eq(S.turn, { n: 1, seat: 0, step: 'ask', lastChance: false, question: '' });
  eq(S.departed, []);
  eq(S.qCount, { 0: 0, 1: 0 });
  eq(S.solved, {});
  eq(S.out, {});
  eq(S.lives, { 0: 3, 1: 3 });
  eq(S.deadline, T0 + 31 + 60000);
  eq(S.hostNow, T0 + 31);
  ok(S.cards[0] !== S.cards[1]);
  eq(S.racks[0].length, 24);
});

test('restartGame / startNextRound 直接调用', () => {
  const S = mk({ settings: { rounds: 3 } });
  solveTurn(S, T0);
  SOM.passTurn(S, 1, T0 + 1);
  SOM.hostTick(S, T0 + 1);
  eq(SOM.startNextRound(S, T0 + 5, seedRng(8)), true);
  eq(S.round, 2);
  eq(S.phase, 'playing');
  eq(S.history.length, 1);
  eq(S.scores, { 0: 2, 1: 0 });
  eq(S.turn, { n: 1, seat: 0, step: 'ask', lastChance: false, question: '' });

  SOM.finish(S, 'done', 0, T0 + 10);
  eq(SOM.restartGame(S, T0 + 20, seedRng(5)), true);
  eq(S.gameNo, 2);
  eq(S.round, 1);
  eq(S.phase, 'playing');
  eq(S.scores, { 0: 0, 1: 0 });
  eq(S.history, []);
  eq(S.result, null);
  eq(S.resultBy, null);
});

/* ========== 7. 离席 ========== */

section('离席');

test('markDeparted：记录、清字段、去重、越界安全', () => {
  const S = mk({ seatNames: ['a', 'b', 'c'] });
  enterAnswer(S, T0);
  SOM.answer(S, 1, 'yes', T0 + 1);
  eq(S.answers[1].value, 'yes');
  eq(SOM.markDeparted(S, 1, T0 + 2), true);
  eq(S.departed, [1]);
  eq(S.answers[1], undefined);
  eq(SOM.markDeparted(S, 1, T0 + 3), false);
  eq(SOM.markDeparted(S, 9, T0 + 4), false);
  eq(SOM.markDeparted(S, -1, T0 + 4), false);
  eq(SOM.activeSeats(S), [0, 2]);
  eq(SOM.canAnswer(S, 1), false);
  eq(SOM.markDeparted(null, 0, T0), false);
});

test('roundend 离席：ready 失效，全员 ready 只算在座', () => {
  const S = mk({ seatNames: ['a', 'b', 'c'] });
  solveTurn(S, T0); // 0 solved -> seat1
  solveTurn(S, T0 + 10); // 1 solved -> seat2 lastChance
  SOM.passTurn(S, 2, T0 + 20);
  SOM.hostTick(S, T0 + 20);
  eq(S.phase, 'roundend');
  eq(S.history.length, 1);
  SOM.setReady(S, 0, true, T0 + 30);
  SOM.setReady(S, 1, true, T0 + 30);
  SOM.setReady(S, 2, true, T0 + 30);
  eq(S.ready[2].on, true);
  eq(SOM.markDeparted(S, 2, T0 + 40), true);
  eq(S.ready[2], undefined);
  eq(SOM.hostTick(S, T0 + 50), true);
  eq(S.phase, 'playing');
  eq(S.round, 2);
  eq(S.departed, [2]);
  eq(SOM.activeSeats(S), [0, 1]);
  eq(SOM.activeSolvers(S), [0, 1]);
  eq(S.turn, { n: 1, seat: 0, step: 'ask', lastChance: false, question: '' });
});

test('当前行动者离席（ask 阶段）：hostTick 自动跳过', () => {
  const S = mk({ seatNames: ['a', 'b', 'c'] });
  eq(SOM.markDeparted(S, 0, T0 + 1), true);
  eq(SOM.hostTick(S, T0 + 2), true);
  eq(S.turn, { n: 2, seat: 1, step: 'ask', lastChance: false, question: '' });
  eq(S.deadline, T0 + 2 + 60000);
  eq(S.hostNow, T0 + 2);
  eq(S.phase, 'playing');
});

test('当前行动者离席（answer 阶段）：同样跳过推进', () => {
  const S = mk({ seatNames: ['a', 'b', 'c'] });
  enterAnswer(S, T0);
  SOM.markDeparted(S, 0, T0 + 50);
  eq(SOM.hostTick(S, T0 + 60), true);
  eq(S.turn, { n: 2, seat: 1, step: 'ask', lastChance: false, question: '' });
});

test('回答者离席不阻塞回合；离开的回答者不算回答', () => {
  const S = mk({ seatNames: ['a', 'b', 'c'] });
  enterAnswer(S, T0);
  SOM.answer(S, 1, 'yes', T0 + 10);
  SOM.markDeparted(S, 1, T0 + 20);
  eq(S.answers[1], undefined);
  eq(S.turn.step, 'answer');
  eq(SOM.hostTick(S, T0 + 30), false, '不阻塞');
  eq(SOM.passTurn(S, 0, T0 + 40).ok, true);
  SOM.markDeparted(S, 0, T0 + 41);
  eq(SOM.hostTick(S, T0 + 50), true);
});

test('最后一位活跃求解者离席（尚有 solved/out 在座）-> clear，离席者不计分不出现在 rows', () => {
  const S = mk({ seatNames: ['a', 'b', 'c'] });
  solveTurn(S, T0); // 0 solved -> seat1 n2 lastChance false (solvers 1,2)
  eq(S.turn, { n: 2, seat: 1, step: 'ask', lastChance: false, question: '' });
  SOM.passTurn(S, 1, T0 + 10);
  SOM.hostTick(S, T0 + 10); // seat2 n3 lastChance false
  enterAnswer(S, T0 + 20);
  guessAndTick(S, 2, wrongWord(S, 2), T0 + 30); // 2 out -> seat1 n4 lastChance true
  eq(S.turn, { n: 4, seat: 1, step: 'ask', lastChance: true, question: '' });
  eq(SOM.activeSolvers(S), [1]);
  eq(SOM.markDeparted(S, 1, T0 + 40), true);
  eq(SOM.hostTick(S, T0 + 50), true);
  eq(S.phase, 'roundend');
  eq(S.roundResult.reason, 'clear');
  eq(S.roundResult.rows, [
    { seat: 0, word: S.cards[0], status: 'solved', questions: 1, pts: 2 },
    { seat: 2, word: S.cards[2], status: 'out', questions: 1, pts: 0 },
  ]);
  eq(S.roundResult.crown, 0);
  eq(S.roundResult.awards, { fastest: 0, fewest: [0] });
  eq(S.scores, { 0: 2, 1: 0, 2: 0 });
});

test('已猜中者离席：rows 与计分排除离席者', () => {
  const S = mk({ seatNames: ['a', 'b', 'c'] });
  solveTurn(S, T0); // 0 solved -> seat1 n2 (solvers 1,2) lastChance false
  SOM.markDeparted(S, 0, T0 + 10);
  eq(SOM.activeSeats(S), [1, 2]);
  eq(SOM.activeSolvers(S), [1, 2]);
  solveTurn(S, T0 + 20); // seat1 solved order=1（离席的 0 不计数）-> seat2 lastChance
  eq(S.solved[1].order, 1);
  eq(S.turn, { n: 3, seat: 2, step: 'ask', lastChance: true, question: '' });
  SOM.passTurn(S, 2, T0 + 30);
  SOM.hostTick(S, T0 + 30);
  eq(S.phase, 'roundend');
  eq(S.roundResult.reason, 'lastChancePass');
  eq(S.roundResult.rows.map((r) => r.seat), [1, 2]);
  eq(S.roundResult.rows[0], { seat: 1, word: S.cards[1], status: 'solved', questions: 1, pts: 2 });
  eq(S.scores, { 0: 0, 1: 2, 2: 0 });
  eq(S.roundResult.crown, 1);
  eq(S.roundResult.awards, { fastest: 1, fewest: [1] });
});

test('人数 < 2：hostTick 结束整场 giveup 并保留已产生分数', () => {
  const S = mk({ settings: { rounds: 3 } });
  solveTurn(S, T0);
  SOM.passTurn(S, 1, T0 + 1);
  SOM.hostTick(S, T0 + 1);
  SOM.setReady(S, 0, true, T0 + 2);
  SOM.setReady(S, 1, true, T0 + 2);
  SOM.hostTick(S, T0 + 2);
  eq(S.round, 2);
  eq(S.phase, 'playing');
  eq(S.scores, { 0: 2, 1: 0 });
  SOM.markDeparted(S, 1, T0 + 50);
  eq(SOM.hostTick(S, T0 + 60), true);
  eq(S.phase, 'finished');
  eq(S.result, 'giveup');
  eq(S.resultBy, 0);
  eq(S.turn, null);
  eq(S.deadline, null);
  eq(S.scores, { 0: 2, 1: 0 });
  eq(S.history.length, 1);
  eq(SOM.hostTick(S, T0 + 70), false);
});

test('playing 阶段人数不足直接 giveup', () => {
  const S = mk();
  SOM.markDeparted(S, 1, T0 + 1);
  eq(SOM.hostTick(S, T0 + 2), true);
  eq(S.phase, 'finished');
  eq(S.result, 'giveup');
  eq(S.resultBy, 0);
});

test('终局后人数不足禁止再来一局', () => {
  const S = mk();
  SOM.finish(S, 'done', 0, T0);
  SOM.markDeparted(S, 1, T0 + 1);
  SOM.setReady(S, 0, true, T0 + 2);
  eq(SOM.hostTick(S, T0 + 3), false);
  eq(S.phase, 'finished');
  eq(S.gameNo, 1);
});

/* ========== 8. 超时 / 幂等 ========== */

section('超时与幂等');

test('ask 阶段超时：host 代 pass 推进', () => {
  const S = mk();
  eq(SOM.hostTick(S, T0 + 59999), false);
  eq(SOM.hostTick(S, T0 + 60000), true);
  eq(S.turn, { n: 2, seat: 1, step: 'ask', lastChance: false, question: '' });
  eq(S.hostNow, T0 + 60000);
  eq(S.deadline, T0 + 120000);
  eq(SOM.hostTick(S, T0 + 60000), false);
});

test('answer 阶段超时：host 代 pass 推进', () => {
  const S = mk();
  enterAnswer(S, T0); // deadline T0+60000
  eq(SOM.hostTick(S, T0 + 59999), false);
  eq(SOM.hostTick(S, T0 + 60000), true);
  eq(S.turn, { n: 2, seat: 1, step: 'ask', lastChance: false, question: '' });
});

test('ask 阶段超时 + lastChance -> lastChancePass', () => {
  const S = mk();
  solveTurn(S, T0);
  const dl = S.deadline;
  eq(SOM.hostTick(S, dl - 1), false);
  eq(SOM.hostTick(S, dl), true);
  eq(S.phase, 'roundend');
  eq(S.roundResult.reason, 'lastChancePass');
});

test('进入 answer 时 deadline 重置为 now+turnTime*1000', () => {
  const S = mk();
  SOM.ask(S, 0, '问题', T0 + 50000);
  eq(SOM.hostTick(S, T0 + 50000), true);
  eq(S.turn.step, 'answer');
  eq(S.deadline, T0 + 110000);
  eq(S.hostNow, T0 + 50000);
});

test('重复 tick 幂等：pass 后不二次推进', () => {
  const S = mk();
  SOM.passTurn(S, 0, T0 + 10);
  eq(SOM.hostTick(S, T0 + 10), true);
  const snap = JSON.stringify(S);
  eq(SOM.hostTick(S, T0 + 10), false);
  eq(JSON.stringify(S), snap);
});

test('重复 tick 幂等：guess 后不二次处理/不二次计分', () => {
  const S = mk();
  enterAnswer(S, T0);
  SOM.guess(S, 0, S.cards[0], T0 + 100);
  eq(SOM.hostTick(S, T0 + 100), true);
  const snap = JSON.stringify(S);
  eq(SOM.hostTick(S, T0 + 100), false);
  eq(SOM.hostTick(S, T0 + 200), false);
  eq(JSON.stringify(S), snap);
  eq(S.turn.n, 2);
  eq(S.solved[0].order, 1);
});

test('重复 tick 幂等：结算后不二次计分、不重复入 history', () => {
  const S = mk();
  solveTurn(S, T0);
  SOM.passTurn(S, 1, T0 + 100);
  eq(SOM.hostTick(S, T0 + 100), true);
  const scores = Object.assign({}, S.scores);
  const hlen = S.history.length;
  const snap = JSON.stringify(S);
  eq(SOM.hostTick(S, T0 + 100), false);
  eq(SOM.hostTick(S, T0 + 500), false);
  eq(S.scores, scores);
  eq(S.history.length, hlen);
  eq(JSON.stringify(S), snap);
});

test('旧 turn 的 asks/acts 一律忽略', () => {
  const S = mk();
  SOM.passTurn(S, 0, T0 + 10);
  SOM.hostTick(S, T0 + 10); // turn n2 seat1
  S.asks = { 1: { n: 1, text: '旧问题', at: T0 + 1 } };
  S.acts = { 1: { n: 1, type: 'pass', at: T0 + 1 } };
  eq(SOM.hostTick(S, T0 + 20), false);
  eq(S.turn, { n: 2, seat: 1, step: 'ask', lastChance: false, question: '' });
  eq(S.qCount[1], 0);
});

/* ========== 9. activeSeats / activeSolvers ========== */

section('activeSeats / activeSolvers / canAnswer');

test('activeSeats / activeSolvers 跳过 departed / solved / out', () => {
  const S = mk({ seatNames: ['a', 'b', 'c', 'd'] });
  eq(SOM.activeSeats(S), [0, 1, 2, 3]);
  eq(SOM.activeSolvers(S), [0, 1, 2, 3]);
  solveTurn(S, T0); // 0 solved
  eq(SOM.activeSolvers(S), [1, 2, 3]);
  eq(SOM.activeSeats(S), [0, 1, 2, 3]);
  eq(S.turn, { n: 2, seat: 1, step: 'ask', lastChance: false, question: '' });
  SOM.markDeparted(S, 3, T0 + 10);
  eq(SOM.activeSeats(S), [0, 1, 2]);
  eq(SOM.activeSolvers(S), [1, 2]);
});

test('activeSeats / activeSolvers / canAnswer 对 null 安全', () => {
  eq(SOM.activeSeats(null), []);
  eq(SOM.activeSolvers(null), []);
  eq(SOM.canAnswer(null, 0), false);
  eq(SOM.canAnswer(mk(), 0), false);
});

/* ========== 9.5 提问模式（线下语音） ========== */

section('askMode / 线下语音模式');

test('isVoiceMode 安全且按 settings.askMode 判定', () => {
  eq(SOM.isVoiceMode(null), false);
  eq(SOM.isVoiceMode({}), false);
  eq(SOM.isVoiceMode({ settings: {} }), true);
  eq(SOM.isVoiceMode({ settings: { askMode: 'text' } }), false);
  eq(SOM.isVoiceMode({ settings: { askMode: 'voice' } }), true);
});

test('语音模式跳过提问/回答，可直接猜测并结算', () => {
  const S = mk({ settings: { askMode: 'voice' } });
  eq(S.settings.askMode, 'voice');
  eq(SOM.isVoiceMode(S), true);
  eq(S.turn, { n: 1, seat: 0, step: 'ask', lastChance: false, question: '' });
  eq(SOM.ask(S, 0, '我是动物吗？', T0 + 1), { ok: false, error: 'VOICE_MODE' });
  eq(SOM.answer(S, 1, 'yes', T0 + 1), { ok: false, error: 'VOICE_MODE' });
  eq(SOM.canAnswer(S, 1), false);
  eq(SOM.hostTick(S, T0 + 1), false);
  eq(SOM.guess(S, 0, S.cards[0], T0 + 2), { ok: true });
  eq(SOM.hostTick(S, T0 + 2), true);
  eq(S.phase, 'playing');
  eq(S.solved[0].order, 1);
  eq(S.solved[0].questions, 0);
  eq(S.turn, { n: 2, seat: 1, step: 'ask', lastChance: true, question: '' });
  eq(SOM.passTurn(S, 1, T0 + 3), { ok: true });
  eq(SOM.hostTick(S, T0 + 3), true);
  eq(S.phase, 'roundend');
  eq(S.qCount, { 0: 0, 1: 0 });
  eq(S.asks, {});
  eq(S.answers, {});
  eq(S.acts[0], { n: 1, type: 'guess', word: S.cards[0], at: T0 + 2 });
  eq(S.roundResult.reason, 'lastChancePass');
  eq(S.roundResult.awards, { fastest: 0, fewest: [] });
  eq(S.roundResult.crown, 0);
  eq(S.scores, { 0: 2, 1: 0 });
  eq(S.roundResult.rows[0].questions, 0);
});

test('语音模式猜错/跳过推进，最后机会主动跳过结束且 fewest 为空', () => {
  const S = mk({ settings: { askMode: 'voice' }, seatNames: ['a', 'b', 'c'] });
  eq(SOM.guess(S, 0, wrongWord(S, 0), T0 + 1), { ok: true });
  eq(SOM.hostTick(S, T0 + 1), true);
  ok(S.out[0]);
  eq(S.turn, { n: 2, seat: 1, step: 'ask', lastChance: false, question: '' });
  eq(SOM.passTurn(S, 1, T0 + 2), { ok: true });
  eq(SOM.hostTick(S, T0 + 2), true);
  eq(S.turn, { n: 3, seat: 2, step: 'ask', lastChance: false, question: '' });
  eq(SOM.guess(S, 2, wrongWord(S, 2), T0 + 3), { ok: true });
  eq(SOM.hostTick(S, T0 + 3), true);
  ok(S.out[2]);
  eq(S.turn, { n: 4, seat: 1, step: 'ask', lastChance: true, question: '' });
  eq(S.asks, {});
  eq(S.answers, {});
  eq(S.qCount, { 0: 0, 1: 0, 2: 0 });
  eq(SOM.passTurn(S, 1, T0 + 4), { ok: true });
  eq(SOM.hostTick(S, T0 + 4), true);
  eq(S.phase, 'roundend');
  eq(S.roundResult.reason, 'lastChancePass');
  eq(S.roundResult.awards, { fastest: null, fewest: [] });
  eq(S.roundResult.rows.map((r) => r.status), ['out', 'unsolved', 'out']);
});

test('语音模式超时自动推进/最后机会结束', () => {
  const S = mk({ settings: { askMode: 'voice', turnTime: 45 }, seatNames: ['a', 'b'] });
  eq(SOM.hostTick(S, T0 + 44999), false);
  eq(SOM.ask(S, 0, '晚到问题', T0 + 45000), { ok: false, error: 'VOICE_MODE' });
  eq(SOM.hostTick(S, T0 + 45000), true);
  eq(S.turn, { n: 2, seat: 1, step: 'ask', lastChance: false, question: '' });
  eq(S.deadline, T0 + 90000);
  eq(SOM.guess(S, 1, wrongWord(S, 1), T0 + 45001), { ok: true });
  eq(SOM.hostTick(S, T0 + 45001), true);
  ok(S.out[1]);
  eq(S.turn, { n: 3, seat: 0, step: 'ask', lastChance: true, question: '' });
  eq(S.deadline, T0 + 90001);
  eq(SOM.hostTick(S, T0 + 90000), false);
  eq(SOM.hostTick(S, T0 + 90001), true);
  eq(S.phase, 'roundend');
  eq(S.roundResult.reason, 'lastChancePass');
  eq(S.roundResult.awards.fewest, []);
  eq(S.qCount, { 0: 0, 1: 0 });
  eq(S.asks, {});
  eq(S.answers, {});
});

test('语音模式猜词校验、非法词超时兜底与文字模式直接猜', () => {
  const T = mk();
  eq(SOM.guess(T, 0, T.cards[0], T0 + 1), { ok: true });
  eq(SOM.hostTick(T, T0 + 1), true);
  eq(T.solved[0].questions, 0);
  const S = mk({ settings: { askMode: 'voice' } });
  eq(SOM.guess(S, 0, '不在牌架', T0 + 1), { ok: false, error: 'NOT_IN_RACK' });
  eq(SOM.guess(S, 1, S.cards[1], T0 + 1), { ok: false, error: 'NOT_YOUR_TURN' });
  S.acts[0] = { n: 1, type: 'guess', word: '不在牌架', at: T0 + 2 };
  eq(SOM.hostTick(S, T0 + 2), false);
  eq(SOM.hostTick(S, T0 + 60000), true);
  eq(S.phase, 'playing');
  eq(S.turn.seat, 1);
  eq(S.turn.lastChance, false);
  eq(S.qCount, { 0: 0, 1: 0 });
});

test('语音模式生命模式猜错扣命、未归零继续；文字模式仍走提问', () => {
  const L = mk({ settings: { askMode: 'voice', lifeMode: true, lifeCount: 2 }, seatNames: ['a', 'b', 'c'] });
  eq(SOM.guess(L, 0, wrongWord(L, 0), T0 + 1), { ok: true });
  eq(SOM.hostTick(L, T0 + 1), true);
  eq(L.lives[0], 1);
  ok(!L.out[0]);
  eq(L.turn.seat, 1);
  eq(L.qCount, { 0: 0, 1: 0, 2: 0 });

  const T = mk();
  eq(SOM.ask(T, 0, '问题', T0 + 2), { ok: true, text: '问题' });
  eq(SOM.hostTick(T, T0 + 2), true);
  eq(SOM.canAnswer(T, 1), true);
  eq(SOM.answer(T, 1, 'yes', T0 + 3), { ok: true });
  eq(T.qCount[0], 1);
});

/* ========== 10. mergeState ========== */

section('mergeState');

function sampleState() {
  return {
    schema: 1,
    settings: { packId: 'animals', rounds: 5, turnTime: 60, lifeMode: false, lifeCount: 3, askMode: 'text' },
    seatNames: ['a', 'b'],
    cards: { 0: '大象', 1: '企鹅' },
    racks: { 0: ['大象', '企鹅'], 1: ['企鹅', '大象'] },
    phase: 'playing',
    gameNo: 1,
    round: 1,
    turn: { n: 1, seat: 0, step: 'ask', lastChance: false, question: '' },
    deadline: 1600000000000,
    hostNow: 1500000000000,
    asks: {},
    answers: {},
    acts: {},
    ready: {},
    qCount: { 0: 0, 1: 0 },
    solved: {},
    out: {},
    lives: { 0: 3, 1: 3 },
    lastReveal: null,
    roundResult: null,
    scores: { 0: 0, 1: 0 },
    history: [],
    result: null,
    resultBy: null,
    departed: [],
    rev: 5,
    _ts: 1500000000000,
    _pushId: '0-1500000000000-5',
  };
}

test('host 端合并：host-owned 字段全部以本地为准', () => {
  const local = sampleState();
  local.phase = 'roundend';
  local.turn = null;
  local.deadline = null;
  local.scores = { 0: 2, 1: 1 };
  local.solved = { 0: { word: '大象', turnN: 1, questions: 1, order: 1, at: 1 } };
  local.history = [{ round: 1 }];
  local.lastReveal = { n: 1, seat: 0, type: 'correct', word: '大象', at: 1 };
  local.result = null;
  local.departed = [1];

  const remote = sampleState();
  remote.settings = { packId: 'fruits', rounds: 8, turnTime: 90, lifeMode: true, lifeCount: 1, askMode: 'voice' };
  remote.seatNames = ['x', 'y'];
  remote.cards = { 0: '香蕉', 1: '苹果' };
  remote.racks = { 0: ['香蕉'], 1: ['苹果'] };
  remote.phase = 'playing';
  remote.gameNo = 9;
  remote.round = 9;
  remote.turn = { n: 7, seat: 1, step: 'answer', lastChance: true, question: 'x' };
  remote.deadline = 123;
  remote.hostNow = 456;
  remote.qCount = { 0: 9, 1: 9 };
  remote.solved = { 1: { word: '假', order: 9 } };
  remote.out = { 0: { at: 9 } };
  remote.lives = { 0: 0, 1: 0 };
  remote.lastReveal = { n: 9, seat: 1, type: 'wrong', guess: 'g', answer: 'a', at: 9 };
  remote.roundResult = { round: 9 };
  remote.scores = { 0: 99, 1: 99 };
  remote.history = [{ round: 9 }];
  remote.result = 'giveup';
  remote.resultBy = 1;
  remote.departed = [];
  remote.rev = 9;
  remote._ts = 1900000000000;
  remote._pushId = '0-1900000000000-9';

  const out = SOM.mergeState(local, remote, { seat: 0, isHost: true });
  ['schema', 'settings', 'seatNames', 'cards', 'racks', 'phase', 'gameNo', 'round', 'turn',
    'deadline', 'hostNow', 'qCount', 'solved', 'out', 'lives', 'lastReveal', 'roundResult',
    'scores', 'history', 'result', 'resultBy', 'departed'].forEach((k) => {
    eq(out[k], local[k], 'host-owned ' + k);
  });
  eq(out.rev, 9);
  eq(out._ts, 1900000000000);
  eq(out._pushId, '0-1900000000000-9');
});

test('member 端合并：host-owned 字段以 remote 为准，本人字段不被覆盖', () => {
  const remote = sampleState();
  remote.phase = 'playing';
  remote.scores = { 0: 2, 1: 0 };
  remote.cards = { 0: '大象', 1: '企鹅' };
  remote.turn = { n: 1, seat: 0, step: 'answer', lastChance: false, question: '我是动物吗？' };
  remote.answers = { 1: { n: 1, value: 'no', at: 100 } };
  remote.rev = 8;
  remote._ts = 1800000000000;
  remote._pushId = '0-1800000000000-8';

  const local = sampleState();
  local.phase = 'finished';
  local.scores = { 0: 100, 1: 100 };
  local.cards = { 0: '假牌', 1: '假牌2' };
  local.settings = { packId: 'fruits', rounds: 8, turnTime: 90, lifeMode: true, lifeCount: 1, askMode: 'voice' };
  local.turn = null;
  local.deadline = null;
  local.result = 'done';
  local.answers = { 1: { n: 1, value: 'yes', at: 200 } };

  const out = SOM.mergeState(local, remote, { seat: 1, isHost: false });
  eq(out.phase, 'playing');
  eq(out.scores, { 0: 2, 1: 0 });
  eq(out.cards, remote.cards);
  eq(out.settings, remote.settings);
  eq(out.turn, remote.turn);
  eq(out.deadline, remote.deadline);
  eq(out.result, null);
  eq(out.answers[1], { n: 1, value: 'yes', at: 200 }, '本人字段 at 新者胜');
  eq(out.rev, 8);
  eq(out._ts, 1800000000000);
  eq(out._pushId, '0-1800000000000-8');
});

test('同局同场：per-seat 字段按座位并集，同座位 at 新者胜（含相等取 remote）', () => {
  const local = sampleState();
  local.asks = { 0: { n: 1, text: '新问题', at: 300 } };
  local.answers = { 1: { n: 1, value: 'yes', at: 300 } };
  local.acts = { 0: { n: 1, type: 'pass', at: 100 } };
  local.ready = { 0: { on: true, at: 100 } };

  const remote = sampleState();
  remote.asks = { 0: { n: 1, text: '旧问题', at: 200 }, 1: { n: 1, text: '远端问题', at: 150 } };
  remote.answers = { 1: { n: 1, value: 'no', at: 250 } };
  remote.acts = { 0: { n: 1, type: 'guess', word: '大象', at: 200 } };
  remote.ready = { 0: { on: false, at: 100 } };

  [true, false].forEach((isHost) => {
    const out = SOM.mergeState(local, remote, { seat: 0, isHost });
    eq(out.asks[0], { n: 1, text: '新问题', at: 300 }, 'asks[0] local 新');
    eq(out.asks[1], { n: 1, text: '远端问题', at: 150 }, 'asks[1] 并集');
    eq(out.answers[1], { n: 1, value: 'yes', at: 300 }, 'answers[1] local 新');
    eq(out.acts[0], { n: 1, type: 'guess', word: '大象', at: 200 }, 'acts[0] remote 新');
    eq(out.ready[0], { on: false, at: 100 }, 'ready at 相等取 remote');
  });

  // at 相等取 remote
  const l2 = sampleState();
  l2.answers = { 1: { n: 1, value: 'sorta', at: 500 } };
  const r2 = sampleState();
  r2.answers = { 1: { n: 1, value: 'idk', at: 500 } };
  eq(SOM.mergeState(l2, r2, { seat: 1, isHost: false }).answers[1].value, 'idk');
  eq(SOM.mergeState(l2, r2, { seat: 1, isHost: true }).answers[1].value, 'idk');
});

test('跨轮/跨场：丢弃旧 per-round 字段，取较新一方（isHost ? local : remote）', () => {
  // 成员本地停在旧轮，远端主机已进新轮
  const local = sampleState();
  local.round = 1;
  local.acts = { 0: { n: 3, type: 'guess', word: '大象', at: 10 } };
  local.asks = { 0: { n: 3, text: '旧', at: 10 } };
  local.ready = { 0: { on: true, at: 10 } };
  local.answers = { 1: { n: 2, value: 'yes', at: 10 } };

  const remote = sampleState();
  remote.round = 2;
  remote.acts = {};
  remote.asks = {};
  remote.ready = {};
  remote.answers = {};
  remote.cards = { 0: '熊猫', 1: '考拉' };

  const m1 = SOM.mergeState(local, remote, { seat: 1, isHost: false });
  eq(m1.round, 2);
  eq(m1.acts, {});
  eq(m1.asks, {});
  eq(m1.ready, {});
  eq(m1.answers, {});
  eq(m1.cards, { 0: '熊猫', 1: '考拉' });

  // 主机本地已进新轮，成员远端残留旧轮字段
  const hLocal = sampleState();
  hLocal.round = 2;
  hLocal.acts = {};
  hLocal.asks = {};
  hLocal.ready = {};
  hLocal.answers = {};
  const m2 = SOM.mergeState(hLocal, remote.round === 2 ? local : local, { seat: 0, isHost: true });
  eq(m2.round, 2);
  eq(m2.acts, {});
  eq(m2.asks, {});
  eq(m2.ready, {});
  eq(m2.answers, {});

  // gameNo 不同（即使 round 都是 1）也视为跨场
  const l3 = sampleState();
  l3.gameNo = 1;
  l3.round = 1;
  l3.ready = { 0: { on: true, at: 10 } };
  l3.acts = { 0: { n: 1, type: 'pass', at: 10 } };
  const r3 = sampleState();
  r3.gameNo = 2;
  r3.round = 1;
  r3.ready = {};
  r3.acts = {};
  const m3 = SOM.mergeState(l3, r3, { seat: 0, isHost: false });
  eq(m3.gameNo, 2);
  eq(m3.ready, {});
  eq(m3.acts, {});
  const m4 = SOM.mergeState(Object.assign(sampleState(), { gameNo: 2, round: 1, ready: {}, acts: {} }), l3, { seat: 0, isHost: true });
  eq(m4.gameNo, 2);
  eq(m4.ready, {});
  eq(m4.acts, {});
});

test('等待态 pending：host-owned 取 isHost 一侧，保留 schema 与 remote 元数据', () => {
  const local = { schema: 1, pending: { packId: 'animals', rounds: 3, turnTime: 45, lifeMode: true, lifeCount: 3 }, rev: 1, _ts: 100, _pushId: '0-100-1' };
  const remote = { schema: 1, pending: { packId: 'fruits', rounds: 5, turnTime: 60, lifeMode: false, lifeCount: 3 }, rev: 2, _ts: 200, _pushId: '0-200-2' };
  const host = SOM.mergeState(local, remote, { seat: 0, isHost: true });
  eq(host.pending, local.pending);
  eq(host.schema, 1);
  eq(host.rev, 2);
  eq(host._ts, 200);
  eq(host._pushId, '0-200-2');
  eq(host.phase, undefined);
  eq(host.asks, undefined);

  const member = SOM.mergeState(local, remote, { seat: 1, isHost: false });
  eq(member.pending, remote.pending);
  eq(member.schema, 1);
  eq(member.rev, 2);
  eq(member._ts, 200);
  eq(member._pushId, '0-200-2');
});

test('mergeState 不 mutate 入参，输出不共享引用', () => {
  const local = sampleState();
  local.answers = { 1: { n: 1, value: 'yes', at: 100 } };
  local.turn = { n: 1, seat: 0, step: 'answer', lastChance: false, question: 'q' };
  const remote = sampleState();
  remote.rev = 6;
  remote.answers = { 1: { n: 1, value: 'no', at: 50 } };

  const lSnap = JSON.stringify(local);
  const rSnap = JSON.stringify(remote);
  const out = SOM.mergeState(local, remote, { seat: 0, isHost: true });
  eq(JSON.stringify(local), lSnap);
  eq(JSON.stringify(remote), rSnap);

  out.settings.packId = 'changed';
  out.seatNames.push('x');
  out.turn.question = 'changed';
  out.answers[1].value = 'changed';
  eq(local.settings.packId, 'animals');
  eq(local.seatNames, ['a', 'b']);
  eq(local.turn.question, 'q');
  eq(local.answers[1].value, 'yes');
  eq(remote.answers[1].value, 'no');
});

test('mergeState 空入参安全', () => {
  const out = SOM.mergeState(null, null, {});
  eq(out, { rev: undefined, _ts: undefined, _pushId: undefined });
});

test('mergeState 阶段切换（roundend→finished）不把旧 ready 合并回来；同为 finished 时正常合并再开 ready', () => {
  const hostFin = sampleState();
  hostFin.phase = 'finished';
  hostFin.ready = {};
  hostFin.result = 'done';

  const remoteOld = sampleState();
  remoteOld.phase = 'roundend';
  remoteOld.ready = { 0: { on: true, at: 10 }, 1: { on: true, at: 10 } };
  const outH = SOM.mergeState(hostFin, remoteOld, { seat: 0, isHost: true });
  eq(outH.phase, 'finished');
  eq(outH.ready, {});

  const memberOld = sampleState();
  memberOld.phase = 'roundend';
  memberOld.ready = { 1: { on: true, at: 10 } };
  const outM = SOM.mergeState(memberOld, hostFin, { seat: 1, isHost: false });
  eq(outM.phase, 'finished');
  eq(outM.ready, {});

  const hostFin2 = sampleState();
  hostFin2.phase = 'finished';
  hostFin2.ready = { 0: { on: true, at: 20 } };
  const memberFin = sampleState();
  memberFin.phase = 'finished';
  memberFin.ready = { 1: { on: true, at: 21 } };
  eq(SOM.mergeState(hostFin2, memberFin, { seat: 0, isHost: true }).ready,
    { 0: { on: true, at: 20 }, 1: { on: true, at: 21 } });
});

test('回归：终局 finish 后推送合并不复活 ready，hostTick 不自动重开', () => {
  const S = mk({ settings: { rounds: 3 } });
  S.round = 3;
  solveTurn(S, T0);
  SOM.passTurn(S, 1, T0 + 1);
  SOM.hostTick(S, T0 + 1);
  eq(S.phase, 'roundend');
  SOM.setReady(S, 0, true, T0 + 2);
  SOM.setReady(S, 1, true, T0 + 2);
  eq(SOM.hostTick(S, T0 + 2), true);
  eq(S.phase, 'finished');
  eq(S.result, 'done');
  eq(S.ready, {});

  // 模拟落库远端仍是 roundend 全 ready 的旧状态，房主推送前合并
  const staleRemote = JSON.parse(JSON.stringify(S));
  staleRemote.phase = 'roundend';
  staleRemote.result = null;
  staleRemote.resultBy = null;
  staleRemote.ready = { 0: { on: true, at: T0 + 2 }, 1: { on: true, at: T0 + 2 } };
  const merged = SOM.mergeState(S, staleRemote, { seat: 0, isHost: true });
  eq(merged.phase, 'finished');
  eq(merged.ready, {});

  // 房主下一次 tick 不应重开
  eq(SOM.hostTick(S, T0 + 3), false);
  eq(S.phase, 'finished');
  eq(S.gameNo, 1);
  eq(S.round, 3);

  // 结束页双方重新 ready 后才重开
  SOM.setReady(S, 0, true, T0 + 10);
  const memberReady = JSON.parse(JSON.stringify(S));
  memberReady.ready = { 0: { on: true, at: T0 + 10 }, 1: { on: true, at: T0 + 11 } };
  const S2 = SOM.mergeState(S, memberReady, { seat: 0, isHost: true });
  eq(S2.ready[1], { on: true, at: T0 + 11 });
  eq(SOM.hostTick(S2, T0 + 12), true);
  eq(S2.gameNo, 2);
  eq(S2.round, 1);
  eq(S2.phase, 'playing');
});

/* ========== 11. v2 协议：tx / 确定性本地转换 / 合并 ========== */

function mk2(opts) {
  opts = opts || {};
  const settings = Object.assign(
    { packId: 'animals', rounds: 3, turnTime: 60, lifeMode: false, lifeCount: 3, askMode: 'text' },
    opts.settings || {}
  );
  return SOM.createState({
    settings,
    seatNames: opts.seatNames || ['阿山', '小海'],
    pool: opts.pool,
    now: opts.now == null ? T0 : opts.now,
    rng: opts.rng || seedRng(opts.seed || 7),
    v2: true,
  });
}

function clone(v) { return JSON.parse(JSON.stringify(v)); }

function stripMeta(v) {
  if (!v || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(stripMeta);
  const out = {};
  Object.keys(v).forEach((k) => {
    if (k === 'tx' || k === 'txId' || k === 'c' || k === 'id') return;
    out[k] = stripMeta(v[k]);
  });
  return out;
}

function memStore() {
  const data = {};
  return {
    getItem: (k) => (Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

section('v2 tx 与确定性本地转换');

test('createState(v2) 盖 tx 且锚点/镜像可读', () => {
  const S = mk2();
  const tx = SOM.txOf(S);
  ok(tx, 'tx exists');
  eq(tx.v, 2);
  eq(tx.kind, 'start');
  eq(tx.by, 0);
  eq(SOM.isV2(S), true);
  eq(S.turn.tx.id, tx.id);
  const legacy = mk();
  eq(SOM.isV2(legacy), false);
  eq(SOM.txOf(legacy), null);
});

test('localAction 与 legacy 动作+hostTick 等价（文本 ask/answer/pass/guess）', () => {
  const A = mk2();
  const B = mk();
  eq(SOM.localAction(A, 0, 'ask', '我是动物吗？', T0 + 10, 'a-ask').ok, true);
  eq(SOM.ask(B, 0, '我是动物吗？', T0 + 10).ok, true);
  eq(SOM.hostTick(B, T0 + 10), true);
  eq(stripMeta(A), stripMeta(B), 'ask 等价');
  eq(SOM.txOf(A).kind, 'ask');

  eq(SOM.localAction(A, 1, 'answer', 'yes', T0 + 12, 'a-ans').ok, true);
  eq(SOM.answer(B, 1, 'yes', T0 + 12).ok, true);
  eq(stripMeta(A), stripMeta(B), 'answer 等价');

  eq(SOM.localAction(A, 0, 'pass', null, T0 + 15, 'a-pass').ok, true);
  eq(SOM.passTurn(B, 0, T0 + 15).ok, true);
  eq(SOM.hostTick(B, T0 + 15), true);
  eq(stripMeta(A), stripMeta(B), 'pass 等价');

  const C = mk2();
  const D = mk();
  SOM.localAction(C, 0, 'ask', '问题', T0 + 20, 'c-ask');
  SOM.ask(D, 0, '问题', T0 + 20);
  SOM.hostTick(D, T0 + 20);
  eq(SOM.localAction(C, 0, 'guess', C.cards[0], T0 + 25, 'c-guess').ok, true);
  eq(SOM.guess(D, 0, D.cards[0], T0 + 25).ok, true);
  eq(SOM.hostTick(D, T0 + 25), true);
  eq(stripMeta(C), stripMeta(D), 'guess 等价');
  eq(SOM.txOf(C).kind, 'guess');
  eq(C.lastReveal.txId, SOM.txOf(C).id);

  const E = mk2();
  const F = mk();
  eq(SOM.localAction(E, 0, 'guess', E.cards[0], T0 + 30, 'e-direct-guess').ok, true);
  eq(SOM.guess(F, 0, F.cards[0], T0 + 30).ok, true);
  eq(SOM.hostTick(F, T0 + 30), true);
  eq(stripMeta(E), stripMeta(F), 'ask 阶段直接猜等价');
  eq(E.solved[0].questions, 0);
});

test('localAction 与 legacy 等价（语音猜词 / 生命模式猜错 / ready）', () => {
  const A = mk2({ settings: { askMode: 'voice' } });
  const B = mk({ settings: { askMode: 'voice' } });
  eq(SOM.localAction(A, 0, 'guess', A.cards[0], T0 + 5, 'v-g').ok, true);
  eq(SOM.guess(B, 0, B.cards[0], T0 + 5).ok, true);
  eq(SOM.hostTick(B, T0 + 5), true);
  eq(stripMeta(A), stripMeta(B), '语音猜中等价');

  const L = mk2({ settings: { askMode: 'voice', lifeMode: true, lifeCount: 2 }, seatNames: ['a', 'b', 'c'] });
  const M = mk({ settings: { askMode: 'voice', lifeMode: true, lifeCount: 2 }, seatNames: ['a', 'b', 'c'] });
  eq(SOM.localAction(L, 0, 'guess', wrongWord(L, 0), T0 + 6, 'l-g').ok, true);
  eq(SOM.guess(M, 0, wrongWord(M, 0), T0 + 6).ok, true);
  eq(SOM.hostTick(M, T0 + 6), true);
  eq(stripMeta(L), stripMeta(M), '生命模式猜错等价');
  eq(L.lives[0], 1);

  const R = mk2();
  const Q = mk();
  SOM.localAction(R, 0, 'ask', '问', T0 + 10, 'r-a');
  SOM.ask(Q, 0, '问', T0 + 10);
  SOM.hostTick(Q, T0 + 10);
  SOM.localAction(R, 0, 'guess', R.cards[0], T0 + 11, 'r-g');
  SOM.guess(Q, 0, Q.cards[0], T0 + 11);
  SOM.hostTick(Q, T0 + 11);
  SOM.localAction(R, 1, 'pass', null, T0 + 12, 'r-p');
  SOM.passTurn(Q, 1, T0 + 12);
  SOM.hostTick(Q, T0 + 12);
  eq(R.phase, 'roundend');
  eq(SOM.localAction(R, 1, 'ready', { on: true }, T0 + 13, 'r-r').ok, true);
  eq(SOM.setReady(Q, 1, true, T0 + 13).ok, true);
  eq(stripMeta(R), stripMeta(Q), 'ready 等价');
});

test('localAction 超时拒绝；hostTick v2 宽限期只在 opts.graceMs 生效', () => {
  const S = mk2();
  const dl = S.deadline;
  eq(SOM.localAction(S, 0, 'ask', '太晚了', dl + 1, 'late'), { ok: false, error: 'EXPIRED' });
  eq(SOM.hostTick(S, dl + 1, { graceMs: 1400 }), false, '宽限期内不超时');
  eq(SOM.hostTick(S, dl + 1399, { graceMs: 1400 }), false, '宽限期末尾仍不超时');
  eq(SOM.hostTick(S, dl + 1400, { graceMs: 1400 }), true, '宽限期外超时');
  eq(SOM.txOf(S).kind, 'timeout');
  eq(SOM.txOf(S).seq, SOM.intentBase(mk2()).seq + 1);
  eq(S.turn.n, 2);
});

test('markDeparted / setNextPack 盖 tx', () => {
  const S = mk2();
  eq(SOM.markDeparted(S, 1, T0 + 10), true);
  eq(SOM.txOf(S).kind, 'depart');
  eq(SOM.txOf(S).by, 1);

  const R = mk2();
  SOM.localAction(R, 0, 'ask', '问', T0 + 10, 'x-a');
  SOM.localAction(R, 0, 'guess', R.cards[0], T0 + 11, 'x-g');
  SOM.localAction(R, 1, 'pass', null, T0 + 12, 'x-p');
  eq(R.phase, 'roundend');
  const seqBefore = SOM.txOf(R).seq;
  eq(SOM.setNextPack(R, 'fruits', T0 + 13).changed, true);
  eq(SOM.txOf(R).kind, 'config');
  eq(SOM.txOf(R).seq, seqBefore + 1);
});

section('v2 合并');

test('同 seq 远端胜出；更大 seq 胜出；冲突双方收敛到落库方', () => {
  const base = mk2();
  const A = clone(base);
  const B = clone(base);
  SOM.localAction(A, 0, 'ask', 'A 的问题', T0 + 10, 'opA');
  SOM.localAction(B, 0, 'ask', 'B 的问题', T0 + 10, 'opB');
  eq(SOM.txOf(A).seq, SOM.txOf(B).seq, '同 base 同 seq');
  const mergedMember = SOM.mergeState(B, A, { seat: 1, isHost: false });
  eq(SOM.txOf(mergedMember).id, 'opA', '远端(落库方)同 seq 胜出');
  eq(mergedMember.turn.question, 'A 的问题');
  const mergedHost = SOM.mergeState(B, A, { seat: 0, isHost: true });
  eq(SOM.txOf(mergedHost).id, 'opA', '房主合并同 seq 同样取远端落库方');
  const convA = SOM.mergeState(A, A, { seat: 0, isHost: true });
  const convB = SOM.mergeState(B, A, { seat: 1, isHost: false });
  eq(SOM.txOf(convA).id, SOM.txOf(convB).id, '双方收敛');

  const C = clone(A);
  SOM.localAction(C, 0, 'pass', null, T0 + 20, 'opC');
  eq(SOM.txOf(C).seq, SOM.txOf(A).seq + 1);
  const mergedHigh = SOM.mergeState(A, C, { seat: 0, isHost: true });
  eq(SOM.txOf(mergedHigh).id, 'opC', '更高 seq 胜出');
});

test('锚点 tx 在顶层 tx 缺失时仍可读出并参与合并', () => {
  const base = mk2();
  const local = clone(base);
  SOM.localAction(local, 0, 'ask', '锚点问题', T0 + 10, 'anchorTx');
  delete local.tx;
  eq(SOM.txOf(local).id, 'anchorTx', 'turn.tx 兜底');
  const merged = SOM.mergeState(local, base, { seat: 0, isHost: false });
  eq(SOM.txOf(merged).id, 'anchorTx', '锚点 tx 胜出旧 base');
  eq(merged.turn.question, '锚点问题');

  const roundLocal = clone(local);
  SOM.localAction(roundLocal, 0, 'pass', null, T0 + 15, 'afterAnchor');
  SOM.localAction(roundLocal, 1, 'ask', '轮到我了', T0 + 16, 'ask2');
  SOM.localAction(roundLocal, 1, 'guess', roundLocal.cards[1], T0 + 17, 'g1');
  SOM.localAction(roundLocal, 0, 'pass', null, T0 + 18, 'p1');
  eq(roundLocal.phase, 'roundend');
  delete roundLocal.tx;
  delete roundLocal.turn;
  eq(SOM.txOf(roundLocal).id, 'p1', 'roundResult.tx 兜底');
});

test('房主配置字段房主为准；派生字段随胜者整体切换；座次字段按 c 合并', () => {
  const base = mk2();
  const host = clone(base);
  const member = clone(base);
  member.settings = Object.assign({}, member.settings, { packId: 'fruits', rounds: 8 });
  member.cards = { 0: '假词', 1: '假词2' };
  member.racks = { 0: ['假词'], 1: ['假词2'] };
  const m1 = SOM.mergeState(member, host, { seat: 1, isHost: false });
  eq(m1.settings.packId, host.settings.packId, '成员合并以房主配置为准');
  eq(m1.cards, host.cards);
  const m2 = SOM.mergeState(host, member, { seat: 0, isHost: true });
  eq(m2.settings.packId, host.settings.packId, '房主合并保留本地配置');
  eq(m2.cards, host.cards);

  const A = clone(base);
  SOM.localAction(A, 0, 'ask', '问题', T0 + 10, 'q1');
  const B = clone(A);
  SOM.localAction(A, 1, 'answer', 'yes', T0 + 11, 'ansA');
  SOM.localAction(A, 1, 'answer', 'no', T0 + 12, 'ansA2');
  const older = clone(A);
  older.answers[1] = { n: 1, value: 'yes', at: T0 + 11, c: 1, id: 'ansA' };
  const merged = SOM.mergeState(A, older, { seat: 1, isHost: false });
  eq(merged.answers[1].c, 2, '较大 c 保留');
  eq(merged.answers[1].value, 'no');
  const tieL = clone(A);
  tieL.answers[1] = { n: 1, value: 'yes', at: T0 + 12, c: 2, id: 'tie' };
  const tieM = SOM.mergeState(tieL, A, { seat: 1, isHost: false });
  eq(tieM.answers[1].value, 'no', '同 c/at 取远端');
  eq(B.answers, {});
});

/* ========== 12. 发件箱 outbox ========== */

section('outbox 判定');

function txItem(over) {
  return Object.assign({
    id: 'txA', seat: 0, kind: 'ask', payload: '我是动物吗？', mode: 'tx',
    baseSeq: 1, baseGameNo: 1, baseRound: 1, basePhase: 'playing',
    baseTurnN: 1, baseStep: 'ask', createdAt: 1000,
  }, over || {});
}

test('tx 意图：未落库保持 pending，落库接受，竞争/超时拒绝，过期清理', () => {
  const base = mk2();
  const committed = clone(base);
  SOM.localAction(committed, 0, 'ask', '我是动物吗？', T0 + 10, 'txA');
  let item = txItem();
  eq(SOM_OUTBOX.create({ storage: memStore(), now: () => 1500 }).evaluate(item, committed, { committed: false }).status, 'pending');
  eq(SOM_OUTBOX.create({ storage: memStore(), now: () => 1500 }).evaluate(item, committed, { committed: true }).status, 'accepted');

  const other = clone(base);
  SOM.localAction(other, 0, 'ask', '别的问题', T0 + 10, 'txB');
  const rej = SOM_OUTBOX.create({ storage: memStore(), now: () => 1500 }).evaluate(item, other, { committed: true });
  eq(rej.status, 'rejected');
  eq(rej.reason, 'superseded');

  const progressed = clone(committed);
  SOM.localAction(progressed, 0, 'guess', progressed.cards[0], T0 + 12, 'txG');
  eq(SOM_OUTBOX.create({ storage: memStore(), now: () => 1500 }).evaluate(item, progressed, { committed: true }).status, 'accepted',
    '后续转换推进后仍可由本座记录确认原意图已生效');

  const timeout = clone(base);
  SOM.hostTick(timeout, base.deadline + 1400, { graceMs: 1400 });
  const rejT = SOM_OUTBOX.create({ storage: memStore(), now: () => 1500 }).evaluate(item, timeout, { committed: true });
  eq(rejT.status, 'rejected');
  eq(rejT.reason, 'timeout');

  const later = SOM_OUTBOX.create({ storage: memStore(), now: () => 1000 + 30001, maxAgeMs: 30000 });
  eq(later.evaluate(item, base, { committed: false }).status, 'expired');
});

test('record 回退：房主处理的 tx 接受，竞争拒绝，落库记录接受', () => {
  const base = mk2();
  const rec = {
    id: 'recAsk', seat: 0, kind: 'ask', payload: '问题', mode: 'record', recordC: 1,
    baseSeq: 1, baseGameNo: 1, baseRound: 1, basePhase: 'playing',
    baseTurnN: 1, baseStep: 'ask', createdAt: 1000,
  };
  const box = SOM_OUTBOX.create({ storage: memStore(), now: () => 1500 });
  const processed = clone(base);
  SOM.localAction(processed, 0, 'ask', '问题', T0 + 10, 'hostTx');
  eq(box.evaluate(rec, processed, { committed: false }).status, 'accepted', '房主处理回退记录');

  const competed = clone(base);
  SOM.localAction(competed, 0, 'ask', '别的问题', T0 + 10, 'hostOther');
  eq(box.evaluate(rec, competed, { committed: true }).status, 'rejected');

  const legacy = clone(base);
  SOM.ask(legacy, 0, '问题', T0 + 10);
  legacy.asks[0].id = 'recAsk';
  legacy.asks[0].c = 1;
  eq(box.evaluate(rec, legacy, { committed: true }).status, 'accepted', 'legacy 落库记录');
});

test('answer / ready：提交接受、晚到被改选覆盖、超时拒绝', () => {
  const base = mk2();
  SOM.localAction(base, 0, 'ask', '问题', T0 + 10, 'q1');
  const baseStep = clone(base);
  const box = SOM_OUTBOX.create({ storage: memStore(), now: () => 1500 });
  const ansItem = {
    id: 'ansA', seat: 1, kind: 'answer', payload: 'yes', mode: 'tx', recordC: 1,
    baseSeq: SOM.intentBase(baseStep).seq, baseGameNo: 1, baseRound: 1, basePhase: 'playing',
    baseTurnN: 1, baseStep: 'answer', createdAt: 1000,
  };
  const answered = clone(baseStep);
  SOM.localAction(answered, 1, 'answer', 'yes', T0 + 12, 'ansA');
  eq(box.evaluate(ansItem, answered, { committed: false }).status, 'pending');
  eq(box.evaluate(ansItem, answered, { committed: true }).status, 'accepted');

  const newer = clone(answered);
  SOM.localAction(newer, 1, 'answer', 'no', T0 + 13, 'ansB');
  const rej = box.evaluate(ansItem, newer, { committed: false });
  eq(rej.status, 'rejected');
  eq(rej.reason, 'superseded');

  const moved = clone(baseStep);
  SOM.localAction(moved, 0, 'pass', null, T0 + 20, 'p1');
  const rejT = box.evaluate(ansItem, moved, { committed: true });
  eq(rejT.status, 'rejected');
  eq(rejT.reason, 'timeout');

  const roundEnd = mk2();
  SOM.localAction(roundEnd, 0, 'ask', '问题', T0 + 10, 'q1');
  SOM.localAction(roundEnd, 0, 'guess', roundEnd.cards[0], T0 + 11, 'g1');
  SOM.localAction(roundEnd, 1, 'pass', null, T0 + 12, 'p2');
  eq(roundEnd.phase, 'roundend');
  const readyItem = {
    id: 'rdA', seat: 1, kind: 'ready', payload: { on: true }, mode: 'tx', recordC: 1,
    baseSeq: SOM.intentBase(roundEnd).seq, baseGameNo: 1, baseRound: 1, basePhase: 'roundend',
    baseTurnN: 0, baseStep: '', createdAt: 1000,
  };
  const readyState = clone(roundEnd);
  SOM.localAction(readyState, 1, 'ready', { on: true }, T0 + 13, 'rdA');
  eq(box.evaluate(readyItem, readyState, { committed: true }).status, 'accepted');
  const nextRound = clone(readyState);
  SOM.hostNextRound(nextRound, T0 + 14, seedRng(3), SOM.poolWords('animals'));
  eq(nextRound.phase, 'playing');
  eq(box.evaluate(readyItem, nextRound, { committed: true }).status, 'accepted', '准备在阶段推进后视为已接受');
  const readyNewer = clone(readyState);
  SOM.localAction(readyNewer, 1, 'ready', { on: false }, T0 + 15, 'rdB');
  eq(box.evaluate(readyItem, readyNewer, { committed: false }).reason, 'superseded');
});

test('持久化 / 去重 / sync 移除已解决项', () => {
  const store = memStore();
  const box1 = SOM_OUTBOX.create({ storage: store, now: () => 1000 });
  const a = box1.enqueue('1234', txItem());
  const b = box1.enqueue('1234', txItem());
  eq(box1.pending('1234').length, 1);
  eq(a.id, b.id);
  ok(a.createdAt > 0);
  const box2 = SOM_OUTBOX.create({ storage: store, now: () => 1200 });
  eq(box2.pending('1234').length, 1, '新实例读取到持久化意图');
  const base = mk2();
  const out = box2.sync('1234', base, { committed: false });
  eq(out.pending.length, 1);
  eq(out.resolved.length, 0);
  const later = SOM_OUTBOX.create({ storage: store, now: () => 1000 + 30001, maxAgeMs: 30000 });
  const out2 = later.sync('1234', base, { committed: false });
  eq(out2.resolved.map((x) => x.status), ['expired']);
  eq(SOM_OUTBOX.create({ storage: store }).pending('1234').length, 0);

  const box3 = SOM_OUTBOX.create({ storage: store, now: () => 1000 });
  const c = box3.enqueue('9999', txItem({ id: 'one' }));
  box3.markAttempt('9999', c.id);
  eq(box3.pending('9999')[0].attempts, 1);
  box3.discard('9999', c.id);
  eq(box3.pending('9999').length, 0);
  box3.enqueue('9999', txItem({ id: 'keep' }));
  box3.clearRoom('9999');
  eq(box3.pending('9999').length, 0);
});

test('混合版本：旧成员无 c/id 记录经锚点 tx 合并仍保留且不丢房主配置', () => {
  const host = mk2({ seatNames: ['甲', '乙'] });
  SOM.localAction(host, 0, 'ask', '我是动物吗？', T0 + 10, 'mixAsk');
  // 模拟旧客户端：无顶层 tx、记录无 c/id，只整体复制 turn 锚点
  const legacyMember = clone(host);
  legacyMember.settings = Object.assign({}, legacyMember.settings, { packId: 'fruits' });
  eq(SOM.answer(legacyMember, 1, 'yes', T0 + 12).ok, true, 'legacy answer');
  delete legacyMember.tx;
  delete legacyMember.asks[0].c;
  delete legacyMember.asks[0].id;
  const merged = SOM.mergeState(host, legacyMember, { seat: 0, isHost: true });
  eq(SOM.txOf(merged).id, 'mixAsk', '锚点 tx 保留');
  eq(merged.settings.packId, host.settings.packId, '房主配置不被旧成员覆盖');
  eq(merged.answers[1].value, 'yes', '旧成员回答记录合并保留');
});

test('确定性乱序/重复包模拟：多端收敛、无重复计分、每个意图有明确结果', () => {
  const settings = { packId: 'animals', rounds: 3, turnTime: 90, lifeMode: false, lifeCount: 3, askMode: 'text' };
  const base = mk2({ settings, seatNames: ['甲', '乙', '丙'], seed: 19 });
  const rng = seedRng(123);
  const nowBox = () => T0 + 2100;
  const mkClient = (seat, isHost) => ({
    seat,
    isHost,
    S: clone(base),
    box: SOM_OUTBOX.create({ storage: memStore(), now: nowBox }),
    lastAnsN: 0,
  });
  const clients = [mkClient(0, true), mkClient(1, false), mkClient(2, false)];
  const packets = [];
  const intents = [];
  let tick = 0;
  let idSeq = 0;

  const emit = (fromSeat, st) => {
    clients.forEach((c) => {
      if (c.seat === fromSeat) return;
      const delay = 1 + Math.floor(rng() * 4);
      packets.push({ to: c.seat, st: clone(st), at: tick + delay });
      if (rng() < 0.25) packets.push({ to: c.seat, st: clone(st), at: tick + delay + 1 + Math.floor(rng() * 3) });
    });
  };
  const deliverDue = () => {
    for (;;) {
      const due = [];
      packets.forEach((p, i) => { if (p.at <= tick) due.push(i); });
      if (!due.length) break;
      const pick = due[Math.floor(rng() * due.length)];
      const p = packets.splice(pick, 1)[0];
      const c = clients.find((x) => x.seat === p.to);
      if (c) c.S = SOM.mergeState(c.S, p.st, { seat: c.seat, isHost: c.isHost });
    }
  };
  const logical = () => T0 + 1000 + tick * 100;
  const act = (c, kind, payload, baseInfo) => {
    const id = 'sim-' + (++idSeq) + '-' + kind;
    const r = SOM.localAction(c.S, c.seat, kind, payload, logical(), id);
    if (!r || !r.ok) return false;
    intents.push({
      id: id, seat: c.seat, kind: kind, payload: payload, mode: 'tx',
      baseSeq: baseInfo.seq, baseGameNo: baseInfo.gameNo, baseRound: baseInfo.round,
      basePhase: baseInfo.phase, baseTurnN: baseInfo.turnN, baseStep: baseInfo.step,
      createdAt: T0 + 1000,
    });
    emit(c.seat, c.S);
    return true;
  };
  const answersVals = ['yes', 'no', 'sorta', 'idk'];
  let round2Started = false;
  let guard = 0;

  while (tick < 500 && !round2Started && guard++ < 500) {
    tick += 1;
    deliverDue();
    const H = clients[0].S;
    if (H.phase === 'playing' && H.turn) {
      const n = H.turn.n;
      if (H.turn.step === 'ask') {
        const A = clients.find((c) => c.seat === H.turn.seat);
        if (A && A.S.phase === 'playing' && A.S.turn && A.S.turn.seat === A.seat && A.S.turn.step === 'ask' && A.S.turn.n === n) {
          act(A, 'ask', '模拟问题#' + n, SOM.intentBase(A.S));
        }
      } else if (H.turn.step === 'answer') {
        clients.forEach((c) => {
          if (c.seat === H.turn.seat) return;
          const cs = c.S;
          if (cs.phase !== 'playing' || !cs.turn || cs.turn.n !== n || cs.turn.step !== 'answer') return;
          if (c.lastAnsN === n) return;
          const val = answersVals[Math.floor(rng() * answersVals.length)];
          c.lastAnsN = n;
          act(c, 'answer', val, SOM.intentBase(cs));
        });
        const A = clients.find((c) => c.seat === H.turn.seat);
        if (A && A.S.phase === 'playing' && A.S.turn && A.S.turn.seat === A.seat && A.S.turn.step === 'answer' && A.S.turn.n === n) {
          act(A, 'guess', A.S.cards[String(A.seat)], SOM.intentBase(A.S));
        }
      }
    } else if (H.phase === 'roundend' && H.roundResult && H.roundResult.round === 1) {
      clients.forEach((c) => {
        if (c.S.phase !== 'roundend') return;
        if (c.S.ready && c.S.ready[c.seat] && c.S.ready[c.seat].on) return;
        act(c, 'ready', { on: true }, SOM.intentBase(c.S));
      });
      if (H.ready && H.ready['0'] && H.ready['0'].on && H.ready['1'] && H.ready['1'].on && H.ready['2'] && H.ready['2'].on) {
        const okNext = SOM.hostNextRound(H, logical(), seedRng(31), SOM.poolWords('animals'));
        if (okNext) {
          emit(0, H);
          round2Started = true;
        }
      }
    }
  }
  ok(round2Started, '模拟未推进到第 2 局 tick=' + tick);
  // 投递全部剩余包并再合并一轮，验证收敛
  packets.forEach((p) => { p.at = -1; });
  tick += 1;
  deliverDue();
  tick += 1;
  deliverDue();

  const a = clients[0].S;
  clients.forEach((c) => {
    eq(stripMeta(c.S), stripMeta(a), '席位 ' + c.seat + ' 与服务端房主收敛');
    eq(SOM.txOf(c.S).id, SOM.txOf(a).id, 'tx id 收敛');
    eq(c.S.round, 2, '进入第 2 局');
  });
  eq(a.history.length, 1, '第 1 局只结算一次');
  const histSum = a.history[0].rows.reduce((s, r) => s + (Number(r.pts) || 0), 0);
  const scoreSum = Object.keys(a.scores).reduce((s, k) => s + (Number(a.scores[k]) || 0), 0);
  eq(scoreSum, histSum, '分数与历史结算一致，无重复计分');
  eq(new Set(a.history[0].rows.map((r) => r.seat)).size, a.seatNames.length, '历史行每个座位唯一');
  ok(intents.length >= 8, '模拟动作数不足: ' + intents.length);
  intents.forEach((it) => {
    const res = clients[0].box.evaluate(it, a, { committed: true });
    ok(res && (res.status === 'accepted' || res.status === 'rejected'),
      '意图未得到明确终态: ' + it.kind + ' ' + show(res));
  });
});

/* ---------- 汇总 ---------- */

if (failures.length) {
  console.error(`\n✗ ${failures.length} failed, ${passed} passed\n`);
  failures.forEach((f) => console.error('  ' + f + '\n'));
  process.exit(1);
} else {
  console.log(`✓ all ${passed} tests passed`);
}
