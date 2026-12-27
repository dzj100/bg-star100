/**
 * 迷你剧本杀 · 纯逻辑层（window.MMG）
 *
 * 设计要点：
 *  - 搜证阶段不请求网络：每轮线索由 state.seed 确定性洗牌后分配给座位，
 *    各端本地计算结果一致，翻牌只记在本地。
 *  - 网络只同步极少量必要动作：ready（每阶段每人最多一次）、vote、房主 advance。
 *  - 进入讨论阶段后，该轮线索在 UI 上全部公开。
 *  - 真相与结算不写入 state，由 votes + 剧本静态数据实时推导，避免投票竞态。
 */
(function (root) {
  'use strict';

  var SCHEMA = 1;
  var MAX_NAME = 12;
  var HOST_FIELDS = ['schema', 'scriptId', 'phase', 'step', 'seed', 'gameNo', 'startedAt', 'seats', 'roles', 'departed'];

  function scripts() {
    return root.MMJ_SCRIPTS || [];
  }

  function getScript(id) {
    var list = scripts();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  function scriptsForCount(n) {
    n = Number(n) || 0;
    return scripts().filter(function (s) { return s.players === n; });
  }

  function autoPickScript(n) {
    var list = scriptsForCount(n);
    return list.length ? list[0] : null;
  }

  function roleOf(script, roleId) {
    if (!script) return null;
    for (var i = 0; i < script.roles.length; i++) {
      if (script.roles[i].id === roleId) return script.roles[i];
    }
    return null;
  }

  function roleName(script, roleId) {
    var r = roleOf(script, roleId);
    return r ? r.name : roleId;
  }

  /* ============================================================
     基础工具
     ============================================================ */

  function validateName(raw) {
    var s = String(raw == null ? '' : raw).replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
    if (!s) return '';
    if (s.length > MAX_NAME) return '';
    return s;
  }

  function hashStr(str) {
    var h = 2166136261 >>> 0;
    var s = String(str);
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    h ^= h >>> 16;
    h = Math.imul(h, 2246822507) >>> 0;
    h ^= h >>> 13;
    h = Math.imul(h, 3266489909) >>> 0;
    h ^= h >>> 16;
    return h >>> 0;
  }

  function mulberry32(seed) {
    var a = (Number(seed) >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffleCopy(arr, rand) {
    var out = arr.slice();
    for (var i = out.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = out[i]; out[i] = out[j]; out[j] = tmp;
    }
    return out;
  }

  function cloneState(s) {
    if (!s || typeof s !== 'object') return s;
    var out = {};
    Object.keys(s).forEach(function (k) {
      var v = s[k];
      if (Array.isArray(v)) out[k] = v.slice();
      else if (v && typeof v === 'object') out[k] = JSON.parse(JSON.stringify(v));
      else out[k] = v;
    });
    return out;
  }

  function stableStringify(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v);
    if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']';
    var keys = Object.keys(v).sort();
    return '{' + keys.map(function (k) { return JSON.stringify(k) + ':' + stableStringify(v[k]); }).join(',') + '}';
  }

  function sameValue(a, b) {
    return stableStringify(a === undefined ? null : a) === stableStringify(b === undefined ? null : b);
  }

  /* ============================================================
     流程
     ============================================================ */

  function isStory(script) {
    return !!(script && script.kind === 'story');
  }

  function flowOf(script) {
    if (!script) return [];
    var steps = [{ type: 'reading', key: 'reading', label: '读本', round: 0 }];
    if (isStory(script)) {
      steps.push({ type: 'discuss', key: 'discuss-1', label: '分享', round: 1 });
      steps.push({ type: 'reveal', key: 'reveal', label: '复盘', round: 0 });
      return steps;
    }
    var rounds = Math.max(1, Number(script.searchRounds) || 1);
    for (var r = 1; r <= rounds; r++) {
      steps.push({
        type: 'search',
        key: 'search-' + r,
        label: script.searchMode === 'public' ? '公开线索' : '搜证',
        round: r
      });
      steps.push({ type: 'discuss', key: 'discuss-' + r, label: '讨论', round: r });
    }
    steps.push({ type: 'vote', key: 'vote', label: '投票', round: 0 });
    steps.push({ type: 'reveal', key: 'reveal', label: '复盘', round: 0 });
    return steps;
  }

  function stepInfo(state, script) {
    if (!script || !state) return { type: 'reading', key: 'reading', label: '读本', round: 0 };
    var flow = flowOf(script);
    var idx = Math.max(0, Math.min(flow.length - 1, Number(state.step) || 0));
    return flow[idx];
  }

  function stepCount(script) {
    return flowOf(script).length;
  }

  function isFinalStep(state, script) {
    if (!script) return false;
    return (Number(state && state.step) || 0) >= flowOf(script).length - 1;
  }

  /* ============================================================
     开局 / 角色 / 等待室
     ============================================================ */

  function createGameState(script, seats, seed, now) {
    if (!script) throw new Error('script required');
    var names = (seats || []).map(function (n) { return String(n || ''); });
    var n = script.players;
    while (names.length < n) names.push('玩家' + (names.length + 1));
    names = names.slice(0, n);
    var s = (Number(seed) >>> 0) || (hashStr(script.id + ':' + (now || Date.now())) >>> 0) || 123456789;
    var rand = mulberry32(hashStr('roles:' + script.id + ':' + s));
    var roleIds = shuffleCopy(script.roles.map(function (r) { return r.id; }), rand);
    return {
      schema: SCHEMA,
      scriptId: script.id,
      phase: 'playing',
      step: 0,
      seed: s,
      gameNo: 1,
      startedAt: now || Date.now(),
      seats: names,
      roles: roleIds,
      departed: {},
      ready: {},
      votes: {}
    };
  }

  function normalizePending(cur, patch) {
    var src = (cur && typeof cur === 'object') ? cur : {};
    var p = (patch && typeof patch === 'object') ? patch : {};
    var id = p.scriptId !== undefined ? p.scriptId : src.scriptId;
    id = id ? String(id) : '';
    if (id && !getScript(id)) id = '';
    return { scriptId: id };
  }

  function canStart(script, seatCount, pendingScriptId) {
    if (!script) return false;
    if (seatCount !== script.players) return false;
    if (pendingScriptId && pendingScriptId !== script.id) return false;
    return script.players >= 3 && script.players <= 6;
  }

  /* ============================================================
     搜证（本地确定性分配）
     ============================================================ */

  function roundClues(script, round) {
    return (script && script.clues ? script.clues : []).filter(function (c) {
      return (Number(c.round) || 1) === round;
    });
  }

  function dealSeed(state, script, round) {
    return 'deal:' + (state.seed || 0) + ':' + script.id + ':' + (state.gameNo || 1) + ':' + round;
  }

  /** 返回每个座位的线索 id 数组；同 state 在所有端结果一致 */
  function dealForRound(state, script, round) {
    var clues = roundClues(script, round);
    var n = (state.seats || []).length || script.players;
    var per = Math.max(1, Number(script.cluesPerPlayer) || 1);
    var hands = [];
    for (var i = 0; i < n; i++) hands.push([]);
    if (!clues.length) return hands;
    var shuffled = shuffleCopy(clues, mulberry32(hashStr(dealSeed(state, script, round))));
    var slots = [];
    for (var k = 0; k < per; k++) {
      for (var s = 0; s < n; s++) slots.push(s);
    }
    for (var c = 0; c < shuffled.length; c++) {
      var seat = c < slots.length ? slots[c] : (c % n);
      hands[seat].push(shuffled[c].id);
    }
    return hands;
  }

  function clueById(script, id) {
    var list = script && script.clues ? script.clues : [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function getSearchView(state, script, seat) {
    var info = stepInfo(state, script);
    if (info.type !== 'search') return null;
    var round = info.round;
    var active = activeSeats(state);
    var total = roundClues(script, round).length;
    var myReady = isReady(state, seat);
    var readyCount = 0;
    active.forEach(function (s) { if (isReady(state, s)) readyCount++; });
    var view = {
      round: round,
      mode: script.searchMode === 'public' ? 'public' : 'deal',
      labels: ['第一轮', '第二轮', '第三轮'][round - 1] || ('第' + round + '轮'),
      total: total,
      myReady: myReady,
      readyCount: readyCount,
      activeCount: active.length,
      allReady: active.length > 0 && readyCount >= active.length
    };
    if (view.mode === 'public') {
      view.cards = roundClues(script, round).map(function (c) {
        return { clueId: c.id, title: c.title, location: c.location, text: c.text, owner: false };
      });
      view.othersCount = 0;
    } else {
      var hands = dealForRound(state, script, round);
      var mine = hands[seat] || [];
      view.cards = mine.map(function (id) {
        var c = clueById(script, id);
        return c ? { clueId: c.id, title: c.title, location: c.location, text: c.text, owner: true } : null;
      }).filter(Boolean);
      view.othersCount = 0;
      hands.forEach(function (h, i) { if (i !== seat) view.othersCount += h.length; });
    }
    return view;
  }

  function clueKey(state, round, clueId) {
    return 'mj:flip:' + (state.scriptId || '') + ':' + (state.gameNo || 1) + ':' + (state.seed || 0) + ':' + round + ':' + clueId;
  }

  /* ============================================================
     座位 / ready / 投票 / 推进
     ============================================================ */

  function activeSeats(state) {
    var out = [];
    if (!state || !Array.isArray(state.seats)) return out;
    var dep = state.departed || {};
    for (var i = 0; i < state.seats.length; i++) {
      if (!dep[i]) out.push(i);
    }
    return out;
  }

  function seatName(state, seat) {
    if (!state || !state.seats) return '座位 ' + ((Number(seat) || 0) + 1);
    return state.seats[seat] || ('座位 ' + ((Number(seat) || 0) + 1));
  }

  function roleIdOfSeat(state, seat) {
    if (!state || !Array.isArray(state.roles)) return '';
    return state.roles[seat] || '';
  }

  function isReady(state, seat, step) {
    var r = state && state.ready && state.ready[seat];
    if (!r) return false;
    var cur = step === undefined ? (Number(state.step) || 0) : step;
    return Number(r.step) === cur;
  }

  function markReady(state, seat, now) {
    var out = cloneState(state);
    out.ready = Object.assign({}, out.ready || {});
    out.ready[seat] = { step: Number(state.step) || 0, at: now || Date.now() };
    return out;
  }

  function readyCount(state, step) {
    var cur = step === undefined ? (Number(state && state.step) || 0) : step;
    var n = 0;
    activeSeats(state).forEach(function (s) { if (isReady(state, s, cur)) n++; });
    return n;
  }

  function allReady(state, step) {
    var active = activeSeats(state);
    if (!active.length) return false;
    var cur = step === undefined ? (Number(state && state.step) || 0) : step;
    return active.every(function (s) { return isReady(state, s, cur); });
  }

  function submitVote(state, seat, targetRoleId, now) {
    var out = cloneState(state);
    out.votes = Object.assign({}, out.votes || {});
    out.votes[seat] = { target: String(targetRoleId || ''), at: now || Date.now() };
    return out;
  }

  function activeVotes(state) {
    var votes = (state && state.votes) || {};
    var out = {};
    activeSeats(state).forEach(function (s) {
      if (votes[s] && votes[s].target) out[s] = votes[s];
    });
    return out;
  }

  function votedCount(state) {
    return Object.keys(activeVotes(state)).length;
  }

  function allVoted(state) {
    var active = activeSeats(state);
    return active.length > 0 && votedCount(state) >= active.length;
  }

  function markDeparted(state, seat) {
    var out = cloneState(state);
    out.departed = Object.assign({}, out.departed || {});
    out.departed[seat] = true;
    return out;
  }

  function advance(state) {
    var out = cloneState(state);
    var maxStep = stepCount(getScript(state.scriptId)) - 1;
    out.step = Math.min(Math.max(0, (Number(state.step) || 0) + 1), Math.max(0, maxStep));
    return out;
  }

  /* ============================================================
     结算（由 votes 实时计算，不写入 state）
     ============================================================ */

  function resultInfo(state, script) {
    if (!script) return null;
    var votes = activeVotes(state);
    var active = activeSeats(state);
    var tally = {};
    script.roles.forEach(function (r) { tally[r.id] = 0; });
    active.forEach(function (s) {
      var v = votes[s];
      if (v && tally[v.target] !== undefined) tally[v.target]++;
    });
    var top = null, topCount = -1, tie = false;
    script.roles.forEach(function (r) {
      var c = tally[r.id] || 0;
      if (c > topCount) { top = r.id; topCount = c; tie = false; }
      else if (c === topCount && c > 0) { tie = true; }
    });
    if (topCount <= 0) { top = null; topCount = 0; }
    var culpritId = script.truth && script.truth.culpritId;
    var voters = active.map(function (s) {
      var v = votes[s] || null;
      var ownRole = roleIdOfSeat(state, s);
      var target = v ? v.target : '';
      return {
        seat: s,
        name: seatName(state, s),
        roleId: ownRole,
        roleName: roleName(script, ownRole),
        voted: !!target,
        target: target,
        targetName: target ? roleName(script, target) : '',
        correct: target === culpritId
      };
    });
    var correctCount = voters.filter(function (x) { return x.correct; }).length;
    var topRole = top ? roleOf(script, top) : null;
    return {
      culpritId: culpritId,
      culpritName: roleName(script, culpritId),
      accident: !!(script.truth && script.truth.accident),
      tally: tally,
      top: top,
      topName: topRole ? topRole.name : '',
      topCount: topCount,
      tie: tie,
      solved: !!top && top === culpritId,
      voters: voters,
      correctCount: correctCount,
      totalVoters: active.length,
      votedCount: Object.keys(votes).length,
      allVoted: allVoted(state)
    };
  }

  /* ============================================================
     状态合并（联机 hooks 使用）
     ============================================================ */

  function mergeSeatMap(a, b) {
    var out = {};
    var am = (a && typeof a === 'object') ? a : {};
    var bm = (b && typeof b === 'object') ? b : {};
    var keys = {};
    Object.keys(am).forEach(function (k) { keys[k] = true; });
    Object.keys(bm).forEach(function (k) { keys[k] = true; });
    Object.keys(keys).forEach(function (k) {
      var x = am[k] || null;
      var y = bm[k] || null;
      if (!x) { out[k] = y; return; }
      if (!y) { out[k] = x; return; }
      var xa = Number(x.at) || 0;
      var ya = Number(y.at) || 0;
      if (xa >= ya) out[k] = x; else out[k] = y;
    });
    return out;
  }

  /**
   * 主机字段以权威端为准（房主本地 / 成员远端）；
   * 成员动作字段 ready / votes 按 at 取较新者，避免旧快照覆盖刚提交的动作。
   */
  function mergeState(local, remote, ctx) {
    var isHost = !!(ctx && ctx.isHost);
    if (!local) return remote ? cloneState(remote) : local;
    if (!remote) return cloneState(local);
    if (isHost && !local.phase && remote.phase) return cloneState(remote);
    if (!isHost && local.phase && !remote.phase) return cloneState(local);

    var hostSrc = isHost ? local : remote;
    var otherSrc = isHost ? remote : local;
    var out = {
      schema: SCHEMA,
      scriptId: hostSrc.scriptId || otherSrc.scriptId || local.scriptId || remote.scriptId || '',
      phase: 'playing',
      step: Number(hostSrc.step) || 0,
      seed: Number(hostSrc.seed) || 0,
      gameNo: Number(hostSrc.gameNo) || 1,
      startedAt: Number(hostSrc.startedAt) || 0,
      seats: (hostSrc.seats || otherSrc.seats || []).slice(),
      roles: (hostSrc.roles || otherSrc.roles || []).slice(),
      departed: {},
      ready: mergeSeatMap(local.ready, remote.ready),
      votes: mergeSeatMap(local.votes, remote.votes)
    };
    var depA = local.departed || {};
    var depB = remote.departed || {};
    Object.keys(depA).forEach(function (k) { if (depA[k]) out.departed[k] = true; });
    Object.keys(depB).forEach(function (k) { if (depB[k]) out.departed[k] = true; });
    return out;
  }

  function checkHostDrift(local, remote) {
    if (!local || !remote || !local.phase) return false;
    for (var i = 0; i < HOST_FIELDS.length; i++) {
      var k = HOST_FIELDS[i];
      if (k === 'schema') continue;
      if (!sameValue(local[k], remote[k])) return true;
    }
    return false;
  }

  function checkOwnMismatch(merged, remote, seat) {
    if (!merged || !remote || seat === null || seat === undefined) return false;
    var keys = ['ready', 'votes'];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var mine = merged[k] && merged[k][seat];
      var rem = remote[k] && remote[k][seat];
      if (!mine) continue;
      if (!rem) return true;
      if ((Number(mine.at) || 0) > (Number(rem.at) || 0)) return true;
    }
    return false;
  }

  var api = {
    SCHEMA: SCHEMA,
    MAX_NAME: MAX_NAME,
    HOST_FIELDS: HOST_FIELDS,
    scripts: scripts,
    getScript: getScript,
    scriptsForCount: scriptsForCount,
    autoPickScript: autoPickScript,
    roleOf: roleOf,
    roleName: roleName,
    validateName: validateName,
    hashStr: hashStr,
    mulberry32: mulberry32,
    shuffleCopy: shuffleCopy,
    cloneState: cloneState,
    stableStringify: stableStringify,
    sameValue: sameValue,
    isStory: isStory,
    flowOf: flowOf,
    stepInfo: stepInfo,
    stepCount: stepCount,
    isFinalStep: isFinalStep,
    createGameState: createGameState,
    normalizePending: normalizePending,
    canStart: canStart,
    roundClues: roundClues,
    dealSeed: dealSeed,
    dealForRound: dealForRound,
    clueById: clueById,
    getSearchView: getSearchView,
    clueKey: clueKey,
    activeSeats: activeSeats,
    seatName: seatName,
    roleIdOfSeat: roleIdOfSeat,
    isReady: isReady,
    markReady: markReady,
    readyCount: readyCount,
    allReady: allReady,
    submitVote: submitVote,
    activeVotes: activeVotes,
    votedCount: votedCount,
    allVoted: allVoted,
    markDeparted: markDeparted,
    advance: advance,
    resultInfo: resultInfo,
    mergeSeatMap: mergeSeatMap,
    mergeState: mergeState,
    checkHostDrift: checkHostDrift,
    checkOwnMismatch: checkOwnMismatch
  };

  root.MMG = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
