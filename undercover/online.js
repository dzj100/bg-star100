/* 谁是卧底 · 联机控制器 */
(function () {
  'use strict';

  const MIN_PLAYERS = 4;
  const MAX_PLAYERS = 10;
  const TIMEOUT_GRACE_MS = 3000;
  const ALL_VOTED_GRACE_MS = 2500;
  const ALL_READY_GRACE_MS = 800;
  const SESSION_KEY = 'undercover-online';
  const NAME_KEY = 'undercover-name';
  const HIDE_KEY = 'undercover-hide-word';
  const TRACK_ROUND_KEY = 'undercover-track-round';

  let roomCode = null;
  let mySeat = null;
  let myName = '';
  let isHost = false;
  let game = null;
  let roomStatus = 'waiting';
  let closed = true;
  let leaving = false;
  let tickTimer = null;
  let lastRenderSig = '';
  let toastTimer = null;
  let allReadySince = 0;
  let allVotedSince = 0;
  let lastAutoAt = 0;
  let pendingReady = false;
  let pendingVote = null;
  let voteSubmitting = false;
  let voteQueued = null;
  let roomEpoch = 0;
  const actionLocks = {};
  let submittingClue = false;
  let hideWord = false;
  let draftClue = '';
  let draftKey = '';
  let lastPhase = null;
  let lastRound = null;
  let netOnline = true;
  let commitTail = Promise.resolve();
  let _activeMutation = null;
  const _mutatingLocals = new WeakSet();
  let _leaveMessage = '';
  let roomCache = {};
  let roomConfigSig = '';
  let gameBodyMode = '';
  let gameBodyEls = {};
  let lastResultHtml = '';
  let seatHistoryOpen = false;
  let seatHistoryScope = '';

  const sync = OnlineSDK.createSyncController({
    roomClient: ONLINE_NET.room,
    sessionKey: SESSION_KEY,
    logTag: '[undercover]',
    pollMs: 2500,
    resubMs: 2000,
    retryMs: [200, 500, 1000],
    staleTsMs: 3000,
    waitingDebounceMs: 160,
    pushAttempts: 12,
    hooks: {
      getState: function () { return game; },
      mergeState: function (local, remote) { return mergeStates(local, remote); },
      beforeWaitingPush: function (last, remote, ctx) {
        if (ctx && ctx.isHost && remote && remote.phase && remote.phase !== 'waiting') {
          return { ok: false, state: remote };
        }
        return null;
      },
      statusFor: function (state, currentStatus) {
        if (!state) return currentStatus;
        if (state.closed) return 'finished';
        if (!state.phase || state.phase === 'waiting') return 'waiting';
        return 'playing';
      },
      isWaitingPush: function (state, status) {
        return status === 'waiting' || !state || !state.phase || state.phase === 'waiting';
      },
      onSetup: function (info) {
        roomEpoch++;
        roomCode = info.code;
        mySeat = Number(info.seat);
        myName = info.name || '';
        isHost = !!info.isHost;
        roomStatus = info.status || 'waiting';
        game = (info.row && info.row.state) || null;
        closed = false;
        leaving = false;
        netOnline = true;
        lastRenderSig = '';
        lastPhase = null;
        lastRound = null;
        pendingReady = false;
        pendingVote = null;
        voteSubmitting = false;
        voteQueued = null;
        submittingClue = false;
        draftClue = '';
        draftKey = '';
        allReadySince = 0;
        allVotedSince = 0;
        lastAutoAt = 0;
        _leaveMessage = '';
        commitTail = Promise.resolve();
        _activeMutation = null;
        resetRenderCaches();
        hideBoot();
        showScreen('room');
        updateNetBanner();
        startTick();
        if (!info.row || !info.row.state) renderAll(true);
      },
      onWaiting: function (row, info) {
        if (closed || !roomCode) return;
        roomStatus = 'waiting';
        if (row && row.state) game = row.state;
        if (info && (info.reset || info.statusChanged)) {
          lastPhase = null;
          lastRound = null;
          pendingReady = false;
          pendingVote = null;
          draftClue = '';
          draftKey = '';
        }
        renderAll(!!(info && (info.reset || info.statusChanged)));
      },
      onWaitingSaved: function (row, pending, nextState) {
        if (closed || !roomCode) return;
        roomStatus = 'waiting';
        if (nextState) game = nextState;
        else if (row && row.state) game = row.state;
        renderAll(false);
      },
      onState: function (merged, meta) {
        if (closed || !roomCode) return;
        if (meta && meta.status) roomStatus = meta.status;
        applyGameState(merged, null);
      },
      onClosed: function (reason) {
        var msg = (reason === 'left') ? _leaveMessage : '房间已解散';
        _leaveMessage = '';
        cleanupRoom(msg);
      },
      onNet: function (online) {
        netOnline = !!online;
        updateNetBanner();
      },
      onSeatLeft: function () {
        if (closed || !roomCode) return;
        renderAll(false);
      },
      onPushApplied: function (state, status) {
        if (closed || !roomCode) return;
        if (status) roomStatus = status;
        applyGameState(state, null);
      },
      onStarted: function () {
        if (closed || !roomCode) return;
        renderAll(true);
      },
      onBeforeLeave: function (ctx) {
        if (ctx && ctx.wasHost) noteGameEnd('left');
      },
      makeClosedFallbackState: function () {
        var st = UCGame.newState(Date.now());
        st.cfg = UCGame.normalizeConfig({}, getLib());
        return st;
      },
      onTeardown: function () {
        _activeMutation = null;
      },
      getPending: function (state) {
        var cfg = state && (state.cfg || state.pending);
        return UCGame.normalizeConfig(cfg || {}, getLib());
      },
      normalizePending: function (cur, patch) {
        return UCGame.normalizeConfig(Object.assign({}, cur || {}, patch || {}), getLib());
      },
      makeWaitingState: function (pending, rev, seat) {
        return makeWaitingState(pending, rev, seat);
      },
    },
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  function init() {
    hideWord = safeGet(HIDE_KEY) === '1';
    bindGlobalUI();
    const params = new URLSearchParams(location.search);
    const urlRoom = (params.get('room') || '').replace(/\D/g, '').slice(0, 4);
    if (urlRoom && $('#inputJoinCode')) $('#inputJoinCode').value = urlRoom;
    const savedName = safeGet(NAME_KEY) || '';
    if (savedName && $('#inputName')) $('#inputName').value = savedName;
    if (urlRoom) renderLanding(); else renderHome();
    hideBoot();
    tryRestoreSession(true).then(function (restored) {
      if (!restored) {
        if (urlRoom) renderLanding(); else renderHome();
      }
    });
  }

  /* ---------------- 基础工具 ---------------- */

  function $(id) {
    return document.getElementById(String(id).replace(/^#/, ''));
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }

  function safeSet(key, val) {
    try { localStorage.setItem(key, val); } catch (e) {}
  }

  function safeRemove(key) {
    try { localStorage.removeItem(key); } catch (e) {}
  }

  function toast(msg, ms) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, ms || 2200);
  }

  function hideBoot() {
    var boot = $('#boot');
    if (boot) boot.classList.add('hidden');
    var app = $('#app');
    if (app) app.classList.remove('hidden');
  }

  function showScreen(name) {
    var map = { home: 'screenHome', landing: 'screenLanding', room: 'screenRoom', game: 'screenGame' };
    Object.keys(map).forEach(function (k) {
      var el = $(map[k]);
      if (el) el.classList.toggle('active', k === name);
    });
  }

  async function withBusy(btn, text, fn) {
    if (!btn) return fn();
    var oldText = btn.textContent;
    var wasDisabled = btn.disabled;
    btn.disabled = true;
    btn.textContent = text;
    try {
      return await fn();
    } finally {
      btn.disabled = wasDisabled;
      btn.textContent = oldText;
    }
  }

  function runLocked(name, fn) {
    if (actionLocks[name]) return Promise.resolve(false);
    var token = {};
    actionLocks[name] = token;
    function release() {
      if (actionLocks[name] === token) delete actionLocks[name];
    }
    var out;
    try {
      out = fn();
    } catch (e) {
      release();
      return Promise.reject(e);
    }
    return Promise.resolve(out).then(function (v) { release(); return v; }, function (e) { release(); throw e; });
  }

  function getLib() {
    if (window.UC_WORDS && Array.isArray(window.UC_WORDS.pairs) && window.UC_WORDS.pairs.length) {
      return window.UC_WORDS;
    }
    return { categories: { food: '美食饮品' }, pairs: [['苹果', '梨', 'food'], ['牛奶', '豆浆', 'food'], ['猫', '狗', 'food'], ['太阳', '月亮', 'food']] };
  }

  function readName() {
    var el = $('#inputName');
    var name = ((el && el.value) || '').trim().replace(/\s+/g, ' ').slice(0, 12);
    if (!name) {
      toast('请输入昵称');
      if (el) el.focus();
      return '';
    }
    safeSet(NAME_KEY, name);
    myName = name;
    return name;
  }

  function readJoinCode() {
    var el = $('#inputJoinCode');
    var code = ((el && el.value) || '').replace(/\D/g, '').slice(0, 4);
    if (el) el.value = code;
    if (code.length !== 4) {
      toast('请输入 4 位房间号');
      if (el) el.focus();
      return '';
    }
    return code;
  }

  function readSavedSession() {
    try {
      var raw = safeGet(SESSION_KEY);
      if (!raw) return null;
      var s = JSON.parse(raw);
      if (!s || !s.room || typeof s.seat !== 'number') {
        safeRemove(SESSION_KEY);
        return null;
      }
      return s;
    } catch (e) {
      safeRemove(SESSION_KEY);
      return null;
    }
  }

  /* ---------------- 入口大厅 ---------------- */

  function renderHome() {
    showScreen('home');
    lastRenderSig = '';
    updateNetBanner();
  }

  function renderLanding() {
    showScreen('landing');
    var nameEl = $('#inputName');
    if (nameEl && !nameEl.value) nameEl.value = myName || safeGet(NAME_KEY) || '';
    var hint = $('#landingHint');
    if (hint) hint.textContent = '';
    var resumeBtn = $('#btnResume');
    if (resumeBtn) {
      var s = readSavedSession();
      if (s && s.room) {
        resumeBtn.classList.remove('hidden');
        resumeBtn.textContent = '继续上局 · 房间 ' + s.room;
      } else {
        resumeBtn.classList.add('hidden');
      }
    }
    lastRenderSig = '';
    updateNetBanner();
  }

  function createRoom() {
    return runLocked('createRoom', createRoomRun);
  }

  async function createRoomRun() {
    var name = readName();
    if (!name) return;
    var btn = $('#btnCreateRoom');
    await withBusy(btn, '创建中…', async function () {
      try {
        var pending = UCGame.normalizeConfig({}, getLib());
        var state = makeWaitingState(pending, 1, 0);
        var code = await ONLINE_NET.room.createRoom(name, state, 'waiting');
        var row = {
          id: ONLINE_NET.room.fullId(code),
          host_name: name,
          status: 'waiting',
          seats: [{ name: name, seatIndex: 0 }],
          state: state
        };
        sync.enterRoom({
          code: code,
          seat: 0,
          isHost: true,
          name: name,
          status: 'waiting',
          row: row,
          initial: 'waiting'
        });
        toast('房间已创建，把房间号发给朋友');
      } catch (e) {
        console.warn('[undercover] create failed', e);
        toast((e && e.message) || '创建房间失败');
      }
    });
  }

  function joinRoom() {
    return runLocked('joinRoom', joinRoomRun);
  }

  async function joinRoomRun() {
    var name = readName();
    if (!name) return;
    var code = readJoinCode();
    if (!code) return;
    var btn = $('#btnJoinRoom');
    await withBusy(btn, '加入中…', async function () {
      try {
        var res = await ONLINE_NET.room.joinRoom(code, name);
        var row = res.room || {};
        var hostSeat = (row.state && typeof row.state.hostSeat === 'number') ? row.state.hostSeat : 0;
        var status = row.status === 'playing' ? 'playing' : (row.status === 'finished' ? 'finished' : 'waiting');
        sync.enterRoom({
          code: code,
          seat: res.seatIndex,
          isHost: Number(res.seatIndex) === Number(hostSeat),
          name: name,
          status: status,
          row: row,
          initial: status === 'waiting' ? 'waiting' : (row.state ? 'apply' : 'none')
        });
        toast('已加入房间');
      } catch (e) {
        console.warn('[undercover] join failed', e);
        toast((e && e.message) || '加入房间失败');
      }
    });
  }

  async function tryRestoreSession(silent) {
    if (!readSavedSession()) return false;
    var restored = false;
    try {
      restored = await sync.tryRestore();
    } catch (e) {
      console.warn('[undercover] restore failed', e);
    }
    if (restored) {
      toast('已恢复房间');
      return true;
    }
    if (!silent) toast('无法恢复上局房间');
    return false;
  }

  /* ---------------- 状态应用 / 同步桥接 ---------------- */

  function updateNetBanner() {
    var el = $('#netBanner');
    if (!el) return;
    el.classList.toggle('hidden', netOnline !== false || closed || !roomCode);
  }

  function applyGameState(st, row) {
    if (!st) return false;
    game = st;
    if (row && row.status) roomStatus = row.status;
    var prevRound = lastRound;
    var prevPhase = lastPhase;
    lastRound = st.round;
    lastPhase = st.phase;
    if (prevRound !== st.round || prevPhase !== st.phase) {
      allReadySince = 0;
      allVotedSince = 0;
      lastAutoAt = 0;
      if (prevPhase !== st.phase) {
        pendingReady = false;
        pendingVote = null;
      }
    }
    if (st.phase === 'deal' && Number(st.round) === 1) noteGameStart(st, row);
    if (st.phase === 'matchEnd') noteGameEnd('done');
    renderAll(true);
    return true;
  }

  function cleanupRoom(reason) {
    if (!roomCode && closed) {
      renderHome();
      return;
    }
    if (isHost) noteGameEnd('left');
    roomEpoch++;
    closed = true;
    stopTick();
    closeModal();
    safeRemove(SESSION_KEY);
    roomCode = null;
    mySeat = null;
    isHost = false;
    game = null;
    roomStatus = 'waiting';
    leaving = false;
    lastRenderSig = '';
    lastPhase = null;
    lastRound = null;
    pendingVote = null;
    pendingReady = false;
    voteSubmitting = false;
    voteQueued = null;
    submittingClue = false;
    draftClue = '';
    draftKey = '';
    allReadySince = 0;
    allVotedSince = 0;
    lastAutoAt = 0;
    _activeMutation = null;
    resetRenderCaches();
    updateNetBanner();
    renderHome();
    if (reason) toast(reason);
  }

  function resetRenderCaches() {
    roomCache = {};
    roomConfigSig = '';
    gameBodyMode = '';
    gameBodyEls = {};
    lastResultHtml = '';
    seatHistoryOpen = false;
    seatHistoryScope = '';
    var body = $('#gameBody');
    if (body) body.innerHTML = '';
    var status = $('#gameStatus');
    if (status) status.innerHTML = '';
  }

  function noteGameStart(st, row) {
    if (!isHost || !st || st.phase !== 'deal') return;
    var round = Number(st.round) || 1;
    var tr = null;
    try { tr = JSON.parse(safeGet(TRACK_ROUND_KEY) || 'null'); } catch (e) {}
    if (tr && tr.room === roomCode && Number(tr.round) >= round) return;
    safeSet(TRACK_ROUND_KEY, JSON.stringify({ room: roomCode, round: round, ts: Date.now() }));
    try {
      var count = row ? activeSeatRowsFrom(row).length : activeSeats().length;
      if (window.BG && typeof BG.onlineStart === 'function') BG.onlineStart(count);
    } catch (e) {}
  }

  function noteGameEnd(result) {
    var tr = null;
    try { tr = JSON.parse(safeGet(TRACK_ROUND_KEY) || 'null'); } catch (e) {}
    if (!tr || tr.room !== roomCode) return;
    safeRemove(TRACK_ROUND_KEY);
    try {
      var outcome = (result === 'left') ? 'left' : (result || 'done');
      if (window.BG && typeof BG.onlineEnd === 'function') BG.onlineEnd(outcome);
    } catch (e) {}
  }

  function makeWaitingState(pending, rev, seat) {
    var st = UCGame.newState(Date.now());
    st.cfg = UCGame.normalizeConfig(pending, getLib());
    st.phase = 'waiting';
    st.hostSeat = 0;
    st.closed = false;
    return sync.stamp(st, rev, { waiting: true, seat: seat });
  }

  function cloneState(st) {
    try { return JSON.parse(JSON.stringify(st || {})); } catch (e) { return Object.assign({}, st || {}); }
  }

  function applyActiveMutation(remote) {
    var ctx = _activeMutation;
    if (!ctx) return remote;
    var base = cloneState(remote);
    var changed;
    try {
      changed = ctx.mutator(base, { seats: sync.getSeats() });
    } catch (e) {
      console.error('[undercover] mutator failed', e);
      ctx.changed = false;
      return remote;
    }
    if (changed === false) {
      ctx.changed = false;
      return remote;
    }
    ctx.changed = true;
    base.updatedAt = Date.now();
    return base;
  }

  function mergeStates(local, remote) {
    if (_activeMutation && local && _mutatingLocals.has(local)) {
      var out = applyActiveMutation(remote);
      if (out && out !== remote) _mutatingLocals.add(out);
      return out;
    }
    return remote || local;
  }

  function commit(mutator, opts) {
    var code = roomCode;
    var epoch = roomEpoch;
    var run = function () { return runCommit(mutator, code, epoch); };
    var p = commitTail.then(run, run);
    commitTail = p.then(function () {}, function () {});
    return p;
  }

  async function runCommit(mutator, code, epoch) {
    if (!code || closed || code !== roomCode || epoch !== roomEpoch) return false;
    var ctx = { mutator: mutator, changed: false };
    var stub = Object.assign({}, game || {});
    _mutatingLocals.add(stub);
    _activeMutation = ctx;
    var res = null;
    try {
      res = await sync.pushState(stub);
    } catch (e) {
      console.warn('[undercover] push failed', e);
    } finally {
      _activeMutation = null;
    }
    if (closed || code !== roomCode || epoch !== roomEpoch) return false;
    if (res && res.ok) return !!ctx.changed;
    toast('同步失败，请检查网络');
    return false;
  }

  /* ---------------- 座位派生 ---------------- */

  function activeSeatRowsFrom(row) {
    var arr = (row && Array.isArray(row.seats)) ? row.seats : [];
    var seen = {};
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      var s = arr[i];
      if (!s || s.seatIndex == null) continue;
      var n = Number(s.seatIndex);
      if (!Number.isInteger(n) || n < 0 || n >= MAX_PLAYERS || seen[n]) continue;
      seen[n] = 1;
      out.push({
        name: s.name || '玩家',
        joinedAt: s.joinedAt,
        seatIndex: n
      });
    }
    out.sort(function (a, b) { return a.seatIndex - b.seatIndex; });
    return out;
  }

  function activeSeatRows() {
    return activeSeatRowsFrom({ seats: sync.getSeats() });
  }

  function activeSeats() {
    return activeSeatRows().map(function (s) { return s.seatIndex; });
  }

  function activeFromRow(row) {
    return activeSeatRowsFrom(row).map(function (s) { return s.seatIndex; });
  }

  function isSeatActive(seat) {
    return activeSeats().indexOf(Number(seat)) >= 0;
  }

  function nameOf(seat) {
    var n = Number(seat);
    if (game && window.UCGame) {
      var p = UCGame.playerBySeat(game, n);
      if (p && p.name) return p.name;
    }
    var seats = activeSeatRows();
    for (var i = 0; i < seats.length; i++) {
      if (seats[i] && Number(seats[i].seatIndex) === n && seats[i].name) return seats[i].name;
    }
    return '#' + (n + 1);
  }

  /* ---------------- 渲染入口 ---------------- */

  function stateSig() {
    var seatList = sync.getSeats();
    var seatsSig = seatList.map(function (s) {
      return s.seatIndex + ':' + (s.name || '');
    }).join(',');
    if (!game) {
      return 'room|' + seatsSig + '|' + (roomStatus || '') + '|' + mySeat;
    }
    var cfg = cfgOf();
    return [
      game.rev, game.phase, game.round, game.cycle, mySeat, roomStatus, isHost ? 1 : 0,
      game.hostSeat == null ? '' : game.hostSeat,
      seatsSig,
      [cfg.rounds, cfg.blank ? 1 : 0, cfg.turnSeconds, cfg.category].join(','),
      hideWord ? 1 : 0,
      pendingReady ? 1 : 0,
      pendingVote ? (pendingVote.key + ':' + pendingVote.target) : '',
      game.roundResult ? String(game.roundResult.at || '') : '',
      game.phase === 'matchEnd' ? 'end' : ''
    ].join('|');
  }

  function renderAll(force) {
    hideBoot();
    if (!roomCode) {
      renderHome();
      return;
    }
    var sig = stateSig();
    if (!force && sig === lastRenderSig) {
      updateLive();
      return;
    }
    lastRenderSig = sig;
    if (!game || !game.phase || game.phase === 'waiting') {
      showScreen('room');
      renderRoom();
      return;
    }
    showScreen('game');
    renderGameStatus();
    renderGameBody();
    updateLive();
  }

  function cfgOf() {
    return UCGame.normalizeConfig(game && game.cfg, getLib());
  }

  function setRoomHTML(key, el, html) {
    if (!el) return;
    if (roomCache[key] === html) return;
    roomCache[key] = html;
    el.innerHTML = html;
  }

  function setRoomText(key, el, text) {
    if (!el) return;
    if (roomCache[key] === text) return;
    roomCache[key] = text;
    el.textContent = text;
  }

  function renderRoom() {
    var code = roomCode || '----';
    setRoomText('code', $('#roomCode'), code);
    setRoomText('codeBig', $('#roomCodeBig'), code);
    setRoomText('inviteUrl', $('#inviteUrl'), roomCode ? inviteURL(roomCode) : '');

    var cfg = cfgOf();
    var hostSeat = Number(game && game.hostSeat != null ? game.hostSeat : 0);
    var seats = activeSeatRows();
    var seatMap = {};
    seats.forEach(function (s) { seatMap[s.seatIndex] = s; });

    var seatsHtml = '';
    for (var i = 0; i < MAX_PLAYERS; i++) {
      var s = seatMap[i];
      if (s) {
        var cls = 'seat' + (i === mySeat ? ' me' : '');
        var tag = '';
        if (i === hostSeat) tag = '<span class="badge badge-host">' + (i === mySeat ? '房主·你' : '房主') + '</span>';
        else if (i === mySeat) tag = '<span class="badge badge-you">你</span>';
        seatsHtml += '<div class="' + cls + '"><span class="seat-no">' + (i + 1) + '</span><span class="seat-name">' + esc(s.name) + '</span>' + (tag ? '<span class="seat-tags">' + tag + '</span>' : '') + '</div>';
      } else {
        seatsHtml += '<div class="seat empty"><span class="seat-no">' + (i + 1) + '</span><span class="seat-name">空位</span></div>';
      }
    }
    setRoomHTML('seats', $('#roomSeats'), seatsHtml);

    var n = seats.length;
    var hint = '';
    if (n < MIN_PLAYERS) hint = '还差 ' + (MIN_PLAYERS - n) + ' 人才能开局（至少 ' + MIN_PLAYERS + ' 人）';
    else if (isHost) hint = '人齐了，可以开始游戏；对局中无法加入新玩家';
    else hint = '等待房主开始游戏…';
    setRoomText('hint', $('#roomHint'), hint);

    var allocHtml;
    if (n < MIN_PLAYERS) {
      allocHtml = '当前 <b>' + n + '</b> / ' + MAX_PLAYERS + ' 人 · 4~6 人配置 <b>1 卧底</b>，7 人起 <b>2 卧底</b>';
    } else {
      var a = UCGame.allocationFor(n, cfg.blank);
      if (a.hiddenBlank) {
        allocHtml = '当前 <b>' + n + '</b> 人身份：<b>平民 ' + a.civ + '</b> · <b>卧底 ' + a.under + '</b>' +
          ' · <span class="mini-note">每局 1/3 概率卧底为白板，是否有词不公开</span>';
      } else {
        allocHtml = '当前 <b>' + n + '</b> 人身份：<b>平民 ' + a.civ + '</b> · <b>卧底 ' + a.under + '</b>' + (a.blank ? ' · <b>白板 ' + a.blank + '</b>' : '');
      }
    }
    setRoomHTML('alloc', $('#allocPreview'), allocHtml);

    var startBtn = $('#btnStartGame');
    var waitNote = $('#roomWaitNote');
    if (startBtn && waitNote) {
      var hideStart = !isHost;
      var startText = '';
      var canStart = n >= MIN_PLAYERS && n <= MAX_PLAYERS;
      if (isHost) {
        startText = n < MIN_PLAYERS ? ('还差 ' + (MIN_PLAYERS - n) + ' 人') : '开始游戏（' + n + ' 人）';
      }
      if (startBtn.classList.contains('hidden') !== hideStart) startBtn.classList.toggle('hidden', hideStart);
      if (waitNote.classList.contains('hidden') !== !hideStart) waitNote.classList.toggle('hidden', !hideStart);
      if (isHost) {
        if (startBtn.disabled !== !canStart) startBtn.disabled = !canStart;
        if (startBtn.textContent !== startText) startBtn.textContent = startText;
      }
    }

    setRoomText('cfgHint', $('#configHint'), isHost ? '房主可修改' : '只有房主能修改');
    renderRoomConfig(cfg);
  }

  function renderRoomConfig(cfg) {
    var el = $('#roomConfig');
    if (!el) return;
    var sig = [isHost ? 1 : 0, cfg.rounds, cfg.blank ? 1 : 0, cfg.turnSeconds, cfg.category].join('|');
    if (roomConfigSig === sig) return;
    roomConfigSig = sig;
    var lib = getLib();
    var cats = lib.categories || {};
    var counts = {};
    (lib.pairs || []).forEach(function (p) { if (p && p[2]) counts[p[2]] = (counts[p[2]] || 0) + 1; });
    var dis = isHost ? '' : ' disabled';

    function chips(key, options, cur) {
      return '<div class="seg">' + options.map(function (o) {
        return '<button type="button" class="chip' + (String(cur) === String(o[0]) ? ' on' : '') + '" data-cfg="' + key + '" data-val="' + esc(o[0]) + '"' + dis + '>' + esc(o[1]) + '</button>';
      }).join('') + '</div>';
    }

    var catOptions = '<option value="all">全部主题（' + (lib.pairs || []).length + ' 对）</option>' +
      Object.keys(cats).map(function (k) {
        return '<option value="' + esc(k) + '"' + (cfg.category === k ? ' selected' : '') + '>' + esc(cats[k]) + '（' + (counts[k] || 0) + ' 对）</option>';
      }).join('');

    el.innerHTML = '' +
      '<div class="cfg-row"><div class="cfg-label"><span>局数</span><small>打满后按总分排名</small></div>' +
        chips('rounds', UCGame.ROUND_OPTIONS.map(function (r) { return [r, r + ' 局']; }), cfg.rounds) +
      '</div>' +
      '<div class="cfg-row"><div class="cfg-label"><span>白板</span><small>4~5 人概率替代卧底，6 人起固定 1 名</small></div>' +
        chips('blank', [[1, '有白板'], [0, '无白板']], cfg.blank ? 1 : 0) +
      '</div>' +
      '<div class="cfg-row"><div class="cfg-label"><span>行动时限</span><small>每次描述 / 投票的倒计时</small></div>' +
        chips('turnSeconds', UCGame.TURN_OPTIONS.map(function (t) { return [t, t ? t + ' 秒' : '不限时']; }), cfg.turnSeconds) +
      '</div>' +
      '<div class="cfg-row"><div class="cfg-label"><span>词库主题</span><small>共 ' + (lib.pairs || []).length + ' 对词</small></div>' +
        '<select id="selCategory" class="cfg-select"' + dis + '>' + catOptions + '</select>' +
      '</div>' +
      '<p class="cfg-note">每局随机词对且不会重复；平民与卧底随机拿其中一边。4~6 人 1 卧底，7~10 人 2 卧底；4~5 人开启白板时，卧底位每局有 1/3 概率变为白板（67% 概率为带词卧底），是否有词不公开。</p>';
  }

  /* ---------------- 对局渲染 ---------------- */

  function phaseLabel(phase) {
    switch (phase) {
      case 'deal': return '准备';
      case 'describe': return '描述';
      case 'vote': return '投票';
      case 'pkDescribe': return 'PK 描述';
      case 'pkVote': return 'PK 投票';
      case 'roundResult': return '本局结算';
      case 'matchEnd': return '终局结算';
      default: return '对局';
    }
  }

  function roleBadge(role, cls) {
    var name = UCGame.ROLE_NAME[role] || '未知';
    var k = role === 'civilian' ? 'civ' : role === 'undercover' ? 'spy' : 'blank';
    return '<span class="badge badge-' + (cls || k) + '">' + name + '</span>';
  }

  function renderGameStatus() {
    if (!game) return;
    var label = phaseLabel(game.phase);
    var badge = $('#phaseBadge');
    if (badge && badge.textContent !== label) badge.textContent = label;
    var code = roomCode || '----';
    var codeEl = $('#gameRoomCode');
    if (codeEl && codeEl.textContent !== code) codeEl.textContent = code;

    var el = $('#gameStatus');
    if (!el) return;
    if (!el.querySelector('#statusMe')) {
      el.innerHTML = '' +
        '<div class="status-left">' +
          '<span class="badge badge-you" id="statusMe"></span>' +
          '<span class="badge badge-host hidden" id="statusHost">房主</span>' +
          '<span class="status-round" id="statusRound"></span>' +
          '<span class="status-meta" id="statusMeta"></span>' +
        '</div>' +
        '<div class="status-right"><div id="timerBadge" class="timer-badge hidden">--</div></div>';
    }
    var me = UCGame.playerBySeat(game, mySeat);
    var meText = me ? me.name : '我';
    var meEl = $('#statusMe');
    if (meEl && meEl.textContent !== meText) meEl.textContent = meText;
    var hostEl = $('#statusHost');
    if (hostEl) {
      var hostHidden = hostEl.classList.contains('hidden');
      if (hostHidden !== !isHost) hostEl.classList.toggle('hidden', !isHost);
    }
    var aliveCount = game.players.filter(function (p) { return p.alive; }).length;
    var roundText = '第 ' + game.round + '/' + cfgOf().rounds + ' 局';
    var roundEl = $('#statusRound');
    if (roundEl && roundEl.textContent !== roundText) roundEl.textContent = roundText;
    var metaText = '存活 ' + aliveCount + ' 人';
    var metaEl = $('#statusMeta');
    if (metaEl && metaEl.textContent !== metaText) metaEl.textContent = metaText;
  }

  function currentDraftKey() {
    if (!game) return '';
    return [game.round, game.cycle, game.phase, UCGame.currentSpeaker(game), game.turnIdx, game.pk ? game.pk.turnIdx : 0].join('|');
  }

  function voteKey() {
    if (!game || !game.vote) return '';
    return [game.round, game.cycle, game.phase, game.vote.kind, game.vote.startedAt, (game.vote.candidates || []).join(',')].join('|');
  }

  function effectiveVoteTarget() {
    if (!game || !game.vote) return null;
    var v = game.vote.votes && game.vote.votes[mySeat];
    if (v) return Number(v.target);
    if (pendingVote && pendingVote.key === voteKey()) return pendingVote.target;
    return null;
  }

  function wordCardHTML(bare) {
    var p = UCGame.playerBySeat(game, mySeat);
    if (!p) return '';
    var over = game.phase === 'roundResult' || game.phase === 'matchEnd';
    var isBlank = p.role === 'blank';
    var masked = !over && hideWord;
    var label, valueClass = 'word-value', sub = '';
    if (over) {
      label = '你的身份已公开';
      if (isBlank) { valueClass += ' masked-none'; sub = '白板卡：本局没有词。'; }
      else sub = '本局你拿到的词。';
    } else if (p.alive === false) {
      label = '你已出局 · 旁观';
      sub = '你的身份已经公开，继续旁观本局。';
    } else if (game.phase === 'deal') {
      label = '你的暗号';
      sub = isBlank ? '你是白板：没有词，听别人的描述蒙混过关。' : '记住它，但别让旁边的人看到。';
    } else {
      label = '你的暗号';
      sub = isBlank ? '你是白板：没有词，靠听别人描述猜词并隐藏自己。' : '你不知道自己是平民还是卧底——用描述藏好身份，揪出异类。';
    }
    var display;
    if (masked) display = '· · ·';
    else if (isBlank) display = '白 板';
    else display = p.word || '—';
    var roleLine = '';
    if (over || p.alive === false || isBlank) {
      roleLine = '<div class="word-role-line">' + roleBadge(p.role) + (isBlank && !over ? '<span class="mini-note">你是白板，没有词</span>' : '') + '</div>';
    }
    var toggle = '';
    if (!over) {
      toggle = '<button type="button" class="btn-toggle-word" id="btnToggleWord">' + (hideWord ? '显示暗号' : '遮住暗号') + '</button>';
    }
    var cls = 'word-card' + (isBlank ? ' is-blank' : '') + (p.alive === false && !over ? ' is-dead' : '');
    var inner = '' +
        '<div class="word-head"><span class="word-label">' + esc(label) + '</span>' + toggle + '</div>' +
        '<div class="' + valueClass + (masked ? ' masked' : '') + '">' + esc(display) + '</div>' +
        roleLine +
        '<div class="word-sub">' + esc(sub) + '</div>';
    if (bare) return '<div class="table-word ' + cls + '">' + inner + '</div>';
    return '<section class="' + cls + ' card">' + inner + '</section>';
  }

  function cluesTimelineHTML(clues) {
    if (!clues || !clues.length) return '';
    var blocks = [];
    var cur = null;
    clues.forEach(function (c) {
      var label = c.pk ? ('第 ' + c.cycle + ' 轮 · PK 再描述') : ('第 ' + c.cycle + ' 轮描述');
      if (!cur || cur.label !== label) {
        cur = { label: label, items: [] };
        blocks.push(cur);
      }
      cur.items.push(c);
    });
    return blocks.map(function (b) {
      return '<div class="timeline-block">' +
        '<div class="timeline-head"><span>' + esc(b.label) + '</span></div>' +
        '<div class="clue-list">' + b.items.map(function (c) {
          return '<div class="clue-row' + (Number(c.seat) === Number(mySeat) ? ' me' : '') + (c.skipped ? ' skipped' : '') + '">' +
            '<span class="clue-name">' + esc(c.name) + '</span>' +
            '<span class="clue-text">' + esc(c.text) + '</span>' +
            '</div>';
        }).join('') + '</div>' +
      '</div>';
    }).join('');
  }

  function roundEventsHTML() {
    var items = (game.log || []).filter(function (l) { return l.type === 'tie' || l.type === 'elim' || l.type === 'end'; });
    if (!items.length) return '';
    return '<div class="clue-list">' + items.map(function (l) {
      return '<div class="event-row is-' + esc(l.type) + '">' + esc(l.text) + '</div>';
    }).join('') + '</div>';
  }

  function voteResultHTML(lv, title) {
    if (!lv) return '';
    var votersMap = (lv.voters && typeof lv.voters === 'object') ? lv.voters : null;
    var counts = lv.counts || {};
    var targets = Array.isArray(lv.targets) ? lv.targets.slice() : [];
    if (!targets.length) {
      targets = Object.keys(counts).map(Number).filter(function (n) { return isFinite(n); });
    }
    if (votersMap) {
      Object.keys(votersMap).forEach(function (k) {
        var n = Number(k);
        if (isFinite(n) && targets.indexOf(n) < 0) targets.push(n);
      });
    }
    targets = targets.map(Number).filter(function (n) { return isFinite(n); });
    targets.sort(function (a, b) { return a - b; });
    if (!targets.length) return '';
    var top = (lv.top || []).map(Number);
    var rows = targets.map(function (seat) {
      var voters = [];
      if (votersMap) {
        if (Array.isArray(votersMap[seat])) voters = votersMap[seat];
        else if (Array.isArray(votersMap[String(seat)])) voters = votersMap[String(seat)];
      }
      var count = votersMap ? voters.length : Number(counts[seat] != null ? counts[seat] : counts[String(seat)] || 0);
      var isTop = count > 0 && top.indexOf(seat) >= 0;
      var isMe = Number(seat) === Number(mySeat);
      var votersHtml;
      if (!votersMap) {
        votersHtml = '<span class="vr-none">未记录投票明细</span>';
      } else if (voters.length) {
        votersHtml = voters.map(function (vs) {
          var vMe = Number(vs) === Number(mySeat);
          return '<span class="vr-voter' + (vMe ? ' me' : '') + '">' + esc(nameOf(vs)) + '</span>';
        }).join('');
      } else {
        votersHtml = '<span class="vr-none">无人投票</span>';
      }
      return '<div class="vr-row' + (isTop ? ' is-top' : '') + (isMe ? ' me' : '') + (count ? '' : ' is-zero') + '">' +
        '<div class="vr-head">' +
          '<span class="vr-name">' + esc(nameOf(seat)) + (isMe ? ' <span class="mini-note">(你)</span>' : '') + '</span>' +
          '<span class="vr-count">' + count + ' 票</span>' +
        '</div>' +
        '<div class="vr-line"><span class="vr-label">投票者</span><span class="vr-voters">' + votersHtml + '</span></div>' +
      '</div>';
    }).join('');
    var isPk = lv.kind === 'pk';
    var label = title || ('第 ' + (lv.cycle || game.cycle) + ' 轮' + (isPk ? ' PK 投票结果' : '投票结果'));
    return '<section class="card phase-card vote-result-card">' +
      '<div class="section-title" style="margin-top:0">' + esc(label) + '</div>' +
      '<div class="vr-list">' + rows + '</div>' +
      (isPk ? '<p class="hint">平票 PK 投票：仅平票玩家可被投票。</p>' : '') +
    '</section>';
  }

  function dealHTML() {
    var info = UCGame.readyCount(game, activeSeats());
    var isReady = !!(game.ready && game.ready[mySeat]) || pendingReady;
    var me = UCGame.playerBySeat(game, mySeat);
    var canReady = me && isSeatActive(mySeat);
    var dots = '';
    game.players.forEach(function (p) {
      if (!isSeatActive(p.seat)) return;
      var on = !!(game.ready && game.ready[p.seat]);
      dots += '<span class="ready-chip' + (on ? ' on' : '') + '">' + (on ? '✓ ' : '') + esc(p.name) + '</span>';
    });
    return '' +
      '<section class="card phase-card">' +
        '<div class="phase-title">查看你的暗号</div>' +
        '<div class="phase-desc">每人会拿到一个词：平民拿到同一个词，卧底拿到相近但不同的词' + (cfgOf().blank ? '，白板没有词' : '') + '。非白板玩家不会知道自己是不是卧底，要靠描述藏好身份。</div>' +
        '<div class="ready-progress"><span>已准备</span><span><b>' + info.done + '</b> / ' + info.total + '</span></div>' +
        '<div class="ready-dots">' + dots + '</div>' +
        (canReady
          ? '<button type="button" class="btn btn-primary btn-block" id="btnReady"' + (isReady ? ' disabled' : '') + '>' + (isReady ? '已准备，等待其他人…' : '我记住了') + '</button>'
          : '<p class="muted">你不在本局玩家中，等待开局。</p>') +
        '<p class="hint">全部玩家点击「我记住了」后自动进入描述；超时未准备时房主可强制开始。</p>' +
        (isHost ? '<div class="host-tools"><button type="button" class="btn btn-ghost btn-sm" id="btnHostForceDescribe">强制开始描述</button></div>' : '') +
      '</section>';
  }

  function describeHTML() {
    var pk = game.phase === 'pkDescribe';
    var sp = UCGame.currentSpeaker(game);
    var spP = sp != null ? UCGame.playerBySeat(game, sp) : null;
    var spName = spP ? spP.name : (sp != null ? ('#' + (sp + 1)) : '—');
    var active = activeSeats();
    var spActive = sp != null && active.indexOf(sp) >= 0;
    var me = UCGame.playerBySeat(game, mySeat);
    var myAlive = !!(me && me.alive);
    var myActive = isSeatActive(mySeat);
    var isMyTurn = sp === mySeat && myAlive && myActive;

    if (draftKey !== currentDraftKey()) {
      draftKey = currentDraftKey();
      draftClue = '';
    }

    var pkHtml = '';
    if (pk && game.pk) {
      var candNames = (game.pk.candidates || []).map(function (s) { return esc(nameOf(s)); }).join('、');
      pkHtml = '<div class="pk-banner">平票 PK：' + candNames + ' 各再描述一次，不能重复之前的描述</div>';
    }

    var turnHtml = '';
    if (!spActive || sp == null) {
      turnHtml = '<div class="turn-line is-wait"><span class="turn-dot"></span><span>当前玩家已离开，即将自动跳过…</span></div>';
    } else if (isMyTurn) {
      turnHtml = '' +
        '<div class="turn-line is-mine"><span class="turn-dot"></span><span>轮到你描述了！</span></div>' +
        '<form id="clueForm" class="clue-form" autocomplete="off">' +
          '<input id="clueInput" maxlength="' + UCGame.CLUE_MAX_LEN + '" placeholder="用一句话描述你的词…">' +
          '<button type="submit" class="btn btn-primary" id="btnSubmitClue">提交</button>' +
        '</form>' +
        '<p class="hint">不能直接说出自己的词，也不能重复别人说过的描述（最多 ' + UCGame.CLUE_MAX_LEN + ' 字）。</p>';
    } else {
      turnHtml = '<div class="turn-line is-wait"><span class="turn-dot"></span><span>' +
        (myAlive ? ('等待 <b>' + esc(spName) + '</b> 描述…') : ('你已出局，等待 <b>' + esc(spName) + '</b> 描述…')) +
        '</span></div>';
    }

    var desc = pk
      ? '平票的玩家各再描述一次，然后由其余存活玩家在平票者中投票。'
      : (myAlive ? '依次描述自己的词；听清每个人的描述，判断谁拿到的词和你不一样。' : '你已出局，正在旁观本局。');

    return '' +
      '<section class="card phase-card">' +
        pkHtml +
        '<div class="phase-title">' + (pk ? 'PK 描述' : ('第 ' + game.cycle + ' 轮描述')) + '</div>' +
        '<div class="phase-desc">' + desc + '</div>' +
        turnHtml +
        (isHost ? '<div class="host-tools"><button type="button" class="btn btn-ghost btn-sm" id="btnHostSkip">跳过当前玩家</button></div>' : '') +
      '</section>';
  }

  function voteView() {
    var v = game && game.vote;
    if (!v) return null;
    var pk = v.kind === 'pk';
    var active = activeSeats();
    var t = UCGame.tally(game, active);
    var me = UCGame.playerBySeat(game, mySeat);
    var myAlive = !!(me && me.alive);
    var canVote = t.eligible.indexOf(Number(mySeat)) >= 0 && isSeatActive(mySeat);
    var targets = UCGame.voteTargets(game, mySeat);
    if (pk && (v.candidates || []).length && targets.indexOf(Number(mySeat)) >= 0) {
      targets = v.candidates.filter(function (s) { return s !== mySeat; });
    }
    var myTarget = effectiveVoteTarget();
    var pkNames = (v.candidates || []).map(function (s) { return esc(nameOf(s)); }).join('、');
    var desc;
    if (canVote && myTarget != null) {
      desc = '你已投给「' + esc(nameOf(myTarget)) + '」，本次投票不可修改。';
    } else if (canVote) {
      desc = pk
        ? '点击上方平票玩家头像，选择你最怀疑的人；提交前会二次确认。'
        : '点击上方其他玩家头像投票，提交前会二次确认。';
    } else if (pk && (v.candidates || []).indexOf(Number(mySeat)) >= 0) desc = '你处于平票 PK 中，等待其他存活玩家投票。';
    else if (!myAlive) desc = '你已出局，等待其他玩家投票。';
    else desc = '等待其他玩家投票…';
    return {
      v: v, pk: pk, active: active, t: t, me: me, myAlive: myAlive,
      canVote: canVote, targets: targets, myTarget: myTarget,
      pkNames: pkNames, desc: desc
    };
  }

  function voteHTML(view) {
    view = view || voteView();
    if (!view) {
      return '<section class="card phase-card"><div class="phase-title">投票</div><div class="phase-desc">正在准备投票…</div></section>';
    }
    var pk = view.pk;
    var pkHtml = pk ? '<div class="pk-banner">平票 PK 投票：只能投给 ' + view.pkNames + '</div>' : '';

    return '' +
      '<section class="card phase-card">' +
        pkHtml +
        '<div class="phase-title">' + (pk ? 'PK 投票' : '投票淘汰') + '</div>' +
        '<div class="phase-desc">' + view.desc + '</div>' +
        '<p class="hint">得票最高者出局并公开身份；平票者进入 PK 再描述一次，再次平票则本轮无人出局。</p>' +
        (isHost ? '<div class="host-tools"><button type="button" class="btn btn-ghost btn-sm" id="btnHostFinalize">提前结算投票</button></div>' : '') +
      '</section>';
  }

  function resultHTML() {
    var r = game.roundResult;
    if (!r) return '<section class="card phase-card"><div class="phase-title">结算中…</div></section>';
    var active = activeSeats();
    var isEnd = game.phase === 'matchEnd';
    var winnerTitle = r.winner === 'civilian' ? '平民胜利' : '卧底胜利';
    var players = (r.players || []).slice().sort(function (a, b) { return a.seat - b.seat; });

    var revealRows = players.map(function (p) {
      var isMe = Number(p.seat) === Number(mySeat);
      var left = active.indexOf(Number(p.seat)) < 0;
      return '<div class="reveal-row' + (isMe ? ' me' : '') + (p.alive ? '' : ' out') + '">' +
        '<span class="reveal-name">' + esc(p.name) + (isMe ? ' <span class="mini-note">(你)</span>' : '') + (left ? ' <span class="mini-note">已离开</span>' : '') + '</span>' +
        '<span class="reveal-tags">' + roleBadge(p.role) +
          '<span class="badge ' + (p.alive ? 'badge-alive' : 'badge-dead') + '">' + (p.alive ? '存活' : '出局') + '</span>' +
        '</span>' +
        '<span class="reveal-gain' + (p.gained ? '' : ' zero') + '">' + (p.gained > 0 ? '+' + p.gained : '0') + '</span>' +
        '<span class="reveal-score">' + (p.score || 0) + ' 分</span>' +
        '</div>';
    }).join('');

    var rank = UCGame.computeRanking(game.players);
    var rankRows = rank.map(function (p) {
      var isMe = Number(p.seat) === Number(mySeat);
      return '<div class="score-row' + (isMe ? ' me' : '') + (p.rank === 1 ? ' top1' : '') + '">' +
        '<span class="score-rank">' + (p.rank === 1 ? '1' : p.rank) + '</span>' +
        '<span class="score-name">' + esc(p.name) + (isMe ? ' <span class="mini-note">(你)</span>' : '') + '</span>' +
        '<span class="score-pts">' + p.score + ' 分</span>' +
        '</div>';
    }).join('');

    var champion = '';
    if (isEnd) {
      var top = rank.filter(function (p) { return p.rank === 1; });
      champion = '<div class="champion-line">🏆 本场冠军：' + top.map(function (p) { return esc(p.name); }).join('、') + '（' + (top[0] ? top[0].score : 0) + ' 分）</div>';
    }

    var historyHtml = '';
    if (isEnd && game.history && game.history.length > 1) {
      historyHtml = '<div class="section-title">各局回顾</div><div class="history-list">' + game.history.map(function (h) {
        return '<div class="history-row"><span>第 ' + h.round + ' 局</span><b>' + (h.winner === 'civilian' ? '平民胜' : '卧底胜') + '</b>' +
          '<span>平民词「' + esc(h.civWord) + '」 · 卧底词「' + esc(h.spyWord) + '」</span></div>';
      }).join('') + '</div>';
    }

    var actions = '';
    if (isEnd) {
      if (isHost) {
        actions = '<div class="result-actions">' +
          '<button type="button" class="btn btn-primary btn-block" id="btnNewMatch">再来一场（清零积分）</button>' +
          '<button type="button" class="btn btn-ghost btn-block" id="btnDisbandMatch">解散房间</button>' +
        '</div>';
      } else {
        actions = '<p class="waiting-note">等待房主再来一场，或点击右上角离开房间</p>';
      }
    } else {
      if (isHost) {
        if (active.length < MIN_PLAYERS) {
          actions = '<p class="waiting-note">当前只有 ' + active.length + ' 人，至少 ' + MIN_PLAYERS + ' 人才能开始下一局</p>';
        } else {
          actions = '<div class="result-actions"><button type="button" class="btn btn-primary btn-block" id="btnNextRound">开始第 ' + (game.round + 1) + ' 局</button></div>';
        }
      } else {
        actions = '<p class="waiting-note">等待房主开始下一局…</p>';
      }
    }

    var cluesHtml = (r.clues && r.clues.length)
      ? '<details class="clues-details"><summary>本局描述记录（' + r.clues.length + ' 条）</summary><div class="timeline">' + cluesTimelineHTML(r.clues) + '</div></details>'
      : '';
    var lastVoteHtml = '';
    if (r.lastVote) {
      var lv = r.lastVote;
      var lvTitle = '本局投票结果' + (lv.cycle ? '（第 ' + lv.cycle + ' 轮' + (lv.kind === 'pk' ? ' · PK' : '') + '）' : '');
      lastVoteHtml = voteResultHTML(lv, lvTitle);
    }

    return '' +
      '<section class="result-banner ' + (r.winner === 'civilian' ? 'civilian' : 'undercover') + '">' +
        '<div class="result-title">' + winnerTitle + '</div>' +
        '<div class="result-reason">第 ' + r.round + ' 局 · ' + esc(r.reason || '') + '</div>' +
        '<div class="result-words">' +
          '<div class="result-word"><small>平民词</small><b>' + esc(r.civWord) + '</b></div>' +
          '<div class="result-word is-spy"><small>卧底词</small><b>' + esc(r.spyWord) + '</b></div>' +
        '</div>' +
      '</section>' +
      (isEnd ? champion : '') +
      '<section class="card phase-card">' +
        '<div class="section-title" style="margin-top:0">身份揭晓</div>' +
        '<div class="reveal-head-row"><span class="reveal-name">玩家</span><span class="reveal-gain">本局</span><span class="reveal-score">总分</span></div>' +
        '<div class="reveal-list">' + revealRows + '</div>' +
        cluesHtml +
      '</section>' +
      lastVoteHtml +
      '<section class="card phase-card">' +
        '<div class="section-title" style="margin-top:0">' + (isEnd ? '最终积分榜' : '当前积分榜') + '</div>' +
        '<div class="score-list">' + rankRows + '</div>' +
      '</section>' +
      historyHtml +
      actions;
  }

  function htmlToElement(html) {
    var tpl = document.createElement('template');
    tpl.innerHTML = String(html == null ? '' : html).trim();
    return tpl.content.firstElementChild;
  }

  function restoreClueInput(el) {
    if (!el) return;
    var input = el.querySelector('#clueInput');
    if (input) input.value = draftClue;
  }

  function seatHistoryKey() {
    if (!game) return '';
    return [roomEpoch, game.round, game.roundStartedAt || 0].join('|');
  }

  function syncSeatHistoryScope() {
    var key = seatHistoryKey();
    if (key !== seatHistoryScope) {
      seatHistoryScope = key;
      seatHistoryOpen = false;
    }
  }

  function bindSeatHistory(el) {
    var d = el && el.querySelector ? el.querySelector('.seat-history') : null;
    if (!d) return;
    d.addEventListener('toggle', function () {
      var key = seatHistoryKey();
      if (key !== seatHistoryScope) seatHistoryScope = key;
      seatHistoryOpen = !!d.open;
    });
  }

  function roundSeatOrder() {
    var all = [];
    (game.players || []).forEach(function (p) {
      var s = Number(p.seat);
      if (all.indexOf(s) < 0) all.push(s);
    });
    var order = [];
    (game.turnOrder || []).forEach(function (s) {
      s = Number(s);
      if (all.indexOf(s) >= 0 && order.indexOf(s) < 0) order.push(s);
    });
    all.forEach(function (s) {
      if (order.indexOf(s) < 0) order.push(s);
    });
    return order;
  }

  function latestClueBySeat() {
    var map = {};
    (game.clues || []).forEach(function (c) {
      map[Number(c.seat)] = c;
    });
    return map;
  }

  const AVATAR_PALETTE = [
    ['#ffe1dc', '#bf3a37'],
    ['#fff0cc', '#8a5200'],
    ['#ddf5f0', '#0d7c73'],
    ['#e0f5e8', '#12784a'],
    ['#e7e9fb', '#4450a8'],
    ['#f3e5f7', '#7a4689'],
    ['#ffe8d6', '#a35a12'],
    ['#e3eefb', '#2b608f']
  ];

  function avatarStyleFor(p, seat) {
    var name = String(p.name || '');
    var hash = (Number(seat) || 0) * 7 + 17;
    for (var i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
    var c = AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
    return '--av-bg:' + c[0] + ';--av-fg:' + c[1];
  }

  function roundSeatsHTML() {
    var order = roundSeatOrder();
    if (!order.length) return '';
    var phase = game.phase;
    var active = activeSeats();
    var sp = (phase === 'describe' || phase === 'pkDescribe') ? UCGame.currentSpeaker(game) : null;
    var pkCand = null;
    if (phase === 'pkDescribe' && game.pk) pkCand = game.pk.candidates;
    else if (phase === 'pkVote' && game.vote) pkCand = game.vote.candidates;
    var latest = latestClueBySeat();
    var voteViewData = (phase === 'vote' || phase === 'pkVote') ? voteView() : null;

    function playerRow(seat, idx, side) {
      var p = UCGame.playerBySeat(game, seat);
      if (!p) return '';
      var nSeat = Number(seat);
      var isMe = nSeat === Number(mySeat);
      var isActive = active.indexOf(nSeat) >= 0;
      var isSpeaking = sp != null && Number(sp) === nSeat;
      var isReady = phase === 'deal' && !!(game.ready && game.ready[seat]);
      var isVoted = (phase === 'vote' || phase === 'pkVote') && !!(game.vote && game.vote.votes && game.vote.votes[seat]);
      var isPk = !!(pkCand && pkCand.indexOf(nSeat) >= 0);
      var canPick = !!(voteViewData && voteViewData.canVote && voteViewData.myTarget == null &&
        voteViewData.targets.indexOf(nSeat) >= 0);
      var isPicked = !!(voteViewData && voteViewData.myTarget != null && Number(voteViewData.myTarget) === nSeat);
      var rowCls = ['tp-row', side === 'left' ? 'is-left' : 'is-right'];
      if (isMe) rowCls.push('is-me');
      if (!p.alive) rowCls.push('is-dead');
      if (!isActive) rowCls.push('is-left-seat');
      if (isSpeaking) rowCls.push('is-speaking');
      if (isReady) rowCls.push('is-ready');
      if (isVoted) rowCls.push('is-voted');
      if (isPk) rowCls.push('is-pk');
      if (canPick) rowCls.push('is-pickable');
      if (isPicked) rowCls.push('is-picked');

      var tags = '';
      if (isReady) tags += '<span class="tp-tag is-ok">✓ 准备</span>';
      else if (isVoted) tags += '<span class="tp-tag is-ok">✓ 已投</span>';
      if (isPk) tags += '<span class="tp-tag is-pk">PK</span>';
      if (!p.alive) tags += '<span class="tp-tag is-role is-' + (p.role === 'civilian' ? 'civ' : p.role === 'undercover' ? 'spy' : 'blank') + '">' + (UCGame.ROLE_NAME[p.role] || '出局') + '</span>';

      var nameStr = String(p.name || '?');
      var chars = Array.from(nameStr);
      var avText = chars[0] || '?';
      var personInner = '<span class="tp-avatar-wrap">' +
          '<span class="tp-avatar" style="' + avatarStyleFor(p, seat) + '"><span class="tp-avatar-text">' + esc(avText) + '</span></span>' +
          '<span class="tp-order">' + (idx + 1) + '</span>' +
          (canPick ? '<span class="tp-vote-hint" aria-hidden="true">👆</span>' : '') +
          (isMe ? '<span class="tp-you">你</span>' : '') +
          (isPicked ? '<span class="tp-vote-pick">已投</span>' : '') +
        '</span>' +
        '<span class="tp-name" title="' + esc(nameStr) + '">' + esc(nameStr) + '</span>' +
        (tags ? '<span class="tp-tags">' + tags + '</span>' : '');
      var person = canPick
        ? '<button type="button" class="tp-person" data-vote-seat="' + nSeat + '">' + personInner + '</button>'
        : '<div class="tp-person">' + personInner + '</div>';

      var c = latest[seat];
      var bubbleCls = 'tp-bubble';
      var meta = '';
      var text;
      if (c) {
        if (isMe) bubbleCls += ' is-me';
        if (c.skipped) bubbleCls += ' is-skip';
        if ((phase === 'describe' || phase === 'pkDescribe') && Number(c.cycle) !== Number(game.cycle)) bubbleCls += ' is-past';
        meta = '<span class="tp-bubble-meta">' + (c.pk ? 'PK' : '第 ' + esc(c.cycle) + ' 轮') + '</span>';
        text = esc(c.text);
      } else {
        bubbleCls += ' is-empty';
        if (isMe) bubbleCls += ' is-me';
        if (!p.alive) text = '已出局';
        else if (!isActive) text = '已离开';
        else if (phase === 'deal') text = isReady ? '已准备' : (isMe ? '点击下方「我记住了」' : '正在看词…');
        else if (isSpeaking) text = isMe ? '轮到你描述了' : '正在输入描述…';
        else if (phase === 'describe' || phase === 'pkDescribe') text = '尚未描述';
        else text = '暂无发言';
      }
      var bubble = '<div class="' + bubbleCls + '">' + meta + '<span class="tp-bubble-text">' + text + '</span></div>';
      return '<div class="' + rowCls.join(' ') + '" data-seat="' + nSeat + '">' +
        (side === 'left' ? person + bubble : bubble + person) +
      '</div>';
    }

    var leftCount = Math.ceil(order.length / 2);
    var leftSeats = order.slice(0, leftCount);
    var rightSeats = order.slice(leftCount);
    var rows = '';
    for (var i = 0; i < leftCount; i++) {
      rows += playerRow(leftSeats[i], i, 'left');
      if (rightSeats[i] != null) rows += playerRow(rightSeats[i], leftCount + i, 'right');
      else rows += '<div class="tp-empty-cell" aria-hidden="true"></div>';
    }

    var history = '';
    if (game.clues && game.clues.length) {
      syncSeatHistoryScope();
      history = '<details class="seat-history"' + (seatHistoryOpen ? ' open' : '') + '>' +
        '<summary>查看全部发言记录（' + game.clues.length + ' 条）</summary>' +
        '<div class="timeline">' + cluesTimelineHTML(game.clues) + '</div>' +
      '</details>';
    }

    return '<section class="card seat-arena">' +
      '<div class="table-top">' + wordCardHTML(true) + '</div>' +
      '<div class="table-rows">' + rows + '</div>' +
      history +
    '</section>';
  }

  function applyGameBodyRegions(body, regions) {
    var wanted = {};
    regions.forEach(function (r) { wanted[r.key] = 1; });
    Object.keys(gameBodyEls).forEach(function (k) {
      if (wanted[k]) return;
      var entry = gameBodyEls[k];
      if (entry && entry.el && entry.el.parentNode) entry.el.parentNode.removeChild(entry.el);
      delete gameBodyEls[k];
    });

    var created = {};
    regions.forEach(function (r) {
      var entry = gameBodyEls[r.key];
      if (entry && entry.el && entry.html === r.html) return;
      var node = htmlToElement(r.html);
      if (!node) {
        if (entry) {
          if (entry.el && entry.el.parentNode) entry.el.parentNode.removeChild(entry.el);
          delete gameBodyEls[r.key];
        }
        return;
      }
      if (entry && entry.el && entry.el.parentNode) {
        entry.el.parentNode.replaceChild(node, entry.el);
        entry.el = node;
        entry.html = r.html;
      } else {
        gameBodyEls[r.key] = { el: node, html: r.html };
      }
      created[r.key] = true;
    });

    var cursor = body.firstChild;
    regions.forEach(function (r) {
      var entry = gameBodyEls[r.key];
      if (!entry) return;
      var el = entry.el;
      if (el === cursor) {
        cursor = cursor.nextSibling;
      } else {
        body.insertBefore(el, cursor || null);
      }
    });

    regions.forEach(function (r) {
      var entry = gameBodyEls[r.key];
      if (!entry) return;
      if (created[r.key] && typeof r.onMount === 'function') r.onMount(entry.el);
      if (typeof r.update === 'function') r.update(entry.el);
    });
  }

  function renderGameBody() {
    var body = $('#gameBody');
    if (!body || !game) return;
    if ((game.phase === 'vote' || game.phase === 'pkVote') && pendingVote && pendingVote.key !== voteKey()) {
      pendingVote = null;
    }
    var phase = game.phase;
    if (phase === 'roundResult' || phase === 'matchEnd') {
      var resultHtml = wordCardHTML() + resultHTML();
      if (gameBodyMode === 'result' && lastResultHtml === resultHtml) return;
      body.innerHTML = resultHtml;
      gameBodyMode = 'result';
      lastResultHtml = resultHtml;
      gameBodyEls = {};
      return;
    }
    if (gameBodyMode !== 'regions') {
      body.innerHTML = '';
      gameBodyMode = 'regions';
      lastResultHtml = '';
      gameBodyEls = {};
    }

    var regions = [];
    var seats = roundSeatsHTML();
    if (seats) regions.push({ key: 'seats', html: seats, onMount: bindSeatHistory });
    if (phase === 'deal') {
      regions.push({ key: 'deal', html: dealHTML() });
    } else if (phase === 'describe' || phase === 'pkDescribe') {
      regions.push({ key: 'describe', html: describeHTML(), onMount: restoreClueInput });
      if (game.lastVote && Number(game.lastVote.round) === Number(game.round)) {
        regions.push({ key: 'lastVote', html: voteResultHTML(game.lastVote) });
      }
      var ev = roundEventsHTML();
      if (ev) {
        regions.push({ key: 'events', html: '<section class="card"><div class="event-list">' + ev + '</div></section>' });
      }
    } else if (phase === 'vote' || phase === 'pkVote') {
      regions.push({ key: 'vote', html: voteHTML() });
      if (game.lastVote && Number(game.lastVote.round) === Number(game.round)) {
        regions.push({ key: 'lastVote', html: voteResultHTML(game.lastVote) });
      }
      var ev2 = roundEventsHTML();
      if (ev2) {
        regions.push({ key: 'events', html: '<section class="card"><div class="event-list">' + ev2 + '</div></section>' });
      }
    }
    applyGameBodyRegions(body, regions);
  }

  /* ---------------- 实时刷新 / 自动推进 ---------------- */

  function clockText(ms) {
    var total = Math.max(0, Math.ceil(ms / 1000));
    var m = Math.floor(total / 60);
    var s = total % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function updateLive() {
    if (!game) return;
    var now = Date.now();
    var timerEl = $('#timerBadge');
    var remain = null;
    if (game.phase === 'describe' || game.phase === 'pkDescribe') {
      if (game.turnDeadline) remain = game.turnDeadline - now;
    } else if (game.phase === 'vote' || game.phase === 'pkVote') {
      if (game.vote && game.vote.deadline) remain = game.vote.deadline - now;
    }
    if (timerEl) {
      if (remain === null) {
        if (!timerEl.classList.contains('hidden')) timerEl.classList.add('hidden');
        if (timerEl.classList.contains('warn')) timerEl.classList.remove('warn');
      } else {
        if (timerEl.classList.contains('hidden')) timerEl.classList.remove('hidden');
        var timerText = clockText(remain);
        if (timerEl.textContent !== timerText) timerEl.textContent = timerText;
        var isWarn = remain <= 10000;
        if (timerEl.classList.contains('warn') !== isWarn) timerEl.classList.toggle('warn', isWarn);
      }
    }
  }

  function startTick() {
    stopTick();
    tickTimer = setInterval(tick, 500);
  }

  function stopTick() {
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  }

  function tick() {
    if (closed || !roomCode || leaving) return;
    updateLive();
    maybeAuto();
  }

  function autoGate(now) {
    if (now - lastAutoAt < 1000) return false;
    lastAutoAt = now;
    return true;
  }

  function maybeAuto() {
    if (!game || closed || leaving || !window.UCGame) return;
    var now = Date.now();
    var active = activeSeats();

    if (game.phase === 'deal') {
      if (UCGame.allReady(game, active)) {
        if (!allReadySince) allReadySince = now;
        if (now - allReadySince >= ALL_READY_GRACE_MS) autoDescribe(now);
      } else {
        allReadySince = 0;
      }
      return;
    }

    if (game.phase === 'describe' || game.phase === 'pkDescribe') {
      var sp = UCGame.currentSpeaker(game);
      if (sp == null) {
        if (autoGate(now)) autoSkip(now, null, 'left');
        return;
      }
      if (active.indexOf(sp) < 0) {
        if (autoGate(now)) autoSkip(now, sp, 'left');
        return;
      }
      if (game.turnDeadline && now >= game.turnDeadline) {
        if (isHost || now >= game.turnDeadline + TIMEOUT_GRACE_MS) {
          if (autoGate(now)) autoSkip(now, sp, 'timeout');
        }
      }
      return;
    }

    if (game.phase === 'vote' || game.phase === 'pkVote') {
      if (!game.vote) return;
      var allV = UCGame.allVoted(game, active);
      if (allV) {
        if (!allVotedSince) allVotedSince = now;
        if (now - allVotedSince >= ALL_VOTED_GRACE_MS) autoFinalizeVote(now);
      } else {
        allVotedSince = 0;
      }
      if (!allV && game.vote.deadline && now >= game.vote.deadline) {
        if (isHost || now >= game.vote.deadline + TIMEOUT_GRACE_MS) autoFinalizeVote(now);
      }
    }
  }

  function autoDescribe(now) {
    if (!autoGate(now)) return;
    commit(function (s, row) {
      if (s.phase !== 'deal') return false;
      var active = activeFromRow(row);
      if (!UCGame.allReady(s, active)) return false;
      var r = UCGame.hostForceDescribe(s, active, Date.now());
      return r.ok;
    });
  }

  function autoSkip(now, seat, reason) {
    if (!autoGate(now)) return;
    commit(function (s, row) {
      if (s.phase !== 'describe' && s.phase !== 'pkDescribe') return false;
      var active = activeFromRow(row);
      var sp = UCGame.currentSpeaker(s);
      var t = Date.now();
      if (sp == null) {
        return UCGame.skipTurn(s, reason, t, active).ok;
      }
      if (seat != null && sp !== seat) return false;
      if (reason === 'left') {
        if (active.indexOf(sp) >= 0) return false;
      } else if (reason === 'timeout') {
        if (!s.turnDeadline || t < s.turnDeadline) return false;
        if (!isHost && t < s.turnDeadline + TIMEOUT_GRACE_MS) return false;
      }
      return UCGame.skipTurn(s, reason, t, active).ok;
    });
  }

  function autoFinalizeVote(now) {
    if (!autoGate(now)) return;
    commit(function (s, row) {
      if (s.phase !== 'vote' && s.phase !== 'pkVote') return false;
      if (!s.vote) return false;
      var active = activeFromRow(row);
      var t = Date.now();
      var allV = UCGame.allVoted(s, active);
      var deadlinePassed = !!(s.vote.deadline && t >= s.vote.deadline);
      if (!allV && !deadlinePassed) return false;
      if (!allV && deadlinePassed && !isHost && t < s.vote.deadline + TIMEOUT_GRACE_MS) return false;
      return UCGame.finalizeVote(s, t, active).ok;
    });
  }

  /* ---------------- 玩家操作 ---------------- */

  function startGame() {
    return runLocked('startGame', startGameRun);
  }

  async function startGameRun() {
    if (!isHost) return;
    var btn = $('#btnStartGame');
    await withBusy(btn, '开始中…', async function () {
      var pulled = await sync.pullNow();
      if (closed || !roomCode) return;
      if (!pulled) {
        toast('同步失败，请检查网络');
        return;
      }
      if (!game || (game.phase && game.phase !== 'waiting')) {
        toast('游戏已经开始');
        return;
      }
      var seats = activeSeatRows();
      if (seats.length < MIN_PLAYERS) {
        toast('至少需要 ' + MIN_PLAYERS + ' 人');
        return;
      }
      if (seats.length > MAX_PLAYERS) {
        toast('最多 ' + MAX_PLAYERS + ' 人');
        return;
      }
      var next = cloneState(game);
      var r = UCGame.startMatch(next, seats, getLib(), Date.now());
      if (!r.ok) {
        toast(r.error || '开局失败，请重试');
        return;
      }
      next.updatedAt = Date.now();
      var ok = await sync.startGame(next);
      if (!ok && !closed) toast('开局失败，请重试');
    });
  }

  function updateConfig(patch) {
    if (!isHost || !game || game.phase !== 'waiting') return;
    sync.setWaiting(patch || {}).then(function (ok) {
      if (!ok && !closed && roomCode) toast('设置同步失败，请重试');
    });
  }

  async function markReady() {
    if (!game || game.phase !== 'deal' || pendingReady) return;
    var epoch = roomEpoch;
    pendingReady = true;
    renderAll(true);
    var errMsg = '';
    var ok = await commit(function (s, row) {
      if (s.phase !== 'deal') return false;
      var active = activeFromRow(row);
      if (active.indexOf(Number(mySeat)) < 0) return false;
      var r = UCGame.markReady(s, mySeat, active, Date.now());
      if (!r.ok) { errMsg = r.error || ''; return false; }
      return true;
    });
    if (epoch !== roomEpoch) return;
    pendingReady = false;
    if (!ok) {
      if (errMsg) toast(errMsg);
      renderAll(true);
    }
  }

  async function submitClueAction() {
    if (!game || submittingClue) return;
    if (game.phase !== 'describe' && game.phase !== 'pkDescribe') return;
    if (UCGame.currentSpeaker(game) !== Number(mySeat)) {
      toast('还没轮到你描述');
      return;
    }
    var input = $('#clueInput');
    var text = input ? input.value : draftClue;
    draftClue = text;
    var pre = UCGame.validateClue(game, mySeat, text);
    if (!pre.ok) {
      toast(pre.error);
      if (input) input.focus();
      return;
    }
    var epoch = roomEpoch;
    submittingClue = true;
    var errMsg = '';
    var ok = await commit(function (s, row) {
      var r = UCGame.submitClue(s, Number(mySeat), text, Date.now(), activeFromRow(row));
      if (!r.ok) { errMsg = r.error || ''; return false; }
      return true;
    });
    if (epoch !== roomEpoch) return;
    submittingClue = false;
    if (ok) {
      draftClue = '';
      draftKey = '';
      renderAll(true);
    } else {
      if (errMsg) toast(errMsg);
      else toast('描述未提交，可能已进入下一阶段');
      renderAll(true);
    }
  }

  async function requestVote(target) {
    if (!game || (game.phase !== 'vote' && game.phase !== 'pkVote')) return;
    var view = voteView();
    if (!view || !view.canVote) return;
    var tgt = Number(target);
    if (view.targets.indexOf(tgt) < 0) return;
    var name = nameOf(tgt);
    if (view.myTarget != null) {
      if (Number(view.myTarget) === tgt) toast('你已投给「' + name + '」');
      else toast('投票已提交，不可修改');
      return;
    }
    var yes = await confirmDialog(
      '确认投票给「' + name + '」？',
      { title: '确认投票', okText: '确认投票' }
    );
    if (!yes) return;
    if (!game || (game.phase !== 'vote' && game.phase !== 'pkVote')) {
      toast('投票已截止');
      return;
    }
    var cur = voteView();
    if (!cur || !cur.canVote || cur.targets.indexOf(tgt) < 0) return;
    castVote(tgt);
  }

  function castVote(target) {
    if (!game || !game.vote) return;
    var tgt = Number(target);
    if (!isFinite(tgt)) return;
    var key = voteKey();
    pendingVote = { key: key, target: tgt };
    renderAll(true);
    if (voteSubmitting) {
      voteQueued = { key: key, target: tgt };
      return;
    }
    voteSubmitting = true;
    runVoteSubmit(key, tgt, roomEpoch);
  }

  async function runVoteSubmit(key, target, epoch) {
    try {
      while (true) {
        if (closed || epoch !== roomEpoch) return;
        var errMsg = '';
        var sentTarget = target;
        var ok = await commit(function (s, row) {
          if (s.phase !== 'vote' && s.phase !== 'pkVote') return false;
          var r = UCGame.castVote(s, Number(mySeat), Number(sentTarget), Date.now(), activeFromRow(row));
          if (!r.ok) { errMsg = r.error || ''; return false; }
          return true;
        });
        if (epoch !== roomEpoch || closed) return;
        var next = null;
        if (voteQueued && voteQueued.key === key) {
          next = voteQueued.target;
          voteQueued = null;
        }
        if (next != null && next !== sentTarget &&
            game && (game.phase === 'vote' || game.phase === 'pkVote') && voteKey() === key) {
          target = next;
          pendingVote = { key: key, target: next };
          renderAll(true);
          continue;
        }
        if (pendingVote && pendingVote.key === key) pendingVote = null;
        renderAll(true);
        if (!ok) {
          if (errMsg) toast(errMsg);
          else toast('投票未提交，可能已截止');
        }
        return;
      }
    } finally {
      if (epoch === roomEpoch) {
        voteSubmitting = false;
        voteQueued = null;
      }
    }
  }

  function hostForceDescribe() {
    return runLocked('hostForceDescribe', async function () {
      if (!isHost) return;
      var ok = await commit(function (s, row) {
        if (s.phase !== 'deal') return false;
        return UCGame.hostForceDescribe(s, activeFromRow(row), Date.now()).ok;
      }, { status: 'playing' });
      if (!ok) toast('当前不能强制开始');
    });
  }

  function hostSkipTurn() {
    return runLocked('hostSkipTurn', async function () {
      if (!isHost || !game) return;
      if (game.phase !== 'describe' && game.phase !== 'pkDescribe') return;
      var sp = UCGame.currentSpeaker(game);
      var name = sp != null ? nameOf(sp) : '当前玩家';
      var yes = await confirmDialog('跳过 ' + name + ' 本次描述？', { title: '跳过当前玩家', okText: '跳过' });
      if (!yes) return;
      var ok = await commit(function (s, row) {
        if (s.phase !== 'describe' && s.phase !== 'pkDescribe') return false;
        var cur = UCGame.currentSpeaker(s);
        if (sp != null && cur !== sp) return false;
        return UCGame.skipTurn(s, 'host', Date.now(), activeFromRow(row)).ok;
      });
      if (!ok) toast('已进入下一阶段');
    });
  }

  function hostFinalizeVote() {
    return runLocked('hostFinalizeVote', async function () {
      if (!isHost || !game || !game.vote) return;
      var vStart = game.vote.startedAt;
      var yes = await confirmDialog('提前结算本轮投票？尚未投票的玩家视为弃权。', { title: '提前结算', okText: '结算' });
      if (!yes) return;
      var ok = await commit(function (s, row) {
        if (s.phase !== 'vote' && s.phase !== 'pkVote') return false;
        if (!s.vote) return false;
        if (vStart != null && s.vote.startedAt !== vStart) return false;
        return UCGame.finalizeVote(s, Date.now(), activeFromRow(row)).ok;
      });
      if (!ok) toast('投票已结算或已进入下一阶段');
    });
  }

  function nextRoundAction() {
    return runLocked('nextRoundAction', async function () {
      if (!isHost || !game || game.phase !== 'roundResult') return;
      var btn = $('#btnNextRound');
      var errMsg = '';
      await withBusy(btn, '发牌中…', async function () {
        var ok = await commit(function (s, row) {
          if (s.phase !== 'roundResult') return false;
          var r = UCGame.startNextRound(s, activeSeatRowsFrom(row), getLib(), Date.now());
          if (!r.ok) { errMsg = r.error || ''; return false; }
          return true;
        }, { status: 'playing' });
        if (!ok) toast(errMsg || '无法开始下一局');
      });
    });
  }

  function newMatchAction() {
    return runLocked('newMatchAction', async function () {
      if (!isHost || !game || game.phase !== 'matchEnd') return;
      var yes = await confirmDialog('再来一场会清空所有玩家的积分并重新开始第 1 局。', { title: '再来一场', okText: '开始' });
      if (!yes) return;
      var errMsg = '';
      var ok = await commit(function (s, row) {
        if (s.phase !== 'matchEnd') return false;
        var r = UCGame.startMatch(s, activeSeatRowsFrom(row), getLib(), Date.now());
        if (!r.ok) { errMsg = r.error || ''; return false; }
        return true;
      }, { status: 'playing' });
      if (!ok) toast(errMsg || '再来一场失败，请重试');
    });
  }

  function leaveAction() {
    return runLocked('leaveAction', leaveActionRun);
  }

  async function leaveActionRun() {
    if (!roomCode) return;
    var host = isHost;
    var ok = await confirmDialog(
      host ? '解散房间？其他玩家会退出本局。' : '离开房间？',
      {
        title: host ? '解散房间' : '离开房间',
        okText: host ? '解散' : '离开',
        danger: host
      }
    );
    if (!ok) return;
    await doLeave(host);
  }

  async function doLeave(host) {
    if (!roomCode) return;
    var code = roomCode;
    var msg = host ? '房间已解散' : '已离开房间';
    leaving = true;
    _leaveMessage = msg;
    try {
      await sync.leave();
    } catch (e) {
      console.warn('[undercover] leave failed', e);
    }
    if (!closed && roomCode === code) {
      _leaveMessage = '';
      cleanupRoom(msg);
    }
    leaving = false;
  }

  /* ---------------- 复制房间号 / 邀请链接 ---------------- */

  function inviteURL(code) {
    var c = String(code || roomCode || '');
    try {
      var u = new URL(window.location.href);
      return u.origin + u.pathname + '?room=' + encodeURIComponent(c);
    } catch (e) {
      return window.location.origin + window.location.pathname + '?room=' + c;
    }
  }

  function legacyCopy(text) {
    var ok = false;
    var ta = document.createElement('textarea');
    try {
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '0';
      ta.style.left = '0';
      ta.style.width = '2em';
      ta.style.height = '2em';
      ta.style.padding = '0';
      ta.style.border = '0';
      ta.style.outline = 'none';
      ta.style.boxShadow = 'none';
      ta.style.background = 'transparent';
      ta.style.opacity = '0';
      ta.style.fontSize = '16px';
      document.body.appendChild(ta);
      ta.focus({ preventScroll: true });
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      ok = document.execCommand('copy');
    } catch (e) {
      ok = false;
    } finally {
      if (ta.parentNode) ta.parentNode.removeChild(ta);
    }
    return ok;
  }

  function showCopyFallback(text, opts) {
    opts = opts || {};
    var title = opts.title || '复制房间号';
    var tip = opts.tip || '浏览器拦截了自动复制，请长按选中下面的房间号手动复制：';
    openModal(title,
      '<p>' + esc(tip) + '</p>' +
      '<div class="copy-code"><input id="copyCodeInput" value="' + esc(text) + '" readonly></div>',
      [{ label: '知道了', kind: 'btn-primary', onClick: closeModal }],
      { onDismiss: closeModal });
    var input = $('#copyCodeInput');
    if (input) {
      setTimeout(function () {
        try { input.focus(); input.select(); } catch (e) {}
      }, 50);
    }
  }

  function copyText(text, opts) {
    opts = opts || {};
    var value = String(text == null ? '' : text);
    var settled = false;
    function finish(ok) {
      if (settled) return;
      settled = true;
      if (ok) toast(opts.okMsg || ('房间号已复制：' + value));
      else showCopyFallback(value, opts);
    }
    var isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIOS && navigator.clipboard && navigator.clipboard.writeText) {
      var p = null;
      try { p = navigator.clipboard.writeText(value); } catch (e) { p = null; }
      if (p && typeof p.then === 'function') {
        p.then(function () { finish(true); }, function () { finish(legacyCopy(value)); });
        setTimeout(function () { if (!settled) finish(legacyCopy(value)); }, 600);
        return;
      }
    }
    if (legacyCopy(value)) { finish(true); return; }
    finish(false);
  }

  function copyRoom() {
    if (!roomCode) return;
    copyText(roomCode, {
      title: '复制房间号',
      tip: '浏览器拦截了自动复制，请长按选中下面的房间号手动复制：',
      okMsg: '房间号已复制：' + roomCode
    });
  }

  function copyInvite() {
    if (!roomCode) return;
    copyText(inviteURL(roomCode), {
      title: '复制邀请链接',
      tip: '浏览器拦截了自动复制，请长按选中下面的邀请链接手动复制：',
      okMsg: '邀请链接已复制，快发给朋友'
    });
  }

  async function shareInvite() {
    if (!roomCode) return;
    var code = roomCode;
    var url = inviteURL(code);
    var text = '来「谁是卧底」和我一起玩！房间号 ' + code;
    if (navigator.share) {
      try {
        await navigator.share({ title: '谁是卧底', text: text, url: url });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
        showCopyFallback(url, {
          title: '复制邀请链接',
          tip: '浏览器拦截了自动复制，请长按选中下面的邀请链接手动复制：'
        });
        return;
      }
    }
    copyText(url, {
      title: '复制邀请链接',
      tip: '浏览器拦截了自动复制，请长按选中下面的邀请链接手动复制：',
      okMsg: '邀请链接已复制，快发给朋友'
    });
  }

  /* ---------------- 弹窗 ---------------- */

  function openModal(title, bodyHtml, actions, opts) {
    opts = opts || {};
    var overlay = $('#modalOverlay');
    var card = $('#modalCard');
    if (!overlay || !card) return;
    card.innerHTML = '<div class="modal-title">' + esc(title) + '</div>' +
      '<div class="modal-body">' + bodyHtml + '</div>' +
      '<div class="modal-actions"></div>';
    var row = card.querySelector('.modal-actions');
    (actions || []).forEach(function (a) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn ' + (a.kind || 'btn-secondary');
      btn.textContent = a.label;
      btn.addEventListener('click', function () {
        if (typeof a.onClick === 'function') a.onClick();
      });
      if (row) row.appendChild(btn);
    });
    overlay.dataset.dismissible = (opts.dismissible === false) ? '0' : '1';
    overlay._dismiss = opts.onDismiss || closeModal;
    overlay.classList.remove('hidden');
  }

  function closeModal() {
    var overlay = $('#modalOverlay');
    var card = $('#modalCard');
    if (overlay) {
      overlay.classList.add('hidden');
      overlay.dataset.dismissible = '1';
      overlay._dismiss = null;
    }
    if (card) card.innerHTML = '';
  }

  function dismissModal() {
    var overlay = $('#modalOverlay');
    if (!overlay || overlay.classList.contains('hidden')) return;
    if (overlay.dataset.dismissible === '0') return;
    var fn = overlay._dismiss || closeModal;
    try { fn(); } catch (e) { closeModal(); }
  }

  function confirmDialog(message, opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var settled = false;
      function finish(v) {
        if (settled) return;
        settled = true;
        closeModal();
        resolve(v);
      }
      openModal(opts.title || '确认', '<p>' + esc(message) + '</p>', [
        { label: opts.cancelText || '取消', kind: 'btn-ghost', onClick: function () { finish(false); } },
        { label: opts.okText || '确定', kind: opts.danger ? 'btn-danger' : 'btn-primary', onClick: function () { finish(true); } }
      ], { onDismiss: function () { finish(false); } });
    });
  }

  function showRules() {
    openModal('游戏规则', rulesHTML(), [
      { label: '关闭', kind: 'btn-primary btn-block', onClick: closeModal }
    ], { onDismiss: closeModal });
  }

  function rulesHTML() {
    var rows = '';
    for (var n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      var a = UCGame.allocationFor(n, false);
      var b = UCGame.allocationFor(n, true);
      var bText = b.hiddenBlank ? (b.civ + ' / ' + b.under + '*') : (b.blank ? (b.civ + ' / ' + b.under + ' / ' + b.blank) : '—');
      rows += '<tr><td>' + n + ' 人</td><td>' + a.civ + ' / ' + a.under + '</td><td>' + bText + '</td></tr>';
    }
    return '' +
      '<h3>身份配置</h3>' +
      '<table class="rules-table"><thead><tr><th>人数</th><th>无白板<br>平民 / 卧底</th><th>有白板<br>平民 / 卧底 / 白板</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table>' +
      '<p class="mini-note">* 4~5 人开启白板时，唯一的卧底位置每局有 1/3 概率变为白板（无词）、2/3 概率为带词卧底，该结果不对外公布；6 人起固定加入 1 名白板。</p>' +
      '<p>平民拿到同一个词，卧底拿到相近但不同的词，白板没有词。6 人起白板固定 1 名。</p>' +
      '<p>非白板玩家在局中<b>不会被告知</b>自己是平民还是卧底，只能看到自己的词，卧底之间也互不知道身份；白板知道自己没有词。玩家被投票淘汰时立即公开其身份；全部身份与词在每局结束时公开。</p>' +
      '<h3>每局流程</h3>' +
      '<ol>' +
        '<li><b>准备：</b>所有人查看自己的词并点击「我记住了」。</li>' +
        '<li><b>轮流描述：</b>按顺序每人用一句话描述自己的词。不能直接说出自己的词，也不能重复别人说过的描述。</li>' +
        '<li><b>投票：</b>所有存活玩家投票，得票最高者出局并公开身份。投票结算后展示每名玩家分别被谁投票。</li>' +
        '<li><b>平票 PK：</b>平票的玩家各再描述一次（不能重复之前的描述），由其余存活玩家在平票者中投票；再次平票则本轮无人出局，存活玩家开始新一轮描述与投票。</li>' +
      '</ol>' +
      '<h3>胜负与计分</h3>' +
      '<ul>' +
        '<li><b>平民胜：</b>卧底与白板全部出局。每位平民 <b>+1 分</b>（含已出局平民）。</li>' +
        '<li><b>卧底胜：</b>场上只剩 3 人，或卧底人数 ≥ 平民人数且卧底仍存活。每位卧底 <b>+3 分</b>（含已出局卧底），存活的白板 <b>+3 分</b>（已出局白板 0 分）。</li>' +
        '<li>若卧底全部出局但白板仍存活，白板独自撑到最后（剩 3 人或白板人数 ≥ 平民）同样判卧底方获胜：所有卧底仍各 <b>+3 分</b>，存活白板 <b>+3 分</b>，平民 0 分。</li>' +
        '<li>打满设定局数（默认 5 局）后，总分最高者获胜。</li>' +
      '</ul>' +
      '<h3>计时与房主</h3>' +
      '<p>描述和投票均有行动时限（可在房间设置中关闭）。超时自动跳过描述 / 结算投票，未投票视为弃权。房主可以强制开始描述、跳过当前玩家或提前结算投票。</p>' +
      '<p class="muted">刷新或锁屏后重新打开本页，会自动回到原房间和座位。房主离开视为解散房间。</p>';
  }

  /* ---------------- 事件绑定 ---------------- */

  function bindGameBodyEvents() {
    var body = $('#gameBody');
    if (!body) return;

    body.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var toggleBtn = t.closest('#btnToggleWord');
      if (toggleBtn) {
        hideWord = !hideWord;
        safeSet(HIDE_KEY, hideWord ? '1' : '0');
        renderAll(true);
        return;
      }
      var voteBtn = t.closest('[data-vote-seat]');
      if (voteBtn) {
        var target = Number(voteBtn.getAttribute('data-vote-seat'));
        if (!Number.isInteger(target)) return;
        requestVote(target);
        return;
      }
      var btn = t.closest('button');
      if (!btn) return;
      switch (btn.id) {
        case 'btnReady':
          if (!btn.disabled) markReady();
          break;
        case 'btnHostForceDescribe':
          hostForceDescribe();
          break;
        case 'btnHostSkip':
          hostSkipTurn();
          break;
        case 'btnHostFinalize':
          hostFinalizeVote();
          break;
        case 'btnNextRound':
          nextRoundAction();
          break;
        case 'btnNewMatch':
          newMatchAction();
          break;
        case 'btnDisbandMatch':
          leaveAction();
          break;
      }
    });

    body.addEventListener('submit', function (e) {
      if (e.target && e.target.id === 'clueForm') {
        e.preventDefault();
        submitClueAction();
      }
    });

    body.addEventListener('input', function (e) {
      if (e.target && e.target.id === 'clueInput') {
        draftKey = currentDraftKey();
        draftClue = e.target.value;
      }
    });

    body.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target && e.target.id === 'clueInput') {
        e.preventDefault();
        submitClueAction();
      }
    });
  }

  function bindRoomConfigEvents() {
    var cfg = $('#roomConfig');
    if (!cfg) return;
    cfg.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var chip = t.closest('[data-cfg]');
      if (!chip || chip.disabled) return;
      if (!isHost || !game || game.phase !== 'waiting') return;
      var key = chip.getAttribute('data-cfg');
      var val = chip.getAttribute('data-val');
      if (key === 'rounds') updateConfig({ rounds: Number(val) });
      else if (key === 'blank') updateConfig({ blank: val === '1' });
      else if (key === 'turnSeconds') updateConfig({ turnSeconds: Number(val) });
    });
    cfg.addEventListener('change', function (e) {
      if (e.target && e.target.id === 'selCategory') {
        if (!isHost || !game || game.phase !== 'waiting') return;
        updateConfig({ category: e.target.value });
      }
    });
  }

  function bindGlobalUI() {
    var goOnline = $('#btnGoOnline');
    if (goOnline) goOnline.addEventListener('click', function () { renderLanding(); });
    var homeBack = $('#btnHomeBack');
    if (homeBack) homeBack.addEventListener('click', function () { renderHome(); });
    var rulesHome = $('#btnRulesHome');
    if (rulesHome) rulesHome.addEventListener('click', showRules);

    var createBtn = $('#btnCreateRoom');
    if (createBtn) createBtn.addEventListener('click', createRoom);
    var joinBtn = $('#btnJoinRoom');
    if (joinBtn) joinBtn.addEventListener('click', joinRoom);

    var nameInput = $('#inputName');
    if (nameInput) {
      nameInput.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        var code = $('#inputJoinCode');
        if (code && code.value.length === 4) joinRoom();
        else if (code) code.focus();
      });
    }

    var codeInput = $('#inputJoinCode');
    if (codeInput) {
      codeInput.addEventListener('input', function () {
        codeInput.value = codeInput.value.replace(/\D/g, '').slice(0, 4);
      });
      codeInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          joinRoom();
        }
      });
    }

    var resumeBtn = $('#btnResume');
    if (resumeBtn) {
      resumeBtn.addEventListener('click', function () {
        tryRestoreSession(false).then(function (ok) { if (!ok) renderLanding(); });
      });
    }

    var startBtn = $('#btnStartGame');
    if (startBtn) startBtn.addEventListener('click', startGame);
    var leaveRoomBtn = $('#btnLeaveRoom');
    if (leaveRoomBtn) leaveRoomBtn.addEventListener('click', leaveAction);
    var leaveGameBtn = $('#btnLeaveGame');
    if (leaveGameBtn) leaveGameBtn.addEventListener('click', leaveAction);

    var rulesLanding = $('#btnRulesLanding');
    if (rulesLanding) rulesLanding.addEventListener('click', showRules);
    var rulesRoom = $('#btnRulesRoom');
    if (rulesRoom) rulesRoom.addEventListener('click', showRules);
    var rulesGame = $('#btnRulesGame');
    if (rulesGame) rulesGame.addEventListener('click', showRules);

    var copyBtns = ['btnCopyRoom', 'btnCopyRoomGame'];
    copyBtns.forEach(function (id) {
      var b = $(id);
      if (b) b.addEventListener('click', copyRoom);
    });
    var copyInviteBtn = $('#btnCopyRoom2');
    if (copyInviteBtn) copyInviteBtn.addEventListener('click', copyInvite);
    var shareInviteBtn = $('#btnShareInvite');
    if (shareInviteBtn) shareInviteBtn.addEventListener('click', shareInvite);

    bindGameBodyEvents();
    bindRoomConfigEvents();

    var overlay = $('#modalOverlay');
    if (overlay) {
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) dismissModal();
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') dismissModal();
    });
  }

  window.UCO = {
    state: function () { return game; },
    room: function () { return sync.getLastRoom(); },
    seat: function () { return mySeat; },
    host: function () { return isHost; },
    code: function () { return roomCode; },
    isClosed: function () { return closed; }
  };
})();
