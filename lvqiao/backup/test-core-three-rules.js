/* 驴桥 · 规则引擎测试（node test-core.js） */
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
  const S = G.createState({
    settings: opts.settings || { ruleset: opts.ruleset || 'classic', turnSeconds: 0, guessPool: true },
    seatNames: opts.seatNames || ['甲', '乙', '丙'],
    departed: opts.departed,
    now: now,
    rng: rngFactory(opts.seed || 42)
  });
  assert(S, 'state created');
  return { S, now, rng: opts.rng || rngFactory(opts.seed || 42) };
}

function step(S, now, rng) {
  return G.hostTick(S, now, rng || Math.random);
}

function actAndTick(S, now, rng, fn) {
  const r = fn();
  assert.strictEqual(r.ok, true, 'action ok: ' + JSON.stringify(r));
  const changed = step(S, now, rng);
  return changed;
}

test('卡牌库 158 张且 id/中文名唯一', () => {
  const cards = G.allCards();
  assert.strictEqual(cards.length, 158);
  assert.strictEqual(new Set(cards.map(c => c.id)).size, 158);
  assert.strictEqual(new Set(cards.map(c => c.zh)).size, 158);
  assert.strictEqual(G.findCardIdByWord('披萨'), 't000');
  assert.strictEqual(G.cardZh('t000'), '披萨');
});

test('昵称 / 故事 / 设置校验', () => {
  assert.strictEqual(G.validateName('  阿 明  ').name, '阿 明');
  assert.strictEqual(G.validateName('').ok, false);
  assert.strictEqual(G.validateName('一二三四五六七八九十十一十二').ok, false);
  assert.strictEqual(G.validateStory('').ok, false);
  assert.strictEqual(G.validateStory('a'.repeat(241)).ok, false);
  assert.strictEqual(G.validateStory(' 很长故事 ').text, '很长故事');
  assert.deepStrictEqual(G.normalizeSettings({ ruleset: 'nope', turnSeconds: 99, guessPool: 0 }),
    { ruleset: 'classic', turnSeconds: 0, guessPool: false });
  assert.deepStrictEqual(G.normalizeSettings({ ruleset: 'modern', turnSeconds: 30, guessPool: true }),
    { ruleset: 'modern', turnSeconds: 30, guessPool: true });
});

test('经典版开局：3 人、基础牌、红格讲故事', () => {
  const { S, now, rng } = mk();
  assert.strictEqual(S.phase, 'playing');
  assert.strictEqual(S.ruleset, 'classic');
  assert.strictEqual(S.round, 1);
  assert.strictEqual(S.rounds, 6);
  assert.strictEqual(S.pending.seat, 0);
  assert.strictEqual(S.pending.kind, 'tellStory');
  assert.strictEqual(S.pending.cards.length, 3);
  assert.strictEqual(new Set(S.pending.cards).size, 3);
  assert.strictEqual(S.pending.fieldLabel, '红格');
  ['甲', '乙', '丙'].forEach((n, i) => {
    assert.strictEqual(G.pileScore(S, i), 1);
    assert.strictEqual(S.piles[i][0].type, 'base');
  });
  assert.strictEqual(step(S, now, rng), false);
  assert.strictEqual(S.pending.kind, 'tellStory');
});

test('经典版：讲故事→下一位，回忆无失手发阻挡牌，最终结算', () => {
  const { S, rng } = mk({ seed: 7 });
  let now = 1000000;
  const told = S.pending.cards.slice();
  actAndTick(S, now, rng, () => G.tellStory(S, 0, '这是红格故事', now));
  assert.strictEqual(S.board[0][0].text, '这是红格故事');
  assert.deepStrictEqual(S.board[0][0].cards, told);
  assert.strictEqual(S.pending.seat, 1);
  assert.strictEqual(S.pending.kind, 'tellStory');
  // 自动推进整局：总是正确回忆 / 讲故事
  let guard = 0;
  let recallSeen = 0;
  while (S.phase === 'playing' && guard++ < 5000) {
    if (!S.pending) { step(S, now, rng); continue; }
    const p = S.pending;
    if (p.kind === 'tellStory') {
      actAndTick(S, now, rng, () => G.tellStory(S, p.seat, `第${S.round}轮故事`, now));
    } else if (p.kind === 'playCard') {
      const hand = S.hands[p.seat] || [];
      let pick = hand.find(id => S.narr.cards.indexOf(id) < 0) || hand[0];
      actAndTick(S, now, rng, () => G.playCard(S, p.seat, pick, '一句话', now));
    } else if (p.kind === 'guess') {
      const r = S.recall;
      if (r.mode === 'modern') {
        const named = r.named || [];
        const target = r.cards.find(id => named.indexOf(id) < 0 && r.holders[id] !== p.seat);
        if (target) actAndTick(S, now, rng, () => G.guess(S, p.seat, target, now));
        else {
          // 没有可猜的牌（全是自己的或已猜完）→ 自动结算或 pass
          const unnamed = r.cards.filter(id => named.indexOf(id) < 0);
          if (unnamed.length && unnamed.every(id => r.holders[id] === p.seat)) {
            // 让房主 tick 自动获得
            assert(step(S, now, rng), 'auto award tick');
          } else {
            actAndTick(S, now, rng, () => G.passGuess(S, p.seat, now));
          }
        }
      } else {
        if (p.bubble) {
          actAndTick(S, now, rng, () => G.guess(S, p.seat, S.bubbleCard, now));
        } else {
          const unnamed = r.cards.filter(id => r.named.indexOf(id) < 0 && r.out.indexOf(id) < 0);
          const target = unnamed.find(id => r.holders[id] !== p.seat);
          if (target) actAndTick(S, now, rng, () => G.guess(S, p.seat, target, now));
          else actAndTick(S, now, rng, () => G.passGuess(S, p.seat, now));
          if (!S.recall) recallSeen++;
        }
      }
    } else {
      throw new Error('unknown pending ' + p.kind);
    }
    now += 1000;
  }
  assert.strictEqual(S.phase, 'finished');
  assert.strictEqual(S.result, 'done');
  assert(S.winners.length >= 1);
  assert.strictEqual(S.rankings.length, 3);
  assert(recallSeen > 0);
  const totalScore = S.rankings.reduce((a, r) => a + r.score, 0);
  assert(totalScore >= 3, '总分含基础牌');
});

test('经典版：失手扣基础牌与阻挡牌保护，无人失手得阻挡牌', () => {
  const { S, rng } = mk({ seed: 11 });
  const now = 1000000;
  // 摆好状态：第 3 轮 甲 刚讲完绿格，立即回忆第 1 轮红格
  S.round = 3;
  S.stage = 'tell';
  S.order = [0, 1, 2];
  S.roundPos = 0;
  const redCards = ['t001', 't002', 't003'];
  S.board[0][0] = { round: 1, seat: 0, field: 0, fieldKey: 'red', fieldLabel: '红格', cards: redCards.slice(), text: '红格故事', resolved: false };
  S.board[0][2] = null;
  S.piles[0] = [{ type: 'base' }, { type: 'stop' }];
  S.piles[1] = [{ type: 'base' }];
  S.piles[2] = [{ type: 'base' }];
  S.bag = ['t100', 't101'];
  // 手动启动回忆（通过真实流程会抽绿格牌）
  S.pending = { nonce: 1, seat: 0, kind: 'tellStory', round: 3, field: 2, fieldKey: 'green', fieldLabel: '绿格', fieldColor: '#4B8B5F', cards: ['t010', 't011', 't012', 't013'] };
  S.acts = {};
  const greenTold = S.pending.cards.slice();
  actAndTick(S, now, rng, () => G.tellStory(S, 0, '绿格故事', now));
  assert(S.recall, 'recall started immediately after tell');
  assert.strictEqual(S.recall.storySeat, 0);
  assert.strictEqual(S.recall.field, 0);
  // 看发牌：橙 1、2 各一张，剩余在 storyteller 0
  const holders = S.recall.holders;
  assert.strictEqual(Object.keys(holders).length, 3);
  const firstSeat = S.pending.seat;
  // 当前猜者说错（提交本故事中没有的牌）→ 失手：扣 1，优先扣刚赢牌/基础牌
  const wrong = G.guess(S, firstSeat, 't150', now + 10);
  assert.strictEqual(wrong.ok, true);
  step(S, now + 10, rng);
  assert(S.recall.failed[firstSeat], 'first guesser failed');
  assert.strictEqual(S.recall.noFail, false);
  // 第一个猜者基础牌被扣（若首轮获胜牌中没有；此处只有基础牌）
  assert.strictEqual(G.pileScore(S, firstSeat), 0);
  // 其他人依次猜中剩余牌
  let guard = 0;
  while (S.recall && guard++ < 20) {
    const p = S.pending;
    if (!p || p.kind !== 'guess') { step(S, now + 100, rng); break; }
    const r = S.recall;
    const unnamed = r.cards.filter(id => r.named.indexOf(id) < 0 && r.out.indexOf(id) < 0);
    const target = unnamed.find(id => r.holders[id] !== p.seat && !r.failed[p.seat]);
    if (target) {
      actAndTick(S, now + 100, rng, () => G.guess(S, p.seat, target, now + 100));
    } else {
      actAndTick(S, now + 100, rng, () => G.passGuess(S, p.seat, now + 100));
    }
  }
  assert.strictEqual(S.recall, null, 'recall ended');
  // 有人失手 → 讲故事者没有拿到阻挡牌（原有阻挡牌仍是 1 张）
  assert.strictEqual(G.pileStops(S, 0), 1);
  assert.strictEqual(G.pileScore(S, 2) >= 1, true);

  // 无失手回忆：再来一局测试阻挡牌
  const w = mk({ seed: 12 });
  const S2 = w.S;
  S2.round = 3;
  S2.stage = 'tell';
  S2.order = [0, 1, 2];
  S2.roundPos = 0;
  S2.board[0][0] = { round: 1, seat: 0, field: 0, fieldKey: 'red', fieldLabel: '红格', cards: ['t001', 't002', 't003'], text: '故事', resolved: false };
  S2.pending = { nonce: 1, seat: 0, kind: 'tellStory', round: 3, field: 2, fieldKey: 'green', fieldLabel: '绿格', fieldColor: '#4B8B5F', cards: ['t010', 't011', 't012', 't013'] };
  S2.acts = {};
  actAndTick(S2, 1000000, w.rng, () => G.tellStory(S2, 0, '绿格故事', 1000000));
  let g2 = 0;
  while (S2.recall && g2++ < 20) {
    const p = S2.pending;
    if (!p || p.kind !== 'guess') break;
    const r = S2.recall;
    if (p.bubble) {
      actAndTick(S2, 1000100, w.rng, () => G.guess(S2, p.seat, S2.bubbleCard, 1000100));
    } else {
      const unnamed = r.cards.filter(id => r.named.indexOf(id) < 0 && r.out.indexOf(id) < 0);
      const target = unnamed.find(id => r.holders[id] !== p.seat);
      if (target) actAndTick(S2, 1000100, w.rng, () => G.guess(S2, p.seat, target, 1000100));
      else actAndTick(S2, 1000100, w.rng, () => G.passGuess(S2, p.seat, 1000100));
    }
  }
  assert.strictEqual(S2.recall, null);
  assert.strictEqual(G.pileStops(S2, 0), 1, 'no-fail recall gives storyteller a stop tile');
});

test('首版：思考泡换牌（说中得泡牌，原手牌盖到思考泡）', () => {
  const { S, rng } = mk({ ruleset: 'first', seed: 21 });
  const now = 1000000;
  assert(S.bubbleCard, 'first edition has bubble card');
  // 构造第 3 轮回忆场景
  S.round = 3;
  S.stage = 'tell';
  S.order = [0, 1, 2];
  S.roundPos = 0;
  S.board[0][0] = { round: 1, seat: 0, field: 0, fieldKey: 'red', fieldLabel: '红格', cards: ['t001', 't002', 't003'], text: '红格故事', resolved: false };
  S.pending = { nonce: 1, seat: 0, kind: 'tellStory', round: 3, field: 2, fieldKey: 'green', fieldLabel: '绿格', fieldColor: '#4B8B5F', cards: ['t010', 't011', 't012', 't013'] };
  S.acts = {};
  S.piles = { 0: [{ type: 'base' }], 1: [{ type: 'base' }], 2: [{ type: 'base' }] };
  actAndTick(S, now, rng, () => G.tellStory(S, 0, '绿格故事', now));
  assert(S.recall);
  const holders = S.recall.holders;
  const order = S.recall.order; // [1,2]
  assert.deepStrictEqual(order, [1, 2]);
  const cardOf = seat => Object.keys(holders).find(id => holders[id] === seat);
  const card1 = cardOf(1), card2 = cardOf(2), card0 = cardOf(0);
  assert(card1 && card2 && card0);
  // 顺序：seat1 先猜。先让 seat1 猜中 card2（在 seat2 手中）→ 轮到 seat2
  actAndTick(S, now + 10, rng, () => G.guess(S, 1, card2, now + 10));
  assert.strictEqual(S.recall.named.length, 1);
  assert.strictEqual(S.pending.seat, 2);
  // seat2 说错 → 出局，轮回到 seat1
  actAndTick(S, now + 20, rng, () => G.guess(S, 2, 't150', now + 20));
  assert(S.recall.failed[2]);
  // seat1 猜中 storyteller 的 card0 → 只剩 card1 在 seat1 手里，轮到 seat1 → 思考泡触发
  actAndTick(S, now + 30, rng, () => G.guess(S, 1, card0, now + 30));
  assert.strictEqual(S.recall.named.length, 2);
  assert.strictEqual(S.pending.seat, 1);
  assert.strictEqual(S.pending.bubble, true, 'bubble pending');
  const oldBubble = S.bubbleCard;
  // 说中思考泡牌
  actAndTick(S, now + 40, rng, () => G.guess(S, 1, oldBubble, now + 40));
  assert.strictEqual(S.recall, null);
  assert.strictEqual(S.bubbleCard, card1, 'own card becomes new bubble card');
  const won = [].concat(...Object.values(S.piles));
  assert(won.some(x => x.type === 'card' && x.cardId === oldBubble), 'bubble card won');
  assert(!won.some(x => x.type === 'card' && x.cardId === card1), 'swapped card not scored');
});

test('新版：3 人叙事 + 回忆完整跑通，分数与赢家', () => {
  const { S, rng } = mk({ ruleset: 'modern', seed: 31 });
  assert.strictEqual(S.ruleset, 'modern');
  assert.strictEqual(S.rounds, 3);
  assert.strictEqual(S.pending.kind, 'playCard');
  assert.strictEqual(S.pending.seat, 0);
  const allHands = [0, 1, 2].flatMap(i => S.hands[i]);
  assert.strictEqual(allHands.length, 18);
  assert.strictEqual(new Set(allHands).size, 18);
  let now = 1000000;
  let guard = 0;
  while (S.phase === 'playing' && guard++ < 3000) {
    if (!S.pending) { step(S, now, rng); continue; }
    const p = S.pending;
    if (p.kind === 'playCard') {
      const hand = S.hands[p.seat] || [];
      const pick = hand.find(id => S.narr.cards.indexOf(id) < 0) || hand[0];
      actAndTick(S, now, rng, () => G.playCard(S, p.seat, pick, '续写一句', now));
    } else if (p.kind === 'guess') {
      const r = S.recall;
      const unnamed = r.cards.filter(id => r.named.indexOf(id) < 0);
      const target = unnamed.find(id => r.holders[id] !== p.seat);
      if (target) actAndTick(S, now, rng, () => G.guess(S, p.seat, target, now));
      else if (unnamed.length) {
        // 只剩自己的牌：等自动获得或 pass
        const before = r.named.length;
        step(S, now, rng);
      } else {
        actAndTick(S, now, rng, () => G.passGuess(S, p.seat, now));
      }
    } else if (p.kind === 'tellStory') {
      actAndTick(S, now, rng, () => G.tellStory(S, p.seat, '故事', now));
    }
    now += 100;
  }
  assert.strictEqual(S.phase, 'finished');
  assert.strictEqual(S.result, 'done');
  assert(S.storiesModern.length === 3);
  assert(S.storiesModern.every(s => s.resolved));
  assert.strictEqual(S.storiesModern.reduce((a, s) => a + s.cards.length, 0), 27);
  assert.strictEqual(S.rankings.reduce((a, r) => a + r.score, 0) <= 27, true);
  assert(S.winners.length >= 1);
  // 分数最高者 = winners
  const max = Math.max(...S.rankings.map(r => r.score));
  S.winners.forEach(w => assert.strictEqual(S.scores[w], max));
});

test('新版：说错不扣分，连续一整圈失手结束故事并弃掉余牌', () => {
  const { S, rng } = mk({ ruleset: 'modern', seed: 41 });
  const now = 1000000;
  // 直接构造一个回忆故事：3 张故事牌、3 人
  S.storiesModern = [{
    round: 1, starter: 0, cards: ['t001', 't002', 't003'], lines: [], resolved: false
  }];
  S.rounds = 1;
  S.recollectIdx = 0;
  S.piles = { 0: [{ type: 'base' }], 1: [{ type: 'base' }], 2: [{ type: 'base' }] };
  S.hands = {};
  S.narr = null;
  S.recall = {
    mode: 'modern', round: 1, storyRound: 1, storySeat: 0, starter: 0,
    field: null, fieldKey: null, fieldLabel: null, fieldColor: null,
    text: '', lines: [], cards: ['t001', 't002', 't003'],
    holders: { t001: 0, t002: 1, t003: 2 }, dealt: { 0: true, 1: true, 2: true },
    named: [], out: [], failed: {}, tempWon: {}, order: [0, 1, 2], turnIdx: 0, turnSeat: null,
    benchEnabled: true, noFail: true, failStreak: 0, bubble: false, bubbleCard: null, startedAt: now
  };
  // 模拟引擎进入第一回合：先让 seat0 面对自己的牌，猜不到就 pass
  S.pending = { nonce: 1, seat: 0, kind: 'guess', bubble: false };
  S.acts = {};
  S.piles = { 0: [], 1: [], 2: [] };
  // 连续 3 次 pass → failStreak 达到 3，故事结束
  actAndTick(S, now, rng, () => G.passGuess(S, 0, now));
  assert.strictEqual(S.recall.failStreak, 1);
  actAndTick(S, now + 10, rng, () => G.passGuess(S, 1, now + 10));
  assert.strictEqual(S.recall.failStreak, 2);
  actAndTick(S, now + 20, rng, () => G.passGuess(S, 2, now + 20));
  assert.strictEqual(S.phase, 'finished', 'story ended and match finished (1 story total)');
  assert.strictEqual(S.recall, null);
  assert.strictEqual(S.rankings.every(r => r.score === 0), true, 'no penalty, no points');
  assert.strictEqual(S.winners.length, 3, 'all tie at 0');
});

test('新版：12 人叙事手牌不重复且能跑完一个故事', () => {
  const names = Array.from({ length: 12 }, (_, i) => 'P' + (i + 1));
  const { S, rng } = mk({ ruleset: 'modern', seatNames: names, seed: 51 });
  assert.strictEqual(S.rounds, 12);
  const all = [];
  for (let i = 0; i < 12; i++) {
    assert.strictEqual(S.hands[i].length, 6);
    all.push(...S.hands[i]);
  }
  assert.strictEqual(new Set(all).size, 72, '12x6 hands distinct');
  // 跑完第 1 个故事（12 人每人 1 张）
  let now = 1000000;
  let guard = 0;
  while (S.storiesModern.length < 1 && guard++ < 100) {
    const p = S.pending;
    assert.strictEqual(p.kind, 'playCard');
    const hand = S.hands[p.seat];
    const pick = hand.find(id => S.narr.cards.indexOf(id) < 0);
    actAndTick(S, now, rng, () => G.playCard(S, p.seat, pick, '一句', now));
    now += 10;
  }
  assert.strictEqual(S.storiesModern.length, 1);
  assert.strictEqual(S.storiesModern[0].cards.length, 12);
  assert.strictEqual(new Set(S.storiesModern[0].cards).size, 12);
  // 补满手牌仍为 6 张且互不重复
  const all2 = [];
  for (let i = 0; i < 12; i++) {
    assert.strictEqual(S.hands[i].length, 6);
    all2.push(...S.hands[i]);
  }
  assert.strictEqual(new Set(all2).size, 72);
});

test('行动时限：超时自动推进直到终局（经典 + 新版）', () => {
  ['classic', 'modern'].forEach((rs) => {
    const { S, rng } = mk({ ruleset: rs, settings: { ruleset: rs, turnSeconds: 15, guessPool: true }, seed: 61 });
    let now = 1000000;
    let guard = 0;
    while (S.phase === 'playing' && guard++ < 500) {
      now += 16000;
      step(S, now, rng);
    }
    assert.strictEqual(S.phase, 'finished', rs + ' timeout finish');
    assert(S.rankings.length === 3);
  });
});

test('离席：跳过离席者回合，房间人数不足时结束', () => {
  const { S, rng } = mk({ seed: 71 });
  const now = 1000000;
  G.markDeparted(S, 0, now);
  assert(G.isDeparted(S, 0));
  const changed = step(S, now, rng);
  assert.strictEqual(changed, true);
  assert.notStrictEqual(S.pending.seat, 0);
  assert(G.isActive(S, 1) && G.isActive(S, 2));
  // 只剩 1 人 → 结束
  G.markDeparted(S, 1, now + 10);
  step(S, now + 10, rng);
  assert.strictEqual(S.phase, 'finished');
  // 新开 3 人但只激活 2 人 → 不允许
  const bad = G.createState({
    settings: G.DEFAULT_SETTINGS, seatNames: ['甲', '乙', '丙'], departed: [2],
    now: 1000000, rng: rng
  });
  assert.strictEqual(bad, null);
});

test('mergeState：房主字段以房主为准，acts 按 at 合并，跨局丢弃旧 acts', () => {
  const host = mk({ seed: 81 }).S;
  const member = JSON.parse(JSON.stringify(host));
  host.pending.seat = 99;
  const m0 = G.mergeState(member, host, { seat: 1, isHost: false });
  assert.strictEqual(m0.pending.seat, 99, 'member takes host host-fields');
  host.acts = { 0: { nonce: 1, type: 'tellStory', text: 'host', at: 100 } };
  member.acts = { 1: { nonce: 1, type: 'tellStory', text: 'me', at: 200 } };
  const m1 = G.mergeState(member, host, { seat: 1, isHost: false });
  assert.strictEqual(m1.acts[0].text, 'host');
  assert.strictEqual(m1.acts[1].text, 'me', 'newer local own act preserved');
  const m2 = G.mergeState(host, member, { seat: 0, isHost: true });
  assert.strictEqual(m2.acts[1].text, 'me');
  // 跨局
  const nextHost = JSON.parse(JSON.stringify(host));
  nextHost.gameNo = 2;
  nextHost.acts = {};
  const m3 = G.mergeState(member, nextHost, { seat: 1, isHost: false });
  assert.deepStrictEqual(m3.acts, {}, 'old acts dropped across gameNo');
});

test('重开：保留座位/设置，gameNo+1，状态重置', () => {
  const { S, rng } = mk({ seed: 91 });
  let now = 1000000;
  G.finishGame(S, now, 'done');
  assert.strictEqual(S.phase, 'finished');
  const ok = G.restartGame(S, now + 100, rng);
  assert.strictEqual(ok, true);
  assert.strictEqual(S.phase, 'playing');
  assert.strictEqual(S.gameNo, 2);
  assert.strictEqual(S.round, 1);
  assert.strictEqual(S.pending.kind, 'tellStory');
  assert.strictEqual(G.pileScore(S, 0), 1);
  assert.strictEqual(S.pending.cards.length, 3);
});

test('输入校验：非当前玩家/错误阶段被拒绝', () => {
  const { S } = mk({ seed: 101 });
  assert.strictEqual(G.tellStory(S, 1, 'x', 1).ok, false);
  assert.strictEqual(G.tellStory(S, 0, '', 1).ok, false);
  assert.strictEqual(G.guess(S, 0, 't000', 1).ok, false);
  assert.strictEqual(G.playCard(S, 0, 't000', 'x', 1).ok, false);
  assert.strictEqual(G.passGuess(S, 0, 1).ok, false);
  assert.strictEqual(G.tellStory(S, 'abc', 'x', 1).ok, false);
});

console.log('\n' + passed + ' tests passed');
