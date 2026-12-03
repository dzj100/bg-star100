/* 大宋百商图 · 电脑掌柜自测（node test-ai.js） */
'use strict';

const assert = require('assert');
const DSM = require('./game.js');
const AI = require('./ai.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log('  ✓ ' + name);
  } catch (error) {
    console.error('  ✗ ' + name);
    throw error;
  }
}

function seededRng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function applyMove(move) {
  switch (move.op) {
    case 'build': return DSM.buildShop(move.landId);
    case 'clear': return DSM.clearAndReserve(move.landId, move.shopUid || null);
    case 'buyMenu': return DSM.buyMenu(move.menuId);
    case 'advance2': return DSM.advanceToPhase2();
    case 'discard': return DSM.discardMenu(move.kitchenIndex);
    case 'advance3': return DSM.advanceToPhase3();
    case 'skip': return DSM.skipCustomer();
    case 'nextTurn': return DSM.nextTurn();
    case 'serve': {
      let r = DSM.serveCustomer(move.shopId || null);
      if (r && r.needChoice) r = DSM.serveCustomer(r.options[0].id);
      return r;
    }
    default: return { ok: false, error: 'unknown ' + move.op };
  }
}

function drainEvents() {
  while (DSM.state && DSM.state.eventQueue.length) DSM.acknowledgeEvent();
}

test('自对弈：能在有限步内正常分出胜负', () => {
  DSM.rng = seededRng(20261202);
  DSM.startGame({
    playerCount: 2,
    startingCash: 10,
    startingLowMenus: 6,
    startingMidMenus: 2,
    victoryCash: 30,
    victoryShops: 4,
    events: true
  });
  const game = DSM.state;
  let steps = 0;
  const seen = new Set();
  while (game.phase !== 'over' && steps < 5000) {
    drainEvents();
    const p = game.players[game.currentPlayerIndex];
    const key = [game.round, game.currentPlayerIndex, game.phase, game.phase1ActionDone, p.cash, DSM.countBuiltShops(p), game.focusIndex, game.customerMarket.map((c) => c.uid).join(',')].join('|');
    if (seen.has(key) && (game.phase === 'phase1' || game.phase === 'phase2')) {
      throw new Error('疑似卡死：' + key);
    }
    seen.add(key);
    const move = AI.nextMove();
    assert.ok(move && move.op, 'AI 应给出操作，实际：' + JSON.stringify(move));
    const result = applyMove(move);
    assert.ok(result && result.ok !== false, '操作失败：' + JSON.stringify(move) + ' → ' + JSON.stringify(result));
    steps += 1;
  }
  drainEvents();
  assert.strictEqual(game.phase, 'over', '对局应结束，当前阶段 ' + game.phase + '，步数 ' + steps);
  assert.ok(game.winnerId, '应有胜者');
  const ranked = DSM.ranking();
  assert.strictEqual(ranked[0].id, game.winnerId);
  console.log('    → 用时 ' + steps + ' 步，第 ' + game.round + ' 轮，胜者 ' + ranked[0].name + '（' + ranked[0].cash + ' 铜 / ' + ranked[0].shops + ' 店）');
});

test('门可罗雀：会挑选收益最高的店铺结算', () => {
  DSM.rng = seededRng(7);
  const game = DSM.startGame({ playerCount: 1, startingCash: 100, victoryCash: 999, victoryShops: 8, events: false });
  const p = game.players[0];
  // 已建饮子铺（2）与关扑铺（2 + 饮子铺联动2 = 4）
  p.lands[0].cleared = true; p.lands[0].reservedShopId = 'yinzi_shop'; p.lands[0].shopId = 'yinzi_shop';
  p.lands[1].cleared = true; p.lands[1].reservedShopId = 'guanpu_shop'; p.lands[1].shopId = 'guanpu_shop';
  // 稳婆会去 绸缎庄/关扑铺/说书场/饮子铺
  game.customerMarket = [{ uid: 'c1', kind: 'customer', id: 'wenpo', tip: 0 }];
  game.focusIndex = 0;
  game.phase = 'phase3';
  DSM._triggerEvent('sparse_visitors');
  const move = AI.nextMove();
  assert.strictEqual(move.op, 'serve');
  assert.strictEqual(move.shopId, 'guanpu_shop', '应选收益更高的关扑铺，实际 ' + move.shopId);
  const r = DSM.serveCustomer(move.shopId);
  assert.ok(r.ok);
  assert.strictEqual(r.summary.shopIncome, 4);
});

test('优先建店：有认购且建得起时会先修建，而不是直接进备菜', () => {
  DSM.rng = seededRng(3);
  const game = DSM.startGame({ playerCount: 1, startingCash: 20, victoryCash: 999, victoryShops: 8, events: false });
  const p = game.players[0];
  p.lands[0].cleared = true;
  p.lands[0].reservedShopId = 'porcelain_shop';
  game.phase = 'phase1';
  game.phase1ActionDone = true;
  const move = AI.nextMove();
  assert.strictEqual(move.op, 'build');
  assert.strictEqual(move.landId, 'land_1');
});

test('招待选择：会跳到收益明显更高的客人', () => {
  DSM.rng = seededRng(11);
  const game = DSM.startGame({ playerCount: 1, startingCash: 100, victoryCash: 999, victoryShops: 8, events: false });
  const p = game.players[0];
  // 建瓷器铺 6；知府会去瓷器铺，匠人不会
  p.lands[0].cleared = true; p.lands[0].reservedShopId = 'porcelain_shop'; p.lands[0].shopId = 'porcelain_shop';
  p.cash = 100;
  // 首位放一个“收益低”的匠人（只去关扑/饮子，均未建），第 2 位放知府（去瓷器铺）
  game.customerMarket = [
    { uid: 'c1', kind: 'customer', id: 'jiangren', tip: 0 },
    { uid: 'c2', kind: 'customer', id: 'zhifu', tip: 0 },
    { uid: 'c3', kind: 'customer', id: 'shusheng', tip: 0 },
    { uid: 'c4', kind: 'customer', id: 'langzhong', tip: 0 }
  ];
  game.focusIndex = 0;
  game.phase = 'phase3';
  const move = AI.nextMove();
  assert.strictEqual(move.op, 'skip', '应选择跳过收益更低的匠人，实际 ' + JSON.stringify(move));
});

console.log('\n通过 ' + passed + ' 项 AI 测试');
