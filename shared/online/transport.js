/**
 * shared/online/transport.js — 共享联机传输层
 *
 * 负责创建 Supabase 客户端并封装房间通信：
 *  - 请求统一 no-store + 8s 超时（兼容外部 AbortSignal，无 AbortController 时降级）
 *  - 房间 CRUD / join_room_free / leave_room（未部署时回退旧逻辑）
 *  - rev 乐观锁写状态（state->>rev 条件更新，不支持时降级为无条件更新+读回校验）
 *  - Realtime 订阅 / 心跳 ping
 *
 * 暴露：window.OnlineSDK.createTransport(options)
 */
(function (root) {
  'use strict';

  const SDK = root.OnlineSDK = root.OnlineSDK || {};
  const DEFAULT_TIMEOUT_MS = 8000;

  function isNetworkError(error) {
    if (!error) return false;
    if (error.name === 'AbortError' || error.name === 'TimeoutError') return true;
    return /timeout|timed out|network|failed to fetch|load failed|abort/i.test(
      String(error.message || error)
    );
  }

  function errorText(error, fallback) {
    if (!error) return fallback || '操作失败';
    return String(error.message || error.details || error.hint || error || fallback || '操作失败');
  }

  function isMissingRpc(error) {
    if (!error) return false;
    const msg = String(error.message || error.details || '');
    return error.code === 'PGRST202' || /Could not find the function|schema cache/i.test(msg);
  }

  function isMissingRoomError(error) {
    if (!error) return false;
    return error.code === 'PGRST116' || /no rows|0 rows/i.test(String(error.message || ''));
  }

  function createFetchWithTimeout(timeoutMs, fetchImpl) {
    const rawFetch = fetchImpl || root.fetch;
    return function netFetch(input, init) {
      const opts = Object.assign({}, init, { cache: 'no-store' });
      if (typeof root.AbortController !== 'function' || !rawFetch) return rawFetch(input, opts);

      const ctrl = new root.AbortController();
      const ext = init && init.signal;
      let onExtAbort = null;
      if (ext) {
        if (ext.aborted) {
          try { ctrl.abort(); } catch (e) {}
        } else if (typeof ext.addEventListener === 'function') {
          onExtAbort = function () { try { ctrl.abort(); } catch (e) {} };
          ext.addEventListener('abort', onExtAbort);
        }
      }
      const timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, timeoutMs);
      return rawFetch(input, Object.assign({}, opts, { signal: ctrl.signal })).finally(function () {
        clearTimeout(timer);
        if (ext && onExtAbort && typeof ext.removeEventListener === 'function') {
          ext.removeEventListener('abort', onExtAbort);
        }
      });
    };
  }

  function createTransport(options) {
    const o = options || {};
    const timeoutMs = typeof o.fetchTimeoutMs === 'number' && o.fetchTimeoutMs > 0
      ? o.fetchTimeoutMs : DEFAULT_TIMEOUT_MS;
    const config = {
      supabaseUrl: o.supabaseUrl || '',
      supabaseAnon: o.supabaseAnon || '',
      roomPrefix: o.roomPrefix || '',
      maxPlayers: typeof o.maxPlayers === 'number' && o.maxPlayers > 0 ? o.maxPlayers : 4,
      table: o.table || 'rooms',
      timeoutMs: timeoutMs,
      logTag: o.logTag || '[net]',
      joinGuard: typeof o.joinGuard === 'function' ? o.joinGuard : null,
    };

    const netFetch = createFetchWithTimeout(timeoutMs, o.fetchImpl || root.fetch);
    let client = o.client || null;
    if (!client) {
      const factory = o.supabaseFactory || root.supabase;
      if (!factory || typeof factory.createClient !== 'function') {
        throw new Error('OnlineSDK transport: supabase client unavailable');
      }
      client = factory.createClient(config.supabaseUrl, config.supabaseAnon, {
        global: { fetch: netFetch },
      });
    }

    // state->>rev 条件过滤是否可用：null=未知 / true=可用 / false=已确认不可用（此后走降级路径）
    let revFilterSupported = null;
    // join_room_free 未部署：本页只探测一次，之后直接走旧逻辑（部署 SQL 后刷新页面即恢复）
    let joinRpcMissing = false;
    let joinUserRpcMissing = false;

    function fullId(shortId) {
      return config.roomPrefix + String(shortId || '').toUpperCase();
    }

    function shortId(full) {
      const s = String(full || '');
      return s.startsWith(config.roomPrefix) ? s.slice(config.roomPrefix.length) : s;
    }

    function generateRoomId() {
      let id = '';
      for (let i = 0; i < 4; i++) id += Math.floor(Math.random() * 10);
      return config.roomPrefix + id;
    }

    /* ---------------- 房间 CRUD ---------------- */

    async function createRoom(hostName, initialState, status, opts) {
      const opt = opts || {};
      const hostSeat = { name: hostName, joinedAt: new Date().toISOString(), seatIndex: 0 };
      if (opt.user) hostSeat.user = String(opt.user);
      const base = {
        host_name: hostName,
        status: status || 'waiting',
        seats: [hostSeat],
      };
      if (initialState !== undefined && initialState !== null) base.state = initialState;

      // 选号后插入仍可能被同刻的另一位房主抢先（23505）：换号重试
      for (let attempt = 0; attempt < 3; attempt++) {
        let roomId = null;
        for (let i = 0; i < 8; i++) {
          const candidate = generateRoomId();
          const { data } = await client.from(config.table).select('id').eq('id', candidate).maybeSingle();
          if (!data) { roomId = candidate; break; }
        }
        if (!roomId) throw new Error('房间号分配失败，请重试');

        const { error } = await client.from(config.table).insert(Object.assign({ id: roomId }, base));
        if (!error) return shortId(roomId);
        if (error.code !== '23505') throw error;
      }
      throw new Error('房间号分配失败，请重试');
    }

    async function joinRoom(id, playerName, joinOpts) {
      const pendingId = fullId(id);
      const opt = joinOpts || {};
      const guard = typeof opt.joinGuard === 'function' ? opt.joinGuard : config.joinGuard;
      const accountToken = typeof opt.accountToken === 'string' ? opt.accountToken.trim() : '';

      if (accountToken && !joinUserRpcMissing) {
        try {
          const { data, error } = await client.rpc('join_room_free_user', {
            p_room_id: pendingId,
            p_name: playerName,
            p_max_players: config.maxPlayers,
            p_token: accountToken,
          });
          if (error) {
            if (!isMissingRpc(error)) throw new Error(error.message || '加入房间失败');
          } else {
            if (!data || typeof data.seatIndex !== 'number' || !data.room || !Array.isArray(data.room.seats)) {
              throw new Error('加入房间失败：服务端返回异常');
            }
            return { seatIndex: data.seatIndex, room: data.room };
          }
        } catch (e) {
          if (!isMissingRpc(e)) throw e;
        }
        joinUserRpcMissing = true;
        console.warn(config.logTag, 'join_room_free_user 未部署，回退到普通加入逻辑');
      }

      if (joinRpcMissing) return legacyJoinRoom(pendingId, playerName, guard);

      try {
        const { data, error } = await client.rpc('join_room_free', {
          p_room_id: pendingId,
          p_name: playerName,
          p_max_players: config.maxPlayers,
        });
        if (error) {
          if (!isMissingRpc(error)) throw new Error(error.message || '加入房间失败');
        } else {
          if (!data || typeof data.seatIndex !== 'number' || !data.room || !Array.isArray(data.room.seats)) {
            throw new Error('加入房间失败：服务端返回异常');
          }
          return { seatIndex: data.seatIndex, room: data.room };
        }
      } catch (e) {
        if (!isMissingRpc(e)) throw e;
      }
      joinRpcMissing = true;
      console.warn(config.logTag, 'join_room_free 未部署，回退到旧的加入逻辑');
      return legacyJoinRoom(pendingId, playerName, guard);
    }

    async function legacyJoinRoom(roomId, playerName, guard) {
      const { data: room, error } = await client
        .from(config.table)
        .select('*')
        .eq('id', roomId)
        .maybeSingle();
      if (error || !room) throw new Error('房间不存在');
      if (room.state && room.state.closed) throw new Error('房间已解散');
      if (room.status === 'finished') throw new Error('房间已结束');
      if (room.status === 'playing') throw new Error('游戏已开始');

      const seats = Array.isArray(room.seats) ? room.seats.slice() : [];
      if (seats.length >= config.maxPlayers) throw new Error('房间已满');

      if (guard) {
        const guardMsg = guard(room, seats, config);
        if (guardMsg) throw new Error(guardMsg);
      }

      let seatIndex = -1;
      for (let i = 0; i < config.maxPlayers; i++) {
        if (!seats.some(function (s) { return s && s.seatIndex === i; })) { seatIndex = i; break; }
      }
      if (seatIndex < 0) throw new Error('房间已满');

      seats.push({ name: playerName, joinedAt: new Date().toISOString(), seatIndex: seatIndex });
      seats.sort(function (a, b) { return a.seatIndex - b.seatIndex; });

      const { error: updateError } = await client
        .from(config.table)
        .update({ seats: seats })
        .eq('id', roomId);
      if (updateError) throw updateError;

      room.seats = seats;
      return { seatIndex: seatIndex, room: room };
    }

    async function leaveRoom(id, seatIndex) {
      const roomId = fullId(id);
      try {
        const { error } = await client.rpc('leave_room', {
          p_room_id: roomId,
          p_seat_index: seatIndex,
        });
        if (!error) return;
        if (!isMissingRpc(error)) {
          console.warn(config.logTag, 'leaveRoom failed:', error.message);
          return;
        }
      } catch (e) {
        if (!isMissingRpc(e)) {
          console.warn(config.logTag, 'leaveRoom failed:', e && e.message);
          return;
        }
      }
      console.warn(config.logTag, 'leave_room 未部署，回退到旧的离开逻辑');
      await legacyLeaveRoom(roomId, seatIndex);
    }

    async function legacyLeaveRoom(roomId, seatIndex) {
      const { data: room, error } = await client
        .from(config.table).select('seats').eq('id', roomId).maybeSingle();
      if (error || !room) {
        console.warn(config.logTag, 'leaveRoom: fetch failed', error && error.message);
        return;
      }
      const seats = (room.seats || []).filter(function (s) { return s && s.seatIndex !== seatIndex; });
      const { error: updateError } = await client
        .from(config.table).update({ seats: seats }).eq('id', roomId);
      if (updateError) console.warn(config.logTag, 'leaveRoom update failed:', updateError.message);
    }

    async function getRoom(id) {
      const roomId = fullId(id);
      const { data, error } = await client
        .from(config.table)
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

    /* ---------------- 写状态（rev 乐观锁） ---------------- */

    async function updateConditional(roomId, update, expectRev) {
      let res;
      try {
        res = await client
          .from(config.table)
          .update(update)
          .eq('id', roomId)
          .eq('state->>rev', String(expectRev))
          .select('id');
      } catch (e) {
        // 超时/断网等传输异常不能当成「不支持 JSON 过滤」，否则会永久降级掉 rev 乐观锁
        console.warn(config.logTag, 'conditional update failed:', (e && e.message) || e);
        return { ok: false, conflict: false, error: String((e && e.message) || e) };
      }

      const { data, error, status } = res;
      if (error) {
        const code = error.code || '';
        const msg = String(error.message || '');
        if (status === 400 || code === 'PGRST100' || /filter|operator|json/i.test(msg)) {
          revFilterSupported = false;
          console.warn(config.logTag, 'PostgREST 拒绝 state->>rev 过滤，降级为无条件更新+读回校验:', msg);
          return null;
        }
        return { ok: false, conflict: false, error: msg || code };
      }
      revFilterSupported = true;
      if (!Array.isArray(data) || data.length === 0) return { ok: false, conflict: true };
      return { ok: true, conflict: false };
    }

    async function updatePlain(roomId, update) {
      const { error } = await client.from(config.table).update(update).eq('id', roomId);
      if (error) return { ok: false, conflict: false, error: error.message };

      try {
        const { data, error: readErr } = await client
          .from(config.table).select('state').eq('id', roomId).maybeSingle();
        if (readErr || !data) return { ok: true, conflict: false, verified: false };
        const remote = data.state || {};
        const mine = update.state || {};
        if (remote._pushId && mine._pushId && remote._pushId === mine._pushId) {
          return { ok: true, conflict: false, verified: true };
        }
        const rrev = Number(remote.rev) || 0;
        const mrev = Number(mine.rev) || 0;
        if (rrev > mrev) return { ok: false, conflict: true, verified: true };
        return { ok: true, conflict: false, verified: false };
      } catch (e) {
        return { ok: true, conflict: false, verified: false };
      }
    }

    async function updateState(id, gameState, status, expectRev) {
      const roomId = fullId(id);
      const update = { state: gameState };
      if (status) update.status = status;

      const hasExpect = typeof expectRev === 'number' && isFinite(expectRev);
      try {
        if (hasExpect && revFilterSupported !== false) {
          const result = await updateConditional(roomId, update, expectRev);
          if (result) return result;
        }
        return await updatePlain(roomId, update);
      } catch (e) {
        console.error(config.logTag, 'updateState exception:', e);
        return { ok: false, conflict: false, error: String((e && e.message) || e) };
      }
    }

    /* ---------------- Realtime ---------------- */

    function subscribeRoom(id, onChange, onStatus) {
      const roomId = fullId(id);
      const channel = client
        .channel('room-' + roomId)
        .on('postgres_changes', {
          event: 'UPDATE',
          schema: 'public',
          table: config.table,
          filter: 'id=eq.' + roomId,
        }, function (payload) {
          onChange(payload.new);
        })
        .on('postgres_changes', {
          event: 'DELETE',
          schema: 'public',
          table: config.table,
          filter: 'id=eq.' + roomId,
        }, function () {
          onChange(null);
        })
        .subscribe(function (status, err) {
          console.log(config.logTag, 'Realtime:', status, err ? String(err.message || err) : '');
          if (typeof onStatus === 'function') onStatus(status, err);
        });

      const unsubscribe = function () { client.removeChannel(channel); };
      unsubscribe.getStatus = function () { return channel.state; };
      return unsubscribe;
    }

    async function ping() {
      const { error } = await client.from(config.table).select('id').limit(1);
      if (error) return { ok: false, error: errorText(error) };
      return { ok: true };
    }

    return {
      config: config,
      client: client,
      fetch: netFetch,
      fullId: fullId,
      shortId: shortId,
      generateRoomId: generateRoomId,
      createRoom: createRoom,
      joinRoom: joinRoom,
      leaveRoom: leaveRoom,
      getRoom: getRoom,
      updateState: updateState,
      subscribeRoom: subscribeRoom,
      ping: ping,
      isNetworkError: isNetworkError,
      errorText: errorText,
      netErrorText: errorText,
      isMissingRpc: isMissingRpc,
      isMissingRoomError: isMissingRoomError,
      hasRevFilterSupport: function () { return revFilterSupported; },
    };
  }

  SDK.fetchWithTimeout = createFetchWithTimeout;
  SDK.isNetworkError = isNetworkError;
  SDK.errorText = errorText;
  SDK.createTransport = createTransport;
})(typeof window !== 'undefined' ? window : globalThis);
