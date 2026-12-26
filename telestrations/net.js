/**
 * net.js — Supabase 房间通信层（传情画意OL）
 *
 * 接入 shared/online（transport + room）：
 *  - 前缀 cqhy-，最大 10 人；加入时按最小空位分配座位；
 *  - 保留平台通用全局函数（netCreateRoom / netJoinRoom / netGetRoom /
 *    netUpdateGameState / netSubscribeRoom / netLeaveRoom）供本游戏与测试使用；
 *  - BG 开局/结算埋点由 online.js 的 onPushApplied 负责，本层保留通用兜底。
 */

const NET_CONFIG = {
  SUPABASE_URL: 'https://smcplxyjjvehbizirvrw.supabase.co',
  SUPABASE_ANON: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNtY3BseHlqanZlaGJpemlydnJ3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMwNTQyMDgsImV4cCI6MjA5ODYzMDIwOH0.TNkL6gOBMyZIt8mB-b-JBPe7_LgJIHXXtHwOW_Xr0qM',
  ROOM_PREFIX: 'cqhy-',
  MAX_PLAYERS: 10,
  LOG_TAG: '[cqhy]',
};

(function () {
  'use strict';

  const transport = OnlineSDK.createTransport({
    supabaseUrl: NET_CONFIG.SUPABASE_URL,
    supabaseAnon: NET_CONFIG.SUPABASE_ANON,
    roomPrefix: NET_CONFIG.ROOM_PREFIX,
    maxPlayers: NET_CONFIG.MAX_PLAYERS,
    fetchTimeoutMs: 8000,
    logTag: NET_CONFIG.LOG_TAG,
  });

  const room = OnlineSDK.createRoomClient({
    transport: transport,
    logTag: NET_CONFIG.LOG_TAG,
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

async function netUpdateGameState(shortId, gameState, status, expectRev) {
  try {
    const isHostView = !window.CQN || typeof CQN.isHost !== 'function' || CQN.isHost();
    if (window.BG && isHostView) {
      if (typeof BG.onlineState === 'function') BG.onlineState(status, gameState);
    }
  } catch (e) {}

  return _roomClient.updateState(shortId, gameState, status, expectRev);
}
