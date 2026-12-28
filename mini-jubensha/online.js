/**
 * online.js — 迷你剧本杀 联机控制器（window.MMN）
 *
 * 只负责房间 / 座位 / 状态同步与埋点，不碰 DOM。
 * 低延迟策略：
 *  - 搜证翻牌纯本地，不触发任何网络推送；
 *  - 每人每阶段 ready 最多推送一次；
 *  - 房主自己的 vote 只存本地，等到 advance 时随状态一次推送；
 *  - 结果不写入 state，由 votes + 剧本静态数据实时推导。
 */
(function () {
  'use strict';

  const MAX_PLAYERS = 6;
  const PENDING_EMPTY = { scriptId: '' };
  const TRACK_KEY = 'mini-jubensha-track';

  const _cfg = {
    sessionKey: 'mini-jubensha-online',
    prefsKey: 'mini-jubensha-prefs',
    title: '迷你剧本杀',
    maxPlayers: MAX_PLAYERS,
  };

  const _hooks = {
    getState: null,
    onWaiting: null,
    onState: null,
    onClosed: null,
    onPlayerLeft: null,
    onNet: null,
    onPushApplied: null,
  };

  let _waitingSig = '';
  let _name = '';
  let _autoReqKey = '';
  let _trackStarted = false;
  let _trackEnded = false;

  /* ============================================================
     小工具
     ============================================================ */

  function _emit(name) {
    const fn = _hooks[name];
    if (typeof fn !== 'function') return;
    const args = Array.prototype.slice.call(arguments, 1);
    try { fn.apply(null, args); } catch (e) { console.error('[MMN] hook ' + name + ' threw:', e); }
  }

  function _getLocalState() {
    if (typeof _hooks.getState !== 'function') return null;
    try { return _hooks.getState() || null; } catch (e) { console.warn('[MMN] getState threw:', e); return null; }
  }

  function _G() { return window.MMG || null; }

  function _pendingFrom(state) {
    const G = _G();
    let cur = {};
    if (state && typeof state === 'object') {
      if (state.pending && typeof state.pending === 'object') cur = state.pending;
      else if (state.scriptId && state.phase) cur = { scriptId: state.scriptId };
    }
    return G ? G.normalizePending({}, cur) : { scriptId: String(cur.scriptId || '') };
  }

  function _makeWaitingState(pending, rev, seat) {
    const p = pending || PENDING_EMPTY;
    return sync.stamp({
      schema: 1,
      pending: { scriptId: p.scriptId || '' },
    }, rev, { waiting: true, seat: seat });
  }

  function _cleanName(raw) {
    const G = _G();
    if (G && typeof G.validateName === 'function') {
      const s = G.validateName(raw);
      return s || null;
    }
    const s = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    return s ? s.slice(0, 12) : null;
  }

  function _cleanUser(raw) {
    const s = String(raw == null ? '' : raw).trim().toLowerCase();
    return /^[a-z0-9_.+-]{6,20}$/.test(s) ? s : '';
  }

  function _savePrefs(name) {
    try { localStorage.setItem(_cfg.prefsKey, JSON.stringify({ name: name || _name })); } catch (e) {}
  }

  function _readPrefs() {
    try {
      const v = JSON.parse(localStorage.getItem(_cfg.prefsKey) || 'null');
      if (v && typeof v.name === 'string') return v.name;
    } catch (e) {}
    return '';
  }

  /* ============================================================
     埋点
     ============================================================ */

  function _readTrack() {
    try {
      const v = JSON.parse(localStorage.getItem(TRACK_KEY) || 'null');
      if (v && v.room && v.startedAt) return v;
    } catch (e) {}
    return null;
  }

  function _writeTrack(rec) {
    try { localStorage.setItem(TRACK_KEY, JSON.stringify(rec)); } catch (e) {}
  }

  function _sameTrackRound(rec, state) {
    if (!rec || !state) return false;
    const room = sync.getRoomCode() || '';
    const startedAt = Number(state.startedAt) || 0;
    return !!startedAt && rec.room === room && Number(rec.startedAt) === startedAt;
  }

  function _noteGameStart(state) {
    if (!sync.isHost() || !state || state.phase !== 'playing') return;
    const startedAt = Number(state.startedAt) || 0;
    if (!startedAt) return;
    const rec = _readTrack();
    if (_sameTrackRound(rec, state)) {
      // 刷新恢复：沿用已上报的本局记录，避免重复记开局
      _trackStarted = true;
      _trackEnded = !!rec.ended;
      return;
    }
    const room = sync.getRoomCode() || '';
    _trackStarted = true;
    _trackEnded = false;
    _writeTrack({ room: room, startedAt: startedAt, ended: false, at: Date.now() });
    const G = _G();
    const players = G ? Math.max(1, G.activeSeats(state).length) : 1;
    try { if (window.BG && typeof BG.onlineStart === 'function') BG.onlineStart(players); } catch (e) {}
  }

  function _noteReveal(state) {
    if (!sync.isHost() || !state || state.phase !== 'playing') return;
    const rec = _readTrack();
    if (!_sameTrackRound(rec, state) || rec.ended) return;
    const G = _G();
    if (!G) return;
    const script = G.getScript(state.scriptId);
    if (!script) return;
    const info = G.stepInfo(state, script);
    if (info.type !== 'reveal') return;
    rec.ended = true;
    _writeTrack(rec);
    _trackStarted = true;
    _trackEnded = true;
    const res = G.resultInfo(state, script);
    const result = G.isStory(script) ? 'done' : (res && res.solved ? 'solved' : 'unsolved');
    try { if (window.BG && typeof BG.onlineEnd === 'function') BG.onlineEnd(result); } catch (e) {}
  }

  /* ============================================================
     同步 hooks
     ============================================================ */

  function _merge(local, remote, ctx) {
    const G = _G();
    if (G && typeof G.mergeState === 'function') {
      try { return G.mergeState(local, remote, { seat: ctx.seat, isHost: ctx.isHost }); }
      catch (e) { console.error('[MMN] MMG.mergeState failed, fallback merge:', e); }
    }
    return ctx.isHost ? Object.assign({}, remote, local) : remote;
  }

  function _checkHostDrift(local, remote) {
    const G = _G();
    if (!G) return false;
    return G.checkHostDrift(local, remote);
  }

  function _checkOwnMismatch(merged, remote, seat) {
    const G = _G();
    if (!G) return false;
    return G.checkOwnMismatch(merged, remote, seat);
  }

  const sync = OnlineSDK.createSyncController({
    roomClient: ONLINE_NET.room,
    sessionKey: _cfg.sessionKey,
    logTag: '[MMN]',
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
      beforeWaitingPush: function (last, remote, ctx) {
        if (ctx && ctx.isHost && remote && remote.phase && !(last && last.phase)) {
          return { ok: false, state: remote };
        }
        return null;
      },
      onSetup: function (info) {
        _waitingSig = '';
        _autoReqKey = '';
        _name = info.name || '';
        _trackStarted = false;
        _trackEnded = false;
      },
      onWaiting: function (row, info) {
        if (!row) return;
        if (info && (info.reset || info.statusChanged)) _waitingSig = '';
        _trackStarted = false;
        _trackEnded = false;
        _emitWaiting();
      },
      onWaitingSaved: function (row) {
        _trackStarted = false;
        _trackEnded = false;
        _waitingSig = '';
        _emitWaiting();
      },
      onState: function (merged, meta) {
        _emit('onState', merged, meta);
        _noteGameStart(merged);
        _noteReveal(merged);
      },
      onClosed: function (reason) {
        _emit('onClosed', reason);
      },
      onNet: function (online, silent) {
        _emit('onNet', online, silent);
      },
      onSeatLeft: function (info) {
        _emit('onPlayerLeft', info);
        if (!sync.isHost()) return;
        if (sync.getStatus() === 'waiting') return;
        if (sync.getStatus() === 'finished') return;
        const G = _G();
        const st = _getLocalState();
        if (!G || !st || !st.phase) return;
        const script = G.getScript ? G.getScript(st.scriptId) : null;
        const step = script && G.stepInfo ? G.stepInfo(st, script) : null;
        if (step && step.type === 'reveal') return;
        let next;
        try { next = G.markDeparted(st, info.seat); }
        catch (e) { console.warn('[MMN] markDeparted failed:', e); return; }
        _emit('onPushApplied', next, 'playing');
        sync.pushState(next).then(function (r) {
          if (!r || !r.ok) console.warn('[MMN] markDeparted push failed, polling will resync');
        });
      },
      onPushApplied: function (state, status) {
        _noteGameStart(state);
        _noteReveal(state);
        _emit('onPushApplied', state, status);
      },
      onStarted: function () {
        _waitingSig = '';
      },
      onBeforeLeave: function (ctx) {
        if (!ctx || !ctx.wasHost || ctx.status !== 'playing') return;
        const st = _getLocalState();
        const rec = _readTrack();
        if (st && _sameTrackRound(rec, st)) {
          if (rec.ended) return;
          rec.ended = true;
          _writeTrack(rec);
          _trackEnded = true;
          try { if (window.BG && typeof BG.onlineEnd === 'function') BG.onlineEnd('left'); } catch (e) {}
          return;
        }
        if (_trackStarted && !_trackEnded) {
          _trackEnded = true;
          try { if (window.BG && typeof BG.onlineEnd === 'function') BG.onlineEnd('left'); } catch (e) {}
        }
      },
      makeClosedFallbackState: function () {
        return { schema: 1, pending: { scriptId: '' } };
      },
      getPending: function (state) {
        return _pendingFrom(state);
      },
      normalizePending: function (cur, patch) {
        const G = _G();
        return G ? G.normalizePending(cur, patch) : { scriptId: (patch && patch.scriptId) || (cur && cur.scriptId) || '' };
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
    _hooks.onPushApplied = o.onPushApplied || null;
  }

  /* ============================================================
     房间视图
     ============================================================ */

  function getSeats() { return sync.getSeats(); }
  function getSeat() { return sync.getSeat(); }
  function isHost() { return sync.isHost(); }
  function getStatus() { return sync.getStatus(); }
  function getRoomCode() { return sync.getRoomCode(); }

  function getRoomView() {
    const code = sync.getRoomCode();
    if (!code) return null;
    const G = _G();
    const seats = getSeats();
    const lastRoom = sync.getLastRoom();
    const pending = _pendingFrom(lastRoom && lastRoom.state);
    const hostSeat = seats.filter(function (s) { return s.seatIndex === 0; })[0];
    const count = seats.length;
    const selected = pending.scriptId && G ? G.getScript(pending.scriptId) : null;
    const validSelected = !!(selected && selected.players === count);
    const autoScript = G ? G.autoPickScript(count) : null;
    const compatible = G ? G.scriptsForCount(count).map(function (s) {
      return { id: s.id, title: s.title, duration: s.duration, difficulty: s.difficulty, category: s.category, players: s.players };
    }) : [];
    return {
      code: code,
      seat: sync.getSeat(),
      isHost: sync.isHost(),
      status: sync.getStatus(),
      hostName: hostSeat ? hostSeat.name : '',
      seats: seats,
      seatCount: count,
      pending: pending,
      selected: selected && selected.players === count ? selected : null,
      compatible: compatible,
      autoScriptId: autoScript ? autoScript.id : '',
      canStart: !!sync.isHost() && sync.getStatus() === 'waiting'
        && validSelected && count >= 3 && count <= _cfg.maxPlayers,
    };
  }

  function _viewSig(view) {
    return [
      view.code, view.seat, view.isHost ? 1 : 0, view.status, view.hostName,
      view.seats.map(function (s) { return s.seatIndex + ':' + s.name + ':' + (s.user || ''); }).join(','),
      view.pending.scriptId,
      view.canStart ? 1 : 0,
    ].join('|');
  }

  function _emitWaiting() {
    if (!sync.getRoomCode()) return;
    const view = getRoomView();
    if (!view) return;

    // 房主自动兜底：当前座位数没有适配的本时先清空；有默认本时自动选中
    if (view.isHost && view.status === 'waiting') {
      const want = view.autoScriptId || '';
      const curId = view.selected ? view.selected.id : '';
      if (!curId && view.pending.scriptId !== want) {
        const key = view.code + ':' + view.seatCount + ':' + view.pending.scriptId + '>' + want;
        if (_autoReqKey !== key) {
          _autoReqKey = key;
          sync.setWaiting({ scriptId: want });
        }
      }
    }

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
    const user = _cleanUser(o.user);
    const pending = { scriptId: '' };
    const waitingState = _makeWaitingState(pending, 1, 0);
    const code = await ONLINE_NET.room.createRoom(name, waitingState, 'waiting', user ? { user: user } : null);
    const seat0 = { name: name, seatIndex: 0 };
    if (user) seat0.user = user;
    const row = {
      id: ONLINE_NET.room.fullId(code),
      host_name: name,
      status: 'waiting',
      seats: [seat0],
      state: waitingState,
    };
    _savePrefs(name);
    sync.enterRoom({
      code: code, seat: 0, isHost: true, name: name,
      status: 'waiting', row: row, initial: 'waiting',
    });
    console.log('[MMN] room created:', code);
    return { code: code, seat: 0 };
  }

  async function joinRoom(opts) {
    const o = opts || {};
    const code = String(o.code == null ? '' : o.code).trim();
    if (!/^\d{4}$/.test(code)) throw new Error('请输入4位房间号');
    const name = _cleanName(o.name);
    if (!name) throw new Error('请输入1~12字的昵称');
    const accountToken = typeof o.accountToken === 'string' ? o.accountToken.trim() : '';
    const res = await ONLINE_NET.room.joinRoom(code, name, accountToken ? { accountToken: accountToken } : null);
    const row = res.room || {};
    const status = row.status === 'playing' ? 'playing'
      : (row.status === 'finished' ? 'finished' : 'waiting');
    _savePrefs(name);
    sync.enterRoom({
      code: code, seat: res.seatIndex, isHost: false, name: name,
      status: status, row: row,
      initial: status === 'waiting' ? 'waiting' : (row.state ? 'apply' : 'none'),
    });
    console.log('[MMN] joined room', code, 'seat', res.seatIndex);
    return { seat: res.seatIndex };
  }

  function tryRestore() { return sync.tryRestore(); }

  /* ============================================================
     导出
     ============================================================ */

  window.MMN = {
    init: init,
    createRoom: createRoom,
    joinRoom: joinRoom,
    startGame: function (state) { return sync.startGame(state); },
    setWaiting: function (patch) { return sync.setWaiting(patch); },
    returnToWaiting: function (pending) { return sync.returnToWaiting(pending); },
    pushState: function (state) { return sync.pushState(state); },
    pull: function () { return sync.pullNow(); },
    getRoomView: getRoomView,
    getSeats: getSeats,
    getSeat: getSeat,
    isHost: isHost,
    getStatus: getStatus,
    getRoomCode: getRoomCode,
    getPrefs: _readPrefs,
    leave: function () { return sync.leave(); },
    tryRestore: tryRestore,
  };
})();
