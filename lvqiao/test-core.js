/* 驴桥 · 新版规则引擎测试（node test-core.js） */
'use strict';

globalThis.LQ_CARDS = require('./cards.js').CARDS;
const G = require('./game.js');
const assert = require('assert');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok - ' + name);
  } catch (e) {
    console.error('FAIL - ' + name);
    console.error(e && e.stack || e);
    process.exitCode = 1;
  }
}

function rngFactory(seed) {
  let a = seed >>> 0;
  return function () {
    a += 0x6D2B79F5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mk(opts) {
  opts = opts || {};
  const now = opts.now || 1000000;
  const seed = opts.seed || 42;
  const S = G.createState({
    settings: Object.assign({ turnSeconds: 0, narrateMode: 'text' }, opts.settings || {}),
    seatNames: opts.seatNames || ['甲', '乙', '丙'],
    departed: opts.departed,
    now: now,
    rng: rngFactory(seed)
  });
  assert(S, 'state created');
  return { S, now, rng: opts.rng || rngFactory(seed + 1) };
}

function step(S, now, rng) {
  return G.hostTick(S, now, rng || Math.random);
}

function actAndTick(S, now, rng, fn) {
  const r = fn();
  assert.strictEqual(r.ok, true, 'action ok: ' + JSON.stringify(r));
  return step(S, now, rng);
}

function playNarrStep(S, now, rng) {
  const p = S.pending;
  assert(p && p.kind === 'playCard', 'expected playCard pending');
  const hand = S.hands[p.seat] || [];
  const pick = hand.find(id => S.narr.cards.indexOf(id) < 0) || hand[0];
  assert(pick, 'has playable card');
  actAndTick(S, now, rng, () => G.playCard(S, p.seat, pick, '续写一句', now));
}

function runNarrationToRecall(S, now, rng, totalStories) {
  S.rounds = totalStories;
  let t = now;
  let guard = 0;
  while (!S.recall && S.phase === 'playing' && guard++ < 500) {
    if (S.gap) { t = Math.max(t, Number(S.gap.until) + 1); step(S, t, rng); continue; }
    if (!S.pending) { t += 10; step(S, t, rng); continue; }
    playNarrStep(S, t, rng);
  }
  assert(S.recall, 'entered recall phase');
  return t;
}

test('卡牌库 158 张且 id/中文名唯一', () => {
  const cards = G.allCards();
  assert.strictEqual(cards.length, 158);
  assert.strictEqual(new Set(cards.map(c => c.id)).size, 158);
  assert.strictEqual(new Set(cards.map(c => c.zh)).size, 158);
  assert.strictEqual(G.findCardIdByWord('披萨'), 't000');
  assert.strictEqual(G.cardZh('t000'), '披萨');
});

test('昵称 / 故事 / 猜测 / 设置校验（仅新版、无候选词设置）', () => {
  assert.strictEqual(G.validateName('  阿 明  ').name, '阿 明');
  assert.strictEqual(G.validateName('').ok, false);
  assert.strictEqual(G.validateName('一二三四五六七八九十十一十二').ok, false);
  assert.strictEqual(G.validateStory('').ok, false);
  assert.strictEqual(G.validateStory('a'.repeat(241)).ok, false);
  assert.strictEqual(G.validateStory(' 很长故事 ').text, '很长故事');
  assert.strictEqual(G.validateGuess('').ok, false);
  assert.strictEqual(G.validateGuess('a'.repeat(41)).ok, false);
  assert.strictEqual(G.validateGuess(' 披萨 ').text, '披萨');
  assert.deepStrictEqual(G.normalizeSettings({ ruleset: 'classic', turnSeconds: 99, guessPool: true }),
    { ruleset: 'modern', turnSeconds: 0, narrateMode: 'voice' });
  assert.deepStrictEqual(G.normalizeSettings({ ruleset: 'first', turnSeconds: 30, guessPool: false }),
    { ruleset: 'modern', turnSeconds: 30, narrateMode: 'voice' });
  assert.deepStrictEqual(G.normalizeSettings({ turnSeconds: 15, narrateMode: 'voice' }),
    { ruleset: 'modern', turnSeconds: 15, narrateMode: 'voice' });
  assert.deepStrictEqual(G.normalizeSettings({ turnSeconds: 15, narrateMode: 'text' }),
    { ruleset: 'modern', turnSeconds: 15, narrateMode: 'text' });
  assert.deepStrictEqual(G.normalizeSettings({ narrateMode: 'weird' }),
    { ruleset: 'modern', turnSeconds: 0, narrateMode: 'voice' });
  assert.deepStrictEqual(G.DEFAULT_SETTINGS, { ruleset: 'modern', turnSeconds: 0, narrateMode: 'voice' });
  assert.deepStrictEqual(G.RULESET_ORDER, ['modern']);
  assert.deepStrictEqual(Object.keys(G.RULESETS), ['modern']);
  assert.strictEqual(G.tellStory, undefined);
  assert.strictEqual(G.pileStops, undefined);
});

test('3 人新版开局：手牌 6 张、叙事顺序 9 步、无经典残留字段', () => {
  const { S, now, rng } = mk({ seed: 3 });
  assert.strictEqual(S.phase, 'playing');
  assert.strictEqual(S.ruleset, 'modern');
  assert.strictEqual(S.rulesetName, '新版');
  assert.deepStrictEqual(S.settings, { ruleset: 'modern', turnSeconds: 0, narrateMode: 'text' });
  const defS = G.createState({ seatNames: ['甲', '乙', '丙'], now: 1000000, rng: rngFactory(4) });
  assert.deepStrictEqual(defS.settings, { ruleset: 'modern', turnSeconds: 0, narrateMode: 'voice' });
  assert.strictEqual(S.round, 1);
  assert.strictEqual(S.rounds, 3);
  assert.strictEqual(S.phaseName, 'narrate');
  assert.strictEqual(S.pending.kind, 'playCard');
  assert.strictEqual(S.pending.seat, 0);
  assert.strictEqual(S.pending.step, 1);
  assert.strictEqual(S.pending.total, 9);
  assert.strictEqual(S.narr.perPlayer, 3);
  assert.deepStrictEqual(S.narr.order, [0, 1, 2, 0, 1, 2, 0, 1, 2]);
  assert.strictEqual(S.hands[0].length, 6);
  assert.strictEqual(S.hands[1].length, 6);
  assert.strictEqual(S.hands[2].length, 6);
  assert.strictEqual(new Set([].concat(S.hands[0], S.hands[1], S.hands[2])).size, 18);
  assert.strictEqual(G.pileScore(S, 0), 0);
  assert.strictEqual(G.pileScore(S, 1), 0);
  assert.strictEqual(G.pileScore(S, 2), 0);
  assert.strictEqual('seen' in S, false);
  assert.strictEqual('board' in S, false);
  assert.strictEqual('bubbleCard' in S, false);
  assert.strictEqual(step(S, now, rng), false);
  assert.strictEqual(S.pending.kind, 'playCard');
});

test('4~6 人人数与每人出牌数；2 人 / 7 人 / 在座不足 3 人拒绝', () => {
  [[4, 2], [5, 2], [6, 1]].forEach(([n, per]) => {
    const names = Array.from({ length: n }, (_, i) => 'P' + (i + 1));
    const { S } = mk({ seatNames: names, seed: 20 + n });
    assert.strictEqual(S.rounds, n);
    assert.strictEqual(S.narr.perPlayer, per);
    assert.strictEqual(S.pending.total, n * per);
    assert.strictEqual(S.narr.order.length, n * per);
    const all = [];
    for (let i = 0; i < n; i++) {
      assert.strictEqual(S.hands[i].length, 6);
      all.push(...S.hands[i]);
    }
    assert.strictEqual(new Set(all).size, n * 6, n + ' 人手牌互不重复');
  });
  const two = G.createState({
    settings: { turnSeconds: 0 }, seatNames: ['甲', '乙'],
    now: 1000000, rng: rngFactory(1)
  });
  assert.strictEqual(two, null);
  const sevenNames = Array.from({ length: 7 }, (_, i) => 'P' + (i + 1));
  const seven = G.createState({
    settings: { turnSeconds: 0 }, seatNames: sevenNames,
    now: 1000000, rng: rngFactory(1)
  });
  assert.strictEqual(seven, null);
  const notEnoughActive = G.createState({
    settings: { turnSeconds: 0 }, seatNames: ['甲', '乙', '丙'], departed: [2],
    now: 1000000, rng: rngFactory(1)
  });
  assert.strictEqual(notEnoughActive, null);
});

test('新版 3 人整局跑通：叙事→补牌轮转→回忆→终局与赢家', () => {
  const { S, rng } = mk({ seed: 31 });
  let now = 1000000;
  let guard = 0;
  let guesses = 0;
  while (S.phase === 'playing' && guard++ < 5000) {
    if (S.gap) { now = Math.max(now, Number(S.gap.until) + 1); step(S, now, rng); continue; }
    if (!S.pending) { now += 10; step(S, now, rng); continue; }
    const p = S.pending;
    if (p.kind === 'playCard') {
      playNarrStep(S, now, rng);
    } else if (p.kind === 'guess') {
      const r = S.recall;
      const unnamed = r.cards.filter(id => r.named.indexOf(id) < 0);
      const target = unnamed.find(id => r.holders[id] !== p.seat);
      if (target) {
        // 手动输入中文词，验证引擎按词表解析与结算
        actAndTick(S, now, rng, () => G.guess(S, p.seat, G.cardZh(target), now));
        guesses++;
      } else {
        actAndTick(S, now, rng, () => G.passGuess(S, p.seat, now));
      }
    } else {
      throw new Error('unknown pending ' + p.kind);
    }
    now += 100;
  }
  assert.strictEqual(S.phase, 'finished');
  assert.strictEqual(S.result, 'done');
  assert.strictEqual(S.storiesModern.length, 3);
  assert(S.storiesModern.every(s => s.resolved));
  assert.strictEqual(S.storiesModern.reduce((a, s) => a + s.cards.length, 0), 27);
  assert(guesses > 0);
  assert.strictEqual(S.rankings.length, 3);
  const totalScore = S.rankings.reduce((a, r) => a + r.score, 0);
  assert.strictEqual(totalScore, 27, '全部猜中时 27 张故事牌都计入得分');
  const max = Math.max(...S.rankings.map(r => r.score));
  assert(S.winners.length >= 1);
  S.winners.forEach(w => assert.strictEqual(S.scores[w], max));
});

test('叙事完成：停顿至少 5 秒、补满 6 张手牌、首位顺时针移交、下一故事顺序正确', () => {
  const { S, rng } = mk({ seed: 35 });
  const now = 1000000;
  let guard = 0;
  while (S.storiesModern.length < 1 && guard++ < 100) playNarrStep(S, now, rng);
  assert.strictEqual(S.storiesModern.length, 1);
  assert.strictEqual(S.storiesModern[0].cards.length, 9);
  assert.strictEqual(S.storiesModern[0].starter, 0);
  assert(S.gap, 'story completion gap scheduled');
  assert.strictEqual(S.gap.kind, 'nextStory');
  assert.strictEqual(S.gap.next, 'narrate');
  assert.strictEqual(S.gap.nextRound, 2);
  assert.strictEqual(S.gap.until, now + G.GAP_MS);
  assert.strictEqual(S.narr, null, 'next story should wait for the host gap');
  assert.strictEqual(S.pending, null, 'no pending during story gap');
  assert.strictEqual(step(S, S.gap.until - 1, rng), false, 'host must not advance before 5s');
  assert.strictEqual(S.narr, null);
  assert.strictEqual(step(S, S.gap.until, rng), true, 'host advances after 5s');
  assert.strictEqual(S.gap, null);
  assert(S.narr, 'second story narration started');
  assert.strictEqual(S.narr.starter, 1);
  assert.strictEqual(S.pending.seat, 1);
  assert.deepStrictEqual(S.narr.order, [1, 2, 0, 1, 2, 0, 1, 2, 0]);
  for (let i = 0; i < 3; i++) assert.strictEqual(S.hands[i].length, 6);
  const all = [].concat(S.hands[0], S.hands[1], S.hands[2]);
  assert.strictEqual(new Set(all).size, 18);
});

test('线下语音叙事：最后一个故事打完后也需停顿至少 5 秒才进入回忆', () => {
  const { S, rng } = mk({ settings: { turnSeconds: 0, narrateMode: 'voice' }, seed: 36 });
  S.rounds = 1;
  let now = 1000000;
  let lastAt = now;
  let guard = 0;
  while (S.storiesModern.length < 1 && guard++ < 50) {
    const p = S.pending;
    assert(p && p.kind === 'playCard');
    const hand = S.hands[p.seat] || [];
    const pick = hand.find(id => S.narr.cards.indexOf(id) < 0) || hand[0];
    lastAt = now;
    actAndTick(S, now, rng, () => G.playCard(S, p.seat, pick, '', now));
    now += 10;
  }
  assert.strictEqual(S.storiesModern.length, 1);
  assert.strictEqual(S.gap.kind, 'nextStory');
  assert.strictEqual(S.gap.next, 'recall');
  assert.strictEqual(S.gap.until, lastAt + G.GAP_MS);
  assert.strictEqual(S.recall, null);
  assert.strictEqual(step(S, S.gap.until - 1, rng), false);
  assert.strictEqual(S.recall, null);
  assert.strictEqual(step(S, S.gap.until, rng), true);
  assert(S.recall, 'recall starts only after the 5s pause');
  assert.strictEqual(S.gap, null);
  assert.strictEqual(S.pending.kind, 'guess');
});

test('新版猜错 / 跳过不扣牌，连续一整圈失手结束故事并弃掉余牌', () => {
  const { S, rng } = mk({ seed: 41 });
  let now = 1000000;
  now = runNarrationToRecall(S, now, rng, 1);
  const p0 = S.pending;
  assert.strictEqual(p0.kind, 'guess');
  assert.strictEqual(p0.seat, 0);
  const r = S.recall;
  r.cards = ['t001', 't002', 't003'];
  r.holders = { t001: 0, t002: 1, t003: 2 };
  r.named = [];
  r.out = [];
  r.tempWon = {};
  r.failStreak = 0;
  r.order = [0, 1, 2];
  r.turnIdx = 0;
  r.turnSeat = 0;
  // 输入词库中存在但不在本故事里的词 → 猜错但不扣牌
  actAndTick(S, now + 10, rng, () => G.guess(S, 0, G.cardZh('t150'), now + 10));
  assert(S.recall, 'recall continues after wrong guess');
  assert.strictEqual(S.recall.failStreak, 1);
  assert.strictEqual(S.pending.seat, 1);
  assert.strictEqual(G.pileScore(S, 0), 0);
  actAndTick(S, now + 20, rng, () => G.passGuess(S, 1, now + 20));
  assert.strictEqual(S.recall.failStreak, 2);
  assert.strictEqual(S.pending.seat, 2);
  actAndTick(S, now + 30, rng, () => G.passGuess(S, 2, now + 30));
  assert.strictEqual(S.phase, 'playing', 'recap pause keeps game in playing phase');
  assert.strictEqual(S.recall, null);
  assert(S.gap, 'recall recap gap scheduled');
  assert.strictEqual(S.gap.kind, 'recallEnd');
  assert.strictEqual(S.gap.reason, 'failCircle');
  assert.strictEqual(S.gap.finished, true);
  assert(S.gap.awards.every(x => x.cards.length === 0), 'no cards awarded on fail circle');
  assert.strictEqual(S.storiesModern[0].resolved, true);
  assert.strictEqual(S.storiesModern[0].result.named.length, 0);
  assert.strictEqual(step(S, S.gap.until - 1, rng), false, 'finish waits for 5s');
  assert.strictEqual(S.phase, 'playing');
  assert.strictEqual(step(S, S.gap.until, rng), true);
  assert.strictEqual(S.phase, 'finished');
  assert.strictEqual(S.gap, null);
  assert.strictEqual(S.result, 'done');
  assert.strictEqual(S.rankings.every(x => x.score === 0), true);
  assert.strictEqual(S.winners.length, 3, '0 分并列共同获胜');
});

test('新版：剩余未命名词卡全在轮到者手里时自动归他', () => {
  const { S, rng } = mk({ seed: 45 });
  let now = 1000000;
  now = runNarrationToRecall(S, now, rng, 1);
  const order = S.recall.order.slice();
  const holder = order[1];
  const r = S.recall;
  r.cards = ['t001', 't002'];
  r.holders = { t001: holder, t002: holder };
  r.named = [];
  r.out = [];
  r.tempWon = {};
  r.failStreak = 0;
  r.turnIdx = 0;
  r.turnSeat = order[0];
  assert.strictEqual(S.pending.seat, order[0]);
  actAndTick(S, now + 10, rng, () => G.passGuess(S, order[0], now + 10));
  assert.strictEqual(S.phase, 'playing', 'recap pause before final settlement');
  assert.strictEqual(S.recall, null);
  assert(S.gap && S.gap.kind === 'recallEnd');
  assert.strictEqual(S.gap.reason, 'autoAward');
  assert.strictEqual(S.gap.finished, true);
  const row = S.gap.awards.find(x => x.seat === holder);
  assert(row && row.cards.length === 2, 'recap awards include auto-awarded cards');
  assert.strictEqual(G.pileScore(S, holder), 2);
  const award = S.journal.find(e => e.kind === 'autoAward');
  assert(award, 'autoAward journal recorded');
  assert.strictEqual(award.seat, holder);
  assert.strictEqual(award.cards.length, 2);
  assert.strictEqual(S.storiesModern[0].resolved, true);
  assert.strictEqual(S.storiesModern[0].result.named.length, 2);
  assert.strictEqual(step(S, S.gap.until - 1, rng), false);
  assert.strictEqual(step(S, S.gap.until, rng), true);
  assert.strictEqual(S.phase, 'finished');
  assert.strictEqual(S.gap, null);
  assert.strictEqual(S.scores[holder], 2);
  assert.deepStrictEqual(S.winners, [holder]);
});

test('回忆结算停顿：展示本轮各玩家获得的卡牌与原因，5 秒后房主才进下一轮或终局', () => {
  const { S, rng } = mk({ seed: 46 });
  let now = 1000000;
  now = runNarrationToRecall(S, now, rng, 2);
  const actor = S.pending.seat;
  const r = S.recall;
  const holder = r.order.find(s => s !== actor);
  r.cards = ['t001'];
  r.holders = { t001: holder };
  r.named = [];
  r.out = [];
  r.tempWon = {};
  r.wonBy = {};
  r.failStreak = 0;
  r.turnIdx = 0;
  r.turnSeat = actor;
  assert.strictEqual(S.pending.seat, actor);
  actAndTick(S, now + 10, rng, () => G.guess(S, actor, G.cardZh('t001'), now + 10));
  assert(S.gap && S.gap.kind === 'recallEnd');
  assert.strictEqual(S.gap.reason, 'allNamed');
  assert.strictEqual(S.gap.finished, false);
  assert.strictEqual(S.gap.round, 1);
  const row = S.gap.awards.find(x => x.seat === actor);
  assert(row && row.cards.length === 1 && row.cards[0] === 't001', 'recap shows cards won this round');
  assert.strictEqual(G.pileScore(S, actor), 1);
  assert.strictEqual(S.gap.until, now + 10 + G.GAP_MS);
  assert.strictEqual(step(S, S.gap.until - 1, rng), false);
  assert.strictEqual(S.recall, null);
  assert.strictEqual(step(S, S.gap.until, rng), true);
  assert.strictEqual(S.gap, null);
  assert(S.recall && S.recall.round === 2, 'second recall starts after pause');
  assert.strictEqual(S.recollectIdx, 1);
  // 第二轮回忆连续一整圈失手 → 结算弹窗停顿后终局
  now = S.gap ? S.gap.until : now + 10 + G.GAP_MS;
  let t = now;
  const order = S.recall.order.slice();
  for (let i = 0; i < order.length; i++) {
    const p = S.pending;
    assert(p && p.kind === 'guess');
    t += 10;
    actAndTick(S, t, rng, () => G.passGuess(S, p.seat, t));
  }
  assert(S.gap && S.gap.kind === 'recallEnd');
  assert.strictEqual(S.gap.reason, 'failCircle');
  assert.strictEqual(S.gap.finished, true);
  assert.strictEqual(S.phase, 'playing');
  assert.strictEqual(step(S, S.gap.until - 1, rng), false);
  assert.strictEqual(step(S, S.gap.until, rng), true);
  assert.strictEqual(S.phase, 'finished');
  assert.strictEqual(S.gap, null);
  assert.strictEqual(S.result, 'done');
});

test('行动时限：超时自动出牌与超时跳过猜测直到终局', () => {
  const { S, rng } = mk({ settings: { turnSeconds: 15 }, seed: 61 });
  let now = 1000000;
  let guard = 0;
  while (S.phase === 'playing' && guard++ < 1000) {
    now += 16000;
    step(S, now, rng);
  }
  assert.strictEqual(S.phase, 'finished');
  assert.strictEqual(S.result, 'done');
  assert.strictEqual(S.rankings.length, 3);
  assert(S.journal.some(e => e.kind === 'timeout'), 'timeout recorded');
  assert(S.journal.some(e => e.kind === 'narrateLine' && e.text === '（超时自动出牌）'), 'auto play recorded');
});

test('离席：跳过离席者叙事回合，在座不足 2 人时提前结束', () => {
  const { S, rng } = mk({ seed: 71 });
  const now = 1000000;
  assert.strictEqual(G.markDeparted(S, 0, now), true);
  assert.strictEqual(G.markDeparted(S, 0, now), false);
  assert.strictEqual(G.markDeparted(S, 99, now), false);
  assert(G.isDeparted(S, 0));
  const changed = step(S, now, rng);
  assert.strictEqual(changed, true);
  assert.strictEqual(S.pending.seat, 1);
  assert.strictEqual(S.narr.lines.length, 0, '离席者回合直接跳过，不代打出牌');
  assert.strictEqual(S.narr.pos, 1);
  assert(G.isActive(S, 1) && G.isActive(S, 2));
  G.markDeparted(S, 1, now + 10);
  step(S, now + 10, rng);
  assert.strictEqual(S.phase, 'finished');
  assert.strictEqual(S.result, 'giveup');
  assert.deepStrictEqual(S.winners, []);
});

test('mergeState：房主字段以房主为准，acts 按 at 合并，跨局丢弃旧 acts', () => {
  const host = mk({ seed: 81 }).S;
  const member = JSON.parse(JSON.stringify(host));
  host.pending.seat = 99;
  const m0 = G.mergeState(member, host, { seat: 1, isHost: false });
  assert.strictEqual(m0.pending.seat, 99, 'member takes host host-fields');
  host.acts = { 0: { nonce: 1, type: 'playCard', cardId: 't001', text: 'host', at: 100 } };
  member.acts = { 1: { nonce: 1, type: 'playCard', cardId: 't002', text: 'me', at: 200 } };
  const m1 = G.mergeState(member, host, { seat: 1, isHost: false });
  assert.strictEqual(m1.acts[0].text, 'host');
  assert.strictEqual(m1.acts[1].text, 'me', 'newer local own act preserved');
  const m2 = G.mergeState(host, member, { seat: 0, isHost: true });
  assert.strictEqual(m2.acts[1].text, 'me');
  assert.strictEqual(m2.acts[0].text, 'host');
  const nextHost = JSON.parse(JSON.stringify(host));
  nextHost.gameNo = 2;
  nextHost.acts = {};
  const m3 = G.mergeState(member, nextHost, { seat: 1, isHost: false });
  assert.deepStrictEqual(m3.acts, {}, 'old acts dropped across gameNo');
});

test('线下语音叙事：空故事文本可出牌推进并进入回忆，猜词仍手动输入', () => {
  const { S, rng } = mk({ settings: { turnSeconds: 0, narrateMode: 'voice' }, seed: 111 });
  let now = 1000000;
  let guard = 0;
  while (!S.recall && S.phase === 'playing' && guard++ < 1000) {
    if (S.gap) { now = Math.max(now, Number(S.gap.until) + 1); step(S, now, rng); continue; }
    if (!S.pending) { now += 10; step(S, now, rng); continue; }
    const p = S.pending;
    assert(p && p.kind === 'playCard', 'expected playCard pending');
    const hand = S.hands[p.seat] || [];
    const pick = hand.find(id => S.narr.cards.indexOf(id) < 0) || hand[0];
    assert(pick, 'has playable card');
    actAndTick(S, now, rng, () => G.playCard(S, p.seat, pick, '', now));
    now += 10;
  }
  assert(S.recall, 'entered recall in voice mode');
  assert.strictEqual(S.settings.narrateMode, 'voice');
  assert.strictEqual(S.storiesModern.length, 3);
  S.storiesModern.forEach(st => {
    assert.strictEqual(st.lines.length, 9);
    assert(st.lines.every(l => l.text === ''), 'voice lines should keep empty text');
    assert(/线下语音描述/.test(st.text), 'story text fallback missing');
  });
  assert.strictEqual(S.pending.kind, 'guess');
  const seat = S.pending.seat;
  const target = S.recall.cards.find(id => S.recall.holders[id] !== seat);
  assert(target, 'has guessable target');
  const holder = S.recall.holders[target];
  actAndTick(S, now, rng, () => G.guess(S, seat, G.cardZh(target), now));
  assert(S.recall.named.indexOf(target) >= 0, 'manual guess works in voice mode');
  const wb = S.recall.wonBy && S.recall.wonBy[target];
  assert(wb, 'guess records who/where the card came from');
  assert.strictEqual(wb.seat, seat);
  assert.strictEqual(wb.holder, holder);
  assert.strictEqual(wb.kind, 'guess');
});

test('回忆阶段按在座人数均分当前故事词卡，轮转顺序无重复', () => {
  [[3, 3], [4, 2], [5, 2], [6, 1]].forEach(([n, per]) => {
    const names = Array.from({ length: n }, (_, i) => 'P' + (i + 1));
    const { S, now, rng } = mk({ seatNames: names, seed: 120 + n });
    runNarrationToRecall(S, now, rng, 1);
    const r = S.recall;
    assert(r, n + ' 人局未进入回忆');
    assert.strictEqual(r.order.length, n, n + ' 人局轮转顺序长度应为 ' + n);
    assert.strictEqual(new Set(r.order).size, n, n + ' 人局轮转顺序不应有重复');
    assert.strictEqual(r.cards.length, n * per, n + ' 人局故事牌数异常');
    for (let s = 0; s < n; s++) {
      assert.strictEqual(r.dealt[s], per, n + ' 人局座位 ' + s + ' 应分到 ' + per + ' 张，实际 ' + r.dealt[s]);
    }
    const counts = {};
    r.cards.forEach(id => { const h = r.holders[id]; counts[h] = (counts[h] || 0) + 1; });
    for (let s = 0; s < n; s++) assert.strictEqual(counts[s], per, n + ' 人局 holders 座位 ' + s + ' 数量异常');
  });
});

test('重开：保留座位、时限与叙事模式设置，gameNo+1，状态重置', () => {
  const { S, rng } = mk({ settings: { turnSeconds: 30, narrateMode: 'voice' }, seed: 91 });
  const now = 1000000;
  G.finishGame(S, now, 'done');
  assert.strictEqual(S.phase, 'finished');
  const ok = G.restartGame(S, now + 100, rng);
  assert.strictEqual(ok, true);
  assert.strictEqual(S.phase, 'playing');
  assert.strictEqual(S.gameNo, 2);
  assert.strictEqual(S.round, 1);
  assert.strictEqual(S.rounds, 3);
  assert.strictEqual(S.result, null);
  assert.deepStrictEqual(S.settings, { ruleset: 'modern', turnSeconds: 30, narrateMode: 'voice' });
  assert.strictEqual(S.pending.kind, 'playCard');
  assert.strictEqual(S.pending.seat, 0);
  assert.strictEqual(S.piles[0].length, 0);
  assert.strictEqual(S.storiesModern.length, 0);
  const all = [].concat(S.hands[0], S.hands[1], S.hands[2]);
  assert.strictEqual(all.length, 18);
  assert.strictEqual(new Set(all).size, 18);
});

test('输入校验：非当前玩家 / 错误阶段 / 空内容 / 重复词被拒绝', () => {
  const { S } = mk({ seed: 101 });
  assert.strictEqual(G.playCard(S, 1, S.hands[1][0], 'x', 1).ok, false);
  assert.strictEqual(G.playCard(S, 'abc', S.hands[0][0], 'x', 1).ok, false);
  assert.strictEqual(G.playCard(S, 0, '', 'x', 1).ok, false);
  assert.strictEqual(G.playCard(S, 0, S.hands[0][0], '', 1).ok, false);
  assert.strictEqual(G.guess(S, 0, '披萨', 1).ok, false);
  assert.strictEqual(G.passGuess(S, 0, 1).ok, false);
  const played = S.hands[0][0];
  assert.strictEqual(G.playCard(S, 0, played, '第一句', 2).ok, true);
  step(S, 1000000, rngFactory(101));
  assert.strictEqual(S.pending.seat, 1);
  assert.strictEqual(G.playCard(S, 0, played, '错误回合', 3).ok, false);
  S.hands[1].push(played);
  const dup = G.playCard(S, 1, played, '重复词', 4);
  assert.strictEqual(dup.ok, false);
  assert.strictEqual(dup.error, 'DUP_STORY');
});

console.log('\n' + passed + ' tests passed');
