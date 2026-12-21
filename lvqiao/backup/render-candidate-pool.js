/* =========================================================
   驴桥 · render.js
   界面控制器（window.LQR）：首页 / 等候室 / 对局 / 终局 / 规则
   依赖：window.LQG（规则引擎）、window.LQN（联机控制器）
   ========================================================= */
(function () {
  'use strict';

  var SWR = window.LQR = window.LQR || {};

  var LS_NAME = 'lvqiao-name';
  var LS_TIMER = 'lvqiao-timer';
  var LS_TIMER_HN = 'lvqiao-timer-hn';
  var LOW_MS = 5000;
  var HOST_LATE_MS = 6000;
  var MIN_SEATS = 3;
  var MAX_SEATS = 12;

  var S = null;
  var _view = null;
  var _roomCodeCache = '';
  var _mySeatCache = 0;
  var _net = true;
  var _lastNetToast = 0;
  var _lastSyncToast = 0;
  var _initDone = false;

  var _timerOffset = 0;
  var _lastHostNow = 0;

  var _layer = { current: null, panel: null, prevFocus: null, kind: '' };
  var _confirmCb = null;
  var _leaving = false;
  var _urlRoom = '';
  var _bootJoinUsed = false;
  var _waitSig = '';
  var _waitStructSig = '';
  var _lastScreen = '';
  var _lastGameNo = 0;
  var _lastPhase = '';

  var _draft = { key: '', story: '', cardId: '', guessCard: '', guessText: '' };

  var appEl = null;
  var toastLayer = null;
  var sheetLayer = null;
  var sheetPanel = null;
  var modalLayer = null;
  var modalPanel = null;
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
    try { return window.localStorage ? window.localStorage.getItem(key) : null; } catch (e) { return null; }
  }
  function writeLS(key, val) {
    try { if (window.localStorage) window.localStorage.setItem(key, val); } catch (e) { /* ignore */ }
  }
  function ico(name) {
    return '<svg style="width:18px;height:18px;flex:0 0 auto;vertical-align:-3px" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#ico-' + name + '"/></svg>';
  }
  function icoI(name, size) {
    var sz = size || 14;
    return '<svg style="width:' + sz + 'px;height:' + sz + 'px;flex:0 0 auto;vertical-align:-2px" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#ico-' + name + '"/></svg>';
  }
  function use(id, vb, cls) {
    return '<svg class="' + (cls || '') + '" viewBox="' + (vb || '0 0 24 24') + '" aria-hidden="true" focusable="false"><use href="#' + id + '"/></svg>';
  }
  function seatColor(i) {
    var cols = (window.LQG && LQG.SEAT_COLORS) || ['#D9534F', '#3F7FA6', '#4B8B5F', '#D6A23A', '#8A63B5', '#C9734B', '#4C8C87', '#8A6E52'];
    var n = Number(i) || 0;
    return cols[((n % cols.length) + cols.length) % cols.length];
  }
  function charArr(s) { return Array.from(String(s == null ? '' : s)); }
  function charLen(s) { return charArr(s).length; }
  function firstChar(name) {
    var c = charArr(String(name || '').trim());
    return c.length ? c[0] : '?';
  }
  function prefersReduced() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }
  function markReady() {
    try { document.body.classList.add('is-ready'); } catch (e) { /* ignore */ }
  }
  function getName() {
    var n = readLS(LS_NAME);
    return n ? String(n) : '';
  }
  function saveName(name) {
    writeLS(LS_NAME, String(name == null ? '' : name).trim());
  }

  function G() { return window.LQG || null; }
  function rulesetMeta(id) {
    var g = G();
    if (g && typeof g.rulesetMeta === 'function') return g.rulesetMeta(id);
    return { id: id || 'classic', name: '经典版', short: '经典', desc: '', modern: id === 'modern' };
  }
  function normalizeSettings(patch) {
    var g = G();
    if (g && typeof g.normalizeSettings === 'function') return g.normalizeSettings(patch);
    var p = patch && typeof patch === 'object' ? patch : {};
    return {
      ruleset: p.ruleset || 'classic',
      turnSeconds: Number(p.turnSeconds) || 0,
      guessPool: p.guessPool !== false
    };
  }
  function defaultSettings() {
    var g = G();
    return normalizeSettings((g && g.DEFAULT_SETTINGS) || {});
  }
  function validateName(raw) {
    var g = G();
    if (g && typeof g.validateName === 'function') return g.validateName(raw);
    var s = String(raw == null ? '' : raw).trim();
    return s ? { ok: true, name: s } : { ok: false, error: 'EMPTY' };
  }
  function cardZh(id) {
    var g = G();
    return (g && typeof g.cardZh === 'function') ? g.cardZh(id) : String(id || '');
  }
  function nameOf(Sx, seat) {
    var g = G();
    if (g && typeof g.nameOf === 'function') return g.nameOf(Sx, seat);
    return '座位 ' + (Number(seat) + 1);
  }
  function pileScore(Sx, seat) {
    var g = G();
    if (g && typeof g.pileScore === 'function') return g.pileScore(Sx, seat);
    return ((Sx && Sx.piles && Sx.piles[seat]) || []).length;
  }
  function pileStops(Sx, seat) {
    var g = G();
    if (g && typeof g.pileStops === 'function') return g.pileStops(Sx, seat);
    return 0;
  }

  /* ---------------- 联机读取（LQN 可缺失） ---------------- */

  function hasSON() { return !!(window.LQN && typeof window.LQN.getRoomView === 'function'); }
  function netIsHost() {
    try { return !!(window.LQN && LQN.isHost && LQN.isHost()); } catch (e) { return false; }
  }
  function mySeat() {
    try {
      if (window.LQN && LQN.getSeat) {
        var v = LQN.getSeat();
        if (typeof v === 'number' && v >= 0) return v;
      }
    } catch (e) { /* ignore */ }
    return _mySeatCache;
  }
  function roomCode() {
    try {
      if (window.LQN && LQN.getRoomView) {
        var v = LQN.getRoomView();
        if (v && v.code) return String(v.code);
      }
    } catch (e) { /* ignore */ }
    if (_view && _view.code) return String(_view.code);
    return _roomCodeCache || '';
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

  /* ---------------- 吐司 / 弹层 ---------------- */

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
      window.setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
    }, 2400);
  };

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
    if (legacyCopy(value)) { finish(true); return; }
    finish(false);
  }

  async function shareInvite() {
    var code = String((_view && _view.code) || roomCode() || '');
    if (!code) return;
    var url = inviteURL(code);
    var text = '来「驴桥」和我玩编故事记词游戏！房间号 ' + code;
    if (navigator.share) {
      try {
        await navigator.share({ title: '驴桥', text: text, url: url });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
        showCopySheet(url);
        return;
      }
    }
    copyText(url);
  }

  /* ---------------- 规则弹层 ---------------- */

  function rulesHTML() {
    return '<div class="sheet-head"><div><h2 class="sheet-title" id="modalTitle">驴桥 · 玩法规则<small>3~12 人 · 编故事记词</small></h2></div>' +
      '<button class="sheet-close" type="button" data-act="sheet-close" aria-label="关闭">' + ico('close') + '</button></div>' +
      '<div class="rules-body">' +
        '<div class="rule-hero">' + use('logo-felt', '0 0 120 120') +
          '<p>「驴桥」（Eselsbrücke）就是记忆口诀：用几个看似无关的词编一个忘不掉的小故事，过两轮再把这些词一个个回忆起来。想得起来的人拿牌，想不起来的人扣牌。</p></div>' +
        '<div class="rule-section"><h3>' + ico('flag') + '经典版（6 回合 · 4 色格）</h3><ul>' +
          '<li>开局每人牌堆底有 1 张基础牌。第 1~4 回合依次抽 <b>3 / 3 / 4 / 5</b> 张词卡，编成故事放进红 / 蓝 / 绿 / 黄格；第 5、6 回合不再讲新故事。</li>' +
          '<li>回忆：第 3 回合回忆红格（失手扣 1），第 4 回合蓝格（扣 2），第 5 回合绿格（扣 3），第 6 回合黄格（扣 4）。</li>' +
          '<li>讲故事者把该格词卡洗混，从他下家开始顺时针一人一张发完，多出的留在自己手里；从下家开始轮流说出<b>故事里的另一张词卡</b>（不能猜自己手里的）。</li>' +
          '<li>猜中得牌 1 张；猜错或放弃本轮出局并按颜色扣牌（先扣刚赢的牌，再从牌堆顶扣，翻到阻挡牌即停，阻挡牌也一并交出）。</li>' +
          '<li>一整轮回忆无人失手，讲故事者获得 1 张<b>阻挡牌</b>垫在牌堆顶（也算 1 分）。</li>' +
          '<li>6 回合结束，牌最多者胜；同分比阻挡牌数量。</li>' +
        '</ul></div>' +
        '<div class="rule-section"><h3>' + ico('star') + '首版（7 回合 · 5 色格 · 思考泡）</h3><ul>' +
          '<li>规则同经典版，但有 7 回合、红蓝绿黄紫 5 格，失手分别扣 <b>1 / 2 / 3 / 4 / 5</b> 张，讲故事的词数为 3 / 3 / 4 / 4 / 5。</li>' +
          '<li><b>思考泡：</b>轮到某人时，若场上只剩最后一张未说出的词卡、而且正好在你自己手里，则必须改猜桌中央思考泡上的牌。</li>' +
          '<li>猜中思考泡的牌归你，然后把你手中那张盖到思考泡上；猜错思考泡出局，也把你手中那张换上，并照常扣牌。</li>' +
        '</ul></div>' +
        '<div class="rule-section"><h3>' + ico('refresh') + '新版（叙事 + 回忆，不扣牌）</h3><ul>' +
          '<li>没有阻挡牌与扣牌。每人 6 张手牌，分为人数相同的若干轮。</li>' +
          '<li><b>叙事阶段：</b>首位玩家选 1 张手牌起头写一句，下家继续出 1 张接下去；3 人每人出 3 张，4~5 人每人出 2 张，6 人及以上每人出 1 张。故事完成后大家补满 6 张，首位玩家顺时针移交。</li>' +
          '<li><b>回忆阶段：</b>把所有写好的故事依次宣读；每个故事的词卡洗混发给在座玩家，从首位玩家开始顺时针说出该故事里的一张牌（不能说自己手里的）。</li>' +
          '<li>猜中得牌 1 张；猜错不扣牌，只是本次轮空。连续一整圈无人猜中则结束这个故事，剩余未猜出的牌弃掉；若剩余未猜出的牌全在轮到者手里，则直接归他。</li>' +
          '<li>所有故事回忆完后牌最多者胜，同分共同获胜。</li>' +
        '</ul></div>' +
        '<div class="rule-section"><h3>' + ico('question') + '数字版操作</h3><ul>' +
          '<li>作答方式（房间可设）：<b>点选候选词</b>（候选池为本局出现过的词，自己手里的牌会标出且不能选）或<b>手动输入</b>。</li>' +
          '<li>行动时限（房间可设）：不限时 / 15 / 30 / 60 秒；超时自动跳过或出牌。</li>' +
          '<li>3~12 人各自独立座位；离席玩家会被标记离席，轮到其行动时自动跳过；在座少于 3 人时本局结束。</li>' +
          '<li>刷新页面会自动回到座位并恢复对局；房主离开则房间解散。</li>' +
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
    return d - (Date.now() + _timerOffset);
  }
  function remainMs() {
    var r = rawRemain();
    return r == null ? null : Math.max(0, r);
  }
  function totalTurnMs() {
    var st = S && S.settings ? S.settings : defaultSettings();
    return (Number(st.turnSeconds) || 0) * 1000;
  }
  function recordClock(state) {
    if (!state) return;
    var h = Number(state.hostNow || state._ts || 0);
    if (!h) return;
    if (netIsHost()) { _lastHostNow = h; _timerOffset = 0; return; }
    if (_lastHostNow && h < _lastHostNow) return;
    if (h === _lastHostNow) return;
    _lastHostNow = h;
    var savedOff = readLS(LS_TIMER);
    var savedHn = readLS(LS_TIMER_HN);
    if (savedOff != null && savedHn != null && Number(savedHn) === h && isFinite(Number(savedOff))) {
      _timerOffset = Number(savedOff);
      return;
    }
    _timerOffset = h - Date.now();
    writeLS(LS_TIMER, String(_timerOffset));
    writeLS(LS_TIMER_HN, String(h));
  }
  function recalibTimer() {
    if (!S) return;
    if (netIsHost()) { _timerOffset = 0; return; }
    var h = Number(S.hostNow || S._ts || 0);
    if (!h) return;
    var savedOff = readLS(LS_TIMER);
    var savedHn = readLS(LS_TIMER_HN);
    if (savedOff != null && savedHn != null && Number(savedHn) === h && isFinite(Number(savedOff))) {
      _timerOffset = Number(savedOff);
      return;
    }
    _timerOffset = h - Date.now();
    writeLS(LS_TIMER, String(_timerOffset));
    writeLS(LS_TIMER_HN, String(h));
  }
  function updateTimers() {
    if (!S) return;
    var els = $all('.timer-pill[data-timer]');
    if (!els.length) return;
    var rem = remainMs();
    if (rem == null) return;
    var secs = Math.max(0, Math.ceil(rem / 1000));
    var low = rem <= LOW_MS;
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var num = $('.timer-num', el);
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

  /* ---------------- 首页 ---------------- */

  function landingHTML() {
    return '<div class="screen landing">' +
      '<div class="landing-top">' +
        '<button class="icon-btn" type="button" data-act="open-rules" aria-label="玩法规则">' + ico('help') + '<span>规则</span></button>' +
      '</div>' +
      '<section class="landing-hero">' +
        '<div class="hero-sun" aria-hidden="true"></div>' +
        use('logo-felt', '0 0 120 120', 'hero-badge') +
        '<h1 class="landing-title">驴桥</h1>' +
        '<div class="landing-en"><span>DONKEY</span> <span>BRIDGE</span></div>' +
        '<span class="landing-tag">' + ico('users') + '3~12 人 · 编故事记词</span>' +
        '<p class="landing-sub">抽几个词，编一段好记的小故事；过两轮再把这些词一个一个回忆出来。</p>' +
        '<div class="landing-cards" aria-hidden="true"><span class="lc">披萨</span><span class="lc">雨伞</span><span class="lc">月亮</span></div>' +
      '</section>' +
      '<div class="landing-actions">' +
        '<button class="btn btn-primary btn-lg" type="button" data-act="open-create">' + ico('users') + '创建房间</button>' +
        '<button class="btn btn-secondary btn-lg" type="button" data-act="open-join">' + ico('arrow') + '加入房间</button>' +
      '</div>' +
      '<div class="landing-steps">' +
        '<div class="step-mini"><b>编故事</b><span>用隐藏词卡串成故事</span></div>' +
        '<div class="step-mini"><b>记词卡</b><span>听故事记住关键词</span></div>' +
        '<div class="step-mini"><b>抢回忆</b><span>猜出别人手里的词</span></div>' +
      '</div>' +
      '<div class="landing-foot">三种官方规则可选 · 无语音，用文字或开黑语音</div>' +
    '</div>';
  }

  SWR.renderLanding = function () {
    S = null;
    _view = null;
    _draft = { key: '', story: '', cardId: '', guessCard: '', guessText: '' };
    _waitSig = '';
    _waitStructSig = '';
    _lastScreen = 'landing';
    _lastGameNo = 0;
    _lastPhase = '';
    closeLayer(true);
    if (appEl) {
      appEl.dataset.screen = 'landing';
      appEl.innerHTML = landingHTML();
    }
    markReady();
    if (_urlRoom && !_bootJoinUsed) {
      var r = _urlRoom;
      _urlRoom = '';
      _bootJoinUsed = true;
      try { window.history.replaceState(null, '', window.location.pathname + window.location.hash); } catch (e) { /* ignore */ }
      openJoin(r);
    }
  };

  /* ---------------- 创建 / 加入房间弹层 ---------------- */

  function showErr(el, msg) { if (el) el.textContent = msg || ''; }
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
        '<div><h2 class="sheet-title" id="sheetTitle">创建房间<small>规则、时限、作答方式在等候室设置</small></h2></div>' +
        '<button class="sheet-close" type="button" data-act="sheet-close" aria-label="关闭">' + ico('close') + '</button>' +
      '</div>' +
      '<div class="sheet-body">' +
        '<label class="field"><span class="field-label">你的昵称</span>' +
          '<input class="input" id="createName" type="text" maxlength="12" autocomplete="nickname" placeholder="1~12 个字" value="' + esc(name) + '"></label>' +
        '<p class="form-note">创建后把 4 位房间号发给朋友，3~12 人都能加入；经典版 / 首版 / 新版的规则与设置由房主在等候室选择。</p>' +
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
    var v = validateName(nameEl ? nameEl.value : '');
    if (!v.ok) {
      if (nameEl) { nameEl.classList.add('err'); try { nameEl.focus(); } catch (e) { /* ignore */ } }
      showErr(errEl, v.error === 'TOO_LONG' ? '昵称最多 12 个字哦' : '先给自己起个昵称吧');
      return;
    }
    if (nameEl) nameEl.classList.remove('err');
    saveName(v.name);
    if (!hasSON() || typeof LQN.createRoom !== 'function') {
      showErr(errEl, '联机模块还没准备好，刷新页面再试');
      return;
    }
    showErr(errEl, '');
    busy(btn, true, '正在创建房间…');
    try {
      _leaving = false;
      await LQN.createRoom({ name: v.name, pending: defaultSettings() });
      closeLayer();
      toast('房间开好了，把房间号发给朋友', 'ok');
      if (appEl && appEl.dataset.screen !== 'waiting') {
        try {
          var vw = LQN.getRoomView ? LQN.getRoomView() : null;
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
      if (code.length === 4) {
        var n = $('#joinName', panel);
        if (!n || n.value) return;
      }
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
    if (!hasSON() || typeof LQN.joinRoom !== 'function') {
      showErr(errEl, '联机模块还没准备好，刷新页面再试');
      return;
    }
    showErr(errEl, '');
    busy(btn, true, '正在加入房间…');
    try {
      _leaving = false;
      await LQN.joinRoom({ code: code, name: v.name });
      closeLayer();
      toast('进房间啦', 'ok');
    } catch (err) {
      busy(btn, false);
      showErr(errEl, netErrorText(err, '加入失败，检查房间号再试'));
    }
  }

  /* ---------------- 等候室 ---------------- */

  function hostHintText(count, can) {
    if (can) return '人齐了！点上面按钮开局（3~12 人，人多也能玩）。';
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

  function waitingSettingsHTML(v) {
    var st = normalizeSettings(v.pending || {});
    var meta = rulesetMeta(st.ruleset);
    if (!v.isHost) {
      return '<section class="card settings-card">' +
        '<div class="section-title">对局设置 <span class="st-count">房主可改</span></div>' +
        '<div class="setting-row"><span class="setting-label">' + ico('star') + '规则版本</span><span class="setting-value">' + esc(meta.name) + '</span></div>' +
        '<div class="setting-row"><span class="setting-label">' + ico('clock') + '行动时限</span><span class="setting-value">' + (st.turnSeconds > 0 ? esc(st.turnSeconds) + ' 秒' : '不限时') + '</span></div>' +
        '<div class="setting-row"><span class="setting-label">' + ico('question') + '作答方式</span><span class="setting-value">' + (st.guessPool ? '点选候选词' : '手动输入') + '</span></div>' +
        '<p class="setting-hint">' + esc(meta.desc) + '。由房主统一设置，开局后自动同步。</p></section>';
    }
    var order = (window.LQG && LQG.RULESET_ORDER) || ['classic', 'first', 'modern'];
    var rsBtns = order.map(function (id) {
      var m = rulesetMeta(id);
      return '<button class="ruleset-opt" type="button" data-act="set-ruleset" data-v="' + esc(id) + '" aria-pressed="' + (st.ruleset === id ? 'true' : 'false') + '">' +
        '<b>' + esc(m.name) + '</b><span>' + esc(m.desc) + '</span></button>';
    }).join('');
    var turnOpts = (window.LQG && LQG.TURN_OPTIONS) || [0, 15, 30, 60];
    var turnBtns = turnOpts.map(function (n) {
      return '<button class="chip-opt" type="button" data-act="set-turn" data-v="' + n + '" aria-pressed="' + (st.turnSeconds === n ? 'true' : 'false') + '">' +
        (n > 0 ? n + ' 秒' : '不限时') + '</button>';
    }).join('');
    return '<section class="card settings-card">' +
      '<div class="section-title">对局设置 <span class="st-count">房主</span></div>' +
      '<div class="setting-col"><div class="setting-label">' + ico('star') + '规则版本</div><div class="ruleset-grid">' + rsBtns + '</div></div>' +
      '<div class="setting-col"><div class="setting-label">' + ico('clock') + '行动时限</div><div class="settings-chips">' + turnBtns + '</div></div>' +
      '<div class="setting-row"><span class="setting-label">' + ico('question') + '作答方式</span>' +
        '<button class="chip-opt" type="button" id="poolToggle" data-act="toggle-pool" aria-pressed="' + (st.guessPool ? 'true' : 'false') + '">' +
          (st.guessPool ? '点选候选词' : '手动输入') + '</button></div>' +
      '<p class="setting-hint" id="rulesetHint">' + esc(meta.desc) + '。行动时限对该阶段当前行动者生效；作答方式影响回忆阶段猜词操作。</p></section>';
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
    var meta = rulesetMeta(st.ruleset);
    return '<span class="chip chip-soft">' + esc(meta.name) + '</span>' +
      '<span class="chip chip-soft">' + (st.turnSeconds > 0 ? esc(st.turnSeconds) + ' 秒 / 步' : '不限时') + '</span>' +
      '<span class="chip chip-soft">' + (st.guessPool ? '点选候选词' : '手动输入') + '</span>';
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
            '<span class="chip chip-soft">' + count + ' / ' + MAX_SEATS + ' 人</span>' +
          '</div>' +
          '<div class="hud-right">' + netChipHTML() +
            '<button class="icon-btn" type="button" data-act="open-rules" aria-label="玩法规则">' + ico('help') + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="hud-row"><div class="hud-left" id="waitChips">' + waitChipsHTML(st) + '</div></div>' +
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
        '<div class="seat-grid">' + waitingSeatsHTML(v) + '</div>' +
        '<p class="setting-hint">' + MIN_SEATS + ' 人即可开局，最多 ' + MAX_SEATS + ' 人；昵称可以重复，看座位认人。</p>' +
      '</section>' +
      '<div id="waitingSettings">' + waitingSettingsHTML(v) + '</div>' +
      '<div class="voice-note">' + ico('question') + '<span>平台无语音：编故事用文字，回忆阶段点选词卡或手动输入。</span></div>' +
      waitingFooterHTML(v) +
      '<p class="net-note">4 位房间号 · 朋友输入即可加入</p>' +
    '</div>';
  }

  function waitSignature(v) {
    var seats = (v.seats || []).map(function (s) { return s.seatIndex + ':' + s.name; }).join(',');
    var p = normalizeSettings(v.pending || {});
    return [v.code, v.seat, v.isHost ? 1 : 0, v.canStart ? 1 : 0, v.status, seats,
      p.ruleset, p.turnSeconds, p.guessPool ? 1 : 0].join('|');
  }
  function waitStructSignature(v) {
    var seats = (v.seats || []).map(function (s) { return s.seatIndex + ':' + s.name; }).join(',');
    return [v.code, v.seat, v.isHost ? 1 : 0, v.canStart ? 1 : 0, v.status, seats].join('|');
  }

  function patchWaitingSettings(view) {
    var st = normalizeSettings(view.pending || {});
    var chips = document.getElementById('waitChips');
    if (chips) chips.innerHTML = waitChipsHTML(st);
    var box = document.getElementById('waitingSettings');
    if (box) box.innerHTML = waitingSettingsHTML(view);
    paintWaiting();
  }

  function paintWaiting() {
    if (!_view || !appEl || appEl.dataset.screen !== 'waiting') return;
    var v = _view;
    var st = normalizeSettings(v.pending || {});
    $all('[data-act="set-ruleset"]', appEl).forEach(function (el) {
      el.setAttribute('aria-pressed', el.dataset.v === st.ruleset ? 'true' : 'false');
    });
    $all('[data-act="set-turn"]', appEl).forEach(function (el) {
      el.setAttribute('aria-pressed', Number(el.dataset.v) === st.turnSeconds ? 'true' : 'false');
    });
    var pool = document.getElementById('poolToggle');
    if (pool) {
      pool.setAttribute('aria-pressed', st.guessPool ? 'true' : 'false');
      pool.textContent = st.guessPool ? '点选候选词' : '手动输入';
    }
    var hint = document.getElementById('rulesetHint');
    if (hint) hint.textContent = rulesetMeta(st.ruleset).desc + '。行动时限对该阶段当前行动者生效；作答方式影响回忆阶段猜词操作。';
    var btn = document.getElementById('startBtn');
    if (btn) {
      var can = !!v.canStart;
      btn.disabled = !can;
      btn.innerHTML = '开始游戏！' + (can ? ico('arrow') : '');
    }
    var h = document.getElementById('hostHintText');
    if (h) h.textContent = hostHintText((v.seats || []).length, !!v.canStart);
    refreshNetUI();
  }

  SWR.renderWaiting = function (view) {
    if (!view) return;
    if (S && S.phase) return;
    if (view.status && view.status !== 'waiting' && S) return;
    _view = view;
    S = null;
    _draft = { key: '', story: '', cardId: '', guessCard: '', guessText: '' };
    if (typeof view.seat === 'number') _mySeatCache = view.seat;
    if (view.code) _roomCodeCache = String(view.code);
    var sig = waitSignature(view);
    var ssig = waitStructSignature(view);
    if (!appEl) { markReady(); return; }
    if (ssig !== _waitStructSig || appEl.dataset.screen !== 'waiting') {
      _waitSig = sig;
      _waitStructSig = ssig;
      _lastScreen = 'waiting';
      appEl.dataset.screen = 'waiting';
      appEl.innerHTML = waitingHTML(view);
      try { window.scrollTo(0, 0); } catch (e) { /* ignore */ }
    } else if (sig !== _waitSig) {
      _waitSig = sig;
      patchWaitingSettings(view);
    } else {
      refreshNetUI();
    }
    markReady();
  };

  function hostSetWaiting(patch) {
    if (!_view || !_view.isHost || !hasSON() || typeof LQN.setWaiting !== 'function') return;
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
        var fresh = LQN.getRoomView ? LQN.getRoomView() : null;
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
      var r = LQN.setWaiting(snap);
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
    if (!G() || typeof LQG.createState !== 'function') { toast('游戏模块还没加载好，刷新试试', 'warn'); return; }
    var map = {};
    var maxIdx = 0;
    seats.forEach(function (s) { map[s.seatIndex] = s.name; if (s.seatIndex > maxIdx) maxIdx = s.seatIndex; });
    var names = [];
    for (var i = 0; i <= maxIdx; i++) names.push(map[i] || ('玩家' + (i + 1)));
    var ghosts = [];
    for (var g = 0; g <= maxIdx; g++) if (!(g in map)) ghosts.push(g);
    var settings = normalizeSettings(_view.pending || {});
    var st = null;
    try {
      st = LQG.createState({
        settings: settings, seatNames: names, departed: ghosts,
        now: Date.now(), rng: Math.random
      });
    } catch (e) {
      toast('开局失败，请刷新重试', 'warn');
      return;
    }
    if (!st) {
      toast('当前在座不足 ' + MIN_SEATS + ' 人，无法开局', 'warn');
      return;
    }
    _mySeatCache = typeof _view.seat === 'number' ? _view.seat : 0;
    _draft = { key: '', story: '', cardId: '', guessCard: '', guessText: '' };
    var btn = document.getElementById('startBtn');
    if (btn) busy(btn, true, '正在开局…');
    try {
      var ok = await LQN.startGame(st);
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
    closeLayer(true);
    renderGame();
  }

  function leaveConfirm() {
    var hosting = netIsHost();
    var inPlaying = !!(S && S.phase === 'playing');
    if (hosting) {
      showConfirm('解散房间？', '你是房主，离开后房间会解散' + (inPlaying ? '，本局直接结束' : '') + '，其他玩家会被请回首页。', '解散并离开', doLeave);
    } else {
      showConfirm('离开房间？', inPlaying ? '你会退出本局：轮到你的行动会自动跳过，本局不能再猜词或出牌。' : '你会退出房间，回首页可以重新创建或加入。', '离开房间', doLeave);
    }
  }

  function doLeave() {
    var inRoom = false;
    try { inRoom = !!(window.LQN && typeof LQN.getSeat === 'function' && LQN.getSeat() !== null); } catch (e) { inRoom = false; }
    _leaving = inRoom;
    var pending = null;
    try { if (inRoom && typeof LQN.leave === 'function') pending = LQN.leave(); } catch (e) { /* ignore */ }
    SWR.renderLanding();
    if (pending && typeof pending.catch === 'function') pending.catch(function () { /* ignore */ });
  }

  /* ---------------- 对局渲染辅助 ---------------- */

  function pendingKey(st) {
    if (!st || !st.pending) return '';
    var p = st.pending;
    return [st.gameNo || 1, p.nonce == null ? '' : p.nonce, p.kind || '', p.seat == null ? '' : p.seat].join(':');
  }
  function syncDraft(reset) {
    var pk = pendingKey(S);
    if (reset || _draft.key !== pk) {
      _draft = { key: pk, story: '', cardId: '', guessCard: '', guessText: '' };
    }
  }

  function timerPillHTML() {
    if (!S || S.phase !== 'playing' || S.deadline == null) return '';
    var rem = remainMs();
    if (rem == null) return '';
    var secs = Math.max(0, Math.ceil(rem / 1000));
    return '<span class="timer-pill' + (rem <= LOW_MS ? ' is-low' : '') + '" data-timer aria-label="剩余 ' + secs + ' 秒">' +
      '<span class="timer-ico">⏱</span><b class="timer-num">' + secs + '</b><span>s</span></span>';
  }

  function wordChip(id) {
    return '<span class="word-chip">' + esc(cardZh(id)) + '</span>';
  }

  function ownHeldCards(recall, seat) {
    var out = [];
    if (!recall || !recall.holders) return out;
    var named = recall.named || [];
    var outArr = recall.out || [];
    (recall.cards || []).forEach(function (id) {
      if (recall.holders[id] === seat && named.indexOf(id) < 0 && outArr.indexOf(id) < 0) out.push(id);
    });
    return out;
  }

  function guessCandidates(st, seat) {
    var recall = st.recall || {};
    var named = recall.named || [];
    var outArr = recall.out || [];
    var seen = st.seen || [];
    var res = [];
    var map = {};
    for (var i = 0; i < seen.length; i++) {
      var id = seen[i];
      if (!id || map[id]) continue;
      map[id] = 1;
      if (named.indexOf(id) >= 0 || outArr.indexOf(id) >= 0) continue;
      res.push(id);
    }
    return res;
  }

  function journalText(e) {
    if (!e) return '';
    var nm = function (s) { return nameOf(S, s); };
    switch (e.kind) {
      case 'story': return nm(e.seat) + ' 为' + (e.fieldLabel || '') + '讲了故事';
      case 'skipStory': return nm(e.seat) + ' 跳过了' + (e.fieldLabel || '') + '的故事';
      case 'recallStart': return '开始回忆' + (e.fieldLabel || '故事') + '（共 ' + (e.count || 0) + ' 张词卡）';
      case 'guessOk': return nm(e.seat) + ' 猜中了「' + (e.card || '') + '」';
      case 'guessWrong': return nm(e.seat) + ' 猜错' + (e.bubble ? '思考泡' : '') + (e.word ? '「' + e.word + '」' : '') + '，失手';
      case 'penalty': return nm(e.seat) + ' 扣 ' + (e.penalty || 0) + ' 张牌';
      case 'bubbleWin': return nm(e.seat) + ' 猜中思考泡「' + (e.card || '') + '」，换上新牌';
      case 'bubbleFail': return nm(e.seat) + ' 猜错思考泡，扣 ' + (e.penalty || 0) + ' 张牌，换上新牌';
      case 'pass': return nm(e.seat) + ' 放弃了猜测';
      case 'timeout': return nm(e.seat) + ' 行动超时';
      case 'recallEnd': return '回忆结束' + (e.stop ? '，无人失手获得阻挡牌' : '');
      case 'recallStuck': return '只剩 ' + nm(e.seat) + ' 手里的牌，回忆结束';
      case 'storyStartModern': return '第 ' + (e.round || '') + ' 轮叙事开始';
      case 'narrateLine': return nm(e.seat) + ' 续写：' + (e.text || '');
      case 'storyDoneModern': return '第 ' + (e.round || '') + ' 轮故事完成';
      case 'modernRecallStart': return '开始回忆第 ' + (e.storyRound || '') + ' 个故事';
      case 'autoAward': return nm(e.seat) + ' 收下剩余 ' + ((e.cards || []).length) + ' 张牌';
      case 'modernRecallEnd': return '第 ' + (e.storyRound || '') + ' 个故事回忆结束';
      case 'departed': return nm(e.seat) + ' 离开了游戏';
      case 'finish': return '本局结束';
      default: return '';
    }
  }

  function journalHTML() {
    var list = (S.journal || []).slice(-8).reverse();
    var rows = [];
    for (var i = 0; i < list.length; i++) {
      var txt = journalText(list[i]);
      if (txt) rows.push('<li>' + esc(txt) + '</li>');
    }
    if (!rows.length) return '';
    return '<section class="card journal-card">' +
      '<div class="section-title">最近动态</div>' +
      '<ul class="journal-list">' + rows.join('') + '</ul>' +
      '</section>';
  }

  function boardHTML() {
    var n = (S.seatNames || []).length;
    var defs = S.fieldDefs || [];
    var targetSeat = -1, targetField = -1;
    if (S.recall) { targetSeat = S.recall.storySeat; targetField = S.recall.field; }
    else if (S.pending && S.pending.kind === 'tellStory') { targetSeat = S.pending.seat; targetField = S.pending.field; }
    var rows = '';
    for (var seat = 0; seat < n; seat++) {
      var color = seatColor(seat);
      var departed = (S.departed || []).indexOf(seat) >= 0;
      var cells = '';
      for (var f = 0; f < defs.length; f++) {
        var def = defs[f];
        var story = S.board && S.board[seat] ? S.board[seat][f] : null;
        var cls = 'bf-cell';
        if (story) cls += ' has';
        if (story && story.resolved) cls += ' done';
        if (seat === targetSeat && f === targetField) cls += ' is-target';
        cells += '<div class="' + cls + '" style="--fc:' + esc(def.color) + '">' +
          '<div class="bf-top"><span class="bf-label">' + esc(def.name) + '</span>' +
            (story && story.resolved ? '<span class="bf-ok">✓</span>' : '') +
          '</div>' +
          (story
            ? '<div class="bf-text" title="' + esc(story.text) + '">' + esc(story.text) + '</div>'
            : '<div class="bf-empty">' + ((seat === targetSeat && f === targetField && !S.recall) ? '待编' : '—') + '</div>') +
          (story && story.stop ? '<span class="bf-stop">阻挡</span>' : '') +
          '</div>';
      }
      var sc = pileScore(S, seat);
      var stp = pileStops(S, seat);
      rows += '<div class="board-row' + (departed ? ' is-out' : '') + '" style="--seat:' + color + '">' +
        '<div class="board-seat">' +
          '<span class="seat-avatar sm">' + esc(firstChar(nameOf(S, seat))) + '</span>' +
          '<div class="board-who"><b>' + esc(nameOf(S, seat)) + (departed ? '<em>离席</em>' : '') + '</b>' +
            '<span class="board-score">牌 ' + sc + (stp ? ' · 阻挡 ' + stp : '') + '</span></div>' +
        '</div>' +
        '<div class="board-fields" style="--cols:' + Math.max(1, defs.length) + '">' + cells + '</div>' +
        '</div>';
    }
    return '<section class="card board-card">' +
      '<div class="section-title">故事板 <span class="st-count">' + esc(rulesetMeta(S.ruleset).short) + '</span></div>' +
      '<div class="board-list">' + rows + '</div>' +
      '</section>';
  }

  function modernStoriesHTML() {
    var stories = S.storiesModern || [];
    if (!stories.length) return '';
    var rows = '';
    for (var i = 0; i < stories.length; i++) {
      var st = stories[i];
      var lines = (st.lines || []).map(function (l) {
        return '<span class="story-line"><b>' + esc(l.name || nameOf(S, l.seat)) + '</b>' + esc(l.text) + '</span>';
      }).join('');
      rows += '<div class="mstory"><div class="mstory-head">故事 ' + (i + 1) +
        (st.resolved ? '<span class="mstory-done">✓ 已回忆</span>' : '') + '</div>' +
        '<div class="mstory-lines">' + lines + '</div></div>';
    }
    return '<section class="card mstories-card">' +
      '<div class="section-title">故事集 <span class="st-count">' + stories.length + ' / ' + (S.rounds || 0) + '</span></div>' +
      '<div class="mstory-list">' + rows + '</div></section>';
  }

  function recallPanelHTML() {
    var recall = S.recall;
    if (!recall) return '';
    var modern = recall.mode === 'modern';
    var my = mySeat();
    var named = recall.named || [];
    var cards = recall.cards || [];
    var total = cards.length;
    var title = modern
      ? ('第 ' + recall.round + ' / ' + S.rounds + ' 轮 · 回忆故事 ' + (recall.storyRound || recall.round))
      : ('第 ' + recall.round + ' / ' + S.rounds + ' 回合 · 回忆' + (recall.fieldLabel || '故事'));
    var pen = modern ? 0 : (Number(S.penalties && S.penalties[recall.field]) || 1);
    var body = '';
    if (modern) {
      var lines = (recall.lines || []).map(function (l) {
        return '<div class="recall-line"><b>' + esc(l.name || nameOf(S, l.seat)) + '</b><span>' + esc(l.text) + '</span></div>';
      }).join('');
      body = '<div class="recall-story">' + (lines || '<p class="hint">（无故事文本）</p>') + '</div>';
    } else {
      body = '<div class="recall-story"><p class="recall-text">' + esc(recall.text || '（无故事文本）') + '</p></div>';
    }
    var namedChips = named.length
      ? named.map(function (id) { return '<span class="word-chip ok">' + esc(cardZh(id)) + '</span>'; }).join('')
      : '<span class="hint">还没有人猜出词卡</span>';
    var failed = Object.keys(recall.failed || {}).filter(function (k) { return recall.failed[k]; });
    var failedHTML = (!modern && failed.length)
      ? '<div class="recall-failed">本轮已失手：' + failed.map(function (s) {
          return '<span class="fail-chip">' + esc(nameOf(S, Number(s))) + '</span>';
        }).join('') + '</div>'
      : '';
    var own = ownHeldCards(recall, my);
    var ownHTML = own.length
      ? '<div class="own-hold"><span class="own-label">你手里的牌（不能猜）</span>' +
          own.map(function (id) { return '<span class="word-chip held">' + esc(cardZh(id)) + '</span>'; }).join('') +
        '</div>'
      : '';
    var bubbleHTML = '';
    if (S.ruleset === 'first' && S.bubbleCard) {
      if (recall.bubble && recall.bubbleCard) {
        bubbleHTML = '<div class="bubble-box is-live"><span class="bubble-label">思考泡</span>' +
          '<span class="bubble-note">只剩猜者手上的牌未命名，需猜出思考泡上那张盖着的牌</span></div>';
      } else {
        bubbleHTML = '<div class="bubble-box"><span class="bubble-label">思考泡</span><span class="hint">暗置 · 剩最后一张在猜者手里时需改猜思考泡</span></div>';
      }
    }
    return '<section class="card recall-card">' +
      '<div class="section-title">' + esc(title) + (modern ? '' : '<span class="st-count">失手扣 ' + pen + ' 张</span>') + '</div>' +
      body +
      '<div class="recall-meta">' +
        '<span class="chip chip-soft">已猜出 ' + named.length + ' / ' + total + '</span>' +
        (modern ? '<span class="chip chip-soft">轮到：' + esc(recall.turnSeat != null ? nameOf(S, recall.turnSeat) : '—') + '</span>'
          : '') +
      '</div>' +
      '<div class="recall-named">' + namedChips + '</div>' +
      failedHTML + ownHTML + bubbleHTML +
      '</section>';
  }

  function actionWaitHTML(title, detail) {
    return '<section class="card action-card is-waiting">' +
      '<div class="action-head"><div><span class="eyebrow">等待其他玩家</span><h2 class="action-title">' + esc(title) + '</h2></div></div>' +
      (detail ? '<p class="action-note">' + esc(detail) + '</p>' : '') +
      '<div class="wait-bar" aria-hidden="true"><i></i><i></i><i></i></div>' +
      '</section>';
  }

  function tellStoryFormHTML(p) {
    var cards = p.cards || [];
    var words = cards.map(function (id) { return wordChip(id); }).join('');
    return '<section class="card action-card">' +
      '<div class="action-head"><div>' +
        '<span class="eyebrow">轮到你了 · ' + esc(p.fieldLabel || '') + (p.round ? ' · 第 ' + p.round + ' 回合' : '') + '</span>' +
        '<h2 class="action-title">用这些词编个故事</h2>' +
      '</div></div>' +
      '<div class="word-box">' + words + '</div>' +
      '<textarea id="storyInput" class="textarea" maxlength="240" rows="4" placeholder="把上面的词串成一段好记的故事（最多 240 字）">' + esc(_draft.story) + '</textarea>' +
      '<div class="form-row"><span class="form-hint">别人只会听到故事文字，看不到词卡；回忆时词卡会被洗混发下去</span>' +
        '<span class="char-count" id="storyCount">' + charLen(_draft.story) + '/240</span></div>' +
      '<button class="btn btn-primary btn-lg btn-block" type="button" data-act="submit-story">提交故事' + ico('arrow') + '</button>' +
      '</section>';
  }

  function playCardFormHTML(p) {
    var my = mySeat();
    var hand = (S.hands && S.hands[my]) || [];
    var inStory = (S.narr && S.narr.cards) || [];
    var cards = hand.map(function (id) {
      var dis = inStory.indexOf(id) >= 0 ? ' disabled' : '';
      var sel = _draft.cardId === id ? ' is-sel' : '';
      return '<button class="word-card' + sel + '" type="button" data-act="pick-card" data-v="' + esc(id) + '"' + dis + '>' +
        esc(cardZh(id)) + '</button>';
    }).join('');
    return '<section class="card action-card">' +
      '<div class="action-head"><div>' +
        '<span class="eyebrow">轮到你了 · 第 ' + esc(p.round || S.round) + ' 轮叙事' + (p.step ? ' · ' + p.step + '/' + p.total : '') + '</span>' +
        '<h2 class="action-title">选一张手牌，接着讲故事</h2>' +
      '</div></div>' +
      '<div class="hand-grid">' + (cards || '<span class="hint">手牌已空</span>') + '</div>' +
      '<textarea id="storyInput" class="textarea" maxlength="240" rows="3" placeholder="用选中的词接上一两句话（最多 240 字）">' + esc(_draft.story) + '</textarea>' +
      '<div class="form-row"><span class="form-hint">打出的词会进入故事，之后大家要把它回忆出来</span>' +
        '<span class="char-count" id="storyCount">' + charLen(_draft.story) + '/240</span></div>' +
      '<button class="btn btn-primary btn-lg btn-block" type="button" data-act="submit-card">打出这张词卡' + ico('arrow') + '</button>' +
      '</section>';
  }

  function guessFormHTML(p) {
    var modern = S.ruleset === 'modern';
    var bubble = !!p.bubble;
    var poolOn = !(S.settings && S.settings.guessPool === false);
    var my = mySeat();
    var recall = S.recall || {};
    var pen = modern ? 0 : (Number(S.penalties && S.penalties[recall.field]) || 1);
    var note;
    if (bubble) note = '场上只剩你手上的牌未命名，按规则必须猜思考泡上的词；猜错仍照常扣 ' + pen + ' 张牌。';
    else if (modern) note = '说出这个故事里的一张牌（不能猜自己手里的）；猜中得 1 张牌，猜错不扣牌，连续一整圈无人猜中则故事结束。';
    else note = '说出这个故事里的另一张牌（不能猜自己手里的）；猜错或放弃扣 ' + pen + ' 张牌并失去本轮资格。';
    var field = '';
    if (bubble) {
      if (poolOn) {
        var candsB = guessCandidates(S, my);
        var ownB = {};
        ownHeldCards(recall, my).forEach(function (id) { ownB[id] = 1; });
        var btnsB = candsB.map(function (id) {
          var mine = !!ownB[id];
          var sel = _draft.guessCard === id ? ' is-sel' : '';
          return '<button class="guess-word' + sel + (mine ? ' is-own' : '') + '" type="button" data-act="pick-guess" data-v="' + esc(id) + '"' + (mine ? ' disabled' : '') + ' title="' + (mine ? '你手里的牌，不能猜' : '') + '">' +
            esc(cardZh(id)) + (mine ? '<em>你的牌</em>' : '') + '</button>';
        }).join('');
        field = '<div class="guess-pool is-bubble">' + (btnsB || '<span class="hint">候选词为空，可点下方放弃</span>') + '</div>';
      } else {
        field = '<input id="guessInput" class="input" type="text" maxlength="40" autocomplete="off" placeholder="输入思考泡上的词（本局出现过的词）" value="' + esc(_draft.guessText) + '">';
      }
    } else if (poolOn) {
      var cands = guessCandidates(S, my);
      var ownHeld = {};
      ownHeldCards(recall, my).forEach(function (id) { ownHeld[id] = 1; });
      var btns = cands.map(function (id) {
        var mine = !!ownHeld[id];
        var sel = _draft.guessCard === id ? ' is-sel' : '';
        return '<button class="guess-word' + sel + (mine ? ' is-own' : '') + '" type="button" data-act="pick-guess" data-v="' + esc(id) + '"' + (mine ? ' disabled' : '') + ' title="' + (mine ? '你手里的牌，不能猜' : '') + '">' +
          esc(cardZh(id)) + (mine ? '<em>你的牌</em>' : '') + '</button>';
      }).join('');
      field = '<div class="guess-pool">' + (btns || '<span class="hint">候选词为空，可点下方放弃</span>') + '</div>';
    } else {
      field = '<input id="guessInput" class="input" type="text" maxlength="40" autocomplete="off" placeholder="输入你记得的词（本局出现过的词）" value="' + esc(_draft.guessText) + '">';
    }
    var confirmDisabled = (poolOn && !_draft.guessCard) ? ' disabled' : '';
    var passLabel = modern ? '跳过这次猜测' : (bubble ? '放弃（扣 ' + pen + ' 张）' : '想不起来，放弃（扣 ' + pen + ' 张）');
    return '<section class="card action-card">' +
      '<div class="action-head"><div>' +
        '<span class="eyebrow">轮到你了 · 猜词</span>' +
        '<h2 class="action-title">' + (bubble ? '只有思考泡可以猜了！' : '说出故事里的词') + '</h2>' +
      '</div></div>' +
      '<p class="action-note">' + esc(note) + '</p>' +
      field +
      '<div class="action-btns">' +
        '<button class="btn btn-primary btn-lg" type="button" id="guessConfirm" data-act="submit-guess"' + confirmDisabled + '>猜这个词！' + ico('arrow') + '</button>' +
        '<button class="btn btn-ghost" type="button" data-act="pass-guess">' + esc(passLabel) + '</button>' +
      '</div>' +
      '</section>';
  }

  function actionHTML() {
    var p = S.pending;
    if (!p) return '';
    var my = mySeat();
    var actor = Number(p.seat);
    var actorName = nameOf(S, actor);
    var mine = actor === my;
    var act = (S.acts && my >= 0) ? S.acts[my] : null;
    var submitted = mine && act && Number(act.nonce) === Number(p.nonce);
    if (mine && submitted) {
      var what = p.kind === 'tellStory' ? '故事已提交' : p.kind === 'playCard' ? '词卡已打出' : '猜测已提交';
      return actionWaitHTML(what, '已同步给房主，马上结算…');
    }
    if (!mine) {
      if (p.kind === 'tellStory') return actionWaitHTML(actorName + ' 正在编故事', '用 ' + ((p.cards || []).length) + ' 个词为' + (p.fieldLabel || '本格') + '编一个故事…');
      if (p.kind === 'playCard') return actionWaitHTML(actorName + ' 正在续写故事', '从手牌里选一个词，接上一两句话…');
      if (p.kind === 'guess') {
        var det = p.bubble ? '只剩自己的牌未命名，正在猜思考泡…' : '正在回忆故事里的词…';
        return actionWaitHTML(actorName + ' 正在猜词', det);
      }
      return actionWaitHTML('等待 ' + actorName, '');
    }
    if (p.kind === 'tellStory') return tellStoryFormHTML(p);
    if (p.kind === 'playCard') return playCardFormHTML(p);
    if (p.kind === 'guess') return guessFormHTML(p);
    return actionWaitHTML('请稍候', '');
  }

  function modernHandHTML() {
    if (S.ruleset !== 'modern' || S.phaseName !== 'narrate') return '';
    var my = mySeat();
    var hand = (S.hands && S.hands[my]) || [];
    if (!hand.length) return '';
    var p = S.pending;
    var acting = p && p.kind === 'playCard' && Number(p.seat) === my;
    if (acting) return '';
    var inStory = (S.narr && S.narr.cards) || [];
    var chips = hand.map(function (id) {
      var dis = !acting || inStory.indexOf(id) >= 0;
      var sel = _draft.cardId === id ? ' is-sel' : '';
      if (acting) {
        return '<button class="word-card' + sel + '" type="button" data-act="pick-card" data-v="' + esc(id) + '"' + (dis ? ' disabled' : '') + '>' + esc(cardZh(id)) + '</button>';
      }
      return '<span class="word-chip">' + esc(cardZh(id)) + '</span>';
    }).join('');
    return '<section class="card hand-card">' +
      '<div class="section-title">你的手牌 <span class="st-count">' + hand.length + ' 张</span></div>' +
      '<div class="hand-grid">' + chips + '</div>' +
      (acting ? '' : '<p class="setting-hint">轮到别人出牌；轮到你的手牌会变成可点击。</p>') +
      '</section>';
  }

  function narrPanelHTML() {
    var narr = S.narr;
    if (!narr) return '';
    var lines = (narr.lines || []);
    var body;
    if (!lines.length) {
      body = '<p class="hint">故事还没开始，等待首位玩家打出第一张词卡。</p>';
    } else {
      body = '<div class="narr-lines">' + lines.map(function (l) {
        return '<div class="narr-line" style="--seat:' + seatColor(l.seat) + '">' +
          '<span class="narr-who">' + esc(l.name || nameOf(S, l.seat)) + '</span>' +
          '<span class="narr-text">' + esc(l.text) + '</span>' +
          '<span class="narr-word">' + esc(cardZh(l.cardId)) + '</span>' +
          '</div>';
      }).join('') + '</div>';
    }
    return '<section class="card narr-card">' +
      '<div class="section-title">第 ' + esc(narr.round || S.round) + ' / ' + esc(S.rounds || 0) + ' 轮叙事' +
        '<span class="st-count">每人 ' + esc(narr.perPlayer || 1) + ' 张 · ' + Math.min((narr.pos || 0), (narr.order || []).length) + '/' + ((narr.order || []).length) + '</span></div>' +
      body +
      '</section>';
  }

  function playingHTML() {
    var my = mySeat();
    var modern = S.ruleset === 'modern';
    var meta = rulesetMeta(S.ruleset);
    var headChips = '<span class="chip">' + esc(S.rulesetName || meta.name) + '</span>' +
      '<span class="chip chip-soft">' + (modern
        ? (S.phaseName === 'recollect' ? '回忆阶段' : '叙事阶段') + ' · 第 ' + (S.round || 1) + '/' + (S.rounds || 0) + ' 轮'
        : '第 ' + (S.round || 1) + '/' + (S.rounds || 0) + ' 回合') + '</span>';
    var meChips = '<span class="chip chip-soft">你：' + esc(nameOf(S, my)) + '</span>' +
      '<span class="chip chip-soft">牌 ' + pileScore(S, my) + (pileStops(S, my) ? ' · 阻挡 ' + pileStops(S, my) : '') + '</span>' +
      (modern && S.phaseName === 'narrate' ? '<span class="chip chip-soft">手牌 ' + (((S.hands && S.hands[my]) || []).length) + '</span>' : '') +
      '<span class="chip chip-soft">房间 ' + esc(roomCode()) + '</span>';
    var focus = '';
    if (modern) {
      if (S.phaseName === 'narrate') focus = narrPanelHTML();
      else focus = recallPanelHTML();
    } else {
      focus = recallPanelHTML();
    }
    var middle = middleHTML(modern);
    return '<div class="screen playing">' +
      '<header class="hud">' +
        '<div class="hud-row">' +
          '<div class="hud-left">' +
            '<svg style="width:26px;height:26px;flex:0 0 auto" viewBox="0 0 120 120" aria-hidden="true"><use href="#logo-felt"/></svg>' +
            headChips +
          '</div>' +
          '<div class="hud-right">' + netChipHTML() + timerPillHTML() +
            '<button class="icon-btn" type="button" data-act="open-rules" aria-label="玩法规则">' + ico('help') + '</button>' +
            '<button class="icon-btn" type="button" data-act="leave-room" aria-label="离开房间">' + ico('exit') + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="hud-row"><div class="hud-left">' + meChips + '</div></div>' +
        '<div class="host-late" id="hostLate" hidden>' + ico('clock') + '房主可能掉线了，正在等待同步…</div>' +
      '</header>' +
      focus +
      actionHTML() +
      middle +
      journalHTML() +
      '<p class="net-note">' + esc(meta.desc) + '</p>' +
      '</div>';
  }

  function middleHTML(modern) {
    if (modern) {
      if (S.phaseName === 'narrate') return modernHandHTML() + modernStoriesHTML();
      return '';
    }
    return boardHTML();
  }

  function statusInfo(reason) {
    if (reason === 'host-left') {
      return { badge: 'exit', title: '房主离开了房间', copy: '房主离开后房间自动解散。回首页可以重新创建，或加入朋友的房间。' };
    }
    if (reason === 'left') {
      return { badge: 'exit', title: '已离开房间', copy: '你可以回首页重新创建或加入房间。' };
    }
    if (reason === 'not-found') {
      return { badge: 'close', title: '房间已关闭', copy: '这个房间已经解散或不存在了，检查房间号或回首页重新开一局。' };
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
      '<p class="net-note">驴桥 · DONKEY BRIDGE</p>' +
    '</div>';
  }

  function rankedRows() {
    var rows = (S.rankings && S.rankings.length) ? S.rankings : [];
    var out = '';
    var lastScore = null, rank = 0;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r.score !== lastScore) { rank = i + 1; lastScore = r.score; }
      var win = (S.winners || []).indexOf(r.seat) >= 0;
      var color = seatColor(r.seat);
      out += '<div class="rank-row' + (win ? ' is-win' : '') + (r.departed ? ' is-out' : '') + '" style="--seat:' + color + '">' +
        '<span class="rank-no">' + rank + '</span>' +
        '<span class="seat-avatar sm">' + esc(firstChar(r.name)) + '</span>' +
        '<div class="rank-who"><b>' + esc(r.name) + (win ? '<em>获胜</em>' : '') + (r.departed ? '<em class="out">离席</em>' : '') + '</b>' +
          '<span>' + r.score + ' 张牌' + (S.ruleset !== 'modern' ? ' · 阻挡牌 ' + (r.stops || 0) : '') + '</span></div>' +
        (win ? '<span class="rank-crown">' + ico('crown') + '</span>' : '') +
        '</div>';
    }
    return out;
  }

  function finishedHTML() {
    var giveup = S.result === 'giveup';
    var winners = (S.winners || []).filter(function (s) { return true; });
    var winTitle;
    if (giveup) winTitle = '人数不足，本局结束';
    else if (!winners.length) winTitle = '本局结束';
    else if (winners.length > 1) winTitle = winners.map(function (s) { return nameOf(S, s); }).join('、') + ' 共同获胜！';
    else winTitle = nameOf(S, winners[0]) + ' 获胜！';
    var meta = rulesetMeta(S.ruleset);
    var host = netIsHost();
    return '<div class="screen finished">' +
      '<header class="hud">' +
        '<div class="hud-row">' +
          '<div class="hud-left">' +
            '<svg style="width:26px;height:26px;flex:0 0 auto" viewBox="0 0 120 120" aria-hidden="true"><use href="#logo-felt"/></svg>' +
            '<span class="chip">本局结束</span><span class="chip chip-soft">' + esc(S.rulesetName || meta.name) + '</span>' +
          '</div>' +
          '<div class="hud-right">' + netChipHTML() +
            '<button class="icon-btn" type="button" data-act="open-rules" aria-label="玩法规则">' + ico('help') + '</button>' +
          '</div>' +
        '</div>' +
      '</header>' +
      '<section class="card finish-hero">' +
        '<div class="finish-crown">' + ico('crown') + '</div>' +
        '<h1 class="finish-title">' + esc(winTitle) + '</h1>' +
        '<p class="finish-sub">' + (giveup ? '在座人数不足，本局提前结束。' : (S.ruleset === 'modern' ? '牌数最多者获胜，同分共同获胜。' : '牌最多者获胜，同分比阻挡牌数量。')) + '</p>' +
        '</section>' +
      '<section class="card rank-card">' +
        '<div class="section-title">最终排名</div>' +
        '<div class="rank-list">' + rankedRows() + '</div>' +
        '</section>' +
      '<section class="card rematch-card">' +
        (host
          ? '<button class="btn btn-primary btn-lg btn-block" type="button" data-act="rematch">' + ico('refresh') + '再来一局</button>' +
            '<p class="rematch-note">沿用当前座位与规则设置，在座至少 3 人可重开。</p>'
          : '<p class="rematch-note">等待房主点击「再来一局」… 你也可以先离开房间。</p>') +
        '<button class="btn btn-text" type="button" data-act="leave-room">' + ico('exit') + '离开房间</button>' +
        '</section>' +
      '<p class="net-note">房间 ' + esc(roomCode()) + ' · 驴桥 · DONKEY BRIDGE</p>' +
      '</div>';
  }

  /* ---------------- 主渲染入口 ---------------- */

  function renderGame() {
    markReady();
    if (!S) {
      if (hasSON()) {
        try {
          var v = LQN.getRoomView ? LQN.getRoomView() : null;
          if (v && v.status === 'waiting') { SWR.renderWaiting(v); return; }
        } catch (e) { /* ignore */ }
      }
      SWR.renderLanding();
      return;
    }
    var screen = S.phase === 'finished' ? 'finished' : (S.phase === 'playing' ? 'playing' : '');
    if (!screen) { SWR.renderLanding(); return; }
    var gameNo = Number(S.gameNo) || 1;
    syncDraft(false);
    if (appEl) {
      var changedScreen = appEl.dataset.screen !== screen;
      appEl.dataset.screen = screen;
      appEl.innerHTML = screen === 'finished' ? finishedHTML() : playingHTML();
      if (changedScreen || _lastGameNo !== gameNo) {
        try { window.scrollTo(0, 0); } catch (e) { /* ignore */ }
      }
    }
    _lastScreen = screen;
    _lastGameNo = gameNo;
    _lastPhase = S.phase || '';
    refreshNetUI();
    updateTimers();
    updateHostLate();
  }

  SWR.renderGame = function () { renderGame(); };
  SWR.getState = function () { return S; };

  /* ---------------- 状态合并 / 远端应用 ---------------- */

  function phaseRank(p) {
    if (p === 'playing') return 0;
    if (p === 'finished') return 1;
    return -1;
  }
  function pushedOlder(local, remote) {
    if (!local || !remote || !local.phase || !remote.phase) return false;
    var lp = phaseRank(local.phase);
    var rp = phaseRank(remote.phase);
    if (lp !== rp) return rp < lp;
    var lg = Number(local.gameNo) || 0;
    var rg = Number(remote.gameNo) || 0;
    if (lg !== rg) return rg < lg;
    var lr = Number(local.round) || 0;
    var rr = Number(remote.round) || 0;
    if (lr !== rr) return rr < lr;
    var ln = local.pending ? (Number(local.pending.nonce) || 0) : 0;
    var rn = remote.pending ? (Number(remote.pending.nonce) || 0) : 0;
    if (ln !== rn) return rn < ln;
    return false;
  }

  SWR.applyRemote = function (state, meta) {
    if (!state || typeof state !== 'object') return;
    var scr = appEl ? (appEl.dataset.screen || '') : '';
    if (scr === 'landing' || scr.indexOf('status:') === 0) {
      var seated = false;
      try { seated = !!(hasSON() && LQN.getSeat && LQN.getSeat() !== null); } catch (e) { seated = false; }
      if (!seated) return;
    }
    if (!state.phase) {
      var inRoom = false;
      try { inRoom = !!(hasSON() && LQN.getSeat && LQN.getSeat() !== null); } catch (e) { inRoom = false; }
      if (scr === 'waiting' || inRoom) {
        try {
          var v = LQN.getRoomView ? LQN.getRoomView() : null;
          if (v && v.status === 'waiting') { SWR.renderWaiting(v); return; }
        } catch (e2) { /* ignore */ }
      }
      return;
    }
    var prev = S;
    var prevPk = pendingKey(prev);
    var prevGameNo = prev ? (Number(prev.gameNo) || 1) : 0;
    S = state;
    _view = null;
    _waitSig = '';
    _waitStructSig = '';
    _leaving = false;
    recordClock(S);
    var gameNo = Number(S.gameNo) || 1;
    if (prevGameNo !== gameNo || prevPk !== pendingKey(S) || (prev && prev.phase !== S.phase)) {
      syncDraft(true);
    }
    if (appEl && appEl.dataset.screen === 'waiting') closeLayer(true);
    var pkNow = pendingKey(S);
    if (_layer.current === 'sheet' && prev && (prevPk !== pkNow || prevGameNo !== gameNo || (prev.phase !== S.phase && S.phase === 'finished'))) {
      closeLayer();
    }
    renderGame();
  };

  /* ---------------- 推送 ---------------- */

  var _pushBusy = false;
  var _pushPending = false;
  var _pushWaiters = [];

  function applyPushResult(local, r) {
    if (!r) return;
    if (r.ok === false) {
      var tnow = Date.now();
      if (tnow - _lastSyncToast > 4000) {
        _lastSyncToast = tnow;
        toast('同步失败，请稍后重试', 'warn');
      }
      return;
    }
    if (!r.state) return;
    var remote = r.state;
    if (S !== local) {
      if (S) _pushPending = true;
      return;
    }
    if (netIsHost()) {
      if (pushedOlder(local, remote)) {
        local.rev = remote.rev != null ? remote.rev : local.rev;
        local._ts = remote._ts != null ? remote._ts : local._ts;
        local._pushId = remote._pushId != null ? remote._pushId : local._pushId;
        _pushPending = true;
        return;
      }
      var merged = LQG.mergeState(local, remote, { isHost: true });
      if (!merged || typeof merged !== 'object') merged = local;
      merged.rev = remote.rev != null ? remote.rev : merged.rev;
      merged._ts = remote._ts != null ? remote._ts : merged._ts;
      merged._pushId = remote._pushId != null ? remote._pushId : merged._pushId;
      S = merged;
      recordClock(S);
      renderGame();
      if (pushedOlder(merged, remote)) _pushPending = true;
    } else {
      S = remote;
      recordClock(S);
      renderGame();
    }
  }

  SWR.pushState = function () {
    if (!S || !hasSON() || typeof LQN.pushState !== 'function') return Promise.resolve();
    if (_pushBusy) {
      _pushPending = true;
      return new Promise(function (resolve) { _pushWaiters.push(resolve); });
    }
    _pushBusy = true;
    var loop = function () {
      var local = S;
      if (!local || !hasSON() || typeof LQN.pushState !== 'function') return Promise.resolve();
      return Promise.resolve()
        .then(function () { return LQN.pushState(local); })
        .then(function (r) {
          try { applyPushResult(local, r); } catch (e) { /* ignore */ }
        }, function () { /* ignore */ })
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
      ws.forEach(function (fn) { try { fn(); } catch (e) { /* ignore */ } });
    });
  };

  /* ---------------- 房间关闭 / 玩家离席 / 网络状态 ---------------- */

  SWR.onRoomClosed = function (reason) {
    var rs = String(reason || 'closed');
    if (rs === 'left') {
      var stillSeated = false;
      try { stillSeated = !!(window.LQN && typeof LQN.getSeat === 'function' && LQN.getSeat() !== null); } catch (e) { stillSeated = false; }
      if (_leaving || stillSeated) { _leaving = false; return; }
    }
    _leaving = false;
    S = null;
    _view = null;
    _waitSig = '';
    _waitStructSig = '';
    closeLayer(true);
    if (appEl) {
      appEl.dataset.screen = 'status:' + rs;
      appEl.innerHTML = statusPageHTML(rs);
      try { window.scrollTo(0, 0); } catch (e) { /* ignore */ }
    }
    _lastScreen = 'status:' + rs;
    markReady();
  };

  SWR.onPlayerLeft = function (info) {
    var nm = (info && info.name) ? String(info.name) : '有玩家';
    toast(nm + ' 离开了房间', 'out');
    if (S && S.phase) renderGame();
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

  /* ---------------- 房主推进 ---------------- */

  function hostLoop() {
    if (!S || !window.LQN || !netIsHost()) return;
    if (!G() || typeof LQG.hostTick !== 'function') return;
    var prevPhase = S.phase;
    var prevGameNo = S.gameNo;
    var prevPk = pendingKey(S);
    var changed = false;
    try { changed = !!LQG.hostTick(S, Date.now(), Math.random); } catch (e) { changed = false; }
    if (!changed) return;
    recordClock(S);
    if (S.gameNo !== prevGameNo || prevPk !== pendingKey(S) || S.phase !== prevPhase) syncDraft(true);
    if (_layer.current === 'sheet' && (S.phase !== prevPhase || S.gameNo !== prevGameNo)) closeLayer();
    renderGame();
    SWR.pushState();
  }

  /* ---------------- 玩家动作 ---------------- */

  function afterAct() {
    renderGame();
    if (netIsHost()) window.setTimeout(hostLoop, 30);
    SWR.pushState();
  }

  function actErrorText(res) {
    if (!res) return '操作失败';
    switch (res.error) {
      case 'EMPTY': return '内容不能为空';
      case 'TOO_LONG': return '内容太长了';
      case 'WRONG_PHASE': return '现在不能行动';
      case 'WRONG_PENDING': return '阶段已经变化，请再试一次';
      case 'NOT_YOUR_TURN': return '还没轮到你';
      case 'NOT_ACTIVE': return '你已离席，不能再行动';
      case 'NOT_IN_HAND': return '这张牌不在你的手牌里';
      case 'DUP_STORY': return '这个故事里已经有这个词了';
      default: return '操作失败，请再试一次';
    }
  }

  function submitStory() {
    if (!S || !S.pending || S.pending.kind !== 'tellStory') return;
    var my = mySeat();
    var v = LQG.validateStory(_draft.story);
    if (!v.ok) {
      toast(v.error === 'TOO_LONG' ? '故事最多 240 个字' : '先写一段故事吧', 'warn');
      return;
    }
    var res = LQG.tellStory(S, my, _draft.story, Date.now());
    if (!res || !res.ok) { toast(actErrorText(res), 'warn'); return; }
    afterAct();
  }

  function submitCard() {
    if (!S || !S.pending || S.pending.kind !== 'playCard') return;
    var my = mySeat();
    if (!_draft.cardId) { toast('先选一张手牌', 'warn'); return; }
    var v = LQG.validateStory(_draft.story);
    if (!v.ok) {
      toast(v.error === 'TOO_LONG' ? '故事最多 240 个字' : '写一句故事吧', 'warn');
      return;
    }
    var res = LQG.playCard(S, my, _draft.cardId, _draft.story, Date.now());
    if (!res || !res.ok) { toast(actErrorText(res), 'warn'); return; }
    afterAct();
  }

  function submitGuess() {
    if (!S || !S.pending || S.pending.kind !== 'guess') return;
    var my = mySeat();
    var poolOn = !(S.settings && S.settings.guessPool === false);
    var raw = '';
    if (poolOn) {
      if (!_draft.guessCard) { toast('先选一个候选词', 'warn'); return; }
      raw = cardZh(_draft.guessCard) || _draft.guessCard;
    } else {
      var v = LQG.validateGuess(_draft.guessText);
      if (!v.ok) {
        toast(v.error === 'TOO_LONG' ? '最多 40 个字' : '先输入你记得的词', 'warn');
        return;
      }
      raw = v.text;
    }
    if (!LQG.findCardIdByWord(raw)) {
      toast('词库里没有这个词，检查一下再猜', 'warn');
      return;
    }
    var res = LQG.guess(S, my, raw, Date.now());
    if (!res || !res.ok) { toast(actErrorText(res), 'warn'); return; }
    afterAct();
  }

  function passGuess() {
    if (!S || !S.pending || S.pending.kind !== 'guess') return;
    var modern = S.ruleset === 'modern';
    var recall = S.recall || {};
    var pen = modern ? 0 : (Number(S.penalties && S.penalties[recall.field]) || 1);
    var body = modern
      ? '放弃这次猜测后，全桌连续失误计数 +1；满一圈本轮故事回忆结束。'
      : '放弃后本轮失去资格，并扣 <b>' + pen + '</b> 张牌（先扣刚赢的牌，再扣牌堆顶）。';
    showConfirm('放弃猜测？', body, '放弃并跳过', function () {
      if (!S || !S.pending || S.pending.kind !== 'guess') return;
      var res = LQG.passGuess(S, mySeat(), Date.now());
      if (!res || !res.ok) { toast(actErrorText(res), 'warn'); return; }
      afterAct();
    });
  }

  function rematch() {
    if (!S || !netIsHost()) { toast('只有房主可以再来一局', 'warn'); return; }
    if (!G() || typeof LQG.restartGame !== 'function') return;
    var ok = LQG.restartGame(S, Date.now(), Math.random, {
      settings: S.settings,
      seatNames: (S.seatNames || []).slice(),
      departed: (S.departed || []).slice()
    });
    if (!ok) { toast('当前在座不足 ' + MIN_SEATS + ' 人，无法再来一局', 'warn'); return; }
    syncDraft(true);
    closeLayer(true);
    renderGame();
    toast('新的一局开始！', 'ok');
    window.setTimeout(hostLoop, 30);
    SWR.pushState();
  }

  /* ---------------- 选项同步 ---------------- */

  function syncDraftUI() {
    if (!S || !appEl) return;
    $all('[data-act="pick-card"]', appEl).forEach(function (el) {
      el.classList.toggle('is-sel', el.getAttribute('data-v') === _draft.cardId);
    });
    $all('[data-act="pick-guess"]', appEl).forEach(function (el) {
      el.classList.toggle('is-sel', el.getAttribute('data-v') === _draft.guessCard);
    });
    var gc = document.getElementById('guessConfirm');
    if (gc && S.pending && S.pending.kind === 'guess') {
      var poolOn = !(S.settings && S.settings.guessPool === false);
      if (poolOn) gc.disabled = !_draft.guessCard;
    }
    var sc = document.getElementById('storyCount');
    if (sc) sc.textContent = charLen(_draft.story) + '/240';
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
      }
      return;
    }
    if (key === 'Tab') {
      trapTab(e);
      return;
    }
    if (key === 'Enter' && t && t.id) {
      if (t.id === 'guessInput') {
        e.preventDefault();
        var gb = document.getElementById('guessConfirm');
        if (gb && !gb.disabled) submitGuess();
        return;
      }
      if (t.id === 'createName') {
        e.preventDefault();
        var b1 = $('#sheetPanel [data-act="create-submit"]');
        if (b1 && !b1.disabled) submitCreate(b1);
        return;
      }
      if (t.id === 'joinCode' || t.id === 'joinName') {
        if (t.id === 'joinCode' && t.value && t.value.length < 4) return;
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
    if (id === 'storyInput') {
      var sv = t.value == null ? '' : String(t.value);
      if (charLen(sv) > 240) {
        sv = charArr(sv).slice(0, 240).join('');
        t.value = sv;
      }
      _draft.story = sv;
      var sc = document.getElementById('storyCount');
      if (sc) sc.textContent = charLen(sv) + '/240';
      return;
    }
    if (id === 'guessInput') {
      var gv = t.value == null ? '' : String(t.value);
      if (charLen(gv) > 40) {
        gv = charArr(gv).slice(0, 40).join('');
        t.value = gv;
      }
      _draft.guessText = gv;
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

  function doGoHome() {
    var scr = appEl ? (appEl.dataset.screen || '') : '';
    if (scr.indexOf('status:') === 0) {
      SWR.renderLanding();
      return;
    }
    var inRoom = false;
    try { inRoom = !!(window.LQN && typeof LQN.getSeat === 'function' && LQN.getSeat() !== null); } catch (e) { inRoom = false; }
    if (inRoom) {
      leaveConfirm();
      return;
    }
    SWR.renderLanding();
  }

  function onDocClick(e) {
    var target = e.target;
    if (!target) return;
    var el = target.closest ? target.closest('[data-act]') : null;
    if (!el) return;
    var act = el.getAttribute('data-act');
    var disabled = !!(el.disabled || el.getAttribute('aria-disabled') === 'true');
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
      case 'set-ruleset':
        e.preventDefault();
        if (!_view || !_view.isHost) return;
        hostSetWaiting({ ruleset: String(el.getAttribute('data-v') || 'classic') });
        return;
      case 'set-turn':
        e.preventDefault();
        if (!_view || !_view.isHost) return;
        hostSetWaiting({ turnSeconds: Number(el.getAttribute('data-v')) });
        return;
      case 'toggle-pool':
        e.preventDefault();
        if (!_view || !_view.isHost) return;
        var cur = normalizeSettings(_view.pending || {});
        hostSetWaiting({ guessPool: !cur.guessPool });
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
      case 'pick-card':
        e.preventDefault();
        if (disabled) return;
        _draft.cardId = String(el.getAttribute('data-v') || '');
        syncDraftUI();
        return;
      case 'pick-guess':
        e.preventDefault();
        if (disabled) return;
        _draft.guessCard = String(el.getAttribute('data-v') || '');
        syncDraftUI();
        return;
      case 'submit-story':
        e.preventDefault();
        if (disabled) return;
        submitStory();
        return;
      case 'submit-card':
        e.preventDefault();
        if (disabled) return;
        submitCard();
        return;
      case 'submit-guess':
        e.preventDefault();
        if (disabled) return;
        submitGuess();
        return;
      case 'pass-guess':
        e.preventDefault();
        if (disabled) return;
        passGuess();
        return;
      case 'rematch':
        e.preventDefault();
        if (disabled) return;
        rematch();
        return;
      case 'go-home':
        e.preventDefault();
        doGoHome();
        return;
      default:
        return;
    }
  }

  function onOnline() { SWR.setNet(true, true); }
  function onOffline() { SWR.setNet(false, false); }
  function onVisible() {
    if (document.visibilityState === 'hidden') return;
    if (!S) return;
    try { recalibTimer(); } catch (e) { /* ignore */ }
    tickTimer();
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
    offlineBanner = document.getElementById('offlineBanner');

    var off = readLS(LS_TIMER);
    _timerOffset = (off != null && isFinite(Number(off))) ? Number(off) : 0;
    var hn = readLS(LS_TIMER_HN);
    _lastHostNow = (hn != null && isFinite(Number(hn))) ? Number(hn) : 0;

    try {
      var sp = new URLSearchParams(window.location.search || '');
      var rm = String(sp.get('room') || '').replace(/\D/g, '').slice(0, 4);
      if (rm.length === 4) _urlRoom = rm;
    } catch (e) { /* ignore */ }

    document.addEventListener('click', onDocClick, false);
    document.addEventListener('input', onDocInput, false);
    document.addEventListener('keydown', onDocKey, false);
    document.addEventListener('submit', function (e) { e.preventDefault(); }, false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', onVisible);

    if (navigator && navigator.onLine === false) _net = false;
    refreshNetUI();

    window.setInterval(hostLoop, 600);
    window.setInterval(tickTimer, 200);

    if (!hasSON()) {
      SWR.renderLanding();
    } else {
      window.setTimeout(function () {
        if (document.body.classList.contains('is-ready')) return;
        if (appEl && appEl.dataset.screen) return;
        SWR.renderLanding();
      }, 4000);
    }
  };

})();
