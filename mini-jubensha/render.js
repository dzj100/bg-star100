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
  var URL_ROOM = '';
  var bootJoinUsed = false;
  var waitingRenderedKey = '';
  var waitSeatSig = '';
  var waitScriptSig = '';
  var waitSelSig = '';
  var waitFooterSig = '';
  var waitPickDirty = '';
  var backToRoomBusy = false;
  var reviewIdx = -1;
  var profileMap = {};
  var profileReqSig = '';
  var reportedRounds = {};
  var guestChosen = false;
  var pendingEntry = null;
  var authOpen = false;
  var authDraft = { username: '', password: '' };

  var GUEST_STATS_KEY = 'mini-jubensha-guest-stats';

  function G() { return window.MMG; }
  function N() { return window.MMN; }
  function S() { return window.MMJ_SCRIPTS || []; }
  function A() { return window.MMACCOUNT || (window.ONLINE_NET && window.ONLINE_NET.account) || null; }
  function accUser() {
    var a = A();
    return a && typeof a.getUser === 'function' ? a.getUser() : null;
  }
  function isLoggedIn() { return !!accUser(); }
  function normUser(u) { return String(u == null ? '' : u).trim().toLowerCase(); }

  function readGuestStats() {
    try {
      var v = JSON.parse(localStorage.getItem(GUEST_STATS_KEY) || 'null');
      if (v && typeof v === 'object') {
        return {
          games: Math.max(0, Number(v.games) || 0),
          wins: Math.max(0, Number(v.wins) || 0),
          rounds: Array.isArray(v.rounds) ? v.rounds.slice(-200) : []
        };
      }
    } catch (e) {}
    return { games: 0, wins: 0, rounds: [] };
  }

  function recordGuestResult(roundId, result) {
    var st = readGuestStats();
    if (st.rounds.indexOf(roundId) >= 0) return st;
    st.rounds.push(roundId);
    if (st.rounds.length > 200) st.rounds = st.rounds.slice(-200);
    st.games += 1;
    if (result === 'win') st.wins += 1;
    try { localStorage.setItem(GUEST_STATS_KEY, JSON.stringify(st)); } catch (e) {}
    return st;
  }

  function statLine(stats) {
    if (!stats || !stats.games) return '0场 · 新玩家';
    return stats.games + '场 · 胜率 ' + Math.round((stats.wins / stats.games) * 100) + '%';
  }

  function seatStatLabel(s) {
    if (!s || !s.user) return '游客';
    var u = normUser(s.user);
    var p = profileMap[u];
    if (!p) {
      var a = A();
      if (a && typeof a.getCachedProfile === 'function') p = a.getCachedProfile(u);
    }
    return p ? statLine(p) : '—';
  }

  function renderAccountBarHtml() {
    var u = accUser();
    if (u) {
      var p = profileMap[u.username] || (A() && A().getCachedProfile ? A().getCachedProfile(u.username) : null);
      return '<span class="account-who">账户 <b>' + esc(u.username) + '</b></span>' +
        '<span class="account-stat" id="landingAccStat">' + esc(p ? statLine(p) : '战绩同步中…') + '</span>' +
        '<button type="button" class="account-link" data-act="logout-account">退出</button>';
    }
    var gs = readGuestStats();
    return '<span class="account-who">当前：游客</span>' +
      '<span class="account-stat" id="landingAccStat">' + esc(gs.games ? '本机战绩 ' + statLine(gs) : '本机暂无战绩') + '</span>' +
      '<button type="button" class="account-link" data-act="open-auth">登录 / 注册</button>';
  }

  function updateLandingAccount() {
    var el = $('landingAccount');
    if (!el) return;
    el.innerHTML = renderAccountBarHtml();
    var u = accUser();
    if (u) loadSelfProfile(u.username);
  }

  function loadSelfProfile(username) {
    var u = normUser(username);
    if (!u) return;
    if (profileMap[u]) {
      var statEl = $('landingAccStat');
      if (statEl && screen === 'landing') statEl.textContent = statLine(profileMap[u]);
    }
    var a = A();
    if (!a || typeof a.fetchProfiles !== 'function') return;
    a.fetchProfiles([u]).then(function (map) {
      if (map && map[u]) {
        profileMap[u] = { games: map[u].games, wins: map[u].wins };
        var el = $('landingAccStat');
        if (el && screen === 'landing') el.textContent = statLine(profileMap[u]);
      }
    }, function () {});
  }

  function syncSeatProfiles(seats) {
    var names = [];
    (seats || []).forEach(function (s) {
      var u = s && s.user ? normUser(s.user) : '';
      if (u && names.indexOf(u) < 0) names.push(u);
    });
    if (!names.length) {
      profileReqSig = '';
      return;
    }
    var sig = names.slice().sort().join(',');
    if (sig === profileReqSig) return;
    profileReqSig = sig;
    var a = A();
    if (!a || typeof a.fetchProfiles !== 'function') return;
    a.fetchProfiles(names).then(function (map) {
      var changed = false;
      names.forEach(function (u) {
        var st = map && map[u];
        if (st) {
          var old = profileMap[u];
          if (!old || old.games !== st.games || old.wins !== st.wins) {
            profileMap[u] = { games: st.games, wins: st.wins };
            changed = true;
          }
        }
      });
      if (changed && screen === 'waiting' && waitingView) {
        waitSeatSig = '';
        patchWaiting(waitingView);
      }
    }, function () {
      if (profileReqSig === sig) profileReqSig = '';
    });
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

  function clearRoomQuery() {
    URL_ROOM = '';
    bootJoinUsed = true;
    try {
      if (window.location.search) window.history.replaceState(null, '', window.location.pathname);
    } catch (e) {}
  }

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
    if (authOpen) {
      authOpen = false;
      pendingEntry = null;
    }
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

  function closeJoinSheetIfOpen() {
    if (sheetLayer && !sheetLayer.hidden && sheetPanel && sheetPanel.querySelector('#mmCode')) closeSheet();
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
    reviewIdx = -1;
    lastStepKey = '';
    lastStepType = '';
    clearFlips();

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
            '<div class="hero-teaser">' + svgUse('mj-book', '0 0 100 80') + '<b>' + S().length + ' 本短本</b><span>3~6 人可选</span></div>' +
            '<div class="hero-teaser">' + svgUse('mj-magnifier', '0 0 80 80') + '<b>线索搜证</b><span>自选公开或隐藏</span></div>' +
            '<div class="hero-teaser">' + svgUse('mj-envelope', '0 0 100 80') + '<b>情感还原</b><span>不止推凶</span></div>' +
          '</div>' +
        '</section>' +
        '<div class="account-bar" id="landingAccount">' + renderAccountBarHtml() + '</div>' +
        '<div class="landing-actions">' +
          '<button class="btn primary big full" data-act="open-create">' + svgIco('i-arrow') + '创建房间</button>' +
          '<button class="btn ghost big full" data-act="open-join">' + svgIco('i-users') + '加入房间</button>' +
        '</div>' +
        '<div class="landing-strip" aria-hidden="true">' +
          svgUse('mj-book', '0 0 100 80', 'ls-book') +
          '<span class="ls-line"></span>' +
          svgUse('mj-lamp', '0 0 80 110', 'ls-lamp') +
          svgUse('mj-envelope', '0 0 100 80', 'ls-env') +
          '<span class="ls-line"></span>' +
          svgUse('mj-magnifier', '0 0 80 80', 'ls-glass') +
        '</div>' +
        '<footer class="landing-foot">朋友组局自用 · 线索在真相之前请自觉选择公开噢</footer>' +
        '<div class="credit">@imStar100</div>' +
      '</div>';
    window.scrollTo(0, 0);
    if (isLoggedIn()) loadSelfProfile(accUser().username);
    if (URL_ROOM && !bootJoinUsed) {
      bootJoinUsed = true;
      setTimeout(function () {
        if (screen !== 'landing' || state || waitingView) return;
        if (sheetLayer && !sheetLayer.hidden) return;
        if (modalLayer && !modalLayer.hidden) return;
        requestEntry('join', URL_ROOM);
      }, 160);
    }
  }

  /* ============================================================
     等待室
     ============================================================ */

  function waitingSeatsHtml(view, mySeat) {
    var seats = (view.seats || []).slice().sort(function (a, b) {
      return (Number(a.seatIndex) || 0) - (Number(b.seatIndex) || 0);
    });
    return seats.map(function (s) {
      var i = Number(s.seatIndex) || 0;
      var host = i === 0;
      var me = i === mySeat;
      var color = SEAT_COLORS[i % SEAT_COLORS.length];
      var stat = seatStatLabel(s);
      return '<div class="seat filled' + (host ? ' host' : '') + (me ? ' is-me' : '') + '" style="--seat:' + color + '">' +
        '<div class="seat-ticket">' + svgUse('mj-ticket', '0 0 84 104') + '<span class="seat-bib-no">' + (i + 1) + '</span></div>' +
        '<div class="seat-info">' +
          '<span class="seat-no">' + (host ? '房主' : '座位 ' + (i + 1)) + '</span>' +
          '<span class="seat-name">' + esc(s.name) + (me ? '<em>我</em>' : '') + '</span>' +
          '<span class="seat-meta">' +
            '<span class="seat-state' + (host ? ' host' : '') + '">' + svgIco(host ? 'i-crown' : 'i-check') + (host ? '已就位' : '已入座') + '</span>' +
            '<span class="seat-stat' + (s.user ? '' : ' guest') + '">' + esc(stat) + '</span>' +
          '</span>' +
        '</div>' +
        '</div>';
    }).join('');
  }

  function waitingScriptListHtml(view) {
    var count = (view.seats || []).length;
    var compat = view.compatible || [];
    if (!compat.length) {
      return '<div class="empty-hint">' +
        '<div class="empty-owl">' + svgUse('mj-owl', '0 0 120 120') + '</div>' +
        '<p>当前 ' + count + ' 人，暂无适配剧本。3~6 人成局，等待更多朋友加入吧。</p>' +
        '</div>';
    }
    return '<div class="pick-list">' + compat.map(function (s) {
      var active = view.selected && view.selected.id === s.id;
      return '<button class="pick-card' + (active ? ' active' : '') + (G().isStory(s) ? ' is-story' : '') + '" data-act="pick-script" data-id="' + esc(s.id) + '"' + (view.isHost ? '' : ' disabled') + '>' +
        '<span class="pick-main"><strong>' + esc(s.title) + '</strong><em>' + esc(s.duration) + ' · ' + esc(s.difficulty) + '</em></span>' +
        '<span class="pick-cat">' + esc(s.category || '') + '</span>' +
        '</button>';
    }).join('') + '</div>';
  }

  function waitingSelHtml(view) {
    var sel = view.selected;
    if (!sel) {
      return '<div class="empty-hint">' + (view.isHost ? '请选择一个适配当前人数的剧本。' : '等待房主选择剧本…') + '</div>';
    }
    var src = sel.source || {};
    return '<div class="sel-detail">' +
      '<div class="sel-label">案卷摘要</div>' +
      '<p>' + esc(sel.description || '') + '</p>' +
      (sel.story && sel.story.victim ? '<div class="show-meta">' + esc(sel.story.victim) + '</div>' : '') +
      '<div class="sel-src">来源：' + esc(src.author || '未知') + (src.license ? ' · ' + esc(src.license) : '') + '</div>' +
      '</div>';
  }

  function waitingStartHint(view) {
    var count = (view.seats || []).length;
    var sel = view.selected;
    var need = sel ? sel.players : (count >= 3 && count <= 6 ? count : 0);
    if (view.isHost) {
      if (view.canStart) return '人数与剧本匹配，可以开始对局';
      if (!sel) return need ? '正在为 ' + count + ' 人匹配剧本…' : '需要 3~6 人才能开始';
      return '《' + sel.title + '》需要 ' + sel.players + ' 人，当前 ' + count + ' 人';
    }
    return (view.canStart || (sel && sel.players === count)) ? '等待房主开始对局…' : '等待房主选本 / 等人齐…';
  }

  function waitingFooterHtml(view, hint) {
    if (view.isHost) {
      return '<p class="hint">' + svgIco(view.canStart ? 'i-check' : 'i-users') + '<span>' + esc(hint) + '</span></p>' +
        '<button class="btn primary big full" data-act="start-game"' + (view.canStart ? '' : ' disabled') + '>' + svgIco('i-arrow') + '开始对局</button>';
    }
    return '<div class="waiting-pulse"><span class="wait-owl">' + svgUse('mj-owl', '0 0 120 120') + '</span><span>' + esc(hint) + '</span></div>';
  }

  function patchWaiting(view) {
    var seats = view.seats || [];
    var count = seats.length;
    var mySeat = typeof view.seat === 'number' ? view.seat : -1;

    syncSeatProfiles(seats);
    var seatSig = seats.map(function (s) {
      return s.seatIndex + ':' + s.name + ':' + (s.user || '') + ':' + seatStatLabel(s);
    }).sort().join(',');
    if (seatSig !== waitSeatSig) {
      waitSeatSig = seatSig;
      var seatCountEl = $('waitSeatCount');
      if (seatCountEl) seatCountEl.textContent = count + ' / 6';
      var seatGrid = $('waitSeatGrid');
      if (seatGrid) seatGrid.innerHTML = waitingSeatsHtml(view, mySeat);
      var seatHintEl = $('waitSeatHint');
      if (seatHintEl) {
        seatHintEl.textContent = count >= 6
          ? '已满 6 人，可以开始对局'
          : (count >= 3 ? '当前 ' + count + ' 人，可开局，最多 6 人' : '还差 ' + (3 - count) + ' 人可开局（3~6 人）');
      }
    }

    var compat = view.compatible || [];
    var selId = view.selected ? view.selected.id : '';
    var compatSig = (view.isHost ? 1 : 0) + '|' + count + '|' + compat.map(function (s) { return s.id + ':' + s.players; }).join(',');
    if (compatSig !== waitScriptSig) {
      waitScriptSig = compatSig;
      var scriptCountEl = $('waitScriptCount');
      if (scriptCountEl) scriptCountEl.textContent = count + ' 人本';
      var listEl = $('waitScriptList');
      if (listEl) listEl.innerHTML = waitingScriptListHtml(view);
    } else if (app) {
      var cards = app.querySelectorAll('#waitScriptList .pick-card');
      for (var i = 0; i < cards.length; i++) {
        cards[i].classList.toggle('active', cards[i].getAttribute('data-id') === selId);
      }
    }

    var selSig = selId + '|' + count;
    if (selSig !== waitSelSig) {
      waitSelSig = selSig;
      var selEl = $('waitSelDetail');
      if (selEl) selEl.innerHTML = waitingSelHtml(view);
    }

    var hint = waitingStartHint(view);
    var footerSig = (view.isHost ? 1 : 0) + '|' + (view.canStart ? 1 : 0) + '|' + hint;
    if (footerSig !== waitFooterSig) {
      waitFooterSig = footerSig;
      var footerEl = $('waitFooter');
      if (footerEl) footerEl.innerHTML = waitingFooterHtml(view, hint);
    }
  }

  function renderWaiting(view) {
    if (!view) return;
    if (screen === 'game' && state && state.phase && view.status !== 'waiting') return;
    if (screen === 'game' && state && state.phase) {
      closeModal();
      closeSheet();
      clearFlips();
      backToRoomBusy = false;
    }
    setLobby(true);

    if (waitPickDirty) {
      if (view.pending && view.pending.scriptId === waitPickDirty) {
        waitPickDirty = '';
      } else {
        var pick = G() && G().getScript ? G().getScript(waitPickDirty) : null;
        var pickCount = (view.seats || []).length;
        if (pick && pick.players === pickCount) {
          view.pending = { scriptId: waitPickDirty };
          view.selected = pick;
          view.canStart = !!(view.isHost && pickCount >= 3 && pickCount <= 6);
        } else {
          waitPickDirty = '';
        }
      }
    }

    waitingView = view;
    state = null;
    votePick = '';
    reviewIdx = -1;
    lastStepKey = '';
    lastStepType = '';
    if (!app) return;
    closeJoinSheetIfOpen();

    var mySeat = typeof view.seat === 'number' ? view.seat : -1;
    var roomKey = String(view.code || '') + '|' + mySeat + '|' + (view.isHost ? 1 : 0);
    var reuse = screen === 'waiting' && waitingRenderedKey === roomKey && !!app.querySelector('.waiting');
    screen = 'waiting';

    if (!reuse) {
      waitingRenderedKey = roomKey;
      waitSeatSig = '';
      waitScriptSig = '';
      waitSelSig = '';
      waitFooterSig = '';
      app.innerHTML =
        '<div class="waiting">' +
          '<header class="w-top">' +
            '<button class="icon-btn" data-act="leave-room" aria-label="离开房间">' + svgIco('i-exit') + '<span>离开</span></button>' +
            '<div class="w-title"><span class="eyebrow">CASE ROOM</span><h1>等待入席</h1></div>' +
            '<button class="icon-btn" data-act="show-rules" aria-label="玩法与规则">' + svgIco('i-help') + '<span>规则</span></button>' +
          '</header>' +
          '<section class="card code-card room-card">' +
            '<div class="room-top"><span class="eyebrow">案卷房间号</span><span class="room-live"><i class="net-dot"></i>等待中</span></div>' +
            '<div class="code-row"><span class="code-big">' + esc(view.code) + '</span></div>' +
            '<button type="button" class="invite-line" data-act="copy-invite" aria-label="复制邀请链接">' +
              svgIco('i-link') + '<span class="invite-url">' + esc(inviteURL(view.code)) + '</span>' +
            '</button>' +
            '<p>复制链接发给朋友，打开即可直接加入房间</p>' +
            '<div class="room-actions">' +
              '<button class="btn primary" data-act="copy-invite">' + svgIco('i-link') + '复制链接</button>' +
              '<button class="btn ghost" data-act="share-invite">' + svgIco('i-share') + '分享邀请</button>' +
            '</div>' +
            '<div class="room-stamp" aria-hidden="true">' + svgUse('mj-stamp', '0 0 140 140') + '</div>' +
          '</section>' +
          '<section class="card">' +
            '<div class="card-head"><h2>入座玩家</h2><span class="count-badge" id="waitSeatCount"></span></div>' +
            '<div class="seat-grid" id="waitSeatGrid"></div>' +
            '<p class="seat-hint" id="waitSeatHint"></p>' +
          '</section>' +
          '<section class="card">' +
            '<div class="card-head"><h2>选择剧本</h2><span class="count-badge" id="waitScriptCount"></span></div>' +
            '<div id="waitScriptList"></div>' +
            '<div id="waitSelDetail"></div>' +
          '</section>' +
          '<div class="w-actions" id="waitFooter"></div>' +
        '</div>';
      window.scrollTo(0, 0);
    }
    patchWaiting(view);
  }

  /* ============================================================
     对局
     ============================================================ */

  function getScriptOrNull() {
    if (!state) return null;
    return G().getScript(state.scriptId);
  }

  function topBar(script, info, claiming, review) {
    var flow = G().flowOf(script);
    var idx = Math.max(0, Math.min(flow.length - 1, Number(state.step) || 0));
    var reviewing = review >= 0;
    var chips = flow.map(function (f, i) {
      var canOpen = !claiming && ((i === 0 && idx > 0) || (f.type === 'search' && i < idx));
      var cls = '';
      if (reviewing) cls = i === review ? 'cur' : (i === idx ? 'resume' : (i < idx ? 'done' : ''));
      else cls = i < idx ? 'done' : (i === idx ? 'cur' : '');
      var label = claiming && i === 0 ? '认领角色' : f.label;
      var text = esc(label) + (f.round ? ' ' + f.round : '');
      if (reviewing && i === idx) {
        return '<button type="button" class="step-chip chip-btn ' + cls + '" data-act="resume-phase" aria-label="返回当前阶段">' + text + '</button>';
      }
      if (canOpen && i === 0) {
        return '<button type="button" class="step-chip chip-btn ' + cls + '" data-act="back-to-read" aria-label="回看读本">' + text + '</button>';
      }
      if (canOpen) {
        var aria = '回看' + f.label + (f.round ? ' ' + f.round : '');
        return '<button type="button" class="step-chip chip-btn ' + cls + '" data-act="review-step" data-idx="' + i + '" aria-label="' + esc(aria) + '">' + text + '</button>';
      }
      return '<span class="step-chip ' + cls + '">' + text + '</span>';
    }).join('');
    var phaseLabel = info.label + (info.round ? ' ' + info.round : '');
    var reviewStep = reviewing ? flow[review] : null;
    var reviewLabel = reviewStep ? (reviewStep.label + (reviewStep.round ? ' ' + reviewStep.round : '')) : '';
    var sub = claiming ? '角色认领'
      : (reviewing ? '回看' + reviewLabel + ' · 返回' + phaseLabel : (info.label + ' · ' + (idx + 1) + '/' + flow.length));
    return '<header class="g-top">' +
      '<div class="g-top-row">' +
        '<button class="icon-btn" data-act="open-menu" aria-label="菜单">' + svgIco('i-menu') + '</button>' +
        '<div class="g-title"><strong>' + esc(script.title) + '</strong><span>' + esc(sub) + '</span></div>' +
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

  function renderClaiming(script, info, mySeat, isHost) {
    var view = G().getClaimView(state, script, mySeat);
    if (!view) return '';
    var cards = view.roles.map(function (r) {
      var cls = 'claim-card' + (r.mine ? ' mine' : '') + (r.claimedBy && !r.mine ? ' taken' : '');
      var stateText = r.mine
        ? '你已认领 · 点击取消'
        : (r.claimedBy ? esc(r.claimedBy.name) + ' 已认领' : (view.myRoleId ? '点击改认领' : '点击认领'));
      var tags = [r.gender, r.age ? r.age + ' 岁' : '', r.profession].filter(Boolean).join(' · ');
      return '<button type="button" class="' + cls + '" data-act="claim-role" data-id="' + esc(r.id) + '"' + (r.canClaim ? '' : ' disabled') + '>' +
        '<span class="claim-head"><strong>' + esc(r.name) + '</strong>' + (tags ? '<em>' + esc(tags) + '</em>' : '') + '</span>' +
        (r.desc ? '<span class="claim-desc">' + esc(r.desc) + '</span>' : '') +
        '<span class="claim-state' + (r.mine ? ' mine' : (r.claimedBy ? ' taken' : '')) + '">' + stateText + '</span>' +
      '</button>';
    }).join('');
    var mineText = view.myRoleName ? '你已认领：' + view.myRoleName : '你还没有认领角色';
    var all = view.allClaimed;
    var hint;
    if (isHost) hint = all ? '全部角色已认领，可以开始读本' : (view.myRoleId ? '等待其他玩家认领角色' : '请先点击一个角色完成认领');
    else hint = all ? '全部角色已认领，等待房主开始读本…' : (view.myRoleId ? '已认领角色，等待其他玩家认领…' : '请先点击一个角色完成认领');
    var actions = '<div class="action-bar claiming-actions">' +
      '<div class="ab-row"><span class="ready-count">已认领 ' + view.claimedCount + ' / ' + view.total + '</span><span class="claim-mine">' + esc(mineText) + '</span></div>' +
      (isHost
        ? '<button class="btn primary big full" data-act="start-reading"' + (all ? '' : ' disabled') + '>' + svgIco('i-arrow') + '开始读本</button>'
        : '') +
      '<div class="ab-hint">' + esc(hint) + '</div>' +
    '</div>';
    return '<section class="card claiming-card">' +
      '<div class="card-head"><h2>认领角色</h2><span class="count-badge">' + view.claimedCount + ' / ' + view.total + '</span></div>' +
      '<p class="search-note">点击角色卡认领；点击自己已认领的角色可取消认领。全部认领后由房主开始读本。</p>' +
      '<div class="claim-grid">' + cards + '</div>' +
    '</section>' + actions;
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

  function renderReadingReview(script, info, mySeat) {
    var body = storyCard(script) + myRoleCard(script, mySeat) + otherRolesCard(script, mySeat, false);
    var phaseLabel = info.label + (info.round ? ' ' + info.round : '');
    var actions = '<div class="action-bar">' +
      '<button class="btn primary big full" data-act="resume-phase">返回当前阶段 · ' + esc(phaseLabel) + '</button>' +
      '<div class="ab-hint">正在回看读本，不影响当前进度</div>' +
    '</div>';
    return body + actions;
  }

  function renderSearchReview(script, step, mySeat, actualInfo) {
    var round = Number(step && step.round) || 1;
    var view = G().getSearchView(state, script, mySeat, round);
    if (!view) return renderReadingReview(script, actualInfo, mySeat);
    var isDeal = view.mode === 'deal';
    var canToggle = actualInfo && actualInfo.type === 'discuss';
    var flips = flippedSet(round);
    var cards = (view.cards || []).map(function (c) {
      var cc = Object.assign({ _round: round }, c);
      var card = clueCardHtml(cc, !!flips[c.clueId], c.owner);
      if (!isDeal) return card;
      return '<div class="clue-card-wrap' + (c.isPublic ? ' is-public' : '') + '">' + card +
        '<div class="clue-card-bar">' +
          '<span class="clue-state ' + (c.isPublic ? 'public' : 'private') + '">' + (c.isPublic ? '已公开 · 全场可见' : '暂不公开 · 仅你可见') + '</span>' +
          (canToggle
            ? '<button class="clue-toggle' + (c.isPublic ? ' on' : '') + '" data-act="toggle-clue" data-id="' + esc(c.clueId) + '" data-round="' + esc(round) + '" data-on="' + (c.isPublic ? '0' : '1') + '">' + (c.isPublic ? '暂不公开' : '公开给全场') + '</button>'
            : '') +
        '</div>' +
      '</div>';
    }).join('');
    var openBlock = isDeal && view.openCards && view.openCards.length
      ? '<div class="sub-label">队友已公开线索（' + view.openCards.length + '）</div>' +
        visibleClueListHtml(view.openCards, { listClass: 'public-clue-list' })
      : '';
    var phaseLabel = actualInfo.label + (actualInfo.round ? ' ' + actualInfo.round : '');
    var actions = '<div class="action-bar">' +
      '<button class="btn primary big full" data-act="resume-phase">返回当前阶段 · ' + esc(phaseLabel) + '</button>' +
      '<div class="ab-hint">正在回看' + esc(view.labels) + '搜证，不影响当前进度</div>' +
    '</div>';
    return '<section class="card search-card search-review">' +
      '<div class="card-head"><h2>' + esc(view.labels) + ' · ' + (view.mode === 'public' ? '公开线索' : '搜证') + '（回看）</h2>' +
        '<span class="count-badge">' + view.total + ' 条</span></div>' +
      '<p class="search-note">' + (isDeal
        ? '回看时仍只显示你拿到的线索与队友已公开的线索；翻牌只记录在本地。'
        : '本轮线索当时已全部公开，点击卡片可再次翻看。') + '</p>' +
      '<div class="clue-grid">' + (cards || '<div class="empty-hint">本轮没有线索卡</div>') + '</div>' +
      openBlock +
    '</section>' + actions;
  }

  function clueCardHtml(c, flipped, owner) {
    return '<button class="clue-card' + (flipped ? ' flipped' : '') + '" data-act="flip-clue" data-id="' + esc(c.clueId) + '" data-round="' + esc(c._round) + '">' +
      '<span class="clue-loc">' + esc(c.location || '现场') + '</span>' +
      (flipped
        ? '<span class="clue-title">' + esc(c.title) + '</span><span class="clue-text">' + esc(c.text) + '</span><span class="clue-foot">点击合上</span>'
        : '<span class="clue-back-title">线索 ' + (owner ? '· 你负责' : '') + '</span><span class="clue-back-hint">点击翻看（翻牌仅本地记录）</span>') +
    '</button>';
  }

  function clueRowHtml(c, opts) {
    opts = opts || {};
    var cls = 'clue-row' + (opts.mine ? ' mine' : '') + (opts.showState && !opts.isPublic ? ' is-private' : '');
    var ownerTag = opts.showState && opts.isPublic && !opts.mine && c.ownerName
      ? '<span class="clue-owner">' + esc(c.ownerName) + ' 公开</span>' : '';
    var flag = '';
    if (opts.showState) {
      flag = opts.isPublic
        ? '<em class="clue-flag public">已公开</em>'
        : '<em class="clue-flag private">仅你可见</em>';
    }
    var toggle = '';
    if (opts.allowToggle && opts.mine) {
      var r = opts.round || c.round || 1;
      toggle = '<div class="clue-row-foot"><button class="clue-toggle' + (opts.isPublic ? ' on' : '') + '" data-act="toggle-clue" data-id="' + esc(c.clueId) + '" data-round="' + esc(r) + '" data-on="' + (opts.isPublic ? '0' : '1') + '">' +
        (opts.isPublic ? '暂不公开' : '公开给全场') + '</button></div>';
    }
    return '<article class="' + cls + '">' +
      '<div class="clue-row-head"><span class="clue-loc">' + esc(c.location || '现场') + '</span><strong>' + esc(c.title) + '</strong>' + ownerTag + flag + '</div>' +
      '<p>' + esc(c.text) + '</p>' +
      toggle +
    '</article>';
  }

  function visibleClueListHtml(items, opts) {
    opts = opts || {};
    return '<div class="clue-list' + (opts.listClass ? ' ' + opts.listClass : '') + '">' + (items || []).map(function (item) {
      return clueRowHtml(item, {
        mine: item.mine,
        isPublic: item.isPublic,
        showState: true,
        allowToggle: !!opts.allowToggle,
        round: item.round
      });
    }).join('') + '</div>';
  }

  function revealedClueList(script, round) {
    return '<div class="clue-list revealed-clue-list">' + G().roundClues(script, round).map(function (c) {
      return clueRowHtml({ clueId: c.id, title: c.title, location: c.location, text: c.text, round: round }, {});
    }).join('') + '</div>';
  }

  function renderSearch(script, info, mySeat, isHost) {
    var view = G().getSearchView(state, script, mySeat);
    if (!view) return '';
    var isDeal = view.mode === 'deal';
    var flips = flippedSet(view.round);
    var cards = (view.cards || []).map(function (c) {
      var cc = Object.assign({ _round: view.round }, c);
      var card = clueCardHtml(cc, !!flips[c.clueId], c.owner);
      if (!isDeal) return card;
      return '<div class="clue-card-wrap' + (c.isPublic ? ' is-public' : '') + '">' + card +
        '<div class="clue-card-bar">' +
          '<span class="clue-state ' + (c.isPublic ? 'public' : 'private') + '">' + (c.isPublic ? '已公开 · 全场可见' : '暂不公开 · 仅你可见') + '</span>' +
          '<button class="clue-toggle' + (c.isPublic ? ' on' : '') + '" data-act="toggle-clue" data-id="' + esc(c.clueId) + '" data-round="' + esc(view.round) + '" data-on="' + (c.isPublic ? '0' : '1') + '">' + (c.isPublic ? '暂不公开' : '公开给全场') + '</button>' +
        '</div>' +
      '</div>';
    }).join('');
    var flippedCount = (view.cards || []).filter(function (c) { return !!flips[c.clueId]; }).length;
    var ready = view.myReady;
    var actions = '<div class="action-bar">' +
      '<div class="ab-row"><span class="ready-count">已翻 ' + flippedCount + ' / ' + (view.cards || []).length + ' · 就绪 ' + view.readyCount + ' / ' + view.activeCount + '</span>' +
      (ready
        ? '<button class="btn done" disabled>' + svgIco('i-check') + ' 已翻完</button>'
        : '<button class="btn primary" data-act="ready">我翻完了</button>') +
      '</div>' +
      (isHost
        ? '<button class="btn ' + (view.allReady ? 'primary' : 'ghost') + ' big full" data-act="advance">' +
            esc(view.allReady ? '进入讨论' : '不等了，进入讨论（' + view.readyCount + '/' + view.activeCount + '）') + '</button>'
        : '<div class="ab-hint">房主进入讨论后自由交流；暂不公开的线索仍只有持有者可见</div>') +
    '</div>';
    var openBlock = isDeal && view.openCards && view.openCards.length
      ? '<div class="sub-label">队友已公开线索（' + view.openCards.length + '）</div>' +
        visibleClueListHtml(view.openCards, { listClass: 'public-clue-list' })
      : '';
    var notes = [];
    if (isDeal) {
      if (view.privateOthersCount > 0) notes.push('其他玩家手中还有 ' + view.privateOthersCount + ' 条暂不公开线索，只有持有的玩家能看到');
      if (view.openCards && view.openCards.length) notes.push('已公开的 ' + view.openCards.length + ' 条可在上方查看');
    }
    var others = notes.length ? '<p class="search-note">' + notes.join('；') + '。</p>' : '';
    return '<section class="card search-card">' +
      '<div class="card-head"><h2>' + esc(view.labels) + ' · ' + (view.mode === 'public' ? '公开线索' : '搜证') + '</h2>' +
        '<span class="count-badge">' + view.total + ' 条</span></div>' +
      '<p class="search-note">' + (view.mode === 'public'
        ? '本轮线索当场全部公开，点击卡片翻看即可；翻牌只记录在本地，不请求网络。'
        : '本轮按座位分配线索，默认只有持有者可见。你可以选择公开给全场，或暂不公开；公开状态会同步给其他玩家，翻牌只记在本地。') + '</p>' +
      '<div class="clue-grid">' + (cards || '<div class="empty-hint">本轮没有线索卡</div>') + '</div>' +
      openBlock +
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
    var roundView = G().getRoundCluesForSeat(state, script, round, mySeat);
    var pubList = roundView.publicCards || [];
    var privList = roundView.privateMine || [];
    var pubBlock = '<div class="sub-label">本轮已公开线索（' + pubList.length + '）</div>' +
      (pubList.length
        ? visibleClueListHtml(pubList, { allowToggle: true, listClass: 'public-clue-list' })
        : '<div class="empty-hint">本轮暂时没有公开的线索；持有者可在「搜证」页或下方把自己的线索公开给全场。</div>');
    var privBlock = privList.length
      ? '<div class="sub-label">你暂未公开的线索（仅你可见）</div>' +
        visibleClueListHtml(privList, { allowToggle: true, listClass: 'private-clue-list' })
      : '';
    var discussNote = G().isPublicMode(script)
      ? '本轮线索全部公开。结合各自的角色本交换信息、互相质询，讨论完由房主推进。'
      : '本轮线索由持有者决定是否公开：已公开的大家都能看，暂不公开的仍只有持有者可见；讨论中也可随时调整公开状态，复盘时全部线索公开。讨论完由房主推进。';
    return '<section class="card discuss-card">' +
      '<div class="card-head"><h2>第 ' + round + ' 轮 · 讨论</h2><span class="pill">自由讨论</span></div>' +
      '<p class="search-note">' + discussNote + '</p>' +
      pubBlock +
      privBlock +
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
      (isHost
        ? '<button class="btn primary big full" data-act="back-to-room">回到房间</button>' +
          '<button class="btn danger big full" data-act="leave-room">解散房间</button>'
        : '<button class="btn primary big full" data-act="leave-room">离开房间，返回首页</button>') +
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
      (isHost
        ? '<button class="btn primary big full" data-act="back-to-room">回到房间</button>' +
          '<button class="btn danger big full" data-act="leave-room">解散房间</button>'
        : '<button class="btn primary big full" data-act="leave-room">离开房间，返回首页</button>') +
    '</div>';

    return banner + truth + otherRolesCard(script, mySeat, true) + cluesReview + tools + actions;
  }

  function noteRevealResult(script, info, mySeat) {
    if (!state || !script || !info || info.type !== 'reveal') return;
    if (G().isStory(script)) return;
    var startedAt = Number(state.startedAt) || 0;
    if (!startedAt) return;
    var code = (N() && N().getRoomCode && N().getRoomCode()) || '';
    if (!code) return;
    var roundId = code + ':' + startedAt;
    if (reportedRounds[roundId]) return;
    var res = G().resultInfo(state, script);
    if (!res || !res.voters) return;
    var me = null;
    for (var i = 0; i < res.voters.length; i++) {
      if (res.voters[i].seat === mySeat) { me = res.voters[i]; break; }
    }
    if (!me) return;
    reportedRounds[roundId] = true;
    var result = me.win ? 'win' : 'lose';
    var u = accUser();
    var a = A();
    if (u && a && typeof a.recordResult === 'function') {
      a.recordResult(roundId, result).then(function (r) {
        if (r && r.stats) {
          var key = normUser(u.username);
          profileMap[key] = { games: r.stats.games, wins: r.stats.wins };
          profileReqSig = '';
          if (screen === 'waiting' && waitingView) {
            waitSeatSig = '';
            patchWaiting(waitingView);
          }
        }
      }, function () {});
    } else {
      recordGuestResult(roundId, result);
    }
  }

  function renderGame(resetScroll) {
    if (!app || !state || !state.phase) return;
    var script = getScriptOrNull();
    if (!script) {
      toast('剧本数据缺失，无法继续');
      return;
    }
    closeJoinSheetIfOpen();
    screen = 'game';
    setLobby(false);
    var info = G().stepInfo(state, script);
    var mySeat = N() && N().getSeat() !== null && N().getSeat() !== undefined ? N().getSeat() : 0;
    var isHost = N() ? N().isHost() : false;
    noteRevealResult(script, info, mySeat);
    var stepKey = state.scriptId + ':' + state.step + ':' + (state.gameNo || 1) + ':' + (G().isClaiming(state) ? 'claim' : 'play');
    var stepChanged = stepKey !== lastStepKey;
    if (stepChanged) {
      lastStepKey = stepKey;
      votePick = '';
      reviewIdx = -1;
    }
    lastStepType = info.type;

    var claiming = G().isClaiming(state);
    var flow = G().flowOf(script);
    var curIdx = Math.max(0, Math.min(flow.length - 1, Number(state.step) || 0));
    var review = reviewIdx;
    if (review >= 0) {
      var rStep = flow[review];
      var rOk = !claiming && info.type !== 'reading' && review < curIdx && rStep
        && (review === 0 || rStep.type === 'search');
      if (!rOk) { review = -1; reviewIdx = -1; }
    }
    var body = '';
    if (claiming) body = renderClaiming(script, info, mySeat, isHost);
    else if (review === 0) body = renderReadingReview(script, info, mySeat);
    else if (review > 0) body = renderSearchReview(script, flow[review], mySeat, info);
    else if (info.type === 'reading') body = renderReading(script, info, mySeat, isHost);
    else if (info.type === 'search') body = renderSearch(script, info, mySeat, isHost);
    else if (info.type === 'discuss') body = renderDiscuss(script, info, mySeat, isHost);
    else if (info.type === 'vote') body = renderVote(script, info, mySeat, isHost);
    else body = renderReveal(script, info, mySeat, isHost);

    var y = window.scrollY;
    app.innerHTML = '<div class="game phase-' + (claiming ? 'claiming' : info.type) + '">' + topBar(script, info, claiming, review) + body + '</div>';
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
          '<li><b>认领角色</b>：开局展示本局全部角色，每人自行点击认领一个角色；点击自己已认领的角色可取消认领，全部认领后由房主开始读本。</li>' +
          '<li><b>读本</b>：阅读案件背景与仅你可见的角色本，记住自己的时间线和秘密。</li>' +
          '<li><b>搜证</b>：每轮每人分到线索卡，点开自己的卡片查看。线索默认仅自己可见，可随时选择公开给全场或暂不公开；翻牌只记录在本地。</li>' +
          '<li><b>讨论</b>：已公开的线索全员可看，暂不公开的仍只有持有的玩家能看到；搜证和讨论阶段都可调整公开状态，复盘时全部线索公开。</li>' +
          '<li><b>投票</b>：每人投一名最可疑的角色，可在揭晓前改票。</li>' +
          '<li><b>复盘</b>：揭晓真凶、投票结果、完整时间线与所有人的秘密。</li>' +
        '</ol>' +
        '<p class="search-note">情感还原本（如《没拆的那封信》）没有搜证与投票：读本后直接进入分享，再由房主推进到复盘。</p>' +
        '<h4>人数与剧本</h4>' +
        '<p>支持 3~6 人。等待室会按当前人数自动匹配同人数剧本；当前剧本人数与入座人数一致时房主才能开局。</p>' +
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
    var info = G().stepInfo(state, script);
    var showAll = info.type === 'reveal' || G().isPublicMode(script);
    var mySeat = N() && N().getSeat() !== null && N().getSeat() !== undefined ? N().getSeat() : 0;
    var inner = '';
    for (var r = 1; r <= maxRound; r++) {
      var list = G().roundClues(script, r);
      if (!list.length) continue;
      if (showAll) {
        inner += '<div class="sheet-round"><h4>第 ' + r + ' 轮线索</h4>' + revealedClueList(script, r) + '</div>';
        continue;
      }
      var rv = G().getRoundCluesForSeat(state, script, r, mySeat);
      var block = '';
      if (rv.publicCards.length) {
        block += '<div class="sub-label">已公开（' + rv.publicCards.length + '）</div>' +
          visibleClueListHtml(rv.publicCards, { listClass: 'public-clue-list' });
      }
      if (rv.privateMine.length) {
        block += '<div class="sub-label">仅你可见（' + rv.privateMine.length + '）</div>' +
          visibleClueListHtml(rv.privateMine, { listClass: 'private-clue-list' });
      }
      if (block) inner += '<div class="sheet-round"><h4>第 ' + r + ' 轮线索</h4>' + block + '</div>';
    }
    if (!inner) inner = '<div class="empty-hint">还没有可查看的线索。进入讨论阶段后，已公开的线索和自己的线索会出现在这里。</div>';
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
    var myRoleId = state && G().isClaiming(state)
      ? G().claimedRoleOfSeat(state, script, mySeat)
      : (state && state.roles && state.roles[mySeat]);
    var inner = (script.roles || []).map(function (r) {
      var mine = myRoleId === r.id;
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
        (G().isStory(script) ? '' : '<button class="menu-item" data-act="open-clues">' + svgIco('i-book') + '<span>线索簿</span><em>公开线索与自己的线索</em></button>') +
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
      try { ta.setSelectionRange(0, text.length); } catch (e) {}
      ok = document.execCommand('copy') === true;
    } catch (e) { ok = false; }
    if (ta.parentNode) ta.parentNode.removeChild(ta);
    return ok;
  }

  function showCopySheet(text) {
    openSheet(
      sheetHeadHTML('复制链接', '浏览器不允许自动复制，请长按下面的链接手动复制') +
      '<div class="sheet-body">' +
        '<label class="field"><span>邀请链接</span>' +
          '<input id="copyFallbackInput" type="text" readonly value="' + esc(text) + '"></label>' +
      '</div>' +
      '<div class="sheet-actions"><button class="btn ghost big full" data-act="sheet-close">知道了</button></div>'
    );
    setTimeout(function () {
      var input = $('copyFallbackInput');
      if (!input) return;
      try {
        input.focus({ preventScroll: true });
        input.select();
        input.setSelectionRange(0, input.value.length);
      } catch (e) {}
    }, 80);
  }

  function copyText(text, okMsg) {
    var value = String(text == null ? '' : text);
    var settled = false;
    function finish(ok) {
      if (settled) return;
      settled = true;
      if (ok) toast(okMsg || '已复制，快发给朋友');
      else showCopySheet(value);
    }
    var isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIOS && navigator.clipboard && navigator.clipboard.writeText) {
      var p = null;
      try { p = navigator.clipboard.writeText(value); } catch (e) { p = null; }
      if (p && typeof p.then === 'function') {
        p.then(function () { finish(true); }, function () { finish(legacyCopy(value)); });
        setTimeout(function () { if (!settled) finish(legacyCopy(value)); }, 600);
        return;
      }
    }
    if (legacyCopy(value)) { finish(true); return; }
    finish(false);
  }

  function currentRoomCode() {
    return (waitingView && waitingView.code) || (N() && N().getRoomCode()) || '';
  }

  function copyCode() {
    var code = currentRoomCode();
    if (!code) return;
    copyText(code, '房号 ' + code + ' 已复制');
  }

  function copyInvite() {
    var code = currentRoomCode();
    if (!code) return;
    copyText(inviteURL(code), '邀请链接已复制，快发给朋友');
  }

  async function shareInvite() {
    var code = currentRoomCode();
    if (!code) return;
    var url = inviteURL(code);
    var text = '来「迷你剧本杀」一起破案！房间号 ' + code;
    if (navigator.share) {
      try {
        await navigator.share({ title: '迷你剧本杀', text: text, url: url });
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') return;
        showCopySheet(url);
        return;
      }
    }
    copyText(url, '邀请链接已复制，快发给朋友');
  }

  function readPrefsName() {
    try {
      return (JSON.parse(localStorage.getItem('mini-jubensha-prefs') || 'null') || {}).name || '';
    } catch (e) { return ''; }
  }

  function setEnterErr(id, msg) {
    var el = $(id);
    if (el) el.textContent = msg || '';
  }

  function setSubmitBusy(btn, on, label) {
    if (!btn) return;
    btn.disabled = !!on;
    btn.classList.toggle('is-busy', !!on);
    var lab = btn.querySelector('.btn-label');
    if (lab && label) lab.textContent = label;
  }

  function sheetHeadHTML(title, sub) {
    return '<div class="sheet-head">' +
      '<div><h3>' + esc(title) + '</h3><span class="sheet-sub">' + esc(sub) + '</span></div>' +
      '<button class="icon-btn" data-act="sheet-close" aria-label="关闭">' + svgIco('i-close') + '</button>' +
      '</div>';
  }

  function defaultNickname() {
    var n = readPrefsName();
    if (n) return n;
    var u = accUser();
    return u && u.username ? u.username.slice(0, 12) : '';
  }

  function openAuthModal() {
    authOpen = true;
    closeSheet();
    openModal(
      '<div class="modal-head"><h3>登录账户</h3><button class="icon-btn" data-act="modal-close" aria-label="关闭">' + svgIco('i-close') + '</button></div>' +
      '<div class="modal-body auth-body">' +
        '<p class="auth-tip">登录后会自动记录每局胜负；账户名不存在时会引导你创建新账户。密码无法找回，请牢记。</p>' +
        '<label class="field"><span>账户名</span>' +
          '<input id="accUser" type="text" maxlength="20" autocomplete="username" autocapitalize="off" spellcheck="false" placeholder="6~20 位英文、数字或 . _ + -" value="' + esc(authDraft.username || '') + '"></label>' +
        '<label class="field"><span>密码</span>' +
          '<input id="accPass" type="password" maxlength="20" autocomplete="current-password" placeholder="6~20 位字母、数字或符号" value="' + esc(authDraft.password || '') + '"></label>' +
        '<p class="form-err" id="authErr" role="alert"></p>' +
      '</div>' +
      '<div class="modal-foot auth-foot">' +
        '<button class="btn primary big" data-act="auth-submit">' + svgIco('i-arrow') + '<span class="btn-label">登录 / 注册</span></button>' +
        '<button class="btn ghost" data-act="auth-guest">以游客身份继续</button>' +
      '</div>'
    );
    var input = $('accUser');
    if (input) { try { input.focus(); } catch (e) {} }
  }

  function openRegisterConfirm(username, password) {
    authOpen = true;
    authDraft = { username: username, password: password };
    openModal(
      '<div class="modal-head"><h3>创建新账户？</h3><button class="icon-btn" data-act="modal-close" aria-label="关闭">' + svgIco('i-close') + '</button></div>' +
      '<div class="modal-body">' +
        '<p>账户 <b>' + esc(username) + '</b> 尚未注册，是否使用该账户名和密码创建？</p>' +
        '<p class="auth-warn">密码忘记后无法找回，请确认后再创建。</p>' +
      '</div>' +
      '<div class="modal-foot two">' +
        '<button class="btn ghost" data-act="auth-back">返回修改</button>' +
        '<button class="btn primary" data-act="auth-register"><span class="btn-label">创建并登录</span></button>' +
      '</div>'
    );
  }

  function finishAuth(username, created) {
    var pe = pendingEntry;
    pendingEntry = null;
    closeModal();
    guestChosen = false;
    profileReqSig = '';
    toast(created ? '账户已创建：' + username : '已登录：' + username);
    if (screen === 'landing') updateLandingAccount();
    else loadSelfProfile(username);
    if (pe) {
      if (pe.action === 'create') openCreateSheet();
      else openJoinSheet(pe.code || URL_ROOM);
    }
  }

  async function onAuthSubmit(btn) {
    if (busy) return;
    setEnterErr('authErr', '');
    var uEl = $('accUser');
    var pEl = $('accPass');
    var u = uEl ? String(uEl.value || '').trim().toLowerCase() : '';
    var p = pEl ? String(pEl.value || '') : '';
    var a = A();
    if (!a) {
      setEnterErr('authErr', '账户服务未加载，请选择游客进入');
      return;
    }
    if (typeof a.validateUsername === 'function' && !a.validateUsername(u)) {
      setEnterErr('authErr', '账户名需为 6~20 位英文、数字或 . _ + - 符号');
      if (uEl) { try { uEl.focus(); } catch (e) {} }
      return;
    }
    if (typeof a.validatePassword === 'function' && !a.validatePassword(p)) {
      setEnterErr('authErr', '密码需为 6~20 位字母、数字或符号（不含空格）');
      if (pEl) { try { pEl.focus(); } catch (e) {} }
      return;
    }
    authDraft = { username: u, password: p };
    busy = true;
    setSubmitBusy(btn, true, '正在登录…');
    try {
      var res = await a.login(u, p, { autoRegister: false });
      busy = false;
      if (res && res.exists === false) {
        openRegisterConfirm(u, p);
        return;
      }
      finishAuth(u, false);
    } catch (e) {
      busy = false;
      var btnNow = modalPanel && modalPanel.querySelector('[data-act="auth-submit"]');
      setSubmitBusy(btnNow || btn, false, '登录 / 注册');
      setEnterErr('authErr', (e && e.message) || '登录失败，请重试');
    }
  }

  async function onAuthRegister(btn) {
    if (busy) return;
    var u = authDraft.username;
    var p = authDraft.password;
    var a = A();
    if (!a || !u || !p) { openAuthModal(); return; }
    busy = true;
    setSubmitBusy(btn, true, '正在注册…');
    try {
      var res = await a.login(u, p, { autoRegister: true });
      busy = false;
      if (!res || !res.exists) throw new Error('注册失败，请重试');
      finishAuth(u, true);
    } catch (e) {
      busy = false;
      openAuthModal();
      setEnterErr('authErr', (e && e.message) || '注册失败，请重试');
    }
  }

  function continueAsGuest() {
    var pe = pendingEntry;
    pendingEntry = null;
    closeModal();
    guestChosen = true;
    if (pe) {
      if (pe.action === 'create') openCreateSheet();
      else openJoinSheet(pe.code || URL_ROOM);
    }
  }

  async function requestEntry(action, code) {
    var a = A();
    if (a && typeof a.ensureRestored === 'function') {
      try { await a.ensureRestored(); } catch (e) {}
    }
    if (isLoggedIn() || guestChosen) {
      if (action === 'create') openCreateSheet();
      else openJoinSheet(code || URL_ROOM);
      return;
    }
    pendingEntry = { action: action, code: code || '' };
    authDraft = { username: authDraft.username || '', password: '' };
    openAuthModal();
  }

  function openAuthFromBar() {
    pendingEntry = null;
    authDraft = { username: '', password: '' };
    openAuthModal();
  }

  function onLogout() {
    var a = A();
    if (!a || typeof a.logout !== 'function') return;
    Promise.resolve(a.logout()).then(function () {
      profileMap = {};
      profileReqSig = '';
      waitSeatSig = '';
      if (screen === 'landing') {
        updateLandingAccount();
        toast('已退出登录');
      }
    }, function () {});
  }

  function openCreateSheet() {
    closeModal();
    var acc = accUser();
    openSheet(
      sheetHeadHTML('创建房间', '填个昵称，开一份新案卷') +
      '<div class="sheet-body">' +
        '<label class="field"><span>你的昵称</span>' +
          '<input id="mmName" type="text" maxlength="12" autocomplete="nickname" placeholder="1~12 个字" value="' + esc(defaultNickname()) + '"></label>' +
        (acc ? '<p class="form-note">已登录账户 <b>' + esc(acc.username) + '</b>，本局战绩将记入该账户</p>' : '') +
        '<p class="form-err" id="enterErr" role="alert"></p>' +
      '</div>' +
      '<div class="sheet-actions">' +
        '<button class="btn primary big full" data-act="create-submit">' + svgIco('i-arrow') + '<span class="btn-label">创建房间 · 当房主</span></button>' +
      '</div>'
    );
    var input = $('mmName');
    if (input) { try { input.focus(); } catch (e) {} }
  }

  function openJoinSheet(prefill) {
    closeModal();
    var code = String(prefill || '').replace(/\D/g, '').slice(0, 4);
    var acc = accUser();
    openSheet(
      sheetHeadHTML('加入房间', code ? '已填入邀请链接里的房间号，填个昵称就能入席' : '输入朋友发来的 4 位房间号') +
      '<div class="sheet-body">' +
        '<label class="field"><span>已有房间号</span>' +
          '<input id="mmCode" type="text" inputmode="numeric" maxlength="4" autocomplete="one-time-code" placeholder="4 位数字" value="' + esc(code) + '"></label>' +
        '<label class="field"><span>你的昵称</span>' +
          '<input id="mmName" type="text" maxlength="12" autocomplete="nickname" placeholder="1~12 个字" value="' + esc(defaultNickname()) + '"></label>' +
        (acc ? '<p class="form-note">已登录账户 <b>' + esc(acc.username) + '</b>，本局战绩将记入该账户</p>' : '') +
        '<p class="form-err" id="enterErr" role="alert"></p>' +
      '</div>' +
      '<div class="sheet-actions">' +
        '<button class="btn primary big full" data-act="join-submit">' + svgIco('i-arrow') + '<span class="btn-label">加入房间</span></button>' +
      '</div>'
    );
    var input = code ? $('mmName') : $('mmCode');
    if (input) { try { input.focus(); } catch (e) {} }
  }

  function readSheetName(errId) {
    var el = $('mmName');
    var Gx = G();
    var n = el ? Gx.validateName(el.value) : '';
    if (!n) {
      setEnterErr(errId, '昵称需要 1~12 个字');
      if (el) { try { el.focus(); } catch (e) {} }
      return '';
    }
    return n;
  }

  async function onCreate(btn) {
    if (busy) return;
    setEnterErr('enterErr', '');
    var name = readSheetName('enterErr');
    if (!name) return;
    busy = true;
    setSubmitBusy(btn, true, '正在建档…');
    try {
      var acc = accUser();
      var res = await N().createRoom({ name: name, user: acc ? acc.username : '' });
      clearRoomQuery();
      closeSheet();
      if (res && res.code) toast('房间已创建：' + res.code);
      var view = N().getRoomView();
      if (view) renderWaiting(view);
    } catch (e) {
      setEnterErr('enterErr', netErr(e, '创建房间失败，请重试'));
      setSubmitBusy(btn, false, '创建房间 · 当房主');
    } finally {
      busy = false;
    }
  }

  async function onJoin(btn) {
    if (busy) return;
    setEnterErr('enterErr', '');
    var codeEl = $('mmCode');
    var code = codeEl ? String(codeEl.value || '').replace(/\D/g, '') : '';
    if (!/^\d{4}$/.test(code)) {
      setEnterErr('enterErr', '请输入 4 位数字房间号');
      if (codeEl) { try { codeEl.focus(); } catch (e) {} }
      return;
    }
    var name = readSheetName('enterErr');
    if (!name) return;
    busy = true;
    setSubmitBusy(btn, true, '正在入席…');
    try {
      var acc = accUser();
      var a = A();
      var token = acc && a && typeof a.getToken === 'function' ? a.getToken() : '';
      await N().joinRoom({ code: code, name: name, accountToken: token });
      clearRoomQuery();
      closeSheet();
      var st = N().getStatus();
      if (st === 'waiting') {
        var view = N().getRoomView();
        if (view) renderWaiting(view);
      }
    } catch (e) {
      var msg = e && e.message ? String(e.message) : '';
      if (accUser() && /登录已失效/.test(msg)) {
        var a2 = A();
        if (a2 && typeof a2.logout === 'function') a2.logout();
        profileMap = {};
        profileReqSig = '';
        if (screen === 'landing') updateLandingAccount();
      }
      setEnterErr('enterErr', netErr(e, '加入失败，请检查房号或网络'));
      setSubmitBusy(btn, false, '加入房间');
    } finally {
      busy = false;
    }
  }

  function netErr(e, fallback) {
    var msg = e && e.message ? String(e.message) : '';
    if (msg && /房间|昵称|房号|已满|进行中|结束|登录|密码|账户/.test(msg)) return msg;
    return fallback;
  }

  function onPickScript(id) {
    var v = waitingView || N().getRoomView();
    if (!v || !v.isHost) return;
    if (v.pending && v.pending.scriptId === id) return;
    waitPickDirty = id;
    var script = G() && G().getScript ? G().getScript(id) : null;
    var count = (v.seats || []).length;
    if (script && script.players === count) {
      v.pending = { scriptId: id };
      v.selected = script;
      v.canStart = !!(v.isHost && count >= 3 && count <= 6);
      renderWaiting(v);
    }
    var p = N().setWaiting({ scriptId: id });
    if (p && typeof p.then === 'function') {
      var rollback = function () {
        if (waitPickDirty !== id) return;
        waitPickDirty = '';
        var vv = N().getRoomView();
        if (vv) renderWaiting(vv);
        toast('剧本切换没同步上，请重试');
      };
      p.then(function (ok) { if (ok === false) rollback(); }, rollback);
    }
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
    reviewIdx = -1;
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
    N().pushState(next).catch(function () {});
  }

  function onFlip(id, round) {
    if (!state) return;
    round = Number(round) || (G().stepInfo(state, getScriptOrNull()).round || 1);
    setFlipped(round, id, !isFlipped(round, id));
    renderGame(false);
  }

  function onToggleClue(id, on) {
    if (!state) return;
    var script = getScriptOrNull();
    if (!script) return;
    var seat = N() && N().getSeat() !== null && N().getSeat() !== undefined ? N().getSeat() : 0;
    var next = G().setCluePublic(state, script, seat, id, !!on, Date.now());
    if (next === state) return;
    state = next;
    renderGame(false);
    toast(on ? '已公开给全场' : '已设为暂不公开');
    if (N()) N().pushState(next).catch(function () { toast('同步失败，请检查网络'); });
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
    if (G().isClaiming(state)) return;
    if (G().isFinalStep(state, script)) return;
    var next = G().advance(state);
    state = next;
    renderGame(true);
    N().pushState(next).catch(function () {});
  }

  function onClaimRole(roleId) {
    if (!state || !G().isClaiming(state)) return;
    var script = getScriptOrNull();
    if (!script) return;
    var seat = N() && N().getSeat() !== null && N().getSeat() !== undefined ? N().getSeat() : 0;
    var wasMine = G().roleClaimSeat(state, script, roleId) === seat;
    var next = G().toggleRoleClaim(state, script, seat, roleId, Date.now());
    if (next === state) {
      var owner = G().roleClaimSeat(state, script, roleId);
      if (owner >= 0 && owner !== seat) toast('该角色已被其他玩家认领');
      return;
    }
    state = next;
    renderGame(false);
    toast(wasMine ? '已取消认领' : '已认领角色');
    if (N()) N().pushState(next).catch(function () { toast('同步失败，请检查网络'); });
  }

  function onStartReading() {
    if (!state || !N().isHost()) return;
    var script = getScriptOrNull();
    if (!script || !G().isClaiming(state)) return;
    if (!G().allRolesClaimed(state, script)) {
      toast('还有角色未被认领');
      return;
    }
    var next = G().startReading(state, script);
    if (next === state) {
      toast('还有角色未被认领');
      return;
    }
    state = next;
    renderGame(true);
    N().pushState(next).catch(function () { toast('开始读本失败，请检查网络'); });
  }

  function onReviewStep(idx) {
    if (!state || !state.phase) return;
    var script = getScriptOrNull();
    if (!script || G().isClaiming(state)) return;
    var flow = G().flowOf(script);
    var cur = Math.max(0, Math.min(flow.length - 1, Number(state.step) || 0));
    idx = Number(idx);
    if (!isFinite(idx)) return;
    idx = Math.floor(idx);
    if (idx < 0 || idx >= cur) return;
    var step = flow[idx];
    if (!step || (idx !== 0 && step.type !== 'search')) return;
    var info = G().stepInfo(state, script);
    if (info.type === 'reading') return;
    if (reviewIdx === idx) return;
    reviewIdx = idx;
    renderGame(true);
  }

  function onBackToRead() { onReviewStep(0); }

  function onResumePhase() {
    if (reviewIdx < 0) return;
    reviewIdx = -1;
    renderGame(true);
  }

  function doLeave() {
    closeSheet();
    closeModal();
    if (N() && N().getRoomCode()) N().leave();
    resetToLanding();
  }

  function onBackToRoom() {
    if (!state || !N() || !N().isHost() || backToRoomBusy) return;
    var script = getScriptOrNull();
    if (!script || !G().isFinalStep(state, script)) return;
    backToRoomBusy = true;
    N().returnToWaiting().then(function (ok) {
      backToRoomBusy = false;
      if (!ok) {
        toast('回到房间失败，请检查网络后重试');
        return;
      }
      var view = N().getRoomView();
      if (view) renderWaiting(view);
    }, function () {
      backToRoomBusy = false;
      toast('回到房间失败，请检查网络后重试');
    });
  }

  function resetToLanding() {
    clearRoomQuery();
    clearFlips();
    backToRoomBusy = false;
    reviewIdx = -1;
    state = null;
    waitingView = null;
    waitingRenderedKey = '';
    waitPickDirty = '';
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
    if (act === 'open-create') { requestEntry('create'); return; }
    if (act === 'open-join') { requestEntry('join', URL_ROOM); return; }
    if (act === 'open-auth') { openAuthFromBar(); return; }
    if (act === 'logout-account') { onLogout(); return; }
    if (act === 'auth-submit') { onAuthSubmit(el); return; }
    if (act === 'auth-guest') { continueAsGuest(); return; }
    if (act === 'auth-register') { onAuthRegister(el); return; }
    if (act === 'auth-back') { openAuthModal(); return; }
    if (act === 'create-submit') { onCreate(el); return; }
    if (act === 'join-submit') { onJoin(el); return; }
    if (act === 'copy-code') { copyCode(); return; }
    if (act === 'copy-invite') { copyInvite(); return; }
    if (act === 'share-invite') { shareInvite(); return; }
    if (act === 'leave-room') { confirmLeave(); return; }
    if (act === 'confirm-leave') { doLeave(); return; }

    if (act === 'pick-script') { onPickScript(el.getAttribute('data-id')); return; }
    if (act === 'start-game') { onStart(); return; }
    if (act === 'claim-role') { onClaimRole(el.getAttribute('data-id')); return; }
    if (act === 'start-reading') { onStartReading(); return; }
    if (act === 'ready') { onReady(); return; }
    if (act === 'flip-clue') { onFlip(el.getAttribute('data-id'), el.getAttribute('data-round')); return; }
    if (act === 'toggle-clue') { onToggleClue(el.getAttribute('data-id'), el.getAttribute('data-on') === '1'); return; }
    if (act === 'vote-select') { onVoteSelect(el.getAttribute('data-id')); return; }
    if (act === 'vote-confirm') { onVoteConfirm(); return; }
    if (act === 'advance') { onAdvance(); return; }
    if (act === 'back-to-read') { onBackToRead(); return; }
    if (act === 'review-step') { onReviewStep(el.getAttribute('data-idx')); return; }
    if (act === 'resume-phase') { onResumePhase(); return; }
    if (act === 'back-to-room') { onBackToRoom(); return; }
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
    if (sheetPanel) {
      sheetPanel.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' || !e.target || e.target.tagName !== 'INPUT') return;
        var btn = sheetPanel.querySelector('[data-act="create-submit"], [data-act="join-submit"]');
        if (btn && !btn.disabled) { e.preventDefault(); btn.click(); }
      });
    }
    if (modalPanel) {
      modalPanel.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' || !e.target || e.target.tagName !== 'INPUT') return;
        var btn = modalPanel.querySelector('[data-act="auth-submit"], [data-act="auth-register"]');
        if (btn && !btn.disabled) { e.preventDefault(); btn.click(); }
      });
    }
    try {
      var q = new URLSearchParams(window.location.search);
      var r = String(q.get('room') || '').replace(/\D/g, '').slice(0, 4);
      if (r) URL_ROOM = r;
    } catch (e) {}
    renderLanding();
    showBoot(false);
    var a = A();
    if (a && typeof a.restore === 'function') {
      a.restore().then(function (res) {
        if (screen === 'landing') updateLandingAccount();
        else if (res && res.ok && res.username) loadSelfProfile(res.username);
      }, function () {});
    }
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
