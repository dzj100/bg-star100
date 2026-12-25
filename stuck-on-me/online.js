/**
 * online.js — 贴我头上 联机控制器（window.SON）
 *
 * 只负责房间 / 座位 / 状态同步；不渲染 DOM、不拼 HTML。
 * 依赖：shared/online（transport + room + sync SDK）、game.js（SOM.mergeState / markDeparted / normalizeSettings）
 *
 * 同步内核（订阅/轮询/rev 乐观锁/冲突重试/生命周期恢复）已抽到
 * shared/online/sync.js；本文件只保留贴我头上专属的规则钩子、等待室视图、
 * 埋点与对外 API。
 */

(function () {
  'use strict';

  const PENDING_KEYS = ['packId', 'rounds', 'turnTime', 'lifeMode', 'lifeCount', 'askMode'];
  const FALLBACK_PENDING = { packId: 'mixed', rounds: 5, turnTime: 60, lifeMode: false, lifeCount: 3, askMode: 'voice' };
  const TRACK_ROUND_KEY = 'stuckonme-track';

  const _cfg = {
    sessionKey: 'stuckonme-online',
    prefsKey: 'stuckonme-prefs',
    title: '贴我头上',
    maxPlayers: 8,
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
    try { fn.apply(null, args); } catch (e) { console.error('[SON] hook ' + name + ' threw:', e); }
  }

  function _getLocalState() {
    if (typeof _hooks.getState !== 'function') return null;
    try { return _hooks.getState() || null; } catch (e) { console.warn('[SON] getState threw:', e); return null; }
  }

  function _mergeWith(local, remote, ctx) {
    const G = window.SOM;
    if (!remote) return local;
    if (!local) return remote;
    if (G && typeof G.mergeState === 'function') {
      try { return G.mergeState(local, remote, { seat: ctx.seat, isHost: ctx.isHost }); }
      catch (e) { console.error('[SON] SOM.mergeState failed, fallback merge:', e); }
    } else {
      console.warn('[SON] SOM.mergeState unavailable');
    }
    // 退化：房主保留本地，成员接受远端（等待态 pending 同样是 host 优先）
    return ctx.isHost ? Object.assign({}, remote, local) : remote;
  }

  /** 当前默认 pending（运行时读 window.SOM.DEFAULT_SETTINGS，避免加载顺序问题） */
  function _defaultPending() {
    const G = window.SOM;
    const src = (G && G.DEFAULT_SETTINGS && typeof G.DEFAULT_SETTINGS === 'object')
      ? G.DEFAULT_SETTINGS : FALLBACK_PENDING;
    return {
      packId: src.packId || 'mixed',
      rounds: src.rounds || 5,
      turnTime: src.turnTime || 60,
      lifeMode: !!src.lifeMode,
      lifeCount: src.lifeCount || 3,
      askMode: src.askMode === 'text' ? 'text' : 'voice',
    };
  }

  /** 规范化 pending：通过 SOM.normalizeSettings 校验/补全，字段固定为 6 项 */
  function _normPending(patch) {
    const G = window.SOM;
    if (G && typeof G.normalizeSettings === 'function') {
      try {
        const r = G.normalizeSettings(patch || {});
        if (r && typeof r === 'object') {
          const d = _defaultPending();
          return {
            packId: r.packId || d.packId,
            rounds: r.rounds != null ? r.rounds : d.rounds,
            turnTime: r.turnTime != null ? r.turnTime : d.turnTime,
            lifeMode: r.lifeMode != null ? !!r.lifeMode : d.lifeMode,
            lifeCount: r.lifeCount != null ? r.lifeCount : d.lifeCount,
            askMode: r.askMode === 'text' ? 'text' : 'voice',
          };
        }
      } catch (e) { console.warn('[SON] SOM.normalizeSettings failed:', e); }
    }
    // SOM 尚未就绪时的兜底（正常加载顺序下不会走到）
    const d = _defaultPending();
    const p = (patch && typeof patch === 'object') ? patch : {};
    return {
      packId: (typeof p.packId === 'string' && p.packId) ? p.packId : d.packId,
      rounds: p.rounds !== undefined ? p.rounds : d.rounds,
      turnTime: p.turnTime !== undefined ? p.turnTime : d.turnTime,
      lifeMode: p.lifeMode !== undefined ? !!p.lifeMode : d.lifeMode,
      lifeCount: p.lifeCount !== undefined ? p.lifeCount : d.lifeCount,
      askMode: p.askMode === 'text' ? 'text' : 'voice',
    };
  }

  function _pendingFrom(state) {
    if (state && typeof state === 'object') {
      if (state.pending && typeof state.pending === 'object') return _normPending(state.pending);
      if (state.settings && typeof state.settings === 'object') return _normPending(state.settings);
    }
    return _defaultPending();
  }

  function _cleanName(raw) {
    const G = window.SOM;
    if (G && typeof G.validateName === 'function') {
      const r = G.validateName(raw);
      if (r && r.ok) return r.name;
      return null;
    }
    const s = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    return s ? s.slice(0, 12) : null;
  }

  function _makeWaitingState(pending, rev, seat) {
    const p = pending || _defaultPending();
    return sync.stamp({
      schema: 1,
      pending: {
        packId: p.packId, rounds: p.rounds, turnTime: p.turnTime,
        lifeMode: !!p.lifeMode, lifeCount: p.lifeCount,
        askMode: p.askMode === 'text' ? 'text' : 'voice',
      },
    }, rev, { waiting: true, seat: seat });
  }

  /* ============================================================
     会话 / 埋点（贴我头上专属）
     ============================================================ */

  /** 昵称/偏好另存，供创建表单预填（UI 可选读取） */
  function _savePrefs(name, pending) {
    try {
      const p = _normPending(pending || _defaultPending());
      localStorage.setItem(_cfg.prefsKey, JSON.stringify({
        name: name || _name,
        pending: p,
        packId: p.packId, rounds: p.rounds, turnTime: p.turnTime,
        lifeMode: p.lifeMode, lifeCount: p.lifeCount, askMode: p.askMode,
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
     远端差异钩子（贴我头上字段语义）
     ============================================================ */

  /** 与对象键顺序无关的深度比较（JSONB 会重排对象键，不能直接比较 JSON 字符串） */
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

  function _txOfState(st) {
    const G = window.SOM;
    if (G && typeof G.txOf === 'function') {
      try { return G.txOf(st); } catch (e) { /* ignore */ }
    }
    if (!st || typeof st !== 'object') return null;
    const ok = function (tx) {
      return !!(tx && typeof tx === 'object' && Number(tx.v) === 2 && isFinite(Number(tx.seq)));
    };
    if (st.turn && ok(st.turn.tx)) return st.turn.tx;
    if (st.roundResult && ok(st.roundResult.tx)) return st.roundResult.tx;
    if (ok(st.tx)) return st.tx;
    return null;
  }

  /** 远端覆盖了房主字段（成员用旧快照写入）→ 稍后补推 */
  function _checkHostDrift(local, remote) {
    if (!local || !local.phase || !remote || !remote.phase) return false;
    const ltx = _txOfState(local);
    const rtx = _txOfState(remote);
    if (ltx || rtx) {
      // v2：本地 tx 较新通常只是即时推送在途，发件箱与 SWR 重试会负责送达；
      // 这里只补推被远端覆盖的房主配置字段，避免重复补推与在途推送争抢 rev。
      const cfgKeys = ['schema', 'settings', 'seatNames', 'cards', 'racks', 'gameNo', 'departed', 'pending'];
      for (let i = 0; i < cfgKeys.length; i++) {
        const k = cfgKeys[i];
        if (!_sameValue(local[k], remote[k])) return true;
      }
      return false;
    }
    const keys = ['phase', 'round', 'gameNo', 'result', 'resultBy', 'deadline', 'settings'];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (!_sameValue(local[k], remote[k])) return true;
    }
    return !_sameValue(local.turn == null ? null : local.turn, remote.turn == null ? null : remote.turn);
  }

  /* 别的端用旧快照写入时，自己刚做的动作（提问/回答/行动/准备）可能从远端消失：
     本地合并后仍保留，此时补推一次把「自己的字段」写回去（按 c/at 比较，幂等）。
     v2 状态由发件箱（持久化重试）与即时推送负责补推，避免与在途推送重复争抢 rev。 */
  function _checkOwnMismatch(merged, remote, seat) {
    if (seat === null || !merged || !remote) return false;
    if (_txOfState(merged) || _txOfState(remote)) return false;
    const s = seat;
    const at = function (v) { return v && typeof v === 'object' ? (Number(v.at) || 0) : 0; };
    const keys = ['asks', 'answers', 'acts', 'ready'];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const a = merged[k] && merged[k][s];
      const b = remote[k] && remote[k][s];
      if (a && at(a) > at(b)) return true;
    }
    return false;
  }

  /* ============================================================
     共享同步控制器
     ============================================================ */

  const sync = OnlineSDK.createSyncController({
    roomClient: ONLINE_NET.room,
    sessionKey: _cfg.sessionKey,
    logTag: '[SON]',
    pollMs: 2500,
    resubMs: 2000,
    retryMs: [200, 500, 1000],
    staleTsMs: 3000,
    waitingDebounceMs: 160,
    hooks: {
      getState: _getLocalState,
      mergeState: _mergeWith,
      mergeWaiting: function (local, remote) {
        return _mergeWith(local, remote, { seat: sync.getSeat(), isHost: sync.isHost() });
      },
      beforeWaitingPush: function (last, remote, ctx) {
        // 远端已开局时，房主的等待态不能覆盖对局状态（成员则合并后随远端 phase 走）
        if (ctx.isHost && !last.phase && remote && remote.phase) {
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
        if (sync.isHost() && sync.getStatus() !== 'waiting') {
          const G = window.SOM;
          const st = _getLocalState();
          if (st && G && typeof G.markDeparted === 'function') {
            try {
              G.markDeparted(st, info.seat, Date.now());
              sync.pushState(st).then(function (r) {
                if (!r || !r.ok) console.warn('[SON] markDeparted push failed, polling will resync');
              });
            } catch (e) { console.warn('[SON] SOM.markDeparted failed:', e); }
          }
        }
        // 等待室只需刷新座位；成员只 toast，由房主统一 markDeparted + push
        _emit('onPlayerLeft', info);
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
        return { schema: 1, pending: _defaultPending() };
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
        const mergedPatch = Object.assign({}, cur);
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
    const maxSeats = Math.min(8, _cfg.maxPlayers);
    const canStart = !!sync.isHost() && sync.getStatus() === 'waiting'
      && seats.length >= 2 && seats.length <= maxSeats;
    return {
      code: code,
      seat: sync.getSeat(),
      isHost: sync.isHost(),
      status: sync.getStatus(),
      hostName: hostSeat ? hostSeat.name : '',
      seats: seats,
      pending: pending,
      canStart: canStart,
    };
  }

  function _viewSig(view) {
    return [
      view.code, view.seat, view.isHost ? 1 : 0, view.status, view.hostName,
      view.seats.map(function (s) { return s.seatIndex + ':' + s.name; }).join(','),
      view.pending.packId, view.pending.rounds, view.pending.turnTime,
      view.pending.lifeMode ? 1 : 0, view.pending.lifeCount, view.pending.askMode,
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
    console.log('[SON] room created:', code);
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
    console.log('[SON] joined room', code, 'seat', res.seatIndex);
    return { seat: res.seatIndex };
  }

  function tryRestore() {
    return sync.tryRestore();
  }

  /* ============================================================
     导出
     ============================================================ */

  window.SON = {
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
