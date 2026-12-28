/**
 * net.js — 迷你剧本杀 房间通信薄适配器
 *
 * 复用 shared/online 的 transport + room：
 *  - 房间前缀 jbs-，最大 6 人；
 *  - 保留兼容全局函数（netCreateRoom / netJoinRoom / netGetRoom /
 *    netUpdateGameState / netSubscribeRoom / netLeaveRoom）；
 *  - 开局/结束埋点放在本层（游戏专属）。
 */
const NET_CONFIG = {
  SUPABASE_URL: 'https://smcplxyjjvehbizirvrw.supabase.co',
  SUPABASE_ANON: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNtY3BseHlqanZlaGJpemlydnJ3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMwNTQyMDgsImV4cCI6MjA5ODYzMDIwOH0.TNkL6gOBMyZIt8mB-b-JBPe7_LgJIHXXtHwOW_Xr0qM',
  ROOM_PREFIX: 'jbs-',
  MAX_PLAYERS: 6,
};

(function () {
  'use strict';

  const transport = OnlineSDK.createTransport({
    supabaseUrl: NET_CONFIG.SUPABASE_URL,
    supabaseAnon: NET_CONFIG.SUPABASE_ANON,
    roomPrefix: NET_CONFIG.ROOM_PREFIX,
    maxPlayers: NET_CONFIG.MAX_PLAYERS,
    fetchTimeoutMs: 8000,
    logTag: '[net]',
    joinGuard: function (room, seats) {
      if (room && room.status === 'playing') return '对局进行中，暂时无法加入';
      if (room && room.status === 'finished') return '房间已经结束了';
      if (seats && seats.length >= NET_CONFIG.MAX_PLAYERS) return '房间已满';
      return '';
    },
  });

  const room = OnlineSDK.createRoomClient({
    transport: transport,
    logTag: '[net]',
    joinGuard: transport.config.joinGuard,
  });

  const account = OnlineSDK.createAccountClient({
    transport: transport,
    game: 'mini-jubensha',
    storageKey: 'platform-account',
    logTag: '[account]',
  });

  window.MMACCOUNT = account;
  window.ONLINE_NET = { transport: transport, room: room, account: account, config: transport.config };
})();

const ONLINE_NET = window.ONLINE_NET;
const _transport = ONLINE_NET.transport;
const _roomClient = ONLINE_NET.room;
const _accountClient = ONLINE_NET.account;

function _fullId(shortId) { return _transport.fullId(shortId); }
function _shortId(fullId) { return _transport.shortId(fullId); }
function generateRoomId() { return _transport.generateRoomId(); }
function _isMissingRpc(error) { return _transport.isMissingRpc(error); }
function _isNetworkError(error) { return _transport.isNetworkError(error); }
function netErrorText(error, fallback) { return _transport.errorText(error, fallback); }

function netCreateRoom(hostName, initialState, status, opts) {
  return _roomClient.createRoom(hostName, initialState, status, opts);
}

function netJoinRoom(shortId, playerName, opts) {
  return _roomClient.joinRoom(shortId, playerName, opts);
}

function netLeaveRoom(shortId, seatIndex) {
  return _roomClient.leaveRoom(shortId, seatIndex);
}

function netGetRoom(shortId) {
  return _roomClient.getRoom(shortId);
}

function netSubscribeRoom(shortId, onChange, onStatus) {
  return _roomClient.subscribeRoom(shortId, onChange, onStatus);
}

async function netUpdateGameState(shortId, gameState, status, expectRev) {
  try {
    const isHostView = !window.MMN || typeof MMN.isHost !== 'function' || MMN.isHost();
    if (window.BG && isHostView && typeof BG.onlineState === 'function') {
      BG.onlineState(status, gameState);
    }
  } catch (e) {}
  return _roomClient.updateState(shortId, gameState, status, expectRev);
}
