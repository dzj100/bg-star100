/**
 * 迷你剧本杀 · 纯逻辑层（window.MMG）
 *
 * 设计要点：
 *  - 搜证阶段不请求网络：每轮线索由 state.seed 确定性洗牌后分配给座位，
 *    各端本地计算结果一致，翻牌只记在本地。
 *  - 线索默认仅持有者可见；持有者可通过 state.publicClues 选择公开或暂不公开，
 *    公开动作按 clueId + at 合并，直到复盘阶段才由 UI 统一展示全部线索。
 *  - 网络只同步极少量必要动作：ready（每阶段每人最多一次）、vote、公开线索切换、房主 advance。
 *  - 真相与结算不写入 state，由 votes + 剧本静态数据实时推导，避免投票竞态。
 */
(function (root) {
  'use strict';

  var SCHEMA = 1;
  var MAX_NAME = 12;
  var HOST_FIELDS = ['schema', 'scriptId', 'phase', 'claiming', 'step', 'seed', 'gameNo', 'startedAt', 'seats', 'roles', 'departed'];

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
    return {
      schema: SCHEMA,
      scriptId: script.id,
      phase: 'playing',
      claiming: true,
      step: 0,
      seed: s,
      gameNo: 1,
      startedAt: now || Date.now(),
      seats: names,
      roles: [],
      departed: {},
      ready: {},
      votes: {},
      publicClues: {},
      claims: {}
    };
  }

  function isClaiming(state) {
    return !!(state && state.claiming === true);
  }

  function claimEntry(state, roleId) {
    var map = (state && state.claims) || {};
    return map[roleId] || null;
  }

  function roleClaimSeat(state, script, roleId) {
    if (!state || !script || !roleOf(script, roleId)) return -1;
    var entry = claimEntry(state, roleId);
    if (!entry || entry.on !== true) return -1;
    var seat = Number(entry.by);
    if (!(seat >= 0 && seat < script.players)) return -1;
    return seat;
  }

  function claimedRoleOfSeat(state, script, seat) {
    if (!state || !script || seat === null || seat === undefined) return '';
    var mySeat = Number(seat);
    var roles = script.roles || [];
    for (var i = 0; i < roles.length; i++) {
      if (roleClaimSeat(state, script, roles[i].id) === mySeat) return roles[i].id;
    }
    return '';
  }

  function setRoleClaim(state, script, seat, roleId, on, now) {
    if (!state || !script || !isClaiming(state)) return state;
    if (seat === null || seat === undefined) return state;
    seat = Number(seat);
    if (!(seat >= 0 && seat < script.players)) return state;
    if (state.departed && state.departed[seat]) return state;
    if (!roleOf(script, roleId)) return state;
    on = !!on;
    var curSeat = roleClaimSeat(state, script, roleId);
    if (on) {
      if (curSeat === seat) return state;
      if (curSeat >= 0) return state;
    } else if (curSeat !== seat) {
      return state;
    }
    var ts = Number(now) || Date.now();
    var out = cloneState(state);
    out.claims = Object.assign({}, out.claims || {});
    function stampRole(rid, seatNo, flag) {
      var prev = out.claims[rid];
      var t = ts;
      if (prev) t = Math.max(t, (Number(prev.at) || 0) + 1);
      out.claims[rid] = { by: seatNo, on: flag, at: t };
    }
    if (on) {
      var oldRole = claimedRoleOfSeat(state, script, seat);
      if (oldRole && oldRole !== roleId) stampRole(oldRole, seat, false);
      stampRole(roleId, seat, true);
    } else {
      stampRole(roleId, seat, false);
    }
    return out;
  }

  function toggleRoleClaim(state, script, seat, roleId, now) {
    if (!state || !script || !isClaiming(state)) return state;
    if (roleClaimSeat(state, script, roleId) === Number(seat)) {
      return setRoleClaim(state, script, seat, roleId, false, now);
    }
    return setRoleClaim(state, script, seat, roleId, true, now);
  }

  function allRolesClaimed(state, script) {
    if (!state || !script || !isClaiming(state)) return false;
    var roles = script.roles || [];
    if (!roles.length) return false;
    var seen = {};
    for (var i = 0; i < roles.length; i++) {
      var seat = roleClaimSeat(state, script, roles[i].id);
      if (seat < 0 || seen[seat]) return false;
      seen[seat] = true;
    }
    return true;
  }

  function startReading(state, script) {
    if (!state || !script || !isClaiming(state)) return state;
    if (!allRolesClaimed(state, script)) return state;
    var n = script.players;
    var roles = [];
    for (var i = 0; i < n; i++) {
      var rid = claimedRoleOfSeat(state, script, i);
      if (!rid) return state;
      roles.push(rid);
    }
    var out = cloneState(state);
    out.claiming = false;
    out.roles = roles;
    return out;
  }

  function getClaimView(state, script, seat) {
    if (!state || !script || !isClaiming(state)) return null;
    var mySeat = seat === null || seat === undefined ? -1 : Number(seat);
    var canAct = mySeat >= 0 && !(state.departed && state.departed[mySeat]);
    var myRoleId = claimedRoleOfSeat(state, script, mySeat);
    var claimedCount = 0;
    var items = (script.roles || []).map(function (r) {
      var s = roleClaimSeat(state, script, r.id);
      if (s >= 0) claimedCount++;
      return {
        id: r.id,
        name: r.name,
        profession: r.profession || '',
        gender: r.gender || '',
        age: r.age || '',
        desc: r.desc || '',
        claimedBy: s >= 0 ? { seat: s, name: seatName(state, s) } : null,
        mine: s === mySeat && mySeat >= 0,
        canClaim: canAct && (s < 0 || s === mySeat)
      };
    });
    return {
      roles: items,
      myRoleId: myRoleId,
      myRoleName: myRoleId ? roleName(script, myRoleId) : '',
      claimedCount: claimedCount,
      total: items.length,
      allClaimed: allRolesClaimed(state, script)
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

  function isPublicMode(script) {
    return !!(script && script.searchMode === 'public');
  }

  /** 线索的持有座位；公开模式或找不到时返回 -1 */
  function clueOwnerSeat(state, script, clueId) {
    if (!state || !script || isPublicMode(script)) return -1;
    var c = clueById(script, clueId);
    if (!c) return -1;
    var round = Number(c.round) || 1;
    var hands = dealForRound(state, script, round);
    for (var s = 0; s < hands.length; s++) {
      if (hands[s].indexOf(clueId) >= 0) return s;
    }
    return -1;
  }

  function cluePublicEntry(state, clueId) {
    var map = (state && state.publicClues) || {};
    return map[clueId] || null;
  }

  /** 只有持有者自己的公开标记才生效 */
  function isCluePublic(state, script, clueId) {
    if (!state || !script || isPublicMode(script)) return false;
    var entry = cluePublicEntry(state, clueId);
    if (!entry || entry.on !== true) return false;
    var owner = clueOwnerSeat(state, script, clueId);
    return owner >= 0 && Number(entry.by) === owner;
  }

  /** 持有者切换线索公开状态；非法操作返回原 state 引用 */
  function setCluePublic(state, script, seat, clueId, on, now) {
    if (!state || !script || isPublicMode(script)) return state;
    if (seat === null || seat === undefined) return state;
    seat = Number(seat);
    if (clueOwnerSeat(state, script, clueId) !== seat) return state;
    on = !!on;
    if (isCluePublic(state, script, clueId) === on) return state;
    var prev = cluePublicEntry(state, clueId);
    var ts = Number(now) || Date.now();
    if (prev) ts = Math.max(ts, (Number(prev.at) || 0) + 1);
    var out = cloneState(state);
    out.publicClues = Object.assign({}, out.publicClues || {});
    out.publicClues[clueId] = { by: seat, on: on, at: ts };
    return out;
  }

  function toggleCluePublic(state, script, seat, clueId, now) {
    return setCluePublic(state, script, seat, clueId, !isCluePublic(state, script, clueId), now);
  }

  /**
   * 某座位在某轮可见的线索：
   *  - public 模式：全部线索；
   *  - deal 模式：已公开线索 + 自己尚未公开的线索；其他玩家的未公开线索不返回。
   */
  function getRoundCluesForSeat(state, script, round, seat) {
    var out = { round: round, mode: isPublicMode(script) ? 'public' : 'deal', publicCards: [], privateMine: [] };
    if (!script) return out;
    var list = roundClues(script, round);
    var mySeat = seat === null || seat === undefined ? -1 : Number(seat);
    if (out.mode === 'public') {
      list.forEach(function (c) {
        out.publicCards.push({
          clueId: c.id, title: c.title, location: c.location, text: c.text,
          round: round, ownerSeat: -1, ownerName: '', mine: false, isPublic: true
        });
      });
      return out;
    }
    var ownerByClue = {};
    var hands = dealForRound(state, script, round);
    hands.forEach(function (hand, s) {
      hand.forEach(function (id) { ownerByClue[id] = s; });
    });
    list.forEach(function (c) {
      var owner = ownerByClue[c.id];
      if (owner === undefined) return;
      var pub = isCluePublic(state, script, c.id);
      var item = {
        clueId: c.id, title: c.title, location: c.location, text: c.text,
        round: round, ownerSeat: owner, ownerName: seatName(state, owner),
        mine: owner === mySeat, isPublic: pub
      };
      if (pub) out.publicCards.push(item);
      else if (owner === mySeat) out.privateMine.push(item);
    });
    return out;
  }

  function getSearchView(state, script, seat, roundOverride) {
    var info = stepInfo(state, script);
    var round = Number(roundOverride) || 0;
    if (!round) {
      if (info.type !== 'search') return null;
      round = info.round;
    }
    var active = activeSeats(state);
    var total = roundClues(script, round).length;
    var myReady = isReady(state, seat);
    var readyCount = 0;
    active.forEach(function (s) { if (isReady(state, s)) readyCount++; });
    var view = {
      round: round,
      mode: isPublicMode(script) ? 'public' : 'deal',
      labels: ['第一轮', '第二轮', '第三轮'][round - 1] || ('第' + round + '轮'),
      total: total,
      myReady: myReady,
      readyCount: readyCount,
      activeCount: active.length,
      allReady: active.length > 0 && readyCount >= active.length
    };
    if (view.mode === 'public') {
      view.cards = roundClues(script, round).map(function (c) {
        return { clueId: c.id, title: c.title, location: c.location, text: c.text, owner: false, isPublic: true };
      });
      view.openCards = [];
      view.othersCount = 0;
      view.privateOthersCount = 0;
    } else {
      var hands = dealForRound(state, script, round);
      var mine = hands[seat] || [];
      view.cards = mine.map(function (id) {
        var c = clueById(script, id);
        return c ? {
          clueId: c.id, title: c.title, location: c.location, text: c.text,
          owner: true, isPublic: isCluePublic(state, script, c.id)
        } : null;
      }).filter(Boolean);
      var roundView = getRoundCluesForSeat(state, script, round, seat);
      view.openCards = roundView.publicCards.filter(function (item) { return !item.mine; });
      view.othersCount = 0;
      view.privateOthersCount = 0;
      hands.forEach(function (h, i) {
        if (i === seat) return;
        view.othersCount += h.length;
        h.forEach(function (id) {
          if (!isCluePublic(state, script, id)) view.privateOthersCount++;
        });
      });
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
    if (isClaiming(state)) return state;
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
    var solved = !!top && top === culpritId;
    var voters = active.map(function (s) {
      var v = votes[s] || null;
      var ownRole = roleIdOfSeat(state, s);
      var target = v ? v.target : '';
      var isCulprit = ownRole === culpritId;
      return {
        seat: s,
        name: seatName(state, s),
        roleId: ownRole,
        roleName: roleName(script, ownRole),
        voted: !!target,
        target: target,
        targetName: target ? roleName(script, target) : '',
        correct: target === culpritId,
        win: isCulprit ? !solved : target === culpritId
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
      solved: solved,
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
   * 动作字段 ready / votes / publicClues 按 at 取较新者，避免旧快照覆盖刚提交的动作。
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
      claiming: hostSrc.claiming === undefined ? false : !!hostSrc.claiming,
      step: Number(hostSrc.step) || 0,
      seed: Number(hostSrc.seed) || 0,
      gameNo: Number(hostSrc.gameNo) || 1,
      startedAt: Number(hostSrc.startedAt) || 0,
      seats: (hostSrc.seats || otherSrc.seats || []).slice(),
      roles: (hostSrc.roles || otherSrc.roles || []).slice(),
      departed: {},
      ready: mergeSeatMap(local.ready, remote.ready),
      votes: mergeSeatMap(local.votes, remote.votes),
      publicClues: mergeSeatMap(local.publicClues, remote.publicClues),
      claims: mergeSeatMap(local.claims, remote.claims)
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
    var maps = ['publicClues', 'claims'];
    for (var m = 0; m < maps.length; m++) {
      var mineMap = merged[maps[m]] || {};
      var remMap = remote[maps[m]] || {};
      var ids = Object.keys(mineMap);
      for (var j = 0; j < ids.length; j++) {
        var id = ids[j];
        var mineEntry = mineMap[id];
        if (!mineEntry || Number(mineEntry.by) !== Number(seat)) continue;
        var remEntry = remMap[id];
        if (!remEntry) return true;
        if ((Number(mineEntry.at) || 0) > (Number(remEntry.at) || 0)) return true;
      }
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
    isClaiming: isClaiming,
    claimEntry: claimEntry,
    roleClaimSeat: roleClaimSeat,
    claimedRoleOfSeat: claimedRoleOfSeat,
    setRoleClaim: setRoleClaim,
    toggleRoleClaim: toggleRoleClaim,
    allRolesClaimed: allRolesClaimed,
    startReading: startReading,
    getClaimView: getClaimView,
    normalizePending: normalizePending,
    canStart: canStart,
    roundClues: roundClues,
    dealSeed: dealSeed,
    dealForRound: dealForRound,
    clueById: clueById,
    isPublicMode: isPublicMode,
    clueOwnerSeat: clueOwnerSeat,
    isCluePublic: isCluePublic,
    setCluePublic: setCluePublic,
    toggleCluePublic: toggleCluePublic,
    getRoundCluesForSeat: getRoundCluesForSeat,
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
