/**
 * online.js — 冒牌艺术家 联机控制器（window.FAN）
 *
 * 只负责房间 / 座位 / 状态同步；不渲染 DOM、不拼 HTML。
 * 依赖：shared/online（transport + room + sync SDK）、game.js（FAGame.mergeState / markDeparted / ...）
 *
 * 同步内核（订阅/轮询/rev 乐观锁/冲突重试/生命周期恢复）在 shared/online/sync.js；
 * 本文件保留冒牌艺术家专属钩子：房主选主题等待态、acts 主流程、阶段状态映射、离席与埋点。
 */

(function () {
  'use strict';

  const PENDING_KEYS = ['category'];
  const TRACK_ROUND_KEY = 'fa-track';

  const _cfg = {
    sessionKey: 'fa-online',
    prefsKey: 'fa-prefs',
    title: '冒牌艺术家',
    maxPlayers: 10,
  };

  const _hooks = {
    getState: null,
    onWaiting: null,
    onState: null,
    onClosed: null,
    onPlayerLeft: null,
    onNet: null,
  };

  let _waitingSig = '';
  let _name = '';
  let _trackGameNo = 0;
  let _trackEnded = false;

  /* ============================================================
     小工具
     ============================================================ */

  function _Game() { return window.FAGame || null; }

  function _emit(name) {
    const fn = _hooks[name];
    if (typeof fn !== 'function') return;
    const args = Array.prototype.slice.call(arguments, 1);
    try { fn.apply(null, args); } catch (e) { console.error('[FAN] hook ' + name + ' threw:', e); }
  }

  function _getLocalState() {
    if (typeof _hooks.getState !== 'function') return null;
    try { return _hooks.getState() || null; } catch (e) { console.warn('[FAN] getState threw:', e); return null; }
  }

  function _mergeWith(local, remote, ctx) {
    const G = _Game();
    if (!remote) return local;
    if (!local) return remote;
    if (G && typeof G.mergeState === 'function') {
      try { return G.mergeState(local, remote, { seat: ctx.seat, isHost: ctx.isHost }); }
      catch (e) { console.error('[FAN] FAGame.mergeState failed, fallback merge:', e); }
    } else {
      console.warn('[FAN] FAGame.mergeState unavailable');
    }
    return ctx.isHost ? Object.assign({}, remote, local) : remote;
  }

  function _defaultPending() {
    const G = _Game();
    if (G && typeof G.normalizePending === 'function') {
      try { return G.normalizePending({}); } catch (e) {}
    }
    return { category: 'animal' };
  }

  function _normPending(patch) {
    const G = _Game();
    if (G && typeof G.normalizePending === 'function') {
      try {
        const r = G.normalizePending(patch || {});
        return { category: r.category };
      } catch (e) { console.warn('[FAN] FAGame.normalizePending failed:', e); }
    }
    const p = (patch && typeof patch === 'object') ? patch : {};
    const allowed = ['animal', 'food', 'object', 'place', 'activity', 'role'];
    return { category: allowed.indexOf(p.category) >= 0 ? p.category : 'animal' };
  }

  function _pendingFrom(state) {
    if (state && typeof state === 'object') {
      if (state.pending && typeof state.pending === 'object') return _normPending(state.pending);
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

  /** 等候室主题修改（setWaiting）用：沿用当前等待态的 gameNo，仅替换 pending.category */
  function _makeWaitingState(pending, rev, seat) {
    const p = _normPending(pending || _defaultPending());
    const G = _Game();
    const gameNo = _waitingGameNo();
    const state = G && typeof G.createWaitingState === 'function'
      ? G.createWaitingState({ gameNo: gameNo, category: p.category })
      : { schema: 1, phase: 'waiting', gameNo: gameNo, pending: p };
    return sync.stamp(state, rev, { waiting: true, seat: seat });
  }

  function _initialWaitingState(pending) {
    const p = _normPending(pending || _defaultPending());
    const G = _Game();
    const state = G && typeof G.createWaitingState === 'function'
      ? G.createWaitingState({ gameNo: 0, category: p.category })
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
      const v = JSON.parse(localStorage.getItem(TRACK_ROUND_KEY) || 'null');
      if (v && v.room && v.at && Date.now() - v.at < 12 * 3600 * 1000) return v;
    } catch (e) {}
    return null;
  }

  function _writeTrackRound(no, ended) {
    try {
      localStorage.setItem(TRACK_ROUND_KEY, JSON.stringify({
        room: sync.getRoomCode(), gameNo: no, ended: !!ended, at: Date.now(),
      }));
    } catch (e) {}
  }

  function _clearTrackRound() {
    try {
      const v = _readTrackRound();
      if (!v || v.room === sync.getRoomCode()) localStorage.removeItem(TRACK_ROUND_KEY);
    } catch (e) {}
  }

  function _isGamePhase(state) {
    return !!(state && state.phase && state.phase !== 'waiting' && state.phase !== 'finished');
  }

  function _noteGameStart(state) {
    if (!sync.isHost() || !state || !_isGamePhase(state)) return;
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

  function _noteResult(state) {
    if (!sync.isHost() || !state || state.phase !== 'result') return;
    const no = Number(state.gameNo) || 0;
    if (_trackGameNo !== no || _trackEnded) return;
    _trackEnded = true;
    _writeTrackRound(no, true);
    try {
      if (window.BG && typeof BG.onlineEnd === 'function') {
        BG.onlineEnd(state.winner === 'fake' ? 'fake' : 'artists');
      }
    } catch (e) {}
  }

  function _endActiveRound(result) {
    if (_trackGameNo && !_trackEnded) {
      _trackEnded = true;
      try { if (window.BG && typeof BG.onlineEnd === 'function') BG.onlineEnd(result || 'abort'); } catch (e) {}
    }
  }

  /* ============================================================
     差异钩子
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
      : ['phase', 'order', 'names', 'departed', 'category', 'word', 'fakeSeat', 'startSeat', 'turn',
        'strokes', 'votes', 'voteResult', 'guess', 'guessCorrect', 'winner', 'endReason'];
    return ['gameNo', 'schema', 'pending'].concat(base);
  }

  /** 远端覆盖了房主字段（成员用旧快照写入）→ 稍后补推 */
  function _checkHostDrift(local, remote) {
    if (!local || !local.phase || !remote || !remote.phase) return false;
    const keys = _hostFieldKeys();
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (!_sameValue(local[k], remote[k])) return true;
    }
    return false;
  }

  /** 成员自己的待处理动作未被房主确认/被旧快照覆盖 → 补推 */
  function _checkOwnMismatch(merged, remote, seat) {
    if (seat === null || seat === undefined || !merged || !remote) return false;
    const s = seat;
    const a = merged.acts && merged.acts[String(s)];
    const b = remote.acts && remote.acts[String(s)];
    if (!a) return false;
    if (!b) return true;
    const aa = Number(a.at) || 0, ba = Number(b.at) || 0;
    if (aa !== ba) return aa > ba;
    return String(a.id || '') > String(b.id || '');
  }

  /* ============================================================
     共享同步控制器
     ============================================================ */

  const sync = OnlineSDK.createSyncController({
    roomClient: ONLINE_NET.room,
    sessionKey: _cfg.sessionKey,
    logTag: '[FAN]',
    pollMs: 2500,
    resubMs: 2000,
    retryMs: [200, 500, 1000],
    staleTsMs: 3000,
    waitingDebounceMs: 160,
    hooks: {
      getState: _getLocalState,
      mergeState: _mergeWith,
      mergeWaiting: function (local, remote) {
        // 等待态推送：房主回等候室/结束本局时以本地等候态为准；
        // 仅等待→等待场景沿用常规合并（gameNo 取大、pending 以房主为准）。
        if (local && local.phase === 'waiting') {
          const G = _Game();
          const p = _normPending(local.pending || {});
          const gameNo = Math.max(Number(local.gameNo) || 0, (remote && remote.phase === 'waiting') ? (Number(remote.gameNo) || 0) : 0);
          return G && typeof G.createWaitingState === 'function'
            ? G.createWaitingState({ gameNo: gameNo, category: p.category })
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
        // 房主主动「结束本局 / 再来一局」时 ctx.status 仍为 playing，允许切回 waiting。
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
        _emit('onState', merged, meta);
      },
      onClosed: function (reason) {
        _emit('onClosed', reason);
      },
      onNet: function (online, silent) {
        _emit('onNet', online, silent);
      },
      onSeatLeft: function (info) {
        if (sync.isHost() && sync.getStatus() !== 'waiting') {
          const G = _Game();
          const st = _getLocalState();
          if (st && G && typeof G.markDeparted === 'function'
            && st.phase && st.phase !== 'waiting' && st.phase !== 'result') {
            try {
              G.markDeparted(st, info.seat, { bank: window.FA_WORDS, rng: Math.random, now: Date.now() });
              const abort = typeof G.shouldAbort === 'function' && G.shouldAbort(st);
              if (st.phase === 'result') {
                _noteGameStart(st);
                sync.pushState(st).then(function (r) {
                  if (!r || !r.ok) console.warn('[FAN] markDeparted(result) push failed, polling will resync');
                });
              } else if (!abort) {
                sync.pushState(st).then(function (r) {
                  if (!r || !r.ok) console.warn('[FAN] markDeparted push failed, polling will resync');
                });
              }
              // abort（在座 <2）由渲染层 onPlayerLeft 置回等候室
            } catch (e) { console.warn('[FAN] FAGame.markDeparted failed:', e); }
          }
        }
        _emit('onPlayerLeft', info);
      },
      onPushApplied: function (state, status) {
        if (!state) return;
        if (!sync.isHost()) {
          const local = _getLocalState();
          if (!local || _stateCoreDiffers(local, state)) {
            _emit('onState', state, { status: status || sync.getStatus() });
          }
          return;
        }
        if (state.phase === 'result') {
          _noteGameStart(state);
          _noteResult(state);
          return;
        }
        if (state.phase === 'waiting' || status === 'waiting') {
          _endActiveRound('abort');
          _trackGameNo = 0;
          _trackEnded = false;
          _clearTrackRound();
          return;
        }
        if (_isGamePhase(state) && state.acts && Object.keys(state.acts).length) {
          const local = _getLocalState();
          const merged = _mergeWith(local || state, state, { seat: sync.getSeat(), isHost: true });
          if (merged && merged.phase !== 'result' && merged.acts && Object.keys(merged.acts).length) {
            _emit('onState', merged, { status: status || sync.getStatus() });
          }
        }
        if (_isGamePhase(state)) _noteGameStart(state);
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
          return G.createWaitingState({ gameNo: _waitingGameNo(), category: p.category });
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
      && (!G || !G.canStart || G.canStart(seats));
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
      view.pending.category,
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
    console.log('[FAN] room created:', code);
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
    console.log('[FAN] joined room', code, 'seat', res.seatIndex);
    return { seat: res.seatIndex };
  }

  function tryRestore() {
    return sync.tryRestore();
  }

  /* ============================================================
     导出
     ============================================================ */

  window.FAN = {
    init: init,
    createRoom: createRoom,
    joinRoom: joinRoom,
    startGame: function (state) { return sync.startGame(state); },
    setWaiting: function (patch) { return sync.setWaiting(patch); },
    pushState: function (state) { return sync.pushState(state); },
    pull: function () { return sync.pullNow(); },
    getRoomView: getRoomView,
    getSeats: getSeats,
    getSeat: getSeat,
    isHost: isHost,
    getStatus: function () { return sync.getStatus(); },
    getPrefs: getPrefs,
    leave: function () { return sync.leave(); },
    tryRestore: tryRestore,
  };
})();
