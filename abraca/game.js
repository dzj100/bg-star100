'use strict';
/* 《出包魔法师》Abraca…what? —— 纯规则引擎（联机版）
   不碰 DOM；随机经注入到 state.rng 的确定性 mulberry32（同 seed+同动作 ⇒ 同终局）。
   牌存 id 数组 0..35；rankOf(id) 得法术值 0..7。→ window.AB + module.exports。 */
(function (root) {
  const G = {};

  /* ================= 常量 ================= */

  G.DECK = 36;

  /* 法术值 v 的宝石共 v+1 颗；rankOf 把 id 映射到法术值 */
  G.RANK = [0, 1, 1, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6, 6, 6, 7, 7, 7, 7, 7, 7, 7, 7];
  G.COPIES = [1, 2, 3, 4, 5, 6, 7, 8];

  /* 秘密宝库（暗置，猫头鹰来源）按人数 */
  G.SECRET = { 2: 12, 3: 6, 4: 4, 5: 4 };

  G.DRAGON = 0; G.GHOST = 1; G.DREAM = 2; G.OWL = 3;
  G.LIGHTNING = 4; G.SNOW = 5; G.FIRE = 6; G.POTION = 7;
  G.MAX_HP = 6;
  G.WIN_SCORE = 8;

  /* 法术元数据（渲染 + 说明） */
  G.SPELLS = [
    { v: 0, name: '古代巨龙', short: '巨龙', icon: '🐲', color: '#e8552f',
      desc: '掷骰 1–3：真有此牌 → 其他所有人 −骰点；其实没有 → 自己 −骰点。' },
    { v: 1, name: '黑暗幽灵', short: '幽灵', icon: '👻', color: '#a06bd6',
      desc: '其他所有人 −1，自己 +1。' },
    { v: 2, name: '甜蜜的梦', short: '甜梦', icon: '💗', color: '#f08fb0',
      desc: '掷骰 1–3，自己 +骰点（上限 6）。' },
    { v: 3, name: '猫头鹰', short: '猫头鹰', icon: '🦉', color: '#38c1a0',
      desc: '从秘密宝库随机取 1 张（本轮存活每张 +1 分）。' },
    { v: 4, name: '闪电暴风雨', short: '雷暴', icon: '⚡', color: '#4a86ff',
      desc: '下家 −1；3 人以上时上家再 −1。' },
    { v: 5, name: '暴风雪', short: '暴风雪', icon: '🌨️', color: '#8fd3ff',
      desc: '下家 −1。' },
    { v: 6, name: '火球', short: '火球', icon: '🔥', color: '#ff7a1a',
      desc: '上家 −1。' },
    { v: 7, name: '魔法药水', short: '药水', icon: '🧪', color: '#54d36a',
      desc: '自己 +1（上限 6）。' }
  ];

  /* 版面几何（世界单位 360×640；座位中心落在桌面椭圆边缘上） */
  G.CENTER = { x: 180, y: 302 };
  G.RX = 158;
  G.RY = 178;

  /* ================= 基础工具 ================= */

  G.rankOf = function (id) { return G.RANK[id]; };
  G.copiesOf = function (v) { return G.COPIES[v]; };
  G.spell = function (v) { return G.SPELLS[v]; };

  function copy(e) { return JSON.parse(JSON.stringify(e)); }
  function fill(n, x) { const a = new Array(n); for (let i = 0; i < n; i++) a[i] = x; return a; }

  /* 确定性随机：内部状态推进写回 s.rng */
  function rand(s) {
    let a = (s.rng + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    s.rng = a;
    return r;
  }
  function randInt(s, n) { return Math.floor(rand(s) * n); }

  function shuffle(s, deck) {
    for (let i = deck.length - 1; i > 0; i--) {
      const j = randInt(s, i + 1);
      const t = deck[i]; deck[i] = deck[j]; deck[j] = t;
    }
    return deck;
  }

  G.seeded = function (seed) {
    let a = seed >>> 0;
    const f = function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.state = function () { return a; };
    f.set = function (v) { a = v >>> 0; };
    return f;
  };

  function freshLastOp(N) {
    return { playerId: -1, type: 'NONE', card: -1, dice: 0, success: 0, lastHps: fill(N, G.MAX_HP) };
  }

  /* ================= 发牌（仅卡池）：手牌 / 宝库 / 摸牌堆 / 弃牌堆 / 收集 ================= */

  function dealPools(s) {
    const N = s.N;
    const deck = [];
    for (let i = 0; i < G.DECK; i++) deck.push(i);
    shuffle(s, deck);

    s.playerCards = [];
    for (let i = 0; i < N; i++) s.playerCards.push(deck.slice(5 * i, 5 * i + 5));
    const off = 5 * N;
    const stash = G.SECRET[N] || 4;
    s.secretCards = deck.slice(off, off + stash);
    s.usedCards = [];
    s.leftCards = deck.slice(off + stash);
    s.playerSecrets = [];
    for (let i = 0; i < N; i++) s.playerSecrets.push([]);
  }

  /* ================= 开局 ================= */

  G.newGame = function (names, seed) {
    const N = Math.max(2, Math.min(5, (names || []).length));
    const nm = (names || []).slice(0, N);
    while (nm.length < N) nm.push('玩家' + (nm.length + 1));
    const sd = (seed === undefined || seed === null) ? ((Date.now() & 0xffffffff) >>> 0) : (seed >>> 0);
    const s = {
      v: 1, seed: sd, rng: sd, N: N, names: nm,
      round: 0, state: 'WAIT_USE', playerId: 0,
      hps: fill(N, G.MAX_HP),
      scores: fill(N, 0),
      addScores: fill(N, 0),
      lastOp: freshLastOp(N),
      finish: 0, winners: [],
      roundEnd: null,
      log: []
    };
    dealPools(s);
    logPush(s, { t: 'next', p: s.playerId });
    return s;
  };

  /* ================= 派生查询 ================= */

  G.isActor = function (s, pid) { return !!s && !s.finish && pid === s.playerId; };

  G.usedCount = function (s, v) {
    let c = 0;
    for (let i = 0; i < s.usedCards.length; i++) if (G.RANK[s.usedCards[i]] === v) c++;
    return c;
  };

  G.availableSpells = function (s) {
    const out = [];
    for (let v = 0; v <= 7; v++) if (G.usedCount(s, v) < G.COPIES[v]) out.push(v);
    return out;
  };

  /* 当前玩家还可声明哪些值（含连击递增 + 可用性） */
  G.legalDeclares = function (s, pid) {
    const out = [];
    for (let v = 0; v <= 7; v++) if (G.canDeclare(s, pid, v)) out.push(v);
    return out;
  };

  G.canDeclare = function (s, pid, v) {
    if (!G.isActor(s, pid)) return false;
    if (s.state !== 'WAIT_USE' && s.state !== 'WAIT_GOON') return false;
    if (!Number.isInteger(v) || v < 0 || v > 7) return false;
    if (G.usedCount(s, v) >= G.COPIES[v]) return false;
    const lo = s.lastOp;
    if (lo.playerId === pid && lo.type && lo.type !== 'NONE' && lo.card > v) return false;
    return true;
  };

  G.canRoll = function (s, pid) {
    return G.isActor(s, pid) && s.state === 'WAIT_DICE'
      && (s.lastOp.card === G.DRAGON || s.lastOp.card === G.DREAM);
  };
  G.canTake = function (s, pid) {
    return G.isActor(s, pid) && s.state === 'WAIT_SEE' && s.secretCards.length > 0;
  };
  G.canStop = function (s, pid) {
    return G.isActor(s, pid) && (s.state === 'WAIT_GOON' || s.state === 'WAIT_DRAW');
  };
  G.canNextRound = function (s) {
    return !s.finish && s.state === 'WAIT_SHUFFLE';
  };

  /* ================= 内部：伤害/治疗/结算 ================= */

  function damage(s, pid, n) {
    s.hps[pid] -= n;
    if (s.hps[pid] <= 0) { s.hps[pid] = 0; return true; }
    return false;
  }
  function heal(s, pid, n) {
    s.hps[pid] += n;
    if (s.hps[pid] > G.MAX_HP) s.hps[pid] = G.MAX_HP;
  }

  /* 操作记录：随 state 同步给所有端；只记公开信息，永不含秘密牌 id */
  function logPush(s, e) {
    if (!s.log) s.log = [];
    e.r = s.round + 1;
    s.log.push(e);
    if (s.log.length > 200) s.log.splice(0, s.log.length - 200);
    return e;
  }
  function logDelta(e, pre, s) {
    const dm = [], hl = [];
    for (let k = 0; k < s.N; k++) {
      const d = s.hps[k] - pre[k];
      if (d < 0) dm.push([k, -d]);
      else if (d > 0) hl.push([k, d]);
    }
    e.dm = dm; e.hl = hl;
    return e;
  }

  /* 本轮结算：并入秘密加成 → 累计分数 → 判胜负 */
  function finishRound(s, reason) {
    const N = s.N;
    s.state = 'WAIT_SHUFFLE';
    s.roundEnd = { reason: reason || 'end', bonus: fill(N, 0) };
    for (let k = 0; k < N; k++) {
      if (s.hps[k] > 0) {
        const b = s.playerSecrets[k].length;
        s.roundEnd.bonus[k] = b;
        if (b > 0) s.addScores[k] += b;
      } else {
        s.addScores[k] = 0;
      }
    }
    for (let k = 0; k < N; k++) s.scores[k] += s.addScores[k];

    let mx = -1;
    for (let k = 0; k < N; k++) if (s.scores[k] > mx) mx = s.scores[k];
    if (mx >= G.WIN_SCORE) {
      s.finish = 1;
      s.winners = [];
      for (let k = 0; k < N; k++) if (s.scores[k] === mx) s.winners.push(k);
    } else {
      s.finish = 0; s.winners = [];
    }

    logPush(s, {
      t: 'round', reason: reason || 'end',
      gains: s.addScores.slice(),
      bonus: (s.roundEnd.bonus || []).slice(),
      finish: s.finish, winners: s.winners.slice(), scores: s.scores.slice()
    });
  }

  function killAllOthers(s, self) {
    for (let k = 0; k < s.N; k++) if (k !== self) s.hps[k] = 0;
  }
  function attackRoundEnd(s, attacker) {
    s.addScores = fill(s.N, 1);
    s.addScores[attacker] = 3;
    finishRound(s, 'kill');
  }

  /* ================= 声明（施放） ================= */

  G.declare = function (s0, pid, v) {
    if (!G.canDeclare(s0, pid, v)) return s0;
    const s = copy(s0);
    const i = s.playerId;
    const pre = s0.hps.slice();
    const idx = s.playerCards[i].findIndex(function (id) { return G.RANK[id] === v; });

    if (v === G.DRAGON) return dragonDeclare(s, idx, pre);

    if (idx < 0) {
      /* 出包：自扣 1 血 */
      s.lastOp = { playerId: i, type: 'USE', card: v, dice: 0, success: 0, lastHps: pre };
      const entry = logPush(s, { t: 'use', p: i, c: v, ok: 0 });
      if (damage(s, i, 1)) {
        s.addScores = fill(s.N, 1);
        finishRound(s, 'self');
      } else {
        s.state = 'WAIT_DRAW';
      }
      logDelta(entry, pre, s);
      return s;
    }

    /* 成功：消耗牌 */
    s.usedCards.push(s.playerCards[i][idx]);
    s.playerCards[i].splice(idx, 1);
    s.lastOp = { playerId: i, type: 'USE', card: v, dice: 0, success: 1, lastHps: pre };
    const entry = logPush(s, { t: 'use', p: i, c: v, ok: 1 });
    if (s.playerCards[i].length === 0) entry.clear = 1;
    applyEffect(s, v);
    logDelta(entry, pre, s);
    return s;
  };

  function dragonDeclare(s, idx, pre) {
    const i = s.playerId, N = s.N;
    if (idx >= 0) {
      s.usedCards.push(s.playerCards[i][idx]);
      s.playerCards[i].splice(idx, 1);
      if (s.playerCards[i].length === 0) {
        const dice = randInt(s, 3) + 1;
        s.addScores[i] = 3;
        killAllOthers(s, i);
        s.lastOp = { playerId: i, type: 'USE', card: G.DRAGON, dice: dice, success: 1, lastHps: pre };
        const entry = logPush(s, { t: 'use', p: i, c: G.DRAGON, ok: 1, d: dice, clear: 1 });
        logDelta(entry, pre, s);
        finishRound(s, 'clear');
        return s;
      }
    }
    s.state = 'WAIT_DICE';
    s.lastOp = { playerId: i, type: 'USE', card: G.DRAGON, dice: 0, success: idx >= 0 ? 1 : 0, lastHps: pre };
    return s;
  }

  function applyEffect(s, v) {
    const N = s.N, i = s.playerId;

    /* 手牌清空 → 清手胜（猫头鹰特判：先补取一张秘密） */
    if (s.playerCards[i].length === 0) {
      if (v === G.OWL && s.secretCards.length) {
        s.playerSecrets[i].push(s.secretCards[0]);
        s.secretCards.splice(0, 1);
      }
      s.addScores[i] = 3;
      killAllOthers(s, i);
      finishRound(s, 'clear');
      return;
    }

    s.state = 'WAIT_GOON';
    switch (v) {
      case G.GHOST: {
        let killed = false;
        for (let u = 0; u < N; u++) if (u !== i && damage(s, u, 1)) killed = true;
        heal(s, i, 1);
        if (killed) attackRoundEnd(s, i);
        break;
      }
      case G.DREAM:
        s.state = 'WAIT_DICE';
        break;
      case G.OWL:
        s.state = 'WAIT_SEE';
        break;
      case G.LIGHTNING: {
        let killed = damage(s, (i + 1) % N, 1);
        if (N > 2 && damage(s, (i + N - 1) % N, 1)) killed = true;
        if (killed) attackRoundEnd(s, i);
        break;
      }
      case G.SNOW:
        if (damage(s, (i + 1) % N, 1)) attackRoundEnd(s, i);
        break;
      case G.FIRE:
        if (damage(s, (i + N - 1) % N, 1)) attackRoundEnd(s, i);
        break;
      case G.POTION:
        heal(s, i, 1);
        break;
    }
  }

  /* ================= 掷骰（巨龙 / 甜梦） ================= */

  G.rollDice = function (s0, pid) {
    if (!G.canRoll(s0, pid)) return s0;
    const s = copy(s0);
    const N = s.N, i = s.playerId;
    const pre = s0.hps.slice();
    const d = randInt(s, 3) + 1;
    const card = s.lastOp.card;
    s.lastOp.dice = d;
    s.lastOp.type = 'DICE';
    const entry = logPush(s, { t: 'use', p: i, c: card, ok: s.lastOp.success ? 1 : 0, d: d });
    if (card === G.DRAGON) {
      if (s.lastOp.success) {
        s.state = 'WAIT_GOON';
        let killed = false;
        for (let u = 0; u < N; u++) if (u !== i && damage(s, u, d)) killed = true;
        if (killed) attackRoundEnd(s, i);
      } else {
        if (damage(s, i, d)) {
          s.addScores = fill(N, 1);
          finishRound(s, 'self');
        } else {
          s.state = 'WAIT_DRAW';
        }
      }
    } else if (s.lastOp.card === G.DREAM) {
      heal(s, i, d);
      s.state = 'WAIT_GOON';
    }
    logDelta(entry, pre, s);
    return s;
  };

  /* ================= 猫头鹰：随机取秘密 ================= */

  G.takeSecret = function (s0, pid) {
    if (!G.canTake(s0, pid)) return s0;
    const s = copy(s0);
    const i = s.playerId;
    const r = randInt(s, s.secretCards.length);
    s.playerSecrets[i].push(s.secretCards[r]);
    s.secretCards.splice(r, 1);
    s.state = 'WAIT_GOON';
    logPush(s, { t: 'take', p: i, rest: s.secretCards.length });
    return s;
  };

  /* ================= 停止 / 补牌并轮转 ================= */

  G.stop = function (s0, pid) {
    if (!G.canStop(s0, pid)) return s0;
    const s = copy(s0);
    const N = s.N, i = s.playerId;
    const draw = Math.min(5 - s.playerCards[i].length, s.leftCards.length);
    for (let k = 0; k < draw; k++) {
      const r = randInt(s, s.leftCards.length);
      s.playerCards[i].push(s.leftCards[r]);
      s.leftCards.splice(r, 1);
    }
    s.lastOp = { playerId: i, type: 'STOP', card: -1, dice: 0, success: 1, lastHps: s.hps.slice() };
    s.playerId = (i + 1) % N;
    s.state = 'WAIT_USE';
    logPush(s, { t: 'stop', p: i, drew: draw });
    return s;
  };

  /* ================= 下一轮 ================= */

  G.nextRound = function (s0) {
    if (!G.canNextRound(s0)) return s0;
    const s = copy(s0);
    const N = s.N;
    s.round += 1;
    s.state = 'WAIT_USE';
    s.playerId = (s.playerId + 1) % N;   /* 终结者的下家先手 */
    dealPools(s);                        /* 重洗重发 */
    s.hps = fill(N, G.MAX_HP);
    s.addScores = fill(N, 0);
    s.lastOp = freshLastOp(N);
    s.roundEnd = null;
    s.finish = 0; s.winners = [];
    logPush(s, { t: 'next', p: s.playerId });
    return s;
  };

  /* ================= 不变量 ================= */

  G.validate = function (s) {
    const errs = [];
    const cnt = new Array(G.DECK).fill(0);
    function take(ids, what) {
      for (let k = 0; k < ids.length; k++) {
        const id = ids[k];
        if (!(id >= 0 && id < G.DECK && id === (id | 0))) { errs.push(what + ' 非法 id=' + id); continue; }
        cnt[id]++;
      }
    }
    for (let i = 0; i < s.N; i++) {
      take(s.playerCards[i], '手牌' + i);
      take(s.playerSecrets[i], '秘密' + i);
      if (!(s.hps[i] >= 0 && s.hps[i] <= G.MAX_HP)) errs.push('HP 越界 ' + i);
    }
    take(s.secretCards, '宝库');
    take(s.leftCards, '摸牌堆');
    take(s.usedCards, '弃牌堆');
    let total = 0, dup = 0;
    for (let id = 0; id < G.DECK; id++) { total += cnt[id]; if (cnt[id] > 1) dup++; }
    if (dup) errs.push('有 ' + dup + ' 张重复');
    if (total !== G.DECK) errs.push('牌数合计 ' + total + '，应为 36');
    return { ok: errs.length === 0, errs: errs };
  };

  /* ================= 版面几何 ================= */

  G.seatPos = function (i, N) {
    const phi = Math.PI / 2 + i * 2 * Math.PI / N;
    return {
      x: Math.round((G.CENTER.x + G.RX * Math.cos(phi)) * 100) / 100,
      y: Math.round((G.CENTER.y + G.RY * Math.sin(phi)) * 100) / 100,
      phi: phi, deg: phi * 180 / Math.PI
    };
  };

  G.chunked = function (arr, size) {
    const out = [];
    for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
    return out;
  };
  G.clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };

  if (typeof module !== 'undefined' && module.exports) module.exports = G;
  if (root) root.AB = G;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
