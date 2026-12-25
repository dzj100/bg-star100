/* 贴我头上 · 纯游戏规则：校验 / 发牌 / 回合机 / 判定 / 计分 / 合并
 * 无 DOM、无存储、无网络；加载时只挂 window.SOM。 */
(function (root) {
  'use strict';

  var SEAT_COLORS = ['#D9534F', '#3E7C59', '#4E8FA8', '#E9B949', '#9B6BB0', '#D98A4E', '#5B8C7A', '#8A6E52'];
  var ROUND_OPTIONS = [3, 5, 8];
  var TURN_OPTIONS = [45, 60, 90];
  var ANSWER_VALUES = ['yes', 'no', 'sorta', 'idk'];
  var ANSWER_LABELS = { yes: '是', no: '不是', sorta: '算吧', idk: '不知道' };
  var LIMITS = { NAME: 12, QUESTION: 40, RACK: 24, SEATS_MIN: 2, SEATS_MAX: 8 };
  var DEFAULT_SETTINGS = { packId: 'mixed', rounds: 5, turnTime: 60, lifeMode: false, lifeCount: 3, askMode: 'voice' };
  var SCORE = { HIT: 1, FIRST_BONUS: 1 };

  var HOST_FIELDS = ['schema', 'settings', 'seatNames', 'cards', 'racks', 'phase', 'gameNo', 'round',
    'turn', 'deadline', 'hostNow', 'qCount', 'solved', 'out', 'lives', 'lastReveal', 'roundResult',
    'scores', 'history', 'result', 'resultBy', 'departed', 'pending'];
  var HOST_CONFIG_FIELDS = ['schema', 'settings', 'seatNames', 'cards', 'racks', 'gameNo', 'departed', 'pending'];
  var DERIVED_FIELDS = ['phase', 'round', 'turn', 'deadline', 'hostNow', 'qCount', 'solved', 'out', 'lives',
    'lastReveal', 'roundResult', 'scores', 'history', 'result', 'resultBy'];
  var ROUND_FIELDS = ['asks', 'answers', 'acts', 'ready'];
  var TX_VERSION = 2;
  var TIMEOUT_GRACE_MS = 1400;
  var _txIdSeq = 0;

  /* ---------- 基础工具 ---------- */

  function nowMs(v) {
    var n = Number(v);
    return isFinite(n) ? n : Date.now();
  }

  function str(v) {
    return v == null ? '' : String(v);
  }

  function seatNum(v) {
    var n = Number(v);
    return isFinite(n) ? Math.floor(n) : -1;
  }

  function codeLen(s) {
    return Array.from(s).length;
  }

  function getWords() {
    if (root && root.SOM_WORDS) return root.SOM_WORDS;
    if (typeof globalThis !== 'undefined' && globalThis.SOM_WORDS) return globalThis.SOM_WORDS;
    return null;
  }

  function isIntIn(v, list) {
    return list.indexOf(Number(v)) >= 0;
  }

  /* ---------- 转换元数据（v2 协议） ---------- */

  function validTx(tx) {
    return !!(tx && typeof tx === 'object' && Number(tx.v) === TX_VERSION && isFinite(Number(tx.seq)));
  }

  function readTx(st) {
    if (!st || typeof st !== 'object') return null;
    if (st.turn && validTx(st.turn.tx)) return st.turn.tx;
    if (st.roundResult && validTx(st.roundResult.tx)) return st.roundResult.tx;
    if (validTx(st.tx)) return st.tx;
    return null;
  }

  function txSeq(st) {
    var tx = readTx(st);
    return tx ? Number(tx.seq) || 0 : 0;
  }

  function isV2State(st) {
    return !!(readTx(st) || (st && st.tx && Number(st.tx.v) === TX_VERSION));
  }

  function baseInfo(S) {
    var turn = S && S.turn;
    return {
      seq: txSeq(S),
      gameNo: S ? (Number(S.gameNo) || 1) : 1,
      round: S ? (Number(S.round) || 1) : 1,
      phase: S && S.phase ? String(S.phase) : '',
      turnN: turn ? (Number(turn.n) || 0) : 0,
      step: turn ? str(turn.step) : '',
      deadline: S && S.deadline != null && isFinite(Number(S.deadline)) ? Number(S.deadline) : null
    };
  }

  function genTxId(seat, kind) {
    _txIdSeq += 1;
    return (seat == null ? 0 : seatNum(seat)) + '-' + Date.now().toString(36) + '-' + _txIdSeq + '-' + str(kind || 'tx');
  }

  function stampTx(S, kind, by, at, id, base) {
    if (!S) return null;
    var tx = {
      v: TX_VERSION,
      g: Number(S.gameNo) || 1,
      r: Number(S.round) || 1,
      seq: txSeq(S) + 1,
      at: nowMs(at),
      by: by == null ? 0 : seatNum(by),
      kind: str(kind || 'config'),
      id: id || genTxId(by, kind),
      base: base || baseInfo(S)
    };
    S.tx = tx;
    if (S.turn && typeof S.turn === 'object') S.turn.tx = cloneVal(tx);
    if (S.roundResult && typeof S.roundResult === 'object') S.roundResult.tx = cloneVal(tx);
    if (kind === 'guess' && S.lastReveal && typeof S.lastReveal === 'object') {
      S.lastReveal.txId = tx.id;
    }
    return tx;
  }

  /* ---------- 校验 ---------- */

  var RE_SPACE = /\s+/g;

  function validateName(raw) {
    var s = str(raw).trim().replace(RE_SPACE, ' ');
    if (!s) return { ok: false, error: 'EMPTY' };
    if (codeLen(s) > LIMITS.NAME) return { ok: false, error: 'TOO_LONG' };
    return { ok: true, name: s };
  }

  function validateQuestion(raw) {
    var s = str(raw).trim();
    if (!s) return { ok: false, error: 'EMPTY' };
    if (codeLen(s) > LIMITS.QUESTION) return { ok: false, error: 'TOO_LONG' };
    return { ok: true, text: s };
  }

  function validPackId(id) {
    if (typeof id !== 'string' || !id) return false;
    var W = getWords();
    var packs = (W && W.packs) || [];
    for (var i = 0; i < packs.length; i++) {
      if (packs[i] && packs[i].id === id) return true;
    }
    return false;
  }

  function normalizeSettings(patch) {
    patch = patch && typeof patch === 'object' ? patch : {};
    var out = {};
    out.packId = validPackId(patch.packId) ? patch.packId : DEFAULT_SETTINGS.packId;
    out.rounds = isIntIn(patch.rounds, ROUND_OPTIONS) ? Number(patch.rounds) : DEFAULT_SETTINGS.rounds;
    out.turnTime = isIntIn(patch.turnTime, TURN_OPTIONS) ? Number(patch.turnTime) : DEFAULT_SETTINGS.turnTime;
    var lm = patch.lifeMode;
    out.lifeMode = !!(lm === true || lm === 1 || lm === '1' || lm === 'true');
    var lc = Number(patch.lifeCount);
    out.lifeCount = (isFinite(lc) && Math.floor(lc) === lc && lc >= 1 && lc <= 10)
      ? lc : DEFAULT_SETTINGS.lifeCount;
    out.askMode = (patch.askMode === 'text' || patch.askMode === 'voice')
      ? patch.askMode : DEFAULT_SETTINGS.askMode;
    return out;
  }

  function isVoiceMode(S) {
    return !!(S && S.settings && S.settings.askMode !== 'text');
  }

  /* ---------- 词池 ---------- */

  function normalizePool(list) {
    var out = [];
    var seen = Object.create(null);
    if (!Array.isArray(list)) return out;
    for (var i = 0; i < list.length; i++) {
      var w = str(list[i]).trim();
      if (!w || seen[w]) continue;
      seen[w] = true;
      out.push(w);
    }
    return out;
  }

  function poolWords(packId) {
    var W = getWords();
    var packs = (W && W.packs) || [];
    var id = packId == null ? 'mixed' : String(packId);
    var i, p;
    if (id === 'mixed') {
      var merged = [];
      for (i = 0; i < packs.length; i++) {
        p = packs[i];
        if (!p || p.id === 'mixed') continue;
        merged = merged.concat(normalizePool(p.words));
      }
      if (!merged.length) {
        for (i = 0; i < packs.length; i++) {
          p = packs[i];
          if (p && p.id === 'mixed' && Array.isArray(p.words) && p.words.length) {
            merged = merged.concat(normalizePool(p.words));
          }
        }
      }
      return normalizePool(merged);
    }
    for (i = 0; i < packs.length; i++) {
      p = packs[i];
      if (p && p.id === id) return normalizePool(p.words);
    }
    return [];
  }

  /* ---------- 人员状态 ---------- */

  function seatCount(S) {
    return S && S.seatNames ? S.seatNames.length : 0;
  }

  function isDeparted(S, seat) {
    var d = (S && S.departed) || [];
    for (var i = 0; i < d.length; i++) {
      if (seatNum(d[i]) === seat) return true;
    }
    return false;
  }

  function isActive(S, seat) {
    if (!S) return false;
    var s = seatNum(seat);
    if (s < 0 || s >= seatCount(S)) return false;
    return !isDeparted(S, s);
  }

  function activeSeats(S) {
    var out = [];
    if (!S) return out;
    var n = seatCount(S);
    for (var i = 0; i < n; i++) {
      if (isActive(S, i)) out.push(i);
    }
    return out;
  }

  function isSolved(S, seat) {
    return !!(S && S.solved && S.solved[seat]);
  }

  function isOut(S, seat) {
    return !!(S && S.out && S.out[seat]);
  }

  function activeSolvers(S) {
    var out = [];
    if (!S) return out;
    var seats = activeSeats(S);
    for (var i = 0; i < seats.length; i++) {
      var s = seats[i];
      if (isSolved(S, s) || isOut(S, s)) continue;
      out.push(s);
    }
    return out;
  }

  function canAnswer(S, seat) {
    if (!S || S.phase !== 'playing' || !S.turn) return false;
    if (isVoiceMode(S)) return false;
    if (S.turn.step !== 'answer') return false;
    var s = seatNum(seat);
    if (s === seatNum(S.turn.seat)) return false;
    return isActive(S, s);
  }

  function allReady(S) {
    if (!S) return false;
    var seats = activeSeats(S);
    if (!seats.length) return false;
    for (var i = 0; i < seats.length; i++) {
      var r = S.ready && S.ready[seats[i]];
      if (!(r && r.on)) return false;
    }
    return true;
  }

  function ensureMaps(S) {
    if (!S.asks || typeof S.asks !== 'object') S.asks = {};
    if (!S.answers || typeof S.answers !== 'object') S.answers = {};
    if (!S.acts || typeof S.acts !== 'object') S.acts = {};
    if (!S.ready || typeof S.ready !== 'object') S.ready = {};
    if (!S.qCount || typeof S.qCount !== 'object') S.qCount = {};
    if (!S.solved || typeof S.solved !== 'object') S.solved = {};
    if (!S.out || typeof S.out !== 'object') S.out = {};
    if (!S.lives || typeof S.lives !== 'object') S.lives = {};
    if (!Array.isArray(S.departed)) S.departed = [];
  }

  /* ---------- 发牌 ---------- */

  function shuffle(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var r = Number(rng());
      if (!(r >= 0)) r = 0;
      if (r >= 1) r = 0.9999999999;
      var j = Math.floor(r * (i + 1));
      if (j > i) j = i;
      if (j < 0) j = 0;
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function dealRound(S, pool, now, rng) {
    if (!S) throw new Error('NO_STATE');
    var t = nowMs(now);
    var rand = typeof rng === 'function' ? rng : Math.random;
    var n = seatCount(S);
    var settings = S.settings || DEFAULT_SETTINGS;
    var src = normalizePool(pool != null ? pool : poolWords(settings.packId));
    if (src.length < n) throw new Error('POOL_TOO_SMALL');

    var deck = shuffle(src.slice(), rand);
    var cards = {};
    var i;
    for (i = 0; i < n; i++) cards[i] = deck[i];

    var rackSize = Math.min(LIMITS.RACK, src.length);
    var racks = {};
    for (i = 0; i < n; i++) {
      var own = cards[i];
      var rest = [];
      for (var k = 0; k < src.length; k++) if (src[k] !== own) rest.push(src[k]);
      var picked = shuffle(rest, rand).slice(0, rackSize - 1);
      racks[i] = shuffle([own].concat(picked), rand);
    }

    S.cards = cards;
    S.racks = racks;

    S.asks = {};
    S.answers = {};
    S.acts = {};
    S.ready = {};

    S.qCount = {};
    S.solved = {};
    S.out = {};
    S.lives = {};
    var lifeCount = Number(settings.lifeCount);
    if (!isFinite(lifeCount) || lifeCount < 1) lifeCount = DEFAULT_SETTINGS.lifeCount;
    for (i = 0; i < n; i++) {
      S.qCount[i] = 0;
      S.lives[i] = lifeCount;
    }

    S.lastReveal = null;
    S.roundResult = null;
    S.phase = 'playing';

    var dep = [];
    if (Array.isArray(S.departed)) {
      for (i = 0; i < S.departed.length; i++) {
        var ds = seatNum(S.departed[i]);
        if (ds >= 0 && ds < n && dep.indexOf(ds) < 0) dep.push(ds);
      }
    }
    dep.sort(function (a, b) { return a - b; });
    S.departed = dep;

    S.turn = { n: 1, seat: 0, step: 'ask', lastChance: false, question: '' };
    var turnTime = Number(settings.turnTime) || DEFAULT_SETTINGS.turnTime;
    S.deadline = t + turnTime * 1000;
    S.hostNow = t;
    return S;
  }

  function createState(opts) {
    opts = opts || {};
    var now = nowMs(opts.now);
    var seatNames = (opts.seatNames || []).map(function (x) { return str(x); });
    if (seatNames.length < LIMITS.SEATS_MIN || seatNames.length > LIMITS.SEATS_MAX) {
      throw new Error('BAD_SEATS');
    }
    var settings = normalizeSettings(opts.settings);
    var S = {
      schema: 1,
      settings: settings,
      seatNames: seatNames,
      cards: {},
      racks: {},
      phase: 'playing',
      gameNo: 1,
      round: 1,
      turn: null,
      deadline: null,
      hostNow: now,
      asks: {},
      answers: {},
      acts: {},
      ready: {},
      qCount: {},
      solved: {},
      out: {},
      lives: {},
      lastReveal: null,
      roundResult: null,
      scores: {},
      history: [],
      result: null,
      resultBy: null,
      departed: [],
      rev: 1,
      _ts: now,
      _pushId: '0-' + now + '-1'
    };
    for (var i = 0; i < seatNames.length; i++) S.scores[i] = 0;
    dealRound(S, opts.pool, now, opts.rng);
    if (opts.v2) {
      stampTx(S, 'start', 0, now, genTxId(0, 'start'), {
        seq: 0, gameNo: S.gameNo, round: S.round, phase: 'playing',
        turnN: 1, step: 'ask', deadline: S.deadline
      });
    }
    return S;
  }

  function startNextRound(S, now, rng, pool) {
    if (!S) return false;
    S.round = (Number(S.round) || 0) + 1;
    dealRound(S, pool, now, rng);
    return true;
  }

  /** 局间房主切换下一局词库：仅改 host-owned settings.packId，不改本轮已发牌内容 */
  function setNextPack(S, packId, at) {
    if (!S || typeof S !== 'object') return { ok: false, error: 'NO_STATE' };
    var id = typeof packId === 'string' ? packId : '';
    if (!validPackId(id)) return { ok: false, error: 'BAD_PACK' };
    var cur = S.settings || {};
    var changed = cur.packId !== id || !S.settings;
    var v2 = isV2State(S);
    var base = v2 ? baseInfo(S) : null;
    S.settings = normalizeSettings(Object.assign({}, cur, { packId: id }));
    if (changed && v2) stampTx(S, 'config', 0, at == null ? Date.now() : at, null, base);
    return { ok: true, changed: changed };
  }

  function restartGame(S, now, rng, pool) {
    if (!S) return false;
    S.gameNo = (Number(S.gameNo) || 0) + 1;
    S.round = 1;
    S.scores = {};
    var n = seatCount(S);
    for (var i = 0; i < n; i++) S.scores[i] = 0;
    S.history = [];
    S.roundResult = null;
    S.result = null;
    S.resultBy = null;
    S.lastReveal = null;
    dealRound(S, pool, now, rng);
    return true;
  }

  /* ---------- 成员动作 ---------- */

  function ask(S, seat, rawText, at) {
    if (!S) return { ok: false, error: 'NO_STATE' };
    if (isVoiceMode(S)) return { ok: false, error: 'VOICE_MODE' };
    if (S.phase !== 'playing' || !S.turn) return { ok: false, error: 'NOT_PLAYING' };
    var s = seatNum(seat);
    if (!isActive(S, s)) return { ok: false, error: 'DEPARTED' };
    if (s !== seatNum(S.turn.seat)) return { ok: false, error: 'NOT_YOUR_TURN' };
    if (S.turn.step !== 'ask') return { ok: false, error: 'WRONG_STEP' };
    var v = validateQuestion(rawText);
    if (!v.ok) return { ok: false, error: v.error };
    ensureMaps(S);
    S.asks[s] = { n: S.turn.n, text: v.text, at: nowMs(at) };
    return { ok: true, text: v.text };
  }

  function answer(S, seat, value, at) {
    if (!S) return { ok: false, error: 'NO_STATE' };
    if (isVoiceMode(S)) return { ok: false, error: 'VOICE_MODE' };
    if (S.phase !== 'playing' || !S.turn) return { ok: false, error: 'NOT_PLAYING' };
    if (S.turn.step !== 'answer') return { ok: false, error: 'WRONG_STEP' };
    var s = seatNum(seat);
    if (!isActive(S, s)) return { ok: false, error: 'DEPARTED' };
    if (s === seatNum(S.turn.seat)) return { ok: false, error: 'NOT_ANSWERER' };
    if (ANSWER_VALUES.indexOf(value) < 0) return { ok: false, error: 'BAD_VALUE' };
    ensureMaps(S);
    S.answers[s] = { n: S.turn.n, value: value, at: nowMs(at) };
    return { ok: true };
  }

  function passTurn(S, seat, at) {
    if (!S) return { ok: false, error: 'NO_STATE' };
    if (S.phase !== 'playing' || !S.turn) return { ok: false, error: 'NOT_PLAYING' };
    var s = seatNum(seat);
    if (!isActive(S, s)) return { ok: false, error: 'DEPARTED' };
    if (s !== seatNum(S.turn.seat)) return { ok: false, error: 'NOT_YOUR_TURN' };
    ensureMaps(S);
    S.acts[s] = { n: S.turn.n, type: 'pass', at: nowMs(at) };
    return { ok: true };
  }

  function guess(S, seat, word, at) {
    if (!S) return { ok: false, error: 'NO_STATE' };
    if (S.phase !== 'playing' || !S.turn) return { ok: false, error: 'NOT_PLAYING' };
    var s = seatNum(seat);
    if (!isActive(S, s)) return { ok: false, error: 'DEPARTED' };
    if (s !== seatNum(S.turn.seat)) return { ok: false, error: 'NOT_YOUR_TURN' };
    var w = str(word);
    var rack = (S.racks && S.racks[s]) || [];
    if (rack.indexOf(w) < 0) return { ok: false, error: 'NOT_IN_RACK' };
    ensureMaps(S);
    S.acts[s] = { n: S.turn.n, type: 'guess', word: w, at: nowMs(at) };
    return { ok: true };
  }

  /** 本地即时动作：校验通过后立即执行与 hostTick 相同的确定性转换并盖 tx */
  function localAction(S, seat, kind, payload, at, id) {
    if (!S) return { ok: false, error: 'NO_STATE' };
    var t = nowMs(at);
    var s = seatNum(seat);
    var base = baseInfo(S);
    var recId = id || genTxId(s, kind);
    var isTrans = kind === 'ask' || kind === 'pass' || kind === 'guess';
    if (isTrans && S.phase === 'playing' && S.deadline != null && isFinite(Number(S.deadline)) && t > Number(S.deadline)) {
      return { ok: false, error: 'EXPIRED' };
    }

    if (kind === 'answer') {
      ensureMaps(S);
      var prevAC = S.answers[s] ? (Number(S.answers[s].c) || 0) : 0;
      var ar = answer(S, s, payload, t);
      if (!ar || !ar.ok) return ar || { ok: false, error: 'BAD_VALUE' };
      S.answers[s].c = prevAC + 1;
      S.answers[s].id = recId;
      return { ok: true, txId: null, recordId: recId, recordC: prevAC + 1, base: base };
    }

    if (kind === 'ready') {
      ensureMaps(S);
      var prevRC = S.ready[s] ? (Number(S.ready[s].c) || 0) : 0;
      var on = (payload && typeof payload === 'object') ? !!payload.on : !!payload;
      var rr = setReady(S, s, on, t);
      if (!rr || !rr.ok) return rr || { ok: false, error: 'WRONG_PHASE' };
      S.ready[s].c = prevRC + 1;
      S.ready[s].id = recId;
      return { ok: true, txId: null, recordId: recId, recordC: prevRC + 1, on: on, base: base };
    }

    ensureMaps(S);

    if (kind === 'ask') {
      var prevQC = S.asks[s] ? (Number(S.asks[s].c) || 0) : 0;
      var q = ask(S, s, payload, t);
      if (!q || !q.ok) return q || { ok: false, error: 'BAD' };
      S.asks[s].c = prevQC + 1;
      S.asks[s].id = recId;
      var turnQ = S.turn;
      turnQ.step = 'answer';
      turnQ.question = str(S.asks[s].text);
      S.qCount[s] = (Number(S.qCount[s]) || 0) + 1;
      var ttQ = Number(S.settings && S.settings.turnTime) || DEFAULT_SETTINGS.turnTime;
      S.deadline = t + ttQ * 1000;
      S.hostNow = t;
      var txQ = stampTx(S, 'ask', s, t, recId, base);
      return { ok: true, txId: txQ.id, tx: txQ, base: base, text: S.asks[s].text };
    }

    if (kind === 'pass') {
      var prevPC = S.acts[s] ? (Number(S.acts[s].c) || 0) : 0;
      var p = passTurn(S, s, t);
      if (!p || !p.ok) return p || { ok: false, error: 'NOT_YOUR_TURN' };
      S.acts[s].c = prevPC + 1;
      S.acts[s].id = recId;
      var turnP = S.turn;
      passOrAdvance(S, turnP, t);
      var txP = stampTx(S, 'pass', s, t, recId, base);
      return { ok: true, txId: txP.id, tx: txP, base: base };
    }

    if (kind === 'guess') {
      var prevGC = S.acts[s] ? (Number(S.acts[s].c) || 0) : 0;
      var g = guess(S, s, payload, t);
      if (!g || !g.ok) return g || { ok: false, error: 'NOT_IN_RACK' };
      S.acts[s].c = prevGC + 1;
      S.acts[s].id = recId;
      applyGuess(S, s, str(S.acts[s].word), t);
      var txG = stampTx(S, 'guess', s, t, recId, base);
      return { ok: true, txId: txG.id, tx: txG, base: base };
    }

    return { ok: false, error: 'BAD_KIND' };
  }


  /* ---------- 准备 / 离席 / 结束 ---------- */

  function setReady(S, seat, on, at) {
    if (!S) return { ok: false, error: 'NO_STATE' };
    if (S.phase !== 'roundend' && S.phase !== 'finished') return { ok: false, error: 'WRONG_PHASE' };
    var s = seatNum(seat);
    if (!isActive(S, s)) return { ok: false, error: 'NOT_ACTIVE' };
    ensureMaps(S);
    S.ready[s] = { on: !!on, at: nowMs(at) };
    return { ok: true, on: !!on };
  }

  function markDeparted(S, seat, at) {
    if (!S) return false;
    var s = seatNum(seat);
    if (s < 0 || s >= seatCount(S)) return false;
    if (!Array.isArray(S.departed)) S.departed = [];
    if (isDeparted(S, s)) return false;
    var v2 = isV2State(S);
    var base = v2 ? baseInfo(S) : null;
    S.departed.push(s);
    S.departed.sort(function (a, b) { return a - b; });
    // 离席者字段全部失效
    if (S.ready) delete S.ready[s];
    if (S.asks) delete S.asks[s];
    if (S.answers) delete S.answers[s];
    if (S.acts) delete S.acts[s];
    if (v2) stampTx(S, 'depart', s, at == null ? Date.now() : at, null, base);
    return true;
  }

  function finish(S, result, by, now) {
    if (!S || S.phase === 'finished') return false;
    S.phase = 'finished';
    S.result = result || 'giveup';
    S.resultBy = by == null ? null : seatNum(by);
    S.turn = null;
    S.deadline = null;
    S.ready = {};
    S.hostNow = nowMs(now);
    return true;
  }

  function hostNextRound(S, now, rng, pool) {
    if (!S || S.phase !== 'roundend') return false;
    var t = nowMs(now);
    var v2 = isV2State(S);
    var base = v2 ? baseInfo(S) : null;
    var total = Number(S.settings && S.settings.rounds) || DEFAULT_SETTINGS.rounds;
    var kind = 'nextround';
    if ((Number(S.round) || 1) < total) {
      startNextRound(S, t, rng, pool);
    } else {
      finish(S, 'done', 0, t);
      kind = 'finish';
    }
    if (v2) stampTx(S, kind, 0, t, null, base);
    return true;
  }

  function hostFinishMatch(S, now) {
    var v2 = isV2State(S);
    var base = v2 ? baseInfo(S) : null;
    var t = nowMs(now);
    var ok = finish(S, 'giveup', 0, t);
    if (ok && v2) stampTx(S, 'finish', 0, t, null, base);
    return ok;
  }

  /* ---------- 结算 ---------- */

  function endRound(S, reason, now) {
    if (!S || S.phase !== 'playing') return false;
    var t = nowMs(now);
    ensureMaps(S);
    if (!S.cards || typeof S.cards !== 'object') S.cards = {};
    if (!S.scores || typeof S.scores !== 'object') S.scores = {};
    if (!Array.isArray(S.history)) S.history = [];

    // 幂等防护：同一局已结算过则不二次计分
    var prev = S.history.length ? S.history[S.history.length - 1] : null;
    if (prev && Number(prev.round) === Number(S.round)) {
      S.phase = 'roundend';
      S.ready = {};
      S.turn = null;
      S.deadline = null;
      S.hostNow = t;
      return true;
    }

    var seats = activeSeats(S);
    var rows = [];
    var solvers = [];
    var i;
    for (i = 0; i < seats.length; i++) {
      var s = seats[i];
      var sv = S.solved[s];
      var status = sv ? 'solved' : (S.out[s] ? 'out' : 'unsolved');
      var questions = Number(S.qCount[s]) || 0;
      rows.push({ seat: s, word: str(S.cards[s]), status: status, questions: questions, pts: 0 });
      if (sv) {
        var order = Number(sv.order);
        solvers.push({ seat: s, order: isFinite(order) ? order : 999, questions: questions });
      }
    }

    var fastest = null;
    var bestOrder = Infinity;
    for (i = 0; i < solvers.length; i++) {
      var x = solvers[i];
      if (x.order < bestOrder || (x.order === bestOrder && (fastest === null || x.seat < fastest))) {
        bestOrder = x.order;
        fastest = x.seat;
      }
    }

    for (i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r.status !== 'solved') continue;
      r.pts = r.seat === fastest ? (SCORE.HIT + SCORE.FIRST_BONUS) : SCORE.HIT;
      S.scores[r.seat] = (Number(S.scores[r.seat]) || 0) + r.pts;
    }

    var fewest = [];
    if (!isVoiceMode(S) && solvers.length) {
      var minQ = Infinity;
      for (i = 0; i < solvers.length; i++) {
        if (solvers[i].questions < minQ) minQ = solvers[i].questions;
      }
      for (i = 0; i < rows.length; i++) {
        if (rows[i].status === 'solved' && rows[i].questions === minQ) fewest.push(rows[i].seat);
      }
    }

    var result = {
      round: S.round,
      endedAt: t,
      reason: reason,
      rows: rows,
      awards: { fastest: fastest, fewest: fewest },
      crown: fastest
    };

    S.roundResult = result;
    S.history.push(result);
    S.phase = 'roundend';
    S.ready = {};
    S.turn = null;
    S.deadline = null;
    S.hostNow = t;
    return true;
  }

  function advanceTurn(S, t) {
    ensureMaps(S);
    var turn = S.turn || {};
    var n = seatCount(S);
    var from = seatNum(turn.seat);
    var next = -1;
    if (n > 0) {
      for (var d = 1; d <= n; d++) {
        var s = ((from + d) % n + n) % n;
        if (isActive(S, s) && !isSolved(S, s) && !isOut(S, s)) {
          next = s;
          break;
        }
      }
    }
    if (next < 0) {
      endRound(S, 'clear', t);
      return true;
    }
    var solvers = activeSolvers(S);
    var turnTime = Number(S.settings && S.settings.turnTime) || DEFAULT_SETTINGS.turnTime;
    S.turn = {
      n: (Number(turn.n) || 0) + 1,
      seat: next,
      step: 'ask',
      lastChance: solvers.length === 1,
      question: ''
    };
    S.deadline = t + turnTime * 1000;
    S.hostNow = t;
    return true;
  }

  function applyGuess(S, seat, word, t) {
    var turn = S.turn;
    var card = str(S.cards ? S.cards[seat] : '');
    var settings = S.settings || DEFAULT_SETTINGS;
    var correct = word === card;

    if (correct) {
      var order = 1;
      Object.keys(S.solved).forEach(function (k) {
        var s = seatNum(k);
        if (S.solved[k] && isActive(S, s)) order++;
      });
      var q = Number(S.qCount[seat]) || 0;
      S.solved[seat] = {
        word: word,
        turnN: turn.n,
        questions: q,
        order: order,
        at: t
      };
      S.lastReveal = { n: turn.n, seat: seat, type: 'correct', word: word, at: t };
    } else {
      S.lastReveal = { n: turn.n, seat: seat, type: 'wrong', guess: word, answer: card, at: t };
      if (settings.lifeMode) {
        var cur = Number(S.lives[seat]);
        if (!isFinite(cur)) cur = Number(settings.lifeCount) || DEFAULT_SETTINGS.lifeCount;
        cur -= 1;
        if (cur < 0) cur = 0;
        S.lives[seat] = cur;
        if (cur <= 0) S.out[seat] = { at: t };
      } else {
        S.out[seat] = { at: t };
      }
    }

    if (!activeSolvers(S).length) {
      endRound(S, 'clear', t);
    } else {
      advanceTurn(S, t);
    }
    return true;
  }

  /* ---------- 房主自动推进（幂等，每次最多一步） ---------- */

  function passOrAdvance(S, turn, t) {
    if (turn.lastChance) return endRound(S, 'lastChancePass', t);
    return advanceTurn(S, t);
  }

  function hostTickCore(S, t, grace) {
    var seats = activeSeats(S);

    if (S.phase === 'finished') {
      if (seats.length >= LIMITS.SEATS_MIN && allReady(S)) {
        restartGame(S, t);
        return { kind: 'restart', by: 0 };
      }
      return null;
    }

    if (seats.length < LIMITS.SEATS_MIN) {
      return finish(S, 'giveup', 0, t) ? { kind: 'finish', by: 0 } : null;
    }

    if (S.phase === 'roundend') {
      if (!allReady(S)) return null;
      var total = Number(S.settings && S.settings.rounds) || DEFAULT_SETTINGS.rounds;
      if ((Number(S.round) || 1) < total) {
        startNextRound(S, t);
        return { kind: 'nextround', by: 0 };
      }
      finish(S, 'done', 0, t);
      return { kind: 'finish', by: 0 };
    }

    if (S.phase !== 'playing') return null;

    ensureMaps(S);
    var turnTime = Number(S.settings && S.settings.turnTime) || DEFAULT_SETTINGS.turnTime;
    var solvers = activeSolvers(S);
    if (!solvers.length) {
      endRound(S, 'clear', t);
      return { kind: 'roundend', by: 0 };
    }

    if (!S.turn) {
      S.turn = {
        n: 1,
        seat: solvers[0],
        step: 'ask',
        lastChance: solvers.length === 1,
        question: ''
      };
      S.deadline = t + turnTime * 1000;
      S.hostNow = t;
      return { kind: 'config', by: 0 };
    }

    var turn = S.turn;
    var seat = seatNum(turn.seat);
    var n = Number(turn.n);
    var deadline = S.deadline != null ? Number(S.deadline) : Infinity;

    // 当前行动者已离席：跳过其回合（无活跃求解者的情形已在上面处理为 clear）
    if (!isActive(S, seat)) {
      passOrAdvance(S, turn, t);
      return { kind: 'depart', by: seat };
    }

    // 线下语音：跳过提问/回答阶段，直接处理行动者的猜词、跳过或超时
    if (isVoiceMode(S)) {
      var actV = S.acts[seat];
      if (actV && Number(actV.n) === n) {
        if (actV.type === 'pass') {
          passOrAdvance(S, turn, t);
          return { kind: 'pass', by: seat };
        }
        if (actV.type === 'guess') {
          var rackV = (S.racks && S.racks[seat]) || [];
          var gwV = str(actV.word);
          if (rackV.indexOf(gwV) < 0) {
            if (t >= deadline + grace) {
              passOrAdvance(S, turn, t);
              return { kind: 'timeout', by: seat };
            }
            return null;
          }
          applyGuess(S, seat, gwV, t);
          return { kind: 'guess', by: seat };
        }
      }
      if (t >= deadline + grace) {
        passOrAdvance(S, turn, t);
        return { kind: 'timeout', by: seat };
      }
      return null;
    }

    if (turn.step === 'ask') {
      var actA = S.acts[seat];
      if (actA && Number(actA.n) === n) {
        if (actA.type === 'pass') {
          passOrAdvance(S, turn, t);
          return { kind: 'pass', by: seat };
        }
        if (actA.type === 'guess') {
          var rackA = (S.racks && S.racks[seat]) || [];
          var gwA = str(actA.word);
          if (rackA.indexOf(gwA) < 0) {
            if (t >= deadline + grace) {
              passOrAdvance(S, turn, t);
              return { kind: 'timeout', by: seat };
            }
            return null;
          }
          applyGuess(S, seat, gwA, t);
          return { kind: 'guess', by: seat };
        }
      }
      var asked = S.asks[seat];
      if (asked && Number(asked.n) === n) {
        turn.step = 'answer';
        turn.question = str(asked.text);
        S.qCount[seat] = (Number(S.qCount[seat]) || 0) + 1;
        S.deadline = t + turnTime * 1000;
        S.hostNow = t;
        return { kind: 'ask', by: seat };
      }
      if (t >= deadline + grace) {
        passOrAdvance(S, turn, t);
        return { kind: 'timeout', by: seat };
      }
      return null;
    }

    if (turn.step === 'answer') {
      var actB = S.acts[seat];
      if (actB && Number(actB.n) === n) {
        if (actB.type === 'pass') {
          passOrAdvance(S, turn, t);
          return { kind: 'pass', by: seat };
        }
        if (actB.type === 'guess') {
          var rack = (S.racks && S.racks[seat]) || [];
          var gw = str(actB.word);
          if (rack.indexOf(gw) < 0) {
            // 非法猜测词：忽略，等超时代 pass
            if (t >= deadline + grace) {
              passOrAdvance(S, turn, t);
              return { kind: 'timeout', by: seat };
            }
            return null;
          }
          applyGuess(S, seat, gw, t);
          return { kind: 'guess', by: seat };
        }
      }
      if (t >= deadline + grace) {
        passOrAdvance(S, turn, t);
        return { kind: 'timeout', by: seat };
      }
      return null;
    }

    return null;
  }

  function hostTick(S, now, opts) {
    if (!S) return false;
    opts = opts || {};
    var t = nowMs(now);
    var grace = Number(opts.graceMs) > 0 ? Number(opts.graceMs) : 0;
    var v2 = isV2State(S);
    var base = v2 ? baseInfo(S) : null;
    var info = hostTickCore(S, t, grace);
    if (!info) return false;
    if (v2) stampTx(S, info.kind, info.by, t, null, base);
    return true;
  }

  /* ---------- 合并（纯函数，不 mutate 入参） ---------- */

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

  function atOf(v) {
    var n = Number(v && v.at);
    return isFinite(n) ? n : NaN;
  }

  function hasOwn(o, k) {
    return Object.prototype.hasOwnProperty.call(o, k);
  }

  function cOf(v) {
    var n = Number(v && v.c);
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
        if (!hasOwn(out, k)) {
          out[k] = cloneVal(a);
          return;
        }
        var b = out[k];
        var ac = cOf(a);
        var bc = cOf(b);
        if (isFinite(ac) && isFinite(bc)) {
          // v2 记录带单调计数 c：c 大者胜，相等取 remote
          if (ac > bc) out[k] = cloneVal(a);
          return;
        }
        var aa = atOf(a);
        var bb = atOf(b);
        // 同座位 at 新者胜；at 相等取 remote（远端/已落库为准）
        if (isFinite(aa) && (!isFinite(bb) || aa > bb)) out[k] = cloneVal(a);
      });
    }
    return out;
  }

  function mergeLegacy(local, remote, opts) {
    var isHost = !!opts.isHost;
    var src = isHost ? local : remote;
    var other = isHost ? remote : local;
    var out = {};

    HOST_FIELDS.forEach(function (k) {
      var v = src[k] !== undefined ? src[k] : other[k];
      if (v !== undefined) out[k] = cloneVal(v);
    });

    var hasGame = local.phase !== undefined || remote.phase !== undefined ||
      local.gameNo !== undefined || remote.gameNo !== undefined ||
      local.turn !== undefined || remote.turn !== undefined;
    var stale = local.gameNo !== remote.gameNo || local.round !== remote.round;
    // 阶段切换（如 roundend→finished）时旧 ready 已被权威方清空，不能从旧阶段合并回来
    var phaseDiff = local.phase !== remote.phase;
    var srcSide = isHost ? local : remote;

    ROUND_FIELDS.forEach(function (k) {
      if (stale || (phaseDiff && k === 'ready')) {
        // 跨局/跨轮：旧 per-round 字段整体丢弃，取权威/较新一方
        if (srcSide[k] !== undefined) out[k] = cloneVal(srcSide[k]);
        else if (hasGame) out[k] = {};
      } else {
        if (!hasGame && local[k] === undefined && remote[k] === undefined) return;
        out[k] = mergeSeatMap(local[k], remote[k]);
      }
    });

    out.rev = remote.rev;
    out._ts = remote._ts;
    out._pushId = remote._pushId;
    return out;
  }

  function txValidFor(tx, side, hostGameNo) {
    if (!validTx(tx)) return false;
    if (Number(tx.g) !== Number(hostGameNo)) return false;
    if (side && side.round != null && Number(tx.r) !== Number(side.round)) return false;
    return true;
  }

  function mergeV2(local, remote, opts, localTx, remoteTx) {
    var isHost = !!opts.isHost;
    var hostSide = isHost ? local : remote;
    var otherSide = isHost ? remote : local;
    var out = {};
    var i, k;

    HOST_CONFIG_FIELDS.forEach(function (key) {
      var v = hostSide[key] !== undefined ? hostSide[key] : otherSide[key];
      if (v !== undefined) out[key] = cloneVal(v);
    });

    var hostGameNo = out.gameNo !== undefined ? out.gameNo : (local.gameNo !== undefined ? local.gameNo : remote.gameNo);
    var lOk = txValidFor(localTx, local, hostGameNo);
    var rOk = txValidFor(remoteTx, remote, hostGameNo);
    var winnerTx = null;
    var winner = null;

    if (lOk && rOk) {
      if (Number(localTx.seq) > Number(remoteTx.seq)) {
        winner = local;
        winnerTx = localTx;
      } else {
        // 同 seq 取 remote（已落库一方），避免同序号并发来回翻转
        winner = remote;
        winnerTx = remoteTx;
      }
    } else if (lOk) {
      winner = local;
      winnerTx = localTx;
    } else if (rOk) {
      winner = remote;
      winnerTx = remoteTx;
    } else {
      winner = isHost ? local : remote;
      winnerTx = readTx(winner);
    }

    DERIVED_FIELDS.forEach(function (key) {
      var v = winner && winner[key] !== undefined ? winner[key] : undefined;
      if (v === undefined) {
        var other = winner === local ? remote : local;
        v = other ? other[key] : undefined;
      }
      if (v !== undefined) out[key] = cloneVal(v);
    });

    if (winnerTx) {
      out.tx = cloneVal(winnerTx);
      if (out.turn && typeof out.turn === 'object') out.turn.tx = cloneVal(winnerTx);
      if (out.roundResult && typeof out.roundResult === 'object') out.roundResult.tx = cloneVal(winnerTx);
    } else if (winner && winner.tx) {
      out.tx = cloneVal(winner.tx);
    }

    var hasGame = local.phase !== undefined || remote.phase !== undefined ||
      local.gameNo !== undefined || remote.gameNo !== undefined ||
      local.turn !== undefined || remote.turn !== undefined;
    var stale = local.gameNo !== remote.gameNo || local.round !== remote.round;
    var phaseDiff = local.phase !== remote.phase;
    var srcSide = isHost ? local : remote;
    // 跨局/跨轮时按世代新旧取回合字段，避免成员收到乱序旧包时把新一轮记录写回旧局
    var staleSrc = srcSide;
    if (stale) {
      var lg = Number(local.gameNo) || 0;
      var rg = Number(remote.gameNo) || 0;
      if (lg !== rg) {
        staleSrc = lg > rg ? local : remote;
      } else {
        var lr = Number(local.round) || 0;
        var rr = Number(remote.round) || 0;
        if (lr !== rr) staleSrc = lr > rr ? local : remote;
      }
    }

    ROUND_FIELDS.forEach(function (key) {
      if (stale || (phaseDiff && key === 'ready')) {
        if (staleSrc[key] !== undefined) out[key] = cloneVal(staleSrc[key]);
        else if (hasGame) out[key] = {};
      } else {
        if (!hasGame && local[key] === undefined && remote[key] === undefined) return;
        out[key] = mergeSeatMap(local[key], remote[key]);
      }
    });

    out.rev = remote.rev;
    out._ts = remote._ts;
    out._pushId = remote._pushId;
    return out;
  }

  function mergeState(local, remote, opts) {
    local = local && typeof local === 'object' ? local : {};
    remote = remote && typeof remote === 'object' ? remote : {};
    opts = opts || {};
    var localTx = readTx(local);
    var remoteTx = readTx(remote);
    var v2 = !!(localTx || remoteTx ||
      (local.tx && Number(local.tx.v) === TX_VERSION) ||
      (remote.tx && Number(remote.tx.v) === TX_VERSION));
    if (!v2) return mergeLegacy(local, remote, opts);
    return mergeV2(local, remote, opts, localTx, remoteTx);
  }

  /* ---------- 导出 ---------- */

  var SOM = {
    SEAT_COLORS: SEAT_COLORS,
    ROUND_OPTIONS: ROUND_OPTIONS,
    TURN_OPTIONS: TURN_OPTIONS,
    ANSWER_VALUES: ANSWER_VALUES,
    ANSWER_LABELS: ANSWER_LABELS,
    LIMITS: LIMITS,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    SCORE: SCORE,

    validateName: validateName,
    validateQuestion: validateQuestion,
    normalizeSettings: normalizeSettings,
    isVoiceMode: isVoiceMode,
    poolWords: poolWords,

    dealRound: dealRound,
    createState: createState,
    startNextRound: startNextRound,
    restartGame: restartGame,
    setNextPack: setNextPack,

    TIMEOUT_GRACE_MS: TIMEOUT_GRACE_MS,
    ask: ask,
    answer: answer,
    passTurn: passTurn,
    guess: guess,
    localAction: localAction,
    isV2: isV2State,
    txOf: readTx,
    intentBase: baseInfo,

    setReady: setReady,
    markDeparted: markDeparted,
    activeSeats: activeSeats,
    activeSolvers: activeSolvers,
    canAnswer: canAnswer,
    hostNextRound: hostNextRound,
    hostFinishMatch: hostFinishMatch,
    finish: finish,
    hostTick: hostTick,

    mergeState: mergeState
  };

  root.SOM = SOM;
})(typeof window !== 'undefined' ? window : globalThis);
