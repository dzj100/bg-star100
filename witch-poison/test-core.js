/* 《女巫的毒药》核心规则自测（node test-core.js） */
'use strict';

const assert = require('assert');
const WP = require('./game.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log('  ✓ ' + name);
  } catch (err) {
    console.error('  ✗ ' + name);
    throw err;
  }
}

function fresh(opts) {
  return WP.newGame(Object.assign({ playerCount: 2, seed: 20261206, first: 0, names: ['甲', '乙', '丙', '丁'] }, opts || {}));
}

function card(key) {
  const f = WP.FOODS[key];
  return { key: key, kind: f.kind, name: f.name, emoji: f.emoji, points: f.points, effect: f.effect, badge: f.badge, faceUp: false, discarded: false };
}

function setCell(s, i, key) { s.grid[i] = card(key); }

function handOff(s, pi) {
  s.turn = pi;
  s.acting = pi;
  s.phase = 'playing';
  s.actionUsed = false;
  s.flippedThisTurn = false;
  s.extraFlip = false;
  s.pending = null;
  s.forceEndTurn = false;
  s.players.forEach(function (p) { p.skillActive = false; });
  return s;
}

function countCards(s) {
  const food = {};
  s.grid.forEach(function (c) { if (!c.discarded) food[c.key] = (food[c.key] || 0) + 1; });
  const items = s.itemDeck.slice();
  s.players.forEach(function (p) { items.push.apply(items, p.items); });
  return { food: food, items: items };
}

function itemCount(items) {
  const m = {};
  items.forEach(function (id) { m[id] = (m[id] || 0) + 1; });
  return m;
}

console.log('女巫的毒药 · 核心测试');

test('发牌：25 张食物牌，构成正确', function () {
  const s = fresh();
  assert.strictEqual(s.grid.length, 25);
  const food = countCards(s).food;
  Object.keys(WP.FOODS).forEach(function (key) {
    assert.strictEqual(food[key] || 0, WP.FOODS[key].count, key);
  });
  assert.strictEqual(food.poison, 3);
  assert.strictEqual(WP.remaining(s).food + WP.remaining(s).poison, 25);
});

test('发牌：道具堆 24 张，8 种各 3 张', function () {
  const s = fresh();
  const items = countCards(s).items;
  assert.strictEqual(items.length, 24);
  Object.keys(WP.ITEMS).forEach(function (id) {
    assert.strictEqual(itemCount(items)[id], 3, id);
  });
});

test('开局：角色随机不重复，学者/女仆自动结算', function () {
  const s = fresh({ playerCount: 4 });
  const chars = s.players.map(function (p) { return p.character; });
  assert.strictEqual(new Set(chars).size, 4);
  s.players.forEach(function (p) {
    if (p.character === 'scholar') assert.strictEqual(p.points, 8);
    if (p.character === 'maid') assert.strictEqual(p.items.length, 1);
  });
});

test('积分：普通食物与曲奇翻倍', function () {
  let s = handOff(fresh(), 0);
  setCell(s, 0, 'apple');
  s = WP.flip(s, 0, 0);
  assert.strictEqual(s.players[0].points, 4);
  assert.strictEqual(s.phase, 'buy');

  s.phase = 'playing';
  setCell(s, 1, 'cookie');
  s = WP.flip(s, 0, 1);
  assert.strictEqual(s.players[0].doubleNext, true);

  s.phase = 'playing';
  setCell(s, 2, 'candy');
  s = WP.flip(s, 0, 2);
  assert.strictEqual(s.players[0].points, 4 + 10);
  assert.strictEqual(s.players[0].doubleNext, false);
});

test('偷分：棒棒糖偷 3，不足取剩余', function () {
  let s = handOff(fresh({ playerCount: 3 }), 0);
  s.players[1].points = 2;
  setCell(s, 0, 'lollipop');
  s = WP.flip(s, 0, 0);
  assert.strictEqual(s.pending.type, 'stealTarget');
  s = WP.resolvePending(s, { target: 1 });
  assert.strictEqual(s.players[0].points, 5);
  assert.strictEqual(s.players[1].points, 0);
});

test('毒药：无保护出局，手牌弃置，2 人时幸存胜', function () {
  let s = handOff(fresh(), 0);
  s.players[0].items = ['peek'];
  setCell(s, 0, 'poison');
  s = WP.flip(s, 0, 0);
  assert.strictEqual(s.players[0].alive, false);
  assert.strictEqual(s.players[0].items.length, 0);
  assert.strictEqual(s.phase, 'over');
  assert.strictEqual(s.result.mode, 'survivor');
  assert.deepStrictEqual(s.result.winners, [1]);
});

test('毒药：护身符免死弃毒，不消耗守墓人', function () {
  let s = handOff(fresh({ playerCount: 3 }), 0);
  s.players[0].character = 'keeper';
  s.players[0].shield = true;
  setCell(s, 0, 'poison');
  s = WP.flip(s, 0, 0);
  assert.strictEqual(s.players[0].alive, true);
  assert.strictEqual(s.players[0].shield, false);
  assert.strictEqual(s.players[0].skillUsed, false);
  assert.strictEqual(s.grid[0].discarded, true);
  assert.strictEqual(s.turn, 1);
});

test('毒药：守墓人免死，毒牌盖回重洗，限一次', function () {
  let s = handOff(fresh({ playerCount: 3 }), 0);
  s.players[0].character = 'keeper';
  setCell(s, 0, 'poison');
  s = WP.flip(s, 0, 0);
  assert.strictEqual(s.players[0].alive, true);
  assert.strictEqual(s.players[0].skillUsed, true);
  assert.strictEqual(s.grid[0].faceUp, false);
  assert.strictEqual(s.turn, 1);
  const poisonDown = s.grid.filter(function (c) { return c.kind === 'poison' && !c.faceUp; }).length;
  assert.strictEqual(poisonDown, 4);
});

test('毒药：解毒剂免死并重洗；拒绝则出局', function () {
  let s = handOff(fresh({ playerCount: 3 }), 0);
  s.players[0].items = ['antidote'];
  setCell(s, 0, 'poison');
  s = WP.flip(s, 0, 0);
  assert.strictEqual(s.phase, 'antidote');
  const s2 = WP.useAntidote(s, 0);
  assert.strictEqual(s2.players[0].alive, true);
  assert.strictEqual(s2.players[0].items.length, 0);
  assert.strictEqual(s2.grid[0].faceUp, false);
  assert.strictEqual(s2.phase, 'playing');
  assert.strictEqual(s2.turn, 1);

  const s3 = WP.declineAntidote(s, 0);
  assert.strictEqual(s3.players[0].alive, false);
  assert.strictEqual(s3.turn, 1);
});

test('购买：5 分买 1 张；小女孩 4 分；不足不可买', function () {
  let s = handOff(fresh(), 0);
  s.phase = 'buy';
  s.players[0].points = 5;
  s = WP.buyItem(s, 0);
  assert.strictEqual(s.players[0].points, 0);
  assert.strictEqual(s.players[0].items.length, 1);
  assert.strictEqual(s.turn, 1);

  s = handOff(fresh({ playerCount: 3 }), 0);
  s.players[0].character = 'girl';
  s.phase = 'buy';
  s.players[0].points = 4;
  assert.strictEqual(WP.buyCost(s, 0), 4);
  s = WP.buyItem(s, 0);
  assert.strictEqual(s.players[0].points, 0);
  assert.strictEqual(s.players[0].items.length, 1);

  s = handOff(fresh({ playerCount: 3 }), 0);
  s.phase = 'buy';
  s.players[0].points = 4;
  s.players[0].character = 'maiden';
  assert.strictEqual(WP.canBuy(s, 0), false);
  assert.strictEqual(WP.buyItem(s, 0), s);
});

test('购买：长老抽 2 留 1，另 1 张回堆底', function () {
  let s = handOff(fresh({ playerCount: 3 }), 0);
  s.players[0].character = 'elder';
  s.phase = 'buy';
  s.players[0].points = 5;
  const before = s.itemDeck.length;
  s = WP.buyItem(s, 0);
  assert.strictEqual(s.pending.type, 'gift');
  assert.strictEqual(s.pending.cards.length, 2);
  assert.strictEqual(s.itemDeck.length, before - 2);
  const chosen = s.pending.cards[0];
  const other = s.pending.cards[1];
  s = WP.resolvePending(s, { itemId: chosen });
  assert.strictEqual(s.players[0].items.length, 1);
  assert.strictEqual(s.players[0].items[0], chosen);
  assert.strictEqual(s.itemDeck[s.itemDeck.length - 1], other);
  assert.strictEqual(s.itemDeck.length, before - 1);
  assert.strictEqual(s.turn, 1);
});

test('魔法草药：翻到即抽 1 张道具，道具总数守恒', function () {
  let s = handOff(fresh(), 0);
  const before = countCards(s).items.length;
  setCell(s, 0, 'herb');
  s = WP.flip(s, 0, 0);
  assert.strictEqual(s.players[0].items.length, 1);
  assert.strictEqual(countCards(s).items.length, before);
  assert.strictEqual(s.phase, 'buy');
});

test('道具·窥视：选 3 张暗牌，结算后回到翻牌前', function () {
  let s = handOff(fresh(), 0);
  s.players[0].items = ['peek'];
  s = WP.useItem(s, 0, 'peek');
  assert.strictEqual(s.pending.type, 'peek3');
  const cells = WP.faceDownCells(s).slice(0, 3);
  s = WP.resolvePending(s, { cells: cells });
  assert.strictEqual(s.pending, null);
  assert.strictEqual(s.phase, 'playing');
  assert.strictEqual(s.actionUsed, true);
});

test('道具·移形换影：只换暗牌，位置互换', function () {
  let s = handOff(fresh(), 0);
  s.players[0].items = ['swap'];
  const a = WP.faceDownCells(s)[0];
  const b = WP.faceDownCells(s)[1];
  const ka = s.grid[a].key;
  const kb = s.grid[b].key;
  s = WP.useItem(s, 0, 'swap');
  s = WP.resolvePending(s, { cells: [a, b] });
  assert.strictEqual(s.grid[a].key, kb);
  assert.strictEqual(s.grid[b].key, ka);
  assert.strictEqual(s.phase, 'playing');
});

test('道具·强运甘露：抽 2 留 1，另一张回堆底', function () {
  let s = handOff(fresh(), 0);
  s.players[0].items = ['luck'];
  const before = s.itemDeck.length;
  s = WP.useItem(s, 0, 'luck');
  assert.strictEqual(s.pending.type, 'gift');
  const chosen = s.pending.cards[0];
  const other = s.pending.cards[1];
  s = WP.resolvePending(s, { itemId: chosen });
  assert.strictEqual(s.players[0].items[0], chosen);
  assert.strictEqual(s.itemDeck[s.itemDeck.length - 1], other);
  assert.strictEqual(s.itemDeck.length, before - 1);
});

test('道具·力量药剂：替目标翻牌，效果归目标，自己回合结束', function () {
  let s = handOff(fresh({ playerCount: 3 }), 0);
  s.players[0].items = ['strength'];
  s.players[1].points = 3;
  setCell(s, 0, 'apple');
  s = WP.useItem(s, 0, 'strength', { target: 1 });
  assert.strictEqual(s.pending.type, 'forceFlip');
  s = WP.forceFlip(s, 0);
  assert.strictEqual(s.players[1].points, 4);
  assert.strictEqual(s.players[0].points, 3);
  assert.strictEqual(s.turn, 1);
  assert.strictEqual(s.acting, 1);
});

test('道具·力量药剂：毒药由目标承担（护身符生效）', function () {
  let s = handOff(fresh({ playerCount: 3 }), 0);
  s.players[0].items = ['strength'];
  s.players[1].shield = true;
  setCell(s, 0, 'poison');
  s = WP.useItem(s, 0, 'strength', { target: 1 });
  s = WP.forceFlip(s, 0);
  assert.strictEqual(s.players[1].alive, true);
  assert.strictEqual(s.players[1].shield, false);
  assert.strictEqual(s.players[0].alive, true);
  assert.strictEqual(s.turn, 1);
});

test('道具·点石成金 / 妙手空空', function () {
  let s = handOff(fresh({ playerCount: 3 }), 0);
  s.players[0].items = ['midas'];
  s = WP.useItem(s, 0, 'midas');
  assert.strictEqual(s.players[0].points, 10);

  s = handOff(fresh({ playerCount: 3 }), 0);
  s.players[0].items = ['pickpocket'];
  s.players[2].points = 3;
  s = WP.useItem(s, 0, 'pickpocket', { target: 2 });
  assert.strictEqual(s.players[0].points, 6);
  assert.strictEqual(s.players[2].points, 0);
});

test('道具·护身符：挡毒并被消耗', function () {
  let s = handOff(fresh({ playerCount: 3 }), 0);
  s.players[0].items = ['charm'];
  s = WP.useItem(s, 0, 'charm');
  assert.strictEqual(s.players[0].shield, true);
  setCell(s, 0, 'poison');
  s = WP.flip(s, 0, 0);
  assert.strictEqual(s.players[0].alive, true);
  assert.strictEqual(s.players[0].shield, false);
});

test('角色·少女：跳过整回合，限一次', function () {
  let s = handOff(fresh({ playerCount: 3 }), 0);
  s.players[0].character = 'maiden';
  assert.strictEqual(WP.canUseSkill(s, 0), true);
  s = WP.useSkill(s, 0);
  assert.strictEqual(s.turn, 1);
  assert.strictEqual(s.players[0].skillUsed, true);
  s = handOff(s, 0);
  s.players[0].skillUsed = true;
  assert.strictEqual(WP.canUseSkill(s, 0), false);
});

test('角色·老流氓：偷 3 分，限一次', function () {
  let s = handOff(fresh({ playerCount: 3 }), 0);
  s.players[0].character = 'rogue';
  s.players[1].points = 2;
  s = WP.useSkill(s, 0, { target: 1 });
  assert.strictEqual(s.players[0].points, 5);
  assert.strictEqual(s.players[1].points, 0);
  s = handOff(s, 0);
  assert.strictEqual(WP.canUseSkill(s, 0), false);
});

test('角色·纯白之女：重洗未翻开的食物牌', function () {
  let s = handOff(fresh({ playerCount: 3 }), 0);
  s.players[0].character = 'white';
  s.grid[0].faceUp = true;
  const beforeKeys = s.grid.map(function (c) { return c.key; });
  const beforeUp = s.grid.map(function (c) { return c.faceUp; });
  s = WP.useSkill(s, 0);
  assert.deepStrictEqual(s.grid.map(function (c) { return c.faceUp; }), beforeUp);
  assert.deepStrictEqual(s.grid.map(function (c) { return c.key; }).sort(), beforeKeys.sort());
  assert.strictEqual(s.players[0].skillUsed, true);
});

test('角色·弓箭手：下一张积分牌翻倍，与曲奇不叠加', function () {
  let s = handOff(fresh({ playerCount: 3 }), 0);
  s.players[0].character = 'archer';
  s = WP.useSkill(s, 0);
  assert.strictEqual(s.players[0].doubleNext, true);
  setCell(s, 0, 'cookie');
  s = WP.flip(s, 0, 0);
  assert.strictEqual(s.players[0].doubleNext, true);
  s.phase = 'playing';
  setCell(s, 1, 'apple');
  s = WP.flip(s, 0, 1);
  assert.strictEqual(s.players[0].points, 5);
});

test('角色·魔术师：使用道具后获得 1 次窥视，用掉即止', function () {
  let s = handOff(fresh({ playerCount: 3 }), 0);
  s.players[0].character = 'magician';
  assert.strictEqual(WP.canMagicianPeek(s, 0), false);
  s.players[0].items = ['midas'];
  s = WP.useItem(s, 0, 'midas');
  assert.strictEqual(s.magicianCharges, 1);
  assert.strictEqual(WP.canMagicianPeek(s, 0), true);
  s = WP.magicianPeek(s, 0, WP.faceDownCells(s)[0]);
  assert.strictEqual(s.magicianCharges, 0);
  assert.strictEqual(WP.canMagicianPeek(s, 0), false);
  s = handOff(s, 0);
  assert.strictEqual(WP.canMagicianPeek(s, 0), false);
  assert.strictEqual(s.magicianCharges, 0);

  s = handOff(fresh({ playerCount: 3 }), 0);
  s.players[0].character = 'magician';
  s.magicianCharges = 1;
  setCell(s, 0, 'apple');
  s = WP.flip(s, 0, 0);
  s = WP.skipBuy(s, 0);
  assert.strictEqual(s.turn, 1);
  assert.strictEqual(s.magicianCharges, 0);
});

test('终局·计分：未用道具折 4 分，并列获胜', function () {
  let s = fresh({ playerCount: 2 });
  s.grid.forEach(function (c) { if (c.kind !== 'poison') c.faceUp = true; });
  s.phase = 'buy';
  s.players[0].character = 'archer';
  s.players[1].character = 'maiden';
  s.players[0].points = 10;
  s.players[1].points = 18;
  s.players[1].items = [];
  s.players[0].items = ['peek', 'midas'];
  s = WP.skipBuy(s, 0);
  assert.strictEqual(s.phase, 'over');
  assert.strictEqual(s.result.mode, 'score');
  assert.deepStrictEqual(s.result.winners.slice().sort(), [0, 1]);
  const row0 = s.result.rows.filter(function (r) { return r.pi === 0; })[0];
  assert.strictEqual(row0.bonus, 8);
  assert.strictEqual(row0.total, 18);
});

test('终局：只剩 1 人优先于计分', function () {
  let s = handOff(fresh(), 0);
  setCell(s, 0, 'poison');
  s = WP.flip(s, 0, 0);
  assert.strictEqual(s.result.mode, 'survivor');
});

test('轮转：跳过出局者；少女跳过后正常轮转', function () {
  let s = fresh({ playerCount: 3 });
  s.players[1].alive = false;
  s.phase = 'buy';
  s.turn = 0;
  s.acting = 0;
  s = WP.skipBuy(s, 0);
  assert.strictEqual(s.turn, 2);

  s = handOff(fresh({ playerCount: 3 }), 0);
  s.players[0].character = 'maiden';
  s = WP.useSkill(s, 0);
  assert.strictEqual(s.turn, 1);
});

test('确定性：同 seed 同操作 → 同状态', function () {
  const a = fresh({ playerCount: 3, seed: 777 });
  const b = fresh({ playerCount: 3, seed: 777 });
  assert.deepStrictEqual(a, b);
  const a2 = WP.flip(handOff(a, 0), 0, 0);
  const b2 = WP.flip(handOff(b, 0), 0, 0);
  assert.deepStrictEqual(a2, b2);
});

test('不变量：随机操作后牌与道具总数守恒', function () {
  let s = fresh({ playerCount: 3, seed: 99 });
  for (let step = 0; step < 300 && s.phase !== 'over'; step++) {
    const cells = WP.faceDownCells(s);
    if (s.pending && s.pending.type === 'gift') {
      s = WP.resolvePending(s, { itemId: s.pending.cards[0] });
    } else if (s.phase === 'playing' && !s.pending && cells.length) {
      s = WP.flip(s, s.acting, cells[Math.floor(Math.random() * cells.length)]);
    } else if (s.phase === 'buy') {
      s = Math.random() < 0.5 ? WP.buyItem(s, s.turn) : WP.skipBuy(s, s.turn);
    } else if (s.phase === 'antidote') {
      s = WP.useAntidote(s, s.pending.actor);
    } else {
      break;
    }
    const counts = countCards(s);
    const totalFood = Object.keys(counts.food).reduce(function (n, k) { return n + counts.food[k]; }, 0);
    assert.strictEqual(totalFood, 25);
    const allAlive = s.players.every(function (p) { return p.alive; });
    const giftPending = s.pending && s.pending.type === 'gift';
    if (allAlive && !giftPending) assert.strictEqual(counts.items.length, 24);
    s.players.forEach(function (p) { assert.ok(p.points >= 0); });
  }
});

console.log('\n全部通过：' + passed + ' 项');
