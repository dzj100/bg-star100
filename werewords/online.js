/* 狼人真言 · 联机控制器（独立于单机版 index.html / app.js） */
(function () {
  'use strict';

  const MIN_PLAYERS = 4;
  const MAX_PLAYERS = 10;
  const POLL_MS = 2500;
  const RESUB_MS = 2000;
  const RETRY_MS = [200, 500, 1000];
  const TIMEOUT_GRACE_MS = 5000;
  const ALL_VOTED_GRACE_MS = 3000;
  const ALL_READY_GRACE_MS = 2000;
  const READY_READ_MS = 3000;
  const PICK_CONFIRM_MS = 3000;
  const SESSION_KEY = 'werewords-online';
  const NAME_KEY = 'werewords-name';
  const CLIENT_KEY = 'werewords-client-id';
  const TRACK_ROUND_KEY = 'werewords-track-round';
  const SESSION_TTL = 6 * 60 * 60 * 1000;

  let roomCode = null;
  let mySeat = null;
  let myName = '';
  let clientId = '';
  let isHost = false;
  let room = null;
  let game = null;
  let roomStatus = 'waiting';
  let wordLibrary = [];
  let wordsReady = false;
  let closed = true;
  let leaving = false;
  let unsub = null;
  let channelStatus = null;
  let pollTimer = null;
  let tickTimer = null;
  let resubTimer = null;
  let lastRev = -1;
  let writeTail = Promise.resolve();
  let pushSeq = 0;
  let lastPollFailed = false;
  let resyncing = false;
  let lastRenderSig = '';
  let lastSessionSave = 0;
  let lastRecoverAt = 0;
  let toastTimer = null;
  let selectedWord = null;
  let selectedAt = 0;
  let wordSeenKey = '';
  let wordSeenAt = 0;
  let lastRound = null;
  let lastPhase = null;
  let allReadySince = 0;
  let allVotedSince = 0;
  let lastAutoAt = 0;
  let pendingReady = false;
  let pendingWordConfirm = null;
  let pendingVote = null;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  async function init() {
    clientId = getClientId();
    bindGlobalUI();
    const params = new URLSearchParams(location.search);
    const urlRoom = (params.get('room') || '').replace(/\D/g, '').slice(0, 4);
    if (urlRoom) $('#inputJoinCode').value = urlRoom;
    const savedName = safeGet(NAME_KEY) || '';
    if (savedName && $('#inputName')) $('#inputName').value = savedName;
    if (urlRoom) renderLanding(); else renderHome();
    wordLibrary = (await loadWords()) ||
      (window.WWG && WWG.FALLBACK_WORDS ? WWG.FALLBACK_WORDS.slice() : ['苹果', '太阳', '大海', '月亮', '森林']);
    if (wordLibrary.length > 5) wordsReady = true;
    hideBoot();
    const restored = await tryRestoreSession(true);
    if (!restored) {
      if (urlRoom) renderLanding(); else renderHome();
    }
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

  function sleep(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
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

  function getClientId() {
    var id = safeGet(CLIENT_KEY) || '';
    if (!id) {
      try {
        if (window.crypto && typeof crypto.randomUUID === 'function') id = crypto.randomUUID();
        else id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      } catch (e) {
        id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      }
      safeSet(CLIENT_KEY, id);
    }
    return id;
  }

  function makePushId() {
    return (clientId || 'c').slice(0, 6) + '-' + Date.now().toString(36) + '-' + (++pushSeq);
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

  async function loadWords(timeoutMs) {
    try {
      var embedded = window.WORDS_LIBRARY;
      if (Array.isArray(embedded) && embedded.length) return embedded;
    } catch (e) { /* ignore */ }
    try {
      var ctrl = new AbortController();
      var timer = setTimeout(function () { ctrl.abort(); }, timeoutMs || 8000);
      var res = await fetch('words.json', { cache: 'no-store', signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var arr = await res.json();
      if (Array.isArray(arr) && arr.length) return arr;
    } catch (e) {
      console.warn('[werewords] words.json 加载失败，使用兜底词', e);
    }
    return null;
  }

  async function ensureWords() {
    if (wordsReady) return;
    var lib = await loadWords();
    if (lib) {
      wordLibrary = lib;
      wordsReady = true;
    } else {
      toast('词库加载失败，本局先使用兜底词');
    }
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

  function readSession() {
    try {
      var raw = safeGet(SESSION_KEY);
      if (!raw) return null;
      var s = JSON.parse(raw);
      if (!s || !s.room || typeof s.seat !== 'number' || !s.clientId) {
        safeRemove(SESSION_KEY);
        return null;
      }
      if (!s.at || Date.now() - s.at > SESSION_TTL) {
        safeRemove(SESSION_KEY);
        return null;
      }
      if (s.clientId !== clientId) {
        safeRemove(SESSION_KEY);
        return null;
      }
      return s;
    } catch (e) {
      safeRemove(SESSION_KEY);
      return null;
    }
  }

  function saveSession() {
    if (!roomCode || mySeat === null) return;
    lastSessionSave = Date.now();
    safeSet(SESSION_KEY, JSON.stringify({
      room: roomCode,
      seat: mySeat,
      name: myName,
      clientId: clientId,
      isHost: isHost,
      at: lastSessionSave
    }));
  }

  function touchSession() {
    if (Date.now() - lastSessionSave < 30000) return;
    saveSession();
  }

  function clearSession() {
    safeRemove(SESSION_KEY);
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
      var s = readSession();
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

  async function createRoom() {
    var name = readName();
    if (!name) return;
    var btn = $('#btnCreateRoom');
    await withBusy(btn, '创建中…', async function () {
      try {
        var initialState = {
          rev: 0,
          phase: 'waiting',
          closed: false,
          hostSeat: 0,
          round: 0,
          createdAt: Date.now()
        };
        var code = await netCreateRoom(name, clientId, initialState, 'waiting');
        var row = await netGetRoom(code);
        if (!row) throw new Error('房间创建后读取失败');
        enterRoom(code, row, { seat: 0, name: name, host: true, restored: false });
        toast('房间已创建，把房间号发给朋友');
      } catch (e) {
        console.warn('[werewords] create failed', e);
        toast((e && e.message) || '创建房间失败');
      }
    });
  }

  async function joinRoom() {
    var name = readName();
    if (!name) return;
    var code = readJoinCode();
    if (!code) return;
    var btn = $('#btnJoinRoom');
    await withBusy(btn, '加入中…', async function () {
      try {
        var res = await netJoinRoom(code, name, clientId);
        var hostSeat = (res.room && res.room.state && typeof res.room.state.hostSeat === 'number') ? res.room.state.hostSeat : 0;
        enterRoom(code, res.room, {
          seat: res.seatIndex,
          name: name,
          host: res.seatIndex === hostSeat,
          restored: false
        });
        toast('已加入房间');
      } catch (e) {
        console.warn('[werewords] join failed', e);
        toast((e && e.message) || '加入房间失败');
      }
    });
  }

  async function tryRestoreSession(silent) {
    var s = readSession();
    if (!s) return false;
    try {
      var row = await netGetRoom(s.room);
      if (!row || (row.state && row.state.closed)) {
        clearSession();
        if (!silent) toast('房间已解散');
        return false;
      }
      var seats = Array.isArray(row.seats) ? row.seats : [];
      var mine = null;
      for (var i = 0; i < seats.length; i++) {
        var st = seats[i];
        if (st && Number(st.seatIndex) === Number(s.seat) && (!st.clientId || st.clientId === s.clientId)) {
          mine = st;
          break;
        }
      }
      if (!mine) {
        clearSession();
        if (!silent) toast('你已不在房间');
        return false;
      }
      if (row.status === 'finished' && !(row.state && row.state.result)) {
        clearSession();
        if (!silent) toast('房间已结束');
        return false;
      }
      var hostSeat = (row.state && typeof row.state.hostSeat === 'number') ? row.state.hostSeat : 0;
      enterRoom(s.room, row, {
        seat: s.seat,
        name: mine.name || s.name,
        host: s.seat === hostSeat,
        restored: true
      });
      return true;
    } catch (e) {
      var msg = (e && e.message) || '';
      if (e && (e.code === 'PGRST116' || /no rows|0 rows/i.test(msg))) {
        clearSession();
        if (!silent) toast('房间已不存在');
      } else if (!silent) {
        toast('恢复房间失败：' + (msg || '网络错误'));
      }
      return false;
    }
  }

  function enterRoom(code, row, info) {
    roomCode = code;
    mySeat = info.seat;
    myName = info.name || '';
    isHost = !!info.host;
    room = row;
    roomStatus = (row && row.status) || 'waiting';
    game = (row && row.state) || null;
    lastRev = game ? (Number(game.rev) || 0) : -1;
    closed = false;
    leaving = false;
    resyncing = false;
    lastRenderSig = '';
    lastRound = null;
    lastPhase = null;
    selectedWord = null;
    selectedAt = 0;
    wordSeenKey = '';
    wordSeenAt = 0;
    allReadySince = 0;
    allVotedSince = 0;
    lastAutoAt = 0;
    lastSessionSave = 0;
    pendingReady = false;
    pendingWordConfirm = null;
    pendingVote = null;
    saveSession();
    hideBoot();
    renderAll(true);
    subscribeRoom();
    startPolling();
    startTick();
    if (info.restored) toast('已恢复房间');
  }

  /* ---------------- 网络订阅 / 轮询 / 状态应用 ---------------- */

  function subscribeRoom() {
    stopSubscription();
    if (!roomCode || closed) return;
    channelStatus = 'CONNECTING';
    updateNetBanner();
    unsub = netSubscribeRoom(roomCode, function (row) {
      if (closed) return;
      if (!row) {
        closeRoom('房间已解散');
        return;
      }
      handleRow(row, false);
    }, function (status) {
      channelStatus = status;
      if (status === 'SUBSCRIBED') {
        lastPollFailed = false;
        updateNetBanner();
        resync(false);
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        updateNetBanner();
        scheduleResubscribe();
      }
    });
  }

  function stopSubscription() {
    if (unsub) {
      try { unsub(); } catch (e) {}
      unsub = null;
    }
  }

  function scheduleResubscribe() {
    if (resubTimer) return;
    resubTimer = setTimeout(function () {
      resubTimer = null;
      if (closed || !roomCode) return;
      if (channelStatus === 'SUBSCRIBED') return;
      subscribeRoom();
    }, RESUB_MS);
  }

  function updateNetBanner() {
    var el = $('#netBanner');
    if (!el) return;
    var bad = channelStatus === 'CHANNEL_ERROR' ||
      channelStatus === 'TIMED_OUT' ||
      channelStatus === 'CLOSED' ||
      lastPollFailed;
    el.classList.toggle('hidden', !bad || closed || !roomCode);
  }

  function startPolling() {
    stopPolling();
    pollTimer = setInterval(function () {
      if (!closed && roomCode) resync(false);
    }, POLL_MS);
  }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  async function resync(force) {
    if (!roomCode || closed || resyncing) return;
    resyncing = true;
    try {
      var row = await netGetRoom(roomCode);
      lastPollFailed = false;
      updateNetBanner();
      if (!closed) handleRow(row, force);
    } catch (e) {
      var msg = (e && e.message) || '';
      if (e && (e.code === 'PGRST116' || /no rows|0 rows/i.test(msg))) {
        closeRoom('房间已解散');
      } else {
        lastPollFailed = true;
        updateNetBanner();
        console.warn('[werewords] resync failed', e);
      }
    } finally {
      resyncing = false;
    }
  }

  function recover() {
    if (closed || !roomCode) return;
    var now = Date.now();
    if (now - lastRecoverAt < 1200) return;
    lastRecoverAt = now;
    if (channelStatus !== 'SUBSCRIBED') subscribeRoom();
    resync(true);
  }

  function handleRow(row, force) {
    if (closed || !roomCode) return;
    if (!row) {
      closeRoom('房间已解散');
      return;
    }
    var st = row.state || null;
    if (st && st.closed) {
      closeRoom('房间已解散');
      return;
    }
    if (row.status === 'finished' && !(st && st.result)) {
      closeRoom('房间已结束');
      return;
    }
    room = row;
    roomStatus = row.status || 'waiting';
    var rev = st ? (Number(st.rev) || 0) : -1;
    if (st && (force || !game || rev > lastRev)) {
      if (!applyGameState(st, row)) renderAll(false);
    } else {
      renderAll(false);
    }
    checkSeatPresence();
    touchSession();
  }

  function applyGameState(st, row) {
    if (!st) return false;
    var rev = Number(st.rev) || 0;
    if (game && rev < lastRev) return false;
    game = st;
    lastRev = Math.max(lastRev, rev);
    if (row && row.status) roomStatus = row.status;
    var prevRound = lastRound;
    var prevPhase = lastPhase;
    lastRound = st.round;
    lastPhase = st.phase;
    if (prevRound !== st.round) resetLocalRound();
    if (prevPhase !== st.phase) {
      allReadySince = 0;
      allVotedSince = 0;
      lastAutoAt = 0;
    }
    if (st.phase === 'result' && st.result) noteGameEnd(st.result);
    if (st.phase === 'deal') noteGameStart(st, row);
    saveSession();
    renderAll(true);
    return true;
  }

  function resetLocalRound() {
    selectedWord = null;
    selectedAt = 0;
    wordSeenKey = '';
    wordSeenAt = 0;
    allReadySince = 0;
    allVotedSince = 0;
    lastAutoAt = 0;
    pendingReady = false;
    pendingWordConfirm = null;
    pendingVote = null;
  }

  function checkSeatPresence() {
    if (closed || leaving || !room || mySeat === null) return;
    var seats = Array.isArray(room.seats) ? room.seats : [];
    var mine = null;
    for (var i = 0; i < seats.length; i++) {
      var s = seats[i];
      if (s && Number(s.seatIndex) === Number(mySeat) && (!s.clientId || s.clientId === clientId)) {
        mine = s;
        break;
      }
    }
    if (!mine) closeRoom('你已不在房间');
  }

  function closeRoom(reason) {
    if (!roomCode && closed) {
      renderHome();
      return;
    }
    if (isHost) noteGameEnd('left');
    closed = true;
    stopSubscription();
    stopPolling();
    stopTick();
    if (resubTimer) {
      clearTimeout(resubTimer);
      resubTimer = null;
    }
    closeModal();
    clearSession();
    roomCode = null;
    mySeat = null;
    isHost = false;
    room = null;
    game = null;
    roomStatus = 'waiting';
    lastRev = -1;
    channelStatus = null;
    lastPollFailed = false;
    leaving = false;
    resyncing = false;
    lastRenderSig = '';
    updateNetBanner();
    renderHome();
    if (reason) toast(reason);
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
      var outcome = (result === 'left') ? 'left' : ((result && result.winner) || 'done');
      if (window.BG && typeof BG.onlineEnd === 'function') BG.onlineEnd(outcome);
    } catch (e) {}
  }

  function commit(mutator, opts) {
    var run = function () { return commitOnce(mutator, opts || {}); };
    var p = writeTail.then(run, run);
    writeTail = p.then(function () {}, function () {});
    return p;
  }

  async function commitOnce(mutator, opts) {
    if (!roomCode || closed) return false;
    for (var attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) await sleep(RETRY_MS[Math.min(attempt - 1, RETRY_MS.length - 1)]);
      var row;
      try {
        row = await netGetRoom(roomCode);
      } catch (e) {
        var msg = (e && e.message) || '';
        if (e && (e.code === 'PGRST116' || /no rows|0 rows/i.test(msg))) {
          closeRoom('房间已解散');
          return false;
        }
        console.warn('[werewords] commit read failed', e);
        continue;
      }
      if (!row) {
        closeRoom('房间已解散');
        return false;
      }
      if (row.state && row.state.closed) {
        closeRoom('房间已解散');
        return false;
      }
      var base = (row.state && typeof row.state === 'object') ? row.state : {};
      var next;
      try { next = JSON.parse(JSON.stringify(base)); } catch (e) { next = Object.assign({}, base); }
      var changed;
      try {
        changed = mutator(next, row);
      } catch (e) {
        console.error('[werewords] mutator failed', e);
        return false;
      }
      if (changed === false) return false;
      next.rev = (Number(base.rev) || 0) + 1;
      next._pushId = makePushId();
      next.updatedAt = Date.now();
      var res;
      try {
        res = await netUpdateGameState(roomCode, next, opts.status, base.rev);
      } catch (e) {
        console.warn('[werewords] commit write threw', e);
        continue;
      }
      if (res && res.ok) {
        row.state = next;
        if (opts.status) row.status = opts.status;
        room = row;
        roomStatus = row.status || roomStatus;
        applyGameState(next, row);
        return true;
      }
      if (res && res.conflict) continue;
      console.warn('[werewords] commit write failed', res && res.error);
    }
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
        seatIndex: n,
        clientId: s.clientId || ''
      });
    }
    out.sort(function (a, b) { return a.seatIndex - b.seatIndex; });
    return out;
  }

  function activeSeatRows() {
    return activeSeatRowsFrom(room);
  }

  function activeSeats() {
    return activeSeatRows().map(function (s) { return s.seatIndex; });
  }

  function activeFromRow(row) {
    return activeSeatRowsFrom(row).map(function (s) { return s.seatIndex; });
  }

  function isSeatActive(seat) {
    var n = Number(seat);
    return activeSeats().indexOf(n) >= 0;
  }

  function nameOf(seat) {
    var n = Number(seat);
    if (game && window.WWG && typeof WWG.playerOf === 'function') {
      var p = WWG.playerOf(game, n);
      if (p && p.name) return p.name;
    }
    var seats = (room && Array.isArray(room.seats)) ? room.seats : [];
    for (var i = 0; i < seats.length; i++) {
      if (seats[i] && Number(seats[i].seatIndex) === n && seats[i].name) return seats[i].name;
    }
    return '#' + (n + 1);
  }

  /* ---------------- 渲染入口 ---------------- */

  function stateSig() {
    var seatsSig = (room && Array.isArray(room.seats))
      ? room.seats.map(function (s) {
        return s ? (Number(s.seatIndex) + ':' + (s.clientId || '') + ':' + (s.name || '')) : '';
      }).join(',')
      : '';
    if (!game) {
      return 'room|' + seatsSig + '|' + (roomStatus || '') + '|' + mySeat;
    }
    var ready = '';
    try { ready = JSON.stringify(game.ready || {}); } catch (e) {}
    var votes = '';
    try { votes = JSON.stringify((game.vote && game.vote.votes) || {}); } catch (e) {}
    return [
      game.rev, game.phase, game.round, mySeat, roomStatus, isHost ? 1 : 0,
      seatsSig,
      game.word ? 'w' : 'n',
      Number(game.mayorSeat),
      ready,
      votes,
      (game.result && (game.result.at || game.result.reason)) || '',
      selectedWord || ''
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
    if (!game || game.phase === 'waiting') {
      showScreen('room');
      renderRoom();
      return;
    }
    showScreen('game');
    renderGameHeader();
    renderGameBody();
    renderPlayerStrip();
    updateLive();
  }

  function renderRoom() {
    var seats = activeSeatRows();
    var count = seats.length;
    var code = roomCode || '----';
    if ($('#roomCode')) $('#roomCode').textContent = code;
    if ($('#roomCodeBig')) $('#roomCodeBig').textContent = code;
    if ($('#gameRoomCode')) $('#gameRoomCode').textContent = code;

    var hostSeat = (game && typeof game.hostSeat === 'number') ? game.hostSeat : 0;
    var bySeat = {};
    seats.forEach(function (s) { bySeat[s.seatIndex] = s; });
    var html = '';
    for (var i = 0; i < MAX_PLAYERS; i++) {
      var s = bySeat[i];
      if (!s) {
        html += '<div class="seat-chip is-empty">' +
          '<span class="seat-avatar">' + (i + 1) + '</span>' +
          '<div class="seat-meta"><span class="seat-name">空位</span><span class="seat-sub">等待加入</span></div>' +
          '</div>';
        continue;
      }
      var isMe = Number(s.seatIndex) === Number(mySeat);
      var tags = [];
      if (i === hostSeat) tags.push('<span class="badge badge-host">房主</span>');
      if (isMe) tags.push('<span class="badge">你</span>');
      html += '<div class="seat-chip' + (isMe ? ' is-me' : '') + '">' +
        '<span class="seat-avatar">' + (i + 1) + '</span>' +
        '<div class="seat-meta"><span class="seat-name">' + esc(s.name) + '</span>' +
        '<span class="seat-sub">' + (tags.join('') || '已就座') + '</span></div>' +
        '</div>';
    }
    if ($('#roomSeats')) $('#roomSeats').innerHTML = html;

    var hint = $('#roomHint');
    var startBtn = $('#btnStartGame');
    if (hint) {
      if (isHost) {
        hint.textContent = count < MIN_PLAYERS
          ? '还差 ' + (MIN_PLAYERS - count) + ' 人（至少 ' + MIN_PLAYERS + ' 人）'
          : '人齐了，可以开始';
      } else {
        hint.textContent = count < MIN_PLAYERS
          ? '等待更多玩家（' + count + '/' + MIN_PLAYERS + '）'
          : '等待房主开始…';
      }
    }
    if (startBtn) {
      if (isHost) {
        startBtn.classList.remove('hidden');
        startBtn.disabled = count < MIN_PLAYERS;
        startBtn.textContent = count < MIN_PLAYERS
          ? '还需 ' + (MIN_PLAYERS - count) + ' 人'
          : '开始游戏（' + count + '/' + MAX_PLAYERS + '）';
      } else {
        startBtn.classList.add('hidden');
      }
    }
    var leaveBtn = $('#btnLeaveRoom');
    if (leaveBtn) leaveBtn.textContent = isHost ? '解散' : '离开';
    updateNetBanner();
  }

  function phaseLabel(phase) {
    if (phase === 'deal') return '发牌 · 选词';
    if (phase === 'discussion') return '讨论中';
    if (phase === 'voteSeer') return '投票 · 找先知';
    if (phase === 'voteWolf') return '投票 · 找狼人';
    if (phase === 'result') return '本局结算';
    return '等待开始';
  }

  function renderGameHeader() {
    if ($('#gameRoomCode')) $('#gameRoomCode').textContent = roomCode || '----';
    if ($('#phaseBadge')) $('#phaseBadge').textContent = phaseLabel(game.phase);
    if ($('#mySeatBadge')) {
      $('#mySeatBadge').textContent = (mySeat === null || mySeat === undefined)
        ? (myName || '旁观')
        : ('#' + (Number(mySeat) + 1) + ' ' + (myName || ''));
    }
    if ($('#mayorBadge')) {
      $('#mayorBadge').classList.toggle('hidden', Number(game.mayorSeat) !== Number(mySeat));
    }
    var leaveBtn = $('#btnLeaveGame');
    if (leaveBtn) leaveBtn.textContent = isHost ? '解散' : '离开';
  }

  function renderGameBody() {
    var body = $('#gameBody');
    if (!body) return;
    if (!game) {
      body.innerHTML = '<div class="card wait-note">正在同步房间…</div>';
      return;
    }
    var html = '';
    if (game.phase === 'deal') html = dealHTML();
    else if (game.phase === 'discussion') html = discussionHTML();
    else if (game.phase === 'voteSeer' || game.phase === 'voteWolf') html = voteHTML();
    else if (game.phase === 'result') html = resultHTML();
    else html = '<div class="card wait-note">等待房主开始…</div>';
    body.innerHTML = html;
    bindGameBody();
  }

  function roleHeroHTML(role) {
    var cls = role === '先知' ? 'role-seer' : role === '狼人' ? 'role-wolf' : 'role-villager';
    var desc;
    if (role === '先知') desc = '你能看到魔法咒语。引导大家猜中，同时别让狼人认出你。';
    else if (role === '狼人') desc = '你能看到咒语和狼队友。猜对后找出先知；猜错后别被票出去。';
    else if (role === '村民') desc = '你看不到咒语。通过提问和讨论，找出混在其中的狼人。';
    else desc = '未找到你的身份记录，请刷新或重新加入房间。';
    var html = '<div class="role-hero ' + cls + '">' +
      '<div class="role-label">你的身份</div>' +
      '<div class="role-name">' + esc(role || '未知') + '</div>' +
      '<div class="role-note">' + esc(desc) + '</div>';
    if (Number(game.mayorSeat) === Number(mySeat)) {
      html += '<div class="role-note">你是本局村长，由你选词。大家知道你是村长，但不知道你的具体身份。</div>';
    }
    if (role === '狼人') {
      var mates = [];
      (game.players || []).forEach(function (p) {
        if (p && p.role === '狼人' && Number(p.seat) !== Number(mySeat)) mates.push(p);
      });
      if (mates.length) {
        var names = mates.map(function (p) {
          return esc(p.name) + (isSeatActive(p.seat) ? '' : '（已离开）');
        }).join('、');
        html += '<div class="teammate-box">狼队友：' + names + '</div>';
      } else {
        html += '<div class="teammate-box">你是本局唯一的狼人。</div>';
      }
    }
    html += '</div>';
    return html;
  }

  function dealHTML() {
    var role = window.WWG ? WWG.roleOf(game, mySeat) : null;
    var isMayor = Number(game.mayorSeat) === Number(mySeat);
    var wordVisible = window.WWG ? WWG.canSeeWord(game, mySeat) : false;

    if (game.word && wordVisible) {
      var key = (game.round || 0) + ':' + game.word;
      if (wordSeenKey !== key) {
        wordSeenKey = key;
        wordSeenAt = Date.now();
      }
    }

    var html = roleHeroHTML(role);

    if (isMayor && !game.word) {
      var opts = Array.isArray(game.wordOptions) ? game.wordOptions : [];
      if (!opts.length) {
        html += '<div class="card"><p class="hint">没有候选词，请房主重抽村长。</p></div>';
      } else {
        if (selectedWord && opts.indexOf(selectedWord) < 0) selectedWord = null;
        html += '<div class="card">' +
          '<div class="panel-title"><span>选择魔法咒语</span><span class="sub">5 选 1</span></div>' +
          '<div class="word-options">';
        opts.forEach(function (w) {
          html += '<button type="button" class="word-option' + (selectedWord === w ? ' selected' : '') + '"' +
            ' data-word="' + esc(w) + '">' + esc(w) + '</button>';
        });
        html += '</div>';
        var pickLeft = selectedWord ? Math.max(0, Math.ceil((selectedAt + PICK_CONFIRM_MS - Date.now()) / 1000)) : 0;
        var confirmPending = !!(pendingWordConfirm && selectedWord && pendingWordConfirm === selectedWord);
        html += '<button type="button" class="btn btn-primary btn-block" id="btnConfirmWord"' +
          ((!selectedWord || pickLeft > 0 || confirmPending) ? ' disabled' : '') + '>' +
          (confirmPending ? '提交中…' : selectedWord ? (pickLeft > 0 ? '确认咒语（' + pickLeft + '）' : '确认咒语') : '先选一个词') +
          '</button>' +
          '<p class="hint">选定后请确认；确认后咒语会发给先知和狼人。</p>' +
          '</div>';
      }
    } else if (game.word) {
      if (wordVisible) {
        html += '<div class="word-box"><div class="word-label">魔法咒语</div>' +
          '<div class="word-text">' + esc(game.word) + '</div></div>';
      } else {
        html += '<div class="word-box is-hidden"><div class="word-label">魔法咒语</div>' +
          '<div class="word-placeholder">你是村民，本局不会看到咒语</div></div>';
      }
      if (role === '先知' || role === '狼人') {
        html += '<p class="hint">记好咒语，讨论时不要说得太直白。</p>';
      }
    } else if (role === '先知' || role === '狼人') {
      html += '<div class="word-box is-hidden"><div class="word-label">魔法咒语</div>' +
        '<div class="word-placeholder">村长正在选词，选好后这里会显示咒语…</div></div>';
    } else {
      html += '<div class="word-box is-hidden"><div class="word-label">魔法咒语</div>' +
        '<div class="word-placeholder">村长正在选词；你是村民，本局不会看到咒语。</div></div>';
    }

    var info = readyInfo();
    var isReady = !!(game.ready && game.ready[mySeat]) || pendingReady;
    var unlockLeft = info.can ? Math.max(0, Math.ceil((info.at - Date.now()) / 1000)) : 0;
    var readyLabel;
    if (isReady) readyLabel = '已确认，等待其他人';
    else if (!info.can) readyLabel = info.reason || '等待中';
    else if (unlockLeft > 0) readyLabel = '请仔细阅读… ' + unlockLeft;
    else readyLabel = '我记住了';
    var readyDisabled = isReady || !info.can || unlockLeft > 0;

    var active = activeSeats();
    var readyCount = 0;
    active.forEach(function (seat) {
      if ((game.ready && game.ready[seat]) || (pendingReady && Number(seat) === Number(mySeat))) readyCount++;
    });
    var pct = active.length ? Math.round(readyCount * 100 / active.length) : 0;
    html += '<div class="card ready-panel">' +
      '<div class="panel-title"><span>身份确认</span><span class="sub">' + readyCount + '/' + active.length + '</span></div>' +
      '<div class="progress-line"><div class="progress-bar"><i style="width:' + pct + '%"></i></div>' +
      '<span>' + readyCount + '/' + active.length + '</span></div>' +
      '<button type="button" class="btn btn-primary btn-block" id="btnReady"' +
      (readyDisabled ? ' disabled' : '') + '>' + esc(readyLabel) + '</button>' +
      (role === '村民' && !isMayor ? '<p class="hint">村民无需查看咒语，等村长选好词后即可确认。</p>' : '') +
      '</div>';

    if (isHost) {
      html += '<div class="card host-panel">' +
        '<div class="panel-title"><span>房主操作</span><span class="sub">推进本局</span></div>';
      if (!game.word) {
        var elapsed = game.dealStartedAt ? (Date.now() - game.dealStartedAt) : 0;
        var mayorActive = isSeatActive(game.mayorSeat);
        if (!mayorActive || elapsed > 20000) {
          html += '<button type="button" class="btn btn-ghost btn-block" id="btnRerollMayor">重新抽取村长</button>' +
            '<p class="hint">村长长时间未选词或已离开，房主可重抽。</p>';
        } else {
          html += '<p class="hint">等待村长选词… 20 秒后仍无动作可重抽。</p>';
        }
      } else if (window.WWG && WWG.allReady(game, active)) {
        html += '<p class="hint">所有人已确认，正在进入讨论…</p>';
      } else {
        html += '<button type="button" class="btn btn-primary btn-block" id="btnForceStart">强制开始讨论</button>' +
          '<p class="hint">还有人没确认，但房主可以强制开始。</p>';
      }
      html += '</div>';
    } else if (game.word) {
      html += '<p class="hint">等待房主开始讨论…</p>';
    } else {
      html += '<p class="hint">等待村长选词…</p>';
    }
    return html;
  }

  function readyInfo() {
    if (!game) return { can: false, at: 0, reason: '等待中' };
    var role = window.WWG ? WWG.roleOf(game, mySeat) : null;
    if (!role) return { can: false, at: 0, reason: '你不在本局身份列表中' };
    var mayor = Number(game.mayorSeat) === Number(mySeat);
    if (mayor) {
      if (!game.word) return { can: false, at: 0, reason: '请先选择咒语' };
      return { can: true, at: wordSeenAt ? wordSeenAt + READY_READ_MS : 0, reason: '' };
    }
    if (!game.word) return { can: false, at: 0, reason: '等待村长选词' };
    if (role === '村民') return { can: true, at: 0, reason: '' };
    return { can: true, at: wordSeenAt ? wordSeenAt + READY_READ_MS : 0, reason: '' };
  }

  /* ---------------- 玩家条 / 讨论 / 投票 / 结算 ---------------- */

  function rolePill(role) {
    if (role === '先知') return '<span class="role-pill role-seer">先知</span>';
    if (role === '狼人') return '<span class="role-pill role-wolf">狼人</span>';
    if (role === '村民') return '<span class="role-pill role-villager">村民</span>';
    return '';
  }

  function revealedSeatSet() {
    var set = {};
    if (!game) return set;
    if (game.phase === 'voteSeer') {
      (game.wolfSeats || []).forEach(function (seat) { set[Number(seat)] = true; });
    }
    if (game.phase === 'result' && game.result) {
      (game.result.revealedSeats || []).forEach(function (seat) { set[Number(seat)] = true; });
    }
    return set;
  }

  function renderPlayerStrip() {
    var el = $('#playerStrip');
    if (!el || !game) return;
    var players = Array.isArray(game.players) ? game.players.slice() : [];
    if (!players.length) {
      activeSeatRows().forEach(function (s) {
        players.push({ seat: s.seatIndex, name: s.name, role: null });
      });
    }
    players.sort(function (a, b) { return Number(a.seat) - Number(b.seat); });
    var active = activeSeats();
    var revealed = revealedSeatSet();
    var hostSeat = (typeof game.hostSeat === 'number') ? game.hostSeat : 0;
    var html = '';
    players.forEach(function (p) {
      var seat = Number(p.seat);
      var left = active.indexOf(seat) < 0;
      var isMe = seat === Number(mySeat);
      var badges = [];
      if (seat === hostSeat) badges.push('<span class="badge badge-host">房主</span>');
      if (seat === Number(game.mayorSeat)) badges.push('<span class="badge badge-mayor">村长</span>');
      if (isMe) badges.push('<span class="badge">你</span>');
      if (revealed[seat]) badges.push(rolePill(p.role));
      if (left) badges.push('<span class="badge">已离开</span>');
      var mark = '';
      if (!left && game.phase === 'deal') {
        var seatReady = !!(game.ready && game.ready[seat]) || (pendingReady && seat === Number(mySeat));
        mark = seatReady ? '<span class="mark">✓</span>' : '<span class="mark wait">○</span>';
      }
      html += '<span class="player-pill' + (isMe ? ' is-me' : '') + (left ? ' is-left' : '') + '">' +
        mark + '<span class="who">' + esc(p.name) + '</span>' + badges.join('') + '</span>';
    });
    el.innerHTML = html;
  }

  function discussionHTML() {
    var isMayor = Number(game.mayorSeat) === Number(mySeat);
    var wordVisible = window.WWG ? WWG.canSeeWord(game, mySeat) : false;
    var html = '<div class="card">' +
      '<div class="panel-title"><span>讨论阶段</span><span class="sub">4 分钟</span></div>' +
      '<p class="muted">你的身份：' + (isMayor ? '<span class="badge badge-mayor">村长</span>' : '') + '<b>？？？</b>（点击下方按钮查看）</p>' +
      '<button type="button" class="btn btn-ghost btn-block btn-sm" id="btnShowRole">查看我的身份 / 咒语</button>' +
      '</div>';

    html += '<div class="word-box is-hidden"><div class="word-label">魔法咒语</div>' +
      '<div class="word-placeholder">' + (wordVisible ? '咒语已隐藏，点击上方按钮查看' : '咒语保密中，投票开始时公开') + '</div></div>';

    html += '<div class="card">' +
      '<p class="hint">通过提问缩小范围。先知和狼人都知道咒语，注意谁在带节奏。</p></div>';

    if (isHost || isMayor) {
      html += '<div class="card host-panel">' +
        '<div class="panel-title"><span>' + (isMayor ? '村长宣布' : '房主宣布') + '</span><span class="sub">人工判定</span></div>' +
        '<div class="action-row">' +
        '<button type="button" class="btn btn-green" id="btnGuessCorrect">已猜对</button>' +
        '<button type="button" class="btn btn-danger" id="btnDeclareFail">提前判负</button>' +
        '</div>' +
        '<p class="hint">猜中咒语点“已猜对”，进入“狼人找先知”投票；未猜中点“提前判负”或超时，进入“村民找狼人”投票。</p>' +
        '</div>';
    } else {
      html += '<p class="hint">等待房主或村长宣布结果，或时间到自动进入投票。</p>';
    }
    return html;
  }

  function effectiveVote() {
    if (!game || !game.vote) return { vote: null, target: null, pending: false };
    var serverVote = (game.vote.votes && game.vote.votes[mySeat]) || null;
    var opt = pendingVote;
    if (opt && (opt.kind !== game.vote.kind || opt.startedAt !== game.vote.startedAt)) opt = null;
    var useOpt = !!opt && (!serverVote || Number(serverVote.at || 0) < opt.at);
    var chosen = useOpt ? { target: opt.target, at: opt.at } : serverVote;
    return { vote: chosen, target: chosen && chosen.target != null ? Number(chosen.target) : null, pending: useOpt };
  }

  function voteHTML() {
    var kind = game.vote && game.vote.kind;
    if (!kind) return '<div class="card wait-note">正在准备投票…</div>';
    var active = activeSeats();
    var eligible = window.WWG ? WWG.eligibleSeats(game, active, kind) : [];
    var iCanVote = eligible.indexOf(Number(mySeat)) >= 0;
    var targets = iCanVote && window.WWG ? WWG.targetableSeats(game, mySeat, active, kind) : [];
    var tally = window.WWG ? WWG.tallyVotes(game, active, kind) : { eligible: eligible, votedCount: 0, counts: {}, topSeats: [] };
    var ev = effectiveVote();
    var rawVote = ev.vote;
    var myTarget = ev.target;
    var targetStale = myTarget !== null && targets.indexOf(myTarget) < 0;
    if (targetStale) myTarget = null;
    var hasMyVote = !!(rawVote && !targetStale);
    var deadlinePassed = game.vote.deadline ? Date.now() >= game.vote.deadline : false;
    var eligibleCount = (tally.eligible && tally.eligible.length) || eligible.length;
    var votedCount = Number(tally.votedCount) || 0;

    var isSeerHunt = kind === 'seer';
    var title = isSeerHunt ? '狼人找先知' : '找出狼人';
    var desc = isSeerHunt
      ? '狼人身份已公开。每位狼人选 1 名非狼人；最高票中含先知，狼人胜，否则好人胜。'
      : '本局未猜中。所有非狼人各投 1 名其他玩家；最高票公开身份，其中有狼人则好人胜，否则狼人胜。';

    var html = '<div class="card vote-head">' +
      '<div class="vote-title">' + esc(title) + '</div>' +
      '<div class="vote-desc">' + esc(desc) + '</div>' +
      '</div>';

    if (isSeerHunt) {
      var wolfNames = (game.wolfSeats || []).map(function (seat) {
        return esc(nameOf(seat)) + (isSeatActive(seat) ? '' : '（已离开）');
      }).join('、');
      html += '<div class="wolf-reveal"><span>公开狼人</span><b>' + (wolfNames || '无') + '</b></div>';
    }

    if (window.WWG && WWG.canSeeWord(game, mySeat)) {
      html += '<div class="word-box"><div class="word-label">魔法咒语</div>' +
        '<div class="word-text">' + esc(game.word || '') + '</div></div>';
    } else {
      html += '<div class="word-box is-hidden"><div class="word-label">魔法咒语</div>' +
        '<div class="word-placeholder">结算时公开</div></div>';
    }

    if (iCanVote) {
      html += '<div class="card">' +
        '<div class="panel-title"><span>选择你的投票</span><span class="sub">可改票 · 结算公开</span></div>';
      if (!targets.length) {
        html += '<p class="hint">没有可投目标。</p>';
      } else {
        html += '<div class="vote-targets">';
        targets.forEach(function (seat) {
          var selected = myTarget === Number(seat);
          html += '<button type="button" class="vote-target' + (selected ? ' selected' : '') + '"' +
            ' data-target="' + Number(seat) + '"' + (deadlinePassed ? ' disabled' : '') + '>' +
            '<span class="vt-avatar">' + (Number(seat) + 1) + '</span>' +
            '<span class="vt-name">' + esc(nameOf(seat)) + '</span>' +
            (selected ? '<span class="vote-check">✓</span>' : '') +
            '</button>';
        });
        html += '</div>';
      }
      if (targetStale) html += '<p class="hint">你之前投的目标已离开，请重新选择。</p>';
      if (hasMyVote) {
        html += '<p class="hint">你已投给 <b>' + esc(nameOf(myTarget)) + '</b>，截止前可改票。</p>';
      } else {
        html += '<p class="hint">投票过程中不显示其他人投给谁；结算复盘会公开每位投票人的选择。</p>';
      }
      if (deadlinePassed) html += '<p class="hint">投票已截止，等待结算…</p>';
      html += '<div class="vote-progress"><span>已投</span>' +
        '<strong id="voteProgressText">' + votedCount + '/' + eligibleCount + '</strong></div>' +
        '</div>';
    } else {
      var waitText;
      if (!window.WWG || !WWG.roleOf(game, mySeat)) waitText = '你不在此局身份列表中，无法投票。';
      else if (isSeerHunt) waitText = '你不是狼人，等待狼人投票…';
      else if (WWG.roleOf(game, mySeat) === '狼人') waitText = '你是狼人，不能投票，等待村民投票…';
      else waitText = '你不在投票名单中，等待结算…';
      html += '<div class="card wait-note">' + esc(waitText) +
        '<div class="vote-progress"><span>已投</span><strong id="voteProgressText">' + votedCount + '/' + eligibleCount + '</strong></div>' +
        '</div>';
    }

    html += '<p class="hint">' + esc(isSeerHunt
      ? '同票并列全算：只要最高票中有先知，狼人胜。'
      : '同票并列全算：最高票玩家全部公开身份，其中有狼人则好人胜。') + '</p>';
    return html;
  }

  function reasonText(r) {
    if (!r) return '';
    if (r.reason === 'seer-found') return '最高票包含先知，狼人找到了先知。';
    if (r.reason === 'seer-safe') return '最高票没有先知，好人守住了先知。';
    if (r.reason === 'wolf-found') return '最高票玩家中有狼人，好人成功找出狼人。';
    if (r.reason === 'wolf-missed') return '最高票玩家中没有狼人，狼人躲过一劫。';
    if (r.reason === 'no-votes') return '无人投票，狼人获胜。';
    if (r.reason === 'abort') return '本局中止。';
    return '';
  }

  function validVoteEntries() {
    if (!game || !game.vote || !window.WWG) return [];
    var kind = game.vote.kind;
    var active = activeSeats();
    var votes = game.vote.votes || {};
    var deadline = Number(game.vote.deadline);
    var out = [];
    Object.keys(votes).forEach(function (k) {
      var voter = Number(k);
      var v = votes[k];
      if (!v || v.target == null) return;
      var target = Number(v.target);
      var at = Number(v.at);
      if (Number.isFinite(deadline) && (!Number.isFinite(at) || at > deadline)) return;
      if (WWG.eligibleSeats(game, active, kind).indexOf(voter) < 0) return;
      if (WWG.targetableSeats(game, voter, active, kind).indexOf(target) < 0) return;
      out.push({ voter: voter, target: target });
    });
    return out;
  }

  function votersByTarget() {
    var map = {};
    validVoteEntries().forEach(function (e) {
      (map[e.target] = map[e.target] || []).push(e.voter);
    });
    return map;
  }

  function voterChipsHtml(voters) {
    if (!voters || !voters.length) return '';
    var chips = voters.map(function (seat) {
      return '<span class="voter-chip">' + esc(nameOf(seat)) + '</span>';
    }).join('');
    return '<div class="tally-voters"><span class="voter-label">投票人</span>' + chips + '</div>';
  }

  function resultHTML() {
    var r = game.result;
    if (!r) return '<div class="card wait-note">正在结算…</div>';
    var villageWin = r.winner === 'village';
    var html = '<div class="result-banner ' + (villageWin ? 'win-village' : 'win-wolf') + '">' +
      '<div class="result-kicker">' + (villageWin ? '好人阵营' : '狼人阵营') + '</div>' +
      '<div class="result-title">' + (villageWin ? '好人阵营胜利' : '狼人阵营胜利') + '</div>' +
      '<div class="result-reason">' + esc(reasonText(r)) + '</div>' +
      '</div>';

    html += '<div class="word-box"><div class="word-label">本局魔法咒语</div>' +
      '<div class="word-text">' + esc(r.word || game.word || '') + '</div></div>';

    var revealed = Array.isArray(r.revealedSeats) ? r.revealedSeats : [];
    html += '<div class="card"><div class="panel-title"><span>公开身份</span>' +
      '<span class="sub">判定所需</span></div>';
    if (!revealed.length) {
      html += '<p class="hint">本局没有公开任何身份。</p>';
    } else {
      html += '<div class="reveal-list">';
      revealed.forEach(function (seat) {
        var p = (window.WWG && WWG.playerOf(game, seat)) || null;
        html += '<div class="reveal-row">' +
          '<span class="name">' + esc(p ? p.name : nameOf(seat)) +
          (isSeatActive(seat) ? '' : '（已离开）') + '</span>' +
          (p ? rolePill(p.role) : '') + '</div>';
      });
      html += '</div>';
    }
    html += '</div>';

    var counts = r.counts || {};
    var keys = Object.keys(counts);
    var votersMap = votersByTarget();
    html += '<div class="card"><div class="panel-title"><span>投票统计</span>' +
      '<span class="sub">结算公开</span></div>';
    if (!keys.length) {
      html += '<p class="hint">本局无人投票。</p>';
    } else {
      var top = (r.topSeats || []).map(Number);
      keys.map(Number).sort(function (a, b) {
        return (Number(counts[b]) - Number(counts[a])) || (a - b);
      }).forEach(function (seat) {
        var isTop = top.indexOf(seat) >= 0;
        html += '<div class="tally-row' + (isTop ? ' is-top' : '') + '">' +
          '<div class="tally-main"><span>' + esc(nameOf(seat)) + '</span>' +
          '<span>' + (Number(counts[seat]) || 0) + ' 票' + (isTop ? ' · 最高票' : '') + '</span></div>' +
          voterChipsHtml(votersMap[seat]) +
          '</div>';
      });
    }
    html += '</div>';

    html += '<div class="card review-cta">' +
      '<p class="review-cta-text">想知道每个人的身份、谁把票投给了谁？</p>' +
      '<button type="button" class="btn btn-secondary btn-block btn-review" id="btnReview">查看完整复盘</button>' +
      '</div>';

    if (isHost) {
      var enough = activeSeats().length >= MIN_PLAYERS;
      html += '<div class="card host-panel">' +
        '<div class="panel-title"><span>房主操作</span><span class="sub">' + activeSeats().length + ' 人在座</span></div>' +
        '<button type="button" class="btn btn-primary btn-block" id="btnRematch"' +
        (enough ? '' : ' disabled') + '>' + (enough ? '再来一局' : '至少 ' + MIN_PLAYERS + ' 人才能再来一局') + '</button>' +
        '<button type="button" class="btn btn-danger btn-block" id="btnDisband">解散房间</button>' +
        '</div>';
    } else {
      html += '<p class="hint">等待房主开始下一局，或自行离开。</p>' +
        '<button type="button" class="btn btn-ghost btn-block" id="btnLeaveResult">离开房间</button>';
    }
    return html;
  }

  /* ---------------- 实时刷新 / 自动推进 ---------------- */

  function clockText(ms) {
    if (window.WWG && typeof WWG.formatClock === 'function') return WWG.formatClock(ms);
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
    if (game.phase === 'discussion' && game.discussionDeadline) {
      remain = game.discussionDeadline - now;
    } else if ((game.phase === 'voteSeer' || game.phase === 'voteWolf') && game.vote && game.vote.deadline) {
      remain = game.vote.deadline - now;
    }
    if (timerEl) {
      if (remain === null) {
        timerEl.classList.add('hidden');
        timerEl.classList.remove('warn');
      } else {
        timerEl.classList.remove('hidden');
        timerEl.textContent = clockText(remain);
        timerEl.classList.toggle('warn', remain <= 10000);
      }
    }

    if (game.phase === 'deal') {
      var readyBtn = $('#btnReady');
      if (readyBtn) {
        var info = readyInfo();
        var isReady = !!(game.ready && game.ready[mySeat]) || pendingReady;
        var left = info.can ? Math.max(0, Math.ceil((info.at - now) / 1000)) : 0;
        readyBtn.disabled = isReady || !info.can || left > 0;
        if (isReady) readyBtn.textContent = '已确认，等待其他人';
        else if (!info.can) readyBtn.textContent = info.reason || '等待中';
        else if (left > 0) readyBtn.textContent = '请仔细阅读… ' + left;
        else readyBtn.textContent = '我记住了';
      }
      var confirmBtn = $('#btnConfirmWord');
      if (confirmBtn) {
        var confirmPending = !!(pendingWordConfirm && selectedWord && pendingWordConfirm === selectedWord);
        if (confirmPending) {
          confirmBtn.disabled = true;
          confirmBtn.textContent = '提交中…';
        } else if (!selectedWord) {
          confirmBtn.disabled = true;
          confirmBtn.textContent = '先选一个词';
        } else {
          var pickLeft = Math.max(0, Math.ceil((selectedAt + PICK_CONFIRM_MS - now) / 1000));
          confirmBtn.disabled = pickLeft > 0;
          confirmBtn.textContent = pickLeft > 0 ? '确认咒语（' + pickLeft + '）' : '确认咒语';
        }
      }
    }

    if ((game.phase === 'voteSeer' || game.phase === 'voteWolf') && game.vote) {
      var progressEl = $('#voteProgressText');
      if (progressEl && window.WWG) {
        var tally = WWG.tallyVotes(game, activeSeats(), game.vote.kind);
        var total = (tally.eligible && tally.eligible.length) || 0;
        progressEl.textContent = (Number(tally.votedCount) || 0) + '/' + total;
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
    if (!game || !window.WWG) return;
    var now = Date.now();

    if (game.phase === 'deal') {
      var active = activeSeats();
      var allReady = !!(game.word && WWG.allReady(game, active));
      if (allReady) {
        if (!allReadySince) allReadySince = now;
        if (isHost || now - allReadySince >= ALL_READY_GRACE_MS) autoStartDiscussion(now);
      } else {
        allReadySince = 0;
      }
      return;
    }

    if (game.phase === 'discussion' && game.discussionDeadline) {
      if (now >= game.discussionDeadline) {
        if (isHost || now >= game.discussionDeadline + TIMEOUT_GRACE_MS) autoTimeoutDiscussion(now);
      }
      return;
    }

    if (game.phase === 'voteSeer' || game.phase === 'voteWolf') {
      if (!game.vote) return;
      var tally = WWG.tallyVotes(game, activeSeats(), game.vote.kind);
      var eligibleCount = (tally.eligible && tally.eligible.length) || 0;
      var votedCount = Number(tally.votedCount) || 0;
      var allVoted = eligibleCount === 0 || votedCount >= eligibleCount;
      if (allVoted) {
        if (!allVotedSince) allVotedSince = now;
        if (now - allVotedSince >= ALL_VOTED_GRACE_MS) autoFinalizeVote(now);
      } else {
        allVotedSince = 0;
      }
      if (!allVoted && game.vote.deadline && now >= game.vote.deadline) {
        if (isHost || now >= game.vote.deadline + TIMEOUT_GRACE_MS) autoFinalizeVote(now);
      }
    }
  }

  function autoStartDiscussion(now) {
    if (!autoGate(now)) return;
    commit(function (s, row) {
      if (s.phase !== 'deal' || !s.word) return false;
      var active = activeFromRow(row);
      if (!WWG.allReady(s, active)) return false;
      return WWG.startDiscussion(s, Date.now());
    }, { status: 'playing' });
  }

  function autoTimeoutDiscussion(now) {
    if (!autoGate(now)) return;
    commit(function (s, row) {
      if (s.phase !== 'discussion' || !s.discussionDeadline) return false;
      var t = Date.now();
      if (t < s.discussionDeadline) return false;
      if (!isHost && t < s.discussionDeadline + TIMEOUT_GRACE_MS) return false;
      return WWG.enterVote(s, 'wolf', t);
    });
  }

  function autoFinalizeVote(now) {
    if (!autoGate(now)) return;
    commit(function (s, row) {
      if (s.phase !== 'voteSeer' && s.phase !== 'voteWolf') return false;
      if (!s.vote) return false;
      var active = activeFromRow(row);
      var tally = WWG.tallyVotes(s, active, s.vote.kind);
      var eligibleCount = (tally.eligible && tally.eligible.length) || 0;
      var votedCount = Number(tally.votedCount) || 0;
      var allVoted = eligibleCount === 0 || votedCount >= eligibleCount;
      var t = Date.now();
      var deadlinePassed = t >= s.vote.deadline;
      if (!allVoted && !deadlinePassed) return false;
      if (!allVoted && !isHost && t < s.vote.deadline + TIMEOUT_GRACE_MS) return false;
      if (typeof WWG.finalizeVote === 'function') {
        return WWG.finalizeVote(s, active, tally, t);
      }
      if (s.result) return false;
      s.result = WWG.makeResult(s, active, tally, t);
      s.phase = 'result';
      s.wordReveal = true;
      s.resultAt = t;
      return true;
    }, { status: 'finished' });
  }

  /* ---------------- 玩家操作 ---------------- */

  async function startGame() {
    if (!isHost) return;
    var count = activeSeats().length;
    if (count < MIN_PLAYERS) {
      toast('至少需要 ' + MIN_PLAYERS + ' 人');
      return;
    }
    var btn = $('#btnStartGame');
    await withBusy(btn, '开始中…', async function () {
      await ensureWords();
      var ok = await commit(function (s, row) {
        if (s.phase && s.phase !== 'waiting') return false;
        var seats = activeSeatRowsFrom(row);
        if (seats.length < MIN_PLAYERS || seats.length > MAX_PLAYERS) return false;
        return WWG.startRound(s, seats, wordLibrary, Date.now());
      }, { status: 'playing' });
      if (!ok) toast('开局失败，请重试');
    });
  }

  async function markReady() {
    if (!game || game.phase !== 'deal') return;
    var info = readyInfo();
    if (!info.can) {
      toast(info.reason || '现在还不能确认');
      return;
    }
    if (Date.now() < info.at) {
      toast('再看一眼身份和咒语');
      return;
    }
    pendingReady = true;
    renderAll(true);
    var ok = await commit(function (s, row) {
      if (s.phase !== 'deal') return false;
      var active = activeFromRow(row);
      if (active.indexOf(Number(mySeat)) < 0) return false;
      var role = WWG.roleOf(s, mySeat);
      if (!role) return false;
      if (!s.word) return false;
      if (Number(s.mayorSeat) !== Number(mySeat) && role !== '村民' && !WWG.canSeeWord(s, mySeat)) return false;
      s.ready = s.ready || {};
      s.ready[mySeat] = true;
      return true;
    });
    pendingReady = false;
    if (!ok) renderAll(true);
  }

  async function chooseWordAction(word) {
    if (!game || Number(game.mayorSeat) !== Number(mySeat)) return;
    pendingWordConfirm = word;
    renderAll(true);
    var ok = await commit(function (s, row) {
      if (s.phase !== 'deal') return false;
      return WWG.chooseWord(s, mySeat, word, Date.now());
    });
    pendingWordConfirm = null;
    if (ok) {
      selectedWord = null;
      selectedAt = 0;
    } else {
      toast('选词失败，可能已进入下一阶段');
    }
    renderAll(true);
  }

  async function forceStartDiscussion() {
    if (!isHost) return;
    var ok = await commit(function (s, row) {
      if (s.phase !== 'deal' || !s.word) return false;
      return WWG.startDiscussion(s, Date.now());
    }, { status: 'playing' });
    if (!ok) toast('当前不能开始讨论');
  }

  async function rerollMayorAction() {
    if (!isHost) return;
    await ensureWords();
    var ok = await commit(function (s, row) {
      if (s.phase !== 'deal' || s.word) return false;
      var active = activeFromRow(row);
      return WWG.rerollMayor(s, wordLibrary, Date.now(), active);
    });
    if (ok) toast('已重新抽取村长');
    else toast('当前不能重抽村长');
  }

  async function declareGuess(correct) {
    if (!isHost && !(game && Number(game.mayorSeat) === Number(mySeat))) return;
    var ok = await commit(function (s, row) {
      if (s.phase !== 'discussion' || !s.word) return false;
      return WWG.enterVote(s, correct ? 'seer' : 'wolf', Date.now());
    });
    if (!ok) toast('当前不能宣布，可能已进入结算');
  }

  async function castVote(target) {
    if (!game || !game.vote) return;
    if (game.vote.deadline && Date.now() > game.vote.deadline) {
      toast('投票已截止');
      return;
    }
    var myPending = {
      kind: game.vote.kind,
      startedAt: game.vote.startedAt,
      target: Number(target),
      at: Date.now()
    };
    pendingVote = myPending;
    renderAll(true);
    var ok = await commit(function (s, row) {
      if (s.phase !== 'voteSeer' && s.phase !== 'voteWolf') return false;
      if (!s.vote) return false;
      var t = Date.now();
      if (s.vote.deadline && t > s.vote.deadline) return false;
      var active = activeFromRow(row);
      if (WWG.eligibleSeats(s, active, s.vote.kind).indexOf(Number(mySeat)) < 0) return false;
      if (WWG.targetableSeats(s, mySeat, active, s.vote.kind).indexOf(Number(target)) < 0) return false;
      s.vote.votes = s.vote.votes || {};
      s.vote.votes[mySeat] = { target: Number(target), at: t };
      return true;
    });
    if (pendingVote === myPending) {
      pendingVote = null;
      renderAll(true);
    }
    if (!ok) toast('投票未提交，可能已截止');
  }

  async function rematch() {
    if (!isHost) return;
    await ensureWords();
    var ok = await commit(function (s, row) {
      if (s.phase !== 'result') return false;
      var seats = activeSeatRowsFrom(row);
      if (seats.length < MIN_PLAYERS || seats.length > MAX_PLAYERS) return false;
      return WWG.startRound(s, seats, wordLibrary, Date.now());
    }, { status: 'playing' });
    if (!ok) toast('再来一局失败，请重试');
  }

  async function leaveAction() {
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
    if (host) await disbandAndLeave();
    else await leaveRoom();
  }

  async function disbandAndLeave() {
    if (!roomCode) return;
    leaving = true;
    var code = roomCode;
    var seat = mySeat;
    var cid = clientId;
    for (var i = 0; i < 2; i++) {
      try {
        var row = await netGetRoom(code);
        if (row && row.state && !row.state.closed) {
          var base = row.state;
          var next = JSON.parse(JSON.stringify(base));
          next.closed = true;
          next.rev = (Number(base.rev) || 0) + 1;
          next._pushId = makePushId();
          next.updatedAt = Date.now();
          var res = await netUpdateGameState(code, next, 'finished', base.rev);
          if (res && res.ok) break;
        } else {
          break;
        }
      } catch (e) {
        console.warn('[werewords] disband write failed', e);
      }
      await sleep(300);
    }
    try { await netLeaveRoom(code, seat, cid); } catch (e) {}
    leaving = false;
    closeRoom('房间已解散');
  }

  async function leaveRoom() {
    if (!roomCode) {
      closeRoom('');
      return;
    }
    leaving = true;
    var code = roomCode;
    var seat = mySeat;
    var cid = clientId;
    try { await netLeaveRoom(code, seat, cid); } catch (e) { console.warn('[werewords] leave failed', e); }
    leaving = false;
    closeRoom('已离开房间');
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

  function showCopyFallback(text) {
    openModal('复制房间号',
      '<p>浏览器拦截了自动复制，请长按选中下面的房间号手动复制：</p>' +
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

  function copyRoom() {
    if (!roomCode) return;
    var text = roomCode;
    var settled = false;
    function finish(ok) {
      if (settled) return;
      settled = true;
      if (ok) toast('房间号已复制：' + text);
      else showCopyFallback(text);
    }
    // iOS 上 execCommand 经常「返回成功但没复制」，优先用 Clipboard API
    var isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIOS && navigator.clipboard && navigator.clipboard.writeText) {
      var p = null;
      try { p = navigator.clipboard.writeText(text); } catch (e) { p = null; }
      if (p && typeof p.then === 'function') {
        p.then(function () { finish(true); }, function () { finish(legacyCopy(text)); });
        setTimeout(function () { if (!settled) finish(legacyCopy(text)); }, 600);
        return;
      }
    }
    // 微信 / 安卓 / 桌面：手势内同步 execCommand 最可靠。
    // 成功后不再调 Clipboard API——部分厂商浏览器 writeText 会 resolve 却清空剪贴板。
    if (legacyCopy(text)) { finish(true); return; }
    finish(false);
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
      { label: '关闭', kind: 'btn-secondary', onClick: closeModal }
    ], { onDismiss: closeModal });
  }

  function rulesHTML() {
    var rows = '';
    for (var n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
      var wolves = n <= 6 ? 1 : 2;
      rows += '<tr><td>' + n + ' 人</td><td>1</td><td>' + wolves + '</td><td>' + (n - 1 - wolves) + '</td></tr>';
    }
    return '' +
      '<h3>身份配置</h3>' +
      '<table class="rules-table"><thead><tr><th>人数</th><th>先知</th><th>狼人</th><th>村民</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table>' +
      '<p>每局随机一位玩家担任<b>村长</b>（不额外增加身份牌）。村长也拥有上表中的一种身份，但具体身份隐藏；大家只知道谁是村长。</p>' +
      '<h3>流程</h3>' +
      '<p>1. 房主开局，随机村长；2. 村长从 5 个词中选 1 个；3. 所有人查看自己的身份（村长、先知、狼人可见咒语）；4. 4 分钟讨论；5. 村长或房主宣布“已猜对”、房主“提前判负”，超时自动判负。进入投票时，本局咒语会向所有人公开。</p>' +
      '<h3>猜对后的投票：狼人找先知</h3>' +
      '<p>公开所有狼人。每位狼人选 1 名非狼人；最高票（并列全算）中包含先知则狼人胜，否则好人胜。</p>' +
      '<h3>失败 / 超时后的投票：村民找狼人</h3>' +
      '<p>所有身份保持隐藏。除狼人外，每位玩家各投 1 名其他玩家；最高票（并列全算）玩家公开身份。只要其中有狼人，好人胜；否则狼人胜。无人投票则狼人胜。</p>' +
      '<h3>投票规则</h3>' +
      '<p>30 秒内可改票，投票过程中不显示票型；结算复盘会公开每位投票人的选择。全部有效票投完后会短暂等待再结算。</p>' +
      '<h3>结算公开</h3>' +
      '<p>结算只公开判定所需的身份；“完整复盘”会公开所有人的身份。</p>';
  }

  function showMyRole() {
    if (!game) return;
    var role = window.WWG ? WWG.roleOf(game, mySeat) : null;
    var isMayor = Number(game.mayorSeat) === Number(mySeat);
    var html = '<p>你的身份：' + (rolePill(role) || '<b>未知</b>') + (isMayor ? ' <span class="badge badge-mayor">村长</span>' : '') + '</p>';
    if (window.WWG && WWG.canSeeWord(game, mySeat)) {
      html += '<p>魔法咒语：<b class="gold">' + esc(game.word || '（尚未选词）') + '</b></p>';
    } else {
      html += '<p class="muted">你看不到本局咒语。</p>';
    }
    if (role === '狼人') {
      var mates = [];
      (game.players || []).forEach(function (p) {
        if (p && p.role === '狼人' && Number(p.seat) !== Number(mySeat)) mates.push(p);
      });
      html += '<p>狼队友：' + (mates.length
        ? mates.map(function (p) { return esc(p.name) + (isSeatActive(p.seat) ? '' : '（已离开）'); }).join('、')
        : '无（你是唯一的狼人）') + '</p>';
    }
    if (isMayor) html += '<p class="muted">大家知道你是村长，但不知道你的具体身份。</p>';
    openModal('我的身份', html, [
      { label: '关闭', kind: 'btn-secondary', onClick: closeModal }
    ], { onDismiss: closeModal });
  }

  function showReview() {
    if (!game) return;
    var r = game.result;
    var html = '';
    if (r) {
      html += '<p>本局咒语：<b class="gold">' + esc(r.word || game.word || '') + '</b></p>';
      html += '<p>结果：<b>' + (r.winner === 'village' ? '好人阵营胜利' : '狼人阵营胜利') + '</b>' +
        (reasonText(r) ? ' · ' + esc(reasonText(r)) : '') + '</p>';
    }
    html += '<div class="review-list">';
    var players = Array.isArray(game.players) ? game.players.slice() : [];
    players.sort(function (a, b) { return Number(a.seat) - Number(b.seat); });
    players.forEach(function (p) {
      var left = !isSeatActive(p.seat);
      html += '<div class="review-row">' +
        '<div class="left"><span class="name">' + esc(p.name) + '</span>' +
        (Number(p.seat) === Number(game.mayorSeat) ? '<span class="badge badge-mayor">村长</span>' : '') +
        (Number(p.seat) === Number(game.hostSeat || 0) ? '<span class="badge badge-host">房主</span>' : '') +
        (left ? '<span class="badge">已离开</span>' : '') + '</div>' +
        rolePill(p.role) + '</div>';
    });
    html += '</div>';
    if (r && r.counts && Object.keys(r.counts).length) {
      var top = (r.topSeats || []).map(Number);
      var votersMap = votersByTarget();
      html += '<h3>投票统计</h3><div class="tally-list">';
      Object.keys(r.counts).map(Number).sort(function (a, b) {
        return (Number(r.counts[b]) - Number(r.counts[a])) || (a - b);
      }).forEach(function (seat) {
        var isTop = top.indexOf(seat) >= 0;
        html += '<div class="tally-row' + (isTop ? ' is-top' : '') + '">' +
          '<div class="tally-main"><span>' + esc(nameOf(seat)) + '</span>' +
          '<span>' + (Number(r.counts[seat]) || 0) + ' 票' + (isTop ? ' · 最高票' : '') + '</span></div>' +
          voterChipsHtml(votersMap[seat]) +
          '</div>';
      });
      html += '</div>';
    }
    html += '<p class="hint">完整复盘会公开所有人的身份。</p>';
    openModal('本局复盘', html, [
      { label: '关闭', kind: 'btn-secondary', onClick: closeModal }
    ], { onDismiss: closeModal });
  }

  /* ---------------- 事件绑定 ---------------- */

  function bindGameBody() {
    var body = $('#gameBody');
    if (!body) return;

    var wordBtns = body.querySelectorAll('[data-word]');
    for (var i = 0; i < wordBtns.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          if (!game || game.phase !== 'deal' || Number(game.mayorSeat) !== Number(mySeat) || game.word) return;
          var word = btn.getAttribute('data-word');
          if (!word) return;
          if (selectedWord !== word) {
            selectedWord = word;
            selectedAt = Date.now();
          }
          renderAll(true);
        });
      })(wordBtns[i]);
    }

    var confirmBtn = $('#btnConfirmWord');
    if (confirmBtn) {
      confirmBtn.addEventListener('click', function () {
        if (!selectedWord || pendingWordConfirm) return;
        chooseWordAction(selectedWord);
      });
    }

    var readyBtn = $('#btnReady');
    if (readyBtn) {
      readyBtn.addEventListener('click', function () {
        if (pendingReady || readyBtn.disabled) return;
        markReady();
      });
    }

    var forceBtn = $('#btnForceStart');
    if (forceBtn) {
      forceBtn.addEventListener('click', async function () {
        var ok = await confirmDialog('还有人没确认身份，强制开始讨论？', { title: '强制开始', okText: '强制开始' });
        if (ok) forceStartDiscussion();
      });
    }

    var rerollBtn = $('#btnRerollMayor');
    if (rerollBtn) {
      rerollBtn.addEventListener('click', async function () {
        var ok = await confirmDialog('重新随机一位村长？所有身份不变，会重新生成 5 个候选词。', { title: '重抽村长', okText: '重抽' });
        if (ok) rerollMayorAction();
      });
    }

    var roleBtn = $('#btnShowRole');
    if (roleBtn) roleBtn.addEventListener('click', showMyRole);

    var correctBtn = $('#btnGuessCorrect');
    if (correctBtn) {
      correctBtn.addEventListener('click', async function () {
        var ok = await confirmDialog('确认魔法咒语已被猜对？将公开所有狼人，并进入“狼人找先知”投票。', {
          title: '已猜对', okText: '已猜对'
        });
        if (ok) declareGuess(true);
      });
    }

    var failBtn = $('#btnDeclareFail');
    if (failBtn) {
      failBtn.addEventListener('click', async function () {
        var ok = await confirmDialog('确认本局失败？所有身份保持隐藏，进入“村民找狼人”投票。', {
          title: '提前判负', okText: '判负', danger: true
        });
        if (ok) declareGuess(false);
      });
    }

    var targetBtns = body.querySelectorAll('[data-target]');
    for (var j = 0; j < targetBtns.length; j++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var target = Number(btn.getAttribute('data-target'));
          if (!Number.isInteger(target)) return;
          var ev = effectiveVote();
          if (ev.target === target) return;
          castVote(target);
        });
      })(targetBtns[j]);
    }

    var reviewBtn = $('#btnReview');
    if (reviewBtn) reviewBtn.addEventListener('click', showReview);

    var rematchBtn = $('#btnRematch');
    if (rematchBtn) {
      rematchBtn.addEventListener('click', async function () {
        var ok = await confirmDialog('立即开始下一局？将重新分配身份并随机村长。', { title: '再来一局', okText: '开始' });
        if (ok) rematch();
      });
    }

    var disbandBtn = $('#btnDisband');
    if (disbandBtn) disbandBtn.addEventListener('click', leaveAction);

    var leaveResultBtn = $('#btnLeaveResult');
    if (leaveResultBtn) leaveResultBtn.addEventListener('click', leaveRoom);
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

    var copyBtns = ['btnCopyRoom', 'btnCopyRoom2', 'btnCopyRoomGame'];
    copyBtns.forEach(function (id) {
      var b = $(id);
      if (b) b.addEventListener('click', copyRoom);
    });

    var overlay = $('#modalOverlay');
    if (overlay) {
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) dismissModal();
      });
    }
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') dismissModal();
    });

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') recover();
    });
    window.addEventListener('online', recover);
    window.addEventListener('pageshow', function (e) {
      if (e.persisted) recover();
    });
  }

  window.WO = {
    state: function () { return game; },
    room: function () { return room; },
    seat: function () { return mySeat; },
    host: function () { return isHost; },
    code: function () { return roomCode; },
    isClosed: function () { return closed; }
  };
})();





