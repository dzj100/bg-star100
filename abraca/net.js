/**
 * abraca/net.js —— Supabase 网络层（出包魔法师）
 * 房间 CRUD + Realtime 订阅。与其它游戏共用 rooms 表，用前缀隔离。
 * 入座/离开走服务端原子函数 join_room / leave_room（见 bomb-busters/room-rpc.sql）：
 * 并发加入时由行锁串行分配座位，避免两个客户端读到同一份旧 seats、抢到同一个座位号。
 */
const NET_CONFIG = {
  SUPABASE_URL: 'https://smcplxyjjvehbizirvrw.supabase.co',
  SUPABASE_ANON: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNtY3BseHlqanZlaGJpemlydnJ3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMwNTQyMDgsImV4cCI6MjA5ODYzMDIwOH0.TNkL6gOBMyZIt8mB-b-JBPe7_LgJIHXXtHwOW_Xr0qM',
  ROOM_PREFIX: 'abraca-',
  MAX_PLAYERS: 5,
};

// 统一禁用 HTTP 缓存（iOS WebKit 可能复用 GET 响应，读到旧的 seats/state），
// 并给每个请求加超时：部分网络到 supabase.co 的链路会被静默丢弃，没有超时会一直转圈。
const NET_TIMEOUT_MS = 8000;

function _netFetch(input, init) {
  const opts = Object.assign({}, init, { cache: 'no-store' });
  if (typeof AbortController !== 'function') return fetch(input, opts);
  const ctrl = new AbortController();
  const timer = setTimeout(() => { try { ctrl.abort(); } catch (e) {} }, NET_TIMEOUT_MS);
  return fetch(input, Object.assign({}, opts, { signal: ctrl.signal }))
    .finally(() => clearTimeout(timer));
}

const _supabase = supabase.createClient(NET_CONFIG.SUPABASE_URL, NET_CONFIG.SUPABASE_ANON, {
  global: { fetch: _netFetch },
});

function _fullId(shortId) { return NET_CONFIG.ROOM_PREFIX + (shortId || '').toUpperCase(); }
function _shortId(fullId) {
  return (fullId || '').startsWith(NET_CONFIG.ROOM_PREFIX) ? fullId.slice(NET_CONFIG.ROOM_PREFIX.length) : fullId;
}

function _rpcError(error, fallback) {
  if (!error) return fallback;
  const msg = String(error.message || error.details || '');
  if (error.code === 'PGRST202' || /Could not find the function|schema cache/i.test(msg)) {
    return '联机服务未初始化：请先在 Supabase SQL Editor 执行 room-rpc.sql';
  }
  const known = msg.match(/(房间不存在|游戏已开始|房间已解散|房间已满|房间号无效|昵称不能为空)/);
  return known ? known[1] : (msg || fallback);
}

function _sleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

function _isNetworkError(error) {
  if (!error) return false;
  const name = String(error.name || '');
  const msg = String(error.message || error.details || error || '');
  return /AbortError|TimeoutError/i.test(name)
    || /failed to fetch|load failed|networkerror|network request failed|abort|timed? out|econn|enotfound|err_internet|offline/i.test(msg);
}

/** 面向玩家的错误文案：网络类统一引导切换网络，业务类原样透出 */
function netErrorText(error, fallback) {
  if (_isNetworkError(error)) return '网络连不上联机服务，请切换 Wi-Fi / 移动数据后再试';
  const msg = String((error && (error.message || error.details)) || error || '');
  return msg || fallback || '网络异常，请稍后再试';
}

function generateRoomId() {
  let id = '';
  for (let i = 0; i < 4; i++) id += Math.floor(Math.random() * 10);
  return NET_CONFIG.ROOM_PREFIX + id;
}

/**
 * 创建房间：直接 INSERT，由主键冲突兜住撞号；网络错误用同一房间号重试，
 * 若上一次其实已写入成功，重试命中 23505 后回查确认是自己的房就按成功返回。
 */
async function netCreateRoom(hostName) {
  const ATTEMPTS = 3;
  let roomId = generateRoomId();
  let lastError = null;

  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    let error = null;
    try {
      ({ error } = await _supabase.from('rooms').insert({
        id: roomId, host_name: hostName, status: 'waiting',
        seats: [{ name: hostName, joinedAt: new Date().toISOString(), seatIndex: 0 }],
      }));
    } catch (e) {
      error = e;
    }
    if (!error) return _shortId(roomId);

    if (error.code === '23505') {
      try {
        const { data } = await _supabase.from('rooms').select('id,host_name,status').eq('id', roomId).single();
        if (data && data.host_name === hostName && data.status === 'waiting') return _shortId(roomId);
      } catch (e) {}
      roomId = generateRoomId();
      lastError = error;
      continue;
    }

    lastError = error;
    if (!_isNetworkError(error) || attempt === ATTEMPTS - 1) break;
    await _sleep(500 * (attempt + 1));
  }
  throw lastError || new Error('创建房间失败');
}

/** 加入房间（服务端原子操作，并发加入不会撞座位号） */
async function netJoinRoom(shortId, playerName) {
  const roomId = _fullId(shortId);
  const { data, error } = await _supabase.rpc('join_room', {
    p_room_id: roomId,
    p_name: playerName,
    p_max_players: NET_CONFIG.MAX_PLAYERS,
  });
  if (error) throw new Error(_rpcError(error, '加入房间失败'));
  if (!data || typeof data.seatIndex !== 'number' || !data.room || !Array.isArray(data.room.seats)) {
    throw new Error('加入房间失败：服务端返回异常');
  }
  if (data.room.status === 'finished') {
    // 等待阶段房主已解散：撤销刚入的座，避免卡在死房间
    await _supabase.rpc('leave_room', { p_room_id: roomId, p_seat_index: data.seatIndex });
    throw new Error('房间已解散');
  }
  return { seatIndex: data.seatIndex, room: data.room };
}

async function netUpdateGameState(shortId, gameState, status) {
  const roomId = _fullId(shortId);
  const update = { state: gameState };
  if (status) update.status = status;
  const ATTEMPTS = 3;
  for (let i = 0; i < ATTEMPTS; i++) {
    const { error } = await _supabase.from('rooms').update(update).eq('id', roomId);
    if (!error) return true;
    console.error('[net] updateGameState error (attempt ' + (i + 1) + '/' + ATTEMPTS + '):', error);
    if (i < ATTEMPTS - 1) await _sleep(400 * Math.pow(2, i));
  }
  return false;
}

/** 离开房间（服务端原子移除，避免整份 seats 覆盖掉同时加入的成员） */
async function netLeaveRoom(shortId, seatIndex) {
  const roomId = _fullId(shortId);
  const { error } = await _supabase.rpc('leave_room', {
    p_room_id: roomId,
    p_seat_index: seatIndex,
  });
  if (error) console.warn('[net] netLeaveRoom failed:', _rpcError(error, '离开房间失败'));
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
