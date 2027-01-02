/**
 * net.js — 密室逃脱 联机网络层（薄适配器）
 * 复用 shared/online 共享 SDK（transport + room）：前缀 ms-，最大 6 人。
 * 依赖：supabase.min.js、shared/online/transport.js、shared/online/room.js。
 */
const NET_CONFIG = {
  SUPABASE_URL: 'https://smcplxyjjvehbizirvrw.supabase.co',
  SUPABASE_ANON: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNtY3BseHlqanZlaGJpemlydnJ3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMwNTQyMDgsImV4cCI6MjA5ODYzMDIwOH0.TNkL6gOBMyZIt8mB-b-JBPe7_LgJIHXXtHwOW_Xr0qM',
  ROOM_PREFIX: 'ms-',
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
      if (seats.length >= NET_CONFIG.MAX_PLAYERS) return '房间已满（最多 6 人）';
      if (room && room.status === 'playing') return '对局已经开始，无法加入';
      if (room && room.status === 'finished') return '房间已结束';
      return '';
    },
  });

  const room = OnlineSDK.createRoomClient({
    transport: transport,
    logTag: '[net]',
    joinGuard: transport.config.joinGuard,
  });

  window.ONLINE_NET = { transport: transport, room: room, config: transport.config };
})();
