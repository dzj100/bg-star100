/**
 * ui.js — 密室逃脱 DOM 界面层（window.ESUI）
 * 落地页、HUD、背包、检视/谜题/提示/结算弹窗、过场演出、Toast。
 */
(function (global) {
  'use strict';

  var chapter = null;
  var cb = {};
  var el = {};
  var selectedItem = null;
  var usingItem = false;
  var cutscene = { active: false, timer: null, lines: [], shown: 0, def: null, onDone: null };
  var hintPanelOpen = false;
  var puzzleModalOpen = false;
  var lastInventory = [];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function fmtTime(ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    var m = Math.floor(s / 60);
    var ss = s % 60;
    return (m < 10 ? '0' : '') + m + ':' + (ss < 10 ? '0' : '') + ss;
  }

  function playerCount() {
    try {
      if (global.ESOnline && typeof global.ESOnline.isPlaying === 'function' && global.ESOnline.isPlaying() &&
          typeof global.ESOnline.getSeats === 'function') {
        var seats = global.ESOnline.getSeats() || [];
        if (seats.length) return seats.length;
      }
    } catch (e) {}
    return 4;
  }

  function loc(text) {
    if (global.ESState && typeof global.ESState.localizeText === 'function') {
      return global.ESState.localizeText(text, playerCount());
    }
    return text;
  }

  function init(opts) {
    chapter = opts.chapter;
    cb = opts.callbacks || {};
    el.app = $('#app');
    el.hud = $('#es-hud');
    el.roomName = $('#es-room-name');
    el.timer = $('#es-timer');
    el.players = $('#es-players');
    el.inv = $('#es-inv');
    el.held = $('#es-held');
    el.exit = $('#es-exit');
    el.toast = $('#es-toast');
    el.modalRoot = $('#es-modal-root');
    el.cutscene = $('#es-cutscene');
    el.landing = $('#es-landing');
    el.soloBanner = $('#es-solo-banner');
    el.hintBtn = $('#es-hint-btn');
    if (el.hintBtn) el.hintBtn.addEventListener('click', function () { if (cb.onHintClick) cb.onHintClick(); });
    el.exitBtn = $('#es-exit-room');
    if (el.exitBtn) el.exitBtn.addEventListener('click', function () { if (cb.onExitRoomClick) cb.onExitRoomClick(); });
    el.invInfo = $('#es-inv-info');
    el.invInfoCount = $('#es-inv-info-count');
    if (el.invInfo) el.invInfo.addEventListener('click', function () { showInfoPanel(); });
    if (el.cutscene) {
      el.cutscene.addEventListener('click', function (e) {
        if (e.target && e.target.closest && e.target.closest('.es-cutscene-skip')) { finishCutscene(); return; }
        advanceCutscene();
      });
    }
  }

  /* ---------------- 章节选择目录 ---------------- */

  function showChapterSelect(items) {
    if (!el.landing) {
      el.landing = document.createElement('div');
      el.landing.id = 'es-landing';
      el.landing.className = 'es-landing';
      el.app.appendChild(el.landing);
    }
    var cards = (items || []).map(function (it) {
      var c = it.chapter || {};
      var players = c.players || { min: 1, max: 6 };
      var dur = c.durationMin || { min: 25, max: 35 };
      var saved = !!it.hasSave;
      var tags = '';
      if (c.subtitle) tags += '<span class="es-chapter-tag theme">' + esc(c.subtitle) + '</span>';
      if (c.difficulty) tags += '<span class="es-chapter-tag">' + esc(c.difficulty) + '</span>';
      tags += '<span class="es-chapter-tag">' + players.min + '~' + players.max + ' 人</span>';
      tags += '<span class="es-chapter-tag">' + dur.min + '~' + dur.max + ' 分钟</span>';
      return '<a class="es-chapter-card accent-' + esc(c.accent || 'crimson') + '" href="?chapter=' + encodeURIComponent(c.id) + '">'
        + '<div class="es-chapter-cover">'
        + (c.cover ? '  <img class="es-chapter-img" src="' + esc(c.cover) + '" alt="' + esc(c.title || c.id) + '">' : '')
        + '  <div class="es-chapter-scrim"></div>'
        + (saved ? '  <span class="es-chapter-save">有存档 · 可继续</span>' : '')
        + '</div>'
        + '<div class="es-chapter-body">'
        + '  <h2 class="es-chapter-title">' + esc(c.title || c.id) + '</h2>'
        + '  <p class="es-chapter-tagline">' + esc(c.tagline || '') + '</p>'
        + '  <div class="es-chapter-tags">' + tags + '</div>'
        + '  <span class="es-chapter-go">' + (saved ? '继续探索 →' : '进入 →') + '</span>'
        + '</div>'
        + '</a>';
    }).join('');
    var html = ''
      + '<div class="es-chapters-hero">'
      + '  <p class="es-landing-kicker">密室逃脱</p>'
      + '  <h1 class="es-chapters-title">选择密室</h1>'
      + '  <p class="es-chapters-desc">每一部都是独立的密室作品，选定后即可进入探索。</p>'
      + '</div>'
      + '<main class="es-chapters-flow">' + cards + '</main>'
      + '<div class="es-landing-note">1~6 人联机共同探索 · 摇杆或点击地面移动</div>';
    el.landing.className = 'es-landing es-chapters-page';
    el.landing.innerHTML = '<div class="es-landing-inner es-chapters-inner">' + html + '</div>';
    el.landing.hidden = false;
  }

  /* ---------------- 落地页 ---------------- */

  function showLanding(info) {
    info = info || {};
    if (!el.landing) {
      el.landing = document.createElement('div');
      el.landing.id = 'es-landing';
      el.landing.className = 'es-landing';
      el.app.appendChild(el.landing);
    }
    var html = '';
    html += '<a class="es-landing-back" href="./index.html">← 选择章节</a>';
    html += '<div class="es-landing-inner">';
    html += '<div class="es-landing-hero">';
    if (chapter.cover) html += '<img class="es-landing-img" src="' + esc(chapter.cover) + '" alt="' + esc(chapter.title) + '">';
    html += '<div class="es-landing-scrim"></div>';
    html += '<div class="es-landing-hero-text">';
    html += '<div class="es-landing-kicker">' + esc(chapter.subtitle || '密室逃脱') + '</div>';
    html += '<h1 class="es-landing-title">' + esc(chapter.title) + '</h1>';
    html += '</div></div>';
    html += '<div class="es-landing-tag">' + esc(loc(chapter.tagline)) + '</div>';
    html += '<div class="es-landing-intro">' + esc(loc(chapter.intro)) + '</div>';
    html += '<div class="es-landing-actions">';
    if (info.hasSave) {
      html += '<button class="es-btn primary" data-act="continue">继续探索</button>';
      html += '<button class="es-btn ghost" data-act="new">重新开始</button>';
    } else {
      html += '<button class="es-btn primary" data-act="new">' + esc(chapter.soloLabel || '单人入宅') + '</button>';
    }
    html += '</div>';
    html += '<div id="es-online-box"></div>';
    html += '<div class="es-landing-note">1~6 人联机共同探索 · 左下摇杆或点击地面移动<br>靠近物品才显示标签，点击标签或物品调查</div>';
    html += '</div>';
    el.landing.className = 'es-landing';
    el.landing.innerHTML = html;
    el.landing.hidden = false;
    var bNew = $('[data-act="new"]', el.landing);
    var bCont = $('[data-act="continue"]', el.landing);
    if (bNew) bNew.addEventListener('click', function () { if (cb.onNewGame) cb.onNewGame(); });
    if (bCont) bCont.addEventListener('click', function () { if (cb.onContinue) cb.onContinue(); });
  }

  function hideLanding() {
    if (el.landing) el.landing.hidden = true;
  }

  function getOnlineBox() { return document.getElementById('es-online-box'); }

  function setChapter(c) { chapter = c; }

  /* ---------------- HUD ---------------- */

  function showHUD(on) {
    if (el.hud) el.hud.hidden = !on;
  }

  function setOnlineMode(on) {
    var active = !!on;
    if (el.hud) el.hud.classList.toggle('is-online', active);
    if (el.exitBtn) el.exitBtn.hidden = !active;
  }

  function setRoomName(name) { if (el.roomName) el.roomName.textContent = name || ''; }
  function setTimer(ms) { if (el.timer) el.timer.textContent = fmtTime(ms); }

  function setPlayers(list) {
    if (!el.players) return;
    if (!list || list.length <= 1) { el.players.innerHTML = ''; return; }
    el.players.innerHTML = list.map(function (p) {
      var initial = Array.from(String(p.name || '客'))[0] || '客';
      return '<span class="es-player-dot" title="' + esc(p.name || '') + '">' + esc(initial) + '</span>';
    }).join('');
  }

  function isItemUsable(id) {
    var uses = (chapter && chapter.useItems) || [];
    for (var i = 0; i < uses.length; i++) if (uses[i].item === id) return true;
    return false;
  }

  function splitInventory(inv) {
    var usable = [], folded = [];
    (inv || []).forEach(function (id) {
      if (!chapter || !chapter.items || !chapter.items[id]) return;
      if (isItemUsable(id)) usable.push(id);
      else folded.push(id);
    });
    return { usable: usable, folded: folded };
  }

  function infoCardHTML(id) {
    var it = (chapter.items && chapter.items[id]) || {};
    return '<button class="es-info-card' + (it.key ? ' key' : '') + '" data-info-item="' + esc(id) + '" type="button">' +
      '<span class="es-item-icon">' + esc(it.icon || '物') + '</span>' +
      '<span class="es-item-name">' + esc(it.name || id) + '</span></button>';
  }

  function showInfoPanel(opts) {
    opts = opts || {};
    if (!chapter) return;
    var parts = splitInventory(lastInventory);
    var keys = [], clues = [];
    parts.folded.forEach(function (id) {
      if (chapter.items[id] && chapter.items[id].key) keys.push(id);
      else clues.push(id);
    });
    var html = headHTML('线索与信物');
    html += '<div class="es-modal-sub">共 ' + parts.folded.length + ' 件 · 点击查看详情</div>';
    if (keys.length) {
      html += '<div class="es-info-group"><div class="es-info-group-title">关键信物</div>' +
        '<div class="es-info-grid">' + keys.map(infoCardHTML).join('') + '</div></div>';
    }
    if (clues.length) {
      html += '<div class="es-info-group"><div class="es-info-group-title">线索</div>' +
        '<div class="es-info-grid">' + clues.map(infoCardHTML).join('') + '</div></div>';
    }
    if (!parts.folded.length) html += '<div class="es-modal-text">暂无线索或信物。</div>';
    var modal = openBackdrop(html, { noAnim: !!opts.noAnim });
    modal.addEventListener('click', function (e) {
      var card = e.target.closest && e.target.closest('[data-info-item]');
      if (!card) return;
      var id = card.getAttribute('data-info-item');
      if (id && chapter.items[id]) {
        showItemDetail(id, {
          noAnim: true,
          onClose: function () { showInfoPanel({ noAnim: true }); }
        });
      }
    });
  }

  function renderInventory(state) {
    if (!el.inv || !chapter) return;
    var inv = (state.inventory || []).filter(function (id) { return !!chapter.items[id]; });
    lastInventory = inv.slice();
    var parts = splitInventory(inv);
    var prevScroll = el.inv.scrollLeft;
    el.inv.innerHTML = parts.usable.map(function (id) {
      var it = chapter.items[id];
      if (!it) return '';
      var cls = 'es-item' + (it.key ? ' key' : '') + (selectedItem === id ? ' is-selected' : '') + (selectedItem === id && usingItem ? ' is-using' : '');
      return '<button class="' + cls + '" data-item="' + esc(id) + '" aria-label="' + esc(it.name) + '">' +
        '<span class="es-item-icon">' + esc(it.icon || '物') + '</span>' +
        '<span class="es-item-name">' + esc(it.name) + '</span></button>';
    }).join('');
    el.inv.scrollLeft = prevScroll;
    if (el.invInfo) {
      el.invInfo.hidden = parts.folded.length === 0;
      el.invInfo.setAttribute('aria-label', '查看线索与信物，共 ' + parts.folded.length + ' 件');
    }
    if (el.invInfoCount) el.invInfoCount.textContent = String(parts.folded.length);
    if (el.held) {
      if (selectedItem && chapter.items[selectedItem]) {
        var selIt = chapter.items[selectedItem];
        el.held.hidden = false;
        el.held.className = 'es-held' + (usingItem ? ' is-using' : '');
        if (usingItem) {
          el.held.innerHTML = '<span>使用：' + esc(selIt.name) + ' · 点击场景目标</span>' +
            '<button class="es-btn small ghost" data-held="detail">查看</button>' +
            '<button class="es-btn small ghost" data-held="use">取消</button>';
        } else {
          el.held.innerHTML = '<span>手持：' + esc(selIt.name) + '</span>' +
            '<button class="es-btn small ghost" data-held="detail">查看</button>' +
            (isItemUsable(selectedItem) ? '<button class="es-btn small primary" data-held="use">使用</button>' : '');
        }
      } else {
        el.held.hidden = true;
        el.held.className = 'es-held';
        el.held.innerHTML = '';
      }
    }
  }

  function setSelectedItem(id) {
    id = id || null;
    if (id !== selectedItem) usingItem = false;
    selectedItem = id;
    if (!selectedItem) usingItem = false;
  }
  function setUsingItem(on) {
    usingItem = !!(on && selectedItem);
  }
  function getSelectedItem() { return selectedItem; }
  function isUsingItem() { return usingItem; }

  function updateExit(info) {
    if (!el.exit) return;
    if (!info || !info.visible) { el.exit.hidden = true; el.exit.innerHTML = ''; return; }
    el.exit.hidden = false;
    var html = '';
    if (info.hint) html += '<div class="es-exit-hint">' + esc(info.hint) + '</div>';
    if (info.label) {
      html += '<div class="es-exit-go">';
      if (info.voteText) html += '<span class="es-exit-hint">' + esc(info.voteText) + '</span>';
      if (info.enabled) html += '<button class="es-btn primary" data-exit="go">' + esc(info.label) + '</button>';
      else html += '<button class="es-btn ghost es-exit-locked" data-exit="go">🔒 ' + esc(info.label) + '</button>';
      html += '</div>';
    }
    el.exit.innerHTML = html;
    var b = $('[data-exit="go"]', el.exit);
    if (b) b.addEventListener('click', function () { if (cb.onExitClick) cb.onExitClick(); });
  }

  function setSoloBanner(text) {
    if (!el.soloBanner) return;
    if (!text) { el.soloBanner.hidden = true; el.soloBanner.textContent = ''; return; }
    el.soloBanner.hidden = false;
    el.soloBanner.textContent = text;
  }

  /* ---------------- Toast ---------------- */

  function toast(text, ms) {
    text = loc(text);
    if (!el.toast || !text) return;
    var div = document.createElement('div');
    div.className = 'es-toast-msg';
    div.textContent = text;
    el.toast.appendChild(div);
    while (el.toast.children.length > 3) el.toast.removeChild(el.toast.firstChild);
    // 时长自适应：基础 2.2s，每 10 字 +0.6s，长文最长 9s；显式传入 ms 则优先
    var dur = ms || Math.min(9000, 2200 + Math.round(String(text).length * 60));
    setTimeout(function () {
      if (div.parentNode) div.parentNode.removeChild(div);
    }, dur);
  }

  /* ---------------- 弹窗基础设施 ---------------- */

  var placeClickHandler = null;
  var modalCloseHandler = null;
  var watchKey = null;
  var watchUpdate = null;

  function clearPlaceHandler() {
    if (placeClickHandler && el.modalRoot) el.modalRoot.removeEventListener('click', placeClickHandler);
    placeClickHandler = null;
  }

  function closeModal() {
    if (!el.modalRoot) return;
    clearPlaceHandler();
    el.modalRoot.innerHTML = '';
    el.modalRoot.classList.remove('has-modal');
    puzzleModalOpen = false;
    hintPanelOpen = false;
    watchKey = null;
    watchUpdate = null;
    var fn = modalCloseHandler;
    modalCloseHandler = null;
    if (fn) {
      try { fn(); } catch (e) {}
    }
    if (cb.onModalClose) {
      try { cb.onModalClose(); } catch (e2) {}
    }
  }

  function anyModalOpen() {
    return !!(el.modalRoot && el.modalRoot.children.length > 0);
  }

  function getWatchKey() { return watchKey; }

  function updateWatchDraft(key, draft) {
    if (!watchKey || watchKey !== key || !watchUpdate) return false;
    watchUpdate(draft || {});
    return true;
  }

  function openBackdrop(panelHTML, opts) {
    opts = opts || {};
    clearPlaceHandler();
    modalCloseHandler = opts.onClose || null;
    el.modalRoot.innerHTML = '<div class="es-backdrop' + (opts.noAnim ? ' no-anim' : '') + '" data-backdrop="1"><div class="es-modal" role="dialog" aria-modal="true">' + panelHTML + '</div></div>';
    el.modalRoot.classList.add('has-modal');
    var backdrop = $('.es-backdrop', el.modalRoot);
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) {
        if (opts.lockBackdrop) return;
        closeModal();
      }
    });
    var closeBtn = $('[data-close]', el.modalRoot);
    if (closeBtn) closeBtn.addEventListener('click', function () { closeModal(); });
    return $('.es-modal', el.modalRoot);
  }

  function headHTML(title) {
    return '<div class="es-modal-head"><div class="es-modal-title">' + esc(title) + '</div>' +
      '<button class="es-modal-close" data-close="1" aria-label="关闭">✕</button></div>';
  }

  /* ---------------- 线索 / 道具详情 ---------------- */

  function showClue(title, text) {
    var html = headHTML(title || '线索') + '<div class="es-modal-text">' + esc(loc(text || '')) + '</div>';
    openBackdrop(html);
  }

  function showExitConfirm(opts) {
    opts = opts || {};
    var host = !!opts.isHost;
    var html = headHTML('退出房间？');
    html += '<div class="es-modal-text">' + (host
      ? '你是房主，退出后房间会直接解散，所有队友都会返回大厅。\n当前对局进度不会保留。'
      : '退出后你将离开当前对局，队友仍可继续探索。\n当前对局进度不会保留。') + '</div>';
    html += '<div class="es-modal-note">' + (host ? '房主退出会终止整场探索。' : '离开后无法回到本轮对局。') + '</div>';
    html += '<div class="es-modal-actions" style="justify-content:center">' +
      '<button class="es-btn primary" data-exit-cancel="1" type="button">继续探索</button>' +
      '<button class="es-btn danger" data-exit-ok="1" type="button">确认退出</button></div>';
    openBackdrop(html);
    var cancel = $('[data-exit-cancel]', el.modalRoot);
    if (cancel) cancel.addEventListener('click', function () { closeModal(); });
    var ok = $('[data-exit-ok]', el.modalRoot);
    if (ok) ok.addEventListener('click', function () {
      closeModal();
      if (opts.onConfirm) opts.onConfirm();
    });
  }

  function showItemDetail(itemId, opts) {
    var it = chapter.items[itemId];
    if (!it) return;
    opts = opts || {};
    var html = headHTML(it.name);
    html += '<div class="es-modal-text">' + esc(loc(it.desc || '')) + '</div>';
    openBackdrop(html, { onClose: opts.onClose || null, noAnim: !!opts.noAnim });
  }

  function showGain(items, handlers) {
    handlers = handlers || {};
    items = items || [];
    if (!items.length) { if (handlers.onClose) handlers.onClose(); return; }
    var html = headHTML('获得道具');
    html += '<div class="es-gain-list">';
    items.forEach(function (g) {
      var it = chapter.items[g.id || g.item] || {};
      var name = it.name || g.name || g.id || '';
      html += '<div class="es-gain-item" data-gain-item="' + esc(g.id || g.item || '') + '">' +
        '<span class="es-gain-icon">' + esc(it.icon || '物') + '</span>' +
        '<div class="es-gain-body"><div class="es-gain-name">' + esc(name) + '</div>' +
        (it.desc ? '<div class="es-gain-desc">' + esc(loc(it.desc)) + '</div>' : '') +
        '</div></div>';
    });
    html += '</div>';
    html += '<div class="es-modal-actions" style="justify-content:center">' +
      '<button class="es-btn primary" data-gain-ok="1">收下</button></div>';
    openBackdrop(html, { onClose: function () { if (handlers.onClose) handlers.onClose(); } });
    var ok = $('[data-gain-ok]', el.modalRoot);
    if (ok) ok.addEventListener('click', function () { closeModal(); });
  }

  /* ---------------- 谜题弹窗 ---------------- */

  function openPuzzle(p, state, handlers) {
    handlers = handlers || {};
    var watch = !!handlers.watch;
    var solvedFlag = false;
    var h = Object.assign({}, handlers, {
      watch: watch,
      markSolved: function () { solvedFlag = true; },
      onCloseModal: function () {
        if (watch) {
          if (handlers.onWatchClose) handlers.onWatchClose();
        } else if (!solvedFlag && handlers.onCancel) {
          handlers.onCancel();
        }
      }
    });
    var ctrl;
    if (p.kind === 'code') ctrl = openCode(p, state, h);
    else if (p.kind === 'sequence') ctrl = openSequence(p, state, h);
    else if (p.kind === 'place') ctrl = openPlace(p, state, h);
    else if (p.kind === 'lights') ctrl = openLights(p, state, h);
    puzzleModalOpen = true;
    watchKey = watch ? (handlers.watchKey || null) : null;
    watchUpdate = watch && ctrl && typeof ctrl.updateDraft === 'function' ? ctrl.updateDraft : null;
    return ctrl;
  }

  function puzzleHead(p, sub, handlers) {
    var html = headHTML(p.title || p.name || '谜题');
    if (handlers && handlers.watch) {
      html += '<div class="es-watch-banner" data-watch-banner="1">观战中 · ' + esc(handlers.watchBy || '队友') + ' 正在解谜</div>';
    }
    if (sub) html += '<div class="es-modal-sub">' + esc(loc(sub)) + '</div>';
    if (p.note) html += '<div class="es-modal-note">' + esc(loc(p.note)) + '</div>';
    return html;
  }

  function openPuzzleBackdrop(html, handlers) {
    var modal = openBackdrop(html, { onClose: function () { if (handlers && handlers.onCloseModal) handlers.onCloseModal(); } });
    if (handlers && handlers.watch) {
      modal.classList.add('is-watch');
      modal.setAttribute('data-watch', '1');
    }
    return modal;
  }

  function openCode(p, state, handlers) {
    var watch = !!handlers.watch;
    var len = p.length || (p.code ? p.code.length : 4);
    var input = '';
    if (watch && handlers.draft && typeof handlers.draft.input === 'string') {
      input = handlers.draft.input.slice(0, len);
    }
    var html = puzzleHead(p, '四位数字锁', handlers);
    html += '<div class="es-code-display" data-code-display="1"></div>';
    html += '<div class="es-keypad">';
    for (var d = 1; d <= 9; d++) html += '<button class="es-key" data-key="' + d + '"' + (watch ? ' disabled' : '') + '>' + d + '</button>';
    html += '<button class="es-key act" data-key="clear"' + (watch ? ' disabled' : '') + '>清除</button>';
    html += '<button class="es-key" data-key="0"' + (watch ? ' disabled' : '') + '>0</button>';
    html += '<button class="es-key act confirm" data-key="ok"' + (watch ? ' disabled' : '') + '>确认</button>';
    html += '</div>';
    var modal = openPuzzleBackdrop(html, handlers);
    var disp = $('[data-code-display]', modal);

    function render() {
      var out = '';
      for (var i = 0; i < len; i++) {
        if (i < input.length) out += '<span>' + input[i] + '</span>';
        else out += '<span class="ph">·</span>';
      }
      disp.innerHTML = out;
    }
    function emit() {
      if (!watch && handlers.onDraft) handlers.onDraft({ t: 'code', input: input });
    }
    function fail() {
      disp.classList.remove('shake');
      void disp.offsetWidth;
      disp.classList.add('shake');
      if (handlers.onFail) handlers.onFail(p.id);
    }
    function check() {
      if (input === String(p.code)) {
        handlers.markSolved();
        closeModal();
        if (handlers.onSolve) handlers.onSolve(p.id);
      } else {
        input = '';
        render();
        emit();
        fail();
      }
    }
    if (!watch) {
      modal.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-key]');
        if (!btn) return;
        var k = btn.getAttribute('data-key');
        if (k === 'clear') { input = ''; render(); emit(); return; }
        if (k === 'ok') { check(); return; }
        if (input.length < len) {
          input += k;
          render();
          emit();
          if (input.length === len) {
            // 输满自动校验，省一次点击
            setTimeout(function () {
              if (!document.body.contains(disp)) return;
              if (input.length !== len) return;
              check();
            }, 180);
          }
        }
      });
    }
    render();
    return {
      updateDraft: function (d) {
        if (!watch) return;
        var ni = d && typeof d.input === 'string' ? d.input.slice(0, len) : '';
        if (ni === input) return;
        input = ni;
        render();
      }
    };
  }

  function openSequence(p, state, handlers) {
    var watch = !!handlers.watch;
    var seq = [];
    if (watch && handlers.draft && Array.isArray(handlers.draft.seq)) seq = handlers.draft.seq.slice();
    var html = puzzleHead(p, '按正确顺序依次操作（点错会从头开始）', handlers);
    html += '<div class="es-seq-trail" data-trail="1"></div>';
    html += '<div class="es-seq-opts" data-opts="1">';
    var optionList = shuffleList(p.options || [], p.id);
    (optionList).forEach(function (o) {
      html += '<button class="es-seq-opt" data-opt="' + esc(o.id) + '"' + (watch ? ' disabled' : '') + '>' + esc(o.label) + '</button>';
    });
    html += '</div>';
    html += '<div class="es-modal-actions"><button class="es-btn ghost small" data-seq-reset="1"' + (watch ? ' disabled' : '') + '>重来</button></div>';
    var modal = openPuzzleBackdrop(html, handlers);
    var trailEl = $('[data-trail]', modal);
    var optsEl = $('[data-opts]', modal);

    function labelOf(id) {
      var arr = p.options || [];
      for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i].label;
      return id;
    }
    function renderTrail() {
      trailEl.innerHTML = seq.map(function (id) { return '<span class="es-trail-chip">' + esc(labelOf(id)) + '</span>'; }).join('');
    }
    function emit() {
      if (!watch && handlers.onDraft) handlers.onDraft({ t: 'sequence', seq: seq.slice() });
    }
    if (!watch) {
      modal.addEventListener('click', function (e) {
        var reset = e.target.closest('[data-seq-reset]');
        if (reset) { seq = []; renderTrail(); emit(); return; }
        var btn = e.target.closest('[data-opt]');
        if (!btn) return;
        var id = btn.getAttribute('data-opt');
        seq.push(id);
        var order = p.order || [];
        // 前缀校验
        var okPrefix = true;
        for (var i = 0; i < seq.length; i++) if (seq[i] !== order[i]) { okPrefix = false; break; }
        if (!okPrefix) {
          optsEl.classList.remove('shake');
          void optsEl.offsetWidth;
          optsEl.classList.add('shake');
          toast('顺序不对，从头再来。');
          seq = [];
          renderTrail();
          emit();
          return;
        }
        renderTrail();
        emit();
        if (seq.length === order.length) {
          handlers.markSolved();
          closeModal();
          if (handlers.onSolve) handlers.onSolve(p.id);
        }
      });
    }
    renderTrail();
    return {
      updateDraft: function (d) {
        if (!watch) return;
        var ns = d && Array.isArray(d.seq) ? d.seq.slice() : [];
        if (ns.join('|') === seq.join('|')) return;
        seq = ns;
        renderTrail();
      }
    };
  }

  function hashSeed(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function shuffleList(list, key) {
    var src = (list || []).slice();
    var arr = src.slice();
    if (arr.length < 2) return arr;
    var seed = hashSeed(String(key || ''));
    function rand() {
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    function sig(items) {
      return items.map(function (x) { return x && x.id != null ? String(x.id) : String(x); }).join('|');
    }
    var origSig = sig(src);
    var guard = 0;
    do {
      arr = src.slice();
      for (var i = arr.length - 1; i > 0; i--) {
        var j = Math.floor(rand() * (i + 1));
        var tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
      }
      guard++;
    } while (guard < 8 && sig(arr) === origSig);
    return arr;
  }

  function openPlace(p, state, handlers) {
    var watch = !!handlers.watch;
    var placed = {};
    var selectedChip = null;
    var badSlots = {};
    if (watch && handlers.draft) {
      if (handlers.draft.placed && typeof handlers.draft.placed === 'object') {
        Object.keys(handlers.draft.placed).forEach(function (k) {
          if (handlers.draft.placed[k]) placed[k] = handlers.draft.placed[k];
        });
      }
      if (handlers.draft.selected) selectedChip = handlers.draft.selected;
    }
    var chips = shuffleList(p.chips || [], p.id);
    var slots = p.slots || [];

    function chipById(id) {
      for (var i = 0; i < chips.length; i++) if (chips[i].id === id) return chips[i];
      return { id: id, label: id };
    }
    function chipAvailable(c) {
      if (c.item && state && state.inventory && state.inventory.indexOf(c.item) < 0) return false;
      return true;
    }
    function usedChipIds() {
      return Object.keys(placed).map(function (s) { return placed[s]; });
    }

    var html = puzzleHead(p, '点击物件，再点击要放置的位置；点击已放置的格子可取回', handlers);
    html += '<div class="es-place-slots" data-place-slots="1"></div>';
    html += '<div class="es-place-chips" data-place-chips="1"></div>';
    html += '<div class="es-modal-actions"><button class="es-btn ghost small" data-place-reset="1"' + (watch ? ' disabled' : '') + '>全部取回</button></div>';
    var modal = openPuzzleBackdrop(html, handlers);
    var slotsEl = $('.es-place-slots', modal);
    var chipsEl = $('.es-place-chips', modal);

    function render() {
      var used = usedChipIds();
      var sh = '';
      slots.forEach(function (s) {
        var cid = placed[s.id];
        var cls = 'es-slot' + (cid ? ' has' : '') + (badSlots[s.id] ? ' bad' : '');
        sh += '<button class="' + cls + '" data-slot="' + esc(s.id) + '"' + (watch ? ' disabled' : '') + '>' +
          '<span class="es-slot-label">' + esc(s.label) + '</span>' +
          '<span class="es-slot-val' + (cid ? '' : ' empty') + '">' + esc(cid ? chipById(cid).label : '（空）') + '</span></button>';
      });
      slotsEl.innerHTML = sh;
      var ch = '';
      chips.forEach(function (c) {
        if (used.indexOf(c.id) >= 0) return;
        var avail = chipAvailable(c);
        ch += '<button class="es-chip-btn' + (selectedChip === c.id ? ' selected' : '') + '" data-chip="' + esc(c.id) + '"' + ((avail && !watch) ? '' : ' disabled') + '>' + esc(c.label) + '</button>';
      });
      chipsEl.innerHTML = ch;
    }

    function emit() {
      if (!watch && handlers.onDraft) {
        handlers.onDraft({ t: 'place', placed: Object.assign({}, placed), selected: selectedChip || null });
      }
    }

    function validate() {
      if (Object.keys(placed).length < slots.length) return;
      var bad = [];
      slots.forEach(function (s) {
        if (placed[s.id] !== p.mapping[s.id]) bad.push(s.id);
      });
      if (!bad.length) {
        handlers.markSolved();
        closeModal();
        if (handlers.onSolve) handlers.onSolve(p.id);
        return;
      }
      badSlots = {};
      bad.forEach(function (s) { badSlots[s] = true; });
      render();
      toast('似乎不太对……再想想。');
      setTimeout(function () {
        bad.forEach(function (s) { delete placed[s]; });
        badSlots = {};
        if (!watch && hintPanelOpen === false && el.modalRoot && el.modalRoot.children.length && $('[data-slot]', el.modalRoot)) {
          render();
          emit();
        }
      }, 620);
    }

    function onPlaceClick(e) {
      if (watch) return;
      if (!el.modalRoot.querySelector('.es-place-slots')) return;
      var reset = e.target.closest('[data-place-reset]');
      if (reset) { placed = {}; selectedChip = null; badSlots = {}; render(); emit(); return; }
      var chipEl = e.target.closest('[data-chip]');
      if (chipEl) {
        var cid = chipEl.getAttribute('data-chip');
        selectedChip = selectedChip === cid ? null : cid;
        render();
        emit();
        return;
      }
      var slotEl = e.target.closest('[data-slot]');
      if (slotEl) {
        var sid = slotEl.getAttribute('data-slot');
        if (placed[sid]) {
          delete placed[sid];
          render();
          emit();
          return;
        }
        if (!selectedChip) { toast('先点一件物件，再点这里。'); return; }
        placed[sid] = selectedChip;
        selectedChip = null;
        render();
        emit();
        validate();
      }
    }
    if (!watch) {
      el.modalRoot.addEventListener('click', onPlaceClick);
      placeClickHandler = onPlaceClick;
    }
    render();
    return {
      updateDraft: function (d) {
        if (!watch) return;
        var np = {};
        if (d && d.placed && typeof d.placed === 'object') {
          Object.keys(d.placed).forEach(function (k) { if (d.placed[k]) np[k] = d.placed[k]; });
        }
        var ns = d && d.selected ? d.selected : null;
        if (JSON.stringify(np) === JSON.stringify(placed) && ns === selectedChip) return;
        placed = np;
        selectedChip = ns;
        badSlots = {};
        render();
      }
    };
  }

  function openLights(p, state, handlers) {
    var watch = !!handlers.watch;
    var initial = (p.initial || []).slice();
    var target = p.target || [];
    var arr = initial.slice();
    if (watch && handlers.draft && Array.isArray(handlers.draft.arr)) {
      for (var ai = 0; ai < arr.length; ai++) arr[ai] = handlers.draft.arr[ai] ? 1 : 0;
    }
    var html = puzzleHead(p, '拨动一盏灯会同时改变它和相邻的灯', handlers);
    html += '<div class="es-lamps" data-lamps="1"></div>';
    html += '<div class="es-modal-actions"><button class="es-btn ghost small" data-lights-reset="1"' + (watch ? ' disabled' : '') + '>全部复位</button></div>';
    var modal = openPuzzleBackdrop(html, handlers);
    var wrap = $('[data-lamps]', modal);

    function same(a, b) {
      if (a.length !== b.length) return false;
      for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
      return true;
    }
    function render() {
      var h = '';
      for (var i = 0; i < arr.length; i++) {
        if (i === 3 && arr.length === 7) h += '<div class="es-lamps-sep"></div>';
        var label = (p.labels && p.labels[i]) || ('灯' + (i + 1));
        h += '<button class="es-lamp' + (arr[i] ? ' is-lit' : '') + '" data-lamp="' + i + '" aria-label="' + esc(label) + '"' + (watch ? ' disabled' : '') + '><span class="es-lamp-dot"></span><span>' + esc(label) + '</span></button>';
      }
      wrap.innerHTML = h;
    }
    function emit() {
      if (!watch && handlers.onDraft) handlers.onDraft({ t: 'lights', arr: arr.slice() });
    }
    if (!watch) {
      modal.addEventListener('click', function (e) {
        if (e.target.closest('[data-lights-reset]')) { arr = initial.slice(); render(); emit(); return; }
        var btn = e.target.closest('[data-lamp]');
        if (!btn) return;
        var i = parseInt(btn.getAttribute('data-lamp'), 10);
        for (var j = i - 1; j <= i + 1; j++) {
          if (j >= 0 && j < arr.length) arr[j] = arr[j] ? 0 : 1;
        }
        render();
        emit();
        if (same(arr, target)) {
          handlers.markSolved();
          closeModal();
          if (handlers.onSolve) handlers.onSolve(p.id);
        }
      });
    }
    render();
    return {
      updateDraft: function (d) {
        if (!watch) return;
        if (!d || !Array.isArray(d.arr)) return;
        var na = arr.slice();
        for (var i = 0; i < na.length; i++) na[i] = d.arr[i] ? 1 : 0;
        if (same(na, arr)) return;
        arr = na;
        render();
      }
    };
  }

  /* ---------------- 提示面板 ---------------- */

  var hintHandlers = null;

  function hintListHTML(entries) {
    var html = '';
    if (!entries.length) {
      html += '<div class="es-modal-sub">当前这里没有可用的提示，四处走走或调查一下周围的机关吧。</div>';
    }
    entries.forEach(function (en) {
      var p = en.puzzle;
      var lv = en.level || 0;
      var hints = p.hints || [];
      html += '<div class="es-hint-row" data-hint-row="' + esc(p.id) + '">';
      html += '<div class="es-hint-row-head"><span class="es-hint-row-title">' + esc(p.title || p.name || '谜题') + '</span>';
      if (lv < hints.length) {
        var cost = (chapter.scoring && chapter.scoring.hintCosts && chapter.scoring.hintCosts[lv]) || 0;
        html += '<button class="es-btn small" data-hint-get="' + esc(p.id) + '">再提示一点（−' + cost + '）</button>';
      } else {
        html += '<span class="es-modal-sub">已全部提示</span>';
      }
      html += '</div>';
      for (var i = 0; i < hints.length; i++) {
        if (i < lv) html += '<div class="es-hint-line">' + esc(loc(hints[i])) + '</div>';
        else html += '<div class="es-hint-line dim">提示 ' + (i + 1) + '：未解锁</div>';
      }
      html += '</div>';
    });
    return html;
  }

  function openHintPanel(entries, handlers) {
    handlers = handlers || {};
    hintPanelOpen = true;
    hintHandlers = handlers;
    var listHtml = hintListHTML(entries);
    var existingList = el.modalRoot ? $('.es-hint-list', el.modalRoot) : null;
    if (existingList) {
      existingList.innerHTML = listHtml;
      return;
    }
    var html = headHTML('提示');
    html += '<div class="es-modal-sub">每解开一级提示会扣分（−30 / −60 / −100），请按需查看。</div>';
    html += '<div class="es-hint-list">' + listHtml + '</div>';
    var modal = openBackdrop(html, {
      onClose: function () {
        hintPanelOpen = false;
        var h = hintHandlers;
        hintHandlers = null;
        if (h && h.onClose) h.onClose();
      }
    });
    modal.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-hint-get]');
      if (!btn) return;
      if (hintHandlers && hintHandlers.onHint) hintHandlers.onHint(btn.getAttribute('data-hint-get'));
    });
  }

  function isHintPanelOpen() { return hintPanelOpen; }

  /* ---------------- 过场演出 ---------------- */

  function playCutscene(def, onDone) {
    if (!el.cutscene || !def) { if (onDone) onDone(); return; }
    if (cutscene.timer) clearTimeout(cutscene.timer);
    cutscene.active = true;
    cutscene.def = def;
    cutscene.lines = (def.lines || []).map(function (line) { return loc(line); });
    cutscene.shown = 0;
    cutscene.onDone = onDone || null;
    el.cutscene.className = 'es-cutscene style-' + (def.style || 'candle');
    el.cutscene.innerHTML = '<div class="es-cutscene-bg"></div><div class="es-cutscene-lines"></div>' +
      '<button class="es-cutscene-skip" type="button">跳过</button>';
    el.cutscene.hidden = false;
    cutscene.timer = setTimeout(advanceCutscene, 420);
  }

  function advanceCutscene() {
    if (!cutscene.active) return;
    if (cutscene.timer) { clearTimeout(cutscene.timer); cutscene.timer = null; }
    var linesEl = $('.es-cutscene-lines', el.cutscene);
    if (!linesEl) { finishCutscene(); return; }
    if (cutscene.shown >= cutscene.lines.length) { finishCutscene(); return; }
    var div = document.createElement('div');
    div.className = 'es-cutscene-line';
    div.textContent = cutscene.lines[cutscene.shown];
    linesEl.appendChild(div);
    void div.offsetWidth;
    div.classList.add('show');
    cutscene.shown++;
    var hold = cutscene.shown >= cutscene.lines.length ? 2000 : 0;
    cutscene.timer = setTimeout(advanceCutscene, (cutscene.def.style === 'ending' ? 2000 : 1600) + hold);
  }

  function finishCutscene() {
    if (!cutscene.active) return;
    if (cutscene.timer) { clearTimeout(cutscene.timer); cutscene.timer = null; }
    cutscene.active = false;
    if (el.cutscene) {
      el.cutscene.hidden = true;
      el.cutscene.innerHTML = '';
    }
    var done = cutscene.onDone;
    cutscene.onDone = null;
    if (done) done();
  }

  function isCutsceneActive() { return cutscene.active; }

  /* ---------------- 结算 ---------------- */

  function showEnding(result, handlers) {
    handlers = handlers || {};
    var html = '<div class="es-ending">';
    html += '<div class="es-modal-title">谢幕 · 通关</div>';
    html += '<div class="es-ending-grade">' + esc(result.grade) + '</div>';
    html += '<div class="es-ending-score">' + result.score + ' 分</div>';
    var hintsN = result.hintsUsed || 0;
    var wrongN = result.wrongCodes || 0;
    html += '<div class="es-stats">';
    html += '<div class="es-stat"><span>用时</span><b>' + fmtTime(result.elapsedMs) + '</b></div>';
    html += '<div class="es-stat"><span>提示次数</span><b>' + hintsN + ' 次</b></div>';
    html += '<div class="es-stat"><span>数字锁输错</span><b>' + wrongN + ' 次</b></div>';
    html += '<div class="es-stat"><span>扣分明细</span><b>时长 −' + result.timePenalty + ' / 提示 −' + result.hintsPenalty + ' / 输错 −' + result.wrongPenalty + '</b></div>';
    html += '</div>';
    html += '<div class="es-truth">' + esc(loc(chapter.truth || '')) + '</div>';
    html += '<div class="es-modal-actions" style="justify-content:center">';
    html += '<button class="es-btn primary" data-end="again">' + esc(chapter.replayLabel || '再入一次') + '</button>';
    html += '<button class="es-btn ghost" data-end="home">返回首页</button>';
    html += '</div></div>';
    openBackdrop(html, { lockBackdrop: true });
    var again = $('[data-end="again"]', el.modalRoot);
    if (again) again.addEventListener('click', function () { closeModal(); if (handlers.onAgain) handlers.onAgain(); });
    var home = $('[data-end="home"]', el.modalRoot);
    if (home) home.addEventListener('click', function () { closeModal(); if (handlers.onHome) handlers.onHome(); });
  }

  /* ---------------- 全局键盘 / Esc ---------------- */

  function handleEscape() {
    if (cutscene.active) { finishCutscene(); return true; }
    if (anyModalOpen()) { closeModal(); return true; }
    if (usingItem) { if (cb.onUsingChange) cb.onUsingChange(false); return true; }
    if (selectedItem) { if (cb.onSelectItem) cb.onSelectItem(null); return true; }
    return false;
  }

  /* ---------------- 背包事件委托 ---------------- */

  document.addEventListener('click', function (e) {
    var chip = e.target.closest && e.target.closest('.es-inv .es-item');
    if (chip) {
      var id = chip.getAttribute('data-item');
      var name = (chapter && chapter.items[id]) ? chapter.items[id].name : id;
      if (selectedItem === id) {
        if (cb.onSelectItem) cb.onSelectItem(null);
        toast('已放下：' + name, 1400);
      } else {
        if (cb.onSelectItem) cb.onSelectItem(id);
        toast(isItemUsable(id) ? ('已选中：' + name + '，可查看或使用。') : ('已选中：' + name + '，可点「查看」。'), 1800);
      }
      return;
    }
    var held = e.target.closest && e.target.closest('[data-held]');
    if (held) {
      var act = held.getAttribute('data-held');
      if (act === 'detail' && selectedItem) showItemDetail(selectedItem);
      if (act === 'use' && selectedItem) {
        if (usingItem) {
          if (cb.onUsingChange) cb.onUsingChange(false);
          toast('已取消使用。', 1500);
        } else {
          if (cb.onUsingChange) cb.onUsingChange(true);
          toast('使用中：点击场景中的目标。', 1800);
        }
      }
    }
  });

  global.ESUI = {
    init: init,
    setChapter: setChapter,
    showChapterSelect: showChapterSelect,
    showLanding: showLanding,
    hideLanding: hideLanding,
    getOnlineBox: getOnlineBox,
    showHUD: showHUD,
    setOnlineMode: setOnlineMode,
    setRoomName: setRoomName,
    setTimer: setTimer,
    setPlayers: setPlayers,
    renderInventory: renderInventory,
    setSelectedItem: setSelectedItem,
    setUsingItem: setUsingItem,
    getSelectedItem: getSelectedItem,
    isUsingItem: isUsingItem,
    isItemUsable: isItemUsable,
    updateExit: updateExit,
    setSoloBanner: setSoloBanner,
    toast: toast,
    closeModal: closeModal,
    anyModalOpen: anyModalOpen,
    showClue: showClue,
    showExitConfirm: showExitConfirm,
    showInfoPanel: showInfoPanel,
    showItemDetail: showItemDetail,
    showGain: showGain,
    openPuzzle: openPuzzle,
    getWatchKey: getWatchKey,
    updateWatchDraft: updateWatchDraft,
    openHintPanel: openHintPanel,
    isHintPanelOpen: isHintPanelOpen,
    playCutscene: playCutscene,
    isCutsceneActive: isCutsceneActive,
    finishCutscene: finishCutscene,
    showEnding: showEnding,
    handleEscape: handleEscape,
    fmtTime: fmtTime
  };
})(window);
