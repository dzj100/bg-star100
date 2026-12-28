/**
 * shared/online/room.js — 共享房间客户端
 *
 * 包一层 transport：统一房间操作入口、joinGuard（各游戏人数/双人房等规则）、
 * 以及 localStorage 会话读写。不持有同步状态机（由 sync.js 负责）。
 *
 * 暴露：window.OnlineSDK.createRoomClient(options)
 */
(function (root) {
  'use strict';

  const SDK = root.OnlineSDK = root.OnlineSDK || {};

  function storageGet(key) {
    try { return root.localStorage ? root.localStorage.getItem(key) : null; } catch (e) { return null; }
  }
  function storageSet(key, value) {
    try { if (root.localStorage) root.localStorage.setItem(key, value); } catch (e) {}
  }
  function storageRemove(key) {
    try { if (root.localStorage) root.localStorage.removeItem(key); } catch (e) {}
  }

  function createRoomClient(options) {
    const o = options || {};
    const transport = o.transport || o.net;
    if (!transport) throw new Error('OnlineSDK roomClient: transport required');

    const config = {
      transport: transport,
      sessionKey: o.sessionKey || '',
      joinGuard: typeof o.joinGuard === 'function'
        ? o.joinGuard
        : (transport.config && transport.config.joinGuard) || null,
      logTag: o.logTag || (transport.config && transport.config.logTag) || '[net]',
      maxPlayers: o.maxPlayers || (transport.config && transport.config.maxPlayers) || 4,
    };

    function createRoom(hostName, initialState, status, opts) {
      return transport.createRoom(hostName, initialState, status, opts);
    }

    function joinRoom(shortId, playerName, joinOpts) {
      return transport.joinRoom(shortId, playerName, Object.assign({ joinGuard: config.joinGuard }, joinOpts || {}));
    }

    function leaveRoom(shortId, seatIndex) {
      return transport.leaveRoom(shortId, seatIndex);
    }

    function getRoom(shortId) {
      return transport.getRoom(shortId);
    }

    function updateState(shortId, state, status, expectRev) {
      return transport.updateState(shortId, state, status, expectRev);
    }

    function subscribeRoom(shortId, onChange, onStatus) {
      return transport.subscribeRoom(shortId, onChange, onStatus);
    }

    function ping() {
      return typeof transport.ping === 'function' ? transport.ping() : Promise.resolve({ ok: true });
    }

    function saveSession(session) {
      if (!config.sessionKey || !session) return;
      try {
        storageSet(config.sessionKey, JSON.stringify({
          room: session.room,
          seat: session.seat,
          name: session.name,
          isHost: session.isHost,
          at: Date.now(),
        }));
      } catch (e) {}
    }

    function readSession() {
      if (!config.sessionKey) return null;
      try {
        const raw = storageGet(config.sessionKey);
        if (!raw) return null;
        const s = JSON.parse(raw);
        if (!s || !s.room) return null;
        return s;
      } catch (e) {
        return null;
      }
    }

    function clearSession() {
      if (!config.sessionKey) return;
      storageRemove(config.sessionKey);
    }

    return {
      config: config,
      transport: transport,
      fullId: transport.fullId,
      shortId: transport.shortId,
      generateRoomId: transport.generateRoomId,
      roomPrefix: transport.config && transport.config.roomPrefix ? transport.config.roomPrefix : '',
      createRoom: createRoom,
      joinRoom: joinRoom,
      leaveRoom: leaveRoom,
      getRoom: getRoom,
      updateState: updateState,
      subscribeRoom: subscribeRoom,
      ping: ping,
      saveSession: saveSession,
      readSession: readSession,
      clearSession: clearSession,
      isNetworkError: transport.isNetworkError,
      errorText: transport.errorText,
      netErrorText: transport.errorText,
      isMissingRoomError: transport.isMissingRoomError,
    };
  }

  SDK.createRoomClient = createRoomClient;
})(typeof window !== 'undefined' ? window : globalThis);
