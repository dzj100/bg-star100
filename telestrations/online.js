/**
 * online.js — 传情画意OL 联机控制器（window.CQN）
 *
 * 负责房间 / 座位 / 状态同步、等待室设置、房主 hostTick 与限时计时器、时钟校准与埋点。
 * 渲染由 render.js（window.CQR）负责，通过 init 注入回调协作。
 */

(function () {
  'use strict';

  const PENDING_KEYS = ['wordMode', 'timed'];
  const TRACK_ROOM_KEY = 'cqhy-track';
  const HOST_TICK_MS = 300;
  const CLIENT_TICK_MS = 200;

  const _cfg = {
    sessionKey: 'cqhy-online',
    prefsKey: 'cqhy-prefs',
    title: '传情画意',
    maxPlayers: 10,
  };

  const _hooks = {
    getState: null,
    onWaiting: null,
    onState: null,
    onClosed: null,
    onPlayerLeft: null,
    onNet: null,
    onClock: null,
  };

  let _waitingSig = '';
  let _name = '';
  let _trackGameNo = 0;
  let _trackEnded = false;

  let _pumpTimer = null;
  let _pumping = false;
  let _pumpAgain = false;
  let _returningWaiting = false;
  let _lastReturnTry = 0;

  let _hostTimer = null;
  let _clientTimer = null;
  let _clockKey = '';
  let _clockOffset = 0;

  /* ============================================================
     小工具
     ============================================================ */

  function _Game() { return window.CQGame || null; }

  function _emit(name) {
    const fn = _hooks[name];
    if (typeof fn !== 'function') return;
    const args = Array.prototype.slice.call(arguments, 1);
    try { fn.apply(null, args); } catch (e) { console.error('[CQN] hook ' + name + ' threw:', e); }
  }

  function _getLocalState() {
    if (typeof _hooks.getState !== 'function') return null;
    try { return _hooks.getState() || null; } catch (e) { console.warn('[CQN] getState threw:', e); return null; }
  }

  function _clone(v) {
    try { return JSON.parse(JSON.stringify(v)); } catch (e) { return v; }
  }

  function _mergeWith(local, remote, ctx) {
    const G = _Game();
    if (!remote) return local;
    if (!local) return remote;
    let baseLocal = local;
    if (ctx && ctx.isHost) {
      // 房主以当前实时状态为准：重试中的旧推送快照 / 过早合并的本地副本不能把已推进的阶段写回去
      const live = _getLocalState();
      if (live && live.phase) {
        const lg = Number(live.gameNo) || 0;
        const lo = Number(local.gameNo) || 0;
        if (lg > lo || (lg === lo && (live.phase === 'waiting' || local.phase === 'waiting'
          || (Number(live.stageSeq) || 0) >= (Number(local.stageSeq) || 0)))) {
          baseLocal = live;
        }
      }
    }
    if (G && typeof G.mergeState === 'function') {
      try { return G.mergeState(baseLocal, remote, { seat: ctx.seat, isHost: ctx.isHost }); }
      catch (e) { console.error('[CQN] mergeState failed, fallback merge:', e); }
    } else {
      console.warn('[CQN] CQGame.mergeState unavailable');
    }
    return ctx.isHost ? Object.assign({}, remote, baseLocal) : remote;
  }

  function _defaultPending() {
    const G = _Game();
    if (G && typeof G.normalizePending === 'function') {
      try { return G.normalizePending({}); } catch (e) {}
    }
    return { wordMode: 'cards', timed: true };
  }

  function _normPending(patch) {
    const G = _Game();
    if (G && typeof G.normalizePending === 'function') {
      try {
        const r = G.normalizePending(patch || {});
        return { wordMode: r.wordMode, timed: r.timed };
      } catch (e) { console.warn('[CQN] normalizePending failed:', e); }
    }
    const p = (patch && typeof patch === 'object') ? patch : {};
    return {
      wordMode: p.wordMode === 'free' ? 'free' : 'cards',
      timed: p.timed === false ? false : true,
    };
  }

  function _pendingFrom(state) {
    if (state && typeof state === 'object') {
      if (state.pending && typeof state.pending === 'object') return _normPending(state.pending);
      if (state.wordMode || state.timed !== undefined) {
        return _normPending({ wordMode: state.wordMode, timed: state.timed });
      }
    }
    return _defaultPending();
  }

  function _cleanName(raw) {
    const G = _Game();
    if (G && typeof G.validateName === 'function') {
      const r = G.validateName(raw);
      if (r && r.ok) return r.name;
      return null;
    }
    const s = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    return s ? s.slice(0, 12) : null;
  }

  function _waitingGameNo() {
    const lr = sync.getLastRoom();
    const st = lr && lr.state;
    if (st && typeof st === 'object') {
      const n = Number(st.gameNo);
      if (isFinite(n) && n >= 0) return Math.floor(n);
    }
    return 0;
  }

  function _makeWaitingState(pending, rev, seat) {
    const p = _normPending(pending || _defaultPending());
    const G = _Game();
    const gameNo = _waitingGameNo();
    const state = G && typeof G.createWaitingState === 'function'
      ? G.createWaitingState({ gameNo: gameNo, wordMode: p.wordMode, timed: p.timed })
      : { schema: 1, phase: 'waiting', gameNo: gameNo, pending: p };
    return sync.stamp(state, rev, { waiting: true, seat: seat });
  }

  function _initialWaitingState(pending) {
    const p = _normPending(pending || _defaultPending());
    const G = _Game();
    const state = G && typeof G.createWaitingState === 'function'
      ? G.createWaitingState({ gameNo: 0, wordMode: p.wordMode, timed: p.timed })
      : { schema: 1, phase: 'waiting', gameNo: 0, pending: p };
    return sync.stamp(state, 1, { waiting: true, seat: 0 });
  }

  /* ============================================================
     会话 / 偏好 / 埋点
     ============================================================ */

  function _savePrefs(name, pending) {
    try {
      const p = _normPending(pending || _defaultPending());
      localStorage.setItem(_cfg.prefsKey, JSON.stringify({ name: name || _name, pending: p }));
    } catch (e) {}
  }

  function _readTrackRound() {
    try {
      const v = JSON.parse(localStorage.getItem(TRACK_ROOM_KEY) || 'null');
      if (v && v.room && v.at && Date.now() - v.at < 12 * 3600 * 1000) return v;
    } catch (e) {}
    return null;
  }

  function _writeTrackRound(no, ended) {
    try {
      localStorage.setItem(TRACK_ROOM_KEY, JSON.stringify({
        room: sync.getRoomCode(), gameNo: no, ended: !!ended, at: Date.now(),
      }));
    } catch (e) {}
  }

  function _clearTrackRound() {
    try {
      const v = _readTrackRound();
      if (!v || v.room === sync.getRoomCode()) localStorage.removeItem(TRACK_ROOM_KEY);
    } catch (e) {}
  }

  function _isGamePhase(state) {
    return !!(state && state.phase && state.phase !== 'waiting' && state.phase !== 'finished');
  }

  function _noteGameStart(state) {
    if (!sync.isHost() || !_isGamePhase(state)) return;
    if (state.phase === 'RESULT') {
      // 若因重连首次看到的是 RESULT，也要补记开局
    }
    const no = Number(state.gameNo) || 0;
    if (no <= 0 || no <= _trackGameNo) return;
    _trackGameNo = no;
    _trackEnded = false;
    _writeTrackRound(no, false);
    const G = _Game();
    let players = 1;
    try {
      if (G && typeof G.activeSeats === 'function') players = G.activeSeats(state).length;
      else if (Array.isArray(state.order)) players = state.order.length;
    } catch (e) {}
    players = Math.max(1, players);
    try { if (window.BG && typeof BG.onlineStart === 'function') BG.onlineStart(players); } catch (e) {}
  }

  function _resultTagOf(state) {
    let tag = 'offtrack';
    try {
      const G = _Game();
      const r = state.result || (G && typeof G.resultInfo === 'function' ? G.resultInfo(state) : null);
      if (r && Number(r.successAlbums) > 0) tag = 'success';
    } catch (e) {}
    return tag;
  }

  function _recordResult(state) {
    const no = Number(state.gameNo) || 0;
    if (_trackGameNo !== no || _trackEnded) return;
    _trackEnded = true;
    _writeTrackRound(no, true);
    const tag = _resultTagOf(state);
    try {
      if (window.BG && typeof BG.onlineEnd === 'function') BG.onlineEnd(tag);
    } catch (e) {}
  }

  function _noteResult(state) {
    if (!sync.isHost() || !state || state.phase !== 'RESULT') return;
    _recordResult(state);
  }

  function noteLocalResult(state) {
    if (!sync.isHost() || !_isGamePhase(state)) return;
    if (state.phase !== 'REVEAL' && state.phase !== 'RESULT') return;
    _noteGameStart(state);
    _recordResult(state);
  }

  function _endActiveRound(result) {
    if (_trackGameNo && !_trackEnded) {
      _trackEnded = true;
      try { if (window.BG && typeof BG.onlineEnd === 'function') BG.onlineEnd(result || 'abort'); } catch (e) {}
    }
  }

  /* ============================================================
     差异比较钩子
     ============================================================ */

  function _sameValue(a, b) {
    if (a === b) return true;
    if (a == null || b == null) return a == null && b == null;
    if (typeof a !== 'object' || typeof b !== 'object') return false;
    const aArr = Array.isArray(a);
    if (aArr !== Array.isArray(b)) return false;
    if (aArr) {
      if (a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) {
        if (!_sameValue(a[i], b[i])) return false;
      }
      return true;
    }
    const ka = Object.keys(a).filter(function (k) { return a[k] !== undefined; });
    const kb = Object.keys(b).filter(function (k) { return b[k] !== undefined; });
    if (ka.length !== kb.length) return false;
    for (let i = 0; i < ka.length; i++) {
      const k = ka[i];
      if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
      if (!_sameValue(a[k], b[k])) return false;
    }
    return true;
  }

  function _stateCoreDiffers(a, b) {
    if (!a || !b) return true;
    const keys = {};
    Object.keys(a).forEach(function (k) { keys[k] = true; });
    Object.keys(b).forEach(function (k) { keys[k] = true; });
    const skip = { rev: true, _ts: true, _pushId: true };
    const all = Object.keys(keys);
    for (let i = 0; i < all.length; i++) {
      const k = all[i];
      if (skip[k]) continue;
      if (!_sameValue(a[k], b[k])) return true;
    }
    return false;
  }

  function _hostFieldKeys() {
    const G = _Game();
    const base = (G && Array.isArray(G.HOST_FIELDS) && G.HOST_FIELDS.length)
      ? G.HOST_FIELDS
      : ['phase', 'stageSeq', 'order', 'names', 'departed', 'wordMode', 'timed',
        'wordOffers', 'deadline', 'hostNow', 'step', 'albums'];
    return ['gameNo', 'schema', 'pending'].concat(base);
  }

  function _checkHostDrift(local, remote) {
    if (!local || !local.phase || !remote || !remote.phase) return false;
    const keys = _hostFieldKeys();
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (!_sameValue(local[k], remote[k])) return true;
    }
    return false;
  }

  function _checkOwnMismatch(merged, remote, seat) {
    if (seat === null || seat === undefined || !merged || !remote) return false;
    const key = String(seat);
    const a = merged.acts && merged.acts[key];
    const b = remote.acts && remote.acts[key];
    if (!a) return false;
    if (!b) return true;
    if (Number(a.stageSeq) !== Number(b.stageSeq)) return true;
    const aa = Number(a.at) || 0, ba = Number(b.at) || 0;
    if (aa !== ba) return aa > ba;
    return String(a.id || '') > String(b.id || '');
  }

  /* ============================================================
     时钟 / 计时器
     ============================================================ */

  function _deadlineActive(state) {
    if (!state || typeof state.deadline !== 'number') return false;
    if (state.phase === 'PROMPT') return true;
    if (state.phase === 'TASK' && (Number(state.step) % 2 === 1)) return true;
    return false;
  }

  function _noteClock(st) {
    if (!st) return;
    const key = String(st.stageSeq) + '|' + String(st.deadline);
    if (key !== _clockKey) {
      _clockKey = key;
      const hn = Number(st.hostNow);
      if (isFinite(hn) && hn > 0) _clockOffset = hn - Date.now();
      else _clockOffset = 0;
      if (typeof window !== 'undefined' && window.CQR && typeof window.CQR.onStageClockReset === 'function') {
        try { window.CQR.onStageClockReset(st.stageSeq); } catch (e) {}
      }
    }
  }

  function _emitClock() {
    const st = _getLocalState();
    if (!st || typeof st.deadline !== 'number') return;
    const serverNow = Date.now() + _clockOffset;
    const remain = st.deadline - serverNow;
    const info = { state: st, stageSeq: st.stageSeq, deadline: st.deadline, remain: remain, now: serverNow };
    if (typeof _hooks.onClock === 'function') _emit('onClock', info);
    if (window.CQR && typeof window.CQR.onClockTick === 'function') {
      try { window.CQR.onClockTick(info); } catch (e) { console.warn('[CQN] CQR.onClockTick threw:', e); }
    }
  }

  function _stopTimers() {
    if (_hostTimer) { clearInterval(_hostTimer); _hostTimer = null; }
    if (_clientTimer) { clearInterval(_clientTimer); _clientTimer = null; }
    if (_pumpTimer) { clearTimeout(_pumpTimer); _pumpTimer = null; }
  }

  function _syncTimers(st) {
    const active = !!(st && _isGamePhase(st) && _deadlineActive(st));
    if (active) {
      if (!_clientTimer) {
        _clientTimer = setInterval(_emitClock, CLIENT_TICK_MS);
      }
      if (sync.isHost() && !_hostTimer) {
        _hostTimer = setInterval(function () {
          const cur = _getLocalState();
          if (!cur || !_isGamePhase(cur) || !_deadlineActive(cur)) { _syncTimers(cur); return; }
          hostPump();
        }, HOST_TICK_MS);
      }
      if (!sync.isHost() && _hostTimer) { clearInterval(_hostTimer); _hostTimer = null; }
    } else {
      if (_hostTimer) { clearInterval(_hostTimer); _hostTimer = null; }
      if (_clientTimer) { clearInterval(_clientTimer); _clientTimer = null; }
    }
  }

  function _afterState(st) {
    _noteClock(st);
    _syncTimers(st);
  }

  function _emitState(st, meta) {
    if (!st) return;
    _afterState(st);
    _emit('onState', st, meta || { status: sync.getStatus() });
  }

  /* ============================================================
     房主泵：应用 acts / 超时推进 / 推送
     ============================================================ */

  function _pushState(st) {
    if (!st) return Promise.resolve({ ok: false, state: null });
    return sync.pushState(st).catch(function (e) {
      console.warn('[CQN] pushState rejected:', e);
      return { ok: false, state: st };
    });
  }

  // 房主对局状态推送串行合并：进行中再有变化只标记，完成后推送最新状态，避免旧快照排堆
  let _hostPushBusy = false;
  let _hostPushAgain = false;
  function _pushHost(st) {
    if (!sync.isHost()) return _pushState(st);
    if (_hostPushBusy) { _hostPushAgain = true; return Promise.resolve({ ok: true, queued: true }); }
    _hostPushBusy = true;
    _hostPushAgain = false;
    return _pushState(st).then(function (r) {
      _hostPushBusy = false;
      if (_hostPushAgain) {
        _hostPushAgain = false;
        const cur = _getLocalState();
        if (cur && cur.phase && cur.phase !== 'waiting') _pushHost(cur);
      }
      return r;
    }, function (e) {
      _hostPushBusy = false;
      _hostPushAgain = false;
      return { ok: false, state: st };
    });
  }

  function _scheduleHostPump(delay) {
    if (_pumpTimer) return;
    _pumpTimer = setTimeout(function () {
      _pumpTimer = null;
      hostPump();
    }, typeof delay === 'number' ? delay : 15);
  }

  function _hostCtx() {
    return {
      bank: window.CQ_WORDS,
      rng: Math.random,
      now: Date.now(),
    };
  }

  function hostPump() {
    if (_pumping) { _pumpAgain = true; return; }
    if (_returningWaiting || !sync.isHost()) return;
    const S = _getLocalState();
    if (!S || !S.phase || S.phase === 'waiting' || !sync.getRoomCode()) return;
    const G = _Game();
    if (!G) return;
    if (S.phase === 'PROMPT' || S.phase === 'TASK' || S.phase === 'REVEAL') {
      // 继续
    } else if (S.phase === 'RESULT') {
      if (!S.acts || !Object.keys(S.acts).length) { _syncTimers(S); return; }
    } else {
      return;
    }
    _pumping = true;
    const beforeActs = JSON.stringify(S.acts || {});
    let changed = false;
    try { changed = !!G.hostTick(S, _hostCtx()); }
    catch (e) { console.error('[CQN] hostTick failed:', e); }
    _pumping = false;
    if (_pumpAgain) { _pumpAgain = false; _scheduleHostPump(0); }

    if (G.shouldAbort && G.shouldAbort(S)) {
      _returnWaiting(G.toWaiting(S), { msg: '在座人数不足，回到等候室' });
      return;
    }
    const afterActs = JSON.stringify(S.acts || {});
    if (!changed && beforeActs === afterActs) { _syncTimers(S); return; }
    _emitState(S, { status: sync.getStatus() });
    _pushHost(S);
  }

  async function _returnWaiting(waitingState, opts) {
    opts = opts || {};
    if (_returningWaiting || !sync.isHost()) return false;
    const now = Date.now();
    if (opts.silent && now - _lastReturnTry < 2500) return false;
    _lastReturnTry = now;
    const G = _Game();
    let w = waitingState;
    if (!w || w.phase !== 'waiting') {
      const cur = _getLocalState();
      w = G && typeof G.toWaiting === 'function'
        ? G.toWaiting(cur && cur.phase !== 'waiting' ? cur : null, { wordMode: _defaultPending().wordMode, timed: _defaultPending().timed })
        : { schema: 1, phase: 'waiting', gameNo: 0, pending: _defaultPending() };
    }
    _returningWaiting = true;
    let r = null;
    try { r = await _pushState(w); } catch (e) { r = null; }
    _returningWaiting = false;
    if (r && r.ok) {
      _stopTimers();
      if (!opts.silent) _emit('onState', null, { waiting: true });
      if (!opts.silent && typeof window !== 'undefined' && window.CQR && typeof window.CQR.toast === 'function') {
        try { window.CQR.toast(opts.msg || '已回到等候室', 'ok'); } catch (e) {}
      }
      return true;
    }
    return false;
  }

  /* ============================================================
     共享同步控制器
     ============================================================ */

  const sync = OnlineSDK.createSyncController({
    roomClient: ONLINE_NET.room,
    sessionKey: _cfg.sessionKey,
    logTag: '[cqhy]',
    pollMs: 2500,
    resubMs: 2000,
    retryMs: [200, 500, 1000],
    staleTsMs: 3000,
    waitingDebounceMs: 160,
    hooks: {
      getState: _getLocalState,
      mergeState: _mergeWith,
      mergeWaiting: function (local, remote) {
        if (local && local.phase === 'waiting') {
          const G = _Game();
          const p = _normPending(local.pending || {});
          const gameNo = Math.max(Number(local.gameNo) || 0, (remote && remote.phase === 'waiting') ? (Number(remote.gameNo) || 0) : 0);
          return G && typeof G.createWaitingState === 'function'
            ? G.createWaitingState({ gameNo: gameNo, wordMode: p.wordMode, timed: p.timed })
            : { schema: 1, phase: 'waiting', gameNo: gameNo, pending: p };
        }
        return _mergeWith(local, remote, { seat: sync.getSeat(), isHost: sync.isHost() });
      },
      isWaitingPush: function (state) {
        return !!(state && state.phase === 'waiting');
      },
      statusFor: function (state, current) {
        if (!state) return current || 'waiting';
        if (state.phase === 'waiting') return 'waiting';
        if (state.phase === 'finished') return 'finished';
        return 'playing';
      },
      beforeWaitingPush: function (last, remote, ctx) {
        // 房主本地仍是等待态、远端已开局：拒绝把对局覆盖回等候室。
        // 房主主动结束本局/回等候室时 ctx.status 仍为 playing，允许切回 waiting。
        if (ctx.isHost && ctx.status === 'waiting'
          && last && last.phase === 'waiting'
          && remote && remote.phase && remote.phase !== 'waiting') {
          return { ok: false, state: remote };
        }
        return null;
      },
      checkHostDrift: _checkHostDrift,
      checkOwnMismatch: _checkOwnMismatch,
      onSetup: function (info) {
        _waitingSig = '';
        _name = info.name || '';
        _trackGameNo = 0;
        _trackEnded = false;
        _clockKey = '';
        _clockOffset = 0;
        _stopTimers();
        const tr = _readTrackRound();
        if (tr && tr.room === info.code) {
          _trackGameNo = Number(tr.gameNo) || 0;
          _trackEnded = !!tr.ended;
        }
      },
      onWaiting: function (row, info) {
        if (!row) return;
        if (info && (info.reset || info.statusChanged)) _waitingSig = '';
        _emitWaiting();
      },
      onWaitingSaved: function (row, pending) {
        _savePrefs(_name, pending);
        _waitingSig = '';
        _emitWaiting();
      },
      onState: function (merged, meta) {
        _emitState(merged, meta);
        if (sync.isHost() && merged && (merged.phase === 'PROMPT' || merged.phase === 'TASK' || merged.phase === 'REVEAL')
          && merged.acts && Object.keys(merged.acts).length) {
          _scheduleHostPump();
        }
      },
      onClosed: function (reason) {
        _stopTimers();
        _emit('onClosed', reason);
      },
      onNet: function (online, silent) {
        _emit('onNet', online, silent);
      },
      onSeatLeft: function (info) {
        const G = _Game();
        if (sync.isHost()) {
          const st = _getLocalState();
          if (sync.getStatus() !== 'waiting' && st && _isGamePhase(st) && G && typeof G.markDeparted === 'function') {
            try {
              let out = G.markDeparted(st, info.seat, { now: Date.now() });
              if (!out) out = st;
              if (out.phase === 'waiting') {
                _returningWaiting = false;
                _pushState(out).then(function (r) {
                  if (!r || !r.ok) console.warn('[CQN] markDeparted waiting push failed, polling will resync');
                });
              } else {
                _emitState(out, { status: sync.getStatus() });
                _pushState(out).then(function (r) {
                  if (!r || !r.ok) console.warn('[CQN] markDeparted push failed, polling will resync');
                });
                _syncTimers(out);
              }
            } catch (e) { console.warn('[CQN] markDeparted failed:', e); }
          } else {
            _waitingSig = '';
            _emitWaiting();
          }
        }
        _emit('onPlayerLeft', info);
      },
      onPushApplied: function (state, status) {
        if (!state) return;
        _afterState(state);
        if (state.phase === 'waiting' || status === 'waiting') {
          if (sync.isHost()) {
            _endActiveRound('abort');
            _trackGameNo = 0;
            _trackEnded = false;
            _clearTrackRound();
          }
          _waitingSig = '';
          _emitWaiting();
          return;
        }
        if (!sync.isHost()) {
          const local = _getLocalState();
          if (!local || _stateCoreDiffers(local, state)) {
            _emitState(state, { status: status || sync.getStatus() });
          }
          return;
        }
        // 房主：回灌本地（例如 startGame 首次进入对局 / 推送合并了远端 acts）。
        // 若推送快照在途中已被房主本地新状态超越，以本地为准合并并补推，避免旧快照回灌覆盖。
        const local = _getLocalState();
        let eff = state;
        const G = _Game();
        if (local && local.phase && local.phase !== 'waiting' && local.gameNo === state.gameNo
          && (Number(local.stageSeq) || 0) >= (Number(state.stageSeq) || 0) && G && typeof G.mergeState === 'function') {
          try { eff = G.mergeState(local, state, { seat: sync.getSeat(), isHost: true }); }
          catch (e) { eff = local; }
        }
        if (!local || _stateCoreDiffers(local, eff)) {
          _emitState(eff, { status: status || sync.getStatus() });
        }
        if (_stateCoreDiffers(eff, state)) {
          _pushHost(eff);
        }
        _noteGameStart(eff);
        if (eff.phase === 'RESULT') {
          _noteResult(eff);
        } else if (_isGamePhase(eff)) {
          if (eff.acts && Object.keys(eff.acts).length) _scheduleHostPump();
        }
      },
      onStarted: function () {
        _waitingSig = '';
      },
      onBeforeLeave: function (ctx) {
        if (ctx && ctx.status === 'playing') _endActiveRound('left');
      },
      makeClosedFallbackState: function () {
        const G = _Game();
        const p = _defaultPending();
        if (G && typeof G.createWaitingState === 'function') {
          return G.createWaitingState({ gameNo: _waitingGameNo(), wordMode: p.wordMode, timed: p.timed });
        }
        return { schema: 1, phase: 'waiting', gameNo: 0, pending: p };
      },
      onClearTrack: function () {
        _clearTrackRound();
      },
      onTeardown: function () {
        _waitingSig = '';
        _name = '';
        _trackGameNo = 0;
        _trackEnded = false;
        _pumping = false;
        _pumpAgain = false;
        _returningWaiting = false;
        _clockKey = '';
        _clockOffset = 0;
        _stopTimers();
      },
      getPending: function (state) {
        return _pendingFrom(state);
      },
      normalizePending: function (cur, patch) {
        const p = patch || {};
        const mergedPatch = Object.assign({}, cur || {});
        for (let i = 0; i < PENDING_KEYS.length; i++) {
          const k = PENDING_KEYS[i];
          if (p[k] !== undefined) mergedPatch[k] = p[k];
        }
        return _normPending(mergedPatch);
      },
      makeWaitingState: function (pending, rev, seat) {
        return _makeWaitingState(pending, rev, seat);
      },
    },
  });

  /* ============================================================
     生命周期
     ============================================================ */

  function init(opts) {
    const o = opts || {};
    if (o.sessionKey) {
      _cfg.sessionKey = o.sessionKey;
      sync.setSessionKey(o.sessionKey);
    }
    if (o.prefsKey) _cfg.prefsKey = o.prefsKey;
    if (o.title) _cfg.title = o.title;
    if (typeof o.maxPlayers === 'number' && o.maxPlayers > 0) {
      _cfg.maxPlayers = Math.min(10, o.maxPlayers);
    }
    _hooks.getState = o.getState || null;
    _hooks.onWaiting = o.onWaiting || null;
    _hooks.onState = o.onState || null;
    _hooks.onClosed = o.onClosed || null;
    _hooks.onPlayerLeft = o.onPlayerLeft || null;
    _hooks.onNet = o.onNet || null;
    _hooks.onClock = o.onClock || null;
  }

  /* ============================================================
     房间视图
     ============================================================ */

  function getSeats() { return sync.getSeats(); }
  function getSeat() { return sync.getSeat(); }
  function isHost() { return sync.isHost(); }

  function getPrefs() {
    try {
      const raw = JSON.parse(localStorage.getItem(_cfg.prefsKey) || 'null');
      if (raw && typeof raw === 'object') {
        return { name: typeof raw.name === 'string' ? raw.name : '', pending: _normPending(raw.pending || {}) };
      }
    } catch (e) {}
    return { name: '', pending: _defaultPending() };
  }

  function getRoomView() {
    const code = sync.getRoomCode();
    if (!code) return null;
    const seats = getSeats();
    const lastRoom = sync.getLastRoom();
    const lastState = lastRoom && lastRoom.state;
    const pending = _pendingFrom(lastState);
    const hostSeat = seats.filter(function (s) { return s.seatIndex === 0; })[0];
    const maxSeats = Math.min(10, _cfg.maxPlayers);
    const G = _Game();
    const canStart = !!sync.isHost() && sync.getStatus() === 'waiting'
      && seats.length >= 3 && seats.length <= maxSeats
      && (!G || !G.startAllowed || G.startAllowed(seats));
    return {
      code: code,
      seat: sync.getSeat(),
      isHost: sync.isHost(),
      status: sync.getStatus(),
      hostName: hostSeat ? hostSeat.name : '',
      seats: seats,
      pending: pending,
      gameNo: Number(lastState && lastState.gameNo) || 0,
      canStart: canStart,
    };
  }

  function _viewSig(view) {
    return [
      view.code, view.seat, view.isHost ? 1 : 0, view.status, view.hostName, view.gameNo,
      view.seats.map(function (s) { return s.seatIndex + ':' + s.name; }).join(','),
      view.pending.wordMode, view.pending.timed ? 1 : 0,
      view.canStart ? 1 : 0,
    ].join('|');
  }

  function _emitWaiting() {
    if (!sync.getRoomCode()) return;
    const view = getRoomView();
    if (!view) return;
    const sig = _viewSig(view);
    if (sig === _waitingSig) return;
    _waitingSig = sig;
    _emit('onWaiting', view);
  }

  /* ============================================================
     创建 / 加入 / 恢复
     ============================================================ */

  async function createRoom(opts) {
    const o = opts || {};
    const name = _cleanName(o.name);
    if (!name) throw new Error('请输入1~12字的昵称');
    const pending = _normPending(
      (o.pending === undefined || o.pending === null) ? _defaultPending() : o.pending
    );
    const waitingState = _initialWaitingState(pending);

    const code = await ONLINE_NET.room.createRoom(name, waitingState, 'waiting');

    const row = {
      id: ONLINE_NET.room.fullId(code),
      host_name: name,
      status: 'waiting',
      seats: [{ name: name, seatIndex: 0 }],
      state: waitingState,
    };
    _savePrefs(name, pending);
    sync.enterRoom({
      code: code,
      seat: 0,
      isHost: true,
      name: name,
      status: 'waiting',
      row: row,
      initial: 'waiting',
    });
    console.log('[CQN] room created:', code);
    return { code: code, seat: 0 };
  }

  async function joinRoom(opts) {
    const o = opts || {};
    const code = String(o.code == null ? '' : o.code).trim();
    if (!/^\d{4}$/.test(code)) throw new Error('请输入4位房间号');
    const name = _cleanName(o.name);
    if (!name) throw new Error('请输入1~12字的昵称');

    const res = await ONLINE_NET.room.joinRoom(code, name);
    const row = res.room || {};
    const status = row.status === 'playing' ? 'playing'
      : (row.status === 'finished' ? 'finished' : 'waiting');

    _savePrefs(name, _pendingFrom(row.state));
    sync.enterRoom({
      code: code,
      seat: res.seatIndex,
      isHost: false,
      name: name,
      status: status,
      row: row,
      initial: status === 'waiting' ? 'waiting' : (row.state ? 'apply' : 'none'),
    });
    console.log('[CQN] joined room', code, 'seat', res.seatIndex);
    return { seat: res.seatIndex };
  }

  function tryRestore() {
    return sync.tryRestore();
  }

  /* ============================================================
     对局动作 / 房主控制
     ============================================================ */

  async function startGame() {
    if (!sync.isHost()) return { ok: false, error: 'NOT_HOST' };
    const view = getRoomView();
    if (!view || view.status !== 'waiting') return { ok: false, error: 'WRONG_PHASE' };
    const G = _Game();
    if (!G) return { ok: false, error: 'NO_ENGINE' };
    const seats = view.seats.map(function (s) { return { seatIndex: s.seatIndex, name: s.name }; });
    const state = G.createGame({
      seats: seats,
      wordMode: view.pending.wordMode,
      timed: view.pending.timed,
      gameNo: (Number(view.gameNo) || 0) + 1,
      bank: window.CQ_WORDS,
      rng: Math.random,
      now: Date.now(),
    });
    if (!state) return { ok: false, error: 'INVALID_SEATS' };
    const ok = await sync.startGame(state);
    if (!ok) return { ok: false, error: 'START_FAILED' };
    _afterState(state);
    const local = _getLocalState();
    if (!local || _stateCoreDiffers(local, state)) _emitState(state, { status: 'playing' });
    return { ok: true, state: state };
  }

  /**
   * 本地发起动作：成员写 acts[seat] 并推送；房主直接 hostPump 应用并推送。
   * 返回 { ok, act } 或 { ok:false, error }。
   */
  function sendAct(type, payload) {
    if (!sync.getRoomCode()) return { ok: false, error: 'NO_ROOM' };
    const G = _Game();
    const st = _getLocalState();
    const seat = sync.getSeat();
    if (!G || !st || seat === null || seat === undefined) return { ok: false, error: 'NO_GAME' };
    const r = G.submitAct(st, seat, type, payload, Date.now());
    if (!r || !r.ok) return { ok: false, error: (r && r.error) || 'INVALID_ACT' };
    _emitState(st, { status: sync.getStatus() });
    if (sync.isHost()) {
      hostPump();
    } else {
      _pushState(st);
    }
    return { ok: true, act: r.act };
  }

  async function hostControl(action) {
    if (!sync.isHost()) return { ok: false, error: 'NOT_HOST' };
    const G = _Game();
    const st = _getLocalState();
    if (!G || !st) return { ok: false, error: 'NO_GAME' };
    const res = G.hostControl(st, action, { seat: 0, now: Date.now() });
    if (!res || !res.accepted) return { ok: false, error: (res && res.reason) || 'INVALID_ACT' };
    const next = res.state || st;
    if (action === 'endGame' || next.phase === 'waiting') {
      _returningWaiting = true;
      let r = null;
      try { r = await _pushState(next); } catch (e) { r = null; }
      _returningWaiting = false;
      if (!r || !r.ok) return { ok: false, error: 'PUSH_FAILED' };
      return { ok: true, state: next };
    }
    _emitState(next, { status: sync.getStatus() });
    _pushHost(next);
    if (next.phase === 'PROMPT' || next.phase === 'TASK') {
      if (next.acts && Object.keys(next.acts).length) _scheduleHostPump();
    }
    return { ok: true, state: next };
  }

  /** 房主切换等候室设置（防抖推送由 shared sync 处理） */
  function setWaiting(patch) {
    return sync.setWaiting(patch);
  }

  function getPending() {
    const st = _getLocalState();
    if (st && st.phase === 'waiting') return _normPending(st.pending || {});
    return _pendingFrom(sync.getLastRoom() && sync.getLastRoom().state);
  }

  function getLocalState() { return _getLocalState(); }

  /* ============================================================
     导出
     ============================================================ */

  window.CQN = {
    init: init,
    createRoom: createRoom,
    joinRoom: joinRoom,
    startGame: startGame,
    sendAct: sendAct,
    hostControl: hostControl,
    setWaiting: setWaiting,
    getPending: getPending,
    getLocalState: getLocalState,
    noteLocalResult: noteLocalResult,
    getRoomView: getRoomView,
    getSeats: getSeats,
    getSeat: getSeat,
    isHost: isHost,
    getStatus: function () { return sync.getStatus(); },
    getPrefs: getPrefs,
    pushState: function (state) { return _pushState(state); },
    hostPump: hostPump,
    pull: function () { return sync.pullNow(); },
    leave: function () { return sync.leave(); },
    tryRestore: tryRestore,
  };
})();
