/*
 * 大宋百商图 · 电脑掌柜（AI 决策）
 * 纯决策逻辑，无 DOM：根据当前局面评估，返回下一步操作描述。
 * 只做“单步决策”，由 render.js 的驱动循环逐步执行并加延时。
 */
(function (root) {
  'use strict';

  var DSM = (typeof require === 'function' && typeof module !== 'undefined' && module.exports)
    ? require('./game.js')
    : root.DSM;

  var DICE_AVG = 3.5;        // d6 期望
  var AVG_MENU_COST = 3.19;  // 客人平均吃菜数（36 位客人均摊）
  var SERVE_HORIZON = 4;     // 预计还能招待的回合数（把持续收益折算成总量）
  var MENU_HORIZON = 4;
  var COIN_W = 0.3;          // 1 铜钱在估值里的分量
  var SHOP_PROGRESS = 2.2;   // 距胜利还差店铺时，一间店铺的达成价值
  var LAND_BONUS = 1.0;      // 清地解锁后续地块的额外价值
  var SKIP_COIN_W = 0.8;     // 跳过客人的金币代价

  var VISIT_P = null;

  // 某家店铺在客人到访时的出现概率（按客人定义均摊）
  function visitProbability() {
    if (VISIT_P) return VISIT_P;
    var counts = {}, total = 0;
    (DSM.CUSTOMERS || []).forEach(function (c) {
      total += 1;
      (c.visitShopIds || []).forEach(function (id) { counts[id] = (counts[id] || 0) + 1; });
    });
    VISIT_P = {};
    Object.keys(counts).forEach(function (id) { VISIT_P[id] = counts[id] / (total || 1); });
    return VISIT_P;
  }

  function menuValue(menuId) {
    var card = DSM.menuById[menuId];
    if (!card) return 0;
    if (card.income.type === 'fixed') return card.income.value;
    if (card.income.type === 'dice_plus') return DICE_AVG + (card.income.value || 0);
    return 0;
  }

  // 雅阁 + 后厨合成一个循环牌库的统计（引擎会在雅阁吃空时把后厨洗回）
  function poolStats(p) {
    var pool = (p.prep || []).concat(p.kitchen || []);
    var sum = 0;
    pool.forEach(function (id) { sum += menuValue(id); });
    var n = pool.length;
    return { n: n, sum: sum, avg: n ? sum / n : 1 };
  }

  function needShops(game, p) {
    var v = game.victory;
    return !!(v && v.shops > 0 && DSM.countBuiltShops(p) < v.shops);
  }

  function isSparse(game) {
    var e = game.activeEvent && game.activeEvent.effect;
    return !!(e && e.type === 'choose_one_shop_income');
  }

  // 已建某店后，每回合它作为“到访目的地”带来的期望收益
  function shopDestPerServe(game, p, shopId) {
    var shop = DSM.shopById[shopId];
    if (!shop) return 0;
    var base = shop.baseIncome || {};
    var val = 0;
    if (base.type === 'fixed') val = base.value;
    else if (base.type === 'dice') val = DICE_AVG;
    else if (base.type === 'built_shop_count') val = DSM.countBuiltShops(p) + 1; // 建成后自身也算一间
    else if (base.type === 'consumed_menu_count_plus') val = AVG_MENU_COST + (base.value || 0);
    // 已建来源店铺对它的联动加成
    DSM.builtShopIds(p).forEach(function (srcId) {
      var src = DSM.shopById[srcId];
      (src.builtShopBonuses || []).forEach(function (b) {
        if (b.targetShopId === shopId) val += b.incomeBonus;
      });
    });
    return val * (visitProbability()[shopId] || 0);
  }

  // 已建某店后，它作为“联动来源”给其它店铺带来的期望收益（不管客人是否到访它）
  function shopSourcePerServe(game, p, shopId) {
    var shop = DSM.shopById[shopId];
    if (!shop) return 0;
    var val = 0, P = visitProbability();
    (shop.builtShopBonuses || []).forEach(function (b) {
      var count = DSM.countBuiltShops(p, b.targetShopId);
      var prob = P[b.targetShopId] || 0;
      if (count > 0) val += b.incomeBonus * prob * count;
      else val += b.incomeBonus * prob * 0.3; // 目标尚未建成：按潜力折算
    });
    return val;
  }

  // 蹴鞠场：让到访客人多吃菜，间接提高菜品收益
  function cujuPerServe(game, p, shopId) {
    var shop = DSM.shopById[shopId];
    if (!shop) return 0;
    var prob = visitProbability()[shopId] || 0;
    var avg = poolStats(p).avg;
    var val = 0;
    (shop.visitEffects || []).forEach(function (e) {
      if (e.type === 'extra_menu_cost' && e.value > 0) val += prob * e.value * avg;
    });
    return val;
  }

  function buildValue(game, p, shopId) {
    var perServe = shopDestPerServe(game, p, shopId) + shopSourcePerServe(game, p, shopId) + cujuPerServe(game, p, shopId);
    var v = perServe * SERVE_HORIZON;
    if (needShops(game, p)) v += SHOP_PROGRESS;
    var shop = DSM.shopById[shopId];
    if (!shop) return v;
    var vic = game.victory;
    if (vic) {
      var cashAfter = p.cash - shop.buildCost;
      var shopsAfter = DSM.countBuiltShops(p) + 1;
      var cashOk = !vic.cash || cashAfter >= vic.cash;
      var shopsOk = !vic.shops || shopsAfter >= vic.shops;
      if (cashOk && shopsOk) v += 100; // 建成即胜
    }
    v -= shop.buildCost * COIN_W;
    return v;
  }

  function reserveValue(game, p, shopId) {
    var perServe = shopDestPerServe(game, p, shopId) + shopSourcePerServe(game, p, shopId) * 0.6 + cujuPerServe(game, p, shopId);
    var v = perServe * SERVE_HORIZON;
    if (needShops(game, p)) v += SHOP_PROGRESS * 0.6;
    var shop = DSM.shopById[shopId];
    if (!shop) return v;
    v -= shop.buildCost * COIN_W * 0.35;
    if (p.cash >= shop.buildCost) v += 1.0; // 眼下建得起更优先
    return v;
  }

  function bestBuildMove(game, p) {
    var best = null;
    DSM.canBuild(p).forEach(function (land) {
      var shop = DSM.shopById[land.reservedShopId];
      if (!shop || p.cash < shop.buildCost) return;
      var score = buildValue(game, p, land.reservedShopId);
      if (!best || score > best.score) best = { op: 'build', landId: land.id, score: score };
    });
    return best && best.score > 0 ? best : null;
  }

  function bestReserveShop(game, p) {
    var best = null;
    (game.shopMarket || []).forEach(function (card) {
      var score = reserveValue(game, p, card.id);
      if (!best || score > best.score) best = { uid: card.uid, id: card.id, score: score };
    });
    return best;
  }

  function bestBuyMove(game, p) {
    var best = null;
    var stats = poolStats(p);
    DSM.MENU_CARDS.forEach(function (card) {
      if (card.purchaseCost == null) return;
      if ((game.menuSupply[card.id] || 0) <= 0) return;
      if (p.cash < card.purchaseCost) return;
      var v = menuValue(card.id);
      var newAvg = (stats.sum + v) / (stats.n + 1);
      var gain = AVG_MENU_COST * (newAvg - stats.avg) * MENU_HORIZON;
      var score = gain - card.purchaseCost * COIN_W;
      if (!best || score > best.score) best = { op: 'buyMenu', menuId: card.id, score: score };
    });
    return best;
  }

  function bestActionMove(game, p) {
    var clearMove = null;
    var next = DSM.nextClearableLand(p);
    if (next && p.cash >= next.clearCost) {
      if (game.shopMarket && game.shopMarket.length) {
        var rs = bestReserveShop(game, p);
        if (rs) {
          clearMove = {
            op: 'clear', landId: next.id, shopUid: rs.uid,
            score: rs.score + LAND_BONUS - next.clearCost * COIN_W
          };
        }
      } else {
        clearMove = {
          op: 'clear', landId: next.id, shopUid: null,
          score: LAND_BONUS - next.clearCost * COIN_W + (needShops(game, p) ? 0.8 : 0)
        };
      }
    }
    var buyMove = bestBuyMove(game, p);
    if (clearMove && buyMove) return buyMove.score > clearMove.score ? buyMove : clearMove;
    return clearMove || buyMove || null;
  }

  function toOp(move) {
    return {
      op: move.op,
      menuId: move.menuId,
      landId: move.landId,
      shopUid: move.shopUid,
      kitchenIndex: move.kitchenIndex
    };
  }

  function decidePhase1(game, p) {
    var buildMove = bestBuildMove(game, p);
    if (!game.phase1ActionDone) {
      var actionMove = bestActionMove(game, p);
      var chosen;
      if (buildMove && actionMove) chosen = buildMove.score >= actionMove.score ? buildMove : actionMove;
      else chosen = buildMove || actionMove;
      if (chosen && chosen.score > 0) return toOp(chosen);
      return { op: 'advance2' };
    }
    if (buildMove && buildMove.score > 0) return toOp(buildMove);
    return { op: 'advance2' };
  }

  function decidePhase2(game, p) {
    var best = null;
    var stats = poolStats(p);
    if (!p.skippedDiscardThisTurn && p.cash >= DSM.RULES.discardMenuCost && (p.kitchen || []).length && stats.n >= 6) {
      p.kitchen.forEach(function (menuId, index) {
        var v = menuValue(menuId);
        if (v >= stats.avg) return; // 只弃低于均值的菜
        var newAvg = (stats.sum - v) / (stats.n - 1);
        var gain = AVG_MENU_COST * (newAvg - stats.avg) * MENU_HORIZON;
        var score = gain - DSM.RULES.discardMenuCost * COIN_W;
        if (!best || score > best.score) best = { kitchenIndex: index, score: score };
      });
    }
    // 常规收益为正才弃；或铜钱宽裕、牌库低质时主动精简
    var lowQuality = p.cash >= 18 && stats.n >= 8 && stats.avg < 1.7;
    if (best && (best.score > 0.5 || lowQuality)) {
      if (p.cash >= 8) return { op: 'discard', kitchenIndex: best.kitchenIndex };
    }
    return { op: 'advance3' };
  }

  // 单次到访某店的实际期望收益（店铺联动、长期公告都计入）
  function shopIncomeOf(game, p, shopId, consumed) {
    var shop = DSM.shopById[shopId];
    if (!shop) return 0;
    var base = shop.baseIncome || {};
    var total = 0;
    if (base.type === 'fixed') total += base.value;
    else if (base.type === 'dice') total += DICE_AVG;
    else if (base.type === 'built_shop_count') total += DSM.countBuiltShops(p);
    else if (base.type === 'consumed_menu_count_plus') total += consumed + (base.value || 0);
    DSM.builtShopIds(p).forEach(function (srcId) {
      var src = DSM.shopById[srcId];
      (src.builtShopBonuses || []).forEach(function (b) {
        if (b.targetShopId === shopId) total += b.incomeBonus;
      });
    });
    var effect = game.activeEvent && game.activeEvent.effect;
    if (effect && effect.type === 'shop_income_modifier') total = Math.max(0, total + effect.value);
    return total;
  }

  function serveScore(game, p, card) {
    var customer = DSM.customerById[card.id];
    if (!customer) return 0;
    var cost = DSM.customerMenuCost(p, customer);
    var stats = poolStats(p);
    var served = Math.min(cost.total, stats.n);
    var menuIncome = served * stats.avg;
    var visits = [];
    customer.visitShopIds.forEach(function (shopId) {
      var count = DSM.countBuiltShops(p, shopId);
      for (var i = 0; i < count; i += 1) visits.push(shopId);
    });
    var shopIncome = 0;
    if (isSparse(game) && visits.length > 1) {
      var top = -Infinity;
      visits.forEach(function (shopId) {
        var x = shopIncomeOf(game, p, shopId, served);
        if (x > top) top = x;
      });
      shopIncome = top === -Infinity ? 0 : top;
    } else {
      visits.forEach(function (shopId) { shopIncome += shopIncomeOf(game, p, shopId, served); });
    }
    return menuIncome + shopIncome + (card.tip || 0);
  }

  function bestChoiceShop(game, p, card) {
    var customer = DSM.customerById[card.id];
    if (!customer) return null;
    var cost = DSM.customerMenuCost(p, customer);
    var served = Math.min(cost.total, poolStats(p).n);
    var best = null, top = -Infinity, seen = {};
    customer.visitShopIds.forEach(function (shopId) {
      if (seen[shopId]) return;
      seen[shopId] = true;
      if (DSM.countBuiltShops(p, shopId) <= 0) return;
      var val = shopIncomeOf(game, p, shopId, served);
      if (val > top) { top = val; best = shopId; }
    });
    return best;
  }

  function decidePhase3(game, p) {
    var visible = Math.min(DSM.marketSize(), game.customerMarket.length);
    var focus = game.focusIndex || 0;
    if (visible <= 0) return { op: 'serve', shopId: null };
    if (focus >= visible) focus = visible - 1;
    var skipCost = DSM.RULES.skipCustomerCost;
    var best = null;
    for (var j = focus; j < visible; j += 1) {
      var card = game.customerMarket[j];
      if (!card || card.kind !== 'customer') continue;
      var extra = j - focus;
      var score = serveScore(game, p, card) - extra * skipCost * SKIP_COIN_W - extra * 0.5;
      if (!best || score > best.score) best = { score: score, j: j, card: card };
    }
    if (!best) return { op: 'serve', shopId: null };
    if (best.j > focus && p.cash >= skipCost) return { op: 'skip' };
    var target = best.j === focus ? best.card : game.customerMarket[focus];
    var shopId = isSparse(game) ? bestChoiceShop(game, p, target) : null;
    return { op: 'serve', shopId: shopId };
  }

  function nextMove() {
    var game = DSM.state;
    if (!game) return null;
    if (game.phase === 'over') return { op: 'stop' };
    var p = game.players[game.currentPlayerIndex];
    if (!p) return null;
    if (game.phase === 'phase1') return decidePhase1(game, p);
    if (game.phase === 'phase2') return decidePhase2(game, p);
    if (game.phase === 'phase3') return decidePhase3(game, p);
    if (game.phase === 'turnDone') return { op: 'nextTurn' };
    return { op: 'stop' };
  }

  var API = {
    nextMove: nextMove,
    decidePhase1: decidePhase1,
    decidePhase2: decidePhase2,
    decidePhase3: decidePhase3,
    serveScore: serveScore,
    shopIncomeOf: shopIncomeOf,
    bestChoiceShop: bestChoiceShop,
    buildValue: buildValue,
    reserveValue: reserveValue,
    menuValue: menuValue,
    poolStats: poolStats
  };

  root.DSM_AI = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
