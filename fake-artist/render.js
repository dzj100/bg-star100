/* render.js — 冒牌艺术家闯纽约 渲染与交互（window.FAR）
 * 负责首页 / 规则 / 创建加入 / 等候室 / 对局各阶段 / 结算 / 状态页，
 * 不直接读写 Supabase：房间与同步统一走 FAN（online.js）。
 */
(function () {
  'use strict';

  var MAX_SEATS = 10;
  var MIN_SEATS = 3;

  var S = null;
  var _view = null;
  var _roomCodeCache = '';
  var _mySeatCache = null;
  var _net = true;
  var _lastNetToast = 0;
  var _lastSyncToast = 0;
  var _leaving = false;
  var _urlRoom = '';
  var _bootJoinUsed = false;

  var _layer = { current: null, panel: null, kind: '', prevFocus: null };
  var _confirmCb = null;

  var _waitStructSig = '';
  var _gameBuiltFor = '';
  var _phaseKey = '';
  var _startToastKey = '';
  var _canvas = null;
  var _currentWidth = 8;
  var _secretVisible = false;
  var _draft = { key: '', voteTarget: null, guess: '' };
  var _resultHidden = false;
  var _resultKeyShown = '';
  var _pendingOverride = null;

  var _pushBusy = false;
  var _pushQueued = null;
  var _pushWaiters = [];
  var _retryTimer = null;
  var _pumpTimer = null;
  var _pumping = false;
  var _pumpAgain = false;
  var _returningWaiting = false;
  var _lastReturnTry = 0;
  var _lastActionAt = 0;

  var appEl = null;
  var toastLayer = null;
  var sheetLayer = null;
  var sheetPanel = null;
  var modalLayer = null;
  var modalPanel = null;
  var offlineBanner = null;

  /* ============================================================
     小工具
     ============================================================ */

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function ico(name) {
    return '<svg class="svg-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#ico-' + name + '"/></svg>';
  }
  function use(id, vb, cls) {
    return '<svg class="' + (cls || '') + '" viewBox="' + (vb || '0 0 24 24') + '" aria-hidden="true" focusable="false"><use href="#' + id + '"/></svg>';
  }
  function charArr(s) { return Array.from(String(s == null ? '' : s)); }
  function firstChar(name) {
    var c = charArr(String(name || '').trim());
    return c.length ? c[0] : '?';
  }
  function markReady() {
    try { document.body.classList.add('is-ready'); } catch (e) { /* ignore */ }
  }
  function scrollTop() { try { window.scrollTo(0, 0); } catch (e) { /* ignore */ } }

  function hasFAN() { return !!(window.FAN && typeof window.FAN.getRoomView === 'function'); }
  function netIsHost() {
    try { return !!(window.FAN && FAN.isHost && FAN.isHost()); } catch (e) { return false; }
  }
  function mySeat() {
    try {
      if (window.FAN && typeof FAN.getSeat === 'function') {
        var s = FAN.getSeat();
        if (s !== null && s !== undefined) { _mySeatCache = s; return s; }
      }
    } catch (e) { /* ignore */ }
    if (_view && _view.seat !== null && _view.seat !== undefined) { _mySeatCache = _view.seat; return _view.seat; }
    return -1;
  }
  function roomCode() {
    try {
      if (window.FAN && typeof FAN.getRoomView === 'function') {
        var v = FAN.getRoomView();
        if (v && v.code) { _roomCodeCache = v.code; return v.code; }
      }
    } catch (e) { /* ignore */ }
    if (_view && _view.code) return _view.code;
    return _roomCodeCache || '';
  }
  function inviteURL(code) {
    var c = String(code || roomCode() || '');
    try {
      var u = new URL(window.location.href);
      return u.origin + u.pathname + '?room=' + encodeURIComponent(c);
    } catch (e) {
      return window.location.origin + window.location.pathname + '?room=' + c;
    }
  }
  function prefillName() {
    try { if (window.FAN && typeof FAN.getPrefs === 'function') return FAN.getPrefs().name || ''; } catch (e) { /* ignore */ }
    return '';
  }
  function seatColorOf(Sx, seat) {
    var G = window.FAGame;
    if (G && typeof G.seatColor === 'function') return G.seatColor(Sx, seat);
    return '#ed5368';
  }
  function colorByIndex(i) {
    var cols = (window.FAGame && FAGame.COLORS) || ['#ed5368'];
    var n = Number(i) || 0;
    return cols[((n % cols.length) + cols.length) % cols.length];
  }
  function categoryList() {
    var w = window.FA_WORDS;
    if (w && Array.isArray(w.categories)) return w.categories;
    return [];
  }
  function validCategory(id) {
    var list = categoryList();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return true;
    var ids = (window.FAGame && FAGame.CATEGORY_IDS) || ['animal', 'food', 'object', 'place', 'activity', 'role'];
    return ids.indexOf(id) >= 0;
  }
  function categoryName(id) {
    var G = window.FAGame;
    if (G && typeof G.categoryName === 'function') return G.categoryName(id, window.FA_WORDS) || String(id || '');
    return String(id || '');
  }

  /* ============================================================
     吐司 / 弹层
     ============================================================ */

  function toast(msg, type) {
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
  }
  function maybeToastFirstPlayer() {
    if (!S || S.phase !== 'draw' || !window.FAGame) return;
    var G = window.FAGame;
    var seat = typeof G.seatAtTurn === 'function' ? G.seatAtTurn(S, 0) : S.startSeat;
    if (seat === null || seat === undefined) return;
    var key = roomCode() + '|' + (S.gameNo || 0);
    if (key === _startToastKey) return;
    _startToastKey = key;
    var nm = G.nameOf(S, seat) || ('玩家' + (Number(seat) + 1));
    toast('由 ' + nm + ' 第一个绘画', 'ok');
  }
  function syncWarn(msg) {
    var now = Date.now();
    if (now - _lastSyncToast < 5000) return;
    _lastSyncToast = now;
    toast(msg || '同步失败，正在重试…', 'warn');
  }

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
    _confirmCb = null;
    if (!layer) return;
    layer.classList.remove('is-open');
    _layer.current = null;
    _layer.panel = null;
    _layer.kind = '';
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
    openLayer('sheet',
      '<div class="sheet-head"><div><h2 class="sheet-title" id="sheetTitle">' + esc(title) + '</h2></div>' +
        '<button class="sheet-close" type="button" data-act="sheet-close" aria-label="关闭">' + ico('close') + '</button></div>' +
      '<div class="sheet-body"><p>' + esc(body || '') + '</p></div>' +
      '<div class="sheet-actions">' +
        '<button class="btn btn-primary btn-lg" type="button" data-act="confirm-ok">' + esc(okText || '确定') + '</button>' +
        '<button class="btn btn-ghost btn-lg" type="button" data-act="confirm-cancel">再想想</button>' +
      '</div>');
    _confirmCb = cb;
  }

  function trapFocus(e) {
    var panel = _layer.panel;
    if (!panel) return;
    var list = $all('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])', panel).filter(function (el) {
      return !el.disabled && el.offsetParent !== null;
    });
    if (!list.length) { e.preventDefault(); try { panel.focus(); } catch (err) {} return; }
    var first = list[0], last = list[list.length - 1];
    var active = document.activeElement;
    if (e.shiftKey) {
      if (active === first || !panel.contains(active)) { e.preventDefault(); try { last.focus(); } catch (err2) {} }
    } else {
      if (active === last || !panel.contains(active)) { e.preventDefault(); try { first.focus(); } catch (err3) {} }
    }
  }

  /* ============================================================
     复制 / 分享
     ============================================================ */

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
      '<div class="sheet-body"><p>这台浏览器不允许自动复制，请长按下面的链接手动选择复制。</p>' +
        '<input id="copyFallbackInput" readonly value="' + esc(text) + '"></div>' +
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
    if (legacyCopy(value)) { finish(true); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      var p = null;
      try { p = navigator.clipboard.writeText(value); } catch (e) { p = null; }
      if (p && typeof p.then === 'function') {
        p.then(function () { finish(true); }, function () { finish(false); });
        window.setTimeout(function () { if (!settled) finish(legacyCopy(value)); }, 900);
        return;
      }
    }
    finish(false);
  }

  async function shareInvite() {
    var code = String((_view && _view.code) || roomCode() || '');
    if (!code) return;
    var url = inviteURL(code);
    var text = '来「冒牌艺术家闯纽约」和我一起画画抓伪画家！房间号 ' + code;
    if (navigator.share) {
      try {
        await navigator.share({ title: '冒牌艺术家闯纽约', text: text, url: url });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
        showCopySheet(url);
        return;
      }
    }
    copyText(url);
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

  /* ============================================================
     规则弹层
     ============================================================ */

  function rulesHTML() {
    return '<div class="modal-head"><div><h2 class="modal-title" id="modalTitle">冒牌艺术家闯纽约 · 玩法规则<small>3~10 人 · 合作绘画推理 · 每回合每人画 1 笔</small></h2></div>' +
      '<button class="sheet-close" type="button" data-act="modal-close" aria-label="关闭">' + ico('close') + '</button></div>' +
      '<div class="rules-body">' +
        '<div class="rule-hero">' + use('logo-palette', '0 0 120 120') +
          '<p>你们是一群画家，要合作完成一幅画；但其中混进了一个 <b>不知道题目的伪画家</b>。每人每回合只画一笔，两圈画完以后讨论、投票，把伪装者抓出来！</p></div>' +
        '<div class="rule-section"><h3>' + ico('users') + '身份与题目</h3><ul>' +
          '<li>开局时系统从本局主题词库随机抽 1 个<b>题目</b>，并随机指定 1 人成为<b>伪画家</b>。</li>' +
          '<li><b>真画家</b>点题牌秘密查看题目；<b>伪画家</b>不知道题目，只能看主题和画作猜内容。</li>' +
          '<li><b>本局主题由房主开始前勾选 </b>（动物 / 食物 / 日常物品 / 地点 / 运动娱乐 / 职业角色）。</li>' +
        '</ul></div>' +
        '<div class="rule-section"><h3>' + ico('brush') + '共同创作（2 圈）</h3><ul>' +
          '<li>共画 <b>2 圈</b>，按座位顺序轮流，每人每回合只能<b>画一笔</b>。</li>' +
          '<li>轮到你时，可在画布上画一笔；不满意先点<b>清空</b>重画，，满意则点<b>提交本笔</b>；不想画也可以<b>跳过本回合</b>（但为啥你不想画？请准备狡辩台词）。</li>' +
          '<li>只有提交后的笔画才会同步给别人；你作画时的草稿别人看不到，也不会记录绘画过程。</li>' +
          '<li>其他玩家只会看到已经提交的结果；离席玩家轮到时会自动跳过。</li>' +
        '</ul></div>' +
        '<div class="rule-section"><h3>' + ico('eye') + '讨论与投票</h3><ul>' +
          '<li>2 圈画完后进入<b>讨论</b>：请面对面或线下语音讨论，到底是谁是伪画家？</li>' +
          '<li>房主点「开始投票」后，每位在座玩家投 1 票给一名其他在座玩家，确认后不可更改。</li>' +
          '<li><b>唯一最高票</b>的玩家被投出：若 TA 是伪画家，进入「最后一次观察 / 猜题」；否则伪画家直接获胜。</li>' +
          '<li><b>最高票打平</b>：无人被投出，伪画家没有被识破，直接获胜。</li>' +
        '</ul></div>' +
        '<div class="rule-section"><h3>' + ico('flag') + '伪画家的翻盘机会</h3><ul>' +
          '<li>伪画家被抓到后，可以先<b>最后一次观察</b>画作，再<b>输入一个词</b>来猜真正的题目。</li>' +
          '<li>猜中题目：伪画家<b>完美翻盘</b>获胜；猜错：真画家获胜。</li>' +
          '<li>伪画家中途离席：真画家直接获胜。</li>' +
          '<li>结算会公开伪画家、题目、猜题结果与每名玩家的得票统计。</li>' +
        '</ul></div>' +
        '<div class="rule-section"><h3>' + ico('refresh') + '房间与联机</h3><ul>' +
          '<li>3~10 人可开局，房主可选主题，一局结束后回等候室选主题再来一局。</li>' +
          '<li>刷新页面可自动回到座位并恢复进度，但<b>未提交的草稿会丢失</b>。</li>' +
          '<li>本游戏<b>没有语音与聊天</b>，讨论请线下进行；房主离开则房间解散。</li>' +
        '</ul></div>' +
      '</div>' +
      '<div class="modal-actions"><button class="btn btn-primary btn-lg" type="button" data-act="modal-close">知道了</button></div>';
  }

  function openRules() { openLayer('modal', rulesHTML()); }

  /* ============================================================
     首页
     ============================================================ */

  function landingHTML() {
    return '<div class="screen landing" data-screen="landing">' +
      '<div class="landing-top">' +
        '<button class="icon-btn" type="button" data-act="open-rules" aria-label="玩法规则">' + ico('help') + '<span>规则</span></button>' +
      '</div>' +
      '<div class="landing-main">' +
        '<section class="landing-hero">' +
          '<span class="hero-glow" aria-hidden="true"></span>' +
          use('logo-palette', '0 0 120 120', 'hero-badge') +
          '<h1 class="landing-title">冒牌艺术家闯纽约</h1>' +
          '<div class="landing-en"><span>A FAKE ARTIST</span><span>GOES TO NEW YORK</span></div>' +
          '<div class="landing-tag">' + ico('users') + '<span>3~10 人 · 共同完成画作</span></div>' +
          '<p class="landing-sub">你们之中混进了一个不知道题目的伪画家。每人每回合只画一笔，画完讨论后投票，把伪装者抓出来！</p>' +
        '</section>' +
        '<div class="landing-actions">' +
          '<button class="btn btn-primary btn-lg btn-block" type="button" data-act="open-create">' + ico('brush') + '创建房间</button>' +
          '<button class="btn btn-secondary btn-lg btn-block" type="button" data-act="open-join">' + ico('link') + '加入房间</button>' +
        '</div>' +
        '<div class="landing-steps">' +
          '<div class="step-mini"><b>房主定主题</b><span>6 类主题直接选</span></div>' +
          '<div class="step-mini"><b>每人一笔</b><span>两圈完成画作</span></div>' +
          '<div class="step-mini"><b>抓伪画家</b><span>讨论投票 + 猜题</span></div>' +
        '</div>' +
      '</div>' +
      '<div class="landing-foot">线上绘画 · 线下讨论 · 只画一笔你想好了吗</div>' +
      '<div class="credit">@imStar100</div>' +
    '</div>';
  }

  function renderLanding() {
    _view = null;
    closeLayer(true);
    clearAllTimers();
    _pendingOverride = null;
    _resultHidden = false;
    _resultKeyShown = '';
    teardownGame();
    S = null;
    _waitStructSig = '';
    _gameBuiltFor = '';
    _phaseKey = '';
    _startToastKey = '';
    if (!appEl) return;
    appEl.dataset.screen = 'landing';
    appEl.innerHTML = landingHTML();
    markReady();
    scrollTop();
    if (_urlRoom && !_bootJoinUsed) {
      _bootJoinUsed = true;
      var r = _urlRoom;
      _urlRoom = '';
      try { window.history.replaceState(null, '', window.location.pathname + window.location.hash); } catch (e) { /* ignore */ }
      openJoin(r);
    }
  }

  /* ============================================================
     创建 / 加入房间弹层
     ============================================================ */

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
        '<div><h2 class="sheet-title" id="sheetTitle">创建房间<small>开局前在等候室选主题 · 3~10 人</small></h2></div>' +
        '<button class="sheet-close" type="button" data-act="sheet-close" aria-label="关闭">' + ico('close') + '</button>' +
      '</div>' +
      '<div class="sheet-body">' +
        '<div class="field"><label for="createName">你的昵称</label>' +
          '<input id="createName" type="text" maxlength="12" autocomplete="nickname" placeholder="1~12 个字" value="' + esc(name) + '"></div>' +
        '<p class="sheet-note">创建后把 4 位房间号发给朋友。人齐后由你在等候室直接选择本局主题并开局，不需要主题投票。</p>' +
        '<p class="sheet-err" id="createErr" role="alert"></p>' +
      '</div>' +
      '<div class="sheet-actions"><button class="btn btn-primary btn-lg" type="button" data-act="create-submit">' + ico('arrow') + '创建房间</button></div>';
  }

  function openCreate() {
    openLayer('sheet', createSheetHTML(prefillName()), function (panel) {
      var input = panel.querySelector('#createName');
      if (input && !input.value) {
        window.setTimeout(function () {
          if (input.isConnected) { try { input.focus(); } catch (e) { /* ignore */ } }
        }, 90);
      }
    });
  }

  async function submitCreate(btn) {
    var nameEl = document.getElementById('createName');
    var errEl = document.getElementById('createErr');
    var v = (window.FAGame && FAGame.validateName)
      ? FAGame.validateName(nameEl ? nameEl.value : '')
      : { ok: false, error: '请输入昵称' };
    if (!v.ok) {
      if (nameEl) { try { nameEl.focus(); } catch (e) { /* ignore */ } }
      showErr(errEl, v.error || '请先输入昵称');
      return;
    }
    if (!hasFAN() || typeof FAN.createRoom !== 'function') {
      showErr(errEl, '联机模块还没准备好，刷新页面再试');
      return;
    }
    showErr(errEl, '');
    busy(btn, true, '正在创建房间…');
    try {
      _leaving = false;
      await FAN.createRoom({ name: v.name, pending: { category: 'animal' } });
      closeLayer();
      toast('房间开好了，把房间号发给朋友', 'ok');
      if (appEl.dataset.screen !== 'waiting') {
        var vw = FAN.getRoomView();
        if (vw && vw.status === 'waiting') renderWaiting(vw);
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
        '<div class="field"><label for="joinCode">房间号</label>' +
          '<input class="code" id="joinCode" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="one-time-code" placeholder="0000" value="' + esc(code) + '"></div>' +
        '<div class="field"><label for="joinName">你的昵称</label>' +
          '<input id="joinName" type="text" maxlength="12" autocomplete="nickname" placeholder="1~12 个字" value="' + esc(prefillName()) + '"></div>' +
        '<p class="sheet-err" id="joinErr" role="alert"></p>' +
      '</div>' +
      '<div class="sheet-actions"><button class="btn btn-primary btn-lg" type="button" data-act="join-submit">' + ico('arrow') + '加入房间</button></div>';
  }

  function openJoin(code) {
    var c = String(code == null ? '' : code).replace(/\D/g, '').slice(0, 4);
    openLayer('sheet', joinSheetHTML(c), function (panel) {
      var codeEl = panel.querySelector('#joinCode');
      var nameEl = panel.querySelector('#joinName');
      window.setTimeout(function () {
        if (c && nameEl && nameEl.isConnected) { try { nameEl.focus(); } catch (e) { /* ignore */ } }
        else if (!c && codeEl && codeEl.isConnected) { try { codeEl.focus(); } catch (e) { /* ignore */ } }
      }, 90);
    });
  }

  async function submitJoin(btn) {
    var codeEl = document.getElementById('joinCode');
    var nameEl = document.getElementById('joinName');
    var errEl = document.getElementById('joinErr');
    var code = String(codeEl ? codeEl.value : '').replace(/\D/g, '').slice(0, 4);
    if (codeEl) codeEl.value = code;
    if (code.length !== 4) {
      showErr(errEl, '请输入 4 位数字房间号');
      if (codeEl) { try { codeEl.focus(); } catch (e) { /* ignore */ } }
      return;
    }
    var v = (window.FAGame && FAGame.validateName)
      ? FAGame.validateName(nameEl ? nameEl.value : '')
      : { ok: false, error: '请先输入昵称' };
    if (!v.ok) {
      showErr(errEl, v.error || '请先输入昵称');
      if (nameEl) { try { nameEl.focus(); } catch (e) { /* ignore */ } }
      return;
    }
    if (!hasFAN() || typeof FAN.joinRoom !== 'function') {
      showErr(errEl, '联机模块还没准备好，刷新页面再试');
      return;
    }
    showErr(errEl, '');
    busy(btn, true, '正在加入房间…');
    try {
      _leaving = false;
      await FAN.joinRoom({ code: code, name: v.name });
      closeLayer();
      toast('加入房间成功', 'ok');
      var vw = FAN.getRoomView();
      if (vw && vw.status === 'waiting' && appEl.dataset.screen !== 'waiting') {
        renderWaiting(vw);
      } else if (!S && hasFAN() && typeof FAN.pull === 'function') {
        try { FAN.pull(); } catch (e) { /* ignore */ }
      }
    } catch (err) {
      busy(btn, false);
      showErr(errEl, netErrorText(err, '加入失败，请检查房间号后再试'));
    }
  }

  /* ============================================================
     等候室
     ============================================================ */

  function waitStructSig(v) {
    return [v.code, v.seat, v.isHost ? 1 : 0, v.status].join('|');
  }

  function waitingHTML(v) {
    var code = v.code || '';
    var host = !!v.isHost;
    return '<div class="screen waiting" data-screen="waiting">' +
      '<div class="room-card">' +
        '<div class="room-top">' +
          '<span class="eyebrow">房间号 · ROOM CODE</span>' +
          '<span class="net-chip" id="waitNetChip"><span class="net-dot"></span><span class="net-text">在线</span></span>' +
        '</div>' +
        '<span class="room-code" id="roomCode">' + esc(code) + '</span>' +
        '<div class="invite-line">' + ico('link') + '<span class="invite-url" id="inviteUrl">' + esc(inviteURL(code)) + '</span></div>' +
        '<div class="room-actions">' +
          '<button class="btn btn-secondary" type="button" data-act="copy-invite">' + ico('copy') + '复制邀请</button>' +
          '<button class="btn btn-secondary" type="button" data-act="share-invite">' + ico('share') + '分享邀请</button>' +
        '</div>' +
      '</div>' +
      '<div class="card" id="seatCard">' +
        '<div class="section-title"><span>画室成员</span><span class="st-count" id="seatCountLabel"></span></div>' +
        '<div class="seat-grid" id="seatGrid"></div>' +
      '</div>' +
      '<div class="card" id="themeCard">' +
        '<div class="section-title"><span>本局主题</span><span class="st-count" id="themeRoleLabel"></span></div>' +
        '<div class="theme-grid" id="themeGrid"></div>' +
        '<p class="theme-summary" id="themeSummary"></p>' +
        '<p class="theme-hint" id="themeHint"></p>' +
      '</div>' +
      '<div class="wait-footer">' +
        (host ? '<button class="btn btn-primary btn-lg btn-block" type="button" id="startBtn" data-act="start-game">' + ico('brush') + '开始游戏</button>' : '') +
        '<div class="host-hint" id="hostHint">' + ico('users') + '<span id="hostHintText"></span></div>' +
        '<div style="display:flex;justify-content:center;gap:6px;flex-wrap:wrap">' +
          '<button class="btn btn-text" type="button" data-act="open-rules">' + ico('help') + '玩法规则</button>' +
          '<button class="btn btn-text" type="button" data-act="leave-room">' + ico('exit') + '离开房间</button>' +
        '</div>' +
      '</div>' +
      '<p class="net-note" id="waitNetNote">3~10 人 · 房间 ' + esc(code) + ' · 冒牌艺术家闯纽约</p>' +
    '</div>';
  }

  function seatsGridHTML(v) {
    var bySeat = {};
    (v.seats || []).forEach(function (s) { bySeat[s.seatIndex] = s; });
    var html = '';
    for (var i = 0; i < MAX_SEATS; i++) {
      var s = bySeat[i];
      if (!s) {
        html += '<div class="seat empty" data-seat="' + i + '">' +
          '<span class="seat-avatar">' + (i + 1) + '</span>' +
          '<div class="seat-body"><div class="seat-name"><span>空位</span></div><div class="seat-role">等朋友加入</div></div>' +
        '</div>';
        continue;
      }
      var me = s.seatIndex === v.seat;
      var host = s.seatIndex === 0;
      html += '<div class="seat' + (me ? ' is-me' : '') + '" data-seat="' + s.seatIndex + '" style="--seat:' + colorByIndex(s.seatIndex) + '">' +
        '<span class="seat-avatar">' + esc(firstChar(s.name)) + '</span>' +
        '<div class="seat-body">' +
          '<div class="seat-name"><span>' + esc(s.name) + '</span>' + (me ? '<em>我</em>' : '') + '</div>' +
          '<div class="seat-role">' + (host ? '<span class="host-star">' + ico('crown') + '房主</span>' : '已就位') + '</div>' +
        '</div>' +
      '</div>';
    }
    return html;
  }

  function updateWaiting(v) {
    if (!v || !appEl || appEl.dataset.screen !== 'waiting') return;
    var count = (v.seats || []).length;
    var grid = document.getElementById('seatGrid');
    if (grid) grid.innerHTML = seatsGridHTML(v);
    var label = document.getElementById('seatCountLabel');
    if (label) label.textContent = count + ' / ' + MAX_SEATS + ' 人';

    var themeGrid = document.getElementById('themeGrid');
    if (themeGrid) {
      var mode = v.isHost ? 'host' : 'readonly';
      if (themeGrid.dataset.mode !== mode) {
        themeGrid.dataset.mode = mode;
        themeGrid.innerHTML = categoryList().map(function (c) {
          var sample = (c.words || []).slice(0, 3).join(' / ');
          if (v.isHost) {
            return '<button class="theme-btn" type="button" data-act="pick-theme" data-v="' + esc(c.id) + '" aria-pressed="false">' +
              '<b>' + esc(c.name) + '</b><span>' + esc(sample) + '</span></button>';
          }
          return '<div class="theme-chip" data-v="' + esc(c.id) + '"><b>' + esc(c.name) + '</b><span>' + esc(sample) + '</span></div>';
        }).join('');
      }
      var sel = (v.pending && v.pending.category) || 'animal';
      Array.prototype.forEach.call(themeGrid.children, function (el) {
        var on = el.dataset.v === sel;
        el.classList.toggle('is-sel', on);
        if (el.tagName === 'BUTTON') el.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      var summary = document.getElementById('themeSummary');
      if (summary) summary.textContent = '本局主题：' + categoryName(sel);
      var hint = document.getElementById('themeHint');
      if (hint) {
        hint.textContent = v.isHost
          ? '开局前可直接点选主题；开局后题目会从该主题词库中随机抽取。'
          : '主题由房主在每局开始前直接决定，开局后题目会从该主题词库中随机抽取。';
      }
    }
    var roleLabel = document.getElementById('themeRoleLabel');
    if (roleLabel) roleLabel.textContent = v.isHost ? '由房主决定' : '成员只读';

    var startBtn = document.getElementById('startBtn');
    if (startBtn) startBtn.disabled = !v.canStart;
    var hintEl = document.getElementById('hostHintText');
    if (hintEl) {
      if (v.isHost) {
        hintEl.textContent = v.canStart
          ? '人齐了！点上面按钮即可开局（3~10 人）。'
          : '还差 ' + Math.max(0, MIN_SEATS - count) + ' 位伙伴才能开局，把房间号发给朋友吧（3~10 人）。';
      } else {
        hintEl.textContent = count >= MIN_SEATS
          ? '人齐了，等房主选好主题并开始游戏吧。'
          : '还差 ' + Math.max(0, MIN_SEATS - count) + ' 位伙伴，把房间号发给朋友吧（至少 3 人）。';
      }
    }
    refreshNetUI();
  }

  function renderWaiting(view) {
    if (!view || !view.code) return;
    if (view.isHost && _pendingOverride && view.status === 'waiting'
      && view.pending && view.pending.category !== _pendingOverride.category) {
      var copy = Object.assign({}, view);
      copy.pending = { category: _pendingOverride.category };
      view = copy;
    }
    if (view.seat !== null && view.seat !== undefined) _mySeatCache = view.seat;
    _roomCodeCache = view.code;
    _startToastKey = '';
    if (view.status !== 'waiting') {
      if (!S && hasFAN() && typeof FAN.pull === 'function') {
        try { FAN.pull(); } catch (e) { /* ignore */ }
      }
      return;
    }
    _view = view;
    if (appEl.dataset.screen !== 'waiting') {
      closeLayer(true);
      clearAllTimers();
      teardownGame();
      S = null;
      _phaseKey = '';
      _pendingOverride = _pendingOverride || null;
      appEl.dataset.screen = 'waiting';
      appEl.innerHTML = waitingHTML(view);
      _waitStructSig = waitStructSig(view);
      scrollTop();
    } else if (_waitStructSig !== waitStructSig(view)) {
      closeLayer(true);
      appEl.innerHTML = waitingHTML(view);
      _waitStructSig = waitStructSig(view);
    }
    updateWaiting(view);
    markReady();
  }

  function hostSetWaiting(cat) {
    if (!_view || !_view.isHost || appEl.dataset.screen !== 'waiting') return;
    if (!validCategory(cat)) return;
    var cur = (_view.pending && _view.pending.category) || 'animal';
    if (cur === cat) return;
    _view = Object.assign({}, _view, { pending: { category: cat } });
    _pendingOverride = { category: cat };
    updateWaiting(_view);
    if (!hasFAN() || typeof FAN.setWaiting !== 'function') {
      _pendingOverride = null;
      return;
    }
    var p = null;
    try { p = FAN.setWaiting({ category: cat }); } catch (e) { p = Promise.resolve(false); }
    Promise.resolve(p).then(function (ok) {
      if (_pendingOverride && _pendingOverride.category === cat) _pendingOverride = null;
      if (ok === false) {
        toast('主题没保存成功，再试一次', 'warn');
        if (!S && appEl.dataset.screen === 'waiting') {
          _waitStructSig = '';
          var v = hasFAN() ? FAN.getRoomView() : null;
          if (v && v.status === 'waiting') renderWaiting(v);
        }
      } else if (!S && appEl.dataset.screen === 'waiting') {
        _view = _view ? Object.assign({}, _view, { pending: { category: cat } }) : _view;
        updateWaiting(_view);
      }
    }).catch(function () {
      if (_pendingOverride && _pendingOverride.category === cat) _pendingOverride = null;
      syncWarn('主题没保存成功，正在重试…');
      if (!S && appEl.dataset.screen === 'waiting') {
        var v = hasFAN() ? FAN.getRoomView() : null;
        if (v && v.status === 'waiting') renderWaiting(v);
      }
    });
  }

  async function startGame() {
    if (!hasFAN() || !_view || !_view.isHost) return;
    if (!_view.canStart) {
      toast('至少 3 人才能开局，再等等朋友吧', 'warn');
      return;
    }
    if (!window.FAGame || typeof FAGame.createGame !== 'function') {
      toast('游戏模块还没准备好，刷新页面再试', 'err');
      return;
    }
    var btn = document.getElementById('startBtn');
    var cat = (_view.pending && _view.pending.category) || 'animal';
    if (!validCategory(cat)) cat = 'animal';
    var gameNo = (Number(_view.gameNo) || 0) + 1;
    var st = FAGame.createGame({
      seats: _view.seats,
      gameNo: gameNo,
      category: cat,
      bank: window.FA_WORDS,
      rng: Math.random
    });
    if (!st) {
      toast('开局失败：人数或主题不合法', 'err');
      return;
    }
    busy(btn, true, '正在开局…');
    var ok = false;
    try { ok = await FAN.startGame(st); } catch (e) { ok = false; }
    if (!ok) {
      busy(btn, false);
      toast('开局失败，网络不太稳，请再试一次', 'err');
      return;
    }
    closeLayer(true);
    clearAllTimers();
    teardownGame();
    _view = null;
    S = st;
    _pendingOverride = null;
    _phaseKey = '';
    _gameBuiltFor = '';
    renderGame();
    maybeToastFirstPlayer();
  }

  /* ============================================================
     对局：构建与局部绘制
     ============================================================ */

  function gameHTML() {
    var code = roomCode();
    return '<div class="screen game" data-screen="game">' +
      '<header class="hud">' +
        '<div class="hud-row">' +
          '<div class="hud-left">' + use('logo-palette', '0 0 120 120', 'hud-logo') + '<span class="chip" id="phaseChip"></span></div>' +
          '<div class="hud-right">' +
            '<span class="net-chip" id="netChip"><span class="net-dot"></span><span class="net-text">在线</span></span>' +
            '<button class="icon-btn" type="button" data-act="open-rules" aria-label="玩法规则">' + ico('help') + '<span class="ico-label">规则</span></button>' +
          '</div>' +
        '</div>' +
        '<div class="hud-row">' +
          '<div class="hud-left"><span class="chip chip-soft" id="progressChip"></span></div>' +
          '<div class="hud-right">' +
            '<button class="hud-mini" type="button" id="abortBtn" data-act="host-abort" hidden>结束本局</button>' +
            '<button class="hud-mini" type="button" data-act="leave-room">离开</button>' +
          '</div>' +
        '</div>' +
      '</header>' +
      '<div class="banner-card" id="bannerCard">' +
        '<div class="banner-title" id="bannerTitle"></div>' +
        '<div class="banner-sub" id="bannerSub"></div>' +
      '</div>' +
      '<div class="secret-card" id="secretCard" role="button" tabindex="0" data-act="toggle-secret" aria-pressed="false" aria-disabled="false">' +
        '<div class="secret-side"><span class="secret-label" id="secretLabel">本局题目</span><span class="secret-theme" id="secretTheme"></span></div>' +
        '<div class="secret-body"><span class="secret-main" id="secretMain">?</span><span class="secret-hint" id="secretHint">点此秘密查看</span><span class="secret-note" id="secretNote" hidden></span></div>' +
      '</div>' +
      '<div class="canvas-card">' +
        '<div class="canvas-wrap" id="canvasWrap">' +
          '<canvas id="baseCanvas" aria-label="已提交的画作"></canvas>' +
          '<canvas id="draftCanvas" class="canvas-draft" aria-label="作画画布"></canvas>' +
          '<div class="canvas-empty" id="canvasEmpty">画布还空着 · 由当前画家开始第一笔</div>' +
        '</div>' +
      '</div>' +
      '<div class="players-card"><div class="players-strip" id="playersStrip"></div></div>' +
      '<section class="action-card" id="actionCard" aria-live="polite"></section>' +
      '<p class="net-note" id="gameNetNote">房间 ' + esc(code) + ' · 冒牌艺术家闯纽约</p>' +
      '<div class="result-return-bar" id="resultReturnBar" hidden><button class="btn btn-secondary btn-lg" type="button" data-act="toggle-result">返回结算</button></div>' +
      '<div class="result-overlay" id="resultOverlay" hidden><div class="result-card" id="resultCard" role="dialog" aria-modal="true" aria-label="本局结算"></div></div>' +
    '</div>';
  }

  function teardownGame() {
    if (_canvas) {
      try { _canvas.destroy(); } catch (e) { /* ignore */ }
      _canvas = null;
    }
    _gameBuiltFor = '';
  }

  function clearAllTimers() {
    if (_retryTimer) { window.clearTimeout(_retryTimer); _retryTimer = null; }
    if (_pumpTimer) { window.clearTimeout(_pumpTimer); _pumpTimer = null; }
  }

  function bindCanvas() {
    var base = document.getElementById('baseCanvas');
    var draft = document.getElementById('draftCanvas');
    if (!base || !draft || !window.FACanvas) { _canvas = null; return; }
    try {
      _canvas = window.FACanvas.create({
        base: base,
        draft: draft,
        onDraftChange: function () { updateDraftButtons(); }
      });
    } catch (e) {
      console.error('[FAR] canvas init failed:', e);
      _canvas = null;
    }
  }

  function buildGame() {
    closeLayer(true);
    teardownGame();
    appEl.dataset.screen = 'game';
    appEl.innerHTML = gameHTML();
    _gameBuiltFor = roomCode() + '|' + (S.gameNo || 0);
    _phaseKey = '';
    bindCanvas();
    paintGame();
    scrollTop();
  }

  function renderGame() {
    if (!S || !S.phase || S.phase === 'waiting' || S.phase === 'finished') {
      if (hasFAN()) {
        try {
          var v = FAN.getRoomView();
          if (v && v.status === 'waiting') { renderWaiting(v); return; }
        } catch (e) { /* ignore */ }
      }
      renderLanding();
      return;
    }
    if (!appEl || appEl.dataset.screen === 'landing') {
      if (!hasFAN() || FAN.getSeat() === null || FAN.getSeat() === undefined) {
        renderLanding();
        return;
      }
    }
    markReady();
    var gk = roomCode() + '|' + (S.gameNo || 0);
    if (appEl.dataset.screen !== 'game' || _gameBuiltFor !== gk) {
      buildGame();
      return;
    }
    paintGame();
  }

  function phaseKey(st) {
    if (!st) return '';
    return [(st.gameNo || 0), st.phase || '', st.phase === 'draw' ? (st.turn || 0) : ''].join('|');
  }

  function myPendingAct() {
    if (!S || !S.acts) return null;
    var a = S.acts[String(mySeat())];
    return a && a.type ? a : null;
  }
  function isPending() { return !!myPendingAct(); }

  function progressText() {
    var G = window.FAGame;
    if (!G || !S) return '';
    var info = G.roundInfo(S);
    if (S.phase === 'draw') {
      return '第 ' + info.round + ' / ' + info.totalRounds + ' 圈 · 第 ' + info.inRound + ' / ' + ((S.order && S.order.length) || 0) + ' 笔';
    }
    if (S.phase === 'discuss') return '2 圈已完成 · 共 ' + info.totalStrokes + ' 笔';
    if (S.phase === 'vote') {
      var active = G.activeSeats(S);
      var votes = S.votes || {};
      var k = active.filter(function (s) { return votes[String(s)] != null; }).length;
      return '已投 ' + k + ' / ' + active.length;
    }
    if (S.phase === 'observe') return '投票完成 · 等待猜题';
    if (S.phase === 'guess') return '猜题中 · 输入一个词';
    if (S.phase === 'result') return '本局结束';
    return '';
  }

  function paintSecret() {
    var card = document.getElementById('secretCard');
    if (!card) return;
    var G = window.FAGame;
    var my = mySeat();
    var label = document.getElementById('secretLabel');
    var themeEl = document.getElementById('secretTheme');
    var main = document.getElementById('secretMain');
    var hint = document.getElementById('secretHint');
    var note = document.getElementById('secretNote');
    if (note) { note.textContent = ''; note.hidden = true; }
    if (label) label.textContent = '本局题目';
    if (themeEl) themeEl.textContent = '主题：' + categoryName(S.category);
    var role = (G && G.myRole) ? G.myRole(S, my) : (S.fakeSeat === my ? 'fake' : 'artist');

    if (S.phase === 'result') {
      if (main) main.textContent = S.word || '?';
      if (hint) hint.textContent = '本局结束 · 题目已公开';
      card.className = 'secret-card is-revealed is-locked';
      card.setAttribute('aria-pressed', 'true');
      card.setAttribute('aria-disabled', 'true');
      return;
    }
    if (role === 'fake') {
      if (main) main.textContent = '?';
      if (hint) hint.textContent = '你是伪画家';
      if (note) { note.textContent = '看不到本轮绘画主题'; note.hidden = false; }
      card.className = 'secret-card is-fake is-locked';
      card.setAttribute('aria-pressed', 'false');
      card.setAttribute('aria-disabled', 'true');
      return;
    }
    if (main) main.textContent = _secretVisible ? (S.word || '?') : '?';
    if (hint) hint.textContent = _secretVisible ? '再点隐藏' : '点此秘密查看';
    card.className = 'secret-card' + (_secretVisible ? ' is-revealed' : '');
    card.setAttribute('aria-pressed', _secretVisible ? 'true' : 'false');
    card.setAttribute('aria-disabled', 'false');
  }

  function toggleSecret() {
    if (!S || S.phase === 'result') return;
    var G = window.FAGame;
    var my = mySeat();
    var role = (G && G.myRole) ? G.myRole(S, my) : 'artist';
    if (role === 'fake') return;
    _secretVisible = !_secretVisible;
    paintSecret();
  }

  function playersHTML() {
    var G = window.FAGame;
    var my = mySeat();
    var seats = S.order || [];
    var departed = S.departed || [];
    var cur = S.phase === 'draw' && G ? G.currentSeat(S) : null;
    var votes = S.votes || {};
    var acts = S.acts || {};
    return seats.map(function (seat) {
      var isMe = seat === my;
      var isOut = departed.indexOf(seat) >= 0;
      var isCur = S.phase === 'draw' && cur === seat && !isOut;
      var isFakeReveal = S.phase === 'result' && S.fakeSeat === seat;
      var color = seatColorOf(S, seat);
      var name = G ? G.nameOf(S, seat) : ('玩家' + (seat + 1));
      var tag = '';
      if (isOut) tag = '已离席';
      else if (isFakeReveal) tag = '伪画家';
      else if (S.phase === 'draw') {
        if (isCur) tag = '作画中';
        else {
          var a = acts[String(seat)];
          if (a && (a.type === 'stroke' || a.type === 'skip')) tag = a.type === 'skip' ? '跳过' : '已提交';
        }
      } else if (S.phase === 'vote') {
        var voted = votes[String(seat)] != null || !!(acts[String(seat)] && acts[String(seat)].type === 'vote');
        if (voted) tag = '已投';
      }
      var cls = 'p-chip' + (isMe ? ' is-me' : '') + (isCur ? ' is-turn' : '') + (isOut ? ' is-out' : '') + (isFakeReveal ? ' is-fake' : '');
      return '<div class="' + cls + '" data-seat="' + seat + '" style="--seat:' + color + '">' +
        '<span class="p-dot"></span>' +
        '<span class="p-name"><span>' + esc(name) + '</span>' + (isMe ? '<em>我</em>' : '') + '</span>' +
        (tag ? '<span class="p-tag">' + tag + '</span>' : '') +
      '</div>';
    }).join('');
  }

  function syncCanvasEmpty() {
    var empty = document.getElementById('canvasEmpty');
    if (!empty) return;
    var hasCommitted = !!(S && S.strokes && S.strokes.length > 0);
    var hasDraft = !!(_canvas && _canvas.hasDraft());
    empty.hidden = hasCommitted || hasDraft;
  }

  function updateDraftButtons() {
    var has = !!(_canvas && _canvas.hasDraft());
    var c = document.getElementById('clearDraftBtn');
    if (c) c.disabled = !has;
    var b = document.getElementById('submitStrokeBtn');
    if (b) b.disabled = !has;
    syncCanvasEmpty();
  }

  function widthBtnHTML(w) {
    var label = w === 4 ? '细' : w === 8 ? '标准' : w === 16 ? '粗' : '特粗';
    var h = w <= 4 ? 3 : w <= 8 ? 5 : w <= 16 ? 8 : 12;
    var sel = w === _currentWidth;
    return '<button class="width-btn' + (sel ? ' is-sel' : '') + '" type="button" data-act="set-width" data-v="' + w + '" aria-pressed="' + (sel ? 'true' : 'false') + '">' +
      '<i style="height:' + h + 'px"></i><span>' + label + '</span></button>';
  }

  function pendingWaitHTML(sub) {
    return '<div class="action-wait"><span class="wait-spinner" aria-hidden="true"></span><b>已提交，等待确认…</b><span>' + esc(sub || '房主确认后自动进入下一步。') + '</span></div>';
  }

  function waitHTML(title, sub) {
    return '<div class="action-wait"><b>' + title + '</b><span>' + sub + '</span></div>';
  }

  function paintAction() {
    var el = document.getElementById('actionCard');
    if (!el || !S) return;
    var G = window.FAGame;
    var phase = S.phase;
    var my = mySeat();
    var pending = isPending();

    if (phase === 'result') {
      el.hidden = true;
      el.className = 'action-card';
      el.innerHTML = '';
      return;
    }
    el.hidden = false;
    el.className = 'action-card';

    if (phase === 'draw') {
      var cur = G.currentSeat(S);
      var mine = cur === my && G.isActive(S, my);
      var info = G.roundInfo(S);
      var totalInRound = (S.order && S.order.length) || 0;
      var roundText = '第 ' + info.round + ' / ' + info.totalRounds + ' 圈 · 第 ' + info.inRound + ' / ' + totalInRound + ' 笔';
      if (mine) {
        if (pending) {
          el.className = 'action-card is-waiting';
          el.innerHTML = pendingWaitHTML('房主确认后轮到下一位画家。');
          return;
        }
        el.innerHTML =
          '<div class="action-head">' +
            '<div class="action-title"><span class="dot" style="--seat:' + seatColorOf(S, my) + '"></span>你的回合 · ' + roundText + '</div>' +
            '<div class="action-sub">用一笔完成创作；不满意可以先清空重画，确认后提交。</div>' +
          '</div>' +
          '<div class="width-row" role="group" aria-label="画笔粗细"><span class="width-label">画笔</span>' + G.WIDTHS.map(widthBtnHTML).join('') + '</div>' +
          '<div class="draw-actions">' +
            '<button class="btn btn-secondary" id="clearDraftBtn" type="button" data-act="clear-draft" disabled>' + ico('refresh') + '清空</button>' +
            '<button class="btn btn-primary" id="submitStrokeBtn" type="button" data-act="submit-stroke" disabled>' + ico('check') + '提交本笔</button>' +
          '</div>' +
          '<button class="btn btn-skip" id="skipTurnBtn" type="button" data-act="skip-turn">跳过本回合</button>' +
          '<p class="action-note">画布上只有已提交的笔画会同步给别人；提交后不可撤回。</p>';
        updateDraftButtons();
        return;
      }
      var curName = cur != null ? G.nameOf(S, cur) : '其他画家';
      el.className = 'action-card is-waiting';
      var extra = !G.isActive(S, my) ? ' 你已离席，正在观战。' : '';
      el.innerHTML = waitHTML(
        '正在观看 ' + esc(curName) + ' 作画',
        roundText + ' · 只显示已提交的笔画。' + extra
      );
      return;
    }

    if (phase === 'discuss') {
      if (netIsHost() && G.canStartVote(S, my)) {
        el.innerHTML =
          '<div class="action-head"><div class="action-title">讨论时间</div><div class="action-sub">和伙伴线下讨论：谁在假装知道题目？</div></div>' +
          '<button class="btn btn-primary btn-lg btn-block" type="button" data-act="start-vote">' + ico('eye') + '开始投票 →</button>' +
          '<p class="action-note">想好之后由房主开始投票；每位在座玩家只能投一次。</p>';
      } else {
        el.className = 'action-card is-waiting';
        el.innerHTML = waitHTML('等待房主开始投票', '仔细看看每一笔，和伙伴线下讨论谁是伪画家。');
      }
      return;
    }

    if (phase === 'vote') {
      var active = G.activeSeats(S);
      var votes = S.votes || {};
      if (!G.isActive(S, my)) {
        el.className = 'action-card is-waiting';
        el.innerHTML = waitHTML('你已离席', '本局投票无需参与，等待结果即可。');
        return;
      }
      if (votes[String(my)] != null) {
        var votedCount = active.filter(function (s) { return votes[String(s)] != null; }).length;
        el.className = 'action-card is-waiting';
        el.innerHTML = waitHTML(
          '已投 · 等待其他画家（已投 ' + votedCount + ' / ' + active.length + '）',
          '计票完成后会在结算里公开所有投票。'
        );
        return;
      }
      if (pending) {
        el.className = 'action-card is-waiting';
        el.innerHTML = pendingWaitHTML('等待房主确认你的投票。');
        return;
      }
      var candidates = active.filter(function (s) { return s !== my; });
      var sel = candidates.indexOf(_draft.voteTarget) >= 0 ? _draft.voteTarget : null;
      if (sel === null) _draft.voteTarget = null;
      var voteSig = phaseKey(S) + '|' + my + '|' + candidates.map(function (s) {
        return s + ':' + G.nameOf(S, s) + ':' + seatColorOf(S, s);
      }).join(',');
      if (el.dataset.voteSig === voteSig && document.getElementById('confirmVoteBtn')) return;
      el.innerHTML =
        '<div class="action-head"><div class="action-title">投票 · 找出伪画家</div><div class="action-sub">谁的画笔露出了破绽？选择一位你怀疑的画家。</div></div>' +
        '<div class="vote-grid">' +
          candidates.map(function (s) {
            var on = sel === s;
            return '<button class="vote-btn' + (on ? ' is-sel' : '') + '" type="button" data-act="pick-vote" data-v="' + s + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
              '<span class="dot" style="--seat:' + seatColorOf(S, s) + '"></span><span class="vote-name">' + esc(G.nameOf(S, s)) + '</span></button>';
          }).join('') +
        '</div>' +
        '<button class="btn btn-primary btn-lg btn-block" type="button" id="confirmVoteBtn" data-act="confirm-vote"' + (sel == null ? ' disabled' : '') + '>确认投票</button>' +
        '<p class="action-note">只能投给一位其他在座玩家，确认后不可更改。</p>';
      el.dataset.voteSig = voteSig;
      return;
    }

    if (phase === 'observe') {
      var isFakeObs = S.fakeSeat === my && G.isActive(S, my);
      if (isFakeObs && pending) {
        el.className = 'action-card is-waiting';
        el.innerHTML = pendingWaitHTML('房主确认后进入猜题。');
        return;
      }
      if (isFakeObs) {
        el.innerHTML =
          '<div class="action-head"><div class="action-title">最后一次观察</div><div class="action-sub">最后一次机会，记住这幅画。</div></div>' +
          '<button class="btn btn-primary btn-lg btn-block" type="button" data-act="begin-guess">我想好了 · 开始猜题 →</button>' +
          '<p class="action-note">接下来会输入一个词来猜题目，只能提交一次。</p>';
      } else {
        el.className = 'action-card is-waiting';
        el.innerHTML = waitHTML('等待伪画家开始猜题', '已经抓到伪画家，TA 还有一次猜题翻盘机会。');
      }
      return;
    }

    if (phase === 'guess') {
      var isFakeGuess = S.fakeSeat === my && G.isActive(S, my);
      if (isFakeGuess && pending) {
        el.className = 'action-card is-waiting';
        el.innerHTML = pendingWaitHTML('房主确认后公布结果。');
        return;
      }
      if (isFakeGuess) {
        var guessSig = phaseKey(S) + '|' + my + '|fake';
        if (el.dataset.guessSig === guessSig && document.getElementById('guessInput')) {
          syncGuessInput();
          return;
        }
        var maxLen = G.MAX_GUESS_LENGTH || 12;
        el.innerHTML =
          '<div class="action-head"><div class="action-title">伪画家的最后翻盘机会</div></div>' +
          '<div class="guess-question">这幅画的题目是什么？</div>' +
          '<div class="guess-hint">输入一个词来猜题目 · 只能提交一次，答错则真画家获胜</div>' +
          '<div class="guess-input-row">' +
            '<input class="guess-input" id="guessInput" type="text" enterkeyhint="done" maxlength="' + maxLen + '" placeholder="输入你猜的题目…" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="输入你猜的题目" value="' + esc(_draft.guess || '') + '">' +
            '<button class="btn btn-primary guess-submit" id="submitGuessBtn" type="button" data-act="submit-guess"' + (G.normalizeGuessAnswer && G.normalizeGuessAnswer(_draft.guess) ? '' : ' disabled') + '>提交</button>' +
          '</div>' +
          '<p class="action-note">只能猜一次，提交后不可更改；最多 ' + maxLen + ' 个字。</p>';
        el.dataset.guessSig = guessSig;
        syncGuessInput();
      } else {
        el.className = 'action-card is-waiting';
        el.innerHTML = waitHTML('等待伪画家猜题', '伪画家正在输入猜测的题目，猜中即可翻盘。');
      }
      return;
    }

    el.className = 'action-card is-waiting';
    el.innerHTML = waitHTML('请稍候…', '');
  }

  function tallyHTML() {
    var G = window.FAGame;
    var vr = S.voteResult;
    if (!vr) return '<p class="tally-empty">本局未进行投票</p>';
    var active = G.activeSeats(S);
    var counts = vr.counts || {};
    var topSeats = vr.topSeats || [];
    var votes = S.votes || {};
    var max = 0;
    active.forEach(function (s) { var n = Number(counts[String(s)]) || 0; if (n > max) max = n; });
    var rows = active.map(function (seat) {
      var n = Number(counts[String(seat)]) || 0;
      var isTop = topSeats.indexOf(seat) >= 0;
      var voters = active.filter(function (v) { return Number(votes[String(v)]) === seat; }).map(function (v) { return G.nameOf(S, v); });
      var pct = max > 0 && n > 0 ? Math.max(8, Math.round(n / max * 100)) : 0;
      return '<div class="tally-row' + (isTop ? ' is-top' : '') + '" style="--seat:' + seatColorOf(S, seat) + '">' +
        '<div class="tally-top">' +
          '<span class="dot"></span>' +
          '<span class="tally-name"><span>' + esc(G.nameOf(S, seat)) + '</span>' + (isTop ? '<em>最高票</em>' : '') + '</span>' +
          '<span class="tally-count">' + n + ' 票</span>' +
        '</div>' +
        '<div class="tally-bar"><i style="width:' + pct + '%"></i></div>' +
        '<div class="tally-voters">' + (voters.length ? '投给 TA：' + esc(voters.join('、')) : '无人投给 TA') + '</div>' +
      '</div>';
    }).join('');
    var note = '';
    if (topSeats.length > 1) note = '最高票打平（各 ' + max + ' 票），无人被投出';
    else if (vr.topSeat != null) {
      if (vr.fakeCaught) note = '唯一最高票：' + G.nameOf(S, vr.topSeat) + '（伪画家被识破）';
      else note = '大家投出了 ' + G.nameOf(S, vr.topSeat) + '，但伪画家另有其人';
    }
    return rows + (note ? '<div class="tally-note">' + esc(note) + '</div>' : '');
  }

  function guessResultText() {
    if (S.guess != null) {
      return '伪画家猜的是「' + S.guess + '」 · ' + (S.guessCorrect ? '猜对了，完美翻盘' : '猜错了');
    }
    if (S.endReason === 'fake-left') return '未进入猜题（伪画家离席）';
    return '未进入猜题';
  }

  function resultCardHTML() {
    var G = window.FAGame;
    var fakeName = (S.fakeSeat != null) ? G.nameOf(S, S.fakeSeat) : '未知';
    var host = netIsHost();
    return '<div class="result-head">' +
        '<div class="result-badge">' + esc(G.resultBadge(S)) + '</div>' +
        '<h2 class="result-title">' + esc(G.resultTitle(S)) + '</h2>' +
        '<p class="result-subtitle">' + esc(G.resultSubtitle(S)) + '</p>' +
      '</div>' +
      '<p class="result-verdict">' + esc(G.verdictText(S, window.FA_WORDS)) + '</p>' +
      '<div class="result-reveal">' +
        '<div class="reveal-row"><span class="reveal-label">伪画家是 </span>' +
          '<span class="reveal-fake" style="--seat:' + seatColorOf(S, S.fakeSeat) + '"><i class="dot"></i>' + esc(fakeName) + '</span></div>' +
        '<div class="reveal-row"><span class="reveal-label">本局题目</span>' +
          '<span class="reveal-word">' + esc(S.word || '?') + '</span>' +
          '<span class="reveal-theme">主题：' + esc(categoryName(S.category)) + '</span></div>' +
        '<div class="reveal-row"><span class="reveal-label">猜题</span>' +
          '<span class="reveal-guess">' + esc(guessResultText()) + '</span></div>' +
      '</div>' +
      '<div class="result-tally"><div class="tally-title">投票统计</div>' + tallyHTML() + '</div>' +
      '<div class="result-actions">' +
        '<button class="btn btn-secondary" type="button" data-act="toggle-result">' + ico('eye') + '看看画作</button>' +
        (host
          ? '<button class="btn btn-primary btn-lg btn-block" type="button" data-act="rematch">' + ico('refresh') + '再来一局 →</button>'
          : '<p class="rematch-note">等房主选好主题开始下一局</p>') +
        '<button class="btn btn-text" type="button" data-act="leave-room">' + ico('exit') + '离开房间</button>' +
      '</div>';
  }

  function paintResult() {
    var overlay = document.getElementById('resultOverlay');
    var card = document.getElementById('resultCard');
    var bar = document.getElementById('resultReturnBar');
    if (!overlay || !card || !bar) return;
    if (!S || S.phase !== 'result') {
      overlay.hidden = true;
      bar.hidden = true;
      return;
    }
    var key = phaseKey(S);
    if (_resultKeyShown !== key) {
      _resultKeyShown = key;
      _resultHidden = false;
    }
    card.className = 'result-card ' + (S.winner === 'fake' ? 'winner-fake' : 'winner-artists');
    card.innerHTML = resultCardHTML();
    overlay.hidden = _resultHidden;
    bar.hidden = !_resultHidden;
    if (!_resultHidden && overlay.scrollTop > 0 && !overlay.dataset.scrolledKey) {
      overlay.dataset.scrolledKey = key;
      overlay.scrollTop = 0;
    }
  }

  function paintGame() {
    if (!S || !appEl || appEl.dataset.screen !== 'game') return;
    var G = window.FAGame;
    if (!G) return;
    markReady();
    var key = phaseKey(S);
    if (key !== _phaseKey) {
      _phaseKey = key;
      if (_canvas) _canvas.clearDraft();
      _secretVisible = false;
      _draft.voteTarget = null;
      _draft.guess = '';
      _resultHidden = false;
      _resultKeyShown = '';
      if (_layer.current) closeLayer(true);
    }
    var my = mySeat();

    var b = G.bannerText(S, my);
    var bt = document.getElementById('bannerTitle');
    var bs = document.getElementById('bannerSub');
    if (bt) bt.textContent = b.title || '';
    if (bs) bs.textContent = b.sub || '';
    var pc = document.getElementById('phaseChip');
    if (pc) pc.textContent = G.phaseLabel(S);
    var pr = document.getElementById('progressChip');
    if (pr) pr.textContent = progressText();

    paintSecret();

    var isMyTurn = S.phase === 'draw' && G.currentSeat(S) === my && G.isActive(S, my);
    var canDraw = isMyTurn && !isPending();
    var wrap = document.getElementById('canvasWrap');
    if (wrap) wrap.classList.toggle('can-draw', canDraw);
    if (_canvas) {
      _canvas.setView({
        strokes: S.strokes || [],
        canDraw: canDraw,
        color: G.seatColor(S, my),
        width: _currentWidth
      });
    }
    syncCanvasEmpty();

    var strip = document.getElementById('playersStrip');
    if (strip) strip.innerHTML = playersHTML();

    var abortBtn = document.getElementById('abortBtn');
    if (abortBtn) abortBtn.hidden = !(netIsHost() && S.phase !== 'result');

    paintAction();
    paintResult();
    refreshNetUI();
  }

  /* ============================================================
     玩家动作
     ============================================================ */

  function currentCtx() {
    return { bank: window.FA_WORDS, rng: Math.random, now: Date.now() };
  }

  function doAction(type, payload) {
    if (!S || !S.phase || S.phase === 'waiting' || S.phase === 'result') return false;
    if (_leaving || _returningWaiting) return false;
    if (isPending()) return false;
    var now = Date.now();
    if (now - _lastActionAt < 180) return false;
    _lastActionAt = now;
    var G = window.FAGame;
    var my = mySeat();
    var at = now;
    if (netIsHost()) {
      var act = G.makeAct(my, type, payload, at);
      var res = G.applyAct(S, act, currentCtx());
      if (!res || !res.accepted) {
        toast(G.errorText(res && res.reason), 'warn');
        renderGame();
        return false;
      }
      if (G.shouldAbort && G.shouldAbort(S)) {
        hostReturnWaiting(S.category, { msg: '在座人数不足，回到等候室' });
        return true;
      }
      renderGame();
      pushGame();
      return true;
    }
    var sr = G.submitAct(S, my, type, payload, at);
    if (!sr || !sr.ok) {
      toast(G.errorText(sr && sr.error), 'warn');
      return false;
    }
    renderGame();
    pushGame();
    return true;
  }

  function pickVote(seat, btn) {
    if (!S || S.phase !== 'vote' || isPending()) return;
    var G = window.FAGame;
    var my = mySeat();
    if (!G.isActive(S, my)) return;
    if (S.votes && S.votes[String(my)] != null) return;
    if (seat === my || !G.isActive(S, seat)) return;
    _draft.voteTarget = seat;
    var card = document.getElementById('actionCard');
    if (!card) return;
    $all('.vote-btn', card).forEach(function (b) {
      var on = Number(b.dataset.v) === seat;
      b.classList.toggle('is-sel', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var c = document.getElementById('confirmVoteBtn');
    if (c) c.disabled = false;
  }

  function confirmVote() {
    if (!S || S.phase !== 'vote' || isPending()) return;
    var target = _draft.voteTarget;
    if (target == null || !window.FAGame.isActive(S, target)) {
      toast('先选一位你怀疑的画家', 'warn');
      return;
    }
    var ok = doAction('vote', { target: target });
    if (ok) _draft.voteTarget = null;
  }

  function syncGuessInput() {
    var input = document.getElementById('guessInput');
    var btn = document.getElementById('submitGuessBtn');
    if (!input) return;
    var G = window.FAGame;
    var valid = !!(G && G.normalizeGuessAnswer && G.normalizeGuessAnswer(input.value));
    if (btn) btn.disabled = !valid || isPending();
  }

  function submitGuess() {
    if (!S || S.phase !== 'guess' || isPending()) return;
    var G = window.FAGame;
    var my = mySeat();
    if (!G || S.fakeSeat !== my || !G.isActive(S, my)) return;
    var input = document.getElementById('guessInput');
    var raw = input ? input.value : (_draft.guess || '');
    var answer = G.normalizeGuessAnswer ? G.normalizeGuessAnswer(raw) : String(raw || '').trim();
    if (!answer) {
      toast(G.errorText ? G.errorText('INVALID_ANSWER') : '请输入一个词来猜题目', 'warn');
      return;
    }
    _draft.guess = raw;
    var ok = doAction('guess', { answer: answer });
    if (ok) _draft.guess = '';
    return ok;
  }

  function skipTurn() {
    if (!S || S.phase !== 'draw' || isPending()) return;
    doAction('skip', {});
  }

  function setWidth(w) {
    var widths = (window.FAGame && FAGame.WIDTHS) || [4, 8, 16, 28];
    w = Number(w);
    if (widths.indexOf(w) < 0) return;
    _currentWidth = w;
    var card = document.getElementById('actionCard');
    if (card) {
      $all('.width-btn', card).forEach(function (b) {
        var on = Number(b.dataset.v) === w;
        b.classList.toggle('is-sel', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    if (_canvas) _canvas.setPen({ color: seatColorOf(S, mySeat()), width: w });
  }

  function clearDraft() {
    if (!_canvas) return;
    _canvas.clearDraft();
    updateDraftButtons();
  }

  function submitStroke() {
    if (!S || S.phase !== 'draw' || isPending()) return;
    var G = window.FAGame;
    var my = mySeat();
    if (!G.isMyDrawTurn(S, my) || !G.isActive(S, my)) return;
    if (!_canvas) return;
    var pts = _canvas.getStrokePoints((window.FACanvas && FACanvas.MAX_STROKE_POINTS) || 300);
    if (!Array.isArray(pts) || pts.length < 2) {
      toast('先在画布上画一笔再提交', 'warn');
      return;
    }
    var stroke = {
      id: 's' + S.gameNo + '-' + S.turn,
      seat: my,
      turn: S.turn,
      color: G.seatColor(S, my),
      width: _currentWidth,
      points: pts
    };
    doAction('stroke', { stroke: stroke });
  }

  /* ============================================================
     同步推送 / 合并
     ============================================================ */

  function scheduleRetryPush() {
    if (_retryTimer) return;
    _retryTimer = window.setTimeout(function () {
      _retryTimer = null;
      if (_leaving || !S || appEl.dataset.screen !== 'game') return;
      if (!hasFAN() || !S.phase || S.phase === 'waiting') return;
      pushGame();
    }, 1400);
  }
  function clearRetryPush() {
    if (_retryTimer) { window.clearTimeout(_retryTimer); _retryTimer = null; }
  }

  function scheduleHostPump() {
    if (_pumpTimer) return;
    _pumpTimer = window.setTimeout(function () {
      _pumpTimer = null;
      hostPump();
    }, 15);
  }

  function cloneState(st) {
    try { return JSON.parse(JSON.stringify(st)); } catch (e) { return st; }
  }
  function coreStateKey(st) {
    if (!st || typeof st !== 'object') return '';
    var c = {};
    for (var k in st) {
      if (!Object.prototype.hasOwnProperty.call(st, k)) continue;
      if (k === 'rev' || k === '_ts' || k === '_pushId') continue;
      c[k] = st[k];
    }
    try { return JSON.stringify(c); } catch (e) { return ''; }
  }
  function stateCoreDiffers(a, b) {
    if (!a || !b) return true;
    return coreStateKey(a) !== coreStateKey(b);
  }

  function applyPushResult(snap, r) {
    if (_leaving) return 'ok';
    if (!r || r.ok === false) {
      syncWarn('同步失败，正在重试…');
      scheduleRetryPush();
      return 'fail';
    }
    clearRetryPush();
    var rs = r.state;
    if (!rs || typeof rs !== 'object') return 'ok';
    if (!S) return 'ok';
    if (rs.phase === 'waiting') {
      if (!netIsHost()) {
        S = null;
        _phaseKey = '';
        if (hasFAN()) {
          var vw = FAN.getRoomView();
          if (vw) renderWaiting(vw);
        }
      }
      return 'ok';
    }
    // 推送期间本地状态已被新动作推进：不把旧快照回写，交给串行补推写入最新状态
    if (stateCoreDiffers(S, snap)) {
      if (netIsHost() && S.phase && S.phase !== 'result' && S.acts && Object.keys(S.acts).length) scheduleHostPump();
      return 'ok';
    }
    if (netIsHost()) {
      var merged = window.FAGame.mergeState(snap, rs, { isHost: true });
      S = merged || snap;
      if (S.rev == null && rs.rev != null) S.rev = rs.rev;
      if (S._ts == null && rs._ts != null) S._ts = rs._ts;
      if (S._pushId == null && rs._pushId != null) S._pushId = rs._pushId;
      if (window.FAGame.shouldAbort(S) && S.phase !== 'result') {
        hostReturnWaiting(S.category, { msg: '在座人数不足，回到等候室' });
        return 'ok';
      }
      renderGame();
      if (S.phase !== 'result' && S.acts && Object.keys(S.acts).length) scheduleHostPump();
    } else {
      S = rs;
      renderGame();
    }
    return 'ok';
  }

  function pushGame() {
    if (_leaving || !S || !hasFAN() || typeof FAN.pushState !== 'function') return;
    if (S.phase === 'waiting') return;
    if (_pushBusy) { _pushQueued = true; return; }
    _pushBusy = true;
    _pushQueued = false;
    var snap = cloneState(S);
    var p = null;
    try { p = FAN.pushState(snap); } catch (e) { p = Promise.resolve({ ok: false, error: e }); }
    Promise.resolve(p).then(function (r) {
      return applyPushResult(snap, r || { ok: false });
    }, function (err) {
      return applyPushResult(snap, { ok: false, error: err });
    }).then(function (status) {
      _pushBusy = false;
      var waits = _pushWaiters;
      _pushWaiters = [];
      waits.forEach(function (fn) { try { fn(); } catch (e) { /* ignore */ } });
      var queued = _pushQueued;
      _pushQueued = false;
      if (_leaving || status === 'fail') return;
      if (queued || (S && hasFAN() && S.phase && S.phase !== 'waiting' && stateCoreDiffers(S, snap))) {
        pushGame();
      }
    });
  }

  function hostPump() {
    if (_pumping) { _pumpAgain = true; return; }
    if (_leaving || _returningWaiting || !S || !hasFAN() || !netIsHost()) return;
    if (S.phase === 'waiting' || S.phase === 'result' || !S.phase) return;
    var G = window.FAGame;
    if (!G) return;
    if (G.shouldAbort && G.shouldAbort(S)) {
      hostReturnWaiting(S.category, { msg: '在座人数不足，回到等候室' });
      return;
    }
    if (!S.acts || !Object.keys(S.acts).length) return;
    _pumping = true;
    var before = JSON.stringify(S.acts || {});
    var changed = false;
    try { changed = !!G.hostTick(S, currentCtx()); }
    catch (e) { console.error('[FAR] hostTick failed:', e); }
    _pumping = false;
    if (_pumpAgain) { _pumpAgain = false; scheduleHostPump(); }
    var after = JSON.stringify(S.acts || {});
    if (!changed && before === after) return;
    if (G.shouldAbort && G.shouldAbort(S)) {
      hostReturnWaiting(S.category, { msg: '在座人数不足，回到等候室' });
      return;
    }
    renderGame();
    pushGame();
  }

  function hostSafety() {
    if (_leaving || !S || !hasFAN() || !netIsHost()) return;
    if (S.phase === 'waiting' || S.phase === 'result' || !S.phase) return;
    var G = window.FAGame;
    if (!G) return;
    if (G.shouldAbort && G.shouldAbort(S)) {
      hostReturnWaiting(S.category, { silent: true, msg: '在座人数不足，回到等候室' });
      return;
    }
    if (S.acts && Object.keys(S.acts).length) hostPump();
  }

  async function hostReturnWaiting(category, opts) {
    opts = opts || {};
    if (_leaving || !hasFAN() || !netIsHost()) return false;
    if (_returningWaiting) return false;
    var now = Date.now();
    if (opts.silent && now - _lastReturnTry < 2500) return false;
    _lastReturnTry = now;
    var cat = validCategory(category) ? category : (((S && S.category) || 'animal'));
    if (!validCategory(cat)) cat = 'animal';
    var gameNo = S ? (Number(S.gameNo) || 0) : (Number((_view && _view.gameNo) || 0) || 0);
    var w = window.FAGame.createWaitingState({ gameNo: gameNo, category: cat });
    _returningWaiting = true;
    var r = null;
    try { r = await FAN.pushState(w); } catch (e) { r = null; }
    _returningWaiting = false;
    if (r && r.ok) {
      clearRetryPush();
      clearAllTimers();
      closeLayer(true);
      teardownGame();
      S = null;
      _view = null;
      _waitStructSig = '';
      _phaseKey = '';
      _resultKeyShown = '';
      var v = hasFAN() ? FAN.getRoomView() : null;
      if (v && appEl.dataset.screen !== 'landing') renderWaiting(v);
      if (!opts.silent) toast(opts.msg || '已回到等候室', 'ok');
      return true;
    }
    if (!opts.silent) syncWarn('回到等候室失败，请稍后再试');
    return false;
  }

  function applyRemote(state, meta) {
    if (_leaving) return;
    if (!state || typeof state !== 'object' || !state.phase) return;
    if (state.phase === 'waiting') {
      if (hasFAN()) {
        var v0 = FAN.getRoomView();
        if (v0) renderWaiting(v0);
      }
      return;
    }
    if (!hasFAN()) return;
    var seat = null;
    try { seat = FAN.getSeat(); } catch (e) { seat = null; }
    if (seat === null || seat === undefined) return;
    var prev = S;
    var wasWaiting = !!appEl && appEl.dataset.screen === 'waiting';
    S = state;
    _view = null;
    if (wasWaiting) closeLayer(true);
    renderGame();
    if (wasWaiting) maybeToastFirstPlayer();
    if (netIsHost()) {
      var G = window.FAGame;
      if (G && S.phase !== 'result' && G.shouldAbort && G.shouldAbort(S)) {
        hostReturnWaiting(S.category, { msg: '在座人数不足，回到等候室' });
        return;
      }
      if (S.phase !== 'result' && S.acts && Object.keys(S.acts).length) scheduleHostPump();
    }
  }

  /* ============================================================
     房间关闭 / 离席 / 网络
     ============================================================ */

  function statusInfo(reason) {
    if (reason === 'host-left') {
      return { icon: 'exit', title: '房主离开了房间', copy: '房主离开后房间自动解散，本局也随之结束。回首页可以重新创建，或加入朋友的房间。' };
    }
    if (reason === 'left') {
      return { icon: 'exit', title: '已离开房间', copy: '你可以回首页重新创建或加入房间。' };
    }
    if (reason === 'not-found') {
      return { icon: 'close', title: '房间已关闭', copy: '这个房间已经解散或不存在了，检查房间号或回首页重新开一局。' };
    }
    return { icon: 'close', title: '房间已关闭', copy: '房间已解散或游戏已经结束，这个房间号失效了。回首页重新创建，或加入其他朋友的房间。' };
  }

  function statusPageHTML(reason) {
    var info = statusInfo(reason);
    return '<div class="screen status-page" data-screen="status:' + esc(reason) + '">' +
      '<div class="status-art">' + ico(info.icon) + '</div>' +
      '<h1 class="status-title">' + esc(info.title) + '</h1>' +
      '<p class="status-copy">' + esc(info.copy) + '</p>' +
      '<div class="status-actions">' +
        '<button class="btn btn-primary btn-lg" type="button" data-act="go-home">' + ico('arrow') + '回首页</button>' +
        '<button class="btn btn-secondary" type="button" data-act="open-rules">' + ico('help') + '看看玩法</button>' +
      '</div>' +
      '<p class="net-note">冒牌艺术家闯纽约 · A FAKE ARTIST GOES TO NEW YORK</p>' +
    '</div>';
  }

  function onRoomClosed(reason) {
    var rs = String(reason || 'closed');
    if (rs === 'left') {
      var stillSeated = false;
      try { stillSeated = !!(window.FAN && typeof FAN.getSeat === 'function' && FAN.getSeat() !== null); } catch (e) { stillSeated = false; }
      if (_leaving || stillSeated) { _leaving = false; return; }
    }
    _leaving = false;
    clearAllTimers();
    closeLayer(true);
    teardownGame();
    S = null;
    _view = null;
    _waitStructSig = '';
    _phaseKey = '';
    _gameBuiltFor = '';
    _pendingOverride = null;
    if (appEl) {
      appEl.dataset.screen = 'status:' + rs;
      appEl.innerHTML = statusPageHTML(rs);
      scrollTop();
    }
    markReady();
  }

  function onPlayerLeft(info) {
    var nm = (info && info.name) ? String(info.name) : '有玩家';
    toast(nm + ' 离开了房间', 'out');
    if (!S || S.phase === 'waiting') {
      if (!S && appEl && appEl.dataset.screen === 'waiting' && hasFAN()) {
        var v = FAN.getRoomView();
        if (v && v.status === 'waiting') renderWaiting(v);
      }
      return;
    }
    if (S.phase === 'result') { renderGame(); return; }
    if (netIsHost()) {
      var G = window.FAGame;
      if (G && G.shouldAbort && G.shouldAbort(S)) {
        hostReturnWaiting(S.category, { msg: '在座人数不足，回到等候室' });
        return;
      }
      renderGame();
    } else {
      renderGame();
    }
  }

  function refreshNetUI() {
    var on = !!_net;
    $all('.net-chip').forEach(function (chip) {
      chip.classList.toggle('off', !on);
      var txt = chip.querySelector('.net-text');
      if (txt) txt.textContent = on ? '在线' : '离线';
    });
    if (offlineBanner) offlineBanner.hidden = on;
  }

  function setNet(on, silent) {
    var was = _net;
    _net = !!on;
    refreshNetUI();
    if (!_net && !silent && was) {
      var now = Date.now();
      if (now - _lastNetToast > 4000) {
        _lastNetToast = now;
        toast('网络好像断开了，正在重连…', 'warn');
      }
    } else if (_net && !was && !silent && S) {
      toast('已重新连接', 'ok');
    }
  }

  /* ============================================================
     离房 / 结束本局
     ============================================================ */

  function leaveConfirm() {
    if (!hasFAN()) { renderLanding(); return; }
    var hosting = netIsHost();
    var playing = !!(S && S.phase && S.phase !== 'waiting' && S.phase !== 'result');
    if (hosting) {
      showConfirm(
        '解散房间？',
        '你是房主，离开后房间会解散' + (playing ? '，本局直接结束' : (S && S.phase === 'result' ? '，本局结算后不再继续' : '')) + '，其他玩家会被请回状态页。',
        '解散并离开',
        doLeave
      );
    } else {
      showConfirm(
        '离开房间？',
        playing ? '离开后你的座位会被标记离席：轮到你的回合会自动跳过，本局仍会继续（在座不足 2 人则本局中止）。' : '离开后回首页可以重新创建或加入房间。',
        '离开房间',
        doLeave
      );
    }
  }

  function doLeave() {
    var inRoom = false;
    try { inRoom = !!(hasFAN() && FAN.getSeat() !== null && FAN.getSeat() !== undefined); } catch (e) { inRoom = false; }
    _leaving = inRoom;
    clearAllTimers();
    closeLayer(true);
    teardownGame();
    _view = null;
    _pendingOverride = null;
    S = null;
    var pending = null;
    try { if (inRoom && typeof FAN.leave === 'function') pending = FAN.leave(); } catch (e) { /* ignore */ }
    if (pending && typeof pending.catch === 'function') pending.catch(function () { /* ignore */ });
    renderLanding();
  }

  function confirmAbort() {
    if (!S || !netIsHost()) return;
    var cat = S.category;
    showConfirm(
      '结束本局？',
      '结束后本局立即中止并回到等候室，不产生胜负，所有在座玩家都会保留。',
      '结束本局',
      function () { hostReturnWaiting(cat, { msg: '已结束本局，回到等候室' }); }
    );
  }

  function hostRematch() {
    if (!S || !netIsHost() || S.phase !== 'result') return;
    hostReturnWaiting(S.category, { msg: '再来一局！选好主题再开始吧' });
  }

  function toggleResult() {
    if (!S || S.phase !== 'result') return;
    _resultHidden = !_resultHidden;
    paintResult();
  }

  /* ============================================================
     事件
     ============================================================ */

  function handleAct(act, target, e) {
    switch (act) {
      case 'sheet-close':
      case 'modal-close':
        closeLayer();
        return;
      case 'confirm-ok': {
        var cb = _confirmCb;
        closeLayer(true);
        if (typeof cb === 'function') { try { cb(); } catch (err) { console.error(err); } }
        return;
      }
      case 'confirm-cancel':
        closeLayer();
        return;
      case 'open-rules':
        openRules();
        return;
      case 'go-home':
        renderLanding();
        return;
      case 'open-create':
        openCreate();
        return;
      case 'open-join':
        openJoin('');
        return;
      case 'create-submit':
        submitCreate(target);
        return;
      case 'join-submit':
        submitJoin(target);
        return;
      case 'copy-invite':
        copyText(inviteURL(roomCode()));
        return;
      case 'share-invite':
        shareInvite();
        return;
      case 'leave-room':
        leaveConfirm();
        return;
      case 'pick-theme':
        hostSetWaiting(target.dataset.v);
        return;
      case 'start-game':
        startGame();
        return;
      case 'host-abort':
        confirmAbort();
        return;
      case 'set-width':
        setWidth(target.dataset.v);
        return;
      case 'clear-draft':
        clearDraft();
        return;
      case 'submit-stroke':
        submitStroke();
        return;
      case 'skip-turn':
        skipTurn();
        return;
      case 'pick-vote':
        pickVote(Number(target.dataset.v), target);
        return;
      case 'confirm-vote':
        confirmVote();
        return;
      case 'start-vote':
        doAction('startVote', {});
        return;
      case 'begin-guess':
        doAction('beginGuess', {});
        return;
      case 'submit-guess':
        submitGuess();
        return;
      case 'toggle-result':
        toggleResult();
        return;
      case 'rematch':
        hostRematch();
        return;
      case 'toggle-secret':
        toggleSecret();
        return;
      default:
        return;
    }
  }

  function onDocClick(e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!t) return;
    if (t.disabled) return;
    var act = t.dataset.act;
    if (!act) return;
    if (t.tagName === 'A' && e.metaKey) return;
    e.preventDefault();
    handleAct(act, t, e);
  }

  function onDocInput(e) {
    var t = e.target;
    if (!t || !t.id) return;
    if (t.id === 'joinCode') {
      var v = String(t.value || '').replace(/\D/g, '').slice(0, 4);
      if (t.value !== v) t.value = v;
      var err = document.getElementById('joinErr');
      if (err && err.textContent) err.textContent = '';
    } else if (t.id === 'createName' || t.id === 'joinName') {
      var err2 = document.getElementById(t.id === 'createName' ? 'createErr' : 'joinErr');
      if (err2 && err2.textContent) err2.textContent = '';
    } else if (t.id === 'guessInput') {
      _draft.guess = t.value;
      syncGuessInput();
    }
  }

  function onDocKey(e) {
    if (e.key === 'Escape') {
      if (_layer.current) {
        e.preventDefault();
        closeLayer();
      }
      return;
    }
    if (e.key === 'Tab' && _layer.current) {
      trapFocus(e);
      return;
    }
    var t = e.target;
    if (!t) return;
    if ((e.key === 'Enter' || e.key === ' ') && t.closest && t.closest('[data-act="toggle-secret"]')) {
      e.preventDefault();
      handleAct('toggle-secret', t.closest('[data-act="toggle-secret"]'), e);
      return;
    }
    if (e.key !== 'Enter') return;
    if (t.id === 'guessInput') {
      if (e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      submitGuess();
      return;
    }
    if (t.id === 'createName') {
      e.preventDefault();
      var b1 = sheetPanel && sheetPanel.querySelector('[data-act="create-submit"]');
      if (b1) submitCreate(b1);
    } else if (t.id === 'joinCode') {
      e.preventDefault();
      var n = document.getElementById('joinName');
      if (n) { try { n.focus(); } catch (err) { /* ignore */ } }
    } else if (t.id === 'joinName') {
      e.preventDefault();
      var b2 = sheetPanel && sheetPanel.querySelector('[data-act="join-submit"]');
      if (b2) submitJoin(b2);
    }
  }

  function onVisibility() {
    if (document.hidden) return;
    if (hasFAN() && typeof FAN.pull === 'function') {
      try { FAN.pull(); } catch (e) { /* ignore */ }
    }
  }

  /* ============================================================
     初始化 / 导出
     ============================================================ */

  function init() {
    appEl = document.getElementById('app');
    toastLayer = document.getElementById('toastLayer');
    sheetLayer = document.getElementById('sheetLayer');
    sheetPanel = document.getElementById('sheetPanel');
    modalLayer = document.getElementById('modalLayer');
    modalPanel = document.getElementById('modalPanel');
    offlineBanner = document.getElementById('offlineBanner');
    if (navigator.onLine === false) _net = false;
    try {
      var q = new URLSearchParams(window.location.search);
      var r = q.get('room');
      if (r && /^\d{4}$/.test(r)) _urlRoom = r;
    } catch (e) { /* ignore */ }
    document.addEventListener('click', onDocClick);
    document.addEventListener('input', onDocInput);
    document.addEventListener('keydown', onDocKey);
    document.addEventListener('submit', function (e) { e.preventDefault(); });
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', function () { if (!_net) setNet(true, false); });
    window.addEventListener('offline', function () { if (_net) setNet(false, false); });
    window.setInterval(hostSafety, 900);
    window.setTimeout(function () {
      if (!document.body.classList.contains('is-ready') && appEl && !appEl.dataset.screen && !appEl.innerHTML) {
        renderLanding();
      }
    }, 4000);
    refreshNetUI();
  }

  window.FAR = {
    init: init,
    getState: function () { return S; },
    renderLanding: renderLanding,
    renderWaiting: renderWaiting,
    applyRemote: applyRemote,
    onRoomClosed: onRoomClosed,
    onPlayerLeft: onPlayerLeft,
    setNet: setNet,
    renderGame: renderGame,
    toast: toast
  };
})();
