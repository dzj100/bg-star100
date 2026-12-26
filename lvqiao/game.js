/* 驴桥 · 纯游戏规则引擎（window.LQG）
 * 新版规则（叙事 + 回忆）· 3~6 人 · 手动输入猜词
 * 无 DOM、无存储、无网络；所有状态变更由房主 hostTick 推进，成员只写 acts[seat]。
 */
(function (root) {
  'use strict';

  var SEAT_COLORS = ['#E15B4B', '#5C9FBA', '#74A45E', '#E1A334', '#9372AC', '#DE8750'];

  var LIMITS = { NAME: 12, STORY: 240, GUESS: 40, SEATS_MIN: 3, SEATS_MAX: 6, HAND: 6 };
  var GAP_MS = 5000;
  var TURN_OPTIONS = [0, 15, 30, 60];
  var DEFAULT_SETTINGS = { ruleset: 'modern', turnSeconds: 0, narrateMode: 'voice' };

  var RULESETS = {
    modern: {
      id: 'modern',
      name: '新版',
      short: '新版',
      desc: '新版 · 3~6 人 · 叙事 + 回忆两阶段 · 猜错不扣牌',
      rounds: 0,
      fieldDefs: [],
      storySizes: [],
      resolveFields: [],
      penalties: [],
      modern: true
    }
  };
  var RULESET_ORDER = ['modern'];

  var HOST_FIELDS = ['schema', 'ruleset', 'rulesetName', 'settings', 'seatNames', 'departed',
    'gameNo', 'phase', 'result', 'round', 'rounds', 'phaseName', 'storiesModern', 'hands',
    'bag', 'piles', 'recall', 'narr', 'pending', 'deadline', 'hostNow', 'seq', 'journal',
    'winners', 'rankings', 'scores', 'recollectIdx', 'gap'];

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
    var ts = Number(patch.turnSeconds);
    if (TURN_OPTIONS.indexOf(ts) < 0) ts = DEFAULT_SETTINGS.turnSeconds;
    return {
      ruleset: 'modern',
      turnSeconds: ts,
      narrateMode: (patch.narrateMode === 'text' || patch.narrateMode === 'voice')
        ? patch.narrateMode : DEFAULT_SETTINGS.narrateMode
    };
  }

  function isVoiceNarrate(S) {
    return !!(S && S.settings && S.settings.narrateMode !== 'text');
  }

  function validateNarrateStory(S, raw) {
    if (isVoiceNarrate(S)) {
      var s = str(raw).trim();
      if (!s) return { ok: true, text: '' };
      return validateStory(s);
    }
    return validateStory(raw);
  }

  function rulesetMeta(id) {
    return RULESETS[str(id)] || RULESETS.modern;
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
    for (var d = includeStart ? 0 : 1; d < n; d++) {
      var idx = (s0 + d) % n;
      if (isActive(S, idx)) out.push(idx);
    }
    return out;
  }

  /* ---------- 牌堆 / 手牌 ---------- */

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

  function pushJournal(S, entry) {
    if (!S) return;
    if (!Array.isArray(S.journal)) S.journal = [];
    S.journal.push(entry);
    if (S.journal.length > 120) S.journal = S.journal.slice(-120);
  }

  function setPhaseName(S) {
    if (!S) return;
    if (S.phase === 'finished') { S.phaseName = 'done'; return; }
    S.phaseName = S.recall ? 'recollect' : 'narrate';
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
  function computeRanking(S) {
    var n = seatCount(S);
    var rows = [];
    for (var i = 0; i < n; i++) {
      rows.push({
        seat: i,
        name: nameOf(S, i),
        score: pileScore(S, i),
        departed: isDeparted(S, i)
      });
    }
    var ranked = rows.slice().sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.seat - b.seat;
    });
    var eligible = rows.filter(function (r) { return !r.departed; });
    if (!eligible.length) eligible = rows;
    var maxScore = -1;
    for (var j = 0; j < eligible.length; j++) if (eligible[j].score > maxScore) maxScore = eligible[j].score;
    var winners = eligible.filter(function (r) { return r.score === maxScore; }).map(function (r) { return r.seat; });
    return { rows: rows, rankings: ranked, winners: winners };
  }

  /* ---------- 新版：叙事 / 回忆 ---------- */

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
    pushJournal(S, {
      t: t, round: narr.round, kind: 'narrateLine', seat: actor,
      cardId: cardId, card: cardZh(cardId), text: text
    });
    narr.pos++;
    S.pending = null;
    S.deadline = null;
    return modernNarrNextPending(S, t, rng);
  }

  function scheduleGap(S, gap, t) {
    gap.until = t + GAP_MS;
    S.gap = gap;
    S.pending = null;
    S.deadline = null;
    S.hostNow = t;
    S.acts = {};
  }

  function completeModernStory(S, t, rng) {
    var narr = S.narr;
    if (!narr) return false;
    var story = {
      round: narr.round, starter: narr.starter,
      cards: narr.cards.slice(), lines: narr.lines.slice(),
      text: narr.lines.map(function (l) {
        var tx = l.text || (isVoiceNarrate(S) ? '（线下语音描述）' : '');
        return (l.name ? l.name + '：' : '') + tx;
      }).join(' / '),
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
    var isLast = S.storiesModern.length >= totalRounds;
    if (isLast) {
      S.hands = {};
      S.recollectIdx = 0;
    }
    S.phaseName = isLast ? 'recollect' : 'narrate';
    scheduleGap(S, {
      kind: 'nextStory', afterRound: story.round,
      next: isLast ? 'recall' : 'narrate',
      nextRound: isLast ? null : S.storiesModern.length + 1
    }, t);
    return true;
  }

  function advanceGap(S, t, rng) {
    var gap = S.gap;
    if (!gap) return false;
    S.gap = null;
    if (gap.kind === 'nextStory') {
      if (gap.next === 'recall') {
        S.phaseName = 'recollect';
        S.hands = {};
        S.recollectIdx = 0;
        return startModernRecall(S, 0, t, rng);
      }
      return startModernStory(S, Number(gap.nextRound) || (S.storiesModern.length + 1), t, rng);
    }
    if (gap.kind === 'recallEnd') {
      var nextIdx = Number(gap.nextIdx);
      var total = Number(S.rounds) || S.storiesModern.length;
      if (gap.finished || nextIdx >= total || nextIdx >= S.storiesModern.length) return finishGame(S, t, 'done');
      return startModernRecall(S, nextIdx, t, rng);
    }
    return false;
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
      starter: story.starter,
      text: story.text || '', lines: story.lines.slice(),
      cards: shuffled, holders: holders, dealt: dealt, named: [], out: [],
      tempWon: {}, wonBy: {}, order: order, turnIdx: 0, turnSeat: null,
      failStreak: 0, startedAt: t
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
    if (!order.length) return endModernRecall(S, t, rng, 'allNamed');
    var unnamed = unnamedCards(recall);
    if (!unnamed.length) return endModernRecall(S, t, rng, 'allNamed');

    var seat = -1;
    var realIdx = -1;
    for (var i = 0; i < order.length; i++) {
      var j = (idx + i) % order.length;
      if (isActive(S, order[j])) { seat = order[j]; realIdx = j; break; }
    }
    if (seat < 0) return endModernRecall(S, t, rng, 'allNamed');

    var allMine = unnamed.every(function (id) { return recall.holders[id] === seat; });
    if (allMine) {
      var won = [];
      if (!recall.wonBy) recall.wonBy = {};
      for (var k = 0; k < unnamed.length; k++) {
        recall.named.push(unnamed[k]);
        if (!Array.isArray(recall.tempWon[seat])) recall.tempWon[seat] = [];
        recall.tempWon[seat].push(unnamed[k]);
        recall.wonBy[unnamed[k]] = {
          seat: seat, holder: recall.holders[unnamed[k]], kind: 'auto', at: t
        };
        won.push(unnamed[k]);
      }
      pushJournal(S, { t: t, round: S.round, kind: 'autoAward', seat: seat, cards: won });
      return endModernRecall(S, t, rng, 'autoAward');
    }
    recall.turnIdx = realIdx;
    recall.turnSeat = seat;
    S.phaseName = 'recollect';
    setPending(S, { seat: seat, kind: 'guess' }, t);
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
      if (!recall.wonBy) recall.wonBy = {};
      recall.wonBy[cardId] = {
        seat: actor, holder: recall.holders[cardId], kind: 'guess', at: t
      };
      recall.failStreak = 0;
      pushJournal(S, {
        t: t, round: S.round, kind: 'guessOk', seat: actor,
        cardId: cardId, card: cardZh(cardId), holder: recall.holders[cardId]
      });
    } else {
      recall.failStreak = (Number(recall.failStreak) || 0) + 1;
      pushJournal(S, {
        t: t, round: S.round, kind: timedOut ? 'timeout' : 'guessWrong', seat: actor,
        word: act && act.type === 'guess' ? str(act.word || (cardId ? cardZh(cardId) : '')) : ''
      });
    }
    S.pending = null;
    S.deadline = null;
    if (!correct && recall.failStreak >= recall.order.length) return endModernRecall(S, t, rng, 'failCircle');
    var nextIdx = recall.order.length ? (idx + 1) % recall.order.length : 0;
    return modernRecallSetTurn(S, nextIdx, t, rng);
  }

  function endModernRecall(S, t, rng, reason) {
    var recall = S.recall;
    if (!recall) return false;
    var story = S.storiesModern[recall.storyRound - 1];
    var tempWon = recall.tempWon || {};
    var awards = [];
    var seenSeat = {};
    (recall.order || []).forEach(function (s) {
      seenSeat[s] = true;
      awards.push({ seat: s, cards: (tempWon[s] || []).slice() });
    });
    Object.keys(tempWon).forEach(function (k) {
      var s = seatNum(k);
      if (s >= 0 && !seenSeat[s]) awards.push({ seat: s, cards: (tempWon[k] || []).slice() });
    });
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
    var endReason = reason || 'allNamed';
    pushJournal(S, {
      t: t, round: S.round, kind: 'modernRecallEnd', storyRound: recall.storyRound,
      named: recall.named.slice(), reason: endReason
    });
    var nextIdx = (Number(S.recollectIdx) || 0) + 1;
    var total = Number(S.rounds) || S.storiesModern.length;
    var finished = nextIdx >= total || nextIdx >= S.storiesModern.length;
    S.recall = null;
    S.pending = null;
    S.deadline = null;
    S.narr = null;
    S.phaseName = 'recollect';
    scheduleGap(S, {
      kind: 'recallEnd', round: recall.round, storyRound: recall.storyRound,
      reason: endReason, awards: awards, nextIdx: nextIdx, finished: finished
    }, t);
    return true;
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
    S.gap = null;
    S.phaseName = 'done';
    S.acts = {};
    S.hostNow = t;
    var res = computeRanking(S);
    S.rankings = res.rankings;
    S.winners = (S.result === 'giveup') ? [] : res.winners;
    S.scores = {};
    for (var i = 0; i < res.rows.length; i++) S.scores[res.rows[i].seat] = res.rows[i].score;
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

  function playCard(S, seat, cardId, text, at) {
    var c = canAct(S, seat, 'playCard');
    if (!c.ok) return c;
    var v = validateNarrateStory(S, text);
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
    pushJournal(S, { t: nowMs(at), kind: 'departed', seat: s });
    return true;
  }

  /* ---------- 房主自动推进 ---------- */

  function hostTick(S, now, rng) {
    if (!S || S.phase !== 'playing') return false;
    var t = nowMs(now);
    var seats = activeSeats(S);
    if (seats.length < 2) return finishGame(S, t, 'giveup');
    if (S.gap) {
      var until = Number(S.gap.until);
      if (isFinite(until) && t < until) return false;
      return advanceGap(S, t, rng);
    }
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
      if (p.kind === 'playCard') {
        if (act.type === 'playCard') {
          var cid = resolveCardId(act.cardId);
          var vs = validateNarrateStory(S, act.text);
          if (cid && vs.ok && resolveModernPlay(S, actor, cid, vs.text, t, rng)) return true;
          return false;
        }
        return false;
      }
      if (p.kind === 'guess') {
        if (act.type === 'guess' || act.type === 'pass') {
          return modernHandleGuess(S, actor, act, t, rng, false);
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
    if (p.kind === 'playCard') {
      var narr = S.narr;
      if (!narr) { clearPending(S, t); return false; }
      if (!isActive(S, actor)) {
        narr.pos++;
        S.pending = null;
        S.deadline = null;
        return modernNarrNextPending(S, t, rng);
      }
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

      return modernHandleGuess(S, actor, null, t, rng, true);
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
    var S = {
      schema: 1,
      ruleset: 'modern',
      rulesetName: '新版',
      settings: settings,
      seatNames: seatNames,
      departed: departed,
      gameNo: Number(opts.gameNo) || 1,
      phase: 'playing',
      result: null,
      round: 1,
      rounds: activeCount,
      phaseName: '',
      storiesModern: [],
      hands: {},
      bag: shuffle(allCardIds(), rng),
      piles: {},
      recall: null,
      narr: null,
      pending: null,
      deadline: null,
      gap: null,
      hostNow: t,
      seq: 0,
      acts: {},
      journal: [],
      winners: [],
      rankings: [],
      scores: {},
      recollectIdx: 0
    };
    for (var sIdx = 0; sIdx < seatNames.length; sIdx++) S.piles[sIdx] = [];
    refillModernHands(S, rng);
    startModernStory(S, 1, t, rng);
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
    GAP_MS: GAP_MS,
    TURN_OPTIONS: TURN_OPTIONS,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    RULESETS: RULESETS,
    RULESET_ORDER: RULESET_ORDER,
    HOST_FIELDS: HOST_FIELDS,

    validateName: validateName,
    validateStory: validateStory,
    validateGuess: validateGuess,
    normalizeSettings: normalizeSettings,
    isVoiceNarrate: isVoiceNarrate,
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

    createState: createState,
    restartGame: restartGame,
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
