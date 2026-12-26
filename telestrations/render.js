/* render.js — 传情画意OL 界面层（window.CQR）
 *
 * 负责：首页 / 弹层 / 等候室 / 对局 HUD 与玩家条 / 出题·画画·猜词 / 揭晓 /
 *       独立翻看与全场结果 / 本子查看器 / 长图导出 / 状态页 / 本地草稿。
 * 约定：所有静态文案与状态机细节以 SPEC.md v2.1 为准；不自行改写共享状态。
 */
(function () {
  'use strict';

  var G = window.CQGame || null;
  var CV = window.CQCanvas || null;

  var SEAT_COLORS = ['#25a78c', '#d6408f', '#4576dc', '#ce6f30', '#e6a52d', '#45a9bf', '#6f9a2a', '#e0524c', '#a658c7', '#b07a52'];
  var FALLBACK_COLORS = ['#242333', '#ed5368', '#e6a52d', '#25a78c', '#4576dc', '#a658c7', '#ce6f30', '#45a9bf', '#d6408f', '#6f9a2a', '#f3c19a', '#7a4a2b', '#ffffff'];
  var COLORS = (CV && Array.isArray(CV.COLORS) && CV.COLORS.length >= 13) ? CV.COLORS
    : ((G && Array.isArray(G.COLORS) && G.COLORS.length >= 13) ? G.COLORS : FALLBACK_COLORS);
  var ERASER = 12;
  var DRAFT_PREFIX = 'cqhy-draft:';
  var DRAFT_DB = 'cqhy-drafts';
  var DRAFT_STORE = 'drafts';
  var MAX_PLAYERS = 10;
  var WIDTH_LABELS = ['细', '中', '粗', '特粗'];
  var TYPE_LABEL = { prompt: '出题', draw: '画', guess: '猜' };

  /* ============================================================
     全局运行态
     ============================================================ */

  var _inited = false;
  var _screen = 'boot';
  var _state = null;
  var _view = null;
  var _roomCode = '';
  var _mySeat = null;

  var _stageKey = '';
  var _lockMode = 'none';
  var _lockInfo = null;
  var _lockSig = '';
  var _localPage = 0;
  var _editor = null;
  var _lockedDrawing = null;
  var _refDrawing = null;
  var _tool = { color: 0, penWidthIdx: 1, eraserWidthIdx: 1, eraser: false };
  var _pickedWord = '';
  var _textTouched = false;
  var _clearArmed = false;
  var _clearTimer = null;
  var _autoSubmitTriedKey = '';
  var _submitting = false;
  var _seenBusy = false;
  var _nextRoundBusy = false;
  var _endGameBusy = false;
  var _starting = false;
  var _settingSeq = 0;
  var _settingBusy = false;
  var _pendingOverride = null;
  var _sheetBusy = false;
  var _leaving = false;
  var _confirmCb = null;
  var _confirmBusy = false;
  var _menuOpen = false;
  var _endArmed = false;
  var _endArmTimer = null;
  var _viewer = null;
  var _viewerPage = 0;
  var _viewerBook = null;
  var _downloadingBook = false;
  var _netOnline = true;
  var _netWarned = false;
  var _composing = false;
  var _initialRoomParam = '';
  var _pendingAutoJoin = '';
  var _autoJoinChecked = false;
  var _autoJoinTimer = null;
  var _clockTick = null;
  var _clockStageSeq = -1;
  var _clockRemain = null;

  var _activeDraftKey = '';
  var _draftTimer = null;
  var _draftTimerKey = '';
  var _draftQueue = Promise.resolve();
  var _draftMem = {};
  var _draftDB = null;
  var _draftDBTried = false;
  var _restoreToken = 0;
  var _restoringDraft = false;

  /* ============================================================
     小工具
     ============================================================ */

  function $(id) { return document.getElementById(id); }

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return c === '&' ? '&amp;' : (c === '<' ? '&lt;' : (c === '>' ? '&gt;' : (c === '"' ? '&quot;' : '&#39;')));
    });
  }

  function svg(id) {
    return '<svg class="svg-ico" aria-hidden="true"><use href="#' + id + '"></use></svg>';
  }

  function charLen(s) { return Array.from(String(s == null ? '' : s)).length; }

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

  function colorOf(seat) {
    var n = Number(seat);
    if (!isFinite(n) || n < 0) n = 0;
    return SEAT_COLORS[n % SEAT_COLORS.length];
  }

  function initialOf(name) {
    var arr = Array.from(String(name == null ? '' : name).trim());
    return arr.length ? arr[0] : '?';
  }

  function safeName(s) {
    return String(s == null ? '' : s).replace(/[\\/:*?"<>|\r\n]+/g, '_').trim() || '朋友';
  }

  function fmtMs(ms) {
    var sec = Math.max(0, Math.ceil(Number(ms) / 1000));
    if (!isFinite(sec)) sec = 0;
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function fmtDate(ts) {
    var d = new Date(ts || Date.now());
    var y = d.getFullYear();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return y + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  function toast(msg, kind) {
    var layer = $('toastLayer');
    if (!layer || !msg) return;
    var el = document.createElement('div');
    el.className = 'toast toast-' + (kind || 'info');
    el.textContent = String(msg);
    while (layer.children.length >= 3) layer.removeChild(layer.firstChild);
    layer.appendChild(el);
    setTimeout(function () { el.classList.add('out'); }, 2300);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 2600);
  }

  function getSeatOf(st) {
    if (st && st.seat !== undefined && st.seat !== null && st.seat !== '') {
      var n = Number(st.seat);
      if (isFinite(n)) return n;
    }
    if (_mySeat !== null && _mySeat !== undefined) return Number(_mySeat);
    try { if (window.CQN && CQN.getSeat) { var s = CQN.getSeat(); if (s !== null && s !== undefined) return Number(s); } } catch (e) {}
    return 0;
  }

  function isHostNow() {
    try { if (window.CQN && CQN.isHost) return !!CQN.isHost(); } catch (e) {}
    return getSeatOf(_state) === 0;
  }

  function _layerOpen(id) {
    var el = $(id);
    return !!(el && !el.hidden && el.classList.contains('is-open'));
  }
  function _sheetOpen() { return _layerOpen('sheetLayer'); }
  function _modalOpen() { return _layerOpen('modalLayer'); }
  function _viewerOpen() { return !!$('viewerLayer'); }
  function _zoomOpen() { return !!$('zoomLayer'); }
  function _anyOverlayOpen() { return _sheetOpen() || _modalOpen() || _viewerOpen() || _zoomOpen(); }

  function _copyText(text, okMsg) {
    var done = function () { toast(okMsg || '已复制', 'ok'); };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(String(text)).then(done).catch(function () {
        if (_legacyCopy(text)) done(); else toast('复制失败，请手动选择复制', 'err');
      });
      return;
    }
    if (_legacyCopy(text)) done(); else toast('复制失败，请手动选择复制', 'err');
  }

  function _legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = String(text);
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      try { ta.setSelectionRange(0, ta.value.length); } catch (e) {}
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  function _inviteUrl(code) {
    var c = code || _roomCode;
    if (!c) return '';
    var base = '';
    try { base = location.origin && location.origin !== 'null' ? (location.origin + location.pathname) : location.href.split('?')[0]; }
    catch (e) { base = (location.href || '').split('?')[0]; }
    return base + '?room=' + encodeURIComponent(String(c));
  }

  function _setRoomQuery(code) {
    try {
      if (window.history && history.replaceState) {
        var url = location.pathname + (code ? ('?room=' + encodeURIComponent(String(code))) : '');
        history.replaceState(null, '', url);
      }
    } catch (e) {}
  }

  /* ============================================================
     弹层 / 规则 / 确认框
     ============================================================ */

  function _openSheet(html) {
    var layer = $('sheetLayer');
    var panel = $('sheetPanel');
    if (!layer || !panel) return;
    panel.innerHTML = html;
    _sheetBusy = false;
    layer.hidden = false;
    layer.classList.remove('is-open');
    void layer.offsetWidth;
    layer.classList.add('is-open');
    try { panel.focus({ preventScroll: true }); } catch (e) { try { panel.focus(); } catch (e2) {} }
  }

  function _closeSheet() {
    var layer = $('sheetLayer');
    if (!layer) return;
    layer.classList.remove('is-open');
    layer.hidden = true;
  }

  function _openModal(html) {
    var layer = $('modalLayer');
    var panel = $('modalPanel');
    if (!layer || !panel) return;
    panel.innerHTML = html;
    _confirmBusy = false;
    layer.hidden = false;
    layer.classList.remove('is-open');
    void layer.offsetWidth;
    layer.classList.add('is-open');
    try { panel.focus({ preventScroll: true }); } catch (e) { try { panel.focus(); } catch (e2) {} }
  }

  function _closeModal() {
    var layer = $('modalLayer');
    if (!layer) return;
    _confirmCb = null;
    _confirmBusy = false;
    layer.classList.remove('is-open');
    layer.hidden = true;
  }

  function _rulesHtml() {
    return '' +
      '<div class="modal-head">' +
        '<h2 class="modal-title" id="modalTitle">玩法说明</h2>' +
        '<button type="button" class="modal-close" data-act="modal-close" aria-label="关闭">' + svg('ico-close') + '</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<div class="rule-hero">' +
          '<svg class="rule-logo" aria-hidden="true"><use href="#logo-notebook"></use></svg>' +
          '<div class="rule-hero-copy">' +
            '<b>每人一本传话本，写一句、画一张、猜一下，沿着座位往下传。</b>' +
            '<p>3~10 人联机，不设主持人：出题、画画、猜词交替传本子，传回主人手里后各自翻看本子，系统自动计分。</p>' +
          '</div>' +
        '</div>' +
        '<section class="rule-section">' +
          '<h3>一本传话本怎么传</h3>' +
          '<div class="rule-table-wrap"><table class="rule-table">' +
            '<thead><tr><th>阶段</th><th>做什么</th></tr></thead>' +
            '<tbody>' +
              '<tr><td><b>出题</b></td><td>第 1 页写一句给朋友画的话，越有画面越好玩；给词卡时可以挑一张再改，也能自己写。</td></tr>' +
              '<tr><td><b>画画</b></td><td>拿到上一页的句子，在 4:3 画纸上画出来；后面的人只看得到画。</td></tr>' +
              '<tr><td><b>猜词</b></td><td>看到上一页的画，猜一句它画的是什么；猜词不限时，大胆猜，跑偏才好玩。</td></tr>' +
              '<tr><td><b>继续传</b></td><td>画和猜交替，直到每本传话本传回主人手里。</td></tr>' +
              '<tr><td><b>看本子</b></td><td>每人先看自己的传话本，点「看完了」自动翻到下一位的本子，直到所有人的本子都看完后进入全场结算；也可以随时点「直接查看结算」先看全场结果。</td></tr>' +
            '</tbody>' +
          '</table></div>' +
        '</section>' +
        '<section class="rule-section">' +
          '<h3>自动计分与结算</h3>' +
          '<p>不投票，系统自动计分结算：猜得准、画得传神、原题传到最后一棒都能得分。</p>' +
          '<div class="rule-table-wrap"><table class="rule-table">' +
            '<thead><tr><th>项目</th><th>条件</th><th>得分</th></tr></thead>' +
            '<tbody>' +
              '<tr><td><b>猜得准</b></td><td>猜词与上一页句子或原题一致（忽略空格、标点和大小写）</td><td>猜词者 +1</td></tr>' +
              '<tr><td><b>画得传神</b></td><td>画手的画被下一猜词准确接住</td><td>画手 +1</td></tr>' +
              '<tr><td><b>保真收尾</b></td><td>最后一猜命中原题</td><td>本子主人 +1</td></tr>' +
            '</tbody>' +
          '</table></div>' +
          '<ul>' +
            '<li>一本里画得传神得分最高且大于 0 的玩家是本册 MVP。</li>' +
          '</ul>' +
          '<div class="rule-table-wrap"><table class="rule-table">' +
            '<thead><tr><th>传话结论</th><th>条件</th></tr></thead>' +
            '<tbody>' +
              '<tr><td><b>居然传到了</b></td><td>最后一猜与原题一致</td></tr>' +
              '<tr><td><b>一半一半</b></td><td>最后一猜只接住了上一棒</td></tr>' +
              '<tr><td><b>跑偏了</b></td><td>其余情况</td></tr>' +
            '</tbody>' +
          '</table></div>' +
        '</section>' +
        '<section class="rule-section">' +
          '<h3>时间与提交</h3>' +
          '<div class="rule-table-wrap"><table class="rule-table">' +
            '<thead><tr><th>阶段</th><th>限时 90 秒</th><th>无限</th></tr></thead>' +
            '<tbody>' +
              '<tr><td><b>出题</b></td><td>90 秒</td><td>不限时</td></tr>' +
              '<tr><td><b>画画</b></td><td>90 秒</td><td>不限时</td></tr>' +
              '<tr><td><b>猜词 / 看本子</b></td><td>不限时</td><td>不限时</td></tr>' +
            '</tbody>' +
          '</table></div>' +
          '<ul>' +
            '<li>出题和画画到点时，写了、画了多少算多少；没来得及交的页会记成缺失页。</li>' +
            '<li>猜词、翻看本子始终不限时，各自点「看完了」自动翻到下一本，所有人都看完后自动进入全场结算。</li>' +
            '<li>所有提交交出去就不能改了。</li>' +
            '<li>掉线或关掉网页时座位会留着，用原链接回来会回到当前进度。</li>' +
          '</ul>' +
        '</section>' +
        '<section class="rule-section">' +
          '<h3>操作小贴士</h3>' +
          '<div class="rule-table-wrap"><table class="rule-table">' +
            '<thead><tr><th>操作</th><th>说明</th></tr></thead>' +
            '<tbody>' +
              '<tr><td><b>本子传递</b></td><td>本子按座位顺序，从上往下传。</td></tr>' +
              '<tr><td><b>出题</b></td><td>最多 40 字；回车可以直接提交。</td></tr>' +
              '<tr><td><b>画画</b></td><td>支持撤销、重做、清空（需要再点一次确定）和 13 种笔触（12 色 + 橡皮）。</td></tr>' +
              '<tr><td><b>电脑快捷键</b></td><td>Ctrl+Z 撤销，E 换橡皮，方括号调粗细，数字键换颜色。</td></tr>' +
              '<tr><td><b>看画与保存</b></td><td>揭晓和结果里的画纸可以点开放大；结果页点开本子可以存成一张长图。</td></tr>' +
            '</tbody>' +
          '</table></div>' +
          '<p>网站更新时对局会清掉，喜欢的画记得存下来。</p>' +
        '</section>' +
      '</div>' +
      '<div class="modal-actions">' +
        '<button type="button" class="btn btn-primary btn-block" data-act="modal-close">知道了</button>' +
      '</div>';
  }

  function _openRulesModal() {
    _openModal(_rulesHtml());
  }

  function _openConfirmModal(title, copy, confirmLabel, cb, danger) {
    _confirmCb = typeof cb === 'function' ? cb : null;
    var html = '' +
      '<div class="modal-head">' +
        '<h2 class="modal-title" id="modalTitle">' + esc(title) + '</h2>' +
        '<button type="button" class="modal-close" data-act="modal-close" aria-label="关闭">' + svg('ico-close') + '</button>' +
      '</div>' +
      '<div class="modal-body">' +
        '<p class="state-copy">' + esc(copy) + '</p>' +
      '</div>' +
      '<div class="modal-actions">' +
        '<button type="button" class="btn ' + (danger ? 'btn-danger' : 'btn-primary') + ' btn-block" data-act="confirm-yes" id="confirmYesBtn">' + esc(confirmLabel || '确定') + '</button>' +
        '<button type="button" class="btn btn-ghost btn-block" data-act="modal-close">先不了</button>' +
      '</div>';
    _openModal(html);
  }

  /* ============================================================
     首页 / 创建加入
     ============================================================ */

  function _landingHtml() {
    return '' +
      '<div class="screen landing">' +
        '<header class="landing-top">' +
          '<button type="button" class="icon-btn" data-act="open-rules" aria-label="玩法说明" title="玩法说明">' + svg('ico-help') + '</button>' +
        '</header>' +
        '<main class="landing-main">' +
          '<div class="landing-hero">' +
            '<svg class="hero-logo" aria-hidden="true"><use href="#logo-notebook"></use></svg>' +
            '<h1 class="landing-title">传情画意<span class="ol-pill">OL</span></h1>' +
            '<p class="landing-en">TELESTRATIONS · 画猜接龙</p>' +
            '<p class="landing-tagline">选一个词开始画，下家猜后再传给下下家<br>你的脑洞和我的脑洞能碰撞出什么样的火花？！</p>' +
            '<div class="landing-tags">' +
              '<span class="tag">3~10 人</span>' +
              '<span class="tag">画猜接龙</span>' +
              '<span class="tag">每人一本传话本</span>' +
              '<span class="tag">自动计分结算</span>' +
            '</div>' +
          '</div>' +
          '<div class="landing-actions">' +
            '<button type="button" class="btn btn-primary btn-lg btn-block" data-act="open-create" id="landingCreateBtn">创建房间</button>' +
            '<button type="button" class="btn btn-ghost btn-lg btn-block" data-act="open-join" id="landingJoinBtn">加入房间</button>' +
          '</div>' +
        '</main>' +
        '<footer class="landing-foot">画猜接龙 · 传情画意OL</footer>' +
        '<div class="credit">@imStar100</div>' +
      '</div>';
  }

  function renderLanding(opts) {
    opts = opts || {};
    var wasLeaving = !!opts.fromLeave;
    if (!wasLeaving) {
      _pendingOverride = null;
      _settingBusy = false;
      _settingSeq = 0;
      _starting = false;
    }
    _screen = 'landing';
    _state = null;
    _view = null;
    _stageKey = '';
    _lockMode = 'none';
    _lockInfo = null;
    _lockSig = '';
    _localPage = 0;
    _mySeat = null;
    _viewer = null;
    _viewerPage = 0;
    _viewerBook = null;
    _menuOpen = false;
    _endArmed = false;
    _endGameBusy = false;
    _seenBusy = false;
    _nextRoundBusy = false;
    _submitting = false;
    _autoSubmitTriedKey = '';
    _clockTick = null;
    _destroyEditor();
    _clearClearTimer();
    _clearEndArmTimer();
    _closeViewerLayer();
    _closeZoomLayer();
    _closeSheet();
    _closeModal();
    _closeMenuState();
    _roomCode = '';
    _heldDraftKeyReset();
    _resetClockCache();
    _draftPruneCurrentRoom('');
    if (wasLeaving || !_pendingAutoJoin) _setRoomQuery('');
    var app = $('app');
    if (app) app.innerHTML = _landingHtml();
    try { document.body.classList.add('is-ready'); } catch (e) {}
    if (!opts.initial && _pendingAutoJoin && !_autoJoinChecked) {
      setTimeout(_maybeAutoJoin, 0);
    }
  }

  function _createSheetHtml(prefillName) {
    var prefs = { name: '', pending: { wordMode: 'cards', timed: true } };
    try { if (window.CQN && CQN.getPrefs) prefs = CQN.getPrefs() || prefs; } catch (e) {}
    var name = prefillName != null ? prefillName : (prefs.name || '');
    var len = charLen(name);
    return '' +
      '<div class="sheet-head">' +
        '<h2 class="sheet-title" id="sheetTitle">创建房间<small>开一本新的传话本</small></h2>' +
        '<button type="button" class="sheet-close" data-act="sheet-close" aria-label="关闭">' + svg('ico-close') + '</button>' +
      '</div>' +
      '<form class="sheet-body" data-form="create" novalidate autocomplete="off">' +
        '<div class="field">' +
          '<label for="createName">你的昵称</label>' +
          '<div class="input-wrap">' +
            '<input class="input name-input" id="createName" name="name" type="text" maxlength="12" placeholder="例如：小画家" value="' + esc(name) + '" autocomplete="off" enterkeyhint="done">' +
            '<span class="char-count" id="createNameCount">' + len + '/12</span>' +
          '</div>' +
        '</div>' +
        '<p class="sheet-note">3~10 人一起玩，每人一本传话本；房主可以在等候室选「给词卡 / 自由出题」和「限时 90 秒 / 无限」。</p>' +
        '<div class="error-line" id="createError" hidden></div>' +
      '</form>' +
      '<div class="sheet-foot sheet-actions">' +
        '<button type="button" class="btn btn-primary btn-lg btn-block" data-act="submit-create" id="createSubmitBtn">创建房间</button>' +
        '<button type="button" class="btn btn-ghost btn-block" data-act="sheet-close">取消</button>' +
      '</div>';
  }

  function _openCreateSheet() {
    if (_sheetBusy) return;
    _openSheet(_createSheetHtml());
    var inp = $('createName');
    if (inp) {
      try { inp.focus({ preventScroll: true }); if (inp.value) inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {}
    }
  }

  function _joinSheetHtml(prefillCode) {
    var prefs = { name: '' };
    try { if (window.CQN && CQN.getPrefs) prefs = CQN.getPrefs() || prefs; } catch (e) {}
    var code = String(prefillCode == null ? '' : prefillCode).replace(/\D+/g, '').slice(0, 4);
    var name = prefs.name || '';
    var len = charLen(name);
    return '' +
      '<div class="sheet-head">' +
        '<h2 class="sheet-title" id="sheetTitle">加入房间<small>翻开朋友的传话本</small></h2>' +
        '<button type="button" class="sheet-close" data-act="sheet-close" aria-label="关闭">' + svg('ico-close') + '</button>' +
      '</div>' +
      '<form class="sheet-body" data-form="join" novalidate autocomplete="off">' +
        '<div class="field">' +
          '<label for="joinCode">房间号</label>' +
          '<div class="input-wrap">' +
            '<input class="input code-input" id="joinCode" name="code" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" placeholder="0000" value="' + esc(code) + '" autocomplete="off" enterkeyhint="next">' +
          '</div>' +
        '</div>' +
        '<div class="field">' +
          '<label for="joinName">你的昵称</label>' +
          '<div class="input-wrap">' +
            '<input class="input name-input" id="joinName" name="name" type="text" maxlength="12" placeholder="例如：小画家" value="' + esc(name) + '" autocomplete="off" enterkeyhint="done">' +
            '<span class="char-count" id="joinNameCount">' + len + '/12</span>' +
          '</div>' +
        '</div>' +
        '<p class="sheet-note">输入朋友发来的 4 位房间号；只有等候室能加入，开局后就进不来啦。</p>' +
        '<div class="error-line" id="joinError" hidden></div>' +
      '</form>' +
      '<div class="sheet-foot sheet-actions">' +
        '<button type="button" class="btn btn-primary btn-lg btn-block" data-act="submit-join" id="joinSubmitBtn">加入房间</button>' +
        '<button type="button" class="btn btn-ghost btn-block" data-act="sheet-close">取消</button>' +
      '</div>';
  }

  function _openJoinSheet(code) {
    if (_sheetBusy) return;
    _openSheet(_joinSheetHtml(code == null ? '' : code));
    var inp = $('joinCode');
    if (inp) {
      try {
        inp.focus({ preventScroll: true });
        if (inp.value && $('joinName') && $('joinName').value) $('joinName').focus({ preventScroll: true });
        else if (inp.value) inp.setSelectionRange(inp.value.length, inp.value.length);
      } catch (e) {}
    }
  }

  function _maybeAutoJoin() {
    if (_screen !== 'landing' || _autoJoinChecked || !_pendingAutoJoin) return;
    if (_sheetOpen() || _modalOpen()) return;
    var code = String(_pendingAutoJoin).replace(/\D+/g, '').slice(0, 4);
    if (code.length !== 4) return;
    _autoJoinChecked = true;
    _openJoinSheet(code);
  }

  function _setSheetError(id, msg) {
    var el = $(id);
    if (!el) return;
    el.textContent = msg || '';
    el.hidden = !msg;
  }

  function _updateNameCounter(inputId, countId) {
    var inp = $(inputId);
    var cnt = $(countId);
    if (!inp) return;
    var len = charLen(inp.value);
    if (cnt) {
      cnt.textContent = len + '/12';
      cnt.classList.toggle('is-over', len > 12);
    }
  }

  function _onCreateSubmit() {
    if (_sheetBusy) return;
    var inp = $('createName');
    var raw = inp ? inp.value : '';
    var v = G.validateName(raw);
    if (!v.ok) {
      _setSheetError('createError', v.error || '请输入1~12字的昵称');
      if (inp) { try { inp.focus(); } catch (e) {} }
      return;
    }
    _setSheetError('createError', '');
    _sheetBusy = true;
    var btn = $('createSubmitBtn');
    if (btn) { btn.disabled = true; btn.textContent = '正在创建…'; }
    var pending = null;
    try { if (window.CQN && CQN.getPrefs) pending = (CQN.getPrefs() || {}).pending || null; } catch (e) {}
    var p;
    try { p = CQN.createRoom({ name: v.name, pending: pending }); } catch (e) { p = Promise.reject(e); }
    Promise.resolve(p).then(function () {
      _sheetBusy = false;
      _closeSheet();
      // online 在 enterRoom 时已同步触发等候室渲染；这里只兜底
      if (_screen === 'landing') {
        try {
          var vw = CQN.getRoomView && CQN.getRoomView();
          if (vw) renderWaiting(vw);
        } catch (e) {}
      }
    }).catch(function (err) {
      _sheetBusy = false;
      var b = $('createSubmitBtn');
      if (b) { b.disabled = false; b.textContent = '创建房间'; }
      _setSheetError('createError', (err && err.message) || '创建失败，请稍后再试');
    });
  }

  function _onJoinSubmit() {
    if (_sheetBusy) return;
    var codeInp = $('joinCode');
    var nameInp = $('joinName');
    var code = String(codeInp ? codeInp.value : '').replace(/\D+/g, '');
    if (!/^\d{4}$/.test(code)) {
      _setSheetError('joinError', '请输入4位房间号');
      if (codeInp) { try { codeInp.focus(); } catch (e) {} }
      return;
    }
    var v = G.validateName(nameInp ? nameInp.value : '');
    if (!v.ok) {
      _setSheetError('joinError', v.error || '请输入1~12字的昵称');
      if (nameInp) { try { nameInp.focus(); } catch (e) {} }
      return;
    }
    _setSheetError('joinError', '');
    _sheetBusy = true;
    var btn = $('joinSubmitBtn');
    if (btn) { btn.disabled = true; btn.textContent = '正在加入…'; }
    var p;
    try { p = CQN.joinRoom({ code: code, name: v.name }); } catch (e) { p = Promise.reject(e); }
    Promise.resolve(p).then(function () {
      _sheetBusy = false;
      _pendingAutoJoin = '';
      _closeSheet();
      if (_screen === 'landing') {
        try {
          var vw = CQN.getRoomView && CQN.getRoomView();
          if (vw && vw.status === 'waiting') renderWaiting(vw);
          else {
            var st = CQN.getLocalState && CQN.getLocalState();
            if (st && st.phase && st.phase !== 'waiting') applyRemote(st, { status: 'playing' });
          }
        } catch (e) {}
      }
    }).catch(function (err) {
      _sheetBusy = false;
      var b = $('joinSubmitBtn');
      if (b) { b.disabled = false; b.textContent = '加入房间'; }
      var msg = (err && err.message) || '加入失败，请稍后再试';
      _setSheetError('joinError', msg);
      toast(msg, 'err');
    });
  }

  /* ============================================================
     等候室
     ============================================================ */

  function _seatSlotsHtml(view) {
    var seats = Array.isArray(view.seats) ? view.seats.slice() : [];
    var bySeat = {};
    for (var i = 0; i < seats.length; i++) {
      if (seats[i] && seats[i].seatIndex !== undefined) bySeat[Number(seats[i].seatIndex)] = seats[i];
    }
    var out = '';
    for (var s = 0; s < MAX_PLAYERS; s++) {
      var it = bySeat[s];
      if (!it) {
        out += '<div class="seat-slot is-empty" aria-label="空位"><span class="seat-avatar">+</span><span class="seat-name">空位</span></div>';
        continue;
      }
      var isHost = s === 0;
      var isMe = s === Number(view.seat);
      var nm = it.name || ('玩家' + (s + 1));
      var cls = 'seat-slot' + (isHost ? ' is-host' : '') + (isMe ? ' is-me' : '');
      out += '<div class="' + cls + '">' +
        '<span class="seat-avatar" style="--seat:' + colorOf(s) + '">' + esc(initialOf(nm)) + '</span>' +
        '<span class="seat-name">' + esc(nm) + '</span>' +
        ((isHost || isMe) ? '<span class="seat-badges">' +
          (isHost ? '<span class="seat-badge is-host">' + svg('ico-crown') + '房主</span>' : '') +
          (isMe ? '<span class="seat-badge is-me">我</span>' : '') +
        '</span>' : '') +
        '</div>';
    }
    return out;
  }

  function _waitingInnerHtml(view) {
    var isHost = !!view.isHost;
    var seats = Array.isArray(view.seats) ? view.seats : [];
    var n = seats.length;
    var code = view.code || '';
    var url = _inviteUrl(code);
    var model = _pendingOverride || view.pending || { wordMode: 'cards', timed: true };
    var mode = model.wordMode === 'free' ? 'free' : 'cards';
    var timed = model.timed !== false;
    var segDisabled = (!isHost || _starting) ? ' disabled' : '';
    var busyLock = _starting || _settingBusy || !!_pendingOverride;

    var startLabel;
    var startDisabled;
    if (isHost) {
      if (_starting) startLabel = '正在开局…';
      else if (n < 3) startLabel = '还差 ' + (3 - n) + ' 人';
      else if (n > MAX_PLAYERS) startLabel = '人数超出上限';
      else startLabel = '开始';
      startDisabled = !view.canStart || busyLock;
    } else {
      startLabel = '等房主开始';
      startDisabled = true;
    }

    var tip;
    if (isHost) {
      if (n < 3) tip = '还差 <b>' + (3 - n) + '</b> 人就能开局，把房间号或邀请链接发给朋友吧。';
      else if (n > MAX_PLAYERS) tip = '最多 ' + MAX_PLAYERS + ' 人一起玩。';
      else if (busyLock) tip = '设置正在同步，稍等一下就开局。';
      else tip = '人齐了，点「开始」就发本子。';
    } else {
      tip = '等房主选好玩法、点「开始」；<b>由房主来选。</b>';
    }

    var slots = _seatSlotsHtml(view);
    return '' +
      '<div class="screen waiting">' +
        '<header class="waiting-head">' +
          '<h1 class="waiting-title">' + svg('logo-notebook') + '传情画意 <small>等候室 · ' + n + '/' + MAX_PLAYERS + ' 人</small></h1>' +
          '<div class="row">' +
            '<button type="button" class="icon-btn" data-act="open-rules" aria-label="玩法说明" title="玩法说明">' + svg('ico-help') + '</button>' +
            '<button type="button" class="icon-btn" data-act="open-leave" aria-label="离开房间" title="离开房间">' + svg('ico-exit') + '</button>' +
          '</div>' +
        '</header>' +
        '<section class="paper-card room-card">' +
          '<span class="room-label">房间号 · 把邀请发给朋友</span>' +
          '<button type="button" class="room-code" data-act="copy-code" title="点一下复制房间号" aria-label="房间号 ' + esc(code) + '，点击复制">' + esc(code) + '</button>' +
          '<div class="invite-row">' +
            '<button type="button" class="invite-link" data-act="copy-invite" title="点击复制邀请链接" aria-label="邀请链接">' + esc(url) + '</button>' +
            '<button type="button" class="icon-btn" data-act="copy-invite" aria-label="复制邀请链接" title="复制邀请链接">' + svg('ico-copy') + '</button>' +
            '<button type="button" class="btn btn-soft" data-act="share-invite" aria-label="分享邀请">' + svg('ico-share') + '<span>分享</span></button>' +
          '</div>' +
          '<p class="waiting-note">好友打开链接或输入房间号就能加入；<b>3~10 人</b>开局。对局中关掉网页，用原来的链接还能回来。</p>' +
        '</section>' +
        '<section class="paper-card seats-card">' +
          '<h2 class="section-title">' + svg('ico-users') + '已经上桌 <span class="muted" id="seatCount">' + n + ' / ' + MAX_PLAYERS + '</span></h2>' +
          '<div class="seat-grid" id="seatGrid">' + slots + '</div>' +
        '</section>' +
        '<section class="paper-card settings-card">' +
          '<h2 class="section-title">' + svg('ico-brush') + '玩法设置' + (!isHost ? ' <span class="muted">由房主来选。</span>' : '') + '</h2>' +
          '<div class="settings-group">' +
            '<div class="setting-row">' +
              '<div><b>出题方式</b><span class="setting-desc">给词卡可以挑一张再改；自由出题全靠自己想。</span></div>' +
              '<div class="seg-control" role="group" aria-label="出题方式">' +
                '<button type="button" class="seg-btn' + (mode === 'cards' ? ' is-sel' : '') + '" data-act="setting-word" data-value="cards" aria-pressed="' + (mode === 'cards') + '"' + segDisabled + '>给词卡<small>挑一张，或者自己写</small></button>' +
                '<button type="button" class="seg-btn' + (mode === 'free' ? ' is-sel' : '') + '" data-act="setting-word" data-value="free" aria-pressed="' + (mode === 'free') + '"' + segDisabled + '>自由出题<small>全靠自己想</small></button>' +
              '</div>' +
            '</div>' +
            '<div class="setting-row">' +
              '<div><b>限时</b><span class="setting-desc">只在出题和画画时计时，猜词不限时。</span></div>' +
              '<div class="seg-control" role="group" aria-label="限时">' +
                '<button type="button" class="seg-btn' + (timed ? ' is-sel' : '') + '" data-act="setting-timed" data-value="true" aria-pressed="' + timed + '"' + segDisabled + '>限时 90 秒<small>出题、画画各 90 秒</small></button>' +
                '<button type="button" class="seg-btn' + (!timed ? ' is-sel' : '') + '" data-act="setting-timed" data-value="false" aria-pressed="' + (!timed) + '"' + segDisabled + '>无限<small>等所有人交卷再传</small></button>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<p class="waiting-note" id="waitingRuleNote"><b>本子按座位顺序，从上往下传。</b>' + (!isHost ? ' 由房主来选。' : '') + '</p>' +
        '</section>' +
        '<div class="start-area">' +
          '<button type="button" class="btn btn-primary btn-lg btn-block start-btn" id="startBtn" data-act="start-game"' + (startDisabled ? ' disabled' : '') + '>' + esc(startLabel) + '</button>' +
          '<p class="waiting-tip" id="waitTip">' + tip + '</p>' +
          '<p class="waiting-note">' + (isHost ? '你是房主：可以切换玩法设置，人齐后点「开始」。' : '不用准备，等房主开始就好。') + '</p>' +
        '</div>' +
      '</div>';
  }

  function _renderWaitingView(force) {
    if (!_view || _screen !== 'waiting') return;
    var app = $('app');
    if (!app) return;
    app.innerHTML = _waitingInnerHtml(_view);
  }

  function _resetInGameUi() {
    _destroyEditor();
    _clearClearTimer();
    _clearEndArmTimer();
    _closeZoomLayer();
    _closeViewerLayer();
    _menuOpen = false;
    _endArmed = false;
    _localPage = 0;
    _viewer = null;
    _viewerPage = 0;
    _viewerBook = null;
    _clockTick = null;
    _resetClockCache();
    _autoSubmitTriedKey = '';
    _submitting = false;
    _seenBusy = false;
    _nextRoundBusy = false;
    _endGameBusy = false;
    _pickedWord = '';
    _textTouched = false;
    _clearArmed = false;
    _lockMode = 'none';
    _lockInfo = null;
    _lockSig = '';
    _lockedDrawing = null;
    _refDrawing = null;
    _heldDraftKeyReset();
  }

  function renderWaiting(view) {
    if (_leaving) return;
    if (!view || !view.code) return;
    if (view.status !== 'waiting') return;
    try { document.body.classList.add('is-ready'); } catch (e) {}
    var entering = _screen !== 'waiting';
    if (entering) {
      _closeSheet();
      _closeModal();
      _closeViewerLayer();
      _closeZoomLayer();
      _resetInGameUi();
      _state = null;
      _stageKey = '';
      _pendingOverride = null;
      _settingBusy = false;
      _settingSeq = 0;
      _starting = false;
      _roomCode = view.code;
      _mySeat = view.seat;
      _pendingAutoJoin = '';
      _autoJoinChecked = true;
      _draftPruneCurrentRoom('');
    } else {
      // 同屏刷新时，如果组件正在提交设置，保留旧视图里尚未落盘的设定
      if (_pendingOverride) {
        var merged = {
          code: view.code, seat: view.seat, isHost: view.isHost, status: view.status,
          hostName: view.hostName, seats: view.seats, pending: view.pending, gameNo: view.gameNo, canStart: view.canStart
        };
        _view = merged;
        _screen = 'waiting';
        _roomCode = view.code;
        _mySeat = view.seat;
        _setRoomQuery(view.code);
        _renderWaitingView();
        return;
      }
    }
    _view = view;
    _screen = 'waiting';
    _roomCode = view.code;
    _mySeat = view.seat;
    _setRoomQuery(view.code);
    _renderWaitingView();
  }

  function _onSetting(kind, rawValue) {
    if (!isHostNow() || _starting) return;
    if (!_view || _screen !== 'waiting') return;
    var cur = _pendingOverride || _view.pending || { wordMode: 'cards', timed: true };
    var patch = {};
    if (kind === 'word') {
      var val = rawValue === 'free' ? 'free' : 'cards';
      if (cur.wordMode === val) return;
      patch.wordMode = val;
    } else if (kind === 'timed') {
      var t = rawValue === true || rawValue === 'true' || rawValue === 1 || rawValue === '1';
      if (cur.timed === t) return;
      patch.timed = t;
    } else return;
    var next = { wordMode: cur.wordMode, timed: cur.timed };
    if (patch.wordMode !== undefined) next.wordMode = patch.wordMode;
    if (patch.timed !== undefined) next.timed = patch.timed;
    _pendingOverride = next;
    _settingSeq += 1;
    var seq = _settingSeq;
    _settingBusy = true;
    _renderWaitingView();
    var p;
    try { p = CQN.setWaiting(patch); } catch (e) { p = Promise.resolve(false); }
    Promise.resolve(p).then(function (ok) {
      if (seq !== _settingSeq) return;
      _settingBusy = false;
      _pendingOverride = null;
      var fresh = null;
      try { fresh = CQN.getRoomView && CQN.getRoomView(); } catch (e) {}
      if (!ok) {
        toast('设置没保存成功，请重新选择', 'err');
        if (fresh && fresh.status === 'waiting') renderWaiting(fresh);
        else if (_view) _renderWaitingView();
      } else if (fresh && fresh.status === 'waiting') {
        renderWaiting(fresh);
      } else if (_view) {
        _renderWaitingView();
      }
    }).catch(function () {
      if (seq !== _settingSeq) return;
      _settingBusy = false;
      _pendingOverride = null;
      toast('设置没保存成功，请重新选择', 'err');
      var f = null;
      try { f = CQN.getRoomView && CQN.getRoomView(); } catch (e) {}
      if (f && f.status === 'waiting') renderWaiting(f);
      else if (_view) _renderWaitingView();
    });
  }

  function _onStartGame() {
    if (_starting || !isHostNow()) return;
    if (!_view || _screen !== 'waiting') return;
    if (_settingBusy || _pendingOverride) return;
    if (!_view.canStart) return;
    _starting = true;
    _renderWaitingView();
    var p;
    try { p = CQN.startGame(); } catch (e) { p = Promise.resolve({ ok: false, error: 'START_FAILED' }); }
    Promise.resolve(p).then(function (res) {
      _starting = false;
      if (!res || !res.ok) {
        toast(G.errorText(res && res.error) || '开局失败，请重试', 'err');
        if (_screen === 'waiting' && _view) _renderWaitingView();
        return;
      }
      if (_screen === 'waiting') {
        var st = null;
        try { st = CQN.getLocalState && CQN.getLocalState(); } catch (e) {}
        if (st && st.phase && st.phase !== 'waiting') applyRemote(st, { status: 'playing' });
        else _renderWaitingView();
      }
    }).catch(function () {
      _starting = false;
      toast('开局失败，请重试', 'err');
      if (_screen === 'waiting' && _view) _renderWaitingView();
    });
  }

  /* ============================================================
     离开 / 关闭 / 状态页
     ============================================================ */

  function _pruneWaitingDraftOwn() {
    if (!_roomCode) return;
    _draftPruneCurrentRoom('');
  }

  function _finishLeave() {
    _leaving = false;
    _pendingAutoJoin = '';
    _autoJoinChecked = true;
    renderLanding({ fromLeave: true });
  }

  function _doLeaveConfirmed() {
    if (_leaving) return;
    _leaving = true;
    _closeModal();
    _pruneWaitingDraftOwn();
    var p;
    try { p = CQN.leave(); } catch (e) { p = Promise.resolve(); }
    Promise.resolve(p).catch(function () {}).then(function () {
      _finishLeave();
    });
  }

  function _askLeave() {
    if (_leaving) return;
    var host = isHostNow();
    _menuOpen = false;
    _endArmed = false;
    _clearEndArmTimer();
    _refreshHudOnly();
    _openConfirmModal(
      '离开房间？',
      host ? '你是房主，离开后房间会解散，其他玩家也会被请回首页。确定要离开吗？'
        : '离开后你的座位会被释放；如果对局还在进行，系统会替你记下缺失页。确定要离开吗？',
      '离开房间',
      _doLeaveConfirmed,
      true
    );
  }

  function _goHome() {
    if (_leaving) return;
    if (window.CQN && CQN.getRoomView && CQN.getRoomView()) {
      _doLeaveConfirmed();
      return;
    }
    _pendingAutoJoin = '';
    _autoJoinChecked = true;
    renderLanding({ fromLeave: true });
  }

  function _clearRoomUi() {
    _destroyEditor();
    _clearClearTimer();
    _clearEndArmTimer();
    _closeViewerLayer();
    _closeZoomLayer();
    _closeSheet();
    _closeModal();
    _closeMenuState();
    _resetInGameUi();
    _state = null;
    _view = null;
    _stageKey = '';
    _roomCode = '';
    _mySeat = null;
    _pendingOverride = null;
    _settingBusy = false;
    _starting = false;
    _menuOpen = false;
    _endArmed = false;
    _setRoomQuery('');
  }

  function _showState(kind) {
    var map = {
      'not-found': {
        icon: 'ico-book',
        title: '房间不见了',
        copy: '这个房间号不存在，或者房间已经被解散。检查一下链接或房间号，再试一次吧。'
      },
      'host-left': {
        icon: 'ico-exit',
        title: '房间解散了',
        copy: '房主离开了房间，这局传话本就先合上了。回首页可以再开一本新的。'
      },
      'closed': {
        icon: 'ico-close',
        title: '房间已关闭',
        copy: '这个房间已经结束了，传话本也收起来了。回首页重新开一本吧。'
      }
    };
    var m = map[kind] || map['not-found'];
    var oldRoom = _roomCode;
    var oldSeat = _mySeat;
    if (oldRoom && oldSeat !== null && oldSeat !== undefined) _draftPruneKeysByPrefix('cqhy:' + oldRoom + ':', ':' + oldSeat);
    _pendingAutoJoin = '';
    _autoJoinChecked = true;
    _clearRoomUi();
    _screen = 'state';
    try { document.body.classList.add('is-ready'); } catch (e) {}
    var app = $('app');
    if (!app) return;
    app.innerHTML = '' +
      '<div class="screen state">' +
        '<div class="state-card paper-card">' +
          '<div class="state-art">' + svg(m.icon) + '</div>' +
          '<h1 class="state-title">' + esc(m.title) + '</h1>' +
          '<p class="state-copy">' + esc(m.copy) + '</p>' +
          '<div class="state-actions">' +
            '<button type="button" class="btn btn-primary btn-block" data-act="go-home">回首页</button>' +
            '<button type="button" class="btn btn-ghost btn-block" data-act="open-rules">看看玩法</button>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  function onRoomClosed(reason) {
    if (reason === 'left') {
      if (_leaving) return;
      _leaving = true;
      _finishLeave();
      return;
    }
    if (_leaving) return;
    if (reason === 'host-left' || reason === 'closed') _showState(reason);
    else _showState('not-found');
  }

  function onPlayerLeft(info) {
    if (!info || _leaving) return;
    var nm = info.name || '有玩家';
    toast(nm + ' 离开了房间', 'warn');
  }

  function setNet(online, silent) {
    _netOnline = !!online;
    var banner = $('offlineBanner');
    if (banner) banner.hidden = _netOnline;
    var pill = $('netPill');
    if (pill) {
      pill.className = 'net-pill ' + (_netOnline ? 'is-ok' : 'is-off');
      pill.textContent = _netOnline ? '在线' : '重连中';
    }
    if (!_netOnline && !silent && !_netWarned) {
      _netWarned = true;
      toast('网络好像断开了，正在重连…', 'warn');
    }
    if (_netOnline) _netWarned = false;
  }

  /* ============================================================
     缩放查看 / 查看器关闭
     ============================================================ */

  function _closeZoomLayer() {
    var el = $('zoomLayer');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  function _closeViewerLayer() {
    var el = $('viewerLayer');
    if (el && el.parentNode) el.parentNode.removeChild(el);
    _viewer = null;
    _viewerPage = 0;
    _viewerBook = null;
  }

  function _openZoomText(text, missing, label) {
    _closeZoomLayer();
    var html = '<div id="zoomLayer" class="zoom-layer" data-act="zoom-close" role="dialog" aria-modal="true" aria-label="放大查看">' +
      '<div class="zoom-inner">' +
        (missing ? '<div class="missing-page"><b>' + esc(text || '这一页是空的') + '</b><small>' + esc(label || '') + '</small></div>'
          : '<div class="reveal-text">' + esc(text || '') + '</div>') +
      '</div>' +
      '<p class="zoom-hint">点击任意处关闭</p>' +
      '</div>';
    document.body.insertAdjacentHTML('beforeend', html);
  }

  function _openZoomDrawing(drawing, missing) {
    _closeZoomLayer();
    var html = '<div id="zoomLayer" class="zoom-layer" data-act="zoom-close" role="dialog" aria-modal="true" aria-label="放大查看画作">' +
      '<div class="zoom-inner">' +
        (missing || !drawing ? '<div class="missing-page"><b>（这页没来得及画）</b><small>这一页是空的</small></div>' : '<canvas id="zoomCanvas"></canvas>') +
      '</div>' +
      '<p class="zoom-hint">点击任意处关闭</p>' +
      '</div>';
    document.body.insertAdjacentHTML('beforeend', html);
    if (!missing && drawing) {
      var c = $('zoomCanvas');
      if (c) {
        var dpr = window.devicePixelRatio || 1;
        var w = Math.min(960, window.innerWidth - 32);
        var h = Math.round(w * 3 / 4);
        if (h > window.innerHeight * 0.8) { h = Math.round(window.innerHeight * 0.8); w = Math.round(h * 4 / 3); }
        if (CV && CV.renderDrawing) CV.renderDrawing(c, drawing, { width: w, height: h, dpr: dpr, background: '#fffdf6' });
      }
    }
  }

  function _openZoomPage(albumIndex, pageIndex) {
    var st = _state;
    if (!st || !Array.isArray(st.albums)) return;
    var album = st.albums[albumIndex];
    if (!album || !Array.isArray(album.pages)) return;
    var page = album.pages[pageIndex];
    var kind = pageIndex === 0 ? 'prompt' : (pageIndex % 2 === 1 ? 'draw' : 'guess');
    if (!page || page.missing === true) {
      var ph = pageIndex === 0 ? '未出题' : (kind === 'draw' ? '（这页没来得及画）' : '（没来得及猜）');
      if (kind === 'draw') _openZoomDrawing(null, true);
      else _openZoomText(ph, true, pageIndex === 0 ? '（没来得及出题）' : '这一页没有来得及留下文字');
      return;
    }
    if (kind === 'draw') _openZoomDrawing(page.drawing, false);
    else _openZoomText(page.text || '', false, '');
  }

  function _refreshHudOnly() {
    if (!_state || (_screen !== 'game' && _screen !== 'result')) return;
    var top = $('gameTop');
    if (top) {
      top.innerHTML = _hudInnerHtml(_state);
      _applyTimerDom(_clockRemain != null ? _clockRemain : _estimateRemain(_state));
    }
  }

  function _closeMenuState() {
    _menuOpen = false;
    _endArmed = false;
    _clearEndArmTimer();
  }

  /* ============================================================
     菜单 / 房主操作
     ============================================================ */

  function _clearClearTimer() {
    if (_clearTimer) { clearTimeout(_clearTimer); _clearTimer = null; }
  }

  function _clearEndArmTimer() {
    if (_endArmTimer) { clearTimeout(_endArmTimer); _endArmTimer = null; }
  }

  function _toggleMenu() {
    if (_screen !== 'game' && _screen !== 'result') return;
    _menuOpen = !_menuOpen;
    if (!_menuOpen) { _endArmed = false; _clearEndArmTimer(); }
    _refreshHudOnly();
  }

  function _onMenuEndClick() {
    if (!isHostNow() || _endGameBusy) return;
    if (!_endArmed) {
      _endArmed = true;
      _clearEndArmTimer();
      _endArmTimer = setTimeout(function () {
        _endArmTimer = null;
        _endArmed = false;
        if (_screen === 'game' || _screen === 'result') _refreshHudOnly();
      }, 3200);
      _refreshHudOnly();
      return;
    }
    _endArmed = false;
    _clearEndArmTimer();
    _menuOpen = false;
    _refreshHudOnly();
    _executeEndGame();
  }

  function _executeEndGame() {
    if (_endGameBusy) return;
    _endGameBusy = true;
    _menuOpen = false;
    _refreshHudOnly();
    var p;
    try { p = CQN.hostControl('endGame'); } catch (e) { p = Promise.resolve({ ok: false, error: 'PUSH_FAILED' }); }
    Promise.resolve(p).then(function (res) {
      _endGameBusy = false;
      if (!res || !res.ok) {
        toast(G.errorText(res && res.error) || '结束本局失败，请重试', 'err');
        var st = _state;
        if (st && (_screen === 'game' || _screen === 'result')) _refreshHudOnly();
        return;
      }
      var vw = null;
      try { vw = CQN.getRoomView && CQN.getRoomView(); } catch (e) {}
      if (vw && vw.status === 'waiting') renderWaiting(vw);
      else {
        var st2 = null;
        try { st2 = CQN.getLocalState && CQN.getLocalState(); } catch (e) {}
        if (st2 && st2.phase === 'waiting') {
          var v2 = null;
          try { v2 = CQN.getRoomView && CQN.getRoomView(); } catch (e) {}
          if (v2) renderWaiting(v2);
          else renderLanding();
        } else if (_screen !== 'waiting' && _state) {
          _refreshHudOnly();
        }
      }
    }).catch(function () {
      _endGameBusy = false;
      toast('结束本局失败，请重试', 'err');
      if (_state && (_screen === 'game' || _screen === 'result')) _refreshHudOnly();
    });
  }

  function _onSeenClick() {
    if (_seenBusy) return;
    var st = _state;
    if (!st || st.phase !== 'REVEAL' || _isEarlyResult(st)) return;
    var seat = getSeatOf(st);
    var prog = _effectiveRevealProgress(st, seat);
    if (prog.done || _pendingSeenOf(st, seat)) return;
    var album = _effectiveRevealAlbum(st, seat);
    if (album === null) return;
    _seenBusy = true;
    _updateRevealControls();
    var r = null;
    try { r = CQN.sendAct('seen', { album: album }); } catch (e) { r = { ok: false, error: 'SEND_FAILED' }; }
    _seenBusy = false;
    if (!r || !r.ok) {
      if (r && (r.error === 'already-seen' || r.error === 'WRONG_PHASE' || r.error === 'GAME_OVER')) {
        _updateRevealControls();
        _handleResync(r.error);
        return;
      }
      toast(G.errorText(r && r.error) || '确认失败，请重试', 'err');
      _updateRevealControls();
      _handleResync(r && r.error);
    }
  }

  function _onDirectResultClick() {
    if (_seenBusy) return;
    var st = _state;
    if (!st || st.phase !== 'REVEAL' || _isEarlyResult(st)) return;
    var seat = getSeatOf(st);
    var prog = _effectiveRevealProgress(st, seat);
    if (prog.skip && prog.done) return;
    if (_pendingSeenOf(st, seat)) return;
    _seenBusy = true;
    _updateRevealControls();
    var r = null;
    try { r = CQN.sendAct('seen', { skipAll: true }); } catch (e) { r = { ok: false, error: 'SEND_FAILED' }; }
    _seenBusy = false;
    if (!r || !r.ok) {
      if (r && (r.error === 'already-seen' || r.error === 'WRONG_PHASE' || r.error === 'GAME_OVER')) {
        _updateRevealControls();
        _handleResync(r.error);
        return;
      }
      toast(G.errorText(r && r.error) || '操作失败，请重试', 'err');
      _updateRevealControls();
      _handleResync(r && r.error);
    }
  }

  function _onNextRoundClick() {
    if (_nextRoundBusy || !isHostNow()) return;
    _nextRoundBusy = true;
    var btn = $('nextRoundBtn');
    if (btn) btn.disabled = true;
    var p;
    try { p = CQN.hostControl('endGame'); } catch (e) { p = Promise.resolve({ ok: false, error: 'PUSH_FAILED' }); }
    Promise.resolve(p).then(function (res) {
      _nextRoundBusy = false;
      if (!res || !res.ok) {
        toast(G.errorText(res && res.error) || '开下一局失败，请重试', 'err');
        var b = $('nextRoundBtn');
        if (b) b.disabled = false;
        var st = _state;
        if (st && (_screen === 'game' || _screen === 'result')) _refreshHudOnly();
        return;
      }
      var vw = null;
      try { vw = CQN.getRoomView && CQN.getRoomView(); } catch (e) {}
      if (vw && vw.status === 'waiting') renderWaiting(vw);
      else if (_screen !== 'waiting') _refreshHudOnly();
    }).catch(function () {
      _nextRoundBusy = false;
      toast('开下一局失败，请重试', 'err');
      var b = $('nextRoundBtn');
      if (b) b.disabled = false;
    });
  }

  /* ============================================================
     连线 / 错误兜底
     ============================================================ */

  function _handleResync(code) {
    if (!code) return;
    if (code === 'BUSY' || code === 'LEFT' || code === 'NO_ROOM') return;
    try {
      if (window.CQN && CQN.pull) {
        var p = CQN.pull();
        if (p && typeof p.catch === 'function') p.catch(function () {});
      }
    } catch (e) {}
  }

  var _heldDraftKey = '';
  var _draftDBPromise = null;

  /* ============================================================
     本地草稿（IndexedDB + localStorage 镜像）
     ============================================================ */

  function _heldDraftKeyReset() {
    _heldDraftKey = '';
    _activeDraftKey = '';
    _cancelDraftTimer();
  }

  function _cancelDraftTimer() {
    if (_draftTimer) { clearTimeout(_draftTimer); _draftTimer = null; }
    _draftTimerKey = '';
  }

  function _draftKeyForState(st) {
    if (!st) return '';
    var room = _roomCode;
    if (!room) {
      try { var v = window.CQN && CQN.getRoomView && CQN.getRoomView(); if (v && v.code) room = v.code; } catch (e) {}
    }
    if (!room) return '';
    return 'cqhy:' + room + ':' + (Number(st.gameNo) || 0) + ':' + (Number(st.stageSeq) || 0) + ':' + getSeatOf(st);
  }

  function _draftKeyForCurrentLock() {
    if (!_state || !_lockInfo || _lockInfo.mode !== 'open') return '';
    return _draftKeyForState(_state);
  }

  function _draftLocalStore(key, val) {
    if (!key) return;
    _draftMem[key] = val;
    try { localStorage.setItem(DRAFT_PREFIX + key, JSON.stringify(val)); } catch (e) {}
  }

  function _draftLocalRemove(key) {
    if (!key) return;
    delete _draftMem[key];
    try { localStorage.removeItem(DRAFT_PREFIX + key); } catch (e) {}
  }

  function _draftLocalLoad(key) {
    if (!key) return null;
    if (_draftMem[key]) return _draftMem[key];
    try {
      var raw = localStorage.getItem(DRAFT_PREFIX + key);
      if (!raw) return null;
      var v = JSON.parse(raw);
      if (v && typeof v === 'object') {
        _draftMem[key] = v;
        return v;
      }
    } catch (e) {}
    return null;
  }

  function _openDraftDB() {
    if (_draftDB) return Promise.resolve(_draftDB);
    if (_draftDBPromise) return _draftDBPromise;
    if (!window.indexedDB) return Promise.resolve(null);
    _draftDBPromise = new Promise(function (resolve) {
      var req;
      try { req = window.indexedDB.open(DRAFT_DB, 1); } catch (e) { resolve(null); return; }
      req.onupgradeneeded = function () {
        try {
          var db = req.result;
          if (!db.objectStoreNames.contains(DRAFT_STORE)) db.createObjectStore(DRAFT_STORE, { keyPath: 'key' });
        } catch (e) {}
      };
      req.onsuccess = function () {
        try { _draftDB = req.result; } catch (e) {}
        resolve(_draftDB || null);
      };
      req.onerror = function () { resolve(null); };
      req.onblocked = function () { resolve(null); };
    });
    return _draftDBPromise;
  }

  function _draftEnqueue(fn) {
    _draftQueue = _draftQueue.then(fn, fn).catch(function () {});
    return _draftQueue;
  }

  function _idbPut(key, val) {
    if (!key || !val) return;
    var record;
    try { record = JSON.parse(JSON.stringify(Object.assign({}, val, { key: key }))); }
    catch (e) { record = Object.assign({}, val, { key: key, savedAt: Date.now() }); }
    _draftEnqueue(function () {
      return _openDraftDB().then(function (db) {
        if (!db) return;
        return new Promise(function (resolve) {
          try {
            var tx = db.transaction(DRAFT_STORE, 'readwrite');
            tx.objectStore(DRAFT_STORE).put(record);
            tx.oncomplete = function () { resolve(); };
            tx.onerror = function () { resolve(); };
            tx.onabort = function () { resolve(); };
          } catch (e) { resolve(); }
        });
      });
    });
  }

  function _idbDeleteKeys(keys) {
    if (!keys || !keys.length) return;
    var copy = keys.slice();
    _draftEnqueue(function () {
      return _openDraftDB().then(function (db) {
        if (!db) return;
        return new Promise(function (resolve) {
          try {
            var tx = db.transaction(DRAFT_STORE, 'readwrite');
            var store = tx.objectStore(DRAFT_STORE);
            for (var i = 0; i < copy.length; i++) store.delete(copy[i]);
            tx.oncomplete = function () { resolve(); };
            tx.onerror = function () { resolve(); };
            tx.onabort = function () { resolve(); };
          } catch (e) { resolve(); }
        });
      });
    });
  }

  function _idbGet(key) {
    if (!key) return Promise.resolve(null);
    return _openDraftDB().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(DRAFT_STORE, 'readonly');
          var req = tx.objectStore(DRAFT_STORE).get(key);
          req.onsuccess = function () {
            var r = req.result;
            resolve(r && typeof r === 'object' ? r : null);
          };
          req.onerror = function () { resolve(null); };
        } catch (e) { resolve(null); }
      });
    }).catch(function () { return null; });
  }

  function _draftPruneKeysByPrefix(prefix, seatSuffix) {
    if (!prefix) return;
    var match = function (k) {
      if (typeof k !== 'string' || k.indexOf(prefix) !== 0) return false;
      if (seatSuffix && k.slice(-seatSuffix.length) !== seatSuffix) return false;
      return true;
    };
    var keys = [];
    Object.keys(_draftMem).forEach(function (k) { if (match(k)) keys.push(k); });
    for (var i = 0; i < keys.length; i++) _draftLocalRemove(keys[i]);
    try {
      for (var j = localStorage.length - 1; j >= 0; j--) {
        var sk = localStorage.key(j);
        if (!sk || sk.indexOf(DRAFT_PREFIX) !== 0) continue;
        var logical = sk.slice(DRAFT_PREFIX.length);
        if (match(logical)) {
          try { localStorage.removeItem(sk); } catch (e) {}
          delete _draftMem[logical];
        }
      }
    } catch (e) {}
    _draftEnqueue(function () {
      return _openDraftDB().then(function (db) {
        if (!db) return;
        return new Promise(function (resolve) {
          try {
            var tx = db.transaction(DRAFT_STORE, 'readwrite');
            var store = tx.objectStore(DRAFT_STORE);
            var req = store.getAllKeys();
            req.onsuccess = function () {
              var all = req.result || [];
              for (var x = 0; x < all.length; x++) {
                if (match(String(all[x]))) {
                  try { store.delete(all[x]); } catch (e) {}
                }
              }
            };
            req.onerror = function () {};
            tx.oncomplete = function () { resolve(); };
            tx.onerror = function () { resolve(); };
            tx.onabort = function () { resolve(); };
          } catch (e) { resolve(); }
        });
      });
    });
  }

  function _draftPruneCurrentRoom(keepKey) {
    if (!_roomCode) return;
    var prefix = 'cqhy:' + _roomCode + ':';
    var seat = _mySeat;
    if (seat === null || seat === undefined) return;
    var suffix = ':' + seat;
    var match = function (k) {
      if (typeof k !== 'string' || k.indexOf(prefix) !== 0) return false;
      if (k.slice(-suffix.length) !== suffix) return false;
      return true;
    };
    var keys = [];
    Object.keys(_draftMem).forEach(function (k) {
      if (k !== keepKey && match(k)) keys.push(k);
    });
    for (var i = 0; i < keys.length; i++) _draftLocalRemove(keys[i]);
    try {
      for (var j = localStorage.length - 1; j >= 0; j--) {
        var sk = localStorage.key(j);
        if (!sk || sk.indexOf(DRAFT_PREFIX) !== 0) continue;
        var logical = sk.slice(DRAFT_PREFIX.length);
        if (logical !== keepKey && match(logical)) {
          try { localStorage.removeItem(sk); } catch (e) {}
          delete _draftMem[logical];
        }
      }
    } catch (e) {}
    _draftEnqueue(function () {
      return _openDraftDB().then(function (db) {
        if (!db) return;
        return new Promise(function (resolve) {
          try {
            var tx = db.transaction(DRAFT_STORE, 'readwrite');
            var store = tx.objectStore(DRAFT_STORE);
            var req = store.getAllKeys();
            req.onsuccess = function () {
              var all = req.result || [];
              for (var x = 0; x < all.length; x++) {
                var k = String(all[x]);
                if (k !== keepKey && match(k)) {
                  try { store.delete(all[x]); } catch (e) {}
                }
              }
            };
            req.onerror = function () {};
            tx.oncomplete = function () { resolve(); };
            tx.onerror = function () { resolve(); };
            tx.onabort = function () { resolve(); };
          } catch (e) { resolve(); }
        });
      });
    });
  }

  function _captureDraftValue() {
    var lock = _lockInfo;
    if (!lock || lock.mode !== 'open') return null;
    var now = Date.now();
    if (lock.kind === 'draw') {
      if (!_editor) return null;
      var ds = null;
      try { ds = _editor.getDraftState(); } catch (e) { ds = null; }
      if (!ds) return null;
      var strokes = Array.isArray(ds.strokes) ? ds.strokes : [];
      var undone = Array.isArray(ds.undone) ? ds.undone : [];
      if (!strokes.length && !undone.length) return null;
      return {
        kind: 'draw',
        strokes: strokes,
        undone: undone,
        tool: {
          color: _tool.color,
          penWidthIdx: _tool.penWidthIdx,
          eraserWidthIdx: _tool.eraserWidthIdx,
          eraser: !!_tool.eraser
        },
        savedAt: now
      };
    }
    var ta = $('answerInput');
    if (!ta || ta.readOnly) return null;
    var raw = String(ta.value == null ? '' : ta.value);
    if (!raw && !_pickedWord) return null;
    return {
      kind: lock.kind,
      text: raw,
      pickedWord: lock.kind === 'prompt' ? _pickedWord : '',
      savedAt: now
    };
  }

  function _saveDraftNow() {
    if (_restoringDraft) return;
    var key = _activeDraftKey;
    if (!key) return;
    var lock = _lockInfo;
    if (!lock || lock.mode !== 'open') return;
    var val = _captureDraftValue();
    if (!val) {
      _draftLocalRemove(key);
      _idbDeleteKeys([key]);
      return;
    }
    _draftLocalStore(key, val);
    _idbPut(key, val);
  }

  function _scheduleDraftSave() {
    if (_restoringDraft) return;
    var key = _activeDraftKey;
    if (!key) return;
    _draftTimerKey = key;
    if (_draftTimer) clearTimeout(_draftTimer);
    _draftTimer = setTimeout(function () {
      _draftTimer = null;
      var k = _draftTimerKey;
      _draftTimerKey = '';
      if (!k || k !== _activeDraftKey) return;
      _saveDraftNow();
    }, 220);
  }

  function _flushDraftNow() {
    _cancelDraftTimer();
    _saveDraftNow();
  }

  function _applyDraftValue(val) {
    if (!val || typeof val !== 'object') return;
    var lock = _lockInfo;
    if (!lock || lock.mode !== 'open') return;
    if (val.kind !== lock.kind) return;
    var st = _state;
    if (!st) return;
    if (lock.kind === 'draw') {
      if (!_editor) return;
      if (_editor.hasStrokes()) return;
      var hasUndo = false;
      try { hasUndo = _editor.canUndo(); } catch (e) { hasUndo = false; }
      if (hasUndo) return;
      var strokes = Array.isArray(val.strokes) ? val.strokes : [];
      var undone = Array.isArray(val.undone) ? val.undone : [];
      if (!strokes.length && !undone.length) return;
      var tool = val.tool && typeof val.tool === 'object' ? val.tool : null;
      _restoringDraft = true;
      try {
        if (tool) {
          var c = Number(tool.color);
          if (isFinite(c) && c >= 0 && c <= 11) _tool.color = Math.round(c);
          var pw = Number(tool.penWidthIdx);
          if (isFinite(pw) && pw >= 0 && pw <= 3) _tool.penWidthIdx = Math.round(pw);
          var ew = Number(tool.eraserWidthIdx);
          if (isFinite(ew) && ew >= 0 && ew <= 3) _tool.eraserWidthIdx = Math.round(ew);
          _tool.eraser = !!tool.eraser;
        }
        _applyToolToEditor();
        _editor.loadDraftState({ strokes: strokes, undone: undone });
      } catch (e) {}
      _restoringDraft = false;
      _updateDrawUI();
      return;
    }
    var ta = $('answerInput');
    if (!ta || ta.readOnly) return;
    if (_textTouched || ta.value !== '') return;
    if (typeof val.text !== 'string' || !val.text) return;
    var txt = val.text;
    if (charLen(txt) > 60) txt = Array.from(txt).slice(0, 60).join('');
    ta.value = txt;
    _pickedWord = '';
    if (lock.kind === 'prompt' && typeof val.pickedWord === 'string' && val.pickedWord) {
      var offers = _offersOf(st, getSeatOf(st));
      var has = offers.some(function (o) { return o.text === val.pickedWord; });
      if (has && txt === val.pickedWord) _pickedWord = val.pickedWord;
    }
    _textTouched = false;
    _updateTextUI();
  }

  function _restoreDraftForCurrent() {
    var key = _draftKeyForCurrentLock();
    if (!key) return;
    _activeDraftKey = key;
    _restoreToken += 1;
    var token = _restoreToken;
    var local = _draftLocalLoad(key);
    if (local) _applyDraftValue(local);
    _idbGet(key).then(function (rec) {
      if (!rec || token !== _restoreToken) return;
      if (_activeDraftKey !== key) return;
      if (!_lockInfo || _lockInfo.mode !== 'open') return;
      if (local && Number(rec.savedAt) <= Number(local.savedAt)) return;
      _applyDraftValue(rec);
    }).catch(function () {});
  }

  function _draftValueFromStorage(val) {
    if (!val || typeof val !== 'object') return null;
    return val;
  }

  /* ============================================================
     画布编辑器与绘画工具
     ============================================================ */

  function _toolOfEditor() {
    return {
      color: _tool.eraser ? _tool.color : _tool.color,
      widthIdx: _tool.eraser ? _tool.eraserWidthIdx : _tool.penWidthIdx,
      eraser: !!_tool.eraser
    };
  }

  function _applyToolToEditor() {
    if (!_editor) return;
    try { _editor.setTool(_toolOfEditor()); } catch (e) {}
  }

  function _bindDrawEditor() {
    _destroyEditor();
    var base = $('baseCanvas');
    var draft = $('draftCanvas');
    if (!base || !draft || !CV || !CV.create) return;
    try {
      _editor = CV.create({
        base: base,
        draft: draft,
        canDraw: true,
        tool: _toolOfEditor(),
        onDraftChange: function () {
          if (_restoringDraft) return;
          _updateDrawUI();
          _scheduleDraftSave();
        },
        onHistory: function () {
          _updateDrawUI();
        }
      });
    } catch (e) {
      _editor = null;
      return;
    }
    _applyToolToEditor();
    _updateDrawUI();
  }

  function _destroyEditor() {
    if (_editor) {
      try { _editor.cancelStroke(); } catch (e) {}
      try { _editor.destroy(); } catch (e) {}
      _editor = null;
    }
    _lockedDrawing = null;
    _refDrawing = null;
  }

  function _paintLockedCanvas() {
    var c = $('baseCanvas');
    if (!c) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = 0, h = 0;
    try { var r = c.getBoundingClientRect(); w = r.width; h = r.height; } catch (e) {}
    if (!(w > 0) || !(h > 0)) {
      var shell = c.parentNode ? c.parentNode.parentNode : null;
      if (shell && shell.getBoundingClientRect) {
        var rr = shell.getBoundingClientRect();
        w = rr.width; h = rr.height;
      }
    }
    if (!(w > 0) || !(h > 0)) return;
    if (CV && CV.renderDrawing) {
      var drawing = _lockedDrawing;
      if (drawing) CV.renderDrawing(c, drawing, { width: w, height: h, dpr: dpr, background: '#fffdf6' });
      else {
        var ctx = c.getContext('2d');
        if (ctx) {
          var bw = Math.max(1, Math.round(w * dpr));
          var bh = Math.max(1, Math.round(h * dpr));
          if (c.width !== bw || c.height !== bh) { c.width = bw; c.height = bh; }
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, c.width, c.height);
        }
      }
    }
  }

  function _paintPrevDrawing() {
    var c = $('prevDrawCanvas');
    if (!c || !_refDrawing) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = 0, h = 0;
    try { var r = c.getBoundingClientRect(); w = r.width; h = r.height; } catch (e) {}
    if (!(w > 0) || !(h > 0)) {
      var wrap = c.parentNode;
      if (wrap && wrap.getBoundingClientRect) {
        var rr = wrap.getBoundingClientRect();
        w = rr.width; h = rr.height;
      }
    }
    if (!(w > 0) || !(h > 0)) return;
    if (CV && CV.renderDrawing) CV.renderDrawing(c, _refDrawing, { width: w, height: h, dpr: dpr, background: '#fffdf6' });
  }

  function _setDrawColor(idx) {
    if (!_lockInfo || _lockInfo.mode !== 'open' || _lockInfo.kind !== 'draw') return;
    if (idx === ERASER) {
      _tool.eraser = true;
    } else if (idx >= 0 && idx <= 11) {
      _tool.color = idx;
      _tool.eraser = false;
    } else return;
    _applyToolToEditor();
    _updateDrawUI();
    if (_editor && _editor.hasStrokes()) _scheduleDraftSave();
  }

  function _toggleDrawEraser(force) {
    if (!_lockInfo || _lockInfo.mode !== 'open' || _lockInfo.kind !== 'draw') return;
    _tool.eraser = force === undefined ? !_tool.eraser : !!force;
    _applyToolToEditor();
    _updateDrawUI();
    if (_editor && _editor.hasStrokes()) _scheduleDraftSave();
  }

  function _setDrawWidth(idx) {
    if (!_lockInfo || _lockInfo.mode !== 'open' || _lockInfo.kind !== 'draw') return;
    var n = clamp(Number(idx) || 0, 0, 3);
    if (_tool.eraser) _tool.eraserWidthIdx = n;
    else _tool.penWidthIdx = n;
    _applyToolToEditor();
    _updateDrawUI();
    if (_editor && _editor.hasStrokes()) _scheduleDraftSave();
  }

  function _adjustDrawWidth(delta) {
    if (!_lockInfo || _lockInfo.mode !== 'open' || _lockInfo.kind !== 'draw') return;
    var cur = _tool.eraser ? _tool.eraserWidthIdx : _tool.penWidthIdx;
    var next = clamp(cur + delta, 0, 3);
    if (next === cur) return;
    _setDrawWidth(next);
  }

  function _updateDrawUI() {
    if (!_editor || !_lockInfo || _lockInfo.mode !== 'open' || _lockInfo.kind !== 'draw') return;
    var stage = $('canvasStage');
    var has = false;
    try { has = _editor.hasStrokes(); } catch (e) { has = false; }
    if (stage) stage.classList.toggle('has-ink', has);
    var undoBtn = $('drawUndoBtn');
    var redoBtn = $('drawRedoBtn');
    if (undoBtn) undoBtn.disabled = !_editor.canUndo();
    if (redoBtn) redoBtn.disabled = !_editor.canRedo();
    var eraserBtn = $('eraserBtn');
    if (eraserBtn) {
      eraserBtn.classList.toggle('is-on', !!_tool.eraser);
      eraserBtn.setAttribute('aria-pressed', _tool.eraser ? 'true' : 'false');
    }
    var dots = document.querySelectorAll('#colorRow .color-dot');
    for (var i = 0; i < dots.length; i++) {
      var dot = dots[i];
      var ci = Number(dot.getAttribute('data-color'));
      var sel = ci === ERASER ? !!_tool.eraser : (!_tool.eraser && _tool.color === ci);
      dot.classList.toggle('is-sel', sel);
      dot.setAttribute('aria-pressed', sel ? 'true' : 'false');
    }
    var wid = _tool.eraser ? _tool.eraserWidthIdx : _tool.penWidthIdx;
    var wbtns = document.querySelectorAll('#widthRow .width-btn');
    for (var j = 0; j < wbtns.length; j++) {
      var wi = Number(wbtns[j].getAttribute('data-width'));
      var ws = wi === wid;
      wbtns[j].classList.toggle('is-sel', ws);
      wbtns[j].setAttribute('aria-pressed', ws ? 'true' : 'false');
    }
    var clearBtn = $('clearBtn');
    if (clearBtn) {
      var lbl = clearBtn.querySelector('span');
      if (lbl) lbl.textContent = _clearArmed ? '确定？' : '清空';
      clearBtn.classList.toggle('clear-confirm', !!_clearArmed);
      clearBtn.classList.toggle('is-sel', !!_clearArmed);
    }
    var subBtn = $('submitDrawBtn');
    if (subBtn) subBtn.disabled = !has || _submitting;
  }

  function _onDrawUndo() {
    if (!_lockInfo || _lockInfo.mode !== 'open' || _lockInfo.kind !== 'draw' || !_editor) return;
    _clearArmed = false;
    _clearClearTimer();
    try { _editor.undo(); } catch (e) {}
    _updateDrawUI();
    _scheduleDraftSave();
  }

  function _onDrawRedo() {
    if (!_lockInfo || _lockInfo.mode !== 'open' || _lockInfo.kind !== 'draw' || !_editor) return;
    _clearArmed = false;
    _clearClearTimer();
    try { _editor.redo(); } catch (e) {}
    _updateDrawUI();
    _scheduleDraftSave();
  }

  function _onDrawClear() {
    if (!_lockInfo || _lockInfo.mode !== 'open' || _lockInfo.kind !== 'draw' || !_editor) return;
    if (!_clearArmed) {
      _clearArmed = true;
      _clearClearTimer();
      _clearTimer = setTimeout(function () {
        _clearTimer = null;
        _clearArmed = false;
        _updateDrawUI();
      }, 2000);
      _updateDrawUI();
      return;
    }
    _clearArmed = false;
    _clearClearTimer();
    try { _editor.clearAll(); } catch (e) {}
    _updateDrawUI();
    _scheduleDraftSave();
  }

  /* ============================================================
     计时器与自动交卷
     ============================================================ */

  function _resetClockCache() {
    _clockRemain = null;
    _clockStageSeq = -1;
  }

  function _clockStageKey(seq) {
    _clockStageSeq = (seq === '' || seq === null || seq === undefined) ? -1 : Number(seq);
    _clockRemain = null;
  }

  function _isTimedStep(st) {
    if (!st || st.timed !== true) return false;
    if (typeof st.deadline !== 'number') return false;
    if (st.phase === 'PROMPT') return true;
    if (st.phase === 'TASK' && (Number(st.step) % 2 === 1)) return true;
    return false;
  }

  function _isTimedKindPhase(st) {
    if (!st) return false;
    if (st.phase === 'PROMPT') return true;
    if (st.phase === 'TASK' && (Number(st.step) % 2 === 1)) return true;
    return false;
  }

  function _estimateRemain(st) {
    if (!st || typeof st.deadline !== 'number') return null;
    return st.deadline - Date.now();
  }

  function _applyTimerDom(remain) {
    var box = $('timerBox');
    if (!box) return;
    if (typeof remain !== 'number' || !isFinite(remain)) return;
    box.classList.toggle('is-urgent', remain <= 5000);
    var txt = $('timerText');
    if (txt) txt.textContent = fmtMs(remain);
  }

  function _applyTimerFromState(st) {
    if (!st) return;
    var box = $('timerBox');
    if (!box) return;
    if (!_isTimedStep(st)) return;
    var remain = (_clockRemain != null && _clockStageSeq === Number(st.stageSeq)) ? _clockRemain : _estimateRemain(st);
    if (typeof remain === 'number') _applyTimerDom(remain);
  }

  function onStageClockReset(seq) {
    _clockStageSeq = (seq === null || seq === undefined) ? -1 : Number(seq);
    _clockRemain = null;
    if (_state) _applyTimerFromState(_state);
  }

  function onClockTick(info) {
    if (!info || !_state || _screen !== 'game') return;
    if (Number(info.stageSeq) !== Number(_state.stageSeq)) return;
    _clockStageSeq = Number(info.stageSeq);
    _clockRemain = Number(info.remain);
    if (!_isTimedStep(_state)) return;
    _applyTimerDom(_clockRemain);
    _tryAutoSubmit();
  }

  function _autoKey() {
    if (!_state) return '';
    return String(Number(_state.gameNo) || 0) + ':' + String(Number(_state.stageSeq) || 0);
  }

  function _tryAutoSubmit() {
    if (!_state || _screen !== 'game' || _submitting) return;
    if (!_state.timed || typeof _state.deadline !== 'number') return;
    if (typeof _clockRemain !== 'number' || _clockRemain > G.AUTO_SUBMIT_LEAD_MS) return;
    var lock = _lockInfo;
    if (!lock || lock.mode !== 'open') return;
    if (lock.kind !== 'prompt' && lock.kind !== 'draw') return;
    var key = _autoKey();
    if (_autoSubmitTriedKey === key) return;
    if (lock.kind === 'draw') {
      if (!_editor || !_editor.hasStrokes()) return;
      var drawing = null;
      try { drawing = _editor.exportDrawing(); } catch (e) { drawing = null; }
      if (!drawing || !G.validateDrawing(drawing).ok) return;
      var res = _sendSubmit({ kind: 'draw', drawing: drawing }, { auto: true });
      if (res.ok || res.error === 'drawing-invalid' || res.error === 'already-submitted' ||
        res.error === 'WRONG_PHASE' || res.error === 'STALE_STAGE' || res.error === 'GAME_OVER' || res.error === 'SEND_FAILED' || res.error === 'INVALID_ACT') {
        _autoSubmitTriedKey = key;
      }
      return;
    }
    var ta = $('answerInput');
    if (!ta) return;
    var raw = ta.value;
    var vt = G.validateText(raw);
    if (!vt.ok || charLen(raw) > 40) return;
    var res2 = _sendSubmit({ kind: lock.kind, text: vt.text }, { auto: true });
    if (res2.ok || res2.error === 'text-invalid' || res2.error === 'already-submitted' ||
      res2.error === 'WRONG_PHASE' || res2.error === 'STALE_STAGE' || res2.error === 'GAME_OVER' || res2.error === 'SEND_FAILED' || res2.error === 'INVALID_ACT') {
      _autoSubmitTriedKey = key;
    }
  }

  /* ============================================================
     任务锁与提交
     ============================================================ */

  function _baseLock() {
    return { mode: 'none', kind: null, pf: null, page: null, payload: null, act: null, seat: getSeatOf(_state) };
  }

  function _lockInfoFor(st) {
    var base = _baseLock();
    if (!st) return base;
    base.seat = getSeatOf(st);
    if (st.phase !== 'PROMPT' && st.phase !== 'TASK') return base;
    var seat = base.seat;
    var active = true;
    try { active = G.isActive(st, seat); } catch (e) { active = false; }
    if (!active) return base;
    var pf = null;
    try { pf = G.pageFor(st, seat, Number(st.step) || 0); } catch (e) { pf = null; }
    if (!pf) return base;
    var page = null;
    try { page = G.pageAt(st, pf); } catch (e) { page = null; }
    var act = (st.acts && st.acts[String(seat)]) || null;
    if (page) {
      base.mode = 'out';
      base.kind = pf.kind;
      base.pf = pf;
      base.page = page;
      return base;
    }
    if (act && act.type === 'submit' && Number(act.stageSeq) === Number(st.stageSeq)) {
      base.mode = 'pending';
      base.kind = pf.kind;
      base.pf = pf;
      base.payload = act.payload || {};
      base.act = act;
      return base;
    }
    base.mode = 'open';
    base.kind = pf.kind;
    base.pf = pf;
    return base;
  }

  function _lockKeyOf(lock) {
    if (!lock) return 'none';
    return [lock.mode, lock.kind || '', lock.pf ? lock.pf.albumIndex + '-' + lock.pf.pageIndex : ''].join('|');
  }

  function _sendSubmit(payload, opts) {
    opts = opts || {};
    if (_submitting) return { ok: false, error: 'BUSY' };
    if (_leaving) return { ok: false, error: 'LEFT' };
    if (!_state) return { ok: false, error: 'NO_GAME' };
    var lock = _lockInfo;
    if (!lock || lock.mode !== 'open') return { ok: false, error: 'WRONG_PHASE' };
    if (payload && payload.kind && payload.kind !== lock.kind) return { ok: false, error: 'INVALID_ACT' };
    _submitting = true;
    _flushDraftNow();
    var r = null;
    try { r = CQN.sendAct('submit', payload); } catch (e) { r = { ok: false, error: 'SEND_FAILED' }; }
    _submitting = false;
    if (!r || !r.ok) {
      var code = (r && r.error) || 'INVALID_ACT';
      if (!(opts.auto && (code === 'PENDING' || code === 'BUSY'))) {
        toast(G.errorText(code), 'err');
        _handleResync(code);
      }
      if (code === 'already-submitted' || code === 'WRONG_PHASE' || code === 'STALE_STAGE' || code === 'GAME_OVER') {
        try { var fresh = CQN.getLocalState && CQN.getLocalState(); if (fresh) applyRemote(fresh, { status: 'playing' }); } catch (e) {}
      }
      return { ok: false, error: code };
    }
    if (opts.auto) toast('时间到，已自动交卷', 'warn');
    return { ok: true };
  }

  function _onSubmitText(kind) {
    if (_submitting) return;
    var lock = _lockInfo;
    if (!lock || lock.mode !== 'open' || lock.kind !== kind) return;
    var ta = $('answerInput');
    if (!ta) return;
    var raw = ta.value;
    var tn = G.normalizeText(raw);
    if (charLen(raw) > 40 || charLen(tn) > 40) {
      _updateTextUI();
      toast('太长了，最多 40 字', 'err');
      return;
    }
    var vt = G.validateText(raw);
    if (!vt.ok) {
      _updateTextUI();
      var err = $('textError');
      if (err) { err.textContent = '请输入 1~40 个字'; err.hidden = false; }
      toast('请输入 1~40 个字', 'warn');
      try { ta.focus(); } catch (e) {}
      return;
    }
    var errEl = $('textError');
    if (errEl) { errEl.textContent = ''; errEl.hidden = true; }
    _sendSubmit({ kind: kind, text: vt.text });
  }

  function _onSubmitDraw() {
    if (_submitting) return;
    var lock = _lockInfo;
    if (!lock || lock.mode !== 'open' || lock.kind !== 'draw') return;
    if (!_editor || !_editor.hasStrokes()) {
      toast('至少画一笔再交吧', 'warn');
      return;
    }
    var drawing = null;
    try { drawing = _editor.exportDrawing(); } catch (e) { drawing = null; }
    var vd = drawing && G.validateDrawing ? G.validateDrawing(drawing) : { ok: false };
    if (!vd || !vd.ok) {
      toast(G.errorText('drawing-invalid'), 'err');
      return;
    }
    _sendSubmit({ kind: 'draw', drawing: drawing });
  }

  function _onTextInput() {
    var lock = _lockInfo;
    if (!lock || lock.mode !== 'open') return;
    var ta = $('answerInput');
    if (!ta) return;
    var changed = false;
    if (/[\r\n]/.test(ta.value)) {
      ta.value = ta.value.replace(/[\r\n]+/g, '');
      changed = true;
    }
    _textTouched = true;
    if (lock.kind === 'prompt' && _pickedWord && ta.value !== _pickedWord) _pickedWord = '';
    var errEl = $('textError');
    if (errEl) { errEl.textContent = ''; errEl.hidden = true; }
    _updateTextUI();
    _scheduleDraftSave();
  }

  function _onPickWord(word) {
    var lock = _lockInfo;
    if (!lock || lock.mode !== 'open' || lock.kind !== 'prompt') return;
    var ta = $('answerInput');
    if (!ta) return;
    var w = String(word == null ? '' : word);
    if (!w) return;
    ta.value = w;
    _pickedWord = w;
    _textTouched = true;
    var errEl = $('textError');
    if (errEl) { errEl.textContent = ''; errEl.hidden = true; }
    _updateTextUI();
    _flushDraftNow();
    try { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) {}
  }

  function _onReroll() {
    var lock = _lockInfo;
    if (!lock || lock.mode !== 'open' || lock.kind !== 'prompt') return;
    var st = _state;
    if (!st || st.wordMode !== 'cards') return;
    var left = Number(st.wordRerolls && st.wordRerolls[String(getSeatOf(st))]) || 0;
    if (left <= 0) { toast(G.errorText('no-rerolls'), 'warn'); return; }
    var r = null;
    try { r = CQN.sendAct('rerollWords', {}); } catch (e) { r = { ok: false, error: 'SEND_FAILED' }; }
    if (!r || !r.ok) {
      if (r && r.error !== 'PENDING') {
        toast(G.errorText(r && r.error), 'err');
        _handleResync(r && r.error);
      } else {
        toast('上一张词卡还在路上，稍等一下再换', 'warn');
      }
    }
  }

  /* ============================================================
     HUD / 玩家条 / 游戏外壳
     ============================================================ */

  function _offersOf(st, seat) {
    if (!st || st.wordMode !== 'cards') return [];
    var raw = st.wordOffers && st.wordOffers[String(seat)];
    if (!Array.isArray(raw)) return [];
    return raw.map(function (o) {
      if (o && typeof o === 'object') return { id: o.id, text: String(o.text == null ? '' : o.text) };
      return { id: '', text: String(o == null ? '' : o) };
    });
  }

  function _rerollsOf(st, seat) {
    if (!st) return 0;
    var n = Number(st.wordRerolls && st.wordRerolls[String(seat)]);
    return isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }

  function _nextSeat(st, seat) {
    if (!st || !Array.isArray(st.order) || !st.order.length) return seat;
    var idx = -1;
    try { idx = G.orderIndex(st, seat); } catch (e) { idx = -1; }
    if (idx < 0 || idx >= st.order.length) {
      for (var i = 0; i < st.order.length; i++) { if (Number(st.order[i]) === Number(seat)) { idx = i; break; } }
    }
    if (idx < 0) idx = 0;
    return st.order[(idx + 1) % st.order.length];
  }

  function _pendingSeenOf(st, seat) {
    if (!st || !st.acts) return null;
    var act = st.acts[String(seat)];
    if (!act || act.type !== 'seen') return null;
    if (Number(act.stageSeq) !== Number(st.stageSeq)) return null;
    return (act.payload && typeof act.payload === 'object') ? act.payload : {};
  }

  function _revealOrderOf(st, seat) {
    if (G && typeof G.revealOrder === 'function') {
      try { return G.revealOrder(st, seat) || []; } catch (e) {}
    }
    var order = st && Array.isArray(st.order) ? st.order : [];
    var idx = order.indexOf(seat);
    if (idx < 0) return [];
    var out = [];
    for (var t = 0; t < order.length; t++) out.push((idx + t) % order.length);
    return out;
  }

  function _effectiveRevealProgress(st, seat) {
    var out = { count: 0, skip: false, done: false };
    if (!st) return out;
    var N = 0;
    if (G && typeof G.pageCount === 'function') {
      try { N = Number(G.pageCount(st)) || 0; } catch (e) { N = 0; }
    }
    if (!N) N = Array.isArray(st.order) ? st.order.length : 0;
    if (G && typeof G.revealProgressOf === 'function') {
      try {
        var raw = G.revealProgressOf(st, seat) || {};
        out.count = Math.max(0, Math.min(N, Number(raw.count) || 0));
        out.skip = raw.skip === true;
        out.done = raw.done === true || (N > 0 && out.count >= N);
      } catch (e) {}
    } else {
      var rv = st.revealSeen && st.revealSeen[String(seat)];
      if (rv && typeof rv === 'object') {
        out.count = Math.max(0, Math.min(N, Number(rv.count) || 0));
        out.skip = rv.skip === true;
      } else if (typeof rv === 'number' && isFinite(rv)) {
        out.count = Math.max(0, Math.min(N, Math.floor(rv)));
      }
      out.done = N > 0 && out.count >= N;
    }
    var pend = _pendingSeenOf(st, seat);
    if (pend) {
      if (pend.skipAll === true) {
        out.count = N;
        out.skip = true;
        out.done = N > 0;
      } else if (!out.done) {
        out.count = Math.min(N, out.count + 1);
        out.skip = false;
        out.done = N > 0 && out.count >= N;
      }
    }
    return out;
  }

  function _effectiveRevealAlbum(st, seat) {
    if (!st) return null;
    var order = _revealOrderOf(st, seat);
    if (!order.length) return null;
    var prog = _effectiveRevealProgress(st, seat);
    if (prog.count >= order.length) return null;
    return order[prog.count];
  }

  function _isEarlyResult(st) {
    if (!st || st.phase !== 'REVEAL') return false;
    var prog = _effectiveRevealProgress(st, getSeatOf(st));
    return prog.skip === true;
  }

  function _isRevealWaiting(st) {
    if (!st || st.phase !== 'REVEAL' || _isEarlyResult(st)) return false;
    var prog = _effectiveRevealProgress(st, getSeatOf(st));
    return prog.done && !prog.skip;
  }

  function _isResultViewState(st) {
    if (!st) return false;
    return st.phase === 'RESULT' || _isEarlyResult(st);
  }

  function _effectiveSubmittedSet(st) {
    var out = {};
    if (!st) return out;
    var actives = [];
    try { actives = G.activeSeats(st); } catch (e) { actives = []; }
    for (var i = 0; i < actives.length; i++) {
      var seat = actives[i];
      var key = String(seat);
      var pf = null;
      try { pf = G.pageFor(st, seat, Number(st.step) || 0); } catch (e) { pf = null; }
      var page = pf ? G.pageAt(st, pf) : null;
      if (page && page.missing !== true) { out[key] = true; continue; }
      var act = st.acts && st.acts[key];
      if (act && act.type === 'submit' && Number(act.stageSeq) === Number(st.stageSeq)) out[key] = true;
    }
    return out;
  }

  function _hudInnerHtml(st) {
    if (!st) return '';
    var N = Array.isArray(st.order) ? st.order.length : 0;
    var seat = getSeatOf(st);
    var mySeat = Number(_mySeat !== null && _mySeat !== undefined ? _mySeat : seat);
    var phase = st.phase;
    var viewResult = _isResultViewState(st);
    var phaseCls = viewResult ? ' is-result' : (phase === 'REVEAL' ? ' is-reveal' : '');
    var phaseIco = viewResult ? 'ico-crown' : (phase === 'PROMPT' ? 'ico-pencil' : (phase === 'TASK' ? ((Number(st.step) % 2 === 1) ? 'ico-brush' : 'ico-eye') : 'ico-eye'));
    var phaseTxt = viewResult ? '全场结果' : '';
    if (!viewResult) {
      try { phaseTxt = G.phaseLabel(st); } catch (e) { phaseTxt = ''; }
    }

    var progressHtml = '';
    if (phase === 'PROMPT' || phase === 'TASK') {
      var subs = _effectiveSubmittedSet(st);
      var k = Object.keys(subs).length;
      var done = N > 0 && k >= N;
      progressHtml = '<span class="progress-chip' + (done ? ' is-done' : '') + '">已交 ' + k + '/' + N + '</span>';
    } else if (viewResult) {
      var res = null;
      try { res = st.result || G.resultInfo(st); } catch (e) { res = null; }
      var d = res ? (Number(res.successAlbums) || 0) : 0;
      var total = res ? (Number(res.totalAlbums) || N) : N;
      progressHtml = '<span class="progress-chip' + (total > 0 && d >= total ? ' is-done' : '') + '">传到 ' + d + '/' + total + ' 本</span>';
    } else if (phase === 'REVEAL') {
      var myProg = _effectiveRevealProgress(st, getSeatOf(st));
      var myDone = myProg.done;
      progressHtml = '<span class="progress-chip' + (myDone ? ' is-done' : '') + '">已看 ' + myProg.count + '/' + N + ' 本</span>';
    }

    var roundTxt = '';
    if (viewResult) roundTxt = '共 ' + N + ' 本';
    else if (phase === 'PROMPT') roundTxt = '第 1 页 · 出题';
    else if (phase === 'TASK') roundTxt = '第 ' + ((Number(st.step) || 0) + 1) + ' / ' + N + ' 页';
    else if (phase === 'REVEAL') {
      var curProg = _effectiveRevealProgress(st, getSeatOf(st));
      if (!curProg.done) roundTxt = '第 ' + (curProg.count + 1) + ' / ' + N + ' 本';
    }

    var timerHtml = '';
    if (_isTimedStep(st)) {
      var remain = (_clockRemain != null && _clockStageSeq === Number(st.stageSeq)) ? _clockRemain : _estimateRemain(st);
      timerHtml = '<div class="timer' + (typeof remain === 'number' && remain <= 5000 ? ' is-urgent' : '') + '" id="timerBox">' + svg('ico-timer') + '<span id="timerText">' + fmtMs(remain) + '</span></div>';
    } else if (_isTimedKindPhase(st)) {
      timerHtml = '<div class="timer is-unlimited" id="timerBox">' + svg('ico-timer') + '<span id="timerText">不限时</span></div>';
    }

    var netHtml = '<span class="net-pill ' + (_netOnline ? 'is-ok' : 'is-off') + '" id="netPill">' + (_netOnline ? '在线' : '重连中') + '</span>';
    var host = isHostNow();
    var menuHtml = '';
    if (_menuOpen) {
      menuHtml = '<div class="menu-pop" id="menuPop" role="menu">' +
        '<button type="button" class="menu-item" data-act="menu-rules" role="menuitem">' + svg('ico-help') + '<span>玩法说明</span></button>' +
        (host ? '<button type="button" class="menu-item is-danger' + (_endArmed ? ' is-armed' : '') + '" data-act="menu-end" role="menuitem">' + svg('ico-exit') + '<span>' + (_endArmed ? '再点一下就结束，画不会保留' : '结束本局') + '</span></button>' : '') +
        '<button type="button" class="menu-item is-danger" data-act="open-leave" role="menuitem">' + svg('ico-exit') + '<span>离开房间</span></button>' +
        '<div class="divider"></div>' +
        '<p class="menu-note">对局中座位会留着，关掉网页后用原来的链接就能回来。</p>' +
        '<p class="menu-note">网站更新时对局会清掉，喜欢的画记得存下来。</p>' +
        '</div>';
    }

    return '' +
      '<div class="hud-bar">' +
        '<div class="hud-left">' +
          '<span class="phase-chip' + phaseCls + '">' + svg(phaseIco) + esc(phaseTxt) + '</span>' +
          progressHtml +
          (roundTxt ? '<span class="round-chip">' + esc(roundTxt) + '</span>' : '') +
        '</div>' +
        '<div class="hud-right">' +
          timerHtml +
          netHtml +
          '<button type="button" class="icon-btn" data-act="open-rules" aria-label="玩法说明" title="玩法说明">' + svg('ico-help') + '</button>' +
          '<button type="button" class="icon-btn" data-act="toggle-menu" id="menuToggleBtn" aria-label="更多操作" aria-haspopup="menu" aria-expanded="' + (_menuOpen ? 'true' : 'false') + '">⋯</button>' +
        '</div>' +
        menuHtml +
      '</div>';
  }

  function _playersStripInner(st) {
    if (!st || !Array.isArray(st.order)) return '';
    var order = st.order;
    var activeSet = {};
    var actives = [];
    try { actives = G.activeSeats(st); } catch (e) { actives = []; }
    for (var a = 0; a < actives.length; a++) activeSet[String(actives[a])] = true;
    var me = Number(_mySeat !== null && _mySeat !== undefined ? _mySeat : getSeatOf(st));
    var phase = st.phase;
    var subs = (phase === 'PROMPT' || phase === 'TASK') ? _effectiveSubmittedSet(st) : null;
    var html = '<span class="players-label">玩家</span>';
    for (var i = 0; i < order.length; i++) {
      var seat = order[i];
      var key = String(seat);
      var isMe = seat === me;
      var isActive = !!activeSet[key];
      var cls = 'player-chip';
      if (isMe) cls += ' is-me';
      if (!isActive) cls += ' is-out is-departed';
      else if (subs) {
        if (subs[key]) cls += ' is-done';
        else cls += ' is-waiting';
      } else if (phase === 'REVEAL') {
        if (_effectiveRevealProgress(st, seat).done) cls += ' is-seen';
        else cls += ' is-waiting';
      }
      html += '<span class="' + cls + '" style="--seat:' + colorOf(seat) + '">' +
        '<span class="dot" style="--seat:' + colorOf(seat) + '"></span>' +
        '<span class="p-name">' + esc(G.nameOf(st, seat)) + '</span>' +
        (seat === 0 ? '<span class="p-tag">房主</span>' : '') +
        (isMe ? '<span class="p-tag">我</span>' : '') +
        '</span>';
    }
    return html;
  }

  function _updatePlayersStrip(st) {
    if (!st || _screen !== 'game') return;
    var strip = $('playersStrip');
    if (strip) strip.innerHTML = _playersStripInner(st);
  }

  function _updateHudAndPlayers() {
    var st = _state;
    if (!st || (_screen !== 'game' && _screen !== 'result')) return;
    var top = $('gameTop');
    if (top) {
      top.innerHTML = _hudInnerHtml(st);
      _applyTimerFromState(st);
    }
    if (_screen === 'game') _updatePlayersStrip(st);
  }

  function _stageKeyOf(st) {
    if (!st) return '';
    var revealPart = '';
    if (st.phase === 'REVEAL') {
      var seat = getSeatOf(st);
      var prog = _effectiveRevealProgress(st, seat);
      var cur = _effectiveRevealAlbum(st, seat);
      var mode = prog.skip ? 'skip' : (prog.done ? 'wait' : ('a' + (cur === null ? '-' : cur)));
      revealPart = mode + ':' + prog.count;
    } else if (st.phase === 'RESULT') {
      revealPart = 'result';
    }
    return [
      Number(st.gameNo) || 0,
      st.phase || '',
      Number(st.stageSeq) || 0,
      st.phase === 'TASK' ? (Number(st.step) || 0) : '',
      revealPart
    ].join('|');
  }

  function _shellHtml(st, mainHtml, lock) {
    var isResult = _isResultViewState(st);
    var body;
    if (isResult) {
      body = mainHtml;
    } else {
      body = '<div class="players-strip" id="playersStrip">' + _playersStripInner(st) + '</div>' +
        '<div class="game-main" id="gameMain">' + mainHtml + '</div>';
    }
    return '<div class="screen ' + (isResult ? 'result' : 'game') + '">' +
      '<div class="game-top" id="gameTop">' + _hudInnerHtml(st) + '</div>' +
      '<div class="game-body">' + body + '</div>' +
      '</div>';
  }

  function _mainHtml(st, lock) {
    if (st.phase === 'PROMPT') return _promptPanelHtml(st, lock);
    if (st.phase === 'TASK') {
      if (lock.kind === 'draw') return _drawTaskPanelHtml(st, lock);
      return _guessTaskPanelHtml(st, lock);
    }
    if (st.phase === 'REVEAL') {
      if (_isEarlyResult(st)) return _resultPanelHtml(st);
      return _revealPanelHtml(st);
    }
    if (st.phase === 'RESULT') return _resultPanelHtml(st);
    return '';
  }

  /* ============================================================
     出题 / 猜词 文本区
     ============================================================ */

  function _wordAreaHtml(st, lock) {
    if (!st || st.wordMode !== 'cards' || lock.kind !== 'prompt') return '';
    var seat = getSeatOf(st);
    var offers = _offersOf(st, seat);
    var left = _rerollsOf(st, seat);
    var cards = '';
    for (var i = 0; i < offers.length; i++) {
      cards += '<button type="button" class="word-card" data-act="pick-word" data-word="' + esc(offers[i].text) + '" aria-pressed="false">' + esc(offers[i].text) + '</button>';
    }
    var rerollTxt = left > 0 ? ('换一组（剩 ' + left + ' 次）') : '换完了';
    return '' +
      '<div class="word-area" id="wordArea">' +
        '<div class="word-cards-label"><span>没主意就挑一张</span><small>选完还能改</small></div>' +
        '<div class="word-cards" id="wordCards">' + cards + '</div>' +
        '<div class="word-reroll" id="wordReroll">' +
          '<span>挑一张顺眼的，或者自己写</span>' +
          '<button type="button" class="reroll-btn" data-act="reroll-words" id="rerollBtn"' + (left <= 0 ? ' disabled' : '') + '>' + svg('ico-refresh') + rerollTxt + '</button>' +
        '</div>' +
      '</div>';
  }

  function _updatePromptOffers(st) {
    if (!st || st.phase !== 'PROMPT' || !_lockInfo || _lockInfo.mode !== 'open' || _lockInfo.kind !== 'prompt') return;
    if (st.wordMode !== 'cards') return;
    var wrap = $('wordArea');
    if (!wrap) return;
    var seat = getSeatOf(st);
    var offers = _offersOf(st, seat);
    var left = _rerollsOf(st, seat);
    if (_pickedWord) {
      var still = false;
      for (var q = 0; q < offers.length; q++) { if (offers[q].text === _pickedWord) { still = true; break; } }
      if (!still) _pickedWord = '';
    }
    var cards = '';
    for (var i = 0; i < offers.length; i++) {
      cards += '<button type="button" class="word-card" data-act="pick-word" data-word="' + esc(offers[i].text) + '" aria-pressed="false">' + esc(offers[i].text) + '</button>';
    }
    var rerollTxt = left > 0 ? ('换一组（剩 ' + left + ' 次）') : '换完了';
    wrap.innerHTML = '' +
      '<div class="word-cards-label"><span>没主意就挑一张</span><small>选完还能改</small></div>' +
      '<div class="word-cards" id="wordCards">' + cards + '</div>' +
      '<div class="word-reroll" id="wordReroll">' +
        '<span>挑一张顺眼的，或者自己写</span>' +
        '<button type="button" class="reroll-btn" data-act="reroll-words" id="rerollBtn"' + (left <= 0 ? ' disabled' : '') + '>' + svg('ico-refresh') + rerollTxt + '</button>' +
      '</div>';
    _updateTextUI();
  }

  function _promptPanelHtml(st, lock) {
    var seat = getSeatOf(st);
    var ownerName = G.nameOf(st, seat);
    var open = lock.mode === 'open';
    var wordArea = open ? _wordAreaHtml(st, lock) : '';
    var text = '';
    if (!open) {
      if (lock.mode === 'pending') text = (lock.payload && lock.payload.text) || '';
      else if (lock.page) text = lock.page.text || '';
    }
    var answerHtml;
    if (open) {
      answerHtml = wordArea +
        '<div class="lined-textarea" id="textWrap">' +
          '<textarea class="answer-input" id="answerInput" rows="4" maxlength="60" placeholder="例如：骑着恐龙去上班" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" aria-label="写一句给朋友画"></textarea>' +
        '</div>' +
        '<div class="answer-foot">' +
          '<span class="char-count" id="charCount">0/40</span>' +
          '<div class="error-line" id="textError" hidden></div>' +
          '<button type="button" class="btn btn-primary submit-word-btn" id="submitWordBtn" data-act="submit-text" disabled>写好了，传给 ' + esc(G.nameOf(st, _nextSeat(st, seat))) + '</button>' +
        '</div>';
    } else {
      answerHtml = '<div class="lined-textarea" id="textWrap">' +
        '<textarea class="answer-input" id="answerInput" rows="4" readonly aria-label="已提交的题目">' + esc(text) + '</textarea>' +
        '</div>' +
        '<div class="submitted-note">已提交，等其他人…</div>';
    }
    return '' +
      '<section class="task-panel prompt-panel">' +
        '<div class="task-head">' +
          '<h2 class="task-title">写一句给朋友画</h2>' +
          '<p class="task-sub">越有画面越好玩</p>' +
        '</div>' +
        '<div class="owner-line"><span class="dot" style="--seat:' + colorOf(seat) + '"></span>' + esc(ownerName) + ' 的本子 · 第 1 页 · 出题</div>' +
        '<div class="answer-panel" id="answerArea">' + answerHtml + '</div>' +
      '</section>';
  }

  function _updateTextUI() {
    var st = _state;
    if (!st) return;
    var lock = _lockInfo;
    if (!lock || lock.mode !== 'open' || (lock.kind !== 'prompt' && lock.kind !== 'guess')) return;
    var ta = $('answerInput');
    if (!ta) return;
    var raw = ta.value;
    var len = charLen(raw);
    var normalized = G.normalizeText(raw);
    var over = len > 40 || charLen(normalized) > 40;
    var vt = G.validateText(raw);
    var canSubmit = vt.ok && !over && !_submitting;
    var label;
    if (over) label = '太长了，最多 40 字';
    else if (lock.kind === 'prompt') label = '写好了，传给 ' + G.nameOf(st, _nextSeat(st, getSeatOf(st)));
    else label = '就猜这个';
    var btn = $('submitWordBtn');
    if (btn) {
      btn.textContent = label;
      btn.disabled = !canSubmit;
    }
    var cnt = $('charCount');
    if (cnt) {
      cnt.textContent = len + '/40';
      cnt.classList.toggle('is-over', over);
    }
    var wrap = $('textWrap');
    if (wrap) wrap.classList.toggle('is-error', over);
    if (lock.kind === 'prompt') {
      var cards = document.querySelectorAll('#wordCards .word-card');
      for (var i = 0; i < cards.length; i++) {
        var w = cards[i].getAttribute('data-word');
        var picked = !!_pickedWord && raw === _pickedWord && w === _pickedWord;
        cards[i].classList.toggle('is-picked', picked);
        cards[i].setAttribute('aria-pressed', picked ? 'true' : 'false');
      }
    }
  }

  function _prevPageData(st, lock) {
    if (!st || !lock || !lock.pf) return null;
    var prev = null;
    try { prev = G.prevPage(st, lock.pf); } catch (e) { prev = null; }
    if (!prev || prev.missing === true) return null;
    return prev;
  }

  function _prevDrawingOf(st, lock) {
    var prev = _prevPageData(st, lock);
    if (!prev) return null;
    var d = prev.drawing;
    if (!d || !Array.isArray(d.strokes) || !d.strokes.length) return null;
    return d;
  }

  function _guessTaskPanelHtml(st, lock) {
    var seat = getSeatOf(st);
    var open = lock.mode === 'open';
    var prev = _prevPageData(st, lock);
    var drawing = _prevDrawingOf(st, lock);
    var hasDrawing = !!drawing;
    var hasPrev = !!prev;
    var title = hasDrawing ? '画的是什么' : '这页是空的';
    var sub = hasDrawing ? '只有你看得到这幅画' : '对方没来得及画，瞎编一句吧';
    var refHtml = '';
    if (hasDrawing) {
      refHtml = '<div class="ref-card">' +
        '<div class="ref-label">上一页画的是</div>' +
        '<div class="ref-drawing-wrap" data-act="zoom-prev-drawing" role="button" tabindex="0" aria-label="放大查看画作">' +
          '<canvas id="prevDrawCanvas"></canvas>' +
        '</div>' +
        '</div>';
    }
    var text = '';
    if (!open) {
      if (lock.mode === 'pending') text = (lock.payload && lock.payload.text) || '';
      else if (lock.page) text = lock.page.text || '';
    }
    var answerHtml;
    if (open) {
      answerHtml = '<div class="lined-textarea" id="textWrap">' +
          '<textarea class="answer-input" id="answerInput" rows="4" maxlength="60" placeholder="大胆猜，跑偏才好玩" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" aria-label="猜猜画的是什么"></textarea>' +
        '</div>' +
        '<div class="answer-foot">' +
          '<span class="char-count" id="charCount">0/40</span>' +
          '<div class="error-line" id="textError" hidden></div>' +
          '<button type="button" class="btn btn-primary submit-word-btn" id="submitWordBtn" data-act="submit-text" disabled>就猜这个</button>' +
        '</div>';
    } else {
      answerHtml = '<div class="lined-textarea" id="textWrap">' +
        '<textarea class="answer-input" id="answerInput" rows="4" readonly aria-label="已提交的猜测">' + esc(text) + '</textarea>' +
        '</div>' +
        '<div class="submitted-note">已提交，等其他人…</div>';
    }
    return '' +
      '<section class="task-panel guess-panel">' +
        '<div class="task-head">' +
          '<h2 class="task-title">' + esc(title) + '</h2>' +
          '<p class="task-sub">' + esc(sub) + '</p>' +
        '</div>' +
        '<div class="owner-line"><span class="dot" style="--seat:' + colorOf(seat) + '"></span>第 ' + ((Number(st.step) || 0) + 1) + ' / ' + (st.order ? st.order.length : 0) + ' 页 · 猜</div>' +
        refHtml +
        '<div class="answer-panel" id="answerArea">' + answerHtml + '</div>' +
      '</section>';
  }

  function _drawTaskPanelHtml(st, lock) {
    var seat = getSeatOf(st);
    var N = Array.isArray(st.order) ? st.order.length : 0;
    var prev = _prevPageData(st, lock);
    var prevText = '';
    var hasPrompt = false;
    if (prev && typeof prev.text === 'string' && G.normalizeText(prev.text)) {
      hasPrompt = true;
      prevText = prev.text;
    }
    var refHtml;
    if (hasPrompt) {
      refHtml = '<div class="prompt-card' + (charLen(prevText) > 24 ? ' is-long' : '') + '">' +
        '<div class="ref-label">上一页写着</div>' +
        '<div class="ref-text">' + esc(prevText) + '</div>' +
        '</div>';
    } else {
      refHtml = '<div class="prompt-card is-missing">对方没来得及出题，随便画</div>';
    }
    var open = lock.mode === 'open';
    var nextName = G.nameOf(st, _nextSeat(st, seat));
    var note;
    if (open) note = '';
    else if (lock.mode === 'pending' || (lock.mode === 'out' && lock.page && lock.page.missing !== true)) note = '<div class="submitted-note">已提交，等其他人…</div>';
    else note = '<div class="submitted-note">这一页不用你交，等其他人…</div>';
    var hasSeal = !open && (lock.mode === 'pending' || (lock.mode === 'out' && lock.page && lock.page.missing !== true));

    var colorsHtml = '';
    for (var i = 0; i < 12; i++) {
      colorsHtml += '<button type="button" class="color-dot" style="background-color:' + COLORS[i] + ';--c:' + COLORS[i] + '" data-act="draw-color" data-color="' + i + '" aria-label="颜色 ' + (i + 1) + '" aria-pressed="false" title="颜色 ' + (i + 1) + '"></button>';
    }
    colorsHtml += '<button type="button" class="color-dot is-eraser" data-act="draw-color" data-color="' + ERASER + '" aria-label="橡皮" aria-pressed="false" title="橡皮 (E)"></button>';

    var widthsHtml = '';
    for (var w = 0; w < 4; w++) {
      widthsHtml += '<button type="button" class="width-btn" data-act="draw-width" data-width="' + w + '" aria-pressed="' + (w === _tool.penWidthIdx) + '"><i></i><span>' + WIDTH_LABELS[w] + '</span></button>';
    }

    var dockHtml = open ? (
      '<div class="draw-dock" id="drawDock">' +
        '<div class="tool-row">' +
          '<div class="tool-group">' +
            '<button type="button" class="tool-btn is-icon-only" data-act="draw-undo" id="drawUndoBtn" aria-label="撤销" title="撤销 (Ctrl+Z)">' + svg('ico-undo') + '</button>' +
            '<button type="button" class="tool-btn is-icon-only" data-act="draw-redo" id="drawRedoBtn" aria-label="重做" title="重做">' + svg('ico-redo') + '</button>' +
          '</div>' +
          '<div class="tool-group">' +
            '<button type="button" class="tool-btn" data-act="draw-eraser" id="eraserBtn" aria-pressed="false" title="橡皮 (E)">' + svg('ico-eraser') + '<span>橡皮</span></button>' +
            '<button type="button" class="tool-btn is-danger" data-act="draw-clear" id="clearBtn" title="清空画纸">' + svg('ico-trash') + '<span>清空</span></button>' +
          '</div>' +
        '</div>' +
        '<div class="color-row" id="colorRow">' +
          '<span class="color-label">颜色</span>' + colorsHtml +
        '</div>' +
        '<div class="width-row" id="widthRow">' +
          '<span class="width-label">粗细</span>' + widthsHtml +
        '</div>' +
        '<div class="dock-actions">' +
          '<button type="button" class="btn btn-primary dock-submit" data-act="submit-draw" id="submitDrawBtn" disabled>' + esc('画好了，传给 ' + nextName) + '</button>' +
        '</div>' +
        '<div class="dock-note">至少画一笔就能交；快捷键：E 橡皮、[ ] 调粗细、数字键换颜色</div>' +
      '</div>'
    ) : '';

    return '' +
      '<section class="task-panel draw-panel">' +
        '<div class="task-head">' +
          '<h2 class="task-title">画出</h2>' +
        '</div>' +
        '<div class="owner-line"><span class="dot" style="--seat:' + colorOf(seat) + '"></span>第 ' + ((Number(st.step) || 0) + 1) + ' / ' + N + ' 页 · 画</div>' +
        refHtml +
        '<div class="canvas-panel' + (open ? '' : ' is-submitted') + '" id="canvasPanel">' +
          '<div class="canvas-shell">' +
            '<div class="canvas-stage' + (open ? ' can-draw' : ' is-locked') + '" id="canvasStage">' +
              '<canvas class="base-canvas" id="baseCanvas"></canvas>' +
              '<canvas class="draft-canvas" id="draftCanvas"></canvas>' +
              '<div class="canvas-placeholder">在这里画</div>' +
              (hasSeal ? '<div class="submitted-seal">收好了</div>' : '') +
            '</div>' +
          '</div>' +
          dockHtml +
          note +
        '</div>' +
      '</section>';
  }

  /* ============================================================
     阶段准备 / 锁切换 / 局部刷新
     ============================================================ */

  function _moveLocalPage(delta) {
    _moveLocalPageTo(_localPage + delta);
  }

  function _moveLocalPageTo(page) {
    var st = _state;
    if (!st || st.phase !== 'REVEAL' || !Array.isArray(st.albums)) return;
    var albumIndex = _effectiveRevealAlbum(st, getSeatOf(st));
    if (albumIndex === null) return;
    var album = st.albums[albumIndex];
    if (!album || !Array.isArray(album.pages)) return;
    var n = album.pages.length;
    if (!n) return;
    var next = clamp(Number(page) || 0, 0, n - 1);
    if (next === _localPage) return;
    _localPage = next;
    _updateRevealPageDom();
  }

  function _updateRevealPageDom() {
    var st = _state;
    if (!st || st.phase !== 'REVEAL') return;
    var body = $('revealBody');
    if (!body) return;
    var albumIndex = _effectiveRevealAlbum(st, getSeatOf(st));
    if (albumIndex === null) return;
    body.innerHTML = _revealCoreHtml(st, albumIndex, _localPage, { viewer: false });
    _paintRevealCanvas();
    _paintRevealThumbs();
  }

  function _updateRevealControls() {
    var st = _state;
    if (!st || st.phase !== 'REVEAL') return;
    var wait = $('revealWaiting');
    if (wait) {
      wait.innerHTML = _revealWaitingInnerHtml(st);
      return;
    }
    var wrap = $('revealConfirm');
    if (!wrap) return;
    wrap.innerHTML = _revealConfirmInnerHtml(st);
  }

  function _prepareStageDom(st, lock) {
    if (!st) return;
    if (st.phase === 'PROMPT' || st.phase === 'TASK') {
      _activeDraftKey = '';
      if (lock && lock.mode === 'open') {
        if (lock.kind === 'draw') {
          if (_editor) {
            _activeDraftKey = _draftKeyForState(st);
            _restoreDraftForCurrent();
          }
        } else {
          _activeDraftKey = _draftKeyForState(st);
          _restoreDraftForCurrent();
          _updateTextUI();
          if (lock.kind === 'guess') {
            _refDrawing = _prevDrawingOf(st, lock);
            _paintPrevDrawing();
          }
        }
      } else if (lock && lock.kind === 'draw') {
        var drawing = null;
        if (lock.mode === 'pending') drawing = lock.payload ? lock.payload.drawing : null;
        else if (lock.mode === 'out' && lock.page) drawing = lock.page.drawing || null;
        _lockedDrawing = drawing || null;
        _paintLockedCanvas();
      } else if (lock && lock.kind === 'guess') {
        _refDrawing = _prevDrawingOf(st, lock);
        _paintPrevDrawing();
      }
      return;
    }
    if (st.phase === 'REVEAL') {
      _clampLocalPage(st);
      _paintRevealCanvas();
      _paintRevealThumbs();
      return;
    }
  }

  function _clampLocalPage(st) {
    var albumIndex = st ? _effectiveRevealAlbum(st, getSeatOf(st)) : null;
    var album = (albumIndex !== null && st && Array.isArray(st.albums)) ? st.albums[albumIndex] : null;
    var n = album && Array.isArray(album.pages) ? album.pages.length : 0;
    if (!n) { _localPage = 0; return; }
    _localPage = clamp(Number(_localPage) || 0, 0, n - 1);
  }

  function _paintRevealCanvas() {
    var c = $('revealCanvas');
    if (!c) return;
    var st = _state;
    if (!st || st.phase !== 'REVEAL') return;
    var albumIndex = _effectiveRevealAlbum(st, getSeatOf(st));
    if (albumIndex === null) return;
    var album = st.albums[albumIndex];
    if (!album || !album.pages) return;
    var page = album.pages[_localPage];
    var kind = _localPage === 0 ? 'prompt' : (_localPage % 2 === 1 ? 'draw' : 'guess');
    if (kind !== 'draw' || !page || page.missing === true || !page.drawing) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = 0, h = 0;
    try { var r = c.getBoundingClientRect(); w = r.width; h = r.height; } catch (e) {}
    if (!(w > 0) || !(h > 0)) {
      var wrap = c.parentNode;
      if (wrap && wrap.getBoundingClientRect) {
        var rr = wrap.getBoundingClientRect();
        w = rr.width; h = rr.height;
      }
    }
    if (!(w > 0) || !(h > 0)) return;
    if (CV && CV.renderDrawing) CV.renderDrawing(c, page.drawing, { width: w, height: h, dpr: dpr, background: '#fffdf6' });
  }

  function _bindDrawEditorFromDom() {
    var base = $('baseCanvas');
    var draft = $('draftCanvas');
    if (!base || !draft || !CV || !CV.create) return;
    try {
      _editor = CV.create({
        base: base,
        draft: draft,
        canDraw: true,
        tool: _toolOfEditor(),
        onDraftChange: function () {
          if (_restoringDraft) return;
          _updateDrawUI();
          _scheduleDraftSave();
        },
        onHistory: function () {
          _updateDrawUI();
        }
      });
    } catch (e) {
      _editor = null;
      return;
    }
    _applyToolToEditor();
    _updateDrawUI();
  }

  function _setupStageAfterMain(st, lock, sameStage) {
    if (!st) return;
    if (sameStage) {
      _clearArmed = false;
      _clearClearTimer();
      _pickedWord = '';
      _textTouched = false;
      if (st.phase === 'PROMPT') _textTouched = false;
    }
    if (st.phase === 'PROMPT' || st.phase === 'TASK') {
      if (lock && lock.mode === 'open' && lock.kind === 'draw') {
        _lockedDrawing = null;
        _bindDrawEditorFromDom();
      }
      _prepareStageDom(st, lock);
      return;
    }
    _prepareStageDom(st, lock);
  }

  function _rebuildMainForLock(st, oldLock, newLock) {
    _destroyEditor();
    _clearClearTimer();
    _clearArmed = false;
    var main = $('gameMain');
    if (!main) {
      _renderGameShell(st);
      _afterFullRenderStage(st, newLock);
      return;
    }
    main.innerHTML = _mainHtml(st, newLock);
    _setupStageAfterMain(st, newLock, true);
  }

  function _afterFullRenderStage(st, lock) {
    _setupStageAfterMain(st, lock, false);
  }

  function _partialUpdateGame(st) {
    if (!st) return;
    if (st.phase === 'PROMPT') {
      if (_lockInfo && _lockInfo.mode === 'open' && _lockInfo.kind === 'prompt') {
        _updatePromptOffers(st);
      }
      return;
    }
    if (st.phase === 'TASK') {
      // 同阶段内其他人的提交只影响玩家条与 HUD；自己的锁不变时输入内容保持原样
      return;
    }
    if (st.phase === 'REVEAL') {
      _updateRevealControls();
      return;
    }
    if (st.phase === 'RESULT') {
      return;
    }
  }

  function _renderGameShell(st) {
    var app = $('app');
    if (!app) return;
    var lock = (st.phase === 'PROMPT' || st.phase === 'TASK') ? _lockInfoFor(st) : _baseLock();
    _lockInfo = lock;
    _lockMode = lock.mode;
    _lockSig = _lockKeyOf(lock);
    var main = _isResultViewState(st) ? _resultPanelHtml(st) : _mainHtml(st, lock);
    app.innerHTML = _shellHtml(st, main, lock);
  }

  function applyRemote(state, meta) {
    if (_leaving) return;
    if (!state) return;
    try { document.body.classList.add('is-ready'); } catch (e) {}
    if (state.phase === 'waiting' || (meta && meta.waiting)) {
      var vw = null;
      try { vw = window.CQN && CQN.getRoomView && CQN.getRoomView(); } catch (e) {}
      if (vw && vw.status === 'waiting') {
        renderWaiting(vw);
      } else if (!vw) {
        _state = null;
        renderLanding();
      }
      return;
    }
    _state = state;
    _pendingAutoJoin = '';
    _autoJoinChecked = true;
    _mySeat = getSeatOf(state);
    if (!_roomCode) {
      try { var v = window.CQN && CQN.getRoomView && CQN.getRoomView(); if (v) { _roomCode = v.code || ''; if (v.seat !== undefined && v.seat !== null) _mySeat = Number(v.seat); } } catch (e) {}
    }
    if (!_roomCode && state.room) _roomCode = String(state.room);
    if (_mySeat === null || _mySeat === undefined) _mySeat = getSeatOf(state);
    _view = null;
    if (_roomCode) _setRoomQuery(_roomCode);

    var inGame = state.phase === 'PROMPT' || state.phase === 'TASK' || state.phase === 'REVEAL';
    var isResult = _isResultViewState(state);
    if (!inGame && !isResult) {
      _state = null;
      renderLanding();
      return;
    }
    var newKey = _stageKeyOf(state);
    var entering = _screen !== 'game' && _screen !== 'result';
    var stageChanged = entering || newKey !== _stageKey;
    var oldLock = _lockInfo;
    var newLock = (state.phase === 'PROMPT' || state.phase === 'TASK') ? _lockInfoFor(state) : _baseLock();

    if (stageChanged) {
      _cancelDraftTimer();
      _closeSheet();
      _closeModal();
      _closeViewerLayer();
      _closeZoomLayer();
      _destroyEditor();
      _clearClearTimer();
      _clearEndArmTimer();
      _menuOpen = false;
      _endArmed = false;
      _seenBusy = false;
      _nextRoundBusy = false;
      _endGameBusy = false;
      _submitting = false;
      _localPage = 0;
      _viewer = null;
      _viewerPage = 0;
      _viewerBook = null;
      _pickedWord = '';
      _textTouched = false;
      _clearArmed = false;
      _autoSubmitTriedKey = '';
      _clockRemain = null;
      _clockTick = null;
      _stageKey = newKey;
      _screen = isResult ? 'result' : 'game';
      _lockInfo = newLock;
      _lockMode = newLock.mode;
      _lockSig = _lockKeyOf(newLock);
      _activeDraftKey = '';
      _renderGameShell(state);
      _afterFullRenderStage(state, newLock);
      _updateHudAndPlayers();
      _activeDraftKey = (newLock && newLock.mode === 'open') ? _draftKeyForState(state) : '';
      _draftPruneCurrentRoom(_activeDraftKey);
      return;
    }

    // 同阶段（含 RESULT 刷新）
    if (isResult) {
      _screen = 'result';
      _lockInfo = newLock;
      _lockMode = newLock.mode;
      var appR = $('app');
      if (appR) {
        var oldPanel = document.querySelector('.result-panel');
        if (oldPanel) oldPanel.outerHTML = _resultPanelHtml(state);
        else _renderGameShell(state);
      }
      _updateHudAndPlayers();
      if (_viewerOpen()) _renderViewer();
      return;
    }

    var oldKey = _lockKeyOf(oldLock);
    var newKeyL = _lockKeyOf(newLock);
    _lockInfo = newLock;
    _lockMode = newLock.mode;
    _lockSig = newKeyL;
    _screen = 'game';
    if (oldKey !== newKeyL) {
      _rebuildMainForLock(state, oldLock, newLock);
    } else {
      _partialUpdateGame(state);
    }
    _updateHudAndPlayers();
  }

  /* ============================================================
     事件：全局 click / input / keydown 等（后续部分补充具体分支）
     ============================================================ */

    /* ============================================================
     揭晓 / 独立翻看 / 全场结果：页面与计分展示
     ============================================================ */

  function _pageKindAt(i) {
    var k = Number(i) || 0;
    if (k <= 0) return 'prompt';
    return k % 2 === 1 ? 'draw' : 'guess';
  }

  function _albumOf(st, albumIndex) {
    if (!st || !Array.isArray(st.albums)) return null;
    return st.albums[Number(albumIndex)] || null;
  }

  function _albumPages(st, albumIndex) {
    var album = _albumOf(st, albumIndex);
    return album && Array.isArray(album.pages) ? album.pages : [];
  }

  function _pageOf(st, albumIndex, pageIndex) {
    var pages = _albumPages(st, albumIndex);
    var p = Number(pageIndex);
    return (p >= 0 && p < pages.length) ? (pages[p] || null) : null;
  }

  function _pageN(st, albumIndex) {
    if (!st) return 0;
    var orderN = Array.isArray(st.order) ? st.order.length : 0;
    var pagesN = _albumPages(st, albumIndex).length;
    if (orderN > 0) return orderN;
    return pagesN;
  }

  function _seatName(st, seat) {
    if (seat === null || seat === undefined) return '已离席';
    var name = '';
    try { name = G.nameOf(st, seat); } catch (e) { name = ''; }
    if (!name) {
      var arr = st && Array.isArray(st.order) ? st.order : [];
      var idx = arr.indexOf(seat);
      name = idx >= 0 ? ('玩家' + (Number(seat) + 1)) : '朋友';
    }
    return String(name);
  }

  function _ownerSeatOf(st, albumIndex) {
    var j = Number(albumIndex) || 0;
    var order = st && Array.isArray(st.order) ? st.order : [];
    if (order[j] !== undefined && order[j] !== null) return Number(order[j]);
    try {
      var a = G.authorOf(st, j, 0);
      if (a !== null && a !== undefined) return Number(a);
    } catch (e) {}
    return 0;
  }

  function _authorSeatOf(st, albumIndex, pageIndex) {
    try {
      var a = G.authorOf(st, Number(albumIndex) || 0, Number(pageIndex) || 0);
      if (a !== null && a !== undefined) return Number(a);
    } catch (e) {}
    var j = Number(albumIndex) || 0;
    var k = Number(pageIndex) || 0;
    var order = st && Array.isArray(st.order) ? st.order : [];
    if (!order.length) return 0;
    var idx = ((j + k) % order.length + order.length) % order.length;
    return Number(order[idx]);
  }

  function _hasDrawing(page) {
    return !!(page && page.missing !== true && page.drawing &&
      Array.isArray(page.drawing.strokes) && page.drawing.strokes.length > 0);
  }

  function _namesOf(st, seats) {
    var out = [];
    for (var i = 0; i < (seats || []).length; i++) out.push(_seatName(st, seats[i]));
    return out.join('、');
  }

  function _pageMarkInfo(st, albumIndex, pageIndex, detail) {
    var kind = _pageKindAt(pageIndex);
    var page = _pageOf(st, albumIndex, pageIndex);
    var missing = !page || page.missing === true;
    var mark = { type: 'zero', text: '未命中', plus: false, mvp: false };
    if (!detail) return mark;

    if (kind === 'prompt') {
      mark.plus = !!(detail.owner && detail.owner.credited);
      mark.text = mark.plus ? '保真收尾 +1' : (missing ? '未出题' : '未命中');
    } else if (kind === 'guess') {
      var rec = null;
      var guesses = Array.isArray(detail.guesses) ? detail.guesses : [];
      for (var i = 0; i < guesses.length; i++) {
        if (Number(guesses[i].page) === Number(pageIndex)) { rec = guesses[i]; break; }
      }
      if (!rec) {
        mark.plus = false;
        mark.text = '未命中';
      } else if (rec.point) {
        mark.plus = true;
        mark.text = '猜得准 +1';
      } else if (rec.missing || missing) {
        mark.plus = false;
        mark.text = '没来得及猜';
      } else {
        mark.plus = false;
        mark.text = '未命中';
      }
    } else {
      var dr = null;
      var draws = Array.isArray(detail.draws) ? detail.draws : [];
      for (var d = 0; d < draws.length; d++) {
        if (Number(draws[d].page) === Number(pageIndex)) { dr = draws[d]; break; }
      }
      if (!dr) {
        mark.plus = false;
        mark.text = '不计分';
      } else if (dr.credited) {
        mark.plus = true;
        mark.text = '画得传神 +1';
        var mvp = Array.isArray(detail.mvp) ? detail.mvp : [];
        mark.mvp = mvp.indexOf(Number(dr.seat)) >= 0;
      } else if (dr.missing || missing || !_hasDrawing(page)) {
        mark.plus = false;
        mark.text = '没来得及画';
      } else {
        mark.plus = false;
        mark.text = '没传到位';
      }
    }
    mark.type = mark.plus ? 'plus' : 'zero';
    return mark;
  }

  function _pageMarkBadgesHtml(mark) {
    var h = '';
    if (!mark) return h;
    if (mark.mvp) h += '<span class="mvp-badge">MVP</span>';
    return h;
  }

  function _originalDisplay(st, albumIndex) {
    var p = _pageOf(st, albumIndex, 0);
    if (!p || p.missing === true) return G.missingPlaceholder('prompt');
    var txt = p.text == null ? '' : String(p.text);
    return txt || G.missingPlaceholder('prompt');
  }

  function _lastGuessDisplay(st, albumIndex, detail) {
    var last = detail && detail.lastGuess ? detail.lastGuess : null;
    var pageIdx = last ? Number(last.page) : (function () {
      try { return Number(G.lastGuessPageIndex(st)); } catch (e) { return 2; }
    })();
    var p = _pageOf(st, albumIndex, pageIdx);
    if (!p || p.missing === true || (last && last.missing)) return G.missingPlaceholder('guess');
    var txt = p.text == null ? (last && last.text) : p.text;
    txt = txt == null ? '' : String(txt);
    return txt || G.missingPlaceholder('guess');
  }

  function _pageRowText(kind, page) {
    if (!page || page.missing === true) return G.missingPlaceholder(kind);
    if (kind === 'draw') return _hasDrawing(page) ? '（画作）' : G.missingPlaceholder('draw');
    return page.text == null ? '' : String(page.text);
  }

  function _mvpSentence(st, seats) {
    var arr = Array.isArray(seats) ? seats : [];
    if (!arr.length) return '这本没人拿 MVP';
    return 'MVP 是 ' + _namesOf(st, arr) + '（画得传神）';
  }

  /* ============================================================
     缩略图
     ============================================================ */

  function _paintThumbCanvas(c) {
    if (!c) return;
    var st = _state;
    if (!st) return;
    var albumIndex = Number(c.getAttribute('data-album'));
    var pageIndex = Number(c.getAttribute('data-page'));
    var page = _pageOf(st, albumIndex, pageIndex);
    if (!page || page.missing === true || !_hasDrawing(page)) return;
    if (!CV || !CV.renderDrawing) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    try {
      CV.renderDrawing(c, page.drawing, { width: 68, height: 51, dpr: dpr, background: '#fffdf6' });
    } catch (e) {}
  }

  function _paintCanvasThumbs(root) {
    if (!root || !root.querySelectorAll) return;
    var list = root.querySelectorAll('canvas.thumb-canvas');
    for (var i = 0; i < list.length; i++) _paintThumbCanvas(list[i]);
  }

  function _paintRevealThumbs() {
    var root = document.querySelector('.reveal-panel') || document;
    _paintCanvasThumbs(root);
  }

  function _paintViewerThumbs() {
    var root = $('viewerLayer');
    if (root) _paintCanvasThumbs(root);
  }

  function _thumbBtnHtml(st, albumIndex, pageIndex, opts) {
    opts = opts || {};
    var kind = _pageKindAt(pageIndex);
    var page = _pageOf(st, albumIndex, pageIndex);
    var missing = !page || page.missing === true;
    var isDraw = kind === 'draw';
    var hasDraw = isDraw && !missing && _hasDrawing(page);
    var authorSeat = _authorSeatOf(st, albumIndex, pageIndex);
    var authorName = _seatName(st, authorSeat);
    var cls = 'thumb';
    if (opts.active) cls += ' is-active';
    if (isDraw) {
      if (!hasDraw) cls += ' is-missing';
    } else if (missing) {
      cls += ' is-missing';
    } else {
      cls += ' is-text';
    }
    var act = opts.act || 'reveal-page';
    var attrs = ' data-act="' + esc(act) + '" data-album="' + Number(albumIndex) + '" data-page="' + Number(pageIndex) + '"';
    if (opts.active) attrs += ' aria-current="page"';
    var label = '第 ' + (Number(pageIndex) + 1) + ' 页 · ' + TYPE_LABEL[kind] + ' · ' + authorName;
    attrs += ' aria-label="' + esc(label) + '" title="' + esc(label) + '"';
    var inner = '<span>' + (Number(pageIndex) + 1) + '</span>';
    if (hasDraw) {
      inner += '<canvas class="thumb-canvas" data-album="' + Number(albumIndex) + '" data-page="' + Number(pageIndex) + '"></canvas>';
    } else {
      var cap = missing || (isDraw && !hasDraw) ? G.missingPlaceholder(kind) : (page.text == null ? '' : String(page.text));
      inner += '<div class="thumb-caption">' + esc(cap) + '</div>';
    }
    var html = '<button type="button" class="' + cls + '"' + attrs + '>' + inner + '</button>';
    if (opts.withAuthor) {
      html = '<div class="stamp-thumb-item">' + html +
        '<span class="stamp-thumb-author">' + esc(authorName) + '</span>' +
        '</div>';
    }
    return html;
  }

  function _thumbStripHtml(st, albumIndex, currentPage, opts) {
    opts = opts || {};
    var N = _pageN(st, albumIndex);
    var cls = 'thumb-strip' + (opts.compact ? ' is-compact' : '');
    var html = '<div class="' + cls + '">';
    for (var i = 0; i < N; i++) {
      html += _thumbBtnHtml(st, albumIndex, i, {
        act: opts.act || 'reveal-page',
        active: currentPage === i,
        withAuthor: !!opts.withAuthor
      });
    }
    html += '</div>';
    return html;
  }

  /* ============================================================
     揭晓（REVEAL）
     ============================================================ */

  function _revealCoreHtml(st, albumIndex, pageIndex, opts) {
    opts = opts || {};
    var j = Number(albumIndex) || 0;
    var N = _pageN(st, j);
    var pagesN = _albumPages(st, j).length;
    var p = clamp(Number(pageIndex) || 0, 0, Math.max(0, (pagesN || N) - 1));
    var kind = _pageKindAt(p);
    var page = _pageOf(st, j, p);
    var ownerSeat = _ownerSeatOf(st, j);
    var ownerName = _seatName(st, ownerSeat);
    var authorSeat = _authorSeatOf(st, j, p);
    var authorName = _seatName(st, authorSeat);
    var missing = !page || page.missing === true;
    var hasDraw = kind === 'draw' && !missing && _hasDrawing(page);
    var isMissing = missing || (kind === 'draw' && !hasDraw);

    var detail = opts.detail;
    if (detail === undefined && opts.viewer) {
      try { detail = G.scoreAlbum(st, j); } catch (e) { detail = null; }
    }

    var metaExtra = '';
    if (opts.viewer && detail) {
      var mark = _pageMarkInfo(st, j, p, detail);
      metaExtra = '<span class="point-mark ' + (mark.plus ? 'plus' : 'zero') + '">' + esc(mark.text) + '</span>' +
        _pageMarkBadgesHtml(mark);
    }

    var titleHtml = opts.hideTitle ? '' : '<h2 class="reveal-title">' + esc(ownerName) + ' 的传话本</h2>';
    var headHtml = '' +
      '<div class="reveal-head">' +
        titleHtml +
        '<div class="reveal-meta">' +
          '<span class="dot" style="--seat:' + colorOf(authorSeat) + '"></span>' +
          '<span>第 ' + (p + 1) + ' / ' + N + ' 页</span>' +
          '<span class="page-type-tag is-' + kind + '">' + esc(TYPE_LABEL[kind] || G.pageKindLabel(kind)) + '</span>' +
          '<span>作者：' + esc(authorName) + '</span>' +
          metaExtra +
        '</div>' +
      '</div>';

    var cardHtml = '';
    if (isMissing) {
      var ph = G.missingPlaceholder(kind);
      var small = kind === 'prompt' ? '（没来得及出题）' : (kind === 'draw' ? '这一页是空的' : '这一页没有留下文字');
      cardHtml = '<div class="reveal-card is-missing">' +
        '<div class="missing-page"><b>' + esc(ph) + '</b><small>' + esc(small) + '</small></div>' +
        '</div>';
    } else if (kind === 'draw') {
      var zoomAct = opts.viewer ? 'zoom-viewer-drawing' : 'zoom-reveal-drawing';
      var cid = opts.canvasId || (opts.viewer ? 'viewerCanvas' : 'revealCanvas');
      cardHtml = '<div class="reveal-card is-drawing">' +
        '<div class="reveal-drawing-wrap" data-act="' + zoomAct + '" data-album="' + j + '" data-page="' + p + '" role="button" tabindex="0" aria-label="放大查看画作">' +
          '<canvas id="' + cid + '"></canvas>' +
        '</div>' +
      '</div>';
    } else {
      cardHtml = '<div class="reveal-card is-text">' +
        '<div class="reveal-text' + (charLen(page.text || '') > 22 ? ' is-long' : '') + '">' + esc(page.text == null ? '' : page.text) + '</div>' +
      '</div>';
    }

    var prevAct = opts.viewer ? 'viewer-prev' : 'reveal-prev';
    var nextAct = opts.viewer ? 'viewer-next' : 'reveal-next';
    var navHtml = '' +
      '<div class="page-nav">' +
        '<button type="button" class="btn" id="' + (opts.viewer ? 'viewerPrevBtn' : 'revealPrevBtn') + '" data-act="' + prevAct + '"' + (p <= 0 ? ' disabled' : '') + ' aria-label="上一页">' + svg('ico-arrow-left') + '<span>上一页</span></button>' +
        '<span class="page-count">第 ' + (p + 1) + ' / ' + N + ' 页</span>' +
        '<button type="button" class="btn" id="' + (opts.viewer ? 'viewerNextBtn' : 'revealNextBtn') + '" data-act="' + nextAct + '"' + (p >= N - 1 ? ' disabled' : '') + ' aria-label="下一页"><span>下一页</span>' + svg('ico-arrow') + '</button>' +
      '</div>';

    var thumbsHtml = _thumbStripHtml(st, j, p, {
      act: opts.viewer ? 'viewer-page' : 'reveal-page',
      compact: false
    });

    return headHtml + '<div class="reveal-stage">' + cardHtml + '</div>' + navHtml + thumbsHtml;
  }

  function _revealConfirmInnerHtml(st) {
    var mySeat = getSeatOf(st);
    var pending = !!_pendingSeenOf(st, mySeat);
    var disabled = (_seenBusy || pending) ? ' disabled' : '';
    return '' +
      '<button type="button" class="btn btn-primary btn-lg btn-block seen-btn" id="seenBtn" data-act="seen"' + disabled + '>' + svg('ico-check') + '<span>看完了</span></button>' +
      '<button type="button" class="btn btn-ghost btn-block direct-result-btn" id="directResultBtn" data-act="direct-result"' + disabled + '>' + svg('ico-crown') + '<span>直接查看结算</span></button>';
  }

  function _revealWaitingInnerHtml(st) {
    var actives = [];
    try { actives = G.activeSeats(st); } catch (e) { actives = []; }
    if (!Array.isArray(actives)) actives = [];
    var mySeat = getSeatOf(st);
    var pending = !!_pendingSeenOf(st, mySeat);
    var disabled = (_seenBusy || pending) ? ' disabled' : '';
    var doneCount = 0;
    var remaining = [];
    for (var i = 0; i < actives.length; i++) {
      if (_effectiveRevealProgress(st, actives[i]).done) doneCount += 1;
      else remaining.push(actives[i]);
    }
    var html = '';
    html += '<div class="seen-note is-done">你已经看完所有传话本啦</div>';
    html += '<div class="reveal-waiting-sub">等其他人看完后自动进入全场结算（' + doneCount + ' / ' + actives.length + ' 人）</div>';
    if (remaining.length) {
      html += '<div class="unseen-list">还在看：<b>' + esc(_namesOf(st, remaining)) + '</b></div>';
    }
    html += '<div class="host-actions">' +
      '<button type="button" class="btn btn-primary btn-lg btn-block direct-result-btn" id="directResultBtn" data-act="direct-result"' + disabled + '>' + svg('ico-crown') + '<span>直接查看结算</span></button>' +
      '</div>';
    return html;
  }

  function _revealPanelHtml(st) {
    if (_isRevealWaiting(st)) {
      return '' +
        '<section class="reveal-panel is-waiting" id="revealPanel">' +
          '<div class="reveal-waiting" id="revealWaiting">' +
            _revealWaitingInnerHtml(st) +
          '</div>' +
        '</section>';
    }
    var mySeat = getSeatOf(st);
    var albumIndex = _effectiveRevealAlbum(st, mySeat);
    if (albumIndex === null) {
      return '' +
        '<section class="reveal-panel is-waiting" id="revealPanel">' +
          '<div class="reveal-waiting" id="revealWaiting">' +
            _revealWaitingInnerHtml(st) +
          '</div>' +
        '</section>';
    }
    var N = _pageN(st, albumIndex);
    var pagesN = _albumPages(st, albumIndex).length;
    var maxPage = Math.max(0, (pagesN || N) - 1);
    var page = clamp(Number(_localPage) || 0, 0, maxPage);
    return '' +
      '<section class="reveal-panel" id="revealPanel">' +
        '<div class="reveal-body" id="revealBody">' +
          _revealCoreHtml(st, albumIndex, page, { viewer: false }) +
        '</div>' +
        '<div class="reveal-confirm" id="revealConfirm">' +
          _revealConfirmInnerHtml(st) +
        '</div>' +
      '</section>';
  }

  /* ============================================================
     全场结果（RESULT）
     ============================================================ */

  function _resultPanelHtml(st) {
    var info = null;
    try { info = st.result || G.resultInfo(st); } catch (e) { info = null; }
    if (!info) {
      info = {
        successAlbums: 0, totalAlbums: _pageN(st, 0), scores: {}, ranking: [],
        mvpWinners: [], headline: '一本都没传到', subline: '跑偏的才最好笑'
      };
    }
    var sum = null;
    try { sum = G.sumAlbumScores(st); } catch (e) { sum = null; }
    var order = Array.isArray(st.order) ? st.order : [];
    var N = Number(info.totalAlbums) || order.length;
    var mySeat = getSeatOf(st);

    var headHtml = '' +
      '<div class="result-hero">' +
        '<span class="result-kicker">' + svg('ico-spark') + '本局传话结果</span>' +
        '<h1 class="result-headline">' + esc(info.headline || '') + '</h1>' +
        '<p class="result-subline">' + esc(info.subline || '') + '</p>' +
      '</div>';

    var mvpWinners = Array.isArray(info.mvpWinners) ? info.mvpWinners : [];
    var scoresMap = info.scores || (sum && sum.scores) || {};
    var mvpCard;
    if (mvpWinners.length) {
      var mvpScore = Number(scoresMap[String(mvpWinners[0])]);
      if (!isFinite(mvpScore)) mvpScore = 0;
      mvpCard = '<div class="award-card is-mvp">' +
        '<span class="award-label">全场 MVP：</span>' +
        '<b class="award-name">' + esc(_namesOf(st, mvpWinners)) + '</b>' +
        '<span class="award-sub">（' + mvpScore + ' 分）</span>' +
      '</div>';
    } else {
      mvpCard = '<div class="award-card is-mvp is-empty">' +
        '<span class="award-label">全场 MVP</span>' +
        '<b class="award-name">这局没人得分</b>' +
      '</div>';
    }
    var noneHtml = !mvpWinners.length ? '<div class="hint-strip">这局谁都没拿奖</div>' : '';
    var awardsHtml = '<div class="award-row">' + mvpCard + '</div>' + noneHtml;

    var ranking = Array.isArray(info.ranking) ? info.ranking : [];
    var topScore = ranking.length ? Number(ranking[0].score) || 0 : 0;
    var rankRows = '';
    for (var r = 0; r < ranking.length; r++) {
      var item = ranking[r] || {};
      var seat = item.seat;
      var sc = Number(item.score) || 0;
      var rn = r + 1;
      var isFirst = r === 0 && topScore > 0;
      var isMe = Number(seat) === Number(mySeat);
      var cls = 'rank-row' + (isFirst ? ' is-first' : '') + (isMe ? ' is-me' : '');
      var sk = String(seat);
      var gv = sum ? Number(sum.guess[sk] || 0) : 0;
      var dv = sum ? Number(sum.draw[sk] || 0) : 0;
      var ov = sum ? Number(sum.owner[sk] || 0) : 0;
      rankRows += '' +
        '<li class="' + cls + '">' +
          '<span class="rank-no' + (isFirst ? ' is-first' : '') + '">' + rn + '</span>' +
          '<span class="rank-name"><span class="dot" style="--seat:' + colorOf(seat) + '"></span>' + esc(_seatName(st, seat)) + '</span>' +
          '<span class="rank-score">' + sc + '<small>分</small></span>' +
          '<details class="score-detail">' +
            '<summary>查看分项得分</summary>' +
            '<div class="detail-row"><span>猜得准</span><b>' + gv + '</b></div>' +
            '<div class="detail-row"><span>画得传神</span><b>' + dv + '</b></div>' +
            '<div class="detail-row"><span>保真收尾</span><b>' + ov + '</b></div>' +
          '</details>' +
        '</li>';
    }
    var rankHtml = '<h3 class="section-title">' + svg('ico-crown') + '积分榜</h3>' +
      '<ol class="ranking-list">' + rankRows + '</ol>';

    var booksHtml = '';
    for (var j = 0; j < N; j++) {
      var detail = null;
      try { detail = G.scoreAlbum(st, j); } catch (e) { detail = null; }
      if (!detail) continue;
      var ownerSeat = _ownerSeatOf(st, j);
      var ownerName = _seatName(st, ownerSeat);
      var outcome = detail.outcome;
      var summary = '首：' + _originalDisplay(st, j) + ' · 末：' + _lastGuessDisplay(st, j, detail);
      var mvpShort = (detail.mvp && detail.mvp.length) ? ('MVP ' + _namesOf(st, detail.mvp)) : '无 MVP';
      booksHtml += '' +
        '<button type="button" class="book-item" data-act="view-book" data-album="' + j + '" aria-label="打开' + esc(ownerName) + '的传话本">' +
          '<span class="book-cover" style="--seat:' + colorOf(ownerSeat) + '"><span>' + esc(ownerName) + '</span></span>' +
          '<span class="book-summary">' +
            '<b>' + esc(ownerName) + '的传话本</b>' +
            '<span>' + esc(summary) + '</span>' +
          '</span>' +
          '<span class="book-mvp">' + esc(mvpShort) + '</span>' +
          '<span class="outcome-chip is-' + outcome + '">' + esc(G.outcomeLabel(outcome)) + '</span>' +
        '</button>';
    }
    var shelfHtml = '<h3 class="section-title">' + svg('ico-book') + '本子书架</h3>' +
      '<div class="bookshelf">' + booksHtml + '</div>';

    var actionHtml;
    if (st.phase !== 'RESULT') {
      var activeNow = [];
      try { activeNow = G.activeSeats(st); } catch (e) { activeNow = []; }
      var leftViewing = 0;
      for (var ai = 0; ai < activeNow.length; ai++) {
        if (!_effectiveRevealProgress(st, activeNow[ai]).done) leftViewing += 1;
      }
      var earlyNote = leftViewing > 0
        ? ('还有 ' + leftViewing + ' 位玩家在看本子，全部看完后进入最终结算')
        : '所有人都看完了，马上进入最终结算';
      actionHtml = '<div class="host-actions"><div class="member-note">' + esc(earlyNote) + '</div></div>';
    } else if (isHostNow()) {
      actionHtml = '<div class="host-actions">' +
        '<button type="button" class="next-round-btn btn btn-primary btn-lg btn-block" id="nextRoundBtn" data-act="next-round"' + (_nextRoundBusy ? ' disabled' : '') + '>再来一局</button>' +
      '</div>';
    } else {
      actionHtml = '<div class="member-wait">等房主开下一局，点开本子可以存图</div>';
    }

    return '' +
      '<section class="result-panel" id="resultPanel">' +
        headHtml +
        awardsHtml +
        rankHtml +
        shelfHtml +
        actionHtml +
        '<div class="hint-strip">看完就回房间，喜欢的本子先点开存图</div>' +
      '</section>';
  }

  /* ============================================================
     本子查看器（覆盖层）
     ============================================================ */

  function _renderViewer() {
    var st = _state;
    if (!st || !_viewer) { _closeViewerLayer(); return; }
    var j = Number(_viewer.album) || 0;
    var album = _albumOf(st, j);
    if (!album) { _closeViewerLayer(); return; }
    var N = _pageN(st, j);
    var pagesN = _albumPages(st, j).length;
    var maxPage = Math.max(0, (pagesN || N) - 1);
    _viewerPage = clamp(Number(_viewerPage) || 0, 0, maxPage);

    var detail = null;
    try { detail = G.scoreAlbum(st, j); } catch (e) { detail = null; }
    var ownerSeat = _ownerSeatOf(st, j);
    var ownerName = _seatName(st, ownerSeat);
    var outcome = detail ? detail.outcome : 'offtrack';
    var outcomeTxt = G.outcomeLabel(outcome);

    var pagesHtml = _revealCoreHtml(st, j, _viewerPage, {
      viewer: true,
      hideTitle: true,
      canvasId: 'viewerCanvas',
      detail: detail
    });

    var footHtml = '';
    if (detail) {
      footHtml = '' +
        '<div class="viewer-foot">' +
          '<b>' + esc(outcomeTxt) + '</b> · ' + esc(G.outcomeSubtitle(outcome)) + '<br>' +
          '原题：' + esc(_originalDisplay(st, j)) + ' · 最后一猜：' + esc(_lastGuessDisplay(st, j, detail)) + '<br>' +
          esc(_mvpSentence(st, detail.mvp)) +
        '</div>';
    }

    var html = '' +
      '<div class="viewer-panel" role="dialog" aria-modal="true" aria-label="' + esc(ownerName) + '的传话本查看器">' +
        '<div class="viewer-toolbar">' +
          '<b class="viewer-title" id="viewerTitle">' + esc(ownerName) + '的传话本<small>' + esc(outcomeTxt) + ' · ' + N + ' 页</small></b>' +
          '<span class="viewer-count">第 ' + (_viewerPage + 1) + ' / ' + N + ' 页</span>' +
          '<span class="spacer"></span>' +
          '<button type="button" class="btn btn-soft" data-act="download-book" data-album="' + j + '"' + (_downloadingBook ? ' disabled' : '') + '>' + svg('ico-download') + '<span>存长图</span></button>' +
          '<button type="button" class="icon-btn" data-act="viewer-close" aria-label="关闭本子">' + svg('ico-close') + '</button>' +
        '</div>' +
        '<div class="reveal-panel" id="viewerPages">' + pagesHtml + '</div>' +
        footHtml +
      '</div>';

    var layer = $('viewerLayer');
    if (layer) {
      layer.innerHTML = html;
    } else {
      document.body.insertAdjacentHTML('beforeend', '<div id="viewerLayer" class="viewer-layer">' + html + '</div>');
    }
    _paintViewerCanvas();
    _paintViewerThumbs();
  }

  function _openViewer(albumIndex) {
    var st = _state;
    if (!st || !Array.isArray(st.albums)) return;
    var j = Number(albumIndex);
    if (!isFinite(j) || !st.albums[j]) return;
    _viewer = { album: j };
    _viewerBook = j;
    _viewerPage = 0;
    _renderViewer();
  }

  function _paintViewerCanvas() {
    var c = $('viewerCanvas');
    if (!c || !_state || !_viewer) return;
    var j = Number(_viewer.album) || 0;
    var page = _pageOf(_state, j, _viewerPage);
    var kind = _pageKindAt(_viewerPage);
    if (!page || page.missing === true || kind !== 'draw' || !_hasDrawing(page)) return;
    if (!CV || !CV.renderDrawing) return;
    var w = 0, h = 0;
    try { var r = c.getBoundingClientRect(); w = r.width; h = r.height; } catch (e) {}
    if (!(w > 0) || !(h > 0)) {
      var wrap = c.parentNode;
      if (wrap && wrap.getBoundingClientRect) {
        var rr = wrap.getBoundingClientRect();
        w = rr.width; h = rr.height;
      }
    }
    if (!(w > 0) || !(h > 0)) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    try {
      CV.renderDrawing(c, page.drawing, { width: w, height: h, dpr: dpr, background: '#fffdf6' });
    } catch (e) {}
  }

  function _moveViewerPageTo(page) {
    if (!_state || !_viewer) return;
    var j = Number(_viewer.album) || 0;
    var N = _pageN(_state, j);
    var pagesN = _albumPages(_state, j).length;
    var maxPage = Math.max(0, (pagesN || N) - 1);
    var next = clamp(Number(page) || 0, 0, maxPage);
    if (next === _viewerPage) return;
    _viewerPage = next;
    _renderViewer();
  }

  /* ============================================================
     长图导出（720px 宽竖图）
     ============================================================ */

  var PNG_FONT = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", "Hiragino Sans GB", system-ui, sans-serif';
  var PNG_MONO = 'Consolas, "Courier New", monospace';

  function _rr(ctx, x, y, w, h, r) {
    var rr = Math.max(0, Math.min(Number(r) || 0, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function _wrapLines(ctx, text, maxW) {
    var out = [];
    var paras = String(text == null ? '' : text).split(/\r?\n/);
    for (var p = 0; p < paras.length; p++) {
      var chars = Array.from(paras[p]);
      if (!chars.length) { out.push(''); continue; }
      var cur = '';
      for (var i = 0; i < chars.length; i++) {
        var t = cur + chars[i];
        if (cur && ctx.measureText(t).width > maxW) {
          out.push(cur);
          cur = chars[i];
        } else {
          cur = t;
        }
      }
      if (cur) out.push(cur);
    }
    if (!out.length) out.push('');
    return out;
  }

  function _outcomeAccent(outcome) {
    if (outcome === 'success') return '#1f8a70';
    if (outcome === 'half') return '#b06a0c';
    return '#e0524c';
  }

  function _outcomeSoft(outcome) {
    if (outcome === 'success') return 'rgba(31,138,112,.14)';
    if (outcome === 'half') return 'rgba(217,139,31,.16)';
    return 'rgba(224,82,76,.12)';
  }

  function _buildBookPngLayout(st, albumIndex, detail) {
    var W = 720, PAD = 36, CARD_W = W - PAD * 2, INNER_W = CARD_W - 48;
    var mc = document.createElement('canvas');
    mc.width = 8; mc.height = 8;
    var mctx = mc.getContext('2d');
    if (!mctx) mctx = { font: '', measureText: function () { return { width: 0 }; } };
    var N = _pageN(st, albumIndex);
    var y = 176;
    var cards = [];
    var FONT_TEXT = '800 28px ' + PNG_FONT;
    for (var i = 0; i < N; i++) {
      var kind = _pageKindAt(i);
      var page = _pageOf(st, albumIndex, i);
      var missing = !page || page.missing === true || (kind === 'draw' && !_hasDrawing(page));
      var authorSeat = _authorSeatOf(st, albumIndex, i);
      var authorName = _seatName(st, authorSeat);
      var mark = _pageMarkInfo(st, albumIndex, i, detail);
      var lines = [];
      var bodyH;
      if (kind === 'draw') {
        bodyH = missing ? 180 : 450;
      } else if (missing) {
        bodyH = 150;
      } else {
        mctx.font = FONT_TEXT;
        lines = _wrapLines(mctx, page.text == null ? '' : page.text, INNER_W - 32);
        bodyH = Math.max(64, lines.length * 44 + 28);
      }
      var cardH = 88 + bodyH;
      cards.push({
        index: i, kind: kind, page: page, missing: missing, authorSeat: authorSeat,
        authorName: authorName, mark: mark, lines: lines, bodyH: bodyH,
        x: PAD, y: y, w: CARD_W, h: cardH
      });
      y += cardH + 18;
    }

    mctx.font = '700 16px ' + PNG_FONT;
    var origLines = _wrapLines(mctx, '原题：' + _originalDisplay(st, albumIndex), 420);
    var lastLines = _wrapLines(mctx, '最后一猜：' + _lastGuessDisplay(st, albumIndex, detail), 420);
    var outcomeY = y;
    var outcomeH = Math.max(152, 96 + origLines.length * 23 + lastLines.length * 23 + 16);
    y += outcomeH + 18;

    var headingY = y;
    y += 36;
    var boardY = y;
    var order = Array.isArray(st.order) ? st.order.slice() : [];
    var scoreOf = function (seat) {
      var v = detail.scores && detail.scores[String(seat)];
      v = Number(v);
      return isFinite(v) ? v : 0;
    };
    var boardSeats = order.slice().sort(function (a, b) {
      var d = scoreOf(b) - scoreOf(a);
      return d !== 0 ? d : Number(a) - Number(b);
    });
    var boardH = 18 + boardSeats.length * 40 + 6;
    y += boardH + 16;

    mctx.font = '800 16px ' + PNG_FONT;
    var mvpText = _mvpSentence(st, detail.mvp);
    var mvpLines = _wrapLines(mctx, mvpText, CARD_W - 100);
    var mvpEmpty = !detail.mvp || !detail.mvp.length;
    var mvpH = Math.max(46, mvpLines.length * 22 + 20);
    var mvpY = y;
    y += mvpH + 20;
    var footerY = y;
    y += 52;

    return {
      W: W, H: Math.ceil(y), pad: PAD, cardW: CARD_W, innerW: INNER_W,
      cards: cards, outcomeY: outcomeY, outcomeH: outcomeH,
      origLines: origLines, lastLines: lastLines,
      headingY: headingY, boardY: boardY, boardH: boardH,
      boardSeats: boardSeats, scoreOf: scoreOf,
      mvpY: mvpY, mvpH: mvpH, mvpLines: mvpLines, mvpEmpty: mvpEmpty,
      footerY: footerY
    };
  }

  function _paintBookPng(ctx, layout, st, albumIndex, detail, ownerName) {
    var W = layout.W, H = layout.H;
    var outcome = detail.outcome;
    var accent = _outcomeAccent(outcome);

    ctx.fillStyle = '#232f44';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(251,244,228,.05)';
    ctx.lineWidth = 1;
    for (var ly = 46; ly < H; ly += 46) {
      ctx.beginPath();
      ctx.moveTo(0, ly + 0.5);
      ctx.lineTo(W, ly + 0.5);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffc840';
    ctx.fillRect(0, 0, W, 8);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffc840';
    ctx.font = '900 44px ' + PNG_FONT;
    ctx.fillText('传情画意', layout.pad, 38);
    ctx.fillStyle = '#aeb8ce';
    ctx.font = '700 13px ' + PNG_FONT;
    ctx.fillText('TELESTRATIONS · 画猜接龙', layout.pad + 2, 96);
    ctx.fillStyle = '#fbf4e8';
    ctx.font = '900 25px ' + PNG_FONT;
    ctx.fillText(ownerName + '的传话本', layout.pad, 122);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#aeb8ce';
    ctx.font = '700 14px ' + PNG_FONT;
    ctx.fillText(fmtDate(), W - layout.pad, 44);
    ctx.fillStyle = accent;
    ctx.font = '900 20px ' + PNG_FONT;
    ctx.fillText(G.outcomeLabel(outcome), W - layout.pad, 122);

    for (var ci = 0; ci < layout.cards.length; ci++) {
      var c = layout.cards[ci];
      _rr(ctx, c.x, c.y, c.w, c.h, 18);
      ctx.fillStyle = '#fbf4e8';
      ctx.fill();
      ctx.strokeStyle = '#242333';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      var metaY = c.y + 22;
      var mx = c.x + 24;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '900 14px ' + PNG_MONO;
      ctx.fillStyle = '#6b6a7d';
      var pageLabel = '第 ' + (c.index + 1) + ' 页';
      ctx.fillText(pageLabel, mx, metaY + 12);
      mx += ctx.measureText(pageLabel).width + 10;

      var tagBgs = { prompt: '#ffc840', draw: '#4576dc', guess: '#d6408f' };
      var tagFgs = { prompt: '#242333', draw: '#fffdf6', guess: '#fffdf6' };
      ctx.font = '900 13px ' + PNG_FONT;
      var tagTxt = TYPE_LABEL[c.kind];
      var tagW = ctx.measureText(tagTxt).width + 16;
      _rr(ctx, mx, metaY + 1, tagW, 22, 6);
      ctx.fillStyle = tagBgs[c.kind] || '#242333';
      ctx.fill();
      ctx.fillStyle = tagFgs[c.kind] || '#fffdf6';
      ctx.textAlign = 'center';
      ctx.fillText(tagTxt, mx + tagW / 2, metaY + 12.5);
      ctx.textAlign = 'left';
      mx += tagW + 10;

      ctx.beginPath();
      ctx.arc(mx + 5, metaY + 12, 5, 0, Math.PI * 2);
      ctx.fillStyle = colorOf(c.authorSeat);
      ctx.fill();
      mx += 16;
      ctx.font = '800 14px ' + PNG_FONT;
      ctx.fillStyle = '#3b3a4d';
      ctx.fillText(c.authorName, mx, metaY + 12.5);

      var mark = c.mark;
      ctx.font = '900 13px ' + PNG_FONT;
      var markW = ctx.measureText(mark.text).width + 16;
      var markX = c.x + c.w - 24 - markW;
      _rr(ctx, markX, metaY + 1, markW, 22, 11);
      ctx.fillStyle = mark.plus ? 'rgba(31,138,112,.16)' : 'rgba(36,35,51,.08)';
      ctx.fill();
      ctx.strokeStyle = mark.plus ? 'rgba(31,138,112,.5)' : 'rgba(36,35,51,.16)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = mark.plus ? '#12624f' : '#6b6a7d';
      ctx.textAlign = 'center';
      ctx.fillText(mark.text, markX + markW / 2, metaY + 12.5);
      ctx.textAlign = 'left';

      var bx = markX - 6;
      if (mark.mvp) {
        ctx.font = '900 12px ' + PNG_FONT;
        var mw = ctx.measureText('MVP').width + 14;
        bx -= mw + 4;
        _rr(ctx, bx, metaY + 1, mw, 22, 6);
        ctx.fillStyle = '#ffefc2';
        ctx.fill();
        ctx.strokeStyle = '#b8871a';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#6b4c06';
        ctx.textAlign = 'center';
        ctx.fillText('MVP', bx + mw / 2, metaY + 12.5);
        ctx.textAlign = 'left';
      }

      var bodyX = c.x + 24;
      var bodyY = c.y + 66;
      if (c.kind === 'draw') {
        if (c.missing) {
          _rr(ctx, bodyX, bodyY, layout.innerW, c.bodyH, 14);
          ctx.fillStyle = '#f1e8d8';
          ctx.fill();
          ctx.setLineDash([8, 6]);
          ctx.strokeStyle = 'rgba(36,35,51,.32)';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#8b889c';
          ctx.font = '700 22px ' + PNG_FONT;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(G.missingPlaceholder('draw'), bodyX + layout.innerW / 2, bodyY + c.bodyH / 2);
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
        } else if (CV && CV.drawDrawingToCanvas) {
          CV.drawDrawingToCanvas(ctx, c.page.drawing, { x: bodyX, y: bodyY, w: layout.innerW, h: 450 }, {
            bg: '#fffdf6', border: true, borderWidth: 2, borderColor: '#242333'
          });
        }
      } else if (c.missing) {
        _rr(ctx, bodyX, bodyY, layout.innerW, c.bodyH, 14);
        ctx.fillStyle = '#f1e8d8';
        ctx.fill();
        ctx.setLineDash([8, 6]);
        ctx.strokeStyle = 'rgba(36,35,51,.32)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#8b889c';
        ctx.font = '700 22px ' + PNG_FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(G.missingPlaceholder(c.kind), bodyX + layout.innerW / 2, bodyY + c.bodyH / 2);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
      } else {
        _rr(ctx, bodyX, bodyY, layout.innerW, c.bodyH, 14);
        ctx.fillStyle = '#fffdf6';
        ctx.fill();
        ctx.strokeStyle = '#d9cfbc';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#242333';
        ctx.font = '800 28px ' + PNG_FONT;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        for (var li = 0; li < c.lines.length; li++) {
          ctx.fillText(c.lines[li], bodyX + 16, bodyY + 18 + li * 44);
        }
      }
    }

    // 盖章结论卡
    var oy = layout.outcomeY;
    _rr(ctx, layout.pad, oy, layout.cardW, layout.outcomeH, 18);
    ctx.fillStyle = '#fbf4e8';
    ctx.fill();
    ctx.strokeStyle = '#242333';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.save();
    ctx.translate(layout.pad + layout.cardW - 98, oy + 66);
    ctx.rotate(-7 * Math.PI / 180);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.strokeRect(-52, -28, 104, 56);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-46, -22, 92, 44);
    ctx.fillStyle = accent;
    ctx.font = '900 24px ' + PNG_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('已盖章', 0, 1);
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#242333';
    ctx.font = '900 34px ' + PNG_FONT;
    ctx.fillText(G.outcomeLabel(outcome), layout.pad + 24, oy + 22);
    ctx.fillStyle = '#5a5870';
    ctx.font = '700 16px ' + PNG_FONT;
    ctx.fillText(G.outcomeSubtitle(outcome), layout.pad + 24, oy + 64);
    ctx.fillStyle = '#3b3a4d';
    ctx.font = '700 16px ' + PNG_FONT;
    var ty = oy + 96;
    for (var oi = 0; oi < layout.origLines.length; oi++) {
      ctx.fillText(layout.origLines[oi], layout.pad + 24, ty);
      ty += 23;
    }
    for (var ti = 0; ti < layout.lastLines.length; ti++) {
      ctx.fillText(layout.lastLines[ti], layout.pad + 24, ty);
      ty += 23;
    }

    // 本册得分
    ctx.fillStyle = '#ffc840';
    ctx.font = '900 22px ' + PNG_FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('本册得分', layout.pad, layout.headingY);
    _rr(ctx, layout.pad, layout.boardY, layout.cardW, layout.boardH, 16);
    ctx.fillStyle = '#fbf4e8';
    ctx.fill();
    ctx.strokeStyle = '#242333';
    ctx.lineWidth = 2;
    ctx.stroke();
    var topScore = layout.boardSeats.length ? layout.scoreOf(layout.boardSeats[0]) : 0;
    for (var bi = 0; bi < layout.boardSeats.length; bi++) {
      var seat = layout.boardSeats[bi];
      var score = layout.scoreOf(seat);
      var rowX = layout.pad + 14;
      var rowY = layout.boardY + 10 + bi * 40;
      var rowW = layout.cardW - 28;
      if (topScore > 0 && score === topScore) {
        _rr(ctx, rowX, rowY, rowW, 34, 9);
        ctx.fillStyle = '#ffefc2';
        ctx.fill();
      }
      var name = _seatName(st, seat);
      ctx.beginPath();
      ctx.arc(rowX + 20, rowY + 17, 6, 0, Math.PI * 2);
      ctx.fillStyle = colorOf(seat);
      ctx.fill();
      ctx.fillStyle = '#242333';
      ctx.font = '800 17px ' + PNG_FONT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(name, rowX + 36, rowY + 17.5);
      ctx.textAlign = 'right';
      ctx.font = '900 18px ' + PNG_FONT;
      ctx.fillText(score + ' 分', rowX + rowW - 14, rowY + 17.5);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
    }

    // MVP
    function drawAwardBox(x, y, w, h, lines, empty) {
      _rr(ctx, x, y, w, h, 13);
      if (empty) {
        ctx.fillStyle = '#33415c';
        ctx.fill();
        ctx.setLineDash([7, 5]);
        ctx.strokeStyle = 'rgba(251,244,228,.34)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = '#fff2cc';
        ctx.fill();
        ctx.strokeStyle = '#d9a72b';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      var cx = x + 30;
      var cy = y + h / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.fillStyle = empty ? '#4a5a78' : '#ffc840';
      ctx.fill();
      ctx.strokeStyle = empty ? 'rgba(251,244,228,.35)' : '#242333';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = empty ? '#b9c2d6' : '#242333';
      ctx.font = '900 14px ' + PNG_FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', cx, cy + 1);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = empty ? '#b9c2d6' : '#624706';
      ctx.font = '800 16px ' + PNG_FONT;
      var blockH = lines.length * 22;
      var startY = y + (h - blockH) / 2;
      for (var l = 0; l < lines.length; l++) {
        ctx.fillText(lines[l], x + 54, startY + l * 22);
      }
    }
    drawAwardBox(layout.pad, layout.mvpY, layout.cardW, layout.mvpH, layout.mvpLines, layout.mvpEmpty);

    ctx.fillStyle = '#aeb8ce';
    ctx.font = '700 14px ' + PNG_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('传情画意 · 画猜接龙', W / 2, layout.footerY + 22);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
  }

  function downloadBookPng(albumIndex) {
    if (_downloadingBook) return;
    var st = _state;
    if (!st || !Array.isArray(st.albums)) return;
    var j = Number(albumIndex);
    if (!isFinite(j) || !st.albums[j]) return;
    var detail = null;
    try { detail = G.scoreAlbum(st, j); } catch (e) { detail = null; }
    if (!detail) { toast('本子还没结算好，稍后再试', 'warn'); return; }
    if (!CV || !CV.drawDrawingToCanvas) { toast('画布组件还没准备好，请稍后重试', 'err'); return; }

    _downloadingBook = true;
    var btn = document.querySelector('[data-act="download-book"]');
    if (btn) btn.disabled = true;

    var ownerSeat = _ownerSeatOf(st, j);
    var ownerName = _seatName(st, ownerSeat);
    var filename = '传情画意-' + safeName(ownerName) + '的传话本.png';

    function finish(ok) {
      _downloadingBook = false;
      var b = document.querySelector('[data-act="download-book"]');
      if (b) b.disabled = false;
      if (ok) toast('长图已生成，开始下载', 'ok');
    }

    function fallbackOpen(blob) {
      try {
        var fr = new FileReader();
        fr.onload = function () {
          try { window.open(fr.result, '_blank'); } catch (e) {}
          finish(true);
          toast('长图已打开，请长按或保存图片', 'ok');
        };
        fr.onerror = function () {
          finish(false);
          toast('长图生成失败，请重试', 'err');
        };
        fr.readAsDataURL(blob);
      } catch (e) {
        finish(false);
        toast('长图生成失败，请重试', 'err');
      }
    }

    function deliver(blob) {
      if (!blob) {
        finish(false);
        toast('长图生成失败，请重试', 'err');
        return;
      }
      var url = null;
      try { url = URL.createObjectURL(blob); } catch (e) { url = null; }
      if (!url) { fallbackOpen(blob); return; }
      try {
        var a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        setTimeout(function () {
          if (a.parentNode) a.parentNode.removeChild(a);
          try { URL.revokeObjectURL(url); } catch (e) {}
        }, 2000);
        finish(true);
      } catch (e) {
        try { URL.revokeObjectURL(url); } catch (e2) {}
        fallbackOpen(blob);
      }
    }

    try {
      var layout = _buildBookPngLayout(st, j, detail);
      var canvas = document.createElement('canvas');
      canvas.width = layout.W;
      canvas.height = layout.H;
      var ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('no-2d-context');
      _paintBookPng(ctx, layout, st, j, detail, ownerName);
      if (typeof canvas.toBlob === 'function') {
        canvas.toBlob(function (blob) { deliver(blob); }, 'image/png');
      } else {
        var dataUrl = canvas.toDataURL('image/png');
        var bin = atob(dataUrl.split(',')[1]);
        var arr = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        deliver(new Blob([arr], { type: 'image/png' }));
      }
    } catch (e) {
      finish(false);
      toast('长图生成失败，请重试', 'err');
    }
  }

  /* ============================================================
     事件处理与初始化
     ============================================================ */

  function _onDocumentClick(e) {
    var t = e.target;
    var actEl = t && t.closest ? t.closest('[data-act]') : null;

    if (!actEl) {
      if ($('viewerLayer') && t && t.id === 'viewerLayer') {
        _closeViewerLayer();
        return;
      }
      if (_menuOpen && !(t && t.closest && t.closest('#menuPop'))) {
        _closeMenuState();
        if (_screen === 'game' || _screen === 'result') _refreshHudOnly();
      }
      return;
    }

    var act = actEl.getAttribute('data-act');
    if (act === 'zoom-close') {
      if (t && t.closest && t.closest('.zoom-inner')) return;
      _closeZoomLayer();
      return;
    }
    if (actEl.disabled) return;

    if (act !== 'toggle-menu' && _menuOpen && !(actEl.closest && actEl.closest('#menuPop'))) {
      _closeMenuState();
      if (_screen === 'game' || _screen === 'result') _refreshHudOnly();
    }

    switch (act) {
      case 'open-create':
        _openCreateSheet();
        break;
      case 'open-join':
        _openJoinSheet('');
        break;
      case 'open-rules':
        if (_menuOpen) { _closeMenuState(); if (_screen === 'game' || _screen === 'result') _refreshHudOnly(); }
        _openRulesModal();
        break;
      case 'sheet-close':
        _closeSheet();
        break;
      case 'modal-close':
        _closeModal();
        break;
      case 'submit-create':
        _onCreateSubmit();
        break;
      case 'submit-join':
        _onJoinSubmit();
        break;
      case 'confirm-yes': {
        if (_confirmBusy) return;
        var cb = _confirmCb;
        if (!cb) { _closeModal(); return; }
        _confirmBusy = true;
        try { cb(); } catch (err) { _confirmBusy = false; }
        break;
      }
      case 'copy-code':
        _copyText(_roomCode || (_view && _view.code) || '', '房间号已复制');
        break;
      case 'copy-invite':
        _copyText(_inviteUrl(), '邀请链接已复制');
        break;
      case 'share-invite': {
        var url = _inviteUrl();
        var shareText = '来传情画意一起画猜接龙！房间号：' + (_roomCode || '');
        if (navigator.share) {
          try {
            var sp = navigator.share({ title: '传情画意OL', text: shareText, url: url });
            if (sp && typeof sp.catch === 'function') sp.catch(function () {});
          } catch (err) {
            _copyText(url, '邀请链接已复制');
          }
        } else {
          _copyText(url, '邀请链接已复制');
        }
        break;
      }
      case 'setting-word':
        _onSetting('word', actEl.getAttribute('data-value'));
        break;
      case 'setting-timed':
        _onSetting('timed', actEl.getAttribute('data-value'));
        break;
      case 'start-game':
        _onStartGame();
        break;
      case 'open-leave':
        _askLeave();
        break;
      case 'go-home':
        _goHome();
        break;
      case 'toggle-menu':
        _toggleMenu();
        break;
      case 'menu-rules':
        _closeMenuState();
        if (_screen === 'game' || _screen === 'result') _refreshHudOnly();
        _openRulesModal();
        break;
      case 'menu-end':
        _onMenuEndClick();
        break;
      case 'pick-word':
        _onPickWord(actEl.getAttribute('data-word') || '');
        break;
      case 'reroll-words':
        _onReroll();
        break;
      case 'submit-text':
        _onSubmitText(_lockInfo ? _lockInfo.kind : '');
        break;
      case 'submit-draw':
        _onSubmitDraw();
        break;
      case 'draw-undo':
        _onDrawUndo();
        break;
      case 'draw-redo':
        _onDrawRedo();
        break;
      case 'draw-eraser':
        _toggleDrawEraser();
        break;
      case 'draw-clear':
        _onDrawClear();
        break;
      case 'draw-color':
        _setDrawColor(Number(actEl.getAttribute('data-color')));
        break;
      case 'draw-width':
        _setDrawWidth(Number(actEl.getAttribute('data-width')));
        break;
      case 'reveal-prev':
        _moveLocalPageTo(_localPage - 1);
        break;
      case 'reveal-next':
        _moveLocalPageTo(_localPage + 1);
        break;
      case 'reveal-page':
        _moveLocalPageTo(Number(actEl.getAttribute('data-page')));
        break;
      case 'seen':
        _onSeenClick();
        break;
      case 'direct-result':
        _onDirectResultClick();
        break;
      case 'next-round':
        _onNextRoundClick();
        break;
      case 'view-book':
        _openViewer(Number(actEl.getAttribute('data-album')));
        break;
      case 'viewer-close':
        _closeViewerLayer();
        break;
      case 'viewer-prev':
        _moveViewerPageTo(_viewerPage - 1);
        break;
      case 'viewer-next':
        _moveViewerPageTo(_viewerPage + 1);
        break;
      case 'viewer-page':
        _moveViewerPageTo(Number(actEl.getAttribute('data-page')));
        break;
      case 'download-book':
        downloadBookPng(Number(actEl.getAttribute('data-album')));
        break;
      case 'zoom-close':
        _closeZoomLayer();
        break;
      case 'zoom-reveal-drawing':
      case 'zoom-viewer-drawing':
      case 'zoom-page':
        _openZoomPage(Number(actEl.getAttribute('data-album')), Number(actEl.getAttribute('data-page')));
        break;
      default:
        break;
    }
  }

  function _onDocumentInput(e) {
    var t = e.target;
    if (!t) return;
    if (t.id === 'createName') {
      _updateNameCounter('createName', 'createNameCount');
    } else if (t.id === 'joinName') {
      _updateNameCounter('joinName', 'joinNameCount');
    } else if (t.id === 'joinCode') {
      var v = String(t.value == null ? '' : t.value).replace(/\D+/g, '').slice(0, 4);
      if (t.value !== v) t.value = v;
    } else if (t.id === 'answerInput') {
      _onTextInput();
    }
  }

  function _onDocumentChange(e) {
    var t = e.target;
    if (!t) return;
    if (t.id === 'joinCode') {
      var v = String(t.value == null ? '' : t.value).replace(/\D+/g, '').slice(0, 4);
      if (t.value !== v) t.value = v;
    }
  }

  function _onDocumentSubmit(e) {
    var f = e.target && e.target.closest ? e.target.closest('form[data-form]') : null;
    if (!f) return;
    e.preventDefault();
    var kind = f.getAttribute('data-form');
    if (kind === 'create') _onCreateSubmit();
    else if (kind === 'join') _onJoinSubmit();
  }

  function _isTypingTarget(t) {
    if (!t) return false;
    var tag = t.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !!t.isContentEditable;
  }

  function _onDocumentKeyDown(e) {
    var t = e.target;
    var key = e.key;

    if ((key === 'Enter' || e.keyCode === 13) && !e.shiftKey) {
      if (_composing || e.isComposing || e.keyCode === 229) return;
      if (t && t.id === 'createName') {
        e.preventDefault();
        _onCreateSubmit();
        return;
      }
      if (t && t.id === 'joinCode') {
        e.preventDefault();
        var jn = $('joinName');
        if (jn && !String(jn.value || '').trim()) {
          try { jn.focus(); } catch (err) {}
        } else {
          _onJoinSubmit();
        }
        return;
      }
      if (t && t.id === 'joinName') {
        e.preventDefault();
        _onJoinSubmit();
        return;
      }
      if (t && t.id === 'answerInput') {
        e.preventDefault();
        if (_lockInfo && _lockInfo.mode === 'open') _onSubmitText(_lockInfo.kind);
        return;
      }
    }

    if (key === 'Escape' || key === 'Esc' || e.keyCode === 27) {
      if (_zoomOpen()) { e.preventDefault(); _closeZoomLayer(); return; }
      if (_modalOpen()) { e.preventDefault(); _closeModal(); return; }
      if (_sheetOpen()) { e.preventDefault(); _closeSheet(); return; }
      if (_viewerOpen()) { e.preventDefault(); _closeViewerLayer(); return; }
      if (_menuOpen) {
        e.preventDefault();
        _closeMenuState();
        if (_screen === 'game' || _screen === 'result') _refreshHudOnly();
        return;
      }
    }

    if ((key === 'Enter' || key === ' ') && t && t.getAttribute && t.getAttribute('role') === 'button' && t.getAttribute('data-act')) {
      if (t.tagName !== 'BUTTON') {
        e.preventDefault();
        t.click();
        return;
      }
    }

    if (_lockInfo && _lockInfo.mode === 'open' && _lockInfo.kind === 'draw' && _editor) {
      var mod = e.ctrlKey || e.metaKey;
      if (mod && !e.altKey) {
        if (key === 'z' || key === 'Z' || e.keyCode === 90) {
          e.preventDefault();
          if (e.shiftKey) _onDrawRedo(); else _onDrawUndo();
          return;
        }
        if ((key === 'y' || key === 'Y' || e.keyCode === 89) && !e.shiftKey) {
          e.preventDefault();
          _onDrawRedo();
          return;
        }
      }
      if (!mod && !e.altKey && !_isTypingTarget(t)) {
        if (key === 'e' || key === 'E' || e.keyCode === 69) {
          e.preventDefault();
          _toggleDrawEraser();
          return;
        }
        if (key === '[' || e.keyCode === 219) {
          e.preventDefault();
          _adjustDrawWidth(-1);
          return;
        }
        if (key === ']' || e.keyCode === 221) {
          e.preventDefault();
          _adjustDrawWidth(1);
          return;
        }
        if (/^[0-9]$/.test(key)) {
          e.preventDefault();
          var n = Number(key);
          _setDrawColor(n === 0 ? 9 : n - 1);
          return;
        }
      }
    }
  }

  function _onResize() {
    if (!_state) return;
    if (_screen === 'game') {
      if (_lockInfo && _lockInfo.mode === 'open' && _lockInfo.kind === 'draw' && _editor) {
        try { if (_editor.resize) _editor.resize(); } catch (e) {}
        _updateDrawUI();
      } else if (_lockInfo && _lockInfo.kind === 'draw') {
        _paintLockedCanvas();
      } else if (_lockInfo && _lockInfo.kind === 'guess') {
        _paintPrevDrawing();
      }
      if (_state.phase === 'REVEAL') {
        _paintRevealCanvas();
        _paintRevealThumbs();
      }
    }
    if (_viewerOpen()) {
      _paintViewerCanvas();
      _paintViewerThumbs();
    }
  }

  function init() {
    if (_inited) return;
    _inited = true;
    _initialRoomParam = '';
    _pendingAutoJoin = '';
    try {
      var q = new URLSearchParams(location.search || '');
      var raw = String(q.get('room') || '').replace(/\D+/g, '').slice(0, 4);
      if (raw.length === 4) {
        _initialRoomParam = raw;
        _pendingAutoJoin = raw;
      }
    } catch (e) {}
    _autoJoinChecked = false;

    document.addEventListener('click', _onDocumentClick, false);
    document.addEventListener('input', _onDocumentInput, false);
    document.addEventListener('change', _onDocumentChange, false);
    document.addEventListener('submit', _onDocumentSubmit, false);
    document.addEventListener('keydown', _onDocumentKeyDown, false);
    document.addEventListener('compositionstart', function () { _composing = true; }, true);
    document.addEventListener('compositionend', function () {
      setTimeout(function () { _composing = false; }, 0);
    }, true);

    window.addEventListener('online', function () {
      setNet(true, true);
      _onResize();
    });
    window.addEventListener('offline', function () { setNet(false, false); });
    window.addEventListener('resize', _onResize, { passive: true });
    window.addEventListener('orientationchange', function () { setTimeout(_onResize, 150); });
    window.addEventListener('pagehide', function () {
      try { _flushDraftNow(); } catch (e) {}
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') {
        try { _flushDraftNow(); } catch (e) {}
      } else {
        _onResize();
      }
    });
    setNet(navigator.onLine !== false, true);
  }

  function getState() { return _state; }

  window.CQR = {
    init: init,
    getState: getState,
    renderLanding: renderLanding,
    renderWaiting: renderWaiting,
    applyRemote: applyRemote,
    onRoomClosed: onRoomClosed,
    onPlayerLeft: onPlayerLeft,
    setNet: setNet,
    toast: toast,
    onStageClockReset: onStageClockReset,
    onClockTick: onClockTick,
    openViewer: _openViewer,
    downloadBookPng: downloadBookPng
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = window.CQR;

})();
