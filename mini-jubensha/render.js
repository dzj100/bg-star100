/**
 * render.js — 迷你剧本杀 界面与交互（window.MMR）
 *
 * 只渲染与交互，不直接调用 Supabase；所有联机动作经 MMN。
 * 搜证翻牌仅写 localStorage，不产生网络请求。
 */
(function () {
  'use strict';

  var app, toastLayer, sheetLayer, sheetPanel, modalLayer, modalPanel, offlineBanner, bootLoading;

  var state = null;
  var waitingView = null;
  var screen = 'landing';
  var votePick = '';
  var busy = false;
  var wasOffline = false;
  var lastStepKey = '';
  var lastStepType = '';

  function G() { return window.MMG; }
  function N() { return window.MMN; }
  function S() { return window.MMJ_SCRIPTS || []; }

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function paras(s) {
    var t = String(s || '').trim();
    if (!t) return '';
    return t.split(/\n+/).map(function (line) {
      var x = line.trim();
      return x ? '<p>' + esc(x) + '</p>' : '';
    }).join('');
  }

  function list(items, cls) {
    if (!items || !items.length) return '';
    return '<ul class="' + (cls || '') + '">' + items.map(function (x) {
      return '<li>' + esc(x) + '</li>';
    }).join('') + '</ul>';
  }

  function toast(text) {
    if (!toastLayer) return;
    var el = document.createElement('div');
    el.className = 'toast';
    el.textContent = text;
    toastLayer.appendChild(el);
    while (toastLayer.children.length > 3) toastLayer.removeChild(toastLayer.firstChild);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 2200);
  }

  function svgIco(id, cls) {
    return '<svg class="ico ' + (cls || '') + '" aria-hidden="true"><use href="#' + id + '"/></svg>';
  }

  function svgUse(id, vb, cls) {
    return '<svg class="' + (cls || '') + '" viewBox="' + vb + '" aria-hidden="true" focusable="false"><use href="#' + id + '"/></svg>';
  }

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  var SEAT_COLORS = ['#2f5f50', '#2f7f86', '#c65a3e', '#7a568f', '#4c6b9a', '#a5772c'];

  function setLobby(on) {
    document.documentElement.classList.toggle('lobby-mode', !!on);
    document.body.classList.toggle('lobby-mode', !!on);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', on ? '#f1e4cb' : '#11141c');
  }

  function showBoot(show) {
    if (!bootLoading) return;
    bootLoading.hidden = !show;
  }

  /* ============================================================
     弹层
     ============================================================ */

  function openModal(html) {
    if (!modalLayer || !modalPanel) return;
    modalPanel.innerHTML = html;
    modalLayer.hidden = false;
    document.body.classList.add('has-layer');
  }

  function closeModal() {
    if (!modalLayer) return;
    modalLayer.hidden = true;
    if (modalPanel) modalPanel.innerHTML = '';
    if (!sheetLayer || sheetLayer.hidden) document.body.classList.remove('has-layer');
  }

  function openSheet(html) {
    if (!sheetLayer || !sheetPanel) return;
    sheetPanel.innerHTML = html;
    sheetLayer.hidden = false;
    document.body.classList.add('has-layer');
  }

  function closeSheet() {
    if (!sheetLayer) return;
    sheetLayer.hidden = true;
    if (sheetPanel) sheetPanel.innerHTML = '';
    if (!modalLayer || modalLayer.hidden) document.body.classList.remove('has-layer');
  }

  /* ============================================================
     本地翻牌记录（不联网）
     ============================================================ */

  function flippedSet(round) {
    var out = {};
    if (!state) return out;
    var prefix = 'mj:flip:' + (state.scriptId || '') + ':' + (state.gameNo || 1) + ':' + (state.seed || 0) + ':' + round + ':';
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf(prefix) === 0 && localStorage.getItem(k) === '1') {
          out[k.slice(prefix.length)] = true;
        }
      }
    } catch (e) {}
    return out;
  }

  function isFlipped(round, clueId) {
    try {
      return localStorage.getItem(G().clueKey(state, round, clueId)) === '1';
    } catch (e) { return false; }
  }

  function setFlipped(round, clueId, on) {
    try {
      var key = G().clueKey(state, round, clueId);
      if (on) localStorage.setItem(key, '1');
      else localStorage.removeItem(key);
    } catch (e) {}
  }

  function clearFlips() {
    if (!state) return;
    var prefix = 'mj:flip:' + (state.scriptId || '') + ':' + (state.gameNo || 1) + ':' + (state.seed || 0) + ':';
    try {
      var del = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf(prefix) === 0) del.push(k);
      }
      del.forEach(function (k) { localStorage.removeItem(k); });
    } catch (e) {}
  }

  /* ============================================================
     首页
     ============================================================ */

  function renderLanding() {
    if (!app) return;
    setLobby(true);
    screen = 'landing';
    state = null;
    waitingView = null;
    votePick = '';
    lastStepKey = '';
    lastStepType = '';
    clearFlips();
    var prefsName = '';
    try { prefsName = (JSON.parse(localStorage.getItem('mini-jubensha-prefs') || 'null') || {}).name || ''; } catch (e) {}
    var all = S();
    var order = [3, 4, 5, 6];
    var groupSub = { 3: '轻量入坑 · 快速开局', 4: '主力人数 · 选择最多', 5: '进阶体量 · 台风夜', 6: '全员上桌 · 大戏开场' };
    var showcase = order.map(function (n) {
      var list = all.filter(function (s) { return s.players === n; });
      if (!list.length) return '';
      return '<div class="show-group" data-players="' + n + '">' +
        '<div class="show-head">' +
          '<div class="show-head-left"><span class="show-group-no">' + n + '</span><div><span class="show-count">' + n + ' 人本</span><span class="show-sub">' + groupSub[n] + '</span></div></div>' +
          '<span class="show-num">' + list.length + ' 本可用</span>' +
        '</div>' +
        list.map(function (s, i) {
          var story = G().isStory(s);
          return '<article class="show-card' + (story ? ' is-story' : '') + '" data-index="' + pad2(i + 1) + '">' +
            '<div class="show-title-row"><h4>' + esc(s.title) + '</h4><span class="pill">' + esc(s.category || s.genre || '推理') + '</span></div>' +
            '<div class="show-meta">' + esc(s.duration || '') + ' · ' + esc(s.difficulty || '') + ' · ' + (story ? '情感还原' : (s.searchRounds > 1 ? '两轮搜证' : '一轮搜证')) + '</div>' +
            '<p>' + esc(s.description || '') + '</p>' +
            '<div class="show-tags">' + (s.tags || []).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>' +
            '</article>';
        }).join('') +
      '</div>';
    }).join('');

    app.innerHTML =
      '<div class="landing">' +
        '<header class="landing-top">' +
          '<div class="lobby-mark">CASE FILES<b>朋友局推理档案</b></div>' +
          '<button class="icon-btn" data-act="show-rules" aria-label="玩法与规则">' + svgIco('i-help') + '<span>规则</span></button>' +
        '</header>' +
        '<section class="landing-hero">' +
          '<div class="hero-glow" aria-hidden="true"></div>' +
          '<div class="hero-badge">' + svgUse('mj-logo', '0 0 120 120') + '</div>' +
          '<h1 class="landing-title">迷你剧本杀</h1>' +
          '<div class="landing-en">MINI MURDER MYSTERY</div>' +
          '<div class="landing-tag">' + svgIco('i-users') + '3~6 人 · 1 小时短本推理</div>' +
          '<p class="landing-sub">读本、翻线索、讨论、投票，<br>把散落的细节拼成<strong>唯一真相</strong>。</p>' +
          '<div class="hero-teasers" aria-hidden="true">' +
            '<div class="hero-teaser">' + svgUse('mj-book', '0 0 100 80') + '<b>' + all.length + ' 本短本</b><span>3~6 人可选</span></div>' +
            '<div class="hero-teaser">' + svgUse('mj-magnifier', '0 0 80 80') + '<b>本地搜证</b><span>翻牌零延迟</span></div>' +
            '<div class="hero-teaser">' + svgUse('mj-envelope', '0 0 100 80') + '<b>情感还原</b><span>不止推凶</span></div>' +
          '</div>' +
        '</section>' +
        '<section class="card enter-card">' +
          '<div class="enter-head"><div><span class="eyebrow">START A CASE</span><h2>开一场推理局</h2></div></div>' +
          '<label class="field"><span>你的昵称</span><input id="mmName" type="text" maxlength="12" autocomplete="off" placeholder="1~12 个字" value="' + esc(prefsName) + '"></label>' +
          '<button class="btn primary big full" data-act="create-room">' + svgIco('i-arrow') + '创建房间 · 当房主</button>' +
          '<div class="or-row"><span>或加入朋友的案卷</span></div>' +
          '<div class="join-row">' +
            '<label class="field grow"><span>已有房间号</span><input id="mmCode" type="text" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="4 位数字"></label>' +
            '<button class="btn" data-act="join-room">加入</button>' +
          '</div>' +
        '</section>' +
        '<section class="show-section">' +
          '<div class="section-title"><div><span class="eyebrow">CASE ARCHIVE</span><h2>剧本架</h2></div><span class="shelf-count">' + all.length + ' 本已收录</span></div>' +
          showcase +
        '</section>' +
        '<div class="landing-strip" aria-hidden="true">' +
          svgUse('mj-book', '0 0 100 80', 'ls-book') +
          '<span class="ls-line"></span>' +
          svgUse('mj-lamp', '0 0 80 110', 'ls-lamp') +
          svgUse('mj-envelope', '0 0 100 80', 'ls-env') +
          '<span class="ls-line"></span>' +
          svgUse('mj-magnifier', '0 0 80 80', 'ls-glass') +
        '</div>' +
        '<footer class="landing-foot">朋友间自用 · 线索与真相仅依赖本地静态数据，源码可见全部内容，请自觉不翻剧透。</footer>' +
        '<div class="credit">@imStar100</div>' +
      '</div>';
    window.scrollTo(0, 0);
  }

  /* ============================================================
     等待室
     ============================================================ */

  function renderWaiting(view) {
    if (!view) return;
    if (screen === 'game' && state && state.phase) return;
    setLobby(true);
    waitingView = view;
    screen = 'waiting';
    state = null;
    votePick = '';
    lastStepKey = '';
    lastStepType = '';
    if (!app) return;

    var seats = view.seats || [];
    var count = seats.length;
    var max = 6;
    var mySeat = typeof view.seat === 'number' ? view.seat : -1;
    var seatHtml = '';
    for (var i = 0; i < max; i++) {
      var s = null;
      for (var j = 0; j < seats.length; j++) if (seats[j].seatIndex === i) { s = seats[j]; break; }
      var color = SEAT_COLORS[i % SEAT_COLORS.length];
      if (s) {
        var host = i === 0;
        var me = i === mySeat;
        seatHtml += '<div class="seat filled' + (host ? ' host' : '') + (me ? ' is-me' : '') + '" style="--seat:' + color + '">' +
          '<div class="seat-ticket">' + svgUse('mj-ticket', '0 0 84 104') + '<span class="seat-bib-no">' + (i + 1) + '</span></div>' +
          '<div class="seat-info">' +
            '<span class="seat-no">' + (host ? '房主' : '座位 ' + (i + 1)) + '</span>' +
            '<span class="seat-name">' + esc(s.name) + (me ? '<em>我</em>' : '') + '</span>' +
            '<span class="seat-state' + (host ? ' host' : '') + '">' + svgIco(host ? 'i-crown' : 'i-check') + (host ? '已就位' : '已入座') + '</span>' +
          '</div>' +
          '</div>';
      } else {
        seatHtml += '<div class="seat empty" style="--seat:' + color + '">' +
          '<div class="seat-empty-art">' + svgUse('mj-owl', '0 0 120 120') + '</div>' +
          '<div class="seat-info">' +
            '<span class="seat-no">座位 ' + (i + 1) + '</span>' +
            '<span class="seat-name">等待加入</span>' +
            '<span class="seat-state">号码票空着</span>' +
          '</div>' +
          '</div>';
      }
    }

    var compat = view.compatible || [];
    var sel = view.selected;
    var scriptHtml = '';
    if (compat.length) {
      scriptHtml = '<div class="pick-list">' + compat.map(function (s) {
        var active = sel && sel.id === s.id;
        return '<button class="pick-card' + (active ? ' active' : '') + (G().isStory(s) ? ' is-story' : '') + '" data-act="pick-script" data-id="' + esc(s.id) + '"' + (view.isHost ? '' : ' disabled') + '>' +
          '<span class="pick-main"><strong>' + esc(s.title) + '</strong><em>' + esc(s.duration) + ' · ' + esc(s.difficulty) + '</em></span>' +
          '<span class="pick-cat">' + esc(s.category || '') + '</span>' +
          '</button>';
      }).join('') + '</div>';
    } else {
      scriptHtml = '<div class="empty-hint">' +
        '<div class="empty-owl">' + svgUse('mj-owl', '0 0 120 120') + '</div>' +
        '<p>当前 ' + count + ' 人，暂无适配剧本。3~6 人成局，等待更多朋友加入吧。</p>' +
        '</div>';
    }

    var selHtml = '';
    if (sel) {
      var src = sel.source || {};
      selHtml = '<div class="sel-detail">' +
        '<div class="sel-label">案卷摘要</div>' +
        '<p>' + esc(sel.description || '') + '</p>' +
        (sel.story && sel.story.victim ? '<div class="show-meta">' + esc(sel.story.victim) + '</div>' : '') +
        '<div class="sel-src">来源：' + esc(src.author || '未知') + (src.license ? ' · ' + esc(src.license) : '') + '</div>' +
        '</div>';
    } else {
      selHtml = '<div class="empty-hint">' + (view.isHost ? '请选择一个适配当前人数的剧本。' : '等待房主选择剧本…') + '</div>';
    }

    var need = sel ? sel.players : (count >= 3 && count <= 6 ? count : 0);
    var startHint = '';
    if (view.isHost) {
      if (view.canStart) startHint = '人数与剧本匹配，可以开始对局';
      else if (!sel) startHint = need ? '正在为 ' + count + ' 人匹配剧本…' : '需要 3~6 人才能开始';
      else startHint = '《' + sel.title + '》需要 ' + sel.players + ' 人，当前 ' + count + ' 人';
    } else {
      startHint = view.canStart || (sel && sel.players === count) ? '等待房主开始对局…' : '等待房主选本 / 等人齐…';
    }

    app.innerHTML =
      '<div class="waiting">' +
        '<header class="w-top">' +
          '<button class="icon-btn" data-act="leave-room" aria-label="离开房间">' + svgIco('i-exit') + '<span>离开</span></button>' +
          '<div class="w-title"><span class="eyebrow">CASE ROOM</span><h1>等待入席</h1></div>' +
          '<button class="icon-btn" data-act="copy-code" aria-label="复制房号">' + svgIco('i-copy') + '<span>复制</span></button>' +
        '</header>' +
        '<section class="card code-card room-card">' +
          '<div class="room-top"><span class="eyebrow">案卷房间号</span><span class="room-live"><i class="net-dot"></i>等待中</span></div>' +
          '<div class="code-row"><span class="code-big">' + esc(view.code) + '</span></div>' +
          '<p>把 4 位房号发给朋友，在首页输入即可加入</p>' +
          '<div class="room-actions"><button class="btn primary" data-act="copy-code">' + svgIco('i-copy') + '复制房号</button></div>' +
          '<div class="room-stamp" aria-hidden="true">' + svgUse('mj-stamp', '0 0 140 140') + '</div>' +
        '</section>' +
        '<section class="card">' +
          '<div class="card-head"><h2>入座玩家</h2><span class="count-badge">' + count + ' / ' + max + '</span></div>' +
          '<div class="seat-grid">' + seatHtml + '</div>' +
        '</section>' +
        '<section class="card">' +
          '<div class="card-head"><h2>选择剧本</h2><span class="count-badge">' + count + ' 人本</span></div>' +
          scriptHtml + selHtml +
        '</section>' +
        '<div class="w-actions">' +
          (view.isHost
            ? '<p class="hint">' + svgIco(view.canStart ? 'i-check' : 'i-users') + '<span>' + esc(startHint) + '</span></p>' +
              '<button class="btn primary big full" data-act="start-game"' + (view.canStart ? '' : ' disabled') + '>' + svgIco('i-arrow') + '开始对局</button>'
            : '<div class="waiting-pulse"><span class="wait-owl">' + svgUse('mj-owl', '0 0 120 120') + '</span><span>' + esc(startHint) + '</span></div>') +
        '</div>' +
      '</div>';
    window.scrollTo(0, 0);
  }

  /* ============================================================
     对局
     ============================================================ */

  function getScriptOrNull() {
    if (!state) return null;
    return G().getScript(state.scriptId);
  }

  function topBar(script, info) {
    var flow = G().flowOf(script);
    var idx = Math.max(0, Math.min(flow.length - 1, Number(state.step) || 0));
    var chips = flow.map(function (f, i) {
      var cls = i < idx ? 'done' : (i === idx ? 'cur' : '');
      return '<span class="step-chip ' + cls + '">' + esc(f.label) + (f.round ? ' ' + f.round : '') + '</span>';
    }).join('');
    return '<header class="g-top">' +
      '<div class="g-top-row">' +
        '<button class="icon-btn" data-act="open-menu" aria-label="菜单">' + svgIco('i-menu') + '</button>' +
        '<div class="g-title"><strong>' + esc(script.title) + '</strong><span>' + esc(info.label) + ' · ' + (idx + 1) + '/' + flow.length + '</span></div>' +
        '<button class="code-chip" data-act="copy-code">' + esc((N() && N().getRoomCode()) || '') + '</button>' +
      '</div>' +
      '<div class="steps-strip">' + chips + '</div>' +
    '</header>';
  }

  function storyCard(script) {
    var st = script.story || {};
    var story = G().isStory(script);
    return '<section class="card story-card">' +
      '<div class="card-head"><h2>' + esc(st.title || '案件背景') + '</h2><span class="pill">' + esc(script.duration || '') + '</span></div>' +
      (st.setting ? '<p class="story-setting">' + esc(st.setting) + '</p>' : '') +
      '<div class="story-body">' + paras(st.background) + '</div>' +
      (st.incident ? '<div class="info-line"><b>事件</b><span>' + esc(st.incident) + '</span></div>' : '') +
      (st.victim ? '<div class="info-line"><b>' + (story ? '故事中心' : '死者') + '</b><span>' + esc(st.victim) + '</span></div>' : '') +
      (st.scope ? '<div class="info-line"><b>' + (story ? '分享说明' : '搜证范围') + '</b><span>' + esc(st.scope) + '</span></div>' : '') +
      (st.rules ? '<div class="info-line"><b>说明</b><span>' + esc(st.rules) + '</span></div>' : '') +
    '</section>';
  }

  function otherRolesCard(script, mySeat, revealSecrets) {
    var html = (script.roles || []).map(function (r) {
      var mine = state.roles[mySeat] === r.id;
      return '<div class="role-mini' + (mine ? ' mine' : '') + '">' +
        '<div class="role-mini-head"><strong>' + esc(r.name) + '</strong><span>' + esc(r.profession || '') + '</span>' + (mine ? '<em>你</em>' : '') + '</div>' +
        (r.desc ? '<p>' + esc(r.desc) + '</p>' : '') +
      '</div>';
    }).join('');
    return '<section class="card"><div class="card-head"><h2>同场角色</h2><span class="count-badge">' + (script.roles || []).length + ' 人</span></div>' +
      '<div class="role-mini-grid">' + html + '</div></section>' + (revealSecrets ? rolesSecretsHtml(script) : '');
  }

  function rolesSecretsHtml(script) {
    return '<section class="card"><div class="card-head"><h2>所有人的秘密</h2><span class="pill">复盘公开</span></div>' +
      (script.roles || []).map(function (r) {
        return '<details class="role-secret">' +
          '<summary><strong>' + esc(r.name) + '</strong><span>' + esc(r.profession || '') + '</span></summary>' +
          '<div class="role-secret-body">' +
            (r.background ? '<div class="sub-label">' + (G().isStory(script) ? '当年经过' : '当晚经历') + '</div>' + paras(r.background) : '') +
            (r.secret ? '<div class="sub-label">秘密</div>' + paras(r.secret) : '') +
          '</div>' +
        '</details>';
      }).join('') +
    '</section>';
  }

  function myRoleCard(script, mySeat) {
    var r = G().roleOf(script, G().roleIdOfSeat(state, mySeat));
    if (!r) return '';
    return '<section class="card role-card mine">' +
      '<div class="role-banner"><span>你的角色本</span><span class="secret-badge">仅你可见</span></div>' +
      '<div class="role-head"><h2>' + esc(r.name) + '</h2><div class="role-tags">' +
        (r.gender ? '<span>' + esc(r.gender) + '</span>' : '') +
        (r.age ? '<span>' + esc(r.age) + ' 岁</span>' : '') +
        (r.profession ? '<span>' + esc(r.profession) + '</span>' : '') +
      '</div></div>' +
      (r.desc ? '<p class="role-desc">' + esc(r.desc) + '</p>' : '') +
      (r.now ? '<div class="sub-label">现在的状态</div>' + paras(r.now) : '') +
      '<div class="sub-label">' + (G().isStory(script) ? '当年经过' : '当晚经历') + '</div>' + paras(r.background) +
      (r.secret ? '<div class="sub-label warn">你的秘密</div><div class="secret-box">' + paras(r.secret) + '</div>' : '') +
      (r.knows && r.knows.length ? '<div class="sub-label">你知道的事</div>' + list(r.knows, 'dot-list') : '') +
      (r.goals && r.goals.length ? '<div class="sub-label">你的目标</div>' + list(r.goals, 'dot-list') : '') +
      (r.play ? '<div class="sub-label">扮演提示</div><p class="play-hint">' + esc(r.play) + '</p>' : '') +
    '</section>';
  }

  function renderReading(script, info, mySeat, isHost) {
    var st = script.story || {};
    var story = G().isStory(script);
    var nextText = story ? '进入分享' : '进入搜证';
    var body = storyCard(script) + myRoleCard(script, mySeat) + otherRolesCard(script, mySeat, false);
    var ready = G().isReady(state, mySeat);
    var cnt = G().readyCount(state);
    var active = G().activeSeats(state).length;
    var all = G().allReady(state);
    var actions = '<div class="action-bar">' +
      '<div class="ab-row"><span class="ready-count">已读 ' + cnt + ' / ' + active + '</span>' +
      (ready
        ? '<button class="btn done" disabled>' + svgIco('i-check') + ' 已读完</button>'
        : '<button class="btn primary" data-act="ready">我读完本了</button>') +
      '</div>' +
      (isHost
        ? '<button class="btn ' + (all ? 'primary' : 'ghost') + ' big full" data-act="advance">' +
            esc(all ? nextText : '不等了，' + nextText) + '</button>'
        : '<div class="ab-hint">' + (story ? '等所有人读完、房主进入分享后开始交流' : '等所有人读完、房主进入搜证后开始翻线索') + '</div>') +
    '</div>';
    return body + actions;
  }

  function clueCardHtml(c, flipped, owner) {
    return '<button class="clue-card' + (flipped ? ' flipped' : '') + '" data-act="flip-clue" data-id="' + esc(c.clueId) + '" data-round="' + esc(c._round) + '">' +
      '<span class="clue-loc">' + esc(c.location || '现场') + '</span>' +
      (flipped
        ? '<span class="clue-title">' + esc(c.title) + '</span><span class="clue-text">' + esc(c.text) + '</span><span class="clue-foot">点击合上</span>'
        : '<span class="clue-back-title">线索 ' + (owner ? '· 你负责' : '') + '</span><span class="clue-back-hint">点击翻看（仅本地，不联网）</span>') +
    '</button>';
  }

  function revealedClueList(script, round) {
    return '<div class="clue-list">' + G().roundClues(script, round).map(function (c) {
      return '<article class="clue-row">' +
        '<div class="clue-row-head"><span class="clue-loc">' + esc(c.location || '现场') + '</span><strong>' + esc(c.title) + '</strong></div>' +
        '<p>' + esc(c.text) + '</p>' +
      '</article>';
    }).join('') + '</div>';
  }

  function renderSearch(script, info, mySeat, isHost) {
    var view = G().getSearchView(state, script, mySeat);
    if (!view) return '';
    var flips = flippedSet(view.round);
    var cards = (view.cards || []).map(function (c) {
      var cc = Object.assign({ _round: view.round }, c);
      return clueCardHtml(cc, !!flips[c.clueId], c.owner);
    }).join('');
    var flippedCount = (view.cards || []).filter(function (c) { return !!flips[c.clueId]; }).length;
    var allFlipped = (view.cards || []).length > 0 && flippedCount >= view.cards.length;
    var ready = view.myReady;
    var actions = '<div class="action-bar">' +
      '<div class="ab-row"><span class="ready-count">已翻 ' + flippedCount + ' / ' + (view.cards || []).length + ' · 就绪 ' + view.readyCount + ' / ' + view.activeCount + '</span>' +
      (ready
        ? '<button class="btn done" disabled>' + svgIco('i-check') + ' 已翻完</button>'
        : '<button class="btn primary" data-act="ready"' + (allFlipped ? '' : '') + '>我翻完了</button>') +
      '</div>' +
      (isHost
        ? '<button class="btn ' + (view.allReady ? 'primary' : 'ghost') + ' big full" data-act="advance">' +
            esc(view.allReady ? '进入讨论，公开本轮线索' : '不等了，进入讨论（' + view.readyCount + '/' + view.activeCount + '）') + '</button>'
        : '<div class="ab-hint">房主进入讨论后，本轮全部线索会自动公开</div>') +
    '</div>';
    var others = view.mode === 'deal' && view.othersCount > 0
      ? '<p class="search-note">其他玩家手中还有 ' + view.othersCount + ' 条线索，讨论阶段会全部公开。</p>'
      : '';
    return '<section class="card search-card">' +
      '<div class="card-head"><h2>' + esc(view.labels) + ' · ' + (view.mode === 'public' ? '公开线索' : '搜证') + '</h2>' +
        '<span class="count-badge">' + view.total + ' 条</span></div>' +
      '<p class="search-note">' + (view.mode === 'public'
        ? '本轮线索当场全部公开，点击卡片翻看即可；翻牌只记录在本地，不请求网络。'
        : '本轮按座位分配线索，点开你自己的卡片查看内容；翻牌纯本地，不请求网络。') + '</p>' +
      '<div class="clue-grid">' + (cards || '<div class="empty-hint">本轮没有线索卡</div>') + '</div>' +
      others +
    '</section>' + actions;
  }

  function renderDiscuss(script, info, mySeat, isHost) {
    var round = info.round;
    var story = G().isStory(script);
    var flow = G().flowOf(script);
    var next = flow[Math.min(flow.length - 1, (Number(state.step) || 0) + 1)];
    var ready = G().isReady(state, mySeat);
    var cnt = G().readyCount(state);
    var active = G().activeSeats(state).length;
    var all = G().allReady(state);
    var nextLabel = '进入下一阶段';
    if (next.type === 'search') nextLabel = '继续搜证（第 ' + next.round + ' 轮）';
    else if (next.type === 'vote') nextLabel = '进入投票';
    else if (next.type === 'reveal') nextLabel = story ? '进入复盘' : '揭晓真相';
    var actions = '<div class="action-bar">' +
      '<div class="ab-row"><span class="ready-count">已讨论 ' + cnt + ' / ' + active + '</span>' +
      (ready
        ? '<button class="btn done" disabled>' + svgIco('i-check') + ' 已讨论完</button>'
        : '<button class="btn ghost" data-act="ready">' + (story ? '我分享完了' : '我讨论完了') + '</button>') +
      '</div>' +
      (isHost
        ? '<button class="btn primary big full" data-act="advance">' + esc(nextLabel) + '</button>'
        : '<div class="ab-hint">讨论结束后由房主推进：' + esc(nextLabel) + '</div>') +
    '</div>';
    if (story) {
      return '<section class="card discuss-card">' +
        '<div class="card-head"><h2>分享与还原</h2><span class="pill">自由交流</span></div>' +
        '<p class="search-note">这个本没有搜证、没有投票，也没有标准答案。读完各自的角色本后，把当年的事一件件说出来，拼出完整的经过，再由房主进入复盘。</p>' +
        list([
          '可以先从“这十年过得怎么样”说起，不必急着交代秘密。',
          '听到别人说的和你记得的不一样时，先问清楚细节，不用急着反驳。',
          '你可以决定要不要把手里那件东西拿出来。'
        ], 'dot-list') +
      '</section>' + actions;
    }
    return '<section class="card discuss-card">' +
      '<div class="card-head"><h2>第 ' + round + ' 轮 · 公开线索</h2><span class="pill">自由讨论</span></div>' +
      '<p class="search-note">本轮所有线索已公开。结合各自的角色本交换信息、互相质询，讨论完由房主推进。</p>' +
      revealedClueList(script, round) +
      (round > 1 ? '<p class="search-note">上一轮线索可在右上角菜单的「线索簿」里随时回看。</p>' : '') +
    '</section>' + actions;
  }

  function renderVote(script, info, mySeat, isHost) {
    var votes = state.votes || {};
    var mine = votes[mySeat];
    var pick = votePick || (mine && mine.target) || '';
    var votedCnt = G().votedCount(state);
    var activeCnt = G().activeSeats(state).length;
    var allV = G().allVoted(state);
    var opts = (script.roles || []).map(function (r) {
      return '<button class="vote-role' + (pick === r.id ? ' selected' : '') + '" data-act="vote-select" data-id="' + esc(r.id) + '">' +
        '<span class="vote-radio"></span>' +
        '<span class="vote-main"><strong>' + esc(r.name) + '</strong><em>' + esc(r.profession || '') + '</em></span>' +
      '</button>';
    }).join('');
    var confirmed = !!(mine && mine.target);
    var actions = '<div class="action-bar">' +
      '<div class="ab-row"><span class="ready-count">已投票 ' + votedCnt + ' / ' + activeCnt + '</span>' +
        '<button class="btn primary" data-act="vote-confirm"' + (pick ? '' : ' disabled') + '>' + (confirmed ? '确认改票' : '确认投票') + '</button>' +
      '</div>' +
      (isHost
        ? (confirmed
            ? '<button class="btn ' + (allV ? 'primary' : 'ghost') + ' big full" data-act="advance">' +
                esc(allV ? '揭晓真相' : '还有 ' + Math.max(0, activeCnt - votedCnt) + ' 人未投，直接揭晓') + '</button>'
            : '<div class="ab-hint">请先投出你的一票，再揭晓真相</div>')
        : '<div class="ab-hint">' + (allV ? '全员已投票，等待房主揭晓真相…' : '投票完成后由房主揭晓真相') + '</div>') +
    '</div>';
    return '<section class="card vote-card">' +
      '<div class="card-head"><h2>最终投票</h2><span class="pill">可改票</span></div>' +
      '<p class="vote-q">' + esc(script.voteQuestion || '谁是凶手？') + '</p>' +
      '<div class="vote-list">' + opts + '</div>' +
      (confirmed ? '<p class="search-note">你当前投给了 <b>' + esc(G().roleName(script, mine.target)) + '</b>，揭晓前可以改票。</p>' : '<p class="search-note">选出你认为最可疑的角色，再点下方确认投票。</p>') +
    '</section>' + actions;
  }

  function timelineWho(script, who) {
    if (!who) return '';
    var r = G().roleOf(script, who);
    return r ? r.name : who;
  }

  function renderStoryReveal(script, info, mySeat, isHost) {
    var tr = script.truth || {};
    var banner = '<section class="card result-card solved">' +
      '<div class="result-kicker">情感还原 · 复盘</div>' +
      '<h2>' + esc(script.title) + '</h2>' +
      '<p>没有凶手，也没有标准答案。把四个人记得的当年拼在一起，就是这件事的形状。</p>' +
    '</section>';

    var truth = '<section class="card truth-card">' +
      '<div class="card-head"><h2>故事真相</h2><span class="pill">复盘</span></div>' +
      paras(tr.recap) +
      (tr.chain && tr.chain.length ? '<div class="sub-label">可以确认的事</div><ol class="chain-list">' +
        tr.chain.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>' : '') +
      (tr.letter ? '<div class="sub-label">' + esc(tr.letterTitle || '那封没拆的信') + '</div>' +
        '<blockquote class="closing letter-box">' + paras(tr.letter) + '</blockquote>' : '') +
      (tr.after && tr.after.length ? '<div class="sub-label">后来</div>' + list(tr.after, 'dot-list') : '') +
      (tr.closing ? '<blockquote class="closing">' + esc(tr.closing) + '</blockquote>' : '') +
    '</section>';

    var tools = '<div class="reveal-tools">' +
      '<button class="btn ghost" data-act="open-roles">' + svgIco('i-users') + ' 角色一览</button>' +
    '</div>';

    var actions = '<div class="action-bar">' +
      '<button class="btn ' + (isHost ? 'danger' : 'primary') + ' big full" data-act="leave-room">' +
        (isHost ? '解散房间并返回首页' : '离开房间，返回首页') + '</button>' +
    '</div>';

    return banner + truth + otherRolesCard(script, mySeat, true) + tools + actions;
  }

  function renderReveal(script, info, mySeat, isHost) {
    if (G().isStory(script)) return renderStoryReveal(script, info, mySeat, isHost);
    var res = G().resultInfo(state, script);
    var tr = script.truth || {};
    var myVote = res.voters.filter(function (v) { return v.seat === mySeat; })[0];
    var banner = '<section class="card result-card ' + (res.solved ? 'solved' : 'unsolved') + '">' +
      '<div class="result-kicker">' + (res.solved ? '真相大白' : '推理未命中') + '</div>' +
      '<h2>真凶：' + esc(res.culpritName) + '</h2>' +
      '<p>' + (res.accident ? '本案存在意外因素，但仍需有人为结果负责。' : '') +
        '投对真凶 ' + res.correctCount + ' / ' + res.totalVoters + ' 人' +
        (res.tie ? '（出现平票，按角色顺序展示）' : '') + '</p>' +
      '<div class="tally-list">' + (script.roles || []).map(function (r) {
        var c = res.tally[r.id] || 0;
        return '<div class="tally-row"><span>' + esc(r.name) + (r.id === res.culpritId ? ' <em>真凶</em>' : '') + '</span><b>' + c + ' 票</b></div>';
      }).join('') + '</div>' +
      '<div class="voter-list">' + res.voters.map(function (v) {
        return '<div class="voter-row"><span>' + esc(v.name) + '（' + esc(v.roleName) + '）</span>' +
          '<span>→ ' + (v.voted ? esc(v.targetName) : '未投票') + (v.correct ? ' <em class="ok">命中</em>' : '') + '</span></div>';
      }).join('') + '</div>' +
      (myVote ? '<p class="my-vote">你的选择：' + esc(myVote.roleName) + ' → ' + (myVote.voted ? esc(myVote.targetName) : '未投票') + '</p>' : '') +
    '</section>';

    var truth = '<section class="card truth-card">' +
      '<div class="card-head"><h2>案件真相</h2><span class="pill">复盘</span></div>' +
      paras(tr.recap) +
      (tr.chain && tr.chain.length ? '<div class="sub-label">关键证据链</div><ol class="chain-list">' +
        tr.chain.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol>' : '') +
      (tr.timeline && tr.timeline.length ? '<div class="sub-label">时间线还原</div><div class="timeline">' +
        tr.timeline.map(function (t) {
          var who = timelineWho(script, t.who);
          return '<div class="tl-row"><span class="tl-at">' + esc(t.at) + '</span><span class="tl-body">' +
            (who ? '<b>' + esc(who) + '</b> ' : '') + esc(t.doing) + '</span></div>';
        }).join('') + '</div>' : '') +
      (tr.after && tr.after.length ? '<div class="sub-label">后续</div>' + list(tr.after, 'dot-list') : '') +
      (tr.closing ? '<blockquote class="closing">' + esc(tr.closing) + '</blockquote>' : '') +
    '</section>';

    var cluesReview = '<section class="card"><div class="card-head"><h2>全部线索回顾</h2><span class="pill">' + script.clues.length + ' 条</span></div>' +
      (function () {
        var rounds = [];
        for (var r = 1; r <= Math.max(1, script.searchRounds || 1); r++) {
          var list = G().roundClues(script, r);
          if (!list.length) continue;
          rounds.push('<div class="sub-label">第 ' + r + ' 轮</div>' + revealedClueList(script, r));
        }
        return rounds.join('');
      })() +
    '</section>';

    var tools = '<div class="reveal-tools">' +
      '<button class="btn ghost" data-act="open-clues">' + svgIco('i-book') + ' 线索簿</button>' +
      '<button class="btn ghost" data-act="open-roles">' + svgIco('i-users') + ' 角色一览</button>' +
    '</div>';

    var actions = '<div class="action-bar">' +
      '<button class="btn ' + (isHost ? 'danger' : 'primary') + ' big full" data-act="leave-room">' +
        (isHost ? '解散房间并返回首页' : '离开房间，返回首页') + '</button>' +
    '</div>';

    return banner + truth + otherRolesCard(script, mySeat, true) + cluesReview + tools + actions;
  }

  function renderGame(resetScroll) {
    if (!app || !state || !state.phase) return;
    var script = getScriptOrNull();
    if (!script) {
      toast('剧本数据缺失，无法继续');
      return;
    }
    screen = 'game';
    setLobby(false);
    var info = G().stepInfo(state, script);
    var mySeat = N() && N().getSeat() !== null && N().getSeat() !== undefined ? N().getSeat() : 0;
    var isHost = N() ? N().isHost() : false;
    var stepKey = state.scriptId + ':' + state.step + ':' + (state.gameNo || 1);
    var stepChanged = stepKey !== lastStepKey;
    if (stepChanged) {
      lastStepKey = stepKey;
      votePick = '';
    }
    lastStepType = info.type;

    var body = '';
    if (info.type === 'reading') body = renderReading(script, info, mySeat, isHost);
    else if (info.type === 'search') body = renderSearch(script, info, mySeat, isHost);
    else if (info.type === 'discuss') body = renderDiscuss(script, info, mySeat, isHost);
    else if (info.type === 'vote') body = renderVote(script, info, mySeat, isHost);
    else body = renderReveal(script, info, mySeat, isHost);

    var y = window.scrollY;
    app.innerHTML = '<div class="game phase-' + info.type + '">' + topBar(script, info) + body + '</div>';
    if (resetScroll || stepChanged) window.scrollTo(0, 0);
    else window.scrollTo(0, y);
  }

  /* ============================================================
     弹层内容
     ============================================================ */

  function showRules() {
    openModal(
      '<div class="modal-head"><h3>玩法与规则</h3><button class="icon-btn" data-act="modal-close" aria-label="关闭">' + svgIco('i-close') + '</button></div>' +
      '<div class="modal-body rules-body">' +
        '<h4>一局怎么走</h4>' +
        '<ol class="chain-list">' +
          '<li><b>读本</b>：阅读案件背景与仅你可见的角色本，记住自己的时间线和秘密。</li>' +
          '<li><b>搜证</b>：每轮每人分到线索卡，点击翻看即可。翻牌只记录在本地浏览器，不发送网络请求。</li>' +
          '<li><b>讨论</b>：进入讨论后本轮全部线索自动公开，自由交换信息、核对时间线。</li>' +
          '<li><b>投票</b>：每人投一名最可疑的角色，可在揭晓前改票。</li>' +
          '<li><b>复盘</b>：揭晓真凶、投票结果、完整时间线与所有人的秘密。</li>' +
        '</ol>' +
        '<p class="search-note">情感还原本（如《没拆的那封信》）没有搜证与投票：读本后直接进入分享，再由房主推进到复盘。</p>' +
        '<h4>为什么搜证不卡</h4>' +
        '<p>全部剧本和线索静态打包在本地 JS 里；线索分配由随机种子确定性洗牌，各端算出的结果天然一致。只有「我准备好了」「投票」「房主推进阶段」才会同步状态。</p>' +
        '<h4>人数与剧本</h4>' +
        '<p>支持 3~6 人。等待室会按当前人数自动匹配同人数剧本；当前剧本人数与入座人数一致时房主才能开局。</p>' +
        '<h4>朋友局约定</h4>' +
        '<p>本游戏面向熟人自用。共享状态里不含真凶和真相，但源码中打包了全部剧本数据，请自觉不翻看别人的角色本与终局内容。</p>' +
      '</div>' +
      '<div class="modal-foot"><button class="btn primary full" data-act="modal-close">知道了</button></div>'
    );
  }

  function revealedRound() {
    if (!state) return 0;
    var script = getScriptOrNull();
    if (!script) return 0;
    var info = G().stepInfo(state, script);
    if (info.type === 'reading') return 0;
    if (info.type === 'search') return Math.max(0, info.round - 1);
    if (info.type === 'discuss') return info.round;
    return Math.max(1, script.searchRounds || 1);
  }

  function openCluesSheet() {
    var script = getScriptOrNull();
    if (!script) return;
    var maxRound = revealedRound();
    var inner = '';
    for (var r = 1; r <= maxRound; r++) {
      var list = G().roundClues(script, r);
      if (!list.length) continue;
      inner += '<div class="sheet-round"><h4>第 ' + r + ' 轮线索</h4>' + revealedClueList(script, r) + '</div>';
    }
    if (!inner) inner = '<div class="empty-hint">还没有公开的线索。进入讨论阶段后，本轮线索会自动出现在这里。</div>';
    closeModal();
    openSheet(
      '<div class="sheet-head"><h3>线索簿</h3><button class="icon-btn" data-act="sheet-close" aria-label="关闭">' + svgIco('i-close') + '</button></div>' +
      '<div class="sheet-body">' + inner + '</div>'
    );
  }

  function openRolesSheet() {
    var script = getScriptOrNull();
    if (!script) return;
    var mySeat = N() ? N().getSeat() : 0;
    var inner = (script.roles || []).map(function (r) {
      var mine = state && state.roles && state.roles[mySeat] === r.id;
      return '<article class="role-row' + (mine ? ' mine' : '') + '">' +
        '<div class="role-row-head"><strong>' + esc(r.name) + '</strong><span>' + esc(r.profession || '') + '</span>' + (mine ? '<em class="pill">你</em>' : '') + '</div>' +
        (r.desc ? '<p>' + esc(r.desc) + '</p>' : '') +
        (r.now ? '<div class="sub-label">现状</div>' + paras(r.now) : '') +
      '</article>';
    }).join('');
    closeModal();
    openSheet(
      '<div class="sheet-head"><h3>角色一览</h3><button class="icon-btn" data-act="sheet-close" aria-label="关闭">' + svgIco('i-close') + '</button></div>' +
      '<div class="sheet-body">' + inner + '</div>'
    );
  }

  function openMenu() {
    var script = getScriptOrNull();
    var isHost = N() && N().isHost();
    openModal(
      '<div class="modal-head"><h3>' + esc(script ? script.title : '菜单') + '</h3><button class="icon-btn" data-act="modal-close" aria-label="关闭">' + svgIco('i-close') + '</button></div>' +
      '<div class="menu-list">' +
        (G().isStory(script) ? '' : '<button class="menu-item" data-act="open-clues">' + svgIco('i-book') + '<span>线索簿</span><em>查看已公开线索</em></button>') +
        '<button class="menu-item" data-act="open-roles">' + svgIco('i-users') + '<span>角色一览</span><em>同场角色公开信息</em></button>' +
        '<button class="menu-item" data-act="show-rules">' + svgIco('i-help') + '<span>玩法与规则</span><em>阶段流程说明</em></button>' +
        '<button class="menu-item danger" data-act="leave-room">' + svgIco('i-exit') + '<span>' + (isHost ? '解散房间' : '离开房间') + '</span><em>' + (isHost ? '全员将回到首页' : '退出当前对局') + '</em></button>' +
      '</div>'
    );
  }

  function confirmLeave() {
    var isHost = N() && N().isHost();
    var playing = !!(state && state.phase);
    var title = isHost ? '解散房间？' : '离开房间？';
    var desc = isHost
      ? (playing ? '你是房主，离开后房间会立即解散，所有玩家都会回到首页。' : '离开后当前等待室会被关闭。')
      : (playing ? '离开后本局仍会继续，你的座位会标记为离席。' : '离开等待室后可以凭房号重新加入。');
    openModal(
      '<div class="modal-head"><h3>' + title + '</h3><button class="icon-btn" data-act="modal-close" aria-label="关闭">' + svgIco('i-close') + '</button></div>' +
      '<div class="modal-body"><p>' + desc + '</p></div>' +
      '<div class="modal-foot two"><button class="btn ghost" data-act="modal-close">再想想</button><button class="btn ' + (isHost ? 'danger' : 'primary') + '" data-act="confirm-leave">' + (isHost ? '确认解散' : '确认离开') + '</button></div>'
    );
  }

  /* ============================================================
     动作
     ============================================================ */

  async function copyCode() {
    var code = (waitingView && waitingView.code) || (N() && N().getRoomCode()) || '';
    if (!code) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(code);
        toast('房号 ' + code + ' 已复制');
        return;
      }
    } catch (e) {}
    try {
      var ta = document.createElement('textarea');
      ta.value = code;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      toast('房号 ' + code + ' 已复制');
    } catch (e2) {
      toast('复制失败，请手动记下房号 ' + code);
    }
  }

  function readName() {
    var el = $('mmName');
    var Gx = G();
    var n = el ? Gx.validateName(el.value) : '';
    if (!n) {
      toast('请输入 1~12 字昵称');
      if (el) el.focus();
      return '';
    }
    return n;
  }

  async function onCreate() {
    if (busy) return;
    var name = readName();
    if (!name) return;
    busy = true;
    try {
      var res = await N().createRoom({ name: name });
      if (res && res.code) toast('房间已创建：' + res.code);
      var view = N().getRoomView();
      if (view) renderWaiting(view);
    } catch (e) {
      toast(netErr(e, '创建房间失败，请重试'));
    } finally {
      busy = false;
    }
  }

  async function onJoin() {
    if (busy) return;
    var name = readName();
    if (!name) return;
    var codeEl = $('mmCode');
    var code = codeEl ? String(codeEl.value || '').replace(/\D/g, '') : '';
    if (!/^\d{4}$/.test(code)) {
      toast('请输入 4 位数字房间号');
      if (codeEl) codeEl.focus();
      return;
    }
    busy = true;
    try {
      await N().joinRoom({ code: code, name: name });
      var st = N().getStatus();
      if (st === 'waiting') {
        var view = N().getRoomView();
        if (view) renderWaiting(view);
      }
    } catch (e) {
      toast(netErr(e, '加入失败，请检查房号或网络'));
    } finally {
      busy = false;
    }
  }

  function netErr(e, fallback) {
    var msg = e && e.message ? String(e.message) : '';
    if (msg && /房间|昵称|房号|已满|进行中|结束/.test(msg)) return msg;
    return fallback;
  }

  function onPickScript(id) {
    var v = waitingView || N().getRoomView();
    if (!v || !v.isHost) return;
    if (v.pending && v.pending.scriptId === id) return;
    N().setWaiting({ scriptId: id });
  }

  async function onStart() {
    if (busy) return;
    var v = waitingView || N().getRoomView();
    if (!v || !v.isHost) return;
    if (!v.selected) {
      toast('请先选择适配当前人数的剧本');
      return;
    }
    if (!v.canStart) {
      toast('《' + v.selected.title + '》需要 ' + v.selected.players + ' 人，当前 ' + v.seats.length + ' 人');
      return;
    }
    busy = true;
    var names = v.seats.slice().sort(function (a, b) { return a.seatIndex - b.seatIndex; }).map(function (s) { return s.name; });
    var seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
    var next = G().createGameState(v.selected, names, seed, Date.now());
    state = next;
    screen = 'game';
    lastStepKey = '';
    renderGame(true);
    try {
      var ok = await N().startGame(next);
      if (!ok) {
        toast('开局失败，请检查网络后重试');
        state = null;
        screen = 'waiting';
        var vv = N().getRoomView();
        if (vv) renderWaiting(vv);
      }
    } catch (e) {
      toast('开局失败，请检查网络后重试');
      state = null;
      screen = 'waiting';
    } finally {
      busy = false;
    }
  }

  function onReady() {
    if (!state) return;
    var seat = N().getSeat();
    if (G().isReady(state, seat)) return;
    var next = G().markReady(state, seat, Date.now());
    state = next;
    renderGame(false);
    if (N().isHost()) return; // 房主动作本地暂存，advance 时一次推送
    N().pushState(next).catch(function () {});
  }

  function onFlip(id, round) {
    if (!state) return;
    round = Number(round) || (G().stepInfo(state, getScriptOrNull()).round || 1);
    setFlipped(round, id, !isFlipped(round, id));
    renderGame(false);
  }

  function onVoteSelect(id) {
    votePick = id;
    renderGame(false);
  }

  function onVoteConfirm() {
    if (!state || !votePick) return;
    var seat = N().getSeat();
    var next = G().submitVote(state, seat, votePick, Date.now());
    state = next;
    renderGame(false);
    if (N().isHost()) return;
    N().pushState(next).catch(function () {});
  }

  function onAdvance() {
    if (!state || !N().isHost()) return;
    var script = getScriptOrNull();
    if (!script) return;
    if (G().isFinalStep(state, script)) return;
    var next = G().advance(state);
    state = next;
    renderGame(true);
    N().pushState(next).catch(function () {});
  }

  function doLeave() {
    closeSheet();
    closeModal();
    if (N() && N().getRoomCode()) N().leave();
    resetToLanding();
  }

  function resetToLanding() {
    clearFlips();
    state = null;
    waitingView = null;
    screen = 'landing';
    lastStepKey = '';
    lastStepType = '';
    votePick = '';
    renderLanding();
  }

  function onRoomClosed(reason) {
    closeSheet();
    closeModal();
    resetToLanding();
    if (reason === 'host-left') toast('房主已解散房间');
    else if (reason === 'not-found') toast('房间不存在或已关闭');
    else if (reason === 'closed') toast('房间已结束');
  }

  function onPlayerLeft(info) {
    if (!info) return;
    toast((info.name || '有玩家') + ' 离开了房间');
  }

  function setNet(online, silent) {
    if (!offlineBanner) return;
    offlineBanner.hidden = !!online;
    if (!online) wasOffline = true;
    else if (wasOffline) {
      wasOffline = false;
      if (!silent) toast('网络已恢复');
    }
  }

  /* ============================================================
     联机 hooks 入口
     ============================================================ */

  function applyRemote(next, meta) {
    if (!next || !next.phase) return;
    if (screen === 'waiting' && N() && N().getStatus() === 'playing' && !state) {
      state = next;
      renderGame(true);
      return;
    }
    state = next;
    renderGame(false);
  }

  function applyLocalApplied(next, status) {
    if (!next || !next.phase) return;
    state = next;
    renderGame(false);
  }

  function getState() {
    return state;
  }

  /* ============================================================
     事件委托 / 启动
     ============================================================ */

  function onClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var el = t.closest('[data-act]');
    if (!el) return;
    var act = el.getAttribute('data-act');
    if (!act) return;

    if (act === 'modal-close') { closeModal(); return; }
    if (act === 'sheet-close') { closeSheet(); return; }

    if (act === 'show-rules') { closeModal(); showRules(); return; }
    if (act === 'create-room') { onCreate(); return; }
    if (act === 'join-room') { onJoin(); return; }
    if (act === 'copy-code') { copyCode(); return; }
    if (act === 'leave-room') { confirmLeave(); return; }
    if (act === 'confirm-leave') { doLeave(); return; }

    if (act === 'pick-script') { onPickScript(el.getAttribute('data-id')); return; }
    if (act === 'start-game') { onStart(); return; }
    if (act === 'ready') { onReady(); return; }
    if (act === 'flip-clue') { onFlip(el.getAttribute('data-id'), el.getAttribute('data-round')); return; }
    if (act === 'vote-select') { onVoteSelect(el.getAttribute('data-id')); return; }
    if (act === 'vote-confirm') { onVoteConfirm(); return; }
    if (act === 'advance') { onAdvance(); return; }
    if (act === 'open-menu') { openMenu(); return; }
    if (act === 'open-clues') { openCluesSheet(); return; }
    if (act === 'open-roles') { openRolesSheet(); return; }
  }

  function onKeydown(e) {
    if (e.key === 'Escape') {
      if (modalLayer && !modalLayer.hidden) closeModal();
      else if (sheetLayer && !sheetLayer.hidden) closeSheet();
    }
  }

  function init() {
    app = $('app');
    toastLayer = $('toastLayer');
    sheetLayer = $('sheetLayer');
    sheetPanel = $('sheetPanel');
    modalLayer = $('modalLayer');
    modalPanel = $('modalPanel');
    offlineBanner = $('offlineBanner');
    bootLoading = $('bootLoading');
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKeydown);
    renderLanding();
    showBoot(false);
  }

  window.MMR = {
    init: init,
    renderLanding: renderLanding,
    renderWaiting: renderWaiting,
    applyRemote: applyRemote,
    applyLocalApplied: applyLocalApplied,
    getState: getState,
    onRoomClosed: onRoomClosed,
    onPlayerLeft: onPlayerLeft,
    setNet: setNet,
    toast: toast
  };
})();
