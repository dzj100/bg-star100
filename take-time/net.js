/**
 * net.js — Supabase 网络通信层（通用模板）
 * 负责房间 CRUD + Realtime 订阅
 *
 * 入座/离开走服务端原子函数 join_room_free / leave_room（见 same-word/room-rpc.sql），
 * 并发加入由行锁串行分配座位；函数未部署时自动回退旧逻辑。
 *
 * 用法：
 *   1. 在 HTML 中引入本地 supabase 库：
 *      <script src="supabase.min.js"></script>
 *   2. 修改下方 CONFIG 中的项目凭证
 *   3. 按需调整 ROOM_PREFIX 和 MAX_PLAYERS
 */

// ════════════════════════════════════════════════════════════════
//  配置区（按项目修改）
// ════════════════════════════════════════════════════════════════

const NET_CONFIG = {
  SUPABASE_URL: 'https://smcplxyjjvehbizirvrw.supabase.co',
  SUPABASE_ANON: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNtY3BseHlqanZlaGJpemlydnJ3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMwNTQyMDgsImV4cCI6MjA5ODYzMDIwOH0.TNkL6gOBMyZIt8mB-b-JBPe7_LgJIHXXtHwOW_Xr0qM',
  ROOM_PREFIX: 'taketime-',  // 不同游戏用不同前缀，避免数据冲突
  MAX_PLAYERS: 4,            // 时序谜局支持 2-4 人
};

// ════════════════════════════════════════════════════════════════

// 统一禁用 HTTP 缓存（no-store）：iOS WebKit 可能复用 GET 响应导致"读到旧数据"，
// 断线重连/轮询拉取必须是网络最新值
const _supabase = supabase.createClient(NET_CONFIG.SUPABASE_URL, NET_CONFIG.SUPABASE_ANON, {
  global: {
    fetch: (input, init) => fetch(input, Object.assign({}, init, { cache: 'no-store' })),
  },
});

/** 将用户输入的短房间号转为完整数据库 ID */
function _fullId(shortId) {
  return NET_CONFIG.ROOM_PREFIX + (shortId || '').toUpperCase();
}

/** 从完整数据库 ID 提取用户可见的短房间号 */
function _shortId(fullId) {
  return (fullId || '').startsWith(NET_CONFIG.ROOM_PREFIX)
    ? fullId.slice(NET_CONFIG.ROOM_PREFIX.length)
    : fullId;
}

/** 服务端原子函数尚未部署（PGRST202 / schema cache）时返回 true，调用方回退旧逻辑 */
function _isMissingRpc(error) {
  if (!error) return false;
  const msg = String(error.message || error.details || '');
  return error.code === 'PGRST202' || /Could not find the function|schema cache/i.test(msg);
}

// join_room_free 未部署：本页只探测一次，之后直接走旧逻辑（部署 SQL 后刷新页面即恢复）
let _joinRpcMissing = false;

/* ------------------------------------------------------------------ */

function generateRoomId() {
  let id = '';
  for (let i = 0; i < 4; i++) id += Math.floor(Math.random() * 10);
  return NET_CONFIG.ROOM_PREFIX + id;
}

/**
 * 创建房间
 * @returns {string} 用户可见的 4 位房间号
 */
async function netCreateRoom(hostName) {
  // 选号后插入仍可能被同刻的另一位房主抢先（23505）：换号重试，而不是直接失败
  for (let attempt = 0; attempt < 3; attempt++) {
    let roomId = null;
    for (let i = 0; i < 8; i++) {
      const candidate = generateRoomId();
      const { data } = await _supabase.from('rooms').select('id').eq('id', candidate).maybeSingle();
      if (!data) { roomId = candidate; break; }
    }
    if (!roomId) throw new Error('房间号分配失败，请重试');

    const { error } = await _supabase.from('rooms').insert({
      id: roomId,
      host_name: hostName,
      status: 'waiting',
      seats: [{ name: hostName, joinedAt: new Date().toISOString(), seatIndex: 0 }],
    });
    if (!error) return _shortId(roomId);
    if (error.code !== '23505') throw error;
  }
  throw new Error('房间号分配失败，请重试');
}

/**
 * 加入房间
 * 走服务端原子函数 join_room_free（行锁 + 最小空位分配），避免并发加入撞座位号；
 * 函数未部署时回退旧的客户端读改写逻辑。
 * @param {string} shortId - 用户输入的 4 位房间号（无前缀）
 * @param {string} playerName - 玩家昵称
 * @returns {{seatIndex: number, room: object}} room 为写回后的最新行快照
 */
async function netJoinRoom(shortId, playerName) {
  const roomId = _fullId(shortId);
  if (_joinRpcMissing) return _legacyJoinRoom(roomId, playerName);
  try {
    const { data, error } = await _supabase.rpc('join_room_free', {
      p_room_id: roomId,
      p_name: playerName,
      p_max_players: NET_CONFIG.MAX_PLAYERS,
    });
    if (error) {
      if (!_isMissingRpc(error)) throw new Error(error.message || '加入房间失败');
    } else {
      if (!data || typeof data.seatIndex !== 'number' || !data.room || !Array.isArray(data.room.seats)) {
        throw new Error('加入房间失败：服务端返回异常');
      }
      return { seatIndex: data.seatIndex, room: data.room };
    }
  } catch (e) {
    if (!_isMissingRpc(e)) throw e;
  }
  _joinRpcMissing = true;
  console.warn('[net] join_room_free 未部署，回退到旧的加入逻辑');
  return _legacyJoinRoom(roomId, playerName);
}

/** 旧版加入逻辑（仅在 join_room_free 未部署时使用） */
async function _legacyJoinRoom(roomId, playerName) {
  const { data: room, error } = await _supabase
    .from('rooms')
    .select('*')
    .eq('id', roomId)
    .single();
  if (error || !room) throw new Error('房间不存在');
  if (room.status === 'playing') throw new Error('游戏已开始');
  if (room.status === 'finished') throw new Error('房间已解散');
  if (room.seats.length >= NET_CONFIG.MAX_PLAYERS) throw new Error('房间已满');

  const seats = [...room.seats];
  const seatIndex = seats.length;
  seats.push({ name: playerName, joinedAt: new Date().toISOString(), seatIndex });

  const { error: updateError } = await _supabase
    .from('rooms')
    .update({ seats })
    .eq('id', roomId);
  if (updateError) throw updateError;

  room.seats = seats;
  return { seatIndex, room };
}

/**
 * 房主：更新游戏状态（触发 Realtime 推送给所有订阅者）
 * 移动端网络抖动（iOS 切前后台 / Wi-Fi↔蜂窝切换）会让单次请求静默失败，
 * 因此失败后指数退避重试；返回是否最终成功，调用方可用于补发判断。
 * @param {string} shortId - 用户可见的 4 位房间号
 * @param {object|null} gameState - 游戏状态快照，null 表示解散
 * @param {'waiting'|'playing'|'finished'} [status] - 房间状态
 * @returns {Promise<boolean>} 是否推送成功
 */
async function netUpdateGameState(shortId, gameState, status) {
  const roomId = _fullId(shortId);
  const update = { state: gameState };
  if (status) update.status = status;
  try { if (window.BG) BG.onlineState(status, gameState); } catch (e) {}
  const ATTEMPTS = 3;
  for (let i = 0; i < ATTEMPTS; i++) {
    const { error } = await _supabase.from('rooms').update(update).eq('id', roomId);
    if (!error) return true;
    console.error(`[net] updateGameState error (attempt ${i + 1}/${ATTEMPTS}):`, error);
    if (i < ATTEMPTS - 1) await new Promise(r => setTimeout(r, 400 * Math.pow(2, i)));
  }
  return false;
}

/**
 * 离开房间：从 seats 中移除自己
 * @param {string} shortId - 用户可见的 4 位房间号
 * @param {number} seatIndex - 自己的座位索引
 */
async function netLeaveRoom(shortId, seatIndex) {
  const roomId = _fullId(shortId);
  try {
    const { error } = await _supabase.rpc('leave_room', {
      p_room_id: roomId,
      p_seat_index: seatIndex,
    });
    if (!error) return;
    if (!_isMissingRpc(error)) {
      console.warn('[net] netLeaveRoom failed:', error.message);
      return;
    }
  } catch (e) {
    if (!_isMissingRpc(e)) {
      console.warn('[net] netLeaveRoom failed:', e && e.message);
      return;
    }
  }
  console.warn('[net] leave_room 未部署，回退到旧的离开逻辑');
  await _legacyLeaveRoom(roomId, seatIndex);
}

/** 旧版离开逻辑（仅在 leave_room 未部署时使用） */
async function _legacyLeaveRoom(roomId, seatIndex) {
  const { data: room, error } = await _supabase
    .from('rooms').select('seats').eq('id', roomId).single();
  if (error || !room) {
    console.warn('[net] netLeaveRoom: fetch failed', error);
    return;
  }
  const seats = (room.seats || []).filter(s => s.seatIndex !== seatIndex);
  const { error: updateError } = await _supabase
    .from('rooms').update({ seats }).eq('id', roomId);
  if (updateError) console.warn('[net] netLeaveRoom update failed:', updateError);
}

/**
 * 获取房间当前数据
 * @param {string} shortId - 用户可见的 4 位房间号
 * @returns {object} room 行数据
 */
async function netGetRoom(shortId) {
  const roomId = _fullId(shortId);
  const { data, error } = await _supabase
    .from('rooms')
    .select('*')
    .eq('id', roomId)
    .single();
  if (error) throw error;
  return data;
}

/**
 * 订阅房间变化（Realtime WebSocket）
 * @param {string} shortId - 用户可见的 4 位房间号
 * @param {function} onChange - (row) => void，row 为更新后的完整行
 * @param {function} [onStatus] - (status, err) => void，透传频道状态
 *   SUBSCRIBED / CHANNEL_ERROR / TIMED_OUT / CLOSED，供上层做重订阅与重同步
 * @returns {function} unsubscribe（附带 getStatus() 返回 channel.state）
 */
function netSubscribeRoom(shortId, onChange, onStatus) {
  const roomId = _fullId(shortId);
  const channel = _supabase
    .channel('room-' + roomId)
    .on('postgres_changes', {
      event: 'UPDATE',
      schema: 'public',
      table: 'rooms',
      filter: `id=eq.${roomId}`,
    }, (payload) => {
      onChange(payload.new);
    })
    .subscribe((status, err) => {
      console.log('[net] Realtime:', status, err ? String(err.message || err) : '');
      if (typeof onStatus === 'function') onStatus(status, err);
    });

  const unsubscribe = () => _supabase.removeChannel(channel);
  unsubscribe.getStatus = () => channel.state;
  return unsubscribe;
}