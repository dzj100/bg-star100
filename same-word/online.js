/**
 * online.js — 同词相遇 联机控制器（window.SWN）
 *
 * 只负责房间 / 座位 / 状态同步；不渲染 DOM、不拼 HTML。
 * 依赖：shared/online（transport + room + sync SDK）、game.js（SWG.mergeState / markDeparted）
 *
 * 同步内核（订阅/轮询/rev 乐观锁/冲突重试/生命周期恢复）已抽到
 * shared/online/sync.js；本文件只保留同词相遇专属的规则钩子、等待室视图、
 * 埋点与对外 API。
 */

(function () {
  'use strict';

  const DEFAULT_PENDING = { mode: 'duel', timeLimit: 0, roundLimit: 10 };
  const TIME_OPTIONS = [0, 15, 30, 60];
  const MIN_ROUNDS = 5;
  const MAX_ROUNDS = 50;
  const TRACK_ROUND_KEY = 'sameword-track-round';

  const _cfg = {
    sessionKey: 'sameword-online',
    prefsKey: 'sameword-prefs',
    title: '同词相遇',
    maxPlayers: 4,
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

  /* ============================================================
     小工具
     ============================================================ */

  function _emit(name) {
    const fn = _hooks[name];
    if (typeof fn !== 'function') return;
    const args = Array.prototype.slice.call(arguments, 1);
    try { fn.apply(null, args); } catch (e) { console.error('[SWN] hook ' + name + ' threw:', e); }
  }

  function _getLocalState() {
    if (typeof _hooks.getState !== 'function') return null;
    try { return _hooks.getState() || null; } catch (e) { console.warn('[SWN] getState threw:', e); return null; }
  }

  function _merge(local, remote, ctx) {
    const G = window.SWG;
    if (G && typeof G.mergeState === 'function') {
      try { return G.mergeState(local, remote, { seat: ctx.seat, isHost: ctx.isHost }); }
      catch (e) { console.error('[SWN] SWG.mergeState failed, fallback merge:', e); }
    } else {
      console.warn('[SWN] SWG.mergeState unavailable');
    }
    // 退化：房主保留本地，成员接受远端
    return ctx.isHost ? Object.assign({}, remote, local) : remote;
  }

  function _normTime(v) {
    const n = Number(v);
    return TIME_OPTIONS.indexOf(n) >= 0 ? n : 0;
  }

  function _normRounds(v) {
    const n = Math.round(Number(v));
    if (!isFinite(n)) return DEFAULT_PENDING.roundLimit;
    return Math.min(MAX_ROUNDS, Math.max(MIN_ROUNDS, n));
  }

  function _pendingFrom(state) {
    const fallback = { mode: DEFAULT_PENDING.mode, timeLimit: DEFAULT_PENDING.timeLimit, roundLimit: DEFAULT_PENDING.roundLimit };
    if (!state || typeof state !== 'object') return fallback;
    if (state.pending && typeof state.pending === 'object') {
      return {
        mode: state.pending.mode === 'party' ? 'party' : 'duel',
        timeLimit: _normTime(state.pending.timeLimit),
        roundLimit: _normRounds(state.pending.roundLimit),
      };
    }
    if (state.mode) {
      return {
        mode: state.mode === 'party' ? 'party' : 'duel',
        timeLimit: _normTime(state.settings && state.settings.timeLimit),
        roundLimit: _normRounds(state.settings && state.settings.roundLimit),
      };
    }
    return fallback;
  }

  function _cleanName(raw) {
    const G = window.SWG;
    if (G && typeof G.validateName === 'function') {
      const r = G.validateName(raw);
      if (r && r.ok) return r.name;
      return null;
    }
    const s = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    return s ? s.slice(0, 12) : null;
  }

  function _makeWaitingState(pending, rev, seat) {
    return sync.stamp({
      schema: 1,
      pending: { mode: pending.mode, timeLimit: pending.timeLimit, roundLimit: pending.roundLimit },
    }, rev, { waiting: true, seat: seat });
  }

  /* ============================================================
     会话 / 埋点（同词相遇专属）
     ============================================================ */

  /** 昵称/偏好另存，供创建表单预填（UI 可选读取） */
  function _savePrefs(name, pending) {
    try {
      localStorage.setItem(_cfg.prefsKey, JSON.stringify({
        name: name || _name,
        mode: pending.mode, timeLimit: pending.timeLimit, roundLimit: pending.roundLimit,
      }));
    } catch (e) {}
  }

  function _readTrackRound() {
    try {
      const v = JSON.parse(localStorage.getItem(TRACK_ROUND_KEY) || 'null');
      if (v && v.room && v.at && Date.now() - v.at < 12 * 3600 * 1000) return v;
    } catch (e) {}
    return null;
  }

  function _writeTrackRound(no) {
    try {
      localStorage.setItem(TRACK_ROUND_KEY, JSON.stringify({
        room: sync.getRoomCode(), gameNo: no, at: Date.now(),
      }));
    } catch (e) {}
  }

  function _clearTrackRound() {
    try {
      const v = _readTrackRound();
      if (!v || v.room === sync.getRoomCode()) localStorage.removeItem(TRACK_ROUND_KEY);
    } catch (e) {}
  }

  function _noteGameStart(state) {
    if (!sync.isHost() || !state || state.phase !== 'playing') return;
    const no = Number(state.gameNo) || 1;
    if (no <= _trackGameNo) return;
    _trackGameNo = no;
    _writeTrackRound(no);
    const names = Array.isArray(state.seatNames) ? state.seatNames : [];
    const ghosts = Array.isArray(state.departed) ? state.departed : [];
    const players = Math.max(1, names.length - ghosts.length);
    try { if (window.BG && typeof BG.onlineStart === 'function') BG.onlineStart(players); } catch (e) {}
  }

  function _noteGameEnd(result) {
    _trackGameNo = 0;
    try { if (window.BG && typeof BG.onlineEnd === 'function') BG.onlineEnd(result || 'left'); } catch (e) {}
  }

  /* ============================================================
     远端差异钩子（同词相遇字段语义）
     ============================================================ */

  /** 远端覆盖了房主字段（成员用旧快照写入）→ 稍后补推 */
  function _checkHostDrift(local, remote) {
    if (!local || !local.phase || !remote || !remote.phase) return false;
    const keys = ['phase', 'round', 'gameNo', 'result', 'deadline'];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (local[k] !== remote[k]) return true;
    }
    return false;
  }

  /* 别的端用旧快照写入时，自己刚做的动作（出词/表态/认证/准备）可能从远端消失：
     本地合并后仍保留，此时补推一次把「自己的字段」写回去（按 at 比较，幂等） */
  function _checkOwnMismatch(merged, remote, seat) {
    if (seat === null || !merged || !remote) return false;
    const s = seat;
    const at = function (v) { return v && typeof v === 'object' ? (Number(v.at) || 0) : 0; };
    const keys = ['subs', 'ready', 'decisions'];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const a = merged[k] && merged[k][s];
      const b = remote[k] && remote[k][s];
      if (a && at(a) > at(b)) return true;
    }
    const ca = (merged.claims && merged.claims[s]) || {};
    const cb = (remote.claims && remote.claims[s]) || {};
    const tos = Object.keys(ca);
    for (let j = 0; j < tos.length; j++) {
      const t = tos[j];
      if (ca[t] && at(ca[t]) > at(cb[t])) return true;
    }
    return false;
  }

  /* ============================================================
     共享同步控制器
     ============================================================ */

  const sync = OnlineSDK.createSyncController({
    roomClient: ONLINE_NET.room,
    sessionKey: _cfg.sessionKey,
    logTag: '[SWN]',
    pollMs: 2500,
    resubMs: 2000,
    retryMs: [200, 500, 1000],
    staleTsMs: 3000,
    waitingDebounceMs: 160,
    hooks: {
      getState: _getLocalState,
      mergeState: _merge,
      checkHostDrift: _checkHostDrift,
      checkOwnMismatch: _checkOwnMismatch,
      onSetup: function (info) {
        _waitingSig = '';
        _name = info.name || '';
        _trackGameNo = 0;
        const tr = _readTrackRound();
        if (tr && tr.room === info.code) _trackGameNo = Number(tr.gameNo) || 0;
      },
      onWaiting: function (row, info) {
        if (!row) return;
        if (info && (info.reset || info.statusChanged)) _waitingSig = '';
        _emitWaiting(row);
      },
      onWaitingSaved: function (row, pending) {
        _savePrefs(_name, pending);
        _waitingSig = '';
        _emitWaiting(row);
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
        _emit('onPlayerLeft', info);

        if (!sync.isHost()) return;                 // 成员只 toast，由房主统一处理
        if (sync.getStatus() === 'waiting') return; // 等待室：仅刷新座位即可

        const G = window.SWG;
        const st = _getLocalState();
        if (!st) return;
        if (G && typeof G.markDeparted === 'function') {
          try { G.markDeparted(st, info.seat, Date.now()); }
          catch (e) { console.warn('[SWN] SWG.markDeparted failed:', e); return; }
        }
        sync.pushState(st).then(function (r) {
          if (!r || !r.ok) console.warn('[SWN] markDeparted push failed, polling will resync');
        });
      },
      onPushApplied: function (state) {
        _noteGameStart(state);
      },
      onStarted: function () {
        _waitingSig = '';
      },
      onBeforeLeave: function (ctx) {
        if (ctx.wasHost && ctx.status === 'playing') _noteGameEnd('left');
      },
      makeClosedFallbackState: function () {
        return { schema: 1, pending: DEFAULT_PENDING };
      },
      onClearTrack: _clearTrackRound,
      onTeardown: function () {
        _waitingSig = '';
        _name = '';
        _trackGameNo = 0;
      },
      getPending: function (state) {
        return _pendingFrom(state);
      },
      normalizePending: function (cur, patch) {
        const p = patch || {};
        return {
          mode: p.mode === 'party' ? 'party' : (p.mode === 'duel' ? 'duel' : cur.mode),
          timeLimit: p.timeLimit === undefined ? cur.timeLimit : _normTime(p.timeLimit),
          roundLimit: p.roundLimit === undefined ? cur.roundLimit : _normRounds(p.roundLimit),
        };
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
    if (o.title) _cfg.title = o.title;
    if (typeof o.maxPlayers === 'number' && o.maxPlayers > 0) _cfg.maxPlayers = o.maxPlayers;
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

  function getSeats() {
    return sync.getSeats();
  }

  function getSeat() { return sync.getSeat(); }

  function isHost() { return sync.isHost(); }

  function getRoomView() {
    const code = sync.getRoomCode();
    if (!code) return null;
    const seats = getSeats();
    const lastRoom = sync.getLastRoom();
    const pending = _pendingFrom(lastRoom && lastRoom.state);
    const hostSeat = seats.filter(function (s) { return s.seatIndex === 0; })[0];
    const maxSeats = Math.min(4, _cfg.maxPlayers);
    const countsOk = pending.mode === 'duel' ? seats.length === 2 : seats.length >= 3;
    return {
      code: code,
      seat: sync.getSeat(),
      isHost: sync.isHost(),
      status: sync.getStatus(),
      hostName: hostSeat ? hostSeat.name : '',
      seats: seats,
      pending: pending,
      canStart: !!sync.isHost() && countsOk && seats.length <= maxSeats,
    };
  }

  function _viewSig(view) {
    return [
      view.code, view.seat, view.isHost ? 1 : 0, view.status, view.hostName,
      view.seats.map(function (s) { return s.seatIndex + ':' + s.name; }).join(','),
      view.pending.mode, view.pending.timeLimit, view.pending.roundLimit,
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
    const mode = o.mode === 'party' ? 'party' : 'duel';
    const pending = {
      mode: mode,
      timeLimit: _normTime(o.timeLimit),
      roundLimit: _normRounds(o.roundLimit),
    };
    const waitingState = _makeWaitingState(pending, 1, 0);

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
    console.log('[SWN] room created:', code);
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
    console.log('[SWN] joined room', code, 'seat', res.seatIndex);
    return { seat: res.seatIndex };
  }

  function tryRestore() {
    return sync.tryRestore();
  }

  /* ============================================================
     导出
     ============================================================ */

  window.SWN = {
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
    leave: function () { return sync.leave(); },
    tryRestore: tryRestore,
  };
})();
