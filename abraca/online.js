'use strict';
/* abraca/online.js —— 联机层（房主/轮流行动者权威）
   模型：任意时刻只有当前行动者计算并推送完整 state；
   其余客户端只读渲染。确定性引擎保证同一 state 推到同一后续，重连/回声安全。 */
(function () {
  const SESSION_KEY = 'abraca-online';

  let _roomId = null, _mySeat = null, _myName = null, _isHost = false;
  let _unsub = null, _gameStarted = false, _applyingRemote = false;
  let _pushSeq = 0; const _myPushIds = new Set();
  let _knownSeats = [];
  let _departureHandled = false;
  let _pendingRoom = '';

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }

  function saveSession() {
    if (!_roomId) return;
    try { localStorage.setItem(SESSION_KEY, JSON.stringify({ roomId: _roomId, seatIndex: _mySeat, isHost: _isHost, playerName: _myName })); } catch (e) {}
  }
  function readSession() {
    try { const s = localStorage.getItem(SESSION_KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; }
  }
  function clearSession() { try { localStorage.removeItem(SESSION_KEY); } catch (e) {} }

  function showOnline() {
    $('landing').style.display = 'none';
    $('game').style.display = 'none';
    $('online').style.display = 'flex';
  }

  /* ---------------- 网络加载遮罩 ---------------- */
  function showNetLoading(text) {
    let el = $('net-loading-overlay');
    if (!el) {
      el = document.createElement('div');
      el.id = 'net-loading-overlay';
      el.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);';
      el.innerHTML = '<div style="background:var(--panel);padding:24px 36px;border-radius:12px;text-align:center;color:var(--text);font-size:1rem;">'
        + '<div style="width:32px;height:32px;border:3px solid var(--line);border-top-color:var(--gold);border-radius:50%;animation:ab-nl-spin .7s linear infinite;margin:0 auto 12px;"></div>'
        + '<span id="net-loading-text"></span>'
        + '</div>';
      const style = document.createElement('style');
      style.textContent = '@keyframes ab-nl-spin{to{transform:rotate(360deg)}}';
      el.appendChild(style);
      document.body.appendChild(el);
    }
    $('net-loading-text').textContent = text || '加载中...';
    el.style.display = 'flex';
  }

  function hideNetLoading() {
    const el = $('net-loading-overlay');
    if (el) el.style.display = 'none';
  }

  /* ---------------- 大厅 ---------------- */
  window.showOnlineLobby = function () {
    showOnline();
    $('online').innerHTML = ''
      + '<div class="setup-header">'
      + '  <h1>🔮 出包魔法师 · 联机</h1>'
      + '  <button class="back-btn" onclick="onlineBackToLanding()">✕ 返回</button>'
      + '</div>'
      + '<div class="lobby-card">'
      + '  <button class="lobby-btn" onclick="onCreateRoom()">创建房间</button>'
      + '  <div class="lobby-or">—— 或 ——</div>'
      + '  <input id="joinCode" class="lobby-input code" maxlength="4" inputmode="numeric" placeholder="4 位房间号">'
      + '  <input id="joinName" class="lobby-input" maxlength="8" placeholder="你的名字">'
      + '  <button class="lobby-btn sec" onclick="onJoinRoom()">加入房间</button>'
      + '</div>';
    if (_pendingRoom) {
      const codeInput = $('joinCode');
      if (codeInput) codeInput.value = _pendingRoom;
      _pendingRoom = '';
    }
  };

  async function onCreateRoom() {
    const name = prompt('输入你的名字（房主）:', '');
    if (!name || !name.trim()) return;
    _myName = name.trim();
    showNetLoading('正在创建房间...');
    try {
      const rid = await netCreateRoom(_myName);
      _roomId = rid; _mySeat = 0; _isHost = true; _gameStarted = false;
      saveSession();
      _knownSeats = [{ name: _myName, seatIndex: 0 }];
      subscribe();
      renderWaiting(_knownSeats);
    } catch (e) {
      alert('创建房间失败: ' + netErrorText(e));
    } finally {
      hideNetLoading();
    }
  }

  /* 大厅座位号是稳定 id，引擎里的玩家编号是 names 数组下标。
     等待阶段有人退出后座位号会出现空洞，开局时用 _seatMap 做一次映射。 */
  function _engineSeat(map, lobbySeat) {
    return (map && typeof map[lobbySeat] === 'number') ? map[lobbySeat] : lobbySeat;
  }

  async function onJoinRoom() {
    const code = ($('joinCode').value || '').trim().toUpperCase();
    const name = ($('joinName').value || '').trim();
    if (code.length !== 4) { alert('请输入 4 位房间号'); return; }
    if (!name) { alert('请输入名字'); return; }
    _myName = name;
    showNetLoading('正在加入房间...');
    try {
      const { seatIndex, room } = await netJoinRoom(code, name);
      _roomId = code; _mySeat = seatIndex; _isHost = false; _gameStarted = false;
      saveSession();
      _knownSeats = room.seats || [];
      subscribe();
      if (room.status === 'playing' && room.state) { applyRow(room); }
      else { renderWaiting(_knownSeats); }
    } catch (e) {
      alert(netErrorText(e, '加入失败'));
    } finally {
      hideNetLoading();
    }
  }

  window.onCreateRoom = onCreateRoom;
  window.onJoinRoom = onJoinRoom;

  function renderWaiting(seats) {
    showOnline();
    seats = seats || [];
    const lines = seats.map(s => {
      const me = s.seatIndex === _mySeat;
      return '<div class="seat-line"><span><span class="dot" style="background:' + (s.seatIndex === 0 ? '#e8b15b' : '#7fd1c1') + '"></span>'
        + esc(s.name) + (me ? '（你）' : '') + '</span>'
        + '<span class="role">' + (s.seatIndex === 0 ? '房主' : '座位 ' + (s.seatIndex + 1)) + '</span></div>';
    }).join('');
    const canStart = _isHost && seats.length >= 2;
    const foot = _isHost
      ? '<button class="lobby-btn" onclick="startOnlineGame()" ' + (canStart ? '' : 'disabled') + '>开始游戏（' + seats.length + ' / ' + NET_CONFIG.MAX_PLAYERS + ' 人）</button>'
      : '<div class="lobby-or">等待房主开始…</div>';
    $('online').innerHTML = ''
      + '<div class="setup-header">'
      + '  <h1>房间 ' + esc(_roomId) + '</h1>'
      + '  <button class="back-btn" onclick="onlineBackToLanding()">✕ 退出</button>'
      + '</div>'
      + '<p class="lobby-sub">把房间号分享给朋友（2~5 人）</p>'
      + '<div class="lobby-card">'
      + '  <div class="room-code">' + esc(_roomId) + '</div>'
      + lines
      + '<div style="margin-top:14px">' + foot + '</div>'
      + '</div>';
  }

  /* ---------------- 开始游戏（房主） ---------------- */
  window.startOnlineGame = async function () {
    if (!_isHost) return;
    try {
      const room = await netGetRoom(_roomId);
      const seats = (room.seats || []).slice().sort((a, b) => a.seatIndex - b.seatIndex);
      if (seats.length < 2) { alert('至少 2 人才能开始'); return; }
      _knownSeats = seats;
      _departureHandled = false;
      const seatMap = {};
      seats.forEach((s, i) => { seatMap[s.seatIndex] = i; });
      const names = seats.map(s => s.name);
      const seed = (Date.now() & 0xffffffff) >>> 0;
      AG.mySeat = _engineSeat(seatMap, _mySeat); AG.isHost = true;
      AG.S = AB.newGame(names, seed);
      AG.S._seatMap = seatMap;
      _gameStarted = true;
      window.__onlineActive = true;
      /* 数据采集：房主真正开新局时记一次联机开局（刷新/重连不会走到这里） */
      if (window.BG && BG.onlineStart) BG.onlineStart(names.length);
      ABR.showGame();
      ABR.render();
      _pushState();
    } catch (e) { alert('开始失败: ' + e.message); }
  };

  /* ---------------- 推送 / 接收 ---------------- */
  /* 对局中有人退出房间：本局无法继续，房主只能解散（成员等待解散）。 */
  function _missedNames(prevSeats, seats) {
    const present = new Set((seats || []).map(s => s.seatIndex));
    return (prevSeats || []).filter(s => !present.has(s.seatIndex)).map(s => s.name || '一名玩家');
  }

  function _handleDeparture(name) {
    if (_departureHandled) return;
    _departureHandled = true;
    if (_isHost) _showDepartureDialog(name);
    else alert(name + ' 退出了房间，等待房主解散房间...');
  }

  function _checkDeparture(prevSeats, row) {
    if (!_gameStarted || _departureHandled || !AG.S || AG.S.finish) return;
    if (row.status !== 'playing') return;
    const gone = _missedNames(prevSeats, row.seats);
    if (gone.length) _handleDeparture(gone[0]);
  }

  function _showDepartureDialog(name) {
    window.__modalLocked = true;
    ABR.openModal(
      '<h2>⚠️ 玩家离开</h2>'
      + '<p style="text-align:center;color:var(--dim);margin:12px 0"><b style="color:#e06c5a">' + esc(name) + '</b> 退出了房间</p>'
      + '<p style="text-align:center;color:var(--dim);font-size:.85rem;margin-bottom:16px">本局无法继续，只能解散房间</p>'
      + '<button class="act-btn danger wide" onclick="onlineDissolveAfterDeparture()">解散房间</button>'
    );
  }

  window.onlineDissolveAfterDeparture = function () {
    window.__modalLocked = false;
    ABR.closeModal();
    window.onlineBackToLanding();
  };

  function _pushState() {
    if (!_roomId || _applyingRemote || !AG.S) return;
    const wire = JSON.parse(JSON.stringify(AG.S));
    _pushSeq++;
    wire._pushId = _mySeat + '-' + _pushSeq;
    wire._src = _mySeat;
    _myPushIds.add(wire._pushId);
    const status = wire.finish ? 'finished' : 'playing';
    /* 数据采集：本局分出胜负时结算联机时长（只有开局的房主设备有本地轮次记录，
       其余端调用是无操作） */
    if (wire.finish && window.BG && BG.onlineEnd) BG.onlineEnd('done');
    netUpdateGameState(_roomId, wire, status);
  }
  window.__onLocalState = function () { _pushState(); };

  function subscribe() {
    if (_unsub) { _unsub(); _unsub = null; }
    _unsub = netSubscribeRoom(_roomId, (row) => {
      const prevSeats = _knownSeats;
      if (Array.isArray(row.seats)) _knownSeats = row.seats;
      _checkDeparture(prevSeats, row);
      handleRow(row);
    });
  }

  function handleRow(row) {
    if (row.status === 'waiting') { renderWaiting(row.seats); return; }
    if (row.status === 'finished') {
      if (row.state && row.state.finish) { applyRow(row); return; }
      onDissolved(); return;
    }
    if (row.status === 'playing' && row.state) applyRow(row);
  }

  function applyRow(row) {
    const st = row.state;
    if (st._pushId && _myPushIds.has(st._pushId)) return; /* 自己的回声 */
    /* 数据采集：结算由收到终局状态的设备上报。开局起点只存在房主设备的
       localStorage 中，最后一手常由其他玩家推送，必须在房主收到终局时结算，
       否则只有房主恰好做最后一手时才有 online_end。非房主设备无起点，调用为无操作。 */
    if (st.finish && window.BG && BG.onlineState) BG.onlineState('finished', st);
    _gameStarted = true;
    AG.mySeat = _engineSeat(st._seatMap, _mySeat); AG.isHost = _isHost; AG.S = st;
    window.__onlineActive = true;
    _applyingRemote = true;
    ABR.showGame();
    ABR.render();
    _applyingRemote = false;
    if (st.finish && window.SFX) SFX.win();
  }

  function onDissolved() {
    if (!_gameStarted) { renderWaiting(_knownSeats); return; }
    cleanup();
    AG.S = null;
    ABR.showLanding();
    alert('房主已离开，房间已解散');
  }

  /* ---------------- 退出 ---------------- */
  function cleanup() {
    if (_unsub) { _unsub(); _unsub = null; }
    _roomId = null; _mySeat = null; _myName = null; _isHost = false;
    _gameStarted = false; _knownSeats = []; _pushSeq = 0; _myPushIds.clear();
    _departureHandled = false;
    window.__onlineActive = false;
    window.__modalLocked = false;
    clearSession();
  }

  window.onlineBackToLanding = function () {
    const roomId = _roomId, seatIndex = _mySeat, wasHost = _isHost, started = _gameStarted;
    cleanup();
    if (roomId && seatIndex !== null) {
      if (wasHost) netUpdateGameState(roomId, null, 'finished');
      else if (started) netLeaveRoom(roomId, seatIndex);
      else netLeaveRoom(roomId, seatIndex);
    }
    $('online').style.display = 'none';
    ABR.showLanding();
  };

  window.exitOnlineRoom = function () {
    ABR.openModal(
      '<h2>退出房间</h2>'
      + '<p style="text-align:center;color:var(--dim);margin:10px 0 16px">确定退出当前联机房间？<br>游戏进度将丢失</p>'
      + '<div class="act-row"><button class="act-btn stop" onclick="ABR.closeModal()">取消</button>'
      + '<button class="act-btn primary" onclick="confirmExitRoom()">确认退出</button></div>'
    );
  };
  window.confirmExitRoom = function () {
    ABR.closeModal();
    window.onlineBackToLanding();
  };

  /* 重连补查：离线期间有人退出（座位已删，但 state 里仍含该座位） */
  function _checkReconnectDeparture(room) {
    if (_departureHandled || !room.state || room.state.finish) return;
    const names = room.state.names || [];
    const map = room.state._seatMap;
    const full = map
      ? Object.keys(map).map(function (k) { return { seatIndex: Number(k), name: names[map[k]] }; })
      : names.map(function (n, i) { return { seatIndex: i, name: n }; });
    const gone = _missedNames(full, room.seats);
    if (gone.length) _handleDeparture(gone[0]);
  }

  /* ---------------- 启动 / 重连 ---------------- */
  async function tryReconnect(sess) {
    _roomId = sess.roomId; _mySeat = sess.seatIndex; _isHost = !!sess.isHost; _myName = sess.playerName;
    try {
      const room = await netGetRoom(_roomId);
      _knownSeats = room.seats || [];
      if (!_knownSeats.some(s => s.seatIndex === _mySeat)) throw new Error('seat gone');
      if (room.status === 'finished' && !(room.state && room.state.finish)) throw new Error('room ended');
      subscribe();
      if (room.status === 'playing' && room.state) { applyRow(room); _checkReconnectDeparture(room); }
      else if (room.status === 'finished' && room.state && room.state.finish) { applyRow(room); }
      else { renderWaiting(_knownSeats); }
    } catch (e) {
      clearSession();
      if (_pendingRoom) window.showOnlineLobby();
      else ABR.showLanding();
    }
  }

  function readRoomFromUrl() {
    try {
      return String(new URLSearchParams(location.search).get('room') || '')
        .replace(/\D/g, '').slice(0, 4);
    } catch (e) {
      return '';
    }
  }

  function boot() {
    const overlay = $('init-loading-overlay');
    if (overlay) overlay.style.display = 'none';
    _pendingRoom = readRoomFromUrl();
    const sess = readSession();
    const hasSess = sess && sess.roomId && sess.seatIndex !== null && sess.seatIndex !== undefined;
    if (hasSess && (!_pendingRoom || String(sess.roomId) === _pendingRoom)) {
      tryReconnect(sess);
    } else if (_pendingRoom) {
      window.showOnlineLobby();
    } else {
      ABR.showLanding();
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* 允许在首页点击时解锁音频上下文 */
  window.addEventListener('pointerdown', function once() {
    if (window.SFX) SFX.unlock();
    window.removeEventListener('pointerdown', once);
  });
})();
