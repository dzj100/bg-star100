/* game.js — 冒牌艺术家纯规则引擎（无 DOM / 网络 / 存储）
 * 所有随机通过注入 rng；文案与阶段推进均在此收口，供 UI 与测试复用。
 */
(function (root) {
  'use strict';

  var SCHEMA = 1;
  var ROUNDS = 2;
  var MIN_PLAYERS = 3;
  var MAX_PLAYERS = 10;
  var VIEW_W = 1024;
  var VIEW_H = 1024;
  var COLORS = ['#242333', '#ed5368', '#e6a52d', '#25a78c', '#4576dc', '#a658c7', '#ce6f30', '#45a9bf', '#d6408f', '#6f9a2a'];
  var WIDTHS = [4, 8, 16, 28];
  var DEFAULT_WIDTH = 8;
  var MAX_STROKE_POINTS = 400;
  var MAX_TOTAL_POINTS = 12000;
  var MAX_STROKES = 20;
  var CATEGORY_IDS = ['animal', 'food', 'object', 'place', 'activity', 'role'];
  var CATEGORY_NAMES = {
    animal: '动物',
    food: '食物',
    object: '日常物品',
    place: '地点',
    activity: '运动娱乐',
    role: '职业角色'
  };
  var DEFAULT_CATEGORY = 'animal';
  var MAX_GUESS_LENGTH = 12;
  var HOST_FIELDS = [
    'phase', 'order', 'names', 'departed', 'rounds', 'category', 'word', 'fakeSeat', 'startSeat',
    'turn', 'strokes', 'votes', 'voteResult', 'guess', 'guessCorrect',
    'winner', 'endReason'
  ];
  var ACT_TYPES = ['stroke', 'skip', 'vote', 'beginGuess', 'guess', 'startVote'];
  var PHASE_LABELS = {
    waiting: '等候室',
    draw: '共同创作',
    discuss: '讨论时间',
    vote: '找出伪画家',
    observe: '最后一次观察',
    guess: '猜出这幅画',
    result: '本局结束'
  };
  var ERROR_TEXT = {
    NOT_YOUR_TURN: '还没轮到你行动',
    WRONG_PHASE: '当前阶段不能这样做',
    ALREADY_VOTED: '你已经投过票了',
    PENDING: '上一项操作还在确认中',
    INVALID_TARGET: '请选择一名其他在座玩家',
    INVALID_STROKE: '这一笔无效，请清空重画',
    INVALID_ANSWER: '请输入一个词来猜题目（最多 12 个字）',
    INVALID_ACT: '无效操作',
    NOT_FAKE: '只有伪画家可以这样做',
    NOT_ACTIVE: '你已不在本局中',
    NOT_HOST: '只有房主可以这样做',
    GAME_OVER: '本局已经结束'
  };

  var _actSeq = 0;

  function clone(v) {
    if (v === undefined) return undefined;
    return JSON.parse(JSON.stringify(v));
  }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function rand(rng) {
    var r = typeof rng === 'function' ? rng() : Math.random();
    if (!(r >= 0 && r < 1)) r = Math.random();
    return r;
  }
  function pick(arr, rng) {
    if (!arr || !arr.length) return null;
    return arr[Math.min(arr.length - 1, Math.floor(rand(rng) * arr.length))];
  }
  function codeOf(seat) { return String(seat); }

  function validCategory(id) {
    return typeof id === 'string' && CATEGORY_IDS.indexOf(id) >= 0;
  }

  function normalizePending(pending) {
    var cat = pending && typeof pending === 'object' ? pending.category : pending;
    return { category: validCategory(cat) ? cat : DEFAULT_CATEGORY };
  }

  function categoryName(id, bank) {
    var list = bank && bank.categories ? bank.categories : null;
    if (list) {
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) return list[i].name;
      }
    }
    return CATEGORY_NAMES[id] || '';
  }

  function bankCategoryWords(bank, categoryId) {
    if (!bank || !Array.isArray(bank.categories)) return [];
    for (var i = 0; i < bank.categories.length; i++) {
      if (bank.categories[i].id === categoryId) {
        return Array.isArray(bank.categories[i].words) ? bank.categories[i].words : [];
      }
    }
    return [];
  }

  function validateName(raw) {
    var name = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    var chars = Array.from(name);
    if (chars.length < 1) return { ok: false, error: '请输入昵称' };
    if (chars.length > 12) return { ok: false, error: '昵称最多 12 个字' };
    return { ok: true, name: name };
  }

  function createWaitingState(opts) {
    opts = opts || {};
    var gameNo = Number(opts.gameNo);
    if (!isFinite(gameNo) || gameNo < 0) gameNo = 0;
    var category = validCategory(opts.category) ? opts.category : DEFAULT_CATEGORY;
    return {
      schema: SCHEMA,
      phase: 'waiting',
      gameNo: Math.floor(gameNo),
      pending: { category: category }
    };
  }

  function normalizeSeatInput(opts) {
    var seatMap = {};
    var seats = opts.seats;
    if (Array.isArray(seats)) {
      for (var i = 0; i < seats.length; i++) {
        var s = seats[i];
        if (!s || typeof s !== 'object') return { error: 'INVALID_SEATS' };
        var idx = Number(s.seatIndex != null ? s.seatIndex : s.seat);
        if (!Number.isInteger(idx) || idx < 0 || idx >= MAX_PLAYERS) return { error: 'INVALID_SEATS' };
        if (seatMap[idx] !== undefined) return { error: 'DUPLICATE_SEAT' };
        var nm = validateName(s.name);
        if (!nm.ok) return { error: 'INVALID_NAME' };
        seatMap[idx] = nm.name;
      }
    } else if (Array.isArray(opts.seatNames)) {
      for (var j = 0; j < opts.seatNames.length; j++) {
        var n = opts.seatNames[j];
        if (n == null || n === '') continue;
        if (j >= MAX_PLAYERS) return { error: 'INVALID_SEATS' };
        var v = validateName(n);
        if (!v.ok) return { error: 'INVALID_NAME' };
        seatMap[j] = v.name;
      }
    } else if (opts.seatNames && typeof opts.seatNames === 'object') {
      var keys = Object.keys(opts.seatNames);
      for (var k = 0; k < keys.length; k++) {
        var si = Number(keys[k]);
        if (!Number.isInteger(si) || si < 0 || si >= MAX_PLAYERS) return { error: 'INVALID_SEATS' };
        if (opts.seatNames[keys[k]] == null || opts.seatNames[keys[k]] === '') continue;
        var vv = validateName(opts.seatNames[keys[k]]);
        if (!vv.ok) return { error: 'INVALID_NAME' };
        seatMap[si] = vv.name;
      }
    } else {
      return { error: 'INVALID_SEATS' };
    }
    var order = Object.keys(seatMap).map(Number).sort(function (a, b) { return a - b; });
    var names = {};
    for (var o = 0; o < order.length; o++) names[codeOf(order[o])] = seatMap[order[o]];
    return { order: order, names: names };
  }

  function canStart(seats) {
    if (typeof seats === 'number') return seats >= MIN_PLAYERS && seats <= MAX_PLAYERS;
    var norm = normalizeSeatInput({ seats: seats });
    if (norm.error) return false;
    return norm.order.length >= MIN_PLAYERS && norm.order.length <= MAX_PLAYERS;
  }

  function createGame(opts) {
    opts = opts || {};
    var rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    var category = opts.category;
    if (!validCategory(category)) return null;
    var seatInfo;
    if (Array.isArray(opts.seats)) seatInfo = normalizeSeatInput({ seats: opts.seats });
    else seatInfo = normalizeSeatInput({ seatNames: opts.seatNames });
    if (seatInfo.error) return null;
    var order = seatInfo.order;
    if (order.length < MIN_PLAYERS || order.length > MAX_PLAYERS) return null;
    var words = bankCategoryWords(opts.bank, category);
    if (!words.length) return null;
    var word = pick(words, rng);
    var fakeSeat = pick(order, rng);
    var startSeat = pick(order, rng);
    var gameNo = Number(opts.gameNo);
    if (!Number.isInteger(gameNo) || gameNo < 1) gameNo = 1;
    return {
      schema: SCHEMA,
      gameNo: gameNo,
      phase: 'draw',
      order: order,
      names: seatInfo.names,
      departed: [],
      rounds: ROUNDS,
      category: category,
      word: word,
      fakeSeat: fakeSeat,
      startSeat: startSeat,
      turn: 0,
      strokes: [],
      votes: {},
      voteResult: null,
      guess: null,
      guessCorrect: null,
      winner: null,
      endReason: null,
      acts: {},
      closed: null
    };
  }

  function activeSeats(S) {
    if (!S || !Array.isArray(S.order)) return [];
    var dep = S.departed || [];
    return S.order.filter(function (s) { return dep.indexOf(s) < 0; });
  }
  function eligibleVoters(S) { return activeSeats(S); }
  function isActive(S, seat) { return activeSeats(S).indexOf(seat) >= 0; }
  function startOffset(S) {
    if (!S || !Array.isArray(S.order) || !S.order.length) return 0;
    var idx = S.order.indexOf(S.startSeat);
    return idx < 0 ? 0 : idx;
  }
  function seatAtTurn(S, turn) {
    if (!S || !Array.isArray(S.order) || !S.order.length) return null;
    var n = S.order.length;
    var t = Number(turn) || 0;
    var idx = ((startOffset(S) + t) % n + n) % n;
    return S.order[idx];
  }
  function currentSeat(S) {
    if (!S || S.phase !== 'draw' || !S.order || !S.order.length) return null;
    return seatAtTurn(S, S.turn);
  }
  function maxTurns(S) {
    return S && S.order ? S.order.length * ROUNDS : 0;
  }
  function roundInfo(S) {
    var n = S && S.order ? S.order.length : 0;
    var totalTurns = n * ROUNDS;
    var turn = S ? Number(S.turn) || 0 : 0;
    return {
      round: n ? Math.floor(turn / n) + 1 : 0,
      inRound: n ? (turn % n) + 1 : 0,
      totalRounds: ROUNDS,
      totalTurns: totalTurns,
      totalStrokes: S && Array.isArray(S.strokes) ? S.strokes.length : 0
    };
  }
  function roundTurnOrder(S) {
    var out = [];
    if (!S || !S.order) return out;
    var n = S.order.length;
    var dep = S.departed || [];
    var total = n * ROUNDS;
    var start = Number(S.turn) || 0;
    for (var t = start; t < total; t++) {
      var seat = seatAtTurn(S, t);
      if (dep.indexOf(seat) < 0) out.push(seat);
    }
    return out;
  }
  function myRole(S, seat) {
    return S && S.fakeSeat === seat ? 'fake' : 'artist';
  }
  function seatColor(S, seat) {
    var idx = S && S.order ? S.order.indexOf(seat) : -1;
    if (idx < 0) idx = 0;
    return COLORS[idx % COLORS.length];
  }
  function isMyDrawTurn(S, seat) {
    return !!S && S.phase === 'draw' && currentSeat(S) === seat;
  }
  function hasActed(S, seat) {
    if (!S) return false;
    var act = S.acts && S.acts[codeOf(seat)];
    if (S.phase === 'vote') return !!(S.votes && S.votes[codeOf(seat)] != null) || !!(act && act.type === 'vote');
    if (S.phase === 'draw') return !!(act && (act.type === 'stroke' || act.type === 'skip')) || !isMyDrawTurn(S, seat);
    if (S.phase === 'observe' || S.phase === 'guess') return !!act;
    if (S.phase === 'result') return true;
    return false;
  }
  function canPickCategory(S, seat, isHost) {
    if (!S || S.phase !== 'waiting') return false;
    if (typeof isHost === 'boolean') return isHost;
    return seat === 0;
  }
  function canStartVote(S, seat) {
    return !!(S && S.phase === 'discuss' && (seat === undefined || seat === 0));
  }

  /* ---------- 画布笔画校验 ---------- */
  function normalizePoints(raw) {
    if (!Array.isArray(raw)) return { ok: false, error: 'INVALID_STROKE' };
    if (raw.length < 2) return { ok: false, error: 'INVALID_STROKE' };
    if (raw.length > MAX_STROKE_POINTS) return { ok: false, error: 'INVALID_STROKE' };
    var pts = [];
    for (var i = 0; i < raw.length; i++) {
      var p = raw[i];
      if (!Array.isArray(p) || p.length < 2) return { ok: false, error: 'INVALID_STROKE' };
      var x = p[0], y = p[1];
      if (typeof x !== 'number' || typeof y !== 'number' || !isFinite(x) || !isFinite(y)) return { ok: false, error: 'INVALID_STROKE' };
      if (!Number.isInteger(x) || !Number.isInteger(y)) return { ok: false, error: 'INVALID_STROKE' };
      var nx = clamp(x, 0, VIEW_W);
      var ny = clamp(y, 0, VIEW_H);
      var prev = pts[pts.length - 1];
      if (prev && prev[0] === nx && prev[1] === ny) continue;
      pts.push([nx, ny]);
    }
    if (pts.length < 2) return { ok: false, error: 'INVALID_STROKE' };
    return { ok: true, points: pts };
  }

  function createStroke(input) {
    input = input || {};
    var seat = Number(input.seat);
    var turn = Number(input.turn);
    if (!Number.isInteger(seat) || seat < 0 || seat >= MAX_PLAYERS) return { ok: false, error: 'INVALID_STROKE' };
    if (!Number.isInteger(turn) || turn < 0) return { ok: false, error: 'INVALID_STROKE' };
    if (COLORS.indexOf(input.color) < 0) return { ok: false, error: 'INVALID_STROKE' };
    if (WIDTHS.indexOf(input.width) < 0) return { ok: false, error: 'INVALID_STROKE' };
    var np = normalizePoints(input.points);
    if (!np.ok) return { ok: false, error: 'INVALID_STROKE' };
    return {
      ok: true,
      stroke: {
        seat: seat,
        turn: turn,
        color: input.color,
        width: input.width,
        points: np.points
      }
    };
  }

  // validateStroke(stroke, state)
  function validateStroke(stroke, S) {
    if (!stroke || typeof stroke !== 'object') return { ok: false, error: 'INVALID_STROKE' };
    if (!S || S.phase !== 'draw') return { ok: false, error: 'WRONG_PHASE' };
    var seat = Number(stroke.seat);
    var turn = Number(stroke.turn);
    if (!Number.isInteger(seat) || !Number.isInteger(turn)) return { ok: false, error: 'INVALID_STROKE' };
    if (!isActive(S, seat)) return { ok: false, error: 'NOT_ACTIVE' };
    var cur = currentSeat(S);
    if (seat !== cur) return { ok: false, error: 'NOT_YOUR_TURN' };
    if (turn !== S.turn) return { ok: false, error: 'NOT_YOUR_TURN' };
    if (!Array.isArray(S.strokes) || S.strokes.length >= Math.min(MAX_STROKES, maxTurns(S))) return { ok: false, error: 'INVALID_STROKE' };
    if (stroke.color !== seatColor(S, seat)) return { ok: false, error: 'INVALID_STROKE' };
    if (WIDTHS.indexOf(stroke.width) < 0) return { ok: false, error: 'INVALID_STROKE' };
    var cs = createStroke({ seat: seat, turn: turn, color: stroke.color, width: stroke.width, points: stroke.points });
    if (!cs.ok) return cs;
    var id = 's' + S.gameNo + '-' + S.turn;
    if (stroke.id !== undefined && stroke.id !== null && stroke.id !== '') {
      if (typeof stroke.id !== 'string' || stroke.id.length > 64) return { ok: false, error: 'INVALID_STROKE' };
      if (S.strokes.some(function (s) { return s && s.id === stroke.id; })) return { ok: false, error: 'NOT_YOUR_TURN' };
      if (stroke.id === id) id = stroke.id;
    }
    var total = 0;
    for (var i = 0; i < S.strokes.length; i++) total += (S.strokes[i] && S.strokes[i].points ? S.strokes[i].points.length : 0);
    if (total + cs.stroke.points.length > MAX_TOTAL_POINTS) return { ok: false, error: 'INVALID_STROKE' };
    return {
      ok: true,
      stroke: {
        id: id,
        seat: seat,
        turn: turn,
        color: stroke.color,
        width: stroke.width,
        points: cs.stroke.points
      }
    };
  }

  /* ---------- 猜题输入 ---------- */
  function normalizeGuessAnswer(raw) {
    if (typeof raw !== 'string') return '';
    var s = raw.replace(/\s+/g, ' ').trim();
    if (!s || s.length > MAX_GUESS_LENGTH) return '';
    return s;
  }

  /* ---------- 内部推进 ---------- */
  function _normalizeDrawTurn(S) {
    if (!S || S.phase !== 'draw') return;
    var total = maxTurns(S);
    if (!total) { S.phase = 'discuss'; return; }
    var guard = 0;
    while (S.turn < total && guard <= total) {
      var cur = seatAtTurn(S, S.turn);
      if (isActive(S, cur)) break;
      S.turn++;
      guard++;
    }
    if (S.turn >= total) {
      S.turn = total;
      S.phase = 'discuss';
    }
  }

  function _resolveVote(S, ctx) {
    var active = activeSeats(S);
    var counts = {};
    for (var i = 0; i < active.length; i++) counts[codeOf(active[i])] = 0;
    var votes = S.votes || {};
    for (var v = 0; v < active.length; v++) {
      var voter = active[v];
      var target = votes[codeOf(voter)];
      if (target == null) continue;
      if (!isActive(S, target)) continue;
      if (target === voter) continue;
      counts[codeOf(target)]++;
    }
    var max = 0;
    for (var c = 0; c < active.length; c++) {
      var n = counts[codeOf(active[c])];
      if (n > max) max = n;
    }
    var topSeats = max > 0 ? active.filter(function (s) { return counts[codeOf(s)] === max; }) : [];
    var topSeat = topSeats.length === 1 ? topSeats[0] : null;
    var fakeCaught = topSeat !== null && topSeat === S.fakeSeat;
    S.voteResult = { counts: counts, topSeats: topSeats, topSeat: topSeat, fakeCaught: fakeCaught };
    S.acts = {};
    if (fakeCaught) {
      S.phase = 'observe';
    } else {
      S.phase = 'result';
      S.winner = 'fake';
      S.endReason = topSeats.length === 1 ? 'not-caught' : 'tie';
    }
  }

  function _removeAct(S, act) {
    if (!S || !S.acts || !act) return;
    var key = codeOf(act.seat);
    var cur = S.acts[key];
    if (!cur) return;
    if (cur.id === act.id) delete S.acts[key];
  }

  function _reject(S, act, reason) {
    if (act) _removeAct(S, act);
    return { state: S, accepted: false, reason: reason || 'INVALID_ACT' };
  }

  function applyAct(S, act, ctx) {
    ctx = ctx || {};
    if (!S || !act || typeof act !== 'object') return _reject(S, act, 'INVALID_ACT');
    var seat = Number(act.seat);
    if (!Number.isInteger(seat)) return _reject(S, act, 'INVALID_ACT');
    var type = act.type;
    if (ACT_TYPES.indexOf(type) < 0) return _reject(S, act, 'INVALID_ACT');
    // 过期动作：同座位已有更新的待处理动作时，不删除新动作、不推进
    var stored = S.acts && S.acts[codeOf(seat)];
    var fromStore = !!(stored && act.id !== undefined && stored.id !== act.id);
    if (fromStore) return { state: S, accepted: false, reason: 'INVALID_ACT' };
    if (S.phase === 'waiting' || S.phase === 'result' || !S.phase) return _reject(S, act, 'GAME_OVER');
    if (S.order.indexOf(seat) < 0) return _reject(S, act, 'NOT_ACTIVE');
    if (!isActive(S, seat) && type !== 'startVote') return _reject(S, act, 'NOT_ACTIVE');

    if (type === 'startVote') {
      if (seat !== 0) return _reject(S, act, 'NOT_HOST');
      if (S.phase !== 'discuss') return _reject(S, act, 'WRONG_PHASE');
      _removeAct(S, act);
      S.phase = 'vote';
      S.votes = {};
      S.voteResult = null;
      return { state: S, accepted: true };
    }

    if (type === 'stroke' || type === 'skip') {
      if (S.phase !== 'draw') return _reject(S, act, 'WRONG_PHASE');
      if (seat !== currentSeat(S)) return _reject(S, act, 'NOT_YOUR_TURN');
      if (type === 'skip') {
        _removeAct(S, act);
        S.turn++;
        _normalizeDrawTurn(S);
        return { state: S, accepted: true };
      }
      var rawStroke = act.payload && act.payload.stroke;
      if (!rawStroke || typeof rawStroke !== 'object') return _reject(S, act, 'INVALID_STROKE');
      var probe = {
        id: rawStroke.id,
        seat: seat,
        turn: rawStroke.turn,
        color: rawStroke.color,
        width: rawStroke.width,
        points: rawStroke.points
      };
      if (rawStroke.id === undefined || rawStroke.id === null || rawStroke.id === '') probe.id = 's' + S.gameNo + '-' + S.turn;
      var vs = validateStroke(probe, S);
      if (!vs.ok) return _reject(S, act, vs.error || 'INVALID_STROKE');
      if (rawStroke.seat !== undefined && Number(rawStroke.seat) !== seat) return _reject(S, act, 'INVALID_STROKE');
      _removeAct(S, act);
      S.strokes.push(vs.stroke);
      S.turn++;
      _normalizeDrawTurn(S);
      return { state: S, accepted: true };
    }

    if (type === 'vote') {
      if (S.phase !== 'vote') return _reject(S, act, 'WRONG_PHASE');
      if (S.votes && S.votes[codeOf(seat)] != null) return _reject(S, act, 'ALREADY_VOTED');
      var target = act.payload ? act.payload.target : null;
      target = Number(target);
      if (!Number.isInteger(target) || target === seat || !isActive(S, target)) return _reject(S, act, 'INVALID_TARGET');
      _removeAct(S, act);
      if (!S.votes) S.votes = {};
      S.votes[codeOf(seat)] = target;
      var active = activeSeats(S);
      var allVoted = active.length > 0 && active.every(function (s) { return S.votes[codeOf(s)] != null; });
      if (allVoted) _resolveVote(S, ctx);
      return { state: S, accepted: true };
    }

    if (type === 'beginGuess') {
      if (S.phase !== 'observe') return _reject(S, act, 'WRONG_PHASE');
      if (seat !== S.fakeSeat) return _reject(S, act, 'NOT_FAKE');
      _removeAct(S, act);
      S.phase = 'guess';
      return { state: S, accepted: true };
    }

    if (type === 'guess') {
      if (S.phase !== 'guess') return _reject(S, act, 'WRONG_PHASE');
      if (seat !== S.fakeSeat) return _reject(S, act, 'NOT_FAKE');
      var answer = normalizeGuessAnswer(act.payload ? act.payload.answer : null);
      if (!answer) return _reject(S, act, 'INVALID_ANSWER');
      _removeAct(S, act);
      S.guess = answer;
      S.guessCorrect = answer === S.word;
      S.winner = S.guessCorrect ? 'fake' : 'artists';
      S.endReason = S.guessCorrect ? 'caught-guessed' : 'caught-wrong';
      S.phase = 'result';
      S.acts = {};
      return { state: S, accepted: true };
    }

    return _reject(S, act, 'INVALID_ACT');
  }

  function submitAct(S, seat, type, payload, at) {
    if (!S || !Number.isInteger(seat)) return { ok: false, error: 'INVALID_ACT' };
    if (!S.acts) S.acts = {};
    if (S.acts[codeOf(seat)]) return { ok: false, error: 'PENDING' };
    if (S.phase === 'waiting' || S.phase === 'result') return { ok: false, error: 'GAME_OVER' };
    if (S.order.indexOf(seat) < 0) return { ok: false, error: 'NOT_ACTIVE' };
    payload = payload || {};
    var normPayload = {};

    if (type === 'startVote') {
      if (seat !== 0) return { ok: false, error: 'NOT_HOST' };
      if (S.phase !== 'discuss') return { ok: false, error: 'WRONG_PHASE' };
    } else if (type === 'stroke' || type === 'skip') {
      if (!isActive(S, seat)) return { ok: false, error: 'NOT_ACTIVE' };
      if (S.phase !== 'draw') return { ok: false, error: 'WRONG_PHASE' };
      if (seat !== currentSeat(S)) return { ok: false, error: 'NOT_YOUR_TURN' };
      if (type === 'skip') {
        normPayload = {};
      } else {
        var raw = payload.stroke;
        if (!raw || typeof raw !== 'object') return { ok: false, error: 'INVALID_STROKE' };
        var probe = {
          id: raw.id != null && raw.id !== '' ? raw.id : 's' + S.gameNo + '-' + S.turn,
          seat: seat,
          turn: raw.turn != null ? raw.turn : S.turn,
          color: raw.color,
          width: raw.width,
          points: raw.points
        };
        if (raw.seat !== undefined && Number(raw.seat) !== seat) return { ok: false, error: 'INVALID_STROKE' };
        var vs = validateStroke(probe, S);
        if (!vs.ok) return { ok: false, error: vs.error || 'INVALID_STROKE' };
        normPayload = { stroke: vs.stroke };
      }
    } else if (type === 'vote') {
      if (!isActive(S, seat)) return { ok: false, error: 'NOT_ACTIVE' };
      if (S.phase !== 'vote') return { ok: false, error: 'WRONG_PHASE' };
      if (S.votes && S.votes[codeOf(seat)] != null) return { ok: false, error: 'ALREADY_VOTED' };
      var target = Number(payload.target);
      if (!Number.isInteger(target) || target === seat || !isActive(S, target)) return { ok: false, error: 'INVALID_TARGET' };
      normPayload = { target: target };
    } else if (type === 'beginGuess') {
      if (!isActive(S, seat)) return { ok: false, error: 'NOT_ACTIVE' };
      if (S.phase !== 'observe') return { ok: false, error: 'WRONG_PHASE' };
      if (seat !== S.fakeSeat) return { ok: false, error: 'NOT_FAKE' };
      normPayload = {};
    } else if (type === 'guess') {
      if (!isActive(S, seat)) return { ok: false, error: 'NOT_ACTIVE' };
      if (S.phase !== 'guess') return { ok: false, error: 'WRONG_PHASE' };
      if (seat !== S.fakeSeat) return { ok: false, error: 'NOT_FAKE' };
      var answer = normalizeGuessAnswer(payload.answer);
      if (!answer) return { ok: false, error: 'INVALID_ANSWER' };
      normPayload = { answer: answer };
    } else {
      return { ok: false, error: 'INVALID_ACT' };
    }

    var act = makeAct(seat, type, normPayload, at);
    S.acts[codeOf(seat)] = act;
    return { ok: true, act: clone(act) };
  }

  function makeAct(seat, type, payload, at) {
    at = Number(at);
    if (!isFinite(at) || at <= 0) at = Date.now();
    _actSeq = (_actSeq + 1) % 1000000;
    return {
      id: String(seat) + '-' + String(Math.floor(at)) + '-' + String(_actSeq),
      seat: seat,
      type: type,
      payload: payload || {},
      at: Math.floor(at)
    };
  }

  function hostTick(S, ctx) {
    if (!S || !S.acts) return false;
    var keys = Object.keys(S.acts).sort(function (a, b) { return Number(a) - Number(b); });
    var changed = false;
    for (var i = 0; i < keys.length; i++) {
      var act = S.acts[keys[i]];
      if (!act) continue;
      var res = applyAct(S, act, ctx || {});
      if (res.accepted) changed = true;
    }
    var before = S.phase + ':' + S.turn + ':' + JSON.stringify(S.votes || {});
    hostAdvance(S, ctx || {});
    if (S.phase + ':' + S.turn + ':' + JSON.stringify(S.votes || {}) !== before) changed = true;
    return changed;
  }

  function hostAdvance(S, ctx) {
    ctx = ctx || {};
    if (!S || !S.phase) return S;
    if (S.phase === 'waiting' || S.phase === 'result') return S;
    var active = activeSeats(S);
    if (active.length < 2) return S;
    if ((S.phase === 'observe' || S.phase === 'guess') && (S.departed || []).indexOf(S.fakeSeat) >= 0) {
      S.phase = 'result';
      S.winner = 'artists';
      S.endReason = 'fake-left';
      S.acts = {};
      return S;
    }
    if (S.phase === 'draw') {
      _normalizeDrawTurn(S);
      return S;
    }
    if (S.phase === 'vote') {
      var votes = S.votes || {};
      var allVoted = active.every(function (s) { return votes[codeOf(s)] != null; });
      if (allVoted) _resolveVote(S, ctx);
    }
    return S;
  }

  function markDeparted(S, seat, ctx) {
    ctx = ctx || {};
    if (!S || !Array.isArray(S.order)) return S;
    seat = Number(seat);
    if (S.order.indexOf(seat) < 0) return S;
    if (!Array.isArray(S.departed)) S.departed = [];
    if (S.departed.indexOf(seat) >= 0) return S;
    if (S.phase === 'waiting') return S;
    S.departed.push(seat);
    S.departed.sort(function (a, b) { return a - b; });
    if (S.acts) delete S.acts[codeOf(seat)];
    if (S.votes) delete S.votes[codeOf(seat)];
    if (S.phase === 'result') return S;

    // 伪画家中途离席：真画家直接获胜（任何进行中阶段）
    if (seat === S.fakeSeat) {
      S.phase = 'result';
      S.winner = 'artists';
      S.endReason = 'fake-left';
      S.guess = null;
      S.guessCorrect = null;
      S.acts = {};
      return S;
    }

    var active = activeSeats(S);
    if (active.length < 2) return S;

    if (S.phase === 'draw') {
      _normalizeDrawTurn(S);
    } else if (S.phase === 'vote') {
      hostAdvance(S, ctx);
    } else if (S.phase === 'observe' || S.phase === 'guess') {
      // 真画家离席不改变阶段，继续等待伪画家行动
    }
    return S;
  }

  function shouldAbort(S) {
    if (!S || !S.phase || S.phase === 'waiting' || S.phase === 'result') return false;
    return activeSeats(S).length < 2;
  }

  function toWaiting(S, opts) {
    opts = opts || {};
    var cat = opts.category;
    if (!validCategory(cat)) {
      if (S && S.phase === 'waiting') cat = S.pending && S.pending.category;
      else if (S) cat = S.category;
    }
    return createWaitingState({ gameNo: S ? S.gameNo : 0, category: cat });
  }

  /* ---------- 合并 ---------- */
  function copyMeta(out, remote) {
    if (!remote) return out;
    if (remote.rev !== undefined) out.rev = remote.rev;
    if (remote._ts !== undefined) out._ts = remote._ts;
    if (remote._pushId !== undefined) out._pushId = remote._pushId;
    return out;
  }
  function actNewer(a, b) {
    if (!a) return !!b;
    if (!b) return true;
    var aa = Number(a.at) || 0, ba = Number(b.at) || 0;
    if (aa !== ba) return aa > ba;
    var aid = String(a.id || ''), bid = String(b.id || '');
    if (aid !== bid) return aid > bid;
    return false;
  }
  function mergeActsMaps(a, b) {
    var out = {};
    var keys = {};
    Object.keys(a || {}).forEach(function (k) { keys[k] = true; });
    Object.keys(b || {}).forEach(function (k) { keys[k] = true; });
    Object.keys(keys).forEach(function (k) {
      var x = a && a[k], y = b && b[k];
      if (!x) { if (y) out[k] = clone(y); return; }
      if (!y) { out[k] = clone(x); return; }
      out[k] = clone(actNewer(x, y) ? x : y);
    });
    return out;
  }
  function actStillRelevant(remote, localState, act) {
    if (!remote || !act || remote.phase === 'waiting' || remote.phase === 'result') return false;
    var seat = act.seat;
    if (remote.acts && remote.acts[codeOf(seat)] && remote.acts[codeOf(seat)].id === act.id) return true;
    if (remote.phase !== localState.phase) return false;
    if (act.type === 'stroke' || act.type === 'skip') {
      if (remote.phase !== 'draw') return false;
      if (remote.turn !== localState.turn) return false;
      if (currentSeat(remote) !== seat) return false;
      return true;
    }
    if (act.type === 'vote') {
      if (remote.phase !== 'vote') return false;
      if (remote.votes && remote.votes[codeOf(seat)] != null) return false;
      return true;
    }
    if (act.type === 'startVote') {
      return remote.phase === 'discuss' && seat === 0;
    }
    if (act.type === 'beginGuess') {
      if (remote.phase !== 'observe') return false;
      return seat === remote.fakeSeat;
    }
    if (act.type === 'guess') {
      if (remote.phase !== 'guess') return false;
      return seat === remote.fakeSeat;
    }
    return false;
  }

  // 判断一条待处理动作相对当前状态是否仍然有效（房主合并时过滤已处理/过期动作）
  function actRelevantToState(S, act) {
    if (!S || !act || typeof act !== 'object') return false;
    if (!S.phase || S.phase === 'waiting' || S.phase === 'result') return false;
    var seat = Number(act.seat);
    if (!Number.isInteger(seat) || S.order.indexOf(seat) < 0) return false;
    var type = act.type;
    var payload = act.payload || {};
    if (type === 'startVote') return seat === 0 && S.phase === 'discuss';
    if (!isActive(S, seat)) return false;
    if (type === 'stroke' || type === 'skip') {
      if (S.phase !== 'draw' || currentSeat(S) !== seat) return false;
      if (type === 'skip') return true;
      var st = payload.stroke;
      if (!st || typeof st !== 'object') return false;
      if (Number(st.turn) !== S.turn) return false;
      if (st.seat !== undefined && Number(st.seat) !== seat) return false;
      return validateStroke(st, S).ok;
    }
    if (type === 'vote') {
      if (S.phase !== 'vote') return false;
      if (S.votes && S.votes[codeOf(seat)] != null) return false;
      var target = Number(payload.target);
      return Number.isInteger(target) && target !== seat && isActive(S, target);
    }
    if (type === 'beginGuess') return S.phase === 'observe' && seat === S.fakeSeat;
    if (type === 'guess') {
      return S.phase === 'guess' && seat === S.fakeSeat && !!normalizeGuessAnswer(payload.answer);
    }
    return false;
  }

  function mergeState(local, remote, opts) {
    opts = opts || {};
    if (!local && !remote) return null;
    if (!local) return clone(remote);
    if (!remote) return clone(local);
    var isHost = !!opts.isHost;
    var seat = opts.seat;
    var lw = local.phase === 'waiting';
    var rw = remote.phase === 'waiting';

    if (lw || rw) {
      if (lw && rw) {
        var baseW = isHost ? local : remote;
        var outW = createWaitingState({
          gameNo: Math.max(Number(local.gameNo) || 0, Number(remote.gameNo) || 0),
          category: baseW.pending && baseW.pending.category
        });
        if (remote.closed && !outW.closed) outW.closed = remote.closed;
        return copyMeta(outW, remote);
      }
      if (lw && !rw) {
        // 本地等待态、远端已开局：以远端对局为准，防止旧等待态覆盖
        return copyMeta(clone(remote), remote);
      }
      // 本地对局、远端等待态：
      // 成员以房主等待态为准（避免房主已回等候室时把旧对局推回去）；
      // 房主保留本地对局（旧等待快照不回退）。
      if (!isHost) {
        var outM = createWaitingState({
          gameNo: Number(remote.gameNo) || 0,
          category: remote.pending && remote.pending.category
        });
        if (remote.closed && !outM.closed) outM.closed = remote.closed;
        return copyMeta(outM, remote);
      }
      return copyMeta(clone(local), remote);
    }

    var lg = Number(local.gameNo) || 0;
    var rg = Number(remote.gameNo) || 0;
    if (lg !== rg) {
      var newer = lg > rg ? local : remote;
      var outG = clone(newer);
      outG.acts = clone(newer.acts || {});
      outG.departed = outG.departed || [];
      if (remote.closed && !outG.closed) outG.closed = remote.closed;
      return copyMeta(outG, remote);
    }

    var out;
    if (isHost) {
      out = clone(local);
      // 房主字段以本地为准；远端 acts 仅保留相对本地当前状态仍有效的动作，
      // 已被本机处理但远端快照里还残留的旧动作会被过滤掉，避免重复处理/写回。
      var candActs = mergeActsMaps(local.acts, remote.acts);
      var liveActs = {};
      Object.keys(candActs).forEach(function (k) {
        if (actRelevantToState(local, candActs[k])) liveActs[k] = clone(candActs[k]);
      });
      out.acts = liveActs;
      // departed 并集防漏
      var depSet = {};
      (local.departed || []).concat(remote.departed || []).forEach(function (s) { depSet[s] = true; });
      out.departed = Object.keys(depSet).map(Number).sort(function (a, b) { return a - b; });
    } else {
      out = clone(remote);
      var mergedActs = {};
      var ra = remote.acts || {};
      Object.keys(ra).forEach(function (k) {
        if (ra[k] && actRelevantToState(remote, ra[k])) mergedActs[k] = clone(ra[k]);
      });
      var la = local.acts || {};
      Object.keys(la).forEach(function (k) {
        var lact = la[k];
        if (!lact) return;
        if (!actStillRelevant(remote, local, lact)) return;
        var ract = remote.acts && remote.acts[k];
        if (seat !== undefined && lact.seat === seat) {
          if (!ract || actNewer(lact, ract)) mergedActs[k] = clone(lact);
        } else {
          var existing = mergedActs[k];
          if (!existing || actNewer(lact, existing)) mergedActs[k] = clone(lact);
        }
      });
      out.acts = mergedActs;
    }
    out.closed = out.closed || remote.closed || null;
    return copyMeta(out, remote);
  }

  /* ---------- 文案 ---------- */
  function nameOf(S, seat) {
    if (!S || !S.names) return '';
    return S.names[codeOf(seat)] || ('玩家' + (Number(seat) + 1));
  }
  function verdictText(S, bank) {
    if (!S) return '';
    var reason = S.endReason;
    if (reason === 'caught-guessed') return '被抓到了，却猜中了题目「' + S.word + '」，完美翻盘！';
    if (reason === 'caught-wrong') return '被识破，还猜错了题目（猜的是「' + (S.guess || '') + '」）。';
    if (reason === 'fake-left') return '伪画家中途离席，真画家直接获胜。';
    if (reason === 'not-caught') {
      var top = S.voteResult && S.voteResult.topSeat != null ? S.voteResult.topSeat : null;
      var nm = top != null ? nameOf(S, top) : '一名玩家';
      return '大家投出了 ' + nm + '，但伪画家另有其人。伪画家没有被大家识破，成功蒙混过关。';
    }
    return '最高票打平，无人被投出。伪画家没有被大家识破，成功蒙混过关。';
  }
  function resultTitle(S) {
    return S && S.winner === 'fake' ? '伪画家胜利' : '真画家胜利';
  }
  function resultSubtitle(S) {
    return S && S.winner === 'fake' ? '伪画家，成功蒙混过关！' : '真画家，识破了伪装！';
  }
  function resultBadge(S) {
    return S && S.winner === 'fake' ? 'FAKE ARTIST WINS' : 'REAL ARTISTS WIN';
  }
  function phaseLabel(SOrPhase) {
    var p = typeof SOrPhase === 'string' ? SOrPhase : (SOrPhase && SOrPhase.phase);
    return PHASE_LABELS[p] || '等候室';
  }
  function bannerText(S, seat) {
    var out = { label: PHASE_LABELS[S.phase] || '', title: '', sub: '' };
    var profile = profileInfo(S, seat);
    if (S.phase === 'waiting') {
      out.title = '房主选择本局主题';
      out.sub = '3~10 人 · 2 圈作画 · 找出伪画家';
    } else if (S.phase === 'draw') {
      var cur = currentSeat(S);
      if (cur === seat) {
        out.title = '轮到你了 · 一笔完成创作，确认后提交';
        out.sub = '轮到你了！请用一笔完成创作。';
      } else {
        out.title = '正在观看 ' + nameOf(S, cur) + ' 作画';
        out.sub = '你们之中有一个不知道题目的伪画家。';
      }
    } else if (S.phase === 'discuss') {
      out.title = '谁在假装知道？';
      out.sub = '仔细看看每一笔，谁在假装知道？';
    } else if (S.phase === 'vote') {
      out.title = '投票 · 找出伪画家';
      out.sub = '谁的画笔露出了破绽？';
    } else if (S.phase === 'observe') {
      if (myRole(S, seat) === 'fake') {
        out.title = '你被抓到了 · 还有翻盘机会：猜中题目';
        out.sub = '最后一次机会，记住这幅画。';
      } else {
        out.title = '抓到了！· 伪画家还能猜题翻盘';
        out.sub = '伪画家还有一次猜题翻盘机会。';
      }
    } else if (S.phase === 'guess') {
      out.title = '伪画家的最后翻盘机会';
      out.sub = '猜中题目即可翻盘，猜错则真画家获胜。';
    } else if (S.phase === 'result') {
      out.title = resultSubtitle(S);
      out.sub = resultTitle(S);
    }
    return out;
  }
  function profileInfo(S, seat) {
    return { role: myRole(S, seat), isFake: !!(S && S.fakeSeat === seat) };
  }
  function errorText(code) {
    return ERROR_TEXT[code] || '操作失败，请重试';
  }

  var FAGame = {
    SCHEMA: SCHEMA,
    ROUNDS: ROUNDS,
    MIN_PLAYERS: MIN_PLAYERS,
    MAX_PLAYERS: MAX_PLAYERS,
    VIEW_W: VIEW_W,
    VIEW_H: VIEW_H,
    COLORS: COLORS,
    WIDTHS: WIDTHS,
    DEFAULT_WIDTH: DEFAULT_WIDTH,
    MAX_STROKE_POINTS: MAX_STROKE_POINTS,
    MAX_TOTAL_POINTS: MAX_TOTAL_POINTS,
    MAX_STROKES: MAX_STROKES,
    CATEGORY_IDS: CATEGORY_IDS,
    CATEGORY_NAMES: CATEGORY_NAMES,
    DEFAULT_CATEGORY: DEFAULT_CATEGORY,
    MAX_GUESS_LENGTH: MAX_GUESS_LENGTH,
    HOST_FIELDS: HOST_FIELDS,
    ACT_TYPES: ACT_TYPES,
    PHASE_LABELS: PHASE_LABELS,

    normalizePending: normalizePending,
    createWaitingState: createWaitingState,
    createGame: createGame,
    createStroke: createStroke,
    validateStroke: validateStroke,
    normalizeGuessAnswer: normalizeGuessAnswer,
    applyAct: applyAct,
    submitAct: submitAct,
    makeAct: makeAct,
    hostTick: hostTick,
    hostAdvance: hostAdvance,
    actRelevantToState: actRelevantToState,
    markDeparted: markDeparted,
    shouldAbort: shouldAbort,
    toWaiting: toWaiting,
    mergeState: mergeState,
    startOffset: startOffset,
    seatAtTurn: seatAtTurn,
    currentSeat: currentSeat,
    activeSeats: activeSeats,
    eligibleVoters: eligibleVoters,
    isActive: isActive,
    roundInfo: roundInfo,
    roundTurnOrder: roundTurnOrder,
    myRole: myRole,
    seatColor: seatColor,
    isMyDrawTurn: isMyDrawTurn,
    hasActed: hasActed,
    canPickCategory: canPickCategory,
    canStartVote: canStartVote,
    canStart: canStart,
    nameOf: nameOf,
    verdictText: verdictText,
    resultTitle: resultTitle,
    resultSubtitle: resultSubtitle,
    resultBadge: resultBadge,
    phaseLabel: phaseLabel,
    bannerText: bannerText,
    errorText: errorText,
    validateName: validateName,
    categoryName: categoryName,
    normalizePoints: normalizePoints,
    clone: clone
  };

  root.FAGame = FAGame;
  if (typeof module !== 'undefined' && module.exports) module.exports = FAGame;
})(typeof window !== 'undefined' ? window : globalThis);
