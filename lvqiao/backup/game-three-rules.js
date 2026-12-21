/* 驴桥 · 纯游戏规则引擎（window.LQG）
 * 三套规则：classic 经典版 / first 首版（思考泡）/ modern 新版（叙事+回忆）
 * 无 DOM、无存储、无网络；所有状态变更由房主 hostTick 推进，成员只写 acts[seat]。
 */
(function (root) {
  'use strict';

  var SEAT_COLORS = ['#E15B4B', '#5C9FBA', '#74A45E', '#E1A334', '#9372AC', '#DE8750', '#4E9B90', '#A07C58',
    '#C75F7E', '#6084C4', '#8AA353', '#B17A45'];

  var LIMITS = { NAME: 12, STORY: 240, GUESS: 40, SEATS_MIN: 3, SEATS_MAX: 12, HAND: 6 };
  var TURN_OPTIONS = [0, 15, 30, 60];
  var DEFAULT_SETTINGS = { ruleset: 'classic', turnSeconds: 0, guessPool: true };

  var RULESETS = {
    classic: {
      id: 'classic',
      name: '经典版',
      short: '经典',
      desc: '6 回合 · 红蓝绿黄四格 · 扣牌与阻挡牌',
      rounds: 6,
      fieldDefs: [
        { key: 'red', name: '红格', label: '红格', color: '#E15B4B', round: 1 },
        { key: 'blue', name: '蓝格', label: '蓝格', color: '#5C9FBA', round: 2 },
        { key: 'green', name: '绿格', label: '绿格', color: '#74A45E', round: 3 },
        { key: 'yellow', name: '黄格', label: '黄格', color: '#E1A334', round: 4 }
      ],
      storySizes: [3, 3, 4, 5, 0, 0],
      resolveFields: [null, null, 0, 1, 2, 3],
      penalties: [1, 2, 3, 4],
      bubble: false,
      modern: false
    },
    first: {
      id: 'first',
      name: '首版',
      short: '首版',
      desc: '7 回合 · 五色格 · 思考泡换牌',
      rounds: 7,
      fieldDefs: [
        { key: 'red', name: '红格', label: '红格', color: '#E15B4B', round: 1 },
        { key: 'blue', name: '蓝格', label: '蓝格', color: '#5C9FBA', round: 2 },
        { key: 'green', name: '绿格', label: '绿格', color: '#74A45E', round: 3 },
        { key: 'yellow', name: '黄格', label: '黄格', color: '#E1A334', round: 4 },
        { key: 'purple', name: '紫格', label: '紫格', color: '#9372AC', round: 5 }
      ],
      storySizes: [3, 3, 4, 4, 5, 0, 0],
      resolveFields: [null, null, 0, 1, 2, 3, 4],
      penalties: [1, 2, 3, 4, 5],
      bubble: true,
      modern: false
    },
    modern: {
      id: 'modern',
      name: '新版',
      short: '新版',
      desc: '叙事 + 回忆两阶段 · 每人 6 张手牌 · 不扣分',
      rounds: 0,
      fieldDefs: [],
      storySizes: [],
      resolveFields: [],
      penalties: [],
      bubble: false,
      modern: true
    }
  };
  var RULESET_ORDER = ['classic', 'first', 'modern'];

  var HOST_FIELDS = ['schema', 'ruleset', 'rulesetName', 'settings', 'seatNames', 'departed',
    'gameNo', 'phase', 'result', 'round', 'rounds', 'phaseName', 'fieldDefs', 'penalties',
    'storySizes', 'resolveFields', 'board', 'stories', 'storiesModern', 'hands', 'bag', 'seen',
    'bubbleCard', 'piles', 'recall', 'narr', 'pending', 'deadline', 'hostNow', 'seq', 'journal',
    'winners', 'rankings', 'scores', 'stops', 'order', 'roundPos', 'roundStarter', 'stage',
    'recollectIdx'];

  /* ---------- 基础工具 ---------- */

  function nowMs(v) {
    var n = Number(v);
    return isFinite(n) ? n : Date.now();
  }
  function str(v) { return v == null ? '' : String(v); }
  function seatNum(v) {
    var n = Number(v);
    return isFinite(n) ? Math.floor(n) : -1;
  }
  function codeLen(s) { return Array.from(str(s)).length; }
  function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  function getCards() {
    if (root && root.LQ_CARDS) return root.LQ_CARDS;
    if (typeof globalThis !== 'undefined' && globalThis.LQ_CARDS) return globalThis.LQ_CARDS;
    return [];
  }

  var _byId = null;
  var _byZh = null;
  function buildMaps() {
    if (_byId && _byZh) return;
    _byId = Object.create(null);
    _byZh = Object.create(null);
    var list = getCards();
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (!c || !c.id) continue;
      _byId[c.id] = c;
      if (c.zh) _byZh[str(c.zh).trim()] = c.id;
    }
  }
  function resetCardMaps() { _byId = null; _byZh = null; }
  function allCards() { return getCards().slice(); }
  function allCardIds() {
    var out = [];
    var list = getCards();
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id) out.push(list[i].id);
    return out;
  }
  function cardById(id) {
    buildMaps();
    return _byId[str(id)] || null;
  }
  function cardZh(id) {
    var c = cardById(id);
    return c ? c.zh : '';
  }
  function findCardIdByWord(word) {
    buildMaps();
    return _byZh[str(word).trim()] || null;
  }
  function resolveCardId(raw) {
    var s = str(raw).trim();
    if (!s) return null;
    if (cardById(s)) return s;
    return findCardIdByWord(s);
  }

  function shuffle(arr, rng) {
    var a = arr.slice();
    var r = typeof rng === 'function' ? rng : Math.random;
    for (var i = a.length - 1; i > 0; i--) {
      var x = r();
      if (!(x >= 0)) x = 0;
      if (x >= 1) x = 0.999999999;
      var j = Math.floor(x * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function cloneVal(v) {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) {
      var arr = [];
      for (var i = 0; i < v.length; i++) arr.push(cloneVal(v[i]));
      return arr;
    }
    var o = {};
    Object.keys(v).forEach(function (k) { o[k] = cloneVal(v[k]); });
    return o;
  }

  /* ---------- 校验 / 设置 ---------- */

  var RE_SPACE = /\s+/g;
  function validateName(raw) {
    var s = str(raw).trim().replace(RE_SPACE, ' ');
    if (!s) return { ok: false, error: 'EMPTY' };
    if (codeLen(s) > LIMITS.NAME) return { ok: false, error: 'TOO_LONG' };
    return { ok: true, name: s };
  }

  function validateStory(raw) {
    var s = str(raw).trim();
    if (!s) return { ok: false, error: 'EMPTY' };
    if (codeLen(s) > LIMITS.STORY) return { ok: false, error: 'TOO_LONG' };
    return { ok: true, text: s };
  }

  function validateGuess(raw) {
    var s = str(raw).trim();
    if (!s) return { ok: false, error: 'EMPTY' };
    if (codeLen(s) > LIMITS.GUESS) return { ok: false, error: 'TOO_LONG' };
    return { ok: true, text: s };
  }

  function normalizeSettings(patch) {
    patch = patch && typeof patch === 'object' ? patch : {};
    var rid = str(patch.ruleset);
    if (!RULESETS[rid]) rid = DEFAULT_SETTINGS.ruleset;
    var ts = Number(patch.turnSeconds);
    if (TURN_OPTIONS.indexOf(ts) < 0) ts = DEFAULT_SETTINGS.turnSeconds;
    var gp = patch.guessPool;
    var guessPool = gp === undefined || gp === null ? DEFAULT_SETTINGS.guessPool
      : !!(gp === true || gp === 1 || gp === '1' || gp === 'true');
    return { ruleset: rid, turnSeconds: ts, guessPool: guessPool };
  }

  function rulesetMeta(id) {
    return RULESETS[str(id)] || RULESETS.classic;
  }

  /* ---------- 座位工具 ---------- */

  function seatCount(S) {
    return S && Array.isArray(S.seatNames) ? S.seatNames.length : 0;
  }
  function ensureDeparted(S) {
    if (!S) return [];
    if (!Array.isArray(S.departed)) S.departed = [];
    var n = seatCount(S);
    var seen = Object.create(null);
    var out = [];
    for (var i = 0; i < S.departed.length; i++) {
      var x = seatNum(S.departed[i]);
      if (x >= 0 && x < n && !seen[x]) { seen[x] = true; out.push(x); }
    }
    out.sort(function (a, b) { return a - b; });
    S.departed = out;
    return out;
  }
  function isDeparted(S, seat) {
    if (!S) return false;
    var s = seatNum(seat);
    return Array.isArray(S.departed) && S.departed.indexOf(s) >= 0;
  }
  function isActive(S, seat) {
    if (!S) return false;
    var s = seatNum(seat);
    return s >= 0 && s < seatCount(S) && !isDeparted(S, s);
  }
  function activeSeats(S) {
    var out = [];
    var n = seatCount(S);
    for (var i = 0; i < n; i++) if (isActive(S, i)) out.push(i);
    return out;
  }
  function nameOf(S, seat) {
    var n = str(S && S.seatNames && S.seatNames[seat]).trim();
    return n || ('座位 ' + (Number(seat) + 1));
  }
  function activeClockwiseFrom(S, start, includeStart) {
    var n = seatCount(S);
    var out = [];
    if (!n) return out;
    var s0 = Number(start);
    if (!isFinite(s0)) s0 = 0;
    s0 = ((Math.floor(s0) % n) + n) % n;
    for (var d = includeStart ? 0 : 1; d < n + (includeStart ? 1 : 0); d++) {
      var idx = (s0 + d) % n;
      if (isActive(S, idx)) out.push(idx);
    }
    return out;
  }

  /* ---------- 牌堆 / 抽牌 ---------- */

  function takeCards(S, count, reserved, rng) {
    var R = reserved || new Set();
    var picked = [];
    var chosen = new Set();
    var bag = Array.isArray(S.bag) ? S.bag.filter(function (id) {
      return cardById(id) && !R.has(id);
    }) : [];
    while (picked.length < count && bag.length) {
      var id = bag.shift();
      if (chosen.has(id)) continue;
      picked.push(id);
      chosen.add(id);
    }
    if (picked.length < count) {
      var avail = [];
      var all = allCardIds();
      for (var i = 0; i < all.length; i++) {
        var cid = all[i];
        if (R.has(cid) || chosen.has(cid)) continue;
        avail.push(cid);
      }
      avail = shuffle(avail, rng);
      while (picked.length < count && avail.length) {
        var id2 = avail.shift();
        if (chosen.has(id2)) continue;
        picked.push(id2);
        chosen.add(id2);
      }
      bag = avail;
    }
    S.bag = bag;
    return picked;
  }

  function reservedClassic(S) {
    var R = new Set();
    if (S.bubbleCard) R.add(S.bubbleCard);
    var board = S.board || {};
    Object.keys(board).forEach(function (k) {
      var row = board[k] || [];
      for (var i = 0; i < row.length; i++) {
        var st = row[i];
        if (st && !st.resolved && Array.isArray(st.cards)) {
          for (var j = 0; j < st.cards.length; j++) R.add(st.cards[j]);
        }
      }
    });
    if (S.recall && Array.isArray(S.recall.cards)) {
      for (var x = 0; x < S.recall.cards.length; x++) R.add(S.recall.cards[x]);
    }
    return R;
  }

  function drawClassicStory(S, count, rng) {
    return takeCards(S, count, reservedClassic(S), rng);
  }

  function reservedModern(S) {
    var R = new Set();
    var hands = S.hands || {};
    Object.keys(hands).forEach(function (k) {
      var arr = hands[k] || [];
      for (var i = 0; i < arr.length; i++) R.add(arr[i]);
    });
    if (S.narr && Array.isArray(S.narr.cards)) {
      for (var j = 0; j < S.narr.cards.length; j++) R.add(S.narr.cards[j]);
    }
    return R;
  }

  function refillModernHands(S, rng) {
    if (!S.hands || typeof S.hands !== 'object') S.hands = {};
    var seats = activeSeats(S);
    for (var i = 0; i < seats.length; i++) {
      var s = seats[i];
      if (!Array.isArray(S.hands[s])) S.hands[s] = [];
      var guard = 0;
      while (S.hands[s].length < LIMITS.HAND && guard < 200) {
        guard++;
        var drawn = takeCards(S, 1, reservedModern(S), rng);
        if (!drawn.length) break;
        S.hands[s].push(drawn[0]);
      }
    }
  }

  function addSeen(S, ids) {
    if (!S || !ids) return;
    if (!Array.isArray(S.seen)) S.seen = [];
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      if (id && S.seen.indexOf(id) < 0) S.seen.push(id);
    }
  }

  function pushJournal(S, entry) {
    if (!S) return;
    if (!Array.isArray(S.journal)) S.journal = [];
    S.journal.push(entry);
    if (S.journal.length > 120) S.journal = S.journal.slice(-120);
  }

  function setPhaseName(S) {
    if (!S) return;
    if (S.phase === 'finished') { S.phaseName = 'done'; return; }
    if (S.ruleset === 'modern') {
      S.phaseName = S.recall ? 'recollect' : 'narrate';
    } else if (S.recall) {
      S.phaseName = 'recall';
    } else if (S.pending && S.pending.kind === 'tellStory') {
      S.phaseName = 'story';
    } else {
      S.phaseName = 'recall';
    }
  }

  function setPending(S, fields, t) {
    S.seq = (Number(S.seq) || 0) + 1;
    var p = { nonce: S.seq };
    if (fields && typeof fields === 'object') {
      Object.keys(fields).forEach(function (k) { p[k] = fields[k]; });
    }
    S.pending = p;
    var sec = S.settings ? Number(S.settings.turnSeconds) : 0;
    S.deadline = sec > 0 ? t + sec * 1000 : null;
    S.hostNow = t;
    S.acts = {};
    setPhaseName(S);
  }

  function clearPending(S, t) {
    S.pending = null;
    S.deadline = null;
    if (t != null) S.hostNow = t;
    setPhaseName(S);
  }

  function pruneActs(S) {
    if (!S || !S.acts || typeof S.acts !== 'object') return;
    var nonce = S.pending ? S.pending.nonce : null;
    Object.keys(S.acts).forEach(function (k) {
      var a = S.acts[k];
      if (!a || nonce == null || Number(a.nonce) !== Number(nonce)) delete S.acts[k];
    });
  }

  /* ---------- 计分 ---------- */

  function pileScore(S, seat) {
    var pile = (S.piles && S.piles[seat]) || [];
    return pile.length;
  }
  function pileStops(S, seat) {
    var pile = (S.piles && S.piles[seat]) || [];
    var c = 0;
    for (var i = 0; i < pile.length; i++) if (pile[i] && pile[i].type === 'stop') c++;
    return c;
  }
  function applyPenalty(S, seat, count, t, recall) {
    var need = Number(count) || 0;
    var removed = [];
    var won = recall && recall.tempWon && recall.tempWon[seat];
    if (Array.isArray(won)) {
      while (need > 0 && won.length) {
        removed.push({ from: 'won', cardId: won.pop() });
        need--;
      }
    }
    if (!Array.isArray(S.piles[seat])) S.piles[seat] = [];
    var pile = S.piles[seat];
    while (need > 0 && pile.length) {
      var item = pile.pop();
      need--;
      removed.push({ from: 'pile', type: item && item.type, cardId: item && item.cardId });
      if (item && item.type === 'stop') break;
    }
    return removed;
  }
  function computeRanking(S) {
    var n = seatCount(S);
    var rows = [];
    for (var i = 0; i < n; i++) {
      rows.push({
        seat: i,
        name: nameOf(S, i),
        score: pileScore(S, i),
        stops: pileStops(S, i),
        departed: isDeparted(S, i)
      });
    }
    var ranked = rows.slice().sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      if (b.stops !== a.stops) return b.stops - a.stops;
      return a.seat - b.seat;
    });
    var eligible = rows.filter(function (r) { return !r.departed; });
    if (!eligible.length) eligible = rows;
    var maxScore = -1;
    for (var j = 0; j < eligible.length; j++) if (eligible[j].score > maxScore) maxScore = eligible[j].score;
    var top = eligible.filter(function (r) { return r.score === maxScore; });
    var winners = [];
    if (S.ruleset === 'modern') {
      winners = top.map(function (r) { return r.seat; });
    } else {
      var maxStops = -1;
      for (var k = 0; k < top.length; k++) if (top[k].stops > maxStops) maxStops = top[k].stops;
      winners = top.filter(function (r) { return r.stops === maxStops; }).map(function (r) { return r.seat; });
    }
    return { rows: rows, rankings: ranked, winners: winners };
  }

  /* ---------- 经典 / 首版 ---------- */

  function beginClassicRound(S, r, t, rng) {
    S.round = r;
    S.recall = null;
    S.pending = null;
    S.deadline = null;
    S.acts = {};
    S.stage = S.storySizes && S.storySizes[r - 1] > 0 ? 'tell' : 'recall';
    S.roundPos = 0;
    var active = activeSeats(S);
    if (!active.length) return finishGame(S, t, 'giveup');
    var startIdx = (r - 1) % active.length;
    S.roundStarter = active[startIdx];
    S.order = [];
    for (var i = 0; i < active.length; i++) S.order.push(active[(startIdx + i) % active.length]);
    setPhaseName(S);
    return classicNextPending(S, t, rng);
  }

  function nextClassicRound(S, t, rng) {
    if (S.round >= S.rounds) return finishGame(S, t, 'done');
    return beginClassicRound(S, S.round + 1, t, rng);
  }

  function classicNextPending(S, t, rng) {
    for (var guard = 0; guard < 10000; guard++) {
      if (!S.order || S.roundPos >= S.order.length) return nextClassicRound(S, t, rng);
      var cur = S.order[S.roundPos];
      if (!isActive(S, cur)) {
        S.roundPos++;
        S.stage = S.storySizes[S.round - 1] > 0 ? 'tell' : 'recall';
        continue;
      }
      if (S.stage === 'tell') {
        if (S.storySizes[S.round - 1] > 0) {
          var fieldIdx = S.round - 1;
          var fieldDef = S.fieldDefs[fieldIdx];
          var cards = drawClassicStory(S, S.storySizes[fieldIdx], rng);
          S.phaseName = 'story';
          setPending(S, {
            seat: cur, kind: 'tellStory', round: S.round,
            field: fieldIdx, fieldKey: fieldDef.key, fieldLabel: fieldDef.name,
            fieldColor: fieldDef.color, cards: cards
          }, t);
          return true;
        }
        S.stage = 'recall';
      }
      var rf = S.resolveFields[S.round - 1];
      if (rf != null) {
        var st = S.board[cur] && S.board[cur][rf];
        if (st && !st.resolved) return startClassicRecall(S, cur, rf, t, rng);
      }
      S.stage = S.storySizes[S.round - 1] > 0 ? 'tell' : 'recall';
      S.roundPos++;
    }
    return false;
  }

  function classicAfterSeat(S, t, rng) {
    var hadStory = S.storySizes[S.round - 1] > 0;
    S.recall = null;
    S.pending = null;
    S.deadline = null;
    S.stage = hadStory ? 'tell' : 'recall';
    S.roundPos++;
    setPhaseName(S);
    return classicNextPending(S, t, rng);
  }

  function afterClassicTell(S, t, rng, text, skipped) {
    var p = S.pending;
    if (!p) return false;
    var seat = p.seat;
    var field = p.field;
    S.pending = null;
    S.deadline = null;
    if (!skipped) {
      var story = {
        round: S.round, seat: seat, field: field,
        fieldKey: p.fieldKey, fieldLabel: p.fieldLabel,
        cards: p.cards.slice(), text: text, resolved: false, toldAt: t
      };
      if (!Array.isArray(S.board[seat])) S.board[seat] = [];
      S.board[seat][field] = story;
      S.stories.push(story);
      addSeen(S, p.cards);
      pushJournal(S, {
        t: t, round: S.round, kind: 'story', seat: seat, field: field,
        fieldLabel: p.fieldLabel, text: text, cards: p.cards.slice()
      });
    } else {
      pushJournal(S, {
        t: t, round: S.round, kind: 'skipStory', seat: seat, field: field, fieldLabel: p.fieldLabel
      });
    }
    var rf = S.resolveFields[S.round - 1];
    if (rf != null && isActive(S, seat)) {
      var old = S.board[seat] && S.board[seat][rf];
      if (old && !old.resolved) return startClassicRecall(S, seat, rf, t, rng);
    }
    return classicAfterSeat(S, t, rng);
  }

  function startClassicRecall(S, storySeat, fieldIdx, t, rng) {
    var story = S.board[storySeat][fieldIdx];
    var cards = shuffle(story.cards.slice(), rng);
    var fieldDef = S.fieldDefs[fieldIdx];
    var others = activeClockwiseFrom(S, storySeat, false);
    var holders = {};
    var dealt = {};
    for (var i = 0; i < cards.length; i++) {
      var seat = i < others.length ? others[i] : storySeat;
      holders[cards[i]] = seat;
      dealt[seat] = (dealt[seat] || 0) + 1;
    }
    var benchEnabled = true;
    for (var j = 0; j < others.length; j++) if (!dealt[others[j]]) benchEnabled = false;
    var recall = {
      mode: S.ruleset === 'first' ? 'first' : 'classic',
      round: S.round, storyRound: story.round, storySeat: storySeat, starter: storySeat,
      field: fieldIdx, fieldKey: fieldDef.key, fieldLabel: fieldDef.name, fieldColor: fieldDef.color,
      text: story.text, lines: null,
      cards: cards, holders: holders, dealt: dealt, named: [], out: [],
      failed: {}, tempWon: {}, order: others, turnIdx: -1, turnSeat: null,
      benchEnabled: benchEnabled, noFail: true, failStreak: 0,
      bubble: false, bubbleCard: null, startedAt: t
    };
    S.recall = recall;
    S.phaseName = 'recall';
    addSeen(S, cards);
    pushJournal(S, {
      t: t, round: S.round, kind: 'recallStart', storySeat: storySeat, field: fieldIdx,
      fieldLabel: fieldDef.name, text: story.text, cards: cards.slice(), count: cards.length
    });
    return classicAdvanceRecall(S, t, -1, rng);
  }

  function unnamedCards(recall) {
    var out = [];
    var cards = (recall && recall.cards) || [];
    var named = (recall && recall.named) || [];
    var outArr = (recall && recall.out) || [];
    for (var i = 0; i < cards.length; i++) {
      var id = cards[i];
      if (named.indexOf(id) < 0 && outArr.indexOf(id) < 0) out.push(id);
    }
    return out;
  }

  function classicEligible(S, recall, seat) {
    if (!isActive(S, seat)) return false;
    if (recall.failed && recall.failed[seat]) return false;
    if (recall.benchEnabled) return true;
    return !!(recall.dealt && recall.dealt[seat]);
  }

  function classicAdvanceRecall(S, t, fromIdx, rng) {
    var recall = S.recall;
    if (!recall) return false;
    var unnamed = unnamedCards(recall);
    if (!unnamed.length) return endClassicRecall(S, t, rng);
    var order = recall.order || [];
    if (!order.length) return endClassicRecall(S, t, rng);
    var eligible = [];
    for (var i = 0; i < order.length; i++) {
      if (classicEligible(S, recall, order[i])) eligible.push(order[i]);
    }
    if (!eligible.length) return endClassicRecall(S, t, rng);
    var start = fromIdx < 0 ? 0 : (fromIdx + 1) % order.length;
    var current = -1;
    var currentIdx = -1;
    for (var d = 0; d < order.length; d++) {
      var idx = (start + d) % order.length;
      var seat = order[idx];
      if (classicEligible(S, recall, seat)) { current = seat; currentIdx = idx; break; }
    }
    if (current < 0) return endClassicRecall(S, t, rng);

    var bubble = recall.mode === 'first' && unnamed.length === 1 &&
      recall.holders[unnamed[0]] === current && !!S.bubbleCard;
    if (!bubble && eligible.length === 1 && eligible[0] === current) {
      var allMine = unnamed.every(function (id) { return recall.holders[id] === current; });
      if (allMine) {
        pushJournal(S, { t: t, round: S.round, kind: 'recallStuck', seat: current });
        return endClassicRecall(S, t, rng);
      }
    }
    recall.turnIdx = currentIdx;
    recall.turnSeat = current;
    recall.bubble = !!bubble;
    recall.bubbleCard = bubble ? S.bubbleCard : null;
    S.phaseName = 'recall';
    setPending(S, {
      seat: current, kind: 'guess', bubble: !!bubble,
      bubbleCard: bubble ? S.bubbleCard : null
    }, t);
    return true;
  }

  function classicFail(S, actor, idx, bubble, t, rng) {
    var recall = S.recall;
    if (!recall) return false;
    recall.failed[actor] = true;
    recall.noFail = false;
    var penIdx = recall.field != null ? Number(recall.field) : (S.round - 1);
    var penalty = Number(S.penalties[penIdx]) || 1;
    var removed = applyPenalty(S, actor, penalty, t, recall);
    if (recall.mode === 'first' && bubble) {
      var unnamed = unnamedCards(recall);
      var own = unnamed.length ? unnamed[0] : null;
      var oldBubble = S.bubbleCard;
      if (own) {
        recall.out.push(own);
        delete recall.holders[own];
      }
      S.bubbleCard = own || null;
      pushJournal(S, {
        t: t, round: S.round, kind: 'bubbleFail', seat: actor,
        bubbleCard: oldBubble ? cardZh(oldBubble) : '',
        swapCard: own ? cardZh(own) : '', penalty: penalty, removed: removed
      });
    } else {
      pushJournal(S, {
        t: t, round: S.round, kind: 'penalty', seat: actor,
        penalty: penalty, removed: removed
      });
    }
    recall.benchEnabled = true;
    recall.bubble = false;
    recall.bubbleCard = null;
    return classicAdvanceRecall(S, t, idx, rng);
  }

  function classicHandleGuess(S, actor, act, t, rng, timedOut) {
    var recall = S.recall;
    if (!recall) return false;
    var idx = Number(recall.turnIdx);
    if (!(idx >= 0 && idx < recall.order.length)) idx = recall.order.indexOf(actor);
    var bubble = !!S.pending.bubble || !!recall.bubble;

    if (act && act.type === 'guess') {
      var cardId = resolveCardId(act.cardId || act.word);
      var unnamed = unnamedCards(recall);
      var correct;
      if (bubble) {
        correct = !!cardId && cardId === S.bubbleCard;
      } else {
        correct = !!cardId && unnamed.indexOf(cardId) >= 0 && recall.holders[cardId] !== actor;
      }
      if (correct) {
        if (bubble) {
          var own = unnamed[0];
          var wonId = S.bubbleCard;
          if (!Array.isArray(recall.tempWon[actor])) recall.tempWon[actor] = [];
          recall.tempWon[actor].push(wonId);
          if (own) {
            recall.out.push(own);
            delete recall.holders[own];
          }
          S.bubbleCard = own || null;
          addSeen(S, [wonId]);
          recall.bubble = false;
          recall.bubbleCard = null;
          pushJournal(S, {
            t: t, round: S.round, kind: 'bubbleWin', seat: actor,
            card: cardZh(wonId), cardId: wonId, swapCard: own ? cardZh(own) : '', swapId: own || null
          });
          S.pending = null;
          S.deadline = null;
          return classicAdvanceRecall(S, t, idx, rng);
        }
        recall.named.push(cardId);
        if (!Array.isArray(recall.tempWon[actor])) recall.tempWon[actor] = [];
        recall.tempWon[actor].push(cardId);
        pushJournal(S, {
          t: t, round: S.round, kind: 'guessOk', seat: actor,
          cardId: cardId, card: cardZh(cardId), holder: recall.holders[cardId]
        });
        S.pending = null;
        S.deadline = null;
        return classicAdvanceRecall(S, t, idx, rng);
      }
      if (bubble) {
        pushJournal(S, {
          t: t, round: S.round, kind: 'guessWrong', seat: actor,
          word: str(act.word || (cardId ? cardZh(cardId) : '')), bubble: true
        });
        return classicFail(S, actor, idx, true, t, rng);
      }
      pushJournal(S, {
        t: t, round: S.round, kind: 'guessWrong', seat: actor,
        word: str(act.word || (cardId ? cardZh(cardId) : ''))
      });
      return classicFail(S, actor, idx, false, t, rng);
    }

    pushJournal(S, {
      t: t, round: S.round, kind: timedOut ? 'timeout' : 'pass', seat: actor, bubble: bubble
    });
    return classicFail(S, actor, idx, bubble, t, rng);
  }

  function endClassicRecall(S, t, rng) {
    var recall = S.recall;
    if (!recall) return false;
    var story = S.board[recall.storySeat] && S.board[recall.storySeat][recall.field];
    var stopGiven = false;
    if (recall.noFail && story) {
      if (!Array.isArray(S.piles[recall.storySeat])) S.piles[recall.storySeat] = [];
      S.piles[recall.storySeat].push({ type: 'stop' });
      stopGiven = true;
    }
    var tempWon = recall.tempWon || {};
    Object.keys(tempWon).forEach(function (k) {
      var s = seatNum(k);
      if (s < 0) return;
      if (!Array.isArray(S.piles[s])) S.piles[s] = [];
      var arr = tempWon[k] || [];
      for (var i = 0; i < arr.length; i++) S.piles[s].push({ type: 'card', cardId: arr[i] });
    });
    if (story) {
      story.resolved = true;
      story.noFail = !!recall.noFail;
      story.stop = stopGiven;
      story.result = {
        named: recall.named.slice(),
        failed: Object.keys(recall.failed || {}).map(function (x) { return seatNum(x); }),
        stop: stopGiven
      };
    }
    pushJournal(S, {
      t: t, round: S.round, kind: 'recallEnd', storySeat: recall.storySeat,
      field: recall.field, fieldLabel: recall.fieldLabel, stop: stopGiven,
      named: recall.named.slice(),
      failed: Object.keys(recall.failed || {}).map(function (x) { return seatNum(x); })
    });
    S.recall = null;
    S.pending = null;
    S.deadline = null;
    return classicAfterSeat(S, t, rng);
  }

  /* ---------- 新版：叙事 / 回忆 ---------- */

  function startModernStory(S, k, t, rng) {
    var active = activeSeats(S);
    var n = active.length;
    if (n < 2) return finishGame(S, t, 'giveup');
    var perPlayer = n <= 3 ? 3 : (n <= 5 ? 2 : 1);
    var startIdx = (k - 1) % n;
    var starter = active[startIdx];
    var order = [];
    for (var r = 0; r < perPlayer; r++) {
      for (var i = 0; i < n; i++) order.push(active[(startIdx + i) % n]);
    }
    S.round = k;
    S.rounds = Number(S.rounds) || n;
    S.phaseName = 'narrate';
    S.recall = null;
    S.pending = null;
    S.deadline = null;
    S.narr = {
      kind: 'narrate', round: k, starter: starter, perPlayer: perPlayer,
      order: order, pos: 0, cards: [], lines: [], startedAt: t
    };
    pushJournal(S, { t: t, round: k, kind: 'storyStartModern', starter: starter });
    return modernNarrNextPending(S, t, rng);
  }

  function modernNarrNextPending(S, t, rng) {
    var narr = S.narr;
    if (!narr) return false;
    for (var guard = 0; guard < 2000; guard++) {
      if (narr.pos >= narr.order.length) return completeModernStory(S, t, rng);
      var seat = narr.order[narr.pos];
      if (!isActive(S, seat) || !S.hands || !Array.isArray(S.hands[seat]) || !S.hands[seat].length) {
        narr.pos++;
        continue;
      }
      S.phaseName = 'narrate';
      setPending(S, {
        seat: seat, kind: 'playCard', round: narr.round,
        step: narr.pos + 1, total: narr.order.length
      }, t);
      return true;
    }
    return completeModernStory(S, t, rng);
  }

  function resolveModernPlay(S, actor, cardId, text, t, rng) {
    var narr = S.narr;
    if (!narr) return false;
    var hand = S.hands && S.hands[actor];
    if (!Array.isArray(hand)) return false;
    if (narr.cards.indexOf(cardId) >= 0) return false;
    var idx = hand.indexOf(cardId);
    if (idx < 0) return false;
    hand.splice(idx, 1);
    narr.cards.push(cardId);
    narr.lines.push({ seat: actor, cardId: cardId, text: text, name: nameOf(S, actor) });
    addSeen(S, [cardId]);
    pushJournal(S, {
      t: t, round: narr.round, kind: 'narrateLine', seat: actor,
      cardId: cardId, card: cardZh(cardId), text: text
    });
    narr.pos++;
    S.pending = null;
    S.deadline = null;
    return modernNarrNextPending(S, t, rng);
  }

  function completeModernStory(S, t, rng) {
    var narr = S.narr;
    if (!narr) return false;
    var story = {
      round: narr.round, starter: narr.starter,
      cards: narr.cards.slice(), lines: narr.lines.slice(),
      text: narr.lines.map(function (l) { return (l.name ? l.name + '：' : '') + l.text; }).join(' / '),
      resolved: false
    };
    S.storiesModern.push(story);
    S.narr = null;
    S.pending = null;
    S.deadline = null;
    pushJournal(S, {
      t: t, round: story.round, kind: 'storyDoneModern',
      starter: story.starter, cards: story.cards.slice()
    });
    refillModernHands(S, rng);
    var totalRounds = Number(S.rounds) || activeSeats(S).length;
    if (S.storiesModern.length >= totalRounds) {
      S.phaseName = 'recollect';
      S.hands = {};
      S.recollectIdx = 0;
      return startModernRecall(S, 0, t, rng);
    }
    return startModernStory(S, S.storiesModern.length + 1, t, rng);
  }

  function startModernRecall(S, idx, t, rng) {
    var story = S.storiesModern[idx];
    if (!story) return finishGame(S, t, 'done');
    var active = activeSeats(S);
    if (active.length < 2) return finishGame(S, t, 'giveup');
    S.recollectIdx = idx;
    S.round = idx + 1;
    S.phaseName = 'recollect';
    S.narr = null;
    S.pending = null;
    S.deadline = null;
    S.hands = {};
    var order = activeClockwiseFrom(S, story.starter, true);
    var shuffled = shuffle(story.cards.slice(), rng);
    var holders = {};
    var dealt = {};
    for (var i = 0; i < shuffled.length; i++) {
      var seat = order[i % order.length];
      holders[shuffled[i]] = seat;
      dealt[seat] = (dealt[seat] || 0) + 1;
    }
    var recall = {
      mode: 'modern', round: S.round, storyRound: story.round, storySeat: story.starter,
      starter: story.starter, field: null, fieldKey: null, fieldLabel: null, fieldColor: null,
      text: story.text || '', lines: story.lines.slice(),
      cards: shuffled, holders: holders, dealt: dealt, named: [], out: [],
      failed: {}, tempWon: {}, order: order, turnIdx: 0, turnSeat: null,
      benchEnabled: true, noFail: true, failStreak: 0,
      bubble: false, bubbleCard: null, startedAt: t
    };
    S.recall = recall;
    pushJournal(S, {
      t: t, round: S.round, kind: 'modernRecallStart',
      storyRound: story.round, starter: story.starter, cards: shuffled.slice()
    });
    return modernRecallSetTurn(S, 0, t, rng);
  }

  function modernRecallSetTurn(S, idx, t, rng) {
    var recall = S.recall;
    if (!recall) return false;
    var order = recall.order || [];
    if (!order.length) return endModernRecall(S, t, rng);
    var unnamed = unnamedCards(recall);
    if (!unnamed.length) return endModernRecall(S, t, rng);

    var seat = -1;
    var realIdx = -1;
    for (var i = 0; i < order.length; i++) {
      var j = (idx + i) % order.length;
      if (isActive(S, order[j])) { seat = order[j]; realIdx = j; break; }
    }
    if (seat < 0) return endModernRecall(S, t, rng);

    var allMine = unnamed.every(function (id) { return recall.holders[id] === seat; });
    if (allMine) {
      var won = [];
      for (var k = 0; k < unnamed.length; k++) {
        recall.named.push(unnamed[k]);
        if (!Array.isArray(recall.tempWon[seat])) recall.tempWon[seat] = [];
        recall.tempWon[seat].push(unnamed[k]);
        won.push(unnamed[k]);
      }
      pushJournal(S, { t: t, round: S.round, kind: 'autoAward', seat: seat, cards: won });
      return endModernRecall(S, t, rng);
    }
    recall.turnIdx = realIdx;
    recall.turnSeat = seat;
    recall.bubble = false;
    S.phaseName = 'recollect';
    setPending(S, { seat: seat, kind: 'guess', bubble: false }, t);
    return true;
  }

  function modernHandleGuess(S, actor, act, t, rng, timedOut) {
    var recall = S.recall;
    if (!recall) return false;
    var idx = Number(recall.turnIdx);
    if (!(idx >= 0 && idx < recall.order.length)) idx = recall.order.indexOf(actor);
    var correct = false;
    var cardId = null;
    if (act && act.type === 'guess') {
      cardId = resolveCardId(act.cardId || act.word);
      if (cardId && recall.named.indexOf(cardId) < 0 &&
        recall.cards.indexOf(cardId) >= 0 && recall.holders[cardId] !== actor) {
        correct = true;
      }
    }
    if (correct) {
      recall.named.push(cardId);
      if (!Array.isArray(recall.tempWon[actor])) recall.tempWon[actor] = [];
      recall.tempWon[actor].push(cardId);
      recall.failStreak = 0;
      pushJournal(S, {
        t: t, round: S.round, kind: 'guessOk', seat: actor,
        cardId: cardId, card: cardZh(cardId), holder: recall.holders[cardId], modern: true
      });
    } else {
      recall.failStreak = (Number(recall.failStreak) || 0) + 1;
      pushJournal(S, {
        t: t, round: S.round, kind: timedOut ? 'timeout' : 'guessWrong', seat: actor,
        word: act && act.type === 'guess' ? str(act.word || (cardId ? cardZh(cardId) : '')) : '',
        modern: true
      });
    }
    S.pending = null;
    S.deadline = null;
    if (!correct && recall.failStreak >= recall.order.length) return endModernRecall(S, t, rng);
    var nextIdx = recall.order.length ? (idx + 1) % recall.order.length : 0;
    return modernRecallSetTurn(S, nextIdx, t, rng);
  }

  function endModernRecall(S, t, rng) {
    var recall = S.recall;
    if (!recall) return false;
    var story = S.storiesModern[recall.storyRound - 1];
    var tempWon = recall.tempWon || {};
    Object.keys(tempWon).forEach(function (k) {
      var s = seatNum(k);
      if (s < 0) return;
      if (!Array.isArray(S.piles[s])) S.piles[s] = [];
      var arr = tempWon[k] || [];
      for (var i = 0; i < arr.length; i++) S.piles[s].push({ type: 'card', cardId: arr[i] });
    });
    if (story) {
      story.resolved = true;
      story.result = { named: recall.named.slice(), failed: [] };
    }
    pushJournal(S, {
      t: t, round: S.round, kind: 'modernRecallEnd', storyRound: recall.storyRound,
      named: recall.named.slice()
    });
    var nextIdx = (Number(S.recollectIdx) || 0) + 1;
    S.recall = null;
    S.pending = null;
    S.deadline = null;
    S.narr = null;
    var total = Number(S.rounds) || S.storiesModern.length;
    if (nextIdx >= total || nextIdx >= S.storiesModern.length) return finishGame(S, t, 'done');
    return startModernRecall(S, nextIdx, t, rng);
  }

  /* ---------- 结束 / 重开 ---------- */

  function finishGame(S, t, result) {
    if (!S || S.phase === 'finished') return false;
    S.phase = 'finished';
    S.result = result || 'done';
    S.pending = null;
    S.deadline = null;
    S.narr = null;
    S.recall = null;
    S.phaseName = 'done';
    S.acts = {};
    S.hostNow = t;
    var res = computeRanking(S);
    S.rankings = res.rankings;
    S.winners = (S.result === 'giveup') ? [] : res.winners;
    S.scores = {};
    S.stops = {};
    for (var i = 0; i < res.rows.length; i++) {
      S.scores[res.rows[i].seat] = res.rows[i].score;
      S.stops[res.rows[i].seat] = res.rows[i].stops;
    }
    pushJournal(S, { t: t, kind: 'finish', result: S.result, winners: S.winners.slice() });
    return true;
  }

  /* ---------- 玩家动作（只写 acts[seat]） ---------- */

  function canAct(S, seat, kind) {
    if (!S || S.phase !== 'playing') return { ok: false, error: 'WRONG_PHASE' };
    var s = seatNum(seat);
    if (!isActive(S, s)) return { ok: false, error: 'NOT_ACTIVE' };
    if (!S.pending || S.pending.kind !== kind) return { ok: false, error: 'WRONG_PENDING' };
    if (Number(S.pending.seat) !== s) return { ok: false, error: 'NOT_YOUR_TURN' };
    return { ok: true, seat: s };
  }

  function writeAct(S, seat, act) {
    if (!S.acts || typeof S.acts !== 'object') S.acts = {};
    S.acts[seat] = act;
  }

  function tellStory(S, seat, text, at) {
    var c = canAct(S, seat, 'tellStory');
    if (!c.ok) return c;
    var v = validateStory(text);
    if (!v.ok) return v;
    writeAct(S, c.seat, {
      nonce: S.pending.nonce, type: 'tellStory', text: v.text, at: nowMs(at)
    });
    return { ok: true };
  }

  function playCard(S, seat, cardId, text, at) {
    var c = canAct(S, seat, 'playCard');
    if (!c.ok) return c;
    var v = validateStory(text);
    if (!v.ok) return v;
    var cid = resolveCardId(cardId);
    var hand = S.hands && S.hands[c.seat];
    if (!cid || !Array.isArray(hand) || hand.indexOf(cid) < 0) return { ok: false, error: 'NOT_IN_HAND' };
    if (S.narr && S.narr.cards && S.narr.cards.indexOf(cid) >= 0) return { ok: false, error: 'DUP_STORY' };
    writeAct(S, c.seat, {
      nonce: S.pending.nonce, type: 'playCard', cardId: cid, text: v.text, at: nowMs(at)
    });
    return { ok: true, cardId: cid };
  }

  function guess(S, seat, raw, at) {
    var c = canAct(S, seat, 'guess');
    if (!c.ok) return c;
    var v = validateGuess(raw);
    if (!v.ok) return v;
    var cid = resolveCardId(v.text);
    writeAct(S, c.seat, {
      nonce: S.pending.nonce, type: 'guess', word: v.text,
      cardId: cid || null, at: nowMs(at)
    });
    return { ok: true, cardId: cid || null };
  }

  function passGuess(S, seat, at) {
    var c = canAct(S, seat, 'guess');
    if (!c.ok) return c;
    writeAct(S, c.seat, { nonce: S.pending.nonce, type: 'pass', at: nowMs(at) });
    return { ok: true };
  }

  /* ---------- 离席 ---------- */

  function markDeparted(S, seat, at) {
    if (!S) return false;
    var s = seatNum(seat);
    if (s < 0 || s >= seatCount(S)) return false;
    if (isDeparted(S, s)) return false;
    ensureDeparted(S);
    S.departed.push(s);
    S.departed.sort(function (a, b) { return a - b; });
    if (S.acts) delete S.acts[s];
    if (S.board && S.board[s]) {
      for (var i = 0; i < S.board[s].length; i++) {
        if (S.board[s][i]) S.board[s][i].resolved = true;
      }
    }
    pushJournal(S, { t: nowMs(at), kind: 'departed', seat: s });
    return true;
  }

  /* ---------- 房主自动推进 ---------- */

  function hostTick(S, now, rng) {
    if (!S || S.phase !== 'playing') return false;
    var t = nowMs(now);
    var seats = activeSeats(S);
    if (seats.length < 2) return finishGame(S, t, 'giveup');
    if (!S.pending) return false;

    var p = S.pending;
    var actor = seatNum(p.seat);
    var departed = !isActive(S, actor);
    pruneActs(S);
    var act = (S.acts && S.acts[actor]) || null;
    if (act && Number(act.nonce) !== Number(p.nonce)) act = null;

    if (departed) {
      return handleTimeoutOrSkip(S, t, rng);
    }
    if (act) {
      if (p.kind === 'tellStory') {
        if (act.type === 'tellStory') {
          var v = validateStory(act.text);
          if (v.ok) return afterClassicTell(S, t, rng, v.text, false);
          return false;
        }
        return false;
      }
      if (p.kind === 'playCard') {
        if (act.type === 'playCard') {
          var cid = resolveCardId(act.cardId);
          var vs = validateStory(act.text);
          if (cid && vs.ok && resolveModernPlay(S, actor, cid, vs.text, t, rng)) return true;
          return false;
        }
        return false;
      }
      if (p.kind === 'guess') {
        if (act.type === 'guess' || act.type === 'pass') {
          if (S.recall && S.recall.mode === 'modern') return modernHandleGuess(S, actor, act, t, rng, false);
          return classicHandleGuess(S, actor, act, t, rng, false);
        }
        return false;
      }
      return false;
    }

    if (S.deadline != null && t >= Number(S.deadline)) {
      return handleTimeoutOrSkip(S, t, rng);
    }
    return false;
  }

  function handleTimeoutOrSkip(S, t, rng) {
    var p = S.pending;
    if (!p) return false;
    var actor = seatNum(p.seat);
    if (p.kind === 'tellStory') {
      return afterClassicTell(S, t, rng, '', true);
    }
    if (p.kind === 'playCard') {
      var narr = S.narr;
      if (!narr) { clearPending(S, t); return false; }
      var hand = (S.hands && S.hands[actor]) || [];
      var pick = null;
      for (var i = 0; i < hand.length; i++) {
        if (narr.cards.indexOf(hand[i]) < 0) { pick = hand[i]; break; }
      }
      if (pick && resolveModernPlay(S, actor, pick, '（超时自动出牌）', t, rng)) return true;
      narr.pos++;
      S.pending = null;
      S.deadline = null;
      return modernNarrNextPending(S, t, rng);
    }
    if (p.kind === 'guess') {
      if (S.recall && S.recall.mode === 'modern') return modernHandleGuess(S, actor, null, t, rng, true);
      return classicHandleGuess(S, actor, null, t, rng, true);
    }
    clearPending(S, t);
    return false;
  }

  /* ---------- 创建 / 重开 ---------- */

  function cleanDeparted(list, n) {
    var seen = Object.create(null);
    var out = [];
    if (!Array.isArray(list)) return out;
    for (var i = 0; i < list.length; i++) {
      var x = seatNum(list[i]);
      if (x >= 0 && x < n && !seen[x]) { seen[x] = true; out.push(x); }
    }
    out.sort(function (a, b) { return a - b; });
    return out;
  }

  function createState(opts) {
    opts = opts || {};
    var t = nowMs(opts.now);
    var rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    var rawNames = Array.isArray(opts.seatNames) ? opts.seatNames : [];
    if (rawNames.length < LIMITS.SEATS_MIN || rawNames.length > LIMITS.SEATS_MAX) return null;
    var seatNames = [];
    for (var i = 0; i < rawNames.length; i++) {
      var s = str(rawNames[i]).trim().replace(RE_SPACE, ' ');
      seatNames.push(s || ('玩家' + (i + 1)));
    }
    var departed = cleanDeparted(opts.departed, seatNames.length);
    var activeCount = seatNames.length - departed.length;
    if (activeCount < LIMITS.SEATS_MIN) return null;

    var settings = normalizeSettings(opts.settings);
    var meta = RULESETS[settings.ruleset];
    var S = {
      schema: 1,
      ruleset: meta.id,
      rulesetName: meta.name,
      settings: settings,
      seatNames: seatNames,
      departed: departed,
      gameNo: Number(opts.gameNo) || 1,
      phase: 'playing',
      result: null,
      round: 1,
      rounds: meta.modern ? activeCount : meta.rounds,
      phaseName: '',
      fieldDefs: cloneVal(meta.fieldDefs),
      penalties: meta.penalties.slice(),
      storySizes: meta.storySizes.slice(),
      resolveFields: meta.resolveFields.slice(),
      board: {},
      stories: [],
      storiesModern: [],
      hands: {},
      bag: shuffle(allCardIds(), rng),
      seen: [],
      bubbleCard: null,
      piles: {},
      recall: null,
      narr: null,
      pending: null,
      deadline: null,
      hostNow: t,
      seq: 0,
      acts: {},
      journal: [],
      winners: [],
      rankings: [],
      scores: {},
      stops: {},
      order: [],
      roundPos: 0,
      roundStarter: 0,
      stage: 'tell',
      recollectIdx: 0
    };
    for (var sIdx = 0; sIdx < seatNames.length; sIdx++) {
      var fields = [];
      for (var f = 0; f < S.fieldDefs.length; f++) fields.push(null);
      S.board[sIdx] = fields;
      S.piles[sIdx] = (meta.modern || departed.indexOf(sIdx) >= 0) ? [] : [{ type: 'base' }];
    }
    if (meta.modern) {
      refillModernHands(S, rng);
      startModernStory(S, 1, t, rng);
    } else {
      if (meta.bubble) {
        var b = takeCards(S, 1, new Set(), rng);
        S.bubbleCard = b.length ? b[0] : null;
        if (S.bubbleCard) addSeen(S, [S.bubbleCard]);
      }
      beginClassicRound(S, 1, t, rng);
    }
    return S;
  }

  function restartGame(S, now, rng, opts) {
    if (!S) return false;
    var o = opts || {};
    var settings = normalizeSettings(o.settings || S.settings);
    var seatNames = Array.isArray(o.seatNames) ? o.seatNames.slice() : (S.seatNames || []).slice();
    var departed = Array.isArray(o.departed) ? o.departed.slice() : (o.seatNames ? [] : (S.departed || []).slice());
    var next = createState({
      settings: settings, seatNames: seatNames, departed: departed,
      now: now, rng: rng, gameNo: (Number(S.gameNo) || 1) + 1
    });
    if (!next) return false;
    Object.keys(S).forEach(function (k) { delete S[k]; });
    Object.keys(next).forEach(function (k) { S[k] = next[k]; });
    return true;
  }

  /* ---------- 合并（纯函数） ---------- */

  function atOf(v) {
    var n = Number(v && v.at);
    return isFinite(n) ? n : NaN;
  }
  function mergeSeatMap(localMap, remoteMap) {
    var out = {};
    if (remoteMap && typeof remoteMap === 'object') {
      Object.keys(remoteMap).forEach(function (k) {
        if (remoteMap[k] !== undefined) out[k] = cloneVal(remoteMap[k]);
      });
    }
    if (localMap && typeof localMap === 'object') {
      Object.keys(localMap).forEach(function (k) {
        var a = localMap[k];
        if (a === undefined) return;
        if (!hasOwn(out, k)) { out[k] = cloneVal(a); return; }
        var b = out[k];
        var aa = atOf(a);
        var bb = atOf(b);
        if (isFinite(aa) && (!isFinite(bb) || aa > bb)) out[k] = cloneVal(a);
      });
    }
    return out;
  }

  function mergeState(local, remote, opts) {
    local = local && typeof local === 'object' ? local : {};
    remote = remote && typeof remote === 'object' ? remote : {};
    opts = opts || {};
    var isHost = !!opts.isHost;
    var src = isHost ? local : remote;
    var other = isHost ? remote : local;
    var out = {};

    HOST_FIELDS.forEach(function (k) {
      var v = src[k] !== undefined ? src[k] : other[k];
      if (v !== undefined) out[k] = cloneVal(v);
    });

    if (local.gameNo !== undefined && remote.gameNo !== undefined && local.gameNo !== remote.gameNo) {
      out.acts = cloneVal(src.acts || {});
    } else {
      out.acts = mergeSeatMap(local.acts, remote.acts);
    }
    out.rev = remote.rev;
    out._ts = remote._ts;
    out._pushId = remote._pushId;
    return out;
  }

  /* ---------- 导出 ---------- */

  var LQG = {
    SEAT_COLORS: SEAT_COLORS,
    LIMITS: LIMITS,
    TURN_OPTIONS: TURN_OPTIONS,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    RULESETS: RULESETS,
    RULESET_ORDER: RULESET_ORDER,
    HOST_FIELDS: HOST_FIELDS,

    validateName: validateName,
    validateStory: validateStory,
    validateGuess: validateGuess,
    normalizeSettings: normalizeSettings,
    rulesetMeta: rulesetMeta,

    allCards: allCards,
    allCardIds: allCardIds,
    cardById: cardById,
    cardZh: cardZh,
    findCardIdByWord: findCardIdByWord,
    resolveCardId: resolveCardId,
    resetCardMaps: resetCardMaps,

    seatCount: seatCount,
    activeSeats: activeSeats,
    isActive: isActive,
    isDeparted: isDeparted,
    nameOf: nameOf,
    activeClockwiseFrom: activeClockwiseFrom,
    pileScore: pileScore,
    pileStops: pileStops,

    createState: createState,
    restartGame: restartGame,
    tellStory: tellStory,
    playCard: playCard,
    guess: guess,
    passGuess: passGuess,
    markDeparted: markDeparted,
    hostTick: hostTick,
    finishGame: finishGame,

    mergeState: mergeState
  };

  root.LQG = LQG;
  if (typeof module !== 'undefined' && module.exports) module.exports = LQG;
})(typeof window !== 'undefined' ? window : globalThis);
