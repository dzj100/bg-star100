/**
 * abraca/net.js —— Supabase 网络层（出包魔法师）
 * 房间 CRUD + Realtime 订阅。与其它游戏共用 rooms 表，用前缀隔离。
 */
const NET_CONFIG = {
  SUPABASE_URL: 'https://smcplxyjjvehbizirvrw.supabase.co',
  SUPABASE_ANON: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNtY3BseHlqanZlaGJpemlydnJ3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMwNTQyMDgsImV4cCI6MjA5ODYzMDIwOH0.TNkL6gOBMyZIt8mB-b-JBPe7_LgJIHXXtHwOW_Xr0qM',
  ROOM_PREFIX: 'abraca-',
  MAX_PLAYERS: 5,
};

const _supabase = supabase.createClient(NET_CONFIG.SUPABASE_URL, NET_CONFIG.SUPABASE_ANON);

function _fullId(shortId) { return NET_CONFIG.ROOM_PREFIX + (shortId || '').toUpperCase(); }
function _shortId(fullId) {
  return (fullId || '').startsWith(NET_CONFIG.ROOM_PREFIX) ? fullId.slice(NET_CONFIG.ROOM_PREFIX.length) : fullId;
}

function generateRoomId() {
  let id = '';
  for (let i = 0; i < 4; i++) id += Math.floor(Math.random() * 10);
  return NET_CONFIG.ROOM_PREFIX + id;
}

async function netCreateRoom(hostName) {
  let roomId, exists = true;
  while (exists) {
    roomId = generateRoomId();
    const { data } = await _supabase.from('rooms').select('id').eq('id', roomId).maybeSingle();
    exists = !!data;
  }
  const { error } = await _supabase.from('rooms').insert({
    id: roomId, host_name: hostName, status: 'waiting',
    seats: [{ name: hostName, joinedAt: new Date().toISOString(), seatIndex: 0 }],
  });
  if (error) throw error;
  return _shortId(roomId);
}

async function netJoinRoom(shortId, playerName) {
  const roomId = _fullId(shortId);
  const { data: room, error } = await _supabase.from('rooms').select('*').eq('id', roomId).single();
  if (error || !room) throw new Error('房间不存在');
  if (room.status === 'playing') throw new Error('游戏已开始');
  if (room.seats.length >= NET_CONFIG.MAX_PLAYERS) throw new Error('房间已满');
  const seats = [...room.seats];
  const seatIndex = seats.length;
  seats.push({ name: playerName, joinedAt: new Date().toISOString(), seatIndex });
  const { error: ue } = await _supabase.from('rooms').update({ seats }).eq('id', roomId);
  if (ue) throw ue;
  return { seatIndex, room };
}

async function netUpdateGameState(shortId, gameState, status) {
  const roomId = _fullId(shortId);
  const update = { state: gameState };
  if (status) update.status = status;
  const { error } = await _supabase.from('rooms').update(update).eq('id', roomId);
  if (error) console.error('[net] updateGameState error:', error);
}

async function netLeaveRoom(shortId, seatIndex) {
  const roomId = _fullId(shortId);
  const { data: room, error } = await _supabase.from('rooms').select('seats').eq('id', roomId).single();
  if (error || !room) return;
  const seats = (room.seats || []).filter(s => s.seatIndex !== seatIndex);
  await _supabase.from('rooms').update({ seats }).eq('id', roomId);
}

async function netGetRoom(shortId) {
  const roomId = _fullId(shortId);
  const { data, error } = await _supabase.from('rooms').select('*').eq('id', roomId).single();
  if (error) throw error;
  return data;
}

function netSubscribeRoom(shortId, onChange) {
  const roomId = _fullId(shortId);
  const channel = _supabase
    .channel('room-' + roomId)
    .on('postgres_changes', {
      event: 'UPDATE', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}`,
    }, (payload) => onChange(payload.new))
    .subscribe((status) => console.log('[net] Realtime:', status));
  return () => _supabase.removeChannel(channel);
}
