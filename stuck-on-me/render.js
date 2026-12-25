/* =========================================================
   贴我头上 · render.js
   界面控制器（window.SOR）：首页 / 等候室 / 对局 / 局间 / 终局 / 规则 / 揭晓动画
   依赖：window.SOM（规则）、window.SON（联机）、window.SOM_WORDS（词库），缺失时降级
   ========================================================= */
(function () {
  'use strict';

  var SWR = window.SOR = window.SOR || {};

  var LS_NAME = 'stuckonme-name';
  var LS_RACK = 'stuckonme-rack';
  var LS_TIMER = 'stuckonme-timer';
  var LS_TIMER_HN = 'stuckonme-timer-hn';
  var SS_REVEAL = 'stuckonme-reveal';
  var LOW_MS = 10000;      // 剩余 ≤10s 变红脉冲（任务要求 10s；SPEC 写 5s，函数名/类名一致）
  var HOST_LATE_MS = 6000; // 超时 6s 仍未推进 → 提示房主离线
  var RING_C = 106.8;      // 2πr, r=17
  var QUESTION_MAX = 40;
  var MAX_SEATS = 8;
  var MIN_SEATS = 2;

  var REASON_LABEL = { clear: '全员完成', lastChancePass: '最后机会放弃' };

  var S = null;
  var _view = null;
  var _roomCodeCache = '';
  var _mySeatCache = 0;
  var _net = true;
  var _lastNetToast = 0;
  var _lastSyncToast = 0;
  var _initDone = false;

  // 倒计时校准
  var _timerOffset = 0;
  var _lastHostNow = 0;
  var _clockReady = false;
  var _outbox = (window.SOM_OUTBOX && typeof SOM_OUTBOX.create === 'function') ? SOM_OUTBOX.create({}) : null;
  var _activeOutboxRoom = '';
  var _lastFastPull = 0;

  // 本地界面状态
  var _layer = { current: null, panel: null, prevFocus: null, kind: '' };
  var _confirmCb = null;
  var _leaving = false;
  var _urlRoom = '';
  var _bootJoinUsed = false;
  var _waitSig = '';
  var _waitStructSig = '';
  var _guessMode = false;
  var _draftQuestion = '';
  var _histOpen = null;
  var _revealTimer = 0;
  var _revealSeq = 0;
  var _revealKeyNow = '';
  var _seenReveals = {};

  var appEl = null;
  var toastLayer = null;
  var sheetLayer = null;
  var sheetPanel = null;
  var modalLayer = null;
  var modalPanel = null;
  var revealLayer = null;
  var offlineBanner = null;

  /* ---------------- 基础工具 ---------------- */

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }
  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function readLS(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }
  function writeLS(key, val) {
    try { window.localStorage.setItem(key, val); } catch (e) { /* ignore */ }
  }
  function delLS(key) {
    try { window.localStorage.removeItem(key); } catch (e) { /* ignore */ }
  }
  function safeJson(raw, fb) {
    try {
      var v = JSON.parse(raw);
      return v == null ? fb : v;
    } catch (e) { return fb; }
  }
  function ico(name, cls) {
    return '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#ico-' + name + '"/></svg>';
  }
  function use(id, vb, cls) {
    return '<svg class="' + (cls || '') + '" viewBox="' + vb + '" aria-hidden="true" focusable="false"><use href="#' + id + '"/></svg>';
  }
  function seatColor(i) {
    var colors = (window.SOM && SOM.SEAT_COLORS) || ['#D9534F', '#3E7C59', '#4E8FA8', '#E9B949', '#9B6BB0', '#D98A4E', '#5B8C7A', '#8A6E52'];
    return colors[i] || colors[0];
  }
  function charArr(s) { return Array.from(String(s == null ? '' : s)); }
  function charLen(s) { return charArr(s).length; }
  function firstChar(name) {
    var a = charArr(String(name == null ? '' : name).trim());
    return a.length ? a[0] : '玩';
  }
  function deskLen(word) {
    var n = charLen(word);
    return n === 4 ? '4' : (n >= 5 ? '5' : '');
  }
  function rackLen(word) {
    var n = charLen(word);
    if (n <= 3) return '3';
    if (n === 4) return '4';
    return n === 5 ? '5' : '6';
  }
  function prefersReduced() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }
  function markReady() {
    try { document.body.classList.add('is-ready'); } catch (e) { /* ignore */ }
  }

  /* ---------------- 昵称存储 ---------------- */

  function getName() {
    var n = readLS(LS_NAME);
    return n ? String(n) : '';
  }
  function saveName(name) {
    writeLS(LS_NAME, String(name == null ? '' : name).trim());
  }

  /* ---------------- 联机读取（SON 可缺失） ---------------- */

  function hasSON() { return !!(window.SON && typeof window.SON.getRoomView === 'function'); }
  function netIsHost() {
    try { return !!(window.SON && SON.isHost && SON.isHost()); } catch (e) { return false; }
  }
  function mySeat() {
    try {
      if (window.SON && SON.getSeat) {
        var v = SON.getSeat();
        if (typeof v === 'number' && v >= 0) return v;
      }
    } catch (e) { /* ignore */ }
    return _mySeatCache;
  }
  function roomCode() {
    try {
      if (window.SON && SON.getRoomView) {
        var v = SON.getRoomView();
        if (v && v.code) return String(v.code);
      }
    } catch (e) { /* ignore */ }
    if (_view && _view.code) return String(_view.code);
    return _roomCodeCache || '';
  }
  function outboxRoom() {
    var code = roomCode() || _activeOutboxRoom;
    if (code) _activeOutboxRoom = code;
    return code;
  }
  function cloneState(v) {
    if (!v || typeof v !== 'object') return v;
    try { return JSON.parse(JSON.stringify(v)); } catch (e) { return null; }
  }
  function logicalNow() { return Date.now() + _timerOffset; }
  function clockReadyForAction() { return netIsHost() || _clockReady; }
  function txOfState(st) {
    if (window.SOM && typeof SOM.txOf === 'function') {
      try { return SOM.txOf(st); } catch (e) { /* ignore */ }
    }
    return null;
  }
  function v2LocalEnabled() {
    return !!(window.SOM && typeof SOM.localAction === 'function' && typeof SOM.isV2 === 'function'
      && SOM.isV2(S) && _outbox);
  }
  function pendingOutbox() {
    if (!_outbox) return [];
    var code = outboxRoom();
    if (!code) return [];
    return _outbox.pending(code);
  }
  function hasPendingTransition() {
    var arr = pendingOutbox();
    for (var i = 0; i < arr.length; i++) {
      var k = arr[i].kind;
      if (k === 'ask' || k === 'pass' || k === 'guess') return true;
    }
    return false;
  }
  function pendingChipHTML() {
    var on = pendingOutbox().length > 0;
    return '<span class="chip chip-soft sync-pending" id="syncPending"' + (on ? '' : ' hidden') + ' role="status" aria-live="polite">同步中…</span>';
  }
  function updatePendingUI() {
    var el = document.getElementById('syncPending');
    if (el) el.hidden = pendingOutbox().length === 0;
  }
  function toastOutboxResolved(res) {
    if (!res) return;
    if (res.status === 'rejected') {
      if ((res.kind === 'answer' || res.kind === 'ready') &&
        res.result && res.result.reason === 'superseded') return;
      if (res.result && res.result.winnerKind === 'timeout') toast('已超时，本回合已跳过', 'warn');
      else toast('状态已被其他操作更新，本次操作未生效', 'warn');
    } else if (res.status === 'expired') {
      if (res.kind === 'answer') toast('回答提交超时，请重新选择', 'warn');
      else if (res.kind === 'ready') toast('准备状态提交超时，请再点一次', 'warn');
      else toast('操作超时未生效，请重试', 'warn');
    }
  }
  function resolveOutboxAgainst(state, committed, allowRollback, prevState) {
    if (!_outbox) return { pending: [], resolved: [], rollback: null };
    var code = outboxRoom();
    if (!code) return { pending: [], resolved: [], rollback: null };
    var out = null;
    try { out = _outbox.sync(code, state, { committed: !!committed }); } catch (e) { out = { pending: [], resolved: [] }; }
    var rb = null;
    var resolved = (out && out.resolved) || [];
    for (var i = 0; i < resolved.length; i++) {
      var r = resolved[i];
      if (allowRollback && prevState && r.status === 'expired' && r.mode !== 'record' &&
        (r.kind === 'ask' || r.kind === 'pass' || r.kind === 'guess') && r.prev) {
        rb = r.prev;
      }
      toastOutboxResolved(r);
    }
    return { pending: (out && out.pending) || [], resolved: resolved, rollback: rb ? cloneState(rb) : null };
  }
  function intentRecordPresent(it) {
    if (!S || !it) return false;
    if (it.kind === 'answer') return !!(S.answers && S.answers[it.seat] && S.answers[it.seat].id === it.id);
    if (it.kind === 'ready') return !!(S.ready && S.ready[it.seat] && S.ready[it.seat].id === it.id);
    var map = it.kind === 'ask' ? S.asks : S.acts;
    return !!(map && map[it.seat] && map[it.seat].id === it.id);
  }
  function writeLegacyRecord(seat, kind, payload, id, t) {
    if (!window.SOM) return { ok: false, error: 'NO_MODULE' };
    if (kind !== 'ask' && kind !== 'pass' && kind !== 'guess') return { ok: false, error: 'BAD_KIND' };
    var map = kind === 'ask' ? S.asks : S.acts;
    var prevC = map && map[seat] ? (Number(map[seat].c) || 0) : 0;
    var r;
    if (kind === 'ask') r = SOM.ask(S, seat, payload, t);
    else if (kind === 'pass') r = SOM.passTurn(S, seat, t);
    else r = SOM.guess(S, seat, payload, t);
    if (!r || !r.ok) return r || { ok: false, error: 'FAILED' };
    map = kind === 'ask' ? S.asks : S.acts;
    if (map && map[seat]) {
      map[seat].c = prevC + 1;
      map[seat].id = id;
    }
    return { ok: true, recordC: prevC + 1 };
  }
  function enqueueIntent(item) {
    if (!_outbox) return null;
    var code = outboxRoom();
    if (!code) return null;
    if (item && !item.createdAt) item.createdAt = Date.now();
    return _outbox.enqueue(code, item);
  }
  function dropPendingSeatRecords(seat, kind) {
    if (!_outbox) return;
    var code = outboxRoom();
    if (!code) return;
    var arr = _outbox.pending(code);
    for (var i = 0; i < arr.length; i++) {
      var it = arr[i];
      if (it && it.seat === seat && it.kind === kind) {
        try { _outbox.discard(code, it.id); } catch (e) { /* ignore */ }
      }
    }
  }
  function replayPendingOutbox() {
    if (!_outbox || !S || !hasSON()) return false;
    var code = outboxRoom();
    if (!code) return false;
    var items = _outbox.pending(code);
    if (!items.length) return false;
    var pushed = false;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!it || it.status !== 'pending') continue;
      if (!_outbox.isAtBase(it, S)) continue;
      if (intentRecordPresent(it)) continue;
      var t = logicalNow();
      if (it.kind === 'ask' || it.kind === 'pass' || it.kind === 'guess') {
        if (!v2LocalEnabled() || !clockReadyForAction()) continue;
        var rem = rawRemain();
        if (rem != null && rem <= 0) {
          _outbox.discard(code, it.id);
          toast('操作已超时，请重试', 'warn');
          continue;
        }
        if (rem != null && rem <= 400) {
          var lr = writeLegacyRecord(it.seat, it.kind, it.payload, it.id, t);
          if (!lr || !lr.ok) {
            _outbox.discard(code, it.id);
            toast('操作未能恢复，请重试', 'warn');
            continue;
          }
          _outbox.update(code, it.id, { mode: 'record', recordC: lr.recordC, atLogical: t });
          pushed = true;
          continue;
        }
        var prev = cloneState(S);
        var r = SOM.localAction(S, it.seat, it.kind, it.payload, t, it.id);
        if (!r || !r.ok) {
          _outbox.discard(code, it.id);
          toast(r && r.error === 'EXPIRED' ? '操作已超时，请重试' : '操作未能提交，请重试', 'warn');
          continue;
        }
        _outbox.update(code, it.id, { mode: 'tx', prev: prev, atLogical: t });
        pushed = true;
      } else if (it.kind === 'answer' || it.kind === 'ready') {
        var r2 = SOM.localAction(S, it.seat, it.kind, it.payload, t, it.id);
        if (!r2 || !r2.ok) {
          _outbox.discard(code, it.id);
          toast('提交未能恢复，请重新操作', 'warn');
          continue;
        }
        _outbox.update(code, it.id, { mode: 'tx', recordC: r2.recordC, atLogical: t });
        pushed = true;
      }
    }
    return pushed;
  }
  function outboxTick() {
    if (!_outbox || !S) return;
    var code = outboxRoom();
    if (!code) return;
    var before = _outbox.pending(code);
    if (!before.length) {
      updatePendingUI();
      return;
    }
    var out = resolveOutboxAgainst(S, false, true, S);
    if (out.rollback) {
      S = out.rollback;
      _guessMode = false;
      if (S.phase !== 'playing') _draftQuestion = '';
      try { renderGame(); } catch (e) { /* ignore */ }
    }
    var pushed = replayPendingOutbox();
    var pend2 = _outbox.pending(code);
    if (!pend2.length) {
      updatePendingUI();
      if (pushed) SWR.pushState();
      return;
    }
    var now = Date.now();
    var needPush = pushed;
    if (!needPush && _net && !_pushBusy) {
      var last = 0;
      var attempts = 0;
      for (var i = 0; i < pend2.length; i++) {
        var it = pend2[i];
        var la = Number(it.lastAttemptAt) || 0;
        if (la > last) last = la;
        var at = Number(it.attempts) || 0;
        if (at > attempts) attempts = at;
      }
      var wait = Math.min(2500, 700 * Math.pow(1.8, Math.min(attempts, 4)));
      if (now - last >= wait) needPush = true;
    }
    if (needPush && _net) {
      for (var j = 0; j < pend2.length; j++) {
        try { _outbox.markAttempt(code, pend2[j].id); } catch (e) { /* ignore */ }
      }
      SWR.pushState();
    }
    if (_net && !netIsHost() && hasSON() && typeof SON.pull === 'function' && now - _lastFastPull >= 850) {
      _lastFastPull = now;
      try { SON.pull(); } catch (e) { /* ignore */ }
    }
    updatePendingUI();
  }
  function maybeFastPoll() {
    if (!S || !hasSON() || !_net || typeof SON.pull !== 'function') return;
    if (netIsHost()) return;
    var rem = rawRemain();
    var near = rem != null && rem <= 2500 && rem >= -3500;
    var pending = pendingOutbox().length > 0;
    if (!near && !pending) return;
    var now = Date.now();
    if (now - _lastFastPull < 850) return;
    _lastFastPull = now;
    try { SON.pull(); } catch (e) { /* ignore */ }
  }
  function inviteURL(code) {
    var c = String(code || '');
    try {
      var u = new URL(window.location.href);
      return u.origin + u.pathname + '?room=' + encodeURIComponent(c);
    } catch (e) {
      return window.location.origin + window.location.pathname + '?room=' + c;
    }
  }
  function netErrorText(err, fallback) {
    var m = '';
    try { m = String((err && (err.message || err.error)) || err || ''); } catch (e) { /* ignore */ }
    if (/请输入4位房间号/.test(m)) return '请输入 4 位数字房间号';
    if (/昵称/.test(m)) return '昵称要有 1~12 个字哦';
    if (/房间已满/.test(m)) return '房间已满，换一个房间吧';
    if (/游戏已开始|已开始/.test(m)) return '游戏已经开始了，等下一场吧';
    if (/已结束/.test(m)) return '这场已经结束了，回首页重新开一局吧';
    if (/房间不存在|已解散|no rows/i.test(m)) return '房间不存在或已解散，检查房间号再试';
    if (/Failed to fetch|NetworkError|network|timeout|fetch/i.test(m)) return '网络不太稳，请稍后再试';
    return fallback || '出错了，请稍后再试';
  }

  /* ---------------- 规则 / 词库读取 ---------------- */

  function validateName(raw) {
    if (!window.SOM || typeof SOM.validateName !== 'function') return { ok: false, error: 'EMPTY' };
    return SOM.validateName(raw);
  }
  function normalizeSettings(patch) {
    if (window.SOM && typeof SOM.normalizeSettings === 'function') return SOM.normalizeSettings(patch);
    var p = patch && typeof patch === 'object' ? patch : {};
    return {
      packId: p.packId || 'mixed',
      rounds: p.rounds || 5,
      turnTime: p.turnTime || 60,
      lifeMode: !!p.lifeMode,
      lifeCount: p.lifeCount || 3,
      askMode: p.askMode === 'text' ? 'text' : 'voice'
    };
  }
  function defaultSettings() {
    if (window.SOM && SOM.DEFAULT_SETTINGS) return SOM.DEFAULT_SETTINGS;
    return { packId: 'mixed', rounds: 5, turnTime: 60, lifeMode: false, lifeCount: 3, askMode: 'voice' };
  }
  function isVoiceMode(st) {
    var s = st || (S && S.settings) || null;
    if (s) return s.askMode !== 'text';
    if (window.SOM && typeof SOM.isVoiceMode === 'function') {
      try { return !!SOM.isVoiceMode(S); } catch (e) { /* ignore */ }
    }
    return false;
  }
  function packList() {
    var W = window.SOM_WORDS;
    return (W && Array.isArray(W.packs)) ? W.packs : [];
  }
  function packById(id) {
    var list = packList();
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === id) return list[i];
    }
    return null;
  }
  function packWordCount(pack) {
    if (!pack) return 0;
    try {
      if (window.SOM && typeof SOM.poolWords === 'function') {
        var arr = SOM.poolWords(pack.id);
        if (arr && arr.length) return arr.length;
      }
    } catch (e) { /* ignore */ }
    return (pack.words && pack.words.length) || 0;
  }
  function chipsFor(packId) {
    try {
      if (window.SOM_WORDS && typeof SOM_WORDS.chips === 'function') {
        var arr = SOM_WORDS.chips(packId);
        if (Array.isArray(arr)) return arr;
      }
    } catch (e) { /* ignore */ }
    return [];
  }
  function roundOptions() {
    return (window.SOM && Array.isArray(SOM.ROUND_OPTIONS)) ? SOM.ROUND_OPTIONS : [3, 5, 8];
  }
  function turnOptions() {
    return (window.SOM && Array.isArray(SOM.TURN_OPTIONS)) ? SOM.TURN_OPTIONS : [45, 60, 90];
  }
  function answerValues() {
    return (window.SOM && Array.isArray(SOM.ANSWER_VALUES)) ? SOM.ANSWER_VALUES : ['yes', 'no', 'sorta', 'idk'];
  }
  function answerLabel(v) {
    var m = (window.SOM && SOM.ANSWER_LABELS) || { yes: '是', no: '不是', sorta: '算吧', idk: '不知道' };
    return m[v] || '';
  }

  /* ---------------- 共享状态读取辅助 ---------------- */

  function seatCount() {
    return (S && S.seatNames && S.seatNames.length) || 0;
  }
  function playerName(i) {
    var n = S && S.seatNames ? S.seatNames[i] : '';
    return n || ('玩家' + (Number(i) + 1));
  }
  function isDeparted(seat) {
    return !!(S && Array.isArray(S.departed) && S.departed.indexOf(Number(seat)) >= 0);
  }
  function isSolvedSeat(seat) { return !!(S && S.solved && S.solved[seat]); }
  function isOutSeat(seat) { return !!(S && S.out && S.out[seat]); }
  function activeSeatList() {
    if (!S) return [];
    if (window.SOM && typeof SOM.activeSeats === 'function') {
      try { return SOM.activeSeats(S) || []; } catch (e) { /* ignore */ }
    }
    var out = [];
    for (var i = 0; i < seatCount(); i++) if (!isDeparted(i)) out.push(i);
    return out;
  }
  function readyOn(seat) {
    var r = S && S.ready ? S.ready[seat] : null;
    return !!(r && r.on);
  }
  function isActivePlaying() { return !!(S && S.phase === 'playing'); }

  /* ---------------- 吐司 ---------------- */

  function toast(msg, type) { SWR.toast(msg, type); }

  SWR.toast = function (msg, type) {
    if (!toastLayer) return;
    var el = document.createElement('div');
    el.className = 'toast' + (type === 'ok' ? ' toast-ok' : type === 'warn' ? ' toast-warn' : type === 'err' ? ' toast-err' : '');
    el.textContent = String(msg == null ? '' : msg);
    while (toastLayer.children.length >= 3) toastLayer.removeChild(toastLayer.firstChild);
    toastLayer.appendChild(el);
    window.setTimeout(function () {
      el.classList.add('out');
      window.setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 260);
    }, 2400);
  };

  /* ---------------- 弹层 / 弹窗 ---------------- */

  function openLayer(kind, html, onMount) {
    var layer = kind === 'modal' ? modalLayer : sheetLayer;
    var panel = kind === 'modal' ? modalPanel : sheetPanel;
    if (!layer || !panel) return;
    closeLayer(true);
    _layer.prevFocus = document.activeElement;
    _layer.kind = kind;
    _layer.current = layer;
    _layer.panel = panel;
    panel.innerHTML = html;
    layer.hidden = false;
    void layer.offsetHeight;
    layer.classList.add('is-open');
    window.setTimeout(function () {
      if (_layer.current !== layer) return;
      try { panel.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }, 60);
    if (typeof onMount === 'function') {
      try { onMount(panel); } catch (e) { /* ignore */ }
    }
  }

  function closeLayer(immediate) {
    var layer = _layer.current;
    var panel = _layer.panel;
    if (!layer) return;
    layer.classList.remove('is-open');
    _layer.current = null;
    _layer.panel = null;
    _layer.kind = '';
    _confirmCb = null;
    var prev = _layer.prevFocus;
    _layer.prevFocus = null;
    var finish = function () {
      if (_layer.current === layer) return;
      layer.hidden = true;
      if (panel) panel.innerHTML = '';
    };
    if (immediate) finish();
    else window.setTimeout(finish, 240);
    if (prev && prev.focus) {
      try { prev.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
  }

  SWR.showSheet = function (html, onMount) { openLayer('sheet', html, onMount); };
  SWR.closeSheet = function () { closeLayer(); };

  function showConfirm(title, body, okText, cb) {
    _confirmCb = cb;
    openLayer('sheet',
      '<div class="sheet-head"><div><h2 class="sheet-title" id="sheetTitle">' + esc(title) + '</h2></div>' +
        '<button class="sheet-close" type="button" data-act="sheet-close" aria-label="关闭">' + ico('close') + '</button></div>' +
      '<div class="sheet-body"><p class="sheet-copy" style="margin-bottom:4px">' + body + '</p></div>' +
      '<div class="sheet-actions">' +
        '<button class="btn btn-primary btn-lg" type="button" data-act="confirm-ok">' + esc(okText || '确定') + '</button>' +
        '<button class="btn btn-ghost btn-lg" type="button" data-act="confirm-cancel">再想想</button>' +
      '</div>');
  }

  /* ---------------- 复制 / 分享 ---------------- */

  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '0';
    ta.style.width = '2em';
    ta.style.height = '2em';
    ta.style.padding = '0';
    ta.style.border = '0';
    ta.style.outline = 'none';
    ta.style.boxShadow = 'none';
    ta.style.background = 'transparent';
    ta.style.opacity = '0';
    ta.style.fontSize = '16px';
    document.body.appendChild(ta);
    var ok = false;
    try {
      ta.focus({ preventScroll: true });
      ta.select();
      try { ta.setSelectionRange(0, text.length); } catch (e) { /* iOS */ }
      ok = document.execCommand('copy') === true;
    } catch (e) { ok = false; }
    if (ta.parentNode) ta.parentNode.removeChild(ta);
    return ok;
  }

  function showCopySheet(text) {
    openLayer('sheet',
      '<div class="sheet-head"><div><h2 class="sheet-title" id="sheetTitle">复制邀请链接</h2></div>' +
        '<button class="sheet-close" type="button" data-act="sheet-close" aria-label="关闭">' + ico('close') + '</button></div>' +
      '<div class="sheet-body"><p class="sheet-copy">这台浏览器不允许自动复制，请长按下面的链接手动选择复制。</p>' +
        '<input class="input" id="copyFallbackInput" readonly value="' + esc(text) + '"></div>' +
      '<div class="sheet-actions"><button class="btn btn-ghost btn-lg" type="button" data-act="sheet-close">知道了</button></div>',
      function (panel) {
        var input = panel.querySelector('#copyFallbackInput');
        if (!input) return;
        window.setTimeout(function () {
          if (!input.isConnected) return;
          try {
            input.focus({ preventScroll: true });
            input.select();
            input.setSelectionRange(0, input.value.length);
          } catch (e) { /* ignore */ }
        }, 120);
      });
  }

  function copyText(text) {
    var value = String(text == null ? '' : text);
    var settled = false;
    function finish(ok) {
      if (settled) return;
      settled = true;
      if (ok) toast('已复制，快发给朋友', 'ok');
      else showCopySheet(value);
    }
    var isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIOS && navigator.clipboard && navigator.clipboard.writeText) {
      var p = null;
      try { p = navigator.clipboard.writeText(value); } catch (e) { p = null; }
      if (p && typeof p.then === 'function') {
        p.then(function () { finish(true); }, function () { finish(legacyCopy(value)); });
        window.setTimeout(function () { if (!settled) finish(legacyCopy(value)); }, 600);
        return;
      }
    }
    // 微信 / 安卓 / 桌面：点击手势内同步 execCommand 最可靠
    if (legacyCopy(value)) { finish(true); return; }
    finish(false);
  }

  async function shareInvite() {
    var code = String((_view && _view.code) || roomCode() || '');
    if (!code) return;
    var url = inviteURL(code);
    var text = '来「贴我头上」和我玩额贴词推理！房间号 ' + code;
    if (navigator.share) {
      try {
        await navigator.share({ title: '贴我头上', text: text, url: url });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return; // 用户自己取消
        showCopySheet(url);
        return;
      }
    }
    copyText(url);
  }

  /* ---------------- 规则弹层 ---------------- */

  function rulesHTML() {
    return '<div class="sheet-head"><div><h2 class="sheet-title" id="modalTitle">玩法规则<small>额头贴词派对推理 · 2~8 人</small></h2></div>' +
      '<button class="sheet-close" type="button" data-act="sheet-close" aria-label="关闭">' + ico('close') + '</button></div>' +
      '<div class="rules-body">' +
        '<div class="rule-hero">' + use('logo-felt', '0 0 120 120') +
          '<p>每人额头贴一个词，自己看不到，别人都看得到。支持<b>线上文字</b>和<b>线下语音</b>两种提问模式：轮流问「是 / 不是」问题，在本地翻倒排除，抢先猜中自己的词！</p></div>' +
        '<div class="rule-section"><h3>' + ico('flag') + '一局怎么玩</h3><ul>' +
          '<li>发牌：每人得到一张互不相同的<b>额头词</b>；面前 24 张候选<b>卡牌架</b>，自己的词一定在其中。</li>' +
          '<li>提问模式：房主开局前可选<b>线下语音</b>（默认）或<b>线上文字</b>。线上文字使用打字/快捷问题并由全桌按钮回答；线下语音由玩家口头提问和回答，系统只负责回合、计时、翻牌、猜词与跳过。</li>' +
          '<li>线上文字提问：轮到你时，打字（≤40 字）或点「快捷提问」从悬浮列表选常用问题填入，问一个关于自己额头词的「是 / 不是」问题；也可以不提问，直接点「直接猜答案」猜词。</li>' +
          '<li>线上文字回答：全桌其他玩家各选「是 / 不是 / 算吧 / 不知道」，可改选，提问者实时看到。</li>' +
          '<li>翻牌与行动：把被排除的牌在卡牌架上翻倒（仅本机可见，可随时重新立起）；轮到你时随时可选择「跳过本回合」或猜一张仍立着的牌。</li>' +
          '<li>猜中：得分并停止获得回合（仍可在线上回答或线下语音帮大家回答）；猜错：玩偶爆炸，标准模式直接出局，生命模式破一个气球。</li>' +
          '<li>最后机会：只剩最后一名未猜中的玩家时，TA 还能再获得一次回合；线上文字可再问一次，线下语音可直接口头提问并猜词；跳过或超时则本局直接结束。</li>' +
        '</ul></div>' +
        '<div class="rule-section"><h3>' + ico('question') + '四种回答（线上文字模式）</h3><ul>' +
          '<li><b>是</b>：基本符合，可以放心排除不符合的牌。</li>' +
          '<li><b>不是</b>：明确不符合。</li>' +
          '<li><b>算吧</b>：有点沾边，但不算完全符合，自己判断。</li>' +
          '<li><b>不知道</b>：看不出来或拿不准。</li>' +
          '<li>线下语音模式不使用这组按钮，由玩家直接口头回答。</li>' +
        '</ul></div>' +
        '<div class="rule-section"><h3>' + ico('star') + '计分与奖励</h3><ul>' +
          '<li>猜中 <b>+1</b> 分；本局<b>第一个猜中</b>额外 <b>+1</b>（共 +2 分）；其余猜中者各 +1 分。</li>' +
          '<li>未猜中 / 出局 / 离席本局 0 分；无人猜中则全员 0 分、王冠空缺。</li>' +
          '<li>每局颁发展示型奖项：<b>本局王冠</b>（首个猜中者）、<b>最快猜测</b>；<b>最少提问</b>仅在线上文字模式展示（都不加分）。</li>' +
          '<li>打满设定局数后按总分排名，同分并列占位；冠军称号「<b>推理大师</b>」。</li>' +
        '</ul></div>' +
        '<div class="rule-section"><h3>' + ico('refresh') + '生命模式与再来一局</h3><ul>' +
          '<li>生命模式：每人 3 个气球，猜错只破 1 个，气球没破完可以继续猜；破完 3 次才出局。</li>' +
          '<li>每局结束全员点「准备好了」自动进入下一局；房主也可以直接推进或提前结束整场。</li>' +
          '<li>终局全员点「再来一局」→ 同座位同设置重开新场；不足 2 人不能重开。</li>' +
        '</ul></div>' +
        '<div class="rule-section"><h3>' + ico('users') + '离席</h3><ul>' +
          '<li>刷新页面会自动回到原座位；卡牌架翻牌状态只保存在本机。</li>' +
          '<li>成员离开后其回合自动跳过；房主离开则房间解散；在座不足 2 人时整场结束。</li>' +
          // '<li>词表会随房间状态同步（朋友间信任模式）。界面<b>绝不显示你自己的额头词</b>，也请不要用开发者工具偷看哦。</li>' +
        '</ul></div>' +
      '</div>' +
      '<div class="sheet-actions"><button class="btn btn-primary btn-lg" type="button" data-act="sheet-close">知道了</button></div>';
  }

  SWR.showRules = function () { openLayer('modal', rulesHTML()); };

  /* ---------------- 倒计时校准 ---------------- */

  function rawRemain() {
    if (!S || S.phase !== 'playing' || S.deadline == null) return null;
    var d = Number(S.deadline);
    if (!isFinite(d)) return null;
    return d - logicalNow();
  }
  function remainMs() {
    var r = rawRemain();
    return r == null ? null : Math.max(0, r);
  }
  function totalTurnMs() {
    var st = S && S.settings ? S.settings : defaultSettings();
    return (Number(st.turnTime) || 60) * 1000;
  }
  function recordClock(state, skipCalib) {
    if (!state) return;
    var h = Number(state.hostNow || state._ts || 0);
    // 房主本机就是权威时钟，不校准
    if (netIsHost()) { _lastHostNow = h; _timerOffset = 0; _clockReady = true; return; }
    if (skipCalib) return;
    if (!h) return;
    if (_lastHostNow && h < _lastHostNow) return; // 旧快照不回拨
    if (h === _lastHostNow) { _clockReady = true; return; } // 同一 hostNow 沿用已保存偏移
    _lastHostNow = h;
    var savedOff = readLS(LS_TIMER);
    var savedHn = readLS(LS_TIMER_HN);
    if (savedOff != null && savedHn != null && Number(savedHn) === h && isFinite(Number(savedOff))) {
      _timerOffset = Number(savedOff);
      _clockReady = true;
      return;
    }
    _timerOffset = h - Date.now();
    _clockReady = true;
    writeLS(LS_TIMER, String(_timerOffset));
    writeLS(LS_TIMER_HN, String(h));
  }
  // 切前后台 / pageshow：只重校计时，不整页重绘
  function recalibTimer() {
    if (!S) return;
    if (netIsHost()) { _timerOffset = 0; _clockReady = true; return; }
    var h = Number(S.hostNow || S._ts || 0);
    if (!h) return;
    var savedOff = readLS(LS_TIMER);
    var savedHn = readLS(LS_TIMER_HN);
    if (savedOff != null && savedHn != null && Number(savedHn) === h && isFinite(Number(savedOff))) {
      _timerOffset = Number(savedOff);
      _clockReady = true;
      return;
    }
    _timerOffset = h - Date.now();
    _clockReady = true;
    writeLS(LS_TIMER, String(_timerOffset));
    writeLS(LS_TIMER_HN, String(h));
  }
  function updateTimers() {
    if (!S) return;
    var els = $all('.timer-ring[data-timer]');
    if (!els.length) return;
    var rem = remainMs();
    if (rem == null) return;
    var total = totalTurnMs() || 1;
    var frac = clamp(rem / total, 0, 1);
    var secs = Math.max(0, Math.ceil(rem / 1000));
    var low = rem <= LOW_MS;
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var fill = $('.tr-fill', el);
      var num = $('.timer-num', el);
      if (fill) fill.style.strokeDashoffset = String((RING_C * (1 - frac)).toFixed(2));
      if (num) num.textContent = String(secs);
      el.classList.toggle('is-low', low);
      el.setAttribute('aria-label', '剩余 ' + secs + ' 秒');
    }
  }
  function updateHostLate() {
    var el = document.getElementById('hostLate');
    if (!el) return;
    var r = rawRemain();
    var late = r != null && r < -HOST_LATE_MS && !netIsHost();
    if (el.hidden === !late) el.hidden = !late;
  }
  function tickTimer() {
    if (!S) return;
    updateTimers();
    updateHostLate();
    maybeFastPoll();
  }

  /* ---------------- 揭晓去重（内存 + sessionStorage 兜底） ---------------- */

  function loadSeenReveals() {
    var arr = [];
    try { arr = JSON.parse(window.sessionStorage.getItem(SS_REVEAL) || '[]'); } catch (e) { arr = []; }
    if (!Array.isArray(arr)) arr = [];
    var map = {};
    for (var i = 0; i < arr.length; i++) if (typeof arr[i] === 'string') map[arr[i]] = 1;
    return map;
  }
  function saveSeenReveals() {
    try {
      var arr = Object.keys(_seenReveals);
      if (arr.length > 80) arr = arr.slice(arr.length - 80);
      window.sessionStorage.setItem(SS_REVEAL, JSON.stringify(arr));
    } catch (e) { /* ignore */ }
  }
  function markRevealSeen(key) {
    _seenReveals[key] = 1;
    saveSeenReveals();
  }

  /* ---------------- 卡牌架本地状态（localStorage['stuckonme-rack']） ---------------- */

  function rackStoreAll() {
    var o = safeJson(readLS(LS_RACK) || '{}', {});
    return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
  }
  function rackKeyNow() {
    if (!S) return '';
    return [roomCode() || '-', S.gameNo || 1, S.round || 1, mySeat()].join('-');
  }
  function readFlipped() {
    var key = rackKeyNow();
    if (!key) return [];
    var all = rackStoreAll();
    var e = all[key];
    return (e && Array.isArray(e.flipped)) ? e.flipped.slice() : [];
  }
  function writeFlipped(list) {
    var key = rackKeyNow();
    if (!key) return;
    var all = rackStoreAll();
    all[key] = { flipped: list || [] };
    writeLS(LS_RACK, JSON.stringify(all));
  }
  function pruneRackStore() {
    if (!S) return;
    var key = rackKeyNow();
    var all = rackStoreAll();
    var keys = Object.keys(all);
    var changed = false;
    for (var i = 0; i < keys.length; i++) {
      if (keys[i] !== key) { delete all[keys[i]]; changed = true; }
    }
    if (changed) writeLS(LS_RACK, JSON.stringify(all));
  }
  function rackIsReadonly() {
    if (!S || S.phase !== 'playing') return true;
    var me = mySeat();
    return isDeparted(me) || isSolvedSeat(me) || isOutSeat(me);
  }
  function canGuessNow() {
    if (!S || S.phase !== 'playing' || !S.turn) return false;
    var me = mySeat();
    if (me !== Number(S.turn.seat)) return false;
    if (isDeparted(me) || isSolvedSeat(me) || isOutSeat(me)) return false;
    var act = S.acts && S.acts[me];
    if (act && Number(act.n) === Number(S.turn.n)) return false;
    return true;
  }

  /* ---------------- 首页 ---------------- */

  function landingHTML() {
    return '<div class="screen landing">' +
      '<div class="landing-top">' +
        '<button class="icon-btn" type="button" data-act="open-rules" aria-label="玩法规则">' + ico('help') + '<span>规则</span></button>' +
      '</div>' +
      '<section class="landing-hero">' +
        '<div class="hero-sun" aria-hidden="true"></div>' +
        use('logo-felt', '0 0 120 120', 'hero-badge') +
        '<h1 class="landing-title">贴我头上</h1>' +
        '<div class="landing-en">STUCK ON ME</div>' +
        '<span class="landing-tag">' + ico('users') + '2~8 人 · 聚会猜词推理</span>' +
        '<p class="landing-sub">每人额头贴一个词，自己看不到，别人都看得到。支持<b>线上文字</b>四选一问答，也支持<b>线下语音</b>口头提问；抢先猜中自己的词！</p>' +
        '<div class="landing-cards" aria-hidden="true"><span class="lc">大象</span><span class="lc">？</span><span class="lc">西瓜</span></div>' +
      '</section>' +
      '<div class="landing-actions">' +
        '<button class="btn btn-primary btn-lg" type="button" data-act="open-create">' + ico('users') + '创建房间</button>' +
        '<button class="btn btn-secondary btn-lg" type="button" data-act="open-join">' + ico('arrow') + '加入房间</button>' +
      '</div>' +
      '<div class="landing-steps">' +
        '<div class="step-mini"><b>提问</b><span>线上文字或线下语音问答</span></div>' +
        '<div class="step-mini"><b>翻牌</b><span>本地翻倒排除卡牌</span></div>' +
        '<div class="step-mini"><b>猜中</b><span>抢先猜中自己的词</span></div>' +
      '</div>' +
      '<div class="landing-foot">支持线上文字问答 / 线下语音模式 · 全桌翻牌抢先猜词</div>' +
      '<div class="credit">@imStar100</div>' +
    '</div>';
  }

  SWR.renderLanding = function () {
    S = null;
    _view = null;
    _draftQuestion = '';
    _guessMode = false;
    _histOpen = null;
    _waitSig = '';
    _waitStructSig = '';
    closeLayer(true);
    stopReveal();
    if (appEl) {
      appEl.dataset.screen = 'landing';
      appEl.innerHTML = landingHTML();
    }
    markReady();
    // ?room=1234 直达加入弹层（只自动弹一次）
    if (_urlRoom && !_bootJoinUsed) {
      var r = _urlRoom;
      _urlRoom = '';
      _bootJoinUsed = true;
      try { window.history.replaceState(null, '', window.location.pathname + window.location.hash); } catch (e) { /* ignore */ }
      openJoin(r);
    }
  };

  /* ---------------- 创建 / 加入房间弹层 ---------------- */

  function showErr(el, msg) {
    if (el) el.textContent = msg || '';
  }
  function busy(btn, on, label) {
    if (!btn) return;
    if (on) {
      if (!btn.dataset.html) btn.dataset.html = btn.innerHTML;
      btn.disabled = true;
      btn.classList.add('is-busy');
      if (label) btn.textContent = label;
    } else {
      btn.disabled = false;
      btn.classList.remove('is-busy');
      if (btn.dataset.html) btn.innerHTML = btn.dataset.html;
      else if (label) btn.textContent = label;
    }
  }

  function createSheetHTML(name) {
    return '<div class="sheet-head">' +
        '<div><h2 class="sheet-title" id="sheetTitle">创建房间<small>卡包、局数在等候室设置</small></h2></div>' +
        '<button class="sheet-close" type="button" data-act="sheet-close" aria-label="关闭">' + ico('close') + '</button>' +
      '</div>' +
      '<div class="sheet-body">' +
        '<label class="field"><span class="field-label">你的昵称</span>' +
          '<input class="input" id="createName" type="text" maxlength="12" autocomplete="nickname" placeholder="1~12 个字" value="' + esc(name) + '"></label>' +
        '<p class="form-note">创建后把 4 位房间号发给朋友，2~8 人都能加入；卡包、局数、回合时间和生命模式由房主在等候室设置。</p>' +
        '<p class="form-err" id="createErr" role="alert"></p>' +
      '</div>' +
      '<div class="sheet-actions"><button class="btn btn-primary btn-lg" type="button" data-act="create-submit">' + ico('arrow') + '创建房间</button></div>';
  }

  function openCreate() {
    openLayer('sheet', createSheetHTML(getName()), function (panel) {
      var input = $('#createName', panel);
      if (input && !input.value) {
        window.setTimeout(function () {
          if (input.isConnected) { try { input.focus(); } catch (e) { /* ignore */ } }
        }, 90);
      }
    });
  }

  async function submitCreate(btn) {
    var panel = btn && btn.closest ? btn.closest('.sheet') : null;
    if (!panel) return;
    var nameEl = $('#createName', panel);
    var errEl = $('#createErr', panel);
    var raw = nameEl ? nameEl.value : '';
    var v = validateName(raw);
    if (!v.ok) {
      if (nameEl) { nameEl.classList.add('err'); try { nameEl.focus(); } catch (e) { /* ignore */ } }
      showErr(errEl, v.error === 'TOO_LONG' ? '昵称最多 12 个字哦' : '先给自己起个昵称吧');
      return;
    }
    if (nameEl) nameEl.classList.remove('err');
    saveName(v.name);
    if (!hasSON() || typeof SON.createRoom !== 'function') {
      showErr(errEl, '联机模块还没准备好，刷新页面再试');
      return;
    }
    showErr(errEl, '');
    busy(btn, true, '正在创建房间…');
    try {
      _leaving = false;
      await SON.createRoom({ name: v.name, pending: defaultSettings() });
      closeLayer();
      toast('房间开好了，把房间号发给朋友', 'ok');
      if (appEl && appEl.dataset.screen !== 'waiting') {
        try {
          var vw = SON.getRoomView ? SON.getRoomView() : null;
          if (vw && vw.status === 'waiting') SWR.renderWaiting(vw);
        } catch (e) { /* ignore */ }
      }
    } catch (err) {
      busy(btn, false);
      showErr(errEl, netErrorText(err, '创建失败，请稍后再试'));
    }
  }

  function joinSheetHTML(code) {
    return '<div class="sheet-head">' +
        '<div><h2 class="sheet-title" id="sheetTitle">加入房间<small>输入朋友发来的 4 位房间号</small></h2></div>' +
        '<button class="sheet-close" type="button" data-act="sheet-close" aria-label="关闭">' + ico('close') + '</button>' +
      '</div>' +
      '<div class="sheet-body">' +
        '<label class="field"><span class="field-label">房间号</span>' +
          '<input class="input input-code" id="joinCode" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="one-time-code" placeholder="0000" value="' + esc(code) + '"></label>' +
        '<label class="field"><span class="field-label">你的昵称</span>' +
          '<input class="input" id="joinName" type="text" maxlength="12" autocomplete="nickname" placeholder="1~12 个字" value="' + esc(getName()) + '"></label>' +
        '<p class="form-err" id="joinErr" role="alert"></p>' +
      '</div>' +
      '<div class="sheet-actions"><button class="btn btn-primary btn-lg" type="button" data-act="join-submit">' + ico('arrow') + '加入房间</button></div>';
  }

  function openJoin(prefill) {
    var code = String(prefill || _urlRoom || '').replace(/\D/g, '').slice(0, 4);
    openLayer('sheet', joinSheetHTML(code), function (panel) {
      var input = $('#joinCode', panel);
      if (!input) return;
      if (!code) {
        window.setTimeout(function () {
          if (input.isConnected) { try { input.focus(); } catch (e) { /* ignore */ } }
        }, 90);
      }
    });
  }

  async function submitJoin(btn) {
    var panel = btn && btn.closest ? btn.closest('.sheet') : null;
    if (!panel) return;
    var codeEl = $('#joinCode', panel);
    var nameEl = $('#joinName', panel);
    var errEl = $('#joinErr', panel);
    var code = (codeEl ? codeEl.value : '').replace(/\D/g, '');
    var v = validateName(nameEl ? nameEl.value : '');
    if (code.length !== 4) {
      if (codeEl) { codeEl.classList.add('err'); try { codeEl.focus(); } catch (e) { /* ignore */ } }
      showErr(errEl, '房间号是 4 位数字哦');
      return;
    }
    if (!v.ok) {
      if (nameEl) { nameEl.classList.add('err'); try { nameEl.focus(); } catch (e) { /* ignore */ } }
      showErr(errEl, v.error === 'TOO_LONG' ? '昵称最多 12 个字哦' : '先给自己起个昵称吧');
      return;
    }
    if (codeEl) codeEl.classList.remove('err');
    if (nameEl) nameEl.classList.remove('err');
    saveName(v.name);
    if (!hasSON() || typeof SON.joinRoom !== 'function') {
      showErr(errEl, '联机模块还没准备好，刷新页面再试');
      return;
    }
    showErr(errEl, '');
    busy(btn, true, '正在加入房间…');
    try {
      _leaving = false;
      await SON.joinRoom({ code: code, name: v.name });
      closeLayer();
      toast('进房间啦', 'ok');
    } catch (err) {
      busy(btn, false);
      showErr(errEl, netErrorText(err, '加入失败，检查房间号再试'));
    }
  }

  /* 未被 CSS 定尺寸的容器（.life-note / .badge / .btn-mini 等）里用内联尺寸的图标 */
  function icoI(name, size) {
    var sz = size || 14;
    return '<svg style="width:' + sz + 'px;height:' + sz + 'px;flex:0 0 auto;vertical-align:-2px" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#ico-' + name + '"/></svg>';
  }

  /* ---------------- 网络状态 UI ---------------- */

  function netChipHTML() {
    return '<span class="net-chip' + (_net ? '' : ' off') + '" title="' + (_net ? '已连接' : '正在重连') + '">' +
      '<i class="net-dot"></i><span class="net-text">' + (_net ? '在线' : '重连中') + '</span></span>';
  }
  function refreshNetUI() {
    $all('.net-chip').forEach(function (el) {
      el.classList.toggle('off', !_net);
      var t = $('.net-text', el);
      if (t) t.textContent = _net ? '在线' : '重连中';
      el.setAttribute('title', _net ? '已连接' : '正在重连');
    });
    $all('.room-live').forEach(function (el) {
      el.innerHTML = '<i class="net-dot"></i>' + (_net ? '等人中' : '重连中');
    });
    if (offlineBanner) offlineBanner.hidden = _net;
  }

  /* ---------------- 等候室 ---------------- */

  function hostHintText(count, can) {
    if (can) return '人到齐了！点上面按钮开局（2~8 人最佳）。';
    return '还差 ' + Math.max(0, MIN_SEATS - count) + ' 位伙伴，把房间号发给朋友吧（满 ' + MIN_SEATS + ' 人可开局，最多 ' + MAX_SEATS + ' 人）。';
  }

  function waitingSeatsHTML(v) {
    var map = {};
    (v.seats || []).forEach(function (s) { if (s) map[s.seatIndex] = s; });
    var out = '';
    for (var i = 0; i < MAX_SEATS; i++) {
      var color = seatColor(i);
      var found = map[i];
      if (found) {
        var nm = found.name || ('玩家' + (i + 1));
        out += '<div class="seat' + (i === v.seat ? ' is-me' : '') + '" style="--seat:' + color + '">' +
          '<span class="seat-avatar">' + esc(firstChar(nm)) + '</span>' +
          '<div class="seat-body">' +
            '<div class="seat-name">' + esc(nm) + (i === v.seat ? '<em>我</em>' : '') + '</div>' +
            '<div class="seat-role">' + (i === 0
              ? '<span class="host-star">' + ico('star') + '房主</span>'
              : ico('check') + '已就位') + '</div>' +
          '</div></div>';
      } else {
        out += '<div class="seat empty" style="--seat:' + color + '">' +
          '<span class="seat-avatar">' + (i + 1) + '</span>' +
          '<div class="seat-body"><div class="seat-name">空位</div>' +
            '<div class="seat-role">等朋友加入</div></div>' +
          '</div>';
      }
    }
    return out;
  }

  function askModeLabel(st) {
    return st && st.askMode === 'text' ? '线上文字' : '线下语音';
  }

  function askModeNoteHTML(st) {
    var text = st && st.askMode === 'text'
      ? '线上文字：回合玩家打字或点快捷问题，全桌点按钮回答；系统记录问题和回答。'
      : '线下语音：口头提问和回答，系统不记录问题和答案，只负责计时、翻牌、猜词与跳过。';
    return icoI('question', 15) + '<span>' + esc(text) + '</span>';
  }

  function voiceNoteHTML(st) {
    var text = st && st.askMode === 'text'
      ? '平台无语音，提问用文字/快捷问题，全桌点按钮回答。'
      : '线下语音模式：口头提问和回答，系统只负责计时、翻牌、猜词与跳过。';
    return ico('question') + '<span>' + esc(text) + '</span>';
  }

  function waitingSettingsHTML(v) {
    var st = normalizeSettings(v.pending || {});
    var list = packList();
    if (!v.isHost) {
      var curPack = packById(st.packId);
      var packLabel = curPack
        ? ((curPack.icon ? curPack.icon + ' ' : '') + curPack.name + '（' + packWordCount(curPack) + ' 词）')
        : st.packId;
      return '<section class="card settings-card">' +
        '<div class="section-title">对局设置 <span class="st-count">房主可改</span></div>' +
        '<div class="setting-col"><div class="setting-label">' + ico('star') + '卡包</div><div class="setting-value">' + esc(packLabel) + '</div></div>' +
        '<div class="setting-row"><span class="setting-label">' + ico('question') + '提问模式</span><span class="setting-value">' + esc(askModeLabel(st)) + '</span></div>' +
        '<div class="setting-row"><span class="setting-label">' + ico('flag') + '局数</span><span class="setting-value">' + esc(st.rounds) + ' 局</span></div>' +
        '<div class="setting-row"><span class="setting-label">' + ico('clock') + '回合时间</span><span class="setting-value">' + esc(st.turnTime) + ' 秒</span></div>' +
        '<div class="setting-row"><span class="setting-label">' + ico('refresh') + '生命模式</span><span class="setting-value">' + (st.lifeMode ? '开（' + esc(st.lifeCount) + ' 气球）' : '关（标准）') + '</span></div>' +
        (st.lifeMode ? '<div class="life-note">' + icoI('star', 15) + '<span>每人 ' + esc(st.lifeCount) + ' 个气球：猜错只破 1 个，破完才出局。</span></div>' : '') +
        '<p class="setting-hint">由房主统一设置，开局后自动同步。</p></section>';
    }
    var packOpts = list.map(function (pk) {
      var cnt = packWordCount(pk);
      return '<option value="' + esc(pk.id) + '"' + (pk.id === st.packId ? ' selected' : '') + '>' +
        esc((pk.icon ? pk.icon + ' ' : '') + pk.name + '（' + cnt + ' 词）') + '</option>';
    }).join('');
    var roundBtns = roundOptions().map(function (n) {
      return '<button class="chip-opt" type="button" data-act="set-rounds" data-v="' + n + '" aria-pressed="' + (st.rounds === n ? 'true' : 'false') + '">' + n + ' 局</button>';
    }).join('');
    var turnBtns = turnOptions().map(function (n) {
      return '<button class="chip-opt" type="button" data-act="set-turn" data-v="' + n + '" aria-pressed="' + (st.turnTime === n ? 'true' : 'false') + '">' + n + ' 秒</button>';
    }).join('');
    return '<section class="card settings-card">' +
      '<div class="section-title">对局设置 <span class="st-count">房主</span></div>' +
      '<div class="setting-col"><div class="setting-label">' + ico('star') + '卡包</div>' +
        '<select class="pack-select" id="packSelect" data-act="set-pack" aria-label="选择卡包">' + packOpts + '</select></div>' +
      '<div class="setting-col"><div class="setting-label">' + ico('question') + '提问模式</div><div class="settings-chips">' +
        '<button class="chip-opt" type="button" data-act="set-ask-mode" data-v="text" aria-pressed="' + (st.askMode === 'text' ? 'true' : 'false') + '">线上文字</button>' +
        '<button class="chip-opt" type="button" data-act="set-ask-mode" data-v="voice" aria-pressed="' + (st.askMode !== 'text' ? 'true' : 'false') + '">线下语音</button>' +
      '</div></div>' +
      '<div class="life-note" id="askModeNote">' + askModeNoteHTML(st) + '</div>' +
      '<div class="setting-col"><div class="setting-label">' + ico('flag') + '局数</div><div class="settings-chips">' + roundBtns + '</div></div>' +
      '<div class="setting-col"><div class="setting-label">' + ico('clock') + '回合时间</div><div class="settings-chips">' + turnBtns + '</div></div>' +
      '<div class="setting-row"><span class="setting-label">' + ico('refresh') + '生命模式</span>' +
        '<button class="chip-opt" type="button" id="lifeToggle" data-act="toggle-life" aria-pressed="' + (st.lifeMode ? 'true' : 'false') + '">' +
          (st.lifeMode ? '开（' + esc(st.lifeCount) + ' 气球）' : '关（猜错即爆）') + '</button></div>' +
      '<div class="life-note" id="lifeNote"' + (st.lifeMode ? '' : ' hidden') + '>' + icoI('star', 15) +
        '<span>开启后每人 ' + esc(st.lifeCount) + ' 个气球：猜错只破 1 个，气球没破完可以继续猜；破完 ' + esc(st.lifeCount) + ' 次才出局、只能帮大家回答。</span></div>' +
      '<p class="setting-hint" id="settingHint">' + (st.askMode !== 'text'
        ? '线下语音模式：系统只负责计时、翻牌、猜词与跳过；口头提问和回答不经过系统。'
        : '线上文字模式：回合时间是行动者提问、回答与行动的总时限；倒计时以房主时钟为准，各端自动校准。') + '</p></section>';
  }

  function waitingFooterHTML(v) {
    var count = (v.seats || []).length;
    if (v.isHost) {
      var can = !!v.canStart;
      return '<div class="wait-footer">' +
        '<button class="btn btn-primary btn-lg" type="button" id="startBtn" data-act="start-game"' + (can ? '' : ' disabled') + '>开始游戏！' + (can ? ico('arrow') : '') + '</button>' +
        '<div class="host-hint">' + ico('users') + '<span id="hostHintText">' + esc(hostHintText(count, can)) + '</span></div>' +
        '<button class="btn btn-text" type="button" data-act="leave-room">' + ico('exit') + '离开房间</button>' +
        '</div>';
    }
    return '<div class="wait-footer">' +
      '<div class="host-hint">' + ico('clock') + '<span>等 <b>' + esc(v.hostName || '房主') + '</b> 开始游戏…</span></div>' +
      '<button class="btn btn-text" type="button" data-act="leave-room">' + ico('exit') + '离开房间</button>' +
      '</div>';
  }

  function waitChipsHTML(st) {
    return '<span class="chip chip-soft">' + esc(askModeLabel(st)) + '</span>' +
      '<span class="chip chip-soft">' + esc(st.rounds) + ' 局</span>' +
      '<span class="chip chip-soft">' + esc(st.turnTime) + ' 秒 / 回合</span>' +
      (st.lifeMode ? '<span class="chip chip-last">' + esc(st.lifeCount) + ' 气球</span>' : '');
  }

  function waitingHTML(v) {
    var code = String(v.code || '');
    var url = inviteURL(code);
    var count = (v.seats || []).length;
    var st = normalizeSettings(v.pending || {});
    return '<div class="screen waiting">' +
      '<header class="hud">' +
        '<div class="hud-row">' +
          '<div class="hud-left">' +
            '<svg style="width:26px;height:26px;flex:0 0 auto" viewBox="0 0 120 120" aria-hidden="true"><use href="#logo-felt"/></svg>' +
            '<span class="chip">等候室</span>' +
            '<span class="chip chip-soft" id="waitCountChip">' + count + ' / ' + MAX_SEATS + ' 人</span>' +
          '</div>' +
          '<div class="hud-right">' + pendingChipHTML() + netChipHTML() +
            '<button class="icon-btn" type="button" data-act="open-rules" aria-label="玩法规则">' + ico('help') + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="hud-row"><div class="hud-left" id="waitChips">' +
          waitChipsHTML(st) +
        '</div></div>' +
      '</header>' +
      '<section class="card room-card">' +
        '<div class="room-top"><span class="eyebrow">房间号</span>' +
          '<span class="room-live"><i class="net-dot"></i>' + (_net ? '等人中' : '重连中') + '</span></div>' +
        '<div class="code-row"><span class="room-code" aria-label="房间号 ' + esc(code) + '">' + esc(code) + '</span></div>' +
        '<div class="invite-line">' + ico('link') + '<span class="invite-url">' + esc(url) + '</span></div>' +
        '<div class="room-actions">' +
          '<button class="btn btn-secondary" type="button" data-act="copy-code">' + ico('copy') + '复制邀请</button>' +
          '<button class="btn btn-secondary" type="button" data-act="share-link">' + ico('share') + '分享邀请</button>' +
        '</div>' +
      '</section>' +
      '<section class="card">' +
        '<div class="section-title">牌桌伙伴 <span class="st-count" id="seatCountLabel">' + count + ' / ' + MAX_SEATS + ' 人</span></div>' +
        '<div class="seat-grid" id="seatGrid">' + waitingSeatsHTML(v) + '</div>' +
        '<p class="setting-hint">' + MIN_SEATS + ' 人即可开局，最多 ' + MAX_SEATS + ' 人；昵称可以重复，看座位认人。</p>' +
      '</section>' +
      '<div id="waitingSettings">' + waitingSettingsHTML(v) + '</div>' +
      '<div class="voice-note" id="voiceNote">' + voiceNoteHTML(st) + '</div>' +
      waitingFooterHTML(v) +
      '<p class="net-note">4 位房间号 · 朋友输入即可加入 · 朋友间信任模式</p>' +
    '</div>';
  }

  function waitSignature(v) {
    var seats = (v.seats || []).map(function (s) { return s.seatIndex + ':' + s.name; }).join(',');
    var p = normalizeSettings(v.pending || {});
    return [v.code, v.seat, v.isHost ? 1 : 0, v.canStart ? 1 : 0, v.status, seats,
      p.packId, p.rounds, p.turnTime, p.lifeMode ? 1 : 0, p.lifeCount, p.askMode].join('|');
  }

  function waitStructSignature(v) {
    return [v.code, v.seat, v.isHost ? 1 : 0, v.status].join('|');
  }

  function patchWaitingSeats(view) {
    var count = (view.seats || []).length;
    var grid = document.getElementById('seatGrid');
    if (grid) grid.innerHTML = waitingSeatsHTML(view);
    var label = document.getElementById('seatCountLabel');
    if (label) label.textContent = count + ' / ' + MAX_SEATS + ' 人';
    var chip = document.getElementById('waitCountChip');
    if (chip) chip.textContent = count + ' / ' + MAX_SEATS + ' 人';
  }

  // 设置或座位变化：原地更新对应区域，不重建整页、不跳滚动、不重播入场动画
  function patchWaitingSettings(view) {
    patchWaitingSeats(view);
    var st = normalizeSettings(view.pending || {});
    var chips = document.getElementById('waitChips');
    if (chips) chips.innerHTML = waitChipsHTML(st);
    var box = document.getElementById('waitingSettings');
    if (box) box.innerHTML = waitingSettingsHTML(view);
    var voiceNote = document.getElementById('voiceNote');
    if (voiceNote) voiceNote.innerHTML = voiceNoteHTML(st);
    paintWaiting();
  }

  function paintWaiting() {
    if (!_view || !appEl || appEl.dataset.screen !== 'waiting') return;
    var v = _view;
    var st = normalizeSettings(v.pending || {});
    var ps = document.getElementById('packSelect');
    if (ps && ps.value !== st.packId) ps.value = st.packId;
    $all('[data-act="set-rounds"]', appEl).forEach(function (el) {
      el.setAttribute('aria-pressed', Number(el.dataset.v) === st.rounds ? 'true' : 'false');
    });
    $all('[data-act="set-turn"]', appEl).forEach(function (el) {
      el.setAttribute('aria-pressed', Number(el.dataset.v) === st.turnTime ? 'true' : 'false');
    });
    $all('[data-act="set-ask-mode"]', appEl).forEach(function (el) {
      el.setAttribute('aria-pressed', (el.dataset.v === 'voice') === (st.askMode !== 'text') ? 'true' : 'false');
    });
    var askModeNote = document.getElementById('askModeNote');
    if (askModeNote) askModeNote.innerHTML = askModeNoteHTML(st);
    var voiceNote = document.getElementById('voiceNote');
    if (voiceNote) voiceNote.innerHTML = voiceNoteHTML(st);
    var settingHint = document.getElementById('settingHint');
    if (settingHint) {
      settingHint.textContent = st.askMode !== 'text'
        ? '线下语音模式：系统只负责计时、翻牌、猜词与跳过；口头提问和回答不经过系统。'
        : '线上文字模式：回合时间是行动者提问、回答与行动的总时限；倒计时以房主时钟为准，各端自动校准。';
    }
    var life = document.getElementById('lifeToggle');
    if (life) {
      life.setAttribute('aria-pressed', st.lifeMode ? 'true' : 'false');
      life.textContent = st.lifeMode ? ('开（' + st.lifeCount + ' 气球）') : '关（猜错即爆）';
    }
    var note = document.getElementById('lifeNote');
    if (note) note.hidden = !st.lifeMode;
    var btn = document.getElementById('startBtn');
    if (btn) {
      var can = !!v.canStart;
      btn.disabled = !can;
      btn.innerHTML = '开始游戏！' + (can ? ico('arrow') : '');
    }
    var hint = document.getElementById('hostHintText');
    if (hint) hint.textContent = hostHintText((v.seats || []).length, !!v.canStart);
    refreshNetUI();
  }

  SWR.renderWaiting = function (view) {
    if (!view) return;
    if (S && S.phase) return; // 已有对局状态：忽略迟到的等候室广播
    if (view.status && view.status !== 'waiting' && S) return;
    _view = view;
    S = null;
    _draftQuestion = '';
    _guessMode = false;
    _histOpen = null;
    stopReveal();
    if (typeof view.seat === 'number') _mySeatCache = view.seat;
    if (view.code) _roomCodeCache = String(view.code);
    var sig = waitSignature(view);
    var ssig = waitStructSignature(view);
    if (!appEl) { markReady(); return; }
    if (ssig !== _waitStructSig || appEl.dataset.screen !== 'waiting') {
      var packFocused = !!(document.activeElement && document.activeElement.id === 'packSelect');
      _waitSig = sig;
      _waitStructSig = ssig;
      appEl.dataset.screen = 'waiting';
      appEl.innerHTML = waitingHTML(view);
      try { window.scrollTo(0, 0); } catch (e) { /* ignore */ }
      if (packFocused) {
        var ps = document.getElementById('packSelect');
        if (ps) { try { ps.focus(); } catch (e) { /* ignore */ } }
      }
    } else if (sig !== _waitSig) {
      _waitSig = sig;
      patchWaitingSettings(view);
    } else {
      refreshNetUI();
    }
    markReady();
  };

  function hostSetWaiting(patch) {
    if (!_view || !_view.isHost || !hasSON() || typeof SON.setWaiting !== 'function') return;
    var cur = normalizeSettings(_view.pending || {});
    var next = normalizeSettings(Object.assign({}, cur, patch || {}));
    var changed = false;
    Object.keys(next).forEach(function (k) { if (cur[k] !== next[k]) changed = true; });
    if (!changed) return;
    _view.pending = next;
    paintWaiting();
    _waitSig = waitSignature(_view);
    var snap = Object.assign({}, next);
    function failed() {
      toast('设置没同步上，再点一次', 'warn');
      try {
        var fresh = SON.getRoomView ? SON.getRoomView() : null;
        if (fresh && fresh.status === 'waiting') {
          _view = fresh;
          if (appEl && appEl.dataset.screen === 'waiting') {
            _waitSig = waitSignature(fresh);
            _waitStructSig = waitStructSignature(fresh);
            appEl.innerHTML = waitingHTML(fresh);
          }
        }
      } catch (e) { /* ignore */ }
    }
    try {
      var r = SON.setWaiting(snap);
      if (r && typeof r.then === 'function') {
        r.then(function (ok) { if (ok === false) failed(); }, failed);
      }
    } catch (e) { failed(); }
  }

  async function startGame() {
    if (!_view || !hasSON()) { toast('联机模块还没准备好', 'warn'); return; }
    if (!_view.isHost) { toast('只有房主可以开始游戏', 'warn'); return; }
    var seats = (_view.seats || []).slice().sort(function (a, b) { return a.seatIndex - b.seatIndex; });
    if (seats.length < MIN_SEATS) { toast('至少 ' + MIN_SEATS + ' 人才能开始，再喊一位朋友吧', 'warn'); return; }
    if (!window.SOM || typeof SOM.createState !== 'function') { toast('游戏模块还没加载好，刷新试试', 'warn'); return; }
    var map = {};
    var maxIdx = 0;
    seats.forEach(function (s) { map[s.seatIndex] = s.name; if (s.seatIndex > maxIdx) maxIdx = s.seatIndex; });
    var names = [];
    for (var i = 0; i <= maxIdx; i++) names.push(map[i] || ('玩家' + (i + 1)));
    var settings = normalizeSettings(_view.pending || {});
    var pool = null;
    try { if (typeof SOM.poolWords === 'function') pool = SOM.poolWords(settings.packId); } catch (e) { pool = null; }
    var st = null;
    try {
      st = SOM.createState({ settings: settings, seatNames: names, pool: pool, now: Date.now(), v2: true });
    } catch (e) {
      toast('开局失败，请刷新重试', 'warn');
      return;
    }
    // 中途离席留下的幽灵座位按离席处理，否则会卡住轮转
    var ghosts = [];
    for (var g = 0; g <= maxIdx; g++) if (!(g in map)) ghosts.push(g);
    if (ghosts.length) {
      if (!Array.isArray(st.departed)) st.departed = [];
      for (var k = 0; k < ghosts.length; k++) if (st.departed.indexOf(ghosts[k]) < 0) st.departed.push(ghosts[k]);
      st.departed.sort(function (a, b) { return a - b; });
    }
    _mySeatCache = typeof _view.seat === 'number' ? _view.seat : 0;
    var startCode = (_view && _view.code) ? String(_view.code) : roomCode();
    if (startCode) {
      _roomCodeCache = startCode;
      _activeOutboxRoom = startCode;
    }
    if (_outbox) {
      try { _outbox.clearRoom(outboxRoom()); } catch (e) { /* ignore */ }
    }
    _draftQuestion = '';
    _guessMode = false;
    _histOpen = null;
    var btn = document.getElementById('startBtn');
    if (btn) busy(btn, true, '正在开局…');
    try {
      var ok = await SON.startGame(st);
      if (ok === false) {
        if (btn) busy(btn, false);
        toast('开局失败，请再试一次', 'warn');
        return;
      }
    } catch (err) {
      if (btn) busy(btn, false);
      toast(netErrorText(err, '开局失败，请再试一次'), 'warn');
      return;
    }
    S = st;
    _view = null;
    _waitSig = '';
    _waitStructSig = '';
    recordClock(S);
    pruneRackStore();
    closeLayer(true);
    renderGame();
  }

  function leaveConfirm() {
    var hosting = netIsHost();
    var inPlaying = !!(S && S.phase === 'playing');
    if (hosting) {
      showConfirm('解散房间？', '你是房主，离开后房间会解散' + (inPlaying ? '，本局直接结束' : '') + '，其他玩家会被请回首页。', '解散并离开', doLeave);
    } else {
      showConfirm('离开房间？', inPlaying ? '你会退出本局：当前回合会被跳过，本局不能再猜词。' : '你会退出房间，回首页可以重新创建或加入。', '离开房间', doLeave);
    }
  }

  function doLeave() {
    var inRoom = false;
    try { inRoom = !!(window.SON && typeof SON.getSeat === 'function' && SON.getSeat() !== null); } catch (e) { inRoom = false; }
    _leaving = inRoom;
    var pending = null;
    try { if (inRoom && typeof SON.leave === 'function') pending = SON.leave(); } catch (e) { /* ignore */ }
    SWR.renderLanding();
    if (pending && typeof pending.catch === 'function') pending.catch(function () { /* ignore */ });
  }

  /* ---------------- 对局页：HTML 构建 ---------------- */

  function timerHTML() {
    if (!S || S.phase !== 'playing') return '';
    var rem = remainMs();
    if (rem == null) return '';
    var total = totalTurnMs() || 1;
    var frac = clamp(rem / total, 0, 1);
    var secs = Math.max(0, Math.ceil(rem / 1000));
    var low = rem <= LOW_MS;
    var off = (RING_C * (1 - frac)).toFixed(2);
    return '<div class="timer-ring' + (low ? ' is-low' : '') + '" data-timer="1" role="timer" aria-label="剩余 ' + secs + ' 秒">' +
      '<svg viewBox="0 0 40 40" aria-hidden="true"><circle class="tr-track" cx="20" cy="20" r="17"/><circle class="tr-fill" cx="20" cy="20" r="17" style="stroke-dashoffset:' + off + '"/></svg>' +
      '<span class="timer-num">' + secs + '</span>' +
    '</div>';
  }

  function turnChipHTML() {
    if (!S || !S.turn) return '';
    var a = Number(S.turn.seat);
    if (isDeparted(a)) return '<span class="turn-chip"><span class="tc-name">回合推进中…</span></span>';
    var nm = playerName(a);
    return '<span class="turn-chip" style="--seat:' + seatColor(a) + '">' +
      '<span class="avatar-dot">' + esc(firstChar(nm)) + '</span>' +
      '<span class="tc-name">' + esc(nm) + (a === mySeat() ? '（我）' : '') + '</span>' +
      '<span class="tc-state">' + (isVoiceMode() ? '线下行动中' : (S.turn.step === 'ask' ? '提问中' : '回答中')) + '</span>' +
    '</span>';
  }

  function lastChanceHTML() {
    if (!S || S.phase !== 'playing' || !S.turn || !S.turn.lastChance) return '';
    var a = Number(S.turn.seat);
    var tail = isVoiceMode() ? '还能再行动一次' : '还能再问一次';
    return '<div class="lastchance-banner" role="status">' +
      '<span class="lc-tag">最后机会</span>' +
      '<span>' + esc(playerName(a)) + ' ' + tail + '，跳过或超时将直接结束本局。</span>' +
    '</div>';
  }

  // 牌桌座位上的额头词。隐私红线：自己未猜中且未出局时绝不从 S.cards 取值。
  function deskWordHTML(seat) {
    var me = mySeat();
    if (seat === me) {
      var sv = S && S.solved ? S.solved[me] : null;
      var outed = !!(S && S.out && S.out[me]);
      var own = sv && sv.word ? String(sv.word) : (outed ? String((S.cards && S.cards[me]) || '') : '');
      if (own) {
        var slen = deskLen(own);
        return '<div class="ds-word is-mine is-revealed"' + (slen ? ' data-len="' + slen + '"' : '') +
          (outed && !(sv && sv.word) ? ' aria-label="已爆炸，公布你的额头词"' : '') + '>' + esc(own) + '</div>';
      }
      return '<div class="ds-word is-mine" aria-label="你的额头词（保密）">?</div>';
    }
    var word = String((S && S.cards && S.cards[seat]) || '');
    var len = deskLen(word);
    return '<div class="ds-word"' + (len ? ' data-len="' + len + '"' : '') + '>' + esc(word) + '</div>';
  }

  function deskBadgesHTML(seat) {
    if (!S) return '';
    if (isDeparted(seat)) return '<span class="badge badge-off">离席</span>';
    var out = '';
    var sv = S.solved && S.solved[seat];
    var o = S.out && S.out[seat];
    if (sv) out += '<span class="badge badge-solved">已猜中 ✓</span>';
    else if (o) out += '<span class="badge badge-out">爆炸 💥</span>';
    else out += '<span class="badge badge-solving">求解中</span>';
    var st = S.settings || {};
    if (st.lifeMode && !sv) {
      var lv = Number(S.lives && S.lives[seat]);
      if (!isFinite(lv)) lv = Number(st.lifeCount) || 3;
      out += '<span class="badge badge-life">🎈 ×' + lv + '</span>';
    }
    return out;
  }

  function deskHTML() {
    var n = seatCount();
    var actor = (S && S.turn) ? Number(S.turn.seat) : -1;
    var me = mySeat();
    var out = '';
    for (var i = 0; i < n; i++) {
      var dep = isDeparted(i);
      var cls = 'desk-seat';
      if (i === actor && !dep) cls += ' is-actor';
      if (i === me) cls += ' is-me';
      if (dep) cls += ' is-off';
      else if (isSolvedSeat(i)) cls += ' is-solved';
      else if (isOutSeat(i)) cls += ' is-out';
      var tags = '';
      if (i === me) tags += '<span class="ds-tag tag-me">我</span>';
      if (i === actor && !dep) tags += '<span class="ds-tag tag-actor">行动</span>';
      out += '<div class="' + cls + '" style="--seat:' + seatColor(i) + '">' +
        '<div class="ds-head">' +
          '<span class="ds-avatar">' + esc(firstChar(playerName(i))) + '</span>' +
          '<span class="ds-name">' + esc(playerName(i)) + '</span>' +
          '<span class="ds-tags">' + tags + '</span>' +
        '</div>' +
        deskWordHTML(i) +
        '<div class="ds-foot">' + deskBadgesHTML(i) + '</div>' +
      '</div>';
    }
    return '<div class="desk-grid" aria-label="牌桌">' + out + '</div>';
  }

  function answersListHTML(actor) {
    if (!S || !S.turn) return '';
    var n = Number(S.turn.n);
    var seats = activeSeatList();
    var rows = '';
    for (var i = 0; i < seats.length; i++) {
      var s = seats[i];
      if (s === actor) continue;
      var a = S.answers ? S.answers[s] : null;
      var right;
      if (a && Number(a.n) === n) {
        right = '<span class="ans-pill v-' + esc(a.value) + '">' + esc(answerLabel(a.value)) + '</span>';
      } else {
        right = '<span class="ans-thinking">思考中<span class="think-dots"><i></i><i></i><i></i></span></span>';
      }
      rows += '<div class="ans-row" style="--seat:' + seatColor(s) + '">' +
        '<span class="avatar-dot">' + esc(firstChar(playerName(s))) + '</span>' +
        '<span class="ans-who">' + esc(playerName(s)) + (s === mySeat() ? '（我）' : '') + '</span>' +
        right +
      '</div>';
    }
    if (!rows) return '';
    return '<div class="ans-list" aria-label="全桌回答">' + rows + '</div>';
  }

  function myAnswerNow(actor) {
    if (!S || !S.turn || S.phase !== 'playing') return '';
    var me = mySeat();
    if (me === actor) return '';
    if (isDeparted(me)) return '';
    var a = S.answers ? S.answers[me] : null;
    if (a && Number(a.n) === Number(S.turn.n)) return String(a.value);
    return '';
  }

  function answerButtonsHTML(actor) {
    var cur = myAnswerNow(actor);
    var btns = answerValues().map(function (v) {
      var on = cur === v;
      return '<button class="ans-btn ab-' + esc(v) + (on ? ' is-on' : '') + '" type="button" data-act="answer" data-v="' + esc(v) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(answerLabel(v)) + '</button>';
    }).join('');
    return '<div class="ans-btns">' + btns + '</div>';
  }

  function actorAskHTML(n) {
    var me = mySeat();
    var acted = S.acts && S.acts[me];
    if (acted && Number(acted.n) === n && acted.type === 'pass') {
      return '<section class="card action-card"><div class="hint-strip hint-off">' + ico('clock') +
        '<span>你已跳过本回合，等待下一位…</span></div></section>';
    }
    var asked = S.asks && S.asks[me];
    if (asked && Number(asked.n) === n) {
      return '<section class="card action-card"><div class="hint-strip hint-solved">' + ico('check') +
        '<span>问题已发送，等全桌回答…</span></div></section>';
    }
    var packId = (S.settings && S.settings.packId) || 'mixed';
    var generic = ['我是动物吗？', '我能吃吗？', '我比椅子大吗？', '我能装进兜里吗？', '我是人造的吗？', '我会飞吗？', '我是交通工具吗？'];
    var chips = generic.concat(chipsFor(packId));
    var seen = {};
    var uniq = [];
    for (var i = 0; i < chips.length; i++) {
      var c = String(chips[i] || '').trim();
      if (!c || seen[c]) continue;
      seen[c] = 1; uniq.push(c);
    }
    var chipsHTML = uniq.map(function (c) {
      return '<button class="chip" type="button" role="menuitem" data-act="chip-q" data-v="' + esc(c) + '">' + esc(c) + '</button>';
    }).join('');
    var draftLen = charLen(_draftQuestion);
    var picking = !!_guessMode && canGuessNow();
    return '<section class="card action-card" data-picking="' + (picking ? '1' : '0') + '">' +
      '<div class="section-title">轮到你提问 <span class="st-count">是 / 否问题 · ≤' + QUESTION_MAX + ' 字</span></div>' +
      '<div class="q-box">' +
        '<textarea class="input q-input" id="qInput" rows="3" placeholder="问一个能用 是 / 不是 / 算吧 / 不知道 回答的问题…" aria-label="你的问题">' + esc(_draftQuestion) + '</textarea>' +
        '<span class="char-count' + (draftLen >= QUESTION_MAX - 5 ? ' near' : '') + '" id="qCount">' + draftLen + '/' + QUESTION_MAX + '</span>' +
      '</div>' +
      '<div class="q-quick-row">' +
        '<button class="q-quick-btn" type="button" id="quickBtn" data-act="toggle-quick" aria-expanded="false" aria-controls="quickSheet">' +
          ico('question') + '<span>快捷提问</span><span class="q-quick-caret" aria-hidden="true">▾</span>' +
        '</button>' +
        '<div class="quick-sheet" id="quickSheet" role="menu" aria-label="快捷提问" hidden>' + chipsHTML + '</div>' +
      '</div>' +
      '<div class="action-btns">' +
        '<button class="btn btn-primary btn-lg" type="button" data-act="send-question">' + ico('question') + '发送问题</button>' +
        '<button class="btn btn-secondary btn-lg' + (picking ? ' is-on' : '') + '" type="button" data-act="open-guess">' +
          ico('guess') + (picking ? '取消猜牌' : '直接猜答案') + '</button>' +
        '<button class="btn btn-ghost" type="button" data-act="pass-turn">跳过本回合</button>' +
      '</div>' +
      '<p class="action-tip">提问后全桌（除你之外）各自回答；也可以不提问，直接点「直接猜答案」猜词。' +
        (S.turn && S.turn.lastChance ? '这是最后机会回合，跳过会直接结束本局！' : '') + '</p>' +
    '</section>';
  }

  function actorAnswerHTML(n, actor) {
    var act = S.acts && S.acts[actor];
    if (act && Number(act.n) === n) {
      if (act.type === 'pass') {
        return '<section class="card action-card"><div class="hint-strip hint-off">' + ico('clock') +
          '<span>你已跳过本回合，等待本局推进…</span></div></section>';
      }
      if (act.type === 'guess') {
        return '<section class="card action-card"><div class="hint-strip hint-solved">' + ico('guess') +
          '<span>已猜【' + esc(act.word || '') + '】，等待判定…</span></div></section>';
      }
    }
    var q = String((S.turn && S.turn.question) || '');
    var picking = !!_guessMode && canGuessNow();
    return '<section class="card action-card">' +
      '<div class="question-bubble"><span class="qb-label">你的问题</span><p>' + esc(q) + '</p></div>' +
      answersListHTML(actor) +
      '<div class="action-btns">' +
        '<button class="btn btn-primary btn-lg' + (picking ? ' is-on' : '') + '" type="button" data-act="open-guess">' +
          ico('guess') + (picking ? '取消猜牌' : '我猜是…') + '</button>' +
        '<button class="btn btn-ghost" type="button" data-act="pass-turn">翻好了，跳过本回合</button>' +
      '</div>' +
      '<p class="action-tip">' + (picking
        ? '在下方卡牌架点选你认为是自己额头词的牌，会再确认一次；点「取消猜牌」可退出猜牌。'
        : '对照全桌的回答，把不可能的牌在卡架里翻倒；确定答案就点「我猜是…」，再点卡架上还立着的牌提交猜测。') + '</p>' +
    '</section>';
  }

  function actorVoiceHTML(n) {
    var me = mySeat();
    var act = S.acts && S.acts[me];
    if (act && Number(act.n) === n) {
      if (act.type === 'pass') {
        return '<section class="card action-card"><div class="hint-strip hint-off">' + ico('clock') +
          '<span>你已跳过本回合，等待本局推进…</span></div></section>';
      }
      if (act.type === 'guess') {
        return '<section class="card action-card"><div class="hint-strip hint-solved">' + ico('guess') +
          '<span>已猜【' + esc(act.word || '') + '】，等待判定…</span></div></section>';
      }
    }
    var picking = !!_guessMode && canGuessNow();
    var lc = !!(S.turn && S.turn.lastChance);
    return '<section class="card action-card">' +
      '<div class="section-title">轮到你行动 <span class="st-count">线下语音 · 口头提问与回答</span></div>' +
      '<div class="question-bubble"><span class="qb-label">线下提问</span>' +
        '<p>请口头向全桌提问并听取回答；系统不记录问题和答案，只负责计时、翻牌与猜词。</p></div>' +
      '<div class="action-btns">' +
        '<button class="btn btn-primary btn-lg' + (picking ? ' is-on' : '') + '" type="button" data-act="open-guess">' +
          ico('guess') + (picking ? '取消猜牌' : '我猜是…') + '</button>' +
        '<button class="btn btn-ghost" type="button" data-act="pass-turn">跳过本回合</button>' +
      '</div>' +
      '<p class="action-tip">' + (picking
        ? '在下方卡牌架点选你认为是自己额头词的牌，会再确认一次；点「取消猜牌」可退出猜牌。'
        : '听完全桌的口头回答后，把不可能的牌在卡架里翻倒；确定答案就点「我猜是…」，也可以直接跳过。') +
        (lc ? '这是最后机会回合，跳过或超时会直接结束本局！' : '') + '</p>' +
    '</section>';
  }

  function nonActorVoiceHTML(actor, solved, out) {
    var nm = playerName(actor);
    var lc = !!(S.turn && S.turn.lastChance);
    var hint = '';
    if (solved) hint = '<div class="hint-strip hint-solved">' + ico('check') + '<span>你已猜中，本局继续在语音里帮大家回答。</span></div>';
    else if (out) hint = '<div class="hint-strip hint-out">' + ico('close') + '<span>你已爆炸，本局继续在语音里帮大家回答。</span></div>';
    return '<section class="card action-card">' +
      hint +
      '<div class="wait-state is-ask">' +
        '<span class="wait-emoji">💭</span>' +
        '<span>等待 ' + esc(nm) + ' 线下提问…</span>' +
        '<span class="ws-sub">' + esc(nm) + ' 正在口头提问，请直接口头回答；系统只负责计时，等待 TA 猜词或跳过' +
          (lc ? '（最后机会回合）' : '') + '。</span>' +
      '</div>' +
    '</section>';
  }

  function nonActorAskHTML(actor) {
    var nm = playerName(actor);
    var lc = !!(S.turn && S.turn.lastChance);
    return '<section class="card action-card">' +
      '<div class="wait-state is-ask">' +
        '<span class="wait-emoji">💭</span>' +
        '<span>等待 ' + esc(nm) + ' 提问…</span>' +
        '<span class="ws-sub">' + esc(nm) + ' 正在想一个是 / 否问题' + (lc ? '（最后机会回合）' : '') + '；你可以先翻卡架排除候选词。</span>' +
      '</div>' +
    '</section>';
  }

  function nonActorAnswerHTML(actor, solved, out) {
    var nm = playerName(actor);
    var q = String((S.turn && S.turn.question) || '');
    var cur = myAnswerNow(actor);
    var hint = '';
    if (solved) hint = '<div class="hint-strip hint-solved">' + ico('check') + '<span>你已猜中，本局继续帮大家回答问题。</span></div>';
    else if (out) hint = '<div class="hint-strip hint-out">' + ico('close') + '<span>你已爆炸，本局继续帮大家回答问题。</span></div>';
    var curHTML = cur
      ? '<p class="ans-current">你的回答：<b>' + esc(answerLabel(cur)) + '</b>（可改选）</p>'
      : '<p class="action-tip">看着「' + esc(nm) + '」额头上的词如实回答；点按钮即提交，可改选，行动者行动后本回合关闭。</p>';
    return '<section class="card action-card">' +
      hint +
      '<div class="question-bubble is-big"><span class="qb-label">' + esc(nm) + ' 的问题</span><p>' + esc(q) + '</p></div>' +
      answersListHTML(actor) +
      answerButtonsHTML(actor) +
      curHTML +
      '<p class="action-tip">' + (S.turn && S.turn.lastChance
        ? '最后机会回合：' + esc(nm) + ' 跳过或超时会直接结束本局。'
        : '行动者跳过或猜词后，本回合关闭，不能再改回答。') + '</p>' +
    '</section>';
  }

  function actionCardHTML() {
    if (!S || S.phase !== 'playing') return '';
    var me = mySeat();
    var turn = S.turn;
    if (!turn) {
      return '<section class="card action-card"><div class="wait-state">' +
        '<span class="wait-emoji">⏳</span><span>回合准备中…</span>' +
        '<span class="ws-sub">马上就好，请稍等片刻。</span></div></section>';
    }
    var actor = Number(turn.seat);
    var step = turn.step;
    var n = Number(turn.n);
    var meDep = isDeparted(me);
    var solved = isSolvedSeat(me);
    var out = isOutSeat(me);
    var actorDep = isDeparted(actor);

    if (me === actor && !meDep && !solved && !out) {
      if (isVoiceMode()) return actorVoiceHTML(n);
      return step === 'ask' ? actorAskHTML(n) : actorAnswerHTML(n, actor);
    }
    if (meDep) {
      return '<section class="card action-card">' +
        '<div class="hint-strip hint-off">' + ico('exit') + '<span>你已离开本局，只能旁观啦。</span></div>' +
        '</section>';
    }
    if (actorDep) {
      return '<section class="card action-card"><div class="wait-state">' +
        '<span class="wait-emoji">⏳</span><span>回合即将推进…</span>' +
        '<span class="ws-sub">当前行动者已离席，马上轮到下一位。</span></div></section>';
    }
    if (isVoiceMode()) return nonActorVoiceHTML(actor, solved, out);
    if (step === 'ask') return nonActorAskHTML(actor);
    return nonActorAnswerHTML(actor, solved, out);
  }

  function rackHTML() {
    if (!S) return '';
    var me = mySeat();
    var rack = (S.racks && S.racks[me]) || [];
    var readonly = rackIsReadonly();
    var flipped = readFlipped();
    var fmap = {};
    var i;
    for (i = 0; i < flipped.length; i++) fmap[flipped[i]] = 1;
    var standing = 0;
    for (i = 0; i < rack.length; i++) if (!fmap[rack[i]]) standing++;
    var picking = !!_guessMode && canGuessNow() && !readonly;
    var tiles = '';
    for (i = 0; i < rack.length; i++) {
      var w = String(rack[i]);
      var down = !!fmap[w];
      var cls = 'rack-tile' + (down ? ' is-down' : '') + (standing === 1 && !down ? ' is-last' : '');
      tiles += '<button class="' + cls + '" type="button" data-act="rack-tile" data-w="' + esc(w) + '" data-len="' + rackLen(w) + '"' +
        (readonly ? ' disabled' : '') + ' aria-pressed="' + (down ? 'true' : 'false') + '">' +
        '<span class="rt-word">' + esc(w) + '</span></button>';
    }
    var hintCls = 'rack-hint' + (standing === 1 && !readonly ? ' is-last' : '');
    var hint;
    if (readonly) {
      if (isSolvedSeat(me)) hint = '你已猜中，卡架锁定。';
      else if (isOutSeat(me)) hint = '你已爆炸，卡架锁定。';
      else hint = '你已离席，卡架锁定。';
    } else if (standing === 0) {
      hint = '全部翻倒了？可以点「重置卡架」重新开始。';
    } else if (standing === 1) {
      hint = '只剩最后一张啦，快猜！';
    } else if (picking) {
      hint = '正在猜牌：点一张还立着的牌提交猜测（点已翻倒的牌可翻回来）。';
    } else if (flipped.length) {
      hint = '已翻倒 ' + (rack.length - standing) + ' 张，还剩 ' + standing + ' 张立着；翻倒只是做笔记，不影响判定。';
    } else {
      hint = '点牌翻倒排除它，再点一次翻回来；翻倒只是帮你做笔记，随时可重置。';
    }
    return '<section class="card rack-card' + (readonly ? ' is-readonly' : '') + (picking ? ' is-picking' : '') + '">' +
      '<div class="rack-head">' +
        '<div class="section-title">我的卡牌架 <span class="st-count">' + standing + ' / ' + rack.length + ' 张立着</span></div>' +
        '<div class="rack-meta">' +
          (picking ? '<span class="chip chip-last">点牌猜它！</span>' : '') +
          '<button class="btn-mini" type="button" data-act="rack-reset"' + (readonly || !flipped.length ? ' disabled' : '') + '>' +
            icoI('refresh', 14) + '重置卡架</button>' +
        '</div>' +
      '</div>' +
      '<div class="rack-grid">' + tiles + '</div>' +
      '<p class="' + hintCls + '">' + esc(hint) + '</p>' +
    '</section>';
  }

  function playingHTML() {
    var total = Number(S.settings && S.settings.rounds) || 5;
    var round = Number(S.round) || 1;
    return '<div class="screen playing" data-turn-key="' + esc(stateTurnKey(S)) + '">' +
      '<header class="hud game-hud" data-region="hud">' +
        '<div class="hud-row">' +
          '<div class="hud-left">' +
            '<svg style="width:26px;height:26px;flex:0 0 auto" viewBox="0 0 120 120" aria-hidden="true"><use href="#logo-felt"/></svg>' +
            '<span class="hud-round">第 <b>' + esc(round) + '</b> 局<span>/ 共 ' + esc(total) + ' 局</span></span>' +
          '</div>' +
          '<div class="hud-right">' +
            timerHTML() +
            '<button class="icon-btn" type="button" data-act="open-rules" aria-label="玩法规则">' + ico('help') + '</button>' +
            '<button class="icon-btn" type="button" data-act="leave-room" aria-label="离开房间">' + ico('exit') + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="hud-row">' +
          '<div class="hud-left">' + turnChipHTML() + '</div>' +
          '<div class="hud-right">' + pendingChipHTML() + netChipHTML() + '</div>' +
        '</div>' +
        '<div class="host-late" id="hostLate" hidden>房主端好像掉线了，正在等待同步…</div>' +
      '</header>' +
      lastChanceHTML() +
      deskHTML() +
      actionCardHTML() +
      rackHTML() +
      '<div class="playing-foot">' +
        '<button class="btn btn-text btn-sm" type="button" data-act="open-rules">' + ico('help') + '怎么玩</button>' +
      '</div>' +
    '</div>';
  }

  function playingRegionKey(el) {
    if (!el || !el.classList) return '';
    if (el.classList.contains('game-hud')) return 'hud';
    if (el.classList.contains('lastchance-banner')) return 'lastchance';
    if (el.classList.contains('desk-grid')) return 'desk';
    if (el.classList.contains('action-card')) return 'action';
    if (el.classList.contains('rack-card')) return 'rack';
    if (el.classList.contains('playing-foot')) return 'foot';
    return '';
  }

  // 对局页区域级局部更新：状态同步不重建仍是同一回合提问中的 #qInput，避免丢焦点/收软键盘/打断输入法
  function patchPlaying() {
    var cur = appEl ? $('.screen.playing', appEl) : null;
    if (!cur) { paintApp('playing', playingHTML()); return; }
    var tmp = document.createElement('div');
    tmp.innerHTML = playingHTML();
    var nextScreen = tmp.firstElementChild;
    if (!nextScreen) { paintApp('playing', playingHTML()); return; }
    var oldNodes = Array.prototype.slice.call(cur.children);
    var oldByKey = {};
    var i;
    for (i = 0; i < oldNodes.length; i++) {
      var k = playingRegionKey(oldNodes[i]);
      if (k) oldByKey[k] = oldNodes[i];
    }
    var newNodes = Array.prototype.slice.call(nextScreen.children);
    var turnKey = stateTurnKey(S);
    var prevTurnKey = cur.getAttribute('data-turn-key') || '';
    var oldAction = oldByKey.action;
    var newAction = null;
    for (i = 0; i < newNodes.length; i++) if (playingRegionKey(newNodes[i]) === 'action') newAction = newNodes[i];
    var oldQ = oldAction ? oldAction.querySelector('#qInput') : null;
    var oldPicking = oldAction ? (oldAction.getAttribute('data-picking') || '') : '';
    var newPicking = newAction ? (newAction.getAttribute('data-picking') || '') : '';
    var keepAction = !!(oldQ && newAction && newAction.querySelector('#qInput') &&
      prevTurnKey === turnKey && oldPicking === newPicking);
    var keepScroll = window.pageYOffset || document.documentElement.scrollTop || 0;
    var desired = [];
    for (i = 0; i < newNodes.length; i++) {
      var node = newNodes[i];
      var key = playingRegionKey(node);
      var oldEl = key ? oldByKey[key] : null;
      if (key === 'action' && keepAction && oldAction) desired.push(oldAction);
      else if (oldEl && oldEl.outerHTML === node.outerHTML) desired.push(oldEl);
      else desired.push(node);
    }
    for (i = 0; i < oldNodes.length; i++) {
      if (desired.indexOf(oldNodes[i]) < 0 && oldNodes[i].parentNode === cur) cur.removeChild(oldNodes[i]);
    }
    for (i = 0; i < desired.length; i++) {
      var want = desired[i];
      var at = cur.children[i] || null;
      if (at !== want) cur.insertBefore(want, at);
    }
    while (cur.children.length > desired.length) cur.removeChild(cur.lastElementChild);
    cur.setAttribute('data-turn-key', turnKey);
    var noAnim = $all('.question-bubble, .lastchance-banner', cur);
    for (i = 0; i < noAnim.length; i++) noAnim[i].style.animation = 'none';
    try { window.scrollTo(0, keepScroll); } catch (e) { /* ignore */ }
  }

  // 整屏重绘时保留输入焦点/光标/滚动位置（#qInput 草稿由 _draftQuestion 恢复）
  function paintApp(key, html) {
    if (!appEl) return;
    var ae = document.activeElement;
    var focusId = (ae && ae.id && appEl.contains(ae)) ? ae.id : '';
    var selStart = null;
    var selEnd = null;
    if (focusId) {
      try {
        if (typeof ae.selectionStart === 'number') {
          selStart = ae.selectionStart;
          selEnd = ae.selectionEnd;
        }
      } catch (e) { selStart = null; }
    }
    var same = (appEl.dataset.screen || '') === key;
    var scrollY = same ? (window.pageYOffset || document.documentElement.scrollTop || 0) : 0;
    appEl.dataset.screen = key;
    appEl.innerHTML = html;
    try { window.scrollTo(0, same ? scrollY : 0); } catch (e) { /* ignore */ }
    // 同一屏的局部刷新不重播大容器入场动画，避免每次同步都闪一下
    if (same) {
      var noAnim = $all('.screen, .question-bubble, .lastchance-banner, .round-banner, .finish-hero', appEl);
      for (var i = 0; i < noAnim.length; i++) noAnim[i].style.animation = 'none';
    }
    if (focusId) {
      var el = document.getElementById(focusId);
      if (el && appEl.contains(el)) {
        try {
          el.focus({ preventScroll: true });
          if (selStart != null && typeof el.setSelectionRange === 'function') {
            el.setSelectionRange(selStart, selEnd == null ? selStart : selEnd);
          }
        } catch (e) { /* ignore */ }
      }
    }
  }

  /* ---------------- 对局页：本地操作 ---------------- */

  function updateCharCount() {
    var el = document.getElementById('qCount');
    if (!el) return;
    var n = charLen(_draftQuestion);
    el.textContent = n + '/' + QUESTION_MAX;
    el.classList.toggle('near', n >= QUESTION_MAX - 5);
  }

  function afterLocalStateChange(prevPhase, prevGameNo, prevRound) {
    if (!S) return;
    if (S.gameNo !== prevGameNo) {
      _histOpen = null;
      _guessMode = false;
      _draftQuestion = '';
    } else if (S.round !== prevRound) {
      _guessMode = false;
      _draftQuestion = '';
    }
    if (S.round !== prevRound || S.gameNo !== prevGameNo) pruneRackStore();
    if (S.phase !== 'playing') {
      _guessMode = false;
      _draftQuestion = '';
    }
    if (prevPhase !== S.phase && S.phase !== 'playing' && _layer.current === 'sheet') closeLayer();
  }

  function localTimeChoice() {
    if (!clockReadyForAction()) return 'record';
    var rem = rawRemain();
    if (rem != null && rem <= 0) return 'expired';
    if (rem != null && rem <= 400) return 'record';
    return 'tx';
  }

  function transitionPendingBlock() {
    if (hasPendingTransition()) {
      toast('上一步还在同步，请稍候', 'warn');
      return true;
    }
    return false;
  }

  function runLocalTransition(me, kind, payload, id) {
    var prevSnap = cloneState(S);
    var base = SOM.intentBase(S);
    var t = logicalNow();
    var r = SOM.localAction(S, me, kind, payload, t, id);
    if (!r || !r.ok) return r || { ok: false, error: 'FAILED' };
    var txId = r.txId || id;
    _outbox.enqueue(outboxRoom(), {
      id: txId, seat: me, kind: kind, payload: payload, atLogical: t,
      baseSeq: base.seq, baseGameNo: base.gameNo, baseRound: base.round,
      basePhase: base.phase, baseTurnN: base.turnN, baseStep: base.step, baseDeadline: base.deadline,
      mode: 'tx', prev: prevSnap, createdAt: Date.now()
    });
    return { ok: true, id: txId };
  }

  function runRecordFallback(me, kind, payload, id) {
    var base = SOM.intentBase(S);
    var t = logicalNow();
    var lr = writeLegacyRecord(me, kind, payload, id, t);
    if (!lr || !lr.ok) return lr || { ok: false, error: 'FAILED' };
    _outbox.enqueue(outboxRoom(), {
      id: id, seat: me, kind: kind, payload: payload, atLogical: t,
      baseSeq: base.seq, baseGameNo: base.gameNo, baseRound: base.round,
      basePhase: base.phase, baseTurnN: base.turnN, baseStep: base.step, baseDeadline: base.deadline,
      mode: 'record', recordC: lr.recordC, createdAt: Date.now()
    });
    return { ok: true, id: id };
  }

  function toastQuestionError(e, input) {
    if (e === 'EMPTY') {
      toast('先写一个问题吧', 'warn');
      if (input) { try { input.focus(); } catch (err) { /* ignore */ } }
    } else if (e === 'TOO_LONG') {
      toast('问题最多 ' + QUESTION_MAX + ' 个字哦', 'warn');
      if (input) { try { input.focus(); } catch (err) { /* ignore */ } }
    } else if (e === 'NOT_YOUR_TURN' || e === 'WRONG_STEP' || e === 'DEPARTED') {
      toast('现在不能提问了', 'warn');
      renderGame();
    } else {
      toast('问题没发出去，再试一次', 'warn');
    }
  }

  function sendQuestion() {
    if (!S || S.phase !== 'playing' || !S.turn) return;
    if (isVoiceMode()) { toast('线下语音模式无需发送问题', 'warn'); return; }
    var me = mySeat();
    if (me !== Number(S.turn.seat)) return;
    if (S.turn.step !== 'ask') { toast('问题已经发送过了', 'warn'); return; }
    var input = document.getElementById('qInput');
    var raw = input ? input.value : _draftQuestion;
    if (!window.SOM || typeof SOM.ask !== 'function') { toast('游戏模块还没加载好', 'warn'); return; }
    var prevPhase = S.phase, prevGameNo = S.gameNo, prevRound = S.round;
    if (v2LocalEnabled()) {
      if (transitionPendingBlock()) return;
      var mode = localTimeChoice();
      if (mode === 'expired') { toast('本回合已超时，等待推进', 'warn'); renderGame(); return; }
      var id = _outbox.makeId(me, 'ask');
      var rr = mode === 'tx' ? runLocalTransition(me, 'ask', raw, id) : runRecordFallback(me, 'ask', raw, id);
      if (!rr || !rr.ok) {
        toastQuestionError(rr && rr.error, input);
        return;
      }
      _draftQuestion = '';
      _guessMode = false;
      afterLocalStateChange(prevPhase, prevGameNo, prevRound);
      renderGame();
      SWR.pushState();
      return;
    }
    var r = SOM.ask(S, me, raw, logicalNow());
    if (!r || !r.ok) {
      toastQuestionError(r && r.error, input);
      return;
    }
    _draftQuestion = '';
    _guessMode = false;
    renderGame();
    SWR.pushState();
  }

  function toastPassError(e) {
    if (e === 'NOT_YOUR_TURN') toast('还没轮到你行动', 'warn');
    else if (e === 'DEPARTED') toast('你已离席，不能操作', 'warn');
    else toast('现在不能跳过', 'warn');
    renderGame();
  }

  function passTurn() {
    if (!S || S.phase !== 'playing' || !S.turn) return;
    var me = mySeat();
    if (me !== Number(S.turn.seat)) return;
    if (!window.SOM || typeof SOM.passTurn !== 'function') { toast('游戏模块还没加载好', 'warn'); return; }
    var prevPhase = S.phase, prevGameNo = S.gameNo, prevRound = S.round;
    if (v2LocalEnabled()) {
      if (transitionPendingBlock()) return;
      var mode = localTimeChoice();
      if (mode === 'expired') { toast('本回合已超时，等待推进', 'warn'); renderGame(); return; }
      var id = _outbox.makeId(me, 'pass');
      var rr = mode === 'tx' ? runLocalTransition(me, 'pass', null, id) : runRecordFallback(me, 'pass', null, id);
      if (!rr || !rr.ok) {
        toastPassError(rr && rr.error);
        return;
      }
      _draftQuestion = '';
      _guessMode = false;
      afterLocalStateChange(prevPhase, prevGameNo, prevRound);
      renderGame();
      SWR.pushState();
      return;
    }
    var r = SOM.passTurn(S, me, logicalNow());
    if (!r || !r.ok) {
      toastPassError(r && r.error);
      return;
    }
    _draftQuestion = '';
    _guessMode = false;
    renderGame();
    SWR.pushState();
  }

  function toastAnswerError(e) {
    if (e === 'DEPARTED') toast('你已离席，不能回答', 'warn');
    else if (e === 'WRONG_STEP') toast('本回合已经结束了', 'warn');
    else if (e === 'NOT_ANSWERER') toast('行动者不用回答自己的问题', 'warn');
    else toast('回答没提交上，再点一次', 'warn');
    renderGame();
  }

  function submitAnswer(v) {
    if (!S || S.phase !== 'playing' || !S.turn || isVoiceMode() || S.turn.step !== 'answer') return;
    var me = mySeat();
    if (me === Number(S.turn.seat)) return;
    if (!window.SOM || typeof SOM.answer !== 'function') { toast('游戏模块还没加载好', 'warn'); return; }
    if (v2LocalEnabled()) {
      dropPendingSeatRecords(me, 'answer');
      var base = SOM.intentBase(S);
      var t = logicalNow();
      var id = _outbox.makeId(me, 'answer');
      var r = SOM.localAction(S, me, 'answer', v, t, id);
      if (!r || !r.ok) {
        toastAnswerError(r && r.error);
        return;
      }
      _outbox.enqueue(outboxRoom(), {
        id: id, seat: me, kind: 'answer', payload: v, atLogical: t,
        baseSeq: base.seq, baseGameNo: base.gameNo, baseRound: base.round,
        basePhase: base.phase, baseTurnN: base.turnN, baseStep: base.step, baseDeadline: base.deadline,
        mode: 'tx', recordC: r.recordC, createdAt: Date.now()
      });
      renderGame();
      SWR.pushState();
      return;
    }
    var ra = SOM.answer(S, me, v, logicalNow());
    if (!ra || !ra.ok) {
      toastAnswerError(ra && ra.error);
      return;
    }
    renderGame();
    SWR.pushState();
  }

  function toggleGuessMode() {
    if (!canGuessNow()) {
      _guessMode = false;
      renderGame();
      return;
    }
    _guessMode = !_guessMode;
    renderGame();
  }

  function hideQuickSheet() {
    var sheet = document.getElementById('quickSheet');
    if (sheet) sheet.hidden = true;
    var btn = document.getElementById('quickBtn');
    if (btn) {
      btn.classList.remove('is-on');
      btn.setAttribute('aria-expanded', 'false');
    }
  }

  function positionQuickSheet() {
    var sheet = document.getElementById('quickSheet');
    var btn = document.getElementById('quickBtn');
    if (!sheet || !btn || sheet.hidden) return;
    var rect = btn.getBoundingClientRect();
    var row = btn.parentNode;
    var rowRect = row && row.getBoundingClientRect ? row.getBoundingClientRect() : rect;
    var vw = window.innerWidth || document.documentElement.clientWidth || 390;
    var vh = window.innerHeight || document.documentElement.clientHeight || 844;
    var gap = 6;
    var margin = 10;
    var width = Math.min(Math.max(rect.width, 260), vw - margin * 2);
    var spaceBelow = vh - rect.bottom - margin - gap;
    var spaceAbove = rect.top - margin - gap;
    var openAbove = spaceBelow < 160 && spaceAbove > spaceBelow;
    var avail = Math.max(120, Math.min(340, openAbove ? spaceAbove : spaceBelow));
    var shift = Math.min(0, vw - margin - (rowRect.left + width));
    if (shift < margin - rowRect.left) shift = margin - rowRect.left;
    sheet.style.width = width + 'px';
    sheet.style.left = shift + 'px';
    sheet.style.maxHeight = avail + 'px';
    sheet.classList.toggle('is-above', openAbove);
  }

  function toggleQuickSheet() {
    var sheet = document.getElementById('quickSheet');
    var btn = document.getElementById('quickBtn');
    if (!sheet || !btn) return;
    if (!sheet.hidden) { hideQuickSheet(); return; }
    sheet.hidden = false;
    btn.classList.add('is-on');
    btn.setAttribute('aria-expanded', 'true');
    positionQuickSheet();
  }

  function guessWarnText(word) {
    var st = (S && S.settings) || defaultSettings();
    var me = mySeat();
    if (st.lifeMode) {
      var lv = Number(S && S.lives ? S.lives[me] : NaN);
      if (!isFinite(lv)) lv = Number(st.lifeCount) || 3;
      if (lv <= 1) return '你只剩最后 1 个气球，猜错就会爆炸出局！确定要猜【' + word + '】吗？';
      return '生命模式：猜错会破 1 个气球（还剩 ' + lv + ' 个，破完才出局）。确定要猜【' + word + '】吗？';
    }
    return '标准模式：猜错会直接爆炸出局，本局只能帮大家' + (isVoiceMode() ? '在语音里回答' : '回答问题') + '。确定要猜【' + word + '】吗？';
  }

  function guessSheetHTML(word) {
    var st = (S && S.settings) || defaultSettings();
    return '<div class="sheet-head">' +
        '<div><h2 class="sheet-title" id="sheetTitle">猜自己的额头词<small>猜错有代价，想清楚再确认</small></h2></div>' +
        '<button class="sheet-close" type="button" data-act="sheet-close" aria-label="关闭">' + ico('close') + '</button>' +
      '</div>' +
      '<div class="sheet-body">' +
        '<p class="sheet-copy">你猜自己的词是 <span class="guess-word">' + esc(word) + '</span></p>' +
        '<p class="sheet-copy">' + esc(guessWarnText(word)) + '</p>' +
        '<p class="form-note">猜中得 +1 分，本局第一个猜中还额外 +1 分。' +
          (st.lifeMode ? '生命模式下气球没破完，下回合还能继续猜。' : '') + '</p>' +
      '</div>' +
      '<div class="sheet-actions">' +
        '<button class="btn btn-primary btn-lg" type="button" data-act="confirm-guess" data-w="' + esc(word) + '">就是它！</button>' +
        '<button class="btn btn-ghost" type="button" data-act="sheet-close">再想想</button>' +
      '</div>';
  }

  function openGuessConfirm(word) {
    if (!S || S.phase !== 'playing' || !S.turn) return;
    var w = String(word || '');
    var me = mySeat();
    var rack = (S.racks && S.racks[me]) || [];
    if (!w || rack.indexOf(w) < 0 || !canGuessNow()) return;
    openLayer('sheet', guessSheetHTML(w));
  }

  function confirmGuess(word) {
    if (!S || S.phase !== 'playing' || !S.turn) { closeLayer(); return; }
    var w = String(word || '');
    var me = mySeat();
    if (me !== Number(S.turn.seat)) {
      closeLayer();
      toast('现在不能猜词', 'warn');
      renderGame();
      return;
    }
    if (!window.SOM || typeof SOM.guess !== 'function') { toast('游戏模块还没加载好', 'warn'); return; }
    if (v2LocalEnabled() && hasPendingTransition()) {
      closeLayer();
      toast('上一步还在同步，请稍候', 'warn');
      return;
    }
    var prevPhase = S.phase, prevGameNo = S.gameNo, prevRound = S.round;
    if (v2LocalEnabled()) {
      var mode = localTimeChoice();
      if (mode === 'expired') { closeLayer(); toast('本回合已超时，等待推进', 'warn'); renderGame(); return; }
      var id = _outbox.makeId(me, 'guess');
      var rr = mode === 'tx' ? runLocalTransition(me, 'guess', w, id) : runRecordFallback(me, 'guess', w, id);
      if (!rr || !rr.ok) {
        var er = rr && rr.error;
        if (er === 'NOT_IN_RACK') toast('这张牌不在你的卡架里', 'warn');
        else if (er === 'NOT_YOUR_TURN') toast('还没轮到你行动', 'warn');
        else if (er === 'DEPARTED') toast('你已离席，不能猜词', 'warn');
        else toast('暂时不能猜词', 'warn');
        closeLayer();
        renderGame();
        return;
      }
      _guessMode = false;
      closeLayer();
      afterLocalStateChange(prevPhase, prevGameNo, prevRound);
      renderGame();
      SWR.pushState();
      return;
    }
    var r = SOM.guess(S, me, w, logicalNow());
    if (!r || !r.ok) {
      var e = r && r.error;
      if (e === 'NOT_IN_RACK') toast('这张牌不在你的卡架里', 'warn');
      else if (e === 'NOT_YOUR_TURN') toast('还没轮到你行动', 'warn');
      else if (e === 'DEPARTED') toast('你已离席，不能猜词', 'warn');
      else toast('暂时不能猜词', 'warn');
      closeLayer();
      renderGame();
      return;
    }
    _guessMode = false;
    closeLayer();
    renderGame();
    SWR.pushState();
  }

  function syncRackUI() {
    if (!S || S.phase !== 'playing' || !appEl || appEl.dataset.screen !== 'playing') return;
    var cur = $('.rack-card', appEl);
    if (!cur || !cur.parentNode) return;
    var tmp = document.createElement('div');
    tmp.innerHTML = rackHTML();
    var next = tmp.firstElementChild;
    if (next) cur.parentNode.replaceChild(next, cur);
  }

  function toggleRackTile(word) {
    if (!S || S.phase !== 'playing' || rackIsReadonly()) return;
    var w = String(word || '');
    var me = mySeat();
    var rack = (S.racks && S.racks[me]) || [];
    if (rack.indexOf(w) < 0) return;
    var flipped = readFlipped();
    var idx = flipped.indexOf(w);
    var isDown = idx >= 0;
    // 猜牌模式：点还立着的牌 → 弹确认猜牌
    if (!isDown && _guessMode && canGuessNow()) {
      openGuessConfirm(w);
      return;
    }
    var standingBefore = 0;
    var k;
    for (k = 0; k < rack.length; k++) if (flipped.indexOf(rack[k]) < 0) standingBefore++;
    if (isDown) flipped.splice(idx, 1);
    else flipped.push(w);
    flipped = flipped.filter(function (x) { return rack.indexOf(x) >= 0; });
    writeFlipped(flipped);
    var standingAfter = standingBefore + (isDown ? 1 : -1);
    syncRackUI();
    if (!isDown && standingAfter === 1 && standingBefore !== 1) {
      toast('仅剩最后一张卡牌', 'warn');
    }
  }

  function rackReset() {
    if (!S || S.phase !== 'playing' || rackIsReadonly()) return;
    writeFlipped([]);
    syncRackUI();
  }

  function renderPlaying() {
    if (!S || S.phase !== 'playing') return;
    if (appEl && appEl.dataset.screen === 'playing' && $('.screen.playing', appEl)) patchPlaying();
    else paintApp('playing', playingHTML());
    updateTimers();
    updateHostLate();
    maybeReveal();
  }

  /* ---------------- 局间结算 / 终局结算 ---------------- */

  function roundResultOf() {
    if (!S) return null;
    if (S.roundResult) return S.roundResult;
    if (Array.isArray(S.history) && S.history.length) return S.history[S.history.length - 1];
    return null;
  }

  function resRowHTML(row, rr) {
    var seat = Number(row.seat);
    var me = mySeat();
    var status = row.status || 'unsolved';
    if (status !== 'off' && isDeparted(seat) && typeof row.pts !== 'number') status = 'off';
    var cls = 'res-row';
    if (seat === me) cls += ' is-me';
    if (status === 'off') cls += ' is-off';
    else if (status === 'solved') cls += ' is-solved';
    else if (status === 'out') cls += ' is-out';
    else cls += ' is-unsolved';
    var word = String(row.word != null && row.word !== '' ? row.word : '');
    var statusText = status === 'solved' ? '猜中' : (status === 'out' ? '出局' : (status === 'off' ? '离席' : '未猜中'));
    var pts = Number(row.pts) || 0;
    var questions = Number(row.questions) || 0;
    var aw = (rr && rr.awards) || {};
    var isFast = (aw.fastest === seat && status === 'solved');
    var isFewest = false;
    if (Array.isArray(aw.fewest) && status === 'solved') {
      for (var i = 0; i < aw.fewest.length; i++) if (Number(aw.fewest[i]) === seat) isFewest = true;
    }
    var tags = '';
    if (status === 'solved') {
      tags += '<span class="tag tag-hit">猜中 +' + (pts - (isFast ? 1 : 0) > 0 ? (pts - (isFast ? 1 : 0)) : pts) + '</span>';
      if (isFast) tags += '<span class="tag tag-first">首个猜中 +1</span>';
      tags += '<span class="tag tag-total">合计 +' + pts + '</span>';
    } else if (status === 'off') {
      tags += '<span class="tag tag-off">离席</span>';
    } else {
      tags += '<span class="tag tag-zero">本局 0 分</span>';
    }
    if (rr && rr.crown === seat && status === 'solved') {
      tags += '<span class="tag tag-crown">' + ico('crown') + '本局王冠</span>';
    }
    if (!isVoiceMode() && isFewest) tags += '<span class="tag tag-crown">最少提问</span>';
    if (seat === me) tags += '<span class="tag tag-me">我</span>';
    return '<div class="' + cls + '" style="--seat:' + seatColor(seat) + '">' +
      '<div class="res-main">' +
        '<span class="avatar-dot">' + esc(firstChar(playerName(seat))) + '</span>' +
        '<div class="res-who">' +
          '<div class="res-name">' + esc(playerName(seat)) + (seat === me ? '<em>我</em>' : '') + (isDeparted(seat) ? '<em>离席</em>' : '') + '</div>' +
          '<div class="res-q">' + (isVoiceMode() ? '线下语音模式' : '本局提问 ' + questions + ' 次') + '</div>' +
        '</div>' +
        '<div class="res-word-wrap">' +
          '<span class="res-word">' + esc(word || '？') + '</span>' +
          '<span class="res-status">' + statusText + '</span>' +
        '</div>' +
      '</div>' +
      '<div class="res-tags">' + tags + '</div>' +
    '</div>';
  }

  // 答案揭示：结算页允许展示所有人的额头词（含离席座位与本座）
  function resRowsHTML(rr) {
    if (!rr || !Array.isArray(rr.rows)) return '';
    var list = rr.rows.slice();
    // 仅当前这一局的结算需要补上离席座位（历史回顾里 S.cards 已是新一轮的牌，不能拿来补）
    var isCurrent = !!(S && S.phase === 'roundend' && S.roundResult && rr === S.roundResult);
    if (S && isCurrent) {
      var have = {};
      for (var i = 0; i < list.length; i++) have[Number(list[i].seat)] = 1;
      var n = seatCount();
      for (var s = 0; s < n; s++) {
        if (!have[s] && isDeparted(s)) {
          var card = (S.cards && S.cards[s] != null) ? S.cards[s] : '';
          list.push({ seat: s, word: card, status: 'off', questions: Number(S.qCount && S.qCount[s]) || 0, pts: 0 });
        }
      }
    }
    list.sort(function (a, b) { return Number(a.seat) - Number(b.seat); });
    var out = '';
    for (var k = 0; k < list.length; k++) out += resRowHTML(list[k], rr);
    return '<div class="res-list">' + out + '</div>';
  }

  function scoreStripHTML() {
    var n = seatCount();
    var me = mySeat();
    var chips = '';
    for (var i = 0; i < n; i++) {
      var sc = Number(S.scores && S.scores[i]) || 0;
      chips += '<span class="score-chip' + (i === me ? ' is-me' : '') + '" style="--seat:' + seatColor(i) + '">' +
        '<span class="avatar-dot">' + esc(firstChar(playerName(i))) + '</span>' +
        esc(playerName(i)) + '<b>' + sc + '</b></span>';
    }
    return '<div class="score-strip">' + chips + '</div>';
  }

  function awardsCardHTML(rr) {
    if (!rr) return '';
    var aw = rr.awards || {};
    var crown = rr.crown;
    var hasCrown = crown != null && crown !== '';
    var fast = (aw.fastest != null && aw.fastest !== '') ? playerName(aw.fastest) : '';
    var fewest = Array.isArray(aw.fewest) ? aw.fewest : [];
    var fewNames = fewest.map(function (s) { return playerName(s); }).join('、');
    return '<section class="card awards-card">' +
      '<div class="section-title">本局奖项 <span class="st-count">展示荣誉，不加分</span></div>' +
      '<div class="award-row"><span class="award-label">' + icoI('crown', 15) + '本局王冠</span>' +
        '<span class="award-value' + (hasCrown ? '' : ' is-empty') + '">' +
          (hasCrown ? '<span class="crown-mark">' + icoI('crown', 14) + '</span>' + esc(playerName(crown)) : '本局无人猜中') +
        '</span></div>' +
      '<div class="award-row"><span class="award-label">' + icoI('clock', 15) + '最快猜测</span>' +
        '<span class="award-value' + (fast ? '' : ' is-empty') + '">' + (fast ? esc(fast) : '本局无人猜中') + '</span></div>' +
      (isVoiceMode() ? '' :
        '<div class="award-row"><span class="award-label">' + icoI('question', 15) + '最少提问</span>' +
          '<span class="award-value' + (fewNames ? '' : ' is-empty') + '">' + (fewNames ? esc(fewNames) : '本局无人猜中') + '</span></div>') +
    '</section>';
  }

  function readyDotsHTML(active) {
    var s = '<span class="ready-dots" aria-hidden="true">';
    for (var i = 0; i < active.length; i++) {
      s += '<i' + (readyOn(active[i]) ? ' class="on"' : '') + ' title="' + esc(playerName(active[i])) + '"></i>';
    }
    return s + '</span>';
  }

  function nextPackCardHTML(isHost) {
    var curId = (S && S.settings && S.settings.packId) || 'mixed';
    if (!isHost) {
      var curPack = packById(curId);
      var label = curPack
        ? ((curPack.icon ? curPack.icon + ' ' : '') + curPack.name + '（' + packWordCount(curPack) + ' 词）')
        : curId;
      return '<section class="card settings-card">' +
        '<div class="section-title">下一局词库 <span class="st-count">房主可改</span></div>' +
        '<div class="setting-col"><div class="setting-label">' + ico('star') + '卡包</div><div class="setting-value">' + esc(label) + '</div></div>' +
        '<p class="setting-hint">房主可在下一局开始前更换词库。</p></section>';
    }
    var opts = packList().map(function (pk) {
      var cnt = packWordCount(pk);
      return '<option value="' + esc(pk.id) + '"' + (pk.id === curId ? ' selected' : '') + '>' +
        esc((pk.icon ? pk.icon + ' ' : '') + pk.name + '（' + cnt + ' 词）') + '</option>';
    }).join('');
    return '<section class="card settings-card">' +
      '<div class="section-title">下一局词库 <span class="st-count">房主</span></div>' +
      '<div class="setting-col"><div class="setting-label">' + ico('star') + '卡包</div>' +
        '<select class="pack-select" id="nextPackSelect" data-act="set-next-pack" aria-label="选择下一局词库">' + opts + '</select></div>' +
      '<p class="setting-hint">第 ' + esc((Number(S.round) || 1) + 1) + ' 局将使用该词库发牌，不影响本局答案与得分。</p></section>';
  }

  function roundendHTML() {
    var rr = roundResultOf();
    var round = Number(S.round) || (rr && Number(rr.round)) || 1;
    var total = Number(S.settings && S.settings.rounds) || 5;
    var isLast = round >= total;
    var reasonText = rr ? (REASON_LABEL[rr.reason] || rr.reason || '本局结束') : '本局结束';
    var active = activeSeatList();
    var me = mySeat();
    var meActive = active.indexOf(me) >= 0;
    var iAmReady = readyOn(me);
    var readyCnt = 0;
    for (var i = 0; i < active.length; i++) if (readyOn(active[i])) readyCnt++;
    var isHost = netIsHost();
    var tip = isLast
      ? '全员准备好了会自动进入终局结算；房主也可不等准备直接结算整场。'
      : '全员准备好了会自动开下一局（房间不变、座位不变）；房主也可不等准备直接下一局。';
    return '<div class="screen roundend">' +
      '<header class="hud game-hud">' +
        '<div class="hud-row">' +
          '<div class="hud-left">' +
            '<svg style="width:26px;height:26px;flex:0 0 auto" viewBox="0 0 120 120" aria-hidden="true"><use href="#logo-felt"/></svg>' +
            '<span class="hud-round">第 <b>' + esc(round) + '</b> 局结束<span>/ 共 ' + esc(total) + ' 局</span></span>' +
          '</div>' +
          '<div class="hud-right">' +
            '<button class="icon-btn" type="button" data-act="open-rules" aria-label="玩法规则">' + ico('help') + '</button>' +
            '<button class="icon-btn" type="button" data-act="leave-room" aria-label="离开房间">' + ico('exit') + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="hud-row">' +
          '<div class="hud-left"><span class="chip chip-soft">' + esc(round) + ' / ' + esc(total) + ' 局</span>' +
            '<span class="chip chip-soft">' + esc(isVoiceMode() ? '线下语音' : '线上文字') + '</span>' +
            (S.settings && S.settings.lifeMode ? '<span class="chip chip-last">生命模式</span>' : '') +
          '</div>' +
          '<div class="hud-right">' + pendingChipHTML() + netChipHTML() + '</div>' +
        '</div>' +
      '</header>' +
      '<div class="round-banner">' +
        '<div class="rb-title">第 <b>' + esc(round) + '</b> 局结束</div>' +
        '<div class="rb-reason">' + icoI('flag', 13) + esc(reasonText) + '</div>' +
      '</div>' +
      '<section class="card">' +
        '<div class="section-title">本局答案与得分 <span class="st-count">第 ' + esc(round) + ' 局</span></div>' +
        (rr ? resRowsHTML(rr) : '<p class="form-note">本局还没有结算数据。</p>') +
      '</section>' +
      awardsCardHTML(rr) +
      '<section class="card">' +
        '<div class="section-title">累计总分 <span class="st-count">实时排名</span></div>' +
        scoreStripHTML() +
      '</section>' +
      (isLast ? '' : nextPackCardHTML(isHost)) +
      '<section class="card ready-card">' +
        '<div class="ready-line">' +
          '<span>已准备 <b>' + readyCnt + '</b> / ' + active.length + ' 人</span>' +
          readyDotsHTML(active) +
        '</div>' +
        (meActive
          ? '<button class="btn ' + (iAmReady ? 'btn-green is-on' : 'btn-primary') + ' btn-lg" type="button" data-act="ready">' +
              (iAmReady ? ico('check') + '已准备好（点此取消）' : ico('check') + '准备好了') + '</button>'
          : '<div class="hint-strip hint-off">' + ico('exit') + '<span>你已离席，等待其他玩家继续。</span></div>') +
        (isHost
          ? '<div class="host-row">' +
              '<button class="btn btn-secondary" type="button" data-act="next-round">' + (isLast ? '直接结算整场' : '直接下一局') + '</button>' +
              '<button class="btn btn-ghost" type="button" data-act="end-match">结束整场</button>' +
            '</div>'
          : '') +
        '<p class="action-tip">' + esc(tip) + '</p>' +
      '</section>' +
      '<div class="playing-foot">' +
        '<button class="btn btn-text btn-sm" type="button" data-act="open-rules">' + ico('help') + '怎么玩</button>' +
      '</div>' +
    '</div>';
  }

  function toggleReady() {
    if (!S || (S.phase !== 'roundend' && S.phase !== 'finished')) return;
    var me = mySeat();
    if (isDeparted(me)) return;
    if (!window.SOM || typeof SOM.setReady !== 'function') { toast('游戏模块还没加载好', 'warn'); return; }
    var cur = readyOn(me);
    if (v2LocalEnabled()) {
      dropPendingSeatRecords(me, 'ready');
      var base = SOM.intentBase(S);
      var t = logicalNow();
      var id = _outbox.makeId(me, 'ready');
      var r = SOM.localAction(S, me, 'ready', { on: !cur }, t, id);
      if (!r || !r.ok) {
        if (r && r.error === 'NOT_ACTIVE') toast('你已离席，不能准备', 'warn');
        else toast('没准备好，再点一次', 'warn');
        renderGame();
        return;
      }
      _outbox.enqueue(outboxRoom(), {
        id: id, seat: me, kind: 'ready', payload: { on: !cur }, atLogical: t,
        baseSeq: base.seq, baseGameNo: base.gameNo, baseRound: base.round,
        basePhase: base.phase, baseTurnN: base.turnN, baseStep: base.step, baseDeadline: base.deadline,
        mode: 'tx', recordC: r.recordC, createdAt: Date.now()
      });
      renderGame();
      SWR.pushState();
      return;
    }
    var rr = SOM.setReady(S, me, !cur, logicalNow());
    if (!rr || !rr.ok) {
      if (rr && rr.error === 'NOT_ACTIVE') toast('你已离席，不能准备', 'warn');
      else toast('没准备好，再点一次', 'warn');
      renderGame();
      return;
    }
    renderGame();
    SWR.pushState();
  }

  function nextRound() {
    if (!S || S.phase !== 'roundend' || !netIsHost()) return;
    if (!window.SOM || typeof SOM.hostNextRound !== 'function') return;
    var ok = false;
    try { ok = SOM.hostNextRound(S, Date.now()); } catch (e) { ok = false; }
    if (!ok) return;
    _guessMode = false;
    _draftQuestion = '';
    _histOpen = null;
    recordClock(S);
    pruneRackStore();
    renderGame();
    SWR.pushState();
  }

  function endMatch() {
    if (!S || S.phase !== 'roundend' || !netIsHost()) return;
    showConfirm('结束整场？', '当前是第 ' + (S.round || 1) + ' 局，结束后会直接进入终局结算，后面的局数不再进行。', '结束整场', function () {
      if (!S || S.phase !== 'roundend' || !netIsHost()) return;
      if (!window.SOM || typeof SOM.hostFinishMatch !== 'function') return;
      try { SOM.hostFinishMatch(S, Date.now()); } catch (e) { return; }
      _guessMode = false;
      _draftQuestion = '';
      _histOpen = null;
      renderGame();
      SWR.pushState();
    });
  }

  function renderRoundend() {
    paintApp('roundend', roundendHTML());
    maybeReveal();
  }

  function rankingOf() {
    if (!S) return [];
    var n = seatCount();
    var list = [];
    for (var i = 0; i < n; i++) {
      list.push({ seat: i, score: Number(S.scores && S.scores[i]) || 0 });
    }
    list.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.seat - b.seat;
    });
    var rank = 0;
    var prev = null;
    for (var k = 0; k < list.length; k++) {
      if (prev === null || list[k].score !== prev) rank = k + 1;
      list[k].rank = rank;
      prev = list[k].score;
    }
    return list;
  }

  function histAwardsText(h) {
    var aw = (h && h.awards) || {};
    var parts = [];
    if (aw.fastest != null && aw.fastest !== '') parts.push('最快猜测：' + playerName(aw.fastest));
    if (!isVoiceMode() && Array.isArray(aw.fewest) && aw.fewest.length) {
      parts.push('最少提问：' + aw.fewest.map(function (s) { return playerName(s); }).join('、'));
    }
    return parts.join(' · ');
  }

  function finishedHTML() {
    var ranked = rankingOf();
    var maxScore = ranked.length ? ranked[0].score : 0;
    var champs = [];
    for (var c = 0; c < ranked.length; c++) {
      if (maxScore > 0 && ranked[c].score === maxScore) champs.push(ranked[c]);
    }
    var me = mySeat();
    var active = activeSeatList();
    var meActive = active.indexOf(me) >= 0;
    var iAmReady = readyOn(me);
    var readyCnt = 0;
    var i;
    for (i = 0; i < active.length; i++) if (readyOn(active[i])) readyCnt++;
    var isHost = netIsHost();
    var totalRounds = Number(S.settings && S.settings.rounds) || 0;
    var doneRounds = Array.isArray(S.history) ? S.history.length : 0;
    var sub;
    if (S.result === 'done') sub = '打满 ' + totalRounds + ' 局，辛苦啦！新一场沿用当前座位与设置。';
    else if (S.result === 'giveup') sub = '本场提前结束（在座人数不足或中途结束），辛苦了！';
    else sub = '本场结束，辛苦了！';

    var champHTML;
    if (champs.length) {
      champHTML = esc(champs.map(function (x) { return playerName(x.seat); }).join('、')) +
        '<span class="fc-score">' + maxScore + ' 分</span>';
    } else {
      champHTML = '本场无人猜中';
    }

    var rankHTML = '';
    for (i = 0; i < ranked.length; i++) {
      var r = ranked[i];
      var dep = isDeparted(r.seat);
      rankHTML += '<div class="rank-row' + (r.seat === me ? ' is-me' : '') + (dep ? ' is-off' : '') + '" style="--seat:' + seatColor(r.seat) + '">' +
        '<span class="rank-no' + (r.rank <= 3 ? ' top' : '') + '">' + r.rank + '</span>' +
        '<span class="avatar-dot">' + esc(firstChar(playerName(r.seat))) + '</span>' +
        '<span class="rank-name">' + esc(playerName(r.seat)) + (r.seat === me ? '<em>我</em>' : '') + (dep ? '<em>离席</em>' : '') + '</span>' +
        '<span class="rank-score">' + r.score + '<small>分</small></span>' +
      '</div>';
    }

    var hist = Array.isArray(S.history) ? S.history : [];
    var histHTML = '';
    for (i = hist.length - 1; i >= 0; i--) {
      var h = hist[i];
      var open = _histOpen !== null && _histOpen === Number(h.round);
      var crownName = (h.crown != null && h.crown !== '') ? playerName(h.crown) : '';
      var meta = histAwardsText(h);
      histHTML += '<div class="hist-item' + (open ? ' is-open' : '') + '">' +
        '<button class="hist-head" type="button" data-act="toggle-hist" data-round="' + esc(h.round) + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
          '<span class="hist-title">第 ' + esc(h.round) + ' 局<small>' + esc(REASON_LABEL[h.reason] || h.reason || '') +
            ' · ' + (Array.isArray(h.rows) ? h.rows.length : 0) + ' 人</small></span>' +
          (crownName ? '<span class="hist-crown">👑 ' + esc(crownName) + '</span>' : '') +
          '<svg class="hist-arrow" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        '</button>' +
        '<div class="hist-body' + (open ? ' is-open' : '') + '">' +
          resRowsHTML(h) +
          (meta ? '<p class="hist-meta">' + esc(meta) + '</p>' : '') +
        '</div>' +
      '</div>';
    }

    return '<div class="screen finished">' +
      '<header class="hud game-hud">' +
        '<div class="hud-row">' +
          '<div class="hud-left">' +
            '<svg style="width:26px;height:26px;flex:0 0 auto" viewBox="0 0 120 120" aria-hidden="true"><use href="#logo-felt"/></svg>' +
            '<span class="hud-round">终局结算<span>/ 共 ' + esc(doneRounds) + ' 局</span></span>' +
          '</div>' +
          '<div class="hud-right">' +
            '<button class="icon-btn" type="button" data-act="open-rules" aria-label="玩法规则">' + ico('help') + '</button>' +
            '<button class="icon-btn" type="button" data-act="leave-room" aria-label="离开房间">' + ico('exit') + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="hud-row">' +
          '<div class="hud-left"><span class="chip chip-soft">推理大师争夺战</span></div>' +
          '<div class="hud-right">' + pendingChipHTML() + netChipHTML() + '</div>' +
        '</div>' +
      '</header>' +
      '<section class="finish-hero">' +
        '<svg class="finish-crown" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#ico-crown"/></svg>' +
        '<h1 class="finish-title">推理大师</h1>' +
        '<div class="finish-champ">' + champHTML + '</div>' +
        '<div class="finish-sub">' + esc(sub) + '</div>' +
      '</section>' +
      '<section class="card">' +
        '<div class="section-title">最终排名 <span class="st-count">并列同名次</span></div>' +
        '<div class="rank-list">' + rankHTML + '</div>' +
      '</section>' +
      '<section class="card">' +
        '<div class="section-title">每局回顾 <span class="st-count">点开看答案</span></div>' +
        (histHTML ? '<div class="hist-list">' + histHTML + '</div>' : '<p class="form-note">本场还没有完成任何一局。</p>') +
      '</section>' +
      '<section class="card rematch-card">' +
        '<div class="section-title">再来一局 <span class="st-count">同座位同设置</span></div>' +
        '<div class="ready-line">' +
          '<span>已确认 <b>' + readyCnt + '</b> / ' + active.length + ' 人</span>' +
          readyDotsHTML(active) +
        '</div>' +
        (meActive
          ? '<button class="btn ' + (iAmReady ? 'btn-green is-on' : 'btn-primary') + ' btn-lg" type="button" data-act="ready">' +
              (iAmReady ? ico('check') + '已确认再来一局（点此取消）' : ico('refresh') + '再来一局') + '</button>'
          : '<div class="hint-strip hint-off">' + ico('exit') + '<span>你已离席，无法参与再来一局。</span></div>') +
        '<p class="rematch-note">' +
          (isHost ? '全员确认后自动开始新一场（沿用当前座位与设置，分数清零）。' : '全员确认后自动开始新一场（沿用当前座位与设置，分数清零），等房主一起确认吧。') +
        '</p>' +
      '</section>' +
      '<div class="finish-foot">' +
        '<button class="btn btn-secondary" type="button" data-act="go-home">' + ico('exit') + (isHost ? '关闭房间并回首页' : '回到首页') + '</button>' +
        '<button class="btn btn-text btn-sm" type="button" data-act="open-rules">' + ico('help') + '怎么玩</button>' +
      '</div>' +
    '</div>';
  }

  function renderFinished() {
    paintApp('finished', finishedHTML());
  }

  function toggleHist(round) {
    var n = Number(round);
    _histOpen = (_histOpen === n) ? null : n;
    renderGame();
  }

  /* ---------------- 状态页 ---------------- */

  function statusInfo(reason) {
    if (reason === 'host-left') {
      return { badge: 'exit', title: '房主离开了房间', copy: '房主解散了房间或离开了，本局已结束。回首页可以重新创建房间，或输入朋友的房间号加入。' };
    }
    if (reason === 'not-found') {
      return { badge: 'question', title: '房间不存在', copy: '没找到这个房间：可能房间号输错了，或者房间已经解散。检查一下房间号再来。' };
    }
    if (reason === 'left') {
      return { badge: 'exit', title: '已离开房间', copy: '你已离开房间。回首页可以重新创建房间，或加入朋友的房间。' };
    }
    if (reason === 'full') {
      return { badge: 'users', title: '房间已满', copy: '这个房间已经坐满 8 位玩家了，回首页开个新房间吧。' };
    }
    return { badge: 'close', title: '房间已关闭', copy: '房间已解散或游戏已经结束，这个房间号失效了。回首页重新创建，或加入其他朋友的房间。' };
  }

  function statusPageHTML(reason) {
    var info = statusInfo(reason);
    return '<div class="screen status-page">' +
      '<div class="status-art"><svg class="status-badge" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#ico-' + info.badge + '"/></svg></div>' +
      '<h1 class="status-title">' + esc(info.title) + '</h1>' +
      '<p class="status-copy">' + esc(info.copy) + '</p>' +
      '<div class="status-actions">' +
        '<button class="btn btn-primary btn-lg" type="button" data-act="go-home">' + ico('arrow') + '回首页</button>' +
        '<button class="btn btn-secondary" type="button" data-act="open-rules">' + ico('help') + '看看玩法</button>' +
      '</div>' +
      '<p class="net-note">贴我头上 · STUCK ON ME</p>' +
    '</div>';
  }

  /* ---------------- 揭晓动画层 ---------------- */

  function revealKey(lr) {
    if (!lr || !S) return '';
    // turn.n 每局从 1 重新开始，key 里必须带 round/gameNo；v2 再加 txId 防止同回合重放
    return [roomCode() || '-', S.gameNo || 1, S.round || 1, lr.n, lr.seat, lr.type, lr.txId || ''].join('-');
  }

  function confettiHTML(count) {
    var shapes = ['confetti-dot', 'confetti-ribbon', 'confetti-star', 'confetti-petal'];
    var colors = ['#D9534F', '#3E7C59', '#4E8FA8', '#E9B949', '#9B6BB0', '#D98A4E'];
    var n = count || 26;
    var out = '<div class="confetti" aria-hidden="true">';
    for (var i = 0; i < n; i++) {
      var x = clamp(Math.round((i / n) * 100 + (Math.random() * 6 - 3)), 0, 100);
      var c = colors[i % colors.length];
      var s = 8 + Math.round(Math.random() * 10);
      var d = Math.round(Math.random() * 420);
      var t = 1300 + Math.round(Math.random() * 1100);
      var drift = Math.round(Math.random() * 120 - 60);
      var r = Math.round((Math.random() < 0.5 ? -1 : 1) * (180 + Math.random() * 540));
      var shape = shapes[i % shapes.length];
      out += '<span class="confetti-piece" style="--x:' + x + '%;--c:' + c + ';--s:' + s + 'px;--d:' + d +
        'ms;--t:' + t + 'ms;--drift:' + drift + 'px;--r:' + r + 'deg">' +
        '<svg style="width:100%;height:100%;display:block" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#' + shape + '"/></svg>' +
        '</span>';
    }
    return out + '</div>';
  }

  function cottonHTML() {
    var out = '';
    for (var i = 0; i < 14; i++) {
      var a = (Math.PI * 2 * i) / 14 + Math.random() * 0.4;
      var dist = 46 + Math.round(Math.random() * 54);
      var dx = Math.round(Math.cos(a) * dist);
      var dy = Math.round(Math.sin(a) * dist - 26);
      var sz = 9 + Math.round(Math.random() * 11);
      var ds = (0.7 + Math.random() * 0.9).toFixed(2);
      var d = 620 + Math.round(Math.random() * 180);
      out += '<i style="--dx:' + dx + 'px;--dy:' + dy + 'px;--sz:' + sz + 'px;--ds:' + ds + ';--d:' + d + 'ms"></i>';
    }
    return '<div class="rv-cotton" aria-hidden="true">' + out + '</div>';
  }

  function playReveal(lr) {
    if (!lr || !S || !revealLayer) return;
    var reduced = prefersReduced();
    var seat = Number(lr.seat);
    var who = playerName(seat);
    var html = '';
    if (lr.type === 'correct') {
      var word = String(lr.word || '');
      var sv = S.solved && S.solved[seat];
      var hit = (window.SOM && SOM.SCORE && SOM.SCORE.HIT) || 1;
      var bonus = (window.SOM && SOM.SCORE && SOM.SCORE.FIRST_BONUS) || 1;
      var pts = (sv && Number(sv.order) === 1) ? (hit + bonus) : hit;
      html = (reduced ? '' : confettiHTML(26)) +
        '<div class="reveal-card is-correct">' +
          '<div class="rv-inner">' +
            '<div class="rv-stamp">猜中！</div>' +
            '<div class="rv-title">猜中了！</div>' +
            '<p class="rv-text">' + esc(who) + ' 猜中了！=【<b>' + esc(word) + '</b>】</p>' +
            '<span class="rv-sub">' + (pts > hit ? '抢先猜中 · 本回合 +' + pts + ' 分' : '本回合 +' + pts + ' 分') + '</span>' +
          '</div>' +
          '<div class="rv-pts">+' + pts + '</div>' +
        '</div>';
    } else {
      var guess = String(lr.guess || '');
      var answer = String(lr.answer || '');
      var st = S.settings || {};
      var sub;
      if (st.lifeMode) {
        var lv = Number(S.lives && S.lives[seat]);
        if (!isFinite(lv)) lv = Number(st.lifeCount) || 3;
        sub = (isOutSeat(seat) || lv <= 0) ? '气球全破了 · 出局' : ('气球 -1 · 还剩 ' + lv + ' 个');
      } else {
        sub = '出局 · 只能帮大家回答';
      }
      html = '<div class="reveal-card is-wrong">' +
        '<div class="rv-inner">' +
          '<div class="rv-doll">' + use('doll', '0 0 140 150') + '</div>' +
          '<div class="rv-boom" aria-hidden="true">砰！</div>' +
          (reduced ? '' : cottonHTML()) +
          '<div class="rv-title">' + esc(who) + ' 猜错了</div>' +
          '<p class="rv-text">' + esc(who) + ' 猜的是【' + esc(guess) + '】，原来是【<b>' + esc(answer) + '</b>】</p>' +
          '<span class="rv-sub">' + esc(sub) + '</span>' +
        '</div>' +
      '</div>';
    }
    var seq = ++_revealSeq;
    var dur = reduced ? 1800 : (lr.type === 'correct' ? 2600 : 2800);
    if (_revealTimer) { window.clearTimeout(_revealTimer); _revealTimer = 0; }
    _revealKeyNow = revealKey(lr);
    revealLayer.innerHTML = html;
    _revealTimer = window.setTimeout(function () {
      if (seq !== _revealSeq) return;
      _revealTimer = 0;
      _revealKeyNow = '';
      if (revealLayer) revealLayer.innerHTML = '';
    }, dur);
  }

  function stopReveal() {
    _revealSeq++;
    if (_revealTimer) { window.clearTimeout(_revealTimer); _revealTimer = 0; }
    _revealKeyNow = '';
    if (revealLayer) revealLayer.innerHTML = '';
  }

  function maybeReveal() {
    if (!S || !revealLayer) return;
    if (S.phase !== 'playing' && S.phase !== 'roundend') return;
    var lr = S.lastReveal;
    if (!lr || !lr.type) return;
    var key = revealKey(lr);
    if (!key) return;
    if (_seenReveals[key]) return;
    if (_revealKeyNow === key) return;
    markRevealSeen(key);
    playReveal(lr);
  }

  /* ---------------- 主渲染入口 ---------------- */

  function renderGame() {
    markReady();
    if (!S) {
      if (hasSON()) {
        try {
          var v = SON.getRoomView ? SON.getRoomView() : null;
          if (v && v.status === 'waiting') { SWR.renderWaiting(v); return; }
        } catch (e) { /* ignore */ }
      }
      SWR.renderLanding();
      return;
    }
    if (S.phase === 'finished') { renderFinished(); return; }
    if (S.phase === 'roundend') { renderRoundend(); return; }
    if (S.phase === 'playing') { renderPlaying(); return; }
    SWR.renderLanding();
  }

  SWR.renderGame = function () { renderGame(); };

  SWR.getState = function () { return S; };

  /* ---------------- 状态合并 / 远端应用 ---------------- */

  function stateTurnKey(st) {
    if (!st || !st.turn) return '';
    return [st.gameNo || 1, st.round || 1, st.turn.n, st.turn.seat, st.turn.step].join('-');
  }

  SWR.applyRemote = function (state, meta) {
    if (!state || typeof state !== 'object') return;
    var scr = appEl ? (appEl.dataset.screen || '') : '';
    if (scr === 'landing' || scr.indexOf('status:') === 0) {
      var seated = false;
      try { seated = !!(hasSON() && SON.getSeat && SON.getSeat() !== null); } catch (e) { seated = false; }
      if (!seated) return;
    }
    // 等候室阶段的状态（无 phase）
    if (!state.phase) {
      var inRoom = false;
      try { inRoom = !!(hasSON() && SON.getSeat && SON.getSeat() !== null); } catch (e) { inRoom = false; }
      if (scr === 'waiting' || inRoom) {
        try {
          var v = SON.getRoomView ? SON.getRoomView() : null;
          if (v && v.status === 'waiting') { SWR.renderWaiting(v); return; }
        } catch (e2) { /* ignore */ }
      }
      return;
    }
    var prev = S;
    var cold = !prev || !prev.phase;
    var rc = roomCode();
    if (rc) _activeOutboxRoom = rc;
    var resolved = resolveOutboxAgainst(state, cold, !cold, prev);
    if (resolved.rollback) state = resolved.rollback;
    S = state;
    _view = null;
    _waitSig = '';
    _waitStructSig = '';
    _leaving = false;
    var skipCalib = false;
    if (!cold) {
      var stx = txOfState(S);
      if (stx) {
        var pend = pendingOutbox();
        for (var pi = 0; pi < pend.length; pi++) {
          if (pend[pi] && pend[pi].mode !== 'record' && pend[pi].id === stx.id) { skipCalib = true; break; }
        }
      }
    }
    recordClock(S, skipCalib);
    var replayed = false;
    if (_outbox && pendingOutbox().length) {
      try { replayed = replayPendingOutbox(); } catch (e) { replayed = false; }
    }
    var prevTurnKey = stateTurnKey(prev);
    var prevPhase = prev ? prev.phase : '';
    var prevGameNo = prev ? (prev.gameNo || 1) : 0;
    var prevRound = prev ? (prev.round || 1) : 0;
    var gameNo = S.gameNo || 1;
    var round = S.round || 1;
    var turnKey = stateTurnKey(S);
    if (prevGameNo !== gameNo) {
      _histOpen = null;
      _guessMode = false;
      _draftQuestion = '';
    } else if (prevRound !== round) {
      _guessMode = false;
      _draftQuestion = '';
    } else if (prevTurnKey !== turnKey) {
      _guessMode = false;
      var wasAsk = prev && prev.turn && prev.turn.step === 'ask';
      var nowAnswer = S.turn && S.turn.step === 'answer';
      if (wasAsk && nowAnswer) _draftQuestion = '';
      if (prevPhase === 'roundend' && S.phase === 'playing') _draftQuestion = '';
    }
    if (S.phase !== 'playing') {
      _guessMode = false;
      _draftQuestion = '';
    }
    if (prev && (prevGameNo !== gameNo || prevRound !== round)) pruneRackStore();
    if (appEl && appEl.dataset.screen === 'waiting') closeLayer(true);
    // 回合变化后关掉旧的猜牌确认弹层
    if (_layer.current === 'sheet' && prevTurnKey && prevTurnKey !== turnKey) closeLayer();
    renderGame();
    updatePendingUI();
    if (replayed) SWR.pushState();
  };

  /* ---------------- 昵称 / 推送 ---------------- */

  function phaseRank(p) {
    if (p === 'playing') return 0;
    if (p === 'roundend') return 1;
    if (p === 'finished') return 2;
    return -1;
  }

  // 房主保护：远端回包若是旧快照（阶段/场次/局/回合/seq 更早），不覆盖本地
  function pushedOlder(local, remote) {
    if (!local || !remote || !local.phase || !remote.phase) return false;
    var lt = txOfState(local);
    var rt = txOfState(remote);
    if (lt || rt) {
      var tg = Number(local.gameNo) || 0;
      var rg = Number(remote.gameNo) || 0;
      if (tg !== rg) return rg < tg;
      var tr = Number(local.round) || 0;
      var rr = Number(remote.round) || 0;
      if (tr !== rr) return rr < tr;
      if (lt && rt) {
        var ls = Number(lt.seq) || 0;
        var rs = Number(rt.seq) || 0;
        if (ls !== rs) return rs < ls;
        return false;
      }
      if (lt && !rt) return true;
      if (!lt && rt) return false;
    }
    var lp = phaseRank(local.phase);
    var rp = phaseRank(remote.phase);
    if (lp !== rp) return rp < lp;
    var lg = Number(local.gameNo) || 0;
    var rg2 = Number(remote.gameNo) || 0;
    if (lg !== rg2) return rg2 < lg;
    var lr = Number(local.round) || 0;
    var rr2 = Number(remote.round) || 0;
    if (lr !== rr2) return rr2 < lr;
    var ltn = local.turn ? (Number(local.turn.n) || 0) : 0;
    var rtn = remote.turn ? (Number(remote.turn.n) || 0) : 0;
    if (ltn !== rtn) return rtn < ltn;
    return false;
  }

  var _pushBusy = false;
  var _pushPending = false;
  var _pushWaiters = [];
  var _pushFails = 0;
  var _pushRetryTimer = 0;

  function handlePushFail() {
    var tnow = Date.now();
    if (tnow - _lastSyncToast > 4000) {
      _lastSyncToast = tnow;
      toast('同步失败，正在重试…', 'warn');
    }
    if (_pushRetryTimer) return;
    _pushFails = Math.min(_pushFails + 1, 3);
    _pushRetryTimer = window.setTimeout(function () {
      _pushRetryTimer = 0;
      if (S && hasSON() && typeof SON.pushState === 'function') SWR.pushState();
    }, 1000 * _pushFails);
  }

  function adoptMemberPushed(local, remote) {
    var out = null;
    if (window.SOM && typeof SOM.mergeState === 'function') {
      try { out = SOM.mergeState(local, remote, { seat: mySeat(), isHost: false }); } catch (e) { out = null; }
    }
    if (!out || typeof out !== 'object') out = remote;
    out.rev = remote.rev != null ? remote.rev : out.rev;
    out._ts = remote._ts != null ? remote._ts : out._ts;
    out._pushId = remote._pushId != null ? remote._pushId : out._pushId;
    return out;
  }

  function applyPushResult(local, r) {
    if (r && r.ok === false) {
      handlePushFail();
      return;
    }
    if (r && r.state) {
      _pushFails = 0;
      if (_pushRetryTimer) { clearTimeout(_pushRetryTimer); _pushRetryTimer = 0; }
      var remote = r.state;
      if (netIsHost()) {
        if (pushedOlder(local, remote)) {
          local.rev = remote.rev != null ? remote.rev : local.rev;
          local._ts = remote._ts != null ? remote._ts : local._ts;
          local._pushId = remote._pushId != null ? remote._pushId : local._pushId;
          // 刚落库的是旧快照：稍后把本地更新状态补推上去
          if (S) _pushPending = true;
          return;
        }
        var merged = (window.SOM && typeof SOM.mergeState === 'function')
          ? SOM.mergeState(local, remote, { isHost: true })
          : local;
        if (!merged || typeof merged !== 'object') merged = local;
        merged.rev = remote.rev != null ? remote.rev : merged.rev;
        merged._ts = remote._ts != null ? remote._ts : merged._ts;
        merged._pushId = remote._pushId != null ? remote._pushId : merged._pushId;
        if (S !== local) {
          // 推送期间状态被替换（远端合并 / 离房）：本次结果可能已陈旧，稍后补推最新状态
          if (S) _pushPending = true;
          return;
        }
        S = merged;
        recordClock(S, true);
        resolveOutboxAgainst(remote, true, false, null);
        var writtenOlder = pushedOlder(merged, remote);
        renderGame();
        updatePendingUI();
        if (writtenOlder) _pushPending = true;
        return;
      }
      if (S !== local) { if (S) _pushPending = true; return; }
      // 成员：与同词相遇一致，用本地最新 S 与回包合并，避免覆盖推送期间的新点击/改选
      S = adoptMemberPushed(local, remote);
      recordClock(S, true);
      resolveOutboxAgainst(remote, true, false, null);
      renderGame();
      updatePendingUI();
    }
  }

  SWR.pushState = function () {
    if (!S || !hasSON() || typeof SON.pushState !== 'function') return Promise.resolve();
    if (_pushBusy) {
      _pushPending = true;
      return new Promise(function (resolve) { _pushWaiters.push(resolve); });
    }
    _pushBusy = true;
    var loop = function () {
      var local = S;
      if (!local || !hasSON() || typeof SON.pushState !== 'function') return Promise.resolve();
      return Promise.resolve()
        .then(function () { return SON.pushState(local); })
        .then(function (r) {
          try { applyPushResult(local, r); } catch (e) { handlePushFail(); }
        }, function () { handlePushFail(); })
        .then(function () {
          if (_pushPending && S) {
            _pushPending = false;
            return loop();
          }
        });
    };
    return loop().then(function () {
      _pushBusy = false;
      var ws = _pushWaiters;
      _pushWaiters = [];
      ws.forEach(function (fn) { try { fn(); } catch (e) {} });
    });
  };

  /* ---------------- 房间关闭 / 玩家离席 / 网络状态 ---------------- */

  SWR.onRoomClosed = function (reason) {
    var rs = String(reason || 'closed');
    if (rs === 'left') {
      var stillSeated = false;
      try { stillSeated = !!(window.SON && typeof SON.getSeat === 'function' && SON.getSeat() !== null); } catch (e) { stillSeated = false; }
      if (_leaving || stillSeated) { _leaving = false; return; }
    }
    _leaving = false;
    var closeRoom = outboxRoom();
    if (closeRoom && _outbox) {
      try { _outbox.clearRoom(closeRoom); } catch (e) { /* ignore */ }
    }
    _activeOutboxRoom = '';
    _lastFastPull = 0;
    S = null;
    _view = null;
    _waitSig = '';
    _waitStructSig = '';
    _guessMode = false;
    _draftQuestion = '';
    _histOpen = null;
    if (_pushRetryTimer) { clearTimeout(_pushRetryTimer); _pushRetryTimer = 0; }
    _pushFails = 0;
    closeLayer(true);
    stopReveal();
    if (appEl) {
      appEl.dataset.screen = 'status:' + rs;
      appEl.innerHTML = statusPageHTML(rs);
      try { window.scrollTo(0, 0); } catch (e) { /* ignore */ }
    }
    markReady();
  };

  SWR.onPlayerLeft = function (info) {
    var nm = (info && info.name) ? String(info.name) : '有玩家';
    toast(nm + ' 离开了房间', 'out');
    if (window.SOM && typeof SOM.markDeparted === 'function' && S && S.phase) {
      // 房主端 online.js 已处理并推送；成员端只提示，等房主状态同步
      if (!netIsHost() && S.phase === 'playing') renderGame();
    }
  };

  SWR.setNet = function (on, silent) {
    var was = _net;
    _net = !!on;
    refreshNetUI();
    if (!_net && !silent && was) {
      var now = Date.now();
      if (now - _lastNetToast > 4000) {
        _lastNetToast = now;
        toast('网络断了，正在重连…', 'warn');
      }
    }
  };

  /* ---------------- 房主 tick ---------------- */

  function hostLoop() {
    if (!S || !window.SON || !netIsHost()) return;
    if (!window.SOM || typeof SOM.hostTick !== 'function') return;
    var prevPhase = S.phase;
    var prevGameNo = S.gameNo;
    var prevRound = S.round;
    var changed = false;
    try {
      var tickOpts = (SOM.isV2 && SOM.isV2(S))
        ? { graceMs: SOM.TIMEOUT_GRACE_MS || 1400 }
        : null;
      changed = tickOpts ? !!SOM.hostTick(S, Date.now(), tickOpts) : !!SOM.hostTick(S, Date.now());
    } catch (e) { changed = false; }
    if (!changed) return;
    recordClock(S);
    if (S.gameNo !== prevGameNo) {
      _histOpen = null;
      _guessMode = false;
      _draftQuestion = '';
    }
    if (S.round !== prevRound || S.gameNo !== prevGameNo) pruneRackStore();
    if (S.phase !== 'playing') {
      _guessMode = false;
      _draftQuestion = '';
    }
    if (prevGameNo !== S.gameNo || prevRound !== S.round || S.phase !== prevPhase) {
      // 换场/换局/换阶段时确保弹层不残留
      if (_layer.current === 'sheet') closeLayer();
    }
    if (S.phase !== prevPhase && S.phase === 'finished') {
      // 结束整场时不需要额外处理
    }
    renderGame();
    SWR.pushState();
  }

  /* ---------------- 事件处理 ---------------- */

  function trapTab(e) {
    var panel = _layer.panel;
    if (!_layer.current || !panel) return;
    var list = $all('button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])', panel);
    if (!list.length) { e.preventDefault(); return; }
    var first = list[0];
    var last = list[list.length - 1];
    var ae = document.activeElement;
    if (!panel.contains(ae)) {
      e.preventDefault();
      try { first.focus(); } catch (err) { /* ignore */ }
      return;
    }
    if (ae === panel) {
      e.preventDefault();
      try { (e.shiftKey ? last : first).focus(); } catch (err) { /* ignore */ }
      return;
    }
    if (e.shiftKey) {
      if (ae === first) { e.preventDefault(); try { last.focus(); } catch (err) { /* ignore */ } }
    } else if (ae === last) {
      e.preventDefault();
      try { first.focus(); } catch (err) { /* ignore */ }
    }
  }

  function onDocKey(e) {
    if (e.isComposing || e.keyCode === 229) return;
    var key = e.key || '';
    var t = e.target;
    if (key === 'Escape') {
      if (_layer.current) {
        e.preventDefault();
        closeLayer();
        return;
      }
      var qsEsc = document.getElementById('quickSheet');
      if (qsEsc && !qsEsc.hidden) {
        e.preventDefault();
        hideQuickSheet();
      }
      return;
    }
    if (key === 'Tab') {
      trapTab(e);
      return;
    }
    if (key === 'Enter' && t && t.id) {
      if (t.id === 'qInput') {
        if (!e.shiftKey) {
          e.preventDefault();
          sendQuestion();
        }
        return;
      }
      if (t.id === 'createName') {
        e.preventDefault();
        var b1 = $('#sheetPanel [data-act="create-submit"]');
        if (b1 && !b1.disabled) submitCreate(b1);
        return;
      }
      if (t.id === 'joinCode' || t.id === 'joinName') {
        e.preventDefault();
        var b2 = $('#sheetPanel [data-act="join-submit"]');
        if (b2 && !b2.disabled) submitJoin(b2);
        return;
      }
      if (t.id === 'copyFallbackInput') {
        e.preventDefault();
        return;
      }
    }
  }

  function onDocInput(e) {
    var t = e.target;
    if (!t) return;
    var id = t.id || '';
    if (t.classList && t.classList.contains('err')) t.classList.remove('err');
    if (id === 'qInput') {
      var v = t.value == null ? '' : String(t.value);
      if (charLen(v) > QUESTION_MAX) {
        v = charArr(v).slice(0, QUESTION_MAX).join('');
        t.value = v;
      }
      _draftQuestion = v;
      updateCharCount();
      return;
    }
    if (id === 'joinCode') {
      var d = String(t.value || '').replace(/\D/g, '').slice(0, 4);
      if (t.value !== d) t.value = d;
      var je = document.getElementById('joinErr');
      if (je) je.textContent = '';
      return;
    }
    if (id === 'joinName') {
      var je2 = document.getElementById('joinErr');
      if (je2) je2.textContent = '';
      return;
    }
    if (id === 'createName') {
      var ce = document.getElementById('createErr');
      if (ce) ce.textContent = '';
    }
  }

  function onDocChange(e) {
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var act = t.getAttribute('data-act');
    if (act === 'set-pack') {
      if (!_view || !_view.isHost) { paintWaiting(); return; }
      hostSetWaiting({ packId: String(t.value || '') });
      return;
    }
    if (act === 'set-next-pack') {
      if (!S || S.phase !== 'roundend' || !netIsHost()) { renderGame(); return; }
      if (!window.SOM || typeof SOM.setNextPack !== 'function') return;
      var r = SOM.setNextPack(S, String(t.value || ''));
      if (!r || !r.ok) { renderGame(); return; }
      if (r.changed) {
        renderGame();
        SWR.pushState();
      }
    }
  }

  function doGoHome() {
    var scr = appEl ? (appEl.dataset.screen || '') : '';
    if (scr.indexOf('status:') === 0) {
      doLeave();
      return;
    }
    var inRoom = false;
    try { inRoom = !!(window.SON && typeof SON.getSeat === 'function' && SON.getSeat() !== null); } catch (e) { inRoom = false; }
    if (inRoom) {
      leaveConfirm();
      return;
    }
    SWR.renderLanding();
  }

  function onDocClick(e) {
    var target = e.target;
    if (!target) return;
    if (target.closest) {
      var qs = document.getElementById('quickSheet');
      if (qs && !qs.hidden && !target.closest('#quickSheet') && !target.closest('#quickBtn')) hideQuickSheet();
    }
    var el = target.closest ? target.closest('[data-act]') : null;
    if (!el) return;
    var act = el.getAttribute('data-act');
    var disabled = !!(el.disabled || el.getAttribute('aria-disabled') === 'true');
    var i;
    switch (act) {
      case 'sheet-close':
        e.preventDefault();
        closeLayer();
        return;
      case 'confirm-ok':
        e.preventDefault();
        var cb = _confirmCb;
        closeLayer();
        if (typeof cb === 'function') {
          try { cb(); } catch (err) { /* ignore */ }
        }
        return;
      case 'confirm-cancel':
        e.preventDefault();
        closeLayer();
        return;
      case 'open-rules':
        e.preventDefault();
        SWR.showRules();
        return;
      case 'open-create':
        e.preventDefault();
        openCreate();
        return;
      case 'open-join':
        e.preventDefault();
        openJoin('');
        return;
      case 'create-submit':
        e.preventDefault();
        if (disabled) return;
        submitCreate(el);
        return;
      case 'join-submit':
        e.preventDefault();
        if (disabled) return;
        submitJoin(el);
        return;
      case 'copy-code':
        e.preventDefault();
        copyText(inviteURL(roomCode()));
        return;
      case 'share-link':
        e.preventDefault();
        shareInvite();
        return;
      case 'set-rounds':
        e.preventDefault();
        if (!_view || !_view.isHost) return;
        hostSetWaiting({ rounds: Number(el.getAttribute('data-v')) });
        return;
      case 'set-turn':
        e.preventDefault();
        if (!_view || !_view.isHost) return;
        hostSetWaiting({ turnTime: Number(el.getAttribute('data-v')) });
        return;
      case 'set-ask-mode':
        e.preventDefault();
        if (!_view || !_view.isHost) return;
        hostSetWaiting({ askMode: String(el.getAttribute('data-v') || 'voice') === 'text' ? 'text' : 'voice' });
        return;
      case 'toggle-life':
        e.preventDefault();
        if (!_view || !_view.isHost) return;
        var cur = normalizeSettings(_view.pending || {});
        hostSetWaiting({ lifeMode: !cur.lifeMode });
        return;
      case 'start-game':
        e.preventDefault();
        if (disabled) return;
        startGame();
        return;
      case 'leave-room':
        e.preventDefault();
        leaveConfirm();
        return;
      case 'toggle-quick':
        e.preventDefault();
        toggleQuickSheet();
        return;
      case 'chip-q':
        e.preventDefault();
        _draftQuestion = String(el.getAttribute('data-v') || '');
        hideQuickSheet();
        var qi = document.getElementById('qInput');
        if (qi) {
          qi.value = _draftQuestion;
          qi.classList.remove('err');
          try { qi.focus(); } catch (err) { /* ignore */ }
        }
        updateCharCount();
        return;
      case 'send-question':
        e.preventDefault();
        if (disabled) return;
        sendQuestion();
        return;
      case 'pass-turn':
        e.preventDefault();
        if (disabled) return;
        passTurn();
        return;
      case 'open-guess':
        e.preventDefault();
        toggleGuessMode();
        return;
      case 'confirm-guess':
        e.preventDefault();
        if (disabled) return;
        confirmGuess(el.getAttribute('data-w') || '');
        return;
      case 'answer':
        e.preventDefault();
        submitAnswer(el.getAttribute('data-v') || '');
        return;
      case 'rack-tile':
        e.preventDefault();
        toggleRackTile(el.getAttribute('data-w') || '');
        return;
      case 'rack-reset':
        e.preventDefault();
        if (disabled) return;
        rackReset();
        return;
      case 'ready':
        e.preventDefault();
        if (disabled) return;
        toggleReady();
        return;
      case 'next-round':
        e.preventDefault();
        nextRound();
        return;
      case 'end-match':
        e.preventDefault();
        endMatch();
        return;
      case 'toggle-hist':
        e.preventDefault();
        toggleHist(el.getAttribute('data-round'));
        return;
      case 'go-home':
        e.preventDefault();
        doGoHome();
        return;
      default:
        i = 0;
        return;
    }
  }

  function onOnline() {
    SWR.setNet(true, true);
    if (!S) return;
    var pushed = false;
    if (_outbox && pendingOutbox().length) {
      try { pushed = replayPendingOutbox(); } catch (e) { pushed = false; }
    }
    if (pushed) SWR.pushState();
    else if (_outbox && pendingOutbox().length) outboxTick();
    else if (netIsHost()) SWR.pushState();
  }
  function onOffline() { SWR.setNet(false, false); }

  function onVisible() {
    if (document.visibilityState === 'hidden') return;
    if (!S) return;
    try { recalibTimer(); } catch (e) { /* ignore */ }
    tickTimer();
    if (_outbox && pendingOutbox().length) outboxTick();
  }

  /* ---------------- 初始化 ---------------- */

  SWR.init = function () {
    if (_initDone) return;
    _initDone = true;
    appEl = document.getElementById('app');
    toastLayer = document.getElementById('toastLayer');
    sheetLayer = document.getElementById('sheetLayer');
    sheetPanel = document.getElementById('sheetPanel');
    modalLayer = document.getElementById('modalLayer');
    modalPanel = document.getElementById('modalPanel');
    revealLayer = document.getElementById('revealLayer');
    offlineBanner = document.getElementById('offlineBanner');

    _seenReveals = loadSeenReveals();
    var off = readLS(LS_TIMER);
    _timerOffset = (off != null && isFinite(Number(off))) ? Number(off) : 0;
    var hn = readLS(LS_TIMER_HN);
    _lastHostNow = (hn != null && isFinite(Number(hn))) ? Number(hn) : 0;

    // ?room=1234 直达加入弹层（只自动弹一次）
    try {
      var sp = new URLSearchParams(window.location.search || '');
      var rm = String(sp.get('room') || '').replace(/\D/g, '').slice(0, 4);
      if (rm.length === 4) _urlRoom = rm;
    } catch (e) { /* ignore */ }

    document.addEventListener('click', onDocClick, false);
    document.addEventListener('input', onDocInput, false);
    document.addEventListener('change', onDocChange, false);
    document.addEventListener('keydown', onDocKey, false);
    document.addEventListener('submit', function (e) { e.preventDefault(); }, false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', onVisible);
    window.addEventListener('resize', function () {
      var qs = document.getElementById('quickSheet');
      if (qs && !qs.hidden) positionQuickSheet();
    });

    if (navigator && navigator.onLine === false) _net = false;
    refreshNetUI();

    // 房主推进：600ms 一次
    window.setInterval(hostLoop, 600);
    // 倒计时：200ms 只更新环形/数字，不整页重绘
    window.setInterval(tickTimer, 200);
    // 发件箱：700ms 驱动重放、重试与过期回滚
    window.setInterval(outboxTick, 700);

    if (!hasSON()) {
      // 联机模块缺失：降级为首页（点击创建/加入时提示）
      SWR.renderLanding();
    } else {
      // 等 SON.tryRestore 决定首页或恢复房间；先不铺首页，避免闪一下
      // 兜底：若 4s 后仍没有任何界面（异常情况），强制铺首页
      window.setTimeout(function () {
        if (document.body.classList.contains('is-ready')) return;
        SWR.renderLanding();
      }, 4000);
    }
  };

})();
