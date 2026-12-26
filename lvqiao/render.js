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
  var MAX_SEATS = 6;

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
  var _playRegions = null;
  var _journalGameNo = 0;
  var _journalSeen = null;
  var _popCardIds = {};

  var _draft = { key: '', story: '', cardId: '', guessText: '' };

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
    return { id: 'modern', name: '新版', short: '新版', desc: '新版 · 3~6 人 · 叙事 + 回忆两阶段 · 猜错不扣牌', modern: true };
  }
  function normalizeSettings(patch) {
    var g = G();
    if (g && typeof g.normalizeSettings === 'function') return g.normalizeSettings(patch);
    var p = patch && typeof patch === 'object' ? patch : {};
    return {
      ruleset: 'modern',
      turnSeconds: Number(p.turnSeconds) || 0,
      narrateMode: p.narrateMode === 'text' ? 'text' : 'voice'
    };
  }
  function isVoiceNarrate() {
    var g = G();
    if (g && typeof g.isVoiceNarrate === 'function') return g.isVoiceNarrate(S);
    return !!(S && S.settings && S.settings.narrateMode !== 'text');
  }
  function narrateModeLabel(st) {
    return st && st.narrateMode === 'text' ? '线上文字' : '线下语音';
  }
  function narrateModeNoteHTML(st) {
    var text = st && st.narrateMode === 'text'
      ? '线上文字：玩家在叙事阶段用输入框续写故事，系统记录故事文字；回忆阶段手动输入猜词。'
      : '线下语音：玩家面对面或用语音描述故事，只需选牌打出；系统不记录故事文字，回忆阶段仍需手动输入猜词。';
    return icoI('question', 15) + '<span>' + esc(text) + '</span>';
  }
  function voiceNoteHTML(st) {
    var text = st && st.narrateMode === 'text'
      ? '线上文字模式：叙事阶段用输入框续写故事，回忆猜词也在输入框手动输入。'
      : '线下语音模式：叙事阶段请面对面或用语音描述故事，只需选牌打出；回忆猜词仍在输入框手动输入。';
    return ico('question') + '<span>' + esc(text) + '</span>';
  }
  function storyLineText(l) {
    var t = l && l.text != null ? String(l.text) : '';
    if (t) return t;
    return isVoiceNarrate() ? '（线下语音描述）' : '';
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
    return '<div class="sheet-head"><div><h2 class="sheet-title" id="modalTitle">驴桥 · 玩法规则<small>3~6 人 · 编故事记词 · 新版规则</small></h2></div>' +
      '<button class="sheet-close" type="button" data-act="sheet-close" aria-label="关闭">' + ico('close') + '</button></div>' +
      '<div class="rules-body">' +
        '<div class="rule-hero">' + use('logo-felt', '0 0 120 120') +
          '<p>「驴桥」（Eselsbrücke）就是记忆口诀：用几个看似无关的词编一个忘不掉的小故事，过两轮再把这些词一个个回忆起来。想得起来的人拿牌，猜错也不扣牌。</p></div>' +
        '<div class="rule-section"><h3>' + ico('refresh') + '新版规则（叙事 + 回忆，3~6 人）</h3><ul>' +
          '<li>没有阻挡牌、没有扣牌。每人 6 张手牌；总轮数等于开局在座人数。</li>' +
          '<li><b>叙事阶段：</b>本轮首位玩家开始顺时针循环，每人每次打出 1 张手牌并续写 1~2 句。3 人时每人出 3 张，4~5 人时每人出 2 张，6 人时每人出 1 张。故事完成后大家补满 6 张手牌，首位玩家顺时针移交。</li>' +
          '<li><b>叙事模式：</b>房主可在等候室选择<b>线下语音</b>（默认）或<b>线上文字</b>。线上文字用输入框续写故事；线下语音由玩家面对面或用语音口头描述故事，只需选牌打出，系统不记录故事文字。</li>' +
          '<li><b>回忆阶段：</b>所有故事写完后依次宣读。每个故事的词卡洗混，从该故事首位玩家开始顺时针一人一张发完（3 人各 3 张 / 4~5 人各 2 张 / 6 人各 1 张）；然后从首位玩家开始顺时针轮流说出该故事里且不在自己手里的词。</li>' +
          '<li>猜中得牌 1 张；猜错或跳过不扣牌，只算一次失手。连续一整圈无人猜中则结束这个故事，未猜出的牌弃掉；若剩余未猜出的牌全在轮到者手里，则直接归他。</li>' +
          '<li>所有故事回忆完后，牌最多者获胜，同分共同获胜。</li>' +
        '</ul></div>' +
        '<div class="rule-section"><h3>' + ico('question') + '数字版操作</h3><ul>' +
          '<li><b>作答方式：</b>回忆阶段统一为<b>手动输入</b>词卡上的词；线下语音叙事模式下仍保留手动输入猜词。</li>' +
          '<li>行动时限（房间可设）：不限时 / 15 / 30 / 60 秒；超时自动跳过或出牌。</li>' +
          '<li>3~6 人各自独立座位；离席玩家会被标记离席，轮到其行动时自动跳过；在座不足 2 人时本局结束。</li>' +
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
    updateGapCountdowns();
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

  function gapRemainMs() {
    if (!S || !S.gap) return null;
    var until = Number(S.gap.until);
    if (!isFinite(until)) return null;
    return until - (Date.now() + _timerOffset);
  }
  function gapSeconds() {
    var rem = gapRemainMs();
    return rem == null ? 0 : Math.max(0, Math.ceil(rem / 1000));
  }
  function updateGapCountdowns() {
    var els = $all('[data-gap-countdown]');
    if (!els.length) return;
    var secs = gapSeconds();
    for (var i = 0; i < els.length; i++) {
      if (els[i].textContent !== String(secs)) els[i].textContent = String(secs);
    }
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
      '<div class="landing-main">' +
        '<section class="landing-hero">' +
          '<div class="hero-sun" aria-hidden="true"></div>' +
          use('logo-felt', '0 0 120 120', 'hero-badge') +
          '<h1 class="landing-title">驴桥</h1>' +
          '<div class="landing-en"><span>DONKEY</span> <span>BRIDGE</span></div>' +
          '<span class="landing-tag">' + ico('users') + '3~6 人 · 编故事记词</span>' +
          '<p class="landing-sub">抽几个词，编一段好记的小故事；过几轮再把这些词一个一个回忆出来。</p>' +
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
      '</div>' +
      '<div class="landing-foot">新版规则 · 线上文字 / 线下语音叙事 · 手动输入猜词</div>' +
      '<div class="credit">@imStar100</div>' +
    '</div>';
  }

  SWR.renderLanding = function () {
    S = null;
    _view = null;
    _draft = { key: '', story: '', cardId: '', guessText: '' };
    _waitSig = '';
    _waitStructSig = '';
    _lastScreen = 'landing';
    _lastGameNo = 0;
    _lastPhase = '';
    _playRegions = null;
    resetJournalAlerts();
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
        '<div><h2 class="sheet-title" id="sheetTitle">创建房间<small>行动时限在等候室设置</small></h2></div>' +
        '<button class="sheet-close" type="button" data-act="sheet-close" aria-label="关闭">' + ico('close') + '</button>' +
      '</div>' +
      '<div class="sheet-body">' +
        '<label class="field"><span class="field-label">你的昵称</span>' +
          '<input class="input" id="createName" type="text" maxlength="12" autocomplete="nickname" placeholder="1~12 个字" value="' + esc(name) + '"></label>' +
        '<p class="form-note">创建后把 4 位房间号发给朋友，3~6 人都能加入；采用新版叙事回忆规则，叙事模式与时限在等候室设置，猜词为手动输入。</p>' +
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
    if (can) return '人齐了！点上面按钮开局（3~6 人）。';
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
    if (!v.isHost) {
      return '<section class="card settings-card">' +
        '<div class="section-title">对局设置 <span class="st-count">房主可改</span></div>' +
        '<div class="setting-row"><span class="setting-label">' + ico('star') + '规则版本</span><span class="setting-value">新版</span></div>' +
        '<div class="setting-row"><span class="setting-label">' + ico('question') + '叙事模式</span><span class="setting-value">' + esc(narrateModeLabel(st)) + '</span></div>' +
        '<div class="setting-row"><span class="setting-label">' + ico('clock') + '行动时限</span><span class="setting-value">' + (st.turnSeconds > 0 ? esc(st.turnSeconds) + ' 秒' : '不限时') + '</span></div>' +
        '<div class="setting-row"><span class="setting-label">' + ico('question') + '作答方式</span><span class="setting-value">手动输入</span></div>' +
        '<p class="setting-hint">新版规则：叙事 + 回忆两阶段，猜错不扣牌。叙事模式与行动时限由房主设置，开局后自动同步。</p></section>';
    }
    var turnOpts = (window.LQG && LQG.TURN_OPTIONS) || [0, 15, 30, 60];
    var turnBtns = turnOpts.map(function (n) {
      return '<button class="chip-opt" type="button" data-act="set-turn" data-v="' + n + '" aria-pressed="' + (st.turnSeconds === n ? 'true' : 'false') + '">' +
        (n > 0 ? n + ' 秒' : '不限时') + '</button>';
    }).join('');
    return '<section class="card settings-card">' +
      '<div class="section-title">对局设置 <span class="st-count">房主</span></div>' +
      '<div class="setting-row"><span class="setting-label">' + ico('star') + '规则版本</span><span class="setting-value">新版</span></div>' +
      '<div class="setting-col"><div class="setting-label">' + ico('question') + '叙事模式</div><div class="settings-chips">' +
        '<button class="chip-opt" type="button" data-act="set-narrate-mode" data-v="text" aria-pressed="' + (st.narrateMode === 'text' ? 'true' : 'false') + '">线上文字</button>' +
        '<button class="chip-opt" type="button" data-act="set-narrate-mode" data-v="voice" aria-pressed="' + (st.narrateMode !== 'text' ? 'true' : 'false') + '">线下语音</button>' +
      '</div></div>' +
      '<div class="life-note" id="narrateModeNote">' + narrateModeNoteHTML(st) + '</div>' +
      '<div class="setting-col"><div class="setting-label">' + ico('clock') + '行动时限</div><div class="settings-chips">' + turnBtns + '</div></div>' +
      '<div class="setting-row"><span class="setting-label">' + ico('question') + '作答方式</span><span class="setting-value">手动输入</span></div>' +
      '<p class="setting-hint" id="rulesetHint">新版规则：叙事 + 回忆两阶段，猜错不扣牌。行动时限对该阶段当前行动者生效。</p></section>';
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
    return '<span class="chip chip-soft">新版</span>' +
      '<span class="chip chip-soft">叙事：' + esc(narrateModeLabel(st)) + '</span>' +
      '<span class="chip chip-soft">' + (st.turnSeconds > 0 ? esc(st.turnSeconds) + ' 秒 / 步' : '不限时') + '</span>' +
      '<span class="chip chip-soft">手动输入</span>';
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
        '<div class="seat-grid" id="seatGrid">' + waitingSeatsHTML(v) + '</div>' +
        '<p class="setting-hint">' + MIN_SEATS + ' 人即可开局，最多 ' + MAX_SEATS + ' 人；昵称可以重复，看座位认人。</p>' +
      '</section>' +
      '<div id="waitingSettings">' + waitingSettingsHTML(v) + '</div>' +
      '<div class="voice-note" id="voiceNote">' + voiceNoteHTML(st) + '</div>' +
      waitingFooterHTML(v) +
      '<p class="net-note">4 位房间号 · 朋友输入即可加入</p>' +
    '</div>';
  }

  function waitSignature(v) {
    var seats = (v.seats || []).map(function (s) { return s.seatIndex + ':' + s.name; }).join(',');
    var p = normalizeSettings(v.pending || {});
    return [v.code, v.seat, v.isHost ? 1 : 0, v.canStart ? 1 : 0, v.status, seats,
      p.turnSeconds, p.narrateMode].join('|');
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

  function patchWaitingSettings(view) {
    patchWaitingSeats(view);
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
    var chips = document.getElementById('waitChips');
    if (chips) chips.innerHTML = waitChipsHTML(st);
    $all('[data-act="set-turn"]', appEl).forEach(function (el) {
      el.setAttribute('aria-pressed', Number(el.dataset.v) === st.turnSeconds ? 'true' : 'false');
    });
    $all('[data-act="set-narrate-mode"]', appEl).forEach(function (el) {
      el.setAttribute('aria-pressed', (el.dataset.v === 'voice') === (st.narrateMode !== 'text') ? 'true' : 'false');
    });
    var narrateNote = document.getElementById('narrateModeNote');
    if (narrateNote) narrateNote.innerHTML = narrateModeNoteHTML(st);
    var voiceNote = document.getElementById('voiceNote');
    if (voiceNote) voiceNote.innerHTML = voiceNoteHTML(st);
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
    _draft = { key: '', story: '', cardId: '', guessText: '' };
    resetJournalAlerts();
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
    _draft = { key: '', story: '', cardId: '', guessText: '' };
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
      _draft = { key: pk, story: '', cardId: '', guessText: '' };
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

  function resetJournalAlerts() {
    _journalGameNo = 0;
    _journalSeen = null;
    _popCardIds = {};
  }

  function journalEventKey(e) {
    if (!e) return '';
    var cards = Array.isArray(e.cards) ? e.cards.join(',') : '';
    return [e.t, e.kind, e.round, e.storyRound, e.seat, e.cardId || '', e.card || '', e.word || '', cards].join('|');
  }

  function syncJournalAlerts() {
    if (!S) return;
    var gno = Number(S.gameNo) || 1;
    var list = Array.isArray(S.journal) ? S.journal : [];
    if (!_journalSeen || _journalGameNo !== gno) {
      _journalGameNo = gno;
      _journalSeen = {};
      for (var i = 0; i < list.length; i++) _journalSeen[journalEventKey(list[i])] = true;
      return;
    }
    for (var j = 0; j < list.length; j++) {
      var e = list[j];
      var key = journalEventKey(e);
      if (!key || _journalSeen[key]) continue;
      _journalSeen[key] = true;
      if (e.kind === 'guessOk' && e.cardId) {
        _popCardIds[e.cardId] = true;
        toast(nameOf(S, e.seat) + ' 猜中「' + (e.card || cardZh(e.cardId)) + '」，从 ' +
          nameOf(S, e.holder) + ' 手中获得！', 'ok');
      } else if (e.kind === 'autoAward' && Array.isArray(e.cards) && e.cards.length) {
        for (var k = 0; k < e.cards.length; k++) _popCardIds[e.cards[k]] = true;
        toast(nameOf(S, e.seat) + ' 收下剩余 ' + e.cards.length + ' 张牌', 'ok');
      }
    }
  }

  function wordChip(id) {
    return '<span class="word-chip">' + esc(cardZh(id)) + '</span>';
  }

  function popClass(id) {
    return _popCardIds && _popCardIds[id] ? ' is-pop' : '';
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

  function recallRemainingBySeat(recall) {
    var counts = {};
    var named = recall.named || [];
    var outArr = recall.out || [];
    (recall.order || []).forEach(function (s) { counts[s] = 0; });
    (recall.cards || []).forEach(function (id) {
      if (named.indexOf(id) >= 0 || outArr.indexOf(id) >= 0) return;
      var h = recall.holders ? recall.holders[id] : null;
      if (h != null) counts[h] = (counts[h] || 0) + 1;
    });
    return counts;
  }

  function recallWinnerOf(recall, id) {
    var wb = recall.wonBy && recall.wonBy[id];
    if (wb && wb.seat != null) return Number(wb.seat);
    var tw = recall.tempWon || {};
    var keys = Object.keys(tw);
    for (var i = 0; i < keys.length; i++) {
      var ids = tw[keys[i]] || [];
      if (ids.indexOf(id) >= 0) return Number(keys[i]);
    }
    return null;
  }

  function namedChipHTML(id, recall) {
    var wb = (recall.wonBy && recall.wonBy[id]) || null;
    var holder = wb && wb.holder != null
      ? Number(wb.holder)
      : (recall.holders && recall.holders[id] != null ? Number(recall.holders[id]) : null);
    var winner = recallWinnerOf(recall, id);
    var src = '';
    if (wb && wb.kind === 'auto') {
      src = (winner != null ? esc(nameOf(S, winner)) + ' ' : '') + '自动收下';
    } else if (holder != null) {
      src = winner != null
        ? esc(nameOf(S, winner)) + ' 从 ' + esc(nameOf(S, holder)) + ' 手中获得'
        : '来自 ' + esc(nameOf(S, holder)) + ' 手中';
    }
    return '<span class="word-chip ok has-source' + popClass(id) + '">' +
      '<b>' + esc(cardZh(id)) + '</b>' +
      (src ? '<small class="chip-from">' + src + '</small>' : '') +
      '</span>';
  }

  function journalText(e) {
    if (!e) return '';
    var nm = function (s) { return nameOf(S, s); };
    switch (e.kind) {
      case 'guessOk': return nm(e.seat) + ' 猜中「' + (e.card || '') + '」（从 ' + nm(e.holder) + ' 手中获得）';
      case 'guessWrong': return nm(e.seat) + ' 猜错' + (e.word ? '「' + e.word + '」' : '');
      case 'timeout': return nm(e.seat) + ' 行动超时';
      case 'storyStartModern': return '第 ' + (e.round || '') + ' 轮叙事开始';
      case 'narrateLine': return e.text ? (nm(e.seat) + ' 续写：' + e.text) : (nm(e.seat) + ' 打出词卡（线下语音）');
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

  function recallPanelHTML() {
    var recall = S.recall;
    if (!recall) return '';
    var my = mySeat();
    var named = recall.named || [];
    var cards = recall.cards || [];
    var total = cards.length;
    var title = '第 ' + recall.round + ' / ' + S.rounds + ' 轮 · 回忆故事 ' + (recall.storyRound || recall.round);
    var namedChips = named.length
      ? named.map(function (id) { return namedChipHTML(id, recall); }).join('')
      : '<span class="hint">还没有人猜出词卡</span>';
    var counts = recallRemainingBySeat(recall);
    var handRows = (recall.order || []).map(function (seat) {
      var isMe = seat === my;
      var isTurn = recall.turnSeat === seat;
      return '<div class="recall-hand-row' + (isTurn ? ' is-turn' : '') + (isMe ? ' is-me' : '') +
        '" style="--seat:' + seatColor(seat) + '">' +
        '<span class="seat-avatar sm">' + esc(firstChar(nameOf(S, seat))) + '</span>' +
        '<span class="recall-hand-name">' + esc(nameOf(S, seat)) + (isMe ? '<em>你</em>' : '') + '</span>' +
        '<span class="recall-hand-count"><b>' + (counts[seat] || 0) + '</b> 张</span>' +
        '</div>';
    }).join('');
    var handsHTML = handRows
      ? '<div class="recall-hands"><span class="recall-hands-label">各家手牌（未猜出）</span>' +
          '<div class="recall-hand-list">' + handRows + '</div></div>'
      : '';
    var own = ownHeldCards(recall, my);
    var ownHTML = own.length
      ? '<div class="own-hold"><span class="own-label">你手里的牌（不能猜）</span>' +
          own.map(function (id) { return '<span class="word-chip held">' + esc(cardZh(id)) + '</span>'; }).join('') +
        '</div>'
      : '';
    return '<section class="card recall-card">' +
      '<div class="section-title">' + esc(title) + '</div>' +
      '<div class="recall-meta">' +
        '<span class="chip chip-soft">已猜出 ' + named.length + ' / ' + total + '</span>' +
        '<span class="chip chip-soft">轮到：' + esc(recall.turnSeat != null ? nameOf(S, recall.turnSeat) : '—') + '</span>' +
      '</div>' +
      handsHTML +
      '<div class="recall-named">' + namedChips + '</div>' +
      ownHTML +
      '</section>';
  }

  function actionWaitHTML(title, detail) {
    return '<section class="card action-card is-waiting">' +
      '<div class="action-head"><div><span class="eyebrow">等待其他玩家</span><h2 class="action-title">' + esc(title) + '</h2></div></div>' +
      (detail ? '<p class="action-note">' + esc(detail) + '</p>' : '') +
      '<div class="wait-bar" aria-hidden="true"><i></i><i></i><i></i></div>' +
      '</section>';
  }

  function playCardFormHTML(p) {
    var my = mySeat();
    var hand = (S.hands && S.hands[my]) || [];
    var inStory = (S.narr && S.narr.cards) || [];
    var voice = isVoiceNarrate();
    var cards = hand.map(function (id) {
      var dis = inStory.indexOf(id) >= 0 ? ' disabled' : '';
      var sel = _draft.cardId === id ? ' is-sel' : '';
      return '<button class="word-card' + sel + '" type="button" data-act="pick-card" data-v="' + esc(id) + '"' + dis + '>' +
        esc(cardZh(id)) + '</button>';
    }).join('');
    var extra = voice
      ? '<p class="action-note">线下语音模式：请面对面或用语音口头描述故事，选好手牌后直接打出即可；系统不记录故事文字。</p>'
      : '<textarea id="storyInput" class="textarea" maxlength="240" rows="3" placeholder="用选中的词接上一两句话（最多 240 字）">' + esc(_draft.story) + '</textarea>' +
        '<div class="form-row"><span class="form-hint">打出的词会进入故事，之后大家要把它回忆出来</span>' +
          '<span class="char-count" id="storyCount">' + charLen(_draft.story) + '/240</span></div>';
    return '<section class="card action-card">' +
      '<div class="action-head"><div>' +
        '<span class="eyebrow">轮到你了 · 第 ' + esc(p.round || S.round) + ' 轮叙事' + (p.step ? ' · ' + p.step + '/' + p.total : '') + (voice ? ' · 线下语音' : '') + '</span>' +
        '<h2 class="action-title">' + (voice ? '选一张手牌，口头描述故事' : '选一张手牌，接着讲故事') + '</h2>' +
      '</div></div>' +
      '<div class="hand-grid">' + (cards || '<span class="hint">手牌已空</span>') + '</div>' +
      extra +
      '<button class="btn btn-primary btn-lg btn-block" type="button" data-act="submit-card">打出这张词卡' + ico('arrow') + '</button>' +
      '</section>';
  }

  function guessFormHTML(p) {
    var note = '手动输入这个故事里的一张牌（不能猜自己手里的）；猜中得 1 张牌，猜错不扣牌，连续一整圈无人猜中则故事结束。';
    var field = '<input id="guessInput" class="input" type="text" maxlength="40" autocomplete="off" placeholder="输入故事里的词" value="' + esc(_draft.guessText) + '">';
    return '<section class="card action-card">' +
      '<div class="action-head"><div>' +
        '<span class="eyebrow">轮到你了 · 猜词</span>' +
        '<h2 class="action-title">说出故事里的词</h2>' +
      '</div></div>' +
      '<p class="action-note">' + esc(note) + '</p>' +
      field +
      '<div class="action-btns">' +
        '<button class="btn btn-primary btn-lg" type="button" id="guessConfirm" data-act="submit-guess">猜这个词！' + ico('arrow') + '</button>' +
        '<button class="btn btn-ghost" type="button" data-act="pass-guess">跳过这次猜测</button>' +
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
      var what = p.kind === 'playCard' ? '词卡已打出' : '猜测已提交';
      return actionWaitHTML(what, '已同步给房主，马上结算…');
    }
    if (!mine) {
      if (p.kind === 'playCard') {
        if (isVoiceNarrate()) return actionWaitHTML(actorName + ' 正在描述故事', '线下语音描述中，等待打出一张词卡…');
        return actionWaitHTML(actorName + ' 正在续写故事', '从手牌里选一个词，接上一两句话…');
      }
      if (p.kind === 'guess') return actionWaitHTML(actorName + ' 正在猜词', '正在回忆故事里的词…');
      return actionWaitHTML('等待 ' + actorName, '');
    }
    if (p.kind === 'playCard') return playCardFormHTML(p);
    if (p.kind === 'guess') return guessFormHTML(p);
    return actionWaitHTML('请稍候', '');
  }

  function modernHandHTML() {
    if (S.phaseName !== 'narrate') return '';
    var my = mySeat();
    var hand = (S.hands && S.hands[my]) || [];
    if (!hand.length) return '';
    var p = S.pending;
    var acting = p && p.kind === 'playCard' && Number(p.seat) === my;
    if (acting) return '';
    var chips = hand.map(function (id) {
      return '<span class="word-chip">' + esc(cardZh(id)) + '</span>';
    }).join('');
    return '<section class="card hand-card">' +
      '<div class="section-title">你的手牌 <span class="st-count">' + hand.length + ' 张</span></div>' +
      '<div class="hand-grid">' + chips + '</div>' +
      '<p class="setting-hint">' + (isVoiceNarrate()
        ? '轮到别人出牌；轮到你时选择手牌打出，并口头描述故事。'
        : '轮到别人出牌；轮到你时会在上方行动区选择手牌。') + '</p>' +
      '</section>';
  }

  function narrLinesHTML(lines) {
    if (!lines || !lines.length) return '';
    return '<div class="narr-lines">' + lines.map(function (l) {
      return '<div class="narr-line" style="--seat:' + seatColor(l.seat) + '">' +
        '<div class="narr-head"><span class="narr-who">' + esc(l.name || nameOf(S, l.seat)) + '</span>' +
        '<span class="narr-word">' + esc(cardZh(l.cardId)) + '</span></div>' +
        '<span class="narr-text">' + esc(storyLineText(l)) + '</span>' +
        '</div>';
    }).join('') + '</div>';
  }

  function narrPanelHTML() {
    var narr = S.narr;
    if (!narr) return '';
    var lines = (narr.lines || []);
    var body;
    if (!lines.length) {
      body = '<p class="hint">' + (isVoiceNarrate()
        ? '故事还没开始，等待首位玩家选牌并口头描述故事。'
        : '故事还没开始，等待首位玩家打出第一张词卡。') + '</p>';
    } else {
      body = narrLinesHTML(lines);
    }
    return '<section class="card narr-card">' +
      '<div class="section-title">第 ' + esc(narr.round || S.round) + ' / ' + esc(S.rounds || 0) + ' 轮叙事' +
        '<span class="st-count">每人 ' + esc(narr.perPlayer || 1) + ' 张 · ' + Math.min((narr.pos || 0), (narr.order || []).length) + '/' + ((narr.order || []).length) + '</span></div>' +
      body +
      '</section>';
  }

  function recapReasonInfo(reason) {
    if (reason === 'failCircle') {
      return {
        icon: 'clock', title: '一整圈无人猜中',
        copy: '连续一整圈没有人猜中，本轮回忆结束，当前获得的卡牌照常计入。'
      };
    }
    if (reason === 'autoAward') {
      return {
        icon: 'arrow', title: '剩余词卡自动收下',
        copy: '剩下的词卡都在同一位玩家手里，自动归该玩家所有，本轮回忆结束。'
      };
    }
    return {
      icon: 'check', title: '故事词卡全部猜出',
      copy: '本轮故事里的词卡已经被全部猜出，本轮回忆完成。'
    };
  }

  function storyGapPanelHTML(gap) {
    var story = (S.storiesModern && S.storiesModern.length)
      ? S.storiesModern[S.storiesModern.length - 1] : null;
    var summary = '';
    if (story) {
      if (isVoiceNarrate()) {
        summary = '<div class="gap-words">' + (story.cards || []).map(function (id) {
          return '<span class="word-chip">' + esc(cardZh(id)) + '</span>';
        }).join('') + '</div>';
      } else {
        summary = narrLinesHTML(story.lines || []);
      }
    }
    var isRecallNext = gap.next === 'recall';
    var roundNo = gap.afterRound || (story && story.round) || S.round;
    var nextText = isRecallNext
      ? '进入回忆阶段'
      : '开始第 ' + esc(gap.nextRound != null ? gap.nextRound : '') + ' 轮故事';
    return '<section class="card gap-card story-gap-card">' +
      '<div class="gap-kicker">' + ico('check') + '第 ' + esc(roundNo) + ' 轮故事完成</div>' +
      '<h2 class="gap-title">先回味一下这个故事</h2>' +
      '<p class="gap-note">' + (isRecallNext
        ? '所有故事都已讲完，稍作停顿后进入回忆阶段。'
        : '大家稍作停顿，再由房主开启下一轮故事。') + '</p>' +
      summary +
      '<div class="gap-countdown" role="timer">' +
        '<b data-gap-countdown>' + gapSeconds() + '</b>' +
        '<span>秒后由房主' + nextText + '</span>' +
      '</div>' +
      '</section>';
  }

  function recallRecapPanelHTML(gap) {
    var info = recapReasonInfo(gap.reason);
    var my = mySeat();
    var awards = Array.isArray(gap.awards) ? gap.awards : [];
    var rows = awards.map(function (row) {
      var seat = Number(row && row.seat);
      var cards = (row && Array.isArray(row.cards)) ? row.cards : [];
      var isMe = seat === my;
      return '<div class="recap-row' + (cards.length ? ' has-cards' : '') + (isMe ? ' is-me' : '') +
        '" style="--seat:' + seatColor(seat) + '">' +
        '<div class="recap-who">' +
          '<span class="seat-avatar sm">' + esc(firstChar(nameOf(S, seat))) + '</span>' +
          '<b>' + esc(nameOf(S, seat)) + (isMe ? '<em>你</em>' : '') + '</b>' +
          '<span class="recap-amt">' + cards.length + ' 张</span>' +
        '</div>' +
        '<div class="recap-cards">' + (cards.length
          ? cards.map(function (id) {
              return '<span class="word-chip won">' + esc(cardZh(id)) + '</span>';
            }).join('')
          : '<span class="hint">本轮未获得卡牌</span>') + '</div>' +
        '</div>';
    }).join('');
    return '<div class="recap-overlay" role="dialog" aria-modal="true" aria-labelledby="recapTitle">' +
      '<div class="recap-scrim" aria-hidden="true"></div>' +
      '<section class="recap-modal">' +
        '<div class="recap-head">' +
          '<span class="recap-kicker">第 ' + esc(gap.round || S.round) + ' / ' + esc(S.rounds || 0) + ' 轮回忆结算</span>' +
          '<h2 class="recap-title" id="recapTitle">本轮回忆结算</h2>' +
          '<div class="recap-reason">' +
            '<span class="recap-reason-tag">结算原因</span>' +
            '<span class="recap-reason-ico">' + ico(info.icon) + '</span>' +
            '<div><b>' + esc(info.title) + '</b><p>' + esc(info.copy) + '</p></div>' +
          '</div>' +
        '</div>' +
        '<div class="recap-list">' + (rows || '<p class="hint">本轮没有玩家获得卡牌</p>') + '</div>' +
        '<div class="recap-foot">' +
          '<span class="recap-count"><b data-gap-countdown>' + gapSeconds() + '</b> 秒后</span>' +
          '<span>' + (gap.finished ? '自动进入最终结算' : '由房主进入下一轮回忆') + '</span>' +
        '</div>' +
      '</section>' +
      '</div>';
  }

  function gapPanelHTML(gap) {
    if (!gap) return '';
    if (gap.kind === 'recallEnd') return recallRecapPanelHTML(gap);
    return storyGapPanelHTML(gap);
  }

  function hudHeadChipsHTML() {
    var meta = rulesetMeta('modern');
    var phaseLabel = S.phaseName === 'recollect' ? '回忆阶段' : '叙事阶段';
    if (S.gap) {
      phaseLabel = S.gap.kind === 'recallEnd'
        ? '回忆结算'
        : (S.gap.next === 'recall' ? '叙事结束' : '故事停顿');
    }
    return '<span class="chip">' + esc(S.rulesetName || meta.name) + '</span>' +
      '<span class="chip chip-soft">' + phaseLabel +
        ' · 第 ' + (S.round || 1) + '/' + (S.rounds || 0) + ' 轮</span>' +
      '<span class="chip chip-soft">叙事：' + esc(narrateModeLabel(S.settings)) + '</span>';
  }

  function playRegionsHTML() {
    var hasGap = !!S.gap;
    return {
      playHeadChips: hudHeadChipsHTML(),
      playFocus: hasGap ? gapPanelHTML(S.gap) : (S.phaseName === 'narrate' ? narrPanelHTML() : recallPanelHTML()),
      playAction: hasGap ? '' : actionHTML(),
      playMiddle: hasGap ? '' : (S.phaseName === 'narrate' ? modernHandHTML() : ''),
      playJournal: journalHTML()
    };
  }

  function timerRegionKey() {
    if (!S || S.phase !== 'playing' || S.deadline == null || remainMs() == null) return '';
    return String(S.deadline);
  }

  function primePlayCache() {
    var html = playRegionsHTML();
    _playRegions = { _timerKey: timerRegionKey() };
    Object.keys(html).forEach(function (id) { _playRegions[id] = html[id]; });
  }

  function patchPlaying() {
    if (!appEl) return;
    var html = playRegionsHTML();
    Object.keys(html).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      if (_playRegions && _playRegions[id] === html[id]) return;
      el.innerHTML = html[id];
      if (_playRegions) _playRegions[id] = html[id];
    });
    var tEl = document.getElementById('playTimer');
    var tKey = timerRegionKey();
    if (tEl && _playRegions && _playRegions._timerKey !== tKey) {
      tEl.innerHTML = timerPillHTML();
      _playRegions._timerKey = tKey;
    }
  }

  function playingHTML() {
    return '<div class="screen playing">' +
      '<header class="hud">' +
        '<div class="hud-row">' +
          '<div class="hud-left">' +
            '<svg style="width:26px;height:26px;flex:0 0 auto" viewBox="0 0 120 120" aria-hidden="true"><use href="#logo-felt"/></svg>' +
            '<span id="playHeadChips" class="patch-slot">' + hudHeadChipsHTML() + '</span>' +
          '</div>' +
          '<div class="hud-right">' + netChipHTML() +
            '<span id="playTimer" class="patch-slot">' + timerPillHTML() + '</span>' +
            '<button class="icon-btn" type="button" data-act="open-rules" aria-label="玩法规则">' + ico('help') + '</button>' +
            '<button class="icon-btn" type="button" data-act="leave-room" aria-label="离开房间">' + ico('exit') + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="host-late" id="hostLate" hidden>' + ico('clock') + '房主可能掉线了，正在等待同步…</div>' +
      '</header>' +
      '<div id="playFocus" class="patch-slot">' + (S.gap ? gapPanelHTML(S.gap) : (S.phaseName === 'narrate' ? narrPanelHTML() : recallPanelHTML())) + '</div>' +
      '<div id="playAction" class="patch-slot">' + (S.gap ? '' : actionHTML()) + '</div>' +
      '<div id="playMiddle" class="patch-slot">' + (S.gap ? '' : (S.phaseName === 'narrate' ? modernHandHTML() : '')) + '</div>' +
      '<div id="playJournal" class="patch-slot">' + journalHTML() + '</div>' +
      '<p class="net-note">' + esc(rulesetMeta('modern').desc) + '</p>' +
      '</div>';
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
          '<span>' + r.score + ' 张牌</span></div>' +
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
        '<p class="finish-sub">' + (giveup ? '在座人数不足，本局提前结束。' : '牌数最多者获胜，同分共同获胜。') + '</p>' +
        '</section>' +
      '<section class="card rank-card">' +
        '<div class="section-title">最终排名</div>' +
        '<div class="rank-list">' + rankedRows() + '</div>' +
        '</section>' +
      '<section class="card rematch-card">' +
        (host
          ? '<button class="btn btn-primary btn-lg btn-block" type="button" data-act="rematch">' + ico('refresh') + '再来一局</button>' +
            '<p class="rematch-note">沿用当前座位与行动时限，在座至少 3 人可重开。</p>'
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
    if (screen === 'playing') syncJournalAlerts();
    var gameNo = Number(S.gameNo) || 1;
    syncDraft(false);
    if (appEl) {
      var onPlaying = screen === 'playing' && _lastScreen === 'playing' &&
        appEl.dataset.screen === 'playing' && _lastGameNo === gameNo;
      if (onPlaying) {
        patchPlaying();
        _popCardIds = {};
        _lastScreen = screen;
        _lastGameNo = gameNo;
        _lastPhase = S.phase || '';
        refreshNetUI();
        updateTimers();
        updateHostLate();
        return;
      }
      var changedScreen = appEl.dataset.screen !== screen;
      appEl.dataset.screen = screen;
      appEl.innerHTML = screen === 'finished' ? finishedHTML() : playingHTML();
      _popCardIds = {};
      if (screen === 'playing') primePlayCache(); else _playRegions = null;
      if (changedScreen || _lastGameNo !== gameNo) {
        try { window.scrollTo(0, 0); } catch (e) { /* ignore */ }
      }
    }
    _popCardIds = {};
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

  function submitCard() {
    if (!S || !S.pending || S.pending.kind !== 'playCard') return;
    var my = mySeat();
    if (!_draft.cardId) { toast('先选一张手牌', 'warn'); return; }
    var voice = isVoiceNarrate();
    if (!voice) {
      var v = LQG.validateStory(_draft.story);
      if (!v.ok) {
        toast(v.error === 'TOO_LONG' ? '故事最多 240 个字' : '写一句故事吧', 'warn');
        return;
      }
    }
    var res = LQG.playCard(S, my, _draft.cardId, voice ? '' : _draft.story, Date.now());
    if (!res || !res.ok) { toast(actErrorText(res), 'warn'); return; }
    afterAct();
  }

  function submitGuess() {
    if (!S || !S.pending || S.pending.kind !== 'guess') return;
    var my = mySeat();
    var v = LQG.validateGuess(_draft.guessText);
    if (!v.ok) {
      toast(v.error === 'TOO_LONG' ? '最多 40 个字' : '先输入你记得的词', 'warn');
      return;
    }
    var raw = v.text;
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
    showConfirm('放弃猜测？', '跳过这次猜测后，全桌连续失误计数 +1；满一圈本轮故事回忆结束。', '放弃并跳过', function () {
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
      case 'set-turn':
        e.preventDefault();
        if (!_view || !_view.isHost) return;
        hostSetWaiting({ turnSeconds: Number(el.getAttribute('data-v')) });
        return;
      case 'set-narrate-mode':
        e.preventDefault();
        if (!_view || !_view.isHost) return;
        hostSetWaiting({ narrateMode: String(el.getAttribute('data-v') || 'voice') === 'text' ? 'text' : 'voice' });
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
