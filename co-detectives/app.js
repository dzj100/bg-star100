/* 合议侦探 · 交互层（原生 DOM，无构建；单人入口与联机入口共用） */
(function () {
  'use strict';

  const CASES = window.CD_CASES || {};
  const CD = CASES['rainy-study'];
  const G = window.CDG;
  const app = document.getElementById('app');
  const STORAGE_KEY = 'co-detectives-save-v1';
  const ONLINE_ONLY = !!window.CD_ONLINE_ONLY;
  const OS = window.CDOnline || null;
  const OC = window.CDOnlineController || null;

  if (!CD || !G) {
    app.innerHTML = '<div class="fatal">案件数据或引擎加载失败，请检查脚本引用。</div>';
    return;
  }
  if (ONLINE_ONLY && (!OS || !OC)) {
    app.innerHTML = '<div class="fatal">联机模块加载失败，请检查脚本引用。</div>';
    return;
  }

  let state = null;
  const ui = {
    screen: ONLINE_ONLY ? 'online-loading' : 'landing',
    modal: null,
    modalStack: [],
    suspectId: CD.suspects[0].id,
    boardTab: 'evidence',
    pairSelected: [],
    inferenceMsg: null,
    puzzleError: null,
    reportError: null,
    onlineError: '',
    lastAsked: null,
    focusSel: null,
    renderedLocation: null
  };
  const online = {
    active: false,
    seat: null,
    name: '',
    view: null,
    netOnline: true,
    starting: false,
    leaving: false,
    pushTimer: null,
    unreadFeed: 0,
    feedSeen: {}
  };

  const TYPE_CLASS = { '尸检': 'autopsy', '现场': 'scene', '物证': 'physical', '书证': 'doc', '证词': 'testimony' };
  const VERDICT = { S: '明察秋毫', A: '抽丝剥茧', B: '初窥门径', C: '真相仍待厘清' };
  const ROLE_MARK = { inspector: '警', forensic: '医', expert: '鉴', reporter: '访' };
  const ICON_PATH = {
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/>',
    board: '<path d="M6.5 3.5h8l3.5 3.5v13.5h-11.5z"/><path d="M14.5 3.5V7H18"/><path d="M9.5 12h5M9.5 15.5h5"/>',
    chat: '<path d="M4.5 5.5h15v10.5h-7.5L7 20v-4H4.5z"/>',
    report: '<path d="M12 4v15.5M7.5 19.5h9M5.5 8h13M5.5 8 3 14h5zM18.5 8 16 14h5z"/>'
  };

  function roleMark(id) { return ROLE_MARK[id] || '案'; }
  function ico(name) {
    return '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + (ICON_PATH[name] || '') + '</svg>';
  }

  /* ---------- 基础工具 ---------- */

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function roleOf(id) { return CD.roles.find(function (r) { return r.id === id; }) || null; }
  function evidenceOf(id) { return CD.evidences.find(function (e) { return e.id === id; }) || null; }
  function suspectOf(id) { return CD.suspects.find(function (s) { return s.id === id; }) || null; }
  function locationOf(id) { return CD.locations.find(function (l) { return l.id === id; }) || null; }
  function typeKey(t) { return TYPE_CLASS[t] || 'doc'; }
  function foundEvidences() { return CD.evidences.filter(function (e) { return !!state.evidences[e.id]; }); }
  function foundEvCount() { return state ? Object.keys(state.evidences).length : 0; }
  function isAnswered(q, v) { return q.type === 'multi' ? (Array.isArray(v) && v.length > 0) : !!v; }

  /* ---------- 联机辅助 ---------- */

  function isOnlineGame() { return ONLINE_ONLY && online.active; }
  function roleOpts() {
    if (!isOnlineGame()) return undefined;
    const r = myRoleIds();
    return { roles: (r && r.length) ? r : ['__none__'] };
  }
  function myRoleIds() {
    if (!isOnlineGame() || !state || !state.online || !OS) return [];
    return OS.rolesForSeat(state, online.seat);
  }
  function hasRole(roleId) {
    if (!roleId) return true;
    if (!isOnlineGame()) return true;
    const roles = myRoleIds();
    return Array.isArray(roles) && roles.indexOf(roleId) >= 0;
  }
  function onlineName() {
    if (online.name) return online.name;
    if (OC) {
      const seat = OC.getSeat();
      const row = OC.getSeats().filter(function (s) { return s.seatIndex === seat; })[0];
      if (row && row.name) return row.name;
    }
    return '成员';
  }
  function seatNameOf(seat) {
    if (state && state.online && OS) return OS.seatName(state, seat);
    if (OC) {
      const row = OC.getSeats().filter(function (s) { return s.seatIndex === Number(seat); })[0];
      if (row && row.name) return row.name;
    }
    return '成员 ' + (Number(seat) + 1);
  }
  function syncOwnInfo() {
    if (!OC) return;
    online.seat = OC.getSeat();
    const seats = OC.getSeats();
    const row = seats.filter(function (s) { return s.seatIndex === online.seat; })[0];
    if (row && row.name) online.name = row.name;
  }
  function onlineCtx() {
    return { seat: online.seat == null ? 0 : online.seat, name: onlineName() };
  }
  function roleNamesText(ids) {
    return (Array.isArray(ids) ? ids : []).map(function (id) {
      const r = roleOf(id);
      return r ? r.name : id;
    }).join('、');
  }
  function appendFeed(kind, text, opts) {
    if (!isOnlineGame() || !OS || !state) return;
    const o = opts || {};
    OS.appendFeed(state, {
      id: o.id,
      at: o.at || Date.now(),
      seat: online.seat,
      name: onlineName(),
      kind: kind,
      text: text,
      clock: G.getClock(state)
    });
  }
  function tagMyEvidence(evId) {
    if (!isOnlineGame() || !state || !state.evidences) return;
    const rec = state.evidences[evId];
    if (!rec || rec.seat != null) return;
    rec.seat = online.seat;
    rec.at = Date.now();
  }
  function markLocalChanged(delay) {
    if (isOnlineGame()) {
      schedulePush(delay);
      return;
    }
    save();
  }
  function schedulePush(delay) {
    if (!isOnlineGame() || !OC) return;
    if (online.pushTimer) clearTimeout(online.pushTimer);
    online.pushTimer = setTimeout(function () {
      online.pushTimer = null;
      if (!isOnlineGame() || !state || !OC) return;
      const p = OC.pushState(state);
      if (p && p.then) {
        p.then(function (r) {
          if (!r || !r.ok) console.warn('[CD] push failed, polling will resync');
        }, function () {});
      }
    }, typeof delay === 'number' ? delay : 160);
  }
  function pushOnlineNow() {
    if (!isOnlineGame() || !OC || !state) return Promise.resolve();
    if (online.pushTimer) { clearTimeout(online.pushTimer); online.pushTimer = null; }
    const p = OC.pushState(state);
    if (p && p.then) {
      p.then(function (r) {
        if (!r || !r.ok) console.warn('[CD] push failed, polling will resync');
      }, function () {});
    }
    return p || Promise.resolve();
  }
  function inviteLink(code) {
    return location.origin + location.pathname + '?room=' + encodeURIComponent(code || '');
  }

  function fmtChoice(q, keys) {
    const arr = Array.isArray(keys) ? keys : (keys ? [keys] : []);
    if (!arr.length) return '未作答';
    return arr.map(function (k) {
      const o = q.options.find(function (x) { return x.key === k; });
      return o ? o.label : k;
    }).join('；');
  }

  function evidenceSourceLabel(ev) {
    const src = ev.source || {};
    if (src.kind === 'hotspot') {
      const loc = locationOf(src.location);
      const entry = G.getHotspot(CD, src.location, src.hotspot);
      return (loc ? loc.name : src.location) + (entry ? ' · ' + entry.hotspot.name : '');
    }
    if (src.kind === 'interrogation') {
      const s = suspectOf(src.suspect);
      return (s ? s.name : src.suspect) + ' · 问话所得';
    }
    return '';
  }

  let toastTimer = null;
  function showToast(msg, kind) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.className = 'toast show' + (kind ? ' ' + kind : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'toast'; }, 2400);
  }

  /* ---------- 存档 ---------- */

  function loadSaved() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.state) return null;
      return G.normalizeState(parsed.state, CD);
    } catch (e) {
      return null;
    }
  }

  function save() {
    if (!state || isOnlineGame()) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ savedAt: Date.now(), state: state }));
    } catch (e) { /* 存储不可用时静默继续 */ }
  }

  function clearSave() {
    try { window.localStorage.removeItem(STORAGE_KEY); } catch (e) {}
  }

  /* ---------- 屏幕流转 ---------- */

  function preloadSceneImages() {
    CD.locations.forEach(function (loc) {
      const img = new Image();
      img.src = loc.image;
    });
  }

  function startNew() {
    const saved = loadSaved();
    if (saved && !window.confirm('已有调查进度，重新开始会覆盖它，确定吗？')) return;
    state = G.createState(CD);
    ui.screen = 'play';
    ui.modal = null;
    ui.modalStack = [];
    ui.boardTab = 'evidence';
    ui.pairSelected = [];
    ui.inferenceMsg = null;
    ui.puzzleError = null;
    ui.reportError = null;
    ui.lastAsked = null;
    ui.suspectId = CD.suspects[0].id;
    save();
    preloadSceneImages();
    render();
    window.scrollTo(0, 0);
  }

  function continueSaved() {
    const saved = loadSaved();
    if (!saved) return;
    state = saved;
    ui.screen = (state.phase === 'closed' && state.result) ? 'result' : 'play';
    ui.modal = null;
    ui.modalStack = [];
    ui.boardTab = 'evidence';
    ui.pairSelected = [];
    ui.inferenceMsg = null;
    ui.puzzleError = null;
    ui.reportError = null;
    ui.lastAsked = null;
    document.body.classList.remove('modal-open');
    preloadSceneImages();
    render();
    window.scrollTo(0, 0);
  }

  function backToLanding() {
    state = null;
    ui.screen = 'landing';
    ui.modal = null;
    ui.modalStack = [];
    document.body.classList.remove('modal-open');
    render();
    window.scrollTo(0, 0);
  }

  function restartCase() {
    clearSave();
    state = G.createState(CD);
    ui.screen = 'play';
    ui.modal = null;
    ui.modalStack = [];
    ui.boardTab = 'evidence';
    ui.pairSelected = [];
    ui.inferenceMsg = null;
    ui.puzzleError = null;
    ui.reportError = null;
    ui.lastAsked = null;
    save();
    preloadSceneImages();
    render();
    window.scrollTo(0, 0);
    showToast('已重新开始调查');
  }

  /* ---------- 弹层控制 ---------- */

  function openModal(m) {
    ui.modalStack = [];
    ui.modal = m;
    ui.puzzleError = null;
    ui.reportError = null;
    renderModal(true);
  }

  function pushModal(m) {
    if (ui.modal) ui.modalStack.push(ui.modal);
    ui.modal = m;
    ui.puzzleError = null;
    renderModal(true);
  }

  function popModal() {
    if (ui.modalStack.length) {
      ui.modal = ui.modalStack.pop();
      renderModal(true);
    } else {
      closeModal();
    }
  }

  function closeModal() {
    ui.modal = null;
    ui.modalStack = [];
    ui.puzzleError = null;
    ui.reportError = null;
    renderModal();
  }

  /* ---------- 联机入口 / 等待室 ---------- */

  function renderOnlineLoading() {
    return '<div class="landing online-loading-page">'
      + '  <div class="landing-art" style="background-image:url(\'' + esc(CD.cover) + '\')">'
      + '    <div class="landing-art-bar"><span class="brand-mark">合议侦探</span><span class="brand-en">CO-DETECTIVES</span></div>'
      + '  </div>'
      + '  <main class="landing-sheet">'
      + '    <p class="eyebrow">联机调查</p>'
      + '    <h1 class="landing-title">正在恢复房间…</h1>'
      + '    <p class="online-loading-hint">若长时间没有响应，请刷新页面重试。</p>'
      + '  </main>'
      + '</div>';
  }

  function roomParamCode() {
    try {
      const m = /[?&]room=(\d{4})(?:&|$)/.exec(location.search || '');
      return m ? m[1] : '';
    } catch (e) { return ''; }
  }

  function renderOnlineLanding() {
    const roleChips = CD.roles.map(function (r) {
      return '<span class="landing-role" data-role="' + esc(r.id) + '">'
        + '<i class="role-mark">' + roleMark(r.id) + '</i>'
        + '<span class="lr-text"><b>' + esc(r.name) + '</b><small>' + esc(String(r.tagline).split(' · ')[0]) + '</small></span>'
        + '</span>';
    }).join('');
    return ''
      + '<div class="landing online-landing">'
      + '  <div class="landing-art" style="background-image:url(\'' + esc(CD.cover) + '\')">'
      + '    <div class="landing-art-bar">'
      + '      <span class="brand-mark">合议侦探</span><span class="brand-en">CO-DETECTIVES</span>'
      + '    </div>'
      + '    <span class="landing-art-no">联机 · 案卷 001</span>'
      + '  </div>'
      + '  <main class="landing-sheet">'
      + '    <p class="eyebrow">本格推理 · 1~4 人联机协作</p>'
      + '    <h1 class="landing-title">' + esc(CD.title) + '</h1>'
      + '    <p class="landing-sub"><span>' + esc(CD.subtitle) + '</span><i>' + esc(CD.era) + '</i></p>'
      + '    <div class="meta-chips">'
      + '      <span class="meta-chip">1~4 人联机</span>'
      + '      <span class="meta-chip">' + CD.durationMin.min + '~' + CD.durationMin.max + ' 分钟</span>'
      + '      <span class="meta-chip">' + esc(CD.difficulty) + '</span>'
      + '      <span class="meta-chip">证据与视角共享</span>'
      + '    </div>'
      + '    <p class="landing-intro">' + esc(CD.intro) + '</p>'
      + '    <div class="landing-roles">' + roleChips + '</div>'
      + '    <div class="landing-actions">'
      + '      <button type="button" class="btn btn-primary btn-lg" data-act="online-open-entry"><span>联机模式</span><small>创建房间或输入 4 位房间号加入</small></button>'
      + '      <button type="button" class="btn btn-text" data-act="open-help">玩法说明</button>'
      + '    </div>'
      + '    <p class="landing-foot">联机模式按人数分持四份身份 · 证据板与调查视角全员共享 · 切换地点需全员确认</p>'
      + '    <p class="landing-credit">@imStar100</p>'
      + '  </main>'
      + '</div>';
  }

  function renderOnlineEntry() {
    const name = OC ? (OC.getPrefs() || '') : '';
    const prefill = roomParamCode();
    const err = ui.onlineError
      ? '<p class="form-error" id="onlineError" role="alert">' + esc(ui.onlineError) + '</p>'
      : '<p class="form-error" id="onlineError" role="alert" hidden></p>';
    return ''
      + '<div class="landing online-entry-page">'
      + '  <div class="landing-art" style="background-image:url(\'' + esc(CD.cover) + '\')">'
      + '    <div class="landing-art-bar">'
      + '      <button type="button" class="subpage-back" data-act="online-home" aria-label="返回联机首页">←</button>'
      + '      <span class="brand-mark">合议侦探</span><span class="brand-en">CO-DETECTIVES</span>'
      + '    </div>'
      + '    <span class="landing-art-no">联机设置</span>'
      + '  </div>'
      + '  <main class="landing-sheet">'
      + '    <p class="eyebrow">联机模式 · 1~4 人协作</p>'
      + '    <h1 class="subpage-title">创建或加入房间</h1>'
      + '    <p class="subpage-desc">输入昵称后创建新房间，或填写朋友发来的 4 位房间号加入。成员到齐后由房主开启调查。</p>'
      + '    <section class="online-entry">'
      + '      <form class="online-form" data-form="online-create" autocomplete="off">'
      + '        <h3>创建房间</h3>'
      + '        <p class="online-form-hint">成为房主，把 4 位房间号或邀请链接发给朋友。</p>'
      + '        <label class="field-label" for="onlineCreateName">你的昵称</label>'
      + '        <input id="onlineCreateName" class="field-input" name="name" maxlength="12" placeholder="1~12 字" value="' + esc(name) + '" aria-label="创建房间的昵称">'
      + '        <button type="submit" class="btn btn-primary btn-block">创建房间</button>'
      + '      </form>'
      + '      <form class="online-form" data-form="online-join" autocomplete="off">'
      + '        <h3>加入房间</h3>'
      + '        <p class="online-form-hint">输入朋友给你的 4 位房间号。</p>'
      + '        <label class="field-label" for="onlineJoinName">你的昵称</label>'
      + '        <input id="onlineJoinName" class="field-input" name="name" maxlength="12" placeholder="1~12 字" value="' + esc(name) + '" aria-label="加入房间的昵称">'
      + '        <label class="field-label" for="onlineJoinCode">房间号</label>'
      + '        <input id="onlineJoinCode" class="field-input field-code" name="code" inputmode="numeric" maxlength="4" placeholder="4 位数字" value="' + esc(prefill) + '" aria-label="4位房间号">'
      + '        <button type="submit" class="btn btn-ghost btn-block">加入房间</button>'
      + '      </form>'
      + '    </section>'
      + err
      + '    <div class="landing-actions">'
      + '      <button type="button" class="btn btn-text" data-act="open-help">玩法说明</button>'
      + '    </div>'
      + '    <p class="landing-foot">联机模式按人数分持四份身份 · 证据板与调查视角全员共享 · 切换地点需全员确认</p>'
      + '    <p class="landing-credit">@imStar100</p>'
      + '  </main>'
      + '</div>';
  }

  function renderWaiting() {
    const view = online.view || (OC ? OC.getRoomView() : null);
    if (!view) return renderOnlineLoading();
    const max = view.maxPlayers || 4;
    const seats = view.seats || [];
    const bySeat = {};
    seats.forEach(function (s) { bySeat[s.seatIndex] = s; });
    let slots = '';
    for (let i = 0; i < max; i++) {
      const row = bySeat[i];
      const isMe = i === view.seat;
      const isHost = i === 0;
      if (row) {
        slots += '<li class="seat-card' + (isMe ? ' is-me' : '') + '">'
          + '<span class="seat-no">' + (i + 1) + '</span>'
          + '<div class="seat-main">'
          + '  <div class="seat-name"><b>' + esc(row.name || ('成员 ' + (i + 1))) + '</b>'
          + (isHost ? '<span class="seat-tag">房主</span>' : '')
          + (isMe ? '<span class="seat-tag me">你</span>' : '')
          + '  </div>'
          + '  <div class="seat-roles"><span class="muted small">开局后随机分配身份</span></div>'
          + '</div>'
          + '</li>';
      } else {
        slots += '<li class="seat-card empty">'
          + '<span class="seat-no">' + (i + 1) + '</span>'
          + '<div class="seat-main"><div class="seat-name"><b>等待加入…</b></div></div>'
          + '</li>';
      }
    }
    const link = inviteLink(view.code);
    const count = seats.length;
    const host = !!view.isHost;
    const startDisabled = !view.canStart || online.starting;
    return ''
      + '<div class="landing online-wait-page">'
      + '  <div class="landing-art" style="background-image:url(\'' + esc(CD.cover) + '\')">'
      + '    <div class="landing-art-bar"><span class="brand-mark">合议侦探</span><span class="brand-en">CO-DETECTIVES</span></div>'
      + '    <span class="landing-art-no">联机等待室</span>'
      + '  </div>'
      + '  <main class="landing-sheet online-wait-sheet">'
      + '    <p class="eyebrow">' + esc(CD.title) + ' · 联机调查</p>'
      + '    <div class="room-banner">'
      + '      <div><span class="room-label">房间号</span><b class="room-code">' + esc(view.code) + '</b></div>'
      + '      <button type="button" class="btn btn-small btn-ghost" data-act="copy-invite">复制邀请链接</button>'
      + '    </div>'
      + '    <input class="invite-input" type="text" readonly value="' + esc(link) + '" aria-label="邀请链接" onfocus="this.select()">'
      + '    <p class="wait-title">成员 ' + count + '/' + max + '</p>'
      + '    <ul class="seat-list">' + slots + '</ul>'
      + '    <p class="wait-roles-note">身份分配：开局时由房主随机分配——1 人持有全部四份身份；2 人分持「警探+法医」「鉴证+走访」；3 人分持「警探」「法医+走访」「鉴证」；4 人各持一份。有成员离席时，其身份由其余成员接管。</p>'
      + (host
        ? '<button type="button" class="btn btn-primary btn-lg btn-block" data-act="online-start"' + (startDisabled ? ' disabled' : '') + '>'
          + (online.starting ? '正在开启调查…' : '开始调查（' + count + ' 人）') + '</button>'
          + '<p class="wait-hint">调查开始后，所有成员将同时进入「' + esc((CD.locations[0] || {}).name || '第一现场') + '」。</p>'
        : '<div class="wait-nonhost"><span class="wait-dot"></span>等待房主开始调查…</div>')
      + '    <div class="wait-actions">'
      + '      <button type="button" class="btn btn-text" data-act="online-leave">离开房间</button>'
      + '    </div>'
      + '  </main>'
      + '</div>';
  }

  /* ---------- 落地页 ---------- */

  function renderLanding() {
    if (ONLINE_ONLY) return renderOnlineLanding();
    const saved = loadSaved();
    const savedInfo = saved
      ? '已用时 ' + G.getClock(saved) + ' 分钟 · 证物 ' + Object.keys(saved.evidences).length + ' 件'
      : '';
    const savedLabel = saved && saved.phase === 'closed' ? '查看上次复盘' : '继续调查';
    const roleChips = CD.roles.map(function (r) {
      return '<span class="landing-role" data-role="' + esc(r.id) + '">'
        + '<i class="role-mark">' + roleMark(r.id) + '</i>'
        + '<span class="lr-text"><b>' + esc(r.name) + '</b><small>' + esc(String(r.tagline).split(' · ')[0]) + '</small></span>'
        + '</span>';
    }).join('');
    return ''
      + '<div class="landing">'
      + '  <div class="landing-art" style="background-image:url(\'' + esc(CD.cover) + '\')">'
      + '    <div class="landing-art-bar">'
      + '      <span class="brand-mark">合议侦探</span><span class="brand-en">CO-DETECTIVES</span>'
      + '    </div>'
      + '    <span class="landing-art-no">案卷 001</span>'
      + '  </div>'
      + '  <main class="landing-sheet">'
      + '    <p class="eyebrow">本格推理 · 合作探案</p>'
      + '    <h1 class="landing-title">' + esc(CD.title) + '</h1>'
      + '    <p class="landing-sub"><span>' + esc(CD.subtitle) + '</span><i>' + esc(CD.era) + '</i></p>'
      + '    <div class="meta-chips">'
      + '      <span class="meta-chip">' + CD.players.min + '~' + CD.players.max + ' 人</span>'
      + '      <span class="meta-chip">' + CD.durationMin.min + '~' + CD.durationMin.max + ' 分钟</span>'
      + '      <span class="meta-chip">' + esc(CD.difficulty) + '</span>'
      + '      <span class="meta-chip">单人全身份</span>'
      + '    </div>'
      + '    <p class="landing-intro">' + esc(CD.intro) + '</p>'
      + '    <div class="landing-roles">' + roleChips + '</div>'
      + '    <div class="landing-actions">'
      + (saved
        ? '<button type="button" class="btn btn-primary btn-lg" data-act="continue"><span>' + savedLabel + '</span><small>' + esc(savedInfo) + '</small></button>'
        : '')
      + '      <button type="button" class="btn ' + (saved ? 'btn-ghost' : 'btn-primary') + ' btn-lg" data-act="start">' + (saved ? '重新开始调查' : '开始调查') + '</button>'
      + '      <button type="button" class="btn btn-text" data-act="open-help">玩法说明</button>'
      + '    </div>'
      + '    <p class="landing-foot">单人模式将持有全部四份身份简报与专属线索 · 证据全队共享 · 计时仅影响评级</p>'
      + '    <p class="landing-credit">@imStar100</p>'
      + '  </main>'
      + '</div>';
  }

  /* ---------- 调查主界面 ---------- */

  function onlineStripHTML() {
    if (!isOnlineGame()) return '';
    const code = (OC && OC.getRoomCode()) || (online.view && online.view.code) || '';
    const roles = myRoleIds() || [];
    const marks = roles.map(function (rid) {
      const r = roleOf(rid);
      return '<span class="role-chip" title="' + esc(r ? r.name : rid) + '">' + roleMark(rid) + '</span>';
    }).join('');
    return '<div class="online-strip">'
      + '<span class="online-room">房间 <b>' + esc(code) + '</b></span>'
      + '<span class="online-me"><span class="role-marks">' + marks + '</span><span class="online-me-name">' + esc(onlineName()) + '</span></span>'
      + '<span class="online-strip-actions">'
      + '<button type="button" class="strip-btn" data-act="open-team">队友</button>'
      + '<button type="button" class="strip-btn" data-act="open-feed">动态<em class="strip-badge" data-feed-unread>' + (online.unreadFeed ? online.unreadFeed : '') + '</em></button>'
      + '</span>'
      + '</div>';
  }

  function proposalBarHTML() {
    if (!isOnlineGame() || !state || state.phase !== 'investigate' || !OS) return '';
    const prop = OS.activeProposal(state);
    if (!prop) return '';
    const loc = locationOf(prop.to);
    const cnt = OS.proposalConfirmCount(state, prop);
    const mine = Number(prop.by) === Number(online.seat);
    const confirmed = !!(prop.confirms && prop.confirms[String(online.seat)]);
    let actions = '';
    if (mine) actions += '<button type="button" class="btn btn-small btn-ghost" data-act="cancel-move">撤销</button>';
    if (!confirmed) {
      actions += '<button type="button" class="btn btn-small btn-primary" data-act="confirm-move">确认前往</button>';
    } else {
      actions += '<span class="proposal-wait">已确认</span>';
    }
    return '<div class="proposal-bar" role="status">'
      + '<button type="button" class="proposal-info" data-act="open-proposal">'
      + '  <span class="proposal-kicker">前往提议</span>'
      + '  <span class="proposal-text"><b>' + esc(prop.byName || seatNameOf(prop.by)) + '</b> 提议前往「' + esc(loc ? loc.name : prop.to) + '」</span>'
      + '  <small>已确认 ' + cnt.confirmed + '/' + cnt.total + '</small>'
      + '</button>'
      + '<div class="proposal-actions">' + actions + '</div>'
      + '</div>';
  }

  function renderPlay() {
    const loc = locationOf(state.location);
    const time = G.getClock(state);
    const timeGrade = G.timeGradeOf(state, CD);
    const pct = Math.min(100, Math.round(time / CD.clock.budget * 100));
    const searchedInLoc = loc.hotspots.filter(function (h) { return !!state.searched[h.id]; }).length;
    const locTabs = CD.locations.map(function (l) {
      const done = l.hotspots.filter(function (h) { return !!state.searched[h.id]; }).length;
      const visited = state.visitedLocations.indexOf(l.id) >= 0;
      return '<button type="button" class="loc-tab' + (l.id === state.location ? ' active' : '') + '" data-act="move" data-location="' + l.id + '">'
        + '<span class="loc-tab-name">' + esc(l.name) + '</span>'
        + '<span class="loc-tab-meta">' + (visited ? '已查 ' + done + '/' + l.hotspots.length : '首次 -' + CD.clock.costs.move + ' 分钟') + '</span>'
        + '</button>';
    }).join('');
    const hotspots = loc.hotspots.map(function (h) {
      const searched = !!state.searched[h.id];
      const role = h.role ? roleOf(h.role) : null;
      return '<button type="button" class="hotspot' + (searched ? ' is-searched' : '') + (role ? ' has-role' : '') + '"'
        + ' style="left:' + (h.x * 100).toFixed(2) + '%;top:' + (h.y * 100).toFixed(2) + '%"'
        + ' data-act="open-hotspot" data-hotspot="' + h.id + '"'
        + ' aria-label="' + esc(h.name) + (searched ? '（已搜查）' : '') + '"'
        + ' title="' + esc(h.name) + '">'
        + '<span class="hotspot-ring"></span>'
        + '<span class="hotspot-core">' + (searched ? '✓' : (role ? roleMark(role.id) : '查')) + '</span>'
        + '<span class="hotspot-label">' + esc(h.name) + '</span>'
        + '</button>';
    }).join('');

    return ''
      + '<div class="play">'
      + '  <header class="topbar">'
      + '    <div class="topbar-inner">'
      + '      <div class="case-id">'
      + '        <span class="case-seal">案</span>'
      + '        <div class="case-id-text"><strong>' + esc(CD.title) + '</strong><small>' + esc(CD.subtitle) + '</small></div>'
      + '      </div>'
      + '      <div class="stat-pills">'
      + '        <div class="pill pill-clock band-' + timeGrade + '" title="调查用时 / 预算">'
      + '          <span class="pill-main"><span class="pill-label">用时</span><b>' + time + '</b><i>/' + CD.clock.budget + ' 分钟</i></span>'
      + '          <span class="pill-bar"><span style="width:' + pct + '%"></span></span>'
      + '        </div>'
      + '        <button type="button" class="pill pill-btn" data-act="open-board" title="查看证据板" aria-label="查看证据板">'
      + '          <span class="pill-label">证物</span><b>' + foundEvCount() + '</b><i>/' + CD.evidences.length + '</i>'
      + '        </button>'
      + '        <button type="button" class="icon-btn top-word" data-act="open-roles" aria-label="案卷与身份" title="案卷与身份">案卷</button>'
      + '        <button type="button" class="icon-btn top-word" data-act="open-help" aria-label="玩法说明" title="玩法说明">？</button>'
      + '      </div>'
      + '    </div>'
      + '  </header>'
      + onlineStripHTML()
      + '  <main class="scene-wrap">'
      + '    <nav class="loc-tabs" aria-label="调查地点">' + locTabs + '</nav>'
      + '    <div class="proposal-slot" data-proposal-bar>' + proposalBarHTML() + '</div>'
      + '    <section class="scene-card">'
      + '      <div class="scene-frame">'
      + '        <img class="scene-img" src="' + esc(loc.image) + '" alt="' + esc(loc.name) + '" draggable="false">'
      + '        <span class="loc-progress">已查 ' + searchedInLoc + '/' + loc.hotspots.length + '</span>'
      + '        ' + hotspots
      + '      </div>'
      + '      <div class="scene-info">'
      + '        <div class="scene-caption">'
      + '          <span class="loc-sub">' + esc(loc.subtitle) + '</span>'
      + '          <h2>' + esc(loc.name) + '</h2>'
      + '        </div>'
      + '        <p class="scene-desc">' + esc(loc.desc) + '</p>'
      + '        <p class="scene-tip">' + (isOnlineGame()
        ? '轻点画面中的圆形检查点搜查 · 方框内的「警 / 医 / 鉴 / 访」需对应身份（可请队友代查）· 切换地点需发起提议并由全员确认 · 搜查 -' + CD.clock.costs.search + ' 分钟 / 问话 -' + CD.clock.costs.question + ' 分钟 / 首次前往新地点 -' + CD.clock.costs.move + ' 分钟'
        : '轻点画面中的圆形检查点搜查 · 方框内的「警 / 医 / 鉴 / 访」需对应身份（单人模式全身份可用）· 搜查 -' + CD.clock.costs.search + ' 分钟 / 问话 -' + CD.clock.costs.question + ' 分钟 / 首次前往新地点 -' + CD.clock.costs.move + ' 分钟') + '</p>'
      + '      </div>'
      + '    </section>'
      + '  </main>'
      + '  <nav class="bottom-nav" aria-label="主导航">'
      + '    <button type="button" class="nav-btn active" data-act="open-scene"><span class="nav-ico">' + ico('search') + '</span><span>现场</span></button>'
      + '    <button type="button" class="nav-btn" data-act="open-board"><span class="nav-ico">' + ico('board') + '</span><span>证据板</span>' + (foundEvCount() ? '<em>' + foundEvCount() + '</em>' : '') + '</button>'
      + '    <button type="button" class="nav-btn" data-act="open-interrogation"><span class="nav-ico">' + ico('chat') + '</span><span>问话</span></button>'
      + '    <button type="button" class="nav-btn nav-cta" data-act="open-report"><span class="nav-ico">' + ico('report') + '</span><span>结案</span></button>'
      + '  </nav>'
      + '</div>';
  }

  /* ---------- 弹层 HTML ---------- */

  function sheetHeader(title, sub) {
    const canBack = ui.modalStack && ui.modalStack.length > 0;
    return '<div class="sheet-head">'
      + '<div class="sheet-head-left">'
      + (canBack ? '<button type="button" class="sheet-back" data-act="modal-back" aria-label="返回">←</button>' : '')
      + '<div><h2>' + esc(title) + '</h2>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + '</div>'
      + '</div>'
      + '<button type="button" class="sheet-close" data-act="close-modal" aria-label="关闭">×</button>'
      + '</div>';
  }

  function modalContentHTML() {
    const m = ui.modal;
    if (!m) return '';
    if (m.type === 'help') return helpModalHTML();
    if (m.type === 'roles') return rolesModalHTML();
    if (m.type === 'hotspot') return hotspotModalHTML(m);
    if (m.type === 'evidence') return evidenceModalHTML(m);
    if (m.type === 'board') return boardModalHTML();
    if (m.type === 'interrogation') return interrogationModalHTML();
    if (m.type === 'report') return reportModalHTML();
    if (m.type === 'move') return proposalModalHTML(m);
    if (m.type === 'feed') return feedModalHTML();
    if (m.type === 'team') return teamModalHTML();
    return '';
  }

  function helpModalHTML() {
    const on = isOnlineGame();
    return sheetHeader('玩法说明', on ? '合议侦探 · 联机调查模式' : '合议侦探 · 单人调查模式')
      + '<div class="sheet-body">'
      + '  <div class="help-block"><h3><span class="help-no">01</span>调查阶段</h3><p>共有 ' + CD.locations.length + ' 个可调查地点。点击场景照片上的检查点搜查线索，每次搜查消耗 ' + CD.clock.costs.search + ' 分钟；首次前往新地点消耗 ' + CD.clock.costs.move + ' 分钟，之后往返免费。调查计时只影响最终评级，不会强制中断游戏。'
      + (on ? ' 联机模式下不能独自切换地点：任一成员发起前往后，需要所有在线成员确认，全队才会一起进入新地点。' : '') + '</p></div>'
      + '  <div class="help-block"><h3><span class="help-no">02</span>四种身份</h3><p>调查组分为警探、法医、鉴证、走访四个身份，部分检查点与话题需要对应身份。'
      + (on
        ? ' 联机时按人数分配：1 人持有全部身份；2 人为「警探+法医 / 鉴证+走访」；3 人为「警探 / 法医+走访 / 鉴证」；4 人各持一份。有队友离席时，其身份自动由其余成员接管。'
        : ' 单人模式下你同时持有全部四份身份，不会错过任何线索。')
      + '</p></div>'
      + '  <div class="help-block"><h3><span class="help-no">03</span>证物与推理</h3><p>找到的证物自动进入证据板，全队共享' + (on ? '，队友新发现的证物、问话与推理会实时同步并出现在「动态」中' : '') + '。证据板中的「推理配对」允许你任选两条证物尝试关联，配对成立会记录为推理链，不消耗调查时间。</p></div>'
      + '  <div class="help-block"><h3><span class="help-no">04</span>问话</h3><p>选择嫌疑人查看其背景与口供，再选择话题询问，每次询问消耗 ' + CD.clock.costs.question + ' 分钟。部分话题需要先获得指定证物才会解锁；已问过的话题可以免费回看。</p></div>'
      + '  <div class="help-block"><h3><span class="help-no">05</span>结案与评分</h3><p>调查完成后填写 ' + CD.solution.questions.length + ' 道结案题并提交。评分由结案题（' + CD.scoring.questionScore + ' 分）、调查用时（' + CD.scoring.timeScore + ' 分）和关键证据（' + CD.scoring.evidenceScore + ' 分）组成。评级：'
      + CD.scoring.gradeBands.map(function (b) { return esc(b.grade) + ' ≥ ' + b.min; }).join(' / ')
      + ' 分。' + (on ? '结案表草稿全员共享，任一人提交后全队一起进入复盘。' : '') + '</p></div>'
      + '  <button type="button" class="btn btn-primary btn-block" data-act="close-modal">明白了</button>'
      + '</div>';
  }

  function rolesModalHTML() {
    const v = CD.victim;
    const on = isOnlineGame();
    const roles = on ? CD.roles.filter(function (r) { return hasRole(r.id); }) : CD.roles;
    const roleCards = roles.map(function (r) {
      return '<article class="role-card" data-role="' + esc(r.id) + '">'
        + '<div class="role-card-head"><span class="role-ico">' + roleMark(r.id) + '</span><div><h3>' + esc(r.name) + '</h3><p>' + esc(r.tagline) + '</p></div></div>'
        + '<p class="role-brief">' + esc(r.briefing) + '</p>'
        + '<div class="note-box"><b>随身笔记</b><ul>' + r.privateNotes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul></div>'
        + '</article>';
    }).join('');
    const suspectCards = CD.suspects.map(function (s) {
      return '<article class="dossier-suspect">'
        + '<img src="' + esc(s.portrait) + '" alt="' + esc(s.name) + '" loading="lazy">'
        + '<div><h3>' + esc(s.name) + ' <small>' + s.age + ' 岁 · ' + esc(s.role) + '</small></h3>'
        + '<p>' + esc(s.summary) + '</p><p class="muted"><b>口供：</b>' + esc(s.alibi) + '</p></div>'
        + '</article>';
    }).join('');
    let onlineNote = '';
    if (on) {
      const departed = state && state.online && state.online.departed ? Object.keys(state.online.departed) : [];
      onlineNote = '<div class="role-mine-note"><b>' + esc(onlineName()) + '</b> · 你持有：'
        + esc(roleNamesText(myRoleIds())) + (departed.length ? '（含离席队友接管的身份）' : '') + '</div>';
    }
    return sheetHeader('案卷与身份', on
        ? '联机模式：你持有 ' + roles.length + ' 份身份简报' + (state && state.online && state.online.departed && Object.keys(state.online.departed).length ? '（含离席队友身份）' : '')
        : '单人模式：同时持有全部四份身份简报')
      + '<div class="sheet-body">'
      + onlineNote
      + '  <section class="victim-card">'
      + '    <img src="' + esc(v.portrait) + '" alt="' + esc(v.name) + '" loading="lazy">'
      + '    <div><span class="type-badge type-autopsy">死者</span><h3>' + esc(v.name) + ' <small>' + v.age + ' 岁</small></h3>'
      + '    <p class="muted">' + esc(v.role) + '</p><p>' + esc(v.summary) + '</p></div>'
      + '  </section>'
      + '  <h3 class="sub-title">调查组身份</h3>'
      + '  <div class="role-list">' + roleCards + '</div>'
      + '  <h3 class="sub-title">嫌疑人档案</h3>'
      + '  <div class="dossier-list">' + suspectCards + '</div>'
      + '</div>';
  }

  function hotspotModalHTML(m) {
    const loc = locationOf(state.location);
    const h = loc ? loc.hotspots.find(function (x) { return x.id === m.hotspotId; }) : null;
    if (!loc || !h) return sheetHeader('搜查', '') + '<div class="sheet-body"><p class="muted">检查点不存在。</p></div>';
    const searched = !!state.searched[h.id];
    const role = h.role ? roleOf(h.role) : null;
    const evId = h.evidence || (h.puzzle ? h.puzzle.reward : null);
    const ev = evId ? evidenceOf(evId) : null;
    let body = '';

    if (!searched && h.puzzle) {
      const len = h.puzzle.length;
      body = '<p class="hs-text">' + esc(h.text) + '</p>'
        + '<form class="puzzle-form" data-form="puzzle" data-hotspot="' + h.id + '" autocomplete="off">'
        + '  <label for="puzzleCode">输入 ' + len + ' 位密码</label>'
        + '  <div class="puzzle-row">'
        + '    <input id="puzzleCode" name="code" inputmode="numeric" maxlength="' + len + '" placeholder="' + '•'.repeat(len) + '" aria-label="数字密码">'
        + '    <button type="submit" class="btn btn-primary">开锁（耗时 ' + CD.clock.costs.search + ' 分钟）</button>'
        + '  </div>'
        + '  <p class="puzzle-hint">提示：' + esc(h.puzzle.hint) + ' · 输错消耗 ' + CD.clock.costs.wrongCode + ' 分钟</p>'
        + (ui.puzzleError ? '<p class="form-error" role="alert">' + esc(ui.puzzleError) + '</p>' : '')
        + '</form>';
    } else if (!searched) {
      const canSearch = !role || hasRole(role.id);
      const roleText = !role ? '' : (isOnlineGame()
        ? (canSearch ? '你持有【' + esc(role.name) + '】身份，可以进行搜查' : '需要【' + esc(role.name) + '】身份，请持有该身份的队友搜查')
        : '此处需要【' + esc(role.name) + '】身份（单人模式已持有全部身份）');
      body = (role ? '<div class="role-required' + (canSearch ? '' : ' blocked') + '"><span class="role-mark">' + roleMark(role.id) + '</span> ' + roleText + '</div>' : '')
        + '<p class="hs-text muted">' + (canSearch ? '这里似乎还藏着线索，仔细搜查一番吧。' : '你当前没有对应身份，可以请队友前来搜查。') + '</p>'
        + (canSearch
          ? '<button type="button" class="btn btn-primary btn-block" data-act="do-search" data-hotspot="' + h.id + '">开始搜查（耗时 ' + CD.clock.costs.search + ' 分钟）</button>'
          : '<p class="muted small role-wait-hint">队友搜查后，这里的线索会自动同步到你的证据板。</p>');
    } else {
      body = '<p class="hs-text">' + esc(h.text) + '</p>'
        + (ev ? evidenceInlineHTML(ev) : '<p class="muted">这里没有发现可记录的证物。</p>');
    }
    return sheetHeader('搜查 · ' + h.name, loc.name + ' · ' + loc.subtitle)
      + '<div class="sheet-body">' + body + '</div>';
  }

  function evidenceInlineHTML(ev) {
    return '<div class="ev-inline">'
      + '<img src="' + esc(ev.image) + '" alt="' + esc(ev.name) + '" loading="lazy">'
      + '<div class="ev-inline-body">'
      + '  <div class="ev-meta"><span class="type-badge type-' + typeKey(ev.type) + '">' + esc(ev.type) + '</span><span class="ev-added">已加入证据板</span></div>'
      + '  <h3>' + esc(ev.name) + '</h3>'
      + '  <p>' + esc(ev.summary) + '</p>'
      + '  <button type="button" class="btn btn-small btn-ghost" data-act="open-evidence" data-evidence="' + ev.id + '">查看完整证物</button>'
      + '</div>'
      + '</div>';
  }

  function evidenceModalHTML(m) {
    const ev = evidenceOf(m.id);
    if (!ev) return sheetHeader('证物详情', '') + '<div class="sheet-body"><p class="muted">证物不存在。</p></div>';
    const rec = state.evidences[ev.id];
    let finder = '';
    if (rec && rec.seat != null) {
      finder = (Number(rec.seat) === Number(online.seat) ? '你' : seatNameOf(rec.seat)) + ' · ';
    }
    return sheetHeader('证物详情', ev.type + ' · ' + evidenceSourceLabel(ev))
      + '<div class="sheet-body">'
      + '  <div class="ev-detail-img"><img src="' + esc(ev.image) + '" alt="' + esc(ev.name) + '" loading="lazy"></div>'
      + '  <div class="ev-meta"><span class="type-badge type-' + typeKey(ev.type) + '">' + esc(ev.type) + '</span>'
      + (rec ? '<span class="ev-added">' + esc(finder) + '第 ' + (rec.t || 0) + ' 分钟获得</span>' : '')
      + '  </div>'
      + '  <h3 class="ev-detail-name">' + esc(ev.name) + '</h3>'
      + '  <p class="ev-summary">' + esc(ev.summary) + '</p>'
      + '  <p class="ev-detail-text">' + esc(ev.detail) + '</p>'
      + '  <div class="tag-row">' + (ev.tags || []).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') + '</div>'
      + '  <p class="ev-source">来源：' + esc(evidenceSourceLabel(ev)) + '</p>'
      + '</div>';
  }

  function evidenceTileHTML(ev) {
    return '<button type="button" class="ev-tile" data-act="open-evidence" data-evidence="' + ev.id + '">'
      + '<img src="' + esc(ev.image) + '" alt="' + esc(ev.name) + '" loading="lazy">'
      + '<span class="ev-tile-body">'
      + '  <span class="ev-tile-top"><span class="type-badge type-' + typeKey(ev.type) + '">' + esc(ev.type) + '</span></span>'
      + '  <b>' + esc(ev.name) + '</b>'
      + '  <small>' + esc(ev.summary) + '</small>'
      + '</span>'
      + '</button>';
  }

  function pairSlotsHTML() {
    return ui.pairSelected.length
      ? ui.pairSelected.map(function (id) {
        const ev = evidenceOf(id);
        return '<span class="pair-chip">' + esc(ev ? ev.name : id) + '</span>';
      }).join('<span class="pair-plus">+</span>')
      : '<span class="muted">尚未选择证物</span>';
  }

  function inferenceResultHTML() {
    if (!ui.inferenceMsg) return '';
    return '<div class="inference-result ' + (ui.inferenceMsg.ok ? 'ok' : 'no') + '"><b>' + (ui.inferenceMsg.ok ? '推理成立：' : '没有结果：') + '</b>' + esc(ui.inferenceMsg.text) + '</div>';
  }

  function inferenceListHTML(foundInfs) {
    return foundInfs.length
      ? '<ul class="inference-list">' + foundInfs.map(function (inf) {
        return '<li><span class="tag">' + esc(inf.tag) + '</span><span>' + esc(inf.text) + '</span></li>';
      }).join('') + '</ul>'
      : '<p class="muted small">尚未推出任何结论。</p>';
  }

  function compactTileHTML(ev) {
    const on = ui.pairSelected.indexOf(ev.id) >= 0;
    return '<button type="button" class="ev-tile compact' + (on ? ' selected' : '') + '" data-act="pick-pair" data-evidence="' + ev.id + '" aria-pressed="' + on + '">'
      + '<img src="' + esc(ev.image) + '" alt="' + esc(ev.name) + '" loading="lazy">'
      + '<span class="ev-tile-body">'
      + '  <span class="type-badge type-' + typeKey(ev.type) + '">' + esc(ev.type) + '</span>'
      + '  <b>' + esc(ev.name) + '</b>'
      + '</span>'
      + '</button>';
  }

  function boardPaneHTML() {
    const found = foundEvidences();
    const infs = CD.inferences || [];
    const foundInfs = infs.filter(function (i) { return !!(state.inferences && state.inferences[i.id]); });

    if (ui.boardTab === 'evidence') {
      return found.length
        ? '<div class="ev-grid">' + found.map(evidenceTileHTML).join('') + '</div>'
        : '<div class="empty-state"><span class="empty-mark">空</span><p>还没有证物。<br>先到现场搜查画面里的检查点吧。</p></div>';
    }

    return '<p class="board-hint">选择两条已获得的证物，看看它们能否推出新的结论。推理不消耗调查时间。</p>'
      + '<div class="pair-bar">'
      + '  <div class="pair-slots">' + pairSlotsHTML() + '</div>'
      + '  <button type="button" class="btn btn-primary btn-small" data-act="do-inference"' + (ui.pairSelected.length === 2 ? '' : ' disabled') + '>开始推理</button>'
      + '</div>'
      + inferenceResultHTML()
      + '<h3 class="sub-title">已获得的证物 <small>点选两条进行配对</small></h3>'
      + (found.length ? '<div class="ev-grid compact">' + found.map(compactTileHTML).join('') + '</div>' : '<div class="empty-state small"><p>还没有证物可供配对。</p></div>')
      + '<h3 class="sub-title">已推定的推理链 <small data-inference-count>' + foundInfs.length + '/' + infs.length + '</small></h3>'
      + '<div data-inference-list>' + inferenceListHTML(foundInfs) + '</div>';
  }

  function boardModalHTML() {
    const found = foundEvidences();
    const infs = CD.inferences || [];
    const foundInfs = infs.filter(function (i) { return !!(state.inferences && state.inferences[i.id]); });
    const tabs = '<div class="seg-tabs">'
      + '<button type="button" class="seg' + (ui.boardTab === 'evidence' ? ' active' : '') + '" data-act="board-tab" data-tab="evidence">证物 ' + found.length + '/' + CD.evidences.length + '</button>'
      + '<button type="button" class="seg' + (ui.boardTab === 'inference' ? ' active' : '') + '" data-act="board-tab" data-tab="inference">推理配对 ' + foundInfs.length + '/' + infs.length + '</button>'
      + '</div>';

    return sheetHeader('证据板', '所有发现的证物全队共享')
      + '<div class="sheet-body">' + tabs + '<div class="board-pane" data-board-pane>' + boardPaneHTML() + '</div></div>';
  }

  function suspectMainHTML(s) {
    return '<div class="suspect-main">'
      + '  <img class="suspect-portrait" src="' + esc(s.portrait) + '" alt="' + esc(s.name) + '" loading="lazy">'
      + '  <div class="suspect-info">'
      + '    <h3>' + esc(s.name) + ' <small>' + s.age + ' 岁 · ' + esc(s.role) + '</small></h3>'
      + '    <p class="suspect-summary">' + esc(s.summary) + '</p>'
      + '    <p class="suspect-alibi"><b>口供：</b>' + esc(s.alibi) + '</p>'
      + '  </div>'
      + '</div>';
  }

  function questionItemsHTML(sid) {
    const list = CD.interrogations.filter(function (it) { return it.suspect === sid; });
    return list.map(function (it) {
      const st = G.getInterrogationStatus(state, CD, it);
      const role = it.role ? roleOf(it.role) : null;
      const roleTag = role ? '<span class="role-tag">' + roleMark(role.id) + ' · ' + esc(role.name) + '专属</span>' : '';
      const revealed = it.reveals ? evidenceOf(it.reveals) : null;
      if (st.status === 'asked') {
        return '<article class="q-item asked' + (ui.lastAsked === it.id ? ' fresh' : '') + '" data-question-item="' + it.id + '">'
          + '<div class="q-head"><span class="q-tag">已询问</span>' + roleTag + '</div>'
          + '<p class="q-prompt">' + esc(it.prompt) + '</p>'
          + '<blockquote class="q-response">' + esc(it.response) + '</blockquote>'
          + (revealed
            ? '<div class="q-reveal">获得证词：<button type="button" class="link-btn" data-act="open-evidence" data-evidence="' + revealed.id + '">' + esc(revealed.name) + '</button></div>'
            : '')
          + '</article>';
      }
      if (st.status === 'locked') {
        const names = st.missing.map(function (id) {
          const e = evidenceOf(id);
          return e ? e.name : id;
        }).join('、');
        return '<article class="q-item locked" data-question-item="' + it.id + '">'
          + '<div class="q-head"><span class="q-tag">缺少证据</span>' + roleTag + '</div>'
          + '<p class="q-prompt">' + esc(it.prompt) + '</p>'
          + '<p class="q-locked">需先获得：' + esc(names) + '</p>'
          + '</article>';
      }
      if (it.role && !hasRole(it.role)) {
        return '<article class="q-item locked role-locked" data-question-item="' + it.id + '">'
          + '<div class="q-head"><span class="q-tag">身份不符</span>' + roleTag + '</div>'
          + '<p class="q-prompt">' + esc(it.prompt) + '</p>'
          + '<p class="q-locked">需要【' + esc(role ? role.name : it.role) + '】身份才能询问，可请持有该身份的队友代问。</p>'
          + '</article>';
      }
      return '<article class="q-item available" data-question-item="' + it.id + '">'
        + '<div class="q-head"><span class="q-tag">可询问</span>' + roleTag + '<span class="q-cost">耗时 ' + CD.clock.costs.question + ' 分钟</span></div>'
        + '<p class="q-prompt">' + esc(it.prompt) + '</p>'
        + '<button type="button" class="btn btn-primary btn-small" data-act="ask-question" data-question="' + it.id + '">询问（耗时 ' + CD.clock.costs.question + ' 分钟）</button>'
        + '</article>';
    }).join('');
  }

  function interrogationModalHTML() {
    const sid = ui.suspectId && suspectOf(ui.suspectId) ? ui.suspectId : CD.suspects[0].id;
    const s = suspectOf(sid);
    const chunks = CD.suspects.map(function (x) {
      return '<button type="button" class="suspect-chip' + (x.id === s.id ? ' active' : '') + '" data-act="pick-suspect" data-suspect="' + x.id + '">'
        + '<img src="' + esc(x.portrait) + '" alt="' + esc(x.name) + '" loading="lazy">'
        + '<span>' + esc(x.name) + '</span>'
        + '</button>';
    }).join('');

    return sheetHeader('问话', '选择嫌疑人并询问；已问过的话题可免费回看')
      + '<div class="sheet-body">'
      + '  <div class="suspect-strip">' + chunks + '</div>'
      + suspectMainHTML(s)
      + '  <div class="q-list">' + questionItemsHTML(s.id) + '</div>'
      + '</div>';
  }

  function reportModalHTML() {
    const draft = state.reportDraft || {};
    const qs = CD.solution.questions;
    const answered = qs.filter(function (q) { return isAnswered(q, draft[q.id]); }).length;
    const fields = qs.map(function (q, i) {
      const val = draft[q.id];
      const opts = q.options.map(function (opt) {
        if (q.type === 'multi') {
          const on = Array.isArray(val) && val.indexOf(opt.key) >= 0;
          return '<label class="opt' + (on ? ' selected' : '') + '">'
            + '<input type="checkbox" data-report-answer data-qid="' + q.id + '" data-key="' + opt.key + '"' + (on ? ' checked' : '') + '>'
            + '<span class="opt-mark multi"></span><span class="opt-label">' + esc(opt.label) + '</span>'
            + '</label>';
        }
        const on = val === opt.key;
        return '<label class="opt' + (on ? ' selected' : '') + '">'
          + '<input type="radio" name="q_' + q.id + '" data-report-answer data-qid="' + q.id + '" data-key="' + opt.key + '"' + (on ? ' checked' : '') + '>'
          + '<span class="opt-mark"></span><span class="opt-label">' + esc(opt.label) + '</span>'
          + '</label>';
      }).join('');
      const missing = ui.reportError && !isAnswered(q, val);
      return '<fieldset class="report-q' + (missing ? ' missing' : '') + '" data-report-q="' + q.id + '">'
        + '<legend><span class="q-num">' + (i + 1) + '</span>' + esc(q.title) + (q.type === 'multi' ? '<small>（多选）</small>' : '') + '</legend>'
        + '<div class="opt-list">' + opts + '</div>'
        + '</fieldset>';
    }).join('');

    return sheetHeader('结案表', '完成全部 6 题后提交，提交即进入复盘')
      + '<div class="sheet-body">'
      + '  <p class="report-note">根据已掌握的证物与推理填写结案表。已答 <span id="reportCount">' + answered + '/' + qs.length + '</span> 题，提交后无法再修改。</p>'
      + '  <form data-form="report" id="reportForm" autocomplete="off">'
      + fields
      + (ui.reportError ? '<p class="form-error" role="alert">' + esc(ui.reportError) + '</p>' : '')
      + '    <button type="submit" class="btn btn-primary btn-block btn-submit">提交结案</button>'
      + '  </form>'
      + '</div>';
  }

  function proposalModalHTML(m) {
    if (!isOnlineGame() || !state || !OS) return sheetHeader('前往地点', '') + '<div class="sheet-body"><p class="muted">当前不在联机调查中。</p></div>';
    const active = OS.activeProposal(state);
    const locId = active ? active.to : (m && m.locationId);
    const loc = locationOf(locId);
    if (!loc) return sheetHeader('前往地点', '') + '<div class="sheet-body"><p class="muted">地点不存在。</p></div>';
    if (active && OS.activeProposal(state) === active) {
      const cnt = OS.proposalConfirmCount(state, active);
      const mine = Number(active.by) === Number(online.seat);
      const confirmed = !!(active.confirms && active.confirms[String(online.seat)]);
      const seats = OS.activeSeatIndexes(state);
      const confirmList = seats.map(function (s) {
        const ok = !!(active.confirms && active.confirms[String(s)]);
        return '<li class="' + (ok ? 'ok' : '') + '"><span>' + (ok ? '✓' : '·') + '</span>' + esc(seatNameOf(s)) + (Number(s) === Number(online.seat) ? '（你）' : '') + '</li>';
      }).join('');
      return sheetHeader('前往 · ' + loc.name, loc.subtitle)
        + '<div class="sheet-body">'
        + '  <div class="proposal-card">'
        + '    <p class="proposal-lead"><b>' + esc(active.byName || seatNameOf(active.by)) + '</b> 提议全队前往「' + esc(loc.name) + '」。</p>'
        + '    <p class="muted small">所有在线成员确认后自动进入新场景。已确认 ' + cnt.confirmed + '/' + cnt.total + '。</p>'
        + '    <ul class="confirm-list">' + confirmList + '</ul>'
        + '  </div>'
        + '  <div class="modal-actions">'
        + (!confirmed ? '<button type="button" class="btn btn-primary btn-block" data-act="confirm-move">确认前往</button>' : '')
        + (mine ? '<button type="button" class="btn btn-ghost btn-block" data-act="cancel-move">撤销提议</button>' : '')
        + '    <button type="button" class="btn btn-text btn-block" data-act="close-modal">关闭</button>'
        + '  </div>'
        + '</div>';
    }
    const visited = state.visitedLocations.indexOf(loc.id) >= 0;
    const costNote = visited ? '此前已到访，前往不额外耗时。' : '首次前往耗时 ' + CD.clock.costs.move + ' 分钟。';
    return sheetHeader('前往 · ' + loc.name, loc.subtitle)
      + '<div class="sheet-body">'
      + '  <p class="proposal-lead">发起前往「' + esc(loc.name) + '」的提议后，需要所有在线成员确认，全队才会一起进入新场景。</p>'
      + '  <p class="muted small">' + costNote + ' 离开当前地点前请确认已完成想搜查的检查点。</p>'
      + '  <div class="modal-actions">'
      + '    <button type="button" class="btn btn-primary btn-block" data-act="propose-move" data-location="' + esc(loc.id) + '">发起前往</button>'
      + '    <button type="button" class="btn btn-ghost btn-block" data-act="close-modal">再想想</button>'
      + '  </div>'
      + '</div>';
  }

  function feedModalHTML() {
    const feed = ((state && state.online && state.online.feed) || []).slice().sort(function (a, b) {
      const at = (Number(b && b.at) || 0) - (Number(a && a.at) || 0);
      if (at !== 0) return at;
      return String(b && b.id).localeCompare(String(a && a.id));
    });
    const items = feed.length
      ? '<ol class="feed-list">' + feed.map(function (e) {
        const own = Number(e.seat) === Number(online.seat);
        const time = e.clock != null ? '第 ' + e.clock + ' 分钟' : '';
        return '<li class="feed-item' + (own ? ' mine' : '') + '">'
          + '<div class="feed-head"><b>' + esc(e.name || '成员') + '</b>' + (own ? '<span class="feed-you">你</span>' : '')
          + (time ? '<small>' + esc(time) + '</small>' : '') + '</div>'
          + '<p>' + esc(e.text) + '</p>'
          + '</li>';
      }).join('') + '</ol>'
      : '<p class="muted">暂无调查动态。</p>';
    return sheetHeader('调查动态', '全队共享的操作记录')
      + '<div class="sheet-body">' + items + '</div>';
  }

  function teamModalHTML() {
    if (!isOnlineGame()) return sheetHeader('调查小队', '') + '<div class="sheet-body"><p class="muted">当前不在联机调查中。</p></div>';
    const info = OC ? OC.getRoomView() : null;
    const seats = info ? info.seats : [];
    const o = (state && state.online) || {};
    const roster = o.roster || {};
    const departed = o.departed || {};
    const seatNums = Object.keys(roster).map(Number).sort(function (a, b) { return a - b; });
    const rows = seatNums.map(function (seat) {
      const r = roster[String(seat)] || {};
      const left = !!departed[String(seat)];
      const connected = seats.some(function (s) { return s.seatIndex === seat; });
      const isMe = seat === online.seat;
      const roles = r.roles || [];
      return '<li class="team-row' + (left ? ' left' : '') + (isMe ? ' is-me' : '') + '">'
        + '<span class="seat-no">' + (seat + 1) + '</span>'
        + '<div class="team-main">'
        + '  <div class="team-name"><b>' + esc(r.name || ('成员 ' + (seat + 1))) + '</b>'
        + (seat === 0 ? '<span class="seat-tag">房主</span>' : '')
        + (isMe ? '<span class="seat-tag me">你</span>' : '')
        + (left ? '<span class="seat-tag left">已离席</span>' : (!connected ? '<span class="seat-tag left">离线</span>' : ''))
        + '  </div>'
        + '  <div class="seat-roles">' + roles.map(function (rid) {
          const role = roleOf(rid);
          return '<span class="seat-role"><i class="role-mark">' + roleMark(rid) + '</i>' + esc(role ? role.name : rid) + '</span>';
        }).join('') + '</div>'
        + '</div>'
        + '</li>';
    }).join('');
    const asked = state ? Object.keys(state.interrogations || {}).length : 0;
    const infs = state ? Object.keys(state.inferences || {}).length : 0;
    const progress = '<div class="team-progress">'
      + '<span><b>' + foundEvCount() + '</b><small>证物</small></span>'
      + '<span><b>' + asked + '</b><small>问话</small></span>'
      + '<span><b>' + infs + '</b><small>推理</small></span>'
      + '<span><b>' + (state ? G.getClock(state) : 0) + '</b><small>分钟</small></span>'
      + '</div>';
    return sheetHeader('调查小队', '房间 ' + ((OC && OC.getRoomCode()) || ''))
      + '<div class="sheet-body">'
      + '  <p class="muted small">成员离席后，其身份会自动由其余在线成员接管，不会卡住线索。</p>'
      + '  <ul class="team-list">' + rows + '</ul>'
      + progress
      + '  <div class="modal-actions">'
      + '    <button type="button" class="btn btn-ghost btn-block" data-act="online-leave">离开房间</button>'
      + '    <button type="button" class="btn btn-text btn-block" data-act="close-modal">关闭</button>'
      + '  </div>'
      + '</div>';
  }

  /* ---------- 复盘界面 ---------- */

  function renderResult() {
    if (!state || !state.result) return renderLanding();
    const r = state.result;
    const replay = G.getReplay(state, CD);
    const qs = CD.solution.questions;
    const correctCount = r.questions.filter(function (x) { return x.correct; }).length;
    const review = qs.map(function (q, i) {
      const uq = r.questions.find(function (x) { return x.id === q.id; }) || {};
      const statusClass = uq.correct ? 'ok' : (uq.fraction > 0 ? 'partial' : 'bad');
      const verdict = uq.correct ? '✓ 正确' : (uq.fraction > 0 ? '△ 部分正确' : '✕ 错误');
      return '<div class="review-item ' + statusClass + '">'
        + '<div class="review-head"><span class="q-num">' + (i + 1) + '</span><b>' + esc(q.title) + '</b><span class="verdict">' + verdict + '</span></div>'
        + '<p class="review-line"><span>你的答案：</span>' + esc(fmtChoice(q, uq.chosen)) + '</p>'
        + (uq.correct ? '' : '<p class="review-line correct"><span>正确答案：</span>' + esc(fmtChoice(q, uq.answer)) + '</p>')
        + '</div>';
    }).join('');
    const timeline = CD.timeline.map(function (t) {
      return '<li><span class="tl-time">' + esc(t.time) + '</span><span class="tl-text">' + esc(t.text) + '</span></li>';
    }).join('');
    const missedEvText = replay.missedEvidence.length
      ? '未发现：' + replay.missedEvidence.map(function (id) { const e = evidenceOf(id); return e ? e.name : id; }).join('、')
      : '全部证物均已找到，调查十分彻底。';
    const missedInfText = replay.missedInferences.length
      ? '未推出：' + replay.missedInferences.map(function (id) { const inf = G.getInference(CD, id); return inf ? inf.text : id; }).join('；')
      : '所有证据关联均已推出。';

    return ''
      + '<div class="result-page">'
      + '  <header class="result-top">'
      + (isOnlineGame()
        ? '<button type="button" class="btn btn-text" data-act="online-leave">← 离开房间</button>'
        : '<button type="button" class="btn btn-text" data-act="result-home">← 返回首页</button>')
      + '    <span class="result-case">' + esc(CD.title) + ' · 复盘</span>'
      + '  </header>'
      + '  <main class="result-inner">'
      + '    <section class="result-hero">'
      + '      <div class="grade-stamp grade-' + r.grade + '"><span>' + esc(r.grade) + '</span><small>评级</small></div>'
      + '      <div class="result-headline">'
      + '        <p class="eyebrow">案件复盘 · ' + esc(CD.subtitle) + '</p>'
      + '        <h1>' + esc(VERDICT[r.grade] || '结案') + '</h1>'
      + '        <div class="score-total"><b>' + r.total + '</b><span>/ 100 分</span></div>'
      + '      </div>'
      + '    </section>'
      + '    <section class="score-grid">'
      + '      <div class="score-card"><span>结案题</span><b>' + r.questionPoints + '<i>/' + CD.scoring.questionScore + '</i></b><small>' + correctCount + '/' + qs.length + ' 题完全正确</small></div>'
      + '      <div class="score-card"><span>调查用时</span><b>' + r.timePoints + '<i>/' + CD.scoring.timeScore + '</i></b><small>' + r.clock + ' 分钟 · ' + esc(r.timeGrade) + ' 档</small></div>'
      + '      <div class="score-card"><span>关键证据</span><b>' + r.evidencePoints + '<i>/' + CD.scoring.evidenceScore + '</i></b><small>' + r.keyEvidenceFound + '/' + r.keyEvidenceTotal + ' 件</small></div>'
      + '    </section>'
      + '    <section class="panel truth-panel">'
      + '      <h2><span class="sec-no">01</span>真相</h2>'
      + '      <p class="truth-text">' + esc(CD.solution.truthSummary) + '</p>'
      + '      <h3 class="sub-title">完整时间线</h3>'
      + '      <ol class="timeline">' + timeline + '</ol>'
      + '    </section>'
      + '    <section class="panel">'
      + '      <h2><span class="sec-no">02</span>结案表批改</h2>'
      + '      <div class="review-list">' + review + '</div>'
      + '    </section>'
      + '    <section class="panel">'
      + '      <h2><span class="sec-no">03</span>调查回顾</h2>'
      + '      <div class="replay-grid">'
      + '        <div class="replay-card"><b>已获证物 ' + replay.foundEvidence.length + '/' + CD.evidences.length + '</b><p>' + esc(missedEvText) + '</p></div>'
      + '        <div class="replay-card"><b>推定推理 ' + replay.foundInferences.length + '/' + (CD.inferences || []).length + '</b><p>' + esc(missedInfText) + '</p></div>'
      + '      </div>'
      + '    </section>'
      + '    <div class="result-actions">'
      + (isOnlineGame()
        ? '      <button type="button" class="btn btn-primary btn-lg" data-act="online-leave">离开房间</button>'
          + '<p class="result-online-note">联机调查已结束，全员共享同一份复盘 · 离开后可由房主重新创建房间</p>'
        : '      <button type="button" class="btn btn-primary btn-lg" data-act="restart-case">重新调查</button>'
          + '<button type="button" class="btn btn-ghost btn-lg" data-act="result-home">返回首页</button>')
      + '    </div>'
      + '  </main>'
      + '</div>';
  }

  /* ---------- 渲染入口 ---------- */

  function updateHud() {
    if (!state || ui.screen !== 'play') return;
    const time = G.getClock(state);
    const timeGrade = G.timeGradeOf(state, CD);
    const pct = Math.min(100, Math.round(time / CD.clock.budget * 100));
    const clock = app.querySelector('.pill-clock');
    if (clock) {
      clock.className = 'pill pill-clock band-' + timeGrade;
      const b = clock.querySelector('.pill-main b');
      if (b) b.textContent = time;
      const bar = clock.querySelector('.pill-bar > span');
      if (bar) bar.style.width = pct + '%';
    }
    const count = foundEvCount();
    const pillBtn = app.querySelector('.pill-btn');
    if (pillBtn) {
      const b = pillBtn.querySelector('b');
      if (b) b.textContent = count;
    }
    const navBtn = app.querySelector('.bottom-nav [data-act="open-board"]');
    if (navBtn) {
      let em = navBtn.querySelector('em');
      if (count) {
        if (!em) { em = document.createElement('em'); navBtn.appendChild(em); }
        em.textContent = count;
      } else if (em) {
        em.remove();
      }
    }
  }

  function updateQuestionList(focusId) {
    const sid = ui.suspectId && suspectOf(ui.suspectId) ? ui.suspectId : CD.suspects[0].id;
    const root = document.getElementById('modal-root');
    const list = root && root.querySelector('.q-list');
    if (list) list.innerHTML = questionItemsHTML(sid);
    updateHud();
    if (focusId) {
      const el = document.querySelector('[data-question-item="' + focusId + '"]');
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    }
  }

  function selectSuspect(sid) {
    if (!suspectOf(sid)) return;
    ui.suspectId = sid;
    ui.lastAsked = null;
    const root = document.getElementById('modal-root');
    if (!root) return;
    root.querySelectorAll('.suspect-chip').forEach(function (chip) {
      chip.classList.toggle('active', chip.getAttribute('data-suspect') === sid);
    });
    const s = suspectOf(sid);
    const main = root.querySelector('.suspect-main');
    if (main) main.outerHTML = suspectMainHTML(s);
    const list = root.querySelector('.q-list');
    if (list) list.innerHTML = questionItemsHTML(sid);
    const body = root.querySelector('.sheet-body');
    if (body) body.scrollTop = 0;
  }

  function renderBoardPane() {
    const root = document.getElementById('modal-root');
    if (!root) return;
    root.querySelectorAll('.seg').forEach(function (tab) {
      tab.classList.toggle('active', tab.getAttribute('data-tab') === ui.boardTab);
    });
    const pane = root.querySelector('[data-board-pane]');
    if (pane) pane.innerHTML = boardPaneHTML();
  }

  function updatePairUI() {
    const root = document.getElementById('modal-root');
    if (!root) return;
    root.querySelectorAll('.ev-tile[data-act="pick-pair"]').forEach(function (tile) {
      const on = ui.pairSelected.indexOf(tile.getAttribute('data-evidence')) >= 0;
      tile.classList.toggle('selected', on);
      tile.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const slots = root.querySelector('.pair-slots');
    if (slots) slots.innerHTML = pairSlotsHTML();
    const btn = root.querySelector('[data-act="do-inference"]');
    if (btn) btn.disabled = ui.pairSelected.length !== 2;
    const msg = root.querySelector('.inference-result');
    if (ui.inferenceMsg) {
      if (msg) msg.outerHTML = inferenceResultHTML();
      else {
        const bar = root.querySelector('.pair-bar');
        if (bar) bar.insertAdjacentHTML('afterend', inferenceResultHTML());
      }
    } else if (msg) {
      msg.remove();
    }
  }

  function updateInferenceUI() {
    const root = document.getElementById('modal-root');
    if (!root) return;
    const infs = CD.inferences || [];
    const foundInfs = infs.filter(function (i) { return !!(state.inferences && state.inferences[i.id]); });
    const count = root.querySelector('[data-inference-count]');
    if (count) count.textContent = foundInfs.length + '/' + infs.length;
    const list = root.querySelector('[data-inference-list]');
    if (list) list.innerHTML = inferenceListHTML(foundInfs);
    const tab = root.querySelector('.seg[data-tab="inference"]');
    if (tab) tab.textContent = '推理配对 ' + foundInfs.length + '/' + infs.length;
  }

  function renderModal(resetScroll) {
    const root = document.getElementById('modal-root');
    if (!root) return;
    if (!ui.modal) {
      root.innerHTML = '';
      document.body.classList.remove('modal-open');
      return;
    }
    let sheet = root.querySelector('.sheet');
    const prevBody = root.querySelector('.sheet-body');
    const keep = (resetScroll || !prevBody) ? 0 : prevBody.scrollTop;
    if (!sheet) {
      root.innerHTML = '<div class="sheet-overlay"><div class="sheet" role="dialog" aria-modal="true"></div></div>';
      sheet = root.querySelector('.sheet');
    }
    sheet.innerHTML = modalContentHTML();
    document.body.classList.add('modal-open');
    const body = root.querySelector('.sheet-body');
    if (body) body.scrollTop = keep;
  }

  function render(opts) {
    opts = opts || {};
    if (ONLINE_ONLY && (ui.screen === 'online-loading' || ui.screen === 'online-landing' || ui.screen === 'online-entry' || ui.screen === 'waiting')) {
      if (ui.screen === 'online-loading') app.innerHTML = renderOnlineLoading();
      else if (ui.screen === 'waiting') app.innerHTML = renderWaiting();
      else if (ui.screen === 'online-entry') app.innerHTML = renderOnlineEntry();
      else app.innerHTML = renderOnlineLanding();
    } else if (!state) {
      app.innerHTML = renderLanding();
    } else if (ui.screen === 'result') {
      app.innerHTML = renderResult();
    } else {
      app.innerHTML = renderPlay();
      ui.renderedLocation = state.location;
    }
    renderModal(!!opts.resetModalScroll);
    if (ui.focusSel) {
      const el = document.querySelector(ui.focusSel);
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
      ui.focusSel = null;
    }
  }

  /* ---------- 联机同步与界面更新 ---------- */

  const NOTIFY_FEED_KINDS = {
    propose: 1, cancel: 1, moved: 1, evidence: 1,
    puzzle: 1, question: 1, inference: 1, report: 1
  };

  function showSceneTransition(toId) {
    const loc = locationOf(toId);
    if (!loc) return;
    let reduce = false;
    try { reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    if (reduce) return;
    const old = document.querySelector('.scene-transition');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    const el = document.createElement('div');
    el.className = 'scene-transition';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<div class="st-inner">'
      + '<span class="st-kicker">共同前往</span>'
      + '<strong class="st-name">' + esc(loc.name) + '</strong>'
      + '<span class="st-sub">' + esc(loc.subtitle) + '</span>'
      + '</div>';
    document.body.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.classList.add('out');
    }, 620);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 1080);
  }

  let netBanner = null;
  function ensureNetBanner() {
    if (netBanner) return;
    netBanner = document.createElement('div');
    netBanner.id = 'online-banner';
    netBanner.className = 'online-banner';
    netBanner.setAttribute('role', 'status');
    netBanner.textContent = '网络波动，正在重连…';
    netBanner.hidden = true;
    document.body.appendChild(netBanner);
  }
  function updateNetBanner() {
    if (!ONLINE_ONLY) return;
    ensureNetBanner();
    const show = !!(online.active && online.netOnline === false);
    if (netBanner) netBanner.hidden = !show;
  }

  function updateLocTabs() {
    if (!state) return;
    app.querySelectorAll('.loc-tab').forEach(function (tab) {
      const id = tab.getAttribute('data-location');
      const l = locationOf(id);
      if (!l) return;
      const done = l.hotspots.filter(function (h) { return !!state.searched[h.id]; }).length;
      const visited = state.visitedLocations.indexOf(l.id) >= 0;
      tab.classList.toggle('active', l.id === state.location);
      const meta = tab.querySelector('.loc-tab-meta');
      if (meta) meta.textContent = visited ? '已查 ' + done + '/' + l.hotspots.length : '首次 -' + CD.clock.costs.move + ' 分钟';
    });
  }

  function updateHotspotMarks() {
    if (!state) return;
    const loc = locationOf(state.location);
    if (!loc) return;
    const searchedCount = loc.hotspots.filter(function (h) { return !!state.searched[h.id]; }).length;
    const progress = app.querySelector('.loc-progress');
    if (progress) progress.textContent = '已查 ' + searchedCount + '/' + loc.hotspots.length;
    app.querySelectorAll('.hotspot[data-hotspot]').forEach(function (btn) {
      const id = btn.getAttribute('data-hotspot');
      const h = loc.hotspots.filter(function (x) { return x.id === id; })[0];
      if (!h) return;
      const searched = !!state.searched[h.id];
      const role = h.role ? roleOf(h.role) : null;
      btn.classList.toggle('is-searched', searched);
      const core = btn.querySelector('.hotspot-core');
      if (core) core.textContent = searched ? '✓' : (role ? roleMark(role.id) : '查');
      btn.setAttribute('aria-label', h.name + (searched ? '（已搜查）' : ''));
    });
  }

  function updateOnlineStrip() {
    if (!isOnlineGame()) return;
    const badge = app.querySelector('[data-feed-unread]');
    if (badge) badge.textContent = online.unreadFeed ? String(online.unreadFeed) : '';
  }

  function updateProposalUI() {
    if (!app) return;
    const slot = app.querySelector('[data-proposal-bar]');
    if (slot) slot.innerHTML = proposalBarHTML();
    if (ui.modal && ui.modal.type === 'move') renderModal(false);
  }

  function refreshBoardModal() {
    const root = document.getElementById('modal-root');
    if (!root) return;
    const found = foundEvidences();
    const infs = CD.inferences || [];
    const foundInfs = infs.filter(function (i) { return !!(state.inferences && state.inferences[i.id]); });
    const existing = {};
    found.forEach(function (e) { existing[e.id] = true; });
    ui.pairSelected = ui.pairSelected.filter(function (id) { return !!existing[id]; });
    const evTab = root.querySelector('.seg[data-tab="evidence"]');
    if (evTab) evTab.textContent = '证物 ' + found.length + '/' + CD.evidences.length;
    const infTab = root.querySelector('.seg[data-tab="inference"]');
    if (infTab) infTab.textContent = '推理配对 ' + foundInfs.length + '/' + infs.length;
    renderBoardPane();
  }

  function syncReportFormFromState() {
    const root = document.getElementById('modal-root');
    if (!root) return;
    const draft = state.reportDraft || {};
    root.querySelectorAll('input[data-report-answer]').forEach(function (inp) {
      const qid = inp.getAttribute('data-qid');
      const key = inp.getAttribute('data-key');
      const q = CD.solution.questions.filter(function (x) { return x.id === qid; })[0];
      if (!q) return;
      let on = false;
      if (q.type === 'multi') on = Array.isArray(draft[qid]) && draft[qid].indexOf(key) >= 0;
      else on = draft[qid] === key;
      if (inp.checked !== on) inp.checked = on;
      const label = inp.closest('.opt');
      if (label) label.classList.toggle('selected', on);
    });
    const countEl = document.getElementById('reportCount');
    if (countEl) {
      const done = CD.solution.questions.filter(function (x) { return isAnswered(x, draft[x.id]); }).length;
      countEl.textContent = done + '/' + CD.solution.questions.length;
    }
  }

  function processFeed(next, prevEntries) {
    if (!isOnlineGame() || !next || !next.online) return;
    const seen = {};
    (prevEntries || []).forEach(function (e) { if (e && e.id) seen[e.id] = true; });
    let last = null;
    (next.online.feed || []).forEach(function (e) {
      if (!e || !e.id) return;
      if (seen[e.id]) { online.feedSeen[e.id] = true; return; }
      if (online.feedSeen[e.id]) return;
      online.feedSeen[e.id] = true;
      if (Number(e.seat) === Number(online.seat)) return;
      online.unreadFeed++;
      if (NOTIFY_FEED_KINDS[e.kind]) last = e;
    });
    updateOnlineStrip();
    if (last) showToast((last.name || '队友') + ' ' + last.text);
  }

  function sharedContentKey(s) {
    if (!s) return '';
    return JSON.stringify({
      phase: s.phase, location: s.location, visited: s.visitedLocations,
      timeOps: s.timeOps, searched: s.searched, evidences: s.evidences,
      interrogations: s.interrogations, inferences: s.inferences,
      puzzleFailures: s.puzzleFailures, reportDraft: s.reportDraft,
      result: s.result, online: s.online
    });
  }

  function updateAfterRemoteChange(prev, next) {
    updateHud();
    updateHotspotMarks();
    updateLocTabs();
    updateOnlineStrip();
    if (ui.modal) {
      if (ui.modal.type === 'board') refreshBoardModal();
      else if (ui.modal.type === 'interrogation') updateQuestionList();
      else if (ui.modal.type === 'hotspot') renderModal(false);
      else if (ui.modal.type === 'evidence') renderModal(false);
      else if (ui.modal.type === 'report') syncReportFormFromState();
      else if (ui.modal.type === 'team' || ui.modal.type === 'feed' || ui.modal.type === 'roles') renderModal(false);
    }
    updateProposalUI();
  }

  function applyServerState(next, status) {
    if (!next || next.phase === undefined) return;
    if (online.starting && status === 'waiting') return;
    online.active = true;
    syncOwnInfo();
    online.starting = false;
    online.netOnline = OC ? OC.getNetOnline() : true;
    updateNetBanner();
    const prev = state;
    const prevFeed = prev && prev.online && prev.online.feed ? prev.online.feed : [];

    if (next.phase === 'closed' && next.result) {
      const prevResult = state && state.result ? JSON.stringify(state.result) : '';
      const resultChanged = JSON.stringify(next.result) !== prevResult;
      const newlyResult = ui.screen !== 'result';
      state = next;
      if (newlyResult || resultChanged) {
        ui.screen = 'result';
        ui.modal = null;
        ui.modalStack = [];
        ui.puzzleError = null;
        ui.reportError = null;
        document.body.classList.remove('modal-open');
        render();
        window.scrollTo(0, 0);
      }
      processFeed(next, prevFeed);
      if (newlyResult || resultChanged) showToast('调查已结案，进入复盘');
      return;
    }

    if (ui.screen !== 'play' || !prev) {
      state = next;
      ui.screen = 'play';
      ui.modal = null;
      ui.modalStack = [];
      ui.boardTab = 'evidence';
      ui.pairSelected = [];
      ui.inferenceMsg = null;
      ui.puzzleError = null;
      ui.reportError = null;
      ui.lastAsked = null;
      document.body.classList.remove('modal-open');
      online.unreadFeed = 0;
      online.feedSeen = {};
      (next.online && next.online.feed || []).forEach(function (e) {
        if (e && e.id) online.feedSeen[e.id] = true;
      });
      preloadSceneImages();
      render();
      window.scrollTo(0, 0);
      return;
    }

    const prevLoc = ui.renderedLocation || prev.location;
    const locChanged = next.location !== prevLoc;
    const changed = sharedContentKey(prev) !== sharedContentKey(next);
    state = next;
    if (locChanged) {
      if (ui.modal && (ui.modal.type === 'hotspot' || ui.modal.type === 'move')) {
        ui.modal = null;
        ui.modalStack = [];
        ui.puzzleError = null;
        document.body.classList.remove('modal-open');
      }
      render();
      showSceneTransition(next.location);
      processFeed(next, prevFeed);
      return;
    }
    if (changed) {
      updateAfterRemoteChange(prev, next);
      processFeed(next, prevFeed);
    }
  }

  /* ---------- 联机房间流转 ---------- */

  function handleWaiting(view) {
    if (!view) return;
    if (online.starting) { online.view = view; return; }
    online.active = true;
    online.seat = view.seat;
    const row = (view.seats || []).filter(function (s) { return s.seatIndex === view.seat; })[0];
    if (row && row.name) online.name = row.name;
    online.view = view;
    online.netOnline = OC ? OC.getNetOnline() : true;
    state = null;
    ui.screen = 'waiting';
    ui.modal = null;
    ui.modalStack = [];
    ui.onlineError = '';
    document.body.classList.remove('modal-open');
    render();
    window.scrollTo(0, 0);
    updateNetBanner();
  }

  function handleClosed(reason) {
    if (online.pushTimer) { clearTimeout(online.pushTimer); online.pushTimer = null; }
    const wasActive = online.active;
    online.active = false;
    online.starting = false;
    online.leaving = false;
    online.view = null;
    online.unreadFeed = 0;
    online.feedSeen = {};
    state = null;
    ui.screen = 'online-entry';
    ui.modal = null;
    ui.modalStack = [];
    ui.boardTab = 'evidence';
    ui.pairSelected = [];
    ui.inferenceMsg = null;
    ui.puzzleError = null;
    ui.reportError = null;
    ui.renderedLocation = null;
    document.body.classList.remove('modal-open');
    render();
    window.scrollTo(0, 0);
    updateNetBanner();
    if (!wasActive && reason === 'left') return;
    const msg = reason === 'left' ? '已离开房间'
      : (reason === 'host-left' ? '房主已离开，房间已解散'
        : (reason === 'not-found' ? '房间不存在或已结束' : '房间已关闭'));
    showToast(msg);
  }

  function startOnlineGame() {
    if (!isOnlineGame() || !OC || !OS || online.starting) return;
    const view = online.view || OC.getRoomView();
    if (!view || !view.canStart) {
      showToast(OC.isHost() ? '当前还不能开始调查' : '只有房主可以开始调查');
      return;
    }
    online.starting = true;
    const initial = OS.createOnlineState(CD, G, OC.getSeats());
    state = initial;
    const btn = app.querySelector('[data-act="online-start"]');
    if (btn) { btn.disabled = true; btn.textContent = '正在开启调查…'; }
    OC.startGame(initial).then(function (ok) {
      if (!ok) {
        online.starting = false;
        state = null;
        showToast('开局同步失败，请重试');
        if (ui.screen === 'waiting') render();
      }
    }, function (e) {
      online.starting = false;
      state = null;
      showToast(OC.errorText(e, '开局失败，请重试'));
      if (ui.screen === 'waiting') render();
    });
  }

  function onlineLeave() {
    if (!OC || online.leaving) return;
    const host = OC.isHost();
    const playing = OC.getStatus() === 'playing';
    const msg = host
      ? (playing ? '你是房主，离开将解散房间，队员会退出当前调查。确定离开吗？' : '离开后房间将解散，确定吗？')
      : '确定离开当前房间吗？';
    let ok = true;
    try { ok = window.confirm(msg); } catch (e) {}
    if (!ok) return;
    online.leaving = true;
    if (online.pushTimer) { clearTimeout(online.pushTimer); online.pushTimer = null; }
    let p;
    try { p = OC.leave(); } catch (e) { p = Promise.resolve(); }
    Promise.resolve(p).then(function () {
      online.leaving = false;
      if (ui.screen !== 'online-landing' && ui.screen !== 'online-entry') handleClosed('left');
    }, function () {
      online.leaving = false;
      if (ui.screen !== 'online-landing' && ui.screen !== 'online-entry') handleClosed('left');
    });
  }

  function submitOnlineForm(form, isJoin) {
    if (!OC) return;
    const nameInput = form.querySelector('input[name="name"]');
    const codeInput = form.querySelector('input[name="code"]');
    const name = OC.validateName(nameInput ? nameInput.value : '');
    if (!name) {
      ui.onlineError = '请输入1~12字的昵称';
      renderOnlineError();
      if (nameInput) nameInput.focus();
      return;
    }
    let code = '';
    if (isJoin) {
      code = String(codeInput ? codeInput.value : '').replace(/\D/g, '');
      if (!/^\d{4}$/.test(code)) {
        ui.onlineError = '请输入4位数字房间号';
        renderOnlineError();
        if (codeInput) codeInput.focus();
        return;
      }
    }
    ui.onlineError = '';
    renderOnlineError();
    const buttons = form.querySelectorAll('button');
    buttons.forEach(function (b) { b.disabled = true; });
    const btn = form.querySelector('button[type="submit"]');
    const oldText = btn ? btn.textContent : '';
    if (btn) btn.textContent = isJoin ? '正在加入…' : '正在创建…';
    let p;
    try {
      p = isJoin ? OC.joinRoom({ code: code, name: name }) : OC.createRoom({ name: name });
    } catch (e) {
      p = Promise.reject(e);
    }
    Promise.resolve(p).catch(function (e) {
      buttons.forEach(function (b) { b.disabled = false; });
      if (btn) btn.textContent = oldText;
      ui.onlineError = OC.errorText(e, isJoin ? '加入失败' : '创建失败');
      renderOnlineError();
      showToast(ui.onlineError);
    });
  }

  function renderOnlineError() {
    const el = document.getElementById('onlineError');
    if (!el) return;
    el.textContent = ui.onlineError || '';
    el.hidden = !ui.onlineError;
  }

  function copyInviteLink() {
    const view = online.view || (OC ? OC.getRoomView() : null);
    if (!view) return;
    const link = inviteLink(view.code);
    const fail = function () { showToast('邀请链接：' + link); };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(link).then(function () { showToast('邀请链接已复制'); }, fail);
      } else fail();
    } catch (e) { fail(); }
  }

  function onlineMoveClick(locationId) {
    if (!isOnlineGame() || !state || state.phase !== 'investigate' || !OS) return;
    const active = OS.activeProposal(state);
    if (active) {
      if (active.to === locationId) {
        openModal({ type: 'move', locationId: locationId });
        return;
      }
      const target = locationOf(active.to);
      showToast('已有前往「' + (target ? target.name : active.to) + '」的提议，请先确认或撤销');
      return;
    }
    if (locationId === state.location) {
      if (ui.modal) closeModal();
      window.scrollTo(0, 0);
      return;
    }
    openModal({ type: 'move', locationId: locationId });
  }

  function openProposalModal() {
    if (!isOnlineGame() || !state || !OS) return;
    const active = OS.activeProposal(state);
    if (!active) return;
    openModal({ type: 'move', locationId: active.to });
  }

  function proposeMove(locationId) {
    if (!isOnlineGame() || !OS || !state) return;
    const res = OS.proposeMove(state, CD, onlineCtx(), locationId, G);
    if (!res.ok) {
      showToast(res.error || '无法发起前往');
      return;
    }
    if (ui.modal && ui.modal.type === 'move') {
      ui.modal = null;
      ui.modalStack = [];
      renderModal();
    }
    if (res.committed && res.transition) {
      schedulePush(120);
      render();
      showSceneTransition(res.transition.to);
      updateProposalUI();
      const loc = res.transition.location;
      showToast('全员确认，进入「' + (loc ? loc.name : '') + '」');
    } else {
      schedulePush(120);
      updateProposalUI();
      const loc = locationOf(locationId);
      showToast('已提议前往「' + (loc ? loc.name : '') + '」，等待队友确认');
    }
  }

  function confirmProposal() {
    if (!isOnlineGame() || !OS || !state) return;
    const res = OS.confirmMove(state, CD, onlineCtx(), G);
    if (!res.ok) {
      showToast(res.error || '无法确认');
      updateProposalUI();
      return;
    }
    if (res.already) {
      updateProposalUI();
      return;
    }
    if (res.committed && res.transition) {
      if (ui.modal && ui.modal.type === 'move') {
        ui.modal = null;
        ui.modalStack = [];
        renderModal();
      }
      schedulePush(120);
      render();
      showSceneTransition(res.transition.to);
      updateProposalUI();
      const loc = res.transition.location;
      showToast('全员确认，进入「' + (loc ? loc.name : '') + '」');
    } else {
      schedulePush(120);
      updateProposalUI();
      showToast('已确认，等待其他成员');
    }
  }

  function cancelProposal() {
    if (!isOnlineGame() || !OS || !state) return;
    const res = OS.cancelMove(state, CD, onlineCtx(), G);
    if (!res.ok) {
      showToast(res.error || '无法撤销');
      return;
    }
    if (ui.modal && ui.modal.type === 'move') {
      ui.modal = null;
      ui.modalStack = [];
      renderModal();
    }
    schedulePush(120);
    updateProposalUI();
    showToast('已撤销换场提议');
  }

  /* ---------- 业务动作 ---------- */

  function openHotspot(hotspotId) {
    ui.puzzleError = null;
    openModal({ type: 'hotspot', hotspotId: hotspotId });
  }

  function doSearch(hotspotId) {
    const res = G.searchHotspot(state, CD, state.location, hotspotId, roleOpts());
    if (!res.ok) {
      showToast(res.error || '无法搜查');
      return;
    }
    if (res.already) {
      render();
      return;
    }
    if (res.evidence && res.added) tagMyEvidence(res.evidence.id);
    if (isOnlineGame()) {
      const h = res.hotspot || {};
      let text = '搜查了「' + (h.name || '检查点') + '」';
      if (res.evidence && res.added) text += '，发现证物「' + res.evidence.name + '」';
      appendFeed(res.evidence && res.added ? 'evidence' : 'search', text);
      schedulePush(160);
    } else {
      save();
    }
    if (res.evidence && res.added) showToast('发现证物：' + res.evidence.name);
    else showToast('搜查完成（耗时 ' + res.cost + ' 分钟）');
    render({ resetModalScroll: true });
  }

  function submitPuzzle(form) {
    const hotspotId = form.getAttribute('data-hotspot');
    const input = form.querySelector('input[name="code"]');
    const value = (input ? input.value : '').replace(/\D/g, '');
    const entry = G.getHotspot(CD, state.location, hotspotId);
    const pz = entry && entry.hotspot ? entry.hotspot.puzzle : null;
    if (!pz) return;
    if (value.length !== pz.length) {
      ui.puzzleError = '请输入 ' + pz.length + ' 位数字密码。';
      renderModal(false);
      return;
    }
    const res = G.solvePuzzle(state, CD, state.location, hotspotId, value, isOnlineGame() ? { actor: online.seat } : undefined);
    if (res.ok) {
      ui.puzzleError = null;
      if (res.evidence && res.added) tagMyEvidence(res.evidence.id);
      if (isOnlineGame()) {
        if (!res.already) {
          const h = res.hotspot || {};
          let text = '解开了「' + (h.name || '机关') + '」';
          if (res.evidence && res.added) text += '，发现证物「' + res.evidence.name + '」';
          appendFeed('puzzle', text);
          schedulePush(160);
        }
      } else {
        save();
      }
      if (res.evidence && res.added) showToast('锁开了！发现证物：' + res.evidence.name);
      else showToast('锁开了（耗时 ' + res.cost + ' 分钟）');
      render({ resetModalScroll: true });
    } else if (res.wrong) {
      ui.puzzleError = res.message + '（耗时 ' + res.cost + ' 分钟）';
      markLocalChanged(220);
      renderModal(false);
      updateHud();
    } else {
      ui.puzzleError = res.error || '开锁失败';
      renderModal(false);
    }
  }

  function moveLocation(locationId) {
    if (isOnlineGame()) { onlineMoveClick(locationId); return; }
    const res = G.moveTo(state, CD, locationId);
    if (!res.ok) {
      showToast(res.error || '无法前往');
      return;
    }
    save();
    if (res.moved && res.firstVisit) showToast('前往' + res.location.name + '（耗时 ' + res.cost + ' 分钟）');
    render();
    window.scrollTo(0, 0);
  }

  function askQuestion(interrogationId) {
    const res = G.askQuestion(state, CD, interrogationId, roleOpts());
    if (!res.ok) {
      showToast(res.error || '暂时无法询问');
      return;
    }
    if (!res.already) {
      if (res.evidence && res.added) tagMyEvidence(res.evidence.id);
      if (isOnlineGame()) {
        const it = G.getInterrogation(CD, interrogationId);
        const s = it ? suspectOf(it.suspect) : null;
        let text = '询问 ' + (s ? s.name : '嫌疑人') + '：' + (it ? it.prompt : '');
        if (res.evidence && res.added) text += '，获得证物「' + res.evidence.name + '」';
        appendFeed('question', text);
        schedulePush(160);
      } else {
        save();
      }
      if (res.evidence && res.added) showToast('获得证词：' + res.evidence.name);
      else showToast('询问完成（耗时 ' + res.cost + ' 分钟）');
    }
    ui.lastAsked = interrogationId;
    updateQuestionList(interrogationId);
  }

  function pickPair(evId) {
    const idx = ui.pairSelected.indexOf(evId);
    if (idx >= 0) {
      ui.pairSelected.splice(idx, 1);
    } else {
      if (ui.pairSelected.length >= 2) ui.pairSelected.shift();
      ui.pairSelected.push(evId);
    }
    ui.inferenceMsg = null;
    updatePairUI();
  }

  function doInference() {
    if (ui.pairSelected.length !== 2) return;
    const res = G.makeInference(state, CD, ui.pairSelected[0], ui.pairSelected[1]);
    if (res.ok) {
      if (!res.already) {
        if (isOnlineGame()) {
          appendFeed('inference', '推出推理「' + res.inference.tag + '」：' + res.inference.text);
          schedulePush(180);
        } else {
          save();
        }
      }
      ui.pairSelected = [];
      ui.inferenceMsg = { ok: true, text: res.inference.text + (res.already ? '（此前已推定）' : '') };
      showToast('推理成立：' + res.inference.tag);
    } else {
      ui.inferenceMsg = { ok: false, text: res.error || res.message || '这两条证据无法推出有效结论。' };
    }
    updatePairUI();
    if (res.ok) updateInferenceUI();
  }

  function onReportChange(input) {
    const qid = input.getAttribute('data-qid');
    const key = input.getAttribute('data-key');
    const q = CD.solution.questions.find(function (x) { return x.id === qid; });
    if (!q) return;
    if (!state.reportDraft || typeof state.reportDraft !== 'object') state.reportDraft = {};
    if (q.type === 'multi') {
      const arr = Array.isArray(state.reportDraft[qid]) ? state.reportDraft[qid].slice() : [];
      const idx = arr.indexOf(key);
      if (input.checked) {
        if (idx < 0) arr.push(key);
      } else if (idx >= 0) {
        arr.splice(idx, 1);
      }
      state.reportDraft[qid] = arr;
    } else {
      state.reportDraft[qid] = key;
    }
    ui.reportError = null;
    const fs = input.closest('.report-q');
    if (fs) {
      fs.classList.remove('missing');
      if (q.type === 'single') {
        fs.querySelectorAll('.opt').forEach(function (el) {
          const inp = el.querySelector('input');
          el.classList.toggle('selected', !!(inp && inp.checked));
        });
      } else {
        const label = input.closest('.opt');
        if (label) label.classList.toggle('selected', input.checked);
      }
    }
    const countEl = document.getElementById('reportCount');
    if (countEl) {
      const done = CD.solution.questions.filter(function (x) { return isAnswered(x, state.reportDraft[x.id]); }).length;
      countEl.textContent = done + '/' + CD.solution.questions.length;
    }
    if (isOnlineGame() && OS) {
      OS.setReportAnswer(state, qid, state.reportDraft[qid], online.seat, Date.now());
      schedulePush(500);
    } else {
      save();
    }
  }

  function submitReport() {
    const missing = G.validateReportAnswers(CD, state.reportDraft);
    if (missing.length) {
      ui.reportError = '还有 ' + missing.length + ' 题未作答，请完成后再提交。';
      renderModal(false);
      const first = document.querySelector('.report-q.missing') || document.querySelector('.report-q');
      if (first && first.scrollIntoView) first.scrollIntoView({ block: 'center' });
      showToast('请先完成所有结案题');
      return;
    }
    const res = G.submitReport(state, CD, state.reportDraft);
    if (!res.ok) {
      ui.reportError = res.error || '提交失败';
      renderModal(false);
      return;
    }
    if (isOnlineGame()) {
      state.online.closedAt = Date.now();
      state.online.closedBy = online.seat;
      if (OS) {
        OS.appendFeed(state, {
          id: 'report:' + online.seat,
          at: Date.now(),
          seat: online.seat,
          name: onlineName(),
          kind: 'report',
          text: '提交了结案表',
          clock: G.getClock(state)
        });
      }
      ui.modal = null;
      ui.modalStack = [];
      ui.reportError = null;
      ui.screen = 'result';
      document.body.classList.remove('modal-open');
      render();
      window.scrollTo(0, 0);
      pushOnlineNow();
      showToast('结案已提交，进入复盘');
      return;
    }
    save();
    ui.modal = null;
    ui.modalStack = [];
    ui.screen = 'result';
    render();
    window.scrollTo(0, 0);
    showToast('结案已提交，进入复盘');
  }

  /* ---------- 事件委托 ---------- */

  document.addEventListener('click', function (e) {
    if (e.target && e.target.classList && e.target.classList.contains('sheet-overlay')) {
      closeModal();
      return;
    }
    const el = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!el) return;
    const act = el.getAttribute('data-act');
    if (act === 'start') {
      startNew();
    } else if (act === 'continue') {
      continueSaved();
    } else if (act === 'open-help') {
      openModal({ type: 'help' });
    } else if (act === 'online-open-entry') {
      ui.onlineError = '';
      ui.screen = 'online-entry';
      render();
      window.scrollTo(0, 0);
    } else if (act === 'online-home') {
      ui.onlineError = '';
      ui.screen = 'online-landing';
      render();
      window.scrollTo(0, 0);
    } else if (act === 'open-roles') {
      openModal({ type: 'roles' });
    } else if (act === 'open-team') {
      openModal({ type: 'team' });
    } else if (act === 'open-feed') {
      online.unreadFeed = 0;
      updateOnlineStrip();
      openModal({ type: 'feed' });
    } else if (act === 'online-start') {
      startOnlineGame();
    } else if (act === 'copy-invite') {
      copyInviteLink();
    } else if (act === 'online-leave') {
      onlineLeave();
    } else if (act === 'propose-move') {
      proposeMove(el.getAttribute('data-location'));
    } else if (act === 'confirm-move') {
      confirmProposal();
    } else if (act === 'cancel-move') {
      cancelProposal();
    } else if (act === 'open-proposal') {
      openProposalModal();
    } else if (act === 'open-scene') {
      if (ui.modal) closeModal();
      window.scrollTo(0, 0);
    } else if (act === 'open-board') {
      ui.boardTab = 'evidence';
      ui.pairSelected = [];
      ui.inferenceMsg = null;
      openModal({ type: 'board' });
    } else if (act === 'open-interrogation') {
      ui.suspectId = ui.suspectId || CD.suspects[0].id;
      ui.lastAsked = null;
      openModal({ type: 'interrogation' });
    } else if (act === 'open-report') {
      openModal({ type: 'report' });
    } else if (act === 'close-modal') {
      closeModal();
    } else if (act === 'modal-back') {
      popModal();
    } else if (act === 'open-hotspot') {
      openHotspot(el.getAttribute('data-hotspot'));
    } else if (act === 'do-search') {
      doSearch(el.getAttribute('data-hotspot'));
    } else if (act === 'move') {
      moveLocation(el.getAttribute('data-location'));
    } else if (act === 'open-evidence') {
      pushModal({ type: 'evidence', id: el.getAttribute('data-evidence') });
    } else if (act === 'board-tab') {
      ui.boardTab = el.getAttribute('data-tab');
      ui.inferenceMsg = null;
      renderBoardPane();
    } else if (act === 'pick-pair') {
      pickPair(el.getAttribute('data-evidence'));
    } else if (act === 'do-inference') {
      doInference();
    } else if (act === 'pick-suspect') {
      selectSuspect(el.getAttribute('data-suspect'));
    } else if (act === 'ask-question') {
      askQuestion(el.getAttribute('data-question'));
    } else if (act === 'result-home') {
      if (isOnlineGame()) onlineLeave();
      else backToLanding();
    } else if (act === 'restart-case') {
      if (isOnlineGame()) onlineLeave();
      else restartCase();
    }
  });

  document.addEventListener('change', function (e) {
    const t = e.target;
    if (t && t.matches && t.matches('input[data-report-answer]')) {
      onReportChange(t);
    }
  });

  document.addEventListener('submit', function (e) {
    const form = e.target;
    if (!form || !form.getAttribute) return;
    const kind = form.getAttribute('data-form');
    if (kind === 'puzzle') {
      e.preventDefault();
      submitPuzzle(form);
    } else if (kind === 'report') {
      e.preventDefault();
      submitReport();
    } else if (kind === 'online-create') {
      e.preventDefault();
      submitOnlineForm(form, false);
    } else if (kind === 'online-join') {
      e.preventDefault();
      submitOnlineForm(form, true);
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && ui.modal) {
      e.preventDefault();
      closeModal();
    }
  });

  /* ---------- 启动 ---------- */

  function bootOnline() {
    const bridge = {
      getState: function () { return isOnlineGame() ? state : null; },
      onWaiting: function (view) { handleWaiting(view); },
      onState: function (merged, meta) { applyServerState(merged, meta && meta.status); },
      onPushApplied: function (next, status) { applyServerState(next, status); },
      onClosed: function (reason) { handleClosed(reason); },
      onNet: function (isOnline) {
        online.netOnline = isOnline !== false;
        updateNetBanner();
      },
      onSeatLeft: function (info) {
        if (ui.screen === 'play' || ui.screen === 'result') {
          showToast((info && info.name ? info.name : '队友') + ' 已离开，身份由其余成员接管');
        }
      }
    };
    OC.init(bridge);
    ui.screen = 'online-loading';
    render();
    ensureNetBanner();
    updateNetBanner();
    const fallbackLanding = function () {
      if (!online.active && ui.screen === 'online-loading') {
        ui.screen = roomParamCode() ? 'online-entry' : 'online-landing';
        render();
      }
    };
    let p;
    try { p = OC.tryRestore(); } catch (e) { p = Promise.resolve(false); }
    Promise.resolve(p).then(fallbackLanding, fallbackLanding);
  }

  if (ONLINE_ONLY) bootOnline();
  else render();
})();
