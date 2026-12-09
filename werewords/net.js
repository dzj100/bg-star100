/**
 * net.js — 狼人真言 联机版 Supabase 房间层
 *
 * 房间 CRUD + Realtime + state->>rev 条件更新。
 * 与同词相遇 net.js 的差异：
 *  - 前缀 werewords-，最多 10 人；
 *  - 座位带 clientId，用于刷新重连/同名玩家/并发加入时确认“这一席是不是我”；
 *  - 入座/离开走服务端原子函数 join_room_cid / leave_room_cid（见 werewords/room-rpc.sql），
 *    行锁内按 clientId 认领原座位或分配最小空位；函数未部署时回退旧的多次读回校验逻辑；
 *  - 本文件只发单次请求，重试/退避由 online.js 负责。
 */

const NET_CONFIG = {
  SUPABASE_URL: 'https://smcplxyjjvehbizirvrw.supabase.co',
  SUPABASE_ANON: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNtY3BseHlqanZlaGJpemlydnJ3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMwNTQyMDgsImV4cCI6MjA5ODYzMDIwOH0.TNkL6gOBMyZIt8mB-b-JBPe7_LgJIHXXtHwOW_Xr0qM',
  ROOM_PREFIX: 'werewords-',
  MAX_PLAYERS: 10,
};

const _supabase = supabase.createClient(NET_CONFIG.SUPABASE_URL, NET_CONFIG.SUPABASE_ANON, {
  global: {
    fetch: (input, init) => fetch(input, Object.assign({}, init, { cache: 'no-store' })),
  },
});

let _revFilterSupported = null;

function _fullId(shortId) {
  return NET_CONFIG.ROOM_PREFIX + (shortId || '').toUpperCase();
}

function _shortId(fullId) {
  return (fullId || '').startsWith(NET_CONFIG.ROOM_PREFIX)
    ? fullId.slice(NET_CONFIG.ROOM_PREFIX.length)
    : fullId;
}

function generateRoomId() {
  let id = '';
  for (let i = 0; i < 4; i++) id += Math.floor(Math.random() * 10);
  return NET_CONFIG.ROOM_PREFIX + id;
}

function _sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** 服务端原子函数尚未部署（PGRST202 / schema cache）时返回 true，调用方回退旧逻辑 */
function _isMissingRpc(error) {
  if (!error) return false;
  const msg = String(error.message || error.details || '');
  return error.code === 'PGRST202' || /Could not find the function|schema cache/i.test(msg);
}

// join_room_cid 未部署：本页只探测一次（部署 SQL 后刷新页面即恢复）
let _joinCidRpcMissing = false;
let _leaveCidRpcMissing = false;

/* ------------------------------------------------------------------ */
/*  房间 CRUD                                                          */
/* ------------------------------------------------------------------ */

/**
 * 创建房间
 * @param {string} hostName
 * @param {string} clientId - 本机客户端标识（刷新重连用）
 * @param {object} [initialState] - 写入 rooms.state 的初始状态
 * @param {'waiting'|'playing'} [status='waiting']
 * @returns {Promise<string>} 4 位房间号
 */
async function netCreateRoom(hostName, clientId, initialState, status) {
  if (!clientId) throw new Error('缺少客户端标识，请刷新后重试');
  let roomId = null;
  for (let i = 0; i < 8; i++) {
    const candidate = generateRoomId();
    const { data } = await _supabase.from('rooms').select('id').eq('id', candidate).maybeSingle();
    if (!data) { roomId = candidate; break; }
  }
  if (!roomId) throw new Error('房间号分配失败，请重试');

  const row = {
    id: roomId,
    host_name: hostName,
    status: status || 'waiting',
    seats: [{
      name: hostName,
      joinedAt: new Date().toISOString(),
      seatIndex: 0,
      clientId: clientId || '',
    }],
  };
  if (initialState !== undefined && initialState !== null) row.state = initialState;

  const { error } = await _supabase.from('rooms').insert(row);
  if (error) throw error;
  return _shortId(roomId);
}

function _findMySeat(seats, clientId) {
  if (!Array.isArray(seats) || !clientId) return null;
  return seats.find(s => s && s.clientId === clientId) || null;
}

async function _readRoom(roomId, columns) {
  const { data, error } = await _supabase
    .from('rooms')
    .select(columns || '*')
    .eq('id', roomId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function _removeMySeat(roomId, clientId) {
  if (!clientId) return;
  try {
    const room = await _readRoom(roomId, 'seats');
    if (!room) return;
    const seats = Array.isArray(room.seats) ? room.seats : [];
    const next = seats.filter(s => !(s && s.clientId === clientId));
    if (next.length === seats.length) return;
    await _supabase.from('rooms').update({ seats: next }).eq('id', roomId);
  } catch (e) {
    console.warn('[net] cleanup seat failed:', e && e.message);
  }
}

/**
 * 加入房间（仅 waiting）
 * 走服务端原子函数 join_room_cid（行锁 + clientId 认领 + 最小空位分配），
 * 并发加入不会撞座位号；函数未部署时回退旧的多次读回校验逻辑。
 * @param {string} shortId
 * @param {string} playerName
 * @param {string} clientId
 * @returns {Promise<{seatIndex:number, room:object}>}
 */
async function netJoinRoom(shortId, playerName, clientId) {
  const cid = clientId || '';
  if (!cid) throw new Error('缺少客户端标识，请刷新后重试');
  if (_joinCidRpcMissing) return _legacyJoinRoom(shortId, playerName, cid);

  const roomId = _fullId(shortId);
  try {
    const { data, error } = await _supabase.rpc('join_room_cid', {
      p_room_id: roomId,
      p_name: playerName,
      p_client_id: cid,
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
  _joinCidRpcMissing = true;
  console.warn('[net] join_room_cid 未部署，回退到旧的加入逻辑');
  return _legacyJoinRoom(shortId, playerName, cid);
}

/** 旧版加入逻辑（仅在 join_room_cid 未部署时使用） */
async function _legacyJoinRoom(shortId, playerName, clientId) {
  const roomId = _fullId(shortId);
  const cid = clientId || '';
  if (!cid) throw new Error('缺少客户端标识，请刷新后重试');

  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt > 0) await _sleep(250 + attempt * 200);

    const room = await _readRoom(roomId, '*');
    if (!room) throw new Error('房间不存在');
    if (room.state && room.state.closed) throw new Error('房间已解散');

    // 先认领已有座位：刷新 / 锁屏回来 / 重复点加入，即使游戏已开始也能回到原座位
    let seats = Array.isArray(room.seats) ? room.seats.slice() : [];
    let mine = _findMySeat(seats, cid);
    if (mine) {
      room.seats = seats;
      return { seatIndex: Number(mine.seatIndex), room };
    }

    if (room.status === 'finished') throw new Error('房间已结束');
    if (room.status === 'playing') throw new Error('游戏已开始');
    if (seats.length >= NET_CONFIG.MAX_PLAYERS) throw new Error('房间已满');

    // 写入前再读一次，尽量基于最新座位表计算空位
    const fresh = await _readRoom(roomId, 'seats,status,state');
    if (!fresh) throw new Error('房间不存在');
    if (fresh.state && fresh.state.closed) throw new Error('房间已解散');
    seats = Array.isArray(fresh.seats) ? fresh.seats.slice() : [];
    mine = _findMySeat(seats, cid);
    if (mine) {
      room.seats = seats;
      room.status = fresh.status;
      room.state = fresh.state;
      return { seatIndex: Number(mine.seatIndex), room };
    }
    if (fresh.status === 'finished') throw new Error('房间已结束');
    if (fresh.status === 'playing') throw new Error('游戏已开始');
    if (seats.length >= NET_CONFIG.MAX_PLAYERS) throw new Error('房间已满');

    let seatIndex = -1;
    for (let i = 0; i < NET_CONFIG.MAX_PLAYERS; i++) {
      if (!seats.some(s => s && Number(s.seatIndex) === i)) { seatIndex = i; break; }
    }
    if (seatIndex < 0) throw new Error('房间已满');

    seats.push({
      name: playerName,
      joinedAt: new Date().toISOString(),
      seatIndex,
      clientId: cid,
    });
    seats.sort((a, b) => Number(a.seatIndex) - Number(b.seatIndex));

    const { error: updateError } = await _supabase
      .from('rooms')
      .update({ seats })
      .eq('id', roomId);
    if (updateError) throw updateError;

    // 读回校验：并发加入可能互相覆盖；先确认座位属于我，再看游戏是否已开始
    for (let verify = 0; verify < 2; verify++) {
      await _sleep(verify === 0 ? 120 : 380);
      const check = await _readRoom(roomId, 'seats,status,state');
      if (!check) {
        await _removeMySeat(roomId, cid);
        throw new Error('房间不存在');
      }
      if (check.state && check.state.closed) {
        await _removeMySeat(roomId, cid);
        throw new Error('房间已解散');
      }
      const got = _findMySeat(check.seats, cid);
      if (got && Number(got.seatIndex) === seatIndex) {
        room.seats = check.seats;
        room.status = check.status;
        room.state = check.state;
        return { seatIndex, room };
      }
    }

    await _removeMySeat(roomId, cid);
  }

  throw new Error('加入房间失败，请重试');
}

/**
 * 离开房间：按 clientId 精确移除（服务端原子操作，避免覆盖同时加入的成员）
 * @returns {Promise<void>}
 */
async function netLeaveRoom(shortId, seatIndex, clientId) {
  const roomId = _fullId(shortId);
  const cid = clientId || '';
  if (!cid) {
    console.warn('[net] netLeaveRoom: missing clientId, refuse to remove by index');
    return;
  }
  if (_leaveCidRpcMissing) return _legacyLeaveRoom(roomId, seatIndex, cid);

  try {
    const { error } = await _supabase.rpc('leave_room_cid', {
      p_room_id: roomId,
      p_client_id: cid,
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
  _leaveCidRpcMissing = true;
  console.warn('[net] leave_room_cid 未部署，回退到旧的离开逻辑');
  await _legacyLeaveRoom(roomId, seatIndex, cid);
}

/** 旧版离开逻辑（仅在 leave_room_cid 未部署时使用） */
async function _legacyLeaveRoom(roomId, seatIndex, clientId) {
  const cid = clientId || '';
  const room = await _readRoom(roomId, 'seats');
  if (!room) {
    console.warn('[net] netLeaveRoom: room not found');
    return;
  }
  const all = Array.isArray(room.seats) ? room.seats : [];
  const seats = all.filter(s => {
    if (!s) return false;
    const sameSeat = Number(s.seatIndex) === Number(seatIndex);
    return !(sameSeat && s.clientId === cid);
  });
  if (seats.length === all.length) return;
  const { error: updateError } = await _supabase
    .from('rooms').update({ seats }).eq('id', roomId);
  if (updateError) console.warn('[net] netLeaveRoom update failed:', updateError.message);
}

/**
 * 读取房间整行
 * @returns {Promise<object>}
 */
async function netGetRoom(shortId) {
  const roomId = _fullId(shortId);
  const { data, error } = await _supabase
    .from('rooms')
    .select('*')
    .eq('id', roomId)
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    const err = new Error('房间不存在或已解散');
    err.code = 'PGRST116';
    throw err;
  }
  return data;
}

/* ------------------------------------------------------------------ */
/*  写状态（rev 乐观锁）                                                */
/* ------------------------------------------------------------------ */

async function _updateConditional(roomId, update, expectRev) {
  let res;
  try {
    res = await _supabase
      .from('rooms')
      .update(update)
      .eq('id', roomId)
      .eq('state->>rev', String(expectRev))
      .select('id');
  } catch (e) {
    // 网络异常不能判定过滤器不支持；返回错误让上层重试
    console.warn('[net] conditional update threw:', e && e.message);
    return { ok: false, conflict: false, error: String((e && e.message) || e) };
  }

  const { data, error, status } = res;
  if (error) {
    const code = error.code || '';
    const msg = String(error.message || '');
    if (status === 400 || code === 'PGRST100') {
      _revFilterSupported = false;
      console.warn('[net] PostgREST 拒绝 state->>rev 过滤，降级为无条件更新+读回校验:', msg);
      return null;
    }
    return { ok: false, conflict: false, error: msg || code };
  }
  _revFilterSupported = true;
  if (!Array.isArray(data) || data.length === 0) return { ok: false, conflict: true };
  return { ok: true, conflict: false };
}

async function _updatePlain(roomId, update) {
  const { error } = await _supabase.from('rooms').update(update).eq('id', roomId);
  if (error) return { ok: false, conflict: false, error: error.message };

  try {
    const { data, error: readErr } = await _supabase
      .from('rooms').select('state').eq('id', roomId).maybeSingle();
    if (readErr || !data) return { ok: true, conflict: false, verified: false };
    const remote = data.state || {};
    const mine = update.state || {};
    const rrev = Number(remote.rev) || 0;
    const mrev = Number(mine.rev) || 0;
    if (remote._pushId && mine._pushId && remote._pushId === mine._pushId) {
      return { ok: true, conflict: false, verified: true };
    }
    if (rrev > mrev) return { ok: false, conflict: true, verified: true };
    // 同 rev 但不是自己写的：视为并发冲突，不能静默接受
    if (rrev === mrev) return { ok: false, conflict: true, verified: true };
    return { ok: true, conflict: false, verified: false };
  } catch (e) {
    return { ok: true, conflict: false, verified: false };
  }
}

/**
 * 写房间状态
 * @param {string} shortId
 * @param {object|null} gameState
 * @param {'waiting'|'playing'|'finished'} [status]
 * @param {number|null} [expectRev]
 * @returns {Promise<{ok:boolean, conflict:boolean, error?:string, verified?:boolean}>}
 */
async function netUpdateGameState(shortId, gameState, status, expectRev) {
  const roomId = _fullId(shortId);
  const update = { state: gameState };
  if (status) update.status = status;

  const hasExpect = typeof expectRev === 'number' && isFinite(expectRev);

  try {
    if (hasExpect && _revFilterSupported !== false) {
      const result = await _updateConditional(roomId, update, expectRev);
      if (result) return result;
    }
    return await _updatePlain(roomId, update);
  } catch (e) {
    console.error('[net] updateGameState exception:', e);
    return { ok: false, conflict: false, error: String((e && e.message) || e) };
  }
}

/* ------------------------------------------------------------------ */
/*  Realtime                                                           */
/* ------------------------------------------------------------------ */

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
    .on('postgres_changes', {
      event: 'DELETE',
      schema: 'public',
      table: 'rooms',
      filter: `id=eq.${roomId}`,
    }, () => {
      onChange(null);
    })
    .subscribe((status, err) => {
      console.log('[net] Realtime:', status, err ? String(err.message || err) : '');
      if (typeof onStatus === 'function') onStatus(status, err);
    });

  const unsubscribe = () => _supabase.removeChannel(channel);
  unsubscribe.getStatus = () => channel.state;
  return unsubscribe;
}
