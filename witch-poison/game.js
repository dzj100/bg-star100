'use strict';
/* 《女巫的毒药》纯规则引擎
   不碰 DOM；所有随机走 state.rngState（mulberry32），同 seed 可复现。
   所有动作接收 state、返回新 state；非法操作原样返回。
   → window.WP + module.exports */
(function (root) {
  const G = {};

  G.VERSION = 1;

  /* ================= 牌表 ================= */

  G.FOODS = {
    poison:    { name: '女巫的毒药', emoji: '🧪', count: 3, kind: 'poison', points: 0, effect: 'poison',    badge: '☠' },
    apple:     { name: '苹果',       emoji: '🍎', count: 6, kind: 'food',   points: 1, effect: null,        badge: '+1' },
    pie:       { name: '苹果派',     emoji: '🥧', count: 3, kind: 'food',   points: 2, effect: null,        badge: '+2' },
    donut:     { name: '甜橙圈',     emoji: '🍩', count: 2, kind: 'food',   points: 3, effect: null,        badge: '+3' },
    candy:     { name: '糖果',       emoji: '🍬', count: 1, kind: 'food',   points: 5, effect: null,        badge: '+5' },
    lollipop:  { name: '棒棒糖',     emoji: '🍭', count: 2, kind: 'food',   points: 0, effect: 'steal',     badge: '偷3' },
    cookie:    { name: '曲奇饼干',   emoji: '🍪', count: 2, kind: 'food',   points: 0, effect: 'double',    badge: '×2' },
    magnifier: { name: '放大镜',     emoji: '🔍', count: 2, kind: 'food',   points: 0, effect: 'peek',      badge: '👁' },
    herb:      { name: '魔法草药',   emoji: '🌿', count: 2, kind: 'food',   points: 0, effect: 'gainItem',  badge: '+🎴' },
    energy:    { name: '能量饮料',   emoji: '🥤', count: 2, kind: 'food',   points: 0, effect: 'extraFlip', badge: '⚡' }
  };

  G.ITEMS = {
    peek:       { name: '窥视',     emoji: '👁️', count: 3, active: true,  text: '私密查看 3 张暗置食物牌' },
    swap:       { name: '移形换影', emoji: '🔀', count: 3, active: true,  text: '悄悄交换 2 张暗置牌的位置' },
    antidote:   { name: '解毒剂',   emoji: '💊', count: 3, active: false, reaction: true, text: '翻到毒药时免于出局，毒牌重洗' },
    luck:       { name: '强运甘露', emoji: '🏆', count: 3, active: true,  text: '抽 2 张道具，私密保留 1 张' },
    charm:      { name: '护身符',   emoji: '🧿', count: 3, active: true,  text: '到你的下个回合开始前不会出局' },
    strength:   { name: '力量药剂', emoji: '💪', count: 3, active: true,  text: '替一名玩家翻牌，效果由其承担' },
    midas:      { name: '点石成金', emoji: '🪙', count: 3, active: true,  text: '立即获得 7 分' },
    pickpocket: { name: '妙手空空', emoji: '🖐️', count: 3, active: true,  text: '获得一名其他玩家的 3 分' }
  };

  G.CHARACTERS = [
    { id: 'scholar',  name: '学者',     emoji: '📖', timing: 'setup',      text: '游戏开始时，获得 5 点积分。' },
    { id: 'maid',     name: '女仆',     emoji: '🧹', timing: 'setup',      text: '游戏开始时，获得 1 张道具牌。' },
    { id: 'magician', name: '魔术师',   emoji: '🎩', timing: 'onItem',     text: '每使用 1 张道具牌，可私密查看桌上一张暗置牌。' },
    { id: 'girl',     name: '小女孩',   emoji: '🖤', timing: 'passiveBuy', text: '购买道具牌时只需花费 4 分，而不是 5 分。' },
    { id: 'elder',    name: '长老',     emoji: '🧔', timing: 'passiveBuy', text: '购买道具牌时，抽 2 张保留 1 张。' },
    { id: 'maiden',   name: '少女',     emoji: '💌', timing: 'active', once: true, text: '跳过你的回合。（一局游戏一次）' },
    { id: 'rogue',    name: '老流氓',   emoji: '🚬', timing: 'active', once: true, text: '获得一名其他玩家的 3 点积分。（一局游戏一次）' },
    { id: 'white',    name: '纯白之女', emoji: '🕯️', timing: 'active', once: true, text: '将所有未翻开的食物牌重新洗混。（一局游戏一次）' },
    { id: 'archer',   name: '弓箭手',   emoji: '🏹', timing: 'active', once: true, text: '下一张食物牌的积分翻倍。（一局游戏一次）' },
    { id: 'keeper',   name: '守墓人',   emoji: '🏮', timing: 'onPoison', once: true, text: '翻到毒药时免出局一次，随后毒牌盖回并与其他暗牌重新洗混。' }
  ];

  G.CHAR_BY_ID = {};
  G.CHARACTERS.forEach(function (c) { G.CHAR_BY_ID[c.id] = c; });

  G.AVATARS = ['🐱', '🦊', '🐰', '🐻', '🦉', '🐸', '🐼', '🦄'];
  G.DEFAULT_NAMES = ['猫猫女巫', '巫师狐狸', '兔魔女', '魔法小熊'];

  /* ================= 小工具 ================= */

  function clone(s) { return JSON.parse(JSON.stringify(s)); }

  function addLog(s, text, tone) {
    s.log.push({ text: text, tone: tone || '' });
    if (s.log.length > 160) s.log.shift();
  }

  function rnd(s) {
    let a = (s.rngState = (s.rngState + 0x6D2B79F5) >>> 0);
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function shuffle(s, arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rnd(s) * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  function clampInt(v, lo, hi) { v = v | 0; return v < lo ? lo : v > hi ? hi : v; }

  function aliveList(s) {
    const out = [];
    s.players.forEach(function (p, i) { if (p.alive) out.push(i); });
    return out;
  }

  function makeFoodDeck() {
    const deck = [];
    Object.keys(G.FOODS).forEach(function (key) {
      const f = G.FOODS[key];
      for (let i = 0; i < f.count; i++) {
        deck.push({ key: key, kind: f.kind, name: f.name, emoji: f.emoji, points: f.points, effect: f.effect, badge: f.badge, faceUp: false, discarded: false });
      }
    });
    return deck;
  }

  function makeItemDeck() {
    const deck = [];
    Object.keys(G.ITEMS).forEach(function (id) {
      for (let i = 0; i < G.ITEMS[id].count; i++) deck.push(id);
    });
    return deck;
  }

  function faceDownCells(s) {
    const out = [];
    s.grid.forEach(function (c, i) { if (!c.faceUp && !c.discarded) out.push(i); });
    return out;
  }

  function shuffleFaceDown(s) {
    const cells = faceDownCells(s);
    const cards = cells.map(function (i) { return s.grid[i]; });
    shuffle(s, cards);
    cells.forEach(function (i, k) { s.grid[i] = cards[k]; });
  }

  function hasItem(s, pi, itemId) { return s.players[pi] && s.players[pi].items.indexOf(itemId) >= 0; }

  function drawItem(s, pi) {
    if (!s.itemDeck.length) return null;
    const id = s.itemDeck.shift();
    s.players[pi].items.push(id);
    return id;
  }

  function transferPoints(s, fromPi, toPi, amount) {
    const from = s.players[fromPi];
    const take = Math.min(amount, Math.max(0, from.points));
    from.points -= take;
    s.players[toPi].points += take;
    return take;
  }

  /* ================= 开局 ================= */

  G.newGame = function (opts) {
    opts = opts || {};
    const n = clampInt(opts.playerCount || 2, 2, 4);
    const seed = opts.seed == null ? (Date.now() >>> 0) : (opts.seed >>> 0);

    const s = {
      version: G.VERSION,
      seed: seed,
      rngState: seed >>> 0,
      players: [],
      grid: [],
      itemDeck: [],
      turn: 0,
      acting: 0,
      first: 0,
      round: 1,
      turnNo: 1,
      phase: 'playing',
      actionUsed: false,
      flippedThisTurn: false,
      extraFlip: false,
      magicianCharges: 0,
      forceEndTurn: false,
      pending: null,
      result: null,
      log: []
    };

    const foodDeck = makeFoodDeck();
    shuffle(s, foodDeck);
    s.grid = foodDeck;

    s.itemDeck = makeItemDeck();
    shuffle(s, s.itemDeck);

    const charIds = G.CHARACTERS.map(function (c) { return c.id; });
    shuffle(s, charIds);

    const names = opts.names || [];
    const avatars = opts.avatars || [];
    for (let i = 0; i < n; i++) {
      s.players.push({
        name: String(names[i] || G.DEFAULT_NAMES[i]).slice(0, 8),
        avatar: avatars[i] || G.AVATARS[i % G.AVATARS.length],
        points: 3,
        items: [],
        alive: true,
        character: charIds[i],
        skillUsed: false,
        skillActive: false,
        shield: false,
        doubleNext: false
      });
    }

    /* 开局角色结算 */
    s.players.forEach(function (p, i) {
      if (p.character === 'scholar') {
        p.points += 5;
        addLog(s, p.name + ' 是「学者」，开局 +5 分。', 'gold');
      } else if (p.character === 'maid') {
        drawItem(s, i);
        addLog(s, p.name + ' 是「女仆」，悄悄收下了 1 张道具牌。', 'mint');
      }
    });

    s.first = opts.first == null ? Math.floor(rnd(s) * n) : clampInt(opts.first, 0, n - 1);
    s.turn = s.first;
    s.acting = s.first;
    s.round = 1;
    addLog(s, '25 张食物牌已铺开，' + s.players[s.first].name + ' 先手。', 'lav');
    return s;
  };

  G.rematch = function (prev, opts) {
    opts = opts || {};
    const n = prev.players.length;
    return G.newGame({
      playerCount: n,
      names: prev.players.map(function (p) { return p.name; }),
      avatars: prev.players.map(function (p) { return p.avatar; }),
      first: (prev.first + 1) % n,
      seed: opts.seed
    });
  };

  /* ================= 查询 ================= */

  G.characterOf = function (s, pi) { return G.CHAR_BY_ID[s.players[pi].character]; };
  G.alivePlayers = aliveList;
  G.buyCost = function (s, pi) { return s.players[pi] && s.players[pi].character === 'girl' ? 4 : 5; };
  G.faceDownCells = faceDownCells;
  G.isOver = function (s) { return s.phase === 'over'; };
  G.targetsFor = function (s, pi) {
    return aliveList(s).filter(function (i) { return i !== pi; });
  };

  G.remaining = function (s) {
    let food = 0, poison = 0;
    s.grid.forEach(function (c) {
      if (c.discarded || c.faceUp) return;
      if (c.kind === 'poison') poison++; else food++;
    });
    return { food: food, poison: poison };
  };

  G.canUseSkill = function (s, pi) {
    if (!s || s.phase !== 'playing' || s.turn !== pi || s.acting !== pi) return false;
    const p = s.players[pi];
    if (!p || !p.alive || s.actionUsed || s.pending) return false;
    const ch = G.CHAR_BY_ID[p.character];
    if (!ch || ch.timing !== 'active') return false;
    if (ch.once && p.skillUsed) return false;
    if (p.character === 'rogue' && G.targetsFor(s, pi).length === 0) return false;
    return true;
  };

  G.canUseItem = function (s, pi, itemId) {
    if (!s || s.phase !== 'playing' || s.turn !== pi || s.acting !== pi) return false;
    const p = s.players[pi];
    const item = G.ITEMS[itemId];
    if (!p || !p.alive || s.actionUsed || s.pending || !item || !item.active) return false;
    if (!hasItem(s, pi, itemId)) return false;
    if (itemId === 'peek' && faceDownCells(s).length < 3) return false;
    if (itemId === 'swap' && faceDownCells(s).length < 2) return false;
    if (itemId === 'luck' && s.itemDeck.length < 1) return false;
    if ((itemId === 'strength' || itemId === 'pickpocket') && G.targetsFor(s, pi).length === 0) return false;
    return true;
  };

  G.canFlip = function (s, cell) {
    if (!s || s.phase !== 'playing' || s.pending) return false;
    const p = s.players[s.acting];
    if (!p || !p.alive) return false;
    const c = s.grid[cell];
    return !!c && !c.faceUp && !c.discarded;
  };

  G.canBuy = function (s, pi) {
    if (!s || s.phase !== 'buy' || s.pending || s.turn !== pi || s.acting !== pi) return false;
    const p = s.players[pi];
    return !!p && p.alive && s.itemDeck.length > 0 && p.points >= G.buyCost(s, pi);
  };

  G.canMagicianPeek = function (s, pi) {
    if (!s || s.turn !== pi || s.acting !== pi) return false;
    const p = s.players[pi];
    if (!p || !p.alive || p.character !== 'magician' || !(s.magicianCharges > 0)) return false;
    if (s.pending && s.pending.type !== 'antidote') return false;
    if (s.phase !== 'playing' && s.phase !== 'antidote') return false;
    return faceDownCells(s).length > 0;
  };

  G.missingByCharacter = function (s) {
    const used = {};
    s.players.forEach(function (p) { used[p.character] = true; });
    return G.CHARACTERS.filter(function (c) { return !used[c.id]; });
  };

  /* ================= 回合推进 ================= */

  function setTurn(s, pi) {
    s.turn = pi;
    s.acting = pi;
    s.phase = 'playing';
    s.actionUsed = false;
    s.flippedThisTurn = false;
    s.extraFlip = false;
    s.magicianCharges = 0;
    s.forceEndTurn = false;
    s.pending = null;
    s.players.forEach(function (p) { p.skillActive = false; });
    if (s.players[pi].shield) {
      s.players[pi].shield = false;
      addLog(s, s.players[pi].name + ' 的护身符效果结束了。', 'dim');
    }
    s.turnNo += 1;
    s.round += 1;
    addLog(s, '轮到 ' + s.players[pi].name + '。', 'lav');
  }

  function nextAliveFrom(s, from) {
    const n = s.players.length;
    for (let k = 1; k <= n; k++) {
      const i = (from + k) % n;
      if (s.players[i].alive) return i;
    }
    return -1;
  }

  function advanceTurn(s) {
    if (s.phase === 'over') return;
    if (endCheck(s)) return;
    const next = nextAliveFrom(s, s.turn);
    if (next < 0) return;
    setTurn(s, next);
  }

  function finishGame(s, mode) {
    const alive = aliveList(s);
    const rows = alive.map(function (pi) {
      const p = s.players[pi];
      const bonus = p.items.length * 4;
      return { pi: pi, points: p.points, items: p.items.length, bonus: bonus, total: p.points + bonus };
    });
    let winners = [];
    if (mode === 'survivor') {
      winners = [alive[0]];
    } else {
      let best = -Infinity;
      rows.forEach(function (r) { if (r.total > best) best = r.total; });
      winners = rows.filter(function (r) { return r.total === best; }).map(function (r) { return r.pi; });
    }
    const losers = [];
    s.players.forEach(function (p, i) { if (winners.indexOf(i) < 0) losers.push(i); });
    s.phase = 'over';
    s.pending = null;
    s.result = { mode: mode, winners: winners, losers: losers, rows: rows };
    if (mode === 'survivor') {
      addLog(s, '终局：' + s.players[winners[0]].name + ' 活到了最后！', 'gold');
    } else {
      addLog(s, '终局：牌阵只剩毒药，开始结算积分。', 'gold');
    }
  }

  function endCheck(s) {
    if (s.phase === 'over') return true;
    const alive = aliveList(s);
    if (alive.length <= 1) { finishGame(s, 'survivor'); return true; }
    const foodDown = s.grid.some(function (c) { return !c.discarded && !c.faceUp && c.kind === 'food'; });
    if (!foodDown) { finishGame(s, 'score'); return true; }
    return false;
  }

  function eliminate(s, pi, reason) {
    const p = s.players[pi];
    if (!p.alive) return;
    p.alive = false;
    p.items = [];
    p.shield = false;
    addLog(s, '💀 ' + p.name + ' ' + (reason || '中毒出局') + '。', 'berry');
  }

  /* ================= 翻牌结算 ================= */

  function finishSafeFlip(s) {
    if (s.phase === 'over') return;
    if (s.forceEndTurn) {
      s.forceEndTurn = false;
      advanceTurn(s);
      return;
    }
    if (s.extraFlip) {
      s.extraFlip = false;
      s.phase = 'playing';
      addLog(s, '能量饮料！还需要再翻一张牌。', 'peach');
      return;
    }
    if (endCheck(s)) return;
    if (s.phase !== 'over') s.phase = 'buy';
  }

  function applyFood(s, pi, card) {
    const p = s.players[pi];
    const who = p.name;

    if (card.points > 0) {
      const gain = card.points * (p.doubleNext ? 2 : 1);
      p.points += gain;
      if (p.doubleNext) p.doubleNext = false;
      addLog(s, who + ' 翻到 ' + card.emoji + card.name + '，+' + gain + ' 分' + (gain !== card.points ? '（翻倍！）' : '') + '。', 'gold');
      finishSafeFlip(s);
      return;
    }

    switch (card.effect) {
      case 'steal':
        addLog(s, who + ' 翻到 ' + card.emoji + card.name + '，可以偷 3 分。', 'peach');
        s.pending = { type: 'stealTarget', actor: pi, amount: 3, after: 'safe', source: 'lollipop' };
        return;
      case 'double':
        p.doubleNext = true;
        addLog(s, who + ' 翻到 ' + card.emoji + card.name + '，下一张积分牌翻倍。', 'peach');
        finishSafeFlip(s);
        return;
      case 'peek':
        addLog(s, who + ' 翻到 ' + card.emoji + card.name + '，可以私密查看一张牌。', 'lav');
        s.pending = { type: 'peek1', actor: pi, after: 'safe', source: 'magnifier' };
        s.flippedThisTurn = true;
        return;
      case 'gainItem': {
        const got = drawItem(s, pi);
        addLog(s, who + ' 翻到 ' + card.emoji + card.name + (got ? '，悄悄收下 1 张道具牌。' : '，但道具堆已空。'), 'mint');
        finishSafeFlip(s);
        return;
      }
      case 'extraFlip':
        if (s.forceEndTurn) {
          addLog(s, who + ' 翻到 ' + card.emoji + card.name + '，但力量药剂压住了续翻效果。', 'dim');
        } else {
          s.extraFlip = true;
          addLog(s, who + ' 翻到 ' + card.emoji + card.name + '，还要再翻一张！', 'peach');
        }
        finishSafeFlip(s);
        return;
      default:
        finishSafeFlip(s);
    }
  }

  function resolvePoison(s, pi, card) {
    const p = s.players[pi];
    const who = p.name;

    if (p.shield) {
      p.shield = false;
      card.faceUp = true;
      card.discarded = true;
      addLog(s, '🧿 ' + who + ' 的护身符挡下了毒药，毒牌被弃置。', 'mint');
      if (s.forceEndTurn) s.forceEndTurn = false;
      advanceTurn(s);
      return;
    }

    if (p.character === 'keeper' && !p.skillUsed) {
      p.skillUsed = true;
      card.faceUp = false;
      shuffleFaceDown(s);
      addLog(s, '🏮 ' + who + ' 是守墓人，免于出局一次；毒牌重新混入暗牌。', 'mint');
      if (s.forceEndTurn) s.forceEndTurn = false;
      advanceTurn(s);
      return;
    }

    if (hasItem(s, pi, 'antidote')) {
      s.phase = 'antidote';
      s.pending = { type: 'antidote', actor: pi, cell: s.grid.indexOf(card) };
      addLog(s, '💊 ' + who + ' 翻到了毒药，手里还有解毒剂……', 'berry');
      return;
    }

    addLog(s, who + ' 翻到了 ' + card.emoji + '女巫的毒药！', 'berry');
    eliminate(s, pi, '中毒出局');
    if (s.forceEndTurn) s.forceEndTurn = false;
    advanceTurn(s);
  }

  function flipInternal(s, pi, cell, forced) {
    const card = s.grid[cell];
    if (!card || card.faceUp || card.discarded) return false;
    card.faceUp = true;
    if (!forced) s.flippedThisTurn = true;
    if (card.kind === 'poison') {
      resolvePoison(s, pi, card);
    } else {
      applyFood(s, pi, card);
    }
    return true;
  }

  /* ================= 动作：翻牌 ================= */

  G.flip = function (input, pi, cell) {
    if (!input || input.phase !== 'playing' || input.pending) return input;
    if (pi !== input.acting || !input.players[pi] || !input.players[pi].alive) return input;
    const c = input.grid[cell];
    if (!c || c.faceUp || c.discarded) return input;
    const s = clone(input);
    flipInternal(s, pi, cell, false);
    return s;
  };

  G.forceFlip = function (input, cell) {
    if (!input || !input.pending || input.pending.type !== 'forceFlip') return input;
    const c = input.grid[cell];
    if (!c || c.faceUp || c.discarded) return input;
    const s = clone(input);
    const pend = s.pending;
    s.pending = null;
    s.forceEndTurn = true;
    s.acting = pend.target;
    flipInternal(s, pend.target, cell, true);
    return s;
  };

  /* ================= 动作：角色技能 ================= */

  G.useSkill = function (input, pi, opts) {
    if (!G.canUseSkill(input, pi)) return input;
    opts = opts || {};
    const s = clone(input);
    const p = s.players[pi];
    const ch = G.CHAR_BY_ID[p.character];

    if (ch.once) p.skillUsed = true;
    p.skillActive = true;
    s.actionUsed = true;

    if (p.character === 'maiden') {
      addLog(s, '💌 ' + p.name + ' 跳过自己的回合。', 'lav');
      advanceTurn(s);
      return s;
    }
    if (p.character === 'rogue') {
      const target = opts.target;
      if (!s.players[target] || !s.players[target].alive || target === pi) return input;
      const got = transferPoints(s, target, pi, 3);
      addLog(s, '🚬 ' + p.name + ' 从 ' + s.players[target].name + ' 那里拿走了 ' + got + ' 分。', 'peach');
      return s;
    }
    if (p.character === 'white') {
      shuffleFaceDown(s);
      addLog(s, '🕯️ ' + p.name + ' 让所有未翻开的食物牌重新洗混。', 'lav');
      return s;
    }
    if (p.character === 'archer') {
      p.doubleNext = true;
      addLog(s, '🏹 ' + p.name + ' 搭箭瞄准，下一张积分牌翻倍。', 'peach');
      return s;
    }
    return input;
  };

  /* ================= 动作：道具 ================= */

  G.useItem = function (input, pi, itemId, opts) {
    if (!G.canUseItem(input, pi, itemId)) return input;
    opts = opts || {};
    const s = clone(input);
    const p = s.players[pi];
    const idx = p.items.indexOf(itemId);
    p.items.splice(idx, 1);
    s.actionUsed = true;
    if (p.character === 'magician') s.magicianCharges = (s.magicianCharges || 0) + 1;
    const item = G.ITEMS[itemId];

    if (itemId === 'peek') {
      s.pending = { type: 'peek3', actor: pi, after: 'play', source: 'item' };
      addLog(s, '👁️ ' + p.name + ' 使用了窥视，私密查看 3 张暗置牌。', 'lav');
      return s;
    }
    if (itemId === 'swap') {
      s.pending = { type: 'swap', actor: pi, after: 'play', source: 'item' };
      addLog(s, '🔀 ' + p.name + ' 使用了移形换影，两张暗牌的位置被悄悄调换。', 'lav');
      return s;
    }
    if (itemId === 'luck') {
      if (s.itemDeck.length >= 2) {
        const a = s.itemDeck.shift();
        const b = s.itemDeck.shift();
        s.pending = { type: 'gift', actor: pi, cards: [a, b], after: 'play', source: 'luck' };
        addLog(s, '🏆 ' + p.name + ' 使用了强运甘露，抽 2 张留 1 张。', 'mint');
      } else {
        const got = s.itemDeck.shift();
        if (got) p.items.push(got);
        addLog(s, '🏆 ' + p.name + ' 使用了强运甘露，收下最后 1 张道具牌。', 'mint');
      }
      return s;
    }
    if (itemId === 'charm') {
      p.shield = true;
      addLog(s, '🧿 ' + p.name + ' 戴上护身符，下个回合开始前不会出局。', 'mint');
      return s;
    }
    if (itemId === 'strength') {
      const target = opts.target;
      if (!s.players[target] || !s.players[target].alive || target === pi) return input;
      s.pending = { type: 'forceFlip', actor: pi, target: target, after: 'turnEnd', source: 'item' };
      addLog(s, '💪 ' + p.name + ' 对 ' + s.players[target].name + ' 使用了力量药剂，要替他翻一张牌。', 'peach');
      return s;
    }
    if (itemId === 'midas') {
      p.points += 7;
      addLog(s, '🪙 ' + p.name + ' 点石成金，+7 分。', 'gold');
      return s;
    }
    if (itemId === 'pickpocket') {
      const target = opts.target;
      if (!s.players[target] || !s.players[target].alive || target === pi) return input;
      const got = transferPoints(s, target, pi, 3);
      addLog(s, '🖐️ ' + p.name + ' 妙手空空，从 ' + s.players[target].name + ' 那里拿走了 ' + got + ' 分。', 'peach');
      return s;
    }
    return input;
  };

  /* ================= 动作：购买 ================= */

  G.buyItem = function (input, pi) {
    if (!G.canBuy(input, pi)) return input;
    const s = clone(input);
    const p = s.players[pi];
    const cost = G.buyCost(s, pi);
    p.points -= cost;

    if (p.character === 'elder' && s.itemDeck.length >= 2) {
      const a = s.itemDeck.shift();
      const b = s.itemDeck.shift();
      s.pending = { type: 'gift', actor: pi, cards: [a, b], after: 'turnEnd', source: 'elder' };
      addLog(s, '🧔 ' + p.name + ' 花 ' + cost + ' 分购买道具，抽 2 张留 1 张。', 'mint');
      return s;
    }

    const got = s.itemDeck.shift();
    if (got) p.items.push(got);
    addLog(s, '🎴 ' + p.name + ' 花 ' + cost + ' 分买了一张道具牌，秘密收入手牌。', 'mint');
    advanceTurn(s);
    return s;
  };

  G.skipBuy = function (input, pi) {
    if (!input || input.phase !== 'buy' || input.pending || input.turn !== pi || input.acting !== pi) return input;
    const s = clone(input);
    addLog(s, input.players[pi].name + ' 没有购买道具。', 'dim');
    advanceTurn(s);
    return s;
  };

  /* ================= 动作：中毒反应 ================= */

  G.useAntidote = function (input, pi) {
    if (!input || input.phase !== 'antidote' || !input.pending || input.pending.type !== 'antidote') return input;
    if (input.pending.actor !== pi || !hasItem(input, pi, 'antidote')) return input;
    const s = clone(input);
    const p = s.players[pi];
    const idx = p.items.indexOf('antidote');
    p.items.splice(idx, 1);
    const card = s.grid[s.pending.cell];
    if (card) card.faceUp = false;
    s.pending = null;
    shuffleFaceDown(s);
    addLog(s, '💊 ' + p.name + ' 喝下解毒剂，毒牌被盖回并重新洗混。', 'mint');
    s.forceEndTurn = false;
    advanceTurn(s);
    return s;
  };

  G.declineAntidote = function (input, pi) {
    if (!input || input.phase !== 'antidote' || !input.pending || input.pending.type !== 'antidote') return input;
    if (input.pending.actor !== pi) return input;
    const s = clone(input);
    s.pending = null;
    eliminate(s, pi, '没喝解毒剂，中毒出局');
    s.forceEndTurn = false;
    advanceTurn(s);
    return s;
  };

  /* ================= 动作：魔术师 ================= */

  G.magicianPeek = function (input, pi, cell) {
    if (!G.canMagicianPeek(input, pi)) return input;
    const c = input.grid[cell];
    if (!c || c.faceUp || c.discarded) return input;
    const s = clone(input);
    s.magicianCharges = Math.max(0, (s.magicianCharges || 0) - 1);
    addLog(s, '🎩 ' + s.players[pi].name + ' 用魔术师技能查看了一张暗置牌。', 'lav');
    return s;
  };

  /* ================= 动作：待选择结算 ================= */

  G.resolvePending = function (input, payload) {
    if (!input || !input.pending) return input;
    payload = payload || {};
    const pend = input.pending;
    const s = clone(input);

    if (pend.type === 'peek3') {
      const cells = payload.cells || [];
      const ok = cells.length === 3 && cells.every(function (c, k) {
        return cells.indexOf(c) === k && s.grid[c] && !s.grid[c].faceUp && !s.grid[c].discarded;
      });
      if (!ok) return input;
      s.pending = null;
      s.phase = 'playing';
      addLog(s, '👁️ ' + s.players[pend.actor].name + ' 已经记住了 3 张牌。', 'dim');
      addLog(s, '（窥视内容仅本人可见）', 'dim');
      return s;
    }

    if (pend.type === 'peek1') {
      const c = payload.cell;
      if (!s.grid[c] || s.grid[c].faceUp || s.grid[c].discarded) return input;
      s.pending = null;
      addLog(s, s.players[pend.actor].name + ' 用放大镜查看了一张暗置牌。', 'dim');
      addLog(s, '（查看内容仅本人可见）', 'dim');
      finishSafeFlip(s);
      return s;
    }

    if (pend.type === 'swap') {
      const cells = payload.cells || [];
      const ok = cells.length === 2 && cells[0] !== cells[1] && cells.every(function (c) {
        return s.grid[c] && !s.grid[c].faceUp && !s.grid[c].discarded;
      });
      if (!ok) return input;
      const a = cells[0], b = cells[1];
      const t = s.grid[a]; s.grid[a] = s.grid[b]; s.grid[b] = t;
      s.pending = null;
      s.phase = 'playing';
      addLog(s, '🔀 ' + s.players[pend.actor].name + ' 完成了移形换影。', 'dim');
      return s;
    }

    if (pend.type === 'gift') {
      const id = payload.itemId;
      if (pend.cards.indexOf(id) < 0) return input;
      const other = pend.cards[0] === id ? pend.cards[1] : pend.cards[0];
      s.players[pend.actor].items.push(id);
      if (other) s.itemDeck.push(other);
      s.pending = null;
      addLog(s, s.players[pend.actor].name + ' 从 2 张道具牌中留下了 1 张，另 1 张放回堆底。', 'dim');
      if (pend.after === 'turnEnd') {
        advanceTurn(s);
      } else {
        s.phase = 'playing';
      }
      return s;
    }

    if (pend.type === 'stealTarget') {
      const target = payload.target;
      if (!s.players[target] || !s.players[target].alive || target === pend.actor) return input;
      const got = transferPoints(s, target, pend.actor, pend.amount);
      s.pending = null;
      addLog(s, '🍭 ' + s.players[pend.actor].name + ' 从 ' + s.players[target].name + ' 那里拿走了 ' + got + ' 分。', 'peach');
      finishSafeFlip(s);
      return s;
    }

    if (pend.type === 'forceFlip') {
      if (payload.cell == null) return input;
      s.pending = null;
      s.forceEndTurn = true;
      s.acting = pend.target;
      if (!flipInternal(s, pend.target, payload.cell, true)) return input;
      return s;
    }

    return input;
  };

  /* ================= 序列化校验 ================= */

  G.restore = function (raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (raw.version !== G.VERSION) return null;
    if (!raw.players || raw.players.length < 2 || raw.players.length > 4) return null;
    if (!raw.grid || raw.grid.length !== 25) return null;
    const phases = { playing: 1, buy: 1, antidote: 1, over: 1 };
    if (!phases[raw.phase]) return null;
    if (raw.magicianCharges == null) raw.magicianCharges = 0;
    return raw;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = G;
  if (root) root.WP = G;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
