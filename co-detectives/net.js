/**
 * net.js — 合议侦探 房间通信薄适配器
 * 复用 shared/online 的 transport + room：房间前缀 hg-，最多 4 人。
 * 测试可通过 window.__CD_FAKE_NET__ = { room: 假房间客户端 } 注入内存房间。
 */
const NET_CONFIG = {
  SUPABASE_URL: 'https://smcplxyjjvehbizirvrw.supabase.co',
  SUPABASE_ANON: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNtY3BseHlqanZlaGJpemlydnJ3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMwNTQyMDgsImV4cCI6MjA5ODYzMDIwOH0.TNkL6gOBMyZIt8mB-b-JBPe7_LgJIHXXtHwOW_Xr0qM',
  ROOM_PREFIX: 'hg-',
  MAX_PLAYERS: 4,
};

(function () {
  'use strict';

  const root = window;
  const fake = root.__CD_FAKE_NET__;

  let transport;
  let room;

  if (fake && fake.room) {
    room = fake.room;
    transport = {
      config: {
        maxPlayers: NET_CONFIG.MAX_PLAYERS,
        roomPrefix: NET_CONFIG.ROOM_PREFIX,
        logTag: '[net]',
      },
      errorText: function (error, fallback) {
        return (error && error.message) || fallback || '网络异常，请稍后再试';
      },
      isNetworkError: function () { return false; },
      isMissingRoomError: function () { return false; },
    };
  } else {
    transport = OnlineSDK.createTransport({
      supabaseUrl: NET_CONFIG.SUPABASE_URL,
      supabaseAnon: NET_CONFIG.SUPABASE_ANON,
      roomPrefix: NET_CONFIG.ROOM_PREFIX,
      maxPlayers: NET_CONFIG.MAX_PLAYERS,
      fetchTimeoutMs: 8000,
      logTag: '[net]',
      joinGuard: function (roomRow, seats) {
        if (roomRow && roomRow.status === 'playing') return '调查进行中，暂时无法加入';
        if (roomRow && roomRow.status === 'finished') return '房间已经结束了';
        if (seats && seats.length >= NET_CONFIG.MAX_PLAYERS) return '房间已满';
        return '';
      },
    });
    room = OnlineSDK.createRoomClient({
      transport: transport,
      logTag: '[net]',
      joinGuard: transport.config.joinGuard,
    });
  }

  window.ONLINE_NET = {
    transport: transport,
    room: room,
    config: {
      ROOM_PREFIX: NET_CONFIG.ROOM_PREFIX,
      MAX_PLAYERS: NET_CONFIG.MAX_PLAYERS,
      supabaseUrl: NET_CONFIG.SUPABASE_URL,
      supabaseAnon: NET_CONFIG.SUPABASE_ANON,
    },
  };
})();
