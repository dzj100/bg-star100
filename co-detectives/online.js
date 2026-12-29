/**
 * online.js — 合议侦探 联机控制器（window.CDOnlineController）
 * 只负责房间 / 座位 / 状态同步与埋点，不碰 DOM；UI 由 app.js 通过 init(bridge) 接入。
 */
(function () {
  'use strict';

  const MAX_PLAYERS = 4;
  const SESSION_KEY = 'co-detectives-online';
  const PREFS_KEY = 'co-detectives-prefs';
  const TRACK_KEY = 'co-detectives-online-track';

  let bridge = null;
  let waitingSig = '';
  let sync = null;

  function _emit(name) {
    if (!bridge || typeof bridge[name] !== 'function') return;
    const args = Array.prototype.slice.call(arguments, 1);
    try { bridge[name].apply(bridge, args); }
    catch (e) { console.error('[CD] hook ' + name + ' threw:', e); }
  }

  function _getState() {
    if (bridge && typeof bridge.getState === 'function') {
      try { return bridge.getState() || null; } catch (e) { console.warn('[CD] getState threw:', e); }
    }
    return null;
  }

  function _cd() {
    if (bridge && typeof bridge.getCase === 'function') {
      try {
        const c = bridge.getCase();
        if (c) return c;
      } catch (e) { console.warn('[CD] getCase threw:', e); }
    }
    return (window.CD_CASES && window.CD_CASES['rainy-study']) || null;
  }
  function _caseId() {
    const cd = _cd();
    return cd && cd.id ? cd.id : '';
  }
  function _cdForState(state) {
    const id = state && state.caseId;
    if (id && window.CD_CASES && window.CD_CASES[id]) return window.CD_CASES[id];
    return _cd();
  }
  function _G() { return window.CDG || null; }
  function _OS() { return window.CDOnline || null; }

  function _cleanName(raw) {
    const s = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    if (!s) return '';
    const arr = Array.from(s);
    return arr.slice(0, 12).join('');
  }

  function _errText(e, fallback) {
    try {
      if (ONLINE_NET.room && typeof ONLINE_NET.room.errorText === 'function') {
        return ONLINE_NET.room.errorText(e, fallback);
      }
      if (ONLINE_NET.transport && typeof ONLINE_NET.transport.errorText === 'function') {
        return ONLINE_NET.transport.errorText(e, fallback);
      }
    } catch (err) {}
    return (e && e.message) || fallback || '网络异常，请稍后再试';
  }

  function _readPrefs() {
    try {
      const v = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
      if (v && typeof v.name === 'string') return v.name;
    } catch (e) {}
    return '';
  }

  function _savePrefs(name) {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify({ name: name || '' })); } catch (e) {}
  }

  function _readTrack() {
    try {
      const v = JSON.parse(localStorage.getItem(TRACK_KEY) || 'null');
      if (v && v.room) return v;
    } catch (e) {}
    return null;
  }

  function _writeTrack(rec) {
    try { localStorage.setItem(TRACK_KEY, JSON.stringify(rec)); } catch (e) {}
  }

  function _noteTrack(state, status) {
    if (!sync || !sync.isHost() || !state) return;
    const room = sync.getRoomCode() || '';
    const startedAt = Number(state.online && state.online.startedAt) || 0;

    if (state.phase === 'investigate' && status === 'playing' && startedAt) {
      const rec = _readTrack();
      if (rec && rec.room === room && Number(rec.startedAt) === startedAt) return;
      _writeTrack({ room: room, startedAt: startedAt, ended: false, at: Date.now() });
      const OS = _OS();
      const active = OS ? OS.activeSeatIndexes(state).length : 1;
      try { if (window.BG && typeof BG.onlineStart === 'function') BG.onlineStart(Math.max(1, active)); } catch (e) {}
      return;
    }
    if (state.phase === 'closed') {
      const rec = _readTrack();
      if (rec && rec.room === room && !rec.ended) {
        rec.ended = true;
        _writeTrack(rec);
        try { if (window.BG && typeof BG.onlineEnd === 'function') BG.onlineEnd('done'); } catch (e) {}
      }
    }
  }

  function _merge(local, remote, ctx) {
    const OS = _OS();
    const cd = _cdForState(local || remote);
    const G = _G();
    if (OS && cd && G) {
      try { return OS.mergeState(local, remote, ctx, cd, G); }
      catch (e) { console.error('[CD] mergeState failed, fallback:', e); }
    }
    return remote;
  }

  sync = OnlineSDK.createSyncController({
    roomClient: ONLINE_NET.room,
    sessionKey: SESSION_KEY,
    logTag: '[CD]',
    pollMs: 3000,
    resubMs: 2500,
    retryMs: [250, 600, 1200],
    staleTsMs: 3500,
    resyncMinMs: 900,
    waitingDebounceMs: 160,
    hooks: {
      getState: _getState,
      mergeState: _merge,
      statusFor: function (state) {
        if (!state || !state.phase) return 'waiting';
        return state.phase === 'closed' ? 'finished' : 'playing';
      },
      isWaitingPush: function (state, status) {
        return status === 'waiting' || !state || !state.phase;
      },
      checkHostDrift: function (local, remote) {
        const OS = _OS();
        const cd = _cdForState(local || remote);
        const G = _G();
        if (!OS || !cd || !G || typeof OS.checkHostDrift !== 'function') return false;
        try { return !!OS.checkHostDrift(local, remote, cd, G); }
        catch (e) { console.warn('[CD] checkHostDrift failed:', e); return false; }
      },
      checkOwnMismatch: function (merged, remote, seat) {
        const OS = _OS();
        const cd = _cdForState(merged || remote);
        const G = _G();
        if (!OS || !cd || !G || typeof OS.checkOwnMismatch !== 'function') return false;
        try { return !!OS.checkOwnMismatch(merged, remote, seat, cd, G); }
        catch (e) { console.warn('[CD] checkOwnMismatch failed:', e); return false; }
      },
      onSetup: function () {
        waitingSig = '';
      },
      onWaiting: function (row, info) {
        if (!row) return;
        if (info && (info.reset || info.statusChanged)) waitingSig = '';
        _emitWaiting();
      },
      onWaitingSaved: function () {
        waitingSig = '';
        _emitWaiting();
      },
      onState: function (merged, meta) {
        _noteTrack(merged, meta && meta.status);
        _emit('onState', merged, meta);
      },
      onPushApplied: function (state, status) {
        _noteTrack(state, status);
        _emit('onPushApplied', state, status);
      },
      onClosed: function (reason) {
        _emit('onClosed', reason);
      },
      onNet: function (online, silent) {
        _emit('onNet', online, silent);
      },
      onSeatLeft: function (info) {
        _emit('onSeatLeft', info);
        if (!sync.isHost()) return;
        if (sync.getStatus() !== 'playing') return;
        const st = _getState();
        const OS = _OS();
        const cd = _cd();
        const G = _G();
        if (!st || !OS || !cd || !G) return;
        let res = null;
        try { res = OS.markDeparted(st, cd, info.seat, info.name, Date.now(), G); }
        catch (e) { console.warn('[CD] markDeparted failed:', e); return; }
        if (!res || !res.changed) return;
        _emit('onPushApplied', st, 'playing');
        sync.pushState(st).then(function (r) {
          if (!r || !r.ok) console.warn('[CD] markDeparted push failed, polling will resync');
        });
      },
      onStarted: function () {
        waitingSig = '';
      },
      onBeforeLeave: function (ctx) {
        if (!ctx || !ctx.wasHost || ctx.status !== 'playing') return;
        const rec = _readTrack();
        if (rec && !rec.ended) {
          rec.ended = true;
          _writeTrack(rec);
          try { if (window.BG && typeof BG.onlineEnd === 'function') BG.onlineEnd('left'); } catch (e) {}
        }
      },
      makeClosedFallbackState: function () {
        return { schema: 1, pending: {}, caseId: _caseId() };
      },
      getPending: function () { return {}; },
      normalizePending: function () { return {}; },
      makeWaitingState: function (pending, rev, seat) {
        return sync.stamp({ schema: 1, pending: {}, caseId: _caseId() }, rev, { waiting: true, seat: seat });
      },
    },
  });

  /* ---------- 房间等待室视图 ---------- */

  function getRoomView() {
    const code = sync.getRoomCode();
    if (!code) return null;
    const seats = sync.getSeats();
    const hostSeat = seats.filter(function (s) { return s.seatIndex === 0; })[0];
    const lastRow = typeof sync.getLastRoom === 'function' ? sync.getLastRoom() : null;
    const rowState = lastRow && lastRow.state;
    return {
      code: code,
      caseId: (rowState && rowState.caseId) || _caseId(),
      seat: sync.getSeat(),
      isHost: sync.isHost(),
      status: sync.getStatus(),
      hostName: hostSeat ? hostSeat.name : '',
      seats: seats,
      seatCount: seats.length,
      maxPlayers: MAX_PLAYERS,
      canStart: !!sync.isHost() && sync.getStatus() === 'waiting'
        && seats.length >= 1 && seats.length <= MAX_PLAYERS,
    };
  }

  function _viewSig(view) {
    return [
      view.code, view.seat, view.isHost ? 1 : 0, view.status, view.hostName,
      view.seats.map(function (s) { return s.seatIndex + ':' + s.name; }).join(','),
      view.canStart ? 1 : 0,
    ].join('|');
  }

  function _emitWaiting() {
    if (!sync.getRoomCode()) return;
    const view = getRoomView();
    if (!view) return;
    const sig = _viewSig(view);
    if (sig === waitingSig) return;
    waitingSig = sig;
    _emit('onWaiting', view);
  }

  function init(bridgeObj) {
    bridge = bridgeObj || null;
  }

  async function createRoom(opts) {
    const o = opts || {};
    const name = _cleanName(o.name);
    if (!name) throw new Error('请输入1~12字的昵称');
    const waitingState = sync.stamp({ schema: 1, pending: {}, caseId: _caseId() }, 1, { waiting: true, seat: 0 });
    const code = await ONLINE_NET.room.createRoom(name, waitingState, 'waiting');
    const row = {
      id: ONLINE_NET.room.fullId ? ONLINE_NET.room.fullId(code) : code,
      host_name: name,
      status: 'waiting',
      seats: [{ name: name, seatIndex: 0 }],
      state: waitingState,
    };
    _savePrefs(name);
    sync.enterRoom({
      code: code, seat: 0, isHost: true, name: name,
      status: 'waiting', row: row, initial: 'waiting',
    });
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
    _savePrefs(name);
    sync.enterRoom({
      code: code,
      seat: res.seatIndex,
      isHost: res.seatIndex === 0,
      name: name,
      status: status,
      row: row,
      initial: status === 'waiting' ? 'waiting' : (row.state ? 'apply' : 'none'),
    });
    return { seat: res.seatIndex };
  }

  window.CDOnlineController = {
    init: init,
    createRoom: createRoom,
    joinRoom: joinRoom,
    tryRestore: function () { return sync.tryRestore(); },
    startGame: function (state) { return sync.startGame(state); },
    pushState: function (state) { return sync.pushState(state); },
    pull: function () { return sync.pullNow(); },
    leave: function () { return sync.leave(); },
    getRoomView: getRoomView,
    getSeats: function () { return sync.getSeats(); },
    getSeat: function () { return sync.getSeat(); },
    isHost: function () { return sync.isHost(); },
    getStatus: function () { return sync.getStatus(); },
    getRoomCode: function () { return sync.getRoomCode(); },
    getNetOnline: function () { return sync.getNetOnline(); },
    getPrefs: _readPrefs,
    savePrefs: _savePrefs,
    validateName: _cleanName,
    errorText: _errText,
    maxPlayers: MAX_PLAYERS,
  };
})();
