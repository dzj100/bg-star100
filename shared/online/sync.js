/**
 * shared/online/sync.js — 共享联机同步控制器
 *
 * 从 same-word/online.js 抽出的通用同步状态机：
 *  - 会话恢复 / 生命周期恢复（visibilitychange / online / pageshow）
 *  - Realtime 订阅 + 2.5s 轮询兜底 + 频道异常重订阅
 *  - rev 乐观锁推送：merge → rev+1 → 条件更新 → 冲突重读重合并（串行队列）
 *  - 新鲜度判断（rev/_ts/_pushId 回声过滤）与旧快照回退补推
 *  - 座位变化检测、房间关闭、离席/解散、等待室参数防抖写入
 *
 * 游戏规则、状态合并、等待室视图与 UI 由 hooks 注入，不放入本文件。
 *
 * 暴露：window.OnlineSDK.createSyncController(options)
 */
(function (root) {
  'use strict';

  const SDK = root.OnlineSDK = root.OnlineSDK || {};

  function defaultStatusFor(state, currentStatus) {
    if (!state || !state.phase) return currentStatus === 'waiting' ? 'waiting' : currentStatus;
    return state.phase === 'finished' ? 'finished' : 'playing';
  }

  function sortedSeats(arr) {
    return (Array.isArray(arr) ? arr : [])
      .filter(function (s) { return s && typeof s.seatIndex === 'number'; })
      .map(function (s) {
        const out = { seatIndex: s.seatIndex, name: s.name || '' };
        if (s.user) out.user = String(s.user);
        if (s.joinedAt) out.joinedAt = s.joinedAt;
        return out;
      })
      .sort(function (a, b) { return a.seatIndex - b.seatIndex; });
  }

  function createSyncController(options) {
    const o = options || {};
    const room = o.roomClient || o.room;
    if (!room) throw new Error('OnlineSDK syncController: roomClient required');
    const hooks = o.hooks || {};

    const config = {
      logTag: o.logTag || '[OnlineSDK]',
      pollMs: typeof o.pollMs === 'number' ? o.pollMs : 2500,
      resubMs: typeof o.resubMs === 'number' ? o.resubMs : 2000,
      retryMs: Array.isArray(o.retryMs) && o.retryMs.length ? o.retryMs.slice() : [200, 500, 1000],
      staleTsMs: typeof o.staleTsMs === 'number' ? o.staleTsMs : 3000,
      pushAttempts: typeof o.pushAttempts === 'number' && o.pushAttempts > 0 ? o.pushAttempts : 3,
      resyncMinMs: typeof o.resyncMinMs === 'number' ? o.resyncMinMs : 800,
      repushDelayMs: typeof o.repushDelayMs === 'number' ? o.repushDelayMs : 600,
      recoveryThrottleMs: typeof o.recoveryThrottleMs === 'number' ? o.recoveryThrottleMs : 1500,
      waitingDebounceMs: typeof o.waitingDebounceMs === 'number' ? o.waitingDebounceMs : 160,
    };

    let sessionKey = o.sessionKey || '';

    // ── 房间 / 座位 ──
    let _room = null;
    let _seat = null;
    let _isHost = false;
    let _name = '';
    let _status = 'waiting';
    let _lastRoom = null;
    let _seatNames = Object.create(null);
    const _leaves = new Set();

    // ── 网络 ──
    let _unsub = null;
    let _channelStatus = null;
    let _resubTimer = null;
    let _pollTimer = null;
    let _netOnline = null;
    let _closed = false;

    // ── 新鲜度 ──
    let _lastRev = 0;
    let _lastTs = 0;
    let _lastPushId = null;
    const _myPushes = new Set();
    let _pushSeq = 0;

    // ── 节流 / 串行化 ──
    let _resyncing = false;
    let _lastResyncAt = 0;
    let _lastRecoverAt = 0;
    let _fixTimer = null;
    let _pushTail = Promise.resolve();
    let _waitQueued = null;
    let _waitFlush = null;
    let _lifecycleBound = false;

    const logPrefix = config.logTag;

    /* ============================================================
       小工具 / hooks
       ============================================================ */

    function _sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

    function _callHook(name) {
      const fn = hooks[name];
      if (typeof fn !== 'function') return undefined;
      const args = Array.prototype.slice.call(arguments, 1);
      try { return fn.apply(null, args); }
      catch (e) { console.error(logPrefix, 'hook ' + name + ' threw:', e); return undefined; }
    }

    function _getLocalState() {
      if (typeof hooks.getState !== 'function') return null;
      try { return hooks.getState() || null; } catch (e) {
        console.warn(logPrefix, 'getState threw:', e);
        return null;
      }
    }

    function _merge(local, remote) {
      if (!remote) return local;
      if (!local) return remote;
      if (typeof hooks.mergeState === 'function') {
        try { return hooks.mergeState(local, remote, { seat: _seat, isHost: _isHost }); }
        catch (e) { console.error(logPrefix, 'mergeState failed, fallback merge:', e); }
      }
      // 退化：房主保留本地，成员接受远端
      return _isHost ? Object.assign({}, remote, local) : remote;
    }

    function _statusFor(state) {
      if (typeof hooks.statusFor === 'function') {
        try { return hooks.statusFor(state, _status); } catch (e) {
          console.warn(logPrefix, 'statusFor threw:', e);
        }
      }
      return defaultStatusFor(state, _status);
    }

    function _isWaitingPush(state, status) {
      if (typeof hooks.isWaitingPush === 'function') {
        try { return !!hooks.isWaitingPush(state, status); } catch (e) {}
      }
      return status === 'waiting' || !state.phase;
    }

    function _makePushId(ts, rev, seatOverride) {
      const seat = typeof seatOverride === 'number'
        ? seatOverride
        : (_seat === null ? 0 : _seat);
      return seat + '-' + ts.toString(36) + '-' + (++_pushSeq) + '-' + rev;
    }

    /** 在快照上盖 rev/_ts/_pushId（返回新对象）；opts.waiting 使用等候室 pushId 且不消耗序号 */
    function stamp(base, rev, opts) {
      const opt = opts || {};
      const ts = Date.now();
      const out = Object.assign({}, base);
      out.rev = rev;
      out._ts = ts;
      if (opt.waiting) {
        const seat = typeof opt.seat === 'number' ? opt.seat : (_seat === null ? 0 : _seat);
        out._pushId = seat + '-' + ts.toString(36) + '-w-' + rev;
      } else {
        out._pushId = _makePushId(ts, rev, opt.seat);
      }
      return out;
    }

    function getSeats() {
      return sortedSeats(_lastRoom && _lastRoom.seats);
    }

    function getSeat() { return _seat; }

    function isHost() { return !!(_room && _isHost); }

    function getRoomCode() { return _room; }

    function getStatus() { return _status; }

    function getLastRoom() { return _lastRoom; }

    function getSeatNames() { return Object.assign({}, _seatNames); }

    function getNetOnline() { return _netOnline; }

    /* ============================================================
       会话（localStorage）
       ============================================================ */

    function _storage() {
      try { return root.localStorage || null; } catch (e) { return null; }
    }

    function _saveSession() {
      if (!_room || !sessionKey) return;
      const store = _storage();
      if (!store) return;
      try {
        store.setItem(sessionKey, JSON.stringify({
          room: _room, seat: _seat, name: _name, isHost: _isHost, at: Date.now(),
        }));
      } catch (e) {}
    }

    function _readSession() {
      if (!sessionKey) return null;
      const store = _storage();
      if (!store) return null;
      try {
        const raw = store.getItem(sessionKey);
        if (!raw) return null;
        const s = JSON.parse(raw);
        if (!s || !s.room) return null;
        return s;
      } catch (e) { return null; }
    }

    function _clearSession() {
      if (!sessionKey) return;
      const store = _storage();
      if (!store) return;
      try { store.removeItem(sessionKey); } catch (e) {}
    }

    function setSessionKey(key) {
      if (key) sessionKey = key;
    }

    /* ============================================================
       生命周期
       ============================================================ */

    function _bindLifecycle() {
      if (_lifecycleBound || typeof document === 'undefined') return;
      _lifecycleBound = true;
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden') return;
        _recover();
      });
      if (typeof root.addEventListener === 'function') {
        root.addEventListener('online', function () { _recover(); });
        root.addEventListener('pageshow', function (e) { if (e && e.persisted) _recover(); });
      }
    }

    function _recover() {
      if (!_room || _closed) return;
      const now = Date.now();
      if (now - _lastRecoverAt < config.recoveryThrottleMs) return;
      _lastRecoverAt = now;
      _subscribe();
      _resync(true);
    }

    /* ============================================================
       内部状态维护
       ============================================================ */

    function _setup(code, seat, isHost, name, status, row) {
      _room = code;
      _seat = seat;
      _isHost = !!isHost;
      _name = name || '';
      _status = status || 'waiting';
      _lastRoom = row || null;
      _seatNames = Object.create(null);
      _leaves.clear();
      _lastRev = 0;
      _lastTs = 0;
      _lastPushId = null;
      _myPushes.clear();
      _pushSeq = 0;
      _waitQueued = null;
      _waitFlush = null;
      _closed = false;
      if (row && Array.isArray(row.seats)) {
        row.seats.forEach(function (s) {
          if (s && typeof s.seatIndex === 'number') _seatNames[s.seatIndex] = s.name || '';
        });
      }
      if (row && row.state) {
        _lastRev = Number(row.state.rev) || 0;
        _lastTs = Number(row.state._ts) || 0;
      }
      _callHook('onSetup', { code: code, seat: seat, isHost: _isHost, name: _name, status: _status, row: row });
    }

    function _teardown() {
      _stopSubscription();
      _stopTimers();
      if (_fixTimer) { clearTimeout(_fixTimer); _fixTimer = null; }
      _room = null;
      _seat = null;
      _isHost = false;
      _name = '';
      _status = 'waiting';
      _lastRoom = null;
      _seatNames = Object.create(null);
      _leaves.clear();
      _channelStatus = null;
      _netOnline = null;
      _lastRev = 0;
      _lastTs = 0;
      _lastPushId = null;
      _myPushes.clear();
      _pushSeq = 0;
      _waitQueued = null;
      _waitFlush = null;
      _resyncing = false;
      _lastResyncAt = 0;
      _lastRecoverAt = 0;
      _closed = false;
      // 会话结束属于主动收尾，静默复位连接状态，避免“重连中”横幅常驻
      _netOnline = true;
      _callHook('onNet', true, true);
      _clearSession();
      _callHook('onTeardown');
    }

    function _trackApplied(state, status) {
      if (!state) return;
      const rev = Number(state.rev) || 0;
      const ts = Number(state._ts) || 0;
      if (rev >= _lastRev) _lastRev = rev;
      if (ts > _lastTs) _lastTs = ts;
      if (state._pushId) {
        _lastPushId = state._pushId;
        _myPushes.add(state._pushId);
        if (_myPushes.size > 120) _myPushes.clear();
      }
      if (status) _status = status;
      if (_lastRoom) {
        _lastRoom.state = state;
        _lastRoom.status = _status;
      }
    }

    function _stale(remote) {
      if (!remote || typeof remote !== 'object') return true;
      if (remote._pushId && _myPushes.has(remote._pushId)) return true;
      const rev = Number(remote.rev) || 0;
      if (rev && rev < _lastRev) return true;
      if (rev && rev === _lastRev && (!remote._pushId || remote._pushId === _lastPushId)) return true;
      if (!rev && remote._ts && _lastTs && (Number(remote._ts) || 0) < _lastTs - config.staleTsMs) return true;
      return false;
    }

    function _setNet(v) {
      // 房间已结束后的迟到失败回调不再播报断线（没有可重连的对象）
      if (v === false && (!_room || _closed)) return;
      if (_netOnline === v) return;
      _netOnline = v;
      _callHook('onNet', v);
    }

    /* ============================================================
       远端应用 / 补推
       ============================================================ */

    function _scheduleRepush(reason) {
      if (_fixTimer || !_room || _closed) return;
      console.warn(logPrefix, 'schedule re-push:', reason);
      _fixTimer = setTimeout(function () {
        _fixTimer = null;
        if (!_room || _closed) return;
        pushState(_getLocalState());
      }, config.repushDelayMs);
    }

    function _clearRepush() {
      if (_fixTimer) { clearTimeout(_fixTimer); _fixTimer = null; }
    }

    function _applyRemote(remote, status, force) {
      if (!remote || typeof remote !== 'object') return;

      // 条件更新保证服务端 rev 单调递增；更小的 rev 只可能是迟到的实时事件/旧拉取，
      // 直接忽略，避免旧回包触发反向补推与 rev 冲突风暴
      const rev = Number(remote.rev) || 0;
      if (_lastRev && rev && rev < _lastRev) return;

      if (!force && _stale(remote)) return;

      // 已收到新的远端状态，旧的补推定时的本地快照已过时；后续如需补推会重新计时
      _clearRepush();

      const local = _getLocalState();
      let merged;
      if (local && local.phase) {
        merged = _merge(local, remote);
        if (_isHost) {
          if (typeof hooks.checkHostDrift === 'function') {
            let drift = false;
            try { drift = !!hooks.checkHostDrift(local, remote, { seat: _seat, isHost: _isHost }); }
            catch (e) { console.warn(logPrefix, 'checkHostDrift threw:', e); }
            if (drift) _scheduleRepush('host fields drifted');
          }
        } else if (typeof hooks.checkOwnMismatch === 'function') {
          let mismatch = false;
          try { mismatch = !!hooks.checkOwnMismatch(merged, remote, _seat); }
          catch (e) { console.warn(logPrefix, 'checkOwnMismatch threw:', e); }
          if (mismatch) _scheduleRepush('own fields missing remotely');
        }
      } else {
        merged = remote; // 刷新恢复 / 尚无本地状态
      }
      if (!merged) return;
      if (merged._pushId && merged._pushId === _lastPushId) return; // 已应用，避免重复渲染

      _trackApplied(merged, status || _status);
      _callHook('onState', merged, { status: _status });
    }

    /* ============================================================
       房间行处理：离席 / 解散 / 等待室 / 对局
       ============================================================ */

    function _handleRow(row, force) {
      if (!_room || _closed) return;
      if (!row) { _close('not-found'); return; }

      _lastRoom = row;
      if (!_syncSeats(row)) return; // 内部可能已触发 close

      const rowRev = row.state && Number(row.state.rev) || 0;
      const staleRow = !!(rowRev && _lastRev && rowRev < _lastRev);
      if (row.status === 'finished') {
        const st = row.state;
        if (!st) { _close('host-left'); return; }
        if (st.closed) { _close(st.closed === 'host-left' ? 'host-left' : 'closed'); return; }
        if (staleRow) return;
        _status = 'finished';
        _applyRemote(st, 'finished', !!force);
        return;
      }

      if (row.status === 'waiting') {
        if (staleRow) return;
        _clearRepush();
        const statusChanged = _status !== 'waiting';
        _status = 'waiting';
        if (row.state) _trackApplied(row.state, 'waiting');
        _callHook('onWaiting', row, { statusChanged: statusChanged, reset: statusChanged });
        return;
      }

      if (row.status === 'playing') {
        if (staleRow) return;
        _status = 'playing';
        if (row.state) _applyRemote(row.state, 'playing', !!force);
      }
    }

    function _syncSeats(row) {
      if (!Array.isArray(row.seats)) return true;
      const prev = _seatNames;
      const cur = Object.create(null);
      row.seats.forEach(function (s) {
        if (s && typeof s.seatIndex === 'number') cur[s.seatIndex] = s.name || '';
      });

      const removed = [];
      Object.keys(prev).forEach(function (k) {
        const idx = Number(k);
        if (!(idx in cur)) removed.push({ seat: idx, name: prev[k] });
      });
      _seatNames = cur;

      // 房主离席 = 房间解散（房主关闭写入失败、退回移除 seat0 时的兜底）
      if (!_isHost && !(0 in cur)) { _close('host-left'); return false; }
      // 自己的座位被移除（房主清房 / 房间被复用）
      if (_seat !== null && !(_seat in cur)) { _close('not-found'); return false; }

      for (let i = 0; i < removed.length; i++) {
        const it = removed[i];
        if (it.seat === _seat) continue;
        if (_leaves.has(it.seat)) continue;
        _leaves.add(it.seat);
        const info = {
          name: it.name || ('座位 ' + (it.seat + 1)),
          seat: it.seat,
          isHost: it.seat === 0,
        };
        console.log(logPrefix + ' player left:', info);
        _callHook('onSeatLeft', info);
      }
      // 座位被复用 → 允许再次触发离席
      Object.keys(cur).forEach(function (k) {
        const idx = Number(k);
        if (!(idx in prev)) _leaves.delete(idx);
      });
      return true;
    }

    /* ============================================================
       关闭 / 拉取 / 轮询 / 订阅
       ============================================================ */

    function _close(reason) {
      if (_closed) return;
      console.log(logPrefix + ' room closed:', reason);
      _callHook('onClearTrack');
      _teardown();
      _closed = true;
      _callHook('onClosed', reason);
    }

    async function _fetchRoom() {
      try {
        return await room.getRoom(_room);
      } catch (e) {
        const code = e && e.code;
        const msg = String((e && e.message) || '');
        const missing = (room.isMissingRoomError && room.isMissingRoomError(e))
          || code === 'PGRST116' || /no rows|0 rows/i.test(msg);
        if (missing) return null;
        throw e;
      }
    }

    async function _resync(force) {
      if (!_room || _closed || _resyncing) return;
      const now = Date.now();
      if (!force && now - _lastResyncAt < config.resyncMinMs) return;
      _resyncing = true;
      _lastResyncAt = now;
      try {
        const roomRow = await _fetchRoom();
        if (!_room || _closed) return;
        if (!roomRow) { _close('not-found'); return; }
        _setNet(true);
        _handleRow(roomRow, force);
      } catch (e) {
        console.warn(logPrefix + ' resync failed:', (e && e.message) || e);
        _setNet(false);
      } finally {
        _resyncing = false;
      }
    }

    function _startPolling() {
      if (_pollTimer) return;
      _pollTimer = setInterval(function () {
        // 不按 visibility 跳过：真后台时浏览器本就节流定时器；
        // 而 visibilityState 一旦滞留 hidden 会让轮询永久停摆。
        _resync(false);
      }, config.pollMs);
    }

    async function pullNow() {
      if (!_room || _closed) return false;
      try {
        const roomRow = await _fetchRoom();
        if (!_room || _closed) return false;
        if (!roomRow) { _close('not-found'); return false; }
        _setNet(true);
        _handleRow(roomRow, true);
        return true;
      } catch (e) {
        console.warn(logPrefix + ' pull failed:', (e && e.message) || e);
        _setNet(false);
        return false;
      }
    }

    function _stopTimers() {
      if (_pollTimer) { clearInterval(_pollTimer); _pollTimer = null; }
      if (_resubTimer) { clearTimeout(_resubTimer); _resubTimer = null; }
    }

    function _stopSubscription() {
      if (_unsub) {
        try { _unsub(); } catch (e) {}
        _unsub = null;
      }
    }

    function _subscribe() {
      if (!_room) return;
      _stopSubscription();
      _channelStatus = 'CONNECTING';
      _unsub = room.subscribeRoom(_room, function (row) {
        if (_closed) return;
        _setNet(true);
        if (!row) { _close('not-found'); return; }
        _handleRow(row, false);
      }, function (status) {
        _channelStatus = status;
        if (status === 'SUBSCRIBED') {
          _setNet(true);
          _resync(false); // 断线期间的事件不会重放，订阅成功即补拉一次
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          _setNet(false);
          _scheduleResubscribe();
        }
      });
    }

    function _scheduleResubscribe() {
      if (_resubTimer || !_room || _closed) return;
      _resubTimer = setTimeout(function () {
        _resubTimer = null;
        if (!_room || _closed) return;
        if (_channelStatus === 'SUBSCRIBED') return;
        console.warn(logPrefix + ' realtime unhealthy, resubscribe');
        _subscribe();
      }, config.resubMs);
    }

    /* ============================================================
       进入 / 恢复房间
       ============================================================ */

    /**
     * @param {object} opts
     * @param {string} opts.code 短房号
     * @param {number} opts.seat 座位号
     * @param {boolean} opts.isHost
     * @param {string} opts.name
     * @param {string} opts.status
     * @param {object} opts.row 最近一次房间行
     * @param {'waiting'|'apply'|'none'} [opts.initial]
     */
    function enterRoom(opts) {
      const x = opts || {};
      _teardown();
      _setup(x.code, x.seat, x.isHost, x.name, x.status, x.row);
      _saveSession();
      _bindLifecycle();
      _subscribe();
      _startPolling();

      if (x.initial === 'waiting' && x.row) {
        _callHook('onWaiting', x.row, { reset: true, statusChanged: true, initial: true });
      } else if (x.initial === 'apply' && x.row && x.row.state) {
        _applyRemote(x.row.state, _status, true);
      }
    }

    async function tryRestore() {
      const saved = _readSession();
      if (!saved) return false;

      let roomRow = null;
      try {
        roomRow = await room.getRoom(saved.room);
      } catch (e) {
        console.warn(logPrefix + ' restore: room fetch failed', (e && e.message) || e);
        if ((room.isMissingRoomError && room.isMissingRoomError(e))
          || (e && (e.code === 'PGRST116' || /no rows|0 rows/i.test(String(e.message || ''))))) {
          _clearSession();
        }
        return false; // 网络错误时保留会话，下次刷新再试
      }
      if (!roomRow) { _clearSession(); return false; }
      if (!Array.isArray(roomRow.seats) || !roomRow.seats.some(function (s) {
        return s && s.seatIndex === saved.seat;
      })) {
        _clearSession();
        return false;
      }
      if (roomRow.status === 'finished' && (!roomRow.state || roomRow.state.closed)) {
        _clearSession();
        return false;
      }
      if (typeof hooks.canRestoreRow === 'function') {
        let ok = true;
        try { ok = !!hooks.canRestoreRow(roomRow, saved); } catch (e) { ok = false; }
        if (!ok) {
          console.log(logPrefix + ' restore skipped: incompatible room state');
          return false;
        }
      }

      const seatRow = roomRow.seats.filter(function (s) {
        return s && s.seatIndex === saved.seat;
      })[0];
      const name = saved.name || (seatRow && seatRow.name) || '';
      const status = roomRow.status === 'playing' ? 'playing'
        : (roomRow.status === 'finished' ? 'finished' : 'waiting');

      enterRoom({
        code: saved.room,
        seat: saved.seat,
        isHost: saved.seat === 0,
        name: name,
        status: status,
        row: roomRow,
        initial: status === 'waiting' ? 'waiting' : (roomRow.state ? 'apply' : 'none'),
      });
      console.log(logPrefix + ' session restored', saved.room, 'seat', saved.seat, 'status', status);
      return true;
    }

    /* ============================================================
       写状态：merge → rev+1 → 条件更新 → 冲突重试
       ============================================================ */

    async function _pushOnce(input) {
      if (!_room || _seat === null) return { ok: false, state: input };
      const base = input || _getLocalState();
      if (!base) return { ok: false, state: base };

      const waitingMode = _isWaitingPush(base, _status);
      let last = base;

      for (let attempt = 0; attempt < config.pushAttempts; attempt++) {
        if (attempt > 0) {
          await _sleep(config.retryMs[Math.min(attempt - 1, config.retryMs.length - 1)]);
        }

        let roomRow;
        try { roomRow = await _fetchRoom(); }
        catch (e) {
          console.warn(logPrefix + ' push read failed:', (e && e.message) || e);
          _setNet(false);
          continue;
        }
        if (!roomRow) return { ok: false, state: last };

        const remote = (roomRow.state && typeof roomRow.state === 'object') ? roomRow.state : null;
        const expectRev = remote && typeof remote.rev === 'number' ? remote.rev : null;

        if (waitingMode) {
          if (typeof hooks.beforeWaitingPush === 'function') {
            const early = await hooks.beforeWaitingPush(last, remote, { isHost: _isHost, seat: _seat, status: _status });
            if (early) return early;
          }
          const mergedWaiting = typeof hooks.mergeWaiting === 'function'
            ? hooks.mergeWaiting(last, remote) : last;
          const next = stamp(mergedWaiting, (expectRev === null ? 0 : expectRev) + 1);
          // 已开局的状态不能被「等待室」推送降级（成员在 status 尚未刷新时提交）
          const wStatus = next.phase ? _statusFor(next) : 'waiting';
          const res = await room.updateState(_room, next, wStatus, expectRev);
          last = next;
          if (res && res.ok) {
            _clearRepush();
            _trackApplied(next, wStatus);
            _callHook('onPushApplied', next, wStatus);
            return { ok: true, state: next };
          }
          if (res && !res.conflict) console.warn(logPrefix + ' waiting push error:', res.error);
          continue;
        }

        const merged = _merge(last, remote);
        const next = stamp(merged, (expectRev === null ? 0 : expectRev) + 1);
        const status = _statusFor(next);
        const res = await room.updateState(_room, next, status, expectRev);
        last = merged;

        if (res && res.ok) {
          _clearRepush();
          _trackApplied(next, status);
          _callHook('onPushApplied', next, status);
          return { ok: true, state: next };
        }
        if (res && !res.conflict) console.warn(logPrefix + ' push transport error:', res.error);
        else console.log(logPrefix + ' rev conflict, retry', attempt + 1);
      }

      console.warn(logPrefix + ' pushState gave up after ' + config.pushAttempts + ' attempts (polling will resync)');
      return { ok: false, state: last };
    }

    /** 推送状态（串行化：前一次写完才开始下一次，避免自竞速） */
    function pushState(state) {
      const run = function () { return _pushOnce(state); };
      const p = _pushTail.then(run, run);
      _pushTail = p.then(function () {}, function () {});
      return p;
    }

    async function startGame(state) {
      if (!_room || !_isHost) {
        console.warn(logPrefix + ' startGame: only host can start');
        return false;
      }
      const base = state || _getLocalState();
      if (!base) return false;

      for (let attempt = 0; attempt < config.pushAttempts; attempt++) {
        if (attempt > 0) {
          await _sleep(config.retryMs[Math.min(attempt - 1, config.retryMs.length - 1)]);
        }
        let roomRow;
        try { roomRow = await _fetchRoom(); }
        catch (e) { _setNet(false); continue; }
        if (!roomRow) return false;
        if (roomRow.status === 'playing') return true;   // 重复点击/已开局
        if (roomRow.status === 'finished') return false;

        const expectRev = roomRow.state && typeof roomRow.state.rev === 'number' ? roomRow.state.rev : null;
        const next = stamp(base, (expectRev === null ? 0 : expectRev) + 1);
        const res = await room.updateState(_room, next, 'playing', expectRev);
        if (res && res.ok) {
          _clearRepush();
          _trackApplied(next, 'playing');
          _callHook('onPushApplied', next, 'playing');
          _callHook('onStarted');
          _setNet(true);
          console.log(logPrefix + ' game started');
          return true;
        }
        if (res && !res.conflict) console.warn(logPrefix + ' startGame error:', res.error);
      }
      console.warn(logPrefix + ' startGame failed after retries');
      return false;
    }

    /* ============================================================
       等待室参数写入（防抖合并）
       ============================================================ */

    function setWaiting(patch) {
      if (!_room || !_isHost) return Promise.resolve(false);
      _waitQueued = Object.assign(_waitQueued || {}, patch || {});
      if (_waitFlush) return _waitFlush;
      _waitFlush = _sleep(config.waitingDebounceMs)
        .then(_flushWaiting)
        .then(function (ok) {
          _waitFlush = null;
          if (_waitQueued) return setWaiting({});
          return ok;
        }, function (e) {
          _waitFlush = null;
          console.warn(logPrefix + ' setWaiting flush failed:', e);
          return false;
        });
      return _waitFlush;
    }

    /** 房主把已开局/已结束的房间重新放回等待室（保留座位与房间号） */
    async function _returnToWaiting(pending) {
      if (!_room || !_isHost) return false;
      if (typeof hooks.getPending !== 'function'
        || typeof hooks.normalizePending !== 'function'
        || typeof hooks.makeWaitingState !== 'function') {
        console.warn(logPrefix + ' returnToWaiting: waiting hooks missing');
        return false;
      }
      const patch = pending || {};
      for (let attempt = 0; attempt < config.pushAttempts; attempt++) {
        if (attempt > 0) {
          await _sleep(config.retryMs[Math.min(attempt - 1, config.retryMs.length - 1)]);
        }
        let roomRow;
        try { roomRow = await _fetchRoom(); }
        catch (e) { _setNet(false); continue; }
        if (!roomRow || roomRow.status === 'finished') return false;

        const cur = hooks.getPending(roomRow.state) || {};
        const nextPending = hooks.normalizePending(cur, patch);
        const expectRev = roomRow.state && typeof roomRow.state.rev === 'number' ? roomRow.state.rev : null;
        const next = hooks.makeWaitingState(nextPending, (expectRev === null ? 0 : expectRev) + 1, _seat);

        const res = await room.updateState(_room, next, 'waiting', expectRev);
        if (res && res.ok) {
          _clearRepush();
          _waitQueued = null;
          const newRow = Object.assign({}, roomRow, { status: 'waiting', state: next });
          _lastRoom = newRow;
          _trackApplied(next, 'waiting');
          _callHook('onWaitingSaved', newRow, nextPending, next);
          return true;
        }
        if (res && !res.conflict) console.warn(logPrefix + ' returnToWaiting error:', res.error);
      }
      return false;
    }

    function returnToWaiting(pending) {
      const run = function () { return _returnToWaiting(pending); };
      const p = _pushTail.then(run, run);
      _pushTail = p.then(function () {}, function () {});
      return p;
    }

    async function _flushWaiting() {
      let ok = true;
      while (_waitQueued) {
        const p = _waitQueued;
        _waitQueued = null;
        ok = await _writeWaiting(p);
        if (!ok) return false;
      }
      return ok;
    }

    async function _writeWaiting(patch) {
      if (!_room || !_isHost) return false;
      if (typeof hooks.getPending !== 'function'
        || typeof hooks.normalizePending !== 'function'
        || typeof hooks.makeWaitingState !== 'function') {
        console.warn(logPrefix + ' setWaiting: waiting hooks missing');
        return false;
      }
      const p = patch || {};

      for (let attempt = 0; attempt < config.pushAttempts; attempt++) {
        if (attempt > 0) {
          await _sleep(config.retryMs[Math.min(attempt - 1, config.retryMs.length - 1)]);
        }
        let roomRow;
        try { roomRow = await _fetchRoom(); }
        catch (e) { _setNet(false); continue; }
        if (!roomRow || roomRow.status !== 'waiting') return false;

        const cur = hooks.getPending(roomRow.state) || {};
        const nextPending = hooks.normalizePending(cur, p);
        const expectRev = roomRow.state && typeof roomRow.state.rev === 'number' ? roomRow.state.rev : null;
        const next = hooks.makeWaitingState(nextPending, (expectRev === null ? 0 : expectRev) + 1, _seat);

        const res = await room.updateState(_room, next, 'waiting', expectRev);
        if (res && res.ok) {
          _clearRepush();
          const newRow = Object.assign({}, roomRow, { status: 'waiting', state: next });
          _lastRoom = newRow;
          _trackApplied(next, 'waiting');
          _callHook('onWaitingSaved', newRow, nextPending, next);
          return true;
        }
        if (res && !res.conflict) console.warn(logPrefix + ' setWaiting error:', res.error);
      }
      return false;
    }

    /* ============================================================
       离席 / 解散
       ============================================================ */

    async function leave() {
      const roomCode = _room;
      const seat = _seat;
      const wasHost = _isHost;
      const local = _getLocalState();

      if (!roomCode) { _teardown(); return; }
      _closed = true; // 离席已开始，忽略在途轮询的失败回执

      _stopSubscription();
      _stopTimers();
      if (_fixTimer) { clearTimeout(_fixTimer); _fixTimer = null; }

      try {
        if (wasHost) {
          _callHook('onBeforeLeave', { roomCode: roomCode, seat: seat, wasHost: true, status: _status });
          // 房主离开 = 解散：status='finished' + state.closed='host-left'
          let roomRow = null;
          try { roomRow = await room.getRoom(roomCode); } catch (e) {}
          const rev0 = roomRow && roomRow.state && typeof roomRow.state.rev === 'number'
            ? roomRow.state.rev : 0;
          const fallback = typeof hooks.makeClosedFallbackState === 'function'
            ? hooks.makeClosedFallbackState()
            : { schema: 1 };
          const baseSrc = (local && local.phase) ? local
            : (roomRow && roomRow.state) || fallback;
          let closedState = stamp(Object.assign({}, baseSrc, { closed: 'host-left' }), rev0 + 1);

          let res = await room.updateState(roomCode, closedState, 'finished',
            roomRow && roomRow.state ? rev0 : null);
          if (res && res.conflict) {
            let rr = null;
            try { rr = await room.getRoom(roomCode); } catch (e) {}
            const rev1 = rr && rr.state && typeof rr.state.rev === 'number' ? rr.state.rev : rev0 + 1;
            closedState = stamp(closedState, rev1 + 1);
            res = await room.updateState(roomCode, closedState, 'finished', rev1);
          }
          if (!res || !res.ok) {
            console.warn(logPrefix + ' host close write failed, removing seat 0 instead');
            await room.leaveRoom(roomCode, 0);
          }
        } else if (typeof seat === 'number') {
          await room.leaveRoom(roomCode, seat);
        }
      } catch (e) {
        console.warn(logPrefix + ' leave network failed:', (e && e.message) || e);
      }

      _callHook('onClearTrack');
      _teardown();
      _closed = true;
      _callHook('onClosed', 'left');
    }

    _bindLifecycle();

    return {
      config: config,
      room: room,
      stamp: stamp,
      enterRoom: enterRoom,
      tryRestore: tryRestore,
      pushState: pushState,
      startGame: startGame,
      setWaiting: setWaiting,
      returnToWaiting: returnToWaiting,
      pullNow: pullNow,
      pull: pullNow,
      leave: leave,
      getSeats: getSeats,
      getSeat: getSeat,
      isHost: isHost,
      getRoomCode: getRoomCode,
      getStatus: getStatus,
      getLastRoom: getLastRoom,
      getSeatNames: getSeatNames,
      getNetOnline: getNetOnline,
      setSessionKey: setSessionKey,
      isClosed: function () { return _closed; },
    };
  }

  SDK.sortedSeats = sortedSeats;
  SDK.createSyncController = createSyncController;
})(typeof window !== 'undefined' ? window : globalThis);
