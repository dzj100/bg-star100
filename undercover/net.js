/**
 * net.js — 谁是卧底 联机版 Supabase 房间层
 *
 * 已接入 shared/online 共享 SDK（transport + room）：
 *  - 前缀 undercover-，最多 10 人；
 *  - 保留原有全局函数（netCreateRoom / netJoinRoom / netGetRoom /
 *    netUpdateGameState / netSubscribeRoom / netLeaveRoom）供兼容调用；
 *  - 协议/重试/同步逻辑在共享 SDK 与 online.js 的 sync controller。
 */

const NET_CONFIG = {
  SUPABASE_URL: 'https://smcplxyjjvehbizirvrw.supabase.co',
  SUPABASE_ANON: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNtY3BseHlqanZlaGJpemlydnJ3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMwNTQyMDgsImV4cCI6MjA5ODYzMDIwOH0.TNkL6gOBMyZIt8mB-b-JBPe7_LgJIHXXtHwOW_Xr0qM',
  ROOM_PREFIX: 'undercover-',
  MAX_PLAYERS: 10,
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
  });

  const room = OnlineSDK.createRoomClient({
    transport: transport,
    logTag: '[net]',
  });

  window.ONLINE_NET = { transport: transport, room: room, config: transport.config };
})();

const ONLINE_NET = window.ONLINE_NET;
const _transport = ONLINE_NET.transport;
const _roomClient = ONLINE_NET.room;

function _fullId(shortId) { return _transport.fullId(shortId); }
function _shortId(fullId) { return _transport.shortId(fullId); }
function generateRoomId() { return _transport.generateRoomId(); }
function _isMissingRpc(error) { return _transport.isMissingRpc(error); }
function _isNetworkError(error) { return _transport.isNetworkError(error); }
function netErrorText(error, fallback) { return _transport.errorText(error, fallback); }

function netCreateRoom(hostName, initialState, status) {
  return _roomClient.createRoom(hostName, initialState, status);
}

function netJoinRoom(shortId, playerName) {
  return _roomClient.joinRoom(shortId, playerName);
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

function netUpdateGameState(shortId, gameState, status, expectRev) {
  return _roomClient.updateState(shortId, gameState, status, expectRev);
}
